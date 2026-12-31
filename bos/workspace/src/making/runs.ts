// origin: siso build. Production runs: creating, shortages, ordering/making missing parts, starting, finishing (exact cents), and taking back.
import type { Box } from '../base/box.ts'
import { newId, type Buy, type BuyLine, type Row } from '../base/model.ts'
import { rowName } from '../base/links.ts'
import { today, writeBuy } from '../buying/acts.ts'
import { lastCost } from '../buying/find.ts'
import { limitsOf, noSupplierPrices, seesCell, type Limit } from '../roles/rights.ts'
import { tableLot } from '../roles/things.ts'
import { byBatch, costNow, goBack, goOut, recount, takeIn } from '../stock/goods.ts'
import { round3, worth } from '../stock/lots.ts'
import { itemOf } from '../stock/shelf.ts'
import { homeOf, lotsOf, stockOf } from '../stock/stock.ts'
import { labourCents, leafCostOf, plannedMinutes } from './cost.ts'
import type { Make, MakePartRun } from './kinds.ts'
import { freeOfRow, partsForRun } from './recipe.ts'

type Here = Pick<Box, 'one' | 'all'>

/** M000001: next sequential run number. */
export function nextMakeNumber(all: readonly Pick<Make, 'number'>[]): string {
  const max = all.reduce((most, one) => Math.max(most, Number(/(\d+)$/.exec(one.number)?.[1] ?? 0)), 0)
  return `M${String(max + 1).padStart(6, '0')}`
}

export interface Shortage {
  row: string
  name: string
  need: number
  have: number
  short: number
  /** True when the short part is itself made in-house (`as: 'made'`) and should be made first rather than bought. */
  make?: true
  /** Supplier name or linked row id, when known. */
  from?: string
  fromId?: string
  cost?: number
}

/** Check parts needed for `count` units of `rowId` and return any parts whose free stock is below need. */
export function shortagesFor(here: Here, rowId: string, count: number, store?: string): Shortage[] {
  const parts = partsForRun(here, rowId, count)
  const out: Shortage[] = []
  for (const part of parts) {
    const free = freeOfRow(here, part.row, store)
    if (free === undefined) continue
    if (free + 1e-9 < part.n) {
      const row = here.one('row', part.row)
      const isMade = row?.make?.as === 'made' && row.make.parts.length > 0
      const table = row && here.one('table', row.table)
      const fromField = table?.stock?.from ? table.fields.find((one) => one.id === table.stock!.from) : undefined
      const rawFrom = fromField && row ? row.values[fromField.id] : undefined
      const fromId = fromField?.type === 'link' ? (Array.isArray(rawFrom) ? String(rawFrom[0] ?? '') : typeof rawFrom === 'string' ? rawFrom : '') : ''
      const from = fromId
        ? rowName(here as Box, fromId)
        : fromField?.type === 'choice'
          ? (fromField.options?.find((one) => one.id === rawFrom)?.label ?? '')
          : typeof rawFrom === 'string'
            ? rawFrom
            : ''
      const cost = row ? leafCostOf(here, row) : undefined
      out.push({
        row: part.row,
        name: row ? rowName(here as Box, row.id) : part.row,
        need: part.n,
        have: Math.max(0, free),
        short: round3(part.n - Math.max(0, free)),
        ...(isMade ? { make: true as const } : {}),
        ...(from ? { from } : {}),
        ...(fromId ? { fromId } : {}),
        ...(cost === undefined ? {} : { cost }),
      })
    }
  }
  return out
}

/** Create draft purchase orders in `buying/` for bought missing parts, grouped by supplier. In-house `made` parts are left out. */
export function orderMissing(box: Box, shortages: readonly Shortage[], opts: { note?: string; due?: string } = {}): Buy[] {
  const groups = new Map<string, { who: string; from?: string; items: Shortage[] }>()
  const fallback = box.one('house', 'house')?.lang === 'vi' ? 'Nhà cung cấp' : 'Supplier'
  for (const one of shortages) {
    if (!(one.short > 0) || one.make) continue
    const key = one.fromId || one.from || fallback
    const had = groups.get(key)
    if (had) had.items.push(one)
    else groups.set(key, { who: one.from || fallback, ...(one.fromId ? { from: one.fromId } : {}), items: [one] })
  }
  if (!groups.size) return []
  const made: Buy[] = []
  box.together(() => {
    for (const group of groups.values()) {
      const lines: BuyLine[] = group.items.map((one) => {
        const row = box.one('row', one.row)
        const table = row && box.one('table', row.table)
        const item = row && table && stockOf(table) ? itemOf(box, table, row) : undefined
        let count = one.short
        if (item?.least && count < item.least) count = item.least
        if (item?.pack && item.pack > 1) count = Math.ceil(count / item.pack) * item.pack
        const price = (row && table ? lastCost(box, table, row) : undefined) ?? one.cost
        return {
          id: newId(),
          stock: one.row,
          words: one.name,
          count: round3(count),
          ...(price === undefined ? {} : { price }),
          ...(item?.pack && item.pack > 1 ? { by: item.pack } : {}),
        }
      })
      made.push(
        writeBuy(box, {
          who: group.who,
          ...(group.from ? { from: group.from } : {}),
          day: today(),
          ...(opts.due ? { due: opts.due } : {}),
          ...(opts.note ? { note: opts.note } : {}),
          lines,
        }),
      )
    }
  })
  return made
}

/** Create waiting production runs for missing parts that are themselves `made` in-house. */
export function planMissing(box: Box, shortages: readonly Shortage[], opts: { note?: string; due?: string; who?: string; store?: string } = {}): Make[] {
  const todo = shortages.filter((one) => one.make && one.short > 0)
  if (!todo.length) return []
  const made: Make[] = []
  box.together(() => {
    for (const one of todo) {
      const res = writeMake(box, {
        row: one.row,
        n: one.short,
        ...(opts.due ? { due: opts.due } : {}),
        ...(opts.who ? { who: opts.who } : {}),
        ...(opts.store ? { store: opts.store } : {}),
        ...(opts.note ? { note: opts.note } : {}),
      })
      if (res.ok) made.push(res.make)
    }
  })
  return made
}

export interface NewMake {
  row: string
  n: number
  due?: string
  who?: string
  store?: string
  note?: string
}

export type MakeStop =
  | { ok: false; why: 'gone' | 'recipe' | 'set' | 'count' | 'state' | 'twice' | 'sold' }
  | { ok: false; why: 'short'; short: Shortage[] }
export type MakeOk = { ok: true; make: Make }
export type MakeResult = MakeOk | MakeStop

/** Create a waiting production run. Refuses `set` recipes because sets leave the shelf only when sold. */
export function writeMake(box: Box, { row: rowId, n, due, who, store, note }: NewMake): MakeResult {
  const row = box.one('row', homeOf(box, rowId))
  if (!row || row.bin) return { ok: false, why: 'gone' }
  if (!row.make?.parts.length) return { ok: false, why: 'recipe' }
  if (row.make.as === 'set') return { ok: false, why: 'set' }
  const count = round3(n)
  if (!Number.isFinite(count) || count <= 0) return { ok: false, why: 'count' }
  const parts = partsForRun(box, row.id, count)
  if (!parts.length) return { ok: false, why: 'recipe' }
  const now = Date.now()
  const minutes = plannedMinutes(row, count)
  const run: Make = {
    id: newId(),
    number: nextMakeNumber(box.all('make')),
    row: row.id,
    n: count,
    ...(due?.trim() ? { due: due.trim() } : {}),
    ...(who?.trim() ? { who: who.trim() } : {}),
    ...(store?.trim() ? { store: store.trim() } : {}),
    ...(note?.trim() ? { note: note.trim() } : {}),
    state: 'wait',
    parts: parts.map((one) => ({ row: one.row, n: one.n })),
    ...(minutes === undefined ? {} : { minutes }),
    steps: [{ to: 'wait', by: box.me, at: now }],
    by: box.me,
    at: now,
  }
  const vi = box.one('house', 'house')?.lang === 'vi', maker = run.who ? box.one('person', run.who) : undefined
  box.together(() => {
    box.put('make', run)
    if (maker && maker.id !== box.me && !maker.agent) box.put('notice', { id: newId(), to: maker.id, by: box.me, at: now, words: vi ? `giao cho bạn làm ${count.toLocaleString('vi-VN')} × ${rowName(box, row.id)}` : `asks you to make ${count.toLocaleString('en-GB')} × ${rowName(box, row.id)}`, on: { of: 'make', id: run.id } })
  })
  return { ok: true, make: run }
}

/** Move a waiting run into production (`wait -> on`). */
export function startMake(box: Box, id: string): MakeResult {
  const run = box.one('make', id)
  if (!run) return { ok: false, why: 'gone' }
  if (run.state !== 'wait') return { ok: false, why: 'state' }
  const now = Date.now()
  box.patch('make', id, { state: 'on', steps: [...run.steps, { to: 'on', by: box.me, at: now }] })
  return { ok: true, make: box.one('make', id)! }
}

export interface FinishOptions {
  /** Good units finished (defaults to `run.n`). */
  done?: number
  /** Broken / wasted units (defaults to 0). */
  broken?: number
  note?: string
  /** Actual labour minutes (defaults to planned minutes scaled by `(done + broken) / run.n`). */
  minutes?: number
  /** Override actual quantity used per part row id. */
  parts?: Record<string, number>
  /** Must be explicitly true to allow finishing when any part goes below zero. */
  below?: boolean
  /** Optional best-before date on the finished batch. */
  until?: string
  /** Optional custom batch code (defaults to `run.number`). */
  code?: string
}

const slipStamp = (row: Row) => {
  const value = Object.values(row.values).find((one) => !!one && typeof one === 'object' && 'n' in one && 'on' in one) as { at: number } | undefined
  return Math.max(Date.now(), (value?.at ?? 0) + 1, (row.lots?.at ?? 0) + 1)
}

/** Whether the active caller can see costs for all rows touched by this run (works on both unstripped server and `asSeen`-cut client). */
function callerSeesCost(box: Box, rowIds: readonly string[]): boolean {
  const me = box.one('person', box.me)
  const limits = limitsOf(box, me)
  if (!limits.length) return true
  if (noSupplierPrices(box, limits)) return false
  for (const id of rowIds) {
    const row = box.one('row', homeOf(box, id))
    const table = row && box.one('table', row.table)
    if (!row || !table) continue
    if (table.stock?.cost) {
      if (!seesCell(box, limits, table.id, table.stock.cost, row)) return false
    } else if (table.stock && hidesStrippedCost(limits, table)) {
      return false
    }
  }
  return true
}

function hidesStrippedCost(limits: Limit[], table: { id: string; fields: { id: string }[] }): boolean {
  return limits.some(({ roles }) => {
    const seen = roles.filter((r) => tableLot(r, table.id).sees !== 'none')
    return (
      seen.length > 0 &&
      seen.every((r) => {
        const lot = tableLot(r, table.id)
        if (lot.money === 'hidden') return true
        return Object.entries(lot.columns ?? {}).some(([colId, col]) => col === 'hidden' && !table.fields.some((f) => f.id === colId))
      })
    )
  })
}

/**
 * Finish a production run (`on -> done`).
 * Consumes parts FIFO from their shelves/batches (never touching stopped/recalled batches; taking kept stock only when `below: true`),
 * records exact-cent total cost (parts + labour) when all part costs are known and visible to the caller,
 * omits cost fields for cost-restricted roles (the server stamps true cost on commit),
 * and leaves `cost` / `batch.total` off with `unknown` listing parts that have no cost.
 */
export function finishMake(box: Box, id: string, opts: FinishOptions = {}): MakeResult {
  const run = box.one('make', id)
  if (!run) return { ok: false, why: 'gone' }
  if (run.state !== 'on') return { ok: false, why: run.state === 'done' ? 'twice' : 'state' }
  // Idempotency guard: if parts already went out for this run, refuse.
  if (box.all('trip').some((one) => one.order === run.id && one.do === 'out' && !one.undoes)) return { ok: false, why: 'twice' }

  const done = round3(opts.done ?? run.n)
  const broken = round3(opts.broken ?? 0)
  if (!Number.isFinite(done) || done < 0 || !Number.isFinite(broken) || broken < 0 || (done === 0 && broken === 0)) {
    return { ok: false, why: 'count' }
  }
  const scale = run.n > 0 ? (done + broken) / run.n : 1
  const planned = run.parts.map((one) => ({
    ...one,
    used: round3(opts.parts?.[one.row] ?? one.n * scale),
  }))

  // Check shortages before touching anything.
  const short: Shortage[] = []
  for (const part of planned) {
    if (!(part.used > 0)) continue
    const free = freeOfRow(box, part.row, run.store)
    if (free !== undefined && free + 1e-9 < part.used) {
      const pRow = box.one('row', homeOf(box, part.row))
      const isMade = pRow?.make?.as === 'made' && pRow.make.parts.length > 0
      short.push({
        row: part.row,
        name: pRow ? rowName(box, pRow.id) : part.row,
        need: part.used,
        have: Math.max(0, free),
        short: round3(part.used - Math.max(0, free)),
        ...(isMade ? { make: true as const } : {}),
      })
    }
  }
  if (short.length && !opts.below) return { ok: false, why: 'short', short }

  const vi = box.one('house', 'house')?.lang === 'vi'
  const why = `${vi ? 'Sản xuất' : 'Made'} ${run.number}`
  const actualMinutes = opts.minutes !== undefined ? round3(Math.max(0, opts.minutes)) : run.minutes !== undefined ? round3(run.minutes * scale) : undefined
  const seesCost = callerSeesCost(box, [run.row, ...planned.map((p) => p.row)])
  const labour = seesCost ? labourCents(box, actualMinutes) : 0

  box.together(() => {
    const finalParts: MakePartRun[] = []
    let partsCost = 0
    let allKnown = seesCost
    const unknown: string[] = []

    for (const part of planned) {
      const partRow = box.one('row', homeOf(box, part.row))
      const partTable = partRow && box.one('table', partRow.table)
      let partCents: number | undefined
      let partKnown = seesCost

      if (part.used > 0 && partRow && partTable && stockOf(partTable)) {
        // Use `any` ONLY when `below: true`, and NEVER take from a stopped/recalled batch (`noStopped: true`).
        const res = goOut(box, partRow.id, part.used, {
          order: run.id,
          why,
          ...(run.store ? { place: run.store } : {}),
          ...(opts.below ? { any: true, noStopped: true, below: true } : {}),
        })
        if (res.ok) {
          if (seesCost) {
            if (res.cents !== undefined) {
              partCents = res.cents
            } else {
              const fallback = leafCostOf(box, partRow)
              if (fallback !== undefined) partCents = worth(part.used, fallback)
              else partKnown = false
            }
          }
        } else if (opts.below) {
          // Batch-tracked row with insufficient non-stopped batches: take what is non-stopped, then record a negative slip for the deficit.
          const avail = res.free ?? 0
          let takenCents = 0
          let takenKnown = seesCost
          if (avail > 0) {
            const partial = goOut(box, partRow.id, avail, {
              order: run.id,
              why,
              ...(run.store ? { place: run.store } : {}),
              any: true,
              noStopped: true,
            })
            if (partial.ok && seesCost) {
              if (partial.cents !== undefined) takenCents = partial.cents
              else takenKnown = false
            }
          }
          const deficit = round3(part.used - avail)
          if (deficit > 0) {
            const latestRow = box.one('row', partRow.id)!
            box.patch('row', partRow.id, {
              slips: [...(latestRow.slips ?? []), { id: newId(), n: -deficit, at: slipStamp(latestRow), by: box.me, why, order: run.id }],
            })
            if (seesCost) {
              const unit = leafCostOf(box, latestRow) ?? costNow(box, partTable, latestRow)
              if (unit !== undefined) takenCents += worth(deficit, unit)
              else takenKnown = false
            }
          }
          if (seesCost) {
            partKnown = takenKnown
            if (takenKnown) partCents = takenCents
          }
        }
      } else if (part.used > 0 && partRow && seesCost) {
        const unit = leafCostOf(box, partRow)
        if (unit !== undefined) partCents = worth(part.used, unit)
        else partKnown = false
      } else if (part.used > 0 && !partRow && seesCost) {
        partKnown = false
      }

      if (seesCost) {
        if (!partKnown) {
          allKnown = false
          const key = partRow?.id ?? part.row
          if (!unknown.includes(key)) unknown.push(key)
        } else if (partCents !== undefined) {
          partsCost += partCents
        }
      }

      finalParts.push({
        row: part.row,
        n: part.n,
        used: part.used,
        ...(seesCost && partKnown && partCents !== undefined ? { cents: partCents } : {}),
      })
    }

    const totalCost = allKnown ? partsCost + labour : undefined
    let batchId: string | undefined
    const finishedRow = box.one('row', run.row)
    const finishedTable = finishedRow && box.one('table', finishedRow.table)
    if (done > 0 && finishedRow && finishedTable && stockOf(finishedTable)) {
      if (!finishedRow.lots) byBatch(box, finishedRow.id)
      const came = takeIn(box, finishedRow.id, {
        n: done,
        code: opts.code?.trim() || run.number,
        ...(totalCost !== undefined ? { cents: Math.round(totalCost / done), total: totalCost } : {}),
        ...(run.store ? { place: run.store } : {}),
        ...(opts.until?.trim() ? { until: opts.until.trim() } : {}),
        order: run.id,
        why,
      })
      if (came.ok) batchId = came.parts[0]?.batch?.id
    }

    const now = Date.now()
    const note = opts.note?.trim() || run.note
    box.patch('make', id, {
      state: 'done',
      done,
      ...(broken > 0 ? { broken } : {}),
      ...(note ? { note } : {}),
      parts: finalParts,
      ...(actualMinutes === undefined ? {} : { minutes: actualMinutes }),
      ...(seesCost && labour > 0 ? { labour } : {}),
      ...(totalCost !== undefined ? { cost: totalCost } : {}),
      ...(seesCost && !allKnown && unknown.length ? { unknown } : {}),
      ...(batchId ? { batch: batchId } : {}),
      steps: [...run.steps, { to: 'done', by: box.me, at: now, ...(opts.note?.trim() ? { why: opts.note.trim() } : {}) }],
    })
  })

  return { ok: true, make: box.one('make', id)! }
}

/**
 * Call off a waiting/in-progress run, or take back a finished run.
 * Taking back a finished run removes its finished batch from the shelf and returns every consumed part to its original batch.
 */
export function takeBackMake(box: Box, id: string, why?: string): MakeResult {
  const run = box.one('make', id)
  if (!run) return { ok: false, why: 'gone' }
  if (run.state === 'off') return { ok: false, why: 'state' }
  const vi = box.one('house', 'house')?.lang === 'vi'
  const reason = why?.trim() || `${vi ? 'Thu hồi' : 'Taken back'} ${run.number}`

  if (run.state === 'done' && run.batch && (run.done ?? 0) > 0) {
    const row = box.one('row', run.row)
    const table = row && box.one('table', row.table)
    const shelf = row && table ? lotsOf(box, table, row) : undefined
    const lot = shelf?.lots.find((one) => one.batch.id === run.batch)
    if (!lot || lot.left + 1e-9 < run.done! || lot.free + 1e-9 < run.done!) {
      return { ok: false, why: 'sold' }
    }
  }

  box.together(() => {
    if (run.state === 'done') {
      if (run.batch && (run.done ?? 0) > 0) {
        recount(box, run.row, run.batch, -run.done!, reason, run.id)
      }
      goBack(box, run.id, { why: reason })
    }
    const now = Date.now()
    box.patch('make', id, {
      state: 'off',
      steps: [...run.steps, { to: 'off', by: box.me, at: now, ...(why?.trim() ? { why: why.trim() } : {}) }],
    })
  })

  return { ok: true, make: box.one('make', id)! }
}
