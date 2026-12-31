// What somebody does on the money screens, each once and once wrongly: rows of the cash book, requests to pay, papers held against the bank, what is let
// through, money that is on its way. And who sees what there was at the start.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { waiting } from '../workspace/src/bank/books.ts'
import { oddsOf, papers, since, yetToMatch, type Paper } from '../workspace/src/bank/check.ts'
import { prove, type AtBank, type InBooks } from '../workspace/src/bank/prove.ts'
import { flagLine, flagOf, letThrough, lookedAt, withdraw } from '../workspace/src/bank/odd.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Account, Bill, Buy, Change, Entry, Held, Payment, Person, Statement, Transit } from '../workspace/src/base/model.ts'
import { asksBy, owedOn } from '../workspace/src/buying/owed.ts'
import { askFor, cancel } from '../workspace/src/buying/acts.ts'
import { cantTake, setOpening, takeBack, writeDown } from '../workspace/src/cash/acts.ts'
import { bookOf } from '../workspace/src/cash/book.ts'
import { payables, whenDue } from '../workspace/src/cash/payables.ts'
import { runsOf, sayNo, sayPaid, sayYes, staleOf } from '../workspace/src/cash/runs.ts'
import { arrived, took } from '../workspace/src/debts/acts.ts'
import { debtors, dueWhen } from '../workspace/src/debts/owed.ts'
import { onTheWay } from '../workspace/src/debts/way.ts'
import { inDays } from '../workspace/src/money/sums.ts'
import { apart } from '../workspace/src/today/board.ts'
import { linesIn } from '../workspace/src/yes/queue.ts'
import { asksOf } from '../workspace/src/asks.ts'
import { refused } from '../workspace/src/people/refused.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

const base = { by: 'ann', at: 1 }, PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', ...part })
const bill = (id: string, cents: number, more: Partial<Bill> = {}): Bill => ({ ...base, id, way: 'in', number: id.toUpperCase(), who: 'Alder Lodge', lines: [{ id: 'l', words: 'Chairs', count: 1, price: cents }], tax: '0', currency: 'EUR', sent: inDays(-20), due: inDays(-5), state: 'sent', ...more })
const paid = (id: string, on: string, amount: number, day: string, more: Partial<Payment> = {}): Payment => ({ ...base, id, dir: 'in', way: 'transfer', for: 'part', amount, currency: 'EUR', bill: on, on: day, at: new Date(`${day}T12:00`).getTime(), ...more })
const buy = (id: string, cents: number, due: string): Buy => ({ ...base, id, number: id.toUpperCase(), who: 'Kiln', from: 'kiln', day: inDays(-30), due, currency: 'EUR', state: 'in', steps: [], lines: [{ id: 'l', stock: 'mug', words: 'Mug', count: 1, price: cents }] } as unknown as Buy)
const ACCOUNT: Account = { ...base, id: 'main', name: 'Current', currency: 'EUR', opens: { on: inDays(-40), cents: 0 } }, STATEMENT: Statement = { ...base, id: 's', account: 'main', name: 'a.csv', format: 'csv', from: inDays(-39), until: inDays(0), many: 1, twice: 0 }
const line = (id: string, cents: number, words: string, day: string, more: Partial<Entry> = {}): Entry => ({ ...base, id, account: 'main', statement: 's', n: 0, on: day, cents, words, ...more })
/** What a page says is done has to be kept as well: the rules may refuse what the screen already shows. */
const boxes: Box[] = [], no: string[] = []
afterEach(async () => { for (const box of boxes.splice(0)) await box.settled(); expect(no.splice(0)).toEqual([]) })
const open = (held: Partial<Held> = {}, me = 'ann') => {
  const first = bare({ name: 'Shop', currency: 'EUR' }, { id: 'ann', name: 'Ann' }), all = { ...first, person: [...first.person!, PERSON('bob', { boss: 'ann' }), PERSON('cat')], ...held }, source = memorySource(all)
  const box = new Box({ ...source, write: async (...asked) => { try { return await source.write(...asked) } catch (error) { no.push(String(error)); throw error } } }, all); box.me = me; boxes.push(box); return box
}
const of = (box: Box) => new Map(papers(box, waiting(box), inDays(0)).map((one) => [one.id, one])), one = (box: Box, id: string): Paper => of(box).get(id)!

describe('writing in the cash book', () => {
  const said = { dir: 'out' as const, cents: 700, where: 'cash' as const, day: inDays(0), heap: 'Cleaning', words: 'Soap' }
  it('stands as one row, and is taken back by another one with a reason, once', () => {
    const box = open(); setOpening(box, inDays(-2), 1000, 5000); const made = writeDown(box, said) as Bill
    expect(bookOf(box).now).toEqual({ cash: 300, bank: 5000 }); expect(takeBack(box, made.id, '  ')).toBe('why')
    const back = takeBack(box, made.id, 'Twice') as Bill; expect(back).toMatchObject({ way: 'in', turns: made.id, note: 'Twice', cash: true })
    expect(bookOf(box).now).toEqual({ cash: 1000, bank: 5000 }); expect(bookOf(box).rows).toHaveLength(2); expect(box.one('bill', made.id)).toEqual(made)
    expect(takeBack(box, made.id, 'Again')).toBe('turned'); expect(cantTake(box, back.id)).toBe('turned'); expect(bookOf(box).rows).toHaveLength(2)
  })
  it('refuses nothing, less than nothing, half a cent, no kind and a day to come', () => {
    const box = open(); for (const cents of [0, -5, 1.5, Number.NaN]) expect(writeDown(box, { ...said, cents })).toBe('amount')
    expect(writeDown(box, { ...said, heap: ' ' })).toBe('heap'); expect(writeDown(box, { ...said, day: inDays(1) })).toBe('day'); expect(box.all('bill')).toHaveLength(0)
  })
  it('an invoice is no row somebody wrote, and what the bank shows is taken back there', () => {
    const box = open({ bill: [bill('a', 900, { state: 'paid', paid: inDays(-3) })], account: [ACCOUNT], statement: [STATEMENT] }), made = writeDown(box, { ...said, where: 'bank' }) as Bill
    expect(cantTake(box, 'a')).toBe('gone'); expect(cantTake(box, made.id)).toBeUndefined()
    box.put('entry', line('e', -700, 'SOAP', inDays(0), { did: { ...base, acts: [{ do: 'bill', id: made.id }] } })); expect(cantTake(box, made.id)).toBe('bank')
  })
})

describe('paying suppliers', () => {
  const held = () => ({ buy: [buy('p1', 500, inDays(-3)), buy('p2', 300, inDays(4))] })
  it('asked for in one go, agreed, and paid: what is owed goes only when it is paid', () => {
    const box = open(held(), 'bob'), before = payables(box, inDays(0)); expect(before.map((each) => [each.id, each.owes, each.late, each.free])).toEqual([['p1', 500, 3, true], ['p2', 300, 0, true]])
    const [ask] = askFor(box, before.map(({ id, owes }) => ({ id, amount: owes }))); expect(runsOf(box)).toMatchObject([{ id: ask!.id, state: 'waits', sum: 800 }])
    expect(payables(box, inDays(0)).map((each) => [each.owes, each.free, each.asked?.agreed])).toEqual([[500, false, false], [300, false, false]]); expect(askFor(box, [{ id: 'p1', amount: 500 }])).toEqual([])
    expect(sayYes(box, ask!.id, 'yes')).toBe(false); expect(sayPaid(box, ask!.id)).toBe(false)
    box.me = 'cat'; expect(sayYes(box, ask!.id, 'yes')).toBe(false)
    box.me = 'ann'; expect(sayYes(box, ask!.id, 'yes')).toBe(true); expect(sayYes(box, ask!.id, 'yes')).toBe(false); expect(runsOf(box)[0]!.state).toBe('agreed'); expect(payables(box, inDays(0))).toHaveLength(2)
    expect(box.all('notice').map((each) => each.to)).toEqual(['bob']); expect(sayPaid(box, ask!.id)).toBe(true); expect(sayPaid(box, ask!.id)).toBe(false)
    expect(payables(box, inDays(0))).toEqual([]); expect(bookOf(box).rows.map((each) => each.cents)).toEqual([-800])
  })
  it('a no needs a reason, and the purchase can be asked for again', () => {
    const box = open(held(), 'bob'), [ask] = askFor(box, [{ id: 'p1', amount: 500 }]); box.me = 'ann'
    expect(sayNo(box, ask!.id, ' ', 'no')).toBe(false); expect(sayNo(box, ask!.id, 'Too dear', 'no')).toBe(true); expect(runsOf(box)).toMatchObject([{ state: 'refused', bill: { no: { by: 'ann', why: 'Too dear' } } }])
    expect(owedOn(box.one('buy', 'p1')!, asksBy(box.all('bill')).get('p1'), inDays(0))).toMatchObject({ owes: 500, waits: 0 }); expect(askFor(box, [{ id: 'p1', amount: 500 }])).toHaveLength(1)
  })
  it('a purchase that goes back takes its request along, and the other one can be asked for again', () => {
    const box = open(held(), 'bob'), all = askFor(box, [{ id: 'p1', amount: 500 }, { id: 'p2', amount: 300 }]); box.me = 'ann'; expect(all).toHaveLength(1); expect(cancel(box, 'p1', 'Not needed')).toBeUndefined()
    expect(box.one('buy', 'p1')!.state).toBe('off'); expect(runsOf(box)).toMatchObject([{ state: 'refused', bill: { no: { why: 'P1' } } }]); expect(payables(box, inDays(0))).toMatchObject([{ id: 'p2', free: true, owes: 300 }]); expect(askFor(box, [{ id: 'p2', amount: 300 }])).toHaveLength(1)
  })
  const three = () => ({ buy: [buy('p1', 500, inDays(-3)), buy('p2', 300, inDays(4)), { ...buy('p3', 700, inDays(2)), who: 'Quay', from: 'quay' }] }), all = (box: Box) => askFor(box, ['p1', 'p2', 'p3'].map((id) => ({ id, amount: box.one('buy', id)!.lines[0]!.price! })))
  it('several suppliers in one go are one run: one question, one yes, and each is paid by a transfer of their own', () => {
    const box = open(three(), 'bob'), bills = all(box); expect(bills.map((each) => [each.who, !!each.run && each.run === bills[0]!.run])).toEqual([['Kiln', true], ['Quay', true]])
    const [run] = runsOf(box); expect(run).toMatchObject({ id: bills[0]!.run, state: 'waits', sum: 1500, bill: { who: 'Kiln' } }); expect(askFor(box, [{ id: 'p3', amount: 700 }])).toEqual([]) // it waits in this one already
    expect(sayYes(box, run!.id, 'yes')).toBe(false) // never whoever asked
    box.me = 'ann'; expect(asksOf(box, 'en').filter((each) => each.yes)).toMatchObject([{ title: expect.stringContaining('2 suppliers') }]); const [ask] = asksOf(box, 'en').filter((each) => each.yes); expect(apart(box, ask!)).toMatchObject({ title: 'Pay 2 suppliers', sum: expect.stringContaining('15') }); expect(linesIn(box, ask!.id)!.lines).toMatchObject({ bills: true, all: 1500, lines: [{ words: 'Kiln' }, { words: 'Quay' }] }); expect(sayYes(box, run!.id, 'yes')).toBe(true)
    expect(box.all('bill').every((each) => each.yes?.by === 'ann')).toBe(true); expect(box.all('notice')).toHaveLength(1)
    expect(sayPaid(box, run!.id, bills[1]!.id)).toBe(true); expect(runsOf(box)).toMatchObject([{ state: 'agreed' }]); expect(payables(box, inDays(0)).map((each) => each.id)).toEqual(['p1', 'p2'])
    expect(sayPaid(box, run!.id)).toBe(true); expect(runsOf(box)).toMatchObject([{ state: 'paid', sum: 1500 }]); expect(payables(box, inDays(0))).toEqual([])
  })
  it('a no is to all of it', () => {
    const box = open(three(), 'bob'); all(box); box.me = 'ann'; expect(sayNo(box, runsOf(box)[0]!.id, 'Next month', 'no')).toBe(true); expect(runsOf(box)).toMatchObject([{ state: 'refused' }]); expect(payables(box, inDays(0)).every((each) => each.free)).toBe(true)
  })
  it('one large sum asked for in parts is still a large sum', () => {
    const first = bare({ name: 'Shop', currency: 'EUR' }, { id: 'ann', name: 'Ann' }), box = open({ ...three(), house: [{ ...first.house![0]!, upTo: 1000 }], person: [...first.person!, PERSON('cat', { boss: 'ann' }), PERSON('bob', { boss: 'cat' })] }, 'bob'); all(box)
    box.me = 'cat'; expect(sayYes(box, runsOf(box)[0]!.id, 'yes')).toBe(false); expect(refused(box, box.all('bill').map((each) => ({ id: each.id, of: 'bill', item: each.id, was: each, now: { ...each, yes: { by: 'cat', at: 2 } }, by: 'cat', at: 2 }) as Change))).toBeTruthy(); box.me = 'ann'; expect(sayYes(box, runsOf(box)[0]!.id, 'yes')).toBe(true)
  })
  it.each([[500, true], [600, true], [601, false]] as const)('checks only the remaining room after a payment of %i', (cents, ok) => {
    const box = open({ buy: [buy('purchase', 1000, inDays(0))] }, 'bob')
    askFor(box, [{ id: 'purchase', amount: 400 }]); box.me = 'ann'
    box.patch('buy', 'purchase', { paid: { cents, way: 'cash' } as Buy['paid'] })
    expect(sayYes(box, runsOf(box)[0]!.id, 'yes')).toBe(ok)
  })
  it('a changed supplier invalidates the approval even with the same amount', () => {
    const box = open(three(), 'bob'); all(box); box.me = 'ann'; box.patch('buy', 'p3', { from: 'different' })
    expect(sayYes(box, runsOf(box)[0]!.id, 'yes')).toBe(false)
  })
  it('a list that has gone stale is neither agreed to nor asked for, whichever door it comes through', () => {
    const box = open(three(), 'bob'), bills = all(box); box.me = 'ann'; const p3 = box.one('buy', 'p3')!; box.patch('buy', 'p3', { paid: { cents: 200, way: 'cash' } as Buy['paid'] })
    const run = runsOf(box)[0]!; expect(staleOf(box, run)).toBe('p3'); expect(sayYes(box, run.id, 'yes')).toBe(false)
    const edit = (was: Bill | null, now: Bill) => refused(box, [{ id: 'e', of: 'bill', item: now.id, was, now, by: 'ann', at: 2 } as Change]); expect(edit(bills[1]!, { ...bills[1]!, yes: { by: 'ann', at: 2 } })).toContain('asked for since'); expect(edit(bills[0]!, { ...bills[0]!, yes: { by: 'ann', at: 2 } })).toBeUndefined()
    expect(edit(null, { ...bills[0]!, id: 'other', by: 'ann' })).toContain('asked for since') // two of us at the same moment: the debt is asked for once
    expect(sayNo(box, run.id, 'Ask again', 'no')).toBe(true); expect(owedOn(box.one('buy', 'p3')!, [], inDays(0)).owes).toBe(500); expect(p3.id).toBe('p3')
  })
  it('rent waits as a request too, and leaves the list once it is paid', () => {
    const box = open({ bill: [bill('rent', 900, { way: 'out', heap: 'Rent', by: 'bob' })] }); expect(runsOf(box)).toMatchObject([{ id: 'rent', state: 'waits' }]); expect(payables(box, inDays(0))).toMatchObject([{ id: 'rent', free: false, asked: { agreed: false } }])
    sayYes(box, 'rent', 'yes'); sayPaid(box, 'rent'); expect(runsOf(box)).toEqual([])
  })
  it('an owner-entered bill is already agreed in payables', () => {
    const box = open({ bill: [bill('own-rent', 900, { way: 'out', heap: 'Rent', by: 'ann' })] })
    expect(runsOf(box)).toMatchObject([{ id: 'own-rent', state: 'agreed' }])
    expect(payables(box, inDays(0))).toMatchObject([{ id: 'own-rent', free: false, asked: { agreed: true } }])
  })
})

describe('a paper held against the bank', () => {
  const held = (more: Partial<Held> = {}): Partial<Held> => ({ account: [ACCOUNT], statement: [STATEMENT], bill: [bill('a', 900), bill('b', 400), bill('c', 300)], ...more })
  it('nobody paid it, a line looks like it, a line shows it', () => {
    const box = open(held({ payment: [paid('p', 'c', 300, inDays(-4))], entry: [line('e1', 900, 'ALDER LODGE A', inDays(-2)), line('e2', 300, 'ALDER LODGE C', inDays(-4), { did: { ...base, acts: [{ do: 'payment', id: 'p' }] } })] }))
    expect(one(box, 'a')).toMatchObject({ state: 'guess', owes: 900, guess: { entry: { id: 'e1' } } }); expect(one(box, 'b')).toMatchObject({ state: 'open', because: 'unpaid', owes: 400 }); expect(one(box, 'c')).toMatchObject({ state: 'done', here: 300, diff: 0, place: { by: 'bank', line: 'e2' } })
  })
  it('card money of these days is on its way; later nobody can say where it is', () => {
    const box = open(held({ payment: [paid('p', 'a', 900, inDays(-3), { way: 'card' }), paid('q', 'b', 400, inDays(-12), { way: 'card' }), paid('r', 'c', 300, inDays(-3))] }))
    expect([one(box, 'a').because, one(box, 'b').because, one(box, 'c').because]).toEqual(['soon', 'bank', 'bank'])
  })
  it('what is not matched yet is what looks like a line, what is on its way and what nothing shows, and the rest is matched', () => {
    const box = open(held({ bill: [bill('a', 900), bill('b', 400), bill('c', 300), bill('d', 50), bill('e', 77)], payment: [paid('p', 'c', 300, inDays(-4)), paid('q', 'b', 400, inDays(-3)), paid('r', 'd', 50, inDays(-2), { way: 'card' })], entry: [line('e1', 900, 'ALDER LODGE A', inDays(-2)), line('e2', 300, 'ALDER LODGE C', inDays(-4), { did: { ...base, acts: [{ do: 'payment', id: 'p' }] } })] })), all = [...of(box).values()]
    expect(yetToMatch(all, 'EUR')).toEqual({ done: 300, guess: 900, wait: 50, lost: 400 }); expect(yetToMatch(all, 'USD')).toEqual({ done: 0, guess: 0, wait: 0, lost: 0 })
  })
  it('cash is there once the till is counted', () => {
    const drawer = { ...base, id: 'd', till: 'Shop', currency: 'EUR', float: 100, moves: [] }, box = open(held({ drawer: [drawer], payment: [paid('p', 'a', 900, inDays(0), { way: 'cash', drawer: 'd' })] }))
    expect(one(box, 'a')).toMatchObject({ state: 'open', because: 'till' }); box.patch('drawer', 'd', { closed: { ...base, at: Date.now(), count: 1000, expected: 1000 } }); expect(one(box, 'a')).toMatchObject({ state: 'done', place: { by: 'till', till: 'Shop' } })
  })
  it('is let through with a day and a reason, looked at once, and taken back', () => {
    const box = open(held({ payment: [paid('p', 'a', 900, inDays(-6))] })), day = inDays(-6)
    expect(letThrough(box, one(box, 'a'), day, 'abc')).toBe(0); expect(letThrough(box, one(box, 'a'), '', 'They sent the slip')).toBe(0); expect(letThrough(box, one(box, 'b'), day, 'They sent the slip')).toBe(0); expect(box.all('odd')).toEqual([])
    expect(letThrough(box, one(box, 'a'), day, 'They sent the slip')).toBe(1); expect(one(box, 'a')).toMatchObject({ state: 'odd', here: 900 }); const [odd] = oddsOf(box.all('odd'), day.slice(0, 7)); expect(odd).toMatchObject({ cents: 900, why: 'They sent the slip' }); expect(since(box, odd!).says).toBe('nothing')
    lookedAt(box, [odd!.id], ' fine '); const seen = box.one('odd', odd!.id)!.seen; expect(seen).toMatchObject({ by: 'ann', words: 'fine' }); lookedAt(box, [odd!.id], 'other'); expect(box.one('odd', odd!.id)!.seen).toEqual(seen)
    box.put('entry', line('e', 900, 'ALDER', inDays(-5), { did: { ...base, acts: [{ do: 'payment', id: 'p' }] } })); expect(since(box, box.one('odd', odd!.id)!).says).toBe('day'); expect(one(box, 'a').state).toBe('done')
    withdraw(box, [box.one('odd', odd!.id)!]); expect(oddsOf(box.all('odd'), day.slice(0, 7))).toEqual([]); expect(box.all('odd')).toHaveLength(1)
  })
  it('a line somebody flags still waits', () => { const box = open(held({ entry: [line('e', -39, 'SERVICE', inDays(-2))] })); flagLine(box, box.one('entry', 'e')!, 'Nobody knows it'); expect(flagOf(box.all('odd'), 'e')?.why).toBe('Nobody knows it'); expect(waiting(box)).toHaveLength(1) })
})

describe('money of a customer', () => {
  it('stands under late, this week or later, and comes to all of what is owed; so does what we owe', () => {
    // 2026-12-24 is a Thursday, its week ends on the 27th.
    const day = '2026-12-24', box = open({ bill: [bill('a', 1, { due: '2026-12-23' }), bill('b', 20, { due: day }), bill('c', 300, { due: '2026-12-27' }), bill('d', 4000, { due: '2026-12-28' })], buy: [buy('p', 5, '2026-12-01'), buy('q', 60, '2026-12-27'), buy('r', 700, '2027-01-04')] })
    expect(dueWhen(debtors(box, day), 'EUR', day)).toEqual({ late: 1, week: 320, later: 4000, undated: 0 }); expect(whenDue(payables(box, day), day)).toEqual({ late: 5, week: 60, later: 700 }); expect(dueWhen(debtors(box, '2026-12-27'), 'EUR', '2026-12-27')).toEqual({ late: 21, week: 300, later: 4000, undated: 0 })
  })
  it('goes to the oldest paper first, all of it or nothing, in one step', () => {
    const box = open({ bill: [bill('a', 900, { due: inDays(-9) }), bill('b', 400)] }), [who] = debtors(box, inDays(0)); expect(took(box, who!.pieces, 1000, 'cash')).toBeUndefined()
    expect(box.all('payment').map((each) => [each.bill, each.amount])).toEqual([['a', 900], ['b', 100]]); expect(debtors(box, inDays(0))[0]).toMatchObject({ owes: 300 }); expect(took(box, debtors(box, inDays(0))[0]!.pieces, 0, 'cash')).toBeTruthy(); expect(box.all('payment')).toHaveLength(2)
  })
  it('that was on its way stops waiting when it is here', () => {
    const way: Transit = { ...base, id: 't', how: 'carrier', cents: 900, currency: 'EUR', bill: 'a', on: inDays(-3) }, box = open({ bill: [bill('a', 900)], transit: [way] }), [first] = onTheWay(box, inDays(0)); expect(first!.left).toBe(900)
    expect(arrived(box, first!, 'transfer')).toBeUndefined(); expect(onTheWay(box, inDays(0))).toEqual([]); expect(debtors(box, inDays(0))).toEqual([]); expect(arrived(box, first!, 'transfer')).toBeTruthy()
  })
})

describe('behind a server', () => {
  const AT = 'http://team.test', folders: string[] = [], opened: Served[] = []
  afterEach(async () => { for (const os of opened.splice(0)) await os.close().catch(() => {}); for (const each of folders.splice(0)) rmSync(each, { recursive: true, force: true }) })
  const start = async () => {
    const data = mkdtempSync(join(tmpdir(), 'os-money-')); folders.push(data)
    const os = await serve({ keep: sqliteKeep(data), first: (): Held => { const held = bare({ name: 'Team', currency: 'EUR', zone: 'UTC' }, { id: 'ann', name: 'Ann' }); return { ...held, house: held.house!.map((each) => ({ ...each, book: { on: inDays(-9), cash: 40_000, bank: 987_654_321 } })), person: [...held.person!, PERSON('bob')], table: [{ ...base, id: 'guests', name: 'Guests', one: 'Guest', icon: 'Users', order: 1, views: [], fields: [{ id: 'n', name: 'Name', type: 'text' }] }], row: [{ ...base, id: 'alder', table: 'guests', order: 1, made: 1, values: { n: 'Alder Lodge' } }], bill: [bill('a', 900, { row: 'alder' })], payment: [paid('p', 'a', 200, inDays(-3))],
      transit: [{ ...base, id: 't', how: 'transfer', cents: 700, currency: 'EUR', bill: 'a', on: inDays(-1), chased: [{ id: 'c', by: 'ann', at: 1, how: 'phone', words: 'Mister Alder is ill' }] }], odd: [{ ...base, id: 'o', on: { of: 'payment', id: 'p' }, why: 'Alder showed the slip', cents: 200, currency: 'EUR', day: inDays(-3), seen: { by: 'ann', at: 2, words: 'Known, old Alder' } }] } as Held } }); opened.push(os)
    const seat = async (who: string) => { const link = (await os.link(who)).split('/').at(-1), door = await os.fetch(new Request(`${AT}/api/door`, { method: 'POST', headers: { origin: AT }, body: JSON.stringify({ link }) }), '10.0.0.1'), cookie = door.headers.get('set-cookie')!.split(';')[0]!; return { cookie, all: async () => (await os.fetch(new Request(`${AT}/api/all`, { headers: { cookie } }), '10.0.0.1')).text() } }
    return { os, seat }
  }
  it('what there was at the start is read by whoever sees the books, and by nobody else', async () => {
    const { seat } = await start(); expect(await (await seat('ann')).all()).toContain('987654321'); const bob = await (await seat('bob')).all(); expect(bob).not.toContain('987654321'); expect(bob).not.toContain('Alder showed the slip'); expect(bob).toContain('"EUR"')
  })
  it('somebody who is forgotten leaves no word in what was said about their money, and the sums stay', async () => {
    const { os, seat } = await start(), { cookie, all } = await seat('ann'), { is } = await (await os.fetch(new Request(`${AT}/api/forget?of=row&id=alder`, { headers: { cookie } }), '10.0.0.1')).json() as { is: string }, gone = await os.fetch(new Request(`${AT}/api/forget`, { method: 'POST', headers: { cookie, origin: AT }, body: JSON.stringify({ of: 'row', id: 'alder', is }) }), '10.0.0.1'); expect(gone.status).toBe(200)
    const left = await all(); expect(left).not.toMatch(/Alder Lodge|Mister Alder|Alder showed|old Alder/); const { held } = JSON.parse(left) as { held: Held }; expect([held.transit![0]!.cents, held.odd![0]!.cents]).toEqual([700, 200])
  })
})

describe('a bag of cash nobody has counted at the bank', () => {
  const bag = (on: string): InBooks => ({ id: 'bag', of: 'drawer', on, cents: 400 }), said = (on: string, lines: AtBank[] = []) => prove({ opens: 0, lines, books: [lines.length ? { ...bag(on), line: lines[0]!.id } : bag(on)], day: inDays(0) })
  it('is on its way for a week and only then missing', () => {
    expect(said(inDays(-7))).toMatchObject({ diff: -400, because: [{ why: 'way', id: 'bag', cents: -400 }] }); expect(said(inDays(-8)).because).toMatchObject([{ why: 'absent', id: 'bag', cents: -400 }])
    expect(said(inDays(-3), [{ id: 'l', on: inDays(0), cents: 400 }])).toMatchObject({ diff: 0, because: [] })
  })
})
