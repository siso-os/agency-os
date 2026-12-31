// origin: siso build. Where things stand on a drawn calendar: side by side when they meet, and as bars across a week.
import { lastMoment } from './times.ts'

export interface Laid { id: string; start: number; end?: number; all?: boolean }
const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR
/** An item without an end is an hour. Drawn, nothing is shorter than a quarter of one, so two moments at once stand side by side. */
export const endOf = (one: Laid) => Math.max(one.end ?? one.start + HOUR, one.start + 15 * MINUTE)
/** It has days, not hours: a whole day, or as long as one. */
export const isLong = (one: Laid) => !!one.all || (one.end ?? 0) - one.start >= DAY
export interface Place { at: number; of: number; /** How many columns it can fill until something stands in its way. */ wide: number }
/** Items that meet stand in columns: which one is this, out of how many. */
export function columns(items: Laid[]): Map<string, Place> {
  const out = new Map<string, Place>()
  let group: Laid[] = [], until = 0
  const close = () => {
    const ends: number[] = [], where = group.map((one) => { let at = ends.findIndex((last) => last <= one.start); if (at < 0) at = ends.length; ends[at] = endOf(one); return at })
    group.forEach((one, n) => { let wide = 1; while (where[n]! + wide < ends.length && !group.some((other, m) => where[m] === where[n]! + wide && other.start < endOf(one) && endOf(other) > one.start)) wide += 1; out.set(one.id, { at: where[n]!, of: ends.length, wide }) })
    group = []; until = 0
  }
  for (const one of [...items].sort((a, z) => a.start - z.start || endOf(z) - endOf(a))) { if (group.length && one.start >= until) close(); group.push(one); until = Math.max(until, endOf(one)) }
  close()
  return out
}
export interface Bar<T> { item: T; /** The day of the week it begins on here, and how many it goes on. */ from: number; days: number; level: number; /** It began before this week, it goes on after it. */ before: boolean; after: boolean }
/** One week's items as bars, the long ones on top. `days` are midnights, with the one after the last. */
export function bars<T extends Laid>(items: T[], days: number[]): Bar<T>[] {
  const first = days[0]!, end = days.at(-1)!, levels: number[][] = [], at = (when: number) => { let n = 0; while (n < days.length - 2 && days[n + 1]! <= when) n += 1; return n }
  return items.filter((one) => one.start < end && lastMoment(one) >= first).map((item) => { const long = isLong(item), from = at(Math.max(first, item.start)), last = long ? at(Math.min(end - 1, lastMoment(item))) : from; return { item, from, days: last - from + 1, level: 0, before: long && item.start < first, after: long && lastMoment(item) >= end } })
    .sort((a, z) => Number(isLong(z.item)) - Number(isLong(a.item)) || a.from - z.from || z.days - a.days || a.item.start - z.item.start)
    .map((one) => { let level = levels.findIndex((taken) => !taken.some((day) => day >= one.from && day < one.from + one.days)); if (level < 0) { level = levels.length; levels.push([]) } for (let day = one.from; day < one.from + one.days; day++) levels[level]!.push(day); return { ...one, level } })
}
