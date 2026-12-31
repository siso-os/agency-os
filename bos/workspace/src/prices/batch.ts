import { minorDigits } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { isOwner, type World } from '../base/line.ts'
import { newId, type Change, type Row, type Table } from '../base/model.ts'
import { centsIn, type Thing } from '../goods/door.ts'
import { planOf, type Asked } from '../goods-prices/reprice.ts'
import { book, checkRow, costFor, currencyOf, priceField, valid, type Stop, leastFor } from './guard.ts'

// Null is the absence of a hand price. Keep the effective price too, to catch a changed fallback on undo.
export interface PriceMove {
  row: string; field: string; currency: string
  previous: number | null; next: number | null; before: number | null; after: number | null
  prior: string | null
}
export interface PriceRun {
  id: string; by: string; at: number; lines: PriceMove[]; reason: string; undo?: string; large: boolean
}
export const MAX_LINES = 2000
const undoId = (id: string) => 'UNDO-' + id
const batchId = (id?: string) => typeof id === 'string' && /^(UNDO-)?PB-/.test(id)
const current = (table: Table, row: Row, field: string, currency: string) => book(table, row, currency).find(p => p.field === field)?.cents ?? null

function move(table: Table, row: Row, field: string, next: number | null, currency: string): PriceMove {
  const changed = set(row, field, next, currency)
  return { row: row.id, field, currency, previous: centsIn(row.values[field], currency) ?? null, next,
    before: current(table, row, field, currency), after: current(table, changed, field, currency), prior: row.priceSign?.id ?? null }
}
function set(row: Row, field: string, next: number | null, currency: string): Row {
  const values = { ...row.values }
  if (next === null) delete values[field]
  else values[field] = next / 10 ** minorDigits(currency)
  return { ...row, values }
}

export interface Preview {
  run: PriceRun
  held: { code: string; why: Stop | 'unknown' | 'twice' | 'none' | 'may' | 'many' }[]
  same: number
}
export function preview(box: Box, all: Thing[], channel: string, asked: Asked[], reason: string, large: boolean,
                        may: (table: Table, row: Row, field: string) => boolean): Preview {
  const run: PriceRun = { id: 'PB-' + newId(), by: box.me, at: Date.now(), lines: [], reason: reason.trim(), large }
  const held: Preview['held'] = []
  if (asked.length > MAX_LINES) return { run, held: [{ code: String(asked.length), why: 'many' }], same: 0 }
  // Reuse SKU disambiguation and cell permissions. Our own mandatory guard also checks inherited channels.
  const plan = planOf(all, channel, asked, { free: true, may })
  for (const line of plan.held) held.push({ code: line.code || line.one?.name || line.key, why: line.why === 'big' ? 'large' : line.why ?? 'unknown' })
  if (held.some(line => line.why === 'twice')) return { run, held, same: plan.same.length }
  for (const line of plan.take) {
    const one = line.one!, field = one.prices.find(p => p.id === channel)!.field!
    const { table, row, currency } = one
    if (!asked[Number(line.key)]?.one && currency !== box.one('house','house')?.currency) {
      held.push({ code: line.code, why: 'invalid' })
      continue
    }
    const cost = costFor(box, table, row), why = checkRow(table, row, set(row, field, line.cents!, currency), currency, cost, { large }, true, leastFor(box, table, row, cost, box.me))
    if (why) held.push({ code: line.code || one.name, why })
    else run.lines.push(move(table, row, field, line.cents!, currency))
  }
  return { run, held, same: plan.same.length }
}

function matches(a: PriceMove, b: PriceMove) {
  return a.row === b.row && a.field === b.field && a.currency === b.currency && a.previous === b.previous &&
    a.next === b.next && a.before === b.before && a.after === b.after && a.prior === b.prior
}
export function reverse(run: PriceRun, by: string, rows?:ReadonlySet<string>): PriceRun {
  if (rows && rows.size<run.lines.length) {
    const inverse = reverse(run,by)
    return {...inverse,id:inverse.id+'-'+newId(),lines:inverse.lines.filter(line=>rows.has(line.row))}
  }
  return { id: undoId(run.id), undo: run.id, lines: [...run.lines].reverse().map(line => ({
    ...line, previous: line.next, next: line.previous, before: line.after, after: line.before, prior: run.id,
  })), by, at: Date.now(), large: true, reason: run.id }
}

/** Compare to the starting snapshot, never the overlaid rows the caller has already proposed. */
export function conflict(here: World, run: PriceRun): string | undefined {
  if (typeof run.id !== 'string' || !run.id || here.one('priceRun', run.id) || !Array.isArray(run.lines) || !run.lines.length ||
    run.lines.length > MAX_LINES || typeof run.reason !== 'string' || !run.reason.trim() || run.reason.length > 250 ||
    typeof run.large !== 'boolean' || !Number.isSafeInteger(run.at)) return 'invalid'
  const source = run.undo && here.one('priceRun', run.undo)
  if (run.undo ? !source || (source.by !== run.by && !isOwner(here.one('person', run.by))) || source.undo || Date.now()>=source.at+604800000 ||
    (source.lines.length===run.lines.length ? run.id!==undoId(source.id) :
      !run.id.startsWith(undoId(source.id)+'-') || !/^[a-z0-9]{12}$/.test(run.id.slice(undoId(source.id).length+1))) : !/^PB-[a-z0-9]{12}$/.test(run.id)) return 'invalid'
  const requested = new Set(run.lines.map(r=>r?.row))
  const expected = source ? reverse(source, run.by).lines.filter(l=>requested.has(l.row)) : undefined
  if (expected && expected.length!==run.lines.length) return 'invalid'
  const seen = new Set<string>()
  for (const [i, line] of run.lines.entries()) {
    if (!line || seen.has(line.row) || (line.next === null ? !expected : !valid(line.next))) return 'invalid'
    seen.add(line.row)
    const row = here.one('row', line.row), table = row && here.one('table', row.table)
    if (!row || row.bin || row.joined || (source && row.at!==source.at) || !table?.sell || !priceField(table, line.field) || !table.fields.some(f => f.id === line.field) ||
      line.currency !== currencyOf(here, table) || (expected && !matches(expected[i]!, line)) ||
      !matches(move(table, row, line.field, line.next, line.currency), line) || line.previous === line.next) return 'moved'
    const cost = costFor(here, table, row), stop = checkRow(table, row, set(row, line.field, line.next, line.currency), line.currency, cost, run, true, leastFor(here, table, row, cost, run.by))
    if (stop) return stop
  }
}

/** Never offer ordinary local undo on a ledger entry. Its inverse is a new checked step. */
export function applyRun(box: Box, run: PriceRun) {
  const stop = conflict(box, run)
  if (stop) return stop
  box.quietly(() => {
    box.put('priceRun', run)
    for (const line of run.lines) {
      const row = box.one('row', line.row)!
      const waiting = run.undo && row.priceWaitFrom?.runId===run.undo ? row.priceWaitFrom : undefined
      box.patch('row', row.id, { ...(waiting ? {priceWaitFrom:undefined,priceWait:waiting.was} : {}), values: set(row, line.field, line.next, line.currency).values, at: run.at, by: box.me,
        priceSign: { id: run.id, field: line.field, large: run.large } })
    }
  })
}

/** Any later edit of the book breaks the batch seal, even if a second edit restores the same number. */
export function unseal(here: World, was: Row, next: Row): Row {
  if (!batchId(was.priceSign?.id) || next.priceSign?.id !== was.priceSign?.id) return next
  const sell = here.one('table', next.table)?.sell
  if (!sell || [sell.price, ...(sell.channels ?? []).map(p => p.field)].every(k => was.values[k] === next.values[k])) return next
  const { priceSign: _old, ...rest } = next
  return rest
}

export function wrongBatch(here: World, changes: readonly Change[]) {
  const records = changes.filter(c => c.of === 'priceRun')
  const rows = changes.filter(c => c.of === 'row' && c.now && batchId((c.now as Row).priceSign?.id) &&
    (c.was as Row | null)?.priceSign?.id !== (c.now as Row).priceSign?.id)
  if (!records.length && !rows.length) return false
  const run = records[0]?.now as PriceRun | undefined
  if (!run || records.length !== 1 || records[0]!.was || records[0]!.by !== run.by || conflict(here, run) ||
      changes.length !== run.lines.length + 1 || rows.length !== run.lines.length) return true
  const byRow = new Map(rows.map(c => [c.item, c.now as Row]))
  return run.lines.some(line => {
    const row = byRow.get(line.row), prior = here.one('row', line.row)!, table = here.one('table', prior.table)!
    return !row || row.priceSign?.id !== run.id || row.priceSign.field !== line.field || row.priceSign.large !== run.large ||
      row.values[line.field] !== (line.next === null ? undefined : line.next / 10 ** minorDigits(line.currency)) ||
      Object.keys({ ...row.values, ...prior.values }).some(k => k !== line.field && row.values[k] !== prior.values[k]) ||
      current(table, row, line.field, line.currency) !== line.after
  })
}
