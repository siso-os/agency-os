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
export class Refused extends Error { readonly status: number; constructor(words: string, status = 0) { super(words); this.name = 'Refused'; this.status = status } }
/** Nobody knows whether they did it. */
export class Unsure extends Error { constructor(words?: string) { super(words); this.name = 'Unsure' } }

export interface CarrierHostPolicy {
  readonly allowedHosts: readonly string[]
  /** Opt-in ONLY for offline local HTTP test servers (127.0.0.1 / localhost / [::1]). Defaults to false. */
  readonly allowLoopback?: boolean
}

export const CARRIER_ALLOWED_HOSTS: Readonly<Record<'ghn' | 'easypost' | 'ghtk' | 'vtp', readonly string[]>> = {
  ghn: ['online-gateway.ghn.vn', 'dev-online-gateway.ghn.vn'],
  easypost: ['api.easypost.com'],
  ghtk: ['services.giaohangtietkiem.vn', 'services-staging.ghtklab.com'],
  vtp: ['partner.viettelpost.vn'],
}

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]'])
const IPV4_LITERAL = /^\d{1,3}(?:\.\d{1,3}){3}$/
const NUMERIC_OR_HEX_HOST = /^(?:0x[0-9a-f]+|\d+)$/i

function isPrivateOrRawIpHost(hostname: string): boolean {
  const bare = hostname.startsWith('[') && hostname.endsWith(']') ? hostname.slice(1, -1) : hostname
  if (LOOPBACK_HOSTS.has(bare) || NUMERIC_OR_HEX_HOST.test(bare) || bare.includes(':')) return true
  if (IPV4_LITERAL.test(bare)) return true
  return false
}

/** Fail-closed SSRF validator for carrier API base URLs (HTTPS + exact allowlisted hostnames only unless allowLoopback is set). */
export function assertCarrierBaseUrl(rawUrl: string, policy: CarrierHostPolicy): string {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) throw new Refused('Carrier base URL is required')
  const trimmed = rawUrl.trim()
  if (/[\u0000-\u001f\u007f\s]/.test(trimmed)) throw new Refused('Carrier base URL contains illegal characters')
  let parsed: URL
  try { parsed = new URL(trimmed) } catch { throw new Refused(`Invalid carrier base URL: ${trimmed}`) }
  if (parsed.username || parsed.password) throw new Refused('Carrier base URL must not contain embedded credentials')
  if (parsed.search || parsed.hash) throw new Refused('Carrier base URL must not contain query parameters or fragments')
  const host = parsed.hostname.toLowerCase().replace(/\.$/, '')
  if (!host) throw new Refused('Carrier base URL is missing a hostname')

  const isLoopback = LOOPBACK_HOSTS.has(host) || LOOPBACK_HOSTS.has(`[${host}]`)
  if (isLoopback) {
    if (!policy.allowLoopback) throw new Refused(`Carrier host ${host} is blocked (loopback not allowed)`)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Refused(`Unsupported protocol ${parsed.protocol}`)
    return trimmed.replace(/\/+$/, '')
  }

  if (parsed.protocol !== 'https:') throw new Refused(`Carrier base URL must use HTTPS (got ${parsed.protocol})`)
  if (parsed.port && parsed.port !== '443') throw new Refused(`Carrier base URL must use default HTTPS port 443 (got ${parsed.port})`)
  if (isPrivateOrRawIpHost(host)) throw new Refused(`Carrier host ${host} is blocked by SSRF policy`)
  const allowSet = new Set(policy.allowedHosts.map((one) => one.toLowerCase()))
  if (!allowSet.has(host)) throw new Refused(`Carrier host ${host} is not in the allowlist`)
  return trimmed.replace(/\/+$/, '')
}

function rethrowNormalized(error: unknown): never {
  if (error instanceof Refused || error instanceof Unsure) throw error
  if (error instanceof Error) {
    if (error.name === 'Unsure') throw new Unsure(error.message)
    if (error.name === 'Refused') {
      const rawStatus = (error as { status?: unknown }).status
      const status = typeof rawStatus === 'number' ? rawStatus : 0
      throw new Refused(error.message, status)
    }
  }
  throw error
}

/** Normalize errors from regional pack adapters into this module's `Refused` / `Unsure` classes so `makeOnce` and callers see one identity. */
export function normalizeCarrierAdapter(adapter: Adapter): Adapter {
  const wrap = <T>(run: () => Promise<T>): Promise<T> => run().catch(rethrowNormalized)
  return {
    price: (one) => wrap(() => adapter.price(one)),
    make: (one) => wrap(() => adapter.make(one)),
    find: (number) => wrap(() => adapter.find(number)),
    cancel: (id) => wrap(() => adapter.cancel(id)),
    ask: (id) => wrap(() => adapter.ask(id)),
  }
}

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
  try { return await by.make(one) } catch (error) { const unsure = error instanceof Unsure || (error instanceof Error && error.name === 'Unsure'); if (!unsure) throw error; const found = await by.find(one.number); if (found) return found; throw error }
}
export interface Offer { id: string; price?: Price; wrong?: string }
/** The cheapest and the soonest of those that answered; two alike are both. */
export function best(offers: readonly Offer[]): { cheapest: Set<string>; soonest: Set<string> } {
  const said = offers.filter((one) => one.price), least = Math.min(...said.map((one) => one.price!.cents)), days = said.flatMap((one) => (one.price!.by ? [one.price!.by] : [])).sort()
  return { cheapest: new Set(said.filter((one) => one.price!.cents === least).map((one) => one.id)), soonest: new Set(said.filter((one) => one.price!.by && one.price!.by === days[0]).map((one) => one.id)) }
}
export const dayOf = (value: unknown): string | undefined => { const text = typeof value === 'number' ? new Date(value < 1e12 ? value * 1000 : value).toISOString() : typeof value === 'string' ? value : ''; return /^\d{4}-\d{2}-\d{2}/.exec(text)?.[0] }
