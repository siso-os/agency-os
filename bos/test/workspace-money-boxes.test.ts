// Every place our money is in: what it opened with, what is in it, what was counted or stands on the statement, and the difference until something explains it.
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Account, Bill, Change, Drawer, Entry, Held, Payment, Person } from '../workspace/src/base/model.ts'
import { clearSafe, countSafe, setOpening, takeBack, writeDown } from '../workspace/src/cash/acts.ts'
import { bookOf, leftOn } from '../workspace/src/cash/book.ts'
import { boxesOf, type MoneyAt } from '../workspace/src/cash/boxes.ts'
import { wrongBook } from '../workspace/src/profit/gate.ts'
import { asSeen } from '../workspace/src/server/sight.ts'

const at = (day: string, hour = 9) => new Date(`${day}T${String(hour).padStart(2, '0')}:00:00`).getTime(), go = (day: string, hour = 12) => vi.setSystemTime(at(day, hour))
beforeEach(() => { vi.useFakeTimers(); go('2026-06-10') }); afterEach(() => { vi.useRealTimers() })
const drawer = (more: Partial<Drawer> = {}): Drawer => ({ id: 'd1', till: 'Front', currency: 'USD', by: 'ann', at: at('2026-06-10'), float: 100_00, moves: [], ...more })
const cash = (id: string, amount: number, more: Partial<Payment> = {}): Payment => ({ id, order: 'o', dir: 'in', way: 'cash', amount, currency: 'USD', by: 'ann', at: at('2026-06-10', 10), drawer: 'd1', ...more }) as Payment
const account = (id: string, cents: number): Account => ({ id, name: id, currency: 'USD', by: 'ann', at: id === 'Everyday' ? 1 : 2, opens: { on: '2026-06-01', cents } })
const line = (id: string, of: string, on: string, cents: number, more: Partial<Entry> = {}): Entry => ({ id, account: of, statement: 's', n: 1, on, cents, words: id, by: 'ann', at: at(on), ...more })
const open = (held: Partial<Held> = {}) => { const box = new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'USD' }), ...held }); box.patch('house', 'house', { till: { names: ['Front', 'Back'] } }); setOpening(box, '2026-06-01', 500_00, 3000_00); return box }
const places = (box: Box, today = '2026-06-10') => boxesOf(box, bookOf(box), today), one = (box: Box, id: string): MoneyAt => places(box).find((each) => each.id === id)!
const row = (box: Box, day: string, dollars: number, dir: 'in' | 'out' = 'out') => writeDown(box, { dir, cents: dollars * 100, where: 'cash', day, heap: 'Postage', words: 'Stamps' }) as Bill

describe('each place', () => {
  const box = () => open({ drawer: [drawer({ moves: [{ id: 'm', dir: 'out', amount: 20_00, why: 'Milk', by: 'ann', at: at('2026-06-10', 11) }] })], payment: [cash('p', 50_00)], account: [account('Everyday', 2000_00), account('Savings', 900_00)] })
  it('says what a till opened with and what is in it; a till that was never opened is not there', () => {
    expect(one(box(), 'till/Front')).toEqual({ id: 'till/Front', kind: 'till', name: 'Front', opened: { on: '2026-06-10', cents: 100_00 }, now: 130_00, off: 0, open: true }); expect(one(box(), 'till/Back')).toBeUndefined()
  })
  it('has the rest of the cash in the safe, and all of them come to what the cash book has', () => {
    const it = box(), now = bookOf(it).now!; expect(one(it, 'safe')).toMatchObject({ opened: { on: '2026-06-01', cents: 500_00 }, now: 400_00, off: 0 }); expect(places(it).reduce((n, each) => n + each.now, 0)).toBe(now.cash + now.bank)
    expect(one(it, 'way')).toMatchObject({ kind: 'way', now: 100_00 }) // 3000 at the bank, 2900 on the two accounts
  })
  it('takes the tills of that evening off what the safe opened with', () => { expect(one(open({ drawer: [drawer({ at: at('2026-05-31') })] }), 'safe').opened!.cents).toBe(400_00) })
  it('has no safe without an opening balance, and leaves other money alone', () => {
    const it = new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'USD' }), drawer: [drawer()], account: [{ ...account('Euro', 5), currency: 'EUR' }] }); expect(places(it).map((each) => each.id)).toEqual(['till/Front'])
  })
})

describe('the difference', () => {
  it('of a till stays until somebody says why', () => {
    const closed = { by: 'ann', at: at('2026-06-10', 18), count: 95_00, expected: 100_00 }, it = open({ drawer: [drawer({ closed })] }), said = open({ drawer: [drawer({ closed: { ...closed, why: 'A wrong note' } })] })
    expect(one(it, 'till/Front')).toMatchObject({ now: 95_00, said: { on: '2026-06-10', cents: 95_00 }, off: -5_00 }); expect(one(said, 'till/Front').off).toBe(0)
  })
  it('of an account is what the statement shows and nobody said what it is', () => {
    const it = open({ account: [account('Everyday', 2000_00)], entry: [line('fee', 'Everyday', '2026-06-08', -7_00)] }); expect(one(it, 'bank/Everyday')).toMatchObject({ opened: { cents: 2000_00 }, now: 2000_00, said: { on: '2026-06-08', cents: 1993_00 }, off: -7_00, of: 1 })
    const bill = writeDown(it, { dir: 'out', cents: 7_00, where: 'bank', day: '2026-06-08', heap: 'Bank', words: 'Fee' }) as Bill; it.patch('entry', 'fee', { did: { by: 'ann', at: Date.now(), acts: [{ do: 'bill', id: bill.id, how: 'made' }] } })
    expect(one(it, 'bank/Everyday')).toMatchObject({ now: 1993_00, off: 0 }); expect(one(it, 'bank/Everyday').of).toBeUndefined()
  })
  it('of the safe is kept as it was found, whatever moves after it', () => {
    const it = open(); countSafe(it, 480_00); expect(one(it, 'safe')).toMatchObject({ now: 500_00, said: { on: '2026-06-10', cents: 480_00 }, off: -20_00 })
    go('2026-06-11'); row(it, '2026-06-11', 100); expect(one(it, 'safe')).toMatchObject({ now: 400_00, off: -20_00 }); expect(it.one('house', 'house')!.safe).toMatchObject({ was: 500_00, cents: 480_00 })
  })
  it('gets smaller with a receipt that turns up late, which stands on the next day and says whose it is', () => {
    const it = open(); countSafe(it, 480_00); go('2026-06-12'); const was = leftOn(bookOf(it), '2026-06-10'), late = row(it, '2026-06-09', 15)
    expect(late).toMatchObject({ paid: '2026-06-11', of: '2026-06-09' }); expect(late.note).toMatch(/^Came late, belongs to .*9/); expect(leftOn(bookOf(it), '2026-06-10')).toEqual(was); expect(one(it, 'safe').off).toBe(-5_00)
  })
  it('counts a wrong row that is taken back, once each way', () => {
    const it = open(), wrong = row(it, '2026-06-09', 20); countSafe(it, 500_00); expect(one(it, 'safe').off).toBe(20_00); go('2026-06-11')
    const back = takeBack(it, wrong.id, 'Never paid') as Bill; expect(back).toMatchObject({ paid: '2026-06-11', of: '2026-06-09' }); expect(one(it, 'safe')).toMatchObject({ now: 500_00, off: 0 })
  })
  it('is written down as lost when nobody finds it, with why, and the next count starts afresh', () => {
    const it = open(); countSafe(it, 480_00); expect(clearSafe(it, ' ')).toBe('why'); const bill = clearSafe(it, 'Nobody knows') as Bill; expect(bill).toMatchObject({ way: 'out', cash: true, heap: 'Cash difference' }); expect(one(it, 'safe')).toMatchObject({ now: 480_00, off: 0 }); expect(clearSafe(it, 'Again')).toBe('amount')
    takeBack(it, bill.id, 'It was found'); expect(one(it, 'safe')).toMatchObject({ now: 500_00, off: -20_00 }); countSafe(it, 500_00); expect(one(it, 'safe').off).toBe(0)
  })
  it('leaves the bank and an open day as they are', () => {
    const it = open(); countSafe(it, 500_00); expect(row(it, '2026-06-10', 5)).toMatchObject({ paid: '2026-06-10' }); expect(row(it, '2026-06-10', 6).of).toBeUndefined()
    expect(writeDown(it, { dir: 'out', cents: 100, where: 'bank', day: '2026-06-05', heap: 'Bank', words: 'Fee' })).toMatchObject({ paid: '2026-06-05' })
  })
})

it('shows what is in the safe only to who may see the book', () => {
  const box = open({ person: [{ id: 'me', name: 'Ann', role: '', access: 'owner' }, { id: 'bo', name: 'Bo', role: '', access: 'member' }] as unknown as Person[] }); countSafe(box, 500_00); const here = { all: box.all.bind(box), one: box.one.bind(box) } as unknown as Parameters<typeof asSeen>[0], house = box.one('house', 'house')!
  expect(asSeen(here, 'bo', 'house', house)).not.toHaveProperty('safe'); expect(asSeen(here, 'me', 'house', house)).toHaveProperty('safe')
})

describe('the server too', () => {
  const now = '2026-06-12', says = (of: Change['of'], next: unknown, was: unknown = null) => { const it = open(); it.patch('house', 'house', { safe: { on: '2026-06-10', cents: 1, was: 1, by: 'me', at: 1 } }); return wrongBook(it, [{ id: 'x', of, item: 'x', was, now: next, by: 'me', at: 1 } as unknown as Change], now) }
  const bill = (paid: string, more: Partial<Bill> = {}) => ({ id: 'x', way: 'out', number: '', who: '', cash: true, heap: 'Postage', lines: [{ id: 'l', words: 'Stamps', count: 1, price: 500 }], tax: '0', currency: 'USD', sent: paid, due: paid, state: 'paid', paid, by: 'me', at: 1, ...more }) as Bill
  it('refuses cash on a day that was counted, new, changed or taken away, and nothing after it', () => {
    expect([says('bill', bill('2026-06-10')), says('bill', bill('2026-06-01')), says('bill', bill('2026-06-11')), says('bill', bill('2026-06-10', { cash: false }))]).toEqual(['counted', 'counted', undefined, undefined])
    expect([says('bill', null, bill('2026-06-10')), says('bill', bill('2026-06-10', { lines: [] }), bill('2026-06-10')), says('bill', bill('2026-06-10', { note: 'x' }), bill('2026-06-10'))]).toEqual(['counted', 'counted', undefined])
  })
  it('lets a payment that never was be taken back, for both rows stand in the book', () => { expect(says('bill', bill('2026-06-10', { state: 'sent', paid: undefined, undone: [{ id: 'u', paid: '2026-06-10', why: 'No', by: 'me', at: 2 }] }), bill('2026-06-10'))).toBeUndefined() })
  it('asks a payment, a purchase and money that is moved the same, but not a till, which has a count of its own', () => {
    const pay = cash('x', 500, { at: at('2026-06-09') }); expect([says('payment', pay), says('payment', { ...pay, drawer: undefined }), says('transfer', { id: 'x', day: '2026-06-09', from: 'cash', to: 'Everyday', cents: 5, currency: 'USD' }), says('buy', { id: 'x', state: 'in', day: '2026-06-09', lines: [], paid: { way: 'cash', cents: 5 } })]).toEqual([undefined, 'counted', 'counted', 'counted'])
  })
})
