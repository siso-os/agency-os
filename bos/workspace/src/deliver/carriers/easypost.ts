// origin: siso build, by the public docs (docs.easypost.com). EasyPost speaks to a hundred carriers over the world. A parcel is a shipment first, which costs
// nothing and says the prices; buying one of them makes it. It weighs in ounces and writes money as words.
import { minorDigits } from '@siso-blocks/bos'
import type { ParcelState } from '../../base/model.ts'
import { ask, dayOf, Refused, type Adapter, type Ask, type Made, type Post, type Spot } from './adapter.ts'

export const EASYPOST = 'https://api.easypost.com/v2'
/** `available_for_pickup` waits for them at a counter: still under way. `failure`, `error` and `unknown` move nothing. */
export const EASYPOST_SAYS: Record<string, ParcelState> = { pre_transit: 'made', in_transit: 'taken', out_for_delivery: 'out', available_for_pickup: 'out', delivered: 'over', return_to_sender: 'back', cancelled: 'off' }
type Any = Record<string, unknown>
interface Rate { id: string; rate: string; currency: string; delivery_days?: number | null }
const OUNCE = 28.349523125
export function easypost({ key, post, base = EASYPOST, now = Date.now }: { key: string; post: Post; base?: string; now?: () => number }): Adapter {
  const call = (path: string, { method = 'POST' as 'GET' | 'POST', body, does }: { method?: 'GET' | 'POST'; body?: unknown; does?: boolean } = {}): Promise<Any> => ask(post, `${base}${path}`, { method, headers: { authorization: `Basic ${btoa(`${key}:`)}` }, body, does })
  const cents = (words: string, currency: string) => Math.round(Number(words) * 10 ** minorDigits(currency)), words = (n: number, currency: string) => (n / 10 ** minorDigits(currency)).toFixed(minorDigits(currency))
  const spot = ({ name, phone, place, city, state, zip, country }: Spot) => { if (!country || !(zip || city)) throw new Refused('EasyPost needs the town or the postcode, and the country'); const [street1, ...rest] = place.split('\n').map((one) => one.trim()).filter(Boolean); return { name, street1, ...(rest.length ? { street2: rest.join(', ') } : {}), city, state, zip, country, phone } }
  const begin = (one: Ask) => { const [length, width, height] = (one.size ?? [20, 15, 10]).map((cm) => Math.round((cm / 2.54) * 10) / 10); return call('/shipments', { does: true, body: { shipment: { reference: one.number, to_address: spot(one.to), from_address: spot(one.from), parcel: { length, width, height, weight: Math.max(0.1, Math.round((one.grams / OUNCE) * 10) / 10) }, options: { currency: one.currency, ...(one.cod ? { cod_amount: words(one.cod, one.currency), cod_method: 'CASH' } : {}) } } } }) }
  // Prices in another money cannot be laid side by side, so only ours count.
  const least = (said: Any, currency: string): Rate => { const one = ((said.rates ?? []) as Rate[]).filter((each) => each.currency === currency && Number.isFinite(Number(each.rate))).sort((a, z) => Number(a.rate) - Number(z.rate))[0]; if (!one) throw new Refused('EasyPost said no price for this'); return one }
  const madeOf = (said: Any): Made | undefined => { const rate = said.selected_rate as Rate | null | undefined, label = (said.postage_label as { label_url?: string } | null | undefined)?.label_url; return said.tracking_code ? { code: String(said.tracking_code), id: String(said.id), ...(rate ? { fee: cents(rate.rate, rate.currency) } : {}), ...(label ? { label } : {}) } : undefined }
  return {
    async price(one) { const rate = least(await begin(one), one.currency), days = rate.delivery_days; return { cents: cents(rate.rate, rate.currency), currency: rate.currency, ...(days ? { by: dayOf(now() + days * 86_400_000) } : {}) } },
    async make(one) { const said = await begin(one), rate = least(said, one.currency), bought = madeOf(await call(`/shipments/${encodeURIComponent(String(said.id))}/buy`, { body: { rate: { id: rate.id } }, does: true })); if (!bought) throw new Refused('EasyPost gave no number'); return bought },
    // Begun and never bought is not made.
    async find(number) { try { return madeOf(await call(`/shipments/${encodeURIComponent(number)}`, { method: 'GET' })) } catch (error) { if (error instanceof Refused && error.status === 404) return undefined; throw error } },
    async cancel(id) { const said = await call(`/shipments/${encodeURIComponent(id)}/refund`, { does: true }); if (said.refund_status === 'rejected') throw new Refused('EasyPost did not call it off') },
    async ask(id) { const one = await call(`/shipments/${encodeURIComponent(id)}`, { method: 'GET' }), tracker = (one.tracker ?? {}) as Any, last = ((tracker.tracking_details ?? []) as Any[]).at(-1), said = String(tracker.status ?? one.status ?? ''), on = dayOf(last?.datetime ?? tracker.updated_at); return { code: String(one.tracking_code ?? ''), said, ...(EASYPOST_SAYS[said] ? { to: EASYPOST_SAYS[said] } : {}), ...(on ? { on } : {}), ...(last?.message ? { why: String(last.message) } : {}) } },
  }
}
