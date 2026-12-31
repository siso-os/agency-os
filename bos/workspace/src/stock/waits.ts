// origin: siso build. What was sold and whose cost nobody knows yet: the goods are still to come, or they came in without a price. The sale that waits
// longest stands first, for it is the one that keeps a month from being right. Read from the shelf as it stands, nothing is kept here. No price is said. Pure.
import type { World } from '../base/line.ts'
import type { Row } from '../base/model.ts'
import { dayKey } from '../fields/values.ts'
import { round3 } from './lots.ts'
import { lotsOf, stockOf } from './stock.ts'

/** `goods`: gone before any came. `price`: they came, and what they cost was never typed. */
export interface Waits { key: string; row: string; order: string; day: string; n: number; is: 'goods' | 'price'; /** The purchase it came with, or a draft that would bring it. */ buy?: string }

export function waitsOf(here: Pick<World, 'all' | 'one'>): Waits[] {
  const buys = here.all('buy'), cameWith = new Map(buys.flatMap((one) => (one.state === 'in' ? one.lines.flatMap((line) => (line.batch ? [[line.batch, one.id] as const] : [])) : [])))
  const drafts = new Map(buys.flatMap((one) => (one.state === 'draft' ? one.lines.map((line) => [line.stock, one.id] as const) : [])))
  const some = here.all('table').flatMap((table) => (stockOf(table) ? here.all('row').filter((row) => row.table === table.id && row.lots).flatMap((row) => ofRow(here, row, cameWith, drafts)) : []))
  return some.sort((a, z) => a.day.localeCompare(z.day) || (a.key < z.key ? -1 : 1))
}
function ofRow(here: Pick<World, 'all' | 'one'>, row: Row, cameWith: ReadonlyMap<string, string>, drafts: ReadonlyMap<string, string>): Waits[] {
  const shelf = lotsOf(here as World, here.one('table', row.table), row); if (!shelf) return []
  /** The day it was sold, as the profit says it: when it was handed over. */
  const dayOf = (id: string, left: string) => { const over = here.one('order', id)?.steps.findLast((one) => one.to === 'over')?.at; return over === undefined ? left : dayKey(over) }
  const buyOf = (id: string | undefined) => (id ? { buy: id } : {}), open = shelf.open.flatMap(({ trip, n }): Waits[] => (trip.order ? [{ key: `${trip.id}/open`, row: row.id, order: trip.order, day: dayOf(trip.order, trip.on), n, is: 'goods', ...buyOf(drafts.get(row.id)) }] : []))
  const priceless = new Set(shelf.lots.flatMap((one) => (one.cents === undefined && one.batch.total === undefined ? [one.batch.id] : []))), back = new Map<string, number>()
  if (!priceless.size) return open
  for (const one of shelf.went) if (one.undoes && one.n > 0) back.set(one.undoes, round3((back.get(one.undoes) ?? 0) + one.n))
  return [...open, ...shelf.went.flatMap((one): Waits[] => {
    const n = round3(-one.n - (back.get(one.id) ?? 0)); if (one.n >= 0 || n <= 0 || !one.order || !here.one('order', one.order) || !priceless.has(one.batch.id)) return []
    return [{ key: one.id, row: row.id, order: one.order, day: dayOf(one.order, one.trip?.on ?? one.loose?.seen ?? ''), n, is: 'price', ...buyOf(cameWith.get(one.batch.id)) }]
  })]
}
