// origin: siso build. The four figures on the first page of the made-up shop, on any day somebody opens it: a shop that does well. They once jumped with the
// calendar: eight times last Friday, half of last month and three billion late on the first of January.
import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { House } from '../workspace/src/base/model.ts'
import { shopMoneyOf } from '../workspace/src/home/today.ts'
import type { Family } from '../workspace/src/sample/shop/goods.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'
import { AHEAD, STEADY, dailyOf } from '../workspace/src/sample/shop/steady.ts'
import goods from '../workspace/src/sample/shop/goods.json' with { type: 'json' }

const VND: Partial<House> = { lang: 'vi', currency: 'VND' }
/** Goods of another business, each with a price of its own that has nothing to do with the one it stands in for. */
const own = (goods as unknown as Family[]).map((one, n) => ({ ...one, each: one.colours.map((_, k) => ({ name: `Pot ${n}-${k}`, price: [18, 45, 120, 260, 480, 900, 1900][(n + k) % 7]!, brand: 'Lotus', say: 'Holds two litres.' })) })) as unknown as Family[]
const figures = async (now: number, house?: Partial<House>, others?: Family[]) => {
  const tiles = shopMoneyOf(new Box(memorySource(), await shop({ now, ...(house ? { house } : {}), ...(others ? { goods: others } : {}) })), now), tile = (id: string) => tiles.find((one) => one.id === id)!
  return { today: tile('today'), month: tile('month'), cash: tile('cash'), owed: tile('owed') }
}
/** What it is measured against, in hundredths above it. */
const above = (one: { cents: number; was?: { cents: number } }) => (one.was?.cents ? Math.round((one.cents / one.was.cents - 1) * 100) : undefined)

// The first and the second of a month, the day a week after the first, a Sunday, a leap day, the ends of months, and the first of a year.
const DAYS: [year: number, month: number, day: number, hour: number][] = [[2027, 0, 1, 11], [2027, 0, 1, 17], [2027, 0, 2, 14], [2027, 0, 3, 12], [2027, 0, 8, 15], [2026, 11, 31, 17], [2027, 1, 1, 14], [2027, 1, 28, 20], [2028, 1, 29, 12], [2027, 4, 15, 16], [2027, 7, 1, 11], [2027, 9, 31, 19]]
describe.each([['in dollars', undefined, undefined, 100], ['in đồng', VND, undefined, 25_000], ['with goods of its own', VND, own, 25_000]] as const)('the first page of the made-up shop, %s', (_, house, others, unit) => {
  it.each(others ? DAYS.filter((_, n) => n % 2) : DAYS)('is that of a shop that does well on %i, month %i, day %i at %i', async (year, month, day, hour) => {
    const { today, month: all, cash, owed } = await figures(new Date(year, month, day, hour).getTime(), house, others)
    expect(today.cents / unit).toBeGreaterThan(4500); expect(today.cents / unit).toBeLessThan(13_000); expect(above(today)).toBeGreaterThan(-25); expect(above(today)).toBeLessThan(75)
    expect(above(all)).toBeGreaterThan(-25); expect(above(all)).toBeLessThan(75)
    // There is money for three weeks at least, it was there every evening, and little of what was sold is late.
    expect(cash.cents / unit).toBeGreaterThan(60_000); expect(Math.min(...cash.line!.map((one) => one.cents))).toBeGreaterThan(0); expect(owed.cents / unit).toBeGreaterThan(500); expect(owed.cents / unit).toBeLessThan(18_000)
  })
})
it('plans one order a day, what is still to come first, and the same hours every week', () => {
  const now = new Date(2027, 0, 20, 15).getTime(), all = dailyOf(now, () => 0), week = 7 * 86_400_000; expect(all).toHaveLength(AHEAD + 1 + STEADY); expect(new Set(all.map((one) => new Date(one.over).toDateString())).size).toBe(all.length)
  expect(all.filter((one) => one.over > now)).toHaveLength(AHEAD); for (const one of all) { const before = all.find((each) => each.over === one.over - week); if (one.over - week > now - STEADY * 86_400_000) expect(before).toBeTruthy() }
  const first = all.find((one) => new Date(one.over).getDate() === 1 && one.over < now)!, next = all.find((one) => new Date(one.over).getDate() === 2 && one.over < now)!; expect(first.dollars).toBeLessThan(next.dollars * .75)
})
