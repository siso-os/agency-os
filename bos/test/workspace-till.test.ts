// The till, where it goes wrong: a cent lost between the receipt and the drawer, a sale pressed twice or sold on two tills, a day that changes after it
// was counted, a price somebody may not change, and a line that drops with the customer waiting.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { asksFor } from '../workspace/src/asks.ts'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { Away, type Change, type Drawer, type Held, type Person, type Role, type Row, type Table, type TillId, type TillReceipt } from '../workspace/src/base/model.ts'
import { ordersToday } from '../workspace/src/hands/orders.ts'
import { lastDays, tillToday, wholeDrawer } from '../workspace/src/hands/till.ts'
import { turnBack } from '../workspace/src/order-rules/acts.ts'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { basisPoints, defaults, priceStop, sellingStop, signDiscount } from '../workspace/src/order-rules/selling.ts'
import { potFor } from '../workspace/src/order-rules/pay.ts'
import { stopSays } from '../workspace/src/order-rules/say.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { levelOf } from '../workspace/src/stock/stock.ts'
import { place, quote, sumFor, wrongDraft } from '../workspace/src/chatorder/acts.ts'
import { emptyDraft, setAside, takeUp } from '../workspace/src/chatorder/draft.ts'
import { addBuyer, buyersOf, peopleTables } from '../workspace/src/customers/who.ts'
import { backing, closeDrawer, exchange, giveBack, hold, lastCount, letGo, moveCash, openDrawer, recall, sell, takeRest } from '../workspace/src/till/acts.ts'
import { add, again, change, emptyBasket, least, manyIn, totalOf, type Basket } from '../workspace/src/till/basket.ts'
import { countNotes, notesOf, quickNotes, roundTo } from '../workspace/src/till/cash.ts'
import { wrongTrade } from '../workspace/src/trade/stops.ts'
import { after } from '../workspace/src/debts/limit.ts'
import { counted, dayOf, differs, expectedIn, openAt } from '../workspace/src/till/drawer.ts'
import { commitCount, tilesOf, findCode, goodsOf, groupsOf, lineFor } from '../workspace/src/till/goods.ts'
import { checkout, tillStorage, keptAll, looseMany, putIn, sendKept, throwAway, type Sale } from '../workspace/src/till/kept.ts'
import { takeCash, type Part } from '../workspace/src/till/pay.ts'
import { slipOf } from '../workspace/src/till/slip.ts'
import { exam, house, open, sit, strict } from './exam/till.ts'

const folders: string[] = [], opened: Served[] = []
/** A browser that remembers, and hears when the line is back. */
const pockets = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (key: string) => pockets.get(key) ?? null, setItem: (key: string, value: string) => { pockets.set(key, value) }, removeItem: (key: string) => { pockets.delete(key) }, clear: () => { pockets.clear() } })
vi.stubGlobal('window', new EventTarget())
beforeEach(async () => {
  // It holds what it was given, as the browser's own does: a till that cannot find a refused sale there takes it that another page has brought it in.
  const rows = new Map<string, Sale>()
  vi.spyOn(tillStorage, 'pending').mockImplementation(async () => structuredClone([...rows.values()]))
  vi.spyOn(tillStorage, 'append').mockImplementation(async (one) => { if (rows.has(one.idempotencyKey)) return false; rows.set(one.idempotencyKey, structuredClone(one)); return true })
  vi.spyOn(tillStorage, 'ack').mockImplementation(async (key) => { rows.delete(key) })
  vi.spyOn(tillStorage, 'amend').mockImplementation(async (one) => { if (!rows.has(one.idempotencyKey)) throw new DOMException('gone', 'AbortError'); rows.set(one.idempotencyKey, structuredClone(one)) })
  setLocale('en'); for (const one of keptAll()) await throwAway(one.scope!); localStorage.clear() })
afterEach(async () => { vi.restoreAllMocks(); for (const os of opened.splice(0)) await os.close().catch(() => {}); for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true }) })
const cash = (amount: number, given = amount): Part[] => [{ way: 'cash', amount, given }], card = (amount: number): Part[] => [{ way: 'card', amount }]
const well = <T,>(one: T | string): T => { if (typeof one === 'string') throw new Error(one); return one }

describe('the till exam', () => {
  it('has forty sales', () => { expect(exam.sales).toHaveLength(40) })
  for (const one of exam.sales) it(`${one.n}: ${one.what}`, async () => { expect(await sit(one)).toEqual([]) })
  it('is one day on two tills, all of it in one book', async () => {
    const box = house(), tills = [await open(box, 'Till 1'), await open(box, 'Till 2')]
    for (const one of exam.sales.filter((each) => !each.currency)) expect(await sit(one, box, tills[one.till - 1])).toEqual([])
    for (const want of exam.days) { const day = dayOf(box, box.one('drawer', tills[want.till - 1]!.id)!); expect([day.sales.length, day.sold, day.tax, day.expected]).toEqual([want.sales, want.sold, want.tax, want.cash]); for (const { way, in: came, back } of day.ways) expect([way, came, back]).toEqual([way, want.took[way] ?? 0, want.back[way] ?? 0]) }
    // Each till numbers its own sales, one after the other, and no two are the same.
    const all = box.all('order').map((one) => one.number); expect(new Set(all).size).toBe(all.length); expect(all).toContain('1-0001'); expect(all).toContain('2-0001')
  })
})

const TEA: Table = { id: 'goods', name: 'Goods', one: 'thing', icon: 'Table2', order: 1, by: 'me', at: 1, views: [], stock: { field: 'left', moves: [] }, sell: { price: 'price', group: 'kind', code: 'code', tax: 'tax', weighed: 'loose', picture: 'photo' },
  fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'kind', name: 'Kind', type: 'choice', options: [{ id: 'hot', label: 'Hot', tone: 'warn' }, { id: 'cold', label: 'Cold', tone: 'info' }] }, { id: 'code', name: 'Code', type: 'text' }, { id: 'tax', name: 'Tax', type: 'percent' }, { id: 'loose', name: 'By weight', type: 'check' }, { id: 'photo', name: 'Photo', type: 'picture' }, { id: 'left', name: 'Left', type: 'number' }] }
const good = (id: string, order: number, values: Record<string, unknown>): Row => ({ id, table: 'goods', order, values, by: 'me', at: 1, made: 1 })
const GOODS = [good('tea', 1, { name: 'Tea', price: 2.8, kind: 'hot', code: '5012345678900', tax: 20, left: 3 }), good('ice', 2, { name: 'Iced tea', price: 3.1, kind: 'cold', tax: 20 }), good('leaf', 3, { name: 'Loose leaf', price: 48, kind: 'hot', code: '00417', loose: true, tax: 0 }), good('gift', 4, { name: 'A gift', kind: 'cold' }), good('gone', 5, { name: 'Old', price: 1 })]
GOODS[4]!.bin = 1
const shop = () => strict({ ...bare({ name: 'Shop', currency: 'GBP' }), table: [TEA], row: GOODS } as Held)
const basketOf = (box: Box, ...ids: string[]): Basket => ids.reduce((all, id) => add(all, lineFor(goodsOf(box).find((one) => one.id === id)!)), emptyBasket(true))

describe('what the counter sells', () => {
  it('groups only visible variants and leaves the exact option for scanning', () => {
    const [a, b] = goodsOf(shop()), family = { key: 'tea', name: 'Tea' }
    const options = [{ ...a!, variantFamily: family, left: -2 }, { ...b!, variantFamily: family, left: 4 }]
    expect(tilesOf(options)).toMatchObject([{ name: 'Tea', left: 4, price: 280, options }])
    expect(tilesOf(options.map((one, n) => ({ ...one, name: n ? 'Ghế, đỏ' : 'Ghế, xanh' })))[0]?.name).toBe('Ghế')
    expect(tilesOf(options.slice(1))).toEqual([options[1]])
  })
  it('keeps cleared quantities and clamps finished counts to available stock', () => {
    expect(['', '99', '2.7', '0'].map(value => commitCount(value, 3, 5))).toEqual([3, 5, 2, 1])
  })
  it('is what the table says, and the price of the next sale is the price in the table', () => {
    const box = shop(), all = goodsOf(box)
    expect(all.map((one) => [one.name, one.price, one.group, one.tax])).toEqual([['Tea', 280, 'Hot', '20'], ['Iced tea', 310, 'Cold', '20'], ['Loose leaf', 4800, 'Hot', '0'], ['A gift', undefined, 'Cold', '0']])
    expect(groupsOf(all)).toEqual([{ name: 'Hot', tone: 'warn', many: 2 }, { name: 'Cold', tone: 'info', many: 2 }])
    box.patch('row', 'tea', { values: { ...box.one('row', 'tea')!.values, price: 2.95 } }); expect(goodsOf(box)[0]!.price).toBe(295)
  })
  it('knows a code however it is printed, and reads what a scale prints', () => {
    const all = goodsOf(shop()), id = (code: string, scale?: 'weight' | 'price') => { const one = findCode(all, code, scale); return one && [one.good.id, one.count] }
    expect(id(' 5012345678900 ')).toEqual(['tea', undefined]); expect(id('5012345678901')).toBeUndefined(); expect(id('')).toBeUndefined()
    // 21 00417 01250: 1.25 kg, or 12.50 worth of it. The last digit has to be right.
    expect(id('2100417012509')).toEqual(['leaf', 1.25]); expect(id('2100417012505')).toBeUndefined(); expect(id('2199999012502')).toBeUndefined()
    const worth = findCode(all, '2100417012509', 'price')!; expect(totalOf({ lines: [lineFor(worth.good, worth.count)], taxIn: true }).all).toBe(1250)
  })
})

describe('the basket', () => {
  it('counts the same thing again as one more of it, and keeps what differs apart', () => {
    const box = shop(); let one = basketOf(box, 'tea', 'tea', 'ice'); expect(one.lines.map((each) => [each.words, each.count])).toEqual([['Tea', 2], ['Iced tea', 1]]); expect(manyIn(one.lines)).toBe(3)
    one = change(one, one.lines[0]!.id, { note: ' no sugar ' }); expect(one.lines[0]!.note).toBe('no sugar'); one = add(one, lineFor(goodsOf(box)[0]!)); expect(one.lines).toHaveLength(3)
    one = change(one, one.lines[0]!.id, { off: { percent: '0' }, note: ' ' }); expect(one.lines[0]).not.toHaveProperty('off'); expect(one.lines[0]).not.toHaveProperty('note')
    one = least(one, one.lines[0]!.id); expect(one.lines[0]!.count).toBe(1); one = least(one, one.lines[0]!.id); expect(one.lines).toHaveLength(2); expect(change(one, one.lines[0]!.id, { count: 0 }).lines).toHaveLength(1)
  })
  it('finds a product by the number on its box as well as by the code of the house', () => {
    const box = strict({ ...bare({ name: 'Shop', currency: 'GBP' }), table: [{ ...TEA, fields: [...TEA.fields, { id: 'box', name: 'Barcode', type: 'text' }], sell: { ...TEA.sell, barcode: 'box' } }], row: GOODS.map((one) => (one.id === 'tea' ? { ...one, values: { ...one.values, box: '4000000000017' } } : one)) } as Held)
    expect(findCode(goodsOf(box), '4000000000017')?.good.id).toBe('tea'); expect(findCode(goodsOf(shop()), '4000000000017')).toBeUndefined()
  })
  it('does not add two weights together', () => { const [, , leaf] = goodsOf(shop()); expect(add(add(emptyBasket(true), lineFor(leaf!, 0.5)), lineFor(leaf!, 0.25)).lines).toHaveLength(2) })
})

describe('cash', () => {
  it('offers what somebody is likely to hold out', () => {
    expect(quickNotes(1240, 'GBP')).toEqual([1240, 1500, 2000, 5000]); expect(quickNotes(360, 'EUR')).toEqual([360, 500, 1000, 2000, 5000, 10_000]); expect(quickNotes(45_000, 'VND')).toEqual([45_000, 50_000, 60_000, 100_000, 200_000, 500_000]); expect(quickNotes(2000, 'USD')[0]).toBe(2000); expect(quickNotes(0, 'GBP')).toEqual([])
    for (const each of quickNotes(12_345, 'USD')) expect(each).toBeGreaterThanOrEqual(12_345)
  })
  it('rounds to the coin there is', () => { expect([1232, 1233, 1235, 1237, 1238].map((one) => roundTo(one, 5))).toEqual([1230, 1235, 1235, 1235, 1240]); expect(roundTo(1237)).toBe(1237); expect(roundTo(45_500, 1000)).toBe(46_000) })
  it('counts what lies in it', () => { expect(countNotes({ 2000: 3, 500: 2, 5: 7 })).toBe(7035); expect(countNotes({ 2000: -1, 500: 1.5 })).toBe(0); expect(notesOf('GBP', 5).at(-1)).toEqual({ cents: 5, note: false }); expect(notesOf('XAF').length).toBeGreaterThan(5) })
  it('gives no change of less than was given', () => { expect(takeCash(360, 200)).toEqual({ part: { way: 'cash', amount: 200, given: 200 }, change: 0 }); expect(takeCash(360, 0)).toBeUndefined(); expect(takeCash(0, 100)).toBeUndefined(); expect(takeCash(360, 1.5)).toBeUndefined() })
})

describe('a sale', () => {
  it('takes what it sold off the shelf, also where the count says there is less', async () => {
    const box = shop(), drawer = await open(box, 'Till 1'), left = () => levelOf(box, box.one('table', 'goods')!, box.one('row', 'tea')!)
    let basket = basketOf(box, 'tea'); basket = change(basket, basket.lines[0]!.id, { count: 5 })
    const one = well(sell(box, basket, cash(1400, 2000), drawer)); await box.settled(); expect(left()).toBe(-2)
    expect(giveBack(box, one.id, [{ line: one.lines[0]!.id, count: 2 }], drawer, { shelf: true, why: 'cold' })).toBeUndefined(); expect(left()).toBe(0); expect(box.one('order', one.id)!.back![0]).toMatchObject({ why: 'cold' })
    expect(giveBack(box, one.id, [{ line: one.lines[0]!.id, count: 4 }], drawer)).toBe('count'); expect(giveBack(box, one.id, [{ line: one.lines[0]!.id, count: 1 }], drawer)).toBeUndefined(); expect(left()).toBe(0)
  })
  it('on hold is asked of nobody, and is sold once', async () => {
    const box = shop(), drawer = await open(box, 'Till 1'), basket = basketOf(box, 'tea', 'ice')
    expect(hold(box, basket, drawer, 'Red coat')).toBeUndefined(); expect(box.all('order')).toMatchObject([{ state: 'draft', who: 'Red coat', number: '1-0001' }])
    expect(asksFor('en').orders(box)).toEqual([]); expect(ordersToday(box, '2027-01-01')).toBe('')
    const back = again(box.all('order')[0]!), sold = well(sell(box, add(back, lineFor(goodsOf(box)[1]!)), card(900), drawer)); expect(sold).toMatchObject({ number: '1-0001', state: 'over', who: 'Red coat' }); expect(sell(box, back, card(590), drawer)).toBe('twice'); expect(hold(box, back, drawer)).toBe('twice')
    letGo(box, sold.id); expect(box.one('order', sold.id)!.state).toBe('over')
    hold(box, basketOf(box, 'ice'), drawer); const other = box.all('order')[1]!; letGo(box, other.id); expect(box.one('order', other.id)!.state).toBe('cancelled'); await box.settled(); expect(box.saving.state).toBe('saved')
  })
  it('leaves the numbers of the other orders alone', async () => { const box = shop(), drawer = await open(box, 'Till 1'); for (const n of [1, 2]) well(sell(box, { ...basketOf(box, 'ice'), id: `s${n}` }, card(310), drawer)); expect(newOrder(box).number).toBe('1001'); expect(box.all('order').map((one) => one.number)).toEqual(['1-0001', '1-0002']) })
  it('is paid later, all of it or some', async () => {
    const box = shop(), drawer = await open(box, 'Till 1'), one = well(sell(box, { ...basketOf(box, 'tea'), who: 'Ada' }, cash(100), drawer)), pot = () => potFor(box, { order: one.id })!
    expect(pot().owes).toBe(180); expect(takeRest(box, one.id, card(200), drawer)).toBe('amount'); expect(takeRest(box, one.id, card(180), drawer)).toBeUndefined(); expect(pot().owes).toBe(0)
  })
})

describe('the drawer', () => {
  it('freezes the cashier’s outside cash at close, including the last fraction of a millisecond', async () => {
    const box = shop(), drawer = await open(box, 'Till 1'), at = drawer.at + 2000
    const row = { id: 'deposit', by: drawer.by, currency: drawer.currency, dir: 'in', way: 'cash', for: 'deposit', amount: 5000, order: 'order', at: at - 0.2 } as const
    const payments = [row, { ...row, id: 'early', at: drawer.at - 1 }, { ...row, id: 'backdated', on: '1999-01-01' }, { ...row, id: 'card', way: 'card' }, { ...row, id: 'safe', order: undefined }, { ...row, id: 'foreign', currency: 'JPY' }, { ...row, id: 'other', by: 'other' }, { ...row, id: 'late', at: at + 1 }, { ...row, id: 'back', dir: 'back', amount: 200, at }, { ...row, id: 'till', drawer: drawer.id, amount: 100 }]
    const here = after(box, payments.map(now => ({ of: 'payment', item: now.id, now })) as Change[])
    const close = counted(here, drawer, { ...drawer, closed: { by: drawer.by, at, count: 14900, expected: 1, outside: ['other'] } })
    expect(close.closed).toMatchObject({ expected: 14900, outside: ['deposit', 'back'] })
    expect(dayOf(after(here, [{ of: 'payment', item: 'extra', now: { ...row, id: 'extra' } }]), close).expected).toBe(14900)
  })
  it('requires a handover note, reconciles the next opening and blocks month close until counted', async () => {
    const box = shop(), drawer = await open(box, 'Till 1')
    const closing = [{ of: 'closing', item: '2099-12', now: { id: '2099-12', state: 'closed' } }] as Change[]
    expect(wrongTrade(box, closing)).toContain('drawer')
    expect(closeDrawer(box, drawer.id, { count: 9000, why: ' ' })).toBe('why')
    expect(closeDrawer(box, drawer.id, { count: 9000, why: 'Missing note' })).toBeUndefined()
    expect(wrongTrade(box, closing)).toBeUndefined()
    expect(openDrawer(box, 'Till 1', 0)).toBe('float')
    expect(typeof openDrawer(box, 'Till 1', 9000)).toBe('object')
  })
  it('says what has to be in it, and in words what is missing', async () => {
    const box = shop(), drawer = await open(box, 'Till 1'), sold = well(sell(box, basketOf(box, 'tea'), cash(280, 500), drawer))
    expect(moveCash(box, drawer.id, 'out', 2000, 'Milk')).toBeUndefined(); expect(moveCash(box, drawer.id, 'in', 500, ' ')).toBe('why'); expect(moveCash(box, drawer.id, 'in', 0, 'x')).toBe('amount')
    expect(dayOf(box, box.one('drawer', drawer.id)!).expected).toBe(8280); expect(openDrawer(box, 'Till 1', 0)).toBe('open')
    expect(closeDrawer(box, drawer.id, { count: 8200, notes: { 2000: 4 } })).toBe('amount'); expect(closeDrawer(box, drawer.id, { count: 8200, notes: { 2000: 4, 200: 1 }, why: 'I gave too much' })).toBeUndefined()
    expect(differs(box.one('drawer', drawer.id)!.closed!)).toEqual({ how: 'short', by: 80 }); expect(lastCount(box, 'Till 1')).toBe(8200)
    // The day stays as it is: nothing is sold, paid, given back or moved in it any more.
    expect(sell(box, basketOf(box, 'ice'), cash(310), box.one('drawer', drawer.id)!)).toBe('drawer'); expect(moveCash(box, drawer.id, 'in', 1, 'x')).toBe('counted'); expect(closeDrawer(box, drawer.id, { count: 1 })).toBe('counted'); expect(giveBack(box, sold.id, [{ line: sold.lines[0]!.id, count: 1 }], box.one('drawer', drawer.id)!)).toBe('drawer')
    for (const part of [{ float: 5 }, { closed: undefined }, { moves: [] }] as Partial<Drawer>[]) { box.patch('drawer', drawer.id, part); expect(await box.settled()).toMatchObject({ state: 'refused', why: stopSays('counted', 'en') }) }
    box.drop('drawer', drawer.id); expect((await box.settled()).state).toBe('refused'); box.patch('order', sold.id, { drawer: 'other' }); expect((await box.settled()).state).toBe('refused')
    // The next one is a new one, and what was sold before goes back out of it.
    const next = well(openDrawer(box, 'Till 1', 8200)); expect(openAt(box, 'Till 1')!.id).toBe(next.id); expect(giveBack(box, sold.id, [{ line: sold.lines[0]!.id, count: 1 }], next)).toBeUndefined(); expect(dayOf(box, next).expected).toBe(7920); expect(dayOf(box, box.one('drawer', drawer.id)!).expected).toBe(8280)
  })
  it('takes a wrong payment back out while it is open, and leaves a counted one alone', async () => {
    const box = shop(), drawer = await open(box, 'Till 1'), one = well(sell(box, basketOf(box, 'tea'), cash(280, 500), drawer)), first = potFor(box, { order: one.id })!.entries[0]!
    expect(typeof turnBack(box, first.id, 'typed wrong')).toBe('object'); expect(dayOf(box, drawer).expected).toBe(10_000); takeRest(box, one.id, cash(280, 300), drawer); expect(dayOf(box, drawer).expected).toBe(10_280)
    closeDrawer(box, drawer.id, { count: 10_280 }); const last = potFor(box, { order: one.id })!.entries.at(-1)!; expect(typeof turnBack(box, last.id, 'again')).toBe('object'); expect(dayOf(box, box.one('drawer', drawer.id)!).expected).toBe(10_280); await box.settled(); expect(box.saving.state).toBe('saved')
  })
  it('does not believe a payment that rounds too far or gives too much change', async () => {
    const box = shop(), drawer = await open(box, 'Till 1'), one = well(sell(box, { ...basketOf(box, 'tea'), who: 'Ada' }, [], drawer))
    for (const part of [{ round: -5 }, { given: 100 }, { way: 'card', given: 280 }, { round: 0.5 }]) { box.put('payment', { id: `x${JSON.stringify(part)}`, dir: 'in', way: 'cash', for: 'rest', amount: 280, currency: 'GBP', order: one.id, drawer: drawer.id, by: box.me, at: 1, ...part } as never); expect(await box.settled()).toMatchObject({ state: 'refused' }) }
  })
})

describe('the receipt', () => {
  it('says what was bought, what was handed over and the change, in both languages', async () => {
    const box = shop(), drawer = await open(box, 'Till 1'); box.patch('house', 'house', { till: { round: 5 }, head: '1 Quay\nVAT 1' })
    let basket = basketOf(box, 'tea', 'tea', 'ice'); basket = { ...change(basket, basket.lines[1]!.id, { note: 'no ice', off: { percent: '10' } }), off: { cents: 50 } }
    const { part, change: back } = takeCash(totalOf(basket).all, 1000, 5)!, one = well(sell(box, basket, [part], drawer)), slip = slipOf(box.one('house', 'house')!, one, potFor(box, { order: one.id })!, 'en', 'Ann'), says = slip.rows.map((row) => `${row.left} ${row.right ?? ''}`.trim())
    expect(totalOf(basket).all).toBe(789); expect(back).toBe(210); expect(slip).toMatchObject({ title: 'Receipt 1-0001', head: ['1 Quay', 'VAT 1'] })
    expect(says).toEqual(['2 × Tea £5.60', '£2.80 each', 'Iced tea £2.79', 'less 10%', 'no ice', '', 'Taken off −£0.50', 'Total £7.89', 'of it tax 20% £1.32', '', 'Rounded £0.01', 'Cash £10.00', 'Change £2.10'])
    expect(slipOf(box.one('house', 'house')!, one, potFor(box, { order: one.id })!, 'vi').title).toContain('1-0001')
  })
})

// ---- on a server, with more than one person

const person = (id: string, more: Partial<Person> = {}): Person => ({ id, name: id[0]!.toUpperCase() + id.slice(1), role: '', team: '', email: '', access: 'member', ...more })
const base = { by: 'ann', at: 1 }, COUNTER: Role = { ...base, id: 'counter', name: 'Counter', icon: 'Store', order: 1, opens: ['till'], parts: { orders: { sees: 'own', add: true, change: true } }, tables: { goods: { sees: 'all' } } }
async function served() {
  const data = mkdtempSync(join(tmpdir(), 'os-till-')); folders.push(data)
  const first = (): Held => { const held = bare({ name: 'Shop', currency: 'GBP', till: { names: ['Till 1', 'Till 2'] } }, { id: 'ann', name: 'Ann' }); return { ...held, role: [COUNTER], person: [...held.person!, person('bob', { roles: ['counter'] }), person('cy'), person('bot', { agent: true, boss: 'ann', may: { money: 'alone' } })], table: [TEA], row: GOODS } }
  const os = await serve({ keep: sqliteKeep(data), first, who: request => request.headers.get('x-person') ?? 'ann' }); opened.push(os); return os
}
/** Somebody at a screen: what they see, and a line that can drop. */
async function sitDown(os: Served, who: string) {
  const line = { up: true, lost: 0 }
  const origin = 'http://shop.test', headers = { 'x-person': who, origin, 'content-type': 'application/json' }
  const snapshot = await (await os.fetch(new Request(origin + '/api/all', { headers }))).json() as { installationId: string; held: Held }
  const post = async (till: TillId, changes: Change[]) => os.fetch(new Request(origin + '/api/changes', { method: 'POST', headers, body: JSON.stringify({ till, changes }) }))
  const box = new Box({ rules: true, installationId: snapshot.installationId, read: async () => snapshot.held,
    write: async changes => { const waits = await os.write(who, changes); if (waits) throw waits },
    async writeTill(till, changes) {
      if (!line.up) throw new Away('No line')
      const answer = await post(till, changes)
      if (line.lost) { line.lost--; throw new Away('The answer was lost') }
      const receipt = await answer.json() as TillReceipt & { why?: string }
      if (!answer.ok) throw new Error(receipt.why)
      return receipt
    },
  }, snapshot.held)
  return { box, line, post }
}
describe('selling rules', () => {
  const sale = (cost?: number, delegated = 0) => {
    const box = shop()
    box.put('person', person('seller', { roles: ['counter'] }))
    box.put('role', { ...COUNTER, cuts: true })
    box.patch('house', 'house', { till: { selling: { ...defaults, caps: { counter: delegated } } } })
    box.patch('table', TEA.id, { fields: [...TEA.fields, { id: 'cost', name: 'Cost', type: 'money' }], stock: { ...TEA.stock!, cost: 'cost' } })
    box.patch('row', 'tea', { values: { name: 'Tea', price: 100, left: 1, ...(cost === undefined ? {} : { cost }) } })
    const order = newOrder(box, { who: 'Buyer', lines: [lineFor(goodsOf(box)[0]!)] })
    const less = (cents: number) => ({ ...order, state: 'confirmed' as const, by: 'seller', off: { cents }, discountReason: 'Regular buyer', drawer: 'counter' })
    return { box, less }
  }
  it('accepts exactly the band and signs only self-approved reductions', () => {
    const { box, less } = sale(40)
    expect(priceStop(box, less(1000), 'seller')).toBeUndefined()
    expect(signDiscount(box, 'seller', null, less(1000)).discountLog).toEqual({ by: 'seller', at: expect.any(Number), basisPoints: 1000, cents: 1000, reason: 'Regular buyer' })
    expect(priceStop(box, less(1001), 'seller')).toBe('limit')
    expect(priceStop(box, { ...less(1), discountReason: ' ' }, 'seller')).toBe('reason')
    expect(priceStop(box, { ...less(1001), promo: { code: 'x', cents: 1 } }, 'seller')).toBe('limit')
  })
  it('honours delegated caps and validates settings', () => {
    const { box, less } = sale(40, 1500)
    expect(priceStop(box, less(1200), 'seller')).toBeUndefined()
    expect(signDiscount(box, 'seller', null, less(1200)).discountLog).toBeUndefined()
    expect(priceStop(box, less(1501), 'seller')).toBe('limit')
    expect(['10%', '7,5', '', '101', '-1'].map(basisPoints)).toEqual([1000, 750, 0, undefined, undefined])
    const before = box.one('house', 'house')!, after = { ...before, till: { selling: { ...defaults, sellZero: false } } }
    expect(sellingStop(box, 'house', before, after, 'seller')).toBeTruthy()
    box.put('house', after)
    expect(priceStop(box, { ...less(0), lines: [{ ...less(0).lines[0]!, count: 2 }] }, 'seller')).toBe('stock')
  })
  it('blocks even one cent below cost without disclosing the cost, including undiscounted losses', () => {
    const { box, less } = sale(92)
    expect(priceStop(box, less(800), 'seller')).toBeUndefined()
    expect(priceStop(box, less(801), 'seller')).toBe('loss')
    expect(sellingStop(box, 'order', null, less(801), 'seller')).not.toContain('92')
    expect(priceStop(box, less(801), box.me)).toBeUndefined()
    expect(priceStop(sale(101).box, less(0), 'seller')).toBe('loss')
    expect(priceStop(sale().box, less(1), 'seller')).toBe('unknown')
    // Out-of-stock lot-tracked item still uses its known unit cost for floor checks and valid discounts
    const oos = sale(60)
    oos.box.patch('row', 'tea', { lots: { by: 'first', on: '2026-01-01', at: 1 }, values: { name: 'Tea', price: 100, left: 0, cost: 60 } })
    expect(priceStop(oos.box, oos.less(500), 'seller')).toBeUndefined()
    expect(priceStop(oos.box, oos.less(4500), 'seller')).toBe('loss')
  })
})

describe('on a server', () => {
  it('commits the refund and replacement once and rejects a changed replay', async () => {
    const os = await served(), { box, post } = await sitDown(os, 'ann')
    const drawer = well(await checkout(box, draft => openDrawer(draft, 'Till 1', 0)))
    const sold = well(await checkout(box, draft => sell(draft, basketOf(box, 'tea', 'tea'), cash(560), drawer)))
    await box.settled()
    const request = { order: sold.id, lines: [{ line: sold.lines[0]!.id, count: 1 }], replacement: basketOf(box, 'ice'), key: 'return-once', shelf: true, why: 'Size' }
    expect(await checkout(box, draft => exchange(draft, drawer, { ...request, why: ' ' }))).toBe('why')
    const run = () => checkout(box, draft => exchange(draft, drawer, request))
    const result = await run()
    expect(result).toEqual({ receipt: request.replacement.id })
    const attempt = vi.mocked(tillStorage.append).mock.calls.at(-1)![0]
    expect(attempt.id).toBe('return/return-once')
    expect((await box.settled()).state).toBe('saved')
    expect(await run()).toEqual(result)
    expect((await post(attempt.scope!, attempt.step)).status).toBe(200)
    expect((await post(attempt.scope!, attempt.step.slice(1))).status).toBe(409)
    const other = await sitDown(os, 'cy')
    expect((await other.post({ ...attempt.scope!, principal: 'cy' }, attempt.step.map(one => ({ ...one, by: 'cy' })))).status).toBe(403)
    expect(await checkout(box, draft => exchange(draft, drawer, { ...request, why: 'Changed' }))).toBe('twice')
    expect(os.box.one('order', sold.id)?.back).toHaveLength(1)
    // The server's list has no order of writing, so they are compared by amount.
    expect(os.box.all('payment').map(p => [p.dir, p.amount]).sort((a, z) => Number(a[1]) - Number(z[1]))).toEqual([['back', 280], ['in', 310], ['in', 560]])
    expect(expectedIn(os.box, drawer)).toBe(590)
  })
  it('refuses a return while the receipt has a transfer in flight', async () => {
    const box = shop(), drawer = await open(box, 'Till 1')
    const sold = well(sell(box, basketOf(box, 'tea'), [], drawer))
    box.put('transit', { id: 'bank', order: sold.id, currency: 'GBP', cents: 280, by: box.me, at: Date.now(), on: '2026-12-27', how: 'transfer' })
    expect(giveBack(box, sold.id, [{ line: sold.lines[0]!.id, count: 1 }], drawer, { why: 'Wrong size' })).toBe('pendingTransfer')
    expect(box.one('order', sold.id)?.back).toBeUndefined()
  })
  it('aborts the return if the replacement was sold already', async () => {
    const box = shop(), drawer = await open(box, 'Till 1')
    const sold = well(sell(box, basketOf(box, 'tea'), cash(280), drawer))
    const replacement = basketOf(box, 'ice')
    well(sell(box, replacement, cash(310), drawer))
    const request = { order: sold.id, lines: [{ line: sold.lines[0]!.id, count: 1 }], replacement, key: 'swap', shelf: true, why: 'Size' }
    await expect(checkout(box, draft => exchange(draft, drawer, request))).rejects.toThrow()
    expect(box.one('order', sold.id)?.back).toBeUndefined()
    expect(box.all('payment')).toHaveLength(2)
  })
  it('hands a parked basket to exactly one tab, only after the server agrees', async () => {
    const os = await served(), first = await sitDown(os, 'ann')
    const drawer = well(await checkout(first.box, draft => openDrawer(draft, 'Till 1', 0)))
    const basket = basketOf(first.box, 'tea')
    await checkout(first.box, draft => hold(draft, basket, drawer))
    await first.box.settled()
    const second = await sitDown(os, 'ann'), other = await sitDown(os, 'cy')
    const take = (box: Box) => checkout(box, draft => recall(draft, basket.id, emptyBasket(true)), 'online')
    expect(await take(other.box)).toBe('twice')
    first.line.up = false
    await expect(take(first.box)).rejects.toThrow('No line')
    expect(os.box.one('order', basket.id)?.claim).toBeUndefined()
    first.line.up = true
    const results = await Promise.allSettled([take(first.box), take(second.box)])
    expect(results.filter(one => one.status === 'fulfilled')).toHaveLength(1)
    expect(os.box.one('order', basket.id)?.claim).toBeTruthy()
    const winner = results[0]!.status === 'fulfilled' ? first : second
    expect(await take(winner.box)).toBe('twice')
    const claimed = again(winner.box.one('order', basket.id)!)
    await checkout(winner.box, draft => hold(draft, claimed, drawer), 'online')
    expect(await take(winner.box)).toMatchObject({ id: basket.id, held: true })
  })
  it('checks all current prices before swapping a basket', async () => {
    const box = shop(), drawer = await open(box, 'Till 1'), basket = basketOf(box, 'tea', 'ice')
    hold(box, basket, drawer)
    box.patch('row', 'tea', { values: { name: 'Tea', price: 4 } })
    box.patch('row', 'ice', { bin: 1 })
    expect(recall(box, basket.id, basketOf(box, 'tea'), drawer)).toBe('gone')
    expect(box.all('order')).toHaveLength(1)
    box.patch('row', 'ice', { bin: undefined })
    expect(recall(box, basket.id, emptyBasket(true))).toMatchObject({ lines: [{ price: 400 }, { price: 310 }] })
  })
  it('sells a held sale once, on whichever till is first', async () => {
    const os = await served(), one = (await sitDown(os, 'ann')).box, drawer = well(await checkout(one, draft => openDrawer(draft, 'Till 1', 0))); await checkout(one, draft => hold(draft, basketOf(one, 'tea'), drawer)); await one.settled()
    const two = (await sitDown(os, 'cy')).box, other = well(await checkout(two, draft => openDrawer(draft, 'Till 2', 0))), held = again(two.all('order')[0]!); await two.settled()
    const [a, z] = [await checkout(one, draft => sell(draft, held, cash(280), drawer)), await checkout(two, draft => sell(draft, held, card(280), other))]; expect([typeof a, typeof z]).toEqual(['object', 'object']); await Promise.all([one.settled(), two.settled()])
    expect([one.saving.state, two.saving.state].sort()).toEqual(['refused', 'saved']); expect(os.box.all('payment')).toHaveLength(1); expect(os.box.all('order')).toHaveLength(1); expect(os.box.all('order')[0]!.steps).toHaveLength(3)
  })
  it('answers a stale second open with the holder and time and keeps their closing report private', async () => {
    const os = await served(), first = (await sitDown(os, 'ann')).box, other = (await sitDown(os, 'bob')).box
    const drawer = well(await checkout(first, draft => openDrawer(draft, 'Till 1', 6700), 'online'))
    await expect(checkout(other, draft => openDrawer(draft, 'Till 1', 0), 'online')).rejects.toThrow(/Ann.*\d\d:\d\d/)
    expect(os.box.all('drawer')).toHaveLength(1)
    const staff = (await sitDown(os, 'bob')).box
    expect(staff.one('drawer', drawer.id)).toMatchObject({ float: 0, moves: [] })
    await expect(checkout(staff, draft => closeDrawer(draft, drawer.id, { count: 0 }), 'online')).rejects.toThrow()
    await checkout(first, draft => closeDrawer(draft, drawer.id, { count: 6700 }), 'online')
    expect((await sitDown(os, 'bob')).box.all('drawer')).toEqual([])
  })
  it('writes in what a drawer should hold by itself, for somebody who does not see every sale', async () => {
    const os = await served(), bob = (await sitDown(os, 'bob')).box, drawer = well(await checkout(bob, draft => openDrawer(draft, 'Till 1', 1000), 'online')), ann = (await sitDown(os, 'ann')).box; well(await checkout(ann, draft => sell(draft, basketOf(ann, 'tea'), cash(280), drawer))); await ann.settled()
    expect(bob.all('order')).toEqual([]); const same = openAt(bob, 'Till 1')!; expect(same.id).toBe(drawer.id); well(await checkout(bob, draft => sell(draft, { ...basketOf(bob, 'ice'), id: 'bobs' }, cash(310), same))); await bob.settled(); expect(bob.saving).toEqual({ state: 'saved' })
    expect(dayOf(bob, same).expected).toBe(1310); expect(await checkout(bob, draft => closeDrawer(draft, same.id, { count: 1590, why: 'Shared shift' }))).toBeUndefined(); await bob.settled(); expect(bob.saving).toEqual({ state: 'saved' }); expect(os.box.one('drawer', drawer.id)!.closed).toMatchObject({ by: 'bob', count: 1590, expected: 1590 })
    // What was on its way when it was closed is not lost, and does not change the day.
    well(await checkout(ann, draft => sell(draft, { ...basketOf(ann, 'tea'), id: 'late' }, cash(280), ann.one('drawer', drawer.id)!))); await ann.settled(); expect(ann.saving).toMatchObject({ state: 'refused', why: stopSays('drawer', 'en') }); expect(keptAll()).toMatchObject([{ why: stopSays('drawer', 'en') }])
    ann.hear([{ id: 'c1', of: 'drawer', item: drawer.id, was: drawer, now: os.box.one('drawer', drawer.id)!, by: 'bob', at: 2 }]); const next = well(await checkout(ann, draft => openDrawer(draft, 'Till 1', 1590))); await putIn(ann, keptAll()[0]!.id, next); await ann.settled(); expect(ann.saving.state).toBe('saved'); expect(keptAll()).toEqual([]); expect(os.box.one('order', 'late')).toMatchObject({ state: 'over', drawer: next.id }); expect(dayOf(os.box, next).expected).toBe(1870)
  })
  it('lets a price be changed only by whoever may', async () => {
    const os = await served(), { box } = await sitDown(os, 'bob'), drawer = well(await checkout(box, draft => openDrawer(draft, 'Till 1', 0))), plain = basketOf(box, 'tea'), line = plain.lines[0]!.id
    for (const [n, cut] of [change(plain, line, { price: 1 }), change(plain, line, { off: { percent: '10' } }), { ...plain, off: { cents: 5 } }, { ...plain, lines: [newLine({ words: 'Something', price: 100 }, '0')] }].entries()) { await checkout(box, draft => sell(draft, { ...cut, id: `cut${n}` }, [], drawer)); expect(await box.settled()).toMatchObject({ state: 'refused' }); expect(box.saving).toMatchObject({ why: expect.stringContaining('change a price') }); expect(os.box.one('order', `cut${n}`)).toBeUndefined() }
    // What has no price in the table is asked at the counter, and that is no change of a price.
    const gift = goodsOf(box).find((one) => one.id === 'gift')!; await checkout(box, draft => sell(draft, { ...emptyBasket(true), id: 'gift', lines: [lineFor(gift, 1, 700)] }, card(700), drawer)); expect((await box.settled()).state).toBe('saved')
    for (const one of keptAll()) await throwAway(one.scope!)
    await os.write('ann', [{ id: 'more', of: 'role', item: 'counter', was: COUNTER, now: { ...COUNTER, cuts: true }, by: 'ann', at: 2 }]); await checkout(box, draft => sell(draft, { ...change(plain, line, { price: 1 }), id: 'may' }, card(1), drawer)); expect((await box.settled()).state).toBe('refused'); expect(os.box.one('order', 'may')).toBeUndefined()
  })
  it('asks a person before an agent opens a receipt to the world, and nobody counts in somebody else’s name', async () => {
    const os = await served(), ann = (await sitDown(os, 'ann')).box, drawer = well(await checkout(ann, draft => openDrawer(draft, 'Till 1', 0))), one = well(await checkout(ann, draft => sell(draft, basketOf(ann, 'tea'), cash(280, 500), drawer))); await ann.settled(); const key = 'r'.repeat(24), order = os.box.one('order', one.id)!
    const web = (who: string) => os.write(who, [{ id: `w-${who}`, of: 'order', item: one.id, was: { web: undefined } as never, now: { web: { key, by: who, at: 1 } } as never, by: who, at: 1 }]); await expect(web('bot')).rejects.toThrow(); await web('ann'); expect(order).toBeTruthy()
    const page = await os.fetch(new Request(`http://shop.test/p/${key}`)), html = await page.text(); expect(page.status).toBe(200); expect(html).toContain('Receipt 1-0001'); expect(html).toContain('£2.20'); expect(html).not.toContain('<script'); expect((await os.fetch(new Request(`http://shop.test/p/${'s'.repeat(24)}`))).status).toBe(404)
    await expect(os.write('cy', [{ id: 'end', of: 'drawer', item: drawer.id, was: { closed: undefined } as never, now: { closed: { by: 'ann', at: 1, count: 280, expected: 280 } } as never, by: 'cy', at: 1 }])).rejects.toThrow()
  })
})

describe('when the line drops', () => {
  it('preserves the basket and return when the IndexedDB transaction aborts', async () => {
    const os = await served(), { box } = await sitDown(os, 'ann'), drawer = well(await checkout(box, draft => openDrawer(draft, 'Till 1', 0)))
    await box.settled()
    const basket = basketOf(box, 'tea'), original = structuredClone(basket)
    let navigated = false
    const pay = () => checkout(box, draft => sell(draft, basket, cash(280), drawer))
    vi.mocked(tillStorage.append).mockRejectedValueOnce(new DOMException('aborted', 'AbortError'))
    await expect(pay().then(() => { navigated = true })).rejects.toThrow('aborted')
    expect(basket).toEqual(original)
    expect(box.all('order')).toEqual([])
    expect(os.box.all('payment')).toEqual([])
    const order = well(await pay())
    await box.settled()
    vi.mocked(tillStorage.append).mockRejectedValueOnce(new DOMException('full', 'QuotaExceededError'))
    await expect(checkout(box, draft => giveBack(draft, order.id, [{ line: order.lines[0]!.id, count: 1 }], drawer, { why: 'Broken', ticket: { id: 'back-1', counter: { drawer: drawer.id, shelf: false } } }))
      .then(() => { navigated = true })).rejects.toThrow('full')
    expect(navigated).toBe(false)
    expect(box.one('order', order.id)?.back).toBeUndefined()
    expect(os.box.all('payment')).toHaveLength(1)
    expect(keptAll()).toEqual([])
    await checkout(box, draft => giveBack(draft, order.id, [{ line: order.lines[0]!.id, count: 1 }], drawer, { why: 'Broken', ticket: { id: 'back-1', counter: { drawer: drawer.id, shelf: false } } }))
    expect((await box.settled()).state).toBe('saved')
    expect(os.box.one('order', order.id)?.back).toHaveLength(1)
    expect(os.box.all('payment').filter(p => p.dir === 'back')).toHaveLength(1)
  })
  it('replays one immutable receipt, rejects changed payloads and foreign installation IDs', async () => {
    const os = await served(), { box, post } = await sitDown(os, 'ann'), drawer = well(await checkout(box, draft => openDrawer(draft, 'Till 1', 0)))
    await box.settled()
    const basket = basketOf(box, 'tea')
    await checkout(box, draft => sell(draft, basket, cash(280), drawer))
    await box.settled()
    const sale = vi.mocked(tillStorage.append).mock.calls.at(-1)![0]
    const receipt = vi.mocked(tillStorage.ack).mock.calls.at(-1)![1]
    expect(receipt).toMatchObject({ id: sale.id, fingerprint: expect.stringMatching(/^[0-9a-f]{64}$/) })
    expect(await (await post(sale.scope!, sale.step)).json()).toEqual(receipt)
    expect((await post(sale.scope!, sale.step.map(c => ({ ...c, at: c.at + 1 })))).status).toBe(409)
    expect((await post({ ...sale.scope!, installationId: 'elsewhere' }, sale.step)).status).toBe(403)
    expect(os.box.all('payment')).toHaveLength(1)
  })
  it('does not confirm or submit a sale before durable storage accepts it', async () => {
    const os = await served(), { box, line } = await sitDown(os, 'ann'), drawer = well(await checkout(box, draft => openDrawer(draft, 'Till 1', 0)))
    await box.settled()
    line.up = false
    const basket = basketOf(box, 'tea'), submit = (draft: Box) => sell(draft, basket, cash(280), drawer)
    let write = (_: boolean) => {}
    vi.mocked(tillStorage.append).mockReturnValueOnce(new Promise((done) => { write = done }))
    const paid = checkout(box, submit)
    await Promise.resolve()
    expect(box.all('order')).toHaveLength(0)
    expect(keptAll()).toHaveLength(0)
    write(true)
    well(await paid)
    await box.settled()
    expect(keptAll()).toHaveLength(1)
    expect(looseMany()).toBe(0)
    line.up = true
    window.dispatchEvent(new Event('online'))
    await box.settled()
    expect(keptAll()).toEqual([])
    expect(os.box.all('order')).toHaveLength(1)
    expect(os.box.all('payment')).toHaveLength(1)
  })
  it('keeps the sale, says so, and sends it once', async () => {
    const os = await served(), { box, line } = await sitDown(os, 'ann'), drawer = well(await checkout(box, draft => openDrawer(draft, 'Till 1', 0))); await box.settled(); expect(keptAll()).toEqual([])
    line.up = false; well(await checkout(box, draft => sell(draft, basketOf(box, 'tea'), cash(280, 300), drawer))); well(await checkout(box, draft => sell(draft, basketOf(box, 'ice'), card(310), drawer))); await box.settled(); expect(box.saving).toEqual({ state: 'waiting', many: 2 }); expect(keptAll()).toHaveLength(2); expect(os.box.all('order')).toEqual([])
    // The page is closed and opened again: the workspace knows nothing of them, this browser does.
    const next = await sitDown(os, 'ann'); expect(next.box.all('order')).toEqual([]); await sendKept(next.box); await sendKept(next.box); await next.box.settled(); expect(next.box.saving.state).toBe('saved'); expect(keptAll()).toEqual([]); expect(os.box.all('order')).toHaveLength(2); expect(dayOf(os.box, drawer)).toMatchObject({ expected: 280, sold: 590 })
    // The first page is still there after all, and sends what it had.
    line.up = true; window.dispatchEvent(new Event('online')); await box.settled(); expect(os.box.all('order')).toHaveLength(2); expect(os.box.all('payment')).toHaveLength(2); expect(levelOf(os.box, TEA, os.box.one('row', 'tea')!)).toBe(2)
  })
  it('sends nothing twice when only the answer was lost', async () => {
    const os = await served(), { box, line } = await sitDown(os, 'ann'), drawer = well(await checkout(box, draft => openDrawer(draft, 'Till 1', 0))); await box.settled(); line.lost = 1; well(await checkout(box, draft => sell(draft, basketOf(box, 'tea'), cash(280), drawer))); await box.settled(); expect(box.saving.state).toBe('waiting'); expect(os.box.all('payment')).toHaveLength(1)
    const next = await sitDown(os, 'ann'); await sendKept(next.box); await next.box.settled(); expect(keptAll()).toEqual([]); window.dispatchEvent(new Event('online')); await box.settled(); expect(box.saving.state).toBe('saved'); expect(os.box.all('payment')).toHaveLength(1)
  })
  it('never replays a sale from a different principal', async () => {
    const os = await served(), { box, line } = await sitDown(os, 'bob'), drawer = well(await checkout(box, draft => openDrawer(draft, 'Till 1', 0))); await box.settled()
    line.up = false
    well(await checkout(box, draft => sell(draft, basketOf(box, 'tea'), cash(280), drawer)))
    await box.settled()
    const cy = (await sitDown(os, 'cy')).box
    await sendKept(cy)
    await putIn(cy, keptAll()[0]!.id, openAt(cy, 'Till 1'))
    await cy.settled()
    expect(os.box.all('order')).toEqual([])
    expect(keptAll()).toMatchObject([{ by: 'bob' }])
    line.up = true
    window.dispatchEvent(new Event('online'))
    await box.settled()
    expect(os.box.all('payment')).toHaveLength(1)
  })
})

describe('what an agent reads', () => {
  it('is the day, its takings and its drawer', async () => {
    const box = shop(), drawer = await open(box, 'Till 1'), sold = well(sell(box, basketOf(box, 'tea', 'tea'), cash(560, 1000), drawer)); moveCash(box, drawer.id, 'out', 1000, 'Milk')
    expect(tillToday(box)).toContain('1 sales, 5.60 GBP, 95.60 cash should be in it'); giveBack(box, sold.id, [{ line: sold.lines[0]!.id, count: 1 }], drawer); expect(backing(box, sold.id, [{ line: sold.lines[0]!.id, count: 1 }])).toMatchObject({ sum: 280 })
    closeDrawer(box, drawer.id, { count: 9280 }); const said = wholeDrawer(box, box.one('drawer', drawer.id)!); expect(said).toContain('the cash was right'); expect(said).toContain('Milk'); expect(said).toContain('Tea 2 (5.60)'); expect(lastDays(box)).toContain(`drawer/${drawer.id}`); expect(tillToday(box)).toBe('')
  })
})

describe('a sale that is not handed over at the counter', () => {
  it('is paid, stays an order with its day and place, and its goods are kept and not gone', async () => {
    const box = shop(), drawer = await open(box, 'Till 1'), free = () => goodsOf(box).find((one) => one.id === 'tea')!.left, had = free()!
    const one = well(sell(box, { ...basketOf(box, 'tea'), who: 'Ada' }, card(280), drawer, { later: { place: '4 Mill Lane', day: '2026-12-29', time: '09:30' }, heard: 'friend' }))
    expect([one.state, one.place, one.day, one.time, one.heard]).toEqual(['confirmed', '4 Mill Lane', '2026-12-29', '09:30', 'friend'])
    expect(potFor(box, { order: one.id })!.owes).toBe(0); expect(free()).toBe(had - 1)
    expect(sell(box, { ...basketOf(box, 'tea'), id: one.id }, card(280), drawer)).toBe('twice')
  })
  it('takes an old one for part of it, says what it was, and leaves the drawer as it is', async () => {
    const box = shop(), drawer = await open(box, 'Till 1'), before = expectedIn(box, drawer), one = well(sell(box, basketOf(box, 'tea'), [{ way: 'other', amount: 100, why: 'Handed in: kettle' }, ...card(180)], drawer)), pot = potFor(box, { order: one.id })!
    expect(pot.owes).toBe(0); expect(pot.entries.map((each) => [each.way, each.amount, each.why])).toEqual([['other', 100, 'Handed in: kettle'], ['card', 180, undefined]]); expect(expectedIn(box, drawer)).toBe(before)
  })
})
describe('whose basket it is', () => {
  const PEOPLE: Table = { id: 'people', name: 'Customers', one: 'customer', icon: 'Table2', order: 2, by: 'me', at: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'tel', name: 'Phone', type: 'phone' }] }
  const MAKERS: Table = { ...PEOPLE, id: 'makers', name: 'Makers', order: 0 }, stocked: Table = { ...TEA, stock: { field: 'left', from: 'maker', moves: [] }, fields: [...TEA.fields, { id: 'maker', name: 'From', type: 'link', to: 'makers' }] }
  it('reads the table of customers, never the one things are bought from, and writes somebody new into it', () => {
    const box = strict({ ...bare({ name: 'Shop', currency: 'GBP' }), table: [stocked, MAKERS, PEOPLE], row: [...GOODS, { id: 'm1', table: 'makers', order: 1, values: { name: 'Leaf & Co' }, by: 'me', at: 1, made: 1 }] } as Held)
    expect(peopleTables(box).map((one) => one.id)).toEqual(['people'])
    expect(addBuyer(box, { name: '  ' })).toBeUndefined()
    addBuyer(box, { name: 'Ada', phone: '020 7946' })
    expect(buyersOf(box).map((one) => [one.name, one.phone])).toEqual([['Ada', '020 7946']])
  })
  it('has nobody to write down where there is no such table', () => { const box = shop(); expect(peopleTables(box)).toEqual([]); expect(addBuyer(box, { name: 'Ada' })).toBeUndefined() })
})
describe('an order from a chat', () => {
  const draftOf = (box: Box, part = {}) => ({ ...emptyDraft(), who: 'Ada', lines: [lineFor(goodsOf(box).find((one) => one.id === 'tea')!, 2)], ...part })
  it('is confirmed, says where it came from, keeps its goods, and is there once however often it is pressed', () => {
    const box = shop(), left = () => goodsOf(box).find((one) => one.id === 'tea')!.left!, had = left(), draft = draftOf(box, { pay: 'transfer', place: ' 4 Mill Lane ' }), one = well(place(box, draft, 'At the door'))
    expect([one.state, one.from, one.who, one.place, one.note, one.drawer]).toEqual(['confirmed', 'chat', 'Ada', '4 Mill Lane', undefined, undefined]); expect(potFor(box, { order: one.id })!.owes).toBe(0); expect(left()).toBe(had - 2)
    expect(place(box, draft, '')).toBe('twice'); expect(box.all('order')).toHaveLength(1)
  })
  it('is written with its deposit in one step, so neither is ever there without the other', () => {
    const box = shop(); well(place(box, draftOf(box, { pay: 'split', split: { cash: 0, transfer: 50, card: 0 } }), ''))
    expect([box.all('order').length, box.all('payment').length]).toEqual([1, 1]); box.undo(); expect([box.all('order').length, box.all('payment').length]).toEqual([0, 0])
  })
  it('says what is missing before anything is written, and what is paid at the door stays open', () => {
    const box = shop(); box.patch('row', 'tea', { values: { ...box.one('row', 'tea')!.values, left: 9 } }) // enough for both orders below
    const all = sumFor(box, draftOf(box)).all
    expect(wrongDraft(box, draftOf(box, { lines: [] }))).toBe('empty'); expect(wrongDraft(box, draftOf(box, { who: ' ' }))).toBe('who'); expect(wrongDraft(box, draftOf(box, { pay: 'brought' }))).toBe('place'); expect(wrongDraft(box, draftOf(box, { pay: 'split', split: { cash: all + 1, transfer: 0, card: 0 } }))).toBe('over')
    expect(place(box, draftOf(box, { who: '' }), '')).toBe('empty'); expect(box.all('order')).toEqual([])
    const door = well(place(box, draftOf(box, { pay: 'brought', place: 'Here' }), 'At the door')); expect(door.note).toBe('At the door'); expect(potFor(box, { order: door.id })!.owes).toBe(all)
    const some = well(place(box, draftOf(box, { pay: 'split', split: { cash: 100, transfer: 50, card: 0 } }), '')); expect(potFor(box, { order: some.id })!.owes).toBe(all - 150)
  })
  it('is a quote that keeps nothing until it is agreed', () => { const box = shop(), left = () => goodsOf(box).find((one) => one.id === 'tea')!.left, had = left(), one = well(quote(box, draftOf(box), '2027-01-07')); expect([one.state, one.quote?.step, one.quote?.until]).toEqual(['draft', 'new', '2027-01-07']); expect(left()).toBe(had) })
  it('lets another chat come in between and loses neither', () => { const a = { ...emptyDraft(), who: 'A' }, b = { ...emptyDraft(), who: 'B' }, aside = setAside({ now: a, aside: [] }); expect(aside.aside).toEqual([a]); expect(takeUp({ ...aside, now: b }, a.id)).toEqual({ now: a, aside: [b] }); expect(setAside({ now: emptyDraft(), aside: [] }).aside).toEqual([]) })
})
