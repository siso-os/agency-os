// origin: a partner's list of tax for a period, taken over and set on the box. The tax in what was sold, the tax in what was paid, and what lies between the two;
// under each the papers it is made of, and those that lack the number an office asks for. Nothing is filed from here. Pure.
import type { JournalEntry } from '../base/model.ts'
import type { Here } from '../profit/earned.ts'
import type { Span } from '../profit/period.ts'
import { idOf, whatOf } from './papers.ts'

export interface TaxRow { paper: string; day: string; /** Without the tax. */ net: number; tax: number; /** No number of an invoice stands on it. */ bare?: true }
export interface Tax { took: number; paid: number; /** More than nothing is owed to the office, less comes back. */ left: number; /** What went to the office, or came from it. */ sent: number; sold: TaxRow[]; bought: TaxRow[]; settled: TaxRow[]; bare: number }
const PLACES = new Set(['cash', 'bank', 'suppliers', 'customers', 'till'])
/** The number somebody else put on it; of a sale it is ours. */
function numberOf(here: Here, paper: string): string | undefined { const what = whatOf(paper), id = idOf(paper); return what === 'bought' || what === 'buy' ? here.one('buy', id)?.bill : what === 'bill' || what === 'sold' ? here.one('bill', id)?.number : what === 'undone' ? here.all('bill').find((one) => one.undone?.some((back) => back.id === id))?.number : here.one('order', id)?.number }
export function taxOf(here: Here, entries: readonly JournalEntry[], span: Span): Tax {
  const sold = new Map<string, TaxRow>(), bought = new Map<string, TaxRow>(), settled = new Map<string, TaxRow>()
  const put = (to: Map<string, TaxRow>, one: JournalEntry, net: number, tax: number) => { const had = to.get(one.paper); if (had) { had.net += net; had.tax += tax } else to.set(one.paper, { paper: one.paper, day: one.own ?? one.day, net, tax }) }
  for (const one of entries) {
    if (one.day < span.from || one.day > span.until) continue
    let took = 0, paid = 0, rest = 0; for (const [to, cents] of one.lines) if (to === 'tax') took -= cents; else if (to === 'taxIn') paid += cents; else if (!PLACES.has(to)) rest += cents
    // Money to the office, and money from it, is no tax of a sale.
    if (took) { const what = whatOf(one.paper); if (what === 'bill' || what === 'undone') put(settled, one, 0, -took); else put(sold, one, -rest, took) }
    if (paid) put(bought, one, rest, paid)
  }
  const rows = (some: Map<string, TaxRow>, ask = false) => [...some.values()].filter((one) => one.tax || one.net).sort((a, z) => (a.day < z.day ? -1 : a.day > z.day ? 1 : a.paper < z.paper ? -1 : 1)).map((one): TaxRow => (ask && !numberOf(here, one.paper)?.trim() ? { ...one, bare: true } : one)), sum = (some: TaxRow[]) => some.reduce((n, one) => n + one.tax, 0)
  const all = { sold: rows(sold, true), bought: rows(bought, true), settled: rows(settled) }, took = sum(all.sold), paid = sum(all.bought)
  return { ...all, took, paid, left: took - paid, sent: sum(all.settled), bare: [...all.sold, ...all.bought].filter((one) => one.bare).length }
}
