// origin: a partner's rules, taken over as code. Where an order came from, tried from the top: what somebody said, what the order itself carries (its link, its
// evening, its marketplace), then what is known of the same customer. What a person said goes before anything worked out; when the link says the same more
// closely, the link says which advert. Nothing fits: nobody knows, and that is said too.
import type { World } from '../base/line.ts'
import type { Advert, Came, Net, Order, Route, Touch } from '../base/model.ts'
import { HEARD } from '../till/heard.ts'
import { bothOf, lastOf } from './touch.ts'

type Here = Pick<World, 'all' | 'one'>
/** `said`: a person's word. `known`: the order carries it. `guess`: worked out from the same customer. `none`: nobody knows. */
export type How = 'said' | 'known' | 'guess' | 'none'
export interface From { how: How; advert?: string; route?: string; pitch?: string; net?: Net; /** The campaign its address named, when no advert of ours is called so. */ campaign?: string; /** What the network calls the advert. */ title?: string; word?: string; evening?: string; market?: string; /** When they came. */ at?: number }
/** After so many days an order is not put down to a link any more. */
export const WINDOW = 30
const DAY = 86_400_000, NOBODY: From = { how: 'none' }
/** Which of the two times they came counts. */
export type Counts = 'last' | 'first'

const SOCIAL: readonly Net[] = ['facebook', 'instagram', 'tiktok', 'x', 'youtube'], VIDEO: readonly Net[] = ['tiktok', 'youtube', 'instagram', 'facebook']
/** The word and the link say the same, so the link may say it more closely. */
function agrees(word: string, one: From, route: Route | undefined): boolean {
  if (word === 'paper') return !!one.advert || route?.for === 'paper'
  if (word === 'passing') return route?.for === 'window'
  if (word === 'friend') return route?.for === 'person'
  return !!one.net && (word === 'social' ? SOCIAL.includes(one.net) : word === 'video' ? VIDEO.includes(one.net) : word === 'search' && one.net === 'google')
}
export interface Reader { of(order: Order): From; touch(touch: Touch): Omit<From, 'how'> }
/** Reads the adverts, links and talks once, then answers for any number of orders. */
export function sourcesOf(here: Here, counts: Counts = 'last', windowDays = WINDOW): Reader {
  const adverts = here.all('advert'), called = new Map<string, Advert[]>(), byAd = new Map<string, Advert[]>(), theirs = new Map<string, Came[]>(), key = (name: string) => name.normalize('NFC').trim().toLowerCase()
  for (const one of adverts) { called.set(key(one.name), [...(called.get(key(one.name)) ?? []), one]); for (const id of one.ads ?? []) byAd.set(id.trim(), [...(byAd.get(id.trim()) ?? []), one]) }
  for (const one of here.all('thread')) if (one.came && one.row) theirs.set(one.row, [...(theirs.get(one.row) ?? []), one.came])
  /** The one advert of that name; two of one name are told apart by their network, or not at all. */
  const named = (campaign: string, net: Net | undefined): Advert | undefined => { const all = called.get(key(campaign)) ?? [], some = net ? all.filter((one) => one.net === net) : all; return some.length === 1 ? some[0] : all.length === 1 && !net ? all[0] : undefined }
  const touch = (one: Touch): Omit<From, 'how'> => {
    const ids = one.ad ? byAd.get(one.ad)?.filter(ad => !one.net || one.net === ad.net) : undefined
    const route = here.one('route', one.route), advert = here.one('advert', route?.advert) ?? (ids?.length === 1 ? ids[0] : undefined) ?? (one.campaign ? named(one.campaign, one.net) : undefined), net = advert?.net ?? route?.net ?? one.net, title = one.title ?? undefined
    return { at: one.at, ...(advert ? { advert: advert.id } : {}), ...(route ? { route: route.id, ...(route.pitch ? { pitch: route.pitch } : {}) } : {}), ...(net ? { net } : {}), ...(!advert && one.campaign ? { campaign: one.campaign } : !advert && !net && one.source ? { campaign: one.source } : {}), ...(!advert && title ? { title } : {}) }
  }
  const says = (one: Omit<From, 'how'>) => !!(one.advert || one.route || one.net || one.campaign || one.title)
  const inTime = (one: Touch, order: Order) => one.at <= order.at + 60_000 && order.at - one.at <= windowDays * DAY
  const pick = (came: Came | undefined, order: Order): Omit<From, 'how'> | undefined => { if (!came) return; const all = [came.first, lastOf(came)].filter((one) => inTime(one, order)), one = counts === 'first' ? all[0] : all.at(-1), read = one && touch(one); return read && says(read) ? read : undefined }
  return { touch, of(order) {
    const own = pick(order.came, order), talk = here.one('thread', order.placed?.thread ?? order.thread)?.came, known = own ? undefined : pick(bothOf([...(talk ? [talk] : []), ...(order.row ? [here.one('row', order.row)?.came, ...(theirs.get(order.row) ?? [])] : [])]), order)
    const read: From | undefined = order.evening ? { how: 'known', evening: order.evening.id, ...(here.one('evening', order.evening.id)?.net ? { net: here.one('evening', order.evening.id)!.net! } : {}) } : order.market ? { how: 'known', market: order.market.at } : own ? { how: 'known', ...own } : known ? { how: 'guess', ...known } : undefined
    // Somebody wrote down which advert it was.
    const named = here.one('advert', order.quote?.advert); if (named) return { how: 'said', advert: named.id, net: named.net }
    if (!order.heard) return read ?? NOBODY
    return read && agrees(order.heard, read, here.one('route', read.route)) ? { ...read, how: 'said', word: order.heard } : { how: 'said', word: order.heard }
  } }
}

/** The way somebody came, as one word: a network, or how they heard of us. Empty when nobody knows. */
export function channelIn(one: From, route: Pick<Route, 'for'> | undefined): string {
  if (one.how === 'none') return ''
  if (one.evening) return 'evening'
  if (one.net) return one.net
  if (one.market) return 'market'
  if (one.word) return one.word
  return route ? { advert: 'paper', post: 'social', paper: 'paper', window: 'passing', person: 'friend', other: 'link' }[route.for] : 'link'
}
export const isHeard = (word: string): boolean => (HEARD as readonly string[]).includes(word)
