import { expect, it } from 'vitest'
import type { Advert } from '../workspace/src/base/model.ts'
import { addDays } from '../workspace/src/marketing/adverts/stats.ts'
import { creativeHealth, fatigue, FATIGUE } from '../workspace/src/marketing/adverts/fatigue.ts'

const day = (n: number) => addDays('2026-01-01', n)
const ad = (presses: number[]): Advert => ({ id: 'a', name: 'Test', net: 'facebook', currency: 'USD', by: 'me', at: 0,
  days: presses.map((pressed, n) => ({ day: day(n), shown: 1000, pressed, got: 2, spent: 1000 })) })
it('uses the launch median and never treats a rate drop alone as fatigue', () => {
  const result = fatigue(ad([100,20,21,19,19,19,19]), day(6))
  expect(result).toMatchObject({ status: 'healthy', evidence: { first: { ctr: .021 } } })
  const lower = ad([20,20,20,20,12,12,12])
  for (const one of lower.days.slice(-3)) one.spent = 600
  expect(fatigue(lower, day(6)).status).toBe('healthy')
  for (const one of lower.days.slice(-3)) one.got = 1
  expect(fatigue(lower, day(6)).status).toBe('tired')
})
it('keeps the evidence and clamps onset to the first day back after a pause', () => {
  const one = ad([20,20,20,12,12,12,12,12,12,12])
  for (const row of one.days.slice(-3)) row.day = addDays(row.day, 5)
  const result = fatigue(one, day(14))
  expect(result).toMatchObject({ status: 'tired', evidence: { since: day(12), drop: .4 } })
  expect(result.evidence!.cpc).toBeCloseTo(2/3)
  expect(fatigue(ad([20,20,20,14,14,14,14]), day(6)).status).toBe('tired')
  expect(fatigue(ad([20,20,20,0,0,0,0]), day(6))).toMatchObject({ status: 'tired', evidence: { cpc: null } })
})
it('reports recovery, withholds judgements on sparse days, and uses each platform cutoff', () => {
  const one = ad([20,20,20,12,12,12,20,20,20])
  expect(fatigue(one, day(8)).status).toBe('recovered')
  expect(fatigue(one, day(11)).status).toBe('stopped')
  expect(fatigue(one, day(5)).status).toBe('young')
  expect(fatigue(one, day(8), { ...FATIGUE, impressions: 3001 }).evidence).toBeUndefined()
  const report = creativeHealth([one, { ...ad(Array(14).fill(10)), net: 'google', id: 'b', report: { item: '5' } }, ad([1])])
  expect(report).toMatchObject({ skipped: 1, rows: [{ status: 'recovered', until: day(8) }] })
})
it('orders tired adverts by loss in rate, then spend', () => {
  const weak = ad([20,20,20,9,9,9,9]), stronger = ad([20,20,20,12,12,12,12])
  const high = { ...weak, id: 'high', days: weak.days.map(one => ({ ...one, spent: 1200 })) }
  expect(creativeHealth([{ ...stronger, id: 'mild' }, weak, high]).rows.map(row => row.id)).toEqual(['high','a','mild'])
})
it('does not mistake a late account for a paused advert on the same network', () => {
  const early = { ...ad([20,20,20,12,12,12,12]), report: { account: 'one' } }
  const late = { ...ad(Array(14).fill(10)), id: 'b', report: { account: 'two' } }
  expect(creativeHealth([early, late]).rows).toMatchObject([{ status: 'tired', until: day(6) }, { status: 'healthy', until: day(13) }])
})
