// origin: siso build. What an order does to the shelf: confirmed, its goods are kept for it; handed over, they leave, batch by batch where a
// thing is kept that way (`stock/goods.ts`); and what comes back lies where it lay before.
import type { Box } from '../base/box.ts'
import { same } from '../base/merge.ts'
import type { Order, OrderLine, Trip } from '../base/model.ts'
import { flattenSet, flattenSetList } from '../making/recipe.ts'
import { goBack, goOut, keepFor, keptFor, layBack, release, whereabouts } from '../stock/goods.ts'
import { round3 } from '../stock/lots.ts'
import { homeOf, levelOf, stockOf } from '../stock/stock.ts'
import type { Stop } from './order.ts'

/** The row its goods are by now (`goods/same.ts`): the paper goes on saying what was ordered. */
const on = (box: Pick<Box, 'one'>, line: Pick<OrderLine, 'stock'>): string => homeOf(box, line.stock ?? '')
const rowShelved = (box: Pick<Box, 'one'>, id: string): boolean => { const row = box.one('row', homeOf(box, id)); return !!row && !row.bin && !!stockOf(box.one('table', row.table)) }
/** What each set in these lines is made of now, written on the line as it is confirmed or sold: a recipe that is changed later does not change what comes back. What stood there from an earlier time, or from another product, goes. Nothing when no line changes. */
export function stampLines(box: Pick<Box, 'one' | 'all'>, lines: OrderLine[]): OrderLine[] | undefined {
  let changed = false
  const next = lines.map((line) => {
    const row = line.stock && !line.pieces?.length ? box.one('row', homeOf(box, line.stock)) : undefined, parts = row && !row.bin && row.make?.as === 'set' ? flattenSetList(box, row.id) : []
    if (same(parts, line.parts ?? [])) return line
    changed = true
    const { parts: _had, ...bare } = line
    return parts.length ? { ...bare, parts } : bare
  })
  return changed ? next : undefined
}
/** Shelved rows and quantities a line takes (per-unit snapshot `line.parts`, live `set` recipe, or the row itself). */
export function lineParts(box: Pick<Box, 'one' | 'all'>, line: OrderLine, count = line.count): { row: string; n: number }[] {
  if (!(count > 0)) return []
  if (line.parts?.length) return line.parts.flatMap((part) => { const id = homeOf(box, part.row), n = round3(part.n * count); return n > 0 && rowShelved(box, id) ? [{ row: id, n }] : [] })
  if (!line.stock) return []
  const id = on(box, line), row = box.one('row', id)
  if (!row || row.bin) return []
  if (row.make?.as === 'set' && row.make.parts.length) return [...flattenSet(box, row.id)].flatMap(([partId, perUnit]) => { const n = round3(perUnit * count); return n > 0 && rowShelved(box, partId) ? [{ row: partId, n }] : [] })
  return stockOf(box.one('table', row.table)) ? [{ row: id, n: count }] : []
}
export const shelved = (box: Pick<Box, 'one' | 'all'>, line: OrderLine) => lineParts(box, line, 1).length > 0
const vi = (box: Box) => box.one('house', 'house')?.lang === 'vi'
/** How many of each thing, also where two lines name the same one. */
function named(box: Box, order: Order): Map<string, number> {
  const all = new Map<string, number>()
  for (const line of order.lines) for (const part of lineParts(box, line)) all.set(part.row, round3((all.get(part.row) ?? 0) + part.n))
  return all
}
/** Whether this sale may be handed over before incoming stock arrives (buy-for-sale linked purchase or shop sell-ahead policy). */
export const canSellAhead = (box: Pick<Box, 'one' | 'all'>, order: Order): boolean =>
  Boolean(order.sellAhead || box.one('house', 'house')?.sellingPolicy?.sellAhead || box.all('buy').some((b) => b.order === order.id && b.state !== 'off'))
/** Why it cannot leave: a batch cannot lie below nothing unless selling ahead for a purchase, and what somebody's role does not show them would stay on the shelf unnoticed. */
export function short(box: Box, order: Order): Stop | undefined {
  if (order.lines.some((line) => (line.stock && !box.one('row', line.stock)) || (line.parts?.some((part) => !box.one('row', part.row)))) && box.one('person', box.me)?.roles?.length) return 'unseen'
  if (chosen(box, order).some((line) => line.pieces!.length !== line.count || lying(box, line).some((one) => !one?.here))) return 'shelf'
  if (canSellAhead(box, order)) return undefined
  return [...named(box, order)].some(([id, n]) => { const row = box.one('row', id)!; return row.lots && (levelOf(box, box.one('table', row.table)!, row) ?? 0) < n }) ? 'shelf' : undefined
}
/** Everything something is kept of for this order, also what was taken out of it since. */
const keptOf = (box: Box, order: Order): Set<string> => new Set([...named(box, order).keys(), ...box.all('trip').flatMap((one) => (one.order === order.id && one.do === 'keep' ? [one.row] : []))])
/** The lines that say which ones they are: each of those goes as itself, and no other in its place (`stock/own.ts`). */
const chosen = (box: Box, order: Order) => order.lines.filter((line) => line.count > 0 && !!line.pieces?.length && shelved(box, line))
const rest = (box: Box, order: Order) => named(box, { ...order, lines: order.lines.filter((line) => !line.pieces?.length) })
const lying = (box: Box, line: OrderLine) => { const all = new Map(whereabouts(box, box.one('row', line.stock)!).map((one) => [one.piece.id, one])); return line.pieces!.map((id) => all.get(id)) }
/** As many as there are, when there are not enough. What is not in it any more is free again. */
export function keep(box: Box, order: Order): void {
  const now = named(box, order); for (const id of keptOf(box, order)) if (!now.has(id)) release(box, id, order.id)
  for (const line of chosen(box, order)) for (const one of lying(box, line)) if (one?.here) keepFor(box, on(box, line), keptFor(box, on(box, line), order.id) + 1, order.id, { batch: one.piece.batch, place: one.place, any: true })
  const own = new Map<string, number>(); for (const line of chosen(box, order)) own.set(on(box, line), (own.get(on(box, line)) ?? 0) + line.count)
  for (const [id, some] of rest(box, order)) { const n = some + (own.get(id) ?? 0); const done = keepFor(box, id, n, order.id); if (!done.ok && done.why === 'few' && done.free) keepFor(box, id, keptFor(box, id, order.id) + done.free, order.id) }
}
export function letGo(box: Box, order: Order): void { for (const id of keptOf(box, order)) release(box, id, order.id) }
/** It is handed over, so it is gone, whatever was kept for somebody else: what is only counted may then stand below nothing, and says that a count is wrong. */
export function leave(box: Box, order: Order): void {
  const part = { order: order.id, who: order.who, why: `${vi(box) ? 'Đơn' : 'Order'} ${order.number}` }
  for (const line of chosen(box, order)) goOut(box, on(box, line), line.count, { ...part, pieces: line.pieces, any: true })
  for (const [id, n] of rest(box, order)) if (!goOut(box, id, n, part).ok) goOut(box, id, n, { ...part, any: true, below: true })
}
export function putBack(box: Box, order: Order, lines: { line: string; count: number }[], since?: number): void {
  const own = new Set(order.lines.flatMap((one) => one.pieces ?? [])), has = (trip: Trip, all: Iterable<string>) => { const ids = new Set(all); return !!trip.pieces?.some((id) => ids.has(id)) }
  const why = `${vi(box) ? 'Trả lại, đơn' : 'Came back, order'} ${order.number}`
  for (const { line, count } of lines) {
    const one = order.lines.find((each) => each.id === line); if (!one) continue
    if (one.parts?.length) {
      for (const part of lineParts(box, one, count)) if (!goBack(box, order.id, { since, row: part.row, n: part.n, why }).n) layBack(box, part.row, order.id, part.n, why, since)
      continue
    }
    if (shelved(box, one) && !goBack(box, order.id, { since, row: one.stock, n: count, why, ...(own.size ? { only: (trip: Trip) => (one.pieces?.length ? has(trip, one.pieces) : !has(trip, own)) } : {}) }).n) layBack(box, one.stock!, order.id, count, why, since)
  }
}
