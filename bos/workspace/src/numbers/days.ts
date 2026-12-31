// origin: siso build. Days, weeks and months as keys ("2026-12-23", the Monday of a week, "2026-12"), on the clock of the house's zone.
import { getLocale, intlLocale } from '@siso-blocks/ui'
import { dayAfter, dayIn, fromWall, keyOf, wallOf } from '../calendar/times.ts'
/** The clock of the house, for whoever counts by days. */
export { dayAfter, zoneOf } from '../calendar/times.ts'

export type Stretch = 'day' | 'week' | 'month'
const kept = new Map<string, string>()
/** The day a moment falls on there. A quarter of an hour is never on two days, so each is worked out once. */
export function dayOf(at: number, zone: string): string {
  const key = `${Math.floor(at / 900_000)} ${zone}`; let day = kept.get(key)
  if (day === undefined) { if (kept.size > 50_000) kept.clear(); kept.set(key, day = dayIn(at, zone)) }
  return day
}
/** The first moment of a day there. */
export const beginOf = (day: string, zone: string) => fromWall(wallOf(day), zone)
export const gap = (from: string, until: string) => Math.round((wallOf(until) - wallOf(from)) / 86_400_000)
export const mondayIn = (day: string) => dayAfter(day, -((new Date(wallOf(day)).getUTCDay() + 6) % 7))
/** The stretch a day belongs to. */
export const inStretch = (day: string, step: Stretch) => (step === 'day' ? day : step === 'week' ? mondayIn(day) : day.slice(0, 7))
export function moveStretch(key: string, step: Stretch, by: number): string {
  if (step !== 'month') return dayAfter(key, step === 'week' ? by * 7 : by)
  const [year = 0, month = 1] = key.split('-').map(Number)
  return keyOf(Date.UTC(year, month - 1 + by, 1)).slice(0, 7)
}
export const firstDay = (key: string) => (key.length === 7 ? `${key}-01` : key)
export const lastDay = (key: string, step: Stretch) => dayAfter(firstDay(moveStretch(key, step, 1)), -1)
/** How many stretches lie between two of them. */
export const stretchesTo = (from: string, until: string, step: Stretch) => (step === 'month' ? (Number(until.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(until.slice(5, 7)) - Number(from.slice(5, 7)) : Math.round(gap(from, until) / (step === 'week' ? 7 : 1)))

const says = (how: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(intlLocale(getLocale()), { timeZone: 'UTC', ...how })
const other = (key: string) => (key.slice(0, 4) === String(new Date().getFullYear()) ? {} : { year: 'numeric' as const })
/** On an axis: the short month, or the day with it. */
export const shortly = (key: string) => (key.length === 7 ? says({ month: 'short' }).format(wallOf(`${key}-01`)) : says({ day: 'numeric', month: 'short' }).format(wallOf(key)))
/** In full: the month, the first and last day of the week, or the weekday with its date. */
export function fully(key: string, step: Stretch): string {
  if (step === 'month') return says({ month: 'long', ...other(key) }).format(wallOf(firstDay(key)))
  if (step === 'week') return says({ day: 'numeric', month: 'short', ...other(key) }).formatRange(wallOf(key), wallOf(dayAfter(key, 6)))
  return says({ weekday: 'long', day: 'numeric', month: 'long', ...other(key) }).format(wallOf(key))
}
export const sayDay = (day: string) => says({ day: 'numeric', month: 'long', ...other(day) }).format(wallOf(day))
