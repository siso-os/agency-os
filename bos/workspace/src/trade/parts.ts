// origin: a partner's rules, taken over as code. A sale paid in parts, over months: so much at once, the rest in even parts, the last one smaller by what
// rounding made. Whole cents, and the parts add up to the total exactly. There is no lending and no interest here: a fee is what the house names, and it
// stands on the order as a line anybody can read. A plan whose last part would be nothing is not offered at all.
import { minorDigits } from '@siso-blocks/bos'
import type { DuePart, Order, PartPlan } from '../base/model.ts'
import { cutOf } from '../order-rules/order.ts'

/** Parts are whole coins, and whole thousands where money has no cents. */
export const stepIn = (currency: string) => (minorDigits(currency) === 0 ? 1000 : 10 ** minorDigits(currency))
/** The same day some months on: the 31st is the 28th in February, and the 31st again in March. */
export function monthsOn(day: string, many: number): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number], last = new Date(Date.UTC(y, m + many, 0)).getUTCDate(), at = new Date(Date.UTC(y, m - 1 + many, Math.min(d, last)))
  return at.toISOString().slice(0, 10)
}
export interface Spread { first: number; fee: number; each: number; last: number; all: number }
/** What a plan makes of a total; nothing where it is not for this one. */
export function spreadOf(total: number, plan: PartPlan, currency: string): Spread | undefined {
  if (plan.off || !Number.isSafeInteger(total) || total <= 0 || total < (plan.least ?? 0) || !Number.isInteger(plan.months) || plan.months < 1) return
  const step = stepIn(currency), up = (n: number) => Math.ceil(n / step) * step, first = Math.min(total, up(cutOf(total, { percent: plan.first }))), left = total - first, fee = cutOf(left, { percent: plan.fee }), rest = left + fee, each = up(rest / plan.months), last = rest - each * (plan.months - 1)
  return last > 0 ? { first, fee, each, last, all: first + rest } : undefined
}
/** So much on which day; the first is due on the day it begins. `all` is what the order comes to, and `fee` what of that is the fee. */
export function partsOf(all: number, plan: PartPlan, currency: string, from: string, fee = 0): DuePart[] | undefined {
  const one = spreadOf(all - fee, plan, currency); if (!one) return
  const rest = all - one.first, step = stepIn(currency), each = Math.ceil(rest / plan.months / step) * step, last = rest - each * (plan.months - 1); if (last <= 0) return
  return [...(one.first ? [{ on: from, cents: one.first }] : []), ...Array.from({ length: plan.months }, (_, n) => ({ on: monthsOn(from, n + 1), cents: n === plan.months - 1 ? last : each }))]
}
/** The same parts, begun on another day than the one they were worked out from. */
export function begunOn(parts: readonly DuePart[], was: string, from: string): DuePart[] {
  const month = (day: string) => { const [y, m] = day.split('-').map(Number) as [number, number]; return y * 12 + m }
  return parts.map((one) => ({ ...one, on: monthsOn(from, month(one.on) - month(was)) }))
}
export interface Standing extends DuePart { /** Of this part, still to come. */ left: number }
/** What came in fills the parts from the first on. Goods that came back make the last ones smaller. */
export function standOf(parts: readonly DuePart[], owes: number): Standing[] {
  let left = Math.max(0, owes)
  return [...parts].reverse().map((one) => { const some = Math.min(left, one.cents); left -= some; return { ...one, left: some } }).reverse().map((one, n) => (n === 0 && left > 0 ? { ...one, left: one.left + left } : one))
}
export const nextPart = (parts: readonly DuePart[], owes: number): Standing | undefined => standOf(parts, owes).find((one) => one.left > 0)
/** Before we begin: what of the deposit is still to come. */
export const depositLeft = (order: Pick<Order, 'deposit' | 'state'>, paid: number) => (order.state === 'confirmed' || order.state === 'ready' ? Math.max(0, (order.deposit ?? 0) - Math.max(0, paid)) : 0)
