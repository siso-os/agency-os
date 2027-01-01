// Local workspaces check the whole save against the pre-edit stock, before any optimistic trips.
// The optional SQL connector performs this check under the inventory engine's own locks.
import type { Change, StoreSlip, Trip } from '../base/model.ts'
import { isOwner, putsStockRight, samePerson, type World } from '../base/line.ts'
import { hereIn, offIn } from '../store/door.ts'
import { costNow } from './goods.ts'
import { round3 } from './lots.ts'

export function staleCount(here: World, changes: Change[]): boolean {
  for (const change of changes) {
    if (change.of !== 'slip') continue
    const slip = change.now as StoreSlip | null
    if (slip?.do !== 'count' || slip.state !== 'done') continue
    if (!putsStockRight(here, here.one('person', change.by))) return true
    const seen = new Set<string>(), moved = new Map<string, number>()
    for (const c of changes) {
      if (c.of !== 'trip' || c.was) continue
      const trip = c.now as Trip | null
      if (trip?.order !== slip.id || trip.do !== 'count') continue
      moved.set(trip.row, round3((moved.get(trip.row) ?? 0) + trip.n))
    }
    for (const line of slip.lines) {
      const current = hereIn(here, line.row, slip.store)
      if (current === undefined || current < 0 || line.uncounted || current !== line.was || seen.has(line.row)) return true
      if (here.one('row', line.row)?.lots && round3(line.n - current) !== (moved.get(line.row) ?? 0)) return true
      seen.add(line.row)
    }
  }
  return false
}
/** Somebody else counted this and handed it in, and no difference they found was changed on the way to the yes. */
function takenAsCounted(here: World, by: string, had: StoreSlip | null, slip: StoreSlip): boolean {
  const counted = had?.handed && !had.handed.back ? here.one('person', had.handed.by) : undefined
  if (!had || !counted || counted.id === by || samePerson(counted, here.one('person', by))) return false
  const found = (one: StoreSlip) => JSON.stringify(one.lines.map((line) => [line.row, round3(line.n - (line.was ?? 0))]).sort())
  return found(had) === found(slip)
}
/** Counts that somebody who is no owner finished or called off alone, and what the difference is worth at today's cost. One that came out as it should changed nothing, and one that somebody else counted, taken as they handed it in, had its second person. */
export function countedAlone(here: World, by: string, changes: Pick<Change, 'of' | 'was' | 'now'>[]): { slip: StoreSlip; cents: number }[] {
  if (isOwner(here.one('person', by))) return []
  return changes.flatMap(({ of, was: had, now }) => {
    const was = had as StoreSlip | null, slip = now as StoreSlip | null
    if (of !== 'slip' || slip?.do !== 'count' || was?.state === slip.state || !(slip.state === 'done' || (slip.state === 'off' && was?.state === 'done'))) return []
    const off = offIn(slip); if (!off.length) return []
    if (slip.state === 'done' && takenAsCounted(here, by, changes.find((one) => one.of === 'slip' && (one.now as StoreSlip | null)?.id === slip.id)?.was as StoreSlip | null, slip)) return []
    return [{ slip, cents: off.reduce((sum, line) => { const row = here.one('row', line.row), table = here.one('table', row?.table); return sum + Math.round(Math.abs(line.n - line.was!) * ((row && table && costNow(here, table, row)) ?? 0)) }, 0) }]
  })
}
