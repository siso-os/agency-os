// origin: siso build. The number of a sale at the counter: which one it gets, and how it takes another one when somebody else has it. The book decides
// (`proof/numbers.ts`, `till/display-door.ts`); here is what a till does with the answer.
import type { Box } from '../base/box.ts'
import type { Change, Order, TakenNumber } from '../base/model.ts'
import type { Basket } from './basket.ts'
import { tillsOf } from './drawer.ts'
import type { Told } from './show.ts'
import type { Showing } from './shown.ts'

const keyFor = (house: string, till: string) => `ws-till-last ${house} ${till}`
/** Each till counts its sales by itself ("2-0041"), so two of them never give out the same number, not even without a connection. */
export function numberFor(box: Box, till: string): string {
  const house = box.one('house', 'house')!, at = tillsOf(house).indexOf(till) + 1, lead = `${at || 1}-`, key = keyFor(house.id, till)
  let last = Math.max(0, ...box.all('order').map((one) => (one.number.startsWith(lead) ? Number(/^\d{1,9}$/.exec(one.number.slice(lead.length))?.[0] ?? 0) : 0)))
  // Somebody who sees only their own sales does not know the number after the last one: this browser does.
  try { last = Math.max(last, Number(localStorage.getItem(key)) || 0); localStorage.setItem(key, String(last + 1)) } catch { /* counted from what is seen */ }
  return `${lead}${String(last + 1).padStart(4, '0')}`
}
/** The book gave a sale of this till this number: the next one is counted from there, or it would meet somebody else's again. */
export function countFrom(box: Box, number: string): void {
  const [, at, n] = /^(\d{1,4})-(\d{1,9})$/.exec(number) ?? [], house = box.one('house', 'house'), till = house && tillsOf(house)[Number(at) - 1]
  if (!till) return
  try { const key = keyFor(house.id, till); if (Number(n) > (Number(localStorage.getItem(key)) || 0)) localStorage.setItem(key, String(Number(n))) } catch { /* counted from what is seen */ }
}

/** So many other numbers a sale takes by itself. After that somebody has to look at it. */
export const TURNS = 5
const numbers = (step: readonly Change[]) => new Map(step.flatMap(({ of, item, now }) => ((of === 'order' || of === 'bill' || of === 'make') && now ? [[`${of}/${item}`, { of, item, number: (now as Order).number }] as const] : [])))
/** The papers that have another number in `there` than in `here`, with that one. */
export function numbersApart(here: readonly Change[], there: readonly Change[]): TakenNumber[] {
  const had = numbers(here)
  return [...numbers(there)].flatMap(([key, one]) => { const was = had.get(key); return was && was.number !== one.number ? [one] : [] })
}

/** What a screen is told while a sale is paid. With a sum for a code it says which sale that is: the book keeps the number for it, and draws no code without. */
export function payShows(sale: Pick<Basket, 'id' | 'lines' | 'off' | 'taxIn' | 'number'> | undefined, way: NonNullable<Showing['way']>, ask: number, transfer?: number): Showing | undefined {
  if (!sale?.lines.length) return undefined
  return { stage: 'pay', basket: { lines: sale.lines, ...(sale.off ? { off: sale.off } : {}), ...(sale.taxIn ? { taxIn: true } : {}) }, way, ask: Math.max(0, ask), ...(transfer ? { transfer, sale: sale.id } : {}), ...(sale.number ? { number: sale.number } : {}) }
}
/** The number the book has for this sale, when it is another one than the basket says. */
export const otherNumber = (number: string | undefined, { shown }: Told): string | undefined => (number && shown?.number && shown.number !== number ? shown.number : undefined)
