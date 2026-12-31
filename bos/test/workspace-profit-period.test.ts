// A month, a quarter or a year by its name, the one before it, and as much of that as this one has come.
import { describe, expect, it } from 'vitest'
import { asMuchOf, courseOf, monthsIn, periodAt, periodOf, soFar, step, yearBefore } from '../workspace/src/profit/period.ts'

const of = (id: string) => periodOf(id)!
describe('periods', () => {
  it('a month, a quarter and a year have their own days', () => {
    expect(of('2026-02')).toEqual({ id: '2026-02', is: 'month', from: '2026-02-01', until: '2026-02-28' }); expect(of('2028-02').until).toBe('2028-02-29')
    expect(of('2026-Q4')).toEqual({ id: '2026-Q4', is: 'quarter', from: '2026-10-01', until: '2026-12-31' }); expect(of('2026')).toEqual({ id: '2026', is: 'year', from: '2026-01-01', until: '2026-12-31' })
    for (const bad of ['2026-13', '2026-00', '2026-Q5', '26-01', '2026-1', '']) expect(periodOf(bad), bad).toBeUndefined()
  })
  it('the one before crosses the year, and the same one a year earlier keeps its place', () => {
    expect(['2026-01', '2026-Q1', '2026-Q3', '2026'].map((id) => step(of(id), -1).id)).toEqual(['2025-12', '2025-Q4', '2026-Q2', '2025']); expect(step(of('2026-12'), 1).id).toBe('2027-01')
    expect(yearBefore(of('2026-Q3')).id).toBe('2025-Q3'); expect(periodAt('quarter', '2026-11-30').id).toBe('2026-Q4'); expect(monthsIn(of('2026-Q4')).map((one) => one.id)).toEqual(['2026-10', '2026-11', '2026-12'])
  })
  it('one that still runs is measured against as much of the other, one that is over against all of it', () => {
    expect(soFar(of('2026-12'), '2026-12-24')).toEqual({ from: '2026-12-01', until: '2026-12-24' }); expect(asMuchOf(of('2026-11'), of('2026-12'), '2026-12-24')).toEqual({ from: '2026-11-01', until: '2026-11-24' })
    expect(asMuchOf(of('2026-02'), of('2026-03'), '2026-03-30').until).toBe('2026-02-28'); expect(asMuchOf(of('2026-02'), of('2026-03'), '2026-04-02').until).toBe('2026-02-28')
    expect(asMuchOf(of('2026-Q3'), of('2026-Q4'), '2026-11-15').until).toBe('2026-08-15'); expect(asMuchOf(of('2025'), of('2026'), '2026-12-24').until).toBe('2025-12-24')
  })
  it('the course grows day by day and stops today; the days to come are not nothing, they are not there', () => {
    const list = [{ day: '2026-02-01', cents: 100 }, { day: '2026-02-03', cents: 50 }, { day: '2026-01-31', cents: 700 }], points = courseOf(list, of('2026-02'), of('2026-01'), '2026-02-03')
    expect(points.length).toBe(28); expect(points.slice(0, 4).map((one) => one.now)).toEqual([100, 100, 150, undefined]); expect('now' in points[3]!).toBe(false); expect(points[0]!.before).toBe(0)
  })
})
