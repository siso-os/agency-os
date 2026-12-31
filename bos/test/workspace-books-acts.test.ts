// What is done to the books: the night that writes them, the gate that lets nobody else, and putting down what we own.
import { describe, expect, it } from 'vitest'
import type { Box } from '../workspace/src/base/box.ts'
import type { Bill, Change, Closing, Held, House, Journal, Kind, Person } from '../workspace/src/base/model.ts'
import { setPlan } from '../workspace/src/books/plan.ts'
import { writeBooks } from '../workspace/src/books/nightly.ts'
import { billsFor, letGo, setThing } from '../workspace/src/books/owned.ts'
import { namedIn } from '../workspace/src/books/named.ts'
import { asSeen, sees } from '../workspace/src/server/sight.ts'
import { wrongBook } from '../workspace/src/profit/gate.ts'
import { watched } from '../workspace/src/people/watched.ts'
import type { World } from '../workspace/src/base/line.ts'

const at = (day: string) => new Date(`${day}T12:00`).getTime(), NOW = at('2026-08-12')
const house = { id: 'house', currency: 'USD', lang: 'en', book: { on: '2026-06-30', cash: 100_00, bank: 1000_00 }, ledger: { on: true } } as unknown as House
const paid = (id: string, heap: string, cents: number, day: string, more: Partial<Bill> = {}): Bill => ({ id, way: 'out', number: id, who: 'Alder Yard', heap, lines: [{ id: 'l', words: heap, count: 1, price: cents }], tax: '0', currency: 'USD', sent: day, due: day, paid: day, state: 'paid', by: 'ann', at: at(day), ...more })
const shut = (month: string): Closing => ({ id: month, state: 'closed', print: '', sums: {}, by: 'ann', at: 1, steps: [] })
/** Keeps what one step brings only when the gate lets all of it through, as a source does. */
function open(more: Held) {
  const kept: Held = { house: [house], person: [{ id: 'ann', name: 'Ann', access: 'owner' }, { id: 'bo', name: 'Bo', access: 'member' }] as Person[], ...more }, stops: string[] = []; let step: Change[] | undefined
  const world: World = { all: (of: Kind) => (kept[of] ?? []) as never, one: (of: Kind, id: string | null | undefined) => (kept[of] as { id: string }[] | undefined)?.find((one) => one.id === id) as never }
  const send = (all: Change[]) => { const stop = wrongBook(world, all, '2026-08-12'); if (stop) { stops.push(stop); return } for (const one of all) kept[one.of] = [...(world.all(one.of) as { id: string }[]).filter((each) => each.id !== one.item), ...(one.now ? [one.now] : [])] as never }
  const edit = (of: Kind, id: string, now: unknown) => { const one = { id: 'c', of, item: id, was: world.one(of, id) ?? null, now, by: 'ann', at: 1 } as unknown as Change; if (step) step.push(one); else send([one]) }
  const together = <T,>(run: () => T): T => { step = []; const said = run(), all = step; step = undefined; send(all); return said }
  return { kept, stops, ...world, me: 'ann', together, quietly: together, put: (of: Kind, item: { id: string }) => { edit(of, item.id, item); return item }, drop: (of: Kind, id: string) => edit(of, id, null) } as unknown as Box & { kept: Held; stops: string[] }
}

describe('the night', () => {
  it('writes what the days before brought, once, and the gate takes it', () => {
    const box = open({ bill: [paid('r', 'Rent', 25_00, '2026-07-01'), paid('t', 'Travel', 3_00, '2026-08-02'), paid('x', 'Travel', 1_00, '2026-08-12')] })
    expect(writeBooks(box, 'ann', NOW)).toBe(3); expect(box.stops).toEqual([]); expect(box.all('journal').map((one) => one.id)).toEqual(['1', '2', '3']); expect(box.all('journal').flatMap((one) => one.entries.map((each) => each.paper))).toEqual(['open/money', 'bill/r', 'bill/t'])
    expect(writeBooks(box, 'ann', NOW)).toBe(0); expect(writeBooks(open(box.kept), 'ann', NOW)).toBe(0)
  })
  it('writes nothing where nobody began the books', () => { const box = open({ house: [{ ...house, ledger: {} } as House], bill: [paid('r', 'Rent', 25_00, '2026-07-01')] }); expect(writeBooks(box, 'ann', NOW)).toBe(0) })
  it('nobody puts in a page of their own, and nobody takes one away', () => {
    const box = open({ bill: [paid('r', 'Rent', 25_00, '2026-07-01')] }); box.put('journal', { id: '1', upto: '2026-08-12', entries: [{ paper: 'bill/r', day: '2026-07-01', lines: [['bank', 5], ['more', -5]] }], by: 'ann', at: 1 } satisfies Journal); expect(box.stops).toEqual(['book']); expect(box.all('journal')).toHaveLength(0)
    writeBooks(box, 'ann', NOW); box.drop('journal', '1'); expect(box.stops).toEqual(['book', 'book']); expect(box.all('journal').length).toBeGreaterThan(0)
  })
  it('a page asks for all it is reckoned from before it is looked at', () => { const kinds = watched([{ of: 'journal' } as Change])!; for (const one of ['order', 'bill', 'payrun', 'asset', 'journal', 'house', 'closing'] as Kind[]) expect(kinds).toContain(one) })
})
describe('who sees them', () => {
  const box = open({ bill: [paid('r', 'Rent', 25_00, '2026-07-01')] }); writeBooks(box, 'ann', NOW); const page = box.all('journal')[0]!
  it('an owner, and not somebody who only works here', () => { expect(sees(box, 'ann', 'journal', page)).toBe(true); expect(sees(box, 'bo', 'journal', page)).toBe(false); expect(asSeen(box, 'ann', 'house', house).ledger).toBeDefined(); expect(asSeen(box, 'bo', 'house', house).ledger).toBeUndefined() })
})
describe('things we own', () => {
  const said = { name: 'Oven', day: '2026-07-10', cents: 900_00, months: 36 }
  it('is put down with a name, a price and how long it lasts, and never for more than its bill', () => {
    const box = open({ bill: [paid('b', 'Repairs', 1000_00, '2026-07-10')] }); expect(setThing(box, { ...said, name: ' ' })).toBe('name'); expect(setThing(box, { ...said, months: 0 })).toBe('name'); expect(setThing(box, { ...said, cents: 1001_00, bill: 'b' })).toBe('much')
    expect(setThing(box, { ...said, bill: 'b' })).toMatchObject({ name: 'Oven', bill: 'b' }); expect(setThing(box, { ...said, cents: 101_00, bill: 'b' })).toBe('much'); expect(setThing(box, { ...said, cents: 100_00, bill: 'b' })).toMatchObject({ cents: 100_00 })
  })
  it('sold, it takes the money that came in for it, and one bill sells one thing', () => {
    const box = open({ bill: [paid('s', 'Other', 500_00, '2026-08-01', { way: 'in' })] }), one = setThing(box, said) as { id: string }, two = setThing(box, said) as { id: string }
    expect(billsFor(box, 'in').map((each) => each.id)).toEqual(['s']); expect(letGo(box, one.id, '2026-08-01', 's')).toMatchObject({ gone: { cents: 500_00, bill: 's' } }); expect(billsFor(box, 'in', two.id)).toEqual([]); expect(letGo(box, two.id, '2026-07-01')).toBe('name')
  })
  it('a closed month keeps what it says, through the page and through the gate', () => {
    const box = open({ closing: [shut('2026-07')], asset: [{ id: 'o', ...said, by: 'ann', at: 1 }] }); expect(setThing(box, { ...said, months: 12 }, 'o')).toBe('closed'); expect(letGo(box, 'o', '2026-07-31')).toBe('closed'); expect(setThing(box, { ...said, name: 'The oven' }, 'o')).toMatchObject({ name: 'The oven' }); expect(box.stops).toEqual([])
    box.put('asset', { id: 'o', ...said, months: 12, by: 'ann', at: 1 }); expect(box.stops).toEqual(['closed'])
  })
  it('nor does anybody plan a month that is closed; why it came out so may still be said', () => {
    const box = open({ closing: [shut('2026-07')], plan: [{ id: '2026-07 web', month: '2026-07', channel: 'web', cents: 5_00, by: 'ann', at: 1 }] }); setPlan(box, '2026-07', 'web', { cents: 6_00 }); expect(box.stops).toEqual(['closed']); setPlan(box, '2026-07', 'web', { why: 'Rain' }); expect(box.one('plan', '2026-07 web')).toMatchObject({ cents: 5_00, why: 'Rain' }); setPlan(box, '2026-08', undefined, { cents: 6_00, n: 2 }); expect(box.one('plan', '2026-08 ')).toMatchObject({ cents: 6_00, n: 2 }); setPlan(box, '2026-08', undefined, { cents: 0 }); expect(box.one('plan', '2026-08 ')).toBeUndefined()
  })
})
it('every paper says what it is and where it lies', () => { const named = namedIn(open({ bill: [paid('r', 'Rent', 25_00, '2026-07-01', { number: 'R-7' })] })); expect(named('bill/r')).toEqual({ what: 'bill', name: 'R-7', who: 'Alder Yard', path: ['money', 'r'] }); expect(named('open/money').path).toEqual(['cash']); expect(named('bill/gone')).toEqual({ what: 'bill', name: '' }) })
