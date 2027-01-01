// @vitest-environment jsdom
// What to order and how many: the sums on numbers worked out by hand, then a shop with a shelf, sales, purchases and drafts.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Batch, Buy, Row, Table, Trip } from '../workspace/src/base/model.ts'
import { orderThem } from '../workspace/src/buying/acts.ts'
import { cushionOf, needOf, spreadOf, whole, zOf } from '../workspace/src/stock/need.ts'
import { owingIn } from '../workspace/src/buying/open.ts'
import { leadsOf, plansOf, sayLead, sayTerm } from '../workspace/src/stock/plan.ts'

describe('the sums', () => {
  it('knows the normal curve', () => {
    for (const [p, z] of [[0.5, 0], [0.9, 1.281552], [0.95, 1.644854], [0.975, 1.959964], [0.99, 2.326348], [0.01, -2.326348]]) expect(zOf(p!)).toBeCloseTo(z!, 5)
    expect(() => zOf(1)).toThrow()
  })
  it('counts every day it was here without a sale as none, and one day has no spread', () => {
    expect(spreadOf([5, 5, 5, 5, 5, 5], 30)).toBeCloseTo(Math.sqrt(120 / 29), 9) // usual 1: 6 × 16 + 24 × 1
    expect(spreadOf([3, 9], 4)).toBeCloseTo(Math.sqrt(18), 9) // usual 3: 0 + 36 + 9 + 9 = 54, over 3
    expect([spreadOf([2, 2, 2, 2], 4), spreadOf([7], 1), spreadOf([], 0)]).toEqual([0, 0, 0])
  })
  it('keeps some back, orders at the line and fills up for a month', () => {
    expect(cushionOf(Math.sqrt(120 / 29), 70)).toBeCloseTo(27.99, 2)
    const need = needOf({ sold: [5, 5, 5, 5, 5, 5], days: 30, lead: 70, have: 40 }); expect(need).toMatchObject({ rate: 1, due: true, n: 88 }) // 127.99 − 40, a whole one more
    expect(need.line).toBeCloseTo(97.99, 2); expect(need.upTo).toBeCloseTo(127.99, 2)
  })
  it('is time at the line itself, not only under it, and nothing before', () => {
    const flat = { sold: Array(20).fill(2) as number[], days: 20, lead: 10 } // no spread: 2 a day, line 20, up to 80
    expect(needOf({ ...flat, have: 20 })).toMatchObject({ line: 20, due: true, n: 60 }); expect(needOf({ ...flat, have: 21 })).toMatchObject({ due: false, n: 0 })
  })
  it('rounds to what they sell: the smallest order first, then whole boxes', () => {
    expect([whole(88, 12, 50), whole(37, 12, 50), whole(48.0000000001, 12), whole(10.2), whole(0, 12, 50), whole(-3, 12, 50), whole(135, 12, 100)]).toEqual([96, 60, 48, 11, 0, 0, 144])
  })
  it('never guesses: under fourteen days here or three days with a sale it says no number', () => {
    const none = { due: false, n: 0 }
    expect(needOf({ sold: [3, 4], days: 19, lead: 14, have: 1 })).toEqual(none); expect(needOf({ sold: [4, 4, 4, 4], days: 13, lead: 14, have: 1 })).toEqual(none)
    expect(needOf({ sold: [4, 4, 4], days: 14, lead: 14, have: 1 }).rate).toBeCloseTo(12 / 14, 9)
  })
  it('holds to the line somebody set: alone while too little is known, and as the least once enough is', () => {
    expect(needOf({ sold: [], days: 0, lead: 14, have: 4, low: 4 })).toEqual({ line: 4, upTo: 8, due: true, n: 4 }); expect(needOf({ sold: [], days: 0, lead: 14, have: 5, low: 4 })).toMatchObject({ due: false, n: 0 })
    const flat = { sold: Array(20).fill(1) as number[], days: 20, lead: 5, have: 9 }
    expect(needOf(flat)).toMatchObject({ line: 5, due: false }); expect(needOf({ ...flat, low: 10 })).toMatchObject({ line: 10, upTo: 40, due: true, n: 31 }); expect(needOf({ ...flat, low: 10, full: 24 })).toMatchObject({ upTo: 24, n: 15 })
  })
})

const base = { by: 'me', at: 0, views: [], icon: 'Table2' }, NOW = new Date('2027-03-31T10:00:00').getTime(), TODAY = '2027-03-31'
const GOODS = { ...base, id: 'goods', name: 'Goods', one: 'Thing', order: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'In stock', type: 'number' }, { id: 'low', name: 'Order at', type: 'number' }, { id: 'pack', name: 'In a box', type: 'number' }, { id: 'from', name: 'From', type: 'link', to: 'sellers' }], stock: { field: 'here', from: 'from', low: 'low', pack: 'pack', moves: [] } } as unknown as Table
const SELLERS = { ...base, id: 'sellers', name: 'Suppliers', one: 'Supplier', order: 2, fields: [{ id: 'name', name: 'Name', type: 'text' }] } as unknown as Table
const at = (day: string) => new Date(`${day}T09:00:00`).getTime()
const FIVES = ['2027-03-10', '2027-03-14', '2027-03-18', '2027-03-22', '2027-03-26', '2027-03-30'].map((day): [string, number] => [day, 5])
/** A thing on a shelf since `on`, and what was sold of it. */
function thing(id: string, came: number, on: string, sales: [string, number][], { values = {}, trips = [], ...more }: Partial<Row> & { trips?: Partial<Trip>[] } = {}) {
  const trip = (part: Partial<Trip>, n: number): Trip => ({ id: `${id}-t${n}`, row: id, batch: `${id}-b`, do: 'out', n: 1, on, at: at(part.on ?? on) + n, by: 'me', ...part })
  return { row: { id, table: 'goods', order: 1, values: { name: id, from: ['Kiln'], ...values }, by: 'me', at: at(on), made: at(on), lots: { by: 'first', at: at(on), on }, ...more } as Row, batch: { id: `${id}-b`, row: id, code: '', came: on, by: 'me', at: at(on) } as Batch,
    trips: [trip({ do: 'in', n: came }, 0), ...sales.map(([day, n], k) => trip({ on: day, n, order: `${id}-o${k}` }, k + 1)), ...trips.map((one, k) => trip(one, k + 50))] }
}
const seller = (id: string) => ({ id, table: 'sellers', order: 1, values: { name: id }, by: 'me', at: 0, made: 0 }) as Row
const buy = (id: string, more: Partial<Buy>, wrote = '2027-02-01'): Buy => ({ id, number: id, from: 'Kiln', who: 'Kiln', state: 'draft', day: wrote, currency: 'EUR', lines: [], steps: [{ to: 'draft', by: 'me', at: at(wrote) }], by: 'me', at: at(wrote), ...more })
const shop = (things: ReturnType<typeof thing>[], buys: Buy[] = []) => new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'EUR' }), table: [GOODS, SELLERS], row: [...things.map((one) => one.row), seller('Kiln'), seller('Quay')], batch: things.map((one) => one.batch), trip: things.flatMap((one) => one.trips), buy: buys })
const plan = (box: Box, id: string) => plansOf(box).find((one) => one.row.id === id)!

describe('what to order today', () => {
  beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: NOW }) })
  it('reads the pace off the days it was here, and says when it runs out', () => {
    // Here since the 10th: 22 days, 30 sold, 10 left. 30 ÷ 22 = 1.3636 a day, so 7.33 days: the 8th from today.
    const one = plan(shop([thing('Mug', 40, '2027-03-10', FIVES)]), 'Mug'); expect(one).toMatchObject({ level: 10, days: 22, sales: 6, lead: { days: 14, by: 'usual' }, out: '2027-04-08', late: true, stage: 'order', idle: 1, who: 'Kiln' })
    expect(one.rate).toBeCloseTo(30 / 22, 9); const spread = spreadOf([5, 5, 5, 5, 5, 5], 22), line = (30 / 22) * 14 + cushionOf(spread, 14); expect(one.line).toBeCloseTo(line, 9); expect(one.n).toBe(Math.ceil(line + (30 / 22) * 30 - 10))
  })
  it('takes the days the house says for everybody, until somebody says one supplier\'s or their deliveries show it', () => {
    const box = shop([thing('Mug', 40, '2027-03-10', FIVES)], [buy('await', { placed: { at: at('2027-03-01') } as never, lines: [{ id: 'l', stock: 'Mug', words: 'Mug', count: 1 }] as never })]), says = (stock: object) => { box.patch('table', GOODS.id, { stock: { ...GOODS.stock!, ...stock } }); return plan(box, 'Mug').lead }
    expect(says({ usually: 56 })).toEqual({ days: 56, by: 'usual' }); expect(owingIn(box, '2027-04-01')[0]!.buys[0]).toMatchObject({ due: { day: '2027-04-26', by: 'usual' }, late: 0 })
    expect(says({ usually: 56, comes: { Kiln: 9 } })).toEqual({ days: 9, by: 'said' }); expect(says({ usually: 0 })).toEqual({ days: 14, by: 'usual' })
  })
  it('does not count the days it was out of stock as days nobody wanted it', () => {
    const [first, second, third] = FIVES, one = plan(shop([thing('Mug', 15, '2027-03-10', [first!, second!, third!])]), 'Mug') // out from the 18th on: nine days here
    expect(one).toMatchObject({ level: 0, days: 9, sales: 3, stage: 'early', n: 0 }); expect(one.out).toBeUndefined()
  })
  it('leaves out what broke or was found missing, and takes back what came back', () => {
    const plain = plan(shop([thing('Mug', 60, '2027-03-10', FIVES)]), 'Mug')
    const lost = plan(shop([thing('Mug', 60, '2027-03-10', FIVES, { trips: [{ on: '2027-03-12', n: 4, why: 'Broken' }] })]), 'Mug'); expect([lost.level, lost.sales, lost.rate]).toEqual([26, 6, plain.rate])
    const back = plan(shop([thing('Mug', 60, '2027-03-10', FIVES, { trips: [{ do: 'in', on: '2027-03-28', n: 5, order: 'Mug-o4', undoes: 'Mug-t5' }] })]), 'Mug'); expect([back.level, back.sales]).toEqual([35, 5]); expect(back.rate).toBeCloseTo(25 / 22, 9)
  })
  it('counts what is on its way and what a draft asks for, the same goods once', () => {
    const line = { id: 'l', stock: 'Mug', words: 'Mug', count: 12 }, bare = plan(shop([thing('Mug', 40, '2027-03-10', FIVES)]), 'Mug')
    const draft = plan(shop([thing('Mug', 40, '2027-03-10', FIVES)], [buy('p1', { lines: [line] })]), 'Mug'); expect([draft.coming, draft.have, draft.n]).toEqual([12, 22, bare.n - 12])
    const said = plan(shop([thing('Mug', 40, '2027-03-10', FIVES, { coming: { n: 12, at: 1, by: 'me' } })], [buy('p1', { lines: [line] }), buy('p2', { lines: [{ ...line, count: 99 }], state: 'off' })]), 'Mug'); expect([said.coming, said.n]).toEqual([12, bare.n - 12])
  })
  it('orders from whoever brought it last, at the days their goods took', () => {
    const line = { id: 'l', stock: 'Mug', words: 'Mug', count: 5 }, came = (id: string, wrote: string, day: string, more: Partial<Buy> = {}) => buy(id, { state: 'in', day, lines: [line], ...more }, wrote)
    const quay = { from: 'Quay', who: 'Quay' }, buys = [came('a', '2027-01-01', '2027-01-11', quay), came('b', '2027-01-10', '2027-01-30', quay), came('c', '2027-02-01', '2027-02-13', quay), came('d', '2027-02-20', '2027-02-20', quay), came('e', '2027-01-01', '2027-01-09'), came('f', '2027-03-20', '2027-03-20', { from: undefined, who: 'Opening' })]
    const box = shop([thing('Mug', 40, '2027-03-10', FIVES)], buys); expect(plan(box, 'Mug')).toMatchObject({ from: 'Quay', who: 'Quay', lead: { days: 12, by: 'took', of: 3 } }) // 10, 20 and 12; one written down on arrival says nothing
    expect(leadsOf(buys).has('Kiln')).toBe(false) // once is no habit
    sayLead(box, GOODS, 'Quay', 45); expect(plan(box, 'Mug').lead).toEqual({ days: 45, by: 'said' }); expect(plan(box, 'Mug').n).toBeGreaterThan(plan(shop([thing('Mug', 40, '2027-03-10', FIVES)], buys), 'Mug').n)
    sayLead(box, box.one('table', 'goods')!, 'Quay', undefined); expect(plan(box, 'Mug').lead.by).toBe('took')
  })
  it('asks for no more of what has stood still for sixty days, even under its line', () => {
    const still = thing('Pan', 9, '2026-11-01', [['2027-01-30', 1]], { values: { low: 20 } }), new_ = thing('Pot', 9, '2027-03-20', []), gone = thing('Jug', 1, '2026-11-01', [['2026-12-01', 1]], { values: { low: 2 } }), box = shop([still, new_, gone])
    expect(plan(box, 'Pan')).toMatchObject({ stage: 'slow', idle: 60, due: false, n: 0 }); expect(plan(box, 'Pot')).toMatchObject({ stage: 'early', idle: 11 }); expect(plan(box, 'Jug')).toMatchObject({ stage: 'order', level: 0, n: 4 })
  })
  it('puts the one that runs out first on top, and in whole boxes', () => {
    const box = shop([thing('Slow', 90, '2027-03-02', FIVES.map(([day]) => [day, 1])), thing('Fast', 40, '2027-03-10', FIVES, { values: { pack: 12 } }), thing('New', 4, '2027-03-29', [])])
    expect(plansOf(box).map((one) => one.row.id)).toEqual(['Fast', 'Slow', 'New']); expect(plan(box, 'Fast').n % 12).toBe(0)
  })
  it('keeps the fewest they sell in a column of its own, made when there is none', () => {
    const box = shop([thing('Mug', 40, '2027-03-10', FIVES)]); sayTerm(box, plan(box, 'Mug'), 'least', 'Smallest order', 200); expect(plan(box, 'Mug').n).toBe(200); expect(box.one('table', 'goods')!.fields.at(-1)).toMatchObject({ name: 'Smallest order', type: 'number' })
    sayTerm(box, plan(box, 'Mug'), 'pack', 'x', 150); expect(plan(box, 'Mug').n).toBe(300); expect(box.one('table', 'goods')!.fields).toHaveLength(6); sayTerm(box, plan(box, 'Mug'), 'least', 'x', undefined); expect(plan(box, 'Mug').n).toBe(150)
  })
  it('writes one draft for each supplier, and what is drafted is not asked for again', () => {
    const box = shop([thing('Mug', 40, '2027-03-10', FIVES), thing('Pan', 40, '2027-03-10', FIVES, { values: { from: ['Quay'] } }), thing('Lid', 40, '2027-03-10', FIVES)]), all = plansOf(box)
    const made = orderThem(box, all.map((one) => ({ plan: one, n: one.n }))); expect(made.map((one) => [one.who, one.state, one.lines.map((line) => line.words)])).toEqual([['Kiln', 'draft', ['Lid', 'Mug']], ['Quay', 'draft', ['Pan']]])
    expect(plansOf(box).filter((one) => one.stage === 'order')).toEqual([]); expect(orderThem(box, [{ plan: all[0]!, n: 0 }])).toEqual([])
  })
})
