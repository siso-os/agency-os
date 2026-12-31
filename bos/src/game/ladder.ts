// Time with the business: which step somebody has reached, which is next and how far they are between the two.
import { addDays, addMonths, dayGap } from './days.ts'
import type { LadderStep } from './engine.ts'

export interface LadderState extends LadderStep { on: string; state: 'reached' | 'next' | 'ahead'; daysLeft: number }
export interface Ladder { steps: LadderState[]; next: LadderState | null; days: number; /** 0 to 1 between the last step reached and the next. */ share: number }
export function ladderOf(steps: readonly LadderStep[], started: string, today: string): Ladder {
  const dated = steps.map((s) => ({ ...s, on: addDays(addMonths(started, s.after.months ?? 0), s.after.days ?? 0) })).sort((a, b) => (a.on < b.on ? -1 : a.on > b.on ? 1 : 0))
  const at = dated.findIndex((s) => s.on > today)
  const all = dated.map((s, i): LadderState => ({ ...s, state: s.on <= today ? 'reached' : i === at ? 'next' : 'ahead', daysLeft: Math.max(0, dayGap(today, s.on)) }))
  const next = at < 0 ? null : all[at]!, last = at < 0 ? all.at(-1)?.on ?? started : at > 0 ? all[at - 1]!.on : started
  return { steps: all, next, days: Math.max(0, dayGap(started, today)), share: next ? Math.min(1, Math.max(0, dayGap(last, today) / Math.max(1, dayGap(last, next.on)))) : 1 }
}
