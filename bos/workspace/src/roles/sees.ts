// origin: siso build. May this person see what a figure is made of, and if not, who can say it. A sum of what somebody sees in part is as false as a
// nought: it is closed to them, and names whoever has it. What every page asks before it shows a figure (`base/reading.ts` has the three states).
import { useBox } from '../base/box.ts'
import type { Kind, Lot, Person } from '../base/model.ts'
import type { Closed } from '../base/reading.ts'
import { called } from '../base/called.ts'
import { isOwner, type World } from '../base/line.ts'
import { principals } from './exceptions.ts'
import { limitsOf, RAISED, raises, showsOwed, shutFrom, takesIn } from './rights.ts'
import { lotOf, PART } from './things.ts'

const ORDER: Lot['sees'][] = ['none', 'own', 'all']
/** What their role says of these kinds, the least of them. A table has its own rules, column by column, so it is asked there and not here. */
export function roleSees(here: World, who: Person | undefined, kinds: readonly Kind[]): Lot['sees'] {
  if (!who || kinds.some((of) => shutFrom(limitsOf(here, who), of))) return 'none'
  // What customers owe may be shown without the other bills (`owedOf`): then a question about that alone, which names all it is made of, is answered whole.
  const owed = showsOwed(limitsOf(here, who)), ofOwed = OWED.every((of) => kinds.includes(of))
  const least = kinds.flatMap((of) => { if (owed && (of === 'payment' || of === 'openingDebt' || of === 'transit' || (of === 'bill' && ofOwed))) return []; const part = PART[of]; if (of === 'invoice') return limitsOf(here, who).map(({ roles }) => (takesIn(here, roles) ? 2 : 1)); return part === null || part === 'rows' ? [] : limitsOf(here, who).map(({ roles }) => Math.max(0, ...roles.map((role) => ORDER.indexOf(lotOf(role, part).sees)))) })
  return ORDER[Math.min(ORDER.length - 1, ...least)]!
}
/** What they are really given of these kinds (`server/sight.ts`). Of what only a role shows of somebody else (`RAISED`), somebody without one is given their
 *  own and the papers of an order. A payment comes with the order or the bill it is for, so whoever reads every bill and not every order lacks some. */
export function seesOf(here: World, who: Person | undefined, kinds: readonly Kind[]): Lot['sees'] {
  const said = roleSees(here, who, kinds)
  if (said !== 'all' || !who || who.agent || isOwner(who)) return said
  const bare = !limitsOf(here, who).length
  return kinds.some((of) => (bare && RAISED.has(PART[of])) || (of === 'payment' && roleSees(here, who, ['order']) !== 'all')) ? 'own' : 'all'
}
/** Whether what is still open on an order or a bill is right for them, though they may not be given every one: each payment on it is given with it. Without that,
 *  whoever has paid stands there as somebody who owes. */
export const knowsOpen = (here: World, who: Person | undefined): boolean => roleSees(here, who, OWED) === 'all' && seesOf(here, who, ['order', 'payment']) === 'all'
export function useKnowsOpen(): boolean { const box = useBox(); return knowsOpen(box, box.one('person', box.me)) }
/** The house says that whoever sells sees what they sold themselves and never what somebody else sold (`house.sellers`): then what the shop takes is for owners and
 *  whoever keeps the books. A helper is told what the one it works for is told. */
const ownSales = (here: World, who: Person | undefined): boolean => { const one = who && principals(here, who).at(-1); return !!one && !one.agent && !!here.one('house', 'house')?.sellers && !isOwner(one) && !raises(limitsOf(here, one), one, 'entry') }
/** What a shop takes is for whoever sells or keeps the books. Somebody who only makes orders ready opens each of them, and is not told what they add up to.
 *  This is about sales. What things cost us has its own rule (`noSupplierPrices` in `rights.ts`). */
const readsTakings = (here: World, who: Person | undefined) => !ownSales(here, who) && limitsOf(here, who).every(({ roles }) => roles.some((role) => lotOf(role, 'orders').add || lotOf(role, 'bills').sees === 'all'))
/** Who sees all of it: up the line of this person first, then an owner. */
export function keeperOf(here: World, me: string, kinds: readonly Kind[], sum: Sum = false): Person | undefined {
  const may = (one: Person | undefined) => !!one && one.id !== me && !one.left && !one.agent && one.access !== 'guest' && given(sum)(here, one, kinds) === 'all' && (sum !== 'money' || readsTakings(here, one)), seen = new Set<string>()
  for (let one = here.one('person', here.one('person', me)?.boss); one && !seen.has(one.id); one = here.one('person', one.boss)) { if (may(one)) return one; seen.add(one.id) }
  return here.all('person').filter(may).sort((a, z) => Number(isOwner(z)) - Number(isOwner(a)))[0]
}
/** What customers owe us is made of these, on every page that says it. */
export const OWED: readonly Kind[] = ['order', 'bill', 'payment', 'openingDebt']
/** And our own books of these: whoever has them whole is given the closed tills with them. */
export const BOOKS: readonly Kind[] = ['order', 'bill', 'payment']
/** A figure of the whole business: `true` for how many, `'money'` for what orders are worth together, `'orders'` for bills and payments of orders only,
 *  which come with the order. */
type Sum = boolean | 'money' | 'orders'
const given = (sum: Sum) => (sum === 'orders' ? roleSees : seesOf)
/** Closed to whoever is looking, or null. `sum`: a figure of the whole business, which nobody may read out of a part of it. */
export function closedTo(here: World, me: string, kinds: readonly Kind[], sum: Sum = false): Closed | null {
  const who = here.one('person', me), sees = given(sum)(here, who, kinds)
  if (sees !== 'none' && !(sum && sees !== 'all') && !(sum === 'money' && !readsTakings(here, who))) return null
  // Money first, then what they have a part of, then what is shut to them: the one word that says why there is no sum.
  const less = kinds.map((of) => ({ of, sees: given(sum)(here, who, [of]) })).filter((one) => one.sees !== 'all'), lacks = less.find((one) => one.of === 'payment' && one.sees === 'own') ?? less.find((one) => one.sees === 'own') ?? less[0]
  return { is: 'closed', with: called(keeperOf(here, me, kinds, sum), here.one('house', 'house')?.lang) || undefined, of: kinds, ...(lacks ? { lacks: { of: lacks.of, some: lacks.sees === 'own' } } : {}) }
}
export function useClosed(kinds: readonly Kind[], sum: Sum = false) { const box = useBox(); return closedTo(box, box.me, kinds, sum) }
