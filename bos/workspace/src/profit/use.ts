// origin: siso build. What the pages of the profit share: the sales with their cost, live; the period somebody looks at; and what this person may see.
import { useMemo, useSyncExternalStore } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useOne } from '../base/box.ts'
import type { Kind } from '../base/model.ts'
import { rowName } from '../base/links.ts'
import { useThings } from '../goods/use.ts'
import { isOwner } from '../base/line.ts'
import { limitsOf, raises } from '../roles/rights.ts'
import { BOOKS, useClosed } from '../roles/sees.ts'
import { dayKey } from '../fields/values.ts'
import { earnedOf, seesCosts } from './earned.ts'
import { piecesOf, type Pieces } from './statement.ts'
import { periodAt, step, type Length, type Period } from './period.ts'

export const useToday = () => dayKey(useNow(60_000))
/** Whoever sees every bill sees the whole of the profit (`server/sight.ts` says the same of the bank). */
export function useBooks(): boolean { const box = useBox(), me = useOne('person', box.me); useAll('role'); return !!me && (isOwner(me) || raises(limitsOf(box, me), me, 'entry')) }
/** Without the wages, or the shifts they are paid for, the money seems to last longer than it does. */
const AHEAD: readonly Kind[] = [...BOOKS, 'openingDebt', 'wage', 'duty', 'call']
/** Who has what the next thirteen weeks are worked out from, for somebody who has only a part. The plan by the month beside it goes without. */
export const useAheadClosed = () => useClosed(AHEAD, true)
export function useCosts(): boolean { const box = useBox(), roles = useAll('role'), tables = useAll('table'), people = useAll('person'); return useMemo(() => seesCosts(box, box.me), [box, roles, tables, people]) }
export function useEarned() {
  const box = useBox(), costs = useCosts(), orders = useAll('order'), bills = useAll('bill'), rows = useAll('row'), tables = useAll('table'), trips = useAll('trip'), batches = useAll('batch'), buys = useAll('buy'), house = useAll('house')
  return useMemo(() => ({ costs, ...earnedOf(box, { costs }) }), [box, costs, orders, bills, rows, tables, trips, batches, buys, house])
}

export interface Good { id: string; name: string; picture?: string; group: string; brand: string }
/** What the things that were sold are called now, by their row. */
export function useGoods(): (id: string | undefined) => Good | undefined {
  const box = useBox(), things = useThings()
  return useMemo(() => { const by = new Map(things.map((one): [string, Good] => [one.id, { id: one.id, name: one.name, picture: one.pictures[0], group: one.group ?? '', brand: one.brand }])); return (id) => (id ? by.get(id) ?? (box.one('row', id) ? { id, name: rowName(box, id), group: '', brand: '' } : undefined) : undefined) }, [box, things])
}

/** Every row of the profit, live. */
export function usePieces(): Pieces {
  const box = useBox(), earned = useEarned(), openings = useAll('openingDebt'), payments = useAll('payment'), bills = useAll('bill'), drawers = useAll('drawer'), buys = useAll('buy'), entries = useAll('entry'), costs = useAll('cost'), moved = useAll('transfer'), things = useAll('asset'), prepaids = useAll('prepaid')
  return useMemo(() => piecesOf(box, earned), [box, earned, payments, bills, drawers, buys, entries, costs, moved, things, prepaids, openings])
}

// The period stays while somebody goes from one of these pages to another.
const ears = new Set<() => void>(); let kept: { is: Length; back: number } = { is: 'month', back: 0 }
const hear = (run: () => void) => { ears.add(run); return () => { ears.delete(run) } }, keep = (next: typeof kept) => { kept = next; for (const one of ears) one() }
export function usePeriod(): { one: Period; before: Period; today: string; running: boolean; set: (is: Length) => void; go: (many: number) => void } {
  const { is, back } = useSyncExternalStore(hear, () => kept, () => kept), today = useToday()
  return useMemo(() => { const one = step(periodAt(is, today), -back); return { one, before: step(one, -1), today, running: today < one.until, set: (next) => keep({ is: next, back: 0 }), go: (many) => keep({ is, back: Math.max(0, back - many) }) } }, [is, back, today])
}
