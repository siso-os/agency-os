// origin: a partner's night shift, told again for the box. Before the shop opens: for every supplier with things running low one draft order that waits for a
// yes. Off until an owner switches it on, once a day, and never a second one beside one that waits. It writes a draft and nothing else: nothing is sent, nothing is ordered.
import type { Box } from '../base/box.ts'
import type { Buy, House } from '../base/model.ts'
import { DAY, dayIn, MINUTE, wall, zoneOf } from '../calendar/times.ts'
import { works } from '../base/line.ts'
import { plansOf, type Plan } from '../stock/plan.ts'
import { daysFrom } from '../stock/shelf.ts'
import { cancel, orderThem, place, type Wrong } from './acts.ts'
import { lineSum } from './sums.ts'
import { mayBuy, mayOn } from './may.ts'

export type Nights = NonNullable<House['nightBuys']>
/** Five in the morning, by the clock of the house; and a server that slept until noon leaves it for the next day. */
export const NIGHT_AT = 5 * 60, UNTIL = 5 * 60
/** What somebody said no to is not asked again for so many days. */
export const RESTS = 7
type Here = Pick<Box, 'all' | 'one'>
/** Written, and neither ordered nor bought for an order: it is somebody's to answer. */
export const isWaiting = (buy: Pick<Buy, 'state' | 'placed' | 'order' | 'sells'>) => buy.state === 'draft' && !buy.placed && (!buy.order || !!buy.sells)
const ofThem = (one: Pick<Buy, 'from' | 'who'>, plan: Plan) => (one.from && plan.from ? one.from === plan.from : one.who === plan.who)

/** The day it is due for, or nothing: not switched on, not yet, too late, or it was done. */
export function nightDue(here: Here, now: number): string | undefined {
  const set = here.one('house', 'house')?.nightBuys, zone = zoneOf(here), day = dayIn(now, zone), minutes = Math.floor((wall(now, zone) % DAY) / MINUTE)
  return set && set.last !== day && minutes >= NIGHT_AT && minutes < NIGHT_AT + UNTIL ? day : undefined
}
/** What it would ask for: only what it is time for, only of a supplier who is known and has nothing waiting, and nothing somebody just said no to. */
export function nightWants(box: Here, day: string): { plan: Plan; n: number }[] {
  const buys = box.all('buy'), waiting = buys.filter(isWaiting), no = new Set(buys.filter((one) => one.night && one.state === 'off' && daysFrom(one.night, day) < RESTS).flatMap((one) => one.lines.map((line) => line.stock)))
  return plansOf(box as Box, day).filter((one) => one.stage === 'order' && one.n > 0 && !!one.who && !no.has(one.row.id) && !waiting.some((buy) => ofThem(buy, one))).map((plan) => ({ plan, n: plan.n }))
}
/** Writes them, in the name of whoever switched it on, and that this day is done. Somebody who left, or may not buy any more, has nothing written for them. */
export function writeNight(box: Box, now = Date.now()): number {
  const day = nightDue(box, now); if (!day) return 0
  const set = box.one('house', 'house')!.nightBuys!, who = box.one('person', set.by), as = { me: set.by, all: box.all.bind(box), one: box.one.bind(box) } as Box
  const wants = who && works(who) && mayBuy(as).write ? nightWants(box, day) : []
  return box.together(() => { box.patch('house', 'house', { nightBuys: { ...set, last: day } }); return orderThem(box, wants, { by: set.by, night: day, day }).length })
}
/** Nobody wrote it by hand: the night did, or an order that sold what only a supplier has. */
const isAsked = (one: Buy) => (!!one.night || !!one.sells) && isWaiting(one)
/** Those that wait for a yes, for whoever may buy: the oldest first. */
export const nightsFor = (box: Box, may = box.all('buy').some(isAsked) ? mayBuy(box) : undefined): Buy[] => (may?.write ? box.all('buy').filter((one) => isAsked(one) && mayOn(may, one).write).sort((a, z) => a.at - z.at || a.number.localeCompare(z.number)) : [])
/** What it comes to, as far as prices are known; nothing for whoever does not see them. */
export const worthOfNight = (box: Box, buy: Buy): number | undefined => (mayBuy(box).money && buy.lines.every((line) => line.price !== undefined) ? buy.lines.reduce((n, line) => n + (lineSum(line) ?? 0), 0) : undefined)
/** The yes makes it an order that is awaited. The paper for them is still somebody's to send. */
export const yesNight = (box: Box, id: string): Wrong | undefined => place(box, id)
export const noNight = (box: Box, id: string, why?: string): Wrong | undefined => cancel(box, id, why)
