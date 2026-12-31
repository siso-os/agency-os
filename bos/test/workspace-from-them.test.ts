// What only a supplier has: sold by a list of today and no older one, who it is bought from by one rule, the draft that hangs on the order, and the switch that beats it all.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { asksFor } from '../workspace/src/asks.ts'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Batch, Held, House, Order, Pair, Row, Supply, SupplyLine, Table, Trip } from '../workspace/src/base/model.ts'
import { place, receive, shortFor } from '../workspace/src/buying/acts.ts'
import { isAwaited } from '../workspace/src/buying/open.ts'
import { nightsFor, noNight, yesNight } from '../workspace/src/buying/night.ts'
import { offersFor } from '../workspace/src/goods-stalls/stalls.ts'
import { bring } from '../workspace/src/order-rules/acts.ts'
import { goodsIn, mostOf, canBuy, stockDefaults, stockReview, stockReviewed, type Policy } from '../workspace/src/shop/goods.ts'
import { keptFor } from '../workspace/src/stock/goods.ts'
import { pairId } from '../workspace/src/supply/pairs.ts'
import { readSheet } from '../workspace/src/supply/read.ts'
import { buyTheirs } from '../workspace/src/supply/sells.ts'
import { fromThem, offersIn, pickFrom, toldOf, type TheirOffer } from '../workspace/src/supply/theirs.ts'

const NOW = Date.parse('2027-03-03T10:00:00Z'), HOUR = 3_600_000
beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: NOW }) })
const base = { by: 'me', at: 0, views: [], icon: 'Table2' }
const GOODS = { ...base, id: 'goods', name: 'Goods', one: 'Thing', order: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'In stock', type: 'number' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'photo', name: 'Photo', type: 'picture' }, { id: 'code', name: 'Code', type: 'text' }, { id: 'from', name: 'From', type: 'link', to: 'sellers' }], stock: { field: 'here', from: 'from', moves: [] }, sell: { price: 'price', picture: 'photo', code: 'code' } } as unknown as Table
const SELLERS = { ...base, id: 'sellers', name: 'Suppliers', one: 'Supplier', order: 2, fields: [{ id: 'name', name: 'Name', type: 'text' }] } as unknown as Table
const row = (id: string, more: Partial<Row> = {}): Row => ({ id, table: 'goods', order: 1, values: { name: id, price: 20, photo: ['p'], code: `C-${id}` }, by: 'me', at: 0, made: 0, lots: { by: 'first', at: 0, on: '2027-01-01' } as Row['lots'], ...more })
const seller = (id: string): Row => ({ id, table: 'sellers', order: 1, values: { name: id }, by: 'me', at: 0, made: 0 })
const list = (who: string, lines: Partial<SupplyLine>[], more: Partial<Supply> = {}): Supply => ({ id: `list-${who}`, name: `${who} list`, seller: who, way: 'file', currency: 'EUR', map: {}, lines: lines.map((one) => ({ code: 'x', name: 'x', ...one })), read: NOW - HOUR, reads: [], changes: [], by: 'me', at: 1, ...more }) as Supply
const pair = (who: string, code: string, to: string): Pair => ({ id: pairId(who, code), seller: who, code, steps: [{ id: 's', to: 'held', row: to, how: 'hand', by: 'me', at: 1 }] }) as unknown as Pair
const batch = (of: string, n: number) => ({ batch: { id: `b-${of}`, row: of, code: '', came: '2027-01-01', by: 'me', at: 0 } as Batch, trip: { id: `t-${of}`, row: of, batch: `b-${of}`, do: 'in', n, on: '2027-01-01', at: 0, by: 'me' } as Trip })
function open({ house = {}, supply = [list('Quay', [{ code: 'Q1', left: 8, price: 700 }])], pairs = [pair('Quay', 'Q1', 'pan')], pan = {}, ...more }: { house?: Partial<House>; supply?: Supply[]; pairs?: Pair[]; pan?: Partial<Row> } & Omit<Partial<Held>, 'house' | 'supply'> = {}) {
  const held = bare({ name: 'Shop', currency: 'EUR' }), mug = batch('mug', 2)
  return new Box(memorySource(), { ...held, house: [{ ...held.house![0]!, sellsTheirs: true, ...house }], table: [GOODS, SELLERS], row: [row('pan', pan), row('mug'), seller('Quay'), seller('Mill'), seller('Kiln')], batch: [mug.batch], trip: [mug.trip], supply, pair: pairs, ...more })
}
const stand = (box: Box, id = 'pan') => goodsIn(box).products.flatMap((one) => one.variants).find((one) => one.id === id)!
const order = (box: Box, lines: [string, number][], id = 'o1', at = NOW) => { box.put('order', { id, number: `S-${id}`, who: 'Ada', state: 'draft', lines: lines.map(([stock, count], n) => ({ id: `${id}-${n}`, stock, words: stock, count, price: 2000 })), currency: 'EUR', steps: [{ to: 'draft', by: 'me', at }], by: 'me', at } as Order); expect(bring(box, id, 'confirmed')).toBeUndefined() }
const drafts = (box: Box) => box.all('buy').filter((one) => one.sells && one.state === 'draft')

describe('whether it can be sold', () => {
  it('while they have it by a list of today, and at most as many as they say', () => { const one = stand(open()); expect(one).toMatchObject({ state: 'order', theirs: { n: 8 } }); expect(mostOf(one)).toBe(8); expect(stand(open(), 'mug')).toMatchObject({ state: 'in', free: 2 }) })
  it('not where the house never said so, not without a match, not when they have none', () => {
    expect(stand(open({ house: { sellsTheirs: undefined } })).state).toBe('out'); expect(stand(open({ pairs: [] })).state).toBe('out'); expect(stand(open({ supply: [list('Quay', [{ code: 'Q1', left: 0 }])] })).state).toBe('out'); expect(stand(open({ supply: [list('Quay', [{ code: 'Q1', has: false }])] })).state).toBe('out')
  })
  it('not by a list older than a day, one that is off, or one with prices only', () => {
    const at = (more: Partial<Supply>) => stand(open({ supply: [list('Quay', [{ code: 'Q1', left: 8 }], more)] })).state
    expect([at({ read: NOW - 24 * HOUR }), at({ read: NOW - 24 * HOUR - 1 }), at({ read: undefined }), at({ off: true } as Partial<Supply>), at({ prices: true } as Partial<Supply>)]).toEqual(['order', 'out', 'out', 'out', 'out'])
  })
  it('a list that says only that they have it sets no most', () => { const one = stand(open({ supply: [list('Quay', [{ code: 'Q1', has: true }])] })); expect(one.theirs).toEqual({}); expect(mostOf(one)).toBe(20) })
  it('treats an empty quantity and blank status as unknown, never advertising 5, while preserving explicit in-stock and always', () => {
    const parsed = readSheet({ cells: [['Code', 'Name', 'Qty', 'Status', 'Price'], ['Q1', 'Pan', '', '', '7.00'], ['Q2', 'Pot', '', 'In stock', '8.00']] }, { currency: 'EUR' })
    expect('wrong' in parsed).toBe(false)
    if ('wrong' in parsed) throw new Error(parsed.wrong)
    expect(parsed.prices).toBe(false)
    const blankLine = parsed.lines.find((one) => one.code === 'Q1')!, inStockLine = parsed.lines.find((one) => one.code === 'Q2')!
    expect(blankLine.left).toBeUndefined(); expect(blankLine.has).toBeUndefined()
    expect(inStockLine.left).toBeUndefined(); expect(inStockLine.has).toBe(true)
    const blankBox = open({ supply: [list('Quay', [blankLine], { prices: parsed.prices })] })
    expect(stand(blankBox).state).toBe('out')
    expect(fromThem(blankBox, blankBox.one('house', 'house'), blankBox.one('row', 'pan')!, offersIn(blankBox, NOW))).toBeUndefined()
    expect(Object.fromEntries(offersFor(blankBox, { price: 'price', keep: 2 }).map((one) => [one.id, one.n]))).toEqual({ pan: 0, mug: 0 })
    // Positive side: explicit "in stock" still advertises 5, and row.theirs === 'always' still advertises 5.
    const inBox = open({ supply: [list('Quay', [inStockLine], { prices: parsed.prices })], pairs: [pair('Quay', 'Q2', 'pan')] })
    expect(stand(inBox).state).toBe('order')
    expect(Object.fromEntries(offersFor(inBox, { price: 'price', keep: 2 }).map((one) => [one.id, one.n]))).toEqual({ pan: 5, mug: 0 })
    const alwaysBox = open({ pan: { theirs: 'always' }, supply: [list('Quay', [blankLine], { prices: parsed.prices })] })
    expect(stand(alwaysBox).state).toBe('order')
    expect(Object.fromEntries(offersFor(alwaysBox, { price: 'price', keep: 2 }).map((one) => [one.id, one.n]))).toEqual({ pan: 5, mug: 0 })
  })
  it('what is bought from them since their list was read is not there twice', () => {
    const box = open(); order(box, [['pan', 6]]); buyTheirs(box); expect(stand(box).theirs).toEqual({ n: 2 }); order(box, [['pan', 2]], 'o2'); buyTheirs(box); expect(stand(box).state).toBe('out')
  })
})
describe('the switch on a product', () => {
  it('beats every rule, both ways', () => {
    expect(stand(open({ pan: { theirs: 'never' } })).state).toBe('out'); expect(stand(open({ pan: { theirs: 'always' }, house: { sellsTheirs: undefined }, supply: [] })).state).toBe('order')
    expect(fromThem(open(), { sellsTheirs: true }, { id: 'pan', theirs: 'never' }, offersIn(open(), NOW))).toBeUndefined()
  })
  it('tells other shops the larger of ours and five, and by the rule never more than they have', () => {
    expect([toldOf(3, { theirs: 'always' }, {}), toldOf(9, { theirs: 'always' }, {}), toldOf(0, {}, { n: 2 }), toldOf(0, {}, { n: 80 }), toldOf(0, {}, {}), toldOf(1, {}, { n: 80 }), toldOf(0, {}, undefined)]).toEqual([5, 9, 2, 5, 5, 1, 0])
    const n = (box: Box) => Object.fromEntries(offersFor(box, { price: 'price', keep: 2 }).map((one) => [one.id, one.n])); expect(n(open())).toEqual({ pan: 5, mug: 0 }); expect(n(open({ pan: { theirs: 'never' } }))).toEqual({ pan: 0, mug: 0 })
  })
})
describe('who it is bought from', () => {
  const offer = (who: string, more: Partial<TheirOffer> = {}): TheirOffer => ({ seller: who, who, code: who, at: 0, read: NOW, ...more }), pick = (some: TheirOffer[], need: number, last?: string) => { const one = pickFrom(some, need, last)!; return [one.offer.seller, one.by, one.of] }
  it('who has it, has enough, is the cheapest, brought it last, stands first', () => {
    expect(pick([offer('A', { left: 1, cents: 900 })], 5)).toEqual(['A', 'only', 1]); expect(pick([offer('A', { left: 1, cents: 1 }), offer('B', { left: 5, cents: 900 })], 5)).toEqual(['B', 'enough', 2])
    expect(pick([offer('A', { cents: 900 }), offer('B', { left: 9, cents: 899 }), offer('C')], 5)).toEqual(['B', 'price', 3]); expect(pick([offer('A', { cents: 900 }), offer('B', { cents: 900 })], 1, 'B')).toEqual(['B', 'last', 2]); expect(pick([offer('A', { cents: 900, at: 2 }), offer('B', { cents: 900, at: 1 })], 1, 'C')).toEqual(['B', 'list', 2])
  })
  it('where nobody has enough, everybody who has some stays in', () => { expect(pick([offer('A', { left: 1, cents: 900 }), offer('B', { left: 2, cents: 800 })], 5)).toEqual(['B', 'price', 2]); expect(pickFrom([], 1)).toBeUndefined() })
  it('a price in other money counts at the rate of the day, and without a rate it comes last', () => {
    const two = (rates: House['rates']) => offersIn(open({ house: { rates }, supply: [list('Quay', [{ code: 'Q1', has: true, price: 700 }]), list('Mill', [{ code: 'M1', has: true, price: 800 }], { currency: 'USD' })], pairs: [pair('Quay', 'Q1', 'pan'), pair('Mill', 'M1', 'pan')] }), NOW).get('pan')!
    expect(two(undefined).map((one) => one.cents)).toEqual([700, undefined]); const rate = { id: 'r', currency: 'USD', rate: '0.5', per: 'theirs', from: '2027-01-01', by: 'me', at: 1 } as unknown as NonNullable<House['rates']>[number]; expect(pickFrom(two([rate]), 1)!.offer).toMatchObject({ seller: 'Mill', cents: 400 })
  })
})
describe('the draft that hangs on the order', () => {
  it('is written once, for what the order lacks, in the name of who said yes, and orders nothing', () => {
    const box = open(); order(box, [['pan', 3], ['mug', 1]]); expect(buyTheirs(box)).toBe(1); expect(buyTheirs(box)).toBe(0); const [buy, ...rest] = drafts(box)
    expect(rest).toEqual([]); expect(buy).toMatchObject({ order: 'o1', from: 'Quay', state: 'draft', sells: { by: 'only', of: 1 }, by: 'me' }); expect(buy!.placed).toBeUndefined(); expect(buy!.lines.map(({ stock, count, price }) => [stock, count, price])).toEqual([['pan', 3, 700]])
    expect(isAwaited(buy!)).toBe(false); expect(asksFor('en').buying(box).map((one) => one.title)).toEqual(['Order from Quay for S-o1?'])
  })
  it('a yes makes it awaited; taking it in fills the order, and keeps it for that one', () => {
    const box = open(); order(box, [['pan', 3]]); buyTheirs(box); const id = drafts(box)[0]!.id; expect(yesNight(box, id)).toBeUndefined(); expect(isAwaited(box.one('buy', id)!)).toBe(true); expect(buyTheirs(box)).toBe(0)
    expect(receive(box, id)).toBeUndefined(); expect(keptFor(box, 'pan', 'o1')).toBe(3); expect(buyTheirs(box)).toBe(0); expect(stand(box).free).toBe(0); expect(receive(box, id)).toEqual({ why: 'state' })
  })
  it('follows the order until the yes, and goes with it', () => {
    const box = open(); order(box, [['pan', 3]]); buyTheirs(box); const had = box.one('order', 'o1')!; box.patch('order', 'o1', { lines: [{ ...had.lines[0]!, count: 2 }] }); expect(buyTheirs(box)).toBe(1); expect(drafts(box)[0]!.lines[0]!.count).toBe(2)
    expect(bring(box, 'o1', 'cancelled')).toBeUndefined(); expect(buyTheirs(box)).toBe(1); expect(drafts(box)).toEqual([]); expect(box.all('buy')[0]!.state).toBe('off')
  })
  it('once it is ordered the order may change, and the purchase stays', () => { const box = open(); order(box, [['pan', 3]]); buyTheirs(box); const id = drafts(box)[0]!.id; place(box, id); bring(box, 'o1', 'cancelled'); expect(buyTheirs(box)).toBe(0); expect(box.one('buy', id)!.state).toBe('draft') })
  it('a no stands: it is not written again, and is left to a hand', () => { const box = open(); order(box, [['pan', 3]]); buyTheirs(box); noNight(box, nightsFor(box)[0]!.id); expect(buyTheirs(box)).toBe(0); expect(drafts(box)).toEqual([]); expect(shortFor(box, box.one('order', 'o1')!)).toHaveLength(1) })
  it('two orders do not count on the same piece of the shelf', () => {
    const box = open({ supply: [list('Quay', [{ code: 'Q2', left: 8, price: 100 }])], pairs: [pair('Quay', 'Q2', 'mug')] }); order(box, [['mug', 2]]); order(box, [['mug', 1]], 'o2', NOW + 1); buyTheirs(box); expect(drafts(box).map((one) => [one.order, one.lines[0]!.count])).toEqual([['o2', 1]])
  })
  it('one for each supplier, and nothing where nobody is known to have it', () => {
    const box = open({ supply: [list('Quay', [{ code: 'Q1', left: 8, price: 700 }]), list('Mill', [{ code: 'M1', left: 8, price: 90 }])], pairs: [pair('Quay', 'Q1', 'pan'), pair('Mill', 'M1', 'mug')] }); order(box, [['pan', 1], ['mug', 5]]); buyTheirs(box)
    expect(drafts(box).map((one) => [one.from, one.lines[0]!.stock, one.lines[0]!.count]).sort()).toEqual([['Mill', 'mug', 3], ['Quay', 'pan', 1]])
    const none = open({ pan: { theirs: 'always' }, supply: [] }); order(none, [['pan', 1]]); expect(buyTheirs(none)).toBe(0); expect(shortFor(none, none.one('order', 'o1')!)).toHaveLength(1)
  })
  it('an order nobody said yes to buys nothing', () => { const box = open(); box.put('order', { id: 'd', number: 'S-d', who: 'Ada', state: 'draft', lines: [{ id: 'l', stock: 'pan', words: 'pan', count: 1, price: 1 }], currency: 'EUR', steps: [], by: 'me', at: 1 } as unknown as Order); expect(buyTheirs(box)).toBe(0) })
})

describe('a shop with a reviewed supplier policy', () => {
  const read = (box: Box, policy: Policy = stockDefaults, id = 'pan') =>
    goodsIn(box, { availability: policy }).of.get(id)!.variants.find(v => v.id === id)!
  const source = (left: number, more: Partial<Supply> = {}) => open({ supply: [list('Quay', [{ code: 'Q1', left }], more)] })
  it('uses the exact free shelf count before any supplier and takes the largest safe offer without adding them', () => {
    const box = open({ supply: [list('Quay', [{ code: 'Q1', left: 3 }]), list('Mill', [{ code: 'M1', left: 15 }])],
      pairs: [pair('Quay', 'Q1', 'pan'), pair('Mill', 'M1', 'pan')] })
    expect(read(box)).toMatchObject({ state: 'in', free: 10, supply: { source: 'supplier' } })
    expect(mostOf(read(box, { ...stockDefaults, cap: 30 }))).toBe(14)
    expect(read(box, { ...stockDefaults, seller: 'Quay' }).free).toBe(2)
    expect(read(box, { ...stockDefaults, brand: 'Elsewhere' }).state).toBe('out')
    expect(read(box, stockDefaults, 'mug')).toMatchObject({ free: 2, supply: { source: 'own' } })
  })
  it('distinguishes confirmed availability, absent stock, uncertain counts and expired lists', () => {
    const say = (has?: boolean) => read(open({ supply: [list('Quay', [{ code: 'Q1', has }])] }))
    expect(say(true).free).toBe(5)
    expect(say(false).state).toBe('out')
    expect(read(source(0)).state).toBe('out')
    expect(read(open({ supply: [list('Quay', [])] })).state).toBe('out')
    for (const one of [say(), read(source(1)), read(source(50, { read: NOW - 25 * HOUR })), read(source(10, { read: undefined }))]) {
      expect(one).toMatchObject({ state: 'order', free: 0, supply: { source: 'ask' } })
      expect(canBuy(one)).toBe(false)
    }
  })
  it('deducts supplier commitments before holding anything back', () => {
    const box = open()
    order(box, [['pan', 6]]); buyTheirs(box)
    expect(read(box).free).toBe(1)
  })
  it('honours and clears a manual decision even with stock of our own', () => {
    const box = open()
    const set = (mode: 'in' | 'ask' | 'out') => read(box, { ...stockDefaults, days: 4, locks: { mug: { mode, at: NOW, by: 'me' } } }, 'mug')
    expect(set('out').state).toBe('out')
    expect(set('in').free).toBe(5)
    expect(set('ask').supply?.askDays).toBe(4)
    expect(read(box, stockDefaults, 'mug').free).toBe(2)
  })
  it('rejects an invalid limit, a forged decision or a preview whose quantities have moved', () => {
    const box = open(), policy = { ...stockDefaults, reviewed: stockReview(box, stockDefaults).reviewed }
    expect(stockReviewed(box, policy, undefined, 'me')).toBe(true)
    expect(stockReviewed(box, { ...policy, cap: -1 }, undefined, 'me')).toBe(false)
    expect(stockReviewed(box, { ...policy, locks: { pan: { mode: 'out', at: NOW, by: 'someone' } } }, undefined, 'me')).toBe(false)
    box.patch('supply', 'list-Quay', { lines: [] })
    expect(stockReviewed(box, policy, undefined, 'me')).toBe(false)
  })
})
