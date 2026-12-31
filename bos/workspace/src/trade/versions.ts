// origin: a partner's rules, taken over as code and set on our own orders. A quote that went out is frozen with its prices: what somebody reads is what
// they say yes to. The next one stands beside it, and says what is different. They accept the newest one, while it holds, and it becomes the order. Pure.
import { same } from '../base/merge.ts'
import type { Off, Order, OrderLine, PartPlan, Quote, QuoteVersion } from '../base/model.ts'
import { cutOf, sumOf } from '../order-rules/order.ts'
import { dayKey } from '../fields/values.ts'
import { begunOn, partsOf } from './parts.ts'

/** The line that is the fee for paying in parts. */
export const FEE = 'fee'
export const newest = (one: Pick<Order, 'quote'>): QuoteVersion | undefined => one.quote?.versions?.at(-1)
/** The draft as it stands now, as the version it would go out as. */
export function versionOf(order: Order, by: string, at: number, day: string, plans: readonly PartPlan[] = []): QuoteVersion {
  const { lines, off, taxIn, currency, quote } = order, sum = sumOf(order), all = sum.all, plan = plans.find((one) => one.id === quote?.plan), parts = plan && partsOf(all, plan, currency, day, sum.lines.find((one) => one.id === FEE)?.all)
  return { ...(order.discountReason ? { discountReason: order.discountReason } : {}), n: (newest(order)?.n ?? 0) + 1, at, by, lines: structuredClone(lines), ...(off ? { off } : {}), ...(taxIn ? { taxIn } : {}), currency, ...(quote?.until ? { until: quote.until } : {}), ...(quote?.deposit && !parts ? { deposit: quote.deposit } : {}), ...(parts ? { parts } : {}), all }
}
const SAID = ['discountReason', 'group', 'lines', 'off', 'taxIn', 'currency', 'until', 'deposit', 'parts'] as const
/** The same words and prices as the last one: sent again, it is still that one. The days of the parts begin when it is accepted. */
export const isSame = (a: QuoteVersion, z: QuoteVersion) => SAID.every((key) => (key === 'parts' ? same(a.parts?.map((one) => one.cents), z.parts?.map((one) => one.cents)) : same(a[key], z[key])))
/** What goes on the quote as it is sent. */
export function sentOnce(order: Order, by: string, at: number, day: string, plans?: readonly PartPlan[], group?: string): Pick<Quote, 'versions'> {
  const next = { ...versionOf(order, by, at, day, plans), ...(group ? { group } : {}) }, last = newest(order)
  return { versions: last && isSame(last, next) ? order.quote!.versions : [...(order.quote!.versions ?? []), next] }
}
/** The draft was changed since: they still see the one before. */
export const isAhead = (order: Order, plans?: readonly PartPlan[]) => { const last = newest(order); return !!last && !isSame(last, { ...versionOf(order, last.by, last.at, last.parts?.[0]?.on ?? '2000-01-01', plans), group: last.group }) }
export const isOver = (one: Pick<QuoteVersion, 'until'>, today: string) => !!one.until && one.until < today
export const depositOf = (one: Pick<QuoteVersion, 'deposit' | 'all'>) => (one.deposit ? cutOf(one.all, { percent: one.deposit }) : 0)

/** What the order gets from the version that was said yes to: so much before we begin, or its parts, begun today. */
export const taken = (one: QuoteVersion, day: string): Pick<Order, 'deposit' | 'parts'> => { const deposit = depositOf(one); return { ...(deposit ? { deposit } : {}), ...(one.parts ? { parts: begunOn(one.parts, dayKey(one.at), day) } : {}) } }
/** What the order says once this version is what they agreed to. */
export const laid = (one: QuoteVersion, day: string): Partial<Order> => ({ lines: structuredClone(one.lines), off: one.off, taxIn: one.taxIn, currency: one.currency, deposit: undefined, parts: undefined, ...taken(one, day) })

export interface Differs { words: string; is: 'new' | 'gone' | 'changed'; was?: { count: number; price: number; off?: Off }; now?: { count: number; price: number; off?: Off } }
const thing = ({ count, price, off }: OrderLine) => ({ count, price, ...(off ? { off } : {}) })
/** What is different between one and the next. A line is the same line by its own name; two of one product stay two. */
export function differs(was: QuoteVersion, now: QuoteVersion): { lines: Differs[]; all?: { was: number; now: number }; until?: { was?: string; now?: string } } {
  const had = new Map(was.lines.map((one) => [one.id, one])), has = new Set(now.lines.map((one) => one.id)), lines: Differs[] = []
  for (const one of now.lines) { const before = had.get(one.id); if (!before) lines.push({ words: one.words, is: 'new', now: thing(one) }); else if (before.words !== one.words || !same(thing(before), thing(one))) lines.push({ words: one.words, is: 'changed', was: thing(before), now: thing(one) }) }
  for (const one of was.lines) if (!has.has(one.id)) lines.push({ words: one.words, is: 'gone', was: thing(one) })
  return { lines, ...(was.all === now.all ? {} : { all: { was: was.all, now: now.all } }), ...(was.until === now.until ? {} : { until: { was: was.until, now: now.until } }) }
}
/** Those that went out stay as they went out, each once, in their order; a new one says what the draft says. */
export function wrongVersions(was: Order | null, now: Order | null): boolean {
  const had = was?.quote?.versions ?? [], has = now?.quote?.versions ?? []
  if (!now) return false
  return has.length < had.length || !same(has.slice(0, had.length), had) || has.slice(had.length).some((one, n) => one.n !== had.length + n + 1 || one.all !== sumOf(one).all || !same(one.lines, now.lines))
}
