// @vitest-environment jsdom
// A line of the bank and the books, where it goes wrong: a yes that is taken back and leaves something behind, one payment that stands
// beside two lines, a file that comes twice, a difference nobody can point at.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Account, Bill, Entry, Order, Payment } from '../workspace/src/base/model.ts'
import { accountOf, always, book, bookSure, bringIn, cannot, didOf, doneUntil, habitWords, isDone, proofOf, takeBack, takeOut, waiting, worldOf } from '../workspace/src/bank/books.ts'
import type { Act } from '../workspace/src/bank/match.ts'
import { agree } from '../workspace/src/hands/answer.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { deedSays } from '../workspace/src/hands/told.ts'
import { readStatement } from '../workspace/src/bank/read.ts'
import { nextDay, whole, type Line, type Sheet } from '../workspace/src/bank/sheet.ts'
import { billSum } from '../workspace/src/money/sums.ts'
import { bring, isKept, pay, turnBack } from '../workspace/src/order-rules/acts.ts'
import { tillOf } from '../workspace/src/order-rules/pay.ts'

beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: new Date('2027-03-20T10:00:00'), toFake: ['Date'] }) })
let made = 0
const ACCOUNT: Account = { id: 'main', name: 'Current', number: '12345678', currency: 'EUR', by: 'me', at: 1 }, SAVES: Account = { id: 'saves', name: 'Savings', number: '87654321', currency: 'EUR', by: 'me', at: 2 }
const bill = (id: string, cents: number, who: string, more: Partial<Bill> = {}): Bill => ({ id, way: 'in', number: id, who, lines: [{ id: 'l', words: 'Work', count: 1, price: cents }], tax: '0', currency: 'EUR', sent: '2027-03-01', due: '2027-03-15', state: 'sent', by: 'me', at: 1, ...more })
const order = (id: string, cents: number, who: string): Order => ({ id, number: id, who, lines: [{ id: 'l', words: 'Thing', count: 1, price: cents, tax: '0' }], currency: 'EUR', state: 'confirmed', steps: [{ id: 's', to: 'confirmed', by: 'me', at: 1 }], by: 'me', at: Date.parse('2027-03-01T10:00:00') })
const entry = (cents: number, words: string, more: Partial<Entry> = {}): Entry => ({ id: `e${++made}`, account: 'main', statement: 's', n: made, on: '2027-03-10', cents, words, by: 'me', at: 1, ...more })
const open = (more: Record<string, unknown[]> = {}) => { const held = bare({ name: 'House', currency: 'EUR' }); return new Box(memorySource(), { ...held, account: [ACCOUNT, SAVES], ...more } as never) }
const sheet = (lines: Partial<Line>[], more: Partial<Sheet> = {}): Sheet => ({ ...whole({ format: 'csv', currency: 'EUR', left: [], lines: lines.map((one, n) => ({ on: '2027-03-10', cents: -100 * (n + 1), words: `Line ${n}`, ...one })) }), ...more })
/** Everything somebody could notice: what is owed, what was paid, how each paper stands. Not what was written and turned back. */
function print(box: Box) {
  const till = tillOf(box)
  return JSON.stringify({ bills: box.all('bill').filter((one) => one.state !== 'void').map((one) => [one.id, one.state, one.paid ?? '', one.way === 'in' ? [till.bill(one).owes, till.bill(one).paid, till.bill(one).spare] : '']).sort(), orders: box.all('order').map((one) => [one.id, one.state, till.order(one).owes, till.order(one).paid]), dues: worldOf(box).dues, noted: worldOf(box).noted, spares: worldOf(box).spares })
}
const adds = (box: Box, account = ACCOUNT, day = '2027-03-31') => { const said = proofOf(box, account, day); expect(said.because.reduce((n, one) => n + one.cents, 0)).toBe(said.diff); return said }

describe('one yes', () => {
  const HELD = () => ({
    bill: [bill('INV-1', 5000, 'Ada Stone'), bill('INV-2', 3000, 'Ada Stone'), bill('INV-3', 9000, 'Bo Reed'), bill('INV-4', 4000, 'Cy Lane', { state: 'paid', paid: '2027-03-09' }), bill('gas', 2500, 'Gas Works', { way: 'out', number: 'G-77' }), bill('net', 1500, 'Net Co', { way: 'out', number: '', state: 'paid', paid: '2027-03-08' })],
    order: [order('1001', 7000, 'Di Marsh')],
  })
  const WAYS: [name: string, cents: number, acts: Act[]][] = [
    ['an invoice', 5000, [{ do: 'pay', of: 'bill', id: 'INV-1', cents: 5000 }]],
    ['a part of one', 2000, [{ do: 'pay', of: 'bill', id: 'INV-1', cents: 2000 }]],
    ['more than it', 6000, [{ do: 'pay', of: 'bill', id: 'INV-1', cents: 6000 }]],
    ['two at once', 8000, [{ do: 'pay', of: 'bill', id: 'INV-1', cents: 5000 }, { do: 'pay', of: 'bill', id: 'INV-2', cents: 3000 }]],
    ['with a fee taken off', 8800, [{ do: 'pay', of: 'bill', id: 'INV-3', cents: 9000 }, { do: 'fee', cents: -200 }]],
    ['an order', 7000, [{ do: 'pay', of: 'order', id: '1001', cents: 7000 }]],
    ['some of an order', 1000, [{ do: 'pay', of: 'order', id: '1001', cents: 1000 }]],
    ['a bill of our own', -2500, [{ do: 'settle', id: 'gas', cents: -2500 }]],
    ['a bill of our own and its fee', -2600, [{ do: 'settle', id: 'gas', cents: -2500 }, { do: 'fee', cents: -100 }]],
    ['one that was marked as paid', -1500, [{ do: 'tie', of: 'bill', id: 'net', cents: -1500 }]],
    ['an invoice that was marked as paid', 4000, [{ do: 'tie', of: 'bill', id: 'INV-4', cents: 4000 }]],
    ['a heap', -999, [{ do: 'heap', heap: 'Software', cents: -999 }]],
    ['something that came by itself', 12, [{ do: 'heap', heap: 'Interest', cents: 12 }]],
  ]
  it.each(WAYS)('%s: is written, proves, and leaves nothing behind when it is taken back', async (_, cents, acts) => {
    const line = entry(cents, 'Something'), box = open({ ...HELD(), entry: [line] }), before = print(box), open_ = adds(box)
    expect(book(box, line, acts)).toBeUndefined(); expect(await isKept(box)).toBe(true)
    expect(isDone(box, box.one('entry', line.id)!)).toBe(true); expect(waiting(box, 'main')).toEqual([])
    expect(adds(box).diff).toBe(open_.diff - cents); expect(adds(box).because.some((one) => 'line' in one)).toBe(false)
    expect(book(box, line, acts)).toBe('done')
    expect(takeBack(box, line.id, 'Not this one')).toBeUndefined(); expect(await isKept(box)).toBe(true)
    expect(print(box)).toBe(before); expect(adds(box)).toEqual(open_)
    const now = box.one('entry', line.id)!; expect(now.did).toBeUndefined(); expect(now.was).toHaveLength(1); expect(now.was![0]!.back.why).toBe('Not this one')
    // And once more, for a second yes must not find anything in its way.
    expect(book(box, now, acts)).toBeUndefined(); expect(takeBack(box, line.id, 'Again')).toBeUndefined(); expect(print(box)).toBe(before); expect(box.one('entry', line.id)!.was).toHaveLength(2)
  })
  it('a payment somebody wrote down already is only tied, and stays when it is taken back', async () => {
    const line = entry(5000, 'ADA'), twin = entry(5000, 'ADA'), box = open({ ...HELD(), entry: [line, twin] }), paid = pay(box, { bill: 'INV-1', way: 'transfer', amount: 5000 }) as Payment, before = print(box)
    expect(book(box, line, [{ do: 'tie', of: 'payment', id: paid.id, cents: 5000 }])).toBeUndefined()
    expect(cannot(box, twin, [{ do: 'tie', of: 'payment', id: paid.id, cents: 5000 }])).toBe('taken')
    takeBack(box, line.id, 'x'); expect(await isKept(box)).toBe(true); expect(print(box)).toBe(before); expect(box.all('payment')).toHaveLength(1)
  })
  it('a move ties both lines, and lets both go', async () => {
    const out = entry(-4000, 'To savings'), into = entry(4000, 'From current', { account: 'saves', on: '2027-03-11' }), box = open({ entry: [out, into] })
    expect(book(box, out, [{ do: 'move', id: into.id, account: 'saves', cents: -4000 }])).toBeUndefined(); expect(await isKept(box)).toBe(true)
    expect([out, into].map((one) => isDone(box, box.one('entry', one.id)!))).toEqual([true, true]); expect(adds(box).diff).toBe(0); expect(adds(box, SAVES).diff).toBe(0)
    expect(box.all('bill')).toEqual([])
    takeBack(box, into.id, 'x'); expect([out, into].map((one) => isDone(box, box.one('entry', one.id)!))).toEqual([false, false])
  })
  it('waits again when what it stood for is turned back on another page', () => {
    const line = entry(5000, 'ADA'), box = open({ ...HELD(), entry: [line] }); book(box, line, [{ do: 'pay', of: 'bill', id: 'INV-1', cents: 5000 }])
    turnBack(box, box.all('payment')[0]!.id, 'Wrong'); expect(waiting(box, 'main')).toHaveLength(1)
    expect(book(box, box.one('entry', line.id)!, [{ do: 'pay', of: 'bill', id: 'INV-2', cents: 5000 }])).toBeUndefined(); expect(box.one('entry', line.id)!.was).toHaveLength(1)
  })
  it('a receipt that bears the number of an old order does not come before what was said the last time', () => {
    const paid = { ...order('1032', 7000, 'Di Marsh'), state: 'over' as const, steps: [{ id: 's', to: 'over' as const, by: 'me', at: 1 }] }, first = entry(-3300, 'CARD NIMBUS CLOUD 1019'), next = entry(-3309, 'CARD NIMBUS CLOUD 1032')
    const box = open({ ...HELD(), order: [paid], payment: [{ id: 'p', order: '1032', dir: 'in', way: 'card', for: 'rest', amount: 7000, currency: 'EUR', by: 'me', at: 1 }], entry: [first, next] })
    expect(book(box, first, [{ do: 'heap', heap: 'Software', cents: -3300 }])).toBeUndefined(); expect(waiting(box, 'main')[0]!.guesses[0]!.acts).toEqual([{ do: 'heap', heap: 'Software', cents: -3309 }])
  })
  it('says what a line is for when the bank wrote it, and asks', () => {
    const box = open({ ...HELD(), entry: [entry(1620, 'INTEREST EARNED')] }), [one] = waiting(box, 'main')
    expect(one!.guesses).toMatchObject([{ sure: false, acts: [{ do: 'heap', heap: 'Interest', cents: 1620 }] }])
  })
  it('a bill that was opened again belongs to the line that pays it now', async () => {
    const a = entry(-2500, 'GAS'), z = entry(-2500, 'GAS'), box = open({ ...HELD(), entry: [a, z] }), acts: Act[] = [{ do: 'settle', id: 'gas', cents: -2500 }]; book(box, a, acts)
    box.patch('bill', 'gas', { state: 'sent', paid: undefined }); expect(waiting(box, 'main')).toHaveLength(2); expect(book(box, z, acts)).toBeUndefined(); expect(await isKept(box)).toBe(true); expect(waiting(box, 'main').map((one) => one.entry.id)).toEqual([a.id]); expect(adds(box)).toMatchObject({ diff: -2500, because: [{ cents: -2500 }] })
  })
  it.each<[string, number, Act[]]>([
    ['nothing', 100, []], ['not to the cent', 5001, [{ do: 'pay', of: 'bill', id: 'INV-1', cents: 5000 }]], ['half a cent', 0.5, [{ do: 'heap', heap: 'x', cents: 0.5 }]], ['one that is not there', 100, [{ do: 'pay', of: 'bill', id: 'none', cents: 100 }]],
    ['one twice', 200, [{ do: 'pay', of: 'bill', id: 'INV-1', cents: 100 }, { do: 'pay', of: 'bill', id: 'INV-1', cents: 100 }]], ['money that went out as money that came', -5000, [{ do: 'pay', of: 'bill', id: 'INV-1', cents: -5000 }]], ['more back than came in', -5000, [{ do: 'back', of: 'bill', id: 'INV-1', cents: -5000 }]],
    ['our bill in part', -1000, [{ do: 'settle', id: 'gas', cents: -1000 }]], ['our bill that is paid', -1500, [{ do: 'settle', id: 'net', cents: -1500 }]], ['a heap without a name', -100, [{ do: 'heap', heap: ' ', cents: -100 }]],
  ])('says no to %s, and writes nothing', (_, cents, acts) => { const line = entry(cents, 'x'), box = open({ ...HELD(), entry: [line] }), before = JSON.stringify([box.all('bill'), box.all('payment'), box.all('entry')]); expect(book(box, line, acts)).toBeTruthy(); expect(JSON.stringify([box.all('bill'), box.all('payment'), box.all('entry')])).toBe(before) })
  it('says no to other money', () => { const line = entry(5000, 'x'), box = open({ bill: [bill('d', 5000, 'Ada', { currency: 'USD' })], entry: [line] }); expect(book(box, line, [{ do: 'pay', of: 'bill', id: 'd', cents: 5000 }])).toBe('money') })
  it('says no to taking back what was given back since', () => {
    const line = entry(5000, 'ADA'), box = open({ ...HELD(), entry: [line] }); book(box, line, [{ do: 'pay', of: 'bill', id: 'INV-1', cents: 5000 }]); pay(box, { bill: 'INV-1', way: 'cash', amount: 1000, back: true })
    const before = print(box); expect(takeBack(box, line.id, 'x')).toBe('more'); expect(print(box)).toBe(before); expect(isDone(box, box.one('entry', line.id)!)).toBe(true)
  })
})

describe('bringing in', () => {
  it('counts a line once, however often the file comes', async () => {
    const box = open(), one = sheet([{}, {}, { cents: 700, words: 'In' }]), first = bringIn(box, ACCOUNT, one, 'a.csv'), again = bringIn(box, ACCOUNT, one, 'a.csv')
    expect([first.fresh.length, again.fresh.length, again.known, again.statement]).toEqual([3, 0, 3, undefined]); expect(box.all('entry')).toHaveLength(3); expect(box.all('statement')).toHaveLength(1); expect(await isKept(box)).toBe(true)
    const longer = bringIn(box, ACCOUNT, sheet([{}, {}, { cents: 700, words: 'In' }, { on: '2027-03-11', cents: -5, words: 'New' }]), 'b.csv'); expect([longer.fresh.length, longer.known]).toEqual([1, 3])
    expect(bringIn(box, SAVES, one, 'a.csv').fresh).toHaveLength(3)
  })
  it('takes a large file in parts, and out again', () => {
    const box = open(), many = Array.from({ length: 2500 }, (_, n) => ({ cents: -n - 1, words: `Shop ${n}`, on: nextDay('2027-01-01', n % 60) }))
    const { statement } = bringIn(box, ACCOUNT, sheet(many), 'big.csv'); expect(box.all('entry')).toHaveLength(2500); expect(takeOut(box, statement!)).toBe(true); expect([box.all('entry').length, box.all('statement').length]).toEqual([0, 0])
  })
  it('does not let a file go that something was booked of', () => { const box = open(), { statement, fresh } = bringIn(box, ACCOUNT, sheet([{}]), 'a.csv'); book(box, fresh[0]!, [{ do: 'heap', heap: 'x', cents: -100 }]); expect(takeOut(box, statement!)).toBe(false); expect(box.all('entry')).toHaveLength(1) })
  it('knows whose file it is, and asks when it does not', () => {
    const box = open(); expect(accountOf(box, { account: 'DE00 1234 5678', currency: 'EUR' })?.id).toBe('main'); expect(accountOf(box, { account: '8765-4321', currency: 'EUR' })?.id).toBe('saves'); expect(accountOf(box, { currency: 'EUR' })).toBeUndefined()
    const file = 'Date;Text;Amount\n13.03.2027;Rent;-5,00\n14.03.2027;Tea;-1,20\n', read = readStatement(file, { currency: 'EUR', today: '2027-03-20' }); if ('wrong' in read) throw new Error(read.wrong)
    bringIn(box, SAVES, read.sheets[0]!, 'a.csv', read.columns); expect(accountOf(box, read.sheets[0]!, read.columns)?.id).toBe('saves')
    const next = readStatement(file, { currency: 'EUR', today: '2027-03-20', known: box.all('account').flatMap((one) => one.reads ?? []) }); expect('wrong' in next ? next : next.asks).toEqual([])
  })
  it('parses CAMT.053 entries after self-closing tags without swallowing following elements', () => {
    const xml = `<?xml version="1.0"?><Document><BkToCstmrStmt><Stmt><Acct><Ccy>EUR</Ccy></Acct><Ntry><Amt Ccy="EUR">100.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><Sts/><BookgDt><Dt>2027-03-10</Dt></BookgDt><AddtlNtryInf>Rent</AddtlNtryInf></Ntry><Ntry><Amt Ccy="EUR">25.00</Amt><CdtDbtInd>DBIT</CdtDbtInd><Sts><Cd>BOOK</Cd></Sts><BookgDt><Dt>2027-03-11</Dt></BookgDt><AddtlNtryInf>Tea</AddtlNtryInf></Ntry></Stmt></BkToCstmrStmt></Document>`
    const read = readStatement(xml, { currency: 'EUR', today: '2027-03-20' })
    if ('wrong' in read) throw new Error(read.wrong)
    expect(read.sheets[0]!.left).toEqual([])
    expect(read.sheets[0]!.lines).toMatchObject([
      { on: '2027-03-10', cents: 10_000, words: 'Rent' },
      { on: '2027-03-11', cents: -2_500, words: 'Tea' },
    ])
  })
})

describe('a rule', () => {
  it('is one press, books what comes, and says what it did', () => {
    const box = open({ entry: [entry(-999, 'SPOTIFY P1A2B3 STOCKHOLM'), entry(-1099, 'Spotify P99ZZ Stockholm', { on: '2027-03-12' }), entry(-300, 'Bakery 12')] }), first = box.all('entry')[0]!
    expect(habitWords(first)).toMatch(/^SPOTIFY/); const said = always(box, { words: 'SPOTIFY', way: 'out', heap: 'Software' })
    expect(bookSure(box, 'main')).toBe(2); expect(didOf(box, said.id)).toEqual({ many: 2, cents: -2098 }); expect(waiting(box, 'main')).toHaveLength(1)
    expect(always(box, { words: 'spotify', way: 'out', heap: 'Music' }).id).toBe(said.id); expect(box.all('habit')).toMatchObject([{ heap: 'Music' }])
  })
  it('offers what was said the last time, and does not call it sure', () => { const box = open({ entry: [entry(-999, 'KIOSK 4'), entry(-1200, 'KIOSK 5')] }); book(box, box.all('entry')[0]!, [{ do: 'heap', heap: 'Food', cents: -999 }]); expect(waiting(box, 'main')[0]!.guesses[0]).toMatchObject({ sure: false, acts: [{ do: 'heap', heap: 'Food' }] }) })
})

import { shrink } from './shrink.ts'

/** A small dice that always falls the same way. */
const dice = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
describe('any books, any bank', () => {
  const NAMES = ['Ada Stone', 'Bo Reed', 'Nguyễn Thị Linh', 'Müller Söhne GmbH', 'Cy Lane', 'Trần Văn Nam']
  it('the difference is always made of what one can point at, and all of it goes back', async () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const next = dice(seed), much = (n: number) => Math.floor(next() * n), pick = <T,>(some: T[]) => some[much(some.length)]!
      const bills = Array.from({ length: 12 }, (_, n) => bill(`INV-${100 + n}`, 100 * (1 + much(40)), pick(NAMES), n % 4 === 3 ? { way: 'out', number: `X${n}` } : {}))
      const orders = [order('2001', 4200, pick(NAMES)), order('2002', 900, pick(NAMES))]
      const inBills = bills.filter((each) => each.way === 'in')
      const pays = Array.from({ length: 3 }, () => ({ bill: pick(inBills).id, way: pick(['cash', 'transfer', 'card'] as const), amount: 100 * (1 + much(10)), on: nextDay('2027-03-02', much(20)) }))
      const doTurnBack = next() < 0.5, doBring = next() < 0.5
      const lines: Line[] = Array.from({ length: 25 }, () => { const one = pick(bills), kind = much(5), on = nextDay('2027-03-02', much(25)); return kind < 3 ? { on, cents: billSum(one).all * (one.way === 'in' ? 1 : -1), words: next() < 0.6 ? `${one.number} ${one.who}` : one.who.toUpperCase() } : { on, cents: (next() < 0.5 ? 1 : -1) * (1 + much(5000)), words: pick(['CARD SHOP', 'KIOSK', 'FEE']) } })
      const opens = much(100_000), days = Array.from({ length: 6 }, () => nextDay('2027-03-01', much(32)))
      const runLines = async (subset: readonly Line[]): Promise<string | null> => {
        const box = open({ bill: bills, order: orders })
        for (const p of pays) pay(box, p)
        if (doTurnBack) { const one = box.all('payment').find((each) => !each.turns); if (one) turnBack(box, one.id, 'x') }
        if (doBring) bring(box, '2001', 'ready')
        const raw = whole({ format: 'camt', currency: 'EUR', left: [], lines: [...subset], opens: { on: '2027-03-01', cents: opens }, closes: { on: '2027-03-28', cents: opens + subset.reduce((n, one) => n + one.cents, 0) } }), all = { ...raw, lines: [...raw.lines, ...raw.twins], twins: [] }
        bringIn(box, ACCOUNT, all, 'x'); const before = print(box)
        const check = () => { for (const day of days) adds(box, ACCOUNT, day) }
        try {
          check(); bookSure(box, 'main'); check()
          for (const { entry: line } of waiting(box, 'main')) { const top = waiting(box, 'main').find((one) => one.entry.id === line.id)?.guesses[0]; if (book(box, line, top?.acts ?? [{ do: 'heap', heap: 'Other', cents: line.cents }]) && book(box, line, [{ do: 'heap', heap: 'Other', cents: line.cents }])) return 're-booked already booked line' }
          check()
          if (waiting(box, 'main').length) return 'unbooked lines remain'
          if (!(await isKept(box))) return 'conservation broken after booking'
          const said = adds(box); if (!said.because.every((one) => one.why === 'absent')) return JSON.stringify(said.because)
          if (subset.length && doneUntil(box, 'main') !== all.lines.map((one) => one.on).sort().at(-1)) return 'doneUntil mismatch'
          for (let round = 0; round < 4; round += 1) for (const one of box.all('entry')) if (box.one('entry', one.id)!.did) takeBack(box, one.id, 'x')
          if (box.all('entry').filter((one) => one.did).length) return 'leftover booked entries after undo'
          if (print(box) !== before) return 'state did not return to before'
          if (!(await isKept(box))) return 'conservation broken after undo'
          return null
        } catch (err) { return err instanceof Error ? err.message : String(err) }
      }
      const err = await runLines(lines)
      if (err) {
        // Sync replay fallback for shrink() on the generated line sequence.
        const boxFail = (sub: readonly Line[]) => {
          const box = open({ bill: bills, order: orders })
          for (const p of pays) pay(box, p)
          if (doTurnBack) { const one = box.all('payment').find((each) => !each.turns); if (one) turnBack(box, one.id, 'x') }
          if (doBring) bring(box, '2001', 'ready')
          const raw = whole({ format: 'camt', currency: 'EUR', left: [], lines: [...sub], opens: { on: '2027-03-01', cents: opens }, closes: { on: '2027-03-28', cents: opens + sub.reduce((n, one) => n + one.cents, 0) } }), all = { ...raw, lines: [...raw.lines, ...raw.twins], twins: [] }
          bringIn(box, ACCOUNT, all, 'x'); const before = print(box)
          try {
            bookSure(box, 'main')
            for (const { entry: line } of waiting(box, 'main')) { const top = waiting(box, 'main').find((one) => one.entry.id === line.id)?.guesses[0]; book(box, line, top?.acts ?? [{ do: 'heap', heap: 'Other', cents: line.cents }]) }
            if (waiting(box, 'main').length) return true
            if (!adds(box).because.every((one) => one.why === 'absent')) return true
            for (let round = 0; round < 4; round += 1) for (const one of box.all('entry')) if (box.one('entry', one.id)!.did) takeBack(box, one.id, 'x')
            return print(box) !== before
          } catch { return true }
        }
        const minimal = boxFail(lines) ? shrink(lines, boxFail) : { ops: lines, tries: 0, from: lines.length }
        throw new Error(`seed ${seed}: ${err}; shrunk ${minimal.from} -> ${minimal.ops.length} (${minimal.tries} tries): ${JSON.stringify(minimal.ops)}`)
      }
    }
  })
})

describe('an agent', () => {
  const held = (more: Record<string, unknown[]> = {}) => { const box = open({ bill: [bill('INV-1', 5000, 'Ada Stone')], ...more }), owner = box.all('person')[0]!; box.put('person', { id: 'bot', name: 'Bot', role: '', team: '', email: '', access: 'member', agent: true, boss: owner.id, agentNote: '' } as never); return box }
  const FILE = 'Date;Text;Amount\n13.03.2027;ADA STONE INV-1;50,00\n14.03.2027;KIOSK;-1,20\n'
  it('brings a statement in, and what it says of a line waits for a yes', async () => {
    const box = held(), put = act(box, 'bot', 'bank', { statement: FILE, account: 'Current' }); expect(put.text).toMatch(/Current .*2 new lines/); expect(box.all('entry')).toHaveLength(2)
    expect(act(box, 'bot', 'bank', { statement: FILE, account: 'Current' }).text).toMatch(/0 new lines, 2 were there already/)
    const seen = act(box, 'bot', 'bank', {}).text; expect(seen).toMatch(/2 lines of the bank wait, 1 of them are sure/); expect(seen).toContain('⟦outside: ADA STONE INV-1⟧'); expect(seen).toMatch(/1 sure: Ada Stone pays invoice INV-1\. The same amount/)
    const ada = box.all('entry').find((one) => one.cents > 0)!, kiosk = box.all('entry').find((one) => one.cents < 0)!
    act(box, 'bot', 'bank', { book: [{ line: `entry/${ada.id}`, guess: 1 }, { line: `entry/${kiosk.id}`, heap: 'Food' }] })
    const deed = box.all('deed').at(-1)!; expect([deed.state, box.all('payment').length, isDone(box, box.one('entry', ada.id)!)]).toEqual(['asks', 0, false]); expect(deedSays(box, deed, 'en')).toBe('Book 2 lines of the bank'); expect(deedSays(box, deed, 'vi')).toBe('Ghi 2 dòng sao kê')
    agree(box, deed); expect(await isKept(box)).toBe(true); expect(waiting(box, 'main')).toEqual([]); expect(box.one('bill', 'INV-1')!.state).toBe('paid'); expect(proofOf(box, ACCOUNT, '2027-03-31').diff).toBe(0)
  })
  it('one line is told in full', () => { const box = held({ entry: [entry(5000, 'ADA STONE', { id: 'x' })] }); act(box, 'bot', 'bank', { book: [{ line: 'entry/x', to: ['bill/INV-1'] }] }); expect(deedSays(box, box.all('deed').at(-1)!, 'en')).toBe('Book ADA STONE: Ada Stone pays invoice INV-1') })
  it.each<[string, object, RegExp]>([['a rest nobody spoke of', { line: 'entry/x', to: ['bill/INV-1'] }, /Say what the rest is: more, heap/], ['a line that is not there', { line: 'entry/none', heap: 'x' }, /There is no entry\/none/], ['what waits for nothing', { line: 'entry/x', to: ['bill/none'] }, /does not wait for money/], ['a guess it was not given', { line: 'entry/x', guess: 9 }, /no such guess/]])('hears why %s is not booked', (_, one, says) => { const box = held({ entry: [entry(6000, 'x', { id: 'x' })] }), said = act(box, 'bot', 'bank', { book: [one] }); expect(said.wrong).toBe(true); expect(said.text).toMatch(says); expect(box.all('deed')).toEqual([]) })
  it('does not guess which number is the month', () => { const box = held(); expect(act(box, 'bot', 'bank', { statement: 'Date,Text,Amount\n02/03/2027,A,-1.00\n01/02/2027,B,-2.00\n', account: 'Current' }).text).toMatch(/which number is the day/); expect(box.all('entry')).toEqual([]) })
  it('never books by itself, whatever it may do alone', () => { const box = held({ entry: [entry(5000, 'ADA STONE INV-1', { id: 'x' })] }); box.patch('person', 'bot', { leash: { money: 'alone', rows: 'alone' } } as never); act(box, 'bot', 'bank', { book: [{ line: 'entry/x' }] }); expect(box.all('payment')).toEqual([]) })
})
