// Reports and the morning paper say what the page beside them says: money that came in is the cash book, what the goods are worth is the shelf, what is late
// is "Who owes". Each sum is made with the real till, the real shelf and the real papers, in a money without cents and in one with them.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Bill, Drawer, Held, Order, Payment, Person, Question, Row, Table } from '../workspace/src/base/model.ts'
import { bookOf, sumsOf } from '../workspace/src/cash/book.ts'
import { asOf, comingOf } from '../workspace/src/debts/owed.ts'
import { answerTo, refuseAsk } from '../workspace/src/numbers/facts.ts'
import { ideasFor } from '../workspace/src/numbers/start.ts'
import { newLine } from '../workspace/src/order-rules/new.ts'
import { editionOf } from '../workspace/src/paper/edition.ts'
import { thingsOf } from '../workspace/src/goods/list.ts'
import { byBatch, goOut, moveTo, takeIn } from '../workspace/src/stock/goods.ts'
import { lotsOf } from '../workspace/src/stock/stock.ts'
import { lyingIn, sumOf } from '../workspace/src/store/lying.ts'
import { storesOf, waysOf } from '../workspace/src/store/stores.ts'
import { giveBack, openDrawer, sell } from '../workspace/src/till/acts.ts'
import { takeCash, takeOther } from '../workspace/src/till/pay.ts'

const DAY = 86_400_000, NOW = Date.UTC(2026, 11, 23, 12), TODAY = '2026-12-23'
beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: NOW, toFake: ['Date'] }); return () => { vi.useRealTimers() } })
const open = (currency: string, held: Held = {}) => new Box(memorySource(), { ...bare({ name: 'Shop', currency, zone: 'UTC', lang: currency === 'VND' ? 'vi' : 'en', work: { days: [1, 2, 3, 4, 5, 6, 7], hours: 40 } as never }), ...held })
const ask = (box: Box, question: Question, now = Date.now()) => answerTo(box, question, now)!
const money = (box: Box, figure: string, more: Partial<Question> = {}) => ask(box, { of: 'money', figure, ...more } as Question)

// So many whole units of each money: one has no cents, the other has two.
describe.each([['VND', 1, 1_000_000], ['EUR', 100, 19_99]])('in %s', (currency, scale, price) => {
  beforeEach(() => { setLocale(currency === 'VND' ? 'vi' : 'en') })
  const bill = (id: string, cents: number, more: Partial<Bill> = {}): Bill => ({ id, way: 'in', number: `K${id}`, who: 'Dealer', lines: [{ id: 'l', words: 'Goods', count: 1, price: cents }], tax: '0', currency, sent: '2026-12-01', due: '2026-12-10', state: 'sent', by: 'me', at: NOW - 20 * DAY, ...more })
  const till = (box: Box) => { const drawer = openDrawer(box, 'Till 1', 0) as Drawer; expect(typeof drawer).toBe('object'); return drawer }
  /** One sale over the counter, paid at once. */
  const sale = (box: Box, drawer: Drawer, n: number) => {
    const part = n % 2 ? takeOther(price, 'transfer') : takeCash(price, price), was = new Set(box.all('order').map((one) => one.id))
    const done = sell(box, { id: `s${n}`, lines: [newLine({ words: 'Bottle', price, count: 1 } as never, '')], taxIn: true } as never, [(part as { part?: never }).part ?? part as never], box.one('drawer', drawer.id)!)
    expect(typeof done).toBe('object'); return box.all('order').find((one) => !was.has(one.id))!
  }
  const tomorrow = NOW + DAY, came = (n: number) => (n * price) / scale
  const sameAsBook = (box: Box) => { const sums = sumsOf(bookOf(box).rows); expect([money(box, 'in').all, money(box, 'out').all]).toEqual([sums.in / scale, sums.out / scale]); expect(money(box, 'left').all).toBeCloseTo((sums.in - sums.out) / scale, 6); return sums }

  it('a day of till sales with no invoice came in', () => {
    const box = open(currency), drawer = till(box); for (let n = 0; n < 5; n += 1) sale(box, drawer, n)
    expect(sameAsBook(box)).toEqual({ in: 5 * price, out: 0 })
    expect(money(box, 'in').all).toBe(came(5)); expect(money(box, 'in').all).toBe(ask(box, { of: 'payments', figure: 'in' }).all)
    expect(money(box, 'in', { step: 'day', many: 3 }).dots.map((one) => one.value)).toEqual([0, 0, came(5)])
    expect(ideasFor(box).some((one) => one.ask.of === 'money')).toBe(true)
    const paper = editionOf(box, tomorrow); expect(paper.money?.in).toBe(5 * price); expect(paper.money?.weeks.at(-1)?.sum).toBe(5 * price)
    expect(paper.lead).toMatchObject({ id: 'paid', head: expect.stringMatching(currency === 'VND' ? /^Quầy thu 5\.000\.000/ : /^The till took €9\d/), body: currency === 'VND' ? '5 lượt bán tại quầy.' : '5 sales at the till.' })
  })
  it('till sales beside an invoice that was paid are both of it', () => {
    const box = open(currency, { bill: [bill('1', 2 * price, { state: 'paid', paid: TODAY })] }), drawer = till(box); for (let n = 0; n < 5; n += 1) sale(box, drawer, n)
    sameAsBook(box); expect(money(box, 'in').all).toBe(came(7)); expect(money(box, 'in', { by: 'who' }).dots.find((one) => one.key === 'Dealer')?.value).toBe(came(2))
    const paper = editionOf(box, tomorrow); expect(paper.money?.in).toBe(7 * price); expect(paper.lead.head).toMatch(currency === 'VND' ? /^7\.000\.000.*đã về$/ : /came in$/); expect(paper.lead.body).toContain('Dealer')
  })
  it('an invoice paid by payments is counted once, and only what is there', () => {
    const pay = (id: string, amount: number) => ({ id, dir: 'in' as const, way: 'transfer' as const, for: 'part' as const, amount, currency, bill: '1', on: TODAY, by: 'me', at: NOW })
    const part = open(currency, { bill: [bill('1', 3 * price)], payment: [pay('a', price)] })
    sameAsBook(part); expect(money(part, 'in').all).toBe(came(1)); expect(editionOf(part, tomorrow).money?.in).toBe(price)
    const all = open(currency, { bill: [bill('1', 3 * price, { state: 'paid', paid: TODAY })], payment: [pay('a', price), pay('b', 2 * price)] })
    sameAsBook(all); expect(money(all, 'in').all).toBe(came(3)); expect(editionOf(all, tomorrow).lead.head).toMatch(currency === 'VND' ? /^Dealer đã trả/ : /^Dealer paid/)
  })
  it('of an invoice paid in part, or with money on its way, only the rest is late', () => {
    const box = open(currency, { bill: [bill('1', 3 * price), bill('2', price, { who: 'Other', due: '2027-01-30' })], payment: [{ id: 'a', dir: 'in', way: 'transfer', for: 'part', amount: price, currency, bill: '1', on: '2026-12-15', by: 'me', at: Date.UTC(2026, 11, 15) }] })
    const same = () => { const is = comingOf(box, currency, TODAY); expect([money(box, 'late').all, money(box, 'coming').all]).toEqual([is.late / scale, is.total / scale]) }
    same(); expect([money(box, 'late').all, money(box, 'coming').all]).toEqual([came(2), came(3)])
    // How it stood at the end of each week: all of it, then what was left after the payment.
    expect(money(box, 'late', { step: 'week', many: 4 }).dots.map((one) => one.value)).toEqual([0, came(3), came(2), came(2)])
    box.put('transit', { id: 't', how: 'transfer', cents: price, currency, bill: '1', on: TODAY, by: 'me', at: NOW } as never)
    same(); expect([money(box, 'late').all, money(box, 'coming').all]).toEqual([came(1), came(3)]); expect(money(box, 'late', { step: 'week', many: 4 }).dots.at(-1)?.value).toBe(came(1))
  })
  it('every evening before is what "Who owes" said that evening, with hundreds of papers that were square', () => {
    const at = (day: number) => NOW - day * DAY, on = (day: number) => new Date(at(day)).toISOString().slice(0, 10), order: Order[] = [], payment: Payment[] = [], bills: Bill[] = []
    for (let n = 0; n < 240; n += 1) {
      const made = (n * 7) % 40, who = `C${n % 9}`, paid = [0, 0, 3, 11, 90][n % 5]!, some = n % 7 ? price : Math.round(price / 3)
      if (n % 3) order.push({ id: `o${n}`, number: `${n}`, who, state: 'over', steps: [{ to: 'over', at: at(made), by: 'me' }], lines: [{ id: 'l', words: 'x', count: 1, price, tax: '0' }], taxIn: true, currency, by: 'me', at: at(made) } as never)
      else bills.push(bill(`b${n}`, price, { who, sent: on(made), due: on(made - 5) }))
      if (paid <= made) payment.push({ id: `p${n}`, dir: 'in', way: 'transfer', for: 'part', amount: n % 11 ? some : price + 5, currency, ...(n % 3 ? { order: `o${n}` } : { bill: `b${n}` }), by: 'me', at: at(made - paid) } as never)
    }
    const box = open(currency, { order, payment, bill: bills }), days = Array.from({ length: 30 }, (_, n) => 29 - n)
    for (const [figure, part] of [['late', 'late'], ['coming', 'total']] as const) {
      const plain = days.map((day) => comingOf(asOf(box, on(day)), currency, on(day))[part] / scale)
      expect(money(box, figure, { step: 'day', many: 30 }).dots.map((one) => one.value)).toEqual(plain); expect(new Set(plain).size).toBeGreaterThan(5); expect(plain.at(-1)).toBe(comingOf(box, currency, TODAY)[part] / scale)
    }
  })
  it('money given back went out, and a sale that was taken back is not in it', () => {
    const box = open(currency), drawer = till(box), order = sale(box, drawer, 0); sale(box, drawer, 2)
    expect(giveBack(box, order.id, [{ line: order.lines[0]!.id, count: 1 }], box.one('drawer', drawer.id)!)).toBeUndefined()
    expect(sameAsBook(box)).toEqual({ in: 2 * price, out: price }); expect(money(box, 'left').all).toBe(came(1))
    expect(money(box, 'both', { step: 'month', many: 1 }).lines.map((one) => [one.key, one.dots[0]?.value])).toEqual([['in', came(2)], ['out', came(1)]])
    const typo = open(currency, { bill: [bill('1', 3 * price)], payment: [{ id: 'a', dir: 'in', way: 'cash', for: 'part', amount: price, currency, bill: '1', by: 'me', at: NOW }, { id: 'b', dir: 'back', way: 'cash', for: 'part', amount: price, currency, bill: '1', turns: 'a', by: 'me', at: NOW + 1 }] })
    expect(sameAsBook(typo)).toEqual({ in: 0, out: 0 }); expect(editionOf(typo, tomorrow).money?.in).toBe(0); expect(editionOf(typo, tomorrow).lead.id).not.toBe('paid')
  })
  it('the goods are worth what is left on the shelf: in, sold, moved, thrown away, and sold below nothing', () => {
    const cost = 100 * scale
    const table: Table = { id: 'things', name: 'Goods', icon: 'Package', order: 1, by: 'me', at: 0, views: [], stock: { field: 'left', cost: 'cost' }, sell: { price: 'price', on: 'on' }, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'left', name: 'Left', type: 'number' }, { id: 'cost', name: 'Cost', type: 'money' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'on', name: 'On', type: 'check' }] } as never
    const thing = (id: string, values = {}): Row => ({ id, table: 'things', values: { name: id, cost: 100, price: 150, on: true, ...values }, order: 1, by: 'me', made: NOW - 9 * DAY, at: NOW - 9 * DAY }) as never
    vi.setSystemTime(NOW - 3 * DAY)
    const box = open(currency, { table: [table], row: [thing('Oil'), thing('Gin'), thing('Cup', { left: 3, cost: 10 })] }); byBatch(box, 'Oil'); byBatch(box, 'Gin')
    const cup = 30, worth = (more: Partial<Question> = {}) => ask(box, { of: 'stock', figure: 'value', ...more } as Question)
    const same = (left: number) => { expect(worth().all).toBe(left * 100 + cup); expect(worth().all).toBe(sumOf(lyingIn(box, thingsOf(box), storesOf(box), waysOf(box), TODAY)).value! / scale) }
    vi.setSystemTime(NOW - 2 * DAY); expect(takeIn(box, 'Oil', { n: 10, code: 'L1', cents: cost })).toMatchObject({ ok: true })
    vi.setSystemTime(NOW - DAY); expect(goOut(box, 'Oil', 4, { order: 'o1' })).toMatchObject({ ok: true })
    vi.setSystemTime(NOW); same(6)
    expect(moveTo(box, 'Oil', box.all('batch').find((one) => one.code === 'L1')!.id, 2, '', 'Van')).toMatchObject({ ok: true }); same(6)
    expect(worth({ by: 'product' }).dots.map((one) => [one.key, one.value])).toEqual([['Oil', 600], ['Cup', 30]])
    expect(worth({ by: 'shop' }).dots.reduce((n, one) => n + one.value!, 0)).toBe(630)
    expect(goOut(box, 'Oil', 1, { why: 'broken' })).toMatchObject({ ok: true }); same(5)
    // Each day has the worth of its own evening, and no sum over days.
    const days = worth({ step: 'day', many: 4 }); expect([days.stands, days.all, days.dots.map((one) => one.value)]).toEqual([true, 530, [30, 1030, 630, 530]])
    // Sold before it came: there is less than nothing of it, and that is worth nothing.
    expect(goOut(box, 'Gin', 2, { order: 'o2', below: true })).toMatchObject({ ok: true }); same(5)
    expect(lotsOf(box, table, box.one('row', 'Gin')!)?.level).toBe(-2)
    // How many moved is a sum of moves, as it was.
    expect(ask(box, { of: 'stock', figure: 'in' }).all).toBe(10)
  })
})

describe('who may read it', () => {
  it('a sum of the cash book is for whoever sees all it is made of', () => {
    const person = (id: string, more: Partial<Person>): Person => ({ id, name: id, role: '', color: 1, access: 'member', ...more }) as never
    const role = { id: 'r', name: 'Bills only', parts: { bills: { sees: 'all' }, numbers: { sees: 'all' } }, tables: {}, by: 'me', at: 0 } as never
    const box = open('EUR', { person: [person('me', { access: 'owner' }), person('lee', { roles: ['r'] } as never)], role: [role] })
    expect(refuseAsk(box, 'me', { of: 'money', figure: 'in' })).toBeNull(); expect(refuseAsk(box, 'lee', { of: 'money', figure: 'in' })).toBeTruthy()
  })
  it('two moneys are never one sum, and each is its own book', () => {
    const box = open('EUR', { payment: [{ id: 'a', dir: 'in', way: 'cash', for: 'rest', amount: 5_00, currency: 'EUR', by: 'me', at: NOW }, { id: 'b', dir: 'in', way: 'cash', for: 'rest', amount: 7_50, currency: 'USD', by: 'me', at: NOW }] })
    const answer = money(box, 'in'); expect([answer.all, answer.others]).toEqual([5, 1]); expect(answer.currencies.map((one) => [one.currency, one.all])).toEqual([['EUR', 5], ['USD', 7.5]])
  })
})
