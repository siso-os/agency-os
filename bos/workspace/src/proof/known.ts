// origin: siso build. A sum is only as good as its parts. When one of them is not known (a line nobody priced yet, a figure that came in broken) the sum says
// "at least", or a dash with why: never a zero, and never a page that falls over. Pure.
import type { Bill, Buy, Lang } from '../base/model.ts'
import { billSum, minor } from '../money/sums.ts'

/** What is known of a sum, and of how many parts nobody knows it. */
export interface Known { cents: number; missing: number }
export const NOTHING: Known = { cents: 0, missing: 0 }
const isPrice = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
export const add = (all: readonly Known[]): Known => all.reduce((n, one) => ({ cents: n.cents + one.cents, missing: n.missing + one.missing }), NOTHING)
export const hiddenAmount = (lang: Lang) => lang === 'vi' ? 'Số tiền được ẩn' : 'Amount hidden from you'

/** A partial total could be mistaken for the whole amount due. Use the
 * projected bills, even when the server has already cached the raw ones. */
export function dueTotal(bills: readonly Bill[], currency: string): number | undefined {
  let total = 0
  for (const bill of bills) {
    if (bill.currency !== currency) continue
    if (bill.amountHidden) return undefined
    total += billSum(bill).all
  }
  return total
}
export function billKnown(bill: Pick<Bill, 'lines' | 'tax' | 'off' | 'taxIn' | 'amountHidden'>): Known {
  if (bill.amountHidden) return { cents: 0, missing: 1 }
  const lines = bill.lines.filter((one) => isPrice(one.price) && isPrice(one.count)), missing = bill.lines.length - lines.length
  try { return { cents: billSum({ ...bill, lines }).all, missing } } catch { return { cents: 0, missing: Math.max(1, missing) } }
}
/** A bill any page can add up: what nobody knows is left out of it. */
export const readable = (bill: Bill): Bill => (billKnown(bill).missing ? { ...bill, lines: bill.lines.map((one) => ({ ...one, price: isPrice(one.price) ? one.price : 0, count: isPrice(one.count) ? one.count : 1 })), tax: Number.isFinite(Number(bill.tax)) ? bill.tax : '0' } : bill)
/** Lines of a purchase nobody wrote a price at: what it comes to is not known yet. */
export const unpriced = (buy: Buy): number => buy.lines.filter((one) => !isPrice(one.price)).length

const WHY = { en: (n: number) => (n === 1 ? 'One part has no price yet' : `${n} parts have no price yet`), vi: (n: number) => `${n} phần chưa có giá` }
/** The words for it, and why it is not the whole sum. */
export function knownSays({ cents, missing }: Known, currency: string, lang: Lang, own?: boolean, fixed?: boolean): { text: string; why?: string } {
  if (!missing) return { text: minor(cents, currency, own, fixed) }
  return { text: cents > 0 ? `${lang === 'vi' ? 'ít nhất' : 'at least'} ${minor(cents, currency, own, fixed)}` : '–', why: WHY[lang](missing) }
}
