// origin: siso build. What the pages of the books share: all entries, live. Reckoned once for all of these pages, for it reads the
// whole year.
import { useMemo } from 'react'
import { useAll, useBox, useOne, type Box } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { useToday } from '../profit/use.ts'
import { limitsOf, raises } from '../roles/api.ts'
import { useClosed } from '../roles/sees.ts'
import { entriesOf, type Entry } from './journal.ts'
import { namedIn } from './named.ts'

let last: { box: Box; by: readonly unknown[]; is: Entry[] } | undefined
function kept(box: Box, by: readonly unknown[], make: () => Entry[]): Entry[] { if (last?.box !== box || last.by.length !== by.length || last.by.some((one, n) => one !== by[n])) last = { box, by, is: make() }; return last.is }
export function useEntries(): Entry[] {
  const box = useBox(), today = useToday(), me = useOne('person', box.me), pay = !!me && (isOwner(me) || raises(limitsOf(box, me), me, 'payrun'))
  const orders = useAll('order'), bills = useAll('bill'), payments = useAll('payment'), rows = useAll('row'), tables = useAll('table'), trips = useAll('trip'), batches = useAll('batch'), buys = useAll('buy'), drawers = useAll('drawer'), costs = useAll('cost'), moved = useAll('transfer'), things = useAll('asset'), runs = useAll('payrun'), pages = useAll('journal'), closed = useAll('closing'), house = useAll('house'), entries = useAll('entry'), openings = useAll('openingDebt')
  return useMemo(() => kept(box, [today, pay, orders, bills, payments, rows, tables, trips, batches, buys, drawers, costs, moved, things, runs, pages, closed, house, entries, openings], () => entriesOf(box, today, { pay })), [box, today, pay, orders, bills, payments, rows, tables, trips, batches, buys, drawers, costs, moved, things, runs, pages, closed, house, entries, openings])
}
/** For whoever is not given what people are paid, the entries leave it out: books that agree with themselves, and not the books. */
export const useBooksClosed = () => useClosed(['payrun'], true)
export function useNamed() { const box = useBox(), orders = useAll('order'), bills = useAll('bill'), buys = useAll('buy'), things = useAll('asset'); return useMemo(() => namedIn(box), [box, orders, bills, buys, things]) }
