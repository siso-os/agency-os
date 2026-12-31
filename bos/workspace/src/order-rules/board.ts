// origin: siso build. Sales as a board: a view over existing quotes and enquiries (`Order` with `quote`), never a second list.
// Owner-customizable columns, value + certainty, rotting amber threshold, and weighted monthly forecast. Pure.
import type { Box } from '../base/box.ts'
import type { House, Lang, Order, PipeCol } from '../base/model.ts'
import { dayKey } from '../fields/values.ts'
import { sumOf, type Stop } from './order.ts'
import { isAsked, step, stepOf } from './quotes.ts'

const DAY = 86_400_000

export function defaultBoardCols(lang: Lang = 'en'): PipeCol[] {
  const vi = lang === 'vi'
  return [
    { id: 'new', name: vi ? 'Hỏi giá' : 'Enquiry', sure: 20, stale: 3, step: 'new' },
    { id: 'talk', name: vi ? 'Đang trao đổi' : 'Talking', sure: 45, stale: 5, step: 'talk' },
    { id: 'sent', name: vi ? 'Đã báo giá' : 'Quote sent', sure: 70, stale: 7, step: 'sent' },
    { id: 'yes', name: vi ? 'Chốt' : 'Won', sure: 100, step: 'yes' },
    { id: 'no', name: vi ? 'Không chốt' : 'Lost', sure: 0, step: 'no' },
  ]
}

export const boardCols = (house: Pick<House, 'boardCols' | 'lang'> | undefined): PipeCol[] =>
  house?.boardCols?.length ? house.boardCols : defaultBoardCols(house?.lang ?? 'en')

/** Which column a quote/enquiry stands in right now. */
export function colOf(order: Order, cols: readonly PipeCol[]): PipeCol {
  const s = stepOf(order)
  if (s === 'yes') return cols.find((c) => c.step === 'yes') ?? cols.at(-1)!
  if (s === 'no') return cols.find((c) => c.step === 'no') ?? cols.at(-1)!
  if (order.quote?.col) {
    const found = cols.find((c) => c.id === order.quote!.col)
    if (found) return found
  }
  return cols.find((c) => c.step === s) ?? cols[0]!
}

/** How sure this deal is (0..100%): deal override first, else its column's default. */
export function sureOf(order: Order, col: PipeCol): number {
  const s = stepOf(order)
  if (s === 'yes') return 100
  if (s === 'no') return 0
  const raw = order.quote?.sure ?? col.sure
  return Math.max(0, Math.min(100, Math.round(raw)))
}

/** Whole cents this quote/enquiry is worth. */
export const cardWorth = (order: Order): number => sumOf(order).all
/** Weighted value in whole cents (`worth * sure / 100`). */
export const weightedWorth = (order: Order, col: PipeCol): number => Math.round((cardWorth(order) * sureOf(order, col)) / 100)

/** Whole days this card has stood still in its current column. */
export const staleDays = (order: Order, now = Date.now()): number => Math.max(0, Math.floor((now - (order.quote?.at ?? order.at)) / DAY))

/** Turns amber when an open card has stood still at least `col.stale` days. */
export function isStale(order: Order, col: PipeCol, now = Date.now()): boolean {
  if (!isAsked(order) || col.step === 'yes' || col.step === 'no') return false
  if (!col.stale || col.stale <= 0) return false
  return staleDays(order, now) >= col.stale
}

export interface MonthForecast {
  month: string
  /** Expected value this month (weighted open pipeline + won in this month), whole cents. */
  mayBring: number
  /** Weighted value of open cards targeting this month, whole cents. */
  openWeighted: number
  /** Raw unweighted value of open cards targeting this month, whole cents. */
  openRaw: number
  /** Value of quotes won in this month, whole cents. */
  won: number
  /** Number of open cards standing too long (amber). */
  amber: number
}

/** What the given month ("YYYY-MM") may bring, in `currency`. */
export function monthForecast(orders: readonly Order[], cols: readonly PipeCol[], currency: string, month: string, now = Date.now()): MonthForecast {
  let openWeighted = 0, openRaw = 0, won = 0, amber = 0
  const thisMonth = dayKey(now).slice(0, 7)
  for (const one of orders) {
    if (!one.quote || one.currency !== currency) continue
    const col = colOf(one, cols), s = stepOf(one), worth = cardWorth(one)
    if (s === 'no') continue
    if (s === 'yes') {
      const wonMonth = dayKey(one.quote.at).slice(0, 7)
      if (wonMonth === month) won += worth
      continue
    }
    if (isStale(one, col, now)) amber += 1
    // What should have closed by now and is still open can only close from now on.
    const hoped = one.quote.closeMonth || one.quote.until?.slice(0, 7) || thisMonth
    if ((hoped < thisMonth ? thisMonth : hoped) === month) {
      openRaw += worth
      openWeighted += weightedWorth(one, col)
    }
  }
  return { month, mayBring: won + openWeighted, openWeighted, openRaw, won, amber }
}

/** Moves a quote/enquiry card to another column, updating the underlying quote record (never a second copy). */
export function moveCard(box: Box, orderId: string, colId: string, cols: readonly PipeCol[], why = ''): Stop | undefined {
  const order = box.one('order', orderId)
  const col = cols.find((c) => c.id === colId)
  if (!order?.quote || !col) return 'gone'
  if (col.step === 'yes' || col.step === 'no') return step(box, orderId, col.step, why)
  if (!isAsked(order)) return 'closed'
  const nextStep = col.step ?? order.quote.step
  box.patch('order', orderId, { quote: { ...order.quote, col: col.id, step: nextStep, at: Date.now() } })
  return undefined
}
