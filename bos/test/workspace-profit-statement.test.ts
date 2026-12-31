// Profit and loss on numbers worked out by hand, each line with its rows; where a cost belongs on its day; and the made-up shop's year: profit, drawers, bank, debts and shelves agree to the cent.
import { beforeAll, describe, expect, it } from 'vitest'
import type { Bill, Cost, Drawer, Held, House, Kind, Order } from '../workspace/src/base/model.ts'
import type { World } from '../workspace/src/base/line.ts'
import { costsOf, wordsOf } from '../workspace/src/profit/costs.ts'
import { bridgeOf, piecesOf, rowsOf, statementOf, totalsOf, type Pieces } from '../workspace/src/profit/statement.ts'
import { asMuchOf, monthsIn, periodOf, step, yearBefore } from '../workspace/src/profit/period.ts'
import { earnedOf } from '../workspace/src/profit/earned.ts'
import { bookOf } from '../workspace/src/cash/book.ts'

const at = (day: string, hour = 12) => new Date(`${day}T${String(hour).padStart(2, '0')}:00`).getTime()
const world = (held: Held): World => ({ all: (of: Kind) => (held[of] ?? []) as never, one: (of: Kind, id: string | null | undefined) => (held[of] as { id: string }[] | undefined)?.find((one) => one.id === id) as never })
const house = { id: 'house', currency: 'USD', lang: 'en' } as House
const paid = (id: string, heap: string | undefined, cents: number, day: string, more: Partial<Bill> = {}): Bill => ({ id, way: 'out', number: '', who: 'Alder Yard', ...(heap ? { heap } : {}), lines: [{ id: 'l', words: 'July', count: 1, price: cents }], tax: '0', currency: 'USD', sent: day, due: day, paid: day, state: 'paid', by: 'ann', at: at(day), ...more })
const work = (id: string, price: number, day: string, more: Partial<Order> = {}): Order => ({ id, number: id.toUpperCase(), who: 'Alder', lines: [{ id: 'l1', words: 'Work', count: 1, price, tax: '10' }], currency: 'USD', state: 'over', steps: [{ id: 's', to: 'over', by: 'ann', at: at(day) }], by: 'ann', at: at(day), ...more })
const see = (held: Held) => piecesOf(world({ house: [house], ...held })), of = (id: string) => periodOf(id)!
const state = (held: Held, month = '2026-07') => { const one = of(month), before = step(one, -1), today = '2026-12-31'; return statementOf(see(held).pieces, one, asMuchOf(before, one, today), asMuchOf(yearBefore(one), one, today)) }

describe('profit and loss', () => {
  const held: Held = { order: [work('a', 100_00, '2026-07-02'), work('b', 40_00, '2026-06-20'), work('c', 30_00, '2025-07-09')], bill: [paid('r', 'Rent', 25_00, '2026-07-01'), paid('p', 'Power and water', 5_00, '2026-07-03'), paid('t', 'Travel', 4_00, '2026-07-04'), paid('q', 'Rent', 20_00, '2026-06-01'), paid('o', 'Taken out by the owner', 50_00, '2026-07-05'), paid('i', 'Interest', 2_00, '2026-07-06', { way: 'in' })] }
  it('sales without tax, less what was paid, and what is no cost is left out', () => { const all = state(held); expect(all.now).toEqual({ net: 100_00, gross: 100_00, spent: -34_00, profit: 68_00 }); expect([all.was.profit, all.ago.profit]).toEqual([20_00, 30_00]) })
  it('the large ones hold the small ones, and each adds up', () => {
    const { spend } = state(held); expect(spend.map((one) => [one.cost, one.cents, one.was, one.has.map((each) => [each.cost, each.cents])])).toEqual([['place', -30_00, -20_00, [['rent', -25_00], ['power', -5_00]]], ['road', -4_00, 0, [['travel', -4_00]]]])
    for (const one of spend) expect(one.has.reduce((n, each) => n + each.cents, 0)).toBe(one.cents)
  })
  it('a line opens to the very rows that add up to it', () => { const { pieces } = see(held), all = state(held); for (const one of [...Object.values(all.lines), ...all.spend, ...all.spend.flatMap((each) => each.has)]) expect(rowsOf(pieces, of('2026-07'), one.id).reduce((n, each) => n + each.cents, 0), one.id).toBe(one.cents) })
  it('one that is taken back is a new row on its own day, and the first stays', () => { const back = { ...held, bill: [...held.bill!, paid('u', 'Rent', 25_00, '2026-08-02', { way: 'in', turns: 'r' })] }; expect(state(back).now.profit).toBe(68_00); expect(state(back, '2026-08').spend.filter((one) => one.cents).map((one) => [one.cost, one.cents])).toEqual([['place', 25_00]]) })
  it('what pays for goods is no cost on the day it is paid, and the rest of that paper is', () => {
    const all = see({ bill: [paid('m', undefined, 0, '2026-07-08', { lines: [{ id: 'a', words: 'PO-1', count: 1, price: 70_00, buy: 'b1' }, { id: 'b', words: 'A van', count: 1, price: 9_00 }] })] })
    expect(all.pieces.map((one) => [one.part, one.top, one.cents])).toEqual([['spend', 'loose', -9_00]]); expect(all.asides.map((one) => [one.as, one.cents])).toEqual([['bought', -70_00]])
  })
  it('a discounted bill with goods never creates a positive thing aside', () => {
    const all = see({
      bill: [paid('m', undefined, 0, '2026-07-08', { lines: [{ id: 'a', words: 'PO-1', count: 1, price: 20_00, buy: 'b1' }], off: { percent: '25' } })],
      asset: [{ id: 'a1', name: 'Shelf', day: '2026-07-08', cents: 5_00, months: 12, bill: 'm', by: 'ann', at: at('2026-07-08') }],
    })
    expect(all.asides.filter((one) => one.as === 'thing')).toEqual([])
    expect(all.asides.filter((one) => one.as === 'bought').map((one) => one.cents)).toEqual([-15_00])
  })
  it('a drawer that was short, and small money out of it; what was brought to the bank is neither', () => {
    const drawer: Drawer = { id: 'd', till: 'Shop', currency: 'USD', by: 'ann', at: at('2026-07-02', 9), float: 100_00, moves: [{ id: 'm', dir: 'out', amount: 40_00, why: 'To the bank', to: 'bank', by: 'ann', at: at('2026-07-02', 18) }, { id: 'n', dir: 'out', amount: 5_00, why: 'Milk', by: 'ann', at: at('2026-07-02', 19) }], closed: { by: 'ann', at: at('2026-07-02', 20), count: 54_00, expected: 55_00 } }
    expect(see({ drawer: [drawer] }).pieces.map((one) => [one.part, one.cost, one.cents])).toEqual([['spend', '~Milk', -5_00], ['till', undefined, -1_00]])
  })
})

describe('where a cost belongs', () => {
  const by = { by: 'ann', at: 1 }, places = (cost: Cost[]) => costsOf(world({ house: [house], cost }))
  it('a word in either language is the same cost, and one nobody sorted says so', () => { const all = places([]); expect([all.of('Rent', '2026-01-01').top, all.of('tiền thuê', '2026-01-01').id, all.of('Loan', '2026-01-01').aside, all.of('Vay', '2026-01-01').aside]).toEqual(['place', 'rent', true, true]); expect(all.of('Candles', '2026-01-01')).toEqual({ id: '~Candles', name: 'Candles', top: 'loose' }); expect(wordsOf(all, '2026-01-01')).toContain('Rent') })
  it('moved to another, it stands there from that day on; before it, where it stood', () => { const all = places([{ ...by, id: 'phone', name: 'Phones', was: ['Phone and internet'], steps: [{ from: '0000-01-01', under: 'running' }, { from: '2026-07-01', under: 'selling' }] }]); expect([all.of('Phone and internet', '2026-06-30').top, all.of('Phone and internet', '2026-07-01').top, all.of('Phones', '2026-07-01').name]).toEqual(['running', 'selling', 'Phones']) })
  it('one the house made was not sorted before its first day', () => { const all = places([{ ...by, id: 'cost-candles', name: 'Candles', steps: [{ from: '2026-07-01', under: 'place' }] }]); expect([all.of('Candles', '2026-06-30').top, all.of('candles', '2026-07-01').top]).toEqual(['loose', 'place']); expect(all.tree('2026-07-01').find((one) => one.id === 'place')!.has.at(-1)).toEqual({ id: 'cost-candles', name: 'Candles', own: true }) })
})

describe('the year of the made-up shop', () => {
  let all: World, seen: Pieces
  beforeAll(async () => { const { shop } = await import('../workspace/src/sample/shop/open.ts'), start = await shop({ now: at('2026-12-24', 15) }); all = world(((start as { held?: Held }).held ?? start) as Held); seen = piecesOf(all, earnedOf(all), bookOf(all), costsOf(all), '2026-12-24') }, 60_000)
  it('profit, drawers, bank, what is owed and what lies on the shelves agree to the cent', () => {
    const bridge = bridgeOf(all, seen, '2026-12-24')!; expect(bridge.off).toBe(0)
    // What a freight bill leaves over when it is shared among pieces has a line of its own: less than a cent for each purchase, however much the shop buys.
    expect(Math.abs(bridge.shared)).toBeLessThan(all.all('buy').filter((one) => one.state === 'in').length); expect(bridge.stock).toBe(seen.earned.stock - seen.earned.first)
  })
  it('the months add up to the year, line by line', () => {
    const year = of('2026'), whole = statementOf(seen.pieces, year, step(year, -1), yearBefore(year)), months = monthsIn(year).map((one) => statementOf(seen.pieces, one, step(one, -1), yearBefore(one)))
    for (const key of ['net', 'gross', 'spent', 'profit'] as const) expect(months.reduce((n, one) => n + one.now[key], 0), key).toBe(whole.now[key])
    expect(whole.spend.length).toBeGreaterThan(1); expect(totalsOf(seen.pieces).profit).toBeGreaterThanOrEqual(whole.now.profit - 1_000_00)
  })
})
