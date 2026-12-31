// origin: siso build. What a page that is open does not get before whoever sits there has shown again that it is them (sure.ts): what people are paid, and
// whose account is which. Their rights stay as they are; it is only held back for now. Everything that goes to a page comes by here.
import { KINDS, type Account, type Change, type Deed, type Held, type Kind, type Kinds, type Stay, type Week } from '../base/model.ts'
import { withoutWorth } from '../pay/week.ts'
import type { Here } from './sight.ts'

const BEHIND = new Set<Kind>(['wage', 'terms', 'share', 'payrun', 'payee'])
/** Somebody sets the share of a week, puts something on it or pays it. What it is worth is counted by the server, whatever a page sends along. */
const pricesWeek = (one: Change) => one.of === 'week' && [one.was, one.now].some((side) => !!side && ['bps', 'once', 'paid'].some((key) => key in side))
/** Nothing of it, or the part that may be shown. `some` is a piece of `item`. */
export function veiled<T>(of: Kind, item: Kinds[Kind], some: T): T | null {
  if (BEHIND.has(of)) return null
  if (of === 'week') return withoutWorth(some as Partial<Week>) as T
  if (of === 'deed') return (item as Deed).changes.some((one) => BEHIND.has(one.of) || one.of === 'account' || pricesWeek(one)) ? null : some
  if (of === 'account') { const { number: _number, ...rest } = some as Partial<Account>; return rest as T }
  const answers = of === 'stay' ? (some as Partial<Stay>).answers : undefined
  if (!answers) return some
  const hush = new Set((item as Stay).steps.flatMap((step) => step.fill ?? []).filter((one) => one.hush).map((one) => one.id))
  return { ...some, answers: Object.fromEntries(Object.entries(answers).filter(([id]) => !hush.has(id))) }
}
export const veilHeld = (held: Held): Held => Object.fromEntries(KINDS.filter((of) => held[of]).map((of) => [of, (held[of] as Kinds[Kind][]).map((one) => veiled(of, one, one)).filter((one) => !!one)]))
export const veilSteps = (here: Pick<Here, 'one'>, steps: Change[]): Change[] => steps.flatMap((one) => { const whole = (here.one(one.of, one.item) ?? one.now ?? one.was) as Kinds[Kind] | null; if (!whole) return [one]; const was = one.was && veiled(one.of, whole, one.was), now = one.now && veiled(one.of, whole, one.now); return (one.was && !was) || (one.now && !now) ? [] : [{ ...one, was, now }] })
/** An edit of what is held back waits for the same second look: whether it is right would be an answer. */
export const touches = (here: Pick<Here, 'one'>, changes: Change[]) => changes.some((one) => BEHIND.has(one.of) || pricesWeek(one) || (one.of === 'account' && [one.was, one.now].some((side) => !!side && 'number' in side && !!here.one('account', one.item))) || (one.of === 'deed' && !!here.one('deed', one.item) && !veiled('deed', here.one('deed', one.item)!, {})))
