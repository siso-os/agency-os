// origin: siso build. What the pages of Targets show, worked out of what is kept: the targets of a month with how far each is, and which posts wait for another look.
import type { ViewAccount, ViewSnap } from '../post-views/index.ts'
import { progressOf, wasRead } from './kept.ts'
import type { ClientPost, PostTarget } from './kinds.ts'
import type { TargetProgressReport } from './model.ts'

export interface Going { one: PostTarget; report: TargetProgressReport }
export function goingIn(month: string, targets: readonly PostTarget[], posts: readonly ClientPost[], accounts: readonly ViewAccount[], snaps: readonly ViewSnap[], now: number): { all: Going[]; out: number; many: number } {
  const all = targets.filter((one) => one.month === month).map((one) => ({ one, report: progressOf(one, posts, accounts, snaps, now) })).sort((a, z) => a.report.completionBps - z.report.completionBps)
  // More than was agreed for one client does not make up for another.
  return { all, out: all.reduce((n, { report }) => n + Math.min(report.counted, report.target), 0), many: all.reduce((n, { report }) => n + report.target, 0) }
}
export const newestPosts = (all: readonly ClientPost[]) => all.slice().sort((a, z) => (z.on ?? z.at) - (a.on ?? a.at))
/** Out, and nobody but whoever wrote it says so. */
export const waitsForLook = (one: ClientPost, snaps: readonly ViewSnap[]) => one.state === 'published' && !one.checked && !wasRead(snaps, one)
export const openAccounts = (all: readonly ViewAccount[]) => all.filter((one) => one.status !== 'disconnected')
