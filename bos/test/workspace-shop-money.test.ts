// The cash book: where each row comes from, what is left after it, and the made-up shop's year added up: book, bank and bills agree to the cent.
import { beforeAll, describe, expect, it } from 'vitest'
import type { Bill, Buy, Drawer, Held, House, Kind, Payment } from '../workspace/src/base/model.ts'
import type { World } from '../workspace/src/base/line.ts'
import { isDone, waiting, worldOf } from '../workspace/src/bank/books.ts'
import { guessAll } from '../workspace/src/bank/match.ts'
import { between, both, bookOf, centsIn, leftOn, sumsOf, type Book } from '../workspace/src/cash/book.ts'
import { billSum } from '../workspace/src/money/sums.ts'
import { tillOf } from '../workspace/src/order-rules/pay.ts'

const at = (day: string, hour = 12) => new Date(`${day}T${String(hour).padStart(2, '0')}:00`).getTime()
const world = (held: Held): Pick<World, 'all' | 'one'> => ({ all: (of: Kind) => (held[of] ?? []) as never, one: (of: Kind, id: string | null | undefined) => (held[of] as { id: string }[] | undefined)?.find((one) => one.id === id) as never })
const house = (book?: House['book']) => ({ id: 'house', currency: 'USD', ...(book ? { book } : {}) }) as House
const bill = (id: string, cents: number, more: Partial<Bill> = {}): Bill => ({ id, way: 'in', number: id.toUpperCase(), who: 'Alder Lodge', lines: [{ id: 'l', words: 'Chairs', count: 1, price: cents }], tax: '0', currency: 'USD', sent: '2026-06-01', due: '2026-06-10', state: 'sent', by: 'ann', at: at('2026-06-01'), ...more })
const paid = (id: string, on: string, amount: number, day: string, more: Partial<Payment> = {}): Payment => ({ id, dir: 'in', way: 'transfer', for: 'part', amount, currency: 'USD', bill: on, by: 'ann', at: at(day), ...more })
const see = (held: Held, book?: House['book']) => bookOf(world({ house: [house(book)], ...held }))
const short = (book: Book) => book.rows.map((one) => [one.key, one.where, one.cents])

describe('the cash book', () => {
  it('a payment is one row, cash in the drawer and the rest at the bank', () => expect(short(see({ bill: [bill('a', 900)], payment: [paid('p', 'a', 300, '2026-06-02', { way: 'cash', round: 2 }), paid('q', 'a', 200, '2026-06-03'), paid('r', 'a', 100, '2026-06-04', { way: 'card' })] }))).toEqual([['payment/p', 'cash', 302], ['payment/q', 'bank', 200], ['payment/r', 'bank', 100]]))
  it('an invoice marked as paid counts only for what no payment says', () => expect(short(see({ bill: [bill('a', 900, { state: 'paid', paid: '2026-06-05' })], payment: [paid('p', 'a', 300, '2026-06-02')] }))).toEqual([['payment/p', 'bank', 300], ['bill/a', 'bank', 600]]))
  it('a bill of ours that is paid, or a purchase paid at once, went out', () => {
    const buy = { id: 'b', number: 'PO-1', who: 'Mill', state: 'in', day: '2026-06-02', currency: 'USD', lines: [{ id: 'l', stock: 's', words: 'Oak', count: 1, price: 500 }], paid: { cents: 200, way: 'cash' }, steps: [], by: 'ann', at: at('2026-06-02') } as Buy
    expect(short(see({ buy: [buy, { ...buy, id: 'c', state: 'draft' }], bill: [bill('x', 300, { way: 'out', state: 'paid', paid: '2026-06-04' }), bill('y', 80, { way: 'out' })] }))).toEqual([['buy/b', 'cash', -200], ['bill/x', 'bank', -300]])
  })
  it('an unpaid, a cancelled and a drafted paper move nothing', () => expect(short(see({ bill: [bill('a', 1), bill('b', 1, { state: 'void', paid: '2026-06-02' }), bill('c', 1, { state: 'draft' })] }))).toEqual([]))
  it('cash that is brought to the bank is one row and leaves the total as it was', () => {
    const drawer: Drawer = { id: 'd', till: 'Shop', currency: 'USD', by: 'ann', at: at('2026-06-02', 9), float: 100, moves: [{ id: 'm', dir: 'out', amount: 400, why: 'To the bank', to: 'bank', by: 'ann', at: at('2026-06-02', 18) }, { id: 'n', dir: 'out', amount: 5, why: 'Milk', by: 'ann', at: at('2026-06-02', 19) }], closed: { by: 'ann', at: at('2026-06-02', 20), count: 93, expected: 95 } }
    const book = see({ drawer: [drawer] }, { on: '2026-06-01', cash: 500, bank: 50 })
    expect(book.rows.map((one) => one.left)).toEqual([{ cash: 100, bank: 450 }, { cash: 95, bank: 450 }, { cash: 93, bank: 450 }]); expect(book.now).toEqual({ cash: 93, bank: 450 })
    expect([sumsOf(book.rows), sumsOf(book.rows, 'cash'), sumsOf(book.rows, 'bank')]).toEqual([{ in: 0, out: 7 }, { in: 0, out: 407 }, { in: 400, out: 0 }])
  })
  it('what was taken back stays, and is left out of the sums together with the row that takes it back', () => {
    const book = see({ bill: [bill('a', 900), bill('h', 70, { way: 'out', heap: 'Rent', cash: true, state: 'paid', paid: '2026-06-03' }), bill('g', 70, { way: 'in', heap: 'Rent', cash: true, state: 'paid', paid: '2026-06-03', turns: 'h' })], payment: [paid('p', 'a', 300, '2026-06-02'), paid('q', 'a', 300, '2026-06-04', { dir: 'back', turns: 'p' })] }, { on: '2026-06-01', cash: 0, bank: 0 })
    expect(sumsOf(book.rows)).toEqual({ in: 0, out: 0 }); expect(sumsOf(book.rows.slice(0, 1))).toEqual({ in: 300, out: 0 }); expect(book.now).toEqual({ cash: 0, bank: 0 }); expect(book.rows).toHaveLength(4)
  })
  it('counts from the day after the opening balance, and says nothing before it', () => {
    const held = { bill: [bill('a', 900)], payment: [paid('p', 'a', 300, '2026-06-02'), paid('q', 'a', 200, '2026-06-03')] }, book = see(held, { on: '2026-06-02', cash: 10, bank: 1000 })
    expect(book.rows.map((one) => one.left)).toEqual([undefined, { cash: 10, bank: 1200 }]); expect(leftOn(book, '2026-06-01')).toBeUndefined(); expect(leftOn(book, '2026-06-02')).toEqual({ cash: 10, bank: 1000 }); expect(see(held).now).toBeUndefined()
  })
  it('other money is counted aside, not added', () => expect(see({ bill: [bill('a', 900, { currency: 'EUR' })], payment: [paid('p', 'a', 300, '2026-06-02', { currency: 'EUR' })] })).toMatchObject({ rows: [], others: 1 }))
})

describe('a day of cards in one line of the bank', () => {
  const line = { id: 'e', on: '2026-06-03', cents: 985, words: 'CARDS 2026-06-02', currency: 'USD', account: 'acc' }
  const held = (cards: number[]): Held => ({ house: [house()], bill: [bill('a', 5000)], payment: cards.map((amount, n) => paid(`p${n}`, 'a', amount, '2026-06-02', { way: 'card' })) })
  it('finds them together, less what the card house keeps', () => {
    const [top] = guessAll([line], worldOf(world(held([600, 400])) as never)).get('e') ?? []
    expect(top?.acts).toEqual([{ do: 'tie', of: 'payment', id: 'p0', cents: 600 }, { do: 'tie', of: 'payment', id: 'p1', cents: 400 }, { do: 'fee', cents: -15 }]); expect(top?.sure).toBeFalsy()
  })
  it('leaves them alone when far too much would be missing', () => expect((guessAll([line], worldOf(world(held([900, 700])) as never)).get('e') ?? []).some((one) => one.acts.length > 2)).toBe(false))
})

describe('the year of the made-up shop', () => {
  let all: Pick<World, 'all' | 'one'>, book: Book
  beforeAll(async () => { const { shop } = await import('../workspace/src/sample/shop/open.ts'), start = await shop({ now: at('2026-12-24', 15) }); all = world(((start as { held?: Held }).held ?? start) as Held); book = bookOf(all) }, 60_000)
  it('has its rows and an opening balance', () => { expect(book.rows.length).toBeGreaterThan(800); expect(book.now).toBeDefined(); expect(book.others).toBe(0) })
  it('book and bank differ by exactly the lines nobody has placed and the money that has not arrived', () => {
    const entries = all.all('entry'), papers = all.all('statement').filter((one) => !one.platform).filter((one, n, those) => those.findLastIndex((each) => each.account === one.account) === n), lines = entries.reduce((n, one) => n + one.cents, 0), closes = papers.reduce((n, one) => n + one.closes!.cents, 0), open = entries.filter((one) => !isDone(all as never, one)), beside = new Set(entries.filter((one) => one.did && isDone(all as never, one)).flatMap((one) => one.did!.acts.map((act) => `${act.do}/${act.id}`)))
    expect(all.all('account').reduce((n, one) => n + one.opens!.cents, 0) + lines).toBe(closes); expect(open.length).toBeGreaterThan(3)
    const coming = book.rows.filter((one) => one.left && isAtBank(one) && !beside.has(one.key)).reduce((n, one) => n + centsIn(one, 'bank'), 0)
    expect(book.now!.bank - closes).toBe(coming - open.reduce((n, one) => n + one.cents, 0))
    function isAtBank(one: Book['rows'][number]) { return one.where === 'bank' || one.to === 'bank' }
  })
  it('the best guess for a transfer that names its paper is that paper', () => {
    const papers = all.all('bill').filter((one) => one.number); let many = 0
    for (const { entry, guesses } of waiting(all as never)) { const named = papers.find((one) => entry.words.endsWith(` ${one.number}`) && one.state === 'sent'); if (!named) continue; many += 1; expect([entry.words, (guesses[0]?.acts ?? []).flatMap((one) => ('id' in one ? [one.id] : []))]).toEqual([entry.words, [named.id]]) }
    expect(many).toBeGreaterThan(2)
  })
  it('every line that was booked comes to what was booked for it', () => {
    const by = new Map(book.rows.map((one) => [one.key, one])); let many = 0
    for (const one of all.all('entry')) if (one.did && one.did.acts[0]?.do !== 'move') { many += 1; expect([one.words, one.did.acts.reduce((n, act) => n + centsIn(by.get(`${act.do}/${act.id}`)!, 'bank'), 0)]).toEqual([one.words, one.cents]) }
    expect(many).toBeGreaterThan(20)
  })
  /** Set against what we owed them: it paid the bills on both sides, and no money moved. */
  const setOff = () => all.all('offset').filter((one) => one.state === 'done').reduce((n, one) => n + one.cents, 0)
  // Called paid and turned back: two rows of the book that come to nothing, and no payment.
  const undone = (one: { key: string }) => one.key.startsWith('undone/')
  it('what was turned back comes to nothing', () => { const rows = book.rows.filter(undone); expect(rows.length).toBeGreaterThan(0); expect(rows.reduce((n, one) => n + one.cents, 0)).toBe(0) })
  it('what customers paid by the bills is what came in by the book, and what was set off', () => {
    const till = tillOf(all), pots = new Map([...all.all('order').filter((one) => one.state !== 'draft').map((one) => till.order(one)), ...all.all('bill').filter((one) => one.way === 'in' && one.state !== 'draft' && one.state !== 'void').map((one) => till.bill(one))].map((pot) => [pot.order?.id ?? pot.bills[0]!.id, pot]))
    const bills = [...pots.values()].reduce((n, pot) => n + pot.paid, 0), rows = book.rows.filter((one) => one.of === 'payment' || (one.of === 'bill' && one.cents > 0 && !undone(one))).reduce((n, one) => n + one.cents, 0), rounded = all.all('payment').reduce((n, one) => n + (one.dir === 'in' ? 1 : -1) * (one.round ?? 0), 0)
    expect(setOff()).toBeGreaterThan(0); expect(rows - rounded + setOff()).toBe(bills); for (const pot of pots.values()) expect(pot.worth - pot.paid).toBe(pot.owes - pot.spare)
  })
  it('what suppliers were paid by the bills is what went out by the book, and what was set off', () => expect(setOff() - book.rows.filter((one) => one.of === 'bill' && one.cents < 0 && !undone(one)).reduce((n, one) => n + one.cents, 0)).toBe(all.all('bill').filter((one) => one.way === 'out' && one.state === 'paid').reduce((n, one) => n + billSum(one).all, 0)))
  it('every balance is the one before it and the row', () => { let last: number | undefined; for (const row of book.rows) if (row.left) { if (last !== undefined) expect(both(row.left) - last).toBe(centsIn(row)); last = both(row.left) } expect(last).toBe(both(book.now!)) })
  it('a month is its rows', () => { const some = between(book.rows, '2026-12-01', '2026-12-31'), sums = sumsOf(some); expect(sums.in - sums.out).toBe(some.reduce((n, one) => n + centsIn(one), 0)); expect(leftOn(book, '2026-12-31')).toEqual(book.now) })
})
