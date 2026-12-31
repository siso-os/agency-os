// origin: siso build. A day and an hour as the marketing pages write them, in the reader's own way. Days are "2026-12-24", hours "2026-12-24T19:30".
import { getLocale, intlLocale, dateFormat } from '@siso-blocks/ui'

const at = (day: string) => new Date(`${day.slice(0, 10)}T12:00:00`)
const how = (day: string, options: Intl.DateTimeFormatOptions) => dateFormat(intlLocale(getLocale()), options).format(at(day))
const vi = () => getLocale() === 'vi'
/** "24/12" in both: a calendar is read by its numbers. */
export const dayShort = (day: string) => (vi() || !/^en-US/.test(intlLocale(getLocale())) ? `${day.slice(8, 10)}/${day.slice(5, 7)}` : `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`)
/** "T5", "Thu". */
export const weekday = (day: string) => (vi() ? (at(day).getDay() ? `T${at(day).getDay() + 1}` : 'CN') : how(day, { weekday: 'short' }))
/** The name of a week, above its days: the month is said once. */
export const span = (from: string, until: string) => dateFormat(intlLocale(getLocale()), { day: 'numeric', month: 'short' }).formatRange(at(from), at(until))
export const spanTight = (from: string, until: string) => (from === until ? dayShort(from) : `${dayShort(from)}–${dayShort(until)}`)
/** "25/12 19:30". */
export const hourOf = (when: string | undefined) => (when ? `${dayShort(when)} ${when.slice(11, 16)}` : '')
export const DAY_ONE = '2026-01-05'
