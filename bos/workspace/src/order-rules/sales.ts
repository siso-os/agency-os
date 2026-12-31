// origin: siso build. Everything that was sold, in one list, whichever way it came in: every order that stands, and every bill nobody made from an order.
import type { Box } from '../base/box.ts'
import type { Bill, Order, OrderBack, OrderFrom, OrderLine, PayWay } from '../base/model.ts'
import { dayAt } from '../fields/values.ts'
import { comeBack, pay } from './acts.ts'
import { mayReturn, returned, sumOf, worthBack, type Stop } from './order.ts'
import { dueBill, potFor, tillOf, type Pot } from './pay.ts'

export type Channel = 'shop' | OrderFrom | 'direct'
export const CHANNELS: Channel[] = ['shop', 'chat', 'web', 'market', 'trade', 'direct']
const KNOWN_CHANNELS = new Set<string>(CHANNELS)
export const channelOf = (one: Pick<Order, 'drawer' | 'from' | 'placed' | 'channel'>): Channel => {
  const explicit = one.channel?.trim()
  if (explicit && KNOWN_CHANNELS.has(explicit)) return explicit as Channel
  return one.from ?? (one.placed ? 'web' : one.drawer ? 'shop' : 'direct')
}
/** Full sales channel string (preserves custom channels like wholesale/phone as well as built-in Channel values). */
export const salesChannelOf = (one: Pick<Order, 'drawer' | 'from' | 'placed' | 'channel'>): string => one.channel?.trim() || channelOf(one)
/** Seller attributed to an order (`seller ?? whose ?? by`). */
export const sellerOf = (one: Pick<Order, 'seller' | 'whose' | 'by'>): string => one.seller?.trim() || one.whose || one.by
export interface Sale { id: string; of: 'order' | 'bill'; number: string; who: string; row?: string; at: number; /** Too late after this day. */ due?: string; channel: Channel; /** Full sales channel (including custom channels). */ salesChannel: string; subSource?: string; whose: string; pot: Pot }
type Here = Pick<Box, 'all' | 'one'>
export const isBought = (one: Order) => one.state !== 'draft' && one.state !== 'cancelled'
const due = (pot: Pot) => { const one = dueBill(pot); return one ? { due: one.due } : {} }
/** The newest first. */
export function salesOf(box: Here): Sale[] {
  const till = tillOf(box)
  return [
    ...box.all('order').filter(isBought).map((one): Sale => { const pot = till.order(one); return { id: one.id, of: 'order', number: one.number, who: one.who, ...(one.row ? { row: one.row } : {}), at: one.at, ...due(pot), channel: channelOf(one), salesChannel: salesChannelOf(one), ...(one.subSource?.trim() ? { subSource: one.subSource.trim() } : {}), whose: sellerOf(one), pot } }),
    ...box.all('bill').filter((one) => one.way === 'in' && (one.state === 'sent' || one.state === 'paid') && !(one.order && box.one('order', one.order))).map((one): Sale => {
      const ch = one.channel?.trim() || 'direct'
      return { id: one.id, of: 'bill', number: one.number, who: one.who, ...(one.row ? { row: one.row } : {}), at: dayAt(one.sent), due: one.due, channel: KNOWN_CHANNELS.has(ch) ? (ch as Channel) : 'direct', salesChannel: ch, ...(one.subSource?.trim() ? { subSource: one.subSource.trim() } : {}), whose: one.seller?.trim() || one.by, pot: till.bill(one) }
    }),
  ].sort((a, z) => z.at - a.at)
}
export type Paid = 'none' | 'part' | 'all' | 'spare'
export const paidOf = ({ owes, paid, spare }: Pick<Pot, 'owes' | 'paid' | 'spare'>): Paid => (spare ? 'spare' : !owes ? 'all' : paid > 0 ? 'part' : 'none')
export const linesOf = ({ pot: { order, bills } }: Pick<Sale, 'pot'>): (OrderLine | Bill['lines'][number])[] => (order?.lines ?? bills[0]?.lines ?? []).filter((one) => one.words.trim())

/** One line by itself, its own discount off. */
export const worthOfLine = (one: Pick<OrderLine, 'id' | 'count' | 'price' | 'off'>) => sumOf({ lines: [{ id: one.id, count: one.count, price: one.price, tax: '0', ...(one.off ? { off: one.off } : {}) }] }).all

/** What goes back to them for these things: what they paid less what the rest still comes to. */
export function moneyBack(box: Box, id: string, lines: OrderBack['lines']): number {
  const order = box.one('order', id), pot = potFor(box, { order: id })
  return !order || !pot || mayReturn(order, lines) ? 0 : Math.max(0, pot.paid - (sumOf(order).all - returned(order).all - worthBack(order, lines)))
}
/** `credit`: nothing is paid out. What they paid too much then stands to their name, and their next order takes it. */
export interface Back { why: string; way: PayWay | 'credit'; shelf: boolean; /** Cash comes out of this drawer. */ drawer?: string }
/** The things come back and their money goes back, as one step. Neither the sale nor its payment is changed: this stands beside them. */
export function takeBack(box: Box, id: string, lines: OrderBack['lines'], { why, way, shelf, drawer }: Back): Stop | undefined {
  const order = box.one('order', id), amount = moneyBack(box, id, lines); let stop = !order ? 'gone' as const : !why.trim() ? 'why' as const : mayReturn(order, lines)
  if (stop) return stop
  if (way === 'credit' && !order!.row) return 'nobody'
  box.quietly(() => {
    stop = comeBack(box, id, lines, { why, shelf, ...(way === 'credit' && amount ? { credit: amount } : {}) })
    if (!stop && amount && way !== 'credit') { const said = pay(box, { order: id, way, amount, back: true, why, ...(drawer && way === 'cash' ? { drawer } : {}) }); if (typeof said === 'string') stop = said }
  })
  return stop
}
/** Paid in one way or in several. All of it is looked at before any of it is written. */
export function takeAll(box: Box, on: { order?: string; bill?: string }, parts: { way: PayWay; amount: number }[], drawer?: string): Stop | undefined {
  const pot = potFor(box, on), some = parts.filter((one) => one.amount > 0), all = some.reduce((n, one) => n + one.amount, 0)
  if (!pot) return 'gone'
  if (!all || some.some((one) => !Number.isSafeInteger(one.amount))) return 'amount'
  if (all > pot.owes) return 'more'
  for (const one of some) { const said = pay(box, { ...on, ...one, ...(drawer && one.way === 'cash' ? { drawer } : {}) }); if (typeof said === 'string') return said }
}
