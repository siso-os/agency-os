// A statement decision is a record of agreement. It never posts a payment or releases a debt.
import { isOwner, works, type World } from '../base/line.ts'
import type { Box } from '../base/box.ts'
import type { Person, ReportLine } from '../base/model.ts'
import { limitsOf, raises } from '../roles/api.ts'
import type { Resolution, ReviewRole, ReviewStep } from './kinds.ts'

export function roleOf(here: World, me: Person | undefined): ReviewRole | undefined {
  if (!me || !works(me)) return
  if (isOwner(me)) return 'owner'
  if (raises(limitsOf(here, me), me, 'entry')) return here.one('house', 'house')?.courierChief === me.id ? 'chief' : 'accountant'
}
export const canPost = (role?: ReviewRole) => role === 'owner' || role === 'chief'
const resolution = (action: string): action is Resolution => ['theirs', 'claim', 'other'].includes(action)
export const waiting = (line: ReportLine) => {
  const last = line.reviews?.at(-1)
  return last && resolution(last.action) ? last : undefined
}

/** Rebuild the only legal next version from the stored history and the signed-in writer. */
export function nextReview(line: ReportLine, by: string, role: ReviewRole, step: ReviewStep): ReportLine | 'why' | 'name' | 'gone' {
  if (line.closed || !['differs', 'unknown', 'refused'].includes(line.is)) return 'gone'
  if (typeof step.why !== 'string' || step.why.trim().length < 5) return 'why'
  const last = line.reviews?.at(-1), action = step.action, at = step.at, why = step.why.trim()
  if (!Number.isSafeInteger(at) || at < (last?.at ?? 0)) return 'gone'
  const reviews = [...(line.reviews ?? []), { by, role, action, at, why }]
  if (last && resolution(last.action)) {
    if (last.by === by || !canPost(role)) return 'name'
    if (action === 'approve') return { ...line, reviews, closed: { by, at, why, how: last.action } }
    if (action !== 'return') return 'gone'
  } else if (!resolution(action)) return 'gone'
  return { ...line, reviews }
}
export function review(box: Box, id: string, row: number, action: ReviewStep['action'], why: string) {
  const report = box.one('report', id), line = report?.lines.find(one => one.row === row)
  if (!line || !report || report.of !== 'carrier') return 'gone'
  const role = roleOf(box, box.one('person', box.me))
  if (!role) return 'name'
  const next = nextReview(line, box.me, role, { by: box.me, role, action, why, at: Date.now() })
  if (typeof next === 'string') return next
  box.quietly(() => box.patch('report', id, { lines: report.lines.map(one => one === line ? next : one) }))
}
