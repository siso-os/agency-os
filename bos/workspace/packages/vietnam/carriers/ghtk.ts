// GHTK (Giao Hàng Tiết Kiệm) carrier adapter matching Agency OS `deliver/carriers/adapter.ts`.
// API docs: https://docs.giaohangtietkiem.vn
// Scars carried forward:
//   - Addresses go by NAME (province / optional district / ward); legacy district encoded as "district:ward" in `spot.code`.
//   - Status codes 13 (compensation) and internal report stages 45, 49, 123, 127, 128, 410 are NOT order states: left unmapped.
//   - Status 7 (cannot pick up / cancelled before pickup) -> `off`; 9/11/20/21/26 -> `back`.
//   - Fee quote adds `fee + insurance_fee` and refuses when `fee.delivery === false`.
//   - SSRF host allowlist enforces official GHTK HTTPS endpoints unless `allowLoopback: true` is explicitly passed for tests.
import { ghtk as ghtkCod, reconcileCod, type Booking, type GhtkRow } from "../cod-carriers.ts";
import {
  askCarrier,
  assertCarrierBaseUrl,
  assertValidCarrierAsk,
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

export const GHTK_PROD = "https://services.giaohangtietkiem.vn";
export const GHTK_STAGING = "https://services-staging.ghtklab.com";
export const GHTK_ALLOWED_HOSTS = ["services.giaohangtietkiem.vn", "services-staging.ghtklab.com"] as const;

export const GHTK_STATUS: Readonly<Record<string, ParcelState>> = {
  "1": "made",
  "2": "made",
  "8": "made",
  "12": "made",
  "3": "taken",
  "30": "taken",
  "31": "taken",
  "91": "taken",
  "4": "out",
  "10": "out",
  "5": "over",
  "6": "over",
  "9": "back",
  "11": "back",
  "20": "back",
  "21": "back",
  "26": "back",
  "-1": "off",
  "7": "off",
};

/** GHTK non-transition internal report/compensation codes intentionally left unmapped for human review. */
export const GHTK_UNMAPPED_INTERNAL_STATUSES = new Set(["13", "45", "49", "123", "127", "128", "410"]);

export interface NormalizedCarrierStatus {
  readonly code: string;
  readonly state?: ParcelState;
  readonly invalid?: boolean;
}

/** Deterministic GHTK status normalizer. Rejects non-integer garbage and leaves internal report codes unmapped. */
export function normalizeGhtkStatus(raw: unknown): NormalizedCarrierStatus {
  if (typeof raw === "boolean" || raw === null || raw === undefined) {
    return { code: "", invalid: true };
  }
  const text = typeof raw === "number" ? (Number.isInteger(raw) ? String(raw) : "") : typeof raw === "string" ? raw.trim() : "";
  if (!/^-?\d+$/.test(text)) {
    return { code: "", invalid: true };
  }
  const state = GHTK_STATUS[text];
  return state ? { code: text, state } : { code: text };
}

/** Validate a GHTK API base URL against the SSRF host allowlist. */
export function assertGhtkBaseUrl(baseUrl: string, allowLoopback = false): string {
  return assertCarrierBaseUrl(baseUrl, { allowedHosts: GHTK_ALLOWED_HOSTS, allowLoopback });
}

export interface GhtkConfig {
  token: string;
  clientSource?: string;
  baseUrl?: string;
  /** Opt-in ONLY for offline local HTTP test servers (127.0.0.1 / localhost). Defaults to false. */
  allowLoopback?: boolean;
  post: Post;
}

function namesOf(spot: Spot): { province: string; district: string; ward: string } {
  const province = spot.city?.trim() || spot.state?.trim() || "";
  if (!province) throw new Refused("GHTK needs province name");
  const [a, b] = splitCode(spot.code);
  if (!a) throw new Refused("GHTK needs ward name");
  return { province, district: b ? a : "", ward: b ?? a };
}

function toMade(order: Record<string, unknown>): Made {
  const code = String(order.label ?? order.label_id ?? "").trim();
  if (!code) throw new Refused("GHTK returned no label code");
  const fee = order.fee !== undefined && order.fee !== null && order.fee !== ""
    ? parseCarrierFeeVnd(order.fee, "GHTK order fee")
    : undefined;
  const by = dayOf(order.estimated_deliver_time ?? order.deliver_date);
  return {
    code,
    id: code,
    ...(fee !== undefined ? { fee } : {}),
    ...(by ? { by } : {}),
  };
}

export function createGhtkAdapter({ token, clientSource, baseUrl = GHTK_PROD, allowLoopback = false, post }: GhtkConfig): Adapter {
  if (typeof token !== "string" || !token.trim()) {
    throw new Refused("GHTK API token is required");
  }
  const safeBase = assertGhtkBaseUrl(baseUrl, allowLoopback);
  const headers: Record<string, string> = {
    Token: token.trim(),
    ...(clientSource?.trim() ? { "X-Client-Source": clientSource.trim() } : {}),
  };
  const check = (res: Record<string, unknown>, op: string) => {
    if (res.success !== true) throw new Refused(`GHTK ${op}: ${String(res.message ?? "failed")}`);
    return res;
  };
  const checkVnd = (one: Ask) => {
    assertValidCarrierAsk(one, "VND");
  };

  return {
    async price(one) {
      checkVnd(one);
      const from = namesOf(one.from);
      const to = namesOf(one.to);
      const qs = new URLSearchParams({
        pick_province: from.province,
        pick_district: from.district,
        pick_ward: from.ward,
        pick_address: one.from.place,
        province: to.province,
        district: to.district,
        ward: to.ward,
        address: one.to.place,
        weight: String(Math.max(1, Math.round(one.grams))),
        value: String(one.worth),
        transport: "road",
        deliver_option: "none",
      });
      const body = check(await askCarrier(post, `${safeBase}/services/shipment/fee?${qs}`, { method: "GET", headers }), "price");
      const feeObj = (body.fee ?? {}) as Record<string, unknown>;
      if (feeObj.delivery === false) throw new Refused("GHTK does not deliver to this address");
      const baseFee = parseCarrierFeeVnd(feeObj.fee, "GHTK fee");
      const insuranceFee = feeObj.insurance_fee === undefined || feeObj.insurance_fee === null
        ? 0
        : parseCarrierFeeVnd(feeObj.insurance_fee, "GHTK insurance_fee");
      const cents = baseFee + insuranceFee;
      if (!Number.isSafeInteger(cents)) throw new Refused("GHTK returned invalid fee");
      return { cents, currency: "VND" };
    },

    async make(one) {
      checkVnd(one);
      const from = namesOf(one.from);
      const to = namesOf(one.to);
      const itemWeightKg = Math.max(0.1, one.grams / 1000 / Math.max(1, one.lines.length));
      const body = check(
        await askCarrier(post, `${safeBase}/services/shipment/order`, {
          method: "POST",
          headers,
          does: true,
          body: {
            products: one.lines.map(({ words, count }) => ({
              name: words.slice(0, 200),
              quantity: count,
              weight: itemWeightKg,
            })),
            order: {
              id: one.number,
              pick_name: one.from.name,
              pick_tel: one.from.phone ?? "",
              pick_address: one.from.place,
              pick_province: from.province,
              pick_district: from.district,
              pick_ward: from.ward,
              name: one.to.name,
              tel: one.to.phone ?? "",
              address: one.to.place,
              province: to.province,
              district: to.district,
              ward: to.ward,
              hamlet: "Khác",
              is_freeship: one.theyPay ? 0 : 1,
              pick_money: one.cod,
              value: one.worth,
              total_weight: Math.max(0.01, one.grams / 1000),
              note: one.note ?? "",
              transport: "road",
            },
          },
        }),
        "make",
      );
      return toMade((body.order ?? {}) as Record<string, unknown>);
    },

    async find(number) {
      if (typeof number !== "string" || !number.trim()) throw new Refused("GHTK partner order number is required");
      const body = await askCarrier(
        post,
        `${safeBase}/services/shipment/v2/partner_id:${encodeURIComponent(number)}`,
        { method: "GET", headers },
      );
      if (body.success === true && body.order && typeof body.order === "object") {
        return toMade(body.order as Record<string, unknown>);
      }
      if (body.success === false) return undefined;
      throw new Refused("GHTK find returned an unreadable answer");
    },

    async cancel(id) {
      if (typeof id !== "string" || !id.trim()) throw new Refused("GHTK tracking label is required");
      check(
        await askCarrier(post, `${safeBase}/services/shipment/cancel/${encodeURIComponent(id)}`, {
          method: "POST",
          headers,
          body: {},
          does: true,
        }),
        "cancel",
      );
    },

    async ask(id): Promise<Heard> {
      if (typeof id !== "string" || !id.trim()) throw new Refused("GHTK tracking label is required");
      const body = check(
        await askCarrier(post, `${safeBase}/services/shipment/v2/${encodeURIComponent(id)}`, { method: "GET", headers }),
        "ask",
      );
      const order = (body.order ?? {}) as Record<string, unknown>;
      const returnedLabel = String(order.label_id ?? order.label ?? "").trim();
      if (returnedLabel && returnedLabel !== id) {
        throw new Refused(`GHTK status response tracking mismatch: expected ${id}, got ${returnedLabel}`);
      }
      const norm = normalizeGhtkStatus(order.status);
      if (norm.invalid) {
        throw new Refused(`GHTK returned malformed status code: ${String(order.status)}`);
      }
      const on = dayOf(order.modified);
      return {
        code: id,
        said: typeof order.status_text === "string" && order.status_text.trim() ? order.status_text : norm.code,
        ...(norm.state ? { to: norm.state } : {}),
        ...(on ? { on } : {}),
      };
    },
  };
}

/** Read a GHTK webhook payload without moving state on unmapped internal report codes or invalid statuses. */
export function readGhtkWebhook(body: unknown): Heard[] {
  if (!body || typeof body !== "object") return [];
  const data = body as Record<string, unknown>;
  const code = String(data.label_id ?? data.label ?? data.partner_id ?? "").trim();
  const norm = normalizeGhtkStatus(data.status_id);
  if (!code || norm.invalid) return [];
  const on = dayOf(data.action_time);
  const why = typeof data.reason === "string" && data.reason ? data.reason : undefined;
  return [{ code, said: norm.code, ...(norm.state ? { to: norm.state } : {}), ...(on ? { on } : {}), ...(why ? { why } : {}) }];
}

/** Reconcile a GHTK COD remittance sheet using whole-VND bigint rules. */
export function reconcileGhtkCod(rows: readonly GhtkRow[], booking: Booking, expected?: ReadonlyMap<string, bigint>) {
  return reconcileCod(ghtkCod, rows, booking, expected);
}
