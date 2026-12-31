// origin: siso build. An order nobody has written in yet. By itself, because every page can start one and need not bring the rest along.
import type { Box } from '../base/box.ts'
import { newId, type Order, type OrderLine } from '../base/model.ts'
import { nextNumber } from './order.ts'
import { salesChannelOf, sellerOf } from './sales.ts'

export const newLine = (part: Partial<OrderLine> = {}, tax = '0'): OrderLine => ({ id: newId(), words: '', count: 1, price: 0, tax, ...part })
/** A new one starts with the tax of the last one. */
export function newOrder(box: Box, part: Partial<Order> = {}): Order {
  const all = (box.begins?.('order') ?? box.all('order')).filter((one) => !one.drawer), last = [...all].sort((a, z) => a.at - z.at).at(-1), now = Date.now(), desk = part.thread ? box.one('thread', part.thread)?.desk : undefined
  const base: Order = { id: newId(), number: nextNumber(all), who: '', lines: [newLine({}, last?.lines[0]?.tax)], ...(last?.taxIn ? { taxIn: true } : {}), currency: last?.currency ?? box.one('house', 'house')!.currency, state: 'draft', steps: [], by: box.me, at: now, ...(desk ? { desk } : {}), ...part }
  return { ...base, channel: salesChannelOf(base), seller: sellerOf(base) }
}
