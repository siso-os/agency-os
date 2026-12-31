// origin: a partner's rules, taken over as code and set on the box. One piece that is not sold as new: shown in the shop, opened, or used. It lies in a
// batch of its own that is held back, so no other sale ever takes it, and it is sold only as itself. Without a price it is known and not offered.
import type { Box } from '../base/box.ts'
import { same } from '../base/merge.ts'
import { newId, type OwnIs, type OwnPiece, type Row, type Serial } from '../base/model.ts'
import { dayKey } from '../fields/values.ts'
import { byBatch, whereabouts, type Refused } from './goods.ts'
import { sameCode } from './pieces.ts'
import { lotsOf, piecesOf, stockOf, tripsOf } from './stock.ts'

type Here = Pick<Box, 'one' | 'all'>
export const OWN_IS: OwnIs[] = ['shown', 'opened', 'used']
/** So many pictures of one piece. */
export const SHOTS = 6
/** A piece of its own that lies here and nobody has spoken for. `cents`: without one it is not for sale. */
export interface OwnOne { piece: Serial; own: OwnPiece; row: Row; place: string; free: boolean }
export function ownIn(here: Here, row: Row): OwnOne[] {
  const own = row.lots ? piecesOf(here, row).filter((one) => one.own) : []; if (!own.length) return []
  const table = here.one('table', row.table), shelf = table && lotsOf(here, table, row), at = new Map(whereabouts(here, row).map((one) => [one.piece.id, one]))
  return own.flatMap((piece) => { const one = at.get(piece.id), cell = shelf?.cells.find((each) => each.batch.id === piece.batch && each.place === one?.place); return one?.here && cell && cell.left > 0 ? [{ piece, own: piece.own!, row, place: one.place, free: ![...cell.kept.values()].some((n) => n > 0) }] : [] })
}
/** All of those that can be sold now. */
export function ownForSale(here: Here): OwnOne[] {
  const rows = new Set(here.all('piece').flatMap((one) => (one.own?.cents === undefined ? [] : [one.row])))
  return [...rows].flatMap((id) => { const row = here.one('row', id); return row && !row.bin ? ownIn(here, row).filter((one) => one.free && one.own.cents !== undefined) : [] })
}
/** "KT-01/2": what it is called when nobody gives it a number. */
export function nextCode(here: Here, row: Row, lead = 'S'): string { const had = new Set(piecesOf(here, row).map((one) => sameCode(one.code))); for (let n = 1; ; n += 1) { const code = `${lead}-${n}`; if (!had.has(sameCode(code))) return code } }

export interface Mark { is: OwnIs; fault?: string; photos?: string[]; cents?: number; months?: number; /** One that has its number already. */ piece?: string; /** The number it gets, else we give it one. */ code?: string; place?: string }
const tidy = ({ is, fault, photos, cents, months }: Mark) => ({ is, ...(fault?.trim() ? { fault: fault.trim().slice(0, 400) } : {}), ...(photos?.length ? { photos: photos.slice(0, SHOTS) } : {}), ...(cents === undefined ? {} : { cents }), ...(months ? { months } : {}) })
const wrongMark = ({ cents, months }: Pick<Mark, 'cents' | 'months'>) => (cents !== undefined && (!Number.isSafeInteger(cents) || cents <= 0)) || (months !== undefined && (!Number.isInteger(months) || months < 0 || months > 120))
/** From now on one of those that lie there is a piece of its own. There are as many as before, and one fewer to sell as new. */
export function markOwn(box: Box, id: string, mark: Mark): Refused | Serial {
  const row = box.one('row', id), table = row && box.one('table', row.table); if (!row || row.bin || !stockOf(table)) return { ok: false, why: 'gone' }
  if (wrongMark(mark)) return { ok: false, why: 'none' }
  if (mark.code && !mark.piece && piecesOf(box, row).some((one) => sameCode(one.code) === sameCode(mark.code!))) return { ok: false, why: 'twice' }
  let made: Serial | undefined, why: Refused['why'] = 'few'
  // Kept by batch first, so that one of them can lie apart from the others.
  box.together(() => {
    if (!row.lots) byBatch(box, id, {})
    const now = box.one('row', id)!, shelf = lotsOf(box, table!, now); if (!shelf) return
    const known = mark.piece ? whereabouts(box, now).find((one) => one.piece.id === mark.piece) : undefined
    if (mark.piece && (!known?.here || known.piece.own)) { why = known?.piece.own ? 'twice' : 'gone'; return }
    // What has a number of its own is not taken by accident for one that has none.
    const named = new Map<string, number>(); for (const one of whereabouts(box, now)) if (one.here) { const key = `${one.piece.batch} ${one.place}`; named.set(key, (named.get(key) ?? 0) + 1) }
    const from = shelf.cells.find((one) => (known ? one.batch.id === known.piece.batch && one.place === known.place : (mark.place === undefined || one.place === mark.place) && !shelf.lots.find((lot) => lot.batch === one.batch)?.stopped && one.left - (named.get(`${one.batch.id} ${one.place}`) ?? 0) >= 1) && one.left - [...one.kept.values()].reduce((n, each) => n + each, 0) >= 1); if (!from) return
    let at = Math.max(Date.now(), shelf.last + 1); const by = box.me, on = dayKey(at), lot = shelf.lots.find((one) => one.batch === from.batch)!, place = from.place ? { place: from.place } : {}, put = (part: { batch: string; do: 'in' | 'stop'; n: number; pieces?: string[]; why?: string; place?: string }) => box.put('trip', { id: newId(), row: id, on, at: at++, by, ...part })
    const code = known?.piece.code ?? (mark.code?.trim() || nextCode(box, now)), piece = known?.piece.id ?? newId(), { cents: _cents, id: _id, first: _first, ...was } = from.batch
    const batch = box.put('batch', { ...was, id: newId(), code, by, at, ...(lot.cents === undefined ? {} : { cents: lot.cents }) })
    put({ batch: from.batch.id, do: 'in', n: -1, ...place, ...(known ? { pieces: [piece] } : {}) })
    const own: OwnPiece = { ...tidy(mark), by, at: Date.now() }
    made = known ? box.put('piece', { ...known.piece, batch: batch.id, own }) : box.put('piece', { id: piece, row: id, batch: batch.id, code, by, at: Date.now(), own })
    put({ batch: batch.id, do: 'in', n: 1, pieces: [piece], ...place }); put({ batch: batch.id, do: 'stop', n: 0, why: box.one('house', 'house')?.lang === 'vi' ? 'Chỉ bán riêng chiếc này' : 'Sold only as itself' })
  })
  return made ?? { ok: false, why }
}
/** What is said of it: another price, another picture. One that is sold stays as it was sold. */
export function changeOwn(box: Box, id: string, part: Partial<Omit<Mark, 'piece' | 'code' | 'place'>>): boolean {
  const piece = box.one('piece', id), row = piece && box.one('row', piece.row); if (!piece?.own || !row || wrongMark(part) || !ownIn(box, row).some((one) => one.piece.id === id)) return false
  box.put('piece', { ...piece, own: { ...tidy({ ...piece.own, ...part }), by: box.me, at: Date.now() } }); return true
}
/** It is as good as new after all: it is sold with the others again. */
export function asNew(box: Box, id: string): boolean {
  const piece = box.one('piece', id), row = piece && box.one('row', piece.row); if (!piece?.own || !row || !ownIn(box, row).some((one) => one.piece.id === id && one.free)) return false
  const { own: _own, ...plain } = piece, at = Math.max(Date.now(), ...tripsOf(box, row).map((one) => one.at + 1))
  box.together(() => { box.put('piece', plain); box.put('trip', { id: newId(), row: row.id, batch: piece.batch, do: 'go', n: 0, on: dayKey(at), at, by: box.me }) }); return true
}
/** Why a piece may not turn from the one into the other: its number is put right; and laid apart it lies in another batch from then on, as itself. */
export function wrongPiece(here: Here, was: Serial, now: Serial, me: string): 'fixed' | 'name' | undefined {
  const { code: _a, own: _b, batch: _c, ...had } = was, { code: _x, own: _y, batch: _z, ...has } = now; if (!same(had, has)) return 'fixed'
  if (was.batch !== now.batch) { const from = here.one('batch', was.batch), to = here.one('batch', now.batch); if (was.own || !now.own || !from || !to || from.row !== to.row) return 'fixed' }
  if (!same(was.own, now.own) && now.own) return now.own.by !== me ? 'name' : wrongMark(now.own) || !OWN_IS.includes(now.own.is) ? 'fixed' : undefined
}
