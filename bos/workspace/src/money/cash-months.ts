// origin: siso build. Half a year of money in and out for the picture beside the invoices, read from the cash book itself: every bar is what the Cash page
// says of that month, refunds, till differences and paid purchases with it. Pure.
import { minorDigits } from '@siso-blocks/bos'
import { between, bookOf, sumsOf, type Book } from '../cash/book.ts'
import type { World } from '../base/line.ts'
import { dayKey } from '../fields/api.ts'
import { closedTo } from '../roles/sees.ts'

/** One calendar month, in whole money as a chart draws it. */
export type CashMonth = { month: string; in: number; out: number }
export function cashMonths(book: Book, currency: string, now: number, many = 6): CashMonth[] {
  const at = new Date(now), scale = 10 ** minorDigits(currency), day = (month: number, date: number) => dayKey(new Date(at.getFullYear(), at.getMonth() + month, date).getTime())
  return Array.from({ length: many }, (_, n) => {
    const back = n - many + 1, from = day(back, 1), sums = sumsOf(between(book.rows, from, day(back + 1, 0)))
    return { month: from.slice(0, 7), in: sums.in / scale, out: sums.out / scale }
  })
}
/** The same for whoever is looking, or nothing: a book read out of a part of the papers says less than there was. */
export const cashMonthsFor = (world: World, me: string, currency: string, now: number): CashMonth[] | undefined => (closedTo(world, me, ['order', 'bill', 'payment', 'openingDebt'], true) ? undefined : cashMonths(bookOf(world), currency, now))
