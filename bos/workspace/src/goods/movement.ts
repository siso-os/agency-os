// origin: siso build. Count sales net of returns and match promised stock to placed purchases.
import type { Box } from '../base/box.ts'
import type { Buy } from '../base/model.ts'
import type { Thing } from './list.ts'
import { dayKey } from '../fields/values.ts'
import { dayOn, soldBy } from '../stock/shelf.ts'
import { flowsOf, tidy } from '../stock/stock.ts'

export function soldRecently(box: Box, one: Thing) {
  const today = dayKey(Date.now()), since = dayOn(today, -29)
  const { gone } = flowsOf(box, one.table, one.row, today)
  const sold = [...soldBy(gone)].reduce((n, [day, count]) => day >= since && day <= today ? n + count : n, 0)
  return gone.length ? tidy(sold) : undefined
}

type Purchase = Pick<Buy, 'state' | 'placed' | 'order' | 'sells'> & { lines: { stock: string; count: number }[] }
export function incoming(id: string, coming: number, buys: readonly Purchase[]) {
  const arrivals = new Map<string, number>()
  for (const buy of buys) {
    if (buy.state !== 'draft' || !(buy.placed || (buy.order && !buy.sells))) continue
    const day = buy.placed?.for ?? ''
    for (const line of buy.lines) if (line.stock === id) arrivals.set(day, tidy((arrivals.get(day) ?? 0) + line.count))
  }
  const ordered = [...arrivals.values()].reduce((sum, n) => sum + n, 0)
  const other = tidy(coming - ordered)
  if (other > 0) arrivals.set('', tidy((arrivals.get('') ?? 0) + other))
  return [...arrivals].sort(([a], [b]) => a.localeCompare(b))
}
