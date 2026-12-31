// One product written down twice becomes one: every piece of stock goes over as a pair of moves at its own cost, papers keep what they said, and it can be two again.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Batch, Buy, Held, Order, Row, Store, Table, Trip } from '../workspace/src/base/model.ts'
import { thingsOf } from '../workspace/src/goods/list.ts'
import { fillsOf, joinedInto, mayPart, overOf, putTogether, takeApart } from '../workspace/src/goods-way/same.ts'
import { likeThis, sayUnlike, shelfIn, twinsIn } from '../workspace/src/goods-way/twins.ts'
import { leave, putBack } from '../workspace/src/order-rules/shelf.ts'
import { earnedOf } from '../workspace/src/profit/earned.ts'
import { goodsIn } from '../workspace/src/shop/goods.ts'
import { byBatch, goOut, keepFor, keptFor, takeIn, whereabouts } from '../workspace/src/stock/goods.ts'
import { flowsOf, homeOf, levelOf, lotsOf } from '../workspace/src/stock/stock.ts'
import { lyingIn, movesOf, sumOf } from '../workspace/src/store/lying.ts'
import { storesOf, waysOf } from '../workspace/src/store/stores.ts'

const NOW = Date.parse('2027-03-03T10:00:00'), WORDS = { out: 'Is now Pan', into: 'Was Frying pan' }
beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: NOW }) })
const BY = Date.parse('2026-01-01T10:00:00'), STORES: Store[] = [{ id: '', name: 'Back', main: true }, { id: 'shop', name: 'Shop' }]
const table: Table = { id: 't', name: 'Things', one: 'Thing', icon: 'Table2', order: 1, by: 'me', at: 1, views: [], sell: { price: 'price', code: 'code', picture: 'pic', online: 'on' }, stock: { field: 'n', cost: 'cost', moves: [] }, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'n', name: 'Here', type: 'number' }, { id: 'cost', name: 'Cost', type: 'money' }, { id: 'code', name: 'Code', type: 'text' }, { id: 'pic', name: 'Picture', type: 'picture' }, { id: 'about', name: 'About', type: 'long' }, { id: 'on', name: 'Online', type: 'check' }] }
const row = (id: string, values: Row['values'], more: Partial<Row> = {}): Row => ({ id, table: 't', order: 1, values: { name: id, price: 20, ...values }, by: 'me', at: 1, made: BY, ...more })
const batch = (id: string, of: string, came: string, more: Partial<Batch> = {}): Batch => ({ id, row: of, code: id, came, by: 'me', at: BY, ...more })
const trip = (id: string, of: string, at: string, n: number, on: string, more: Partial<Trip> = {}): Trip => ({ id, row: of, batch: at, do: 'in', n, on, at: Date.parse(`${on}T10:00:00`), by: 'me', ...more })
const lots = { by: 'first' as const, at: BY - 1, on: '2026-01-01' }
const order = (id: string, stock: string, count: number, state: Order['state'] = 'draft'): Order => ({ id, number: id, who: 'Ivy', lines: [{ id: 'l1', words: stock, count, price: 2000, tax: '0', stock }], taxIn: true, currency: 'EUR', state, steps: state === 'draft' ? [] : [{ to: 'confirmed', by: 'me', at: 2 }], by: 'me', at: 2 }) as unknown as Order
function open(part: Partial<Held>) {
  const held = bare({}), box = new Box(memorySource(), { ...held, house: [{ ...held.house![0]!, stores: STORES }], table: [table], ...part })
  const all = () => lyingIn(box, thingsOf(box), storesOf(box), waysOf(box)), level = (id: string) => levelOf(box, table, box.one('row', id)!), value = () => sumOf(all()).value
  return { box, all, level, value, r: (id: string) => box.one('row', id)! }
}
const PAIR = () => open({ row: [row('pan', { code: '111', pic: 'a.png' }, { lots }), row('fry', { code: '222, 111', pic: ['b.png', 'a.png'], about: 'Good and flat', on: true }, { lots })], batch: [batch('p1', 'pan', '2026-06-01', { cents: 1000 }), batch('f1', 'fry', '2026-02-01', { cents: 1333, from: 'Mill' }), batch('f2', 'fry', '2026-12-01', { cents: 777, until: '2028-01-01' })], trip: [trip('1', 'pan', 'p1', 3, '2026-06-01'), trip('2', 'fry', 'f1', 3, '2026-02-01'), trip('3', 'fry', 'f2', 2, '2026-12-01'), trip('4', 'fry', 'f1', 1, '2026-03-01', { do: 'move', place: '', to: 'shop' })] })

describe('the stock goes over', () => {
  it('as a pair of moves, batch by batch, at its own cost, day and place, and the value is the same to the cent', () => {
    const { box, all, level, value, r } = PAIR(), before = value(); expect(before).toBe(3000 + 3999 + 1554)
    expect(putTogether(box, 'pan', 'fry', WORDS)).toBeUndefined()
    expect(level('pan')).toBe(8); expect(level('fry')).toBe(0); expect(value()).toBe(before)
    const shelf = lotsOf(box, table, r('pan'))!; expect(shelf.lots.map((one) => [one.batch.code, one.batch.came, one.batch.from, one.batch.until, one.cents, one.left])).toEqual([['f1', '2026-02-01', 'Mill', undefined, 1333, 3], ['p1', '2026-06-01', undefined, undefined, 1000, 3], ['f2', '2026-12-01', undefined, '2028-01-01', 777, 2]])
    expect(shelf.cells.filter((one) => one.batch.code === 'f1').map((one) => [one.place, one.left]).sort()).toEqual([['', 2], ['shop', 1]])
    const pair = box.all('trip').filter((one) => one.order === 'joined.fry.pan'), sum = (what: string) => pair.filter((one) => one.do === what).reduce((n, one) => n + one.n, 0); expect(sum('out')).toBe(5); expect(sum('in')).toBe(5); expect(pair.every((one) => one.why)).toBe(true)
    expect(movesOf(box, all()[0]!).filter((one) => one.what === 'over').reduce((n, one) => n + one.n, 0)).toBe(5)
  })
  it('of two that are only counted, at one cost, as a slip on each', () => {
    const { box, level, value } = open({ row: [row('pan', { n: 4, cost: 5 }), row('fry', { n: 3, cost: 5 })] }), before = value()
    putTogether(box, 'pan', 'fry', WORDS); expect(level('pan')).toBe(7); expect(level('fry')).toBe(0); expect(value()).toBe(before); expect(box.one('row', 'pan')!.values.n).toBe(4); expect(box.one('row', 'pan')!.slips).toHaveLength(1)
    // Nobody sold them: what sells in a day is not read off it.
    expect(flowsOf(box, table, box.one('row', 'pan')!).gone.every((one) => one.count)).toBe(true)
    expect(takeApart(box, 'fry', WORDS)).toBeUndefined(); expect([level('pan'), level('fry')]).toEqual([4, 3])
  })
  it('of two that are only counted and cost otherwise: from then on by batch, or one of the costs would be lost', () => {
    const { box, level, value } = open({ row: [row('pan', { n: 4, cost: 5 }), row('fry', { n: 3, cost: 7.35 })] }); expect(value()).toBe(2000 + 2205)
    putTogether(box, 'pan', 'fry', WORDS); expect(level('pan')).toBe(7); expect(value()).toBe(4205)
    takeApart(box, 'fry', WORDS); expect([level('pan'), level('fry')]).toEqual([4, 3]); expect(value()).toBe(4205)
  })
  it('with the numbers on its pieces, and what is kept for an order stays kept', () => {
    const own = { ...lots, pieces: true }, { box, r } = open({ row: [row('pan', {}, { lots: own }), row('fry', {}, { lots: own })], order: [order('o1', 'fry', 1, 'confirmed')] })
    takeIn(box, 'fry', { n: 2, codes: ['A1', 'A2'], cents: 500, place: 'shop' }); keepFor(box, 'fry', 1, 'o1')
    putTogether(box, 'pan', 'fry', WORDS); expect(whereabouts(box, r('pan')).map((one) => [one.piece.code, one.here, one.place])).toEqual([['A1', true, 'shop'], ['A2', true, 'shop']]); expect(keptFor(box, 'pan', 'o1')).toBe(1)
    vi.advanceTimersByTime(60_000); expect(takeApart(box, 'fry', WORDS)).toBeUndefined(); expect(whereabouts(box, r('fry')).filter((one) => one.here).map((one) => one.piece.code)).toEqual(['A1', 'A2']); expect(keptFor(box, 'fry', 'o1')).toBe(1); expect(keptFor(box, 'pan', 'o1')).toBe(0)
  })
  it('is neither bought nor lost in the books, and one step of undo takes all of it back', async () => {
    const { box, level } = PAIR(), was = earnedOf(box); putTogether(box, 'pan', 'fry', WORDS); const now = earnedOf(box)
    expect(now.losses).toEqual(was.losses); expect(now.stock).toBe(was.stock); expect(now.arrivals.reduce((n, one) => n + one.cents, 0)).toBe(was.arrivals.reduce((n, one) => n + one.cents, 0))
    box.undo(); expect([level('pan'), level('fry')]).toEqual([3, 5]); expect(box.one('row', 'fry')!.bin).toBeUndefined()
  })
})
describe('refused, and nothing is written', () => {
  const none = (box: Box, why: string) => { const had = JSON.stringify(box.all('row')), trips = box.all('trip').length; expect(putTogether(box, 'pan', 'fry', WORDS)).toBe(why); expect(JSON.stringify(box.all('row'))).toBe(had); expect(box.all('trip')).toHaveLength(trips) }
  it('when more was sold than there was, some are on the way, or an order says which piece', () => {
    none(open({ row: [row('pan', { n: 4 }), row('fry', { n: -2 })] }).box, 'owed')
    none(open({ row: [row('pan', { n: 4 }), row('fry', { n: 2 })], slip: [{ id: 's', number: 'MOV1', do: 'carry', state: 'sent', store: '', to: 'shop', lines: [{ row: 'fry', words: 'fry', n: 1 }], steps: [], by: 'me', at: 1 }] }).box, 'way')
    const said = order('o1', 'fry', 1, 'confirmed'); said.lines[0]!.pieces = ['x']; none(open({ row: [row('pan', { n: 4 }), row('fry', { n: 2 })], order: [said] }).box, 'pieces')
  })
  it('when only one of them has a number on each piece, or they are one already', () => {
    const { box } = open({ row: [row('pan', {}, { lots: { ...lots, pieces: true } }), row('fry', { n: 2 })] }); none(box, 'numbers'); expect(putTogether(box, 'pan', 'pan', WORDS)).toBe('gone')
  })
})
describe('what comes along', () => {
  it('codes and pictures it has not, a field it says nothing in, and never how many there are', () => {
    const { box, r } = PAIR(); expect(fillsOf(table, r('pan'), r('fry'))).toEqual({ code: '111, 222', pic: ['a.png', 'b.png'], about: 'Good and flat', on: true })
    expect(overOf(box, table, r('pan'), r('fry'))).toEqual({ n: 5, papers: 0, kept: 0, codes: ['222'], pictures: 1, fields: ['About', 'Online'] })
    putTogether(box, 'pan', 'fry', WORDS); expect(r('pan').values).toMatchObject({ code: '111, 222', price: 20 }); expect(joinedInto(box, 'pan').map((one) => one.id)).toEqual(['fry'])
  })
  it('a draft names the one that stays; what was agreed keeps what it says, and still leaves and comes back', () => {
    const buy = { id: 'b1', number: 'P1', who: 'Mill', state: 'draft', day: '2027-03-01', currency: 'EUR', lines: [{ id: 'l', stock: 'fry', words: 'fry', count: 2 }], by: 'me', at: 2 } as Buy
    const { box, level, r } = open({ row: [row('pan', { n: 4, cost: 5 }), row('fry', { n: 3, cost: 5 }), row('lid', {}, { goes: ['fry'] })], order: [order('d', 'fry', 1), order('o', 'fry', 2, 'confirmed')], buy: [buy] })
    putTogether(box, 'pan', 'fry', WORDS); expect(box.one('order', 'd')!.lines[0]).toMatchObject({ stock: 'pan', words: 'fry' }); expect(box.one('order', 'o')!.lines[0]!.stock).toBe('fry'); expect(box.one('buy', 'b1')!.lines[0]!.stock).toBe('pan'); expect(r('lid').goes).toEqual(['pan'])
    expect(takeApart(box, 'fry', WORDS)).toBeUndefined(); expect(box.one('order', 'd')!.lines[0]!.stock).toBe('fry'); expect(box.one('buy', 'b1')!.lines[0]!.stock).toBe('fry'); expect(r('lid').goes).toEqual(['fry'])
    putTogether(box, 'pan', 'fry', WORDS); leave(box, box.one('order', 'o')!); expect(level('pan')).toBe(5); putBack(box, box.one('order', 'o')!, [{ line: 'l1', count: 1 }]); expect(level('pan')).toBe(6); expect(level('fry')).toBe(0)
  })
  it('what was sold before comes back to the one that stays, at what it cost', () => {
    const { box, level, value } = PAIR(), o = order('o', 'fry', 1, 'confirmed'); o.state = 'over'; o.steps.push({ to: 'over', by: 'me', at: NOW } as never); box.put('order', o); leave(box, o); const before = value()!; expect(level('fry')).toBe(4)
    putTogether(box, 'pan', 'fry', WORDS); vi.advanceTimersByTime(60_000); putBack(box, o, [{ line: 'l1', count: 1 }]); expect(level('fry')).toBe(0); expect(level('pan')).toBe(8); expect(value()).toBe(before + 1333)
    expect(earnedOf(box).losses).toEqual([])
  })
})
describe('two again', () => {
  it('everything lies where it lay, at what it cost, and what was changed since stays changed', () => {
    const { box, level, value, r } = PAIR(), before = value(); putTogether(box, 'pan', 'fry', WORDS); vi.advanceTimersByTime(60_000)
    box.patch('row', 'pan', { values: { ...r('pan').values, about: 'Mine' } }); expect(mayPart(box, r('fry'))).toBeUndefined(); expect(takeApart(box, 'fry', WORDS)).toBeUndefined()
    expect([level('pan'), level('fry'), value()]).toEqual([3, 5, before]); expect(r('pan').values).toMatchObject({ code: '111', pic: 'a.png', about: 'Mine' }); expect('on' in r('pan').values).toBe(false)
    expect(lotsOf(box, table, r('fry'))!.cells.filter((one) => one.left).map((one) => [one.batch.id, one.place, one.left]).sort()).toEqual([['f1', '', 2], ['f1', 'shop', 1], ['f2', '', 2]])
    // And one once more: nothing is counted twice.
    putTogether(box, 'pan', 'fry', WORDS); expect([level('pan'), level('fry'), value()]).toEqual([8, 0, before]); takeApart(box, 'fry', WORDS); expect([level('pan'), level('fry'), value()]).toEqual([3, 5, before])
  })
  it('not any more once something was sold, ordered, counted, or a third came into it', () => {
    const sold = PAIR(); putTogether(sold.box, 'pan', 'fry', WORDS); vi.advanceTimersByTime(60_000); goOut(sold.box, 'pan', 1); expect(takeApart(sold.box, 'fry', WORDS)).toBe('moved'); expect(sold.level('pan')).toBe(7)
    const paper = PAIR(); putTogether(paper.box, 'pan', 'fry', WORDS); vi.advanceTimersByTime(60_000); paper.box.put('order', { ...order('n', 'pan', 1), at: Date.now() }); expect(mayPart(paper.box, paper.r('fry'))).toBe('paper')
    const third = open({ row: [row('pan', { n: 1 }), row('fry', {}), row('wok', {})] }); putTogether(third.box, 'pan', 'fry', WORDS); vi.advanceTimersByTime(60_000); putTogether(third.box, 'pan', 'wok', WORDS); expect(mayPart(third.box, third.r('fry'))).toBe('later'); expect(mayPart(third.box, third.r('wok'))).toBeUndefined()
  })
})
describe('its address, and those that look alike', () => {
  it('leads on, also over two steps, in the desk and in the shop', () => {
    const { box } = open({ row: [row('pan', { on: true, pic: 'a.png' }), row('fry', {}), row('wok', {})] }); putTogether(box, 'fry', 'wok', WORDS); putTogether(box, 'pan', 'fry', WORDS)
    expect(homeOf(box, 'wok')).toBe('pan'); expect(homeOf(box, 'pan')).toBe('pan'); expect(goodsIn(box).led.get('wok')).toBe('pan'); expect(goodsIn(box).of.has('wok')).toBe(false)
  })
  it('says which two look like one, never two colours, and never again once somebody said no', () => {
    const { box } = open({ row: [row('a', { name: 'Copper frying pan 28 cm, red' }), row('b', { name: 'copper frying pan 28 cm  Red' }), row('c', { name: 'Copper frying pan 28 cm, blue' }), row('d', { name: 'Oak stool', code: '9' }), row('e', { name: 'Stool of oak', code: '9' })] })
    expect(twinsIn(box).map((one) => [one.a, one.z, one.why]).sort()).toEqual([['a', 'b', 'name'], ['d', 'e', 'code']])
    expect(likeThis(shelfIn(box), { name: 'Copper frying pan 28cm red' })).toBeDefined(); expect(likeThis(shelfIn(box), { name: 'Copper frying pan 28 cm, green' })).toBeUndefined(); expect(likeThis(shelfIn(box), { name: 'Garden hose' })).toBeUndefined()
    sayUnlike(box, 'b', 'a'); sayUnlike(box, 'd', 'e'); expect(twinsIn(box)).toEqual([])
  })
})

it('moves product photos and competitor prices and restores both on separation', () => {
  const { box } = PAIR()
  for (const [id, shows] of [['a', ['fry']], ['b', ['pan', 'fry']]] as const) box.put('file', { id, shows: [...shows], name: id, type: 'image/png', size: 1, folder: null, by: box.me, at: 1 })
  box.put('rival', { id: 'r', row: 'fry', shop: 'Other', by: box.me, at: 1, seen: [] })
  expect(putTogether(box, 'pan', 'fry', WORDS)).toBeUndefined()
  expect(box.all('file').map(file => file.shows)).toEqual([['pan'], ['pan']])
  expect(box.one('rival', 'r')!.row).toBe('pan')
  expect(takeApart(box, 'fry', WORDS)).toBeUndefined()
  expect(box.all('file').map(file => file.shows)).toEqual([['fry'], ['pan', 'fry']])
  expect(box.one('rival', 'r')!.row).toBe('fry')
})
