// @vitest-environment jsdom
// Bought and sold by the box, kept by the piece: the shelf, the cost and what is owed read one number, and a price or a count that does not divide is refused.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { BuyLine, Order, Row, Table } from '../workspace/src/base/model.ts'
import { putRight, receive, today, writeBuy } from '../workspace/src/buying/acts.ts'
import { comesTo, readLine, typedBy, type Typed } from '../workspace/src/buying/lines.tsx'
import { sumOf } from '../workspace/src/buying/sums.ts'
import { inBoxes } from '../workspace/src/stock/box-say.ts'
import { boxesIn, eachOf, goBy, isWhole, packOf, pieces } from '../workspace/src/stock/boxes.ts'
import { goBack } from '../workspace/src/stock/goods.ts'
import { levelOf, lotsOf } from '../workspace/src/stock/stock.ts'
import { bring } from '../workspace/src/order-rules/acts.ts'
import { add, change, emptyBasket, least, totalOf } from '../workspace/src/till/basket.ts'

beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: new Date('2027-03-03T10:00:00') }) })
const base = { by: 'me', at: 0, views: [], icon: 'Table2' }
const GOODS = { ...base, id: 'goods', name: 'Goods', one: 'Thing', order: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'In stock', type: 'number' }, { id: 'price', name: 'Price', type: 'money', currency: 'EUR' }, { id: 'pack', name: 'In a box', type: 'number' }], stock: { field: 'here', pack: 'pack', moves: [] }, sell: { price: 'price' } } as unknown as Table
const row = (id: string, values: Row['values']): Row => ({ id, table: 'goods', order: 1, values: { name: id, ...values }, by: 'me', at: 0, made: 0 })
const open = () => new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'EUR' }), table: [GOODS], row: [row('Mug', { pack: 24, price: 1 }), row('Pan', { price: 1 }), row('Odd', { pack: 1.5 })] })
const typed = (part: Partial<Typed>): Typed => ({ id: 'l', stock: 'Mug', words: 'Mug', count: '2', price: '', percent: '', off: '', codes: '', ...part })
const t = { box: '1 box of {k}', boxes: '{n} boxes of {k}' }, level = (box: Box) => levelOf(box, GOODS, box.one('row', 'Mug')!)

describe('the sums of a box', () => {
  it('has a box only where the thing says how many are in one', () => { const box = open(); expect(['Mug', 'Pan', 'Odd', 'none', undefined].map((id) => packOf(box, id))).toEqual([24, undefined, undefined, undefined, undefined]) })
  it('turns boxes into pieces and a box price into the price of one, or refuses', () => {
    expect([pieces(2, 24), pieces(2), eachOf(24_000, 24), eachOf(24_001, 24), eachOf(7), eachOf(0, 24)]).toEqual([48, 2, 1000, undefined, 7, 0])
    expect([boxesIn({ count: 48, by: 24 }), boxesIn({ count: 40, by: 24 }), boxesIn({ count: 48 }), isWhole({ count: 40, by: 24 }), isWhole({ count: 40 }), isWhole({ count: 40, by: 1 })]).toEqual([2, undefined, undefined, false, true, false])
    expect([inBoxes(t, { count: 24, by: 24 }), inBoxes(t, { count: 48, by: 24 }), inBoxes(t, { count: 30, by: 24 })]).toEqual(['1 box of 24', '2 boxes of 24', ''])
  })
  it('never sells less than was asked for when it goes from the piece to the box', () => { expect([goBy({ count: 3 }, 24).count, goBy({ count: 25 }, 24).count, goBy({ count: 48 }, 24).count, goBy({ count: 48, by: 24 }, undefined)]).toEqual([24, 48, 48, { count: 48, by: undefined }]) })
})
describe('bought by the box', () => {
  it('2 boxes at 240: 48 pieces at 10, the same 480, and what was typed is kept', () => {
    const line = readLine(typed({ by: 24, price: '240' }), 'EUR')!; expect(line).toMatchObject({ count: 48, by: 24, price: 1000 }); expect(comesTo(typed({ by: 24, price: '240' }), 'EUR')).toBe(48_000)
    const box = open(), buy = writeBuy(box, { who: 'Kiln', day: today(), lines: [line] }); expect(receive(box, buy.id)).toBeUndefined(); expect(level(box)).toBe(48); expect(lotsOf(box, GOODS, box.one('row', 'Mug')!)!.lots.find((one) => one.left)).toMatchObject({ left: 48, cents: 1000 }); expect(sumOf(box.one('buy', buy.id)!).all).toBe(48_000)
  })
  it('a box price that does not divide is refused, and no price is a price still to come', () => {
    expect(readLine(typed({ by: 24, price: '100' }), 'EUR')).toBeNull(); expect([comesTo(typed({ by: 24, price: '100' }), 'EUR'), comesTo(typed({ by: 24, percent: 'x' }), 'EUR'), comesTo(typed({ by: 24 }), 'EUR')]).toEqual(['split', 'percent', null])
  })
  it('the same line said another way costs the same', () => {
    const boxes = typedBy(typed({ count: '48', price: '10' }), 24, 'EUR'); expect(boxes).toMatchObject({ count: '2', by: 24 }); expect(comesTo(boxes, 'EUR')).toBe(48_000)
    const back = typedBy(boxes, undefined, 'EUR'); expect(back.by).toBeUndefined(); expect([back.count, comesTo(back, 'EUR')]).toEqual(['48', 48_000]); expect(typedBy(typed({ by: 24, price: '100' }), undefined, 'EUR')).toMatchObject({ count: '48', price: '' })
  })
  it('put right, it stays on whole boxes; a broken one is told by the piece', () => {
    const box = open(), line: BuyLine = { id: 'l', stock: 'Mug', words: 'Mug', count: 48, by: 24, price: 1000 }, buy = writeBuy(box, { who: 'Kiln', day: today(), lines: [line] }); receive(box, buy.id); const now = box.one('buy', buy.id)!.lines[0]!, say = (count: number) => ({ day: today(), lines: [{ ...now, count }] })
    expect(putRight(box, buy.id, say(40), 'Eight broke')).toMatchObject({ why: 'boxes', n: 24 }); expect(level(box)).toBe(48); expect(putRight(box, buy.id, say(24), 'One box came')).toBeUndefined(); expect(level(box)).toBe(24)
    const torn = writeBuy(box, { who: 'Kiln', day: today(), lines: [{ ...line, count: 30 }] }); expect(receive(box, torn.id)).toMatchObject({ why: 'boxes' }); expect(level(box)).toBe(24)
  })
})
describe('sold by the box', () => {
  it('2 boxes leave 48 pieces, and one box handed back gives 24', () => {
    const box = open(), buy = writeBuy(box, { who: 'Kiln', day: today(), lines: [{ id: 'l', stock: 'Mug', words: 'Mug', count: 72, price: 1000 }] }); receive(box, buy.id)
    const order: Order = { id: 'o1', number: '1', who: 'Ann', lines: [{ id: 'a', words: 'Mug', count: 48, by: 24, price: 1500, tax: '0', stock: 'Mug' }], currency: 'EUR', state: 'confirmed', steps: [{ id: 's', to: 'confirmed', by: 'me', at: Date.now() }], by: 'me', at: Date.now() }; box.put('order', order)
    bring(box, 'o1', 'ready'); bring(box, 'o1', 'over'); expect(level(box)).toBe(24); expect(goBack(box, 'o1', { row: 'Mug', n: 24 })).toMatchObject({ n: 24, cents: 24_000 }); expect(level(box)).toBe(48)
  })
  it('in the basket a box is one step, stands apart from single ones and costs its pieces', () => {
    const line = { id: 'a', words: 'Mug', count: 1, price: 1500, tax: '0', stock: 'Mug' }; let basket = add(emptyBasket(true), line); basket = change(basket, 'a', goBy(line, 24)); expect([basket.lines[0]!.count, totalOf(basket).all]).toEqual([24, 36_000])
    basket = add(basket, { ...line, id: 'b' }); expect(basket.lines.map((one) => one.count)).toEqual([24, 1]); expect(least(basket, 'a').lines.map((one) => one.id)).toEqual(['b'])
  })
})
