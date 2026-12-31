// @vitest-environment jsdom
// Stock that minds itself, where such a thing goes wrong: a sale that is changed later, a sale made while somebody stands there counting,
// a box half delivered, an empty number that is read as none, and an order for something that is already on its way.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { asksOf } from '../workspace/src/asks.ts'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { onto, slim } from '../workspace/src/base/merge.ts'
import type { Person, Row, Table } from '../workspace/src/base/model.ts'
import { agree } from '../workspace/src/hands/answer.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { fieldsChanged } from '../workspace/src/hands/lines.ts'
import { begin } from '../workspace/src/ready/open.ts'
import { addUp, becomeShelf, came, expect as wait, guess, itemOf, itemsOf, letGo, mind, onceIs, pathOf, toOrder } from '../workspace/src/stock/shelf.ts'
import { levelOf, readAdded, standOf } from '../workspace/src/stock/stock.ts'
import { shelfOf } from '../workspace/src/today/board.ts'
import { lean, momentsOf, seenHere, valuesAt } from '../workspace/src/tables/past.ts'
import { fits, read, readAs, say, setValue } from '../workspace/src/fields/values.ts'

const HOUR = 3_600_000, DAY = 24 * HOUR
beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: new Date('2027-03-03T10:00:00') }) })
const table = (id: string, name: string, fields: unknown[], more: Partial<Table> = {}): Table => ({ id, name, one: name.replace(/s$/, ''), icon: 'Table2', order: 1, by: 'me', at: 0, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, ...fields] as Table['fields'], ...more })
const STATES = { id: 'state', name: 'State', type: 'choice', options: [{ id: 'new', label: 'New', tone: 'info' }, { id: 'packed', label: 'Packed', tone: 'warn' }, { id: 'sent', label: 'Sent', tone: 'ok' }, { id: 'off', label: 'Cancelled', tone: 'crit' }] }
const THINGS = table('things', 'Things', [{ id: 'here', name: 'In stock', type: 'number' }, { id: 'low', name: 'Order at', type: 'number' }, { id: 'until', name: 'Use by', type: 'date' }], { stock: { field: 'here', low: 'low', until: 'until', moves: [
  { id: 'm', table: 'sales', link: 'thing', count: 'count', day: 'day', when: { field: 'state', any: ['sent'] } }, { id: 'n', table: 'buys', link: 'thing', count: 'count', when: { field: 'came', any: [] }, up: true }] } })
const SALES = table('sales', 'Sales', [{ id: 'thing', name: 'Thing', type: 'link', to: 'things' }, { id: 'count', name: 'Count', type: 'number' }, { id: 'day', name: 'Day', type: 'date' }, STATES], { order: 2 })
const BUYS = table('buys', 'Buys', [{ id: 'thing', name: 'Thing', type: 'link', to: 'things' }, { id: 'count', name: 'Count', type: 'number' }, { id: 'came', name: 'Came', type: 'check' }], { order: 3 })
const row = (id: string, of: string, values: Row['values'], more: Partial<Row> = {}): Row => ({ id, table: of, order: 1, values: { name: id, ...values }, by: 'me', at: Date.now(), made: Date.now(), ...more })
const open = (rows: Row[] = []) => new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'EUR' }), table: [THINGS, SALES, BUYS], row: [row('Mug', 'things', { low: 5 }, { made: Date.now() - 30 * DAY }), ...rows] })
const mug = (box: Box) => box.one('row', 'Mug')!, left = (box: Box) => levelOf(box, THINGS, mug(box)), HERE = THINGS.fields.find((one) => one.id === 'here')!
const count = (box: Box, n: unknown) => box.patch('row', 'Mug', { values: { ...mug(box).values, here: n } })
let sold = 0
const sell = (box: Box, n: number, values: Row['values'] = {}) => box.put('row', row(`s${++sold}`, 'sales', { thing: ['Mug'], count: n, state: 'sent', ...values }))

describe('how many there are', () => {
  it('is not sold out when it is kept by batch and none ever came, and is once the last of a batch has gone', () => {
    const lots = { by: 'first' as const, at: 0, on: '2027-01-01' }, box = open([row('Pan', 'things', {}, { lots })]), pan = () => itemOf(box, THINGS, box.one('row', 'Pan')!), none = () => shelfOf(box, '2027-03-03').none
    expect(pan()).toMatchObject({ stand: 'blank', level: 0 }); expect(none()).toBe(0)
    box.put('batch', { id: 'b', row: 'Pan', code: 'b', came: '2027-01-01', cents: 100, by: 'me', at: 1 }); expect(pan()).toMatchObject({ stand: 'none', level: 0 }); expect(none()).toBe(1)
    const sold = open([row('Pan', 'things', {}, { lots }), row('early', 'sales', { thing: ['Pan'], count: 2, state: 'sent' })]); expect(itemOf(sold, THINGS, sold.one('row', 'Pan')!)).toMatchObject({ stand: 'none', level: -2 })
  })
  it('goes down by itself when one is sold, and is right again when the sale is changed or thrown away', () => {
    const box = open(); count(box, 20); vi.advanceTimersByTime(HOUR)
    const sale = sell(box, 3); expect(left(box)).toBe(17)
    box.patch('row', sale.id, { values: { ...sale.values, count: 5 } }); expect(left(box)).toBe(15)
    box.patch('row', sale.id, { values: { ...sale.values, state: 'off' } }); expect(left(box)).toBe(20)
    box.patch('row', sale.id, { values: sale.values }); expect(left(box)).toBe(17)
    box.drop('row', sale.id); expect(left(box)).toBe(20)
  })
  it('takes nothing for an order that has not gone yet, and says it is spoken for', () => {
    const box = open(); count(box, 20); sell(box, 4, { state: 'new' }); sell(box, 2, { state: 'packed' }); sell(box, 9, { state: 'off' })
    expect(left(box)).toBe(20); expect(standOf(box, THINGS, mug(box))).toMatchObject({ level: 20, held: 6, order: false })
  })
  it('does not lose what is sold while somebody stands there counting', () => {
    const box = open(); count(box, 20); vi.advanceTimersByTime(DAY)
    sell(box, 3); expect(left(box)).toBe(17); vi.advanceTimersByTime(HOUR)
    // They count 16 after that sale: it is 16, and not 13.
    count(box, 16); expect(left(box)).toBe(16); vi.advanceTimersByTime(HOUR)
    sell(box, 1); expect(left(box)).toBe(15)
  })
  it('knows a count from a change of nothing: 12 counted again is a new count', () => {
    const box = open(); count(box, 12); vi.advanceTimersByTime(DAY); sell(box, 2); vi.advanceTimersByTime(HOUR); count(box, 12)
    expect(left(box)).toBe(12); expect(itemOf(box, THINGS, mug(box)).counted).toMatchObject({ n: 12, was: 10, on: '2027-03-04' })
  })
  it('reads an empty number as not counted, not as none', () => {
    const box = open(); expect(left(box)).toBeUndefined(); expect(itemOf(box, THINGS, mug(box))).toMatchObject({ stand: 'blank', order: false })
    sell(box, 3); expect(left(box)).toBeUndefined()
    count(box, 0); expect(left(box)).toBe(0); expect(itemOf(box, THINGS, mug(box))).toMatchObject({ stand: 'none', order: true })
    count(box, undefined); expect(left(box)).toBeUndefined()
  })
  it('starts at nothing for something new that only ever came in', () => {
    const box = open(); box.put('row', row('b', 'buys', { thing: ['Mug'], count: 24, came: true })); expect(left(box)).toBe(24)
  })
  it('shows a sale that cannot be, rather than hiding it', () => { const box = open(); count(box, 2); vi.advanceTimersByTime(HOUR); sell(box, 5); expect(left(box)).toBe(-3); expect(itemOf(box, THINGS, mug(box))).toMatchObject({ stand: 'none', order: true }) })
  it('leaves what was sold before the count alone, even when it is written down late', () => { const box = open(); count(box, 20); vi.advanceTimersByTime(HOUR); sell(box, 4, { state: 'sent', day: '2027-03-01' }); const sale = box.all('row').at(-1)!; box.patch('row', sale.id, { done: undefined }); expect(left(box)).toBe(20) })
  it('holds no billionth of a kilo', () => { const box = open(); count(box, 1.1); vi.advanceTimersByTime(HOUR); for (let n = 0; n < 3; n += 1) sell(box, 0.1); expect(left(box)).toBe(0.8) })
})

describe('what somebody types into it', () => {
  it('takes a bare number as a count, and + or - as what came or went', () => {
    const box = open(); setValue(box, mug(box), 'here', readAs(box, HERE, '20')); expect(left(box)).toBe(20)
    setValue(box, mug(box), 'here', readAs(box, HERE, '+12 from the van')); expect(left(box)).toBe(32)
    setValue(box, mug(box), 'here', readAs(box, HERE, '-3 broken')); expect(left(box)).toBe(29)
    expect(mug(box).slips?.map((one) => [one.n, one.why])).toEqual([[12, 'from the van'], [-3, 'broken']])
  })
  it('reads + and - in front of a number only', () => { const n = (words: string) => Number(words); expect(readAdded('−2', n)).toEqual({ add: -2 }); expect(readAdded('12', n)).toBeUndefined(); expect(readAdded('+ box', n)).toBeUndefined(); expect(readAdded('+0', n)).toBeUndefined() })
  it('adds up what is called out in front of a shelf', () => { expect(addUp('24+12')).toBe(36); expect(addUp('3x12+5')).toBe(41); expect(addUp('')).toBeUndefined(); expect(addUp('3x')).toBeUndefined(); expect(addUp('0')).toBe(0) })
  it('is taken back in one press', () => { const box = open(); count(box, 20); vi.advanceTimersByTime(HOUR); setValue(box, mug(box), 'here', { add: -3 }); expect(left(box)).toBe(17); box.undo(); expect(left(box)).toBe(20) })
})

describe('what has to be ordered', () => {
  const short = (box: Box) => fits(box, THINGS, mug(box), [{ field: 'here', is: 'short' }])
  it('counts what is spoken for as gone, and what is on its way as here', () => {
    const box = open(); count(box, 8); expect(short(box)).toBe(false)
    sell(box, 4, { state: 'new' }); expect(short(box)).toBe(true)
    wait(box, mug(box), 24); expect(short(box)).toBe(false); expect(itemOf(box, THINGS, mug(box))).toMatchObject({ level: 8, held: 4, coming: 24 })
  })
  it('keeps the rest on its way when half a delivery comes', () => {
    const box = open(); count(box, 2); wait(box, mug(box), 24); came(box, THINGS, mug(box), 10, { rest: true }); expect(left(box)).toBe(12); expect(mug(box).coming?.n).toBe(14)
    came(box, THINGS, mug(box), 14); expect(left(box)).toBe(26); expect(mug(box).coming).toBeUndefined()
  })
  it('takes a count that is over by what was ordered for the delivery, and does not add it a second time', () => {
    const box = open(); count(box, 2); wait(box, mug(box), 24); vi.advanceTimersByTime(HOUR); count(box, 26); expect(mug(box).coming).toBeUndefined(); expect(left(box)).toBe(26); expect(mug(box).values.here).toMatchObject({ n: 26, was: 2, got: 24 })
    box.undo(); expect(mug(box).coming?.n).toBe(24); expect(left(box)).toBe(2)
    count(box, 9); expect(mug(box).coming?.n).toBe(24)
  })
  it('does not wait for what was never sent', () => { const box = open(); count(box, 2); wait(box, mug(box), 24); came(box, THINGS, mug(box), 10); expect(mug(box).coming).toBeUndefined(); expect(left(box)).toBe(12) })
  it('says how many, in whole boxes', () => {
    const box = open(); count(box, 2); const one = itemOf(box, THINGS, mug(box)); expect(toOrder(one)).toBe(8); expect(toOrder({ ...one, pack: 12 })).toBe(12); expect(toOrder({ ...one, full: 30 })).toBe(28)
  })
  it('works out the day it runs out from what went, and does not from one single sale', () => {
    const box = open([row('a', 'sales', { thing: ['Mug'], count: 7, state: 'sent', day: '2027-02-18' }), row('b', 'sales', { thing: ['Mug'], count: 3, state: 'sent', day: '2027-02-25' }), row('c', 'sales', { thing: ['Mug'], count: 4, state: 'sent', day: '2027-02-26' })]); count(box, 10)
    const one = itemOf(box, THINGS, mug(box)); expect(one.pace).toBeCloseTo(1); expect(one.out).toBe('2027-03-13')
    const once = open([row('a', 'sales', { thing: ['Mug'], count: 7, state: 'sent', day: '2027-02-18' })]); count(once, 10); expect(itemOf(once, THINGS, mug(once)).pace).toBeUndefined()
  })
  it('hides both pace and exhaustion day with two sale days or just eleven days in stock', () => {
    for (const days of [['2027-02-01', '2027-03-01'], ['2027-02-21', '2027-02-22', '2027-02-23', '2027-03-01']]) {
      const box = open(days.map(day => row(day, 'sales', { thing: ['Mug'], count: 2, state: 'sent', day })))
      count(box, 10)
      const one = itemOf(box, THINGS, mug(box))
      expect([one.pace, one.out, one.runningOut]).toEqual([undefined, undefined, undefined])
    }
  })
  it('says how many will be past their date', () => {
    const box = open([row('a', 'sales', { thing: ['Mug'], count: 7, state: 'sent', day: '2027-02-18' }), row('b', 'sales', { thing: ['Mug'], count: 3, state: 'sent', day: '2027-02-25' }), row('c', 'sales', { thing: ['Mug'], count: 4, state: 'sent', day: '2027-02-26' })]); count(box, 30); setValue(box, mug(box), 'until', '2027-03-13')
    expect(itemOf(box, THINGS, mug(box)).waste).toBe(20)
  })
})

describe('the line it drew', () => {
  it('goes down with each sale, and jumps where somebody counted', () => {
    const box = open(); count(box, 20); vi.advanceTimersByTime(DAY); sell(box, 4); vi.advanceTimersByTime(DAY); count(box, 15); vi.advanceTimersByTime(DAY); sell(box, 5)
    const line = pathOf(box, THINGS, mug(box))!; expect(line.path.map((one) => one.n)).toEqual([16, 15, 10]); expect(line.counts).toEqual([{ day: '2027-03-05', from: 16, to: 15 }])
  })
})

describe('what is told of it afterwards', () => {
  it('says so many came or went, and puts no count back that was never another', () => {
    const box = open(); count(box, 20); vi.advanceTimersByTime(HOUR); setValue(box, mug(box), 'here', { add: -3, why: 'broken' }); vi.advanceTimersByTime(HOUR); count(box, 12)
    const all = momentsOf(THINGS, seenHere(box, 'Mug').map(lean)), said = all.map((one) => one.bits.map((bit) => `${say(box, THINGS, { ...mug(box), slips: undefined, values: { here: bit.was } }, HERE)}>${say(box, THINGS, { ...mug(box), slips: undefined, values: { here: bit.now } }, HERE)}`))
    expect(said).toEqual([['20>12'], ['>−3 broken'], ['>20']]); expect(valuesAt(mug(box), all, all[1]!.id).here).toMatchObject({ n: 20 })
  })
  it('shows a yes what the number would be', () => {
    const box = open(); count(box, 20); const was = mug(box); vi.advanceTimersByTime(HOUR); const change = { id: 'c', of: 'row', item: 'Mug', was, now: { ...was, slips: [{ id: 'x', n: -3, at: Date.now(), by: 'scout' }] }, by: 'scout', at: Date.now() } as never
    expect(fieldsChanged(box, change).map(({ field }) => field.id)).toEqual(['here']); expect([was, (change as { now: Row }).now].map((one) => read(box, THINGS, { ...one }, HERE))).toEqual([20, 17])
  })
  it('keeps both when two people take something at one time, and one whole count when two count', () => {
    const was = row('Mug', 'things', { here: { n: 20, on: '2027-03-01', at: 1, by: 'a', less: 4 } }), slip = (id: string) => ({ id, n: -1, at: 2, by: id })
    expect((onto({ ...was, slips: [slip('z')] }, { ...was, slips: [slip('z'), slip('a')] }, { ...was, slips: [slip('z'), slip('b')] }) as Row).slips!.map((one) => one.id).sort()).toEqual(['a', 'b', 'z'])
    const mine = { n: 18, on: '2027-03-03', at: 5, by: 'a' }, now = slim(was, { ...was, values: { ...was.values, here: mine } }); expect((onto(now.was, now.now, { ...was, values: { ...was.values, here: { n: 19, on: '2027-03-03', at: 4, by: 'b', less: 2 } } }) as Row).values.here).toEqual(mine)
  })
  it('is what it was counted at once the table is no shelf any more', () => { const box = open(); count(box, 20); box.patch('table', 'things', { stock: undefined }); expect(read(box, box.one('table', 'things')!, mug(box), HERE)).toBe(20) })
})

describe('on Home', () => {
  const asks = (box: Box, lang: 'en' | 'vi' = 'en') => asksOf(box, lang).filter((one) => one.id.startsWith('order'))
  it('asks an owner to order, and nobody once it is on its way', () => {
    const box = open(); expect(asks(box)).toEqual([]); count(box, 4); expect(asks(box)).toMatchObject([{ title: 'Order Mug', line: '4 left', href: '#/tables/things/order' }]); expect(asks(box, 'vi')[0]!.title).toBe('Đặt thêm Mug')
    wait(box, mug(box), 24); expect(asks(box)).toEqual([])
  })
})

describe('making a shelf of a list', () => {
  it('finds the number, the line and what takes from it by their names', () => {
    const box = open(), plain = { ...THINGS, stock: undefined } as Table, seen = guess(box, plain)!
    expect(seen).toMatchObject({ field: 'here', low: 'low', until: 'until' }); expect(seen.moves.map((one) => [one.table, one.count, one.up ?? false])).toEqual([['sales', 'count', false], ['buys', 'count', true]])
  })
  it('counts a state and every later one that does not call it off', () => { expect(onceIs(STATES as never, 'packed')?.any).toEqual(['packed', 'sent']) })
  it('keeps the figures as they stand on the day it starts, and on the day it stops', () => {
    const box = open(); const plain = box.put('table', { ...THINGS, id: 'other', name: 'Others', stock: undefined }); box.put('row', row('Cup', 'other', { here: 9 }, { made: Date.now() - 90 * DAY }))
    mind(box, plain, { field: 'here', low: 'low', moves: [] }); const now = () => box.one('table', 'other')!, cup = () => box.one('row', 'Cup')!; expect(read(box, now(), cup(), HERE)).toBe(9)
    came(box, now(), cup(), -2); expect(read(box, now(), cup(), HERE)).toBe(7); letGo(box, now()); expect(cup().values.here).toBe(7); expect(cup().slips).toBeUndefined(); expect(now().stock).toBeUndefined()
  })
  it('gives a table without numbers the two it needs', () => { const box = open(); box.put('table', table('bare', 'Bare', [])); becomeShelf(box, box.one('table', 'bare')!, 'In stock', 'Order at'); const now = box.one('table', 'bare')!; expect(now.stock?.low).toBeTruthy(); expect(now.fields.map((one) => one.name)).toEqual(['Name', 'In stock', 'Order at']) })
})

describe('the ready businesses that keep things', () => {
  const WANT: Record<string, [string, Record<string, [number, boolean]>][]> = {
    vet: [['Medicines', { 'Dog yearly vaccine': [6, true], 'Meloxicam drops, dog': [9, false], 'Amoxicillin 250 mg': [60, false], 'Ketamine 10 ml': [5, false] }]],
    salon: [['Products', {}]], restaurant: [['Stock', {}]], roastery: [['Green beans', {}], ['Coffees', {}]], shop: [['Stock', {}]], bikes: [['Parts', {}]], nursery: [['Plants', {}]],
  }
  it.each(Object.keys(WANT))('%s: every shelf has its levels, and something to order', async (id) => {
    vi.setSystemTime(new Date('2026-12-24T09:00:00')); const box = new Box(memorySource(), bare({ name: 'Mine', currency: 'EUR' })); await begin(box, id, {})
    for (const [name, want] of WANT[id]!) {
      const it = box.all('table').find((one) => one.name === name)!, items = itemsOf(box, it), said = Object.fromEntries(items.map((one) => [one.name, [one.level, one.order, one.held, one.coming, one.out]]))
      if (process.env.SHOW) console.log(id, name, JSON.stringify(said, null, 0))
      expect(items.every((one) => one.level !== undefined && one.level >= 0), JSON.stringify(said)).toBe(true); expect(items.some((one) => one.order), JSON.stringify(said)).toBe(true); expect(items.some((one) => !one.order)).toBe(true)
      for (const [thing, [level, order]] of Object.entries(want)) expect([thing, said[thing]![0], said[thing]![1]]).toEqual([thing, level, order])
    }
  })
})

const scout = { id: 'scout', name: 'Scout', role: '', team: '', email: '', agent: true, may: { rows: 'alone' } } as Person
describe('an agent at the shelf', () => {
  it('counts with a number, and moves with a plus or a minus, once somebody has said yes', () => {
    const box = open(); box.put('person', scout); const put = (value: unknown) => { const had = left(box), told = act(box, 'scout', 'put_rows', { table: 'Things', rows: [{ row: 'row/Mug', values: { 'In stock': value } }] }); expect(told.wrong).toBeUndefined(); expect(left(box)).toBe(had); agree(box, box.one('deed', told.deed!)!); return left(box) }
    expect(put(20)).toBe(20); expect(put('-3 broken')).toBe(17); expect(mug(box).slips?.at(-1)?.why).toBe('broken'); expect(put('+12')).toBe(29)
  })
  it('reads how it stands, what moved it, and what the number takes', () => {
    const box = open(); box.put('person', scout); count(box, 6); vi.advanceTimersByTime(HOUR); const sale = sell(box, 2); wait(box, mug(box), 1); const told = act(box, 'scout', 'open', { what: 'row/Mug' }).text
    expect(told).toContain('On the shelf: 4 here, 1 on the way, order at 5, has to be ordered: 5'); expect(told).toContain(`2027-03-03 -2 ${sale.id} (row/${sale.id})`)
    expect(act(box, 'scout', 'open', { what: 'table/things' }).text).toContain('In stock (number that minds itself: 12 is counted now'); expect(act(box, 'scout', 'rows', { table: 'Things', where: [{ field: 'In stock', is: 'short' }] }).text).toContain('Mug')
  })
})
