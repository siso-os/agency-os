// The period filter's arithmetic (ui/src/period-filter/period.ts): Vietnam's weeks start on Monday, quarters
// are Q1-Q4, before and after leave one end open, a report is clipped to today, labels read the way a shop says them.
import { describe, expect, it } from 'vitest'
import { clipToToday, periodBounds, periodLabel, periodSpan, shiftPeriod, weekStart, type PeriodValue } from '../src/period-filter/period.ts'
import { toDateKey } from '../src/format/format.ts'

const d = (key: string) => { const [y, m, day] = key.split('-').map(Number); return new Date(y!, m! - 1, day!) }
const keys = (b: { start: Date | null; end: Date | null }) => [b.start && toDateKey(b.start), b.end && toDateKey(b.end)]

describe('periodSpan', () => {
  it('a week runs Monday to Sunday, also from a Sunday', () => {
    expect(keys(periodSpan('week', d('2026-11-08')))).toEqual(['2026-11-02', '2026-11-08']) // Sunday
    expect(keys(periodSpan('week', d('2026-11-09')))).toEqual(['2026-11-09', '2026-11-15']) // Monday
    expect(toDateKey(weekStart(d('2026-01-01')))).toBe('2025-12-29') // across a year
  })
  it('month, quarter and year end on their last day', () => {
    expect(keys(periodSpan('month', d('2026-02-14')))).toEqual(['2026-02-01', '2026-02-28'])
    expect(keys(periodSpan('month', d('2028-02-14')))).toEqual(['2028-02-01', '2028-02-29'])
    expect(keys(periodSpan('quarter', d('2026-11-09')))).toEqual(['2026-10-01', '2026-12-31'])
    expect(keys(periodSpan('year', d('2026-11-09')))).toEqual(['2026-01-01', '2026-12-31'])
  })
})

describe('periodBounds and operators', () => {
  const month: PeriodValue = { grain: 'month', anchor: d('2026-11-09') }
  it('is: the whole period', () => expect(keys(periodBounds(month))).toEqual(['2026-11-01', '2026-11-30']))
  it('before: open start, the day before the period', () => expect(keys(periodBounds({ ...month, operator: 'before' }))).toEqual([null, '2026-10-31']))
  it('after: the day after the period, open end', () => expect(keys(periodBounds({ ...month, operator: 'after' }))).toEqual(['2026-12-01', null]))
  it('custom: its own range whatever the operator', () => {
    const range = { start: d('2026-11-03'), end: d('2026-11-07') }
    expect(keys(periodBounds({ grain: 'custom', anchor: d('2026-11-09'), range, operator: 'before' }))).toEqual(['2026-11-03', '2026-11-07'])
  })
  it('a report is clipped to today', () => expect(keys(clipToToday(periodBounds(month), d('2026-11-09')))).toEqual(['2026-11-01', '2026-11-09']))
})

describe('shiftPeriod', () => {
  it('a month on from 31 January is February, not March', () => {
    expect(toDateKey(shiftPeriod({ grain: 'month', anchor: d('2026-01-31') }, 1).anchor)).toBe('2026-02-01')
  })
  it('a quarter back from Q1 is Q4 of the year before', () => {
    expect(keys(periodSpan('quarter', shiftPeriod({ grain: 'quarter', anchor: d('2026-02-10') }, -1).anchor))).toEqual(['2025-10-01', '2025-12-31'])
  })
  it('a week and a day move by 7 and 1', () => {
    expect(toDateKey(shiftPeriod({ grain: 'week', anchor: d('2026-11-09') }, -1).anchor)).toBe('2026-11-02')
    expect(toDateKey(shiftPeriod({ grain: 'day', anchor: d('2026-03-01') }, -1).anchor)).toBe('2026-02-28')
  })
})

describe('periodLabel', () => {
  const today = d('2026-11-09')
  it.each([
    [{ grain: 'day', anchor: today }, 'Hôm nay, 09/11/2026'],
    [{ grain: 'day', anchor: d('2026-11-08') }, '08/11/2026'],
    [{ grain: 'week', anchor: today }, 'Tuần 09/11 – 15/11/2026'],
    [{ grain: 'month', anchor: today }, 'Tháng 11/2026'],
    [{ grain: 'quarter', anchor: today }, 'Quý 4/2026'],
    [{ grain: 'year', anchor: today }, 'Năm 2026'],
    [{ grain: 'custom', anchor: today, range: { start: d('2026-11-01'), end: d('2026-11-09') } }, '01/11/2026 – 09/11/2026'],
  ] as [PeriodValue, string][])('%o -> %s', (value, label) => expect(periodLabel(value, today)).toBe(label))
})
