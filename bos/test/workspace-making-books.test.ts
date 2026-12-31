// What is made and what is sold as a set, in the books: nothing is lost by making it, nothing costs twice, and every cent of a part is found again.
import { describe, expect, it } from 'vitest'
import { HOUSE, bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import type { Row, Table } from '../workspace/src/base/model.ts'
import { papersOf } from '../workspace/src/books/papers.ts'
import { applyPromo } from '../workspace/src/goods-prices/promos.ts'
import { setMake } from '../workspace/src/making/recipe.ts'
import { finishMake, startMake, takeBackMake, writeMake } from '../workspace/src/making/runs.ts'
import { bring, comeBack } from '../workspace/src/order-rules/acts.ts'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { heldIn, holdFor } from '../workspace/src/order-rules/waits.ts'
import { earnedOf, sumUp } from '../workspace/src/profit/earned.ts'
import { piecesOf } from '../workspace/src/profit/statement.ts'
import { byBatch, keptFor, takeIn } from '../workspace/src/stock/goods.ts'
import { levelOf } from '../workspace/src/stock/stock.ts'

const TABLE: Table = {
  id: 'goods', name: 'Goods', one: 'thing', icon: 'Package', order: 1, by: 'ann', at: 1, views: [{ id: 'v', name: 'All', kind: 'grid', tests: [], sort: [], hidden: [] }],
  fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money', currency: 'EUR' }, { id: 'cost', name: 'Cost', type: 'money', currency: 'EUR' }, { id: 'stock', name: 'In stock', type: 'number' }],
  stock: { field: 'stock', cost: 'cost', moves: [] }, sell: { price: 'price' },
}
const row = (id: string, name: string, values: Record<string, unknown> = {}): Row => ({ id, table: 'goods', order: 1, values: { name, ...values }, by: 'ann', at: 10, made: 10 })
function open(rows: Row[], wage = 0): Box {
  const start = bare({}, { id: 'ann', name: 'Ann', role: 'Owner', team: 'Shop', email: 'ann@house.test', access: 'owner' })
  start.house = [{ ...HOUSE, id: 'house', currency: 'EUR', zone: 'UTC', me: 'ann', making: { wage } }] as never; start.table = [TABLE]; start.row = rows
  return new Box({ read: async () => start, write: async () => {} } as never, start as never)
}
/** Clay in two deliveries at two prices, a glaze, and a bowl made of them. */
function kiln(wage = 0): Box {
  const box = open([row('clay', 'Clay'), row('glaze', 'Glaze'), row('bowl', 'Bowl', { price: 40 }), row('cup', 'Cup', { price: 10 }), row('gift', 'Gift set', { price: 60 })], wage)
  for (const id of ['clay', 'glaze', 'bowl', 'cup']) byBatch(box, id)
  takeIn(box, 'clay', { n: 4, code: 'A', cents: 100 }); takeIn(box, 'clay', { n: 20, code: 'B', cents: 250 }); takeIn(box, 'glaze', { n: 10, code: 'G', cents: 33 }); takeIn(box, 'cup', { n: 10, code: 'C', cents: 400 })
  setMake(box, 'bowl', { as: 'made', parts: [{ row: 'clay', n: 2 }, { row: 'glaze', n: 1 }], minutes: 30 })
  setMake(box, 'gift', { as: 'set', parts: [{ row: 'bowl', n: 1 }, { row: 'cup', n: 2 }] })
  return box
}
function make(box: Box, n: number, opts = {}): string { const run = writeMake(box, { row: 'bowl', n }); if (!run.ok) throw new Error(run.why); startMake(box, run.make.id); const done = finishMake(box, run.make.id, opts); if (!done.ok) throw new Error(done.why); return run.make.id }
function sell(box: Box, stock: string, count: number, price: number) { const one = box.put('order', newOrder(box, { who: 'Mia', lines: [newLine({ words: stock, stock, count, price, tax: '' })] } as never)); expect(bring(box, one.id, 'confirmed')).toBeUndefined(); return one }
/** Every account, over all papers. */
const sums = (box: Box) => { const by = new Map<string, number>(); for (const paper of papersOf(box)) for (const [key, cents] of paper.lines) by.set(key, (by.get(key) ?? 0) + cents); return by }
const whole = (box: Box) => { const earned = earnedOf(box); expect(papersOf(box).filter((one) => one.lines.reduce((n, [, cents]) => n + cents, 0))).toEqual([]); expect(sums(box).get('stock') ?? 0).toBe(earned.stock); return earned }

describe('what is made, in the books', () => {
  it('moves the parts into the product: nothing is lost, and the work in it is no cost until it is sold', () => {
    const box = kiln(2000), before = whole(box).stock
    make(box, 3)
    // 4 of clay at 1.00 and 2 at 2.50, 3 of glaze at 0.33, an hour and a half at 20.00.
    const earned = whole(box), parts = 4 * 100 + 2 * 250 + 3 * 33, work = 3000
    expect(earned.losses).toEqual([expect.objectContaining({ is: 'made', cents: -work, row: 'bowl' })])
    expect(earned.stock).toBe(before + work)
    expect(piecesOf(box).pieces.filter((one) => one.part === 'lost')).toEqual([])
    const one = sell(box, 'bowl', 3, 4000); bring(box, one.id, 'ready'); expect(bring(box, one.id, 'over')).toBeUndefined()
    const sold = whole(box); expect(sumUp(sold.facts)).toMatchObject({ net: 12000, cost: parts + work, blind: 0 })
    // Over the whole time only what the parts cost is a cost of goods: the wages stand among the wages.
    expect(piecesOf(box).pieces.filter((each) => each.part === 'cost').reduce((n, each) => n + each.cents, 0)).toBe(-parts)
  })

  it('leaves the books as they were when a run is taken back', () => {
    const box = kiln(2000), before = whole(box).stock, id = make(box, 5)
    expect(takeBackMake(box, id).ok).toBe(true)
    const earned = whole(box); expect(earned.stock).toBe(before); expect(earned.losses.filter((one) => one.cents)).toEqual([])
  })

  it('counts what broke as gone when nothing came of it, and never the work twice', () => {
    const box = kiln(2000); make(box, 2, { done: 0, broken: 2 })
    expect(whole(box).losses).toEqual([expect.objectContaining({ is: 'gone', cents: 4 * 100 + 2 * 33 })])
  })

  it('does not call a part that is only counted work: it comes from where its purchase waits', () => {
    const box = kiln(1000); box.patch('row', 'glaze', { lots: undefined } as never); box.patch('row', 'glaze', { values: { name: 'Glaze', cost: 0.5, stock: 100 } })
    make(box, 2); const earned = whole(box)
    expect(earned.losses).toEqual([expect.objectContaining({ is: 'made', cents: -1000 })])
    expect(earned.arrivals.filter((one) => one.key.endsWith('/parts')).map((one) => one.cents)).toEqual([2 * 50])
  })
})

describe('a set that was sold', () => {
  it('takes its cost back twice, however fast the two halves come back', () => {
    for (let n = 0; n < 40; n += 1) {
      const box = kiln(); make(box, 6); const one = sell(box, 'gift', 2, 6000); bring(box, one.id, 'ready'); bring(box, one.id, 'over')
      for (const _ of [1, 2]) comeBack(box, one.id, [{ line: one.lines[0]!.id, count: 1 }], { shelf: true } as never)
      expect(whole(box).facts.reduce((sum, each) => sum + each.cost!, 0)).toBe(0)
    }
  })
  it('costs what its parts cost, and what comes back takes its cost back', () => {
    const box = kiln(); make(box, 6); const cost = (n: number) => { const all = earnedOf(box).facts; return all.slice(-n).reduce((sum, one) => sum + (one.cost ?? NaN), 0) }
    const one = sell(box, 'gift', 2, 6000); bring(box, one.id, 'ready'); expect(bring(box, one.id, 'over')).toBeUndefined()
    const earned = whole(box), bowls = box.all('trip').filter((each) => each.order === one.id && each.do === 'out' && each.row === 'bowl'); expect(bowls).toHaveLength(1)
    expect(earned.facts.some((each) => each.blind)).toBe(false); expect(cost(1)).toBeGreaterThan(2 * 2 * 400)
    const all = cost(1); comeBack(box, one.id, [{ line: one.lines[0]!.id, count: 1 }], { shelf: true } as never)
    const back = whole(box).facts.find((each) => each.back); expect(back!.cost).toBeLessThan(0)
    comeBack(box, one.id, [{ line: one.lines[0]!.id, count: 1 }], { shelf: true } as never)
    expect(whole(box).facts.reduce((sum, each) => sum + each.cost!, 0)).toBe(0); expect(all).toBeGreaterThan(0)
  })

  it('goes with the product on the line: another one chosen before it is confirmed leaves nothing of the first behind', () => {
    const box = kiln(); make(box, 4)
    const one = box.put('order', { ...newOrder(box, { who: 'Mia', lines: [newLine({ words: 'Gift set', stock: 'gift', count: 1, price: 6000, tax: '' })] } as never), placed: { way: 'post', phone: '1', at: Date.now() } } as never)
    holdFor(box, one.id, 3, Date.now()); expect(heldIn(box, box.one('order', one.id)!)).toEqual({ n: 3, all: 3 })
    box.patch('order', one.id, { lines: box.one('order', one.id)!.lines.map((line) => ({ ...line, stock: 'cup', words: 'Cup' })) })
    bring(box, one.id, 'confirmed')
    expect(box.one('order', one.id)!.lines[0]!.parts).toBeUndefined()
    bring(box, one.id, 'draft'); box.patch('order', one.id, { lines: box.one('order', one.id)!.lines.map((line) => ({ ...line, stock: 'gift' })) }); setMake(box, 'gift', { as: 'set', parts: [{ row: 'cup', n: 3 }] }); bring(box, one.id, 'confirmed')
    expect(box.one('order', one.id)!.lines[0]!.parts).toEqual([{ row: 'cup', n: 3 }])
    expect([keptFor(box, 'cup', one.id), keptFor(box, 'bowl', one.id)]).toEqual([3, 0])
    bring(box, one.id, 'ready'); bring(box, one.id, 'over'); expect(levelOf(box, TABLE, box.one('row', 'cup')!)).toBe(7); expect(levelOf(box, TABLE, box.one('row', 'bowl')!)).toBe(4)
  })

  it('is not sold with a code for less than its parts cost', () => {
    const box = kiln(); make(box, 2); box.patch('house', 'house', { promos: [{ id: 'p', code: 'HALF', off: { percent: '80' }, by: 'ann', at: 1 }] } as never)
    expect(applyPromo(box, 'HALF', { lines: [newLine({ words: 'Gift set', stock: 'gift', count: 1, price: 6000, tax: '' })] })).toMatchObject({ ok: false, why: 'belowCost' })
  })
})
