// origin: siso build. What was sold, in one meaning for every page that says it: an order on the day it was done, and an invoice nobody made from an order on
// the day it was sent. Without tax, after discounts, and before anything that came back: the line Profit calls Sold, to the cent. Pure.
import type { Box } from '../base/box.ts'
import type { Bill, Order } from '../base/model.ts'
import { dayAt } from '../fields/api.ts'
import { billSum } from '../money/sums.ts'
import { sumOf } from '../order-rules/api.ts'
import { courseOf, type Span, type Takings } from './board.ts'
import { isSale } from './sale.ts'

export { isSale }

type Here = Pick<Box, 'all' | 'one'>
/** One sale: when, in what money, and what it came to. `order`: the order it was, for whoever wants to open it. */
export interface Sale { at: number; currency: string; cents: number; order?: string }

/** When an order was sold: the last time it was handed over or done. One that is still agreed on is not sold yet (`soldAt` in ./board.ts says when it came in). */
export const doneAt = (order: Pick<Order, 'state' | 'steps' | 'at'>): number | undefined => (order.state === 'over' ? order.steps.findLast((one) => one.to === 'over')?.at ?? order.at : undefined)
export function saleOfOrder(order: Order): Sale | undefined {
  const at = doneAt(order)
  return at === undefined || !Number.isFinite(at) ? undefined : { at, currency: order.currency, cents: sumOf(order).net, order: order.id }
}
export function saleOfBill(here: Pick<Here, 'one'>, bill: Bill): Sale | undefined {
  if (!isSale(here, bill)) return undefined
  const at = dayAt(bill.sent)
  // A day nobody can read is on no page: neither here nor in Profit, which finds it in none of its months.
  return Number.isNaN(at) ? undefined : { at, currency: bill.currency, cents: billSum(bill).net }
}
/** Everything that was sold, in any money and at any time. Whoever adds it up says which. */
export function salesOf(here: Here): Sale[] {
  const some = <T,>(one: T | undefined): T[] => (one === undefined ? [] : [one])
  return [...here.all('order').flatMap((one) => some(saleOfOrder(one))), ...here.all('bill').flatMap((one) => some(saleOfBill(here, one)))]
}
/** What was sold in this day, these seven days or this month, beside the time before. */
export const salesIn = (sales: readonly Sale[], currency: string, now: number, span: Span = 'day'): Omit<Takings, 'best'> => courseOf(sales, currency, now, span)
