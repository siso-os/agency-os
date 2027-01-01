// origin: siso build. A shop one can walk into: whether its doors are open just now, and whether it is light outside there.
import { DAY, dayIn, hourIn, wall } from '../../base/clock.ts'
import { normalizeLocaleTag } from '../../base/kind.ts'
import { openSpans } from '../../inbox/door.ts'
import type { Place } from '../settings.ts'
import { t } from './i18n.ts'
import { shop, type Lang } from './now.ts'

/** Ten past six is "18:10", on the clock of the house. */
const clock = (at: number, zone: string) => { const minutes = Math.round((wall(at, zone) % DAY) / 60_000); return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}` }
/** Whether one can go in, in words, and nothing where the house never said when it is open. A day the whole house is shut counts here as well. */
export function openSaid(lang: Lang, hours: Place['hours']): { open: boolean; said: string } | null {
  if (!hours?.days.length) return null
  const { now, zone, house } = shop(), [next] = openSpans({ zone, ...(house.hours ? { hours: house.hours } : {}) }, now, now + 8 * DAY, hours).sort((a, b) => a.from - b.from); if (!next) return null
  if (next.from <= now) return { open: true, said: t(lang, 'openUntil', { h: clock(next.until, zone) }) }
  const h = clock(next.from, zone); if (dayIn(next.from, zone) === dayIn(now, zone)) return { open: false, said: t(lang, 'opensAt', { h }) }
  return { open: false, said: t(lang, 'opensOn', { h, d: new Intl.DateTimeFormat(normalizeLocaleTag(lang), { weekday: 'long', timeZone: 'UTC' }).format(wall(next.from, zone)) }) }
}
const named = (lang: Lang, day: number, weekday: 'short' | 'long') => new Intl.DateTimeFormat(normalizeLocaleTag(lang), { weekday, timeZone: 'UTC' }).format(Date.UTC(2023, 0, 1 + day))
/** Its usual week in a few letters: "Mon–Sat 9:00–18:00". */
export function weekSaid(lang: Lang, hours: Place['hours'], everyDay: string): string {
  if (!hours?.days.length) return ''
  const days = [1, 2, 3, 4, 5, 6, 0].filter((one) => hours.days.includes(one)), at = days.map((one) => (one + 6) % 7), runs = at.every((one, i) => !i || one === at[i - 1]! + 1), say = (day: number) => named(lang, day, 'short'), short = (time: string) => time.replace(/^0/, '')
  return `${days.length === 7 ? everyDay : runs && days.length > 2 ? `${say(days[0]!)}–${say(days.at(-1)!)}` : days.map(say).join(', ')} ${short(hours.from)}–${short(hours.until)}`
}
/** One day that somebody asks about, the next one of that name: when its doors are open then, and nothing where they stay shut. */
export function dayOpen(lang: Lang, hours: Place['hours'], day: number | 'today' | 'tomorrow'): { day: string; hours: string } {
  const { now, zone, house } = shop(), dayOf = (at: number) => new Date(wall(at, zone)).getUTCDay(), on = day === 'today' ? 0 : day === 'tomorrow' ? 1 : (day - dayOf(now) + 7) % 7, at = now + on * DAY, date = dayIn(at, zone)
  const spans = hours?.days.length ? openSpans({ zone, ...(house.hours ? { hours: house.hours } : {}) }, now - DAY, at + 2 * DAY, hours).filter((one) => dayIn(one.from, zone) === date) : []
  return { day: named(lang, dayOf(at), 'long'), hours: spans.map((one) => `${clock(one.from, zone)}–${clock(one.until, zone)}`).join(', ') }
}
/** From five in the afternoon until seven in the morning the windows are lit. */
export const isDusk = (): boolean => { const hour = hourIn(shop().now, shop().zone); return hour >= 17 || hour < 7 }
