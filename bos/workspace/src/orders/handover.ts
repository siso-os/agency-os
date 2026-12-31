// Check the stock and the current balance together when an order leaves.
import type { Box } from '../base/box.ts'
import { newId, type Order, type PayWay } from '../base/model.ts'
import { same } from '../base/merge.ts'
import { inDays } from '../money/sums.ts'
import { mayPay, pay, lineParts, nextFor, potNow } from '../order-rules/door.ts'
import type { Stop } from '../order-rules/api.ts'
import { levelOf } from '../stock/stock.ts'
import { onTo } from '../trade/acts.ts'

// A kit may use several stock tables. Open the one whose goods have run short.
export function countTable(box: Box, order: Order) {
  const wanted = new Map<string, number>()
  for (const line of order.lines) for (const { row, n } of lineParts(box, line)) wanted.set(row, (wanted.get(row) ?? 0) + n)
  let first: string | undefined
  for (const [id, count] of wanted) {
    const row = box.one('row', id), table = row && box.one('table', row.table)
    if (!row || !table) continue
    first ??= table.id
    if (row.lots && (levelOf(box, table, row) ?? 0) < count) return table.id
  }
  return first
}

// Re-read the order and balance at expiry. Never charge a changed amount or skip a new hold.
export function finishOrder(box: Box, order: Order, owes: number, way?: PayWay): Stop | 'changed' | undefined {
  const current = box.one('order', order.id)
  if (!current || !same(current, order)) return 'changed'
  const pot = potNow(box, current), next = nextFor(box, current, pot, inDays(0))
  if (pot.owes !== owes || next?.does !== 'over' || next.shut) return 'changed'
  const receipt = way && { order: order.id, id: newId(), way, amount: owes }
  const wrong = receipt && mayPay(box, receipt)
  if (wrong) return wrong
  return box.together(() => {
    const stop = onTo(box, order.id, 'over')
    if (stop || !receipt) return stop
    const result = pay(box, receipt)
    return typeof result === 'string' ? result : undefined
  })
}
