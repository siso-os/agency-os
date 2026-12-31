// What nobody knows is said, and is never a smaller sum; what was struck out stands apart and is in no sum. In a small shop and in the made-up one.
import { beforeAll, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Buy, Order, Person, Shift, Terms } from '../workspace/src/base/model.ts'
import { owedOn } from '../workspace/src/buying/owed.ts'
import { blankIn, sumOf } from '../workspace/src/order-rules/order.ts'
import { countMonth } from '../workspace/src/pay/run.ts'
import { countWeek } from '../workspace/src/pay/week.ts'
import { billKnown, knownSays, unpriced } from '../workspace/src/proof/known.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'
import { shelfOf } from '../workspace/src/stock/lots.ts'

beforeAll(() => setLocale('en'))
const moment = (text: string) => Date.parse(`${text}Z`), NOW = moment('2026-03-16T09:00')

describe('unknown stays unknown', () => {
  it('a purchase says what is known of it and how many lines nobody priced', () => {
    const buy = { id: 'b', number: 'B1', who: 'Kiln', day: '2026-03-02', state: 'in', currency: 'EUR', steps: [], by: 'me', at: 0, lines: [{ id: '1', stock: 'a', words: 'A', count: 2, price: 500 }, { id: '2', stock: 'b', words: 'B', count: 1 }] } as unknown as Buy
    expect([owedOn(buy, [], '2026-03-03').owes, unpriced(buy)]).toEqual([1000, 1])
    expect(knownSays({ cents: 1000, missing: 1 }, 'EUR', 'en').text).toMatch(/^at least .*10/); expect(knownSays({ cents: 0, missing: 2 }, 'EUR', 'en')).toEqual({ text: '–', why: '2 parts have no price yet' })
  })
  it('a line of a quote at nothing has no price yet, one given away has', () => {
    const line = (price: number, more = {}) => ({ id: `${price}`, words: 'Lamp', count: 1, price, tax: '0', ...more })
    expect(blankIn({ lines: [line(0), line(900), line(0, { off: { percent: '100' } })] })).toBe(1); expect(billKnown({ lines: [{ id: 'x', words: 'X', count: 1, price: Number.NaN }], tax: '0' }).missing).toBe(1)
  })
  it('a batch nobody knows the cost of keeps no cost, and what the others are worth stays', () => {
    const batch = (id: string, cents?: number) => ({ id, row: 'r', came: '2026-03-01', at: 1, by: 'me', ...(cents === undefined ? {} : { cents }) }), trip = (id: string, n: number) => ({ id: `t-${id}`, batch: id, row: 'r', do: 'in', n, place: '', by: 'me', at: 1 })
    const shelf = shelfOf({ rule: 'came', batches: [batch('known', 300), batch('blank')], trips: [trip('known', 2), trip('blank', 3)], today: '2026-03-02' } as never)
    expect([shelf.value, shelf.lots.map((one) => [one.batch.id, one.left, one.cents])]).toEqual([600, [['blank', 3, undefined], ['known', 2, 300]]])
  })
  it('somebody nobody agreed a wage with has hours and is paid nothing for them, never a broken sum', () => {
    const cy: Person = { id: 'cy', name: 'Cy', role: '', team: '', email: 'cy@team.test', access: 'member' }, shift: Shift = { id: 's', who: 'cy', start: moment('2026-03-09T09:00'), end: moment('2026-03-09T17:00') }
    const none = { id: 't', who: 'cy', from: '2026-01-01', is: 'hour', over: { after: 4, bps: 15_000 }, by: 'me', at: 1 } as unknown as Terms
    for (const terms of [[none], [], [{ ...none, is: 'month' as const }]]) {
      const box = new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'EUR' }), person: [cy], shift: [shift], terms }), week = countWeek(box, 'cy', '2026-03-09', NOW), month = countMonth(box, '2026-03', [], NOW)
      expect([week.minutes, (week.pay?.parts ?? []).reduce((n, one) => n + one.cents, 0)]).toEqual([480, 0]); expect(JSON.stringify(month)).not.toMatch(/null/); for (const one of month.lines) expect(one.parts.reduce((n, part) => n + part.cents, 0)).toBe(0)
    }
  })
})
describe('the made-up shop', () => {
  it('has one of each to look at, and none of what was struck out is in a sum', async () => {
    const held = await shop({ now: moment('2026-12-16T10:00') }), orders = held.order as Order[]
    expect(held.buy!.filter((one) => one.state === 'in' && unpriced(one))).toHaveLength(1)
    expect(orders.some((one) => one.state === 'cancelled')).toBe(true); expect(held.bill!.filter((one) => one.state === 'void')).toHaveLength(1)
    const open = orders.filter((one) => one.quote?.step === 'talk' && one.lines.length && blankIn(one)); expect(open).toHaveLength(1); expect(sumOf(open[0]!).all).toBeGreaterThan(0)
  })
})
