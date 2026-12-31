// origin: siso build. The sums of time: minutes in a day, a week, a year of days off. No page here, so each of them can be tried alone.
import { getLocale, intlLocale, dateFormat } from '@siso-blocks/ui'
import type { Box } from '../base/box.ts'
import { newId, type Leave, type Person, type Shift, type Week } from '../base/model.ts'
import { dayStart } from '../base/words.ts'
import { dayAt, dayKey } from '../fields/values.ts'

export const MINUTE = 60_000, HOUR = 3_600_000
/** Past this a running clock was most likely forgotten, and the page asks when it stopped. */
export const FORGOTTEN = 14 * HOUR
/** The same hour so many days on, over a change of the clocks too. */
export const daysOn = (at: number, days: number) => { const day = new Date(at); day.setDate(day.getDate() + days); return day.getTime() }
export const mondayOf = (at: number) => { const start = dayStart(at); return daysOn(start, -((new Date(start).getDay() + 6) % 7)) }
export const weekId = (who: string, monday: number) => `${who} ${dayKey(monday)}`

/** Worked between two moments. A night shift counts on both its days; the rest comes off the day it began. */
export function minutesIn(shift: Shift, from: number, until: number, now: number): number {
  const end = shift.end ?? now, start = Math.max(shift.start, from), stop = Math.min(end, until)
  if (stop <= start) return 0
  return Math.max(0, Math.floor((stop - start) / MINUTE) - (shift.start >= from ? (shift.rest ?? 0) : 0))
}
export const minutesOf = (shifts: Shift[], from: number, until: number, now: number) => shifts.reduce((n, one) => n + minutesIn(one, from, until, now), 0)
/** Seven days of minutes, Monday first. */
export const weekOf = (shifts: Shift[], monday: number, now: number) => Array.from({ length: 7 }, (_, n) => minutesOf(shifts, daysOn(monday, n), daysOn(monday, n + 1), now))
/** 465 is "7:45". */
export const hm = (minutes: number) => `${Math.floor(minutes / 60)}:${String(Math.floor(minutes % 60)).padStart(2, '0')}`
export const running = (shifts: Shift[], who: string) => shifts.find((one) => one.who === who && one.end === undefined)
/** The shift already standing where this one wants to go. */
export const inTheWay = (shifts: Shift[], one: Shift, now: number) => shifts.find((other) => other.id !== one.id && other.who === one.who && other.start < (one.end ?? now) && (other.end ?? now) > one.start)
export const shut = (week: Week | undefined) => week?.state === 'sent' || week?.state === 'yes'

/** Off on this day, and said yes to. */
export const awayOn = (leaves: Leave[], who: string, day: string) => leaves.find((one) => one.who === who && one.state === 'yes' && one.from <= day && one.until >= day)
/** An answer to somebody's days off. `words` is what they are told. */
export const answerLeave = (box: Box, one: Leave, yes: boolean, words: string, why?: string) => box.together(() => { const answeredAt = Date.now(); box.patch('leave', one.id, { state: yes ? 'yes' : 'no', by: box.me, answeredAt, ...(why ? { why } : {}) }); box.put('notice', { id: newId(), to: one.who, by: box.me, at: answeredAt, words: `${words}${why ? `: ${why}` : ''}` }) })
/** Two days as one stretch, in the reader's language. */
export const span = (from: number, until: number) => dateFormat(intlLocale(getLocale()), { day: 'numeric', month: 'short' }).formatRange(new Date(from), new Date(until))
