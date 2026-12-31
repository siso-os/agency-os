// Goods sold before their receipt came: who waits, since when, and what a price that comes late does to the profit. Synthetic shop.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Order, Row, Table } from '../workspace/src/base/model.ts'
import { comeBack } from '../workspace/src/order-rules/acts.ts'
import { putRight, receive, writeBuy } from '../workspace/src/buying/acts.ts'
import { earnedOf, sumUp, within } from '../workspace/src/profit/earned.ts'
import { byBatch, goOut } from '../workspace/src/stock/goods.ts'
import { waitsOf } from '../workspace/src/stock/waits.ts'

const at = (day: string) => Date.parse(`${day}T09:00:00`)
const goods: Table = { id: 't', name: 'Goods', one: 'Item', icon: 'Box', order: 1, by: 'me', at: 1, views: [], sell: { price: 'price' }, stock: { field: 'left', cost: 'cost', from: 'from', moves: [] },
  fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money', currency: 'GBP' }, { id: 'left', name: 'Left', type: 'number' }, { id: 'cost', name: 'Cost', type: 'money', currency: 'GBP' }, { id: 'from', name: 'From', type: 'link', to: 's' }] }
const makers: Table = { id: 's', name: 'Suppliers', one: 'Supplier', icon: 'Truck', order: 2, by: 'me', at: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }] }
const sale = (id: string, day: string, count: number): Order => ({ id, number: id, who: `Buyer ${id}`, state: 'over', currency: 'GBP', lines: [{ id: `${id}-1`, stock: 'lamp', words: 'Lamp', count, price: 5000, tax: '0' }], steps: [{ to: 'over', by: 'me', at: at(day) }], by: 'me', at: at(day) } as unknown as Order)
function shop() {
  const row = (id: string, table: string, values: Row['values']): Row => ({ id, table, order: 1, by: 'me', at: 1, made: 1, values })
  const box = new Box(memorySource(), { house: [{ id: 'house', name: 'Shop', currency: 'GBP', lang: 'en', sellingPolicy: { sellAhead: true } }], person: [{ id: 'me', name: 'Ann Owner', role: '', team: '', email: '', access: 'owner', presence: 'here' }], table: [goods, makers], row: [row('lamp', 't', { name: 'Lamp', price: 5000, left: 0 }), row('acme', 's', { name: 'Acme' })] } as unknown as Held); box.me = 'me'
  byBatch(box, 'lamp', { by: 'first' }); return box
}
const sell = (box: Box, id: string, day: string, n: number) => { vi.setSystemTime(at(day)); box.put('order', sale(id, day, n)); const done = goOut(box, 'lamp', n, { order: id, below: true }); if (!done.ok) throw new Error(JSON.stringify(done)) }
const bought = (box: Box, n: number, price?: number) => { vi.setSystemTime(Date.now() + 86_400_000 * 40); const buy = writeBuy(box, { from: 'acme', who: 'Acme', day: '2026-12-10', lines: [{ id: `l${n}${price ?? ''}`, stock: 'lamp', words: 'Lamp', count: n, ...(price === undefined ? {} : { price }) }] }); expect(receive(box, buy.id)).toBeUndefined(); return buy.id }

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }) }); afterEach(() => { vi.useRealTimers() })
describe('goods sold before their receipt', () => {
  it('earn what they earned once the price is typed on a receipt that came in without one', () => {
    const box = shop(); sell(box, 'o1', '2026-12-05', 2); const id = bought(box, 2)
    expect(sumUp(earnedOf(box).facts)).toMatchObject({ net: 10000, blind: 10000, earned: 0 })
    const buy = box.one('buy', id)!; expect(putRight(box, id, { lines: buy.lines.map((one) => ({ ...one, price: 1200 })) } as never, 'The bill came')).toBeUndefined()
    const after = earnedOf(box), all = sumUp(after.facts); expect([all.blind, all.cost, all.earned, after.losses]).toEqual([0, 2400, 7600, []])
  })
  const typed = (box: Box, id: string, price: number) => { vi.setSystemTime(Date.now() + 86_400_000); return expect(putRight(box, id, { lines: box.one('buy', id)!.lines.map((one) => ({ ...one, price })) } as never, 'The bill came')).toBeUndefined() }
  const month = (box: Box, id: string) => sumUp(within(earnedOf(box).facts, `${id}-01`, `${id}-31`))
  it('stand in a list, the oldest sale first: which still wait for goods, which only for a price, and nothing once both are there', () => {
    const box = shop(); sell(box, 'o1', '2026-12-05', 2); sell(box, 'o2', '2026-12-06', 1)
    expect(waitsOf(box).map((one) => [one.order, one.n, one.is])).toEqual([['o1', 2, 'goods'], ['o2', 1, 'goods']])
    const id = bought(box, 2); expect(waitsOf(box).map((one) => [one.order, one.n, one.is, one.buy])).toEqual([['o1', 2, 'price', id], ['o2', 1, 'goods', undefined]])
    typed(box, id, 1200); expect(waitsOf(box).map((one) => one.order)).toEqual(['o2']); bought(box, 1, 1500); expect(waitsOf(box)).toEqual([])
  })
  it('keep the record of who typed the price and why, and a second price is told apart from the first', () => {
    const box = shop(); sell(box, 'o1', '2026-12-05', 2); const id = bought(box, 2); typed(box, id, 1200); typed(box, id, 1300)
    expect(box.one('buy', id)!.fixes!.map((one) => [one.by, one.why])).toEqual([['me', 'The bill came'], ['me', 'The bill came']])
    const all = earnedOf(box); expect([sumUp(all.facts).cost, all.losses.map((one) => [one.is, one.cents])]).toEqual([2400, [['fixed', 200]]])
  })
  it('say what they cost on the day it was known when their own month is closed, and leave that month as it was', () => {
    const box = shop(); sell(box, 'o1', '2026-11-05', 2); const was = month(box, '2026-11')
    box.put('closing', { id: '2026-11', state: 'closed', print: 'x', sums: {}, by: 'me', at: at('2026-12-02'), steps: [{ to: 'closed', by: 'me', at: at('2026-12-02'), print: 'x' }] })
    bought(box, 2, 1200); const today = new Date().toISOString().slice(0, 7), all = sumUp(earnedOf(box).facts)
    expect(month(box, '2026-11')).toEqual(was); expect(month(box, today)).toMatchObject({ net: 0, blind: -10000, cost: 2400, earned: 7600 }); expect(all).toMatchObject({ net: 10000, blind: 0, cost: 2400, earned: 7600 })
  })
  it('are right when some came back before the price was typed, and when some come back after', () => {
    const box = shop(); sell(box, 'o1', '2026-12-05', 3); const id = bought(box, 3)
    const back = () => expect(comeBack(box, 'o1', [{ line: 'o1-1', count: 1 }], { shelf: true, why: 'Too many' })).toBeUndefined()
    back(); expect(waitsOf(box).map((one) => one.n)).toEqual([2]); typed(box, id, 1000)
    let all = earnedOf(box); expect([sumUp(all.facts), all.losses, all.stock]).toMatchObject([{ net: 10000, blind: 0, cost: 2000, earned: 8000 }, [], 1000])
    back(); all = earnedOf(box); expect([sumUp(all.facts), all.losses, all.stock]).toMatchObject([{ net: 5000, blind: 0, cost: 1000, earned: 4000 }, [], 2000])
  })
})
