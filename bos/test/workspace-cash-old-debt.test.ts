// What a customer pays on a debt from before the book: in the cash book on its day, taken back beside it, no sale in the profit, and off what they owe in
// the accounts. Until 30 Dec 2026 the cash book had no row of it, so it said less money than there was.
import { expect, it } from 'vitest'
import type { Held, House, Kind } from '../workspace/src/base/model.ts'
import type { World } from '../workspace/src/base/line.ts'
import { papersOf } from '../workspace/src/books/papers.ts'
import { bookOf, sumsOf } from '../workspace/src/cash/book.ts'
import { piecesOf } from '../workspace/src/profit/statement.ts'

const at = (day: string) => new Date(`${day}T12:00`).getTime()
const debt = { id: 'o1', number: 'OB-0001', who: 'Mia', cents: 500_00, currency: 'USD', on: '2025-12-20', due: '2026-01-20', words: 'Before', by: 'ann', at: at('2026-01-01'), paid: [
  { id: 'p1', amount: 200_00, way: 'cash', on: '2026-01-05', by: 'ann', at: at('2026-01-06') },
  { id: 'p2', amount: 100_00, way: 'transfer', by: 'ann', at: at('2026-01-07') },
  { id: 'p3', amount: 100_00, way: 'transfer', by: 'ann', at: at('2026-01-08'), turns: 'p2', why: 'Wrong customer' },
] }
const world = (more: object = {}): World => {
  const kept = { house: [{ id: 'house', currency: 'USD', lang: 'en', book: { on: '2026-01-01', cash: 50_00, bank: 1000_00 } } as House], openingDebt: [{ ...debt, ...more }] } as unknown as Held
  return { all: (of: Kind) => (kept[of] ?? []) as never, one: (of: Kind, id: string | null | undefined) => (kept[of] as { id: string }[] | undefined)?.find((one) => one.id === id) as never }
}

it('stands in the cash book on the day it was paid, and what was taken back beside what takes it back', () => {
  const book = bookOf(world())
  expect(book.rows.map(({ key, day, cents, where, who }) => [key, day, cents, where, who])).toEqual([['opening/p1', '2026-01-05', 200_00, 'cash', 'Mia'], ['opening/p2', '2026-01-07', 100_00, 'bank', 'Mia'], ['opening/p3', '2026-01-08', -100_00, 'bank', 'Mia']])
  expect(book.now).toEqual({ cash: 250_00, bank: 1000_00 }); expect(sumsOf(book.rows)).toEqual({ in: 200_00, out: 0 })
  expect(bookOf(world({ currency: 'EUR' }))).toMatchObject({ rows: [], others: 3 })
})
it('is no sale, and the accounts still balance with what is left of the debt', () => {
  expect(piecesOf(world()).pieces).toEqual([])
  const sums = new Map<string, number>()
  for (const paper of papersOf(world(), '2026-01-31')) { expect(paper.lines.reduce((n, [, cents]) => n + cents, 0)).toBe(0); for (const [to, cents] of paper.lines) sums.set(to, (sums.get(to) ?? 0) + cents) }
  expect(Object.fromEntries(sums)).toMatchObject({ customers: 300_00, cash: 250_00, bank: 1000_00, capital: -1550_00 })
})
