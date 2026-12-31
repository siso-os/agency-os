// Local workspaces check the whole save against the pre-edit stock, before any optimistic trips.
// The optional SQL connector performs this check under the inventory engine's own locks.
import type { Change, StoreSlip, Trip } from '../base/model.ts'
import { isOwner, type World } from '../base/line.ts'
import { hereIn } from '../store/door.ts'
import { round3 } from './lots.ts'

export function staleCount(here: World, changes: Change[]): boolean {
  for (const change of changes) {
    if (change.of !== 'slip') continue
    const slip = change.now as StoreSlip | null
    if (slip?.do !== 'count' || slip.state !== 'done') continue
    if (!isOwner(here.one('person', change.by))) return true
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
