// Warehouse shelf places (zone, aisle, bin): create/manage bins, assign products or batches, and look up locations while picking or receiving.
import { fold } from '../base/fold.ts'
import { isOwner, works, type World } from '../base/line.ts'
import { newId, type Batch, type Change, type Person, type Row } from '../base/model.ts'
import type { ServerHere } from '../base/server-kind.ts'
import { shelves } from '../buying/find.ts'
import { limitsOf } from '../roles/rights.ts'
import { tableLot } from '../roles/things.ts'
import type { ShelfBin } from './kinds.ts'
export type { ShelfBin }

const PART_RE = /^[A-Z0-9][A-Z0-9._-]{0,19}$/
const CODE_RE = /^[A-Z0-9][A-Z0-9._-]{0,47}$/

export const cleanPart = (raw: unknown): string =>
  typeof raw === 'string' ? raw.trim().toUpperCase().replace(/\s+/g, '-') : ''

export function formatBinCode(zone: string, aisle: string, bin: string): string {
  return [cleanPart(zone), cleanPart(aisle), cleanPart(bin)].filter(Boolean).join('-')
}

/** Printable barcode string for a warehouse shelf bin (prefix `LOC-` avoids collisions with product SKUs/EANs). */
export const binScanCode = (code: string): string => `LOC-${cleanPart(code)}`

/** Parse a scanned bin barcode (`LOC-A-01-B2`, `VT-A-01-B2`, or plain `A-01-B2`) into its normalized code. */
export function parseBinScan(raw: string): string {
  const clean = cleanPart(raw)
  if (clean.startsWith('LOC-')) return clean.slice(4)
  if (clean.startsWith('VT-')) return clean.slice(3)
  return clean
}

export function mayManageBins(here: World, me: Person | undefined): boolean {
  if (!me || !works(me) || me.agent || me.access === 'guest') return false
  if (isOwner(me)) return true
  const limits = limitsOf(here, me), tables = shelves(here)
  return limits.every(({ roles }) => !tables.length || tables.some((table) => roles.some((role) => tableLot(role, table.id).change)))
}

/** Find a product's home bin (for `store` or all stores) and any bins assigned to its batches. */
export function binsOfRow(here: World, rowId: string, store?: string): { home?: ShelfBin; homeByStore: { store: string; bin: ShelfBin }[]; batchBins: { batch: Batch; bin: ShelfBin }[] } {
  const row = here.one('row', rowId)
  const allBins = new Map(here.all('shelfBin').map((b) => [b.id, b]))
  const homeByStore: { store: string; bin: ShelfBin }[] = []
  let home: ShelfBin | undefined
  if (row?.bins) {
    for (const [st, binId] of Object.entries(row.bins)) {
      const b = allBins.get(binId)
      if (!b) continue
      if (store === undefined || st === store) homeByStore.push({ store: st, bin: b })
      if (store !== undefined ? st === store : !home) home = b
    }
  }
  const batchBins: { batch: Batch; bin: ShelfBin }[] = []
  for (const batch of here.all('batch')) {
    if (batch.row !== rowId || !batch.shelfBin) continue
    const b = allBins.get(batch.shelfBin)
    if (!b) continue
    if (store !== undefined && b.store !== store) continue
    batchBins.push({ batch, bin: b })
  }
  return { ...(home ? { home } : {}), homeByStore, batchBins }
}

/** Concise shelf location label for picking and receiving lists (e.g. "A-01-B2" or "A-01-B2 · A-02-C1"). */
export function binLabelFor(here: World, rowId: string, store?: string): string {
  const { homeByStore, batchBins } = binsOfRow(here, rowId, store)
  const codes = new Set<string>()
  for (const h of homeByStore) codes.add(h.bin.code)
  for (const bb of batchBins) codes.add(bb.bin.code)
  return [...codes].join(' · ')
}

/** Every product and batch currently placed in a given shelf bin. */
export function contentsOfBin(here: World, binId: string): { rows: { id: string; name: string; store: string }[]; batches: { id: string; row: string; code: string; came: string }[] } {
  const rows: { id: string; name: string; store: string }[] = []
  for (const row of here.all('row')) {
    if (row.bin || !row.bins) continue
    for (const [store, assigned] of Object.entries(row.bins)) {
      if (assigned !== binId) continue
      const table = here.one('table', row.table)
      const first = table?.fields[0]
      const name = first ? String(row.values[first.id] ?? '').trim() || row.id : row.id
      rows.push({ id: row.id, name, store })
    }
  }
  const batches = here.all('batch')
    .filter((b) => b.shelfBin === binId)
    .map((b) => ({ id: b.id, row: b.row, code: b.code, came: b.came }))
  return { rows, batches }
}

/** Resolve a scanned bin barcode or code to its ShelfBin. */
export function findBinByCode(here: World, scanned: string, store?: string): ShelfBin | undefined {
  const code = parseBinScan(scanned)
  if (!code) return undefined
  return here.all('shelfBin').find((b) => b.code === code && !b.off && (store === undefined || b.store === store))
}

const reply = (body: object, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

/** Server handler for POST /modules/stock/bins. */
export async function binsCall(
  here: ServerHere,
  who: string,
  body: Record<string, unknown>,
  commit: (changes: Change[]) => Promise<boolean>,
  now = Date.now(),
): Promise<Response> {
  const me = here.one('person', who)
  if (!me || !works(me) || me.agent || me.access === 'guest') return reply({ error: 'forbidden' }, 403)
  const action = body.action

  if (action === 'list') {
    const store = typeof body.store === 'string' ? body.store : undefined
    const includeOff = body.includeOff === true
    const q = typeof body.q === 'string' ? fold(body.q.trim()) : ''
    const items = here.all('shelfBin')
      .filter((b) => (store === undefined || b.store === store) && (includeOff || !b.off))
      .filter((b) => !q || fold(`${b.code} ${b.zone} ${b.aisle} ${b.slot} ${b.name ?? ''}`).includes(q))
      .sort((a, z) => a.store.localeCompare(z.store) || a.zone.localeCompare(z.zone) || a.aisle.localeCompare(z.aisle) || a.slot.localeCompare(z.slot) || a.code.localeCompare(z.code))
      .map((b) => {
        const inside = contentsOfBin(here, b.id)
        return { ...b, scanCode: binScanCode(b.code), rowCount: inside.rows.length, batchCount: inside.batches.length }
      })
    return reply({ items })
  }

  if (action === 'lookup') {
    const store = typeof body.store === 'string' ? body.store : undefined
    if (typeof body.code === 'string' && body.code.trim()) {
      const bin = findBinByCode(here, body.code, store)
      if (!bin) return reply({ found: false })
      const inside = contentsOfBin(here, bin.id)
      return reply({ found: true, kind: 'bin', bin: { ...bin, scanCode: binScanCode(bin.code) }, ...inside })
    }
    if (typeof body.batch === 'string' && body.batch.trim()) {
      const batch = here.one('batch', body.batch.trim())
      if (!batch) return reply({ found: false })
      const bin = batch.shelfBin ? here.one('shelfBin', batch.shelfBin) : undefined
      const rowInfo = binsOfRow(here, batch.row, store)
      return reply({ found: true, kind: 'batch', batch: batch.id, row: batch.row, bin: bin ?? null, homeBin: rowInfo.home ?? null })
    }
    if (typeof body.row === 'string' && body.row.trim()) {
      const row = here.one('row', body.row.trim())
      if (!row || row.bin) return reply({ found: false })
      const info = binsOfRow(here, row.id, store)
      return reply({
        found: true,
        kind: 'row',
        row: row.id,
        label: binLabelFor(here, row.id, store),
        home: info.home ?? null,
        homeByStore: info.homeByStore,
        batchBins: info.batchBins.map((bb) => ({ batch: bb.batch.id, code: bb.batch.code, bin: bb.bin })),
      })
    }
    return reply({ error: 'query_required' }, 400)
  }

  // Write operations require warehouse / shelf write permission.
  if (!mayManageBins(here, me)) return reply({ error: 'forbidden' }, 403)

  if (action === 'create') {
    const store = typeof body.store === 'string' ? body.store.trim() : ''
    const zone = cleanPart(body.zone), aisle = cleanPart(body.aisle), slotPart = cleanPart(body.bin ?? body.slot)
    const explicit = cleanPart(body.code)
    if (!explicit && (!zone || !aisle || !slotPart)) return reply({ error: 'zone_aisle_bin_required' }, 400)
    if ((zone && !PART_RE.test(zone)) || (aisle && !PART_RE.test(aisle)) || (slotPart && !PART_RE.test(slotPart))) {
      return reply({ error: 'invalid_parts' }, 422)
    }
    const code = explicit || formatBinCode(zone, aisle, slotPart)
    if (!CODE_RE.test(code)) return reply({ error: 'invalid_code' }, 422)
    const dup = here.all('shelfBin').find((b) => b.store === store && b.code === code)
    if (dup) return reply({ error: 'duplicate_code', id: dup.id }, 409)
    const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 120) : undefined
    const shelfBin: ShelfBin = {
      id: newId(),
      store,
      code,
      zone: zone || code.split('-')[0] || code,
      aisle: aisle || code.split('-')[1] || '',
      slot: slotPart || code.split('-')[2] || '',
      ...(name ? { name } : {}),
      by: who,
      at: now,
    }
    await commit([{ id: newId(), of: 'shelfBin', item: shelfBin.id, was: null, now: shelfBin, by: who, at: now }])
    return reply({ bin: { ...shelfBin, scanCode: binScanCode(shelfBin.code) } })
  }

  if (action === 'update') {
    const binId = typeof body.binId === 'string' ? body.binId.trim() : ''
    const existing = here.one('shelfBin', binId)
    if (!existing) return reply({ error: 'not_found' }, 404)
    const zone = body.zone !== undefined ? cleanPart(body.zone) : existing.zone
    const aisle = body.aisle !== undefined ? cleanPart(body.aisle) : existing.aisle
    const slotInput = body.bin !== undefined ? body.bin : body.slot
    const slotPart = slotInput !== undefined ? cleanPart(slotInput) : existing.slot
    const code = body.code !== undefined ? cleanPart(body.code) : (body.zone !== undefined || body.aisle !== undefined || slotInput !== undefined ? formatBinCode(zone, aisle, slotPart) : existing.code)
    if (!CODE_RE.test(code)) return reply({ error: 'invalid_code' }, 422)
    if (code !== existing.code && here.all('shelfBin').some((b) => b.id !== existing.id && b.store === existing.store && b.code === code)) {
      return reply({ error: 'duplicate_code' }, 409)
    }
    if (body.off === true && !existing.off) {
      const inside = contentsOfBin(here, existing.id)
      if (inside.rows.length || inside.batches.length) {
        return reply({ error: 'bin_occupied', rows: inside.rows.length, batches: inside.batches.length }, 409)
      }
    }
    const name = body.name === undefined ? existing.name : (typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 120) : undefined)
    const { off: _wasOff, name: _wasName, ...baseBin } = existing
    const next: ShelfBin = {
      ...baseBin,
      code,
      zone,
      aisle,
      slot: slotPart,
      ...(name ? { name } : {}),
      ...(body.off === true ? { off: true as const } : body.off === false ? {} : existing.off ? { off: true as const } : {}),
    }
    await commit([{ id: newId(), of: 'shelfBin', item: existing.id, was: existing, now: next, by: who, at: now }])
    return reply({ bin: { ...next, scanCode: binScanCode(next.code) } })
  }

  if (action === 'assign') {
    const binId = body.binId === null ? null : typeof body.binId === 'string' ? body.binId.trim() : ''
    let targetBin: ShelfBin | undefined
    if (binId !== null) {
      if (!binId) return reply({ error: 'invalid_bin' }, 400)
      targetBin = here.one('shelfBin', binId)
      if (!targetBin) return reply({ error: 'bin_not_found' }, 404)
      if (targetBin.off) return reply({ error: 'bin_inactive' }, 409)
    }

    if (typeof body.batch === 'string' && body.batch.trim()) {
      const batch = here.one('batch', body.batch.trim())
      if (!batch) return reply({ error: 'batch_not_found' }, 404)
      const { shelfBin: _old, ...rest } = batch
      const next: Batch = targetBin ? { ...rest, shelfBin: targetBin.id } : rest
      await commit([{ id: newId(), of: 'batch', item: batch.id, was: batch, now: next, by: who, at: now }])
      return reply({ batch: next, bin: targetBin ?? null })
    }

    if (typeof body.row === 'string' && body.row.trim()) {
      const row = here.one('row', body.row.trim())
      if (!row || row.bin) return reply({ error: 'row_not_found' }, 404)
      const store = typeof body.store === 'string' ? body.store.trim() : (targetBin?.store ?? '')
      if (targetBin && targetBin.store !== store) return reply({ error: 'store_mismatch' }, 400)
      const nextBins = { ...(row.bins ?? {}) }
      if (targetBin) nextBins[store] = targetBin.id
      else delete nextBins[store]
      const { bins: _old, ...rest } = row
      const next: Row = Object.keys(nextBins).length ? { ...rest, bins: nextBins, by: who, at: now } : { ...rest, by: who, at: now }
      await commit([{ id: newId(), of: 'row', item: row.id, was: row, now: next, by: who, at: now }])
      return reply({ row: next.id, bins: next.bins ?? {}, bin: targetBin ?? null })
    }

    return reply({ error: 'target_required' }, 400)
  }

  return reply({ error: 'unknown_action' }, 400)
}
