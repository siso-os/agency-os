// origin: siso build. The period filter's arithmetic (uihub: spaceui:components-spaceui-date-selector, "is / before /
// after / between, by day to year"), kept apart from the React part so tests and the server can read it. Days are
// calendar days (local midnight Dates, as the kit's pickers make them); weeks start on Monday; quarters are Q1 to Q4.

import { kitT } from '../i18n/kit.ts'
import { getLocale } from '../i18n/i18n.ts'
import { formatVnDate } from '../format/format.ts'

export type PeriodGrain = 'day' | 'week' | 'month' | 'quarter' | 'year' | 'custom'
export type PeriodOperator = 'is' | 'before' | 'after' | 'between'

export interface PeriodValue {
  grain: PeriodGrain
  /** Any day inside the period (day to year). */
  anchor: Date
  /** The days for 'custom', both ends included. */
  range?: { start: Date; end: Date }
  /** is (default): inside the period; before / after: strictly outside it; between: the custom range. */
  operator?: PeriodOperator
}

/** What the server is asked for: tu_ngay and den_ngay, either end open for before and after. */
export interface PeriodBounds { start: Date | null; end: Date | null }

const day = (year: number, month: number, date: number) => new Date(year, month, date)
const addDays = (at: Date, days: number) => day(at.getFullYear(), at.getMonth(), at.getDate() + days)
const pad = (n: number) => String(n).padStart(2, '0')
const dm = (at: Date) => getLocale() === 'en'
  ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(at)
  : `${pad(at.getDate())}/${pad(at.getMonth() + 1)}`
const dmy = (at: Date) => formatVnDate(at)

/** Monday on or before the day. */
export const weekStart = (at: Date) => addDays(at, -((at.getDay() + 6) % 7))

/** The first and last day of the period the anchor sits in. */
export function periodSpan(grain: Exclude<PeriodGrain, 'custom'>, anchor: Date): { start: Date; end: Date } {
  const y = anchor.getFullYear(), m = anchor.getMonth()
  switch (grain) {
    case 'day': return { start: day(y, m, anchor.getDate()), end: day(y, m, anchor.getDate()) }
    case 'week': { const start = weekStart(anchor); return { start, end: addDays(start, 6) } }
    case 'month': return { start: day(y, m, 1), end: day(y, m + 1, 0) }
    case 'quarter': { const q = Math.floor(m / 3) * 3; return { start: day(y, q, 1), end: day(y, q + 3, 0) } }
    case 'year': return { start: day(y, 0, 1), end: day(y, 11, 31) }
  }
}

/** The days a value covers, after its operator. A custom value is its own range whatever the operator says. */
export function periodBounds(value: PeriodValue): PeriodBounds {
  if (value.grain === 'custom') return value.range ? { start: value.range.start, end: value.range.end } : { start: null, end: null }
  const span = periodSpan(value.grain, value.anchor)
  if (value.operator === 'before') return { start: null, end: addDays(span.start, -1) }
  if (value.operator === 'after') return { start: addDays(span.end, 1), end: null }
  return span
}

/** The bounds clipped to today (a report never asks for days that have not happened). */
export function clipToToday(bounds: PeriodBounds, today: Date): PeriodBounds {
  const end = bounds.end && bounds.end > today ? today : bounds.end
  return { start: bounds.start, end }
}

/** The period one step back (-1) or on (+1) at the same grain. */
export function shiftPeriod(value: PeriodValue, step: number): PeriodValue {
  const a = value.anchor, y = a.getFullYear(), m = a.getMonth()
  const anchor = value.grain === 'day' ? addDays(a, step)
    : value.grain === 'week' ? addDays(a, 7 * step)
    : value.grain === 'month' ? day(y, m + step, 1)
    : value.grain === 'quarter' ? day(y, m + 3 * step, 1)
    : value.grain === 'year' ? day(y + step, 0, 1)
    : a
  return { ...value, anchor }
}

/** Whether the period holds the day. */
export function periodHolds(value: PeriodValue, at: Date): boolean {
  if (value.grain === 'custom') return Boolean(value.range && value.range.start <= at && at <= value.range.end)
  const span = periodSpan(value.grain, value.anchor)
  return span.start <= at && at <= span.end
}

/** The period in words: "Hôm nay", "Tháng 11/2026", "Quý 4/2026", "Tuần 02/11 – 08/11/2026", "Năm 2026". */
export function periodLabel(value: PeriodValue, today?: Date): string {
  if (value.grain === 'custom') return value.range ? `${dmy(value.range.start)} – ${dmy(value.range.end)}` : kitT('date.rangePlaceholder')
  const span = periodSpan(value.grain, value.anchor)
  const isToday = today && value.grain === 'day' && span.start.getTime() === day(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
  switch (value.grain) {
    case 'day': return isToday ? kitT('period.todayLabel', { date: dmy(span.start) }) : dmy(span.start)
    case 'week': return kitT('period.weekLabel', { start: dm(span.start), end: dmy(span.end) })
    case 'month': return kitT('period.monthLabel', { month: getLocale() === 'en' ? new Intl.DateTimeFormat('en-GB', { month: 'long' }).format(span.start) : span.start.getMonth() + 1, year: span.start.getFullYear() })
    case 'quarter': return kitT('period.quarterLabel', { quarter: Math.floor(span.start.getMonth() / 3) + 1, year: span.start.getFullYear() })
    case 'year': return kitT('period.yearLabel', { year: span.start.getFullYear() })
  }
}

/** The operator in words, before the period's label: "Trước tháng 11/2026". */
export function operatorLabel(value: PeriodValue, today?: Date): string {
  const label = periodLabel(value, today)
  if (value.grain === 'custom' || !value.operator || value.operator === 'is' || value.operator === 'between') return label
  const lower = getLocale() === 'en' ? label : label.charAt(0).toLowerCase() + label.slice(1)
  return kitT(value.operator === 'before' ? 'period.beforeLabel' : 'period.afterLabel', { period: lower })
}
