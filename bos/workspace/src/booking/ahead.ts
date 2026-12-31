// origin: siso build. Money that comes before the visit: the order a deposit is paid on. Who paid is written down by us, on that order
// (`orders/`), and never here: this page takes no card.
import type { Box } from '../base/box.ts'
import { newId, type Offer, type Order, type Thread, type Visit } from '../base/model.ts'
import { dayIn, zoneOf } from '../calendar/times.ts'
import { newLine, newOrder } from '../order-rules/new.ts'
import { tillOf } from '../order-rules/pay.ts'
import { HM, sayIn } from '../outside/say.ts'

const at_ = (box: Box, at: number) => ({ day: dayIn(at, zoneOf(box)), time: sayIn('en', zoneOf(box), at, HM) })
/** One line at the price the customer was shown: whatever tax there is, is in it. */
export function orderFor(box: Box, offer: Offer, visit: Visit, thread: Thread, now = Date.now()): Order {
  const base = newOrder(box, { by: offer.by, at: now }), tax = base.lines[0]?.tax ?? '0'
  return box.put('order', { ...base, who: visit.name, from: 'web', ...(thread.row ? { row: thread.row } : {}), currency: box.one('house', 'house')!.currency, lines: [newLine({ words: offer.name, price: offer.price! }, tax)], ...(Number(tax) ? { taxIn: true } : {}), ...(visit.who ? { whose: visit.who } : {}), ...at_(box, visit.start) })
}
export function moveOrder(box: Box, id: string | undefined, at: number) { const order = box.one('order', id); if (order && (order.state === 'draft' || order.state === 'confirmed')) box.patch('order', order.id, at_(box, at)) }
/** What is paid of it already, in cents. An order nobody paid for goes with the visit; one that was paid for stays, for us to settle. */
export function letGoOf(box: Box, id: string | undefined, now = Date.now()): number {
  const order = box.one('order', id), paid = order ? tillOf(box).order(order).paid : 0
  if (order && !paid && order.state === 'draft') box.patch('order', order.id, { state: 'cancelled', steps: [...order.steps, { id: newId(), to: 'cancelled', by: order.by, at: now }] })
  return paid
}
/** What is still missing of the part that is paid ahead. */
export function depositOf(box: Pick<Box, 'one' | 'all'>, offer: Offer | undefined, visit: Visit): { asked: number; paid: number; left: number } | undefined {
  const order = box.one('order', visit.order)
  if (!order || !offer?.deposit) return
  const { paid, worth } = tillOf(box).order(order), asked = Math.min(offer.deposit, worth)
  return { asked, paid, left: Math.max(0, asked - paid) }
}
