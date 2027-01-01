// origin: a partner's screen, taken over as code and set on the box.
// The slips of the store: goods that go out without a sale, a count, and goods carried to another store. Everything is asked before anything is
// written, so a slip is done whole or not at all, and it is one step of undo. What moved stands in the trips that name the slip.
import type { Box } from '../base/box.ts'
import { newId, type Row, type StoreLine, type StoreSlip, type Table } from '../base/model.ts'
import { dayKey } from '../fields/values.ts'
import { byBatch, countBatch, goBack, goOut, keepFor, moveTo, release } from '../stock/goods.ts'
import { putsStockRight } from '../base/line.ts'
import { nextFirst, round3, type Cell, type Shelf } from '../stock/lots.ts'
import { levelOf, lotsOf, stockOf, tripsOf } from '../stock/stock.ts'
import { mainOf, storeAt, storesOf, waysOf } from './stores.ts'

/** Nothing on it, a line without a number, too few there, both stores the same, no supplier, a number on each piece, sold before it came, not there any more, more gone since the count than was counted, or done already. */
export interface Wrong { why: 'empty' | 'number' | 'few' | 'same' | 'who' | 'pieces' | 'owed' | 'gone' | 'moved' | 'state'; line?: StoreLine; free?: number }
export type Draft = Pick<StoreSlip, 'do' | 'store' | 'lines'> & Partial<Pick<StoreSlip, 'why' | 'who' | 'to' | 'note'>>

const LETTER = { en: { out: 'OUT', count: 'CNT', carry: 'MOV' }, vi: { out: 'PX', count: 'KK', carry: 'CK' } } as const
/** OUT000004: the one after the last of its kind, with the letters a warehouse of that language writes. */
export function nextNumber(all: readonly Pick<StoreSlip, 'do' | 'number'>[], what: StoreSlip['do'], lang: 'en' | 'vi' = 'en'): string { return `${LETTER[lang][what]}${String(Math.max(0, ...all.filter((one) => one.do === what).map((one) => Number(/(\d+)$/.exec(one.number)?.[1] ?? 0))) + 1).padStart(6, '0')}` }

interface Here { row: Row; table: Table; shelf?: Shelf; level: number }
function at(box: Pick<Box, 'one' | 'all'>, id: string): Here | undefined { const row = box.one('row', id), table = row && box.one('table', row.table); if (!row || row.bin || !table || !stockOf(table)) return undefined; const shelf = lotsOf(box, table, row); return { row, table, ...(shelf ? { shelf } : {}), level: levelOf(box, table, row) ?? 0 } }
/** What lies of it in one store, the next to go first. */
function cellsIn(box: Pick<Box, 'one' | 'all'>, { row, shelf }: Here, store: string): Cell[] { const stores = storesOf(box), ways = waysOf(box), by = nextFirst(row.lots!.by); return shelf!.cells.filter((one) => one.left > 0 && !ways.has(one.place) && storeAt(stores, one.place).id === store).sort((a, z) => by(a.batch, z.batch)) }
const freeOf = (one: Cell) => round3(Math.max(0, one.left - [...one.kept.values()].reduce((n, each) => n + each, 0)))
/** So many of it are in this store. `free`: and not kept for an order. What is only counted lies in the main one. */
export function hereIn(box: Pick<Box, 'one' | 'all'>, id: string, store: string, free = false): number | undefined {
  const here = at(box, id); if (!here) return undefined
  if (!here.shelf) return mainOf(storesOf(box)).id === store ? here.level : 0
  const n = round3(cellsIn(box, here, store).reduce((sum, one) => sum + (free ? freeOf(one) : one.left), 0))
  // Sold before it came: so many are owed out of the main one.
  return !n && here.shelf.short && mainOf(storesOf(box)).id === store ? -here.shelf.short : n
}
/** Why it cannot be done as it stands. */
export function wrongIn(box: Box, slip: Draft): Wrong | undefined {
  if (slip.do === 'count' && new Set(slip.lines.map(line => line.row)).size !== slip.lines.length) return { why: 'number' }
  if (!slip.lines.length) return { why: 'empty' }
  if (slip.do === 'carry' && (!slip.to || slip.to === slip.store)) return { why: 'same' }
  if (slip.do === 'out' && slip.why === 'back' && !slip.who?.trim()) return { why: 'who' }
  for (const line of slip.lines) {
    if (!Number.isFinite(line.n) || (slip.do === 'count' ? line.n < 0 : line.n <= 0)) return { why: 'number', line }
    const here = at(box, line.row); if (!here) return { why: 'gone', line }
    if (here.row.lots?.pieces && !Number.isInteger(line.n)) return { why: 'number', line }
    if (slip.do === 'count') {
      if (line.uncounted || line.n > 2_147_483_647) return { why: 'number', line }
      if (here.shelf?.short) return { why: 'owed', line }
      const current = hereIn(box, line.row, slip.store) ?? 0
      if (line.was !== undefined && current !== line.was) return { why: 'state', line }
      const free = hereIn(box, line.row, slip.store, true) ?? 0
      if (current - line.n > free) return { why: 'few', line, free }
      continue
    }
    const free = Math.max(0, hereIn(box, line.row, slip.store, slip.do === 'carry') ?? 0); if (line.n > free) return { why: 'few', line, free }
    // Which of them go would have to be said, one by one.
    if (slip.do === 'carry' && here.row.lots?.pieces && line.n !== hereIn(box, line.row, slip.store)) return { why: 'pieces', line }
  }
}

/** Written down, and nothing moved yet. A count notes what should have been there now, so what is sold until it is done is not counted as missing. */
export function writeSlip(box: Box, draft: Draft, id?: string, /** Handed in at this moment, or as it stood. */ handed?: 'now' | StoreSlip['handed']): StoreSlip {
  const had = id ? box.one('slip', id) : undefined
  if (id && had?.state !== 'draft') throw new Error('Closed stock document')
  const by = box.me, now = Date.now(), lines = draft.lines.map(({ row, words, n, was, draftWas, uncounted }): StoreLine => ({ row, words, n, ...(draft.do === 'count' ? { was: was ?? hereIn(box, row, draft.store) ?? 0, ...(draftWas !== undefined ? { draftWas } : {}), ...(uncounted ? { uncounted } : {}) } : {}) }))
  const said = { do: draft.do, store: draft.store, lines, ...(draft.why ? { why: draft.why } : {}), ...(draft.who?.trim() ? { who: draft.who.trim() } : {}), ...(draft.to ? { to: draft.to } : {}), ...(draft.note?.trim() ? { note: draft.note.trim() } : {}), ...(handed ? { handed: handed === 'now' ? { by, at: now } : handed } : {}) }
  if (had?.state === 'draft') return box.put('slip', { id: had.id, number: had.number, state: 'draft', steps: had.steps, by: had.by, at: had.at, ...said })
  return box.put('slip', { id: newId(), number: nextNumber(box.all('slip'), draft.do, box.one('house', 'house')?.lang), state: 'draft', steps: [{ to: 'draft', by, at: now }], by, at: now, ...said })
}
const step = (box: Box, slip: StoreSlip, to: StoreSlip['state'], more: Partial<StoreSlip> = {}) => box.patch('slip', slip.id, { ...more, state: to, steps: [...slip.steps, { to, by: box.me, at: Date.now() }] })

function takeOut(box: Box, slip: StoreSlip, line: StoreLine) {
  const said = { order: slip.id, any: true, ...(slip.who ? { who: slip.who } : {}), ...(slip.note ? { why: slip.note } : {}) }, here = at(box, line.row)!
  if (!here.shelf) { goOut(box, line.row, line.n, said); return }
  let open = line.n; for (const one of cellsIn(box, here, slip.store)) { const n = round3(Math.min(open, one.left)); if (n > 0) { goOut(box, line.row, n, { ...said, batch: one.batch.id, place: one.place }); open = round3(open - n) } }
}
/** What is short went from the oldest, what is over has no known purchase price. */
function putRight(box: Box, slip: StoreSlip, row: string, diff: number) {
  if (!diff) return
  let here = at(box, row)!
  if (!here.shelf) {
    if (mainOf(storesOf(box)).id === slip.store) { box.patch('row', row, { values: { ...here.row.values, [here.table.stock!.field]: round3(here.level + diff) }, at: Date.now(), by: box.me }); return }
    byBatch(box, row, { by: 'first' }); here = at(box, row)!
  }
  const cells = cellsIn(box, here, slip.store).sort((a, b) => nextFirst('first')(a.batch, b.batch))
  if (diff < 0) { let open = -diff; for (const one of cells) { const n = round3(Math.min(open, freeOf(one))); if (n > 0) { countBatch(box, row, one.batch.id, one.place, round3(one.left - n), slip.id); open = round3(open - n) } } return }
  const batch = box.put('batch', { id: newId(), row, code: slip.number, came: dayKey(Date.now()), by: box.me, at: Date.now() })
  countBatch(box, row, batch.id, slip.store, diff, slip.id)
}
const WAY = { en: 'On the way', vi: 'Đang chuyển' }
function carryOff(box: Box, slip: StoreSlip, line: StoreLine, way: string) {
  if (!at(box, line.row)!.shelf) byBatch(box, line.row, { by: 'first' })
  let open = line.n, held = 0
  for (const one of cellsIn(box, at(box, line.row)!, slip.store)) {
    const n = round3(Math.min(open, freeOf(one))); if (n <= 0) continue
    moveTo(box, line.row, one.batch.id, n, one.place, way); open = round3(open - n)
    // Nobody sells it while it is in the van. What is held back or past its day cannot be sold anyway.
    if (keepFor(box, line.row, round3(held + n), slip.id, { batch: one.batch.id, place: way }).ok) held = round3(held + n)
  }
}
/** What lies on the way of this slip is set down in a store. */
function setDown(box: Box, slip: StoreSlip, store: string) {
  for (const { row } of slip.lines) { const here = at(box, row); if (!here?.shelf) continue; release(box, row, slip.id); for (const one of at(box, row)!.shelf!.cells.filter((each) => each.place === slip.way && each.left > 0)) moveTo(box, row, one.batch.id, one.left, slip.way!, store) }
}
/** The next step of a slip: goods go out, a count is put right, a load sets off or arrives. */
export function goOn(box: Box, id: string): Wrong | undefined {
  const slip = box.one('slip', id); if (!slip || (slip.state !== 'draft' && !(slip.do === 'carry' && slip.state === 'sent'))) return { why: 'state' }
  if (slip.state === 'sent') { box.together(() => { setDown(box, slip, slip.to!); step(box, slip, 'done') }); return }
  if (slip.do === 'count' && !putsStockRight(box, box.one('person', box.me))) return { why: 'state' }
  const wrong = wrongIn(box, slip); if (wrong) return wrong
  box.together(() => {
    if (slip.do === 'carry') { const way = `${WAY[box.one('house', 'house')?.lang === 'vi' ? 'vi' : 'en']} ${slip.number}`; step(box, slip, 'sent', { way }); for (const line of slip.lines) carryOff(box, slip, line, way); return }
    for (const line of slip.lines) if (slip.do === 'out') takeOut(box, slip, line); else putRight(box, slip, line.row, round3(line.n - (line.was ?? 0)))
    step(box, slip, 'done')
  })
}
/** Written and done in one go. A slip that cannot be done is not written either. */
export function doSlip(box: Box, draft: Draft, id?: string): { slip: StoreSlip } | Wrong {
  if ((id && box.one('slip', id)?.state !== 'draft') || (draft.do === 'count' && !putsStockRight(box, box.one('person', box.me)))) return { why: 'state' }
  const wrong = wrongIn(box, draft); if (wrong) return wrong
  return box.together(() => { const slip = writeSlip(box, draft, id, id ? box.one('slip', id)?.handed : undefined), late = goOn(box, slip.id); return late ?? { slip: box.one('slip', slip.id)! } })
}
/** A count that waits for the yes of whoever puts the stock right (`putsStockRight`). */
export const isHanded = (slip: Pick<StoreSlip, 'do' | 'state' | 'handed'>) => slip.do === 'count' && slip.state === 'draft' && !!slip.handed && !slip.handed.back
/** Whoever counted may not put the stock right: they hand it in, and whoever may says yes. What could not be finished as it stands is not handed in either. */
export function handIn(box: Box, draft: Draft, id?: string): { slip: StoreSlip } | Wrong {
  if (draft.do !== 'count' || (id && box.one('slip', id)?.state !== 'draft')) return { why: 'state' }
  return wrongIn(box, draft) ?? { slip: writeSlip(box, draft, id, 'now') }
}
/** The yes to a count that was handed in. What was sold or came in since is no part of the difference: that stands as it was found. */
export function approve(box: Box, id: string): Wrong | undefined {
  const slip = box.one('slip', id); if (!slip || !isHanded(slip)) return { why: 'state' }
  const lines = slip.lines.map((line): StoreLine => { const now = hereIn(box, line.row, slip.store) ?? 0; return line.was === undefined || now === line.was ? line : { ...line, draftWas: line.draftWas ?? line.was, was: now, n: round3(now + line.n - line.was) } })
  const short = lines.find((line) => line.n < 0); if (short) return { why: 'moved', line: short }
  const out = doSlip(box, { ...slip, lines }, id); return isWrong(out) ? out : undefined
}
/** It is to be counted again. */
export function sendBack(box: Box, id: string, why = ''): Wrong | undefined {
  const slip = box.one('slip', id); if (!slip || !isHanded(slip) || !putsStockRight(box, box.one('person', box.me))) return { why: 'state' }
  box.patch('slip', id, { handed: { ...slip.handed!, back: { by: box.me, at: Date.now(), ...(why.trim() ? { why: why.trim() } : {}) } } })
}
export const isWrong = (one: { slip: StoreSlip } | Wrong): one is Wrong => 'why' in one
/** Called off: what went comes back where it lay, a count is taken back by as much as it changed. A load that has arrived is carried back by another slip. */
export function callOff(box: Box, id: string): Wrong | undefined {
  const slip = box.one('slip', id); if (!slip || slip.state === 'off' || (slip.do === 'carry' && slip.state === 'done')) return { why: 'state' }
  if (slip.do === 'count' && slip.state === 'done' && !putsStockRight(box, box.one('person', box.me))) return { why: 'state' }
  if (slip.do === 'count' && slip.state === 'done') for (const line of slip.lines) {
    const here = at(box, line.row), back = round3((line.was ?? line.n) - line.n); if (!here || !back) continue
    if (back < 0 && Math.max(0, hereIn(box, line.row, slip.store) ?? 0) < -back) return { why: 'few', line, free: Math.max(0, hereIn(box, line.row, slip.store) ?? 0) }
  }
  box.together(() => {
    if (slip.state === 'sent') setDown(box, slip, slip.store)
    if (slip.state === 'done' && slip.do === 'out') goBack(box, slip.id)
    if (slip.state === 'done' && slip.do === 'count') for (const line of slip.lines) { const here = at(box, line.row); if (here) takeBack(box, slip, line, here) }
    step(box, slip, 'off')
  })
}
/** Batch by batch as the count changed it; where that batch is gone meanwhile, from what is there. */
function takeBack(box: Box, slip: StoreSlip, line: StoreLine, here: Here) {
  const whole = round3((line.was ?? line.n) - line.n); if (!whole) return
  const trips = tripsOf(box, here.row).filter((one) => one.do === 'count' && one.order === slip.id), left = (batch: string, place = '') => at(box, line.row)!.shelf!.cells.find((one) => one.batch.id === batch && one.place === place)?.left ?? 0
  if (here.shelf && trips.length && trips.every((one) => left(one.batch, one.place) - one.n >= 0)) for (const one of trips) countBatch(box, line.row, one.batch, one.place ?? '', round3(left(one.batch, one.place) - one.n), slip.id)
  else putRight(box, slip, line.row, whole)
}
/** Lines that did not come out as they should have. */
export const offIn = (slip: Pick<StoreSlip, 'lines'>) => slip.lines.filter((one) => !one.uncounted && one.was !== undefined && round3(one.n - one.was) !== 0)
export const lastStep = (slip: StoreSlip) => slip.steps.at(-1)
/** `rights`: they put the stock right. */
export const canCallOff = (slip: StoreSlip, rights: boolean) => slip.state === 'draft' || slip.state === 'sent' || (slip.state === 'done' && slip.do !== 'carry' && rights)
