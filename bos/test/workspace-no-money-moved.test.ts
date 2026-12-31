// Two ways to settle a debt without money: a set-off between three, and an old thing taken in. Every sum below is worked out by hand from the few
// papers at the top, and not asked of the helper the app itself uses: a helper that is wrong in both places would say that all is well.
import { afterEach, describe, expect, it } from 'vitest'
import { waiting, worldOf } from '../workspace/src/bank/books.ts'
import { papers, yetToMatch } from '../workspace/src/bank/check.ts'
import type { Bill, Buy, Payment } from '../workspace/src/base/model.ts'
import { papersOf } from '../workspace/src/books/papers.ts'
import { bookOf, sumsOf } from '../workspace/src/cash/book.ts'
import { triSidesOf } from '../workspace/src/customers/tri-offset.ts'
import { cameThisWeek } from '../workspace/src/debts/owed.ts'
import { dayKey } from '../workspace/src/fields/values.ts'
import { insteadIn } from '../workspace/src/money/moved.ts'
import { inDays, months } from '../workspace/src/money/sums.ts'
import { potFor, standingIn } from '../workspace/src/order-rules/pay.ts'
import { learnedCollectShare } from '../workspace/src/profit/cash-plan.ts'
import { habitsOf } from '../workspace/src/profit/weeks.ts'
import { shownIn } from '../workspace/src/proof/papers.ts'
import { dayOfBooks } from '../workspace/src/shadow-sync/day.ts'
import { dayOf } from '../workspace/src/till/drawer.ts'
import { cameIn } from '../workspace/src/today/board.ts'
import { shop } from './money-screens-kit.ts'
import { secondYes } from './second-yes.ts'
import { edit, shutAll } from './workspace-ways-kit.ts'

afterEach(shutAll)
const OLD = '/api/modules/till/trade-in', THREE = '/api/modules/customers/tri-offset'
type Made = Awaited<ReturnType<typeof business>>

/** Alpha owes 80 and Mai owes 100. We owe Gamma 90. Two others have paid 10 each since: one by transfer, one in cash into Bob's drawer, which began with 20.
 *  The book began with 20 in cash and 500 at the bank. */
async function business() {
  const made = await shop(), { os, currency, table } = made, box = os.box, was = inDays(-9), soon = inDays(20), now = Date.now()
  box.put('house', { ...box.one('house', 'house')!, book: { on: was, cash: 2000, bank: 50_000 } })
  box.put('account', { id: 'acc', name: 'Main', currency, by: 'ann', at: 1 } as never)
  box.put('person', { ...box.one('person', 'olga')!, id: 'pia', name: 'Pia', email: 'pia@team.test' })
  for (const [id, name] of [['custA', 'Alpha Dealer'], ['supC', 'Gamma Maker']] as const) box.put('row', { id, table: table.id, order: 1, by: 'ann', at: 1, made: 1, values: { name } })
  box.put('drawer', { id: 'd1', till: 'Till 1', currency, by: 'bob', at: 1, float: 2000, moves: [] })
  const bill = (id: string, order: string, who: string, price: number, more: Partial<Bill> = {}) => box.put('bill', { id, number: id, way: 'in', order, who, currency, tax: '0', state: 'sent', sent: was, due: soon, lines: [{ id: 'l', words: 'Work', count: 1, price }], by: 'ann', at: 1, ...more } as Bill)
  const sale = (id: string, who: string, price: number, more: object = {}) => made.order(id, price, { who, by: 'ann', state: 'over', steps: [{ id: 's', to: 'over', by: 'ann', at: now }], lines: [{ id: 'l', words: 'Work', count: 1, price, tax: '0' }], ...more })
  await made.lay(sale('oA', 'Alpha Dealer', 8000, { row: 'custA' }), sale('oM', 'Mai Tran', 10_000), sale('o1', 'One', 1000), sale('o2', 'Two', 1000))
  bill('inA', 'oA', 'Alpha Dealer', 8000, { row: 'custA' }); bill('inM', 'oM', 'Mai Tran', 10_000); bill('in1', 'o1', 'One', 1000, { state: 'paid', paid: inDays(0) }); bill('in2', 'o2', 'Two', 1000, { state: 'paid', paid: inDays(0) })
  box.put('payment', { id: 'p1', dir: 'in', way: 'transfer', for: 'rest', amount: 1000, currency, order: 'o1', by: 'ann', at: now }); box.put('payment', { id: 'p2', dir: 'in', way: 'cash', for: 'rest', amount: 1000, currency, order: 'o2', drawer: 'd1', by: 'bob', at: now })
  box.put('buy', { id: 'bC', number: 'P-1', from: 'supC', who: 'Gamma Maker', state: 'in', day: was, currency, lines: [{ id: 'b1', stock: 'item1', words: 'Supply', count: 1, price: 9000 }], steps: [{ to: 'in', by: 'ann', at: 1 }], by: 'ann', at: 1 } satisfies Buy)
  await box.settled()
  expect((await made.ann.say('POST', OLD, { action: 'catalog', name: 'Old stove', cents: 3000 })).status).toBe(200)
  return { ...made, box, kind: box.one('house', 'house')!.tradeInCatalog![0]!.id }
}
/** What every book of money says, and nothing of what anybody owes. */
function money({ box, currency }: Made) {
  const today = dayKey(Date.now()), later = dayKey(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 15).getTime()), book = bookOf(box), day = dayOf(box, box.one('drawer', 'd1')!), instead = insteadIn(box), share = learnedCollectShare(box, later)
  const home = cameIn(box.all('payment'), currency, Date.now(), instead), [month] = months(box.all('bill'), currency, 1, Date.now(), box.all('payment'), instead)
  // Omar's old app counts in đồng, so for that day the same papers are read as đồng.
  const dong = <T,>(one: T): T => (one && typeof one === 'object' && 'currency' in one ? { ...one, currency: 'VND' } : one), inDong = { all: ((of: 'payment') => box.all(of).map(dong)) as typeof box.all, one: ((of: 'house', id: string) => dong(box.one(of, id))) as typeof box.one }
  const their = dayOfBooks(inDong, { dayKey, isBought: () => false, sumOf: () => ({ all: 0, off: 0 }), billSum: () => ({ all: 0, off: 0 }), returned: () => ({ all: 0 }), standing: standingIn, instead: (pay) => !!instead(pay), levelAt: () => undefined }, today)
  return {
    cash: sumsOf(book.rows, 'cash'), bank: sumsOf(book.rows, 'bank'), now: book.now, rows: book.rows.length,
    // What the bank page still waits to see on a statement.
    waits: worldOf(box).noted.map((one) => one.cents), match: yetToMatch(papers(box, waiting(box), today), currency),
    drawer: { ways: day.ways.map(({ way, in: came, back }) => [way, came, back]), expected: day.expected, back: day.back },
    home: [home.cents, home.many], month: [month!.in, month!.out], week: cameThisWeek(box, currency, today),
    // Two people paid within days of a bill: that is no habit yet, and a third who settled without money does not make one.
    habit: habitsOf(box, today).house, collected: share.sumInMonth,
    theirs: their.orders.reduce((n, one) => n + Number(one.bankCollectedVnd) + Number(one.cashCollectedVnd), 0),
  }
}
/** 10 came by transfer and 10 in cash. Nothing went out. The bank then holds 510, and the drawer 30. */
const REAL = {
  cash: { in: 1000, out: 0 }, bank: { in: 1000, out: 0 }, now: { cash: 3000, bank: 51_000 }, rows: 2, waits: [1000], match: { done: 0, guess: 0, wait: 2000, lost: 0 },
  drawer: { ways: [['cash', 1000, 0]], expected: 3000, back: 0 }, home: [2000, 2], month: [20, 0], week: 2000, habit: undefined, collected: 2000, theirs: 2000,
}
const owes = ({ box }: Made, order: string) => potFor(box, { order })!.owes
const weOwe = ({ box, currency }: Made) => triSidesOf(box, 'custA', 'supC', currency, dayKey(Date.now())).supplierOwed
/** The line of one invoice on the bank's own page. */
const atBank = ({ box }: Made, id: string) => { const one = papers(box, waiting(box), dayKey(Date.now())).find((each) => each.id === id)!; return [one.state, one.because, one.owes, one.ways, one.pieces.map((each) => each.none)] }
const inAccounts = ({ box }: Made) => { const sums: Record<string, number> = {}; for (const paper of papersOf(box)) for (const [to, cents] of paper.lines) sums[to] = (sums[to] ?? 0) + cents; return Object.fromEntries((['bank', 'cash', 'customers', 'suppliers', 'unshelved'] as const).map((to) => [to, sums[to] ?? 0])) }
/** As a shop has them that wrote these before the rows said so themselves. */
async function unmarked({ box }: Made) {
  for (const of of ['payment', 'bill'] as const) for (const one of box.all(of)) if (one.instead) { const { instead: _, ...old } = one; box.put(of, old as never) }
  await box.settled(); expect([...box.all('payment'), ...box.all('bill')].some((one) => one.instead)).toBe(false)
}

describe('a debt that is settled without money', () => {
  it.each([['as it is written now', false], ['as it was written before', true]] as const)('a set-off between three is in no till, no bank and no forecast, %s', async (_, old) => {
    const made = await business(); expect(money(made)).toEqual(REAL); expect([owes(made, 'oA'), weOwe(made)]).toEqual([8000, 9000]); const before = inAccounts(made)
    expect((await made.ann.say('POST', THREE, { action: 'propose', id: 't', customerRow: 'custA', supplierRow: 'supC', cents: 8000, currency: made.currency, why: 'Memo' })).status).toBe(200)
    expect((await made.olga.say('POST', THREE, { action: 'decide', id: 't', approved: true })).status).toBe(200); if (old) await unmarked(made)
    expect(made.box.one('triOffset', 't')!.state).toBe('done'); expect([owes(made, 'oA'), weOwe(made)]).toEqual([0, 1000]); expect(money(made)).toEqual(REAL)
    expect(atBank(made, 'inA'), 'settled, and nothing of it is on its way').toEqual(['done', undefined, 0, [], ['three']])
    // The accounts: 80 less owed to us, 80 less owed by us, and the bank as it was. What we owe stands there as less than nothing.
    expect(inAccounts(made)).toEqual({ ...before, customers: before.customers! - 8000, suppliers: before.suppliers! + 8000 })
    const [pay] = made.box.one('triOffset', 't')!.settled!.payments, paper = made.box.one('triOffset', 't')!.settled!.bill!
    expect([shownIn(made.box)('payment', pay!), shownIn(made.box)('bill', paper)], 'nobody looks for it at the bank').toEqual(['own', 'own'])
    expect((await made.ann.say('POST', THREE, { action: 'undo', id: 't', why: 'Withdrawn' })).status).toBe(202); await secondYes(made.os, 'pia'); if (old) await unmarked(made)
    expect(made.box.one('triOffset', 't')!.state).toBe('undone'); expect([owes(made, 'oA'), weOwe(made)]).toEqual([8000, 9000]); expect(money(made)).toEqual(REAL); expect(inAccounts(made)).toEqual(before)
  }, 90_000)

  it.each([['as it is written now', false], ['as it was written before', true]] as const)('an old thing taken in is ours, and no money, %s', async (_, old) => {
    const made = await business(); expect(owes(made, 'oM')).toBe(10_000); const before = inAccounts(made)
    expect((await made.bob.say('POST', OLD, { action: 'record', id: 'th', order: 'oM', kindId: made.kind, atCounter: true })).status).toBe(200); if (old) await unmarked(made)
    expect(made.box.one('tradeIn', 'th')!.state).toBe('received'); expect(owes(made, 'oM')).toBe(7000); expect(money(made)).toEqual(REAL)
    expect(atBank(made, 'inM'), '70 is still to pay, and nothing of the 30 is on its way').toEqual(['open', 'part', 7000, [], ['thing']])
    // The day of the drawer says it by itself, beside the money: 100 sold and 70 paid is not 30 lost.
    expect(dayOf(made.box, made.box.one('drawer', 'd1')!).things).toBe(3000); expect(inAccounts(made)).toEqual({ ...before, customers: before.customers! - 3000, unshelved: before.unshelved! + 3000 })
    expect(shownIn(made.box)('payment', made.box.one('tradeIn', 'th')!.payment!)).toBe('own')
    const off = await made.bob.say('POST', OLD, { action: 'undo', id: 'th', why: 'Wrong order' }); expect([200, 202]).toContain(off.status); if (off.status === 202) await secondYes(made.os, 'pia'); if (old) await unmarked(made)
    expect(made.box.one('tradeIn', 'th')!.state).toBe('undone'); expect(owes(made, 'oM')).toBe(10_000); expect(money(made)).toEqual(REAL); expect(dayOf(made.box, made.box.one('drawer', 'd1')!).things).toBe(0); expect(inAccounts(made)).toEqual(before)
  }, 90_000)

  it('is never said of money that did come', async () => {
    const made = await business(), at = Date.now(), pay = (more: Partial<Payment>): Payment => ({ id: 'x', dir: 'in', way: 'other', for: 'part', amount: 1000, currency: made.currency, order: 'oM', by: 'bob', at, ...more })
    // Cash that is said to be no money, with nothing beside it that says why, or with somebody else's paper.
    for (const more of [{ way: 'cash', drawer: 'd1', instead: 'thing' }, { instead: 'thing' }, { instead: 'three' }, { way: 'transfer', instead: 'three' }] satisfies Partial<Payment>[]) expect((await made.bob.put(edit('payment', null, pay(more)))).status, JSON.stringify(more)).not.toBe(200)
    expect((await made.bob.say('POST', OLD, { action: 'record', id: 'th', order: 'oM', kindId: made.kind, atCounter: true })).status).toBe(200); const real = made.box.one('payment', made.box.one('tradeIn', 'th')!.payment)!; expect(real.instead).toBe('thing')
    expect((await made.bob.put(edit('payment', null, pay({ instead: 'thing', turns: 'p1', dir: 'back' })))).status, 'a transfer is not taken back as a thing').not.toBe(200)
    const out: Bill = { id: 'xb', number: '', way: 'out', who: 'Gamma Maker', row: 'supC', currency: made.currency, tax: '0', state: 'paid', sent: inDays(0), due: inDays(0), paid: inDays(0), instead: 'three', lines: [{ id: 'l', words: 'P-1', count: 1, price: 1000, buy: 'bC' }], by: 'ann', at }
    expect((await made.ann.put(edit('bill', null, out))).status).not.toBe(200); expect(made.box.one('bill', 'xb')).toBeUndefined(); expect(made.box.one('payment', 'x')).toBeUndefined()
    // Cash given back for a thing is money that went: it is in the book.
    const world = { all: made.box.all.bind(made.box), one: made.box.one.bind(made.box) } as Pick<typeof made.box, 'all' | 'one'>, ask = insteadIn(world)
    expect(ask(pay({ way: 'cash', dir: 'back', turns: real.id }))).toBeUndefined(); expect(ask(pay({ dir: 'back', turns: real.id }))).toBe('thing'); expect(ask(pay({}))).toBeUndefined()
  }, 90_000)
})
