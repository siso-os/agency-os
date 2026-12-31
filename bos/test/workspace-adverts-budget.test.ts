import { expect, it } from 'vitest'
import { BUDGET, budget, critical } from '../workspace/src/marketing/adverts/budget.ts'
import type { Campaign } from '../workspace/src/marketing/adverts/campaigns.ts'
import { addDays, die } from '../workspace/src/marketing/adverts/stats.ts'

const end = '2026-05-14'
const defaultSpend: number[] = Array.from({ length: 14 }, (_, n) => n % 2 ? 6000 : 4000)
const make = (id: string, rate: number, spend = defaultSpend, until = end): Campaign => ({ id, name: id, net: 'google', until,
  days: spend.map((spent, n) => ({ day: addDays(until, n + 1 - spend.length), spent, sales: rate * spent, orders: rate ? 1 : 0, results: 12 })) })
it('matches Student t critical values, omits the middle day and preserves every minor unit', () => {
  expect(critical(.8, 2)).toBeCloseTo(1.885618, 5)
  expect(critical(.95, 12)).toBeCloseTo(2.178813, 5)
  const seven = [4000,6000,4000,6000,4000,6000,5000]
  const a = make('a', 4, seven), b = make('b', 0, seven)
  a.days[6]!.sales = 1
  const plan = budget([a, b], end, 100)
  expect(plan).toMatchObject({ moved: 1500, now: 10000, suggested: 10000, rows: [
    { now: 5000, suggested: 6500, reason: 'receive', marginal: 4, width: 0, capped: true },
    { now: 5000, suggested: 3500, reason: 'give', marginal: 0, width: 0, capped: true },
  ] })
  expect(plan.rows[0]).not.toHaveProperty('margin')
  expect(budget([a,b],end,400).moved).toBe(1200)
})
it('freezes late platforms and changed budgets, and stays quiet on sparse, flat and stopped campaigns', () => {
  const campaigns = [make('late', 1, defaultSpend, addDays(end,-2)), make('changed', 4, [...Array(11).fill(10000),18000,18000,18000]),
    make('stopped', 0, [...defaultSpend.slice(0,11),0,0,0]), make('flat', 2, Array(7).fill(5000)), make('few', 3, [10,12,10])]
  const plan = budget(campaigns, end, 1)
  expect(plan.rows.map(row => row.reason)).toEqual(['late','changed','stopped','flat','few'])
  expect(plan.rows[1]!.suggested).toBe(18000)
  expect(plan.moved).toBe(0)
})
it('never increases a zero-order campaign, and only warns on known owner margins', () => {
  const high = make('high', 4), low = make('low', 0)
  high.days.forEach(day => { day.orders = 0; day.margin = 100 })
  expect(budget([high,low], end, 1).moved).toBe(0)
  high.days[0]!.orders = 1
  expect(budget([high,low], end, 1).rows[0]).toMatchObject({ reason: 'receive', warning: true, breakEven: 200 })
  expect(budget([make('a',2), make('b',1.6)], end, 1).moved).toBe(0)
})
it('widens intervals across movable campaigns and suppresses noise over 100 reproducible trials', () => {
  let adjusted = 0, single = 0
  for (let seed = 1; seed <= 100; seed++) {
    const next = die(seed)
    const rows = Array.from({ length: 6 }, (_, i) => {
      const ad = make(String(i), 2)
      for (const day of ad.days) day.sales += Math.round(4000 * (next() - .5))
      return ad
    })
    const guarded = budget(rows, end, 100)
    const singleScale = critical(BUDGET.confidence, 12) / critical(1 - (1 - BUDGET.confidence) / rows.length, 12)
    const clears = (scale: number) => guarded.rows.some(a => guarded.rows.some(b =>
      a.marginal! - b.marginal! >= BUDGET.gap && a.marginal! - b.marginal! > scale * (a.width! + b.width!)))
    if (guarded.moved) adjusted++
    if (clears(singleScale)) single++
    expect(guarded.suggested).toBe(guarded.now)
    expect(guarded.moved > 0).toBe(clears(1))
  }
  expect(adjusted).toBeLessThan(single)
})
