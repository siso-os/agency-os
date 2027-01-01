// @vitest-environment jsdom
// Orders and the money for them, where it goes wrong: a cent that is lost in a split, two people taking the same payment, the same money
// counted for the order and again for its invoice, more given back than came in, and stock that leaves twice.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { asksFor } from '../workspace/src/asks.ts'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Bill, Order, OrderLine, OrderState, Payment, Row, Table } from '../workspace/src/base/model.ts'
import { promised } from '../workspace/src/base/words.ts'
import { reachOf } from '../workspace/src/hands/may.ts'
import { agree } from '../workspace/src/hands/answer.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { billSum, months } from '../workspace/src/money/sums.ts'
import { refused } from '../workspace/src/people/refused.ts'
import { sample } from '../workspace/src/sample.ts'
import { cameThrough, channelWords } from '../workspace/src/orders/desk-words.ts'
import { said as orderSaid } from '../workspace/src/orders/said-kind.ts'
import { serverSays } from '../workspace/src/orders/said.ts'
import { supplierWords } from '../workspace/src/orders/supplier-words.ts'
import { billFor, bring, comeBack, isKept, mayBill, pay, turnBack, type Paid } from '../workspace/src/order-rules/acts.ts'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { balance, bookOf, trial } from '../workspace/src/order-rules/book.ts'
import { bySoon, isLate, needOf } from '../workspace/src/order-rules/heaps.ts'
import { cutOf, leftOf, mayBe, nextNumber, nextOf, rateOf, returned, standing, sumOf, worthBack, worthOf, wrongOrder } from '../workspace/src/order-rules/order.ts'
import { viewTill, billsAfter, kindOf, potFor, wrongPay } from '../workspace/src/order-rules/pay.ts'
import { stopSays, wrongStep } from '../workspace/src/order-rules/say.ts'
import { byBatch, keptFor, takeIn } from '../workspace/src/stock/goods.ts'
import { levelOf } from '../workspace/src/stock/stock.ts'
import { meets } from '../workspace/src/yes/gate.ts'
import { gateSays } from '../workspace/src/yes/say.ts'

beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: new Date('2027-03-03T10:00:00') }) })
let made = 0
const line = (price: number, count = 1, more: Partial<OrderLine> = {}): OrderLine => ({ id: `l${++made}`, words: 'Thing', count, price, tax: '0', ...more })
const STEPS: Record<OrderState, OrderState[]> = { draft: [], confirmed: ['confirmed'], ready: ['confirmed', 'ready'], over: ['confirmed', 'ready', 'over'], cancelled: ['confirmed', 'cancelled'] }
const order = (state: OrderState, lines: OrderLine[], more: Partial<Order> = {}): Order => ({ id: `o${++made}`, number: String(1000 + made), who: 'Ada', lines, currency: 'EUR', state, steps: STEPS[state].map((to, n) => ({ id: `s${n}`, to, by: 'me', at: n })), by: 'me', at: 0, ...more })
const paid = (amount: number, more: Partial<Payment> = {}): Payment => ({ id: `p${++made}`, dir: 'in', way: 'card', for: 'rest', amount, currency: 'EUR', by: 'me', at: made, ...more })
const open = (more: Record<string, unknown[]> = {}, currency = 'EUR') => new Box(memorySource(), { ...bare({ name: 'House', currency }), ...more } as never)
const adds = (sum: ReturnType<typeof sumOf>) => { expect(sum.lines.reduce((n, one) => n + one.all, 0)).toBe(sum.all); expect(sum.net + sum.tax).toBe(sum.all); expect(sum.rates.reduce((n, one) => n + one.tax, 0)).toBe(sum.tax); expect(sum.rates.reduce((n, one) => n + one.net, 0)).toBe(sum.net) }

describe('the day an order is promised for', () => {
  it.each([['2027-03-03', 'today'], ['2027-03-04', 'tomorrow'], ['2027-03-02', 'yesterday'], ['2027-03-09', '9 Mar'], ['2028-01-02', '2 Jan 2028'], ['', '']])('%s reads "%s"', (key, says) => { expect(promised(key).replace(/^(Mar|Jan) (\d+),?/, '$2 $1')).toBe(says) })
})

describe('what an order comes to', () => {
  it.each<[string, Parameters<typeof sumOf>[0], number, number, number]>([
    ['nothing in it', { lines: [] }, 0, 0, 0],
    ['one thing', { lines: [line(1999)] }, 1999, 0, 1999],
    ['a count times a price', { lines: [line(333, 3)] }, 999, 0, 999],
    ['half a cent goes up', { lines: [line(1, 0.5)] }, 1, 0, 1],
    ['a weight', { lines: [line(1299, 0.35)] }, 455, 0, 455],
    ['0.1 three times, with no crumbs of a computer', { lines: [line(10, 0.1 + 0.2)] }, 3, 0, 3],
    ['tax on top', { lines: [line(1000, 1, { tax: '20' })] }, 1000, 200, 1200],
    ['tax on top, half a cent up', { lines: [line(1050, 1, { tax: '5' })] }, 1050, 53, 1103],
    ['tax in the price', { lines: [line(1200, 1, { tax: '20' })], taxIn: true }, 1000, 200, 1200],
    ['tax in a price that does not divide', { lines: [line(1000, 1, { tax: '19' })], taxIn: true }, 840, 160, 1000],
    ['a rate with a part', { lines: [line(10_000, 1, { tax: '8.875' })] }, 10_000, 888, 10_888],
    ['one rate is rounded once, not for each line', { lines: [line(33, 1, { tax: '10' }), line(33, 1, { tax: '10' }), line(33, 1, { tax: '10' })] }, 99, 10, 109],
    ['two rates are rounded on their own', { lines: [line(105, 1, { tax: '10' }), line(105, 1, { tax: '10.0' }), line(110, 1, { tax: '5' })] }, 320, 27, 347],
    ['a percentage off one line', { lines: [line(999, 1, { off: { percent: '15' } })] }, 849, 0, 849],
    ['an amount off one line', { lines: [line(500, 2, { off: { cents: 150 } }), line(100)] }, 950, 0, 950],
    ['never more off than there is', { lines: [line(500, 1, { off: { cents: 900 } })] }, 0, 0, 0],
    ['more than 100 percent off is all of it', { lines: [line(500, 1, { off: { percent: '140' } })] }, 0, 0, 0],
    ['off everything comes before the tax', { lines: [line(1000, 1, { tax: '20' })], off: { percent: '10' } }, 900, 180, 1080],
    ['off a line, then off everything', { lines: [line(1000, 1, { off: { percent: '10' } }), line(100)], off: { cents: 100 } }, 900, 0, 900],
    ['a discount that does not divide', { lines: [line(100), line(100), line(100)], off: { cents: 100 } }, 200, 0, 200],
    ['a discount and tax in the price', { lines: [line(1200, 1, { tax: '20' })], off: { cents: 200 }, taxIn: true }, 833, 167, 1000],
    ['something for free beside something that is not', { lines: [line(0, 4, { tax: '20' }), line(500, 1, { tax: '20' })], off: { percent: '50' } }, 250, 50, 300],
  ])('%s', (_, given, net, tax, all) => { const sum = sumOf(given); expect([sum.net, sum.tax, sum.all]).toEqual([net, tax, all]); adds(sum) })
  it.each([['VND', 125_000, 3, '8', 405_000], ['JPY', 333, 1, '10', 366]])('money with no cents: %s', (_, price, count, tax, all) => { const sum = sumOf({ lines: [line(price, count, { tax })] }); expect(sum.all).toBe(all); adds(sum) })
  it('gives a discount out over rates, so each rate has its own part of it', () => {
    const sum = sumOf({ lines: [line(3000, 1, { tax: '20' }), line(1000, 1, { tax: '5' })], off: { cents: 400 } })
    expect(sum.rates).toEqual([{ rate: '20', net: 2700, tax: 540 }, { rate: '5', net: 900, tax: 45 }]); expect(sum.lines.map((one) => one.share)).toEqual([300, 100]); adds(sum)
  })
  it('adds up to the cent for a thousand orders of every kind', () => {
    let seed = 7; const roll = (n: number) => (seed = (seed * 48271) % 2147483647) % n
    for (let k = 0; k < 1000; k += 1) {
      const lines = Array.from({ length: 1 + roll(6) }, () => line(roll(20_000), (1 + roll(40)) / (roll(3) ? 1 : 4), { tax: ['0', '5', '7.7', '19', '20'][roll(5)]!, ...(roll(3) ? {} : { off: roll(2) ? { percent: String(roll(100)) } : { cents: roll(5000) } }) }))
      const given = { lines, taxIn: !roll(2), ...(roll(2) ? { off: roll(2) ? { percent: String(roll(60)) } : { cents: roll(9000) } } : {}) }, sum = sumOf(given)
      adds(sum); expect(sum.lines.every((one) => one.all >= 0 && one.tax >= 0 && one.net >= 0)).toBe(true); expect(sum.full - sum.off).toBe(given.taxIn ? sum.all : sum.net)
    }
  })
  it.each([['20', '20'], [' 20,0 % ', '20'], ['007.70', '7.7'], ['', '0'], ['-5', '0'], ['ten', '0'], [undefined, '0']])('reads the rate %j as %s', (said, is) => expect(rateOf(said)).toBe(is))
  it('takes nothing off for a discount of nothing, or of less', () => { expect(cutOf(500, undefined)).toBe(0); expect(cutOf(500, { cents: -40 })).toBe(0); expect(cutOf(500, { percent: '-3' })).toBe(0) })
})

describe('the road an order goes', () => {
  it('goes one step at a time', () => {
    const lines = [line(100)]
    expect(nextOf('draft')).toBe('confirmed'); expect(nextOf('over')).toBeUndefined(); expect(nextOf('cancelled')).toBeUndefined()
    expect(mayBe(order('draft', lines), 'ready')).toBe('road'); expect(mayBe(order('draft', lines), 'confirmed')).toBeUndefined()
    expect(mayBe(order('ready', lines), 'ready')).toBe('twice'); expect(mayBe(order('confirmed', lines), 'draft')).toBeUndefined(); expect(mayBe(order('ready', lines), 'draft')).toBe('road')
  })
  it('is not confirmed with nothing in it', () => { expect(mayBe(order('draft', []), 'confirmed')).toBe('empty'); expect(mayBe(order('draft', [line(100, 0)]), 'confirmed')).toBe('empty'); expect(mayBe(order('draft', [line(100, 1, { words: ' ' })]), 'confirmed')).toBe('empty') })
  it('is cancelled until it is handed over, and comes back after that', () => { for (const state of ['draft', 'confirmed', 'ready'] as const) expect(mayBe(order(state, [line(1)]), 'cancelled')).toBeUndefined(); expect(mayBe(order('over', [line(1)]), 'cancelled')).toBe('road') })
  it('keeps its prices once it is confirmed', () => {
    const was = order('confirmed', [line(100)]), free = { money: false, billed: false }
    expect(wrongOrder(was, { ...was, lines: [{ ...was.lines[0]!, price: 90 }] }, free)).toBe('closed'); expect(wrongOrder(was, { ...was, note: 'At the back door' } as Order, free)).toBeUndefined()
    const draft = order('draft', [line(100)]); expect(wrongOrder(draft, { ...draft, lines: [line(90)] }, free)).toBeUndefined(); expect(wrongOrder(draft, { ...draft, lines: [line(90)] }, { money: false, billed: true })).toBe('billed')
  })
  it('refuses a price that is no whole number of cents', () => { const draft = order('draft', [line(100)]); expect(wrongOrder(draft, { ...draft, lines: [line(9.5)] }, { money: false, billed: false })).toBe('amount'); expect(wrongOrder(null, { ...draft, lines: [line(-1)] }, { money: false, billed: false })).toBe('amount') })
  it('does not let anybody write what happened anew', () => {
    const was = order('ready', [line(100)]), free = { money: false, billed: false }
    expect(wrongOrder(was, { ...was, steps: [] }, free)).toBe('twice'); expect(wrongOrder(was, { ...was, state: 'over' }, free)).toBe('steps'); expect(wrongOrder(was, { ...was, state: 'confirmed', steps: was.steps.slice(0, -1) }, free)).toBeUndefined()
  })
  it('only throws away a draft nobody was promised and nobody paid for', () => {
    const free = { money: false, billed: false }
    expect(wrongOrder(order('draft', []), null, free)).toBeUndefined(); expect(wrongOrder(order('draft', []), null, { money: true, billed: false })).toBe('kept'); expect(wrongOrder(order('cancelled', []), null, free)).toBe('kept')
    expect(wrongOrder({ ...order('confirmed', []), state: 'draft' }, null, free)).toBe('kept')
  })
  it('counts on from the highest number', () => { expect(nextNumber([])).toBe('1001'); expect(nextNumber([{ number: '1041' }, { number: 'A-1007' }])).toBe('1042') })
})

describe('what came back', () => {
  const three = () => order('over', [line(1000, 3, { tax: '20' }), line(500)], { off: { cents: 100 } })
  const back = (one: Order, ...counts: [number, number][]): Order => ({ ...one, back: counts.map(([n, count], k) => ({ id: `b${k}`, by: 'me', at: k, lines: [{ line: one.lines[n]!.id, count }] })) })
  it('is part of it, then all of it', () => { const one = three(); expect(standing(one)).toBe('over'); expect(standing(back(one, [0, 1]))).toBe('part'); expect(standing(back(one, [0, 3], [1, 1]))).toBe('back'); expect(leftOf(back(one, [0, 1]), one.lines[0]!)).toBe(2) })
  it('is worth what was paid for it, discount and tax and all, and all of it is worth exactly the total', () => {
    const one = three(), sum = sumOf(one)
    expect(returned(back(one, [0, 1])).all).toBe(Math.round(sum.lines[0]!.all / 3)); expect(returned(back(one, [0, 1], [0, 1], [0, 1], [1, 1])).all).toBe(sum.all); expect(worthOf(back(one, [0, 3], [1, 1]))).toBe(0)
  })
  it('gives three returns of a third of 10.00 as 3.33, 3.34 and 3.33', () => {
    let one = order('over', [line(1000, 3, { off: { cents: 2000 } })]); const id = one.lines[0]!.id, got: number[] = []
    for (let n = 0; n < 3; n += 1) { got.push(worthBack(one, [{ line: id, count: 1 }])); one = { ...one, back: [...(one.back ?? []), { id: `${n}`, by: 'me', at: n, lines: [{ line: id, count: 1 }] }] } }
    expect(got).toEqual([333, 334, 333])
  })
  it('is never more than they got, and only after they got it', () => {
    const box = open({ order: [{ ...three(), id: 'o' }, { ...three(), id: 'r', state: 'ready' }] }), id = box.one('order', 'o')!.lines[0]!.id
    expect(comeBack(box, 'o', [{ line: id, count: 4 }])).toBe('count'); expect(comeBack(box, 'o', [{ line: id, count: 2 }])).toBeUndefined(); expect(comeBack(box, 'o', [{ line: id, count: 2 }])).toBe('count'); expect(comeBack(box, 'o', [])).toBe('count')
    expect(comeBack(box, 'o', [{ line: 'other', count: 1 }])).toBe('count'); expect(comeBack(box, 'r', [{ line: box.one('order', 'r')!.lines[0]!.id, count: 1 }])).toBe('road')
  })
  it('of a weight has no crumbs left over', () => { const one = back(order('over', [line(1000, 0.3)]), [0, 0.1], [0, 0.2]); expect(leftOf(one, one.lines[0]!)).toBe(0); expect(standing(one)).toBe('back') })
})

describe('the cash book', () => {
  it('is always nothing, all sides together', () => { const book = bookOf([paid(500, { way: 'cash' }), paid(1500), paid(300, { dir: 'back', way: 'cash' })], 'EUR'); expect((['cash', 'card', 'transfer', 'customers'] as const).map((one) => balance(book, one))).toEqual([200, 1500, 0, -1700]); expect(trial(book)).toBe(0) })
  it('refuses what is there twice, is no whole cent, or is other money', () => { const one = paid(500); expect(() => bookOf([one, one], 'EUR')).toThrow('already'); expect(() => bookOf([paid(0.5)], 'EUR')).toThrow('integer'); expect(() => bookOf([one], 'USD')).toThrow('ledger is USD') })
})

const start = (state: OrderState = 'confirmed', price = 10_000, more: Partial<Order> = {}) => open({ order: [order(state, [line(price)], { id: 'o', number: '1001', ...more })] }, more.currency)
const pot = (box: Box) => potFor(box, { order: 'o' })!
const take = (box: Box, amount: number, more: Partial<Paid> = {}) => pay(box, { order: 'o', way: 'card', amount, ...more })
describe('money for an order', () => {
  it('is a deposit, then the rest', () => {
    const box = start(), first = take(box, 3000) as Payment; expect(first.for).toBe('deposit'); expect([pot(box).paid, pot(box).owes]).toEqual([3000, 7000])
    expect((take(box, 7000) as Payment).for).toBe('rest'); expect([pot(box).owes, pot(box).spare]).toEqual([0, 0])
  })
  it('is a part once it is theirs', () => { const box = start('over'); expect((take(box, 1000) as Payment).for).toBe('part'); expect(kindOf(pot(box), 9000)).toBe('rest') })
  it('shows what is too much', () => { const box = start('over'); take(box, 12_500); expect([pot(box).owes, pot(box).spare]).toEqual([0, 2500]); expect(needOf(box.one('order', 'o')!, pot(box))).toBe('spare') })
  it('stands twice when two people take it at the same moment, and says so', () => {
    const box = start('over'), one = paid(10_000, { order: 'o' }), two = paid(10_000, { order: 'o', way: 'cash' }), world = open({ order: box.all('order') })
    // Each of them saw it unpaid. Both amounts are in the till, so neither is thrown away.
    expect(wrongPay(box, one)).toBeUndefined(); expect(wrongPay(world, two)).toBeUndefined(); box.put('payment', one); box.put('payment', two)
    expect([pot(box).paid, pot(box).spare]).toEqual([20_000, 10_000]); expect(balance(pot(box).book, 'cash') + balance(pot(box).book, 'card')).toBe(20_000)
  })
  it('is written once when the same payment is sent twice', () => { const box = start(), one = take(box, 100) as Payment; expect(wrongPay(box, one)).toBe('entry') })
  it('goes back up to what came in and no further', () => {
    const box = start('over'); expect(take(box, 1, { back: true })).toBe('nothing'); take(box, 5000); expect(take(box, 5001, { back: true })).toBe('more')
    expect(take(box, 2000, { back: true })).toMatchObject({ dir: 'back', for: 'part' }); expect(take(box, 3001, { back: true })).toBe('more'); expect(take(box, 3000, { back: true })).toMatchObject({ for: 'rest' }); expect([pot(box).paid, pot(box).owes]).toEqual([0, 10_000])
  })
  it.each([0, -5, 1.5, Number.NaN, Infinity])('is not %s', (amount) => expect(take(start(), amount)).toBe('amount'))
  it('is in the money of the order', () => { const box = start('confirmed', 125_000, { currency: 'VND' }); expect(wrongPay(box, paid(100, { order: 'o' }))).toBe('money'); expect(take(box, 125_000)).toMatchObject({ currency: 'VND' }); expect(pot(box).owes).toBe(0) })
  it('is not taken for one that was cancelled, but still goes back', () => {
    const box = start(); take(box, 4000); expect(bring(box, 'o', 'cancelled')).toBeUndefined(); expect([pot(box).worth, pot(box).owes, pot(box).spare]).toEqual([0, 0, 4000])
    expect(take(box, 100)).toBe('closed'); expect(needOf(box.one('order', 'o')!, pot(box))).toBe('spare'); expect(take(box, 4000, { back: true })).toMatchObject({ for: 'rest' }); expect(needOf(box.one('order', 'o')!, pot(box))).toBeUndefined()
  })
  it('is too much when something comes back that was paid for', () => { const box = start('over', 1000, {}); take(box, 1000); comeBack(box, 'o', [{ line: box.one('order', 'o')!.lines[0]!.id, count: 1 }]); expect(pot(box).spare).toBe(1000) })
  it('that was written down wrong is turned back with a reason, once, and both stay', () => {
    const box = start(), wrong = take(box, 1000) as Payment
    expect(turnBack(box, wrong.id, ' ')).toBe('why'); const turned = turnBack(box, wrong.id, 'Typed twice') as Payment; expect(turned).toMatchObject({ dir: 'back', turns: wrong.id, amount: 1000, why: 'Typed twice' })
    expect(turnBack(box, wrong.id, 'Again')).toBe('turned'); expect(turnBack(box, turned.id, 'Again')).toBe('turned'); expect(pot(box).entries).toHaveLength(2); expect(pot(box).paid).toBe(0)
  })
  it('is never changed and never thrown away', () => {
    const box = start(), one = take(box, 1000) as Payment, held = { all: box.all.bind(box), one: box.one.bind(box) } as Box
    expect(wrongStep(held, [{ of: 'payment', item: one.id, was: one, now: { ...one, amount: 900 } }])).toBe('entry'); expect(wrongStep(held, [{ of: 'payment', item: one.id, was: one, now: null }])).toBe('entry')
  })
  it('is judged after what is written with it: two refunds in one step', () => {
    const box = start('over'); take(box, 1000); const back = () => paid(600, { dir: 'back', order: 'o' }), one = back(), two = back()
    expect(wrongStep(box, [{ of: 'payment', item: one.id, was: null, now: one }])).toBeUndefined(); expect(wrongStep(box, [{ of: 'payment', item: one.id, was: null, now: one }, { of: 'payment', item: two.id, was: null, now: two }])).toBe('more')
  })
  it('for nothing that is here is refused', () => { expect(pay(start(), { order: 'gone', way: 'cash', amount: 1 })).toBe('gone'); expect(wrongPay(start(), paid(1))).toBe('gone') })
})

describe('an order and its invoice', () => {
  const billed = (more: Partial<Order> = {}) => { const box = start('confirmed', 10_000, more), bill = billFor(box, box.one('order', 'o')!); box.put('bill', { ...bill, state: 'sent' }); return { box, bill: bill.id } }
  it('come to the same cent, whatever is in it', () => {
    const lines = [line(1999, 3, { tax: '20', off: { percent: '12.5' } }), line(777, 1, { tax: '5' }), line(50, 0.5)], box = open()
    for (const more of [{}, { taxIn: true }, { off: { cents: 333 } }, { off: { percent: '7' }, taxIn: true }] as Partial<Order>[]) { const one = order('confirmed', lines, more); expect(billSum(billFor(box, one)).all).toBe(sumOf(one).all) }
  })
  it('are one pot: the same money is there once', () => {
    const { box, bill } = billed(); take(box, 4000); expect(potFor(box, { bill })).toMatchObject({ paid: 4000, owes: 6000 }); pay(box, { bill, way: 'transfer', amount: 6000 })
    expect(pot(box)).toMatchObject({ paid: 10_000, owes: 0, spare: 0 }); expect(potFor(box, { bill })!.entries).toHaveLength(2)
  })
  it('settle each other, and a payment turned back opens the invoice again', () => { const { box, bill } = billed(), one = take(box, 10_000) as Payment; expect(box.one('bill', bill)!.state).toBe('paid'); turnBack(box, one.id, 'It bounced'); expect(box.one('bill', bill)!.state).toBe('sent'); expect(pot(box).owes).toBe(10_000) })
  it('count an invoice that was only marked as paid, and do not count it again when the payment is written', () => {
    const { box, bill } = billed(); box.patch('bill', bill, { state: 'paid', paid: '2027-03-02' }); expect(pot(box)).toMatchObject({ paid: 10_000, unsaid: 10_000, owes: 0 }); take(box, 10_000); expect(pot(box)).toMatchObject({ paid: 10_000, unsaid: 0, spare: 0 })
  })
  it('let go of each other when the invoice is cancelled: the order is still paid', () => { const { box, bill } = billed(); pay(box, { order: 'o', bill, way: 'card', amount: 10_000 }); box.patch('bill', bill, { state: 'void' }); expect(pot(box)).toMatchObject({ paid: 10_000, owes: 0 }); expect(mayBill(pot(box))).toBe(true) })
  it('are written once', () => { const box = start(); expect(mayBill(pot(box))).toBe(true); box.put('bill', billFor(box, box.one('order', 'o')!)); expect(mayBill(pot(box))).toBe(false); expect(mayBill(pot(start('draft')))).toBe(false) })
  it('take the draft invoice away with a cancelled order, and leave one that went out', () => {
    const box = start(), bill = billFor(box, box.one('order', 'o')!); box.put('bill', bill); bring(box, 'o', 'cancelled'); expect(box.one('bill', bill.id)).toBeUndefined()
    const { box: sent, bill: id } = billed(); bring(sent, 'o', 'cancelled'); expect(sent.one('bill', id)!.state).toBe('sent'); expect(potFor(sent, { bill: id })!.owes).toBe(0)
  })
  it('an invoice with no order is paid in parts too', () => {
    const bill: Bill = { id: 'b', way: 'in', number: 'INV-1', who: 'Bo', lines: [{ id: 'x', words: 'Work', count: 2, price: 5000 }], tax: '20', currency: 'EUR', sent: '2027-03-01', due: '2027-03-15', state: 'sent', by: 'me', at: 0 }, box = open({ bill: [bill] })
    expect(pay(box, { bill: 'b', way: 'cash', amount: 2000 })).toMatchObject({ for: 'part', bill: 'b' }); expect(box.one('bill', 'b')!.state).toBe('sent'); pay(box, { bill: 'b', way: 'card', amount: 10_000 }); expect(box.one('bill', 'b')).toMatchObject({ state: 'paid', paid: '2027-03-03' })
    box.put('bill', { ...bill, id: 'd', state: 'draft' }); expect(pay(box, { bill: 'd', way: 'cash', amount: 1 })).toBe('closed')
  })
  it('has nothing to write on an invoice that is right', () => { const { box } = billed(), at = pot(box); expect(billsAfter(at, at)).toEqual([]) })
})

const SHELF: Table = { id: 'things', name: 'Things', one: 'Thing', icon: 'Table2', order: 1, by: 'me', at: 0, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'In stock', type: 'number' }], stock: { field: 'here', moves: [] } } as Table
describe('what an order takes off the shelf', () => {
  const shop = (state: OrderState = 'ready') => open({ table: [SHELF], row: [{ id: 'mug', table: 'things', order: 1, values: { name: 'Mug', here: 20 }, by: 'me', at: 0, made: 0 } as Row], order: [order(state, [line(500, 3, { stock: 'mug' }), line(100, 2)], { id: 'o' })] })
  const here = (box: Box) => levelOf(box, SHELF, box.one('row', 'mug')!)
  it('keeps them from the moment it is confirmed, as many as there are, and lets go when it is cancelled or a draft again', () => {
    const box = shop('draft'), kept = () => keptFor(box, 'mug', 'o'); bring(box, 'o', 'confirmed'); expect(kept()).toBe(3); expect(here(box)).toBe(20); bring(box, 'o', 'draft'); expect(kept()).toBe(0); bring(box, 'o', 'confirmed'); bring(box, 'o', 'cancelled'); expect(kept()).toBe(0); expect(here(box)).toBe(20)
    const few = open({ table: [SHELF], row: [{ id: 'mug', table: 'things', order: 1, values: { name: 'Mug', here: 2 }, by: 'me', at: 0, made: 0 } as Row], order: [order('draft', [line(500, 3, { stock: 'mug' })], { id: 'o' })] })
    // Two there and three wanted: only sold ahead on purpose, and then the two are kept meanwhile.
    expect(bring(few, 'o', 'confirmed')).toBe('few'); expect(few.one('order', 'o')!.state).toBe('draft'); few.patch('order', 'o', { sellAhead: true }); bring(few, 'o', 'confirmed'); expect(keptFor(few, 'mug', 'o')).toBe(2)
    bring(few, 'o', 'ready'); expect(bring(few, 'o', 'over')).toBeUndefined(); expect(here(few)).toBe(-1); expect(keptFor(few, 'mug', 'o')).toBe(0)
  })
  it('takes them from the batch that goes first, back to it, and not from a batch that has not that many', () => {
    const box = shop('confirmed'); byBatch(box, 'mug'); takeIn(box, 'mug', { n: 5, code: 'K1', until: '2099-01-01', cents: 200 })
    bring(box, 'o', 'ready'); bring(box, 'o', 'over'); expect(here(box)).toBe(22); expect(box.all('trip').filter((one) => one.do === 'out').map((one) => [one.order, one.who, one.n])).toEqual([['o', box.one('order', 'o')!.who, 3]])
    comeBack(box, 'o', [{ line: box.one('order', 'o')!.lines[0]!.id, count: 2 }], { shelf: true }); expect(here(box)).toBe(24)
    box.put('order', order('ready', [line(500, 90, { stock: 'mug' }), line(1, 1)], { id: 'big' })); expect(bring(box, 'big', 'over')).toBe('shelf'); expect(box.one('order', 'big')!.state).toBe('ready'); expect(here(box)).toBe(24)
  })
  it('leaves when it is handed over, not before, and once', () => { const box = shop('confirmed'); bring(box, 'o', 'ready'); expect(here(box)).toBe(20); bring(box, 'o', 'over'); expect(here(box)).toBe(17); expect(bring(box, 'o', 'over')).toBe('twice'); expect(here(box)).toBe(17) })
  it('is there again after undo', () => { const box = shop(); bring(box, 'o', 'over'); box.undo(); expect(box.one('order', 'o')!.state).toBe('ready'); expect(here(box)).toBe(20) })
  it('goes back on it only when somebody says so', () => { const box = shop(), id = box.one('order', 'o')!.lines[0]!.id; bring(box, 'o', 'over'); comeBack(box, 'o', [{ line: id, count: 1 }], { why: 'Broken' }); expect(here(box)).toBe(17); comeBack(box, 'o', [{ line: id, count: 2 }], { shelf: true }); expect(here(box)).toBe(19) })
})

describe('what has to happen next', () => {
  it('is one thing for each order', () => {
    const none = { owes: 0, spare: 0 }, owed = { owes: 5, spare: 0 }, need = (state: OrderState, at = none) => needOf(order(state, [line(5)]), at)
    expect((['draft', 'confirmed', 'ready', 'over', 'cancelled'] as const).map((state) => need(state))).toEqual(['confirm', 'make', 'hand', undefined, undefined]); expect(need('over', owed)).toBe('owe'); expect(need('ready', owed)).toBe('hand'); expect(need('over', { owes: 0, spare: 1 })).toBe('spare')
  })
  it('comes soonest first, and is late the day after', () => {
    const a = order('ready', [], { day: '2027-03-05' }), b = order('ready', [], { day: '2027-03-02', time: '09:00' }), c = order('ready', []), d = order('ready', [], { day: '2027-03-02', time: '08:00' })
    expect([a, b, c, d].sort(bySoon)).toEqual([d, b, a, c]); expect(isLate(b, '2027-03-03')).toBe(true); expect(isLate(a, '2027-03-05')).toBe(false); expect(isLate({ ...b, state: 'over' }, '2027-03-03')).toBe(false)
  })
  it('starts a new one with the tax and the money of the last', () => { const box = open({ order: [order('over', [line(5, 1, { tax: '19' })], { number: '1044', taxIn: true, currency: 'USD' })] }), one = newOrder(box); expect(one).toMatchObject({ number: '1045', taxIn: true, currency: 'USD', state: 'draft' }); expect(one.lines[0]!.tax).toBe('19'); expect(newLine().count).toBe(1) })
  it('steps Vietnamese 8% VAT up to 10% across the 2027-01-01 Vietnam midnight without touching 2026, 0%, or other currencies', () => {
    const vnAt2026End = Date.parse('2026-12-31T23:30:00+07:00'), vnAt2027Start = Date.parse('2027-01-01T00:05:00+07:00')
    vi.useFakeTimers({ now: new Date(vnAt2027Start) })
    const vnOpen = (orders: Order[], currency = 'VND', zone = 'Asia/Ho_Chi_Minh') => new Box(memorySource(), { ...bare({ name: 'Shop', currency, zone }), order: orders } as never)
    // Even if the 2026 order carried a 2027 delivery day, it was created in 2026 so 2027-01-01 (still 2026-12-31T17:05Z in UTC) steps up to 10%.
    const box8 = vnOpen([order('over', [line(100_000, 1, { tax: '8%' })], { number: '1044', currency: 'VND', at: vnAt2026End, day: '2027-01-05' })])
    expect(newOrder(box8).lines[0]!.tax).toBe('10')
    // Backdated 2026 order keeps 8%.
    expect(newOrder(box8, { at: Date.parse('2026-12-31T23:55:00+07:00') }).lines[0]!.tax).toBe('8%')
    // Imported 0% stays 0%, explicit 2027 8% is respected, and USD orders stay untouched.
    expect(newOrder(vnOpen([order('over', [line(100_000, 1, { tax: '0' })], { number: '1044', currency: 'VND', at: vnAt2026End })])).lines[0]!.tax).toBe('0')
    expect(newOrder(vnOpen([order('over', [line(100_000, 1, { tax: '8' })], { number: '1044', currency: 'VND', at: vnAt2027Start })])).lines[0]!.tax).toBe('8')
    expect(newOrder(vnOpen([order('over', [line(100, 1, { tax: '8' })], { number: '1044', currency: 'USD', at: vnAt2026End })], 'USD')).lines[0]!.tax).toBe('8')
  })
})

describe('who has to say yes', () => {
  const change = (of: 'order' | 'payment', was: unknown, now: unknown) => ({ of, item: 'x', was, now }) as Parameters<typeof meets>[2]
  const gate = (on: 'refund' | 'off', over?: number) => ({ on, who: 'owner', ...(over === undefined ? {} : { over }) }) as Parameters<typeof meets>[1]
  it('for a refund, from an amount on', () => {
    const box = open(), back = change('payment', null, paid(5000, { dir: 'back' }))
    expect(meets(box, gate('refund'), back)).toBe(true); expect(meets(box, gate('refund', 5000), back)).toBe(false); expect(meets(box, gate('refund', 4999), back)).toBe(true); expect(meets(box, gate('refund', 9000), change('payment', null, paid(1, { dir: 'back', currency: 'USD' })))).toBe(true); expect(meets(box, gate('refund'), change('payment', null, paid(5000)))).toBe(false)
  })
  it('for a cancelled order, when it had been confirmed', () => {
    const box = open(), off = (one: Order) => change('order', one, { ...one, state: 'cancelled' })
    expect(meets(box, gate('off'), off(order('ready', [])))).toBe(true); expect(meets(box, gate('off'), off(order('draft', [])))).toBe(false); expect(meets(box, gate('off'), off({ ...order('confirmed', []), state: 'draft' }))).toBe(true); expect(meets(box, gate('off'), change('order', order('ready', []), order('over', [])))).toBe(false)
  })
  it('is said in both languages', () => { const box = open(); for (const on of ['refund', 'off'] as const) for (const lang of ['en', 'vi'] as const) { box.patch('house', 'house', { lang }); const said = gateSays(box, gate(on, 5000), lang); expect(said).not.toMatch(/\{\w+\}|undefined/) } })
  it('and an agent always asks before money goes back', () => { const box = open(); expect(reachOf(change('payment', null, paid(100)) as never)).toBe('money'); expect(stopSays('more', 'vi')).toContain('nhiều hơn'); expect(stopSays('more', 'en')).toContain('came in') })
})

describe('orders in the hands of an agent', () => {
  const shop = () => { const box = new Box(memorySource(), sample()); return box }
  const did = (box: Box, input: unknown) => act(box, 'scout', 'order', input), deed = (box: Box, id?: string) => box.one('deed', id)!
  it('reads them by what comes next, and one in full', () => {
    const box = shop(), all = did(box, {}).text; expect(all).toContain('## To confirm: 2'); expect(all).toContain('## Not paid: 1'); expect(all).toContain('## Money to give back: 1'); expect(all).not.toContain('Aldgate')
    const one = act(box, 'scout', 'open', { what: 'order/o-northline' }).text; expect(one).toContain('Paid 423.30, not paid 0.00'); expect(one).toContain('takes back a wrong one'); expect(act(box, 'scout', 'find', { words: 'Quarry' }).text).toContain('order/o-quarry')
  })
  it('writes a draft by itself, and asks before it is promised', () => {
    const box = shop(), made = did(box, { who: 'Harbour Café', lines: [{ words: 'Mugs', count: 12, price: 8.5, tax: '20', off: '10%' }] }); expect(made.wrong).toBeFalsy(); expect(made.text).toContain('110.16'); const one = box.all('order').find((each) => each.who === 'Harbour Café')!; expect(one).toMatchObject({ number: '1042', state: 'draft' })
    const asked = did(box, { order: one.number, state: 'confirmed' }); expect(box.one('order', one.id)!.state).toBe('draft'); expect(deed(box, asked.deed).state).toBe('asks'); expect(agree(box, deed(box, asked.deed))).toBe('done'); expect(box.one('order', one.id)!.state).toBe('confirmed')
  })
  it('asks before it takes money or gives it back, whatever it may do alone', () => {
    const box = shop(); box.patch('person', 'scout', { may: { money: 'alone' } } as never); const took = did(box, { order: '1034', pay: { way: 'card' } }); expect(took.text).toContain('Took 149.60'); expect(potFor(box, { order: 'o-orchard' })!.owes).toBe(0)
    const back = did(box, { order: '1033', pay: { way: 'card', back: true } }); expect(deed(box, back.deed).state).toBe('asks'); expect(potFor(box, { order: 'o-tideway' })!.spare).toBe(10_560); expect(agree(box, deed(box, back.deed))).toBe('done'); expect(potFor(box, { order: 'o-tideway' })!.spare).toBe(0)
  })
  it.each([[{ state: 'ready' }, 'Say which order'], [{ order: '1041', state: 'over' }, 'one step at a time'], [{ order: '1038', lines: [{ words: 'x', price: 1 }] }, 'fixed'], [{ order: '1035', pay: { way: 'cash', amount: 5 } }, 'fixed'], [{ order: '1034', pay: { way: 'cash', amount: 500, back: true } }, 'No more can go back'], [{ who: 'A' }, 'at least one line'], [{ order: '1041', day: 'soon' }, 'not a day']])('says what is wrong with %j', (input, says) => { const told = did(shop(), input); expect(told.wrong).toBe(true); expect(told.text).toContain(says) })
})

describe('what waits for somebody', () => {
  const asks = (me: string) => { const box = new Box(memorySource(), { ...sample(), house: [{ ...sample().house![0]!, me }] }); return { box, all: asksFor('en').orders(box) } }
  it('is an order on its day, one that is late, and money that is missing', () => {
    expect(asks('tom').all.map((one) => one.title)).toEqual(['Give back US$105.60: Tideway Boats', 'Make ready for Fjord Supply']); expect(asks('marcus').all[0]).toMatchObject({ title: 'Hand over to Lantern Foods', line: expect.stringContaining('Late') }); expect(asks('hana').all[0]!.title).toContain('Not paid: Orchard Clinic'); expect(asks('leo').all).toEqual([])
  })
  it('is done with one press', () => { const { box, all } = asks('marcus'); void all[0]!.yes!.run(); expect(box.one('order', 'o-lantern')!.state).toBe('over'); expect(asksFor('en').orders(box)[0]!.title).toContain('Not paid') })
})

describe('what the server lets through', () => {
  const pots = () => { const box = start('over'); take(box, 1000); return box }
  it('shares balances between screens until a payment changes or a new view arrives', () => {
    const box = pots(), one = box.one('order', 'o')!, first = viewTill(box)
    expect(viewTill(box).order(one)).toBe(first.order(one))
    const payment = box.all('payment')[0]!
    box.patch('payment', payment.id, { amount: payment.amount + 1 })
    expect(viewTill(box).order(one).paid).toBe(first.order(one).paid + 1)
    const seen = viewTill(box)
    box.again(bare())
    expect(viewTill(box)).not.toBe(seen)
  })
  it('refuses the same things a page does', () => { const box = pots(), was = box.one('order', 'o')!, said = (step: Parameters<typeof refused>[1]) => refused(box, step); expect(said([{ of: 'order', item: 'o', was, now: { ...was, state: 'draft', steps: [] } }] as never)).toBeTruthy(); expect(said([{ of: 'payment', item: 'x', was: null, now: paid(1001, { id: 'x', order: 'o', dir: 'back' }) }] as never)).toContain('No more can go back'); expect(said([{ of: 'payment', item: 'y', was: null, now: paid(1000, { id: 'y', order: 'o', dir: 'back' }) }] as never)).toBeFalsy() })
})

describe('months of money', () => {
  it('count a payment on its day, and an invoice for what no payment says', () => {
    const now = new Date('2027-03-20').getTime(), feb = new Date('2027-02-10').getTime(), bill = { id: 'b', way: 'in', number: '1', who: 'A', lines: [{ id: 'l', words: 'x', count: 1, price: 10_000 }], tax: '0', currency: 'EUR', sent: '2027-02-01', due: '2027-03-01', state: 'paid', paid: '2027-03-02', by: 'me', at: 0 } as Bill
    const last = (entries: Payment[]) => months([bill], 'EUR', 2, now, entries).map((one) => one.in); expect(last([])).toEqual([0, 100]); expect(last([paid(4000, { bill: 'b', at: feb }), paid(6000, { bill: 'b', at: now })])).toEqual([40, 60]); expect(last([paid(4000, { bill: 'b', at: feb })])).toEqual([40, 60])
    const both = paid(4000, { bill: 'b', order: 'o', at: feb })
    expect(months([{ ...bill, order: 'o' }], 'EUR', 2, now, [both]).map(one => one.in)).toEqual([40, 60])
    const wrong = paid(4000, { bill: 'b', at: feb }); expect(last([wrong, { ...wrong, id: 'z', dir: 'back', turns: wrong.id }])).toEqual([0, 100])
  })
})

describe('a rule of the house', () => {
  const ruled = (on: 'refund' | 'off') => { const all = { ...sample(), house: [{ ...sample().house![0]!, me: 'tom' }], deed: [], gate: [{ id: 'g', on, who: 'owner', by: 'ines', at: 0 }] } as ReturnType<typeof sample>, box = new Box(memorySource(all), all); return box }
  it('holds money that goes back until an owner says yes: it is not given back, and nobody is told it was', async () => {
    const box = ruled('refund'); expect(pay(box, { order: 'o-tideway', way: 'card', amount: 10_560, back: true })).toMatchObject({ dir: 'back' }); expect(await isKept(box)).toBe(false)
    expect(potFor(box, { order: 'o-tideway' })!.spare).toBe(10_560); expect((await box.source.read()).deed!.filter((one) => one.state === 'asks' && one.changes.some((each) => each.of === 'payment'))).toHaveLength(1)
    pay(box, { order: 'o-orchard', way: 'cash', amount: 100 }); expect(await isKept(box)).toBe(true)
  })
  it('holds an order that would be cancelled', async () => { const box = ruled('off'); bring(box, 'o-mira', 'cancelled', 'Too late'); expect(await isKept(box)).toBe(false); expect(box.one('order', 'o-mira')!.state).toBe('confirmed') })
})

describe('orders in the language of the house', () => {
  it('names the channels, and leaves the name a shop was given alone', () => {
    expect((['chat', 'web'] as const).map((one) => [channelWords(one, 'vi'), channelWords(one, 'en')])).toEqual([['Tin nhắn', 'Chat'], ['Trực tuyến', 'Web']])
    const here = { all: () => [{ id: 's1', shop: { name: 'Web Chat Store' } }] } as unknown as Box
    expect(cameThrough(here, { placed: { shop: 's1' } } as unknown as Order, 'web', 'vi')).toBe('Web Chat Store')
    expect(cameThrough(here, undefined, 'web', 'vi')).toBe('Trực tuyến')
  })
  it('tells of a live evening in one language at a time', () => {
    const { vi, en } = orderSaid.evening!.told
    expect(vi).toEqual({ new: 'Tạo buổi phát trực tiếp {name}|Tạo {n} buổi phát trực tiếp', changed: 'Cập nhật buổi phát trực tiếp {name}|Cập nhật {n} buổi phát trực tiếp', gone: 'Xoá buổi phát trực tiếp {name}|Xoá {n} buổi phát trực tiếp' })
    expect(en.new).toMatch(/^Set up the live/)
  })
  it('passes on what the server wrote for people, and neither a code nor English on a Vietnamese page', () => {
    for (const code of ['cost_owner', 'gone', '', undefined, { why: 1 }]) for (const lang of ['vi', 'en']) expect(serverSays(code, lang)).toBeUndefined()
    for (const english of ['You cannot buy for this sale.', 'Only 3 Áo sơ mi left. Enter a smaller quantity.']) { expect(serverSays(english, 'vi')).toBeUndefined(); expect(serverSays(english, 'en')).toBe(english) }
    // Every sentence the supplier desk may answer with gets through, whatever number stands in it.
    for (const own of Object.values(supplierWords('vi')).filter((one) => /[.]$/.test(one))) expect(serverSays(own.replace('{n}', '3'), 'vi')).toBe(own.replace('{n}', '3'))
  })
})
