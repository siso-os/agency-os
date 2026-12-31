// A purchase put right after its goods are on the shelf: how many came, a line too many, one that was forgotten. Where it goes wrong: goods lost that never
// came, a sale whose cost moves under it, a shelf below what has gone, and a debt below what was paid.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Buy, BuyLine, Order, Row, Table } from '../workspace/src/base/model.ts'
import { askFor, putRight, receive, today, toPutRight, writeBuy } from '../workspace/src/buying/acts.ts'
import { asksBy, owedOn } from '../workspace/src/buying/owed.ts'
import { earnedOf, sumUp } from '../workspace/src/profit/earned.ts'
import { isKept } from '../workspace/src/order-rules/acts.ts'
import { judge } from '../workspace/src/server/sight.ts'
import { goOut, holds, keepFor, recount, stopBatch } from '../workspace/src/stock/goods.ts'
import { paceOf } from '../workspace/src/stock/shelf.ts'
import { flowsOf, levelOf, lotsOf } from '../workspace/src/stock/stock.ts'

beforeEach(() => { vi.useFakeTimers({ now: new Date('2027-03-03T10:00:00') }) })
const base = { by: 'me', at: 0, views: [], icon: 'Table2' }
const GOODS = { ...base, id: 'goods', name: 'Goods', one: 'Thing', order: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'In stock', type: 'number' }, { id: 'price', name: 'Price', type: 'money', currency: 'EUR' }], stock: { field: 'here', moves: [] } } as unknown as Table
const row = (id: string, more: Partial<Row> = {}): Row => ({ id, table: 'goods', order: 1, values: { name: id }, by: 'me', at: Date.now(), made: Date.now(), ...more })
const open = () => new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'EUR' }), table: [GOODS], row: [row('Mug'), row('Pan'), row('Drill')] })
const line = (stock: string, count: number, price?: number, more: Partial<BuyLine> = {}): BuyLine => ({ id: stock, stock, words: stock, count, ...(price === undefined ? {} : { price }), ...more })
const bought = (box: Box, lines: BuyLine[], more: Partial<Buy> = {}) => { const { id } = writeBuy(box, { from: 'Kiln', who: 'Kiln', day: today(), lines, ...more }); expect(receive(box, id)).toBeUndefined(); return () => box.one('buy', id)! }
const level = (box: Box, id: string) => levelOf(box, GOODS, box.one('row', id)!), shelf = (box: Box, id: string) => lotsOf(box, GOODS, box.one('row', id)!)!
const owed = (box: Box, buy: Buy) => owedOn(buy, asksBy(box.all('bill')).get(buy.id), today())
/** The lines as they stand, with some of them written differently. */
const as = (buy: Buy, part: Record<string, Partial<BuyLine> | null>) => ({ lines: buy.lines.flatMap((one) => (part[one.id] === null ? [] : [{ ...one, ...part[one.id] }])) })
const sold = (box: Box, stock: string, n: number, price: number) => { const order = box.put('order', { id: `o-${stock}`, number: 'T1', who: 'Vale', state: 'over', currency: 'EUR', lines: [{ id: 'l', words: stock, count: n, price, tax: '0', stock }], steps: [{ to: 'over', by: 'me', at: Date.now() }], by: 'me', at: Date.now() } as unknown as Order); expect(goOut(box, stock, n, { order: order.id })).toMatchObject({ ok: true }) }

describe('how many came', () => {
  it('more or fewer: the shelf, the batch and the debt all follow, and it says how it stood', () => {
    const box = open(), buy = bought(box, [line('Mug', 10, 500), line('Pan', 2, 900)]), batch = buy().lines[0]!.batch
    expect(putRight(box, buy().id, as(buy(), { Mug: { count: 12 } }), 'Two more in the box')).toBeUndefined()
    expect([level(box, 'Mug'), level(box, 'Pan'), owed(box, buy()).owes, buy().lines[0]!.batch === batch, shelf(box, 'Mug').lots.filter((one) => one.left).length]).toEqual([12, 2, 7800, true, 1])
    vi.setSystemTime(Date.now() + 1000); expect(putRight(box, buy().id, as(buy(), { Mug: { count: 7 } }), 'Counted again')).toBeUndefined()
    expect([level(box, 'Mug'), shelf(box, 'Mug').value, owed(box, buy()).owes]).toEqual([7, 3500, 5300])
    expect(buy().fixes).toMatchObject([{ why: 'Two more in the box', was: { lines: [{ id: 'Mug', words: 'Mug', count: 10 }, { count: 2 }] } }, { was: { lines: [{ count: 12 }, { count: 2 }] } }])
  })
  it('what never came was not lost, not sold and not bought', () => {
    const box = open(), buy = bought(box, [line('Mug', 10, 500)]); putRight(box, buy().id, as(buy(), { Mug: { count: 6 } }), 'Six came')
    const { losses, stock, came } = earnedOf(box); expect([losses, stock, came]).toEqual([[], 3000, 3000]); expect(paceOf(flowsOf(box, GOODS, box.one('row', 'Mug')!).gone.filter((one) => !one.count), today())).toBeUndefined()
  })
  it('never below what has gone, and says how many that is; what is kept or held back stays too', () => {
    const box = open(), buy = bought(box, [line('Mug', 10, 500)]); sold(box, 'Mug', 4, 900)
    expect(putRight(box, buy().id, as(buy(), { Mug: { count: 3 } }), 'Three')).toMatchObject({ why: 'left', n: 4 }); expect(level(box, 'Mug')).toBe(6)
    keepFor(box, 'Mug', 5, 'o9'); expect(putRight(box, buy().id, as(buy(), { Mug: { count: 7 } }), 'Seven')).toMatchObject({ why: 'kept' }); expect(putRight(box, buy().id, as(buy(), { Mug: { count: 9 } }), 'Nine')).toBeUndefined(); expect(level(box, 'Mug')).toBe(5)
    const two = bought(box, [line('Pan', 4, 100)]); stopBatch(box, 'Pan', two().lines[0]!.batch!, 'Dented'); expect(putRight(box, two().id, as(two(), { Pan: { count: 3 } }), 'Three')).toMatchObject({ why: 'kept' })
  })
  it('a sale keeps the cost it was made at; what it comes to is written down and counts today', () => {
    const box = open(), buy = bought(box, [line('Mug', 10, 500)], { extra: 1000 }); sold(box, 'Mug', 4, 900); const cost = () => sumUp(earnedOf(box).facts).cost; expect(cost()).toBe(2400)
    vi.setSystemTime(new Date('2027-04-09T10:00:00')); expect(putRight(box, buy().id, as(buy(), { Mug: { count: 20 } }), 'Two boxes')).toBeUndefined() // the van is shared by twenty now
    expect([cost(), shelf(box, 'Mug').value, buy().fixes![0]!.gone]).toEqual([2400, 16 * 550, -200]); expect(earnedOf(box).losses).toMatchObject([{ day: '2027-04-09', cents: -200, is: 'fixed' }])
  })
  it('pieces with numbers of their own are not counted differently here', () => {
    const box = open(); box.patch('row', 'Drill', { lots: { by: 'first', pieces: true, at: 0, on: today() } }); const buy = bought(box, [line('Drill', 2, 100, { codes: ['a', 'b'] })])
    expect(putRight(box, buy().id, as(buy(), { Drill: { count: 3 } }), 'Three')).toMatchObject({ why: 'numbers' }); expect(putRight(box, buy().id, as(buy(), { Drill: { price: 90 } }), 'Price')).toBeUndefined()
  })
  it('a price that was said is not taken away, and nothing at all is no number', () => {
    const box = open(), buy = bought(box, [line('Mug', 10, 500)]); expect(putRight(box, buy().id, as(buy(), { Mug: { price: undefined } }), 'x')).toMatchObject({ why: 'price' }); expect(putRight(box, buy().id, as(buy(), { Mug: { count: 0 } }), 'x')).toMatchObject({ why: 'count' })
  })
  it('the same thing on two lines at one cost lies in one batch, and is counted together', () => {
    const box = open(), buy = bought(box, [line('Mug', 4, 500, { id: 'a' }), line('Mug', 6, 500, { id: 'b' })]); goOut(box, 'Mug', 5, { any: true })
    expect(putRight(box, buy().id, as(buy(), { a: { count: 1 }, b: { count: 5 } }), 'Six')).toBeUndefined(); expect(level(box, 'Mug')).toBe(1); expect(putRight(box, buy().id, as(buy(), { a: null, b: { count: 4 } }), 'Four')).toMatchObject({ why: 'left', n: 5 })
  })
})

describe('a line too many, or one that was forgotten', () => {
  it('a new one goes on the shelf at its share of the whole, and one taken off leaves it', () => {
    const box = open(), buy = bought(box, [line('Mug', 10, 500)], { extra: 1000 })
    expect(putRight(box, buy().id, { lines: [...buy().lines, line('Pan', 5, 1000)] }, 'The pans were not on it')).toBeUndefined()
    expect([level(box, 'Pan'), shelf(box, 'Pan').value, shelf(box, 'Mug').value, owed(box, buy()).owes]).toEqual([5, 5500, 5500, 11000]); expect(buy().lines[1]!.batch).toBeTruthy()
    vi.setSystemTime(Date.now() + 1000); expect(putRight(box, buy().id, as(buy(), { Mug: null }), 'No mugs came')).toBeUndefined()
    expect([level(box, 'Mug'), shelf(box, 'Mug').value, shelf(box, 'Pan').value, buy().lines.map((one) => one.id), buy().fixes!.at(-1)!.was.lines!.map((one) => one.id)]).toEqual([0, 0, 6000, ['Pan'], ['Mug', 'Pan']])
  })
  it('one stays while any of it has gone, while an order waits for it, and the last one always', () => {
    const box = open(), buy = bought(box, [line('Mug', 10, 500), line('Pan', 1, 100)]); goOut(box, 'Mug', 1, { any: true })
    expect(putRight(box, buy().id, as(buy(), { Mug: null }), 'x')).toMatchObject({ why: 'left', n: 1 }); expect(putRight(box, buy().id, { lines: [] }, 'x')).toEqual({ why: 'lines' })
    const own = bought(box, [line('Pan', 1, 100), line('Mug', 1, 100)], { order: 'o1' }); expect(putRight(box, own().id, as(own(), { Pan: null }), 'x')).toMatchObject({ why: 'order' })
  })
})

describe('the money', () => {
  it('never comes to less than was paid or agreed to', () => {
    const box = open(), buy = bought(box, [line('Mug', 10, 500)], { paid: { cents: 2000, way: 'cash' } as Buy['paid'] }); const [bill] = askFor(box, [{ id: buy().id, amount: 1500 }]); box.patch('bill', bill!.id, { yes: { by: 'boss', at: 1 } })
    expect(putRight(box, buy().id, as(buy(), { Mug: { count: 6 } }), 'Six')).toMatchObject({ why: 'under', sum: 3500 }); expect(putRight(box, buy().id, as(buy(), { Mug: { count: 7 } }), 'Seven')).toBeUndefined(); expect(owed(box, buy()).owes).toBe(1500)
  })
  it('a request for more than is owed now is taken back, one that still fits stays', () => {
    const box = open(), buy = bought(box, [line('Mug', 10, 500)]); const [bill] = askFor(box, [{ id: buy().id, amount: 4000 }])
    putRight(box, buy().id, as(buy(), { Mug: { count: 9 } }), 'Nine'); expect(box.one('bill', bill!.id)!.state).toBe('sent')
    const put = toPutRight(box, buy().id, as(buy(), { Mug: { count: 5 } })); expect('asks' in put && put.asks.map((one) => one.bill)).toEqual([bill!.id]); putRight(box, buy().id, as(buy(), { Mug: { count: 5 } }), 'Five'); expect(box.one('bill', bill!.id)!.state).toBe('void'); expect(owed(box, buy())).toMatchObject({ owes: 2500, waits: 0 })
  })
})

describe('who may write it', () => {
  it('is one step to undo, and the server keeps every bit of it', async () => {
    const box = open(), buy = bought(box, [line('Mug', 10, 500), line('Pan', 1, 100)]); putRight(box, buy().id, { lines: [...as(buy(), { Mug: { count: 8 }, Pan: null }).lines, line('Drill', 1, 700)] }, 'All wrong'); expect(await isKept(box)).toBe(true)
    box.undo(); expect([level(box, 'Mug'), level(box, 'Pan'), buy().lines.length, buy().fixes ?? []]).toEqual([10, 1, 2, []])
  })
  it('the goods of a purchase that is in change only with a reason in your own name, and a reason is never rubbed out', () => {
    const box = open(), buy = bought(box, [line('Mug', 10, 500)]), was = buy(), lines = as(was, { Mug: { count: 8 } }).lines, fix = { by: box.me, at: Date.now(), why: 'Eight', was: { day: was.day, prices: {} } }, ask = (from: Buy, now: Buy) => judge(box, box.me, { of: 'buy', was: from, now } as never)
    expect(ask(was, { ...was, lines })).toBe('fixed'); expect(ask(was, { ...was, lines, fixes: [fix] })).toBe(true); expect(ask(was, { ...was, lines, fixes: [{ ...fix, by: 'else' }] })).toBe('name'); expect(ask(was, { ...was, lines: [], fixes: [fix] })).toBe('fixed')
    const old = { ...was, lines, fixes: [{ ...fix, at: Date.now() - 7_200_000 }] }; expect(ask(old, { ...was, lines })).toBe('fixed'); expect(ask({ ...old, fixes: [fix] }, was)).toBe(true); expect(ask(old, { ...old, fixes: [{ ...fix, why: 'Other' }] })).toBe('fixed')
  })
  it('no more is taken off a batch than lies there, whoever asks', () => {
    const box = open(), buy = bought(box, [line('Mug', 3, 500)]), batch = buy().lines[0]!.batch!, trip = { id: 't', row: 'Mug', batch, do: 'in' as const, n: -4, on: today(), at: Date.now() + 5, by: box.me }
    expect(holds(box, trip)).toBe(false); expect(holds(box, { ...trip, n: -3 })).toBe(true); expect(holds(box, { ...trip, n: -3, do: 'out' })).toBe(false); expect(recount(box, 'Mug', batch, -4)).toMatchObject({ ok: false, why: 'few', free: 3 })
  })
})
