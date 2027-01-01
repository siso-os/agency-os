// origin: siso build. An order nobody has written in yet. By itself, because every page can start one and need not bring the rest along.
import type { Box } from '../base/box.ts'
import { dayIn } from '../base/clock.ts'
import { newId, type Order, type OrderLine } from '../base/model.ts'
import { nextNumber, rateOf } from './order.ts'
import { salesChannelOf, sellerOf } from './sales.ts'

export const newLine = (part: Partial<OrderLine> = {}, tax = '0'): OrderLine => ({ id: newId(), words: '', count: 1, price: 0, tax, ...part })
/** Vietnam's temporary 8% VAT cut ended on 2026-12-31 (Decree 174/2025): do not carry 8% from a 2026 order into 2027. */
const taxFor = (lastTax: string | undefined, lastAt: number | undefined, orderAt: number, currency: string, zone: string): string | undefined =>
  lastAt !== undefined && currency === 'VND' && zone === 'Asia/Ho_Chi_Minh' && rateOf(lastTax) === '8' && dayIn(lastAt, zone) <= '2026-12-31' && dayIn(orderAt, zone) >= '2027-01-01' ? '10' : lastTax
/** A new one starts with the tax of the last one; a Vietnamese 8% rate from 2026 or earlier steps up to 10% from 2027-01-01. */
export function newOrder(box: Box, part: Partial<Order> = {}): Order {
  const house = box.one('house', 'house')!, all = (box.begins?.('order') ?? box.all('order')).filter((one) => !one.drawer), last = [...all].sort((a, z) => a.at - z.at).at(-1), now = Date.now(), desk = part.thread ? box.one('thread', part.thread)?.desk : undefined
  const currency = part.currency ?? last?.currency ?? house.currency, tax = taxFor(last?.lines[0]?.tax, last?.at, part.at ?? now, currency, house.zone)
  const base: Order = { id: newId(), number: nextNumber(all), who: '', lines: [newLine({}, tax)], ...(last?.taxIn ? { taxIn: true } : {}), currency, state: 'draft', steps: [], by: box.me, at: now, ...(desk ? { desk } : {}), ...part }
  return { ...base, channel: salesChannelOf(base), seller: sellerOf(base) }
}
