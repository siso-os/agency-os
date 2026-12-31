// origin: a partner's rules, taken over. What was read out of a file: how much of it was right, which lines still wait for somebody, and who may close one.
// Pure, and by itself: the server asks it too.
import type { Person, Report, ReportLine } from '../base/model.ts'
import type { ReviewRole } from './kinds.ts'
import { canPost, nextReview } from './review.ts'
import { same } from '../base/merge.ts'

export interface Tally { right: number; differs: number; unknown: number; known: number; moved: number; refused: number; /** What is here, what they kept, and what the bank should show. */ came: number; fees: number }
export const tally = (lines: readonly ReportLine[]): Tally => { const many = (is: ReportLine['is']) => lines.filter((one) => one.is === is).length; return { right: many('right'), differs: many('differs'), unknown: many('unknown'), known: many('known'), moved: many('moved'), refused: many('refused'), came: lines.reduce((n, one) => n + (one.is === 'right' ? one.cents ?? 0 : 0), 0), fees: lines.reduce((n, one) => n + (one.is === 'right' ? one.fee ?? 0 : 0), 0) } }
/** Those somebody still has to look at. */
export const isOpen = (one: ReportLine) => !one.closed && (one.is === 'differs' || one.is === 'unknown' || one.is === 'refused')
export const openIn = (report: Pick<Report, 'lines'>) => report.lines.filter(isOpen)
export function wrongReport(was: Report | null, now: Report | null, me: Pick<Person, 'id' | 'agent' | 'access'>, role?: ReviewRole): 'fixed' | 'name' | 'agent' | 'owner' | undefined {
  if (!now || !Array.isArray(now.lines)) return 'fixed'
  if (now.of === 'carrier') {
    if (me.agent) return 'agent'
    if (!role) return 'owner'
    if (!was && (new Set(now.lines.map(line => line.row)).size !== now.lines.length || now.lines.length > 5000)) return 'fixed'
    if (!was && now.lines.some(line => line.is === 'right') && !canPost(role)) return 'owner'
  }
  if (!was) return now.by !== me.id ? 'name' : now.lines.some(one => one.closed || one.reviews) ? 'fixed' : undefined
  if (was.of === 'carrier' && was.lines.some(line => line.is === 'ready') && !now.lines.some(line => line.is === 'ready')) {
    if (!canPost(role)) return 'owner'
    const lines = was.lines.map(line => line.is === 'ready' ? { ...line, is: 'right' } : line)
    return same({ ...was, lines, fees: now.fees, bill: now.bill }, now) ? undefined : 'fixed'
  }
  if (!same({ ...was, lines: [] }, { ...now, lines: [] }) || now.lines.length !== was.lines.length) return 'fixed'
  for (const [n, one] of now.lines.entries()) {
    const had = was.lines[n]!; if (same(one, had)) continue
    if (me.agent) return 'agent'
    if (was.of === 'carrier') {
      const step = Array.isArray(one.reviews) && one.reviews.at(-1)
      if (!step || !role || step.by !== me.id || step.role !== role) return 'name'
      const next = nextReview(had, me.id, role, step)
      if (next === 'name') return 'name'
      if (!same(next, one)) return 'fixed'
      continue
    }
    if (had.closed || !one.closed || !isOpen(had) || !same({ ...one, closed: undefined }, { ...had, closed: undefined })) return 'fixed'
    if (one.closed.by !== me.id || (was.by === me.id && me.access !== 'owner')) return 'name'
  }
}
