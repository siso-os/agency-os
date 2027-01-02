// @vitest-environment jsdom
// Buying, where such a thing goes wrong: a cent lost between the lines, a debt paid twice, goods taken back that are gone, a price that whoever counts
// the boxes should not see, and a purchase changed after it is on the shelf.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Buy, BuyLine, Lot, Order, Row, Table } from '../workspace/src/base/model.ts'
import { isKept } from '../workspace/src/order-rules/acts.ts'
import { askFor, cancel, giveTo, leftOf, nextNumber, putRight, receive, shortFor, today, writeBuy } from '../workspace/src/buying/acts.ts'
import { whatIs } from '../workspace/src/base/code.ts'
import { lastCost, sellersOf, thingsOf } from '../workspace/src/buying/find.ts'
import { asksBy, canAsk, owedOn, partWrong } from '../workspace/src/buying/owed.ts'
import { costs, hundredths, lineSum, sharesOf, sumOf } from '../workspace/src/buying/sums.ts'
import { howLong, tookOf } from '../workspace/src/buying/took.ts'
import { draftOf } from '../workspace/src/roles/ready.ts'
import { asThem } from '../workspace/src/roles/open.ts'
import { mayBuy } from '../workspace/src/buying/use.ts'
import { levelOf, lotsOf } from '../workspace/src/stock/stock.ts'

beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: new Date('2027-03-03T10:00:00') }) })
const base = { by: 'me', at: 0, views: [], icon: 'Table2' }
const GOODS = { ...base, id: 'goods', name: 'Goods', one: 'Thing', order: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'In stock', type: 'number' }, { id: 'price', name: 'Price', type: 'money', currency: 'EUR' }, { id: 'code', name: 'Code', type: 'text' }, { id: 'from', name: 'From', type: 'link', to: 'sellers' }], stock: { field: 'here', from: 'from', moves: [] }, sell: { price: 'price', code: 'code' } } as unknown as Table
const SELLERS = { ...base, id: 'sellers', name: 'Suppliers', one: 'Supplier', order: 2, fields: [{ id: 'name', name: 'Name', type: 'text' }] } as unknown as Table
const row = (id: string, table: string, values: Row['values'], more: Partial<Row> = {}): Row => ({ id, table, order: 1, values: { name: id, ...values }, by: 'me', at: Date.now(), made: Date.now(), ...more })
const open = (more: Row[] = []) => new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'EUR' }), table: [GOODS, SELLERS], row: [row('Mug', 'goods', { code: '4006381333931', from: ['Kiln'] }), row('Pan', 'goods', { code: '20001', from: ['Kiln'] }), row('Kiln', 'sellers', {}), row('Quay', 'sellers', {}), ...more] })
const line = (stock: string, count: number, price?: number, more: Partial<BuyLine> = {}): BuyLine => ({ id: `${stock}-${count}`, stock, words: stock, count, ...(price === undefined ? {} : { price }), ...more })
const buy = (box: Box, lines: BuyLine[], more: Partial<Buy> = {}) => writeBuy(box, { from: 'Kiln', who: 'Kiln', day: today(), lines, ...more })
it('pins new purchases and their posted batch costs to freight rule 2', () => {
  const box = open()
  const draft = buy(box, [line('Mug', 1, 100, { id: 'B' }), line('Pan', 1, 100, { id: 'A' })],
    { extra: 1, tops: [{ id: 'ship', words: 'Freight', by: 'count', cents: 1 }] })
  expect(draft.freightRuleVersion).toBe(2)
  expect(receive(box, draft.id)).toBeUndefined()
  const posted = box.one('buy', draft.id)!
  expect(sharesOf(posted)?.tops[0]?.parts).toEqual([0, 1])
  expect(posted.lines.map(one => lotsOf(box, GOODS, box.one('row', one.stock)!)?.lots.find(lot => lot.batch.id === one.batch)?.batch.cents)).toEqual([100, 101])
})

const level = (box: Box, id: string) => levelOf(box, GOODS, box.one('row', id)!), owed = (box: Box, id: string) => owedOn(box.one('buy', id)!, asksBy(box.all('bill')).get(id), today())

describe('what it comes to', () => {
  it('takes the percentage first and the sum after, to the cent, half a cent up', () => {
    expect(lineSum(line('Mug', 3, 333, { percent: 1250 }))).toBe(874) // 9.99 less 1.25
    expect(lineSum(line('Mug', 3, 333, { percent: 1250, off: 74 }))).toBe(800)
    expect(lineSum(line('Mug', 1.5, 101))).toBe(152)
    expect(lineSum(line('Mug', 3))).toBeNull()
    expect(() => lineSum(line('Mug', 1, 100, { off: 101 }))).toThrow()
  })
  it('reads a percentage as it is typed here and there, and nothing over the whole', () => {
    expect([hundredths('12.5'), hundredths('12,5'), hundredths('100'), hundredths('')]).toEqual([1250, 1250, 10000, 0])
    expect([hundredths('100.01'), hundredths('-1'), hundredths('1.234'), hundredths('ten')]).toEqual([null, null, null, null])
  })
  it('shares the van and what came off all of it by what each line is worth, and loses no cent', () => {
    const one = { lines: [line('Mug', 1, 100), line('Pan', 1, 100), line('Lid', 1, 100)], extra: 100 }, each = costs(one)
    expect(each.reduce((n, cents) => n! + cents!, 0)).toBe(sumOf(one).all); expect(each).toEqual([134, 133, 133])
    expect(costs({ lines: [line('Mug', 2, 0), line('Pan', 1, 0)], extra: 300 })).toEqual([100, 100]) // free goods share by how many they are
    expect(costs({ lines: [line('Mug', 2)], extra: 300 })).toEqual([undefined])
  })
})

describe('taking it in', () => {
  it('puts every line on the shelf at what it cost in the end, once', () => {
    const box = open(), one = buy(box, [line('Mug', 10, 500), line('Pan', 5, 1000)], { extra: 1000 })
    expect(level(box, 'Mug') ?? 0).toBe(0); expect(receive(box, one.id)).toBeUndefined()
    expect([level(box, 'Mug'), level(box, 'Pan')]).toEqual([10, 5]); expect(lastCost(box, GOODS, box.one('row', 'Mug')!)).toBe(550)
    expect(receive(box, one.id)).toEqual({ why: 'state' }); expect(level(box, 'Mug')).toBe(10)
    // Two batches of one moment stand in either order.
    expect(lotsOf(box, GOODS, box.one('row', 'Mug')!)!.lots.find((each) => each.batch.code)!.batch).toMatchObject({ code: one.number, from: 'Kiln', cents: 550 })
  })
  it('takes nothing at all when one line cannot come in', () => {
    const box = open(), one = buy(box, [line('Mug', 10, 500), line('Gone', 1, 1)]), none = buy(box, [])
    expect(receive(box, one.id)).toMatchObject({ why: 'gone' }); expect(level(box, 'Mug') ?? 0).toBe(0); expect(box.one('buy', one.id)!.state).toBe('draft')
    expect(receive(box, none.id)).toEqual({ why: 'lines' }); expect(receive(box, buy(box, [line('Mug', 0, 1)]).id)).toMatchObject({ why: 'count' })
  })
  it('is one step to undo', () => {
    const box = open(), one = buy(box, [line('Mug', 10, 500), line('Pan', 5, 1000)]); receive(box, one.id); box.undo()
    expect(box.one('buy', one.id)!.state).toBe('draft'); expect(level(box, 'Mug') ?? 0).toBe(0); expect(level(box, 'Pan') ?? 0).toBe(0)
  })
  it('takes goods nobody has priced yet, and says nothing of what they cost', () => { const box = open(), one = buy(box, [line('Mug', 4)]); expect(receive(box, one.id)).toBeUndefined(); expect(level(box, 'Mug')).toBe(4); expect(lastCost(box, GOODS, box.one('row', 'Mug')!)).toBeUndefined() })
  it('refuses serial numbers differing only by repeated spaces before writing anything, and accepts distinct serials', () => {
    const box = open()
    box.patch('row', 'Mug', { lots: { by: 'first', pieces: true, at: 0, on: '2027-01-01' } })
    const dupInside = buy(box, [line('Pan', 3, 1000), line('Mug', 2, 500, { codes: ['SN 1', 'SN  1'] })])
    expect(receive(box, dupInside.id)).toMatchObject({ why: 'twice' })
    expect(box.one('buy', dupInside.id)!.state).toBe('draft')
    expect(level(box, 'Pan') ?? 0).toBe(0)
    expect(level(box, 'Mug') ?? 0).toBe(0)
    expect(box.all('piece')).toHaveLength(0)
    // Positive side: distinct serials go in cleanly.
    const good = buy(box, [line('Mug', 2, 500, { codes: ['SN 1', 'SN 2'] })])
    expect(receive(box, good.id)).toBeUndefined()
    expect(box.one('buy', good.id)!.state).toBe('in')
    expect(level(box, 'Mug')).toBe(2)
    expect(box.all('piece')).toHaveLength(2)
    // Duplicate against an existing serial differing only by repeated spaces is refused with zero partial writes.
    const dupExisting = buy(box, [line('Pan', 1, 1000), line('Mug', 1, 500, { codes: ['SN  1'] })])
    expect(receive(box, dupExisting.id)).toMatchObject({ why: 'twice' })
    expect(box.one('buy', dupExisting.id)!.state).toBe('draft')
    expect(level(box, 'Pan') ?? 0).toBe(0)
    expect(level(box, 'Mug')).toBe(2)
  })
})

describe('what is owed', () => {
  it('asks once for each supplier, and never for more than is owed', () => {
    const box = open(), a = buy(box, [line('Mug', 10, 500)]), b = buy(box, [line('Pan', 1, 1000)], { paid: { cents: 400, way: 'cash' } }), c = buy(box, [line('Pan', 1, 700)], { from: 'Quay', who: 'Quay' }); for (const one of [a, b, c]) receive(box, one.id)
    expect(owed(box, b.id)).toMatchObject({ all: 1000, paid: 400, owes: 600, waits: 0 })
    expect(askFor(box, [{ id: a.id, amount: 5000 }, { id: b.id, amount: 9999 }])).toEqual([]); expect(askFor(box, [{ id: a.id, amount: 100 }, { id: a.id, amount: 100 }])).toEqual([]); expect(box.all('bill')).toHaveLength(0) // a list that is not as it was read asks for nothing at all
    const bills = askFor(box, [{ id: a.id, amount: 5000 }, { id: b.id, amount: 600 }, { id: c.id, amount: 700 }])
    expect(bills.map((one) => [one.who, one.way, one.state, one.lines.map((each) => each.price)])).toEqual([['Kiln', 'out', 'sent', [5000, 600]], ['Quay', 'out', 'sent', [700]]])
    expect(canAsk(owed(box, a.id))).toBe(false); expect(askFor(box, [{ id: a.id, amount: 5000 }])).toEqual([])
    box.patch('bill', bills[0]!.id, { state: 'paid' }); expect(owed(box, a.id)).toMatchObject({ paid: 5000, owes: 0 })
    box.patch('bill', bills[1]!.id, { state: 'void' }); expect(owed(box, c.id)).toMatchObject({ owes: 700, waits: 0 }) // refused: the debt is as it was
  })
  it('owes nothing for a draft, and is late from the day after', () => {
    const box = open(), one = buy(box, [line('Mug', 1, 500)], { due: '2027-03-01' }); expect(owed(box, one.id)).toMatchObject({ owes: 0, late: 0 }); receive(box, one.id); expect(owed(box, one.id).late).toBe(2)
    expect(owedOn({ ...box.one('buy', one.id)!, due: today() }, [], today()).late).toBe(0)
  })
  it('knows a part from too much', () => expect([partWrong(null, 5), partWrong(0, 5), partWrong(6, 5), partWrong(5, 5)]).toEqual(['empty', 'empty', 'over', null]))
})

describe('taking it back', () => {
  it('takes the goods off the shelf and the request with them, while all of it is there', async () => {
    const box = open(), one = buy(box, [line('Mug', 10, 500)]), two = buy(box, [line('Pan', 2, 100)]); receive(box, one.id); receive(box, two.id); const [bill] = askFor(box, [{ id: one.id, amount: 5000 }, { id: two.id, amount: 200 }])
    expect(cancel(box, one.id, 'Never came')).toBeUndefined(); expect(level(box, 'Mug')).toBe(0); expect(box.one('buy', one.id)!.steps.at(-1)).toMatchObject({ to: 'off', why: 'Never came' })
    // The paper that was sent stays as it was; the other purchase in it is asked for again.
    expect(await isKept(box)).toBe(true); expect(box.one('bill', bill!.id)).toMatchObject({ lines: [{ buy: one.id }, { buy: two.id }], state: 'void', no: { why: one.number } }); expect(askFor(box, [{ id: two.id, amount: 200 }])).toHaveLength(1)
  })
  it('refuses once a piece has gone or somebody agreed to the money', async () => {
    const { goOut } = await import('../workspace/src/stock/goods.ts'), box = open(), one = buy(box, [line('Mug', 10, 500)]), two = buy(box, [line('Pan', 2, 100)]); receive(box, one.id); receive(box, two.id)
    goOut(box, 'Mug', 1, { any: true }); expect(leftOf(box, box.one('buy', one.id)!.lines[0]!)).toBe(9); expect(cancel(box, one.id)).toMatchObject({ why: 'sold' }); expect(level(box, 'Mug')).toBe(9)
    const [bill] = askFor(box, [{ id: two.id, amount: 200 }]); box.patch('bill', bill!.id, { yes: { by: 'boss', at: 1 } }); expect(cancel(box, two.id)).toEqual({ why: 'paid' })
  })
})

describe('putting it right', () => {
  it('changes the price, keeps what it was with the reason, and the shelf costs the new one', () => {
    const box = open(), one = buy(box, [line('Mug', 10, 500)]); receive(box, one.id); const lines = [{ ...box.one('buy', one.id)!.lines[0]!, price: 450 }], id = lines[0]!.id
    expect(putRight(box, one.id, { lines }, ' ')).toEqual({ why: 'state' }) // not without a reason
    expect(putRight(box, one.id, { lines, bill: 'A1' }, 'Typed wrong')).toBeUndefined()
    expect(box.one('buy', one.id)).toMatchObject({ bill: 'A1', lines: [{ price: 450, count: 10 }], fixes: [{ why: 'Typed wrong', was: { prices: { [id]: 500 } } }] }); expect(lastCost(box, GOODS, box.one('row', 'Mug')!)).toBe(450); expect(level(box, 'Mug')).toBe(10)
  })
  it('gives only a draft to somebody else', () => { const box = open(), one = buy(box, [line('Mug', 1, 1)]); giveTo(box, one.id, 'Quay', 'Quay'); expect(box.one('buy', one.id)!.who).toBe('Quay'); receive(box, one.id); giveTo(box, one.id, 'Kiln', 'Kiln'); expect(box.one('buy', one.id)!.who).toBe('Quay') })
})

describe('what an order waits for', () => {
  const order = (lines: [string, number][], state: Order['state'] = 'confirmed') => ({ id: 'o', number: '7', who: 'Ann', currency: 'EUR', state, steps: [], by: 'me', at: 1, lines: lines.map(([stock, count], n) => ({ id: `${n}`, words: stock, count, price: 1, tax: '0', stock })) }) as unknown as Order
  it('buys only what is short, from whom it is usually bought, and once', () => {
    const box = open(), had = buy(box, [line('Mug', 3, 500)]); receive(box, had.id); const wants = order([['Mug', 5], ['Pan', 0]])
    const [heap, ...rest] = shortFor(box, wants); expect(rest).toEqual([]); expect(heap).toMatchObject({ from: 'Kiln', lines: [{ stock: 'Mug', count: 2, price: 500 }] })
    buy(box, heap!.lines, { order: 'o' }); expect(shortFor(box, wants)).toEqual([]); expect(shortFor(box, order([['Mug', 5]], 'draft'))).toEqual([])
  })
  it('says the usual wait by the one in the middle, not by the slowest', () => {
    expect(tookOf([1, 2, 30])).toEqual({ many: 3, middle: 2, longest: 30 }); expect(tookOf([2, 4]).middle).toBe(3); expect(tookOf([])).toEqual({ many: 0, middle: null, longest: null })
    const day = 86_400_000, one = (n: number, came?: number) => ({ id: `${n}`, who: 'Kiln', from: 'Kiln', order: 'o', state: came ? 'in' : 'draft', at: day, steps: came ? [{ to: 'in', by: 'me', at: day + came * day }] : [], lines: [] }) as unknown as Buy
    expect(howLong([one(1, 3), one(2)], 0).by).toMatchObject([{ name: 'Kiln', came: 1, waits: 1, middle: 3 }])
  })
})

describe('who sees what', () => {
  it('shows whoever counts the boxes the goods and never a price', () => {
    const box = open(), one = buy(box, [line('Mug', 10, 500, { off: 10 })], { extra: 1000, paid: { cents: 77, way: 'cash' } }); box.put('role', { ...draftOf(box, 'warehouse', false), id: 'w', order: 1, by: 'me', at: 1 })
    const theirs = asThem(box, { role: 'w' })!.box, seen = theirs.one('buy', one.id)!
    expect(seen.lines).toMatchObject([{ stock: 'Mug', count: 10 }]); expect(JSON.stringify({ ...seen, id: '', at: 0, steps: [] })).not.toMatch(/500|1000|77/); expect(mayBuy(theirs)).toEqual({ money: false, owed: false, write: true, sales: true, pay: false }); expect(mayBuy(box)).toEqual({ money: true, owed: true, write: true, sales: true, pay: true })
    expect(sellersOf(theirs).map((each) => each.name)).toEqual(['Kiln', 'Quay']) // whoever takes goods in says whose they are
    // Whoever keeps the books pays suppliers without a right to change the goods; reading the bills is not enough.
    const books = (id: string, bills: Lot) => { box.put('role', { id, name: id, icon: 'Calculator', order: 3, by: 'me', at: 1, opens: ['buying'], parts: { bills }, tables: {}, rest: { sees: 'all' } }); return mayBuy(asThem(box, { role: id })!.box) }
    expect(books('b-full', { sees: 'all', add: true })).toEqual({ money: true, owed: true, write: false, sales: false, pay: true }); expect(books('b-read', { sees: 'all' })).toEqual({ money: true, owed: true, write: false, sales: false, pay: false })
    // Column-level hidden cost also hides buying money fields
    box.patch('table', GOODS.id, { fields: [...GOODS.fields, { id: 'cost', name: 'Cost', type: 'money', currency: 'EUR' }], stock: { ...GOODS.stock!, cost: 'cost' } })
    box.put('role', { id: 'w-col', name: 'Column blind', icon: 'Warehouse', order: 2, by: 'me', at: 1, opens: ['buying'], parts: {}, tables: { goods: { sees: 'all', add: true, change: true, columns: { cost: 'hidden' } } } })
    expect(mayBuy(asThem(box, { role: 'w-col' })!.box)).toEqual({ money: false, owed: false, write: true, sales: true, pay: false })
  })
})

describe('finding', () => {
  it('knows a thing by what the scanner read, and counts on from the last number', () => {
    const box = open(), things = thingsOf(box); expect(things.map((one) => one.id).sort()).toEqual(['Mug', 'Pan']); expect(whatIs(things, ' 4006381333931 ')).toMatchObject({ one: { id: 'Mug' } }); expect([whatIs(things, '1'), whatIs(things, '')]).toEqual([{ none: true }, { none: true }])
    expect(nextNumber([])).toBe('P000001'); expect(nextNumber([{ number: 'P000009' }, { number: 'P000100' }])).toBe('P000101')
  })
})
