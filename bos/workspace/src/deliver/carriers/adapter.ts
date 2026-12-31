// origin: a partner's rules, taken over. One shape for every carrier: what it would cost, make a parcel, find it again by our number, call it off, ask how it
// is. Whoever calls brings the key and the way out (`Post`): nothing here knows either. A carrier that did not answer may have done it all the same, so a
// parcel is looked for by our number before it is ever made a second time.
import type { ParcelState } from '../../base/model.ts'

export interface Spot { name: string; phone?: string; place: string; /** What the carrier calls that ward or district. */ code?: string; city?: string; state?: string; zip?: string; country?: string }
export interface Ask { /** Our number: the carrier keeps it beside theirs. */ number: string; to: Spot; from: Spot; /** Whole cents. */ cod: number; worth: number; currency: string; grams: number; /** Centimetres. */ size?: [number, number, number]; /** Whoever gets it pays for bringing it. */ theyPay?: boolean; note?: string; lines: { words: string; count: number }[] }
export interface Price { cents: number; currency: string; /** The day they mean to be there. */ by?: string }
export interface Made { code: string; fee?: number; by?: string; /** Theirs to ask by, when that is not the code. */ id?: string; label?: string }
/** `to` is left out for a word we do not know: it is shown to somebody and moves nothing. */
export interface Heard { code: string; to?: ParcelState; said: string; on?: string; why?: string }
export interface Adapter { price(ask: Ask): Promise<Price>; make(ask: Ask): Promise<Made>; find(number: string): Promise<Made | undefined>; cancel(id: string): Promise<void>; ask(id: string): Promise<Heard> }

export type Post = (url: string, init: { method: 'GET' | 'POST'; headers: Record<string, string>; body?: string; signal: AbortSignal }) => Promise<Pick<Response, 'ok' | 'status' | 'text'>>
/** They said no, in their words. */
export class Refused extends Error { readonly status: number; constructor(words: string, status = 0) { super(words); this.status = status } }
/** Nobody knows whether they did it. */
export class Unsure extends Error {}

const WAIT = 15_000
/** One question. A line that breaks while something is being made or called off is `Unsure`; while only asking it is a no. */
export async function ask(post: Post, url: string, { method = 'POST', headers, body, does }: { method?: 'GET' | 'POST'; headers: Record<string, string>; body?: unknown; /** It changes something there. */ does?: boolean }): Promise<Record<string, unknown>> {
  let got: Awaited<ReturnType<Post>>, text: string
  try { got = await post(url, { method, headers: { accept: 'application/json', ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(WAIT) }); text = await got.text() } catch { const words = `${new URL(url).host} did not answer`; throw does ? new Unsure(words) : new Refused(words) }
  let said: unknown; try { said = text ? JSON.parse(text) : {} } catch { said = undefined }
  const one = said && typeof said === 'object' && !Array.isArray(said) ? (said as Record<string, unknown>) : undefined
  if (!got.ok) { if (does && got.status >= 500) throw new Unsure(`${got.status}`); throw new Refused(wordsOf(one) ?? `${got.status}`, got.status) }
  if (!one) { if (does) throw new Unsure('no answer that can be read'); throw new Refused('no answer that can be read', got.status) }
  return one
}
const wordsOf = (one: Record<string, unknown> | undefined): string | undefined => { const said = one?.message ?? (one?.error as { message?: unknown } | undefined)?.message ?? one?.error; return typeof said === 'string' ? said.slice(0, 300) : undefined }
/** Made once, however often it is asked. */
export async function makeOnce(by: Adapter, one: Ask): Promise<Made> {
  const had = await by.find(one.number); if (had) return had
  try { return await by.make(one) } catch (error) { if (!(error instanceof Unsure)) throw error; const found = await by.find(one.number); if (found) return found; throw error }
}
export interface Offer { id: string; price?: Price; wrong?: string }
/** The cheapest and the soonest of those that answered; two alike are both. */
export function best(offers: readonly Offer[]): { cheapest: Set<string>; soonest: Set<string> } {
  const said = offers.filter((one) => one.price), least = Math.min(...said.map((one) => one.price!.cents)), days = said.flatMap((one) => (one.price!.by ? [one.price!.by] : [])).sort()
  return { cheapest: new Set(said.filter((one) => one.price!.cents === least).map((one) => one.id)), soonest: new Set(said.filter((one) => one.price!.by && one.price!.by === days[0]).map((one) => one.id)) }
}
export const dayOf = (value: unknown): string | undefined => { const text = typeof value === 'number' ? new Date(value < 1e12 ? value * 1000 : value).toISOString() : typeof value === 'string' ? value : ''; return /^\d{4}-\d{2}-\d{2}/.exec(text)?.[0] }
