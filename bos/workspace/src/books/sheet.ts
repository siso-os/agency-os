// origin: a partner's rules, taken over and set on the box. The balance sheet and the cash flow: what there is on a day, and whose it is; and where the money of some days came from and went. Both are
// read from the journal's entries, so each line opens to the entries it is made of. Only what was sold and has no known cost is read from the profit's own facts: no page counts it as earned. Pure.
import type { JournalEntry } from '../base/model.ts'
import { customerKeyOf, orderThread } from '../order-rules/pay.ts'
import { earnedOf, type Fact, type Here } from '../profit/earned.ts'
import type { Span } from '../profit/period.ts'
import { accountsOf, type Sort } from './accounts.ts'
import { balancesAt } from './journal.ts'
import { idOf, whatOf } from './papers.ts'

export type Side = 'has' | 'owes' | 'own'
/** `id`: what the page calls it by. `no`: the account it opens to; without one it is a sum of several. */
export interface SheetLine { id: string; side: Side; no?: string; name?: string; cents: number }
export interface Sheet { lines: SheetLine[]; has: number; owes: number; own: number; /** Of what is ours, what the years before made, and this one. */ earlier: number; year: number; /** Both. */ result: number; /** Sold, and nobody knows yet what it cost: ours, and in no year's profit (`profit/statement.ts` says the same). */ blind: number; /** Nothing, or something is wrong. */ off: number }

/** Which customer an entry on the customers' account belongs to: matches `owedOf` so credit notes offset that customer's receivable. */
function customerIn(here: Here): (paper: string) => string {
  const fromOrder = (id: string) => { const one = here.one('order', id); return one ? customerKeyOf(one, orderThread(one)).key : id }
  const fromBill = (id: string) => { const one = here.one('bill', id); if (!one) return id; if (one.order && here.one('order', one.order)) return fromOrder(one.order); return customerKeyOf(one, undefined).key }
  return (paper) => {
    const what = whatOf(paper), id = idOf(paper)
    if (what === 'bill' || what === 'sold') return fromBill(id)
    if (what === 'payment') { const one = here.one('payment', id); return one?.order ? fromOrder(one.order) : one?.bill ? fromBill(one.bill) : id }
    return fromOrder(id)
  }
}
const RESULT = new Set<Sort>(['earns', 'costs'])
/** What was sold and has no known cost. The journal keeps it among the sales, as the tax office asks; it is only not told as earned. */
export const blindIn = (here: Here): Fact[] => earnedOf(here).facts.filter((one) => one.blind && one.net)
const blindOf = (facts: readonly Fact[], until: string, from = '') => facts.reduce((n, one) => (one.day <= until && one.day >= from ? n + one.net : n), 0)
export function sheetOf(here: Here, entries: readonly JournalEntry[], day: string, unknown = blindIn(here)): Sheet {
  const accounts = accountsOf(here), ended = `${Number(day.slice(0, 4)) - 1}-12-31`, all = balancesAt(entries, day), before = balancesAt(entries, ended), lines: SheetLine[] = [], resultIn = (some: ReadonlyMap<string, number>) => { let sum = 0; for (const [to, cents] of some) if (RESULT.has(accounts.of(to).sort)) sum -= cents; return sum }
  const by = new Map<string, { sort: Sort; name: string; cents: number }>()
  for (const [to, cents] of all) { const { no, name, sort } = accounts.of(to); if (RESULT.has(sort) || to === 'customers') continue; const had = by.get(no); if (had) had.cents += cents; else by.set(no, { sort, name, cents }) }
  // Whoever owes us is one thing, whoever paid ahead another: grouped per customer so a customer's credit note offsets their own balance.
  const byCustomer = new Map<string, number>(), who = customerIn(here); for (const one of entries) if (one.day <= day) for (const [to, cents] of one.lines) if (to === 'customers') { const id = who(one.paper); byCustomer.set(id, (byCustomer.get(id) ?? 0) + cents) }
  const customers = accounts.of('customers'); let owed = 0, ahead = 0; for (const cents of byCustomer.values()) if (cents > 0) owed += cents; else ahead -= cents
  if (owed) lines.push({ id: 'owed', side: 'has', no: customers.no, cents: owed }); if (ahead) lines.push({ id: 'ahead', side: 'owes', no: customers.no, cents: ahead })
  for (const [no, { sort, name, cents }] of by) {
    if (!cents) continue
    // Tax we get back stands with what we have, a supplier we paid too much too: the side follows the sum, but for the owner's and for what is worn off.
    const side: Side = sort === 'own' ? 'own' : accounts.no(no)?.key === 'worn' ? 'has' : cents > 0 ? 'has' : 'owes'
    lines.push({ id: no, side, no, name, cents: side === 'has' ? cents : -cents })
  }
  const blind = blindOf(unknown, day), result = resultIn(all) - blind, earlier = resultIn(before) - blindOf(unknown, ended), year = result - earlier, sum = (side: Side) => lines.reduce((n, one) => n + (one.side === side ? one.cents : 0), 0), has = sum('has'), owes = sum('owes'), own = sum('own') + result + blind
  const order = (one: SheetLine) => (one.no ?? '') + (one.id === 'ahead' ? '~' : ''); lines.sort((a, z) => (order(a) < order(z) ? -1 : 1))
  return { lines, has, owes, own, earlier, year, result, blind, off: has - owes - own }
}

/** `no`: the account the money came from or went to. `why`: the same, told from the profit. */
export interface FlowLine { id: string; no: string; name: string; cents: number }
export interface Flow { first: number; last: number; lines: FlowLine[]; /** What came in and what went out. */ in: number; out: number; why: { id: string; name: string; cents: number }[] }
const PURSE = new Set(['cash', 'bank'])
/** Money that went from one place of ours to another is no line: such an entry has nothing outside the two. */
export function flowOf(here: Here, entries: readonly JournalEntry[], span: Span, unknown = blindIn(here)): Flow {
  const accounts = accountsOf(here), by = new Map<string, FlowLine>(), change = new Map<string, { sort: Sort; name: string; cents: number }>(); let first = 0, last = 0, profit = 0
  const start = span.from
  for (const one of entries) {
    if (one.day > span.until) continue
    const purse = one.lines.reduce((n, [to, cents]) => (PURSE.has(to) ? n + cents : n), 0), touches = one.lines.some(([to]) => PURSE.has(to)); last += purse
    // What there was when the books began is no money that came in.
    if (one.day < start || one.paper === 'open/money') { first += purse; continue }
    for (const [to, cents] of one.lines) {
      if (PURSE.has(to)) continue; const { no, name, sort } = accounts.of(to)
      if (touches) { const had = by.get(no); if (had) had.cents -= cents; else by.set(no, { id: no, no, name, cents: -cents }) }
      if (RESULT.has(sort)) profit -= cents; else { const had = change.get(no); if (had) had.cents -= cents; else change.set(no, { sort, name, cents: -cents }) }
    }
  }
  const blind = blindOf(unknown, span.until, start), lines = [...by.values()].filter((one) => one.cents).sort((a, z) => z.cents - a.cents), why = [{ id: 'profit', name: '', cents: profit - blind }, ...(blind ? [{ id: 'blind', name: '', cents: blind }] : []), ...[...change].filter(([, one]) => one.cents).sort(([a], [z]) => (a < z ? -1 : 1)).map(([no, { name, cents }]) => ({ id: no, name, cents }))]
  return { first, last, lines, in: lines.reduce((n, one) => n + Math.max(0, one.cents), 0), out: lines.reduce((n, one) => n + Math.max(0, -one.cents), 0), why }
}
