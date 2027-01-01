// origin: siso build. One figure, one meaning: what the first page says was sold is what Profit calls Sold, in small worlds counted by hand and in both
// made-up businesses. Every sum here is in whole cents.
import { beforeAll, afterAll, describe, expect, it, vi } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Bill, Held, Order, Payment, Role } from '../workspace/src/base/model.ts'
import { between, bookOf, sumsOf } from '../workspace/src/cash/book.ts'
import { dayKey } from '../workspace/src/fields/values.ts'
import { shopMoneyOf } from '../workspace/src/home/today.ts'
import { cashMonths, cashMonthsFor } from '../workspace/src/money/cash-months.ts'
import { piecesOf } from '../workspace/src/profit/statement.ts'
import { countMonth, monthOf, standsOf, agreedIn, runsOf } from '../workspace/src/pay/run.ts'
import { unpaidPay } from '../workspace/src/profit/unpaid-pay.tsx'
import { periodAt } from '../workspace/src/profit/period.ts'
import { draftOf } from '../workspace/src/roles/ready.ts'
import { agency } from '../workspace/src/sample/agency/open.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'
import { overview } from '../workspace/src/server/overview.ts'
import { salesIn, salesOf } from '../workspace/src/today/sales.ts'

const HOUR = 3_600_000, DAY = 24 * HOUR
/** A Thursday, a little after noon. */
const NOW = +new Date(2026, 11, 17, 12, 30), TODAY = dayKey(NOW)
const house = { id: 'house', name: 'By hand', mark: 'Store', look: 'moss', mode: 'light', currency: 'GBP', zone: Intl.DateTimeFormat().resolvedOptions().timeZone, lang: 'en', ground: '', places: [], me: 'owner' } as const
const person = [{ id: 'owner', name: 'Ada Owner', role: 'Owner', team: '', email: '', access: 'owner' as const, presence: 'here' as const }]
const world = (held: Partial<Held>): Box => new Box(memorySource(), { house: [{ ...house, places: [] }], person, ...held })
const order = (id: string, more: Partial<Order> = {}): Order => ({ id, number: id, state: 'over', currency: 'GBP', who: 'Somebody', by: 'owner', at: NOW - 2 * HOUR, lines: [{ id: 'l', words: 'Work', count: 1, price: 10_000, tax: '0' }], steps: [{ id: 's', to: 'over', by: 'owner', at: NOW - HOUR }], ...more }) as Order
const bill = (id: string, more: Partial<Bill> = {}): Bill => ({ id, number: id, way: 'in', state: 'sent', who: 'Somebody', currency: 'GBP', sent: TODAY, due: '2027-01-30', by: 'owner', at: NOW - 3 * HOUR, tax: '0', lines: [{ id: 'l', words: 'Month', count: 1, price: 50_000 }], ...more }) as Bill

/** What Profit writes under Sold on these days, in our own money. */
const profitSold = (box: Box, from: string, until: string) => piecesOf(box).pieces.reduce((n, one) => (one.part === 'sold' && one.day >= from && one.day <= until ? n + one.cents : n), 0)
const tile = (box: Box, id: 'today' | 'month', now = NOW) => shopMoneyOf(box, now).find((one) => one.id === id)
/** Home, the figures the server sends before the rest, and Profit: today and this month. */
function same(box: Box, held: Held, now = NOW) {
  const today = dayKey(now), month = `${today.slice(0, 7)}-01`, sent = overview(held, now), want = { day: profitSold(box, today, today), month: profitSold(box, month, today) }
  expect({ day: tile(box, 'today', now)?.cents, month: tile(box, 'month', now)?.cents }, 'Home beside Profit').toEqual(want)
  if (sent) expect({ day: sent.sales.day.sold.cents, month: sent.sales.month.sold.cents }, 'the first figures beside Profit').toEqual(want)
  return want
}

describe('one meaning of sold, counted by hand', () => {
  beforeAll(() => { vi.useFakeTimers().setSystemTime(NOW) }); afterAll(() => { vi.useRealTimers() })
  const said = (held: Partial<Held>) => { const box = world(held); return same(box, { house: [{ ...house, places: [] }], person, ...held } as Held) }

  it('an invoice that stands by itself is a sale on the day it was sent, without its tax', () => {
    expect(said({ bill: [bill('b', { tax: '20' }), bill('last', { sent: '2026-12-03' })] })).toEqual({ day: 50_000, month: 100_000 })
  })
  it('an order with its invoice counts once, and an invoice whose order is gone still counts', () => {
    expect(said({ order: [order('o')], bill: [bill('b', { order: 'o', lines: [{ id: 'l', words: 'Work', count: 1, price: 10_000 }] })] })).toEqual({ day: 10_000, month: 10_000 })
    expect(said({ bill: [bill('b', { order: 'gone' })] })).toEqual({ day: 50_000, month: 50_000 })
  })
  it('an order is sold when it is done, not when it is agreed', () => {
    expect(said({ order: [order('o', { state: 'confirmed', steps: [{ id: 's', to: 'confirmed', by: 'owner', at: NOW - HOUR }] })] })).toEqual({ day: 0, month: 0 })
    // Agreed last month and done today; the second went over the counter twice, and the last time is the one.
    expect(said({ order: [order('o', { at: NOW - 40 * DAY, steps: [{ id: 'a', to: 'confirmed', by: 'owner', at: NOW - 40 * DAY }, { id: 'b', to: 'over', by: 'owner', at: NOW - HOUR }] }), order('two', { steps: [{ id: 'a', to: 'over', by: 'owner', at: NOW - 5 * DAY }, { id: 'b', to: 'over', by: 'owner', at: NOW - HOUR }] })] })).toEqual({ day: 20_000, month: 20_000 })
  })
  it('without tax and after discounts, and what came back is not taken off', () => {
    const lines = [{ id: 'l', words: 'Pot', count: 3, price: 3_333, tax: '20', off: { percent: '10' } }, { id: 'm', words: 'Soil', count: 1, price: 999, tax: '5' }] as Order['lines']
    const box = world({ order: [order('o', { lines, taxIn: true, off: { cents: 500 }, back: [{ id: 'b', by: 'owner', at: NOW - HOUR / 2, lines: [{ line: 'l', count: 1 }] }] })] })
    const net = salesOf(box)[0]!.cents
    expect(net).toBeGreaterThan(0); expect(net).toBeLessThan(3 * 3_333 * .9 + 999 - 500)
    expect(tile(box, 'today')!.cents).toBe(net); expect(profitSold(box, TODAY, TODAY)).toBe(net)
  })
  it('drafts, void papers, what we were sent, other income, other money and what is to come are no sale of ours', () => {
    const held = { order: [order('usd', { currency: 'USD' }), order('off', { state: 'cancelled' })], bill: [bill('draft', { state: 'draft' }), bill('void', { state: 'void' }), bill('out', { way: 'out' }), bill('heap', { heap: 'grant' }), bill('usd', { currency: 'USD' }), bill('soon', { sent: '2026-12-29' }), bill('odd', { sent: 'soon' })] }
    expect(said(held)).toEqual({ day: 0, month: 0 })
    expect(salesIn(salesOf(world(held)), 'GBP', NOW, 'month')).toMatchObject({ sold: { cents: 0, many: 0 }, others: 2 })
  })
  it('a payment, a refund and money moved between our own places sell nothing', () => {
    const pay = (id: string, dir: 'in' | 'back', amount: number) => ({ id, dir, amount, way: 'cash', for: 'rest', currency: 'GBP', order: 'o', by: 'owner', at: NOW - HOUR }) as Payment
    expect(said({ order: [order('o')], payment: [pay('p', 'in', 10_000), pay('r', 'back', 4_000)], account: [{ id: 'bank', name: 'Bank', currency: 'GBP', by: 'owner', at: 1 }] as Held['account'], transfer: [{ id: 't', day: TODAY, from: 'cash', to: 'bank', cents: 3_000, currency: 'GBP', by: 'owner', at: NOW - HOUR }] as Held['transfer'] })).toEqual({ day: 10_000, month: 10_000 })
  })
  it('whoever may not read every order and every invoice is told no sum of the two', () => {
    const none = { all: () => [] } as unknown as Pick<Box, 'all'>
    const says = (role: Role) => { const box = new Box(memorySource(), { house: [{ ...house, places: [], me: 'other' }], person: [...person, { ...person[0]!, id: 'other', name: 'Bo Other', access: 'member', roles: [role.id] }], role: [role], order: [order('o')], bill: [bill('b')] }); return shopMoneyOf(box, NOW).map((one) => one.id) }
    const books = { ...draftOf(none, 'accounts', true), id: 'accounts', order: 1, by: 'owner', at: NOW } as Role
    expect(says(books)).toEqual(expect.arrayContaining(['today', 'month']))
    expect(says({ ...books, parts: { ...books.parts, bills: { sees: 'none' } } })).not.toContain('today')
    expect(says({ ...books, parts: { ...books.parts, orders: { sees: 'own' } } })).not.toContain('today')
  })
})

describe('the picture beside the invoices is the cash book', () => {
  beforeAll(() => { vi.useFakeTimers().setSystemTime(NOW) }); afterAll(() => { vi.useRealTimers() })
  const pay = (id: string, dir: 'in' | 'back', amount: number, on = TODAY, more: Partial<Payment> = {}) => ({ id, dir, amount, way: 'cash', for: 'rest', currency: 'GBP', order: 'o', by: 'owner', at: NOW - HOUR, on, ...more }) as Payment
  const month = (box: Box, back = 0) => cashMonths(bookOf(box), 'GBP', NOW).at(-1 - back)!

  it('a refund went out, and is not taken off what came in', () => {
    expect(month(world({ order: [order('o')], payment: [pay('p', 'in', 10_000), pay('r', 'back', 4_000)] }))).toEqual({ month: '2026-12', in: 100, out: 40 })
  })
  it('a till that was short went out, one with too much came in', () => {
    const drawer = (id: string, count: number) => ({ id, till: id, by: 'owner', at: NOW - 5 * HOUR, currency: 'GBP', float: 5_000, moves: [], closed: { by: 'owner', at: NOW - HOUR, count, expected: 5_000 } }) as unknown as NonNullable<Held['drawer']>[number]
    expect(month(world({ drawer: [drawer('a', 4_300)] }))).toMatchObject({ in: 0, out: 7 }); expect(month(world({ drawer: [drawer('b', 5_250)] }))).toMatchObject({ in: 2.5, out: 0 })
  })
  it('money moved between our own places is neither, and a month holds its first and its last day', () => {
    const box = world({ order: [order('o')], payment: [pay('a', 'in', 100, '2026-11-01'), pay('b', 'in', 200, '2026-11-30'), pay('c', 'in', 400, '2026-10-31')], account: [{ id: 'bank', name: 'Bank', currency: 'GBP', by: 'owner', at: 1 }] as Held['account'], transfer: [{ id: 't', day: TODAY, from: 'cash', to: 'bank', cents: 3_000, currency: 'GBP', by: 'owner', at: NOW - HOUR }] as Held['transfer'] })
    expect(month(box)).toMatchObject({ in: 0, out: 0 }); expect(month(box, 1)).toEqual({ month: '2026-11', in: 3, out: 0 }); expect(month(box, 2)).toEqual({ month: '2026-10', in: 4, out: 0 })
  })
  it('is not drawn for whoever has only a part of the papers', () => {
    const none = { all: () => [] } as unknown as Pick<Box, 'all'>, role = { ...draftOf(none, 'accounts', true), id: 'r', order: 1, by: 'owner', at: NOW, parts: { orders: { sees: 'own' }, bills: { sees: 'all' } } } as Role
    const box = new Box(memorySource(), { house: [{ ...house, places: [], me: 'other' }], person: [...person, { ...person[0]!, id: 'other', access: 'member', roles: ['r'] }], role: [role], order: [order('o')], payment: [pay('p', 'in', 10_000)] })
    expect(cashMonthsFor(box, 'other', 'GBP', NOW)).toBeUndefined(); expect(cashMonthsFor(box, 'owner', 'GBP', NOW)).toHaveLength(6)
  })
})

describe('pay that is owed and not paid yet, beside the profit', () => {
  beforeAll(() => { vi.useFakeTimers().setSystemTime(NOW) }); afterAll(() => { vi.useRealTimers() })
  const line = (who: string, sum: number, due = sum) => ({ who, sum, due, parts: [{ is: 'month', cents: sum }] }) as unknown as NonNullable<Held['payrun']>[number]['lines'][number]
  const run = (month: string, n: number, more: object) => ({ id: `${month}.${n}`, month, n, state: 'yes', once: [], looks: [], lines: [line('bo', 200_000)], by: 'owner', at: NOW - DAY, ...more }) as unknown as NonNullable<Held['payrun']>[number]
  const bo = { ...person[0]!, id: 'bo', name: 'Bo', access: 'member' as const, since: '2026-01-05' }, terms = [{ id: 't', who: 'bo', from: '2026-01-05', is: 'month', cents: 200_000, by: 'owner', at: 1 }] as unknown as Held['terms']
  const owed = (payrun: Held['payrun'], id = '2026-11', me = 'owner') => unpaidPay(world({ person: [...person, bo], terms: [], payrun }), me, periodAt(id.length === 4 ? 'year' : 'month', `${id}-01`.slice(0, 10).padEnd(10, '-01')), TODAY)

  it('is what was agreed and not paid, and nothing once it was', () => {
    expect(owed([run('2026-11', 1, {})])).toBe(200_000)
    expect(owed([run('2026-11', 1, { payments: [{ id: 'a', who: 'bo', kind: 'part', cents: 75_000, on: '2026-12-01', by: 'owner', at: NOW - DAY }] })])).toBe(125_000)
    expect(owed([run('2026-11', 1, { paid: { by: 'owner', at: NOW - DAY, on: '2026-12-01' } })])).toBe(0)
  })
  it('takes what was paid ahead off once', () => { expect(owed([run('2026-11', 1, { state: 'asked', lines: [line('bo', 200_000, 150_000)] })])).toBe(150_000) })
  it('a correction that is asked for stands with what is left of the month', () => {
    expect(owed([run('2026-11', 1, {}), run('2026-11', 2, { state: 'asked', lines: [line('bo', 220_000, 20_000)] })])).toBe(220_000)
  })
  it('a year holds its months, and none before the pay was kept here', () => {
    const payrun = [run('2026-10', 1, { paid: { by: 'owner', at: NOW - DAY, on: '2026-11-01' } }), run('2026-11', 1, {})], box = world({ person: [...person, bo], terms, payrun }), now = countMonth(box, '2026-12').lines.reduce((n, one) => n + one.due, 0)
    expect(unpaidPay(box, 'owner', periodAt('year', TODAY), TODAY)).toBe(200_000 + now)
  })
  it('is not said to whoever may not see the pay', () => { expect(owed([run('2026-11', 1, {})], '2026-11', 'bo')).toBeUndefined() })
})

/** The two made-up businesses, on days that differ: the last of a year, a first of a month before opening, a Sunday. */
const DAYS: [string, number][] = [['the last of the year', +new Date(2026, 11, 31, 15, 20)], ['the first of a month, early', +new Date(2026, 11, 1, 6, 30)], ['a Sunday', +new Date(2026, 5, 14, 13)]]
describe.each(DAYS)('both made-up businesses on %s', (_, now) => {
  const all: Partial<Record<'agency' | 'shop', { held: Held; box: Box }>> = {}
  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'] }).setSystemTime(now)
    const one = agency({}), two = (await shop({ now })) as unknown as Held
    all.agency = { held: one, box: new Box(memorySource(), one) }; all.shop = { held: two, box: new Box(memorySource(), two) }
  }, 60_000)
  afterAll(() => { vi.useRealTimers() })

  it.each(['agency', 'shop'] as const)('%s: sold on the first page is Sold in Profit', (which) => {
    const { box, held } = all[which]!, sold = same(box, held, now)
    if (dayKey(now).endsWith('-31')) expect(sold.month).toBeGreaterThan(0)
  })
  it.each(['agency', 'shop'] as const)('%s: pay that is not paid yet is the same sum beside the profit and on Pay', (which) => {
    const { box } = all[which]!, today = dayKey(now), month = monthOf(today), open = runsOf(box, month).find((one) => one.state !== 'yes'), stands = standsOf({ agreed: agreedIn(box, month), open, count: countMonth(box, month, open?.once) })
    expect(unpaidPay(box, box.me, periodAt('month', today), today)).toBe(stands.all - stands.paid)
  })
  it.each(['agency', 'shop'] as const)('%s: each month of the picture beside the invoices is that month in Cash', (which) => {
    const { box } = all[which]!, currency = box.one('house', 'house')!.currency, scale = 100, rows = bookOf(box).rows, drawn = cashMonthsFor(box, box.me, currency, now)!
    expect(drawn).toHaveLength(6); expect(drawn.at(-1)!.month).toBe(dayKey(now).slice(0, 7))
    for (const one of drawn) { const sums = sumsOf(between(rows, `${one.month}-01`, `${one.month}-31`)); expect({ in: Math.round(one.in * scale), out: Math.round(one.out * scale) }, one.month).toEqual(sums) }
  })
})
