// origin: siso build. A shift in words, in the language of the house. No page here: a notice and a tool say it the same way.
import type { Duty, Lang, Post, Told } from '../base/model.ts'
import { wallOf } from '../calendar/times.ts'
import { MINUTE, dayAt, shown, timeOf } from './plan.ts'

const formats = new Map<string, Intl.DateTimeFormat>()
/** A day of the calendar ("2026-12-18"), whatever zone the reader sits in. */
export function sayDay(day: string, how: Intl.DateTimeFormatOptions, lang: Lang): string {
  const key = lang + JSON.stringify(how); let one = formats.get(key)
  if (!one) formats.set(key, one = new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', { ...how, timeZone: 'UTC' }))
  return one.format(wallOf(day))
}
export const SHORT = { weekday: 'short', day: 'numeric', month: 'short' } as const
export const clockOf = (at: number, zone: string) => timeOf(shown(at, zone) / MINUTE)
export const sayTimes = (one: { start: number; end: number }, zone: string) => `${clockOf(one.start, zone)} – ${clockOf(one.end, zone)}`
export const sayShift = (one: { start: number; end: number }, zone: string, lang: Lang) => `${sayDay(dayAt(one.start, zone), SHORT, lang)}, ${sayTimes(one, zone)}`
/** "9–17", for a piece with little room. */
export const brief = (from: number, until: number) => [from, until].map((at) => { const said = timeOf(at); return said.endsWith(':00') ? String(Number(said.slice(0, 2))) : said.replace(/^0/, '') }).join('–')
/** "7.5", "7,5". */
export const sayHours = (n: number, lang: Lang) => new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', { maximumFractionDigits: 1 }).format(n)

export interface Line { id: string; was?: Told; now?: Duty }
/** What one person is told when a plan is: only what is different for them. It follows the name of whoever planned. */
export function sayNews(lines: Line[], posts: Map<string, Post>, zone: string, lang: Lang, monday: string): string {
  const vi = lang === 'vi', [one] = lines, as = (each: { post?: string }) => { const name = posts.get(each.post ?? '')?.name; return name ? `, ${name}` : '' }
  if (lines.length === 1 && one) {
    const { was, now } = one
    if (was && now) {
      const same = was.start === now.start && was.end === now.end, days = dayAt(was.start, zone) === dayAt(now.start, zone)
      if (same) return vi ? `đã đổi ca ${sayShift(now, zone, lang)} của bạn${as(now)}` : `changed your shift on ${sayShift(now, zone, lang)}${as(now)}`
      return vi ? `đã dời ca của bạn từ ${sayShift(was, zone, lang)} sang ${days ? sayTimes(now, zone) : sayShift(now, zone, lang)}` : `moved your shift from ${sayShift(was, zone, lang)} to ${days ? sayTimes(now, zone) : sayShift(now, zone, lang)}`
    }
    if (now) return vi ? `đã xếp cho bạn ca ${sayShift(now, zone, lang)}${as(now)}` : `gave you a shift: ${sayShift(now, zone, lang)}${as(now)}`
    return vi ? `đã bỏ ca ${sayShift(was!, zone, lang)} của bạn` : `took you off ${sayShift(was!, zone, lang)}`
  }
  const fresh = lines.filter((each) => !each.was).length, moved = lines.filter((each) => each.was && each.now).length, gone = lines.length - fresh - moved, week = sayDay(monday, { day: 'numeric', month: 'short' }, lang)
  if (fresh === lines.length) return vi ? `đã xếp cho bạn ${fresh} ca trong tuần từ ${week}` : `gave you ${fresh} shifts in the week of ${week}`
  const parts = vi ? [fresh && `${fresh} ca mới`, moved && `${moved} ca đổi`, gone && `${gone} ca bỏ`] : [fresh && `${fresh} new`, moved && `${moved} moved`, gone && `${gone} taken out`]
  return `${vi ? 'đã đổi tuần từ' : 'changed your week of'} ${week}${vi ? ' của bạn' : ''}: ${parts.filter(Boolean).join(', ')}`
}
