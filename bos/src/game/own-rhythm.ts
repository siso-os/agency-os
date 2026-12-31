// A rhythm of one's own: how many days a week somebody usually gets something done, learned from their last weeks, and how long they have
// kept to it. It never asks for more than three. Days off ask for less, a week away asks for nothing, and once in a month a short week is
// let pass. A week is judged by what was asked in that week, so what was kept stays kept when the target moves. Pure: days in, weeks out.
import { addDays, weekday, weekStart } from './days.ts'

export const RHYTHM_START = 2, RHYTHM_MOST = 3, RHYTHM_LEARNS = 8
/** kept: enough days. grace: short, and let pass (once a month). away: no day of it was theirs to work. open: still running. fresh: short, and counting begins anew. */
export type OwnWeekState = 'kept' | 'grace' | 'away' | 'open' | 'fresh'
export interface OwnWeek { start: string; /** The days something was finished on. */ days: string[]; goal: number; state: OwnWeekState }
export interface OwnRhythm {
  weeks: OwnWeek[]; now: OwnWeek
  /** Weeks kept, one after the other; this one too once it is. Away and grace neither count nor end it. */
  run: number; best: number
  /** Where the target of this week is from: the house said so, their own weeks, or it is where everybody begins. */
  from: 'set' | 'learned' | 'start'
  /** This month's grace is still there. */
  grace: boolean
  /** The last finished week was short: a new beginning, never a loss. */
  fresh: boolean
}
const middle = (all: number[]) => { const some = [...all].sort((a, z) => a - z), n = some.length >> 1; return some.length % 2 ? some[n]! : (some[n - 1]! + some[n]!) / 2 }
/** What a week asks, from the finished weeks before it that had any work in them. */
export function learnedGoal(before: readonly number[]): { goal: number; learned: boolean } {
  const last = before.slice(-RHYTHM_LEARNS), worked = last.filter((n) => n > 0)
  return last.length >= 2 && worked.length ? { goal: Math.min(RHYTHM_MOST, Math.max(1, Math.floor(middle(worked)))), learned: true } : { goal: RHYTHM_START, learned: false }
}
export interface OwnRhythmRules { /** 1 Monday to 7 Sunday. */ workDays?: readonly number[]; away?: readonly string[]; /** So many days a week, said by the house instead of learned. */ set?: number }
export function ownRhythm(worked: Iterable<string>, today: string, { workDays = [1, 2, 3, 4, 5], away = [], set }: OwnRhythmRules = {}): OwnRhythm {
  const done = new Set([...worked].filter((day) => day <= today)), off = new Set(away), last = weekStart(today), first = [...done].sort()[0], weeks: OwnWeek[] = [], counts: number[] = [], spent = new Set<string>()
  let run = 0, best = 0, learned = false
  for (let start = first ? weekStart(first) : last; start <= last; start = addDays(start, 7)) {
    const all = Array.from({ length: 7 }, (_, n) => addDays(start, n)), days = all.filter((day) => done.has(day)), theirs = all.filter((day) => workDays.includes(weekday(day)) && !off.has(day)).length
    const asks = learnedGoal(counts), goal = Math.min(set ?? asks.goal, theirs), month = all[6]!.slice(0, 7), running = start === last
    learned = asks.learned
    // Days worked in a week away are a gift, not a debt: they keep the week.
    let state: OwnWeekState = days.length && days.length >= goal ? 'kept' : !goal ? 'away' : running ? 'open' : 'fresh'
    if (state === 'fresh' && run && !spent.has(month)) { spent.add(month); state = 'grace' }
    if (state === 'kept') run += 1; else if (state === 'fresh') run = 0
    best = Math.max(best, run); weeks.push({ start, days, goal, state })
    if (!running && state !== 'away') counts.push(days.length)
  }
  const now = weeks.at(-1)!
  return { weeks, now, run, best, from: set !== undefined ? 'set' : learned ? 'learned' : 'start', grace: !spent.has(today.slice(0, 7)), fresh: weeks.at(-2)?.state === 'fresh' }
}
