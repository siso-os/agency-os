// origin: siso build. The last moment something can wait, as a row says it: "today", "by 12:30", "2 days late". Pure.
import { nextDay } from './need.ts'
import { clock, dayStart } from './words.ts'

/** Whole days it is over, 0 on the day itself. */
export const daysLate = (last: number, now: number) => Math.max(0, Math.round((dayStart(now) - dayStart(last)) / 86_400_000))
/** A day without an hour begins or ends at midnight: it is the whole of that day. */
export const isWholeDay = (last: number) => last === dayStart(last) || last === nextDay(last) - 1
export function byWhen(last: number, now: number, lang: 'en' | 'vi'): string {
  const late = daysLate(last, now)
  if (late) return lang === 'vi' ? `trễ ${late} ngày` : `${late} ${late === 1 ? 'day' : 'days'} late`
  if (isWholeDay(last)) return lang === 'vi' ? 'hôm nay' : 'today'
  return lang === 'vi' ? `trước ${clock(last)}` : `by ${clock(last)}`
}
