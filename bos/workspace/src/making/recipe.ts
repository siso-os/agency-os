// origin: siso build. Pure recipe rules: validation, 5-level cycle-safe expansion, set availability, and part usage.
import type { Box } from '../base/box.ts'
import type { Batch, MakeOf, MakePart, Order, Row, Table, Trip } from '../base/model.ts'
import { dayKey } from '../fields/values.ts'
import { round3 } from '../stock/lots.ts'
import { homeOf, lotsOf, standOf, stockOf } from '../stock/stock.ts'

export const MAX_DEPTH = 5
export type RecipeStop = 'as' | 'parts' | 'row' | 'count' | 'loss' | 'minutes' | 'circle' | 'deep'

type Here = Pick<Box, 'one' | 'all'>

/** Effective quantity of one part including offcut/loss percentage, rounded to thousandths. */
export const needQty = (n: number, loss = 0): number => round3(n * (1 + loss / 100))

/** Merge duplicate part rows into one list, keeping positive entries. */
export function tidyParts(parts: readonly MakePart[]): MakePart[] {
  const by = new Map<string, MakePart>()
  for (const one of parts) {
    const row = one.row.trim()
    if (!row || !Number.isFinite(one.n) || one.n <= 0) continue
    const loss = one.loss && Number.isFinite(one.loss) && one.loss > 0 ? round3(one.loss) : undefined
    const had = by.get(row)
    if (had) {
      // Combine effective need if the same row appears twice.
      const total = round3(needQty(had.n, had.loss) + needQty(one.n, loss))
      by.set(row, { row, n: total })
    } else {
      by.set(row, { row, n: round3(one.n), ...(loss === undefined ? {} : { loss }) })
    }
  }
  return [...by.values()]
}

/** Validate a recipe for `rowId`, checking types, part existence, cycles, and the 5-level nesting cap. */
export function validateMake(here: Here, rowId: string, make: MakeOf | undefined): RecipeStop | undefined {
  if (make === undefined) return undefined
  if (make.as !== 'set' && make.as !== 'made') return 'as'
  if (!Array.isArray(make.parts) || !make.parts.length) return 'parts'
  if (make.minutes !== undefined && (!Number.isFinite(make.minutes) || make.minutes < 0)) return 'minutes'
  const seenLocal = new Set<string>()
  for (const part of make.parts) {
    if (!part || typeof part.row !== 'string' || !part.row) return 'row'
    const target = here.one('row', part.row)
    if (!target || target.bin) return 'row'
    if (!Number.isFinite(part.n) || part.n <= 0) return 'count'
    if (part.loss !== undefined && (!Number.isFinite(part.loss) || part.loss < 0 || part.loss >= 1000)) return 'loss'
    if (seenLocal.has(part.row)) return 'parts'
    seenLocal.add(part.row)
  }
  // Check cycles and depth below rowId (with the proposed `make` active on rowId).
  const checkDown = (id: string, path: Set<string>, depth: number): RecipeStop | undefined => {
    if (depth > MAX_DEPTH) return 'deep'
    const spec = id === rowId ? make : here.one('row', id)?.make
    if (!spec?.parts.length) return undefined
    for (const part of spec.parts) {
      const next = homeOf(here, part.row)
      if (path.has(next)) return 'circle'
      const nextPath = new Set(path)
      nextPath.add(next)
      const stop = checkDown(next, nextPath, depth + 1)
      if (stop) return stop
    }
    return undefined
  }
  const downStop = checkDown(rowId, new Set([rowId]), 0)
  if (downStop) return downStop

  // Check ancestors above rowId so attaching a deep subtree does not push an existing parent past MAX_DEPTH or into a cycle.
  const parents = new Map<string, string[]>()
  for (const row of here.all('row')) {
    if (row.bin || !row.make?.parts.length) continue
    for (const part of row.make.parts) {
      const child = homeOf(here, part.row)
      const list = parents.get(child)
      if (list) list.push(row.id)
      else parents.set(child, [row.id])
    }
  }
  const maxSubDepth = (id: string, seen: Set<string>): number => {
    const spec = id === rowId ? make : here.one('row', id)?.make
    if (!spec?.parts.length) return 0
    let deepest = 0
    for (const part of spec.parts) {
      const child = homeOf(here, part.row)
      if (seen.has(child)) return MAX_DEPTH + 1
      const next = new Set(seen)
      next.add(child)
      deepest = Math.max(deepest, 1 + maxSubDepth(child, next))
    }
    return deepest
  }
  const sub = maxSubDepth(rowId, new Set([rowId]))
  const walkUp = (id: string, seen: Set<string>, upDepth: number): RecipeStop | undefined => {
    if (upDepth + sub > MAX_DEPTH) return 'deep'
    for (const parent of parents.get(id) ?? []) {
      if (seen.has(parent)) return 'circle'
      const next = new Set(seen)
      next.add(parent)
      const stop = walkUp(parent, next, upDepth + 1)
      if (stop) return stop
    }
    return undefined
  }
  return walkUp(rowId, new Set([rowId]), 0)
}

/** Write or clear a recipe on a product row. Returns error code when invalid, undefined when written. */
export function setMake(box: Box, rowId: string, make: MakeOf | undefined): RecipeStop | undefined {
  const row = box.one('row', rowId)
  if (!row || row.bin) return 'row'
  const clean: MakeOf | undefined = make
    ? {
        as: make.as,
        parts: tidyParts(make.parts),
        ...(make.minutes !== undefined && Number.isFinite(make.minutes) && make.minutes > 0 ? { minutes: round3(make.minutes) } : {}),
      }
    : undefined
  const stop = validateMake(box, rowId, clean)
  if (stop) return stop
  box.patch('row', rowId, { make: clean, at: Date.now(), by: box.me })
  return undefined
}

const flatCache = new WeakMap<Row[], Map<string, Map<string, number>>>()

/**
 * Flatten a `set` row into its leaf shelved parts per 1 unit.
 * Expands nested `set` sub-assemblies up to MAX_DEPTH, and stops at `made` sub-assemblies (which have their own shelf).
 */
export function flattenSet(here: Here, rowId: string): Map<string, number> {
  const rows = here.all('row')
  let byRow = flatCache.get(rows)
  if (!byRow) {
    byRow = new Map()
    flatCache.set(rows, byRow)
  }
  const cached = byRow.get(rowId)
  if (cached) return cached

  const out = new Map<string, number>()
  const add = (id: string, mult: number, seen: Set<string>, depth: number) => {
    const home = homeOf(here, id)
    const row = here.one('row', home)
    if (!row || row.bin) return
    if (row.make?.as === 'set' && row.make.parts.length && depth < MAX_DEPTH && !seen.has(home)) {
      const next = new Set(seen)
      next.add(home)
      for (const part of row.make.parts) {
        add(part.row, round3(mult * needQty(part.n, part.loss)), next, depth + 1)
      }
      return
    }
    out.set(home, round3((out.get(home) ?? 0) + mult))
  }

  const root = here.one('row', homeOf(here, rowId))
  if (root?.make?.as === 'set' && root.make.parts.length) {
    const seen = new Set([root.id])
    for (const part of root.make.parts) {
      add(part.row, needQty(part.n, part.loss), seen, 1)
    }
  }
  byRow.set(rowId, out)
  return out
}

/** Deterministic sorted list of leaf parts per 1 unit for order-line snapshots. */
export function flattenSetList(here: Here, rowId: string): { row: string; n: number }[] {
  return [...flattenSet(here, rowId).entries()]
    .filter(([, n]) => n > 0)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([row, n]) => ({ row, n }))
}

/** Parts required for a production run of `count` units of `rowId`. Expands any nested `set` parts; keeps `made` sub-assemblies directly. */
export function partsForRun(here: Here, rowId: string, count: number): { row: string; n: number }[] {
  const root = here.one('row', homeOf(here, rowId))
  if (!root?.make?.parts.length || !(count > 0)) return []
  const out = new Map<string, number>()
  const add = (id: string, qty: number, seen: Set<string>, depth: number) => {
    const home = homeOf(here, id)
    const row = here.one('row', home)
    if (!row || row.bin) return
    if (row.make?.as === 'set' && row.make.parts.length && depth < MAX_DEPTH && !seen.has(home)) {
      const next = new Set(seen)
      next.add(home)
      for (const part of row.make.parts) add(part.row, round3(qty * needQty(part.n, part.loss)), next, depth + 1)
      return
    }
    out.set(home, round3((out.get(home) ?? 0) + qty))
  }
  const seen = new Set([root.id])
  for (const part of root.make.parts) add(part.row, round3(count * needQty(part.n, part.loss)), seen, 1)
  return [...out.entries()].filter(([, n]) => n > 0).map(([row, n]) => ({ row, n }))
}

/** Free stock of one non-set row (optionally in a specific store). Returns undefined if not counted. */
export function freeOfRow(here: Here, rowId: string, store?: string): number | undefined {
  const row = here.one('row', homeOf(here, rowId))
  if (!row || row.bin) return undefined
  const table = here.one('table', row.table)
  if (!table || !stockOf(table)) return undefined
  const shelf = lotsOf(here, table, row)
  if (shelf) {
    if (store === undefined) return shelf.free
    const inStore = shelf.cells
      .filter((cell) => cell.place === store)
      .reduce((sum, cell) => {
        const lot = shelf.lots.find((one) => one.batch.id === cell.batch.id)
        if (!lot || lot.stopped || lot.past) return sum
        const kept = [...cell.kept.values()].reduce((a, b) => a + b, 0)
        return round3(sum + Math.max(0, cell.left - kept))
      }, 0)
    return inStore
  }
  const { level, held } = standOf(here as Box, table, row)
  return level === undefined ? undefined : round3(Math.max(0, level - held))
}

const setFreeCache = new WeakMap<Row[], { batches: Batch[]; trips: Trip[]; tables: Table[]; orders: Order[]; day: string; map: Map<string, number | undefined> }>()

/** How many whole units of a `set` row can be sold right now from its leaf parts. Undefined if no leaf part is counted. */
export function setFree(here: Here, row: Row): number | undefined {
  if (row.make?.as !== 'set' || !row.make.parts.length) return undefined
  const rows = here.all('row'), batches = here.all('batch'), trips = here.all('trip'), tables = here.all('table'), orders = here.all('order'), day = dayKey(Date.now())
  let entry = setFreeCache.get(rows)
  if (!entry || entry.batches !== batches || entry.trips !== trips || entry.tables !== tables || entry.orders !== orders || entry.day !== day) {
    entry = { batches, trips, tables, orders, day, map: new Map() }
    setFreeCache.set(rows, entry)
  }
  if (entry.map.has(row.id)) return entry.map.get(row.id)

  const parts = flattenSet(here, row.id)
  let best: number | undefined
  for (const [partId, perUnit] of parts) {
    if (!(perUnit > 0)) continue
    const free = freeOfRow(here, partId)
    if (free === undefined) continue
    const can = Math.max(0, Math.floor(free / perUnit + 1e-9))
    best = best === undefined ? can : Math.min(best, can)
  }
  entry.map.set(row.id, best)
  return best
}

/** Products whose recipe directly uses `rowId`. */
export function whereUsed(here: Here, rowId: string): Row[] {
  const home = homeOf(here, rowId)
  return here.all('row').filter((row) => !row.bin && !!row.make?.parts.some((part) => homeOf(here, part.row) === home))
}
