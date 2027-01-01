// origin: siso build. What the set-off between three shows and offers, worked out apart from how it is drawn: whose papers, who may be picked, how much
// at most, and what whoever looks at one may do with it.
import { isDeputyOrOwner, isOwner, samePerson } from '../base/line.ts'
import type { Person } from '../base/model.ts'
import { cents } from '../money/sums.ts'
import type { TriOffset } from './kinds.ts'
import { hers, mayBook, triSidesOf, type Here, type TriParty } from './tri-offset.ts'

export interface ThreeRead { owing: TriParty[]; owed: TriParty[] }
/** Everything between three that was ever written about this customer, the newest first. */
export const threeOf = (all: readonly TriOffset[], row: string): TriOffset[] => all.filter((one) => one.customerRow === row || one.supplierRow === row).sort((a, z) => z.at - a.at)
export const threeWaits = (all: readonly TriOffset[]): boolean => all.some((one) => one.state === 'asks')
/** Whoever's page it is stands filled in on the side they are on: first as the one who owes, else as the one who is owed. */
export function threeFirst({ owing, owed }: ThreeRead, row: string): { from: string | null; into: string | null } {
  const from = owing.some((one) => one.row === row)
  return { from: from ? row : null, into: !from && owed.some((one) => one.row === row) ? row : null }
}
export interface ThreePick { a?: TriParty | undefined; c?: TriParty | undefined; /** The smaller of the two debts. */ most: number; sum: number; over: boolean }
/** With nothing typed it is all that can go. */
export function threePick(read: ThreeRead, from: string | null, into: string | null, typed: string, currency: string): ThreePick {
  const a = read.owing.find((one) => one.row === from), c = read.owed.find((one) => one.row === into), most = a && c && a.row !== c.row ? Math.min(a.cents, c.cents) : 0
  const sum = typed.trim() ? Math.max(0, cents(typed, currency)) : most
  return { a, c, most, sum, over: most > 0 && sum > most }
}
export const threeFrom = (list: readonly TriParty[], but: string | null, say: (cents: number) => string) => list.filter((one) => one.row !== but).map((one) => ({ value: one.row, label: one.name, hint: say(one.cents) }))
/** Somebody else has to say yes: is there anybody? */
export const somebodyElse = (here: Here, me: Person | undefined): boolean => here.all('person').some((one) => one.id !== me?.id && isDeputyOrOwner(here, one) && !samePerson(one, me))
/** What a paper that waits for a yes would do to both debts as they stand this moment, or that one of them has gone below it. */
export function threeNow(here: Here, one: TriOffset): { from: { name: string; cents: number }; into: { name: string; cents: number }; moved: boolean } {
  const now = triSidesOf(here, one.customerRow, one.supplierRow, one.currency)
  return { from: { name: one.customerName, cents: now.customerOwes }, into: { name: one.supplierName, cents: now.supplierOwed }, moved: one.cents > Math.min(now.customerOwes, now.supplierOwed) }
}
export function threeDoes(here: Here, one: TriOffset, me: Person | undefined): { back: boolean; answer: boolean; undo: boolean } {
  const own = one.by === me?.id, owner = isOwner(me)
  return { back: one.state === 'asks' && own, answer: one.state === 'asks' && !!me && !hers(here, one, me) && mayBook(here, one, me), undo: one.state === 'done' && owner }
}
