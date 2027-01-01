// origin: siso build. What is done with goods, written down: they come in, go out for an order, come back, lie somewhere else, are held back or counted.
// Whoever sells calls three of these: `keepFor` when an order is taken, `goOut` when it leaves, `goBack` when it comes back.
import { minorDigits } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { newId, type Batch, type Lots, type Row, type Table, type Trip } from '../base/model.ts'
import { dayKey, num } from '../fields/values.ts'
import { JOINED, nextFirst, pick, round3, runsOut, shelfOf, toReturn, worth, type Part, type Shelf, type Want, type Went } from './lots.ts'
import { sameCode, unnamed, whereAll, type Whereabouts } from './pieces.ts'
import { batchesOf, goodsOf, homeOf, levelOf, lotsOf, piecesOf, rowsThat, standOf, stockOf, tripsOf } from './stock.ts'

/** Why something was not done: too few that may go, nothing of that name here, held back, whose number has to be said, a number that is there already, or no number at all. */
export type No = 'few' | 'gone' | 'held' | 'which' | 'twice' | 'none'
export interface Refused { ok: false; why: No; /** So many could go. */ free?: number }
export interface Done { ok: true; /** What went, batch by batch. */ parts: { batch?: Batch; place?: string; n: number; cents: number }[]; /** What it cost us, in whole cents. Not there when nobody ever said. */ cents?: number }
const no = (why: No, free?: number): Refused => ({ ok: false, why, ...(free === undefined ? {} : { free }) })

interface Here { row: Row; table: Table; shelf?: Shelf }
/** `also`: one that is part of another by now (`goods/same.ts`), for what is still to come back to it. */
function at(box: Box, id: string, also = false): Here | undefined { const row = box.one('row', id), table = row && box.one('table', row.table); if (!row || (row.bin && !(also && row.joined)) || !table || !stockOf(table)) return undefined; const shelf = lotsOf(box, table, row); return { row, table, ...(shelf ? { shelf } : {}) } }
/** Whole cents of what the row says one costs. */
export function costNow(box: Pick<Box, 'one'>, table: Table, row: Row): number | undefined { const field = table.fields.find((one) => one.id === table.stock?.cost), value = field && row.values[field.id]; return field && value !== undefined && value !== null && value !== '' ? Math.round(num(value) * 10 ** minorDigits(field.currency ?? box.one('house', 'house')?.currency ?? 'EUR')) : undefined }
/** Writes trips one after the other, so no two of one thing share a moment. What was only read off rows until now is written down first: a later one never changes which batch an earlier one left. */
function writer(box: Box, { row, shelf }: Here, /** Never before this moment. */ since = 0) {
  let last = Math.max(since - 1, shelf?.last ?? Math.max(0, ...tripsOf(box, row).map((one) => one.at)))
  const put = (trip: Omit<Trip, 'id' | 'row' | 'on' | 'at' | 'by'> & { id?: string; on?: string }) => { const now = last = Math.max(Date.now(), last + 1); return box.put('trip', { id: trip.id ?? newId(), on: dayKey(now), ...clean(trip), batch: trip.batch, row: row.id, at: now, by: box.me }) }
  const many = new Map<string, number>(); for (const one of tripsOf(box, row)) if (one.read && one.order) many.set(one.order, (many.get(one.order) ?? 0) + 1)
  for (const one of shelf?.taken ?? []) { const of = one.loose!.id, n = many.get(of) ?? 0; many.set(of, n + 1); put({ id: `${row.id}.${of}.${n}`, batch: one.batch.id, do: one.n < 0 ? 'out' : 'in', n: Math.abs(one.n), order: of, read: true, on: one.loose!.seen, ...(one.place ? { place: one.place } : {}), ...(one.undoes ? { undoes: one.undoes } : {}) }) }
  return put
}
const clean = <T extends object>(one: T): T => Object.fromEntries(Object.entries(one).filter(([, value]) => value !== undefined && value !== '' || value === 0)) as T
const costOfTrips = (shelf: Shelf, ids: string[]) => { const some = new Set(ids); return shelf.went.filter((one) => some.has(one.id)) }
const doneBy = (box: Box, id: string, ids: string[]): Done => { const shelf = at(box, id, true)!.shelf!, went = costOfTrips(shelf, ids), known = went.length === ids.length && went.every((one) => { const lot = shelf.lots.find((l) => l.batch.id === one.batch.id); return lot?.cents !== undefined || one.batch.cents !== undefined || one.batch.total !== undefined }); return { ok: true, parts: went.map((one) => ({ batch: one.batch, place: one.place, n: Math.abs(one.n), cents: Math.abs(one.cents) })), ...(known ? { cents: went.reduce((n, one) => n + Math.abs(one.cents), 0) } : {}) } }

/** From now on it is kept by batch. What is there now is the first one, at what the row says it cost; without a count there is none of it yet. */
export function byBatch(box: Box, id: string, { by = 'soon', pieces, months }: Partial<Pick<Lots, 'by' | 'pieces' | 'months'>> = {}): void {
  const here = at(box, id); if (!here || here.row.lots) return
  const { row, table } = here, n = Math.max(0, levelOf(box, table, row) ?? 0), now = Math.max(Date.now(), ...(row.slips ?? []).map((one) => one.at + 1), ...box.all('trip').filter((one) => one.row === id).map((one) => one.at + 1)), on = dayKey(now), until = String(row.values[table.stock!.until ?? ''] ?? '').slice(0, 10), cents = costNow(box, table, row), had = Object.fromEntries(rowsThat(box, table, row, on).map((one) => [one.id, one.n]))
  box.together(() => {
    box.patch('row', id, { lots: { by, ...(pieces ? { pieces } : {}), ...(months ? { months } : {}), at: now, on, ...(Object.keys(had).length ? { had } : {}) }, values: row.values })
    const batch = box.put('batch', { id: newId(), row: id, code: '', came: on, first: true, ...(until ? { until } : {}), ...(cents === undefined ? {} : { cents }), by: box.me, at: now })
    box.put('trip', { id: newId(), row: id, batch: batch.id, do: 'in', n: pieces ? Math.floor(n) : n, on, at: now, by: box.me })
  })
}
/** It is only counted again, as many as there are. What was written down of its batches stays. */
export function onlyCount(box: Box, id: string): void {
  const here = at(box, id); if (!here?.shelf) return
  const n = here.shelf.level, on = dayKey(Date.now()), field = here.table.stock!.field, less = round3(rowsThat(box, here.table, here.row, on).reduce((sum, one) => sum + one.n, 0))
  box.patch('row', id, { lots: undefined, slips: undefined, values: { ...here.row.values, [field]: { n, on, at: Date.now(), by: box.me, ...(less ? { less } : {}) } } })
}
export const setRule = (box: Box, id: string, part: Partial<Pick<Lots, 'by' | 'pieces' | 'months'>>) => { const lots = box.one('row', id)?.lots; if (lots) box.patch('row', id, { lots: { ...lots, ...part } }) }

export interface Came { n: number; code?: string; until?: string; from?: string; /** What one cost, in whole cents. */ cents?: number; /** Exact total cost of this initial batch in whole cents (overrides `n * cents`). */ total?: number; came?: string; place?: string; /** The numbers on them, when each has its own. */ codes?: string[]; /** What was ordered and is not here yet still comes. */ rest?: boolean; why?: string; /** The run it was made in. */ order?: string }
/** A delivery. With the same number, day and cost it is more of a batch that is there. */
export function takeIn(box: Box, id: string, { n, code = '', until, from, cents, total, came, place, codes = [], rest, why, order }: Came): Done | Refused {
  const here = at(box, id), size = round3(n); if (!here?.shelf) return no('gone')
  if (!Number.isFinite(size) || !(size > 0) || (cents !== undefined && (!Number.isInteger(cents) || cents < 0)) || (total !== undefined && (!Number.isInteger(total) || total < 0))) return no('none')
  const lots = here.row.lots!, had = new Set(piecesOf(box, here.row).map((one) => sameCode(one.code))), said = codes.map(sameCode).filter(Boolean)
  if (lots.pieces && !Number.isInteger(size)) return no('none')
  if (said.length && (said.length !== size || !lots.pieces)) return no('which')
  if (said.some((one, n) => had.has(one) || said.indexOf(one) !== n)) return no('twice')
  // What is booked first goes first, even when a file brings both in one moment.
  return box.together(() => {
    const put = writer(box, here), day = came || dayKey(Date.now()), same = code && total === undefined && batchesOf(box, here.row).find((one) => one.total === undefined && sameCode(one.code) === sameCode(code) && one.until === (until || undefined) && one.cents === cents && !here.shelf!.lots.find((lot) => lot.batch === one)?.stopped)
    const batch = same || box.put('batch', { id: newId(), row: id, code: code.trim(), came: day, ...(until ? { until } : {}), ...(from?.trim() ? { from: from.trim() } : {}), ...(cents === undefined ? {} : { cents }), ...(total === undefined ? {} : { total }), by: box.me, at: Math.max(Date.now(), ...batchesOf(box, here.row).map((one) => one.at + 1)) })
    const pieces = codes.filter((one) => one.trim()).map((one) => box.put('piece', { id: newId(), row: id, batch: batch.id, code: one.trim(), by: box.me, at: Date.now() }).id)
    const trip = put({ batch: batch.id, do: 'in', n: size, place, order, why, on: day, ...(pieces.length ? { pieces } : {}) }), coming = here.row.coming, left = round3((coming?.n ?? 0) - size)
    if (coming) box.patch('row', id, { coming: rest && left > 0 ? { ...coming, n: left } : undefined })
    return doneBy(box, id, [trip.id])
  })
}

/** So many more of a batch came than was written down, or fewer: the delivery is put right, so what never came was never lost and nobody bought it. Only what
 *  lies there free can be taken off: what is kept for an order, held back or gone stays. Pieces with a number of their own are put right one by one. */
export function recount(box: Box, id: string, batch: string, more: number, why?: string, order?: string): Done | Refused {
  const here = at(box, id), size = round3(Math.abs(more)), lot = here?.shelf?.lots.find((one) => one.batch.id === batch); if (!here?.shelf || !lot) return no('gone')
  if (!Number.isFinite(size) || !(size > 0) || (here.row.lots!.pieces && !Number.isInteger(size))) return no('none')
  if (box.all('piece').some((one) => one.batch === batch)) return no('which')
  if (more > 0) return box.together(() => doneBy(box, id, [writer(box, here)({ batch, do: 'in', n: size, why }).id]))
  if (lot.stopped) return no('held')
  const parts = pick(here.shelf, here.row.lots!.by, { n: size, batch }); if (!parts) return no('few', canGo(here.shelf, undefined, batch, false))
  return box.together(() => { const put = writer(box, here); return doneBy(box, id, parts.map((one) => put({ batch, do: 'in', n: -one.n, place: one.place, order, why }).id)) })
}

export interface Out extends Omit<Want, 'n'> { /** Whom it goes to. */ who?: string; why?: string; /** Which ones, by their id, when each has its own number. */ pieces?: string[]; /** It is gone already, whatever the count says: a thing that is only counted may stand below nothing. */ below?: boolean }
/** So many of one thing go out, for this order: the one door for whoever sells. What was kept for the order goes first, then whatever is next. All of it or nothing.
 *  It works the same for a thing that is only counted. Call it once an order: what stands on the order's own row is not taken off a second time. */
export function goOut(box: Box, id: string, n: number, { order, who, why, pieces = [], batch, place, any, noStopped, below }: Out = {}): Done | Refused {
  const here = at(box, id), size = round3(n); if (!here) return no('gone')
  if (!Number.isFinite(size) || !(size > 0)) return no('none')
  const { row, table, shelf } = here
  if (!shelf) {
    const { level, held } = standOf(box, table, row), own = order ? keptFor(box, id, order) : 0, free = level === undefined ? undefined : any ? level : round3(level - held + own), cents = costNow(box, table, row); if (!below && free !== undefined && size > Math.max(0, free)) return no('few', Math.max(0, free))
    return box.together(() => {
      if (order && own) writer(box, here)({ batch: '', do: 'free', n: Math.min(own, size), order })
      box.patch('row', id, { slips: [...(box.one('row', id)!.slips ?? []), { id: newId(), n: -size, at: stamp(row), by: box.me, ...(why ?? who ? { why: why ?? who } : {}), ...(order ? { order } : {}) }] })
      return { ok: true, parts: [{ n: size, cents: cents === undefined ? 0 : worth(size, cents) }], ...(cents === undefined ? {} : { cents: worth(size, cents) }) } satisfies Done
    })
  }
  if (row.lots!.pieces && !Number.isInteger(size)) return no('none')
  if (batch !== undefined) { const one = shelf.lots.find((each) => each.batch.id === batch); if (!one) return no('gone'); if (one.stopped && (!any || noStopped)) return no('held') }
  let parts: (Part & { pieces?: string[] })[] | null
  if (pieces.length) {
    if (pieces.length !== size || new Set(pieces).size !== pieces.length) return no('which')
    const found = new Map(whereabouts(box, row).map((one) => [one.piece.id, one])), heaps = new Map<string, Part & { pieces: string[] }>()
    for (const each of pieces) {
      const one = found.get(each); if (!one?.here) return no('gone')
      const lot = shelf.lots.find((some) => some.batch.id === one.piece.batch); if (!lot || (batch !== undefined && lot.batch.id !== batch)) return no('gone'); if (lot.stopped && (!any || noStopped)) return no('held')
      const key = `${lot.batch.id} ${one.place}`, had = heaps.get(key); if (had) { had.n += 1; had.pieces.push(each) } else heaps.set(key, { batch: lot.batch, place: one.place, n: 1, pieces: [each] })
    }
    parts = [...heaps.values()]
    if (parts.some((one) => !pick(shelf, row.lots!.by, { n: one.n, batch: one.batch.id, place: one.place, order, any, noStopped }))) return no('few', shelf.free)
  } else parts = pick(shelf, row.lots!.by, { n: size, order, batch, place, any, noStopped })
  if (!parts) {
    // Only a forward customer sale (`order` + `below: true`, non-serialized, no explicit batch) may sell ahead of incoming stock.
    if (!below || !order || pieces.length || batch !== undefined) return no('few', canGo(shelf, order, batch, any, noStopped))
    const avail = canGo(shelf, order, undefined, any, noStopped)
    const taken = avail > 0 ? pick(shelf, row.lots!.by, { n: Math.min(size, avail), order, place, any, noStopped }) ?? [] : []
    const takenQty = round3(taken.reduce((sum, one) => sum + one.n, 0)), shortQty = round3(size - takenQty)
    return box.together(() => {
      const put = writer(box, here), ids = taken.map((one) => put({ batch: one.batch.id, do: 'out', n: one.n, place: one.place, order, who, why }).id)
      if (shortQty > 0) ids.push(put({ batch: '', do: 'out', n: shortQty, place, order, who, why }).id)
      if (order) { const left = Math.min(takenQty, round3(shelf.cells.reduce((sum, one) => sum + (one.kept.get(order) ?? 0), 0))); release(box, id, order, round3(left - taken.reduce((sum, one) => sum + Math.min(one.n, shelf.cells.find((each) => each.batch === one.batch && each.place === one.place)?.kept.get(order) ?? 0), 0))) }
      return doneBy(box, id, ids)
    })
  }
  return box.together(() => {
    const put = writer(box, here), ids = parts.map((one) => put({ batch: one.batch.id, do: 'out', n: one.n, place: one.place, order, who, why, pieces: one.pieces }).id)
    // It got others than were kept for it: those are free again.
    if (order) { const left = Math.min(size, round3(shelf.cells.reduce((sum, one) => sum + (one.kept.get(order) ?? 0), 0))); release(box, id, order, round3(left - parts.reduce((sum, one) => sum + Math.min(one.n, shelf.cells.find((each) => each.batch === one.batch && each.place === one.place)?.kept.get(order) ?? 0), 0))) }
    return doneBy(box, id, ids)
  })
}
const stamp = (row: Row) => { const value = Object.values(row.values).find((one) => !!one && typeof one === 'object' && 'n' in one && 'on' in one) as { at: number } | undefined; return Math.max(Date.now(), (value?.at ?? 0) + 1) }
function canGo(shelf: Shelf, order: string | undefined, batch: string | undefined, any: boolean | undefined, noStopped?: boolean): number {
  return round3(shelf.lots.filter((one) => (batch === undefined || one.batch.id === batch) && (!noStopped || !one.stopped) && (any || (!one.stopped && (batch !== undefined || !one.past)))).reduce((n, one) => n + (any ? one.left : one.left - one.kept + (order ? one.cells.reduce((sum, each) => sum + Math.min(each.left, each.kept.get(order) ?? 0), 0) : 0)), 0))
}
/** What went out for an order comes back, to the batch and the place it left, at the cost it left with. All of it, or so many of one thing. A second time there is nothing left to bring back. */
export function goBack(box: Box, order: string, { row, n, why, place, only, since }: { row?: string; n?: number; why?: string; place?: string; since?: number; /** Of what went, just this. */ only?: (trip: Trip) => boolean } = {}): { n: number; cents: number } {
  const rows = row ? [...new Set([row, homeOf(box, row)])] : [...new Set([...box.all('trip').flatMap((one) => (one.order === order && one.do === 'out' && !one.read ? [one.row] : [])), ...box.all('row').flatMap((one) => (one.slips?.some((slip) => slip.order === order) ? [one.id] : []))])]
  let open = n ?? Infinity, sum = 0, cents = 0
  box.together(() => { for (const id of rows) {
    const here = at(box, id, true); if (!here || !(open > 0)) continue
    // It went while it was only counted: it comes back the same way, whatever it is kept by now.
    const out = round3(-(here.row.slips ?? []).reduce((all, one) => (one.order === order ? all + one.n : all), 0)), some = round3(Math.min(open, out))
    if (some > 0) { box.patch('row', id, { slips: [...here.row.slips!, { id: newId(), n: some, at: stamp(here.row), by: box.me, order, ...(why ? { why } : {}) }] }); open = round3(open - some); sum = round3(sum + some); cents += worth(some, costNow(box, here.table, here.row) ?? 0) }
    if (!here.shelf) continue
    const put = writer(box, at(box, id, true)!, since), ids: string[] = [], trips = tripsOf(box, here.row)
    for (const one of toReturn(only ? trips.filter((each) => each.order !== order || each.do !== 'out' || only(each)) : trips, order, open)) { const still = new Set(whereabouts(box, here.row).filter((each) => !each.here).map((each) => each.piece.id)), pieces = one.trip.pieces?.filter((each) => still.has(each)).slice(-one.n); ids.push(put({ batch: one.trip.batch, do: 'in', n: one.n, place: place ?? one.trip.place, order, why, undoes: one.trip.id, ...(pieces?.length ? { pieces } : {}) }).id); open = round3(open - one.n); sum = round3(sum + one.n) }
    cents -= costOfTrips(at(box, id, true)!.shelf!, ids).reduce((all, one) => all + one.cents, 0)
  }
  // What it was part of another by then goes on to that one, so it never lies where nobody looks.
  for (const id of rows) { const own = box.one('row', id); if (sum > 0 && own?.bin && own.joined) goOver(box, id, homeOf(box, id), joinedAs(id, homeOf(box, id)), { out: why ?? '', into: why ?? '' }) }
  })
  return { n: sum, cents }
}
/** An order that came over from another app: its goods left there, so nothing went out here that could be turned round. They lie on our shelf now all the same, in the batch
 *  that came last. Nothing happens for an order whose goods did go out here, or where each piece has a number of its own. */
export function layBack(box: Box, id: string, order: string, n: number, why: string, since?: number): void {
  const here = at(box, homeOf(box, id)); if (!here || !(n > 0) || here.row.lots?.pieces || here.row.slips?.some((one) => one.order === order) || tripsOf(box, here.row).some((one) => one.order === order && one.do === 'out')) return
  if (!here.shelf) { box.patch('row', here.row.id, { slips: [...here.row.slips ?? [], { id: newId(), n, at: stamp(here.row), by: box.me, why }] }); return }
  const last = box.all('batch').reduce<Batch | undefined>((most, one) => (one.row === here.row.id && (!most || one.came > most.came || (one.came === most.came && one.at > most.at)) ? one : most), undefined)
  if (last) writer(box, here, since)({ batch: last.id, do: 'in', n, why }); else takeIn(box, here.row.id, { n, why })
}
/** One entry, turned round by another: some that went by mistake come back. */
export function turnBack(box: Box, id: string): boolean {
  const trip = box.one('trip', id), here = trip && at(box, trip.row); if (!trip || !here?.shelf || trip.do !== 'out') return false
  const back = tripsOf(box, here.row).reduce((n, one) => (one.undoes === id && one.do === 'in' ? n + one.n : n), 0), n = round3(trip.n - back); if (n <= 0) return false
  box.together(() => writer(box, here)({ batch: trip.batch, do: 'in', n, place: trip.place, order: trip.order, undoes: id, ...(trip.pieces ? { pieces: trip.pieces } : {}), ...(trip.read ? { read: true } : {}) })); return true
}

/** So many are spoken for by an order: here still, and nobody else's. Asked again with another number, that is the number. */
export function keepFor(box: Box, id: string, n: number, order: string, { batch, place, any }: Pick<Want, 'batch' | 'place' | 'any'> = {}): Done | Refused {
  const here = at(box, id), size = round3(n); if (!here) return no('gone')
  if (size < 0 || !Number.isFinite(size)) return no('none')
  const own = keptFor(box, id, order), more = round3(size - own)
  if (more <= 0) { release(box, id, order, -more); return { ok: true, parts: [] } }
  if (!here.shelf) {
    const { level, held } = standOf(box, here.table, here.row), waits = rowsThat(box, here.table, here.row, dayKey(Date.now()), true).find((one) => one.id === order)?.n ?? 0, free = level === undefined ? undefined : round3(level - held + Math.max(0, -waits - own)); if (free !== undefined && more > free) return no('few', Math.max(0, free))
    box.together(() => writer(box, here)({ batch: '', do: 'keep', n: more, order })); return { ok: true, parts: [{ n: more, cents: 0 }] }
  }
  const parts = pick(here.shelf, here.row.lots!.by, { n: more, batch, place, any }); if (!parts) return no('few', canGo(here.shelf, undefined, batch, false))
  box.together(() => { const put = writer(box, here); for (const one of parts) put({ batch: one.batch.id, do: 'keep', n: one.n, place: one.place, order }) })
  return { ok: true, parts: parts.map((one) => ({ ...one, cents: 0 })) }
}
export function keptFor(box: Box, id: string, order: string): number {
  const here = at(box, id); if (!here) return 0
  return here.shelf ? round3(here.shelf.cells.reduce((n, one) => n + (one.kept.get(order) ?? 0), 0)) : round3(Math.max(0, tripsOf(box, here.row).reduce((n, one) => (one.order !== order ? n : one.do === 'keep' ? n + one.n : one.do === 'free' ? n - one.n : n), 0)))
}
/** An order lets go of what was kept for it: all of it, or so many. */
export function release(box: Box, id: string, order: string, n = Infinity): void {
  const here = at(box, id); let open = Math.min(n, keptFor(box, id, order)); if (!here || !(open > 0)) return
  box.together(() => {
    const put = writer(box, here); if (!here.shelf) { put({ batch: '', do: 'free', n: open, order }); return }
    for (const one of [...here.shelf.cells].sort((a, z) => nextFirst(here.row.lots!.by)(z.batch, a.batch))) { const some = round3(Math.min(open, one.kept.get(order) ?? 0)); if (some > 0) { put({ batch: one.batch.id, do: 'free', n: some, place: one.place, order }); open = round3(open - some) } }
  })
}

/** To another place. It stays the same batch, and what is kept for an order stays where it is. */
export function moveTo(box: Box, id: string, batch: string, n: number, from: string, to: string, pieces: string[] = []): Done | Refused {
  const here = at(box, id), size = round3(n), cell = here?.shelf?.cells.find((one) => one.batch.id === batch && one.place === from), there = to.trim(); if (!here?.shelf || !cell) return no('gone')
  if (!Number.isFinite(size) || !(size > 0) || there === from) return no('none')
  const free = round3(Math.max(0, cell.left - [...cell.kept.values()].reduce((sum, one) => sum + one, 0))); if (size > free) return no('few', free)
  const own = whereabouts(box, here.row).filter((one) => one.here && one.piece.batch === batch && one.place === from).map((one) => one.piece.id), known = pieces.length ? pieces : size === own.length ? own : []
  if (own.length && (known.length !== size || new Set(known).size !== size || known.some((one) => !own.includes(one)))) return no('which')
  box.together(() => writer(box, here)({ batch, do: 'move', n: size, place: from, to: there, ...(known.length ? { pieces: known } : {}) }))
  return { ok: true, parts: [{ batch: cell.batch, place: there, n: size, cents: 0 }] }
}
/** Somebody counted what lies of one batch in one place. `slip`: the count it belongs to. */
export function countBatch(box: Box, id: string, batch: string, place: string, found: number, slip?: string): Done | Refused {
  const here = at(box, id), one = here?.shelf?.lots.find((each) => each.batch.id === batch), n = round3(found); if (!here?.shelf || !one) return no('gone')
  if (!Number.isFinite(n) || !(n >= 0) || (here.row.lots!.pieces && !Number.isInteger(n))) return no('none')
  const left = one.cells.find((each) => each.place === place)?.left ?? 0
  // What is short has been taken from what is found now, or it would be taken again.
  return box.together(() => { const trip = writer(box, here)({ batch, do: 'count', n: round3(n - left + here.shelf!.short), found: n, place, order: slip }); return doneBy(box, id, [trip.id]) })
}
/** Held back: it is here and not for sale. Whoever has some already is in `reached`. */
export const stopBatch = (box: Box, id: string, batch: string, why: string) => { const here = at(box, id); if (here?.shelf?.lots.some((one) => one.batch.id === batch && !one.stopped)) box.together(() => writer(box, here)({ batch, do: 'stop', n: 0, why: why.trim() })) }
export const freeBatch = (box: Box, id: string, batch: string) => { const here = at(box, id); if (here?.shelf?.lots.some((one) => one.batch.id === batch && one.stopped)) box.together(() => writer(box, here)({ batch, do: 'go', n: 0 })) }
/** What one cost after all. What is left is worth that from now on, and what went cost it too: the difference is given back, by both. */
export function costAfterAll(box: Box, id: string, batch: string, cents: number): { left: number; gone: number } | Refused {
  const here = at(box, id), one = here?.shelf?.lots.find((each) => each.batch.id === batch); if (!here || !one) return no('gone')
  if (!Number.isInteger(cents) || cents < 0) return no('none')
  box.together(() => writer(box, here)({ batch, do: 'cost', n: 0, cents }))
  const now = at(box, id)!.shelf!.lots.find((each) => each.batch.id === batch)!; return { left: now.value - one.value, gone: now.spent - one.spent }
}
/** Says which pieces it was that went out without a word. */
export function nameThem(box: Box, trip: string, pieces: string[], who?: string): boolean {
  const out = box.one('trip', trip), here = out && at(box, out.row); if (!out || !here?.shelf || !pieces.length) return false
  const open = unnamed(tripsOf(box, here.row)).find((one) => one.trip.id === trip), can = new Set(whereabouts(box, here.row).filter((one) => one.here && one.piece.batch === out.batch).map((one) => one.piece.id))
  if (!open || pieces.length > open.n || new Set(pieces).size !== pieces.length || pieces.some((one) => !can.has(one))) return false
  box.together(() => writer(box, here)({ batch: out.batch, do: 'name', n: 0, pieces, undoes: trip, who })); return true
}
/** Numbers for pieces that lay there before each had one. */
export function numberThem(box: Box, id: string, batch: string, place: string, codes: string[]): Done | Refused {
  const here = at(box, id), cell = here?.shelf?.cells.find((one) => one.batch.id === batch && one.place === place), all = here ? whereabouts(box, here.row) : [], said = codes.map(sameCode); if (!here || !cell || !here.row.lots!.pieces) return no('gone')
  if (!said.length || said.some((one) => !one)) return no('none')
  if (said.some((one, n) => said.indexOf(one) !== n || all.some((each) => sameCode(each.piece.code) === one))) return no('twice')
  const free = cell.left - all.filter((one) => one.here && one.piece.batch === batch && one.place === place).length; if (said.length > free) return no('few', Math.max(0, free))
  box.together(() => { const pieces = codes.map((code) => box.put('piece', { id: newId(), row: id, batch, code: code.trim(), by: box.me, at: Date.now() }).id); writer(box, here)({ batch, do: 'count', n: 0, found: cell.left, place, pieces }) })
  return { ok: true, parts: [] }
}

export const whereabouts = (box: Pick<Box, 'one' | 'all'>, row: Row): Whereabouts[] => whereAll(piecesOf(box, row), tripsOf(box, row), row.lots?.months)
/** Where a batch went: every order and row that got some of it and still has it. What a recall asks first. */
export function reached(shelf: Shelf, batch: string): Went[] {
  const back = new Map<string, number>(); for (const one of shelf.went) if (one.n > 0 && one.undoes) back.set(one.undoes, (back.get(one.undoes) ?? 0) + one.n)
  return shelf.went.flatMap((one) => { const n = round3(one.n + (back.get(one.id) ?? 0)); return one.batch.id === batch && one.n < 0 && one.trip?.do !== 'count' && one.trip?.do !== 'in' && n < 0 ? [{ ...one, n }] : [] })
}
/** Which batches something left for an order or a row, over everything that is kept by batch. */
export function wentFor(box: Box, order: string): { row: Row; went: Went[] }[] {
  const rows = new Set(box.all('trip').flatMap((one) => (one.order === order ? [one.row] : []))), on = box.one('row', order)
  for (const table of on ? box.all('table') : []) for (const move of stockOf(table)?.moves ?? []) if (move.table === on!.table) for (const id of [on!.values[move.link]].flat()) if (typeof id === 'string') rows.add(id)
  return [...rows].flatMap((id) => { const here = at(box, id), went = here?.shelf?.went.filter((one) => one.order === order) ?? []; return here && went.length ? [{ row: here.row, went }] : [] })
}
/** What of a table is past its day or will be soon, the soonest first. */
export const soonOver = (box: Box, table: Table, today = dayKey(Date.now())) => box.all('row').flatMap((row) => { const shelf = row.table === table.id && !row.bin ? lotsOf(box, table, row, today) : undefined; return shelf ? runsOut(shelf, today).map((lot) => ({ row, lot })) : [] }).sort((a, z) => a.lot.batch.until!.localeCompare(z.lot.batch.until!))
/** May this be written down? Goods that are not there cannot go. */
export function holds(box: Pick<Box, 'one' | 'all'>, trip: Trip): boolean {
  const row = box.one('row', trip.row), table = row && box.one('table', row.table); if (!row || !table || !Number.isFinite(trip.n) || (trip.n < 0 && trip.do !== 'count' && (trip.do !== 'in' || !!trip.undoes))) return false
  if (trip.batch === '') {
    if (trip.do === 'keep' || trip.do === 'free') return true
    // Only a forward customer sale (`out`) or a return of an oversold sale (`in` + `undoes`) may move without a physical batch yet.
    if (trip.do === 'out' && trip.n > 0 && !!trip.order && !!box.one('order', trip.order)) return true
    if (trip.do === 'in' && trip.n > 0 && !!trip.order && !!trip.undoes) return true
    return false
  }
  const batch = box.one('batch', trip.batch); if (!batch || batch.row !== trip.row || (trip.cents !== undefined && !(Number.isInteger(trip.cents) && trip.cents >= 0))) return false
  if (trip.pieces?.some((id) => box.one('piece', id)?.batch !== trip.batch)) return false
  if (trip.read || !row.lots || trip.at < row.lots.at || (trip.n >= 0 ? !['out', 'move', 'keep'].includes(trip.do) : trip.do === 'count')) return true
  const cell = shelfOf({ ...goodsOf(box, table, row) }).cells.find((one) => one.batch.id === trip.batch && one.place === (trip.place ?? '')); return !!cell && cell.left >= Math.abs(trip.n)
}

/** The word both halves of such a pair stand under. */
export const joinedAs = (from: string, to: string) => `${JOINED}${from}.${to}`
/** Everything that lies of one thing is another one's from now on: a pair of moves, out of the one and into the other, batch by batch, each with its own cost, its own day and
 *  its own place. What it is all worth is the same to the cent before and after. `order` is what both halves name. */
export function goOver(box: Box, from: string, to: string, order: string, why: { out: string; into: string }): Done | Refused {
  const one = at(box, from, true), two = at(box, to); if (!one || !two || from === to) return no('gone')
  const n = levelOf(box, one.table, one.row) ?? 0; if (n < 0 || one.shelf?.short) return no('few', 0)
  if (!n) return { ok: true, parts: [] }
  if (one.shelf?.kept || (!one.shelf && standOf(box, one.table, one.row).held > 0)) return no('held')
  if (!!one.row.lots?.pieces !== !!two.row.lots?.pieces && (one.row.lots?.pieces || two.row.lots?.pieces)) return no('which')
  const cents = costNow(box, one.table, one.row)
  if (!one.shelf && !two.shelf && cents === costNow(box, two.table, two.row)) return box.together(() => {
    for (const [row, some, words] of [[one.row, -n, why.out], [two.row, n, why.into]] as const) box.patch('row', row.id, { slips: [...(row.slips ?? []), { id: newId(), n: some, at: stamp(row), by: box.me, why: words, order, count: true }] })
    return { ok: true, parts: [{ n, cents: cents === undefined ? 0 : worth(n, cents) }] } satisfies Done
  })
  return box.together(() => {
    // Two costs beside each other can only be told apart by batch.
    byBatch(box, to, { by: one.row.lots?.by ?? 'first' }); byBatch(box, from, { by: two.row.lots?.by ?? 'first' })
    const out = at(box, from, true)!, into = at(box, to)!, all = whereabouts(box, out.row).filter((each) => each.here), put = writer(box, out), take = writer(box, into), went: string[] = []
    for (const lot of out.shelf!.lots) {
      const cells = lot.cells.filter((each) => each.left > 0), { batch } = lot; if (!cells.length) continue
      const { code, came, until, from: who } = batch, fresh = box.put('batch', { id: newId(), row: to, code, came, ...(until ? { until } : {}), ...(who ? { from: who } : {}), ...(lot.cents === undefined ? {} : { cents: lot.cents }), by: box.me, at: Date.now() })
      const inCell = (place: string) => all.filter((each) => each.piece.batch === batch.id && each.place === place), named = new Map(cells.flatMap((cell) => inCell(cell.place).map((each) => [each.piece.id, box.put('piece', { id: newId(), row: to, batch: fresh.id, code: each.piece.code, ...(each.piece.own ? { own: each.piece.own } : {}), by: box.me, at: Date.now() }).id] as const)))
      for (const cell of cells) { const own = inCell(cell.place).map((each) => each.piece.id); went.push(put({ batch: batch.id, do: 'out', n: cell.left, place: cell.place, order, why: why.out, ...(own.length ? { pieces: own } : {}) }).id) }
      take({ batch: fresh.id, do: 'in', n: round3(cells.reduce((sum, cell) => sum + cell.left, 0)), place: cells[0]!.place, order, why: why.into, ...(named.size ? { pieces: [...named.values()] } : {}) })
      for (const cell of cells.slice(1)) { const own = inCell(cell.place).map((each) => named.get(each.piece.id)!); take({ batch: fresh.id, do: 'move', n: cell.left, place: cells[0]!.place, to: cell.place, ...(own.length ? { pieces: own } : {}) }) }
      if (lot.stopped) take({ batch: fresh.id, do: 'stop', n: 0, ...(lot.stopped.why ? { why: lot.stopped.why } : {}) })
    }
    return doneBy(box, from, went)
  })
}
/** And back again: what came over goes out of the one, and lies in the other where and as it lay. Only while all of it is still there (`mayPart` in `goods/same.ts`). */
export function comeApart(box: Box, from: string, to: string, order: string, why: { out: string; into: string }): void {
  box.together(() => {
    for (const [id, words] of [[to, why.out], [from, why.into]] as const) { const row = box.one('row', id)!, n = round3((row.slips ?? []).reduce((sum, one) => (one.order === order ? sum + one.n : sum), 0)); if (n) box.patch('row', id, { slips: [...row.slips!, { id: newId(), n: -n, at: stamp(row), by: box.me, why: words, order, count: true }] }) }
    const two = at(box, to), came = new Set(two ? tripsOf(box, two.row).flatMap((one) => (one.order === order && one.do === 'in' ? [one.batch] : [])) : []); if (!two?.shelf || !came.size) return
    const put = writer(box, two), here = whereabouts(box, two.row)
    for (const cell of two.shelf.cells) if (came.has(cell.batch.id) && cell.left > 0) { const own = here.filter((one) => one.here && one.piece.batch === cell.batch.id && one.place === cell.place).map((one) => one.piece.id); put({ batch: cell.batch.id, do: 'out', n: cell.left, place: cell.place, order, why: why.out, ...(own.length ? { pieces: own } : {}) }) }
    const one = at(box, from, true); if (!one?.shelf) return
    const back = writer(box, one); for (const { trip, n } of toReturn(tripsOf(box, one.row), order, Infinity)) back({ batch: trip.batch, do: 'in', n, place: trip.place, order, undoes: trip.id, why: why.into, ...(trip.pieces ? { pieces: trip.pieces } : {}) })
  })
}
