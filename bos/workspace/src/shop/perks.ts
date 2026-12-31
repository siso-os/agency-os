// origin: siso build. What a brand's shop gives beyond the thing itself, as the shop on the web keeps it: a price for several, an order that comes again, and a
// rewards card. Each is worked out from the store when it is asked. A card has no number anybody could set: it is read from the orders that name it.
import type { Box } from '../base/box.ts'
import type { Order, Placed } from '../base/model.ts'
import { worthOf } from '../order-rules/order.ts'
import { tillOf } from '../order-rules/pay.ts'
import { plainDeal, type Deal } from '../shop-brand/deals.ts'
import { drawn, wayOf, type Front, type Section } from '../shop-brand/front.ts'
import { cardFor, dayAt, daysOn, earn, free, fullCards, join, plainPlan, play, type Card, type Entry, type Gift, type Plan } from '../shop-brand/rewards.ts'
import type { Product } from './goods.ts'
import { shop } from './lib/now.ts'
import type { Shopfront } from './settings.ts'

/** Whose card it is: a name only their browser and the shop know, and what stands on it. */
export interface Purse { key?: string; card?: Card; /** The shop's game: whether they may play, and what they drew today. */ game?: Game }
export interface Game { may: boolean; today?: { points: number; pick: number } }
const WEB = 'web'
/** The plan as the shop on the web can keep it. A point for coming by needs a book of its own, so it is not offered. */
export function webPlan(plan: Plan | undefined): Plan | undefined {
  if (!plan) return undefined
  const { visit: _visit, card, ...rest } = plainPlan(plan)
  return { ...rest, gifts: rest.gifts.filter((one) => one.points > 0), ...(card?.each === 'order' ? { card } : {}) }
}
/** The one game the shop on the web has. The others are drawn by a script in the page, and stay with whoever builds a shop of their own. */
export const isGame = (one: Section) => one.kind === 'play' && wayOf(one) === JARS
export const JARS = 'jars'
const once = new WeakMap<Front, Front>()
/** The front as customers get it: only what the shop can keep. */
export function kept(front: Front): Front {
  const had = once.get(front); if (had) return had
  const { deal, plan, ...all } = front, playable = (list: Section[]) => list.map((one) => (one.kind !== 'play' || isGame(one) ? one : { ...one, on: false })), rest = { ...all, home: playable(all.home), item: playable(all.item) }, plain = deal && plainDeal(deal), good = plain && (plain.packs.some((one) => one.off > 0) || plain.again) ? plain : undefined, web = webPlan(plan), whole: Front = { ...rest, ...(good ? { deal: good } : {}), ...(web ? { plan: web } : {}) }
  const has = (kind: Section['kind']) => [...whole.home, ...whole.item].some((one) => one.on && one.kind === kind)
  if (!has('bundle')) delete whole.deal
  if (!has('rewards')) delete whole.plan
  else if (whole.plan && !whole.home.some((one) => one.on && isGame(one))) { const { game: _game, ...plain } = whole.plan; whole.plan = plain }
  once.set(front, whole); return whole
}
export const frontIn = (set: Shopfront): Front | undefined => (set.brand?.on ? kept(set.brand.front) : undefined)

const meant = (of: Section, one: Product) => (of.goods ? of.goods.some((id) => id === one.id || one.variants.some((each) => each.id === id)) : of.group ? one.group === of.group : true)
/** The price for several, and which things count for it: those the shop offers it for. */
export function dealIn(front: Front | undefined): { deal: Deal; counts: (one: Product) => boolean } | undefined {
  const deal = front?.deal; if (!deal) return undefined
  const offers = [...drawn(front, 'home'), ...front.item.filter((one) => one.on)].filter((one) => one.kind === 'bundle')
  return { deal, counts: (one) => offers.some((each) => meant(each, one)) }
}
/** Every so many weeks, if the shop offers just that. */
export const weeksIn = (front: Front | undefined, weeks: number | undefined): number | undefined => (weeks && front?.deal?.again?.weeks.includes(weeks) ? weeks : undefined)
/** What they want for their points, while they have that many. */
export function giftHere(): Gift | undefined { const { gift, purse } = shop(), one = gift ? frontIn(shop().set)?.plan?.gifts.find((each) => each.id === gift) : undefined; return one && (purse?.card?.points ?? 0) >= one.points ? one : undefined }

const overAt = (order: Order) => order.steps.findLast((one) => one.to === 'over')?.at ?? order.at
/** The book of a card, read from its orders: points once the goods are theirs and paid, less when something came back, and what they took for points. */
export function bookOf(box: Pick<Box, 'all' | 'one'>, plan: Plan, key: string): Entry[] {
  const mine = box.all('order').filter((one) => one.placed?.card === key && one.state !== 'cancelled'), till = tillOf(box as Box); let book: Entry[] = []
  const lines = [...mine.map((order) => ({ order, at: order.at, over: false })), ...mine.filter((one) => one.state === 'over').map((order) => ({ order, at: overAt(order), over: true }))].sort((a, z) => a.at - z.at || Number(a.over) - Number(z.over))
  for (const { order, at, over } of lines) {
    const gift = order.placed!.gift
    if (over) book = join(book, [earn(plan, book, { order: order.id, who: WEB, paid: Math.min(Math.max(0, till.order(order).paid), worthOf(order)), at })])
    else if (gift) book = join(book, [{ id: `gift:${order.id}`, who: WEB, why: 'gift', points: -gift.points, of: gift.id, at }])
    book = join(book, fullCards(plan, book, WEB, at))
  }
  return join(book, mine.flatMap((one) => one.placed!.won ?? []).map((one) => ({ id: `game:${JARS}:${WEB}:${one.day}`, who: WEB, why: 'game', points: one.points, of: JARS, at: one.at })))
}
export const cardIn = (box: Pick<Box, 'all' | 'one'>, plan: Plan, key: string, zone: string, now: number): Card => cardFor(plan, bookOf(box, plan, key), WEB, dayAt(now, zone))
/** A turn a day for whoever has had something from us: the newest order that reached them keeps what they drew. */
const reached = (box: Pick<Box, 'all'>, key: string) => box.all('order').filter((one) => one.placed?.card === key && one.state === 'over').sort((a, z) => z.at - a.at)[0]
export function gameIn(box: Pick<Box, 'all' | 'one'>, plan: Plan, key: string, zone: string, now: number): Game | undefined {
  if (!plan.game) return undefined
  const day = dayAt(now, zone), had = box.all('order').flatMap((one) => (one.placed?.card === key ? one.placed.won ?? [] : [])).find((one) => one.day === day)
  return { may: !!reached(box, key), ...(had ? { today: { points: had.points, pick: had.pick } } : {}) }
}
/** Draws for them, once a day. `luck` comes from the server and `pick` only says which jar is shown open: it changes nothing. */
export function playJars(box: Pick<Box, 'all' | 'one' | 'patch'>, plan: Plan, key: string, zone: string, { pick, luck, at }: { pick: number; luck: number; at: number }): boolean {
  const order = reached(box, key); if (!order || gameIn(box, plan, key, zone, at)?.today || ![1, 2, 3].includes(pick)) return false
  const day = dayAt(at, zone), won = play(plan, bookOf(box, plan, key), { who: WEB, game: JARS, day, luck, at }); if (!won || won.again) return false
  box.patch('order', order.id, { placed: { ...order.placed!, won: [...order.placed!.won ?? [], { day, points: won.entry.points, pick, at }] } }); return true
}
export const purseIn = (box: Pick<Box, 'all' | 'one'>, plan: Plan, key: string, zone: string, now: number): Purse => { const game = gameIn(box, plan, key, zone, now); return { key, card: cardIn(box, plan, key, zone, now), ...(game ? { game } : {}) } }
export const hasOrders = (box: Pick<Box, 'all'>, key: string) => box.all('order').some((one) => one.placed?.card === key)
/** What an order brings once it is paid, by where they stand now. */
export const bringsOf = (box: Pick<Box, 'all' | 'one'>, plan: Plan, key: string, cents: number): number => earn(plan, bookOf(box, plan, key), { order: '', who: WEB, paid: cents, at: 0 })?.points ?? 0
export const pointsOf = (book: readonly Entry[]) => free(book, WEB)

export const nextDay = (from: string, weeks: number, today: string): string => { let day = daysOn(from, weeks * 7); while (day <= today) day = daysOn(day, weeks * 7); return day }
/** The newest order of a row that comes again: what is said of it holds for that one. */
export function lastOf(box: Pick<Box, 'one'>, order: Order): Order { let one = order; for (let n = 0; n < 1000; n++) { const next = box.one('order', one.placed?.again?.then); if (!next) return one; one = next } return one }
/** It comes again: nobody stopped it, and the last one was not called off. */
export const goesOn = (one: Order): boolean => { const again = one.placed?.again; return !!again && !again.off && !again.then && one.state !== 'cancelled' }
const setAgain = (box: Box, order: Order, part: Partial<NonNullable<Placed['again']>>) => box.patch('order', order.id, { placed: { ...order.placed!, again: { ...order.placed!.again!, ...part } } })
export function stopAgain(box: Box, order: Order): boolean { const one = lastOf(box, order); if (!goesOn(one)) return false; setAgain(box, one, { off: true }); return true }
/** One time is left out, and after that it goes on as before. */
export function skipAgain(box: Box, order: Order): boolean { const one = lastOf(box, order), again = one.placed?.again; if (!again || !goesOn(one)) return false; setAgain(box, one, { next: daysOn(again.next, again.weeks * 7), held: undefined }); return true }
