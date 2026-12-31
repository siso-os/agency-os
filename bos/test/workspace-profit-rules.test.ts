// Budgets and their pace, closing a month, the next thirteen weeks and money moved between places of ours: the rules, on numbers worked out by hand.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import type { Account, Asset, Batch, Bill, Change, Closing, Held, House, Kind, Kinds, Payment, Person, Row, Table } from '../workspace/src/base/model.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import type { Box } from '../workspace/src/base/box.ts'
import type { World } from '../workspace/src/base/line.ts'
import { writeDown } from '../workspace/src/cash/acts.ts'
import { bookOf, sumsOf } from '../workspace/src/cash/book.ts'
import { toBank } from '../workspace/src/till/drawer.ts'
import { answerBudget, budgetsOf, paceBy, runOf, setBudget, tellBudgets, type Spent } from '../workspace/src/profit/budgets.ts'
import { answerClose, askClose, nextToClose, reopen } from '../workspace/src/profit/closing.ts'
import { closedUntil, openDay } from '../workspace/src/profit/closed.ts'
import { costsOf, sortCost } from '../workspace/src/profit/costs.ts'
import { dropThing } from '../workspace/src/books/owned.ts'
import { wrongBook } from '../workspace/src/profit/gate.ts'
import { alike, move, takeBack, wrongMove } from '../workspace/src/profit/moves.ts'
import { piecesOf } from '../workspace/src/profit/statement.ts'
import { aheadOf } from '../workspace/src/profit/weeks.ts'

const at = (day: string, hour = 12) => new Date(`${day}T${String(hour).padStart(2, '0')}:00`).getTime(), TODAY = '2026-08-12'
const house = { id: 'house', currency: 'USD', lang: 'en', book: { on: '2026-01-01', cash: 100_00, bank: 1000_00 } } as House
const person = (id: string, access: Person['access'] = 'member') => ({ id, name: id, access }) as Person
const paid = (id: string, heap: string, cents: number, day: string, more: Partial<Bill> = {}): Bill => ({ id, way: 'out', number: '', who: 'Alder Yard', heap, lines: [{ id: 'l', words: heap, count: 1, price: cents }], tax: '0', currency: 'USD', sent: day, due: day, paid: day, state: 'paid', by: 'ann', at: at(day), ...more })
/** A small workspace that asks the gate before it keeps anything, as every source does. */
function open(held: Held, me = 'ann'): Box & { me: string; refused: string[]; as: (who: string) => Box } {
  const kept: Held = { house: [house], person: [person('ann', 'owner'), person('bo'), person('cy', 'owner')], ...held }, refused: string[] = []
  const world: World = { all: (of: Kind) => (kept[of] ?? []) as never, one: (of: Kind, id: string | null | undefined) => (kept[of] as { id: string }[] | undefined)?.find((one) => one.id === id) as never }
  const box = { me, refused, ...world,
    put(of: Kind, item: { id: string }) { const was = world.one(of, item.id) as never, stop = wrongBook(world, [{ id: 'c', of, item: item.id, was: was ?? null, now: item, by: box.me, at: 1 } as unknown as Change], TODAY); if (stop) { refused.push(stop); return item } kept[of] = [...(world.all(of) as { id: string }[]).filter((one) => one.id !== item.id), item] as never; return item },
    patch(of: Kind, id: string, part: object) { return box.put(of, { ...(world.one(of, id) as unknown as { id: string }), ...part }) },
    quietly: (run: () => unknown) => run(), as(who: string) { box.me = who; return box as unknown as Box } }
  return box as never
}
const seen = (box: Box) => piecesOf(box), months = (list: string[], day: number, cents: number): Spent[] => list.map((month) => ({ month, day, cents })), THREE = ['2026-05', '2026-06', '2026-07']

describe('the pace of a budget', () => {
  it('is the cost’s own: what goes on the fifth is nothing before it and all of it after', () => { const rent = months(THREE, 5, 1000); expect(paceBy(rent, 4, 31)).toEqual({ share: 0, by: 'months', months: 3 }); expect(paceBy(rent, 5, 31).share).toBe(1) })
  it('is a straight line with fewer than three months, and never less than a fifth', () => { expect(paceBy(months(['2026-07'], 5, 1000), 10, 30)).toEqual({ share: 1 / 3, by: 'days', months: 1 }); expect(runOf(100, 1000, paceBy([], 1, 30))).toMatchObject({ ends: 500, allowed: 200, is: 'fine' }); expect(runOf(250, 1000, paceBy([], 1, 30)).is).toBe('ahead') })
  it('says ahead before it is over, and over once it is; without a budget it only says where it ends', () => { const pace = paceBy([], 10, 30); expect([runOf(300, 1000, pace).is, runOf(400, 1000, pace).is, runOf(1001, 1000, pace).is, runOf(900, undefined, pace)]).toEqual(['fine', 'ahead', 'over', { ends: 2700, is: 'none' }]) })
  it('never rises while nothing is spent', () => { const past = [...months(THREE, 3, 2000), ...months(THREE, 18, 6000)]; let last = Infinity; for (let day = 1; day <= 31; day++) { const { ends } = runOf(3000, 10_000, paceBy(past, day, 31)); expect(ends).toBeLessThanOrEqual(last); last = ends } })
})

describe('budgets', () => {
  const bills = [...THREE.map((month, n) => paid(`t${n}`, 'Travel', 100_00, `${month}-10`)), paid('t9', 'Travel', 150_00, '2026-08-10')]
  it('an owner sets one; whoever else asks waits, and nobody says yes to their own', () => {
    const box = open({ bill: bills }); setBudget(box, '2026-08', 'travel', 200_00); expect(box.one('budget', '2026-08 travel')).toMatchObject({ cents: 200_00 })
    setBudget(box.as('bo'), '2026-08', 'travel', 300_00, 'A fair'); expect(box.one('budget', '2026-08 travel')).toMatchObject({ cents: 200_00, asks: { cents: 300_00, by: 'bo' } }); expect(answerBudget(box, '2026-08 travel', true)).toBe('own')
    expect(answerBudget(box.as('ann'), '2026-08 travel', false)).toBe('why'); answerBudget(box, '2026-08 travel', true); const one = box.one('budget', '2026-08 travel')!; expect([one.cents, one.asks, one.steps.length]).toEqual([300_00, undefined, 2]); expect(box.refused).toEqual([])
  })
  it('the gate refuses what a page would not do: a budget raised by somebody who may only ask', () => { const box = open({}, 'bo'); box.put('budget', { id: '2026-08 rent', month: '2026-08', cost: 'rent', cents: 5, steps: [{ cents: 5, by: 'bo', at: 1, yes: { by: 'bo', at: 1 } }], by: 'bo', at: 1 }); expect(box.refused).toEqual(['owner']) })
  it('an owner is told once, before it is over', () => {
    const box = open({ bill: bills }); setBudget(box, '2026-08', 'travel', 160_00); setBudget(box, '2026-08', 'rent', 1); const [first] = budgetsOf(box, seen(box).pieces, costsOf(box), '2026-08', TODAY)
    expect([first!.cost, first!.run.is, first!.usual]).toEqual(['travel', 'fine', 100_00]); setBudget(box, '2026-08', 'travel', 140_00); expect(tellBudgets(box, seen(box).pieces, TODAY)).toBe(2); expect(tellBudgets(box, seen(box).pieces, TODAY)).toBe(0); expect(box.all('notice')[0]!.words).toBe('Travel has gone over its budget for August')
  })
})

describe('sorting costs', () => {
  it('moving one leaves what was paid before where it stood', () => { const box = open({}); sortCost(box, { id: 'phone', name: 'Phone and internet', under: 'selling', from: '2026-08-01' }); const costs = costsOf(box); expect([costs.of('Phone and internet', '2026-07-31').top, costs.of('Phone and internet', '2026-08-01').top]).toEqual(['running', 'selling']) })
  it('refuses two of one name, a third level and no name', () => { const box = open({}); expect([sortCost(box, { name: 'rent', under: 'road', from: TODAY }), sortCost(box, { id: 'place', name: 'Premises', under: 'road', from: TODAY }), sortCost(box, { name: ' ', from: TODAY })]).toEqual(['twice', 'under', 'name']) })
  it('a new word belongs somewhere from the day it is sorted', () => { const box = open({}); sortCost(box, { name: 'Candles', under: 'place', from: '2026-08-01' }); expect([costsOf(box).of('Candles', '2026-07-01').top, costsOf(box).of('candles', TODAY)]).toEqual(['loose', { id: 'cost-candles', name: 'Candles', top: 'place' }]) })
})

describe('closing a month', () => {
  let box: ReturnType<typeof open>
  beforeEach(() => { box = open({ bill: [paid('a', 'Rent', 50_00, '2026-06-02'), paid('b', 'Rent', 50_00, '2026-07-02')] }) })
  const close = (month = '2026-07') => { askClose(box.as('bo'), seen(box), month, TODAY); return answerClose(box.as('ann'), seen(box), month, true) }
  it('only one that is over, and one asks what another agrees to', () => {
    expect(nextToClose(box, TODAY)).toBe('2026-07'); expect(askClose(box, seen(box), '2026-08', TODAY)).toBe('turn'); askClose(box.as('bo'), seen(box), '2026-07', TODAY); expect(box.one('closing', '2026-07')).toMatchObject({ state: 'asked', sums: { spent: -50_00, profit: -50_00 } })
    expect(answerClose(box, seen(box), '2026-07', true)).toBe('own'); answerClose(box.as('ann'), seen(box), '2026-07', true); expect(closedUntil(box)).toBe('2026-07-31'); expect(nextToClose(box, TODAY)).toBeUndefined(); expect(box.refused).toEqual([])
  })
  it('a yes to figures that changed since is no yes, on the page and at the gate', () => {
    askClose(box.as('bo'), seen(box), '2026-07', TODAY); const was = box.one('closing', '2026-07')!; box.put('bill', paid('c', 'Rent', 1_00, '2026-07-20')); expect(answerClose(box.as('ann'), seen(box), '2026-07', true)).toBe('print')
    box.put('closing', { ...was, state: 'closed', steps: [...was.steps, { to: 'closed', by: 'ann', at: 2, print: was.print }] }); expect(box.refused).toEqual(['print']); expect(closedUntil(box)).toBeUndefined()
  })
  it('the gate refuses a yes to one’s own, written past the page', () => { askClose(box.as('bo'), seen(box), '2026-07', TODAY); const was = box.one('closing', '2026-07')!; box.put('closing', { ...was, state: 'closed', steps: [...was.steps, { to: 'closed', by: 'bo', at: 2, print: was.print }] }); expect(box.refused).toEqual(['own']) })
  it('closed, it takes nothing new, changes nothing and lets nothing go, whatever it is', () => {
    close(); box.put('bill', paid('n', 'Rent', 1, '2026-07-31')); box.patch('bill', 'b', { heap: 'Travel' }); box.patch('bill', 'a', { state: 'void' }); box.put('payment', { id: 'p', dir: 'in', way: 'cash', for: 'part', amount: 5, currency: 'USD', by: 'bo', at: at('2026-07-09') } as Payment)
    box.put('trip', { id: 't', row: 'r', batch: 'b', do: 'out', n: 1, on: '2026-06-01', at: 1, by: 'bo' }); box.put('transfer', { id: 'm', day: '2026-07-01', from: 'cash', to: 'acc', cents: 5, currency: 'USD', by: 'ann', at: 1 }); sortCost(box, { id: 'rent', name: 'Rent', under: 'road', from: '2026-07-01' }); expect(box.refused).toEqual(Array(7).fill('closed'))
    box.patch('bill', 'b', { note: 'Seen' }); box.put('bill', paid('o', 'Rent', 1, '2026-08-01')); sortCost(box, { id: 'rent', name: 'Rent', under: 'road', from: '2026-08-01' }); expect(box.refused).toHaveLength(7)
  })
  it('what comes late goes to the first open day and says where it belongs', () => { close(); expect(openDay(box, '2026-06-10')).toEqual({ day: '2026-08-01', of: '2026-06' }); writeDown(box, { dir: 'out', cents: 5_00, where: 'bank', day: '2026-07-15', heap: 'Rent', words: '' }); expect(box.all('bill').at(-1)).toMatchObject({ paid: '2026-08-01', note: 'Came late, belongs to July 2026' }); expect(box.refused).toEqual([]) })
  it('only an owner opens it again, with why, and it is written down', () => { close(); expect(reopen(box.as('bo'), '2026-07', 'A bill')).toBe('owner'); expect(reopen(box.as('cy'), '2026-07', ' ')).toBe('why'); reopen(box, '2026-07', 'A bill was missing'); expect(box.one('closing', '2026-07')!.steps.at(-1)).toMatchObject({ to: 'open', by: 'cy', why: 'A bill was missing' }); expect(closedUntil(box)).toBeUndefined(); expect(box.refused).toEqual([]) })
})

describe('writing a cost down', () => {
  it('pressed twice in one breath it is written once; the same again later is another', () => { const box = open({}), said = { dir: 'out' as const, cents: 9_00, where: 'cash' as const, day: TODAY, heap: 'Travel', words: 'Taxi' }, now = Date.now(); vi.useFakeTimers({ now }); try { writeDown(box, said); writeDown(box, said); expect(box.all('bill')).toHaveLength(1); vi.setSystemTime(now + 60_000); writeDown(box, said); expect(box.all('bill')).toHaveLength(2) } finally { vi.useRealTimers() } })
})

describe('money between places of ours', () => {
  const account = (id: string) => ({ id, name: id, currency: 'USD', by: 'ann', at: 1 }), accounts = [account('main'), account('savings')]
  it('leaves one place and arrives in the other: never income, never a cost', () => {
    const box = open({ account: accounts }); move(box, { from: 'cash', to: 'main', cents: 40_00, day: '2026-08-03' }, TODAY); move(box, { from: 'main', to: 'savings', cents: 500_00, day: '2026-08-04' }, TODAY); const book = bookOf(box)
    expect(book.now).toEqual({ cash: 60_00, bank: 1040_00 }); expect(sumsOf(book.rows)).toEqual({ in: 0, out: 0 }); expect(seen(box).pieces).toEqual([]); expect(box.refused).toEqual([])
  })
  it('out of the bank into the drawer goes the other way', () => { const box = open({ account: accounts }); move(box, { from: 'main', to: 'cash', cents: 40_00, day: '2026-08-03' }, TODAY); expect(bookOf(box).now).toEqual({ cash: 140_00, bank: 960_00 }); expect(toBank(box).map((one) => one.move.amount)).toEqual([-40_00]) })
  it('the line of the bank is laid beside it and moves nothing again', () => { const box = open({ account: accounts }); const one = move(box, { from: 'cash', to: 'main', cents: 40_00, day: '2026-08-03' }, TODAY) as { id: string }, before = bookOf(box).now; box.put('entry', { id: 'e', account: 'main', statement: 's', n: 0, on: '2026-08-04', cents: 40_00, words: 'CASH IN', by: 'ann', at: 1, did: { by: 'ann', at: 1, acts: [{ do: 'drawer', id: one.id }] } }); expect(bookOf(box).now).toEqual(before) })
  it('one that is there already is asked about, not written twice', () => {
    const drawer = { id: 'd', till: 'Shop', currency: 'USD', by: 'ann', at: at('2026-08-03'), float: 0, moves: [{ id: 'm', dir: 'out' as const, amount: 40_00, why: '', to: 'bank' as const, by: 'ann', at: at('2026-08-03') }] }, box = open({ account: accounts, drawer: [drawer] }), said = { from: 'cash', to: 'main', cents: 40_00, day: '2026-08-04' }
    expect(alike(box, said)).toEqual([{ day: '2026-08-03', from: 'Shop', of: 'drawer' }]); expect(wrongMove(box, said, TODAY)).toBe('twice'); expect(wrongMove(box, said, TODAY, true)).toBeUndefined(); expect([wrongMove(box, { ...said, to: 'cash' }, TODAY), wrongMove(box, { ...said, to: 'x' }, TODAY), wrongMove(box, { ...said, cents: 1.5 }, TODAY), wrongMove(box, { ...said, day: '2026-09-01' }, TODAY)]).toEqual(['same', 'place', 'amount', 'day'])
  })
  it('a wrong one is taken back once by another, and both stay', () => { const box = open({ account: accounts }), one = move(box, { from: 'cash', to: 'main', cents: 40_00, day: '2026-08-03' }, TODAY) as { id: string }; takeBack(box, one.id, 'Counted wrong', TODAY); expect(takeBack(box, one.id, 'Again', TODAY)).toBe('turned'); expect(bookOf(box).now).toEqual({ cash: 100_00, bank: 1000_00 }); expect(box.all('transfer')).toHaveLength(2); expect(toBank(box)).toEqual([]) })
})

describe('the next thirteen weeks', () => {
  const owes = (id: string, who: string, cents: number, sent: string, due: string): Bill => ({ id, way: 'in', number: id.toUpperCase(), who, lines: [{ id: 'l', words: 'Chairs', count: 1, price: cents }], tax: '0', currency: 'USD', sent, due, state: 'sent', by: 'ann', at: at(sent) })
  const pays = (id: string, on: string, cents: number, day: string): Payment => ({ id, dir: 'in', way: 'transfer', for: 'rest', amount: cents, currency: 'USD', bill: on, by: 'ann', at: at(day) }), ahead = (held: Held) => { const box = open(held); return aheadOf(box, seen(box), TODAY)! }
  it('money comes when they usually pay, else on the day of the paper; what is late counts for this week', () => {
    const old = [1, 2, 3].map((n) => owes(`o${n}`, 'Birch', 10_00, `2026-0${n + 3}-01`, `2026-0${n + 3}-10`)), held = { bill: [...old, owes('x', 'Birch', 70_00, '2026-08-10', '2026-08-20'), owes('y', 'Cedar', 5_00, '2026-06-01', '2026-06-10')], payment: old.map((one, n) => pays(`p${n}`, one.id, 10_00, `2026-0${n + 4}-21`)) }, { weeks, takes } = ahead(held)
    expect(weeks).toHaveLength(13); expect(weeks[0]).toMatchObject({ from: TODAY, until: '2026-08-18', in: 5_00 }); expect(weeks[2]!.rows).toMatchObject([{ id: 'x', day: '2026-08-30', by: 'usual', cents: 70_00 }]); expect(takes).toMatchObject({ habits: 1, house: 20, late: 1 })
  })
  it('a promised day counts before what is usual', () => { const { weeks } = ahead({ bill: [owes('x', 'Birch', 70_00, '2026-08-01', '2026-08-15')], call: [{ id: 'c', to: '~birch', name: 'Birch', why: '', how: 'spoke', by: 'ann', at: at('2026-08-11'), again: '2026-09-10', word: true, owed: { went: 'promised', promised: 70_00, currency: 'USD' } }] }); const found = weeks.flatMap((one) => one.rows); expect(found.map((one) => [one.day, one.by])).toEqual([['2026-09-10', 'promise']]) })
  it('what goes out every month goes on, once a month, and the week it gets tight is said', () => {
    const { weeks, tight, short, takes } = ahead({ bill: [...THREE.map((month, n) => paid(`r${n}`, 'Rent', 250_00, `${month}-02`)), paid('r9', 'Rent', 250_00, '2026-08-02'), { ...paid('s', 'Repairs', 60_00, '2026-08-20'), state: 'sent', paid: undefined }] }), out = weeks.flatMap((one) => one.rows)
    expect(out.map((one) => [one.day, one.cents, one.is])).toEqual([['2026-08-20', -60_00, 'bill'], ['2026-09-02', -250_00, 'usual'], ['2026-10-02', -250_00, 'usual'], ['2026-11-02', -250_00, 'usual']]); expect([takes.costs, short, weeks[tight]!.rows[0]!.day]).toEqual([1, true, '2026-09-02'])
  })
  it('keeps planned wages when wages were paid in only two of the last three completed months plus the current month', () => {
    const res = ahead({
      bill: [paid('w1', 'Wages', 100_00, '2026-06-05'), paid('w2', 'Wages', 100_00, '2026-07-05'), paid('w3', 'Wages', 100_00, '2026-08-05')],
      wage: [{ id: 'bo', cents: 20_00, by: 'ann', at: 1 }],
      duty: [{ id: 'd1', who: 'bo', post: 'p1', start: at('2026-08-10', 9), end: at('2026-08-10', 17), by: 'ann', at: 1 }],
    })
    expect(res.takes.wages).toBe('plan')
    expect(res.weeks.flatMap((one) => one.rows).filter((one) => one.is === 'wages').length).toBeGreaterThan(0)
  })
})

describe('closed-month enforcement on the server', () => {
  const dirs: string[] = [], servers: Served[] = []
  afterEach(async () => { for (const os of servers.splice(0)) await os.close().catch(() => {}); for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }) })
  it('refuses closed-month mutations on make, batch, account, house, and asset delete via POST /api/changes while allowing open-month and non-financial edits', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'os-closed-srv-')); dirs.push(dir)
    const closing: Closing = { id: '2026-07', state: 'closed', print: '0-0', sums: { net: 0, gross: 0, spent: 0, profit: 0 }, steps: [{ to: 'asked', by: 'bo', at: 1, print: '0-0' }, { to: 'closed', by: 'ann', at: 2, print: '0-0' }], by: 'bo', at: 1 }
    const table: Table = { id: 'goods', name: 'Goods', one: 'item', icon: 'Table2', order: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'left', name: 'Left', type: 'number' }], stock: { field: 'left', moves: [] }, by: 'ann', at: 1 }
    const row: Row = { id: 'r1', table: 'goods', order: 1, values: { name: 'Candle', left: 5 }, by: 'ann', at: 1, made: 1 }
    const doneMake: Kinds['make'] = { id: 'mk1', number: 'M0001', row: 'r1', n: 5, done: 5, state: 'done', parts: [], labour: 20_00, cost: 50_00, steps: [{ to: 'done', by: 'ann', at: at('2026-07-15') }], by: 'ann', at: at('2026-07-15') }
    const openMake: Kinds['make'] = { id: 'mk2', number: 'M0002', row: 'r1', n: 2, done: 2, state: 'done', parts: [], labour: 10_00, cost: 20_00, steps: [{ to: 'done', by: 'ann', at: at('2026-08-05') }], by: 'ann', at: at('2026-08-05') }
    const oldBatch: Batch = { id: 'b1', row: 'r1', code: 'L1', came: '2026-07-10', cents: 10_00, by: 'ann', at: at('2026-07-10') }
    const acc: Account = { id: 'acc1', name: 'Main', currency: 'USD', opens: { on: '2026-07-01', cents: 1000_00 }, by: 'ann', at: 1 }
    const oldAsset: Asset = { id: 'as1', name: 'Oven', day: '2026-07-10', cents: 500_00, months: 36, by: 'ann', at: at('2026-07-10') }
    const openAsset: Asset = { id: 'as2', name: 'Mixer', day: '2026-08-05', cents: 200_00, months: 36, by: 'ann', at: at('2026-08-05') }
    const first = (): Held => {
      const held = bare({ name: 'Shop', currency: 'USD', zone: 'UTC' }, { id: 'ann', name: 'Ann' })
      return { ...held, house: [{ ...held.house![0]!, book: { on: '2026-01-01', cash: 100_00, bank: 1000_00 } }], person: [...held.person!, person('bo')], table: [table], row: [row], closing: [closing], make: [doneMake, openMake], batch: [oldBatch], account: [acc], asset: [oldAsset, openAsset] }
    }
    const os = await serve({ keep: sqliteKeep(dir), first }); servers.push(os)
    const link = (await os.link('ann')).split('/').at(-1)
    const door = await os.fetch(new Request('http://team.test/api/door', { method: 'POST', headers: { origin: 'http://team.test', 'content-type': 'application/json' }, body: JSON.stringify({ link }) }), '10.0.0.1')
    const cookie = door.headers.get('set-cookie')!.split(';')[0]!
    const post = (changes: Change[]) => os.fetch(new Request('http://team.test/api/changes', { method: 'POST', headers: { origin: 'http://team.test', cookie, 'content-type': 'application/json' }, body: JSON.stringify({ changes }) }), '10.0.0.1')
    const ch = (id: string, of: Kind, item: string, was: unknown, now: unknown): Change => ({ id, of, item, was: was as never, now: now as never, by: 'ann', at: at(TODAY) })

    // 1. make in closed month: cancel or delete refused; open-month make cancel allowed.
    expect((await post([ch('c1', 'make', 'mk1', doneMake, { ...doneMake, state: 'off', steps: [...doneMake.steps, { to: 'off', by: 'ann', at: at(TODAY) }] })])).status).toBe(403)
    expect((await post([ch('c2', 'make', 'mk1', doneMake, null)])).status).toBe(403)
    expect((await post([ch('c3', 'make', 'mk2', openMake, { ...openMake, state: 'off', steps: [...openMake.steps, { to: 'off', by: 'ann', at: at(TODAY) }] })])).status).toBe(200)

    // 2. batch in closed month: editing came or adding backdated batch refused; open-month batch allowed.
    expect((await post([ch('c4', 'batch', 'b1', oldBatch, { ...oldBatch, came: '2026-07-20' })])).status).toBe(403)
    expect((await post([ch('c5', 'batch', 'b-back', null, { id: 'b-back', row: 'r1', code: 'L2', came: '2026-07-25', cents: 999, by: 'ann', at: at('2026-07-25') })])).status).toBe(403)
    expect((await post([ch('c6', 'batch', 'b-open', null, { id: 'b-open', row: 'r1', code: 'L3', came: '2026-08-05', cents: 999, by: 'ann', at: at('2026-08-05') })])).status).toBe(200)

    // 3. account opening balance in closed month refused; renaming account allowed.
    expect((await post([ch('c7', 'account', 'acc1', acc, { ...acc, opens: { on: '2026-07-01', cents: 2000_00 } })])).status).toBe(403)
    expect((await post([ch('c8', 'account', 'acc1', acc, { ...acc, name: 'Operating' })])).status).toBe(200)

    // 4. house opening book & currency in closed month refused; changing house name allowed.
    const hNow = os.box.one('house', 'house')!
    expect((await post([ch('c9', 'house', 'house', hNow, { ...hNow, book: { on: '2026-01-01', cash: 999_00, bank: 1000_00 } })])).status).toBe(403)
    expect((await post([ch('c10', 'house', 'house', hNow, { ...hNow, currency: 'EUR' })])).status).toBe(403)
    expect((await post([ch('c11', 'house', 'house', hNow, { ...hNow, name: 'Shop Renamed' })])).status).toBe(200)

    // 5. asset delete in closed month refused; open-month asset delete allowed (both server and owned helper).
    expect(dropThing(os.box, 'as1')).toBe('closed')
    expect(os.box.one('asset', 'as1')).toBeDefined()
    expect((await post([ch('c12', 'asset', 'as1', oldAsset, null)])).status).toBe(403)
    expect((await post([ch('c13', 'asset', 'as2', openAsset, null)])).status).toBe(200)
    expect(os.box.one('asset', 'as2')).toBeUndefined()
  })
})
