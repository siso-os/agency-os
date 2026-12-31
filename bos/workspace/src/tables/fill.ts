// origin: siso build. How a few cells go on when they are dragged further: 1, 2 → 3; Mon → Tue; "Week 4" → "Week 5"; a day a month
// on from the last. Whatever has no pattern comes again.
import { getLocale } from '@siso-blocks/ui'
import { fold } from '../base/words.ts'

const DAY = 86_400_000, ISO = /^(\d{4})-(\d{2})-(\d{2})$/
/** Names that go round, short and long, in both languages. */
const names = (lang: string, days: boolean, how: 'short' | 'long') => { const as = new Intl.DateTimeFormat(lang, { [days ? 'weekday' : 'month']: how, timeZone: 'UTC' }); return Array.from({ length: days ? 7 : 12 }, (_, n) => as.format(days ? Date.UTC(2024, 0, 1 + n) : Date.UTC(2024, n, 15))) }
const plainMonths = Array.from({ length: 12 }, (_, n) => `Tháng ${n + 1}`), plainDays = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật']
let kept: string[][] | null = null
const rounds = () => (kept ??= [...['en', 'vi'].flatMap((lang) => [true, false].flatMap((days) => (['long', 'short'] as const).map((how) => names(lang, days, how)))), plainDays, plainMonths, ['Q1', 'Q2', 'Q3', 'Q4']])
const even = (list: number[]) => { const step = list[1]! - list[0]!; return list.every((one, n) => !n || Math.abs(one - list[n - 1]! - step) < 1e-9) ? step : null }
const tidy = (n: number) => Math.round(n * 1e10) / 1e10
const cased = (like: string, word: string) => (like === like.toLocaleUpperCase() && like.length > 1 && like !== like.toLocaleLowerCase() ? word.toLocaleUpperCase() : like === like.toLocaleLowerCase() ? word.toLocaleLowerCase() : word)
const monthOn = (y: number, m: number, d: number, n: number) => { const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate(); return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10) }

/** The next `n` values after these, or before them when `up`. `same`: only repeat. */
export function goOn(from: unknown[], n: number, up = false, same = false): unknown[] {
  const seen = up ? [...from].reverse() : from, rule = same || !seen.length ? null : ruleOf(seen)
  return Array.from({ length: n }, (_, k) => (rule ? rule(k + 1) : seen[k % seen.length]))
}
/** What stands so many places after the last of them, or nothing when they follow no rule. */
function ruleOf(seen: unknown[]): ((k: number) => unknown) | null {
  const many = seen.length, last = seen[many - 1]
  if (seen.every((one): one is number => typeof one === 'number')) { const step = many > 1 ? even(seen) : null; return step === null ? null : (k) => tidy((last as number) + step * k) }
  if (!seen.every((one): one is string => typeof one === 'string' && !!one.trim())) return null
  const days = seen.map((one) => ISO.exec(one))
  if (days.every((one) => !!one)) {
    const at = days.map((one) => ({ y: Number(one[1]), m: Number(one[2]), d: Number(one[3]) })), end = at[many - 1]!, months = at.map((one) => one.y * 12 + one.m), step = many > 1 ? even(months) : null
    // The same day of the month each time is a step of months; the last days of months are too, whatever their number.
    const lastDay = at.every((one) => one.d === new Date(Date.UTC(one.y, one.m, 0)).getUTCDate())
    if (step && (at.every((one) => one.d === end.d) || lastDay)) return (k) => monthOn(end.y, end.m, lastDay ? 31 : end.d, step * k)
    const by = many > 1 ? even(seen.map((one) => Date.parse(one) / DAY)) : 1
    return by === null ? null : (k) => new Date(Date.parse(last as string) + by * k * DAY).toISOString().slice(0, 10)
  }
  for (const round of [...rounds()].sort((a, z) => Number(getLocale() === 'vi' && z === plainMonths) - Number(getLocale() === 'vi' && a === plainMonths))) {
    const said = round.map(fold), at = seen.map((one) => said.indexOf(fold(one.trim())))
    if (at.some((one) => one < 0)) continue
    const size = round.length, step = many > 1 ? (at[1]! - at[0]! + size) % size : 1
    return at.every((one, i) => !i || (one - at[i - 1]! + size) % size === step) ? (k) => cased(last as string, round[(at[many - 1]! + step * k) % size]!) : null
  }
  // A number at the end of words: "Room 9", "INV-0099". What stands before it has to be the same in all of them.
  const ends = seen.map((one) => /^(.*?\D)(\d{1,12})$/s.exec(one)), first = ends[0]
  if (!first || !ends.every((one) => one?.[1] === first[1])) return null
  const figures = ends.map((one) => Number(one![2])), step = many > 1 ? even(figures) : 1, wide = ends[many - 1]![2]!
  return step === null ? null : (k) => { const next = figures[many - 1]! + step * k; return next < 0 ? last : `${first[1]}${wide[0] === '0' || wide.length > String(figures[many - 1]).length ? String(next).padStart(wide.length, '0') : next}` }
}
