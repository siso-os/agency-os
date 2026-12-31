// Points of a customer: earned on what was paid, taken back with a return, gone after a time, and what they buy at the till.
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import type { Order, PointGift, PointPlan, Row, Table } from '../workspace/src/base/model.ts'
import { giftOff, giftStops, goodsOf, isGift, monthsOn, plainPlan, pointsOf, taken } from '../workspace/src/customers/points.ts'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { sumOf } from '../workspace/src/order-rules/order.ts'
import { cutsAt } from '../workspace/src/till/cuts.ts'

const DAY = 86_400_000, now = new Date('2026-12-24T12:00').getTime(), base = { by: 'ann', at: 1 }
const TEN: PointGift = { id: 'ten', name: '10 off', points: 5, off: { cents: 1000 }, least: 2000 }, FIFTH: PointGift = { id: 'fifth', name: '20% off', points: 8, off: { percent: '20' }, most: 1500 }
const PLAN: PointPlan = { per: 1000, months: 12, gifts: [TEN, FIFTH] }
const PEOPLE: Table = { ...base, id: 'people', name: 'Customers', one: 'customer', icon: 'Users', order: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'phone', name: 'Phone', type: 'phone' }] }
const start = () => { const held = bare({ name: 'Shop', currency: 'EUR' }, { id: 'ann', name: 'Ann' }); return new Box({ read: async () => ({}), write: async () => {} }, { ...held, house: [{ ...held.house![0]!, points: PLAN }], table: [PEOPLE], row: [{ ...base, id: 'lan', table: 'people', order: 1, made: 1, values: { name: 'Lan' } } satisfies Row] }) }
const paid = (box: Box, order: string, amount: number, ago: number, dir: 'in' | 'back' = 'in') => box.put('payment', { id: `${order}-${dir}-${ago}`, dir, way: 'cash', for: 'rest', amount, currency: 'EUR', order, by: 'ann', at: now - ago * DAY })
const sold = (box: Box, id: string, cents: number, ago: number, part: Partial<Order> = {}, pays = cents): Order => { const one = box.put('order', newOrder(box, { id, number: id, who: 'Lan', row: 'lan', currency: 'EUR', state: 'over', at: now - ago * DAY, steps: [{ id: `${id}-s`, to: 'over', by: 'ann', at: now - ago * DAY }], lines: [newLine({ id: `${id}-1`, words: 'Cloth', count: 2, price: cents / 2 })], ...part })); if (pays) paid(box, id, pays, ago); return one }
const has = (box: Box, at = now) => pointsOf(box, 'lan', PLAN, at)

describe('points', () => {
  it('come from what was paid, whole ones only, and once however often the sale is written', () => {
    const box = start(); sold(box, 'a', 10_990, 10); expect(has(box).has).toBe(10); box.patch('order', 'a', { note: 'x' }); expect(has(box).has).toBe(10)
    sold(box, 'b', 10_000, 9, {}, 4000); expect(has(box).has).toBe(14); paid(box, 'b', 6000, 1); expect(has(box).has).toBe(20)
    sold(box, 'c', 9000, 8, { state: 'confirmed' }); sold(box, 'd', 9000, 8, { state: 'cancelled' }); sold(box, 'e', 9000, 8, { row: 'else' }); expect(has(box).has).toBe(20)
  })
  it('go back with what came back, never more than the sale gave', () => {
    const box = start(); sold(box, 'a', 10_990, 10); box.patch('order', 'a', { back: [{ id: 'r', by: 'ann', at: now - 5 * DAY, lines: [{ line: 'a-1', count: 1 }] }] }); paid(box, 'a', 5495, 5, 'back')
    expect(has(box)).toMatchObject({ has: 5, lines: [{ why: 'back', points: -5 }, { why: 'order', points: 10 }] })
    box.patch('order', 'a', { back: [{ id: 'r', by: 'ann', at: now - 5 * DAY, lines: [{ line: 'a-1', count: 2 }] }] }); paid(box, 'a', 5495, 4, 'back'); expect(has(box).has).toBe(0); expect(has(box).lines.reduce((n, one) => n + one.points, 0)).toBe(0)
  })
  it('end after their months, the oldest are spent first, and what ended is not taken back a second time', () => {
    const box = start(); sold(box, 'a', 10_000, 400); sold(box, 'b', 6000, 30); expect(has(box)).toMatchObject({ has: 6 }); expect(has(box).lines.map((one) => one.why)).toEqual(['order', 'end', 'order'])
    sold(box, 'c', 3000, 200, { gift: { id: 'ten', name: '10 off', points: 5 } }, 0); expect(has(box).has).toBe(6); expect(has(box).lines.find((one) => one.why === 'end')?.points).toBe(-5)
    box.patch('order', 'a', { back: [{ id: 'r', by: 'ann', at: now - DAY, lines: [{ line: 'a-1', count: 2 }] }] }); paid(box, 'a', 10_000, 1, 'back'); expect(has(box).has).toBe(1)
    expect(has(box).ends).toEqual({ points: 1, at: monthsOn(now - 30 * DAY, 12) }); expect(new Date(monthsOn(new Date('2026-01-31T10:00').getTime(), 1)).getDate()).toBe(28)
  })
  it('that were spent and then lost are made up for by the next ones, and are never under nothing', () => {
    const box = start(); sold(box, 'a', 8000, 20); sold(box, 'b', 5000, 10, { gift: { id: 'fifth', name: '20% off', points: 8 } }, 0); expect(has(box).has).toBe(0)
    box.patch('order', 'a', { back: [{ id: 'r', by: 'ann', at: now - 5 * DAY, lines: [{ line: 'a-1', count: 2 }] }] }); paid(box, 'a', 8000, 5, 'back'); expect(has(box).has).toBe(0); sold(box, 'c', 10_000, 1); expect(has(box).has).toBe(2)
  })
  it('come back when the sale they were spent on does', () => { const box = start(); sold(box, 'a', 9000, 20); sold(box, 'b', 5000, 10, { gift: { id: 'ten', name: '10 off', points: 5 } }, 0); expect(has(box).has).toBe(4); box.patch('order', 'b', { back: [{ id: 'r', by: 'ann', at: now - DAY, lines: [{ line: 'b-1', count: 2 }] }] }); expect(has(box).has).toBe(9) })
})
describe('what they buy', () => {
  it('stops at its most, asks for a sale large enough, and never takes more than there is', () => {
    expect(giftOff(FIFTH, 5000)).toBe(1000); expect(giftOff(FIFTH, 50_000)).toBe(1500); expect(giftOff(TEN, 700)).toBe(700); expect(giftStops(TEN, 4, 9000)).toBe('points'); expect(giftStops(TEN, 5, 1999)).toBe('least'); expect(giftStops(TEN, 5, 2000)).toBeUndefined()
    expect(plainPlan({ per: 0, months: 0, gifts: [{ ...TEN, name: ' 10 off ' }, { ...TEN, id: 'x', points: 0 }] })).toEqual({ per: 1, gifts: [TEN] })
  })
  it('may be given by somebody who may not take anything off, as long as it is what the plan says', () => {
    const box = start(), lines = [newLine({ id: 'l', words: 'Cloth', count: 1, price: 5000 })], order = newOrder(box, { id: 'o', drawer: 'd', lines, ...taken(TEN, goodsOf({ lines })) }); expect(sumOf(order).all).toBe(4000)
    expect(isGift(box, order)).toBe(true); expect(isGift(box, { ...order, off: { cents: 3000 } })).toBe(false); expect(isGift(box, { ...order, gift: { ...order.gift!, points: 1 } })).toBe(false)
    const listed = { ...order, lines: [] }; expect(cutsAt(box, null, { ...listed, off: { cents: 3000 } })).toBe(true)
  })
})
