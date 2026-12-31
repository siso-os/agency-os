// origin: siso build. A claim that was paid with somebody's pay. The pay run that was agreed is the one record of it: nothing is written on the claim, so
// paying the run, taking that back or paying part of it shows here by itself. The page and the server both read it through this.
import type { PayRun } from '../base/model.ts'
import type { ClaimRecord } from './kinds.ts'

/** The claim as it stands: `inPay` is the month of the agreed pay it went onto, where it is paid once that person's line is. */
export function claimStanding(one: ClaimRecord, runs: readonly PayRun[]): ClaimRecord & { inPay?: string } {
  if (one.state !== 'approved') return one
  const run = runs.filter((each) => each.state === 'yes' && each.lines.some((line) => line.who === one.by && line.parts.some((part) => part.claim === one.id))).sort((a, z) => a.month.localeCompare(z.month) || a.n - z.n)[0]
  if (!run) return one
  // Paid whole, or this person's line paid off in parts.
  const due = run.lines.find((line) => line.who === one.by)!.due, theirs = run.payments?.filter((each) => each.who === one.by) ?? []
  const last = run.paid ?? (theirs.length && theirs.reduce((n, each) => n + each.cents, 0) >= due ? theirs.at(-1) : undefined)
  return last ? { ...one, inPay: run.month, state: 'paid', paid: { by: last.by, at: last.at, ref: run.month } } : { ...one, inPay: run.month }
}
