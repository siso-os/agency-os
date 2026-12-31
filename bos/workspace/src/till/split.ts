// origin: siso build. One bill over the ways there are, before anything is written: which way carries all of it, what is wrong with it, and the
// payments it comes to. On account is no payment: it is what stays open.
import { takeCash, type Part } from './pay.ts'

export const WAYS = ['cash', 'transfer', 'card', 'debt'] as const
export type Split = Record<(typeof WAYS)[number], number>
/** The one way that carries all of it. */
export const whole = (due: number, split: Split): keyof Split | undefined => (due > 0 ? WAYS.find((way) => split[way] === due && WAYS.every((one) => one === way || !split[one])) : undefined)
/** What goes by each way but cash. The one that was tapped for all of it carries what is due now, not what was due when it was tapped. */
export const laid = (tapped: keyof Split | undefined, due: number, typed: Omit<Split, 'cash'>): Omit<Split, 'cash'> => (tapped ? { transfer: 0, card: 0, debt: 0, ...(tapped === 'cash' ? {} : { [tapped]: Math.max(0, due) }) } : typed)
export type Wrong = 'rest' | 'over' | 'who' | 'given' | 'none'
/** `coins`: what its cash comes to in the coins there are. `given`: what was handed over, nothing when nobody counted it. */
export function wrongSplit(due: number, split: Split, { who, given = 0, coins }: { who?: string; given?: number; coins: number }): Wrong | undefined {
  if (!Number.isSafeInteger(due) || WAYS.some((way) => !Number.isSafeInteger(split[way]) || split[way] < 0)) return 'over'
  const rest = due - WAYS.reduce((n, way) => n + split[way], 0)
  if (due < 0 || rest < 0) return 'over'
  if (rest > 0) return 'rest'
  if (split.debt && !who?.trim()) return 'who'
  if (given && split.cash && given < (split.debt ? split.cash : coins)) return 'given'
}
export function partsOf(split: Split, given = 0, step?: number): Part[] {
  const out: Part[] = (['transfer', 'card'] as const).flatMap((way) => (split[way] > 0 ? [{ way, amount: split[way] }] : []))
  if (split.cash <= 0) return out
  // What is still owed stays owed to the cent, so only cash that settles it is rounded to the coins there are.
  const cash = split.debt ? { way: 'cash' as const, amount: split.cash, given: given || split.cash } : takeCash(split.cash, given || Math.max(split.cash, split.cash + (step ?? 0)), step)?.part
  if (!cash) return out
  return [...out, given || split.debt ? cash : { ...cash, given: cash.amount + (cash.round ?? 0) }]
}
