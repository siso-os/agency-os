// origin: a partner's screen, taken over as code and set on the box. What the debt pages read, live, and what this person may write.
import { useMemo } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { dayKey } from '../fields/values.ts'
import { cameThisWeek, debtors } from './owed.ts'
import { unevenDebts } from './uneven.ts'
import { onTheWay } from './way.ts'
import { tillOf } from '../order-rules/pay.ts'
import { OWED, useClosed, useKnowsOpen } from '../roles/sees.ts'

/** Whoever is given a part of what is owed to us is told who has all of it, and no sum. */
export const useOwedClosed = () => useClosed(OWED, true)
/** Not even who owes: whoever is not given each payment would see people there who have paid. */
export function useDebtorsClosed() { const closed = useOwedClosed(), knows = useKnowsOpen(); return knows ? null : closed }
/** What was said on the phone, promises among it. */
export const useCallsClosed = () => useClosed(['call'], true)
export function useDebts() {
  const box = useBox(), { currency } = useHouse(), today = dayKey(useNow(60_000)), bills = useAll('bill'), orders = useAll('order'), openings = useAll('openingDebt'), payments = useAll('payment'), ways = useAll('transit'), calls = useAll('call'), rows = useAll('row'), tables = useAll('table'), people = useAll('person')
  return useMemo(() => { const till = tillOf(box), way = onTheWay(box, today, till), all = debtors(box, today, way); return { today, way, uneven: unevenDebts(box, { till, closing: { all, ways: way } }), away: way.reduce((n, one) => (one.transit.currency === currency ? n + one.left : n), 0), all, week: cameThisWeek(box, currency, today) } }, [box, currency, today, bills, orders, openings, payments, ways, calls, rows, tables, people])
}
