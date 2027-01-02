// origin: siso build. What the pages about parcels read: the parcels with their orders, what is held, and today, all of it anew when something in it changes.
import { useMemo } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { dayKey } from '../fields/values.ts'
import { sum } from '../base/money-say.ts'
import { allOf, backOf, tasksOf } from './day.ts'
import { reconcileCodAndReturns } from './cod-reconcile.ts'
import { heldBy } from './held.ts'

export function useDeliveries() {
  const box = useBox(), today = dayKey(useNow(60_000)), parcels = useAll('parcel'), orders = useAll('order'), transits = useAll('transit'), payments = useAll('payment'), bills = useAll('bill'), codBatches = useAll('codBatch'), codDisputes = useAll('codDispute'), house = useHouse()
  return useMemo(() => ({ today, tasks: tasksOf(box, today), back: backOf(box), all: allOf(box), held: heldBy(box, today), reconcileOpen: reconcileCodAndReturns(box, { today }).totals.discrepancyCount }), [box, today, parcels, orders, transits, payments, bills, codBatches, codDisputes, house])
}
export type Deliveries = ReturnType<typeof useDeliveries>
export function useMoney() { const { currency } = useHouse(); return (cents: number, of = currency) => sum(cents, of, of === currency) }
