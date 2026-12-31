// origin: siso build. The sums and days of a bill that repeats: when it goes out, for which days, what a part of a month comes to, and what
// all of them are worth a month. Days are plain days of the house ("2026-12-26") and money is whole cents: nothing here knows of a clock or a time zone.
import { billSum } from '../base/bill-sum.ts'
import type { Bill } from '../base/model.ts'
import { dayAfter } from '../calendar/times.ts'
import type { Every, Repeat, RepeatStep } from './kinds.ts'

type Lines = Bill['lines']
export const EVERY: Every[] = ['week', 'month', 'quarter', 'year']
const MONTHS: Record<Exclude<Every, 'week'>, number> = { month: 1, quarter: 3, year: 12 }
const at = (day: string) => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)))
export const daysBetween = (from: string, until: string) => Math.round((at(until) - at(from)) / 86_400_000)
const lastDate = (year: number, month: number) => new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
/** The day of the bill that many times after the first. Counted from the first and not from the one before: 31 January, 28 February, 31 March. */
export function nth(from: string, every: Every, n: number): string {
  if (every === 'week') return dayAfter(from, 7 * n)
  const months = Number(from.slice(0, 4)) * 12 + Number(from.slice(5, 7)) - 1 + n * MONTHS[every], year = Math.floor(months / 12), month = months - year * 12
  return `${String(year).padStart(4, '0')}-${String(month + 1).padStart(2, '0')}-${String(Math.min(Number(from.slice(8, 10)), lastDate(year, month))).padStart(2, '0')}`
}
/** So many times it has come round by that day. Before the first day it is less than nothing. */
function turnOf(from: string, every: Every, day: string): number {
  const about = every === 'week' ? Math.floor(daysBetween(from, day) / 7) : Math.floor(((Number(day.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(day.slice(5, 7)) - Number(from.slice(5, 7))) / MONTHS[every])
  return nth(from, every, about) > day ? about - 1 : about
}
/** The first day of the rhythm after that one. */
export const nextAfter = (from: string, every: Every, day: string) => nth(from, every, turnOf(from, every, day) + 1)
/** The first day of the rhythm that is that one or later. */
export const nextFrom = (from: string, every: Every, day: string) => { const n = turnOf(from, every, day); return nth(from, every, n) === day ? day : nth(from, every, n + 1) }
export interface Span { from: string; until: string }
/** The bill of that day is the first one, for the days before the rhythm begins: ahead of them, or when they have passed. */
export const isPart = ({ from, behind, part, next }: Pick<Repeat, 'from' | 'behind' | 'part'> & { next?: string }, day: string) => !!part && next === day && (behind ? day === from : day < from)
/** The days a bill of that day is for, the first and the last. */
export function spanOf({ from, every, behind, part, next }: Pick<Repeat, 'from' | 'every' | 'behind' | 'part'> & { next?: string }, day: string): Span {
  if (part && isPart({ from, behind, part, next }, day)) return part
  if (behind) return { from: nth(from, every, turnOf(from, every, day) - 1), until: dayAfter(day, -1) }
  return { from: day, until: dayAfter(nextAfter(from, every, day), -1) }
}
/** What so many days of so many come to, each line by itself, in whole cents. */
export const partOf = (lines: Lines, days: number, of: number): Lines => lines.map((one) => ({ ...one, price: Math.round((one.price * days) / of) }))
/** The part of the first time round they are here for: from the day they begin to the day before the rhythm does. */
export function shareOf({ from, every }: Pick<Repeat, 'from' | 'every'>, part: Span): { days: number; of: number } {
  return { days: daysBetween(part.from, part.until) + 1, of: daysBetween(nth(from, every, -1), from) }
}
/** Before tax, with what is taken off. */
export const netOf = (one: Pick<Repeat, 'lines' | 'tax' | 'off' | 'taxIn'>) => billSum(one).net
/** What it brings in a month, before tax: a year of it by twelve, a week of it by the 52 weeks of a year. */
export function monthly(one: Pick<Repeat, 'lines' | 'tax' | 'off' | 'taxIn' | 'every'>): number {
  const each = netOf(one)
  return one.every === 'week' ? Math.round((each * 52) / 12) : Math.round(each / MONTHS[one.every])
}
/** What a new price comes to for the rest of the days that are paid for already: more is asked for, less is given back, on the next bill. */
export function differs(was: Pick<Repeat, 'lines' | 'tax' | 'off' | 'taxIn' | 'every' | 'from' | 'next' | 'behind'>, lines: Lines, today: string): number {
  if (was.behind || today >= was.next) return 0
  const start = nth(was.from, was.every, turnOf(was.from, was.every, was.next) - 1), of = daysBetween(start, was.next), left = daysBetween(today, was.next)
  return left >= of || start < was.from ? 0 : Math.round(((netOf({ ...was, lines }) - netOf(was)) * left) / of)
}

const worthAt = (steps: RepeatStep[], before: number) => { let worth = 0; for (const one of steps) if (one.at < before) worth = one.to === 'rest' || one.to === 'end' ? 0 : one.month; return worth }
export interface Moved { /** "2026-12". */ month: string; began: number; more: number; less: number; left: number; /** What stood at the end of it. */ end: number; /** How many of them stood then. */ many: number }
/** Month by month what came, grew, shrank and left, in the money of the house's own. `starts`: when each month begins, and one more for the end of the last. */
export function movement(all: readonly Pick<Repeat, 'steps'>[], months: { month: string; from: number; until: number }[]): Moved[] {
  return months.map(({ month, from, until }) => {
    const sum: Moved = { month, began: 0, more: 0, less: 0, left: 0, end: 0, many: 0 }
    for (const { steps } of all) {
      const was = worthAt(steps, from), now = worthAt(steps, until)
      sum.end += now; if (now > 0) sum.many += 1
      if (!was && now) sum.began += now; else if (was && !now) sum.left += was; else if (now > was) sum.more += now - was; else sum.less += was - now
    }
    return sum
  })
}

/** Approval changes just the requested line. Discounts, tax, fees and earlier bills stay as agreed. */
export const priced = (one: Repeat, ask: NonNullable<Repeat['proposal']>): Repeat['lines'] =>
  one.lines.map((line) => line.id === ask.line ? { ...line, price: ask.price } : line)
