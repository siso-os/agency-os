// Goods by batch, where such a thing goes wrong: which batch goes next, a cent that gets lost on the way, a sale changed after its batch is empty,
// two people at the last one, a recall with orders waiting, and thousands of moves in any order after which it all still adds up.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Batch, Person, Row, Table, Trip } from '../workspace/src/base/model.ts'
import { weigh } from '../workspace/src/hands/may.ts'
import { judge } from '../workspace/src/server/sight.ts'
import { byBatch, costAfterAll, countBatch, freeBatch, goBack, goOut, holds, keepFor, keptFor, moveTo, nameThem, numberThem, onlyCount, reached, release, soonOver, stopBatch, takeIn, turnBack, wentFor, whereabouts } from '../workspace/src/stock/goods.ts'
import { nextFirst, pick, runsOut, shelfOf, toReturn, wasted, worth, type Goods } from '../workspace/src/stock/lots.ts'
import { monthsOn, readCodes, unnamed, whereAll } from '../workspace/src/stock/pieces.ts'
import { itemOf } from '../workspace/src/stock/shelf.ts'
import { flowsOf, levelOf, lotsOf, standOf, tripsOf } from '../workspace/src/stock/stock.ts'

const DAY = 86_400_000, TODAY = '2027-03-03'
beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: new Date('2027-03-03T10:00:00') }) })

// The rules alone, on lists.
const batch = (id: string, more: Partial<Batch> = {}): Batch => ({ id, row: 'r', code: id, came: '2027-01-01', cents: 100, by: 'me', at: 1, ...more })
let turn = 0
const trip = (batch: string, what: Trip['do'], n: number, more: Partial<Trip> = {}): Trip => ({ id: `t${++turn}`, row: 'r', batch, do: what, n, on: TODAY, at: turn, by: 'me', ...more })
const goods = (batches: Batch[], trips: Trip[], more: Partial<Goods> = {}): Goods => ({ rule: 'soon', batches, trips, today: TODAY, ...more })
const parts = (some: ReturnType<typeof pick>) => some?.map((one) => [one.batch.id, one.place, one.n]) ?? null
const A = batch('A', { until: '2027-04-01' }), B = batch('B', { until: '2027-03-20', came: '2027-01-05' }), C = batch('C', { came: '2026-12-01' })
const three = () => goods([A, B, C], [trip('A', 'in', 5), trip('B', 'in', 5), trip('C', 'in', 5)])

describe('which one goes next', () => {
  it('is the one whose day comes first', () => { expect(parts(pick(shelfOf(three()), 'soon', { n: 1 }))).toEqual([['B', '', 1]]) })
  it('is the one that came first, where that is the rule', () => { expect(parts(pick(shelfOf(three()), 'first', { n: 1 }))).toEqual([['C', '', 1]]) })
  it('leaves what keeps for last', () => { expect([C, A, B].sort(nextFirst('soon')).map((one) => one.id)).toEqual(['B', 'A', 'C']) })
  it('takes from the next one when the first is not enough', () => { expect(parts(pick(shelfOf(three()), 'soon', { n: 12 }))).toEqual([['B', '', 5], ['A', '', 5], ['C', '', 2]]) })
  it('gives nothing at all when there are not enough', () => { expect(pick(shelfOf(three()), 'soon', { n: 15.001 })).toBeNull(); expect(pick(shelfOf(three()), 'soon', { n: 15 })).toHaveLength(3) })
  it('gives nothing for none, less than none and no number', () => { for (const n of [0, -1, NaN]) expect(pick(shelfOf(three()), 'soon', { n })).toBeNull() })
  it('is the one somebody chose', () => { expect(parts(pick(shelfOf(three()), 'soon', { n: 2, batch: 'C' }))).toEqual([['C', '', 2]]); expect(pick(shelfOf(three()), 'soon', { n: 6, batch: 'C' })).toBeNull() })
  it('passes over one that is held back, and one that is past its day', () => {
    const some = three(); some.trips.push(trip('B', 'stop', 0)); expect(parts(pick(shelfOf(some), 'soon', { n: 1 }))).toEqual([['A', '', 1]])
    expect(parts(pick(shelfOf({ ...three(), today: '2027-03-21' }), 'soon', { n: 1 }))).toEqual([['A', '', 1]])
  })
  it('sells a batch on its last day still', () => { expect(parts(pick(shelfOf({ ...three(), today: '2027-03-20' }), 'soon', { n: 1 }))).toEqual([['B', '', 1]]) })
  it('throws away what may not be sold, and what may be only after the rest', () => {
    const some = three(); some.trips.push(trip('B', 'stop', 0)); const shelf = shelfOf(some)
    expect(parts(pick(shelf, 'soon', { n: 3, batch: 'B', any: true }))).toEqual([['B', '', 3]]); expect(pick(shelf, 'soon', { n: 3, batch: 'B' })).toBeNull()
    expect(parts(pick(shelf, 'soon', { n: 11, any: true }))).toEqual([['A', '', 5], ['C', '', 5], ['B', '', 1]])
  })
  it('takes first what was kept for the order, and never what is kept for another', () => {
    const some = goods([A, B], [trip('A', 'in', 5), trip('B', 'in', 5), trip('A', 'keep', 2, { order: 'o1' }), trip('B', 'keep', 4, { order: 'o2' })]), shelf = shelfOf(some)
    expect(parts(pick(shelf, 'soon', { n: 3, order: 'o1' }))).toEqual([['B', '', 1], ['A', '', 2]]); expect(shelf.free).toBe(4)
    expect(pick(shelf, 'soon', { n: 5 })).toBeNull(); expect(pick(shelf, 'soon', { n: 6, order: 'o1' })).toHaveLength(2); expect(pick(shelf, 'soon', { n: 7, order: 'o1' })).toBeNull()
  })
  it('picks in one place when the place is said', () => {
    const shelf = shelfOf(goods([A], [trip('A', 'in', 5), trip('A', 'move', 2, { to: 'Van' })])); expect(parts(pick(shelf, 'soon', { n: 2, place: 'Van' }))).toEqual([['A', 'Van', 2]]); expect(pick(shelf, 'soon', { n: 3, place: 'Van' })).toBeNull()
    expect(parts(pick(shelf, 'soon', { n: 5 }))).toEqual([['A', '', 3], ['A', 'Van', 2]])
  })
})
describe('what it cost', () => {
  it('is what its own batch cost', () => {
    const shelf = shelfOf(goods([batch('A', { cents: 320 }), batch('B', { cents: 415 })], [trip('A', 'in', 3), trip('B', 'in', 3), trip('A', 'out', 3), trip('B', 'out', 1)]))
    expect(shelf.went.filter((one) => one.n < 0).map((one) => one.cents)).toEqual([960, 415]); expect(shelf.value).toBe(830)
  })
  it('loses no cent over a hundred small parts', () => {
    const trips = [trip('A', 'in', 10), ...Array.from({ length: 100 }, () => trip('A', 'out', 0.1))], shelf = shelfOf(goods([batch('A', { cents: 333 })], trips))
    expect(shelf.level).toBe(0); expect(shelf.value).toBe(0); expect(shelf.went.filter((one) => one.n < 0).reduce((n, one) => n + one.cents, 0)).toBe(3330)
  })
  it('gives back exactly what it took', () => {
    const came = trip('A', 'in', 1), out = trip('A', 'out', 0.333), first = [came, out, trip('A', 'out', 0.333)], shelf = shelfOf(goods([batch('A', { cents: 1001 })], first)), took = shelf.went.find((one) => one.id === out.id)!.cents
    const after = shelfOf(goods([batch('A', { cents: 1001 })], [...first, trip('A', 'in', 0.333, { undoes: out.id })])); expect(after.went.at(-1)!.cents).toBe(-took); expect(after.value).toBe(shelf.value + took)
  })
  it('gives back a part, and then the rest, and it is the whole', () => {
    const came = trip('A', 'in', 1), out = trip('A', 'out', 1), all = [came, out, trip('A', 'in', 0.3, { undoes: out.id }), trip('A', 'in', 0.7, { undoes: out.id })], shelf = shelfOf(goods([batch('A', { cents: 99 })], all))
    expect(shelf.value).toBe(99); expect(shelf.lots[0]!.spent).toBe(0)
  })
  it('is corrected by an entry of its own, for what is left and for what went', () => {
    const shelf = shelfOf(goods([batch('A', { cents: 100 })], [trip('A', 'in', 10), trip('A', 'out', 4), trip('A', 'cost', 0, { cents: 120 })])); expect(shelf.lots[0]).toMatchObject({ value: 720, spent: 480, cents: 120 })
    expect(shelf.went.find((one) => one.n < 0)!.cents).toBe(400)
  })
  it('is all given back after a correction too', () => {
    const came = trip('A', 'in', 10), out = trip('A', 'out', 4), shelf = shelfOf(goods([batch('A', { cents: 100 })], [came, out, trip('A', 'cost', 0, { cents: 133 }), trip('A', 'in', 4, { undoes: out.id })])); expect(shelf.lots[0]).toMatchObject({ value: 1330, spent: 0 })
  })
  it('is nothing for a gift, and not known where nobody said', () => {
    expect(shelfOf(goods([batch('A', { cents: 0 })], [trip('A', 'in', 5)])).lots[0]).toMatchObject({ value: 0, cents: 0 })
    const none = shelfOf(goods([batch('A', { cents: undefined })], [trip('A', 'in', 5), trip('A', 'out', 1)])); expect(none.lots[0]!.cents).toBeUndefined(); expect(none.value).toBe(0)
  })
  it('rounds a weight to the whole cent', () => { expect(worth(1.005, 100)).toBe(101); expect(worth(0.333, 1000)).toBe(333); expect(worth(2.5, 1)).toBe(3) })
})
describe('what is left', () => {
  it('is the same batch in two places', () => {
    const shelf = shelfOf(goods([A], [trip('A', 'in', 5), trip('A', 'move', 2, { to: 'Van' })])); expect(shelf.lots).toHaveLength(1); expect(shelf.lots[0]!.cells.map((one) => [one.place, one.left])).toEqual([['', 3], ['Van', 2]]); expect(shelf.value).toBe(500)
  })
  it('is still there when it is kept for an order, and not free', () => { expect(shelfOf(goods([A], [trip('A', 'in', 5), trip('A', 'keep', 2, { order: 'o' })]))).toMatchObject({ level: 5, kept: 2, free: 3 }) })
  it('is still there when it is held back, and not free, until it is let go', () => {
    const trips = [trip('A', 'in', 5), trip('A', 'stop', 0, { why: 'recalled' })]; expect(shelfOf(goods([A], trips))).toMatchObject({ level: 5, free: 0, lots: [{ stopped: { why: 'recalled' } }] }); expect(shelfOf(goods([A], [...trips, trip('A', 'go', 0)])).free).toBe(5)
  })
  it('never keeps more than there is', () => { expect(shelfOf(goods([A], [trip('A', 'in', 5), trip('A', 'keep', 4, { order: 'o' }), trip('A', 'out', 3)]))).toMatchObject({ level: 2, kept: 2, free: 0 }) })
  it('is never below none when two take the last one at the same moment', () => {
    const shelf = shelfOf(goods([A], [trip('A', 'in', 1), trip('A', 'out', 1), trip('A', 'out', 1)])); expect(shelf.lots[0]!.left).toBe(0); expect(shelf).toMatchObject({ level: -1, short: 1, value: 0 })
  })
  it('finds the one that was short in the next delivery', () => { expect(shelfOf(goods([A, B], [trip('A', 'in', 1), trip('A', 'out', 2), trip('B', 'in', 5)]))).toMatchObject({ level: 4, short: 0 }) })
  it('does not care in which order the entries arrive', () => { const some = three(); some.trips.push(trip('B', 'out', 4), trip('A', 'cost', 0, { cents: 7 })); expect(shelfOf({ ...some, trips: [...some.trips].reverse() }).value).toBe(shelfOf(some).value) })
  it('leaves out an entry whose batch nobody knows', () => { expect(shelfOf(goods([A], [trip('A', 'in', 5), trip('Z', 'in', 9)])).level).toBe(5) })
  it('knows a thousandth from nothing', () => { expect(shelfOf(goods([A], [trip('A', 'in', 0.3), trip('A', 'out', 0.1), trip('A', 'out', 0.2)])).level).toBe(0) })
})
describe('what is only read off a row', () => {
  const two = (loose: Goods['loose']) => shelfOf(goods([batch('A', { came: '2027-01-01' }), batch('B', { came: '2027-02-20' })], [trip('A', 'in', 5), trip('B', 'in', 5)], { rule: 'first', loose }))
  it('leaves the batches in their turn', () => { expect(two([{ id: 's', n: -7, seen: TODAY }]).lots.map((one) => one.left)).toEqual([0, 3]) })
  it('leaves a batch that was there on its day before one that came later', () => { const shelf = shelfOf(goods([batch('A', { until: '2027-12-01' }), batch('B', { came: '2027-03-01', until: '2027-04-01' })], [trip('A', 'in', 5), trip('B', 'in', 5)], { loose: [{ id: 's', n: -2, seen: '2027-02-01' }] })); expect(shelf.lots.map((one) => [one.batch.id, one.left])).toEqual([['B', 5], ['A', 3]]) })
  it('leaves the batch somebody named', () => { expect(two([{ id: 's', n: -2, seen: TODAY, batch: 'B' }]).lots.map((one) => one.left)).toEqual([5, 3]) })
  it('says what is short, and never goes below none', () => { expect(two([{ id: 's', n: -12, seen: TODAY }])).toMatchObject({ level: -2, short: 2, lots: [{ left: 0 }, { left: 0 }] }) })
  it('puts what was found with the newest', () => { expect(two([{ id: 's', n: 2, seen: TODAY }]).lots.map((one) => one.left)).toEqual([5, 7]) })
  it('goes back where it was taken when the row says less than was written down', () => {
    const shelf = shelfOf(goods([batch('A'), batch('B')], [trip('A', 'in', 5), trip('B', 'in', 5), trip('A', 'out', 4, { order: 's', read: true })], { loose: [{ id: 's', n: 3, seen: TODAY }] })); expect(shelf.lots.map((one) => one.left)).toEqual([4, 5]); expect(shelf.value).toBe(900)
  })
})
describe('its last day', () => {
  it('is spoken of two weeks before, and once it is past', () => { const shelf = shelfOf(goods([batch('A', { until: '2027-03-17' }), batch('B', { until: '2027-03-18' }), batch('C', { until: '2027-03-02' })], [trip('A', 'in', 1), trip('B', 'in', 1), trip('C', 'in', 1)])); expect(runsOut(shelf, TODAY).map((one) => one.batch.id)).toEqual(['C', 'A']) })
  it('is not spoken of when nothing is left', () => { expect(runsOut(shelfOf(goods([B], [trip('B', 'in', 1), trip('B', 'out', 1)])), '2027-03-19')).toEqual([]) })
  it('says how many nobody will have used by then', () => {
    const all = goods([batch('A', { until: '2027-03-07' }), batch('B', { until: '2027-03-12' })], [trip('A', 'in', 20), trip('B', 'in', 5)]), shelf = shelfOf(all); expect(wasted(shelf, TODAY, 2)).toBe(10); expect(wasted(shelf, TODAY, 100)).toBe(0); expect(wasted(shelf, TODAY)).toBe(0); expect(wasted(shelfOf({ ...all, today: '2027-03-08' }), '2027-03-08')).toBe(20)
  })
})
describe('single pieces', () => {
  it('counts months to the last day of a short one', () => { expect(monthsOn('2027-01-31', 1)).toBe('2027-02-28'); expect(monthsOn('2027-03-03', 24)).toBe('2029-03-03'); expect(monthsOn('2028-02-29', 12)).toBe('2029-02-28'); expect(monthsOn('2027-11-30', 3)).toBe('2028-02-29') })
  it('reads numbers as somebody types them', () => { expect(readCodes('A1, a1\nB2;C3')).toEqual(['a1', 'B2', 'C3']); expect(readCodes('SN098..SN101')).toEqual(['SN098', 'SN099', 'SN100', 'SN101']); expect(readCodes('AB-12')).toEqual(['AB-12']); expect(readCodes('9..2')).toEqual(['9..2']) })
  const piece = { id: 'p', row: 'r', batch: 'A', code: 'P1', by: 'me', at: 1 }
  it('are followed through all of it', () => {
    const trips = [trip('A', 'in', 1, { pieces: ['p'] }), trip('A', 'move', 1, { pieces: ['p'], to: 'Van' }), trip('A', 'out', 1, { pieces: ['p'], order: 'o', who: 'Mai' })], out = trips[2]!, at = (n: number) => whereAll([piece], trips.slice(0, n), 12)[0]!
    expect(at(1)).toMatchObject({ here: true, place: '' }); expect(at(2)).toMatchObject({ here: true, place: 'Van' }); expect(at(3)).toMatchObject({ here: false, order: 'o', who: 'Mai', on: TODAY, until: '2028-03-03' })
    trips.push(trip('A', 'in', 1, { pieces: ['p'], undoes: out.id })); expect(at(4)).toEqual({ piece, here: true, place: '' })
  })
  it('that went out broken have no warranty', () => { expect(whereAll([piece], [trip('A', 'in', 1, { pieces: ['p'] }), trip('A', 'out', 1, { pieces: ['p'], why: 'broken' })], 12)[0]!.until).toBeUndefined() })
  it('say when nobody said which one it was', () => { const out = trip('A', 'out', 3, { pieces: ['p'] }); expect(unnamed([out])).toEqual([{ trip: out, n: 2 }]); expect(unnamed([out, trip('A', 'name', 0, { undoes: out.id, pieces: ['x', 'y'] })])).toEqual([]) })
})
it('gives back an order the last first, once', () => {
  const one = trip('A', 'out', 2, { order: 'o' }), two = trip('A', 'out', 3, { order: 'o' }), all = [one, two, trip('A', 'out', 9, { order: 'x' })]
  expect(toReturn(all, 'o', 4).map((some) => [some.trip.id, some.n])).toEqual([[two.id, 3], [one.id, 1]]); expect(toReturn([...all, trip('A', 'in', 5, { undoes: two.id }), trip('A', 'in', 2, { undoes: one.id })], 'o')).toEqual([])
})

// The same in a workspace, with a table that takes from it.
const table = (id: string, name: string, fields: unknown[], more: Partial<Table> = {}): Table => ({ id, name, one: name, icon: 'Table2', order: 1, by: 'me', at: 0, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, ...fields] as Table['fields'], ...more })
const THINGS = table('things', 'Things', [{ id: 'here', name: 'In stock', type: 'number' }, { id: 'cost', name: 'Cost', type: 'money', currency: 'EUR' }, { id: 'until', name: 'Use by', type: 'date' }], { stock: { field: 'here', until: 'until', cost: 'cost', moves: [{ id: 'm', table: 'sales', link: 'thing', count: 'count', day: 'day', when: { field: 'state', any: ['sent'] } }] } })
const SALES = table('sales', 'Sales', [{ id: 'thing', name: 'Thing', type: 'link', to: 'things' }, { id: 'count', name: 'Count', type: 'number' }, { id: 'day', name: 'Day', type: 'date' }, { id: 'state', name: 'State', type: 'choice', options: [{ id: 'new', label: 'New', tone: 'info' }, { id: 'sent', label: 'Sent', tone: 'ok' }, { id: 'off', label: 'Cancelled', tone: 'crit' }] }])
const row = (id: string, of: string, values: Row['values'], more: Partial<Row> = {}): Row => ({ id, table: of, order: 1, values: { name: id, ...values }, by: 'me', at: Date.now(), made: Date.now(), ...more })
const open = (values: Row['values'] = {}) => { const box = new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'EUR' }), table: [THINGS, SALES], row: [row('Oil', 'things', values, { made: Date.now() - 30 * DAY })] }); return box }
const oil = (box: Box) => box.one('row', 'Oil')!, shelf = (box: Box) => lotsOf(box, THINGS, oil(box))!, left = (box: Box) => levelOf(box, THINGS, oil(box))
const type = (box: Box, here: unknown) => box.patch('row', 'Oil', { values: { ...oil(box).values, here } })
const sell = (box: Box, id: string, count: number, state = 'sent') => box.put('row', row(id, 'sales', { thing: ['Oil'], count, state }))
const by = (box: Box) => Object.fromEntries(shelf(box).lots.filter((one) => one.left).map((one) => [one.batch.code || 'first', one.left]))
const kept = (n = 10, more: Parameters<typeof byBatch>[2] = {}) => { const box = open({ cost: 3.2 }); type(box, n); vi.advanceTimersByTime(60_000); byBatch(box, 'Oil', more); vi.advanceTimersByTime(60_000); return box }
const id = (box: Box, code: string) => box.all('batch').find((one) => one.code === code)!.id

describe('switched over', () => {
  it('has a first batch with what was there, at what it cost', () => { const box = open({ cost: 3.2, until: '2027-05-01' }); type(box, 10); sell(box, 's', 4); byBatch(box, 'Oil'); expect(left(box)).toBe(6); expect(shelf(box).lots).toMatchObject([{ left: 6, cents: 320, value: 1920, batch: { first: true, until: '2027-05-01' } }]) })
  it('is right again when an earlier sale of that day is changed or taken away', () => {
    const box = open(); type(box, 10); vi.advanceTimersByTime(1000); sell(box, 's', 4); byBatch(box, 'Oil'); box.patch('row', 's', { values: { ...box.one('row', 's')!.values, count: 6 } }); expect(left(box)).toBe(4); box.drop('row', 's'); expect(left(box)).toBe(10)
  })
  it('begins with none where nobody counted, and where there were less than none', () => { const box = open(); byBatch(box, 'Oil'); expect(left(box)).toBe(0); const other = open(); type(other, 1); sell(other, 's', 3); byBatch(other, 'Oil'); expect(left(other)).toBe(0) })
  it('goes back to a plain number, as many as there are', () => { const box = kept(); goOut(box, 'Oil', 3); sell(box, 's', 2); onlyCount(box, 'Oil'); expect(left(box)).toBe(5); sell(box, 's2', 1); expect(left(box)).toBe(4); vi.advanceTimersByTime(1000); byBatch(box, 'Oil'); expect(left(box)).toBe(4); expect(shelf(box).lots).toHaveLength(1) })
  it('changes nothing for a thing that is only counted', () => { const box = open(); type(box, 10); sell(box, 's', 4); expect(lotsOf(box, THINGS, oil(box))).toBeUndefined(); expect(left(box)).toBe(6); expect(box.all('batch')).toEqual([]) })
})
describe('deliveries and sales', () => {
  it('take in a batch, and more of the same', () => { const box = kept(); takeIn(box, 'Oil', { n: 5, code: 'L1', cents: 350, until: '2027-06-01' }); takeIn(box, 'Oil', { n: 5, code: 'l1', cents: 350, until: '2027-06-01' }); expect(by(box)).toEqual({ first: 10, L1: 10 }); takeIn(box, 'Oil', { n: 1, code: 'L1', cents: 360, until: '2027-06-01' }); expect(shelf(box).lots).toHaveLength(3); expect(shelf(box).value).toBe(3200 + 3500 + 360) })
  it('refuse a delivery that is none, or costs half a cent', () => { const box = kept(); for (const bad of [{ n: 0 }, { n: -2 }, { n: NaN }, { n: 1, cents: 1.5 }, { n: 1, cents: -1 }]) expect(takeIn(box, 'Oil', bad)).toEqual({ ok: false, why: 'none' }); expect(left(box)).toBe(10) })
  it('leave what was ordered and did not come on its way', () => { const box = kept(); box.patch('row', 'Oil', { coming: { n: 8, at: 1, by: 'me' } }); takeIn(box, 'Oil', { n: 5, rest: true }); expect(oil(box).coming?.n).toBe(3); takeIn(box, 'Oil', { n: 3, rest: true }); expect(oil(box).coming).toBeUndefined() })
  it('go out for an order, and say what it cost', () => { const box = kept(2); takeIn(box, 'Oil', { n: 5, code: 'L1', cents: 350 }); expect(goOut(box, 'Oil', 3, { order: 'o' })).toMatchObject({ ok: true, cents: 640 + 350, parts: [{ n: 2 }, { n: 1 }] }); expect(left(box)).toBe(4) })
  it('go out all or not at all', () => { const box = kept(2); expect(goOut(box, 'Oil', 3, { order: 'o' })).toEqual({ ok: false, why: 'few', free: 2 }); expect(tripsOf(box, oil(box))).toHaveLength(1) })
  it('come back once, for the very same money', () => { const box = kept(3); const went = goOut(box, 'Oil', 2.5, { order: 'o' }); expect(goBack(box, 'o')).toEqual({ n: 2.5, cents: went.ok ? went.cents : NaN }); expect(goBack(box, 'o')).toEqual({ n: 0, cents: 0 }); expect(shelf(box).value).toBe(960) })
  it('come back in part', () => { const box = kept(5); goOut(box, 'Oil', 4, { order: 'o' }); expect(goBack(box, 'o', { n: 1 }).n).toBe(1); expect(goBack(box, 'o', { row: 'Oil' }).n).toBe(3); expect(left(box)).toBe(5) })
  it('are not taken off twice when the order stands in a table that takes from it', () => { const box = kept(); sell(box, 'o', 4, 'new'); goOut(box, 'Oil', 4, { order: 'o' }); expect(left(box)).toBe(6); expect(standOf(box, THINGS, oil(box)).held).toBe(0); box.patch('row', 'o', { values: { ...box.one('row', 'o')!.values, state: 'sent' } }); expect(left(box)).toBe(6); goBack(box, 'o'); expect(left(box)).toBe(10) })
  it('work the same for a thing that is only counted', () => {
    const box = open({ cost: 2 }); type(box, 10); vi.advanceTimersByTime(1000); sell(box, 'o', 4, 'new'); expect(goOut(box, 'Oil', 4, { order: 'o' })).toMatchObject({ ok: true, cents: 800 }); expect(left(box)).toBe(6)
    box.patch('row', 'o', { values: { ...box.one('row', 'o')!.values, state: 'sent' } }); expect(left(box)).toBe(6); expect(goOut(box, 'Oil', 7, { order: 'x' })).toEqual({ ok: false, why: 'few', free: 6 }); expect(goBack(box, 'o')).toEqual({ n: 4, cents: 800 }); expect(left(box)).toBe(10)
  })
  it('come back to a thing that has been switched over since', () => { const box = open(); type(box, 10); vi.advanceTimersByTime(1000); goOut(box, 'Oil', 4, { order: 'o' }); byBatch(box, 'Oil'); vi.advanceTimersByTime(1000); expect(goBack(box, 'o').n).toBe(4); expect(left(box)).toBe(10) })
  it('keep the batch a sale left when a sooner one comes in later', () => {
    const box = open({ until: '2027-12-01' }); type(box, 10); byBatch(box, 'Oil'); sell(box, 's', 4); expect(by(box)).toEqual({ first: 6 }); vi.advanceTimersByTime(DAY); takeIn(box, 'Oil', { n: 5, code: 'L1', until: '2027-04-01' }); expect(by(box)).toEqual({ first: 6, L1: 5 }); sell(box, 's2', 1); expect(by(box)).toEqual({ first: 6, L1: 4 })
  })
  it('follow a sale that is changed after it was written down', () => {
    const box = kept(); sell(box, 's', 4); takeIn(box, 'Oil', { n: 5, code: 'L1' }); expect(tripsOf(box, oil(box)).some((one) => one.read && one.order === 's')).toBe(true); box.patch('row', 's', { values: { ...box.one('row', 's')!.values, count: 1 } }); expect(left(box)).toBe(14); box.patch('row', 's', { values: { ...box.one('row', 's')!.values, state: 'off' } }); expect(left(box)).toBe(15); goOut(box, 'Oil', 1); expect(left(box)).toBe(14)
  })
  it('turn one entry back, once', () => { const box = kept(); goOut(box, 'Oil', 3, { why: 'broken', any: true }); const out = tripsOf(box, oil(box)).find((one) => one.do === 'out')!; expect(turnBack(box, out.id)).toBe(true); expect(turnBack(box, out.id)).toBe(false); expect(left(box)).toBe(10); expect(box.one('trip', out.id)).toEqual(out) })
})
describe('kept for an order', () => {
  it('is here, and nobody else gets it', () => { const box = kept(); expect(keepFor(box, 'Oil', 7, 'o').ok).toBe(true); expect(left(box)).toBe(10); expect(standOf(box, THINGS, oil(box)).held).toBe(7); expect(goOut(box, 'Oil', 4, { order: 'x' })).toEqual({ ok: false, why: 'few', free: 3 }); expect(goOut(box, 'Oil', 7, { order: 'o' }).ok).toBe(true); expect(keptFor(box, 'Oil', 'o')).toBe(0) })
  it('asked again is the number, not more', () => { const box = kept(); keepFor(box, 'Oil', 3, 'o'); keepFor(box, 'Oil', 5, 'o'); expect(keptFor(box, 'Oil', 'o')).toBe(5); keepFor(box, 'Oil', 2, 'o'); expect(keptFor(box, 'Oil', 'o')).toBe(2); release(box, 'Oil', 'o'); expect(shelf(box).free).toBe(10) })
  it('is not counted twice when the order stands in the table', () => { const box = kept(); sell(box, 'o', 4, 'new'); keepFor(box, 'Oil', 3, 'o'); expect(standOf(box, THINGS, oil(box)).held).toBe(4) })
  it('works for a thing that is only counted', () => { const box = open(); type(box, 5); expect(keepFor(box, 'Oil', 3, 'o').ok).toBe(true); expect(standOf(box, THINGS, oil(box))).toMatchObject({ level: 5, held: 3 }); expect(keepFor(box, 'Oil', 3, 'x')).toEqual({ ok: false, why: 'few', free: 2 }); expect(goOut(box, 'Oil', 3, { order: 'o' }).ok).toBe(true); expect(standOf(box, THINGS, oil(box))).toMatchObject({ level: 2, held: 0 }) })
  it('is let go when others went in its place', () => { const box = kept(5); takeIn(box, 'Oil', { n: 5, code: 'L1' }); keepFor(box, 'Oil', 2, 'o'); goOut(box, 'Oil', 2, { order: 'o', batch: id(box, 'L1') }); expect(keptFor(box, 'Oil', 'o')).toBe(0); expect(shelf(box).free).toBe(8) })
})
describe('places, recalls and counts', () => {
  it('move part of a batch, and not what is kept', () => { const box = kept(); const one = shelf(box).lots[0]!.batch.id; keepFor(box, 'Oil', 4, 'o'); expect(moveTo(box, 'Oil', one, 7, '', 'Van')).toEqual({ ok: false, why: 'few', free: 6 }); expect(moveTo(box, 'Oil', one, 6, '', 'Van').ok).toBe(true); expect(moveTo(box, 'Oil', one, 1, 'Van', 'Van').ok).toBe(false); expect(shelf(box).lots[0]!.cells.map((cell) => cell.left)).toEqual([4, 6]) })
  it('hold a batch back from sale, and say who has some of it', () => {
    const box = kept(5); const one = shelf(box).lots[0]!.batch.id; goOut(box, 'Oil', 2, { order: 'o', who: 'Mai' }); goOut(box, 'Oil', 1, { order: 'x' }); goBack(box, 'x'); stopBatch(box, 'Oil', one, 'recalled'); expect(goOut(box, 'Oil', 1)).toMatchObject({ ok: false, why: 'few' }); expect(goOut(box, 'Oil', 1, { batch: one })).toEqual({ ok: false, why: 'held' })
    expect(reached(shelf(box), one).map((went) => [went.order, went.n])).toEqual([['o', -2]]); expect(goOut(box, 'Oil', 1, { batch: one, any: true, why: 'thrown away' }).ok).toBe(true); freeBatch(box, 'Oil', one); expect(shelf(box).free).toBe(2)
  })
  it('count one batch and leave the others', () => { const box = kept(); takeIn(box, 'Oil', { n: 5, code: 'L1', cents: 100 }); countBatch(box, 'Oil', id(box, 'L1'), '', 3); expect(by(box)).toEqual({ first: 10, L1: 3 }); expect(shelf(box).value).toBe(3500); countBatch(box, 'Oil', id(box, 'L1'), '', 6); expect(left(box)).toBe(16); expect(shelf(box).value).toBe(3800) })
  it('count right though a sale was read off its row the same day', () => { const box = kept(3); takeIn(box, 'Oil', { n: 10, code: 'L1' }); sell(box, 's', 5); expect(by(box)).toEqual({ L1: 8 }); const first = box.all('batch').find((one) => one.first)!.id; countBatch(box, 'Oil', first, '', 1); expect(by(box)).toEqual({ first: 1, L1: 8 }) })
  it('count what was short as here', () => { const box = kept(2); sell(box, 's', 5); expect(left(box)).toBe(-3); countBatch(box, 'Oil', shelf(box).lots[0]!.batch.id, '', 4); expect(left(box)).toBe(4) })
  it('read a typed number as a count, and "-2" as two that went', () => { const box = kept(); takeIn(box, 'Oil', { n: 5, code: 'L1' }); type(box, 12); expect(left(box)).toBe(12); expect(by(box)).toEqual({ first: 7, L1: 5 }); vi.advanceTimersByTime(1000); type(box, { add: -2, why: 'broken, batch L1' }); expect(by(box)).toEqual({ first: 7, L1: 3 }); expect(oil(box).slips!.at(-1)).toMatchObject({ why: 'broken', batch: id(box, 'L1') }) })
  it('correct a cost by an entry, and say what that changes', () => { const box = kept(10); goOut(box, 'Oil', 4); const one = shelf(box).lots[0]!.batch; expect(costAfterAll(box, 'Oil', one.id, 350)).toEqual({ left: 180, gone: 120 }); expect(box.one('batch', one.id)!.cents).toBe(320); expect(shelf(box).lots[0]!.value).toBe(2100) })
})
describe('pieces in a workspace', () => {
  const pumps = () => { const box = kept(0, { pieces: true, months: 24 }); takeIn(box, 'Oil', { n: 3, code: 'L1', cents: 9900, codes: ['P1', 'P2', 'P3'] }); return box }, one = (box: Box, code: string) => box.all('piece').find((each) => each.code === code)!.id
  it('go to somebody by their number, with a warranty', () => { const box = pumps(); expect(goOut(box, 'Oil', 1, { order: 'o', who: 'Mai', pieces: [one(box, 'P2')] })).toMatchObject({ ok: true, cents: 9900 }); expect(whereabouts(box, oil(box)).find((each) => each.piece.code === 'P2')).toMatchObject({ here: false, who: 'Mai', until: '2029-03-03' }); expect(goOut(box, 'Oil', 1, { pieces: [one(box, 'P2')] })).toEqual({ ok: false, why: 'gone' }); goBack(box, 'o'); expect(whereabouts(box, oil(box)).every((each) => each.here)).toBe(true) })
  it('take no number twice, and as many numbers as pieces', () => { const box = pumps(); expect(takeIn(box, 'Oil', { n: 1, codes: [' p1'] })).toEqual({ ok: false, why: 'twice' }); expect(takeIn(box, 'Oil', { n: 2, codes: ['P7'] })).toEqual({ ok: false, why: 'which' }); expect(takeIn(box, 'Oil', { n: 1.5 })).toEqual({ ok: false, why: 'none' }); expect(goOut(box, 'Oil', 0.5)).toEqual({ ok: false, why: 'none' }) })
  it('can be named after they went', () => { const box = pumps(); goOut(box, 'Oil', 2, { order: 'o' }); const [open] = unnamed(tripsOf(box, oil(box))); expect(open!.n).toBe(2); expect(nameThem(box, open!.trip.id, [one(box, 'P1'), one(box, 'P2'), one(box, 'P3')])).toBe(false); expect(nameThem(box, open!.trip.id, [one(box, 'P1')])).toBe(true); expect(unnamed(tripsOf(box, oil(box)))[0]!.n).toBe(1); expect(left(box)).toBe(1) })
  it('are moved by their number, or all of them', () => { const box = pumps(), lot = id(box, 'L1'); expect(moveTo(box, 'Oil', lot, 1, '', 'Van')).toEqual({ ok: false, why: 'which' }); expect(moveTo(box, 'Oil', lot, 1, '', 'Van', [one(box, 'P3')]).ok).toBe(true); expect(moveTo(box, 'Oil', lot, 2, '', 'Shop').ok).toBe(true); expect(whereabouts(box, oil(box)).map((each) => each.place)).toEqual(['Shop', 'Shop', 'Van']) })
  it('get numbers later, when they lay there before', () => { const box = kept(2, { pieces: true }), lot = shelf(box).lots[0]!.batch.id; expect(numberThem(box, 'Oil', lot, '', ['X1', 'X2', 'X3'])).toEqual({ ok: false, why: 'few', free: 2 }); expect(numberThem(box, 'Oil', lot, '', ['X1', 'X2']).ok).toBe(true); expect(left(box)).toBe(2); expect(whereabouts(box, oil(box)).filter((each) => each.here)).toHaveLength(2) })
})
describe('who may, and what is said', () => {
  it('lets nobody write down goods that are not there, or change what happened', () => {
    const box = kept(2), me = box.me, lot = shelf(box).lots[0]!.batch, now = (more: Partial<Trip>): Trip => ({ id: 'x', row: 'Oil', batch: lot.id, do: 'out', n: 1, on: TODAY, at: Date.now(), by: me, ...more }), had = tripsOf(box, oil(box))[0]!
    expect(judge(box, me, { of: 'trip', was: null, now: now({}) })).toBe(true); expect(judge(box, me, { of: 'trip', was: null, now: now({ n: 3 }) })).toBe('goods'); expect(judge(box, me, { of: 'trip', was: null, now: now({ by: 'other' }) })).toBe('name'); expect(judge(box, me, { of: 'trip', was: had, now: { ...had, n: 9 } })).toBe('fixed'); expect(judge(box, me, { of: 'batch', was: lot, now: { ...lot, cents: 1 } })).toBe('fixed'); expect(judge(box, me, { of: 'batch', was: lot, now: { ...lot, until: '2027-09-01' } })).toBe(true); expect(judge(box, me, { of: 'batch', was: lot, now: null })).toBe('fixed'); expect(holds(box, now({ n: -1 }))).toBe(false)
  })
  it('lets undo take back what was just done', () => { const box = kept(); goOut(box, 'Oil', 3); box.undo(); expect(left(box)).toBe(10); box.redo(); expect(left(box)).toBe(7) })
  it('asks before an agent puts a held batch on sale again or corrects a cost', () => { const agent = { id: 'a', name: 'Robo', agent: true, access: 'member' } as Person, change = (what: Trip['do']) => [{ id: 'c', of: 'trip' as const, item: 'x', was: null, now: { id: 'x', row: 'Oil', batch: 'b', do: what, n: 0, on: TODAY, at: 1, by: 'a' }, by: 'a', at: 1 }]; expect(weigh(agent, change('go')).leash).toBe('asks'); expect(weigh(agent, change('cost')).leash).toBe('asks'); expect(weigh(agent, change('stop')).leash).toBe('alone') })
  it('says which batch a sale left', () => { const box = kept(1); takeIn(box, 'Oil', { n: 5, code: 'L1' }); sell(box, 's', 3); expect(wentFor(box, 's')[0]!.went.map((one) => [one.batch.code, one.n])).toEqual([['', -1], ['L1', -2]]) })
  it('says what runs out of date, and knows a pace', () => { const box = kept(4); takeIn(box, 'Oil', { n: 6, code: 'L1', until: '2027-03-10' }); expect(soonOver(box, THINGS).map((one) => one.lot.batch.code)).toEqual(['L1']); expect(itemOf(box, THINGS, oil(box))).toMatchObject({ level: 10, until: '2027-03-10' }); expect(flowsOf(box, THINGS, oil(box)).gone.map((one) => one.n)).toEqual([6]) })
})
