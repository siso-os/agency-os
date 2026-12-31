// origin: siso build. How a day is written in a field: short, with its weekday, and the year only when it is not this one. say-date.ts reads every one of them back.
import { getLocale, intlLocale } from '../i18n/i18n.ts'
import { getRegion } from '../region/region.ts'
import { daysBetween, twelveIn, weekdayOf } from './say-date.ts'

const VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
/** The day with its weekday and its year, in the words of the language: "T6, 8/1/2027". */
export function dayText(key: string, today: string, full = false): string {
  const year = full || key.slice(0, 4) !== today.slice(0, 4)
  if (getLocale() === 'vi') return `${VI[weekdayOf(key)]}, ${Number(key.slice(8))}/${Number(key.slice(5, 7))}${year ? `/${key.slice(0, 4)}` : ''}`
  return new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' }).format(new Date(`${key}T00:00:00Z`)).replace(',', '').replace('Sept', 'Sep')
}
/** "15:00", or "3:00 PM" in English where the country writes it so. The value of a field stays HH:MM. */
export function timeText(time: string): string {
  if (!time || getLocale() !== 'en' || !twelveIn(getRegion().timeZone)) return time
  const hour = Number(time.slice(0, 2))
  return `${hour % 12 || 12}${time.slice(2)} ${hour < 12 ? 'AM' : 'PM'}`
}
/** "tomorrow", "in 9 days", "3 weeks ago". */
export function farText(key: string, today: string): string {
  const by = daysBetween(today, key), say = new Intl.RelativeTimeFormat(intlLocale(getLocale()), { numeric: 'auto' }), far = Math.abs(by)
  return far < 14 ? say.format(by, 'day') : far < 61 ? say.format(Math.round(by / 7), 'week') : far < 365 ? say.format(Math.round(by / 30.44), 'month') : say.format(Math.round(by / 365.25), 'year')
}
