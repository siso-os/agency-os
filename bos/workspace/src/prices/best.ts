// origin: siso build. What sells best lately, for whoever reads the prices of others: these first and every day, the rest on the slower round.
import type { Box } from '../base/box.ts'
import { leftOf } from '../order-rules/api.ts'

export const BEST_DAYS = 30
/** So many of them are read every day. */
export const BEST_DAILY = 100
const DAY_MS = 86_400_000

/** The products that went out most in the last days, the best first. What came back does not count, and a bill of an order is that order. */
export function bestSellers(box: Box, limit: number, now: number, days = BEST_DAYS): string[] {
  if (limit <= 0) return []
  const since = now - days * DAY_MS, sold = new Map<string, number>()
  const add = (id: string | undefined, n: number) => { if (id && Number.isFinite(n) && n > 0) sold.set(id, (sold.get(id) ?? 0) + n) }
  for (const order of box.all('order')) {
    if (order.at < since || order.at > now || order.state === 'draft' || order.state === 'cancelled') continue
    for (const line of order.lines) add(line.stock, leftOf(order, line))
  }
  for (const bill of box.all('bill')) {
    if (bill.way !== 'in' || bill.order || bill.at < since || bill.at > now || (bill.state !== 'sent' && bill.state !== 'paid')) continue
    for (const line of bill.lines) add(line.stock, line.count)
  }
  const live = (id: string) => { const row = box.one('row', id); return !!row && !row.bin }
  return [...sold].filter(([id]) => live(id)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit).map(([id]) => id)
}
