// Viettel Post (VTP) carrier adapter matching Agency OS `deliver/carriers/adapter.ts`.
// API v2: https://partner.viettelpost.vn/v2
// Scars carried forward:
//   - Long-lived partner token in `Token` header (never username/password here).
//   - Address codes: `spot.city` holds numeric PROVINCE_ID; `spot.code` holds "district_id:ward_id" (or bare ward_id).
//   - `find()` refuses explicitly: VTP exposes no public lookup by partner ORDER_NUMBER, so callers must never
//     silently retry an unsure create and risk double-shipping.
//   - ORDER_PAYMENT: 1 = no COD/shop pays, 2 = COD/buyer pays, 3 = COD/shop pays, 4 = no COD/buyer pays.
//   - Status 505/506 (failed attempt awaiting retry) stay `out`; 503/504/507/515 -> `back`; 107/201 -> `off`;
//     502 and unknown codes remain unmapped (`to` omitted) for human review.
//   - SSRF host allowlist enforces official Viettel Post HTTPS endpoints unless `allowLoopback: true` is passed for tests.
import { reconcileCod, viettelPost as vtpCod, type Booking, type ViettelPostRow } from "../cod-carriers.ts";
import {
  askCarrier,
  askCarrierRaw,
  assertCarrierBaseUrl,
  assertValidCarrierAsk,
  constantTimeEqual,
  dayOf,
  parseCarrierFeeVnd,
  Refused,
  splitCode,
  type Adapter,
  type Ask,
  type Heard,
  type Made,
  type ParcelState,
  type Post,
  type Spot,
} from "./shared.ts";

export const VTP_PROD = "https://partner.viettelpost.vn/v2";
export const VTP_ALLOWED_HOSTS = ["partner.viettelpost.vn"] as const;
const DEFAULT_SERVICE = "VCN";

export const VTP_STATUS: Readonly<Record<string, ParcelState>> = {
  "100": "made",
  "102": "made",
  "103": "made",
  "104": "made",
  "105": "taken",
  "200": "taken",
  "202": "taken",
  "300": "taken",
  "301": "taken",
  "302": "taken",
  "303": "taken",
  "320": "taken",
  "400": "taken",
  "509": "taken",
  "500": "out",
  "505": "out",
  "506": "out",
  "508": "out",
  "501": "over",
  "503": "back",
  "504": "back",
  "507": "back",
  "515": "back",
  "107": "off",
  "201": "off",
};

/** Deterministic Viettel Post status normalizer. Rejects non-integer garbage and leaves 502/unknown unmapped. */
export function normalizeVtpStatus(raw: unknown): { readonly code: string; readonly state?: ParcelState; readonly invalid?: boolean } {
  if (typeof raw === "boolean" || raw === null || raw === undefined) {
    return { code: "", invalid: true };
  }
  const text = typeof raw === "number" ? (Number.isInteger(raw) ? String(raw) : "") : typeof raw === "string" ? raw.trim() : "";
  if (!/^-?\d+$/.test(text)) {
    return { code: "", invalid: true };
  }
  const state = VTP_STATUS[text];
  return state ? { code: text, state } : { code: text };
}

/** Validate a Viettel Post API base URL against the SSRF host allowlist. */
export function assertVtpBaseUrl(baseUrl: string, allowLoopback = false): string {
  return assertCarrierBaseUrl(baseUrl, { allowedHosts: VTP_ALLOWED_HOSTS, allowLoopback });
}

export interface VtpConfig {
  token: string;
  baseUrl?: string;
  /** Opt-in ONLY for offline local HTTP test servers (127.0.0.1 / localhost). Defaults to false. */
  allowLoopback?: boolean;
  post: Post;
}

function idsOf(spot: Spot): { province: number; district: number; ward: number } {
  const province = Number(spot.city);
  const [a, b] = splitCode(spot.code);
  const district = b ? Number(a) : 0;
  const ward = Number(b ?? a);
  if (!Number.isInteger(province) || province <= 0 || !Number.isInteger(ward) || ward <= 0 || !Number.isInteger(district) || district < 0) {
    throw new Refused("Viettel Post needs numeric province and ward IDs");
  }
  return { province, district, ward };
}

function orderPaymentCode(cod: number, theyPay: boolean): 1 | 2 | 3 | 4 {
  if (cod > 0) return theyPay ? 2 : 3;
  return theyPay ? 4 : 1;
}

function parcelFields(one: Ask) {
  const [length, width, height] = one.size ?? [0, 0, 0];
  return {
    PRODUCT_WEIGHT: Math.max(1, Math.round(one.grams)),
    PRODUCT_LENGTH: length,
    PRODUCT_WIDTH: width,
    PRODUCT_HEIGHT: height,
    PRODUCT_PRICE: one.worth,
    MONEY_COLLECTION: one.cod,
    PRODUCT_TYPE: "HH",
    NATIONAL_TYPE: 1,
    ORDER_SERVICE: DEFAULT_SERVICE,
  };
}

function etaDay(hours: unknown, now = Date.now()): string | undefined {
  const h = Number.parseFloat(String(hours ?? ""));
  if (!Number.isFinite(h) || h <= 0) return undefined;
  return new Date(now + h * 3_600_000).toISOString().slice(0, 10);
}

export function createVtpAdapter({ token, baseUrl = VTP_PROD, allowLoopback = false, post }: VtpConfig): Adapter {
  if (typeof token !== "string" || !token.trim()) {
    throw new Refused("Viettel Post API token is required");
  }
  const safeBase = assertVtpBaseUrl(baseUrl, allowLoopback);
  const headers = { Token: token.trim() };
  const callPost = async (path: string, body: unknown, does = false) => {
    const res = await askCarrier(post, `${safeBase}${path}`, { method: "POST", headers, body, does });
    if (res.error === true || (res.status != null && Number(res.status) !== 200)) {
      throw new Refused(`VTP ${String(res.status ?? "")}: ${String(res.message ?? "")}`);
    }
    return res;
  };
  const checkVnd = (one: Ask) => {
    assertValidCarrierAsk(one, "VND");
  };

  return {
    async price(one) {
      checkVnd(one);
      const from = idsOf(one.from);
      const to = idsOf(one.to);
      const raw = await askCarrierRaw(post, `${safeBase}/order/getPriceAll`, {
        method: "POST",
        headers,
        body: {
          SENDER_PROVINCE: from.province,
          SENDER_DISTRICT: from.district,
          SENDER_WARD: from.ward,
          RECEIVER_PROVINCE: to.province,
          RECEIVER_DISTRICT: to.district,
          RECEIVER_WARD: to.ward,
          ...parcelFields(one),
          ORDER_PAYMENT: orderPaymentCode(one.cod, !!one.theyPay),
        },
      });
      if (!Array.isArray(raw)) {
        const obj = raw as Record<string, unknown>;
        if (obj.error === true || (obj.status != null && Number(obj.status) !== 200)) {
          throw new Refused(`VTP ${String(obj.status ?? "")}: ${String(obj.message ?? "")}`);
        }
      }
      const list = Array.isArray(raw)
        ? (raw as Record<string, unknown>[])
        : Array.isArray((raw as Record<string, unknown>).data)
          ? ((raw as Record<string, unknown>).data as Record<string, unknown>[])
          : (raw as Record<string, unknown>).data && typeof (raw as Record<string, unknown>).data === "object"
            ? [(raw as Record<string, unknown>).data as Record<string, unknown>]
            : [];
      const chosen = list.find((item) => item.MA_DV_CHINH === DEFAULT_SERVICE || item.ORDER_SERVICE === DEFAULT_SERVICE) ?? list[0];
      if (!chosen) throw new Refused("Viettel Post returned no price for this address");
      const cents = parseCarrierFeeVnd(chosen.GIA_CUOC ?? chosen.MONEY_TOTAL, "Viettel Post fee");
      const by = etaDay(chosen.THOI_GIAN ?? chosen.KPI_HT);
      return { cents, currency: "VND", ...(by ? { by } : {}) };
    },

    async make(one): Promise<Made> {
      checkVnd(one);
      const from = idsOf(one.from);
      const to = idsOf(one.to);
      const body = await callPost(
        "/order/createOrder",
        {
          ORDER_NUMBER: one.number,
          SENDER_FULLNAME: one.from.name,
          SENDER_PHONE: one.from.phone ?? "",
          SENDER_ADDRESS: one.from.place,
          SENDER_PROVINCE: from.province,
          SENDER_DISTRICT: from.district,
          SENDER_WARD: from.ward,
          RECEIVER_FULLNAME: one.to.name,
          RECEIVER_PHONE: one.to.phone ?? "",
          RECEIVER_ADDRESS: one.to.place,
          RECEIVER_PROVINCE: to.province,
          RECEIVER_DISTRICT: to.district,
          RECEIVER_WARD: to.ward,
          PRODUCT_NAME: one.lines.map((l) => l.words).join(", ").slice(0, 200),
          PRODUCT_QUANTITY: one.lines.reduce((n, l) => n + l.count, 0),
          ...parcelFields(one),
          ORDER_PAYMENT: orderPaymentCode(one.cod, !!one.theyPay),
          ORDER_NOTE: one.note ?? "",
          LIST_ITEM: one.lines.map((l) => ({ PRODUCT_NAME: l.words.slice(0, 200), PRODUCT_QUANTITY: l.count })),
        },
        true,
      );
      const d = (body.data ?? {}) as Record<string, unknown>;
      const code = String(d.ORDER_NUMBER ?? "").trim();
      if (!code) throw new Refused("Viettel Post returned no order number");
      const fee = d.MONEY_TOTAL !== undefined && d.MONEY_TOTAL !== null && d.MONEY_TOTAL !== ""
        ? parseCarrierFeeVnd(d.MONEY_TOTAL, "Viettel Post order fee")
        : undefined;
      const by = etaDay(d.KPI_HT);
      return {
        code,
        id: code,
        ...(fee !== undefined ? { fee } : {}),
        ...(by ? { by } : {}),
      };
    },

    async find() {
      throw new Refused("Viettel Post has no public lookup by partner order number; check the carrier portal before retrying");
    },

    async cancel(id) {
      if (typeof id !== "string" || !id.trim()) throw new Refused("Viettel Post order number is required");
      await callPost("/order/UpdateOrder", { TYPE: 4, ORDER_NUMBER: id, NOTE: "Cancelled" }, true);
    },

    async ask(id): Promise<Heard> {
      if (typeof id !== "string" || !id.trim()) throw new Refused("Viettel Post order number is required");
      const body = await askCarrier(post, `${safeBase}/order/detail-v2?o=${encodeURIComponent(id)}`, { method: "GET", headers });
      if (body.error === true || (body.status != null && Number(body.status) !== 200)) {
        throw new Refused(`VTP ${String(body.status ?? "")}: ${String(body.message ?? "")}`);
      }
      const d = Array.isArray(body.data) ? (body.data.at(-1) as Record<string, unknown> | undefined) : (body.data as Record<string, unknown> | undefined);
      if (!d) throw new Refused("Viettel Post returned no status");
      const returnedOrder = d.ORDER_NUMBER != null ? String(d.ORDER_NUMBER).trim() : "";
      if (returnedOrder && returnedOrder !== id) {
        throw new Refused(`Viettel Post status response tracking mismatch: expected ${id}, got ${returnedOrder}`);
      }
      const norm = normalizeVtpStatus(d.ORDER_STATUS);
      if (norm.invalid) {
        throw new Refused(`Viettel Post returned malformed status code: ${String(d.ORDER_STATUS)}`);
      }
      const on = dayOf(d.ORDER_STATUSDATE);
      return {
        code: id,
        said: typeof d.STATUS_NAME === "string" && d.STATUS_NAME.trim()
          ? d.STATUS_NAME
          : typeof d.NOTE === "string" && d.NOTE.trim()
            ? d.NOTE
            : norm.code,
        ...(norm.state ? { to: norm.state } : {}),
        ...(on ? { on } : {}),
      };
    },
  };
}

/** Verify the webhook TOKEN in constant time and parse the DATA status event. */
export function readVtpWebhook(body: unknown, expectedSecret: string): Heard[] {
  if (!expectedSecret || !body || typeof body !== "object") return [];
  const envelope = body as Record<string, unknown>;
  if (typeof envelope.TOKEN !== "string" || !constantTimeEqual(envelope.TOKEN, expectedSecret)) {
    throw new Refused("Invalid Viettel Post webhook token", 401);
  }
  const d = envelope.DATA;
  if (!d || typeof d !== "object") return [];
  const data = d as Record<string, unknown>;
  const code = data.ORDER_NUMBER != null ? String(data.ORDER_NUMBER).trim() : "";
  const norm = normalizeVtpStatus(data.ORDER_STATUS);
  if (!code || norm.invalid) return [];
  const on = dayOf(data.ORDER_STATUSDATE);
  return [{
    code,
    said: typeof data.STATUS_NAME === "string" && data.STATUS_NAME.trim() ? data.STATUS_NAME : norm.code,
    ...(norm.state ? { to: norm.state } : {}),
    ...(on ? { on } : {}),
  }];
}

/** Reconcile a Viettel Post COD remittance sheet using whole-VND bigint rules. */
export function reconcileVtpCod(rows: readonly ViettelPostRow[], booking: Booking, expected?: ReadonlyMap<string, bigint>) {
  return reconcileCod(vtpCod, rows, booking, expected);
}
