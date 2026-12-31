// origin: a partner's rules, taken over as code. A short link that remembers what it was for. It leads to a page of ours and to nowhere else: another house,
// a name that only looks like ours, or a name and a word before the address are refused. Its taps are counted by day, and nobody is counted by name.
import type { Net, Route, RouteFor, Touch } from '../base/model.ts'
import { touchIn } from './touch.ts'

/** Short enough to be read off a poster; without what is easily taken for something else. */
const SIGNS = '23456789abcdefghjkmnpqrstuvwxyz', LONG = 7
export const ROUTE = /^[2-9a-hjkmnp-z]{7}$/
export const newCode = (): string => Array.from(crypto.getRandomValues(new Uint32Array(LONG)), (one) => SIGNS[one % SIGNS.length]).join('')
export const FORS: readonly RouteFor[] = ['advert', 'post', 'paper', 'window', 'person', 'other']
export type WrongRoute = 'name' | 'far' | 'to' | 'code' | 'twice'
/** A page of ours, as a path. From a whole address only when it is on this very house, with nothing before its name. */
export function pathOf(said: string, houses: readonly string[]): string | undefined {
  const words = said.trim(), own = 'https://own.invalid'; if (!words || /[\u0000-\u0020\\]/.test(words)) return
  let to: URL; try { to = new URL(words, own) } catch { return }
  if (to.username || to.password) return
  if (to.origin !== own && !(to.protocol === 'https:' && houses.some((one) => one.toLowerCase() === to.host))) return
  return `${to.pathname}${to.search}`.slice(0, 500)
}
/** Pages anybody may open: the shop, and what stands at an address of its own. */
export const isOut = (path: string): boolean => /^\/(h|jobs|n|s|o|shops\/[a-z0-9-]+)(\/|\?|$)/.test(path) && !/(^|\/)\.\.?(\/|$)/.test(decodeURI(path.split('?')[0]!))
export function wrongRoute(one: Pick<Route, 'name' | 'to' | 'code'>, others: readonly Pick<Route, 'id' | 'code'>[] = [], id = ''): WrongRoute | undefined {
  if (!one.name.trim() || one.name.length > 100) return 'name'
  if (!ROUTE.test(one.code)) return 'code'
  if (others.some((each) => each.code === one.code && each.id !== id)) return 'twice'
  if (one.to === 'chat') return
  let out = false; try { out = one.to.startsWith('/') && pathOf(one.to, []) === one.to && isOut(one.to) } catch { /* it is no address */ }
  return out ? undefined : one.to.startsWith('/') ? 'to' : 'far'
}
export const routeHref = (code: string) => `/r/${code}`
/** Pressing a link is one time they came, and says which link. */
export const touchOf = (route: Pick<Route, 'id' | 'net'>, now: number): Touch => ({ at: now, route: route.id, ...(route.net ? { net: route.net } : {}) })

/** Machines that look at a link to draw a card of it. They are shown the way, and not counted. */
export const isMachine = (agent: string | null | undefined): boolean => !agent || /bot\b|crawl|spider|preview|facebookexternalhit|facebot|whatsapp|telegram|slack|discord|skype|embedly|curl|wget|python|headless|monitor|okhttp|java\//i.test(agent)
export const tapsIn = (route: Pick<Route, 'taps'>, from = '', until = '9'): number => Object.entries(route.taps ?? {}).reduce((n, [day, many]) => (day >= from && day <= until ? n + many : n), 0)
/** The taps of so many days are kept day by day; what is older is one figure under its month. */
const DAYS = 120
export function tapped(taps: Record<string, number> | undefined, day: string, many: number, first: string): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [at, n] of Object.entries({ ...taps, [day]: (taps?.[day] ?? 0) + many })) { const key = at.length > 7 && at < first ? at.slice(0, 7) : at; out[key] = (out[key] ?? 0) + n }
  return Object.fromEntries(Object.entries(out).sort(([a], [z]) => (a < z ? -1 : 1)))
}
export const KEEPS_DAYS = DAYS

/** A chat that a link opened begins with these words: its code in brackets says which link it was. The words are theirs to change; the code is looked for wherever it stands. */
export const chatWords = (hello: string, code: string) => `${hello} (${code})`
export function codeIn(words: string, routes: readonly Pick<Route, 'id' | 'code' | 'net' | 'to'>[]): Pick<Route, 'id' | 'net'> | undefined {
  for (const [, code] of words.matchAll(/\(([2-9a-hjkmnp-z]{7})\)/gi)) { const one = routes.find((each) => each.code === code!.toLowerCase()); if (one) return one }
}
/** What WhatsApp says beside the first message of somebody who pressed an advert there. */
export function touchFrom(referral: { source_id?: unknown; source_type?: unknown; headline?: unknown; source_url?: unknown } | undefined, now: number): Touch | undefined {
  if (!referral) return
  const text = (said: unknown) => (typeof said === 'string' ? said : ''), search = new URLSearchParams({ ad_id: text(referral.source_id), utm_content: text(referral.headline), utm_medium: text(referral.source_type) }), one = touchIn(search, now); if (!one) return
  const { content, ...rest } = one, net: Net = /instagram\./i.test(text(referral.source_url)) ? 'instagram' : 'facebook'
  return { ...rest, net, ...(content ? { title: content } : {}) }
}
