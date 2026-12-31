// origin: a partner's carrier, taken over. GHN in Vietnam, by its public API v2 (api.ghn.vn/home/docs/detail): a token and the number of the shop. It knows a
// place by "district:ward", takes whole đồng, and insures five million at most.
import type { ParcelState } from '../../base/model.ts'
import { ask, dayOf, Refused, type Adapter, type Made, type Post, type Spot } from './adapter.ts'

export const GHN = 'https://online-gateway.ghn.vn/shiip/public-api', GHN_TRIAL = 'https://dev-online-gateway.ghn.vn/shiip/public-api'
const LIGHT = 2, INSURED = 5_000_000
/** Damaged, lost and "exception" are not here: somebody has to look. */
export const GHN_SAYS: Record<string, ParcelState> = {
  ready_to_pick: 'made', picking: 'made', money_collect_picking: 'made', picked: 'taken', storing: 'taken', transporting: 'taken', sorting: 'taken',
  delivering: 'out', money_collect_delivering: 'out', delivery_fail: 'out', delivered: 'over', cancel: 'off',
  waiting_to_return: 'back', return: 'back', return_transporting: 'back', return_sorting: 'back', returning: 'back', return_fail: 'back', returned: 'back',
}
type Any = Record<string, unknown>
export function ghn({ token, shop, post, base = GHN }: { token: string; shop: string; post: Post; base?: string }): Adapter {
  const call = async (path: string, body: unknown, does = false): Promise<Any> => { const got = await ask(post, `${base}${path}`, { headers: { Token: token, ShopId: shop }, body, does }); if (got.code !== 200) throw new Refused(String(got.message ?? got.code)); return (got.data ?? {}) as Any }
  const where = ({ code = '' }: Spot) => { const [district, ward] = code.split(':'); if (!ward || !Number(district)) throw new Refused('GHN needs the district and the ward'); return { to_district_id: Number(district), to_ward_code: ward } }
  const box = (one: Parameters<Adapter['price']>[0]) => { if (one.currency !== 'VND') throw new Refused('GHN takes đồng only'); const [length, width, height] = one.size ?? [10, 10, 10]; return { weight: Math.max(1, Math.round(one.grams)), length, width, height, insurance_value: Math.min(one.worth, INSURED), service_type_id: LIGHT, ...where(one.to) } }
  const made = (one: Any): Made => { const fee = Number(one.total_fee), by = dayOf(one.expected_delivery_time); return { code: String(one.order_code), id: String(one.order_code), ...(one.total_fee !== undefined && Number.isFinite(fee) ? { fee } : {}), ...(by ? { by } : {}) } }
  return {
    async price(one) {
      const said = await call('/v2/shipping-order/fee', { ...box(one), cod_value: one.cod }), cents = Number(said.total); if (!Number.isSafeInteger(cents)) throw new Refused('GHN said no price')
      // The day is good to know; the price stands without it.
      const by = dayOf((await call('/v2/shipping-order/leadtime', { service_id: 0, service_type_id: LIGHT, ...where(one.to) }).catch((): Any => ({}))).leadtime)
      return { cents, currency: 'VND', ...(by ? { by } : {}) }
    },
    make: async (one) => made(await call('/v2/shipping-order/create', { ...box(one), payment_type_id: one.theyPay ? 2 : 1, required_note: 'CHOXEMHANGKHONGTHU', client_order_code: one.number, to_name: one.to.name, to_phone: one.to.phone ?? '', to_address: one.to.place, cod_amount: one.cod, note: one.note ?? '', items: one.lines.map(({ words, count }) => ({ name: words.slice(0, 200), quantity: count })) }, true)),
    async find(number) { try { const one = await call('/v2/shipping-order/detail-by-client-code', { client_order_code: number }); return one.order_code ? made(one) : undefined } catch (error) { if (error instanceof Refused && /không tồn tại|not found|not exist/i.test(error.message)) return undefined; throw error } },
    async cancel(id) { const said = await call('/v2/switch-status/cancel', { order_codes: [id] }, true) as unknown, one = Array.isArray(said) ? (said as Any[]).find((each) => each.order_code === id) : undefined; if (one?.result === false) throw new Refused(String(one.message ?? 'GHN did not call it off')) },
    async ask(id) { const one = await call('/v2/shipping-order/detail', { order_code: id }), said = String(one.status ?? ''), log = Array.isArray(one.log) ? (one.log as Any[]).at(-1) : undefined, on = dayOf(log?.updated_date ?? one.updated_date); return { code: id, said, ...(GHN_SAYS[said] ? { to: GHN_SAYS[said] } : {}), ...(on ? { on } : {}) } },
  }
}
