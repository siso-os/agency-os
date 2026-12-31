// Who owes, how much and how late. The rules were checked against the books of a business that has worked by them; each stands here as one case.
import type { Box } from '../workspace/src/base/box.ts'
import { debtsNow } from '../workspace/src/hands/owed.ts'
import { describe, expect, it } from 'vitest'
import type { Bill, Call, Held, Kind, Order, Payment, Row, Transit } from '../workspace/src/base/model.ts'
import type { World } from '../workspace/src/base/line.ts'
import { byAge, cameThisWeek, debtors, spread, toCall } from '../workspace/src/debts/owed.ts'
import { onTheWay } from '../workspace/src/debts/way.ts'

const TODAY = '2026-06-16', at = (day: string, hour = 12) => new Date(`${day}T${String(hour).padStart(2, '0')}:00`).getTime()
const world = (held: Held): Pick<World, 'all' | 'one'> => ({ all: (of: Kind) => (held[of] ?? []) as never, one: (of: Kind, id: string | null | undefined) => (held[of] as { id: string }[] | undefined)?.find((one) => one.id === id) as never })
const bill = (id: string, cents: number, due: string, more: Partial<Bill> = {}): Bill => ({ id, way: 'in', number: id.toUpperCase(), who: 'Alder Lodge', row: 'alder', lines: [{ id: 'l', words: 'Chairs', count: 1, price: cents }], tax: '0', currency: 'VND', sent: '2026-05-01', due, state: 'sent', by: 'ann', at: at('2026-05-01'), ...more })
const paid = (id: string, on: { bill?: string; order?: string }, amount: number, day: string, more: Partial<Payment> = {}): Payment => ({ id, dir: 'in', way: 'transfer', for: 'part', amount, currency: 'VND', by: 'ann', at: at(day), ...on, ...more })
const call = (day: string, more: Partial<Call> = {}): Call => ({ id: `c-${day}-${more.again ?? ''}`, to: 'alder', name: 'Alder Lodge', why: 'late', how: 'spoke', by: 'ann', at: at(day, 9), ...more })
const order = (id: string, cents: number, more: Partial<Order> = {}): Order => ({ id, number: id.toUpperCase(), who: 'Alder Lodge', row: 'alder', lines: [{ id: 'l', words: 'Chairs', count: 2, price: cents / 2, tax: '0' }], currency: 'VND', state: 'over', steps: [{ id: 's', to: 'over', by: 'ann', at: at('2026-06-01') }], by: 'ann', at: at('2026-05-30'), ...more })
const table = { id: 'customers', name: 'Customers', one: 'Customer', icon: 'Users', order: 1, by: 'ann', at: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'phone', name: 'Phone', type: 'phone' }, { id: 'days', name: 'Days to pay', type: 'number' }, { id: 'limit', name: 'Credit limit', type: 'number' }], views: [] } as unknown as NonNullable<Held['table']>[number]
const row = (id: string, name: string, values: Row['values'] = {}): Row => ({ id, table: 'customers', order: 1, by: 'ann', at: 1, made: 1, values: { name, ...values } })
const see = (held: Held, today = TODAY) => debtors(world({ table: [table], row: [row('alder', 'Alder Lodge', { days: 14 })], ...held }), today)

describe('what somebody owes', () => {
  it('an old debt stays when something is paid of it: 1,493,500 less 100,000 is 1,393,500', () => {
    const old = bill('old', 1_493_500, '2026-03-01'), [one] = see({ bill: [old], payment: [paid('p', { bill: 'old' }, 100_000, TODAY)] })
    expect(one).toMatchObject({ owes: 1_393_500, over: 1_393_500, late: 107 })
  })
  it('a payment for one invoice leaves the others as they were', () => {
    const [one] = see({ bill: [bill('a', 500, '2026-06-01'), bill('b', 300, '2026-07-01')], payment: [paid('p', { bill: 'b' }, 100, TODAY)] })
    expect(one!.pieces.map((each) => [each.number, each.owes, each.late])).toEqual([['A', 500, 15], ['B', 200, 0]]); expect(one).toMatchObject({ owes: 700, over: 500 })
  })
  it('a cancelled invoice, a draft and a payment that was taken back do not count', () => {
    const back = paid('q', { bill: 'a' }, 400, TODAY, { dir: 'back', turns: 'p', why: 'not theirs' })
    expect(see({ bill: [bill('a', 500, TODAY), bill('b', 900, TODAY, { state: 'void' }), bill('c', 900, TODAY, { state: 'draft' })], payment: [paid('p', { bill: 'a' }, 400, TODAY), back] })[0]).toMatchObject({ owes: 500, over: 0, late: 0 })
  })
  it('due today is not late; the day after is one day late', () => {
    expect(see({ bill: [bill('a', 500, TODAY)] })[0]).toMatchObject({ late: 0, over: 0 }); expect(see({ bill: [bill('a', 500, TODAY)] }, '2026-06-17')[0]).toMatchObject({ late: 1, over: 500 })
  })
  it('handed over without an invoice is owed too, and late after their own days to pay', () => expect(see({ order: [order('o', 800)] })[0]).toMatchObject({ owes: 800, late: 1, pieces: [{ of: 'order', due: '2026-06-15' }] }))
  it('an order and its invoice are one debt', () => expect(see({ order: [order('o', 800)], bill: [bill('a', 800, '2026-07-01', { order: 'o' })], payment: [paid('p', { order: 'o' }, 300, TODAY)] })[0]).toMatchObject({ owes: 500, pieces: [{ of: 'bill', number: 'A' }] }))
  it('what is only ordered is not owed', () => expect(see({ order: [order('o', 800, { state: 'confirmed', steps: [] })] })).toEqual([]))
  it('what came back lowers its own paper first, then the newest of the others, and never under nothing', () => {
    const back = order('o', 800, { back: [{ id: 'b', by: 'ann', at: at(TODAY), lines: [{ line: 'l', count: 2 }] }] }), others = [bill('a', 500, '2026-05-10'), bill('b', 500, '2026-06-30', { sent: '2026-06-10' })]
    expect(see({ order: [back], bill: others, payment: [paid('p', { order: 'o' }, 600, '2026-06-02')] })[0]!.pieces.map((one) => [one.number, one.owes])).toEqual([['A', 400]])
    expect(see({ order: [back], bill: others, payment: [paid('p', { order: 'o' }, 800, '2026-06-02'), paid('p2', { order: 'o' }, 800, '2026-06-02')] })).toEqual([])
  })
  it('an invoice that was paid too much lowers the oldest of the others', () => expect(see({ bill: [bill('a', 500, '2026-05-10'), bill('b', 500, '2026-06-30', { sent: '2026-06-10' }), bill('c', 100, '2026-05-01', { state: 'paid', paid: '2026-05-01' })], payment: [paid('p', { bill: 'c' }, 250, '2026-05-01')] })[0]!.pieces.map((one) => [one.number, one.owes])).toEqual([['A', 350], ['B', 500]]))
  it('two without a row and without a name do not share', () => expect(see({ bill: [bill('a', 500, TODAY, { row: undefined, who: '' }), bill('c', 100, TODAY, { row: undefined, who: '', state: 'paid', paid: TODAY })], payment: [paid('p', { bill: 'c' }, 250, TODAY)] })[0]!.owes).toBe(500))
  it('two kinds of money are two lines', () => expect(see({ bill: [bill('a', 500, TODAY), bill('b', 70, TODAY, { currency: 'USD' })] }).map((one) => [one.currency, one.owes])).toEqual([['VND', 500], ['USD', 70]]))
  it('over the limit that stands on their row', () => expect(debtors(world({ table: [table], row: [row('alder', 'Alder Lodge', { limit: 400 })], bill: [bill('a', 500, TODAY)] }), TODAY)[0]).toMatchObject({ limit: 400 }))
})
describe('what is on its way', () => {
  const set = (more: Partial<Transit> = {}): Transit => ({ id: 't', how: 'transfer', cents: 300, currency: 'VND', bill: 'a', on: '2026-06-10', by: 'ann', at: at('2026-06-10'), ...more })
  it('is not owed, and has been awaited since it set out', () => {
    const held = { bill: [bill('a', 500, '2026-06-01')], transit: [set()] }
    expect(see(held)[0]).toMatchObject({ owes: 200, coming: 300 }); expect(onTheWay(world(held), TODAY)).toMatchObject([{ left: 300, days: 6, late: true, who: 'Alder Lodge', number: 'A' }])
  })
  it('ends by itself with the payment, a part of it with a part', () => {
    const held = (amount: number) => ({ bill: [bill('a', 500, '2026-06-01')], transit: [set()], payment: [paid('p', { bill: 'a' }, amount, '2026-06-12')] })
    expect(onTheWay(world(held(100)), TODAY)[0]!.left).toBe(200); expect(onTheWay(world(held(300)), TODAY)).toEqual([]); expect(see(held(300))[0]!.owes).toBe(200)
  })
  it('one payment does not end two, and what came before it set out ends none', () => {
    const both = [set(), set({ id: 'u', cents: 100, at: at('2026-06-10', 13) })]
    expect(onTheWay(world({ bill: [bill('a', 500, '2026-06-01')], transit: both, payment: [paid('p', { bill: 'a' }, 300, '2026-06-12')] }), TODAY).map((one) => one.left)).toEqual([100])
    expect(onTheWay(world({ bill: [bill('a', 500, '2026-06-01')], transit: [set()], payment: [paid('p', { bill: 'a' }, 100, '2026-06-02')] }), TODAY)[0]!.left).toBe(300)
  })
  it('that will not come after all is owed again; and never more is awaited than is missing', () => {
    expect(see({ bill: [bill('a', 500, '2026-06-01')], transit: [set({ off: { by: 'ann', at: at(TODAY), why: 'bounced' } })] })[0]).toMatchObject({ owes: 500, coming: 0 })
    expect(onTheWay(world({ bill: [bill('a', 500, '2026-06-01')], transit: [set({ cents: 900 })] }), TODAY)[0]!.left).toBe(500)
  })
})
describe('what they promised, and whom to call', () => {
  const owed = { bill: [bill('a', 500, '2026-06-01')] }, promise = (day: string, again: string, promised?: number) => call(day, { word: true, again, owed: { went: 'promised', currency: 'VND', ...(promised ? { promised } : {}) } })
  it.each([['2026-06-17', 'waits', false], [TODAY, 'today', true], ['2026-06-15', 'grace', false], ['2026-06-14', 'grace', false], ['2026-06-13', 'missed', true]] as const)('promised for %s: %s', (day, is, calls) => { const [one] = see({ ...owed, call: [promise('2026-06-12', day, 500)] }); expect(one!.word).toMatchObject({ is, cents: 500 }); expect(toCall(one!, TODAY)).toBe(calls) })
  it('kept by what came since, not by what came before', () => {
    expect(see({ ...owed, call: [promise('2026-06-12', '2026-06-13', 200)], payment: [paid('p', { bill: 'a' }, 200, '2026-06-14')] })[0]!.word).toBeUndefined()
    expect(see({ ...owed, call: [promise('2026-06-12', '2026-06-13', 200)], payment: [paid('p', { bill: 'a' }, 200, '2026-06-02')] })[0]!.word).toMatchObject({ is: 'missed' })
  })
  it('money for a paper they did not have by then does not keep it', () => expect(see({ bill: [bill('a', 500, '2026-06-01'), bill('b', 300, '2026-07-01', { sent: '2026-06-13' })], call: [promise('2026-06-12', '2026-06-13', 200)], payment: [paid('p', { bill: 'b' }, 200, '2026-06-14')] })[0]!.word).toMatchObject({ is: 'missed' }))
  it('of two promises the newer one counts', () => expect(see({ ...owed, call: [promise('2026-06-12', '2026-06-13', 200), { ...promise('2026-06-12', '2026-06-20', 100), at: at('2026-06-12', 10) }] })[0]!.word).toMatchObject({ is: 'waits', cents: 100 }))
  it('each promise says how it came out: kept in time, kept too late is broken, one that was changed is neither', () => {
    const calls = [{ ...promise('2026-06-01', '2026-06-03', 100), id: 'c1' }, { ...promise('2026-06-06', '2026-06-08', 100), id: 'c2' }, { ...promise('2026-06-12', '2026-06-20', 50), id: 'c3' }, { ...promise('2026-06-13', '2026-06-21', 50), id: 'c4' }]
    const [one] = see({ ...owed, call: calls, payment: [paid('p', { bill: 'a' }, 100, '2026-06-05'), paid('q', { bill: 'a' }, 100, '2026-06-11')] })
    expect([...one!.kept]).toEqual([['c1', 'kept'], ['c2', 'missed'], ['c4', 'waits']])
  })
  it('the assistant reads who owes and what they promised, the broken ones first', () => {
    const said = debtsNow(world({ row: [row('alder', 'Alder Lodge'), row('birch', 'Birch Inn')], bill: [bill('a', 500, '2026-06-01'), bill('b', 9000, '2026-06-01', { row: 'birch' })], call: [promise('2026-06-05', '2026-06-07', 200)] }) as unknown as Box, at(TODAY)).split('\n')
    expect(said[0]).toMatch(/^Alder Lodge: owes 500 VND, .* late, .*broke the promise of 200 VND by 2026-06-07, promises kept 0, broken 1 \(row\/alder\)$/); expect(said[1]).toMatch(/owes 9000 VND.*row\/birch/)
  })
  it('nobody is called twice on a day', () => { const [one] = see({ ...owed, call: [call(TODAY, { how: 'missed' })] }); expect(toCall(one!, TODAY)).toBe(false); expect(toCall(one!, '2026-06-17')).toBe(true) })
  it('the most that is late first, whoever named a later day last', () => {
    const rows = [row('alder', 'Alder Lodge'), row('birch', 'Birch Inn'), row('cedar', 'Cedar Homes')]
    expect(see({ row: rows, bill: [bill('a', 900, '2026-06-01'), bill('b', 100, '2026-05-01', { row: 'birch' }), bill('c', 400, '2026-06-10', { row: 'cedar' })], call: [promise('2026-06-12', '2026-06-20', 900)] }).map((one) => one.name)).toEqual(['Cedar Homes', 'Birch Inn', 'Alder Lodge'])
  })
})
it('by age, by colour, what came this week, and what one amount settles', () => {
  const held = { bill: [bill('a', 500, '2026-06-01'), bill('b', 300, '2026-02-01', { sent: '2026-01-15' }), bill('c', 200, '2026-07-01', { sent: '2026-06-02' })], payment: [paid('p', { bill: 'a' }, 100, '2026-06-15'), paid('q', { bill: 'a' }, 50, '2026-06-14')] }, [one] = see(held)
  expect(byAge(one!.pieces)).toEqual({ soon: 200, d30: 350, d60: 0, d90: 0, older: 300 })
  expect(cameThisWeek(world(held), 'VND', TODAY)).toBe(100)
  expect(spread(one!.pieces, 400).map((each) => [each.on.number, each.amount])).toEqual([['B', 300], ['A', 100]])
})
