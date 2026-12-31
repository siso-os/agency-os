// origin: a partner's screen, taken over as code and set on the box. The cash book, live.
import { useMemo } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { to } from '../base/words.ts'
import { dayKey } from '../fields/values.ts'
import { lineFor } from './acts.ts'
import { bookOf, type Row } from './book.ts'
import { boxesOf } from './boxes.ts'
import { payables } from './payables.ts'
import { fill, useT } from './say.ts'
import { useHas } from '../modules.tsx'

export function useBook() {
  const box = useBox(), house = useAll('house'), bills = useAll('bill'), orders = useAll('order'), payments = useAll('payment'), buys = useAll('buy'), drawers = useAll('drawer'), entries = useAll('entry'), openings = useAll('openingDebt')
  return useMemo(() => bookOf(box), [box, house, bills, orders, payments, buys, drawers, entries, openings])
}
export function usePayables() {
  const box = useBox(), bills = useAll('bill'), buys = useAll('buy'), slips = useAll('slip'), credits = useAll('supplierCredit'), today = dayKey(useNow(60_000))
  return useMemo(() => ({ today, all: payables(box, today) }), [box, today, bills, buys, slips, credits])
}
/** Every place our money is in (`boxes.ts`). */
export function usePlaces() {
  const box = useBox(), book = useBook(), moved = useAll('transfer'), accounts = useAll('account'), statements = useAll('statement'), today = dayKey(useNow(60_000))
  return useMemo(() => boxesOf(box, book, today), [box, book, moved, accounts, statements, today])
}
/** The paper a row was read from, and where it is. */
export function usePaper(row: Row): { says: string; at: string } | null {
  const box = useBox(), t = useT(), has = useHas()
  if (row.of === 'drawer' || row.of === 'count') return has('till') ? { says: t.openTill, at: to('till', 'drawer', row.id) } : null
  if (row.of === 'opening') return { says: t.openDebt, at: to('debts') }
  if (row.of === 'buy') return { says: fill(t.openBuy, { n: row.number }), at: to('buying', row.id) }
  if (row.of === 'bill') { const line = lineFor(box, row.id); return row.hand ? (line ? { says: t.atBank, at: to('money', 'bank', 'line', line.id) } : null) : { says: row.number ? fill(t.openBill, { n: row.number }) : t.openPaper, at: to('money', row.id) } }
  const paid = box.one('payment', row.id)
  return paid?.order ? { says: fill(t.openOrder, { n: box.one('order', paid.order)?.number ?? '' }), at: to('orders', paid.order) } : paid?.bill ? { says: fill(t.openBill, { n: row.number }), at: to('money', paid.bill) } : null
}
/** The tills that were closed, the newest first, and what they differ by together. */
export function useClosedTills() {
  const { currency } = useHouse(), drawers = useAll('drawer')
  return useMemo(() => {
    const all = drawers.flatMap((one) => (one.closed && one.currency === currency ? [{ ...one, end: one.closed, off: one.closed.count - one.closed.expected }] : [])).sort((a, z) => z.end.at - a.end.at || (a.id < z.id ? -1 : 1))
    return { all, off: all.reduce((n, one) => n + one.off, 0) }
  }, [drawers, currency])
}
