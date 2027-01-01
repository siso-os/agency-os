// origin: a partner's rule, taken over as code and set on the box. A sale on credit goes ahead while the customer stays inside their limit. One that
// goes over it is not refused: it is held, with how much is owed and how much it may be, until somebody who answers for it says yes. Pure.
import { owers } from '../base/credit.ts'
import type { Bill, Change, Kind, Order } from '../base/model.ts'
import { tillOf } from '../order-rules/pay.ts'
import type { World } from '../base/line.ts'
import { mostFor } from '../trade/terms.ts'
import { dayKey } from '../fields/values.ts'
import { awayOf, onTheWay, openingBalance } from './way.ts'

type Here = Pick<World, 'all' | 'one'>
export interface Credit { /** Both in cents. */ limit: number; owes: number }
export interface Over extends Credit { row: string; currency: string; /** What they owed before. */ was: number; /** The limit itself is raised or taken away: this is what it was. */ raised?: boolean }

/** What was agreed for the year, else what stands on their row. */
export const limitOf = (here: Here, id: string | undefined, currency: string): number | undefined => mostFor(here, id, currency)
/** Everything that stands and is not paid: what was promised to them counts as much as what they have already. */
export function owedBy(here: Here, id: string, currency: string): number {
  const till = tillOf(here), away = awayOf(here, onTheWay(here, dayKey(Date.now()), till))
  return here.all('order').reduce((n, one) => (one.row === id && one.currency === currency && one.state !== 'draft' && one.state !== 'cancelled' ? n + Math.max(0, till.order(one).owes - (away.get(one.id) ?? 0)) : n), 0)
    + here.all('bill').reduce((n, one) => (one.row === id && one.currency === currency && one.way === 'in' && (one.state === 'sent' || one.state === 'paid') && !(one.order && here.one('order', one.order)) ? n + Math.max(0, till.bill(one).owes - (away.get(one.id) ?? 0)) : n), 0)
    + here.all('openingDebt').reduce((n, one) => (one.row === id && one.currency === currency && !one.off ? n + Math.max(0, openingBalance(one) - (away.get(one.id) ?? 0)) : n), 0)
}
export const creditOf = (here: Here, id: string | undefined, currency: string): Credit | undefined => { const limit = limitOf(here, id, currency); return id === undefined || limit === undefined ? undefined : { limit, owes: owedBy(here, id, currency) } }

/** The book as it would stand after these edits. */
export function after(here: Here, step: Pick<Change, 'of' | 'item' | 'now'>[]): Here {
  const laid = new Map(step.map((one) => [`${one.of}/${one.item}`, one]))
  return {
    one: ((of: Kind, id: string) => { const one = laid.get(`${of}/${id}`); return one ? one.now ?? undefined : here.one(of, id) }) as Here['one'],
    all: ((of: Kind) => [...here.all(of).filter((one) => !laid.has(`${of}/${(one as { id: string }).id}`)), ...[...laid.values()].flatMap((one) => (one.of === of && one.now ? [one.now] : []))]) as Here['all'],
  }
}
/** Whom these edits take over their limit. Whoever was over it already and does not owe more by it is not one, and money that comes in never is. */
export function overLimit(here: Here, step: Pick<Change, 'of' | 'item' | 'was' | 'now'>[]): Over | undefined {
  const all = owers(step); if (!all.length) return
  const house = here.one('house', 'house')!.currency
  const currencies = (row: string) => new Set(step.flatMap(({ of, now }) => ((of === 'order' || of === 'bill') && (now as Order | Bill | null)?.row === row ? (now as Order | Bill).currency : [])))
  if (!all.some((id) => limitOf(here, id, house) !== undefined || [...currencies(id)].some((currency) => limitOf(here, id, currency) !== undefined))) return
  const next = after(here, step)
  for (const row of all) {
    const had = limitOf(here, row, house), limit = limitOf(next, row, house)
    if (had !== undefined && (limit === undefined || limit > had) && next.one('row', row)) return { row, currency: house, limit: had, owes: owedBy(here, row, house), was: owedBy(here, row, house), raised: true }
    for (const currency of currencies(row)) {
      const most = limitOf(next, row, currency), was = owedBy(here, row, currency), owes = owedBy(next, row, currency)
      if (most !== undefined && owes > was && owes > most) return { row, currency, limit: most, owes, was }
    }
  }
}
