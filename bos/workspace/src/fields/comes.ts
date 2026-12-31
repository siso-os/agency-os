// origin: siso build. Work that comes back: on the days of the calendar, or so long after it was done, and never more than one of it. And a day it cannot be
// begun before, which is not the day it is wanted by. Pure.
import type { Repeat } from '@siso-blocks/bos'
import { nextRepeats } from '@siso-blocks/bos'
import type { Lang, Row } from '../base/model.ts'
import { dayAfter } from '../calendar/times.ts'

export type Again = NonNullable<Row['again']>
const DAY = 86_400_000, days = (from: string, until: string) => Math.round((Date.parse(until) - Date.parse(from)) / DAY)
/** So long after a day: the same date in another month, its last day where the month has no such date. */
export const longAfter = ({ every, step }: Repeat, day: string): string | undefined => (every === 'never' ? undefined : nextRepeats({ every, ...(step ? { step } : {}) }, day, dayAfter(day), 1)[0])
/** The next day of it, finished today. `was`: the day this one stood on. What was missed in between is left out, so there is never a pile. */
export function nextDay({ repeat, start, after }: Again, was: string, today: string): string | undefined {
  if (after) return longAfter(repeat, today)
  const next = nextRepeats(repeat, start, was, 2).find((day) => day > was)
  return next && next < today ? nextRepeats(repeat, start, today, 1)[0] : next
}
/** As many days ahead of the day it is wanted by as this time; nothing where no day says so. */
export const heldNext = (held: string | undefined, was: string, next: string): string | undefined => { const ahead = held ? days(held, was) : -1; return ahead >= 0 ? dayAfter(next, -ahead) : undefined }
/** It cannot be begun yet. */
export const waitsUntil = (row: Pick<Row, 'notBefore'> | undefined, today: string): string | undefined => (row?.notBefore && row.notBefore > today ? row.notBefore : undefined)
export function isDay(said: unknown): said is string {
  if (typeof said !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(said)) return false
  const at = Date.parse(said) // 30 February reads as 2 March: what comes back has to be what was said.
  return !Number.isNaN(at) && new Date(at).toISOString().slice(0, 10) === said
}

/** The usual ones. */
export const AFTER: Repeat[] = [{ every: 'day', step: 3 }, { every: 'week' }, { every: 'week', step: 2 }, { every: 'month' }, { every: 'month', step: 3 }, { every: 'month', step: 6 }, { every: 'month', step: 12 }]
export function sayAfter({ every, step = 1 }: Repeat, lang: Lang): string {
  const years = every === 'month' && step % 12 === 0, n = years ? step / 12 : step
  if (lang === 'vi') return `${n} ${years ? 'năm' : every === 'day' ? 'ngày' : every === 'week' ? 'tuần' : 'tháng'} sau khi xong`
  const unit = years ? 'year' : every; return `${n === 1 ? 'a' : n} ${unit}${n === 1 ? '' : 's'} after it is done`
}
