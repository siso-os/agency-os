// origin: siso build. The time somebody spent in the app, as they see it themselves: today, this week beside their usual one, a year of
// days and their best stretch. It is theirs alone. Rest costs nothing in here: a week away is passed over and never breaks anything, and a
// long day counts for no more than a usual one.
import { addDays, dayGap, weekStart } from '@siso-blocks/bos'

/** One day of one person. `first` and `last`: when they were first and last at it. Never what they did or where. */
export interface ActiveDay { day: string; minutes: number; first: number; last: number }
export interface MyDays { days: ActiveDay[]; /** Since when the others here may see it. Nobody may until the person says so. */ shared: number | null }
export interface DaysSource {
  /** One more minute, said by the page while somebody is at it. */ beat(): void
  mine(): Promise<MyDays>
  /** Somebody else's: only when they share them, and nothing says why there are none. */ of(person: string): Promise<ActiveDay[] | null>
  share(on: boolean): Promise<MyDays>
}
declare module '../base/model-source.ts' { interface Source { /** The time spent in the app (`days/`). */ days?: DaysSource } }

/** A year and the days that fill its first week. Older ones are dropped. */
export const KEPT = 371
export const firstKept = (today: string) => addDays(today, 1 - KEPT)
const middle = (some: number[]) => { const all = [...some].sort((a, z) => a - z), n = all.length; return n ? (n % 2 ? all[(n - 1) / 2]! : (all[n / 2 - 1]! + all[n / 2]!) / 2) : 0 }
/** Weeks to look back at for a usual one, and how many there have to be before it is said. */
const LOOK = 10, ENOUGH = 3
export interface WeekDayTime { day: string; /** Nothing yet: it is still to come. */ minutes: number | null; /** What they usually have on this day. Not there before there are weeks enough to know. */ usual: number | null }
export function weekOf(days: readonly ActiveDay[], today: string): WeekDayTime[] {
  const monday = weekStart(today), by = new Map(days.map((one) => [one.day, one.minutes])), full: string[] = []
  for (let n = 1; n <= LOOK; n++) { const start = addDays(monday, -7 * n); if (Array.from({ length: 7 }, (_, k) => by.get(addDays(start, k)) ?? 0).some(Boolean)) full.push(start) }
  return Array.from({ length: 7 }, (_, k) => { const day = addDays(monday, k); return { day, minutes: day > today ? null : by.get(day) ?? 0, usual: full.length >= ENOUGH ? Math.round(middle(full.map((start) => by.get(addDays(start, k)) ?? 0))) : null } })
}
/** Every day of the year behind today, oldest first, from a Monday. `share`: 0 to 1 of a usual day of theirs, and never above it. */
export interface YearDay { day: string; minutes: number; share: number }
export function yearOf(days: readonly ActiveDay[], today: string): YearDay[] {
  const by = new Map(days.map((one) => [one.day, one.minutes])), some = days.map((one) => one.minutes).filter((n) => n >= 30), usual = Math.max(30, middle(some)), from = weekStart(firstKept(today)), out: YearDay[] = []
  for (let day = from; day <= today; day = addDays(day, 1)) { const minutes = by.get(day) ?? 0; out.push({ day, minutes, share: Math.min(1, minutes / usual) }) }
  return out
}
/** Days in a week that make it count, and how long somebody can be away before it is a new beginning. */
const STEADY = 3, AWAY = 42
export interface Stretch { weeks: number; from: string; until: string }
/** Their longest run of weeks. A quiet week or a holiday is passed over: it does not count, and it takes nothing away. */
export function bestStretch(days: readonly ActiveDay[]): Stretch | null {
  const weeks = new Map<string, number>(); for (const one of days) if (one.minutes >= 5) weeks.set(weekStart(one.day), (weeks.get(weekStart(one.day)) ?? 0) + 1)
  let best: Stretch | null = null, run: Stretch | null = null
  for (const start of [...weeks].filter(([, n]) => n >= STEADY).map(([key]) => key).sort()) { run = run && dayGap(run.until, start) <= AWAY + 7 ? { weeks: run.weeks + 1, from: run.from, until: start } : { weeks: 1, from: start, until: start }; if (!best || run.weeks > best.weeks) best = run }
  return best && best.weeks >= ENOUGH ? { ...best, until: addDays(best.until, 6) } : null
}
