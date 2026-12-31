// origin: siso build. Days and hours for somebody outside: in the house's language, on whichever clock is asked for.
import type { Box } from '../base/box.ts'
import { DAY, wall, zoneOf } from '../calendar/times.ts'

const formats = new Map<string, Intl.DateTimeFormat>()
export function sayIn(lang: string, zone: string, at: number, how: Intl.DateTimeFormatOptions): string {
  const key = `${lang} ${zone} ${JSON.stringify(how)}`; let one = formats.get(key)
  if (!one) { one = new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', { ...how, ...(zone ? { timeZone: zone } : {}) }); formats.set(key, one) }
  return one.format(at)
}
export const HM = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const
export const clockIn = (box: Pick<Box, 'one'>, at: number, zone = zoneOf(box)) => { const lang = box.one('house', 'house')?.lang ?? 'en'; return `${sayIn(lang, zone, at, { weekday: 'short', day: 'numeric', month: 'short' })} ${sayIn(lang, zone, at, HM)}` }
/** Every clock by its name in small letters. A stranger may write one in a thousand ways, and each way would be remembered. */
const clocks = new Map([...Intl.supportedValuesOf('timeZone'), 'Asia/Ho_Chi_Minh', 'Asia/Kolkata', 'Asia/Kathmandu', 'Asia/Yangon', 'Europe/Kyiv', 'America/Nuuk', 'UTC'].map((one) => [one.toLowerCase(), one]))
export function clockOf(said: unknown): string | undefined {
  if (typeof said !== 'string' || !/^[a-z][\w+/-]{1,39}$/i.test(said)) return
  const had = clocks.get(said.toLowerCase())
  if (had) return had
  try { new Intl.DateTimeFormat('en', { timeZone: said }) } catch { return }
  clocks.set(said.toLowerCase(), said); return said
}
/** The clock they read. One that shows what ours shows, in summer and in winter, is ours by another name. */
export function readsOn(box: Pick<Box, 'one'>, said: unknown, now = Date.now()): string {
  const own = zoneOf(box), theirs = clockOf(said)
  return !theirs || [now, now + 182 * DAY].every((at) => wall(at, theirs) === wall(at, own)) ? own : theirs
}
