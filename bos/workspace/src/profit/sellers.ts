// origin: siso build. Who sold what in a day, a week or a month: only what is finished, less what came back, what was given
// off, what it earned, and their part of the whole. The rows come to the total to the last cent. Pure.
import { mondayOn } from '../rota/plan.ts'
import { below, isOwner, type World } from '../base/line.ts'
import { limitsOf, raises } from '../roles/rights.ts'
import { closedTo } from '../roles/sees.ts'
import { lotOf } from '../roles/things.ts'
import type { Person } from '../base/model.ts'
import { sumUp, within, type Fact } from './earned.ts'
import { dayOn, monthOn, periodOf, type Span } from './period.ts'

export type SpanIs = 'day' | 'week' | 'month'
export const SPANS: SpanIs[] = ['day', 'week', 'month']
/** The day, the week or the month a day is in, so many of them back. */
export function spanAt(is: SpanIs, day: string, back = 0): Span {
  if (is === 'day') { const at = dayOn(day, -back); return { from: at, until: at } }
  if (is === 'week') { const from = dayOn(mondayOn(day), -7 * back); return { from, until: dayOn(from, 6) } }
  const { from, until } = periodOf(monthOn(day.slice(0, 7), -back))!; return { from, until }
}
/** As much of the span before as this one has come by today. */
export function spanBefore(is: SpanIs, day: string, back = 0): Span {
  const one = spanAt(is, day, back), was = spanAt(is, day, back + 1); if (day >= one.until || day < one.from) return was
  const gone = Math.round((Date.parse(day) - Date.parse(one.from)) / 86_400_000), until = dayOn(was.from, gone); return { from: was.from, until: until < was.until ? until : was.until }
}
export interface Sold { id: string; /** What it came to without tax, less what came back. */ net: number; /** Given off, less what was given off on what came back. */ off: number; back: number; /** In how many sales. */ sales: number; cost?: number; earned?: number; /** Of it, what nobody knows the cost of: it earns nothing here. */ blind: number; /** Of a hundred of all that was sold. Not there when nothing was, or it came to less than nothing. */ share?: number }
const row = (id: string, facts: readonly Fact[], costs: boolean): Sold => { const sum = sumUp(facts, costs); return { id, net: sum.net, off: facts.reduce((n, one) => n + (one.off ?? 0), 0), back: sum.back, sales: new Set(facts.filter((one) => !one.back).map((one) => `${one.of} ${one.id}`)).size, ...(sum.cost === undefined ? {} : { cost: sum.cost, earned: sum.earned }), blind: sum.blind } }
/** Everybody who sold, the most first, and what it all comes to. `who`: only these; the total is then theirs together. */
export function sellersIn(facts: readonly Fact[], span: Span, costs = true, who?: ReadonlySet<string>): { rows: Sold[]; total: Sold } {
  const some = within(facts, span.from, span.until).filter((one) => !who || who.has(one.seller)), by = new Map<string, Fact[]>()
  for (const one of some) { const had = by.get(one.seller); if (had) had.push(one); else by.set(one.seller, [one]) }
  const total = row('', some, costs), rows = [...by].map(([id, own]) => row(id, own, costs)).sort((a, z) => z.net - a.net || (a.id < z.id ? -1 : 1))
  return { total, rows: total.net > 0 ? rows.map((one) => ({ ...one, share: Math.round((one.net / total.net) * 1000) / 10 })) : rows }
}
/** Which of those who sold they are, by what they sold. The same sum is the same place. Nobody who sold nothing has one. */
export function placeOf(rows: readonly Sold[], who: string): { at: number; of: number } | undefined { const own = rows.find((one) => one.id === who); return own && own.net > 0 ? { at: rows.filter((one) => one.net > own.net).length + 1, of: rows.filter((one) => one.net > 0).length } : undefined }

/** Whose sales somebody is shown: everybody's for an owner and whoever keeps the books, those of the people under them, their own when the house wants that. */
export function sellersFor(here: World, me: Person | undefined): 'all' | Set<string> {
  if (!me || me.agent || me.access === 'guest') return new Set()
  if (isOwner(me) || raises(limitsOf(here, me), me, 'entry')) return 'all'
  const under = below(here, me.id).map((one) => one.id)
  return new Set([...under, ...(under.length || here.one('house', 'house')?.sellers ? [me.id] : [])])
}
/** They may know what they sold themselves and nobody else's, and what the whole shop sold would be told wrong with what they are given: the report is their own sales then. */
export const onlyOwn = (here: World, me: Person | undefined): boolean => { const who = sellersFor(here, me); return !!me && who !== 'all' && who.size === 1 && who.has(me.id) && !!closedTo(here, me.id, ['order', 'bill'], true) }
/** Their place among the others can be said: the house wants it, and nothing of the others' sales is kept from them here, or it would be a wrong one. */
export const saysPlace = (here: World, me: Person | undefined): boolean => !!me && here.one('house', 'house')?.sellers === 'place' && limitsOf(here, me).every(({ roles }) => roles.some((role) => lotOf(role, 'orders').sees === 'all'))
