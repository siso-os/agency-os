// origin: a partner's rules, taken over and set on the box. A month, a quarter or a year by its name ("2026-02", "2026-Q4", "2026"): its days, the one before
// it and the same one a year earlier. One that still runs is measured against as much of the others. Pure.
export type Length = 'month' | 'quarter' | 'year'
export const LENGTHS: Length[] = ['month', 'quarter', 'year']
export interface Span { from: string; until: string }
export interface Period extends Span { id: string; is: Length }

const two = (n: number) => String(n).padStart(2, '0')
/** The last day of a month; `month` counts from 1. */
const lastOf = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate()
export function periodOf(id: string): Period | undefined {
  const [, year, quarter, month] = /^(\d{4})(?:-(?:Q([1-4])|(0[1-9]|1[0-2])))?$/.exec(id) ?? []; if (!year) return undefined
  const y = Number(year), first = quarter ? Number(quarter) * 3 - 2 : month ? Number(month) : 1, last = quarter ? first + 2 : month ? first : 12
  return { id, is: quarter ? 'quarter' : month ? 'month' : 'year', from: `${year}-${two(first)}-01`, until: `${year}-${two(last)}-${two(lastOf(y, last))}` }
}
export const periodAt = (is: Length, day: string): Period => periodOf(is === 'year' ? day.slice(0, 4) : is === 'month' ? day.slice(0, 7) : `${day.slice(0, 4)}-Q${Math.ceil(Number(day.slice(5, 7)) / 3)}`)!
/** The month so many months on. */
export const monthOn = (month: string, many: number): string => { const n = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + many; return `${Math.floor(n / 12)}-${two((n % 12) + 1)}` }
const SIZE: Record<Length, number> = { month: 1, quarter: 3, year: 12 }
export const step = (one: Period, many: number): Period => periodAt(one.is, `${monthOn(one.from.slice(0, 7), many * SIZE[one.is])}-01`)
export const yearBefore = (one: Period): Period => periodAt(one.is, `${monthOn(one.from.slice(0, 7), -12)}-01`)
/** The months in it, the first first. */
export const monthsIn = (one: Period): Period[] => Array.from({ length: SIZE[one.is] }, (_, n) => periodOf(monthOn(one.from.slice(0, 7), n))!)

/** As far as it has come today. */
export const soFar = (one: Period, today: string): Span => ({ from: one.from, until: today < one.from ? one.from : today < one.until ? today : one.until })
/** As much of another one as this one has come: its last day when this is over, else the day in the same place. */
export function asMuchOf(other: Period, one: Period, today: string): Span {
  if (today >= one.until) return { from: other.from, until: other.until }
  const { until } = soFar(one, today), months = (Number(until.slice(0, 4)) - Number(one.from.slice(0, 4))) * 12 + Number(until.slice(5, 7)) - Number(one.from.slice(5, 7)), month = monthOn(other.from.slice(0, 7), months)
  return { from: other.from, until: `${month}-${two(Math.min(Number(until.slice(8)), lastOf(Number(month.slice(0, 4)), Number(month.slice(5)))))}` }
}
export const isIn = (span: Span, day: string) => day >= span.from && day <= span.until
const DAY = 86_400_000
export const dayOn = (day: string, many: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + many * DAY).toISOString().slice(0, 10)
export const daysIn = ({ from, until }: Span): string[] => Array.from({ length: Math.max(0, Math.round((Date.parse(until) - Date.parse(from)) / DAY)) + 1 }, (_, n) => dayOn(from, n))

/** How a sum grew over it, day by day, or month by month for a year; and the other one under it. */
export function courseOf(list: readonly { day: string; cents: number }[], one: Period, other: Period, today: string): { at: string; now?: number; before: number }[] {
  const steps = (of: Period) => (of.is === 'year' ? monthsIn(of).map((each) => each.until) : daysIn(of)), run = (of: Period) => { const by = new Map<string, number>(); for (const each of list) if (isIn(of, each.day)) by.set(each.day, (by.get(each.day) ?? 0) + each.cents); let sum = 0; const days = [...by].sort(([a], [z]) => (a < z ? -1 : 1)); let k = 0; return steps(of).map((day) => { while (k < days.length && days[k]![0] <= day) sum += days[k++]![1]; return sum }) }
  const now = run(one), was = run(other), at = steps(one), here = at.findIndex((day) => day >= today)
  return at.map((day, n) => ({ at: day, ...(here < 0 || n <= here ? { now: now[n]! } : {}), before: was[Math.min(n, was.length - 1)] ?? 0 }))
}
