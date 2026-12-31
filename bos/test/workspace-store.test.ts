// The store: what lies where and for how long, and the slips that send goods out, count them and carry them. Every one is done whole or not at all.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Batch, Row, Scan, Store, StoreSlip, Table, Trip } from '../workspace/src/base/model.ts'
import { thingsOf } from '../workspace/src/goods/list.ts'
import { staleCount } from '../workspace/src/stock/count-check.ts'
import { goOut } from '../workspace/src/stock/goods.ts'
import { judge } from '../workspace/src/server/sight.ts'
import { found, inView, lyingIn, movesOf, soldIn, sumOf, type Lying, type Move } from '../workspace/src/store/lying.ts'
import { finish, paperOf, papersIn, scanId, scanned, toldIn } from '../workspace/src/store/against.ts'
import { writeBuy } from '../workspace/src/buying/acts.ts'
import { bring } from '../workspace/src/order-rules/acts.ts'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { onto } from '../workspace/src/base/merge.ts'
import { callOff, doSlip, goOn, hereIn, isWrong, nextNumber, offIn, writeSlip, type Draft } from '../workspace/src/store/slips.ts'
import { carriedIn, countedIn, goneIn } from '../workspace/src/store/tell.ts'
import { putStore, storesOf, waysOf } from '../workspace/src/store/stores.ts'

beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: new Date('2027-03-03T10:00:00') }) })
const STORES: Store[] = [{ id: '', name: 'Back store', main: true }, { id: 'shop', name: 'Shop' }]
const table: Table = {
  id: 't', name: 'Things', one: 'Thing', icon: 'Table2', order: 1, by: 'me', at: 1, views: [], sell: { price: 'price', code: 'code', brand: 'maker' }, stock: { field: 'n', low: 'low', cost: 'cost', moves: [] },
  fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'n', name: 'Here', type: 'number' }, { id: 'low', name: 'Low', type: 'number' }, { id: 'cost', name: 'Cost', type: 'money' }, { id: 'code', name: 'Code', type: 'text' }, { id: 'maker', name: 'Maker', type: 'text' }],
}
const BY = Date.parse('2026-01-01T10:00:00'), lots = { by: 'first' as const, at: BY - 1, on: '2026-01-01' }
const batch = (id: string, came: string, cents?: number): Batch => ({ id, row: 'pan', code: id.toUpperCase(), came, ...(cents === undefined ? {} : { cents }), by: 'me', at: BY })
const trip = (id: string, of: string, what: Trip['do'], n: number, on: string, more: Partial<Trip> = {}): Trip => ({ id, row: 'pan', batch: of, do: what, n, on, at: Date.parse(`${on}T10:00:00`), by: 'me', ...more })
/** A pan by batch: 4 old ones in the back, 6 new in the back, 3 new in the shop. A pot that is only counted. */
function open(part: { stores?: Store[] | null; trip?: Trip[]; row?: Row[] } = {}) {
  const held = bare({}), row = (id: string, values: Row['values'], more: Partial<Row> = {}): Row => ({ id, table: 't', order: 1, values, by: 'me', at: 1, made: BY, ...more })
  const box = new Box(memorySource(), {
    ...held, house: [{ ...held.house![0]!, ...(part.stores === null ? {} : { stores: part.stores ?? STORES }) }], table: [table],
    row: [row('pan', { name: 'Pan', price: 20, code: 'P1', maker: 'Ona', cost: 8 }, { lots }), row('pot', { name: 'Pot', price: 30, cost: 10, low: 6, n: { n: 5, on: '2027-02-20', at: BY, by: 'me' } }), row('lid', { name: 'Lid', price: 3, n: { n: 0, on: '2027-02-20', at: BY, by: 'me' } }), row('new', { name: 'New', price: 3 }), ...(part.row ?? [])],
    batch: [batch('old', '2026-10-01', 700), batch('fresh', '2027-02-20', 900)],
    trip: [trip('a', 'old', 'in', 10, '2026-10-01'), trip('b', 'old', 'out', 6, '2027-01-10'), trip('c', 'fresh', 'in', 9, '2027-02-20'), trip('d', 'fresh', 'move', 3, '2027-02-21', { to: 'shop' }), ...(part.trip ?? [])],
  })
  const all = () => lyingIn(box, thingsOf(box), storesOf(box), waysOf(box)), one = (id: string) => all().find((each) => each.id === id)!
  return { box, all, one, here: (id = 'pan') => [hereIn(box, id, ''), hereIn(box, id, 'shop')] }
}
const line = (row: string, n: number) => ({ row, words: row, n })
const done = (one: { slip: StoreSlip } | { why: string }) => { if (!('slip' in one)) throw new Error(one.why); return one.slip }
const out = (part: Partial<Draft> = {}): Draft => ({ do: 'out', why: 'waste', store: '', lines: [line('pan', 5)], ...part })

describe('what lies there', () => {
  it('says how many are where, how long the oldest has lain and what it cost', () => {
    const { one } = open(), pan = one('pan'), pot = one('pot')
    expect([pan.level, [...pan.at], pan.days, pan.state, pan.ages, pan.value]).toEqual([13, [['', 10], ['shop', 3]], 153, 'dead', [9, 0, 0, 4], 4 * 700 + 9 * 900])
    expect([pot.level, [...pot.at], pot.days, pot.low, pot.value]).toEqual([5, [['', 5]], 426, true, 5000])
    expect([one('lid').state, one('new').state, one('new').level]).toEqual(['none', 'blank', undefined])
  })
  it('dates what is only counted by what came last', () => {
    const { box, one } = open(); box.patch('row', 'pot', { slips: [{ id: 's', n: 4, at: Date.parse('2027-02-25T10:00:00'), by: 'me' }] })
    expect([one('pot').level, one('pot').ages]).toEqual([9, [4, 0, 0, 5]])
  })
  it('opens on what is here, and a search looks through all of it', () => {
    const { all } = open(), names = (some: Lying[]) => some.map((one) => one.name)
    expect(names(found(all(), 'here', '', {}))).toEqual(['Pan', 'Pot']); expect(names(found(all(), 'here', 'lid', {}))).toEqual(['Lid']); expect(names(found(all(), 'all', '', { brand: ['Ona'] }))).toEqual(['Pan'])
    expect(sumOf(all())).toEqual({ things: 4, pieces: 18, value: 15900 }); expect(inView(all()[2]!, 'none')).toBe(true)
  })
  it('tells what came and went, and how many were left after it', () => {
    const { box, one } = open(); vi.setSystemTime(new Date('2027-03-03T11:00:00')); const slip = done(doSlip(box, out({ lines: [line('pan', 1)] })))
    const moves = movesOf(box, one('pan')); expect(moves.map((each) => [each.what, each.n, each.left])).toEqual([['waste', -1, 12], ['came', 9, 13], ['went', -6, 4], ['came', 10, 10]]); expect(moves[0]!.slip!.id).toBe(slip.id)
  })
  it('finds the stores its goods have been in while nobody has set any', () => {
    const { box } = open({ stores: null }); expect(storesOf(box).map((one) => [one.id, !!one.main])).toEqual([['', true], ['shop', false]])
    const all = storesOf(box); expect(putStore(box, all, { id: 'shop', name: 'The shop', line: ' Mill Lane 3 ' })).toBe(true); expect(putStore(box, storesOf(box), { id: 'x', name: 'the SHOP' })).toBe(false)
    expect(storesOf(box).map((one) => [one.id, one.name, one.line])).toEqual([['', all[0]!.name, undefined], ['shop', 'The shop', 'Mill Lane 3']])
    putStore(box, storesOf(box), { id: 'shop', name: 'The shop', main: true }); expect(storesOf(box).filter((one) => one.main).map((one) => one.id)).toEqual(['shop'])
  })
})

describe('goods that go out', () => {
  it('leave from the oldest, and from nowhere else than the store it says', () => {
    const { box, one, here } = open(), slip = done(doSlip(box, out()))
    expect([slip.number, slip.state, here(), one('pan').ages]).toEqual(['OUT000001', 'done', [5, 3], [8, 0, 0, 0]])
    expect(doSlip(box, out({ lines: [line('pan', 6)] }))).toMatchObject({ why: 'few', free: 5 }); expect(doSlip(box, out({ store: 'shop', lines: [line('pot', 1)] }))).toMatchObject({ why: 'few', free: 0 })
  })
  it('go all together or not at all', () => {
    const { box, here } = open(); expect(doSlip(box, out({ lines: [line('pan', 2), line('pot', 6)] }))).toMatchObject({ why: 'few', free: 5 }); expect([here(), here('pot'), box.all('slip').length]).toEqual([[10, 3], [5, 0], 0])
    expect(doSlip(box, out({ lines: [] }))).toEqual({ why: 'empty' }); expect(doSlip(box, out({ why: 'back' }))).toEqual({ why: 'who' }); expect(doSlip(box, out({ lines: [line('pan', 0)] }))).toMatchObject({ why: 'number' })
  })
  it('wait as a draft, are not sent twice, and come back when called off', () => {
    const { box, here } = open(), draft = writeSlip(box, out({ lines: [line('pan', 5), line('pot', 2)] })); expect([here(), here('pot')]).toEqual([[10, 3], [5, 0]])
    expect(goOn(box, draft.id)).toBeUndefined(); expect(goOn(box, draft.id)).toEqual({ why: 'state' }); expect([here(), here('pot')]).toEqual([[5, 3], [3, 0]])
    expect(callOff(box, draft.id)).toBeUndefined(); expect([here(), here('pot'), callOff(box, draft.id)]).toEqual([[10, 3], [5, 0], { why: 'state' }])
  })
  it('are one step of undo', () => { const { box, here } = open(); doSlip(box, out()); box.undo(); expect([here(), box.all('slip').length]).toEqual([[10, 3], 0]) })
})

describe('a count', () => {
  const count = (n: number, row = 'pan', store = ''): Draft => ({ do: 'count', store, lines: [line(row, n)] })
  it('takes shortages from the oldest batch and keeps surplus unpriced', () => {
    const { box, one, here } = open(); const short = done(doSlip(box, count(8))); expect([here(), one('pan').ages, offIn(short)[0]]).toEqual([[8, 3], [9, 0, 0, 2], { row: 'pan', words: 'pan', n: 8, was: 10 }])
    const value = one('pan').value; doSlip(box, count(5, 'pan', 'shop')); expect(one('pan')).toMatchObject({ value, missing: 2 }); expect([here(), one('pan').ages]).toEqual([[8, 5], [11, 0, 0, 2]]); expect(movesOf(box, one('pan')).slice(0, 2).map((each) => [each.what, each.slip?.do])).toEqual([['moreFound', 'count'], ['lessFound', 'count']])
  })
  it('does not call missing what was sold after it was counted', () => {
    const { box, here } = open(), slip = writeSlip(box, count(9)); vi.setSystemTime(new Date('2027-03-03T12:00:00')); goOut(box, 'pan', 2, { place: '' }); expect(goOn(box, slip.id)).toMatchObject({ why: 'state' }); expect(here()).toEqual([8, 3])
    const after = done(doSlip(box, { ...count(7), lines: [{ ...line('pan', 7), was: 8, draftWas: 10 }] }, slip.id))
    expect(after.lines).toMatchObject([{ n: 7, was: 8, draftWas: 10 }])
    expect(here()).toEqual([7, 3])
    goOut(box, 'pan', 2, { place: '' }); callOff(box, slip.id); expect(here()).toEqual([6, 3])
  })
  it('checks stale count submissions in the local server before applying the batch trips', () => {
    const clerk = open(), server = open()
    done(doSlip(clerk.box, count(7)))
    expect(staleCount(server.box, clerk.box.changes)).toBe(false)
    goOut(server.box, 'pan', 2, { place: '' })
    expect(staleCount(server.box, clerk.box.changes)).toBe(true)
  })
  it('refuses a duplicate, an uncounted row or a rewrite of a finished count', () => {
    const { box, here } = open()
    expect(doSlip(box, { ...count(9), lines: [line('pan', 9), line('pan', 8)] })).toMatchObject({ why: 'number' })
    const draft = writeSlip(box, { ...count(0), lines: [{ ...line('pan', 0), uncounted: true }] })
    expect(goOn(box, draft.id)).toMatchObject({ why: 'number' })
    expect(here()).toEqual([10, 3])
    done(doSlip(box, count(9), draft.id))
    expect(doSlip(box, count(6), draft.id)).toMatchObject({ why: 'state' })
    expect(here()).toEqual([9, 3])
  })
  it('counts what has no batches, in the main store and in another', () => {
    const { box, here, one } = open(); doSlip(box, count(4, 'pot')); expect([here('pot'), one('pot').level]).toEqual([[4, 0], 4]); doSlip(box, count(2, 'pot', 'shop')); expect([here('pot'), one('pot').level]).toEqual([[4, 2], 6])
  })
  it('is taken back by as much as it changed', () => {
    const { box, here } = open(), pan = done(doSlip(box, count(7))), pot = done(doSlip(box, count(9, 'pot'))); expect([here(), here('pot')]).toEqual([[7, 3], [9, 0]])
    vi.setSystemTime(new Date('2027-03-03T12:00:00')); callOff(box, pan.id); callOff(box, pot.id); expect([here(), here('pot')]).toEqual([[10, 3], [5, 0]])
  })
})

describe('goods carried to another store', () => {
  const carry = (part: Partial<Draft> = {}): Draft => ({ do: 'carry', store: '', to: 'shop', lines: [line('pan', 6), line('pot', 2)], ...part })
  it('are on the way until they arrive, and nobody sells them meanwhile', () => {
    const { box, one, here } = open(), slip = done(doSlip(box, carry())); expect([slip.state, here(), one('pan').way, one('pan').level, one('pot').way]).toEqual(['sent', [4, 3], 6, 13, 2])
    expect(goOut(box, 'pan', 8, {})).toMatchObject({ why: 'few', free: 7 }); expect(goOn(box, slip.id)).toBeUndefined(); expect([here(), here('pot'), one('pan').way, one('pan').held]).toEqual([[4, 9], [3, 2], 0, 0])
    expect([goOn(box, slip.id), callOff(box, slip.id)]).toEqual([{ why: 'state' }, { why: 'state' }]); expect(goOut(box, 'pan', 13, {})).toMatchObject({ ok: true })
  })
  it('go back where they were when the load is called off', () => { const { box, here, one } = open(), slip = done(doSlip(box, carry())); callOff(box, slip.id); expect([here(), here('pot'), one('pan').held]).toEqual([[10, 3], [5, 0], 0]) })
  it('need two stores, and what is really there', () => { const { box } = open(); expect([doSlip(box, carry({ to: '' })), doSlip(box, carry({ lines: [line('pan', 11)] }))]).toMatchObject([{ why: 'same' }, { why: 'few', free: 10 }]) })
})

it('numbers each kind of slip by itself', () => { const { box } = open(); writeSlip(box, out()); writeSlip(box, out()); expect([nextNumber(box.all('slip'), 'out'), nextNumber(box.all('slip'), 'carry')]).toEqual(['OUT000003', 'MOV000001']); expect([nextNumber(box.all('slip'), 'out', 'vi'), nextNumber([], 'count', 'vi')]).toEqual(['PX000003', 'KK000001']) })
it('is never written differently once goods have moved', () => {
  const { box } = open(), slip = done(doSlip(box, out())), me = box.me, may = (was: StoreSlip | null, now: StoreSlip | null) => judge(box, me, { of: 'slip', was, now } as never)
  const old = { ...slip, steps: slip.steps.map((one) => ({ ...one, at: 1 })) }, off = { to: 'off' as const, by: me, at: 2 }
  expect([may(null, slip), may(old, { ...old, lines: [line('pan', 1)] }), may(old, null), may(old, { ...old, state: 'draft' }), may(old, { ...old, state: 'off', steps: [...old.steps, off] }), may(old, { ...old, state: 'off', steps: [...old.steps, { ...off, by: 'ann' }] })]).toEqual([true, 'fixed', 'fixed', 'fixed', true, 'name'])
})
it('says what is wrong instead of doing half of it', () => { const { box } = open(); expect(isWrong(doSlip(box, out({ lines: [line('nothing', 1)] })))).toBe(true) })

describe('what the slips and the moves come to', () => {
  const paper = (part: Partial<StoreSlip>): StoreSlip => ({ id: String(Math.random()), number: 'N', do: 'out', state: 'done', store: '', lines: [line('pan', 2)], steps: [], by: 'me', at: 10, ...part })
  it('adds up what went out without a sale by why, and leaves out what moved nothing', () => {
    const all = [paper({ why: 'waste', at: 20 }), paper({ why: 'back', lines: [line('pan', 3), line('pot', 1)] }), paper({ why: 'own', state: 'draft' }), paper({ why: 'own', state: 'off' })]
    expect(goneIn(all)).toEqual({ pieces: 6, by: { back: 4, waste: 2, own: 0 }, since: 10 }); expect(goneIn([])).toEqual({ pieces: 0, by: { back: 0, waste: 0, own: 0 } })
  })
  it('says how many counted lines were right, and which way the others were off', () => {
    const all = [paper({ do: 'count', lines: [{ ...line('pan', 5), was: 5 }, { ...line('pot', 4), was: 6 }, { ...line('lid', 1), was: 0 }] }), paper({ do: 'count', state: 'draft', lines: [{ ...line('pan', 0), was: 9 }] })]
    expect(countedIn(all)).toEqual({ lines: 3, right: 1, more: 1, less: 1, since: 10 })
  })
  it('keeps what is under way apart from what arrived', () => {
    const all = [paper({ do: 'carry', to: 'shop' }), paper({ do: 'carry', to: 'shop', lines: [line('pot', 5)] }), paper({ do: 'carry', to: '', store: 'shop' }), paper({ do: 'carry', to: 'shop', state: 'sent', lines: [line('pan', 7)] })]
    expect(carriedIn(all)).toEqual({ way: 7, loads: 3, pieces: 9, into: [{ store: 'shop', n: 7 }, { store: '', n: 2 }], since: 10 })
  })
  it('puts what sold into its week, takes off what came back, and compares only with weeks it knows', () => {
    const move = (day: string, n: number, what: Move['what'] = 'sold', more: Partial<Move> = {}): Move => ({ id: day + n, what, day, at: 1, n, left: 0, ...more }), order = { id: 'o' } as Move['order']
    const now = soldIn([move('2027-03-03', -2), move('2027-02-25', -3), move('2027-02-24', -1), move('2027-02-24', 1, 'back', { order }), move('2027-02-20', 9, 'came'), move('2027-02-10', 1, 'back')], 2, '2027-03-03')
    expect(now.weeks.map((one) => [one.from, one.to, one.n])).toEqual([['2027-02-18', '2027-02-24', 0], ['2027-02-25', '2027-03-03', 5]]); expect([now.n, now.before]).toEqual([5, 0])
    expect(soldIn([move('2027-03-01', -2)], 2, '2027-03-03').before).toBeUndefined(); expect(soldIn([move('2027-02-05', -4)], 2, '2027-03-03')).toMatchObject({ n: 0, before: 4 })
  })
})

describe('goods scanned against their paper', () => {
  const comes = () => { const held = open(), { box } = held, buy = writeBuy(box, { from: 'Kiln', who: 'Kiln', day: '2027-03-03', lines: [{ id: 'a', stock: 'pan', words: 'Pan', count: 4, price: 800 }, { id: 'b', stock: 'lid', words: 'Lid', count: 2, price: 100 }, { id: 'c', stock: 'pan', words: 'Pan', count: 2, price: 0 }] }), id = scanId('buy', buy); return { ...held, buy: () => box.one('buy', buy.id)!, id, told: () => toldIn(paperOf(box, id)!, box.one('scan', id)) } }
  it('adds one with each scan, only of what the paper names, and the same scan sent twice is one', () => {
    const { box, id, told } = comes(); expect(papersIn(box).map((one) => [one.id, one.way, one.lines])).toEqual([[id, 'in', [{ row: 'pan', words: 'Pan', want: 6 }, { row: 'lid', words: 'Lid', want: 2 }]]])
    expect([scanned(box, id, 'pan', 1, 's1'), scanned(box, id, 'pan', 1, 's1'), scanned(box, id, 'pan'), scanned(box, id, 'pot'), scanned(box, id, 'lid', -1), scanned(box, id, 'lid', NaN), scanned(box, 'buy.none', 'pan')]).toEqual([undefined, undefined, undefined, 'other', 'below', 'below', 'closed'])
    expect([told().n, told().want, told().off.map((one) => [one.row, one.n])]).toEqual([2, 8, [['pan', 2], ['lid', 0]]]); expect(scanned(box, id, 'pan', -2)).toBeUndefined(); expect(told().n).toBe(0)
  })
  it('lets the goods in once, however often it is finished, and says what differs before', () => {
    const { box, id, buy, here } = comes(); expect(finish(box, id)).toMatchObject({ no: 'none' }); scanned(box, id, 'pan', 6); scanned(box, id, 'lid', 1); expect(finish(box, id)).toMatchObject({ no: 'differs', off: [{ row: 'lid', want: 2, n: 1 }] }); expect(finish(box, id, 'anyway')).toMatchObject({ no: 'differs' }); expect(buy().state).toBe('draft')
    scanned(box, id, 'lid', 1); expect(finish(box, id)).toEqual({ done: true, off: [] }); expect(here()).toEqual([16, 3]); expect(finish(box, id)).toEqual({ done: true, again: true, off: [] }); expect(here()).toEqual([16, 3]); expect(scanned(box, id, 'pan')).toBe('closed'); expect(papersIn(box)).toEqual([])
  })
  it('puts the paper to what came, line by line, and leaves out what did not', () => {
    const { box, id, buy, here } = comes(); scanned(box, id, 'pan', 5); expect(finish(box, id, 'fit')).toMatchObject({ done: true, off: [{ row: 'pan', want: 6, n: 5 }, { row: 'lid', n: 0 }] }); expect(buy().lines.map((one) => [one.id, one.count])).toEqual([['a', 4], ['c', 1]]); expect(here()[0]).toBe(15); expect(box.one('scan', id)!.done!.off).toHaveLength(2)
    const more = comes(); scanned(more.box, more.id, 'pan', 9); scanned(more.box, more.id, 'lid', 2); finish(more.box, more.id, 'fit'); expect(more.buy().lines.map((one) => [one.id, one.count])).toEqual([['a', 4], ['b', 2], ['c', 5]])
  })
  it('sends a slip out, and carries a load off and in, each scanned by itself', () => {
    const { box, here } = open(), slip = writeSlip(box, out({ lines: [line('pan', 5), line('pot', 1)] })), id = scanId('slip', slip); scanned(box, id, 'pan', 11); scanned(box, id, 'pot'); expect(finish(box, id, 'fit')).toMatchObject({ no: 'wrong', of: 'slip', wrong: { why: 'few', line: { words: 'pan' } } }); expect(box.one('slip', slip.id)).toMatchObject({ state: 'draft', lines: [{ n: 5 }, { n: 1 }] }); scanned(box, id, 'pan', -7)
    expect(finish(box, id, 'fit')).toMatchObject({ done: true }); expect(here()).toEqual([6, 3])
    const load = writeSlip(box, { do: 'carry', store: '', to: 'shop', lines: [line('pan', 2)] }), off = scanId('slip', load); expect(paperOf(box, off)!.way).toBe('send'); scanned(box, off, 'pan', 2); finish(box, off); const came = scanId('slip', box.one('slip', load.id)!); expect(came).toBe(`slip.${load.id}.in`); expect(paperOf(box, came)).toMatchObject({ way: 'arrive', fits: false, open: true })
    scanned(box, came, 'pan'); expect(finish(box, came, 'fit')).toMatchObject({ no: 'differs' }); expect(finish(box, came, 'anyway')).toMatchObject({ done: true, off: [{ want: 2, n: 1 }] }); expect(here()).toEqual([4, 5]); expect(paperOf(box, scanId('slip', writeSlip(box, { do: 'count', store: '', lines: [line('pan', 4)] })))).toBeUndefined()
  })
  it('never changes what a customer ordered: an order is ready when all of it is there', () => {
    const { box, here } = open(), order = box.put('order', newOrder(box, { who: 'Ann', lines: [newLine({ words: 'Pan', stock: 'pan', count: 2 }), newLine({ words: 'Wrapping' })] })); bring(box, order.id, 'confirmed'); const id = scanId('order', order); scanned(box, id, 'pan'); expect([finish(box, id), finish(box, id, 'fit'), finish(box, id, 'anyway')].map((one) => 'no' in one && one.no)).toEqual(['differs', 'differs', 'differs'])
    scanned(box, id, 'pan'); expect(finish(box, id)).toEqual({ done: true, off: [] }); expect(box.one('order', order.id)!.state).toBe('ready'); expect(here()).toEqual([10, 3])
  })
  it('adds up what two phones scanned, and nobody touches what another scanned', () => {
    const { box, id } = comes(), none = { id, of: 'buy', doc: id.slice(4), scans: [], by: 'me', at: 1 } as Scan, scan = (name: string, by = 'me') => ({ id: name, row: 'pan', n: 1, by, at: 1 }), one = { ...none, scans: [scan('x')] }; expect(onto(none, { ...none, scans: [scan('y', 'her')] }, one)!.scans.map((each) => each.id).sort()).toEqual(['x', 'y'])
    const may = (was: Scan | null, now: Scan | null) => judge(box, box.me, { of: 'scan', was, now } as never), hers = { ...none, scans: [scan('h', 'her')] }; expect([may(null, none), may(none, one), may(hers, { ...hers, scans: [...hers.scans, scan('x')] }), may(one, none)]).toEqual([true, true, true, true])
    expect([may(null, { ...none, id: 'buy.other' }), may(hers, none), may(none, hers), may({ ...one, done: { by: 'me', at: 1, off: [] } }, { ...one, scans: [scan('x'), scan('z')], done: { by: 'me', at: 1, off: [] } }), may(one, null)]).toEqual(['fixed', 'name', 'name', 'fixed', 'fixed'])
  })
})
