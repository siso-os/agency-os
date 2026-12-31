// origin: a partner's screen, taken over as code and set on the box. What the buying pages read, live: every purchase with what is owed on it, and
// what this person may do. Whoever does not see what things cost buys by the piece and never meets an amount.
import { useMemo } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox } from '../base/box.ts'
import type { Buy } from '../base/model.ts'
import { dayKey } from '../fields/values.ts'
import { plansOf, type Plan } from '../stock/plan.ts'
import { mayBuy, type May } from './may.ts'
import { backsBy } from './back.ts'
import { asksBy, owedOn, type Owed } from './owed.ts'
import { unevenBuys } from './uneven.ts'

export { mayBuy, type May }
export interface Line { buy: Buy; owed: Owed }
export function useBuys() {
  const buys = useAll('buy'), bills = useAll('bill'), slips = useAll('slip'), credits = useAll('supplierCredit'), box = useBox(), today = dayKey(useNow(60_000))
  return useMemo(() => { const asks = asksBy(bills), backs = backsBy(box), lines = [...buys].sort((a, z) => z.day.localeCompare(a.day) || z.at - a.at).map((buy): Line => ({ buy, owed: owedOn(buy, asks.get(buy.id), today, backs.get(buy.id)) })); return { today, asks, backs, lines, uneven: unevenBuys(box, buys, { asks, backs, owed: new Map(lines.map((one) => [one.buy.id, one.owed])) }) } }, [box, buys, bills, slips, credits, today])
}
export function useMayBuy(): May { const box = useBox(), roles = useAll('role'), people = useAll('person'), tables = useAll('table'); return useMemo(() => mayBuy(box), [box, roles, people, tables]) }
/** What to order, live: the shelves, what was sold and what was bought. */
export function usePlans(): Plan[] {
  const box = useBox(), today = dayKey(useNow(60_000)), rows = useAll('row'), tables = useAll('table'), trips = useAll('trip'), batches = useAll('batch'), buys = useAll('buy')
  return useMemo(() => plansOf(box, today), [box, today, rows, tables, trips, batches, buys])
}
