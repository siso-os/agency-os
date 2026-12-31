// GHTK (Giao Hàng Tiết Kiệm) carrier adapter matching Agency OS `deliver/carriers/adapter.ts`.
// API docs: https://docs.giaohangtietkiem.vn
// Scars carried forward:
//   - Addresses go by NAME (province / optional district / ward); legacy district encoded as "district:ward" in `spot.code`.
//   - Status codes 13 (compensation) and internal report stages 45, 49, 123, 127, 128, 410 are NOT order states: left unmapped.
//   - Status 7 (cannot pick up / cancelled before pickup) -> `off`; 9/11/20/21/26 -> `back`.
//   - Fee quote adds `fee + insurance_fee` and refuses when `fee.delivery === false`.
import { ghtk as ghtkCod, reconcileCod, type Booking, type GhtkRow } from "../cod-carriers.ts";
import { askCarrier, dayOf, Refused, splitCode, type Adapter, type Ask, type Heard, type Made, type ParcelState, type Post, type Spot } from "./shared.ts";

export const GHTK_PROD = "https://services.giaohangtietkiem.vn";
export const GHTK_STAGING = "https://services-staging.ghtklab.com";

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

export interface GhtkConfig {
  token: string;
  clientSource?: string;
  baseUrl?: string;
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
  const code = String(order.label ?? order.label_id ?? "");
  if (!code) throw new Refused("GHTK returned no label code");
  const fee = Number(order.fee);
  const by = dayOf(order.estimated_deliver_time ?? order.deliver_date);
  return {
    code,
    id: code,
    ...(order.fee !== undefined && Number.isFinite(fee) ? { fee } : {}),
    ...(by ? { by } : {}),
  };
}

export function createGhtkAdapter({ token, clientSource, baseUrl = GHTK_PROD, post }: GhtkConfig): Adapter {
  const headers: Record<string, string> = {
    Token: token,
    ...(clientSource ? { "X-Client-Source": clientSource } : {}),
  };
  const check = (res: Record<string, unknown>, op: string) => {
    if (res.success !== true) throw new Refused(`GHTK ${op}: ${String(res.message ?? "failed")}`);
    return res;
  };
  const checkVnd = (one: Ask) => {
    if (one.currency !== "VND") throw new Refused("GHTK takes VND only");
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
      const body = check(await askCarrier(post, `${baseUrl}/services/shipment/fee?${qs}`, { method: "GET", headers }), "price");
      const feeObj = (body.fee ?? {}) as Record<string, unknown>;
      if (feeObj.delivery === false) throw new Refused("GHTK does not deliver to this address");
      const cents = Number(feeObj.fee ?? 0) + Number(feeObj.insurance_fee ?? 0);
      if (!Number.isSafeInteger(cents)) throw new Refused("GHTK returned invalid fee");
      return { cents, currency: "VND" };
    },

    async make(one) {
      checkVnd(one);
      const from = namesOf(one.from);
      const to = namesOf(one.to);
      const itemWeightKg = Math.max(0.1, one.grams / 1000 / Math.max(1, one.lines.length));
      const body = check(
        await askCarrier(post, `${baseUrl}/services/shipment/order`, {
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
      const body = await askCarrier(
        post,
        `${baseUrl}/services/shipment/v2/partner_id:${encodeURIComponent(number)}`,
        { method: "GET", headers },
      );
      if (body.success === true && body.order && typeof body.order === "object") {
        return toMade(body.order as Record<string, unknown>);
      }
      if (body.success === false) return undefined;
      throw new Refused("GHTK find returned an unreadable answer");
    },

    async cancel(id) {
      check(
        await askCarrier(post, `${baseUrl}/services/shipment/cancel/${encodeURIComponent(id)}`, {
          method: "POST",
          headers,
          body: {},
          does: true,
        }),
        "cancel",
      );
    },

    async ask(id): Promise<Heard> {
      const body = check(
        await askCarrier(post, `${baseUrl}/services/shipment/v2/${encodeURIComponent(id)}`, { method: "GET", headers }),
        "ask",
      );
      const order = (body.order ?? {}) as Record<string, unknown>;
      const status = String(order.status ?? "");
      const on = dayOf(order.modified);
      const to = GHTK_STATUS[status];
      return {
        code: id,
        said: typeof order.status_text === "string" ? order.status_text : status,
        ...(to ? { to } : {}),
        ...(on ? { on } : {}),
      };
    },
  };
}

/** Read a GHTK webhook payload without moving state on unmapped internal report codes. */
export function readGhtkWebhook(body: unknown): Heard[] {
  if (!body || typeof body !== "object") return [];
  const data = body as Record<string, unknown>;
  const code = String(data.label_id ?? data.label ?? data.partner_id ?? "");
  const status = data.status_id != null ? String(data.status_id) : "";
  if (!code || !status) return [];
  const to = GHTK_STATUS[status];
  const on = dayOf(data.action_time);
  const why = typeof data.reason === "string" && data.reason ? data.reason : undefined;
  return [{ code, said: status, ...(to ? { to } : {}), ...(on ? { on } : {}), ...(why ? { why } : {}) }];
}

/** Reconcile a GHTK COD remittance sheet using whole-VND bigint rules. */
export function reconcileGhtkCod(rows: readonly GhtkRow[], booking: Booking, expected?: ReadonlyMap<string, bigint>) {
  return reconcileCod(ghtkCod, rows, booking, expected);
}
