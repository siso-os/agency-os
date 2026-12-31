// origin: siso build. How a sale is paid: in one go or in several, by cash, by card, by transfer. What is left, what cash comes to in the coins
// there are, and the change. A payment counts for what is missing and never for more; what was handed over stands beside it.
import type { Payment, PayWay } from '../base/model.ts'
import { roundTo } from './cash.ts'

export interface Part { way: PayWay; /** What it counts for. */ amount: number; given?: number; /** So much more or less lies in the drawer. */ round?: number; /** What it was, when it was no money: an old one they handed in. */ why?: string }
export const paidBy = (parts: Part[]) => parts.reduce((n, one) => n + one.amount, 0)
export const leftToPay = (total: number, parts: Part[]) => Math.max(0, total - paidBy(parts))
/** The same sum in cash. Rounded only here, where cash settles it: a card pays to the cent. */
export function inCash(rest: number, step?: number): { cash: number; round: number } { const cash = roundTo(rest, step); return { cash, round: cash - rest } }
export interface Taken { part: Part; change: number }
/** So much cash is handed over. All that is missing, with the change; or part of it, and then every cent of it counts. */
export function takeCash(rest: number, given: number, step?: number): Taken | undefined {
  if (!Number.isSafeInteger(given) || given < 0 || rest <= 0) return
  const { cash, round } = inCash(rest, step)
  if (given >= cash) return { part: { way: 'cash', amount: rest, given, ...(round ? { round } : {}) }, change: given - cash }
  return given ? { part: { way: 'cash', amount: given, given }, change: 0 } : undefined
}
export const takeOther = (rest: number, way: Exclude<PayWay, 'cash'>, amount = rest): Part | undefined => (Number.isSafeInteger(amount) && amount > 0 && amount <= rest ? { way, amount } : undefined)
/** What went into the drawer for it, or out of it: only cash does. */
export const inDrawer = (one: Pick<Payment, 'way' | 'dir' | 'amount' | 'round'>): number => (one.way === 'cash' ? (one.dir === 'in' ? 1 : -1) * (one.amount + (one.round ?? 0)) : 0)
/** What the customer got back of what they handed over. */
export const changeOf = (one: Pick<Payment, 'way' | 'amount' | 'round' | 'given'>): number => (one.way === 'cash' && one.given !== undefined ? Math.max(0, one.given - one.amount - (one.round ?? 0)) : 0)

/** Money goes back the way it came: to the card what the card paid, and the rest in cash. */
export function wayBack(entries: Pick<Payment, 'way' | 'dir' | 'amount'>[], sum: number, step?: number): Part[] {
  const came = new Map<PayWay, number>(), out: Part[] = []
  for (const one of entries) came.set(one.way, (came.get(one.way) ?? 0) + (one.dir === 'in' ? one.amount : -one.amount))
  let open = sum
  for (const way of ['card', 'transfer', 'other'] as const) { const some = Math.min(open, came.get(way) ?? 0); if (some > 0) { out.push({ way, amount: some }); open -= some } }
  if (open > 0) { const { round } = inCash(open, step); out.push({ way: 'cash', amount: open, ...(round ? { round } : {}) }) }
  return out
}
