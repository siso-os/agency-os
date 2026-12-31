// origin: a partner's rules, taken over as code and set on the box.
// An order from the web that waits for somebody's yes: its goods are kept for it meanwhile. After so many days they lie free again. The order stays as it
// is, nothing is billed and nothing leaves the shelf: whoever sees to it can still say yes or no.
import type { Box } from '../base/box.ts'
import type { Order } from '../base/model.ts'
import { keptFor } from '../stock/goods.ts'
import { keep, letGo, lineParts } from './shelf.ts'

/** So many days goods are kept for an order nobody answered, where the shop says nothing else, and the most it can say. */
export const WAITS_DAYS = 14, MOST_DAYS = 90
const DAY = 86_400_000
export const daysOf = (asks: { days?: number } | undefined): number => { const n = asks?.days; return Number.isInteger(n) && n! >= 1 && n! <= MOST_DAYS ? n! : WAITS_DAYS }
/** It came in over the web and nobody has said yes or no. */
export const isWaiting = (order: Pick<Order, 'state' | 'placed' | 'quote'>): boolean => order.state === 'draft' && !!order.placed && !order.quote
/** Keeps its goods, until then. */
export function holdFor(box: Box, id: string, days: number, now: number): void {
  const order = box.one('order', id); if (!order?.placed || order.state !== 'draft') return
  box.together(() => { box.patch('order', id, { placed: { ...order.placed!, holds: { until: now + days * DAY } } }); keep(box, order) })
}
/** How many of its goods are kept for it now, and of how many. */
export function heldIn(box: Box, order: Order): { n: number; all: number } {
  const rows = new Map<string, number>(); for (const line of order.lines) for (const part of lineParts(box, line)) rows.set(part.row, (rows.get(part.row) ?? 0) + part.n)
  return { n: [...rows.keys()].reduce((n, id) => n + keptFor(box, id, order.id), 0), all: [...rows.values()].reduce((n, one) => n + one, 0) }
}
/** Those that waited too long: only the hold ends. Gives how many. A second look at once finds nothing. */
export function endHolds(box: Box, now = Date.now()): number {
  const over = box.all('order').filter((one) => isWaiting(one) && one.placed!.holds && !one.placed!.holds.ended && one.placed!.holds.until <= now)
  if (over.length) box.together(() => { for (const order of over) { letGo(box, order); box.patch('order', order.id, { placed: { ...order.placed!, holds: { ...order.placed!.holds!, ended: now } } }) } })
  return over.length
}
