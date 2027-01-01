// origin: a partner's rules, taken over as code and set on the box. Points of a customer, read from their orders each time: so many for what was really
// paid, taken back with what came back, and gone after so many months, the oldest first. Only what they buy with them is written, on the sale. Pure.
import type { Off, Order, PointGift, PointPlan } from '../base/model.ts'
import { returned, sumOf } from '../order-rules/order.ts'
import { standingIn, tillOf } from '../order-rules/pay.ts'
import type { World } from '../base/line.ts'

type Here = Pick<World, 'all' | 'one'>
/** `kept`: the sale they spent them on came back, so they have them again. */
export type PointWhy = 'order' | 'back' | 'gift' | 'kept' | 'end'
export interface PointLine { id: string; why: PointWhy; points: number; at: number; /** The order it comes from. */ of: string; number: string }
export interface Points { /** What they can spend now. It is never under nothing. */ has: number; /** The newest first. */ lines: PointLine[]; /** The next that end. */ ends?: { points: number; at: number } }

export const planOf = (here: Here): PointPlan | undefined => here.one('house', 'house')?.points
/** So many months on, and the last day of a month where it has no such day. */
export function monthsOn(at: number, n: number): number { const day = new Date(at), to = new Date(at); to.setDate(1); to.setMonth(to.getMonth() + n); to.setDate(Math.min(day.getDate(), new Date(to.getFullYear(), to.getMonth() + 1, 0).getDate())); return to.getTime() }
export const pointsFor = (cents: number, { per }: Pick<PointPlan, 'per'>): number => (cents > 0 && per > 0 ? Math.floor(cents / per) : 0)

/** Orders of the web that count on a card of the shop there have points of their own, and are not counted twice. */
const counts = (one: Order, row: string, currency: string) => one.row === row && one.currency === currency && !one.placed?.card && !one.market && one.state !== 'draft' && one.state !== 'cancelled'
const last = (all: number[], or: number) => all.reduce((n, one) => Math.max(n, one), or)
/** What happened, in the order it did. A sale earns once it is handed over, for what was paid of it. */
function happened(here: Here, row: string, plan: PointPlan): PointLine[] {
  const till = tillOf(here), out: PointLine[] = []
  for (const entry of here.one('buyer', row)?.pointsHistory ?? []) {
    out.push({ id: entry.id, why: entry.why, points: entry.points, at: entry.at, of: entry.of ?? '', number: entry.number })
  }
  for (const one of here.all('order')) {
    if (!counts(one, row, here.one('house', 'house')!.currency)) continue
    if (plan.since !== undefined && one.at < plan.since) continue
    const say = { of: one.id, number: one.number }, pot = till.order(one), all = sumOf(one).all, back = returned(one).all, backAt = last((one.back ?? []).map((each) => each.at), one.at)
    if (one.gift) { out.push({ ...say, id: `gift:${one.id}`, why: 'gift', points: -one.gift.points, at: one.at }); if (all > 0 && back >= all) out.push({ ...say, id: `kept:${one.id}`, why: 'kept', points: one.gift.points, at: backAt }) }
    if (one.state !== 'over') continue
    const came = standingIn(pot.entries).filter((each) => each.dir === 'in'), paid = Math.min(all, Math.max(pot.paid, came.reduce((n, each) => n + each.amount, 0))), full = pointsFor(paid, plan), now = Math.min(full, pointsFor(Math.min(pot.paid, pot.worth), plan))
    if (full) out.push({ ...say, id: `order:${one.id}`, why: 'order', points: full, at: last(came.map((each) => each.at), one.steps.findLast((each) => each.to === 'over')?.at ?? one.at) })
    if (now < full) out.push({ ...say, id: `back:${one.id}`, why: 'back', points: now - full, at: last(standingIn(pot.entries).filter((each) => each.dir === 'back').map((each) => each.at), backAt) })
  }
  for (const one of here.all('coupon')) {
    if (one.row !== row || one.points <= 0) continue
    out.push({ id: `coupon:${one.id}`, why: 'gift', points: -one.points, at: one.at, of: one.id, number: one.code })
  }
  const first: PointWhy[] = ['order', 'kept', 'back', 'gift']
  return out.sort((a, z) => a.at - z.at || first.indexOf(a.why) - first.indexOf(z.why))
}
interface Heap { line: PointLine; left: number; /** Spent of it. */ gone: number; until: number }
export function pointsOf(here: Here, row: string, plan: PointPlan, now = Date.now()): Points {
  const lines: PointLine[] = [], heaps: Heap[] = []; let short = 0
  const end = (at: number) => { for (const one of heaps) if (one.left && one.until <= at) { lines.push({ ...one.line, id: `end:${one.line.id}`, why: 'end', points: -one.left, at: one.until }); one.left = 0 } }
  // More was spent than there is, because what earned it came back: the next ones make up for it first.
  const use = (n: number) => { for (const one of heaps) { const some = Math.min(one.left, n); one.left -= some; one.gone += some; n -= some } short += n }
  for (const line of happened(here, row, plan)) {
    if (line.at > now) continue
    end(line.at); lines.push(line)
    if (line.points > 0) { const pays = Math.min(short, line.points); short -= pays; heaps.push({ line, left: line.points - pays, gone: pays, until: plan.months ? monthsOn(line.at, plan.months) : Infinity }) }
    else if (line.why === 'gift') use(-line.points)
    else {
      // What ended by itself is gone already and is not taken a second time.
      const from = heaps.find((one) => one.line.id === `order:${line.of}` || (!!line.of && one.line.of === line.of && one.line.why === 'order')), some = Math.min(from?.left ?? 0, -line.points), spent = Math.min(from?.gone ?? 0, -line.points - some)
      if (from) { from.left -= some; from.gone -= spent }
      const extra = line.id.startsWith('loyal:') ? Math.max(0, -line.points - some - spent) : 0
      use(spent + extra)
    }
  }
  end(now)
  const has = heaps.reduce((n, one) => n + one.left, 0), next = heaps.filter((one) => one.left && one.until < Infinity).sort((a, z) => a.until - z.until)[0]
  return { has: Math.max(0, has - short), lines: lines.sort((a, z) => z.at - a.at), ...(next && has > short ? { ends: { points: next.left, at: next.until } } : {}) }
}

/** What a basket comes to before anything is taken off all of it. */
export const goodsOf = (basket: Pick<Order, 'lines' | 'taxIn'>): number => sumOf({ lines: basket.lines, ...(basket.taxIn ? { taxIn: true } : {}) }).lines.reduce((n, one) => n + one.full - one.cut, 0)
/** What it takes off, in cents: never more than there is, and a part of it never over its most. */
export function giftOff({ off, most }: Pick<PointGift, 'off' | 'most'>, goods: number): number {
  if (goods <= 0) return 0
  const all = 'cents' in off ? off.cents : Math.floor((goods * Number(off.percent)) / 100)
  return Math.max(0, Math.min(goods, all, 'percent' in off && most ? most : Infinity))
}
/** Why not now. */
export const giftStops = (gift: PointGift, has: number, goods: number): 'points' | 'least' | undefined => (has < gift.points ? 'points' : goods < (gift.least ?? 0) || !giftOff(gift, goods) ? 'least' : undefined)
export const taken = (gift: PointGift, goods: number): { gift: NonNullable<Order['gift']>; off: Off } => ({ gift: { id: gift.id, name: gift.name, points: gift.points }, off: { cents: giftOff(gift, goods) } })
/** What is taken off is what the plan gives for those points, and nothing somebody typed. */
export function isGift(here: Pick<World, 'one'>, order: Pick<Order, 'gift' | 'off' | 'lines' | 'taxIn'>): boolean {
  const gift = here.one('house', 'house')?.points?.gifts.find((one) => one.id === order.gift?.id)
  return !!gift && order.gift!.points === gift.points && !!order.off && 'cents' in order.off && order.off.cents === giftOff(gift, goodsOf(order))
}
/** A plan as it may be kept: whole points, and nothing given for nothing. */
export const plainPlan = ({ per, months, since, gifts }: PointPlan): PointPlan => ({ per: Math.max(1, Math.round(per)), ...(months && months > 0 ? { months: Math.round(months) } : {}), ...(since !== undefined && Number.isFinite(since) ? { since } : {}), gifts: gifts.filter((one) => one.name.trim() && one.points > 0).map(({ least, most, days, offNow, ...one }) => ({ ...one, name: one.name.trim(), points: Math.round(one.points), ...(least ? { least } : {}), ...(most && 'percent' in one.off ? { most } : {}), ...(days && days > 0 ? { days: Math.min(3650, Math.round(days)) } : {}), ...(offNow ? { offNow: true } : {}) })) })
