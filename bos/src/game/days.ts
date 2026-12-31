// Days as "2026-12-23" and the sums with them. Small, and on its own: a page that only asks which day it is does not carry the whole game.
const MS = 86_400_000
const formats = new Map<string, Intl.DateTimeFormat>()
/** The calendar day of a moment in a zone, "2026-12-23". */
export function dayIn(zone: string, at: string | number | Date): string {
  let f = formats.get(zone)
  if (!f) formats.set(zone, f = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }))
  return f.format(new Date(at))
}
const stamp = (day: string) => Date.parse(`${day}T00:00:00Z`)
export const addDays = (day: string, days: number) => new Date(stamp(day) + days * MS).toISOString().slice(0, 10)
export const dayGap = (from: string, to: string) => Math.round((stamp(to) - stamp(from)) / MS)
/** 1 Monday to 7 Sunday. */
export const weekday = (day: string) => new Date(stamp(day)).getUTCDay() || 7
export const weekStart = (day: string) => addDays(day, 1 - weekday(day))
/** The same day some months later; the 31st lands on the last day of a shorter month. */
export function addMonths(day: string, months: number): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number]
  const last = new Date(Date.UTC(y, m + months, 0)).getUTCDate()
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10)
}
