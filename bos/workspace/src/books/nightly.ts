// origin: siso build. Writes in the journal what the day before has brought: once a night, and again when a month was closed. Where a server runs it does so; where
// none does, the page of an owner. A day on which nothing happened leaves nothing.
import type { Box } from '../base/box.ts'
import { closedUntil } from '../profit/closed.ts'
import { dayKey } from '../fields/values.ts'
import { nextRuns } from './journal.ts'

const seen = new WeakMap<Box, string>()
/** How many pages were written. */
export function writeBooks(box: Box, by: string, now = Date.now()): number {
  if (!box.one('house', 'house')?.ledger?.on || !by) return 0
  const today = dayKey(now), mark = `${today} ${closedUntil(box) ?? ''}`; if (seen.get(box) === mark) return 0
  const runs = nextRuns(box, today, by, now); if (runs.length) box.quietly(() => { for (const one of runs) box.put('journal', one) })
  seen.set(box, mark); return runs.length
}
