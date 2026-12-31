// The books: every paper an entry that balances, written once, and only the difference after a change; and the made-up shop's year agrees to the cent with
// its drawers, its bank, its shelves, what is owed, and the profit page.
import { beforeAll, describe, expect, it } from 'vitest'
import type { Asset, Bill, Closing, Held, House, Journal, Kind, Order } from '../workspace/src/base/model.ts'
import type { World } from '../workspace/src/base/line.ts'
import { accountsOf } from '../workspace/src/books/accounts.ts'
import { ACCOUNTS_VN } from '../workspace/src/books/accounts-vn.ts'
import { accountPage, balancesAt, entriesOf, nextRuns, trialOf, wrongJournal } from '../workspace/src/books/journal.ts'
import { namedIn } from '../workspace/src/books/named.ts'
import { papersOf, whatOf, WHATS } from '../workspace/src/books/papers.ts'
import { flowOf, sheetOf } from '../workspace/src/books/sheet.ts'
import { leftOf, wornBy } from '../workspace/src/books/things.ts'
import { bridgeOf, piecesOf, totalsOf } from '../workspace/src/profit/statement.ts'
import { monthsIn, periodOf } from '../workspace/src/profit/period.ts'

const at = (day: string, hour = 12) => new Date(`${day}T${String(hour).padStart(2, '0')}:00`).getTime(), TODAY = '2026-12-24'
const world = (held: Held): World => ({ all: (of: Kind) => (held[of] ?? []) as never, one: (of: Kind, id: string | null | undefined) => (held[of] as { id: string }[] | undefined)?.find((one) => one.id === id) as never })
const house = { id: 'house', currency: 'USD', lang: 'en', book: { on: '2026-06-30', cash: 100_00, bank: 1000_00 }, ledger: { on: true } } as unknown as House
const paid = (id: string, heap: string | undefined, cents: number, day: string, more: Partial<Bill> = {}): Bill => ({ id, way: 'out', number: id, who: 'Alder Yard', ...(heap ? { heap } : {}), lines: [{ id: 'l', words: heap ?? 'x', count: 1, price: cents }], tax: '0', currency: 'USD', sent: day, due: day, paid: day, state: 'paid', by: 'ann', at: at(day), ...more })
const work = (id: string, price: number, day: string, more: Partial<Order> = {}): Order => ({ id, number: id.toUpperCase(), who: 'Alder', lines: [{ id: 'l1', words: 'Work', count: 1, price, tax: '10' }], currency: 'USD', state: 'over', steps: [{ id: 's', to: 'over', by: 'ann', at: at(day) }], by: 'ann', at: at(day), ...more })
const sum = (list: Iterable<number>) => [...list].reduce((n, one) => n + one, 0)
/** Writes what there is to write, as a night does. */
const night = (held: Held, today = TODAY): Held => ({ ...held, journal: [...(held.journal ?? []), ...nextRuns(world(held), today, 'ann', 1)] })
const shut = (month: string): Closing => ({ id: month, state: 'closed', print: '', sums: {}, by: 'ann', at: 1, steps: [] })
const balance = (held: Held, until = '9999') => Object.fromEntries([...balancesAt(entriesOf(world(held), TODAY), until)].filter(([, cents]) => cents))

describe('the journal', () => {
  const held: Held = { house: [house], order: [work('a', 100_00, '2026-07-02')], bill: [paid('r', 'Rent', 25_00, '2026-07-01', { tax: '20' }), paid('o', 'Taken out by the owner', 50_00, '2026-07-05'), paid('i', 'Interest', 2_00, '2026-07-06', { way: 'in' })], payment: [{ id: 'p', dir: 'in', way: 'cash', for: 'rest', amount: 110_00, currency: 'USD', order: 'a', by: 'ann', at: at('2026-07-03'), round: 2 }] }
  it('writes each paper once, and every entry balances', () => {
    const one = night(held); expect(one.journal!.length).toBeGreaterThan(0); for (const run of one.journal!) for (const entry of run.entries) expect(sum(entry.lines.map(([, cents]) => cents)), entry.paper).toBe(0)
    expect(night(one).journal).toHaveLength(one.journal!.length)
    expect(balance(one)).toEqual({ cash: 100_00 + 110_02, bank: 1000_00 - 30_00 - 50_00 + 2_00, tax: -10_00, taxIn: 5_00, sales: -100_00, 'c:rent': 25_00, more: -2_00, till: -2, capital: -1100_00, owner: 50_00 })
  })
  it('a later change writes only the difference; what is gone is taken back', () => {
    const one = night(held), more = night({ ...one, bill: held.bill!.map((each) => (each.id === 'r' ? { ...each, lines: [{ ...each.lines[0]!, price: 30_00 }] } : each)) }), last = more.journal!.at(-1)!
    expect(last.entries.map((each) => [each.paper, each.lines])).toEqual([['bill/r', [['bank', -6_00], ['c:rent', 5_00], ['taxIn', 1_00]]]])
    const gone = night({ ...more, bill: held.bill!.filter((each) => each.id !== 'i') }); expect(balance(gone).more).toBeUndefined(); expect(gone.journal).toHaveLength(more.journal!.length + 1)
  })
  it('said to be paid and then not: both stand, they come to nothing, and each opens its bill', () => {
    const back = night({ ...night(held), bill: held.bill!.map((each) => (each.id === 'r' ? { ...each, state: 'sent', paid: undefined, undone: [{ id: 'u', paid: '2026-07-01', why: 'Not sent', by: 'ann', at: at('2026-07-09') }] } : each)) }), of = namedIn(world(back))
    expect(balance(back)['c:rent']).toBeUndefined(); expect(balance(back).bank).toBe(1000_00 - 50_00 + 2_00); expect(night(back).journal).toHaveLength(back.journal!.length)
    for (const paper of ['undone/u', 'undone/u/back']) expect(of(paper)).toMatchObject({ what: 'undone', name: 'r', path: ['money', 'r'] })
  })
  it('put on another day, it leaves the one and stands on the other', () => { const one = night({ ...night(held), bill: held.bill!.map((each) => (each.id === 'i' ? { ...each, paid: '2026-08-06' } : each)) }); expect(balance(one, '2026-07-31').more).toBeUndefined(); expect(balance(one).more).toBe(-2_00) })
  it('uses exact lineSum instead of float Math.round(price * count) for goods paid on a bill', () => {
    const buyBill = paid('bg', 'Stock', 0, '2026-07-04', { lines: [{ id: 'l1', words: 'Flour', count: 1.005, price: 100, buy: 'b1' }] })
    const buyBill2 = paid('bg2', 'Stock', 0, '2026-07-05', { lines: [{ id: 'l1', words: 'Sugar', count: 0.145, price: 100, buy: 'b2' }] })
    const papers = papersOf(world({ house: [house], bill: [buyBill, buyBill2] }), TODAY)
    const bg1 = papers.find((p) => p.key === 'bill/bg')!
    const bg2 = papers.find((p) => p.key === 'bill/bg2')!
    // lineSum uses BigInt half-up: 1.005 * 100 = 101 (float gives 100), 0.145 * 100 = 15 (float gives 14)
    expect(bg1.lines.find(([a]) => a === 'suppliers')?.[1]).toBe(101)
    expect(bg2.lines.find(([a]) => a === 'suppliers')?.[1]).toBe(15)
  })
  it('a wage bill paid 7 days after the payrun settles payOwed instead of booking wages twice', () => {
    const run = { id: '2026-03.1', month: '2026-03', n: 1, state: 'yes', once: [], lines: [{ who: 'cy', parts: [{ is: 'month', cents: 200_000 }], sum: 200_000, before: 0, due: 200_000 }], paid: { on: '2026-04-01', by: 'ann', at: at('2026-04-01') }, said: { by: 'ann', at: at('2026-03-31') }, by: 'ann', at: at('2026-03-31') } as const
    const feb = paid('w0', 'Wages', 150_000, '2026-02-28')
    const wages = paid('w1', 'Wages', 200_000, '2026-04-08')
    const all = balance({ house: [house], payrun: [run as never], bill: [feb, wages] })
    expect(all['c:wages']).toBe(350_000)
    expect(all.payOwed).toBeUndefined()
  })
  it('today is not written yet, and is counted all the same', () => { const one = night({ ...held, bill: [paid('t', 'Travel', 4_00, TODAY)] }); expect(one.journal!.flatMap((run) => run.entries).some((each) => each.paper === 'bill/t')).toBe(false); expect(balance(one)['c:travel']).toBe(4_00) })
  it('a paper that comes late stands in the first open month and says of which it is', () => {
    const one = night(night({ ...night(held), closing: [shut('2026-07')] })), late = night({ ...one, bill: [...held.bill!, paid('n', 'Travel', 7_00, '2026-07-20')] }), last = late.journal!.at(-1)!
    expect(last.entries).toEqual([expect.objectContaining({ paper: 'bill/n', day: '2026-08-01', own: '2026-07-20' })])
    // What both of them saw as they closed the month is still written into it.
    const saw = night({ ...night(held), bill: [...held.bill!, paid('n', 'Travel', 7_00, '2026-07-20')], closing: [shut('2026-07')] }); expect(saw.journal!.at(-1)!.entries[0]!.day).toBe('2026-07-20')
  })
  it('nobody writes an entry by hand, changes one, or takes one away', () => {
    const here = world(held), [first, ...rest] = nextRuns(here, TODAY, 'ann', 1), change = (now: Journal | null, was: Journal | null = null) => ({ id: 'c', of: 'journal' as const, item: (now ?? was)!.id, was, now, by: 'ann', at: 1 })
    expect(wrongJournal(here, [first!, ...rest].map((one) => change(one)), TODAY)).toBe(false)
    const forged = { ...first!, entries: first!.entries.map((one, n) => (n ? one : { ...one, lines: one.lines.map(([to, cents]) => [to, cents * 2] as [string, number]) })) }
    expect(wrongJournal(here, [forged, ...rest].map((one) => change(one)), TODAY)).toBe(true); expect(wrongJournal(world(night(held)), [change(null, first!)], TODAY)).toBe(true); expect(wrongJournal(world(night(held)), [change(first!)], TODAY)).toBe(true)
  })
  it('every sum opens to its entries, and each says where the money went or came from', () => { const here = world(night(held)), page = accountPage(here, entriesOf(here, TODAY), accountsOf(here).of('bank').no, periodOf('2026-07')!); expect(page.first).toBe(1000_00); expect(page.last).toBe(922_00); expect(page.rows.map((one) => [one.entry.paper, one.cents, one.left])).toEqual([['bill/r', -30_00, 970_00], ['bill/o', -50_00, 920_00], ['bill/i', 2_00, 922_00]]) })
})

describe('the accounts', () => {
  it('a house changes a number and a name, and sorts a cost of its own', () => {
    const here = world({ house: [{ ...house, ledger: { on: true, own: { bank: { no: '1210', name: 'The bank' }, 'x:van': { no: '6555', name: 'The van' } }, costs: { travel: 'x:van' } } }] }), all = accountsOf(here)
    expect([all.of('bank').no, all.of('bank').name, all.of('c:travel').no, all.of('c:rent').no === all.of('c:power').no]).toEqual(['1210', 'The bank', '6555', true])
  })
  it('no two of a list share a number unless they mean the same, in either list', () => { for (const list of [undefined, 'vn' as const]) { const all = accountsOf(world({ house: [{ ...house, ledger: { on: true, ...(list ? { list } : {}) } }] })).all, by = new Map<string, Set<string>>(); for (const one of all) by.set(one.no, (by.get(one.no) ?? new Set()).add(one.name)); for (const [no, names] of by) expect(names.size, no).toBe(1) } expect(ACCOUNTS_VN.customers?.[0]).toBe('131') })
})

describe('things we own', () => {
  const van = (more: Partial<Asset> = {}): Asset => ({ id: 'v', name: 'Van', day: '2026-07-16', cents: 1000_00, months: 10, by: 'ann', at: 1, ...more })
  it('is worn off by the day, and never more than it cost', () => { expect(wornBy(van(), '2026-07-15')).toBe(0); expect(wornBy(van(), '2026-07-31')).toBe(51_61); expect(wornBy(van(), '2026-08-31')).toBe(151_61); expect(wornBy(van(), '2030-01-01')).toBe(1000_00); expect(leftOf(van(), '2026-08-31')).toBe(848_39) })
  it('bought with a bill it is no cost, and its months are', () => {
    const held: Held = { house: [house], bill: [paid('b', 'Repairs', 1200_00, '2026-07-16')], asset: [van({ bill: 'b' })] }, all = balance(night(held)); expect([all.things, all.worn, all.wear, all['c:repairs'], all.suppliers]).toEqual([1000_00, -451_61, 451_61, 200_00, undefined])
    const pieces = piecesOf(world(held), undefined, undefined, undefined, TODAY); expect(totalsOf(pieces.pieces).profit).toBe(-200_00 - 451_61); expect(bridgeOf(world(held), pieces, TODAY)!.off).toBe(0)
  })
  it('sold in a month that was written already, the wear that was too much is taken back, and the gain is what came in over what it was still worth', () => {
    const held: Held = { house: [house], bill: [paid('b', undefined, 1000_00, '2026-07-16')], asset: [van({ bill: 'b' })] }, one = night(held), sold = night({ ...one, bill: [...held.bill!, paid('s', 'Things sold', 900_00, '2026-08-11', { way: 'in' })], asset: [van({ bill: 'b', gone: { day: '2026-08-11', cents: 900_00, bill: 's', by: 'ann', at: 1 } })] }), all = balance(sold), left = 1000_00 - wornBy(van(), '2026-08-10')
    expect([all.things, all.worn, all.wear, all.parted]).toEqual([undefined, undefined, 1000_00 - left, left - 900_00]); const pieces = piecesOf(world(sold), undefined, undefined, undefined, TODAY); expect(totalsOf(pieces.pieces).profit).toBe(900_00 - 1000_00); expect(bridgeOf(world(sold), pieces, TODAY)!.off).toBe(0)
  })
  it('one we had before the books began comes in at what it was worth then', () => { const all = balance({ house: [house], asset: [van({ day: '2026-01-01', months: 12 })] }); expect(all.things).toBe(1000_00); expect(sum(Object.values(all))).toBe(0); expect(all.wear).toBe(wornBy(van({ day: '2026-01-01', months: 12 }), '2026-11-30') - wornBy(van({ day: '2026-01-01', months: 12 }), '2026-06-30')) })
})

describe('the year of the made-up shop', () => {
  let held: Held, here: World
  beforeAll(async () => { const { shop } = await import('../workspace/src/sample/shop/open.ts'); held = await shop({ now: at(TODAY, 15) }) as Held; here = world(held) }, 90_000)
  it('every entry balances, and so does the whole of it, to the cent', () => {
    const papers = papersOf(here, TODAY); expect(papers.length).toBeGreaterThan(1000); expect(papers.filter((one) => sum(one.lines.map(([, cents]) => cents)))).toEqual([]); expect(new Set(papers.map((one) => one.key)).size).toBe(papers.length)
    expect([...new Set(papers.map((one) => whatOf(one.key)).filter((one) => !WHATS.includes(one)))]).toEqual([])
    const trial = trialOf(here, entriesOf(here, TODAY), periodOf('2026')!); expect(trial.off).toBe(0); expect(trial.sums.debit).toBe(trial.sums.credit); expect(trial.sums.debit).toBeGreaterThan(0)
  })
  it('it agrees with the drawers, the bank, the shelves, what is owed and the profit page', () => {
    const all = balancesAt(entriesOf(here, TODAY), '9999'), seen = piecesOf(here, undefined, undefined, undefined, TODAY), bridge = bridgeOf(here, seen, TODAY)!, sheet = sheetOf(here, entriesOf(here, TODAY), TODAY)
    expect(bridge.off).toBe(0); expect([all.get('cash'), all.get('bank')]).toEqual([seen.book.now!.cash, seen.book.now!.bank]); expect(all.get('stock')).toBe(seen.earned.stock); expect(all.get('customers')).toBe(bridge.owed); expect(-(all.get('suppliers') ?? 0)).toBe(bridge.owing)
    // The tax in what was paid comes back and is no cost here; pay that was agreed is one before it is paid. The rest is one and the same profit.
    expect(sheet.result).toBe(totalsOf(seen.pieces).profit + (all.get('taxIn') ?? 0) + (all.get('payOwed') ?? 0)); expect(sheet.has).toBe(sheet.owes + sheet.own); expect(sheet.off).toBe(0)
  })
  it('what a month ends with is what the next one begins with, and the two ways to say it agree', () => {
    const entries = entriesOf(here, TODAY); let left: number | undefined
    for (const month of monthsIn(periodOf('2026')!)) { const flow = flowOf(here, entries, month); if (left !== undefined) expect(flow.first, month.id).toBe(left); expect(flow.first + sum(flow.lines.map((one) => one.cents)), month.id).toBe(flow.last); expect(flow.first + sum(flow.why.map((one) => one.cents)), month.id).toBe(flow.last); left = flow.last }
    expect(left).toBe(sum(Object.values(piecesOf(here).book.now!)))
  })
  it('written night by night or all at once, it comes to the same', () => {
    const before = (day: string): Held => ({ ...held, journal: [...(held.journal ?? []), ...nextRuns(here, day, 'ann', 1)] }), once = night({ ...held, journal: [] }), twice = night(before('2026-07-01')); expect(balance(twice)).toEqual(balance(once)); expect(night(once).journal).toHaveLength(once.journal!.length)
  })
})
