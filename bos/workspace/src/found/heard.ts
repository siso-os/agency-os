// origin: siso build. What people said about a thing they bought. Only somebody who bought it can say it: it is the answer to "How was it?" on their order. It stands in the
// shop once they agreed and somebody here read it. One that does not stand there is counted out loud, so a bad one never goes quietly. Pure but for its acts.
import type { Box } from '../base/box.ts'
import type { HowWas, Order } from '../base/model.ts'
import { isOwn } from '../customers/how.ts'
import { calledBy } from '../inbox/threads.ts'
import type { World } from '../base/line.ts'
import type { Goods } from '../shop/goods.ts'

export const MOST_PHOTOS = 3
export interface Review { order: string; who: string; score: number; words: string; photos: string[]; at: number; reply?: string }
export interface Heard { /** Everybody who said how it was, also with nothing but a number. */ n: number; /** Out of five, to one place. */ stars: number; by: [number, number, number, number, number]; shown: Review[]; /** Not read yet; read, and not shown. */ waits: number; held: number }
/** The largest thing on an order: what they were asked about. */
export const thingOf = (one: Pick<Order, 'lines'>): string | undefined => [...one.lines].filter((line) => line.stock).sort((x, y) => y.price * y.count - x.price * x.count)[0]?.stock
/** They wrote something, or put a picture with it, and said that the shop may show it. */
export const offered = (asked: HowWas | undefined): boolean => !!asked?.got && !!asked.score && !!asked.may && !!(asked.words?.trim() || asked.photos?.length)
export const waitsIn = (here: Pick<World, 'all'>): Order[] => here.all('order').filter((one) => offered(one.asked) && !one.asked!.show).sort((a, z) => a.asked!.got! - z.asked!.got!)
export function heardIn(here: Pick<World, 'all'>, goods: Pick<Goods, 'of'>, todayIso = new Date().toISOString().slice(0, 10)): Map<string, Heard> {
  const out = new Map<string, Heard>()
  const consents = here.all('consent')
  const blockedByConsent = (orderId: string, photos: readonly string[]) => {
    const refs = new Set([`order:${orderId}`, ...photos.map((p) => (p.startsWith('kept:') ? `file:${p.slice(5)}` : `file:${p}`))])
    const matched = consents.filter((c) => c.items.some((i) => refs.has(i)))
    if (!matched.length) return false
    return !matched.some((c) => !c.withdrawn && (!c.until || c.until >= todayIso) && (c.uses.includes('review') || c.uses.includes('shop')))
  }
  for (const order of here.all('order')) {
    const asked = order.asked, score = asked?.score, thing = asked?.got && score ? goods.of.get(thingOf(order) ?? '') : undefined; if (!asked || !score || !thing) continue
    const one = out.get(thing.id) ?? { n: 0, stars: 0, by: [0, 0, 0, 0, 0], shown: [], waits: 0, held: 0 }
    one.n += 1; one.by[score - 1]! += 1
    if (offered(asked)) {
      if (!asked.show) one.waits += 1
      else if (!asked.show.yes || blockedByConsent(order.id, asked.photos ?? [])) one.held += 1
      else one.shown.push({ order: order.id, who: calledBy(order.who), score, words: asked.words?.trim() ?? '', photos: asked.photos ?? [], at: asked.got!, ...(asked.reply ? { reply: asked.reply.words } : {}) })
    }
    out.set(thing.id, one)
  }
  for (const one of out.values()) { one.stars = Math.round((10 * one.by.reduce((sum, many, i) => sum + many * (i + 1), 0)) / one.n) / 10; one.shown.sort((a, z) => z.at - a.at) }
  return out
}
export type HeardStop = 'gone' | 'may' | 'why' | 'own' | 'words'
/** Into the shop, or not and why. Whoever sold it does not keep an unhappy one out: somebody else says that. */
export function show(box: Box, id: string, yes: boolean, why = '', now = Date.now()): HeardStop | undefined {
  const order = box.one('order', id), asked = order?.asked; if (!order || !asked?.got) return 'gone'
  const stop = wrongShow(order, yes, why, box.me); if (stop) return stop
  box.patch('order', id, { asked: { ...asked, show: { yes, ...(yes ? {} : { why: why.trim().slice(0, 200) }), by: box.me, at: now } } })
}
export const wrongShow = (order: Pick<Order, 'by' | 'whose' | 'asked'>, yes: boolean, why: string, me: string): HeardStop | undefined => (!offered(order.asked) ? 'may' : yes ? undefined : isOwn(order, me) ? 'own' : why.trim() ? undefined : 'why')
/** What we answer stands under it for everybody. Nothing takes it away again. */
export function reply(box: Box, id: string, words: string, now = Date.now()): HeardStop | undefined {
  const asked = box.one('order', id)?.asked; if (!asked?.got) return 'gone'
  const { reply: _, ...rest } = asked, said = words.trim().slice(0, 1000)
  if (!said && !asked.reply) return 'words'
  box.patch('order', id, { asked: { ...rest, ...(said ? { reply: { words: said, by: box.me, at: now } } : {}) } })
}
/** What the server asks of an edit: their score, their words and their yes are theirs once they are said. */
export function wrongHow(was: Order | null, now: Order, me: string): 'fixed' | 'name' | undefined {
  const had = was?.asked, has = now.asked, same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  if (had?.got && (!has || (['key', 'score', 'words', 'got', 'photos', 'may', 'wrote'] as const).some((key) => !same(had[key], has[key])))) return 'fixed'
  if (has?.show && !same(had?.show, has.show)) return has.show.by !== me ? 'name' : wrongShow(now, has.show.yes, has.show.why ?? '', me) ? 'fixed' : undefined
  if (has?.reply && !same(had?.reply, has.reply)) return has.reply.by !== me ? 'name' : undefined
}
