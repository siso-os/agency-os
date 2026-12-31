// origin: siso build. When something is, in words: the rule it follows, and the days and hours it takes.
import { getLocale, intlLocale, dateFormat } from '@siso-blocks/ui'
import { weekdayOf, type Repeat } from '@siso-blocks/bos'
import { clock, clockSpan } from '../base/words.ts'
import { lastMoment, type Time } from './times.ts'
import type { Lang } from '../base/model.ts'

const nth = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
const how = (lang: Lang, options: Intl.DateTimeFormatOptions, day: string) => dateFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', { ...options, timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`))
const DAY = (lang: Lang, n: number, short: boolean) => (lang === 'vi' ? (n === 7 ? (short ? 'CN' : 'chủ nhật') : short ? `T${n + 1}` : `thứ ${['hai', 'ba', 'tư', 'năm', 'sáu', 'bảy'][n - 1]}`) : how('en', { weekday: short ? 'short' : 'long' }, `2026-01-${String(4 + n).padStart(2, '0')}`))
/** "every Tuesday", "mỗi thứ ba": the rule as somebody would say it. `start` is the first day it falls on. */
export function sayRepeat(repeat: Repeat | undefined, start: string, lang: Lang): string {
  if (!repeat || repeat.every === 'never') return ''
  const vi = lang === 'vi', step = Math.max(1, repeat.step ?? 1), n = (one: string, some: string) => (step === 1 ? one : step === 2 && !vi ? `every other ${one.slice(6)}` : some.replace('#', String(step))), until = repeat.until ? (vi ? `, đến ${how(lang, { day: 'numeric', month: 'long' }, repeat.until)}` : `, until ${how(lang, { day: 'numeric', month: 'long' }, repeat.until)}`) : ''
  if (repeat.every === 'day') return n(vi ? 'mỗi ngày' : 'every day', vi ? 'cứ # ngày' : 'every # days') + until
  if (repeat.every === 'month') {
    const date = repeat.date ?? Number(start.slice(8))
    if (step % 12 === 0) { const day = how(lang, { day: 'numeric', month: 'long' }, start), years = step / 12; return (years === 1 ? (vi ? `mỗi năm vào ${day}` : `every year on ${day}`) : vi ? `cứ ${years} năm vào ${day}` : `every ${years} years on ${day}`) + until }
    return `${n(vi ? 'mỗi tháng' : 'every month', vi ? 'cứ # tháng' : 'every # months')} ${vi ? `vào ngày ${date}` : `on the ${nth(date)}`}${until}`
  }
  const days = [...new Set(repeat.days?.length ? repeat.days : [weekdayOf(start)])].sort((a, z) => a - z), names = days.map((one) => DAY(lang, one, days.length > 2)), said = names.length > 1 ? `${names.slice(0, -1).join(', ')} ${vi ? 'và' : 'and'} ${names.at(-1)}` : names[0]!
  if (days.length === 7) return n(vi ? 'mỗi ngày' : 'every day', vi ? 'mỗi ngày, cứ # tuần' : 'every day, every # weeks') + until
  if (days.join() === '1,2,3,4,5' && step === 1) return (vi ? 'mỗi ngày làm việc' : 'every weekday') + until
  return (step === 1 ? `${vi ? 'mỗi' : 'every'} ${said}` : vi ? `cứ ${step} tuần vào ${said}` : step === 2 ? `every other week on ${said}` : `every ${step} weeks on ${said}`) + until
}
export const upFirst = (said: string) => said.replace(/^./u, (one) => one.toUpperCase())
export const say = (at: number, options: Intl.DateTimeFormatOptions) => dateFormat(intlLocale(getLocale()), options).format(at)
const sameDay = (a: number, z: number) => new Date(a).toDateString() === new Date(z).toDateString()
/** "Tuesday 23 December, 09:00 – 10:30", or the days it runs over. */
export function sayWhen(one: Pick<Time, 'start' | 'end' | 'all'>): string {
  const long = { weekday: 'long', day: 'numeric', month: 'long' } as const, last = lastMoment(one)
  if (one.all) return sameDay(one.start, last) ? say(one.start, long) : dateFormat(intlLocale(getLocale()), { weekday: 'short', day: 'numeric', month: 'long' }).formatRange(one.start, last)
  return sameDay(one.start, last) ? `${say(one.start, long)}, ${clockSpan(one.start, one.end)}` : `${say(one.start, { weekday: 'short', day: 'numeric', month: 'long' })} ${clock(one.start)} – ${say(one.end, { weekday: 'short', day: 'numeric', month: 'long' })} ${clock(one.end)}`
}
