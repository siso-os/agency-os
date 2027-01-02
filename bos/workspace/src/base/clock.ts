// origin: siso build. Days and hours as a clock on the wall somewhere shows them. Nothing of the screens is behind it, so a server and a
// small program read it too.
import type { Box } from './box.ts'

export const DAY = 86_400_000, HOUR = 3_600_000, MINUTE = 60_000
const formats = new Map<string, Intl.DateTimeFormat>()
const formatOf = (zone: string) => { let one = formats.get(zone); if (!one) { const how = { year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' } as const; try { one = new Intl.DateTimeFormat('en-US', { ...how, ...(zone ? { timeZone: zone } : {}) }) } catch { one = new Intl.DateTimeFormat('en-US', how) } formats.set(zone, one) } return one }
// Payroll and scheduling repeatedly ask about the same instants. Cache exact
// timestamps so a change of offset within a day still goes through Intl.
const readings = new Map<string, Map<number, number>>()
/** What a clock on the wall there shows, counted as if it hung in Greenwich. */
export function wall(at: number, zone: string): number {
  let recent = readings.get(zone)
  if (!recent) {
    if (readings.size >= 16) readings.clear()
    readings.set(zone, recent = new Map())
  }
  const cached = recent.get(at)
  if (cached !== undefined) return cached
  const said: Record<string, number> = {}
  for (const { type, value } of formatOf(zone).formatToParts(at)) said[type] = Number(value)
  const value = Date.UTC(said.year!, said.month! - 1, said.day, said.hour, said.minute) + (((at % MINUTE) + MINUTE) % MINUTE)
  if (recent.size >= 4096) recent.clear()
  recent.set(at, value)
  return value
}
/** The moment that clock shows this. An hour that is left out in spring comes an hour later; one that comes twice is the first of them. */
export function fromWall(shown: number, zone: string): number {
  const first = shown - (wall(shown, zone) - shown), at = shown - (wall(first, zone) - first), before = at - HOUR
  if (new Date(shown).getUTCHours() >= 4) return at
  return wall(before, zone) === shown ? before : wall(at, zone) < shown ? Math.max(first, at) : at
}
export const keyOf = (shown: number) => new Date(shown).toISOString().slice(0, 10)
export const wallOf = (day: string) => Date.parse(`${day}T00:00:00Z`)
export const dayAfter = (day: string, days = 1) => keyOf(wallOf(day) + days * DAY)
/** The day it is there. */
export const dayIn = (at: number, zone: string) => keyOf(wall(at, zone))
/** The hour a clock shows there, 0 to 23. With no place known, the clock of this device. */
export const hourIn = (at: number, zone: string | undefined) => (zone ? Math.floor((wall(at, zone) % DAY) / HOUR) : new Date(at).getHours())
export const zoneOf = (box: Pick<Box, 'one'>) => box.one('house', 'house')?.zone ?? ''
/** The same hour so many days on, over a change of the clocks too. */
export const daysOn = (at: number, days: number) => { const day = new Date(at); day.setDate(day.getDate() + days); return day.getTime() }
/** 465 is "7:45". */
export const hm = (minutes: number) => `${Math.floor(minutes / 60)}:${String(Math.floor(minutes % 60)).padStart(2, '0')}`
