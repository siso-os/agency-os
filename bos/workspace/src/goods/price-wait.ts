// Waiting-for-yes queue for supplier retail prices and per-category margin floor settings.
// A supplier's retail price never becomes our selling price by itself: it waits here for an owner/approver's yes.
import { minorDigits } from '@siso-blocks/bos'
import { fold } from '../base/fold.ts'
import { isDeputyOrOwner, isOwner, standsFor, works, type World } from '../base/line.ts'
import { newId, type Change, type House, type Person, type Row, type Table } from '../base/model.ts'
import type { ServerHere } from '../base/server-kind.ts'
import { DEFAULT_LIMIT, costFor, currencyOf, guard, valid } from '../prices/guard.ts'
import { reverse, type PriceMove, type PriceRun } from '../prices/batch.ts'
import { limitsOf, noSupplierPrices } from '../roles/api.ts'
import { standsAt } from '../supply/pairs.ts'
import { homeOf, sharesOf } from '../supply/door.ts'
import { centsIn } from './list.ts'
import {
  MAX_MARGIN_FLOOR_PCT,
  categoryOf,
  marginCheck,
  marginFloorFor,
  marginFloorsOf,
  provisionalPrice,
  type MarginCheck,
  type ResolvedMarginFloor,
} from './margin.ts'
import type { MarginFloors, PriceWait } from './kind.ts'

const DAY = 86_400_000
const MAX_BATCH = 500
const plainModel = (s: unknown) => (typeof s === 'string' ? s.toUpperCase().replace(/[^A-Z0-9]/g, '') : '')

/** Only owners and cost-authorized deputies may view/approve waiting supplier retail prices or edit margin floors. */
export function canApprovePrices(here: World, me: Person | undefined): boolean {
  if (!me || !works(me) || me.agent || me.access === 'guest') return false
  if (isOwner(me)) return true
  return !noSupplierPrices(here, limitsOf(here, me)) && (isDeputyOrOwner(here, me) || here.all('person').some((p) => isOwner(p) && standsFor(here, p) === me.id))
}

export interface WaitingPriceItem {
  row: string
  table: string
  name: string
  code: string
  category?: string
  currency: string
  currentPrice?: number
  supplierRetail: number
  cost?: number
  provisional?: number
  floorPct: number
  floorSource: ResolvedMarginFloor['source']
  warning: MarginCheck
  daysWaiting: number
  overdue: boolean
  waitingSince: number
  seller?: string
  supplierCode?: string
  modelMismatch: boolean
  source: 'new_product' | 'supplier_sheet'
}

export interface CategoryFloorSummary {
  id: string
  label: string
  pct: number
  source: 'category' | 'default'
  products: number
}

export interface ApprovePriceInput {
  row: string
  price: number
  reason?: string
  confirmLarge?: boolean
  allowLowMargin?: boolean
}

export interface ApprovePriceOutcome {
  row: string
  ok: boolean
  price?: number
  previous?: number | null
  warning?: MarginCheck
  why?: 'invalid' | 'duplicate' | 'gone' | 'merged' | 'no_price_field' | 'below_cost' | 'low_margin' | 'floor' | 'large' | 'unchanged'
}

const nameOfRow = (table: Table, row: Row): string => {
  const first = table.fields[0]
  return first ? String(row.values[first.id] ?? '').trim() : row.id
}

const codeOfRow = (table: Table, row: Row): string => {
  const field = table.sell?.code
  if (!field) return ''
  const v = row.values[field]
  return typeof v === 'string' || typeof v === 'number' ? String(v).trim() : ''
}

const rowModel = (table: Table, row: Row): string => {
  const modelField = table.fields.find((f) => fold(f.name) === 'model' || fold(f.id) === 'model')
  return plainModel(modelField ? row.values[modelField.id] : '')
}

/** Collect all products waiting for a selling-price yes: newly created supplier items + matched supplier retail updates. */
export function waitingPrices(here: World, now = Date.now()): {
  total: number
  overdueCount: number
  floors: ReturnType<typeof marginFloorsOf>
  items: WaitingPriceItem[]
} {
  const house = here.one('house', 'house')
  const floors = marginFloorsOf(house)
  const tables = new Map(here.all('table').filter((t) => !!t.sell?.price).map((t) => [t.id, t]))

  // Index active supplier lines with retail price `line.sell` by matched row id.
  const sheetByRow = new Map<string, { seller: string; code: string; sell: number; cost?: number; model?: string; currency: string; at: number }>()
  const activePairs = new Map<string, { seller: string; code: string; at: number }>()
  for (const pair of here.all('pair')) {
    const held = standsAt(pair).held
    if (!held) continue
    const key = `${pair.seller}\0${pair.code.trim().toUpperCase()}`
    activePairs.set(key, { seller: pair.seller, code: pair.code, at: held.at })
  }
  const pairRow = new Map<string, string>()
  for (const pair of here.all('pair')) {
    const held = standsAt(pair).held
    if (held) pairRow.set(`${pair.seller}\0${pair.code.trim().toUpperCase()}`, held.row)
  }
  const shares = sharesOf(here, new Set([...pairRow.values()].map((id) => homeOf(here, id))))
  for (const sup of here.all('supply')) {
    if (sup.off) continue
    const at = sup.read ?? sup.at
    for (const line of sup.lines) {
      if (!valid(line.sell) || line.sell <= 0) continue
      const key = `${sup.seller}\0${line.code.trim().toUpperCase()}`
      const holder = pairRow.get(key)
      if (!holder) continue
      // Every colour that was parted from it is sold by the same line.
      for (const rowId of [holder, ...shares(homeOf(here, holder), line).others]) {
        const prev = sheetByRow.get(rowId)
        if (prev && at <= prev.at) continue
        sheetByRow.set(rowId, {
          seller: sup.seller,
          code: line.code,
          sell: line.sell,
          ...(valid(line.price) && line.price > 0 ? { cost: line.price } : {}),
          ...(line.model ? { model: line.model } : {}),
          currency: sup.currency,
          at,
        })
      }
    }
  }

  const items: WaitingPriceItem[] = []
  for (const row of here.all('row')) {
    if (row.bin || row.joined) continue
    const table = tables.get(row.table)
    if (!table || !table.sell?.price) continue
    const currency = currencyOf(here, table)
    const currentPrice = centsIn(row.values[table.sell.price], currency)
    const wait = row.priceWait
    const sheet = sheetByRow.get(row.id)

    let supplierRetail: number | undefined
    let waitingSince: number | undefined
    let seller: string | undefined
    let supplierCode: string | undefined
    let sheetCost: number | undefined
    let modelMismatch = false
    let source: 'new_product' | 'supplier_sheet' = 'new_product'

    if (wait && wait.currency === currency && valid(wait.supplierRetail) && wait.supplierRetail > 0) {
      supplierRetail = wait.supplierRetail
      waitingSince = wait.at
      seller = wait.seller
      supplierCode = wait.code
      // A wait written while the supplier's first prices were held has no cost: the line's price, once let in, is the one every colour of it reads.
      sheetCost = wait.cost ?? (sheet && sheet.currency === currency && sheet.seller === wait.seller && sheet.code.trim().toUpperCase() === (wait.code ?? '').trim().toUpperCase() ? sheet.cost : undefined)
      source = 'new_product'
    } else if (sheet && sheet.currency === currency && sheet.sell !== currentPrice) {
      const dismissed = (row.priceWaitDismissed ?? []).some(
        (d) => d.seller === sheet.seller && d.code.trim().toUpperCase() === sheet.code.trim().toUpperCase() && d.cents === sheet.sell,
      )
      if (!dismissed) {
        supplierRetail = sheet.sell
        waitingSince = sheet.at
        seller = sheet.seller
        supplierCode = sheet.code
        sheetCost = sheet.cost
        source = 'supplier_sheet'
      }
    }

    if (supplierRetail === undefined || waitingSince === undefined) continue
    if (sheet?.model) {
      const ourModel = rowModel(table, row)
      const theirModel = plainModel(sheet.model)
      if (ourModel && theirModel && ourModel !== theirModel) modelMismatch = true
    }

    const baseCost = costFor(here, table, row)
    const cost = baseCost !== undefined && sheetCost !== undefined ? Math.min(baseCost, sheetCost) : (baseCost ?? sheetCost)
    const floor = marginFloorFor(house, table, row)
    const prov = provisionalPrice(cost, floor.pct, currency)
    const warning = marginCheck(supplierRetail, cost, floor.pct)
    const daysWaiting = Math.max(0, Math.floor((now - waitingSince) / DAY))
    const overdue = daysWaiting > floors.overdueDays

    items.push({
      row: row.id,
      table: table.id,
      name: nameOfRow(table, row),
      code: codeOfRow(table, row),
      ...(floor.categoryLabel ? { category: floor.categoryLabel } : {}),
      currency,
      ...(currentPrice !== undefined ? { currentPrice } : {}),
      supplierRetail,
      ...(cost !== undefined ? { cost } : {}),
      ...(prov !== undefined ? { provisional: prov } : {}),
      floorPct: floor.pct,
      floorSource: floor.source,
      warning,
      daysWaiting,
      overdue,
      waitingSince,
      ...(seller ? { seller } : {}),
      ...(supplierCode ? { supplierCode } : {}),
      modelMismatch,
      source,
    })
  }

  items.sort((a, z) => Number(z.overdue) - Number(a.overdue) || a.waitingSince - z.waitingSince || a.name.localeCompare(z.name))
  return {
    total: items.length,
    overdueCount: items.filter((one) => one.overdue).length,
    floors,
    items,
  }
}

/** Summarize every product category found across sell tables with its active minimum margin floor. */
export function categoryFloors(here: World): { floors: ReturnType<typeof marginFloorsOf>; categories: CategoryFloorSummary[] } {
  const house = here.one('house', 'house')
  const floors = marginFloorsOf(house)
  const map = new Map<string, CategoryFloorSummary>()

  for (const table of here.all('table')) {
    if (!table.sell?.group) continue
    const field = table.fields.find((f) => f.id === table.sell!.group)
    if (field?.type === 'choice') {
      for (const opt of field.options ?? []) {
        const key = opt.id
        if (!map.has(key)) {
          const explicit = key in floors.byCategory ? floors.byCategory[key] : floors.byCategory[fold(opt.label)]
          map.set(key, {
            id: key,
            label: opt.label,
            pct: explicit ?? floors.defaultPct,
            source: explicit !== undefined ? 'category' : 'default',
            products: 0,
          })
        }
      }
    }
    for (const row of here.all('row')) {
      if (row.table !== table.id || row.bin || row.joined) continue
      const cat = categoryOf(table, row)
      if (!cat.id) continue
      const existing = map.get(cat.id)
      if (existing) { existing.products += 1; continue }
      const resolved = marginFloorFor(house, table, { ...row, marginFloorPct: undefined })
      map.set(cat.id, {
        id: cat.id,
        label: cat.label ?? cat.id,
        pct: resolved.pct,
        source: resolved.source === 'category' ? 'category' : 'default',
        products: 1,
      })
    }
  }
  return { floors, categories: [...map.values()].sort((a, z) => a.label.localeCompare(z.label)) }
}

const setPriceValue = (row: Row, field: string, cents: number | null, currency: string): Record<string, unknown> => {
  const values = { ...row.values }
  if (cents === null) delete values[field]
  else values[field] = cents / 10 ** minorDigits(currency)
  return values
}

const makeRunId = () => `PB-${newId().slice(0, 12).toLowerCase().replace(/[^a-z0-9]/g, '0').padEnd(12, '0')}`

/** Server handler for POST /modules/goods/price-wait. */
export async function priceWaitCall(
  here: ServerHere,
  who: string,
  body: Record<string, unknown>,
  commit: (changes: Change[]) => Promise<boolean>,
  now = Date.now(),
): Promise<Response> {
  const reply = (data: object, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } })
  const me = here.one('person', who)
  if (!canApprovePrices(here, me)) return reply({ error: 'forbidden' }, 403)
  const action = body.action

  if (action === 'settings') {
    return reply(categoryFloors(here))
  }

  if (action === 'save_settings') {
    const house = here.one('house', 'house')
    if (!house) return reply({ error: 'no_house' }, 500)
    const defaultPct = body.defaultPct
    if (typeof defaultPct !== 'number' || !Number.isFinite(defaultPct) || defaultPct < 0 || defaultPct > MAX_MARGIN_FLOOR_PCT) {
      return reply({ error: 'invalid_default_pct' }, 422)
    }
    const rawByCat = body.byCategory
    if (rawByCat !== undefined && (!rawByCat || typeof rawByCat !== 'object' || Array.isArray(rawByCat))) {
      return reply({ error: 'invalid_categories' }, 422)
    }
    const byCategory: Record<string, number> = {}
    for (const [k, v] of Object.entries((rawByCat as Record<string, unknown>) ?? {})) {
      const key = k.trim()
      if (!key) continue
      if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > MAX_MARGIN_FLOOR_PCT) {
        return reply({ error: 'invalid_category_pct', category: key }, 422)
      }
      byCategory[key] = Math.round(v * 10) / 10
    }
    const overdueDays = body.overdueDays === undefined ? (house.marginFloors?.overdueDays ?? 3) : body.overdueDays
    if (typeof overdueDays !== 'number' || !Number.isInteger(overdueDays) || overdueDays < 1 || overdueDays > 90) {
      return reply({ error: 'invalid_overdue_days' }, 422)
    }
    if (body.warns !== undefined && typeof body.warns !== 'boolean') return reply({ error: 'invalid_warns' }, 422)
    const warns = body.warns ?? house.marginFloors?.warns
    const nextHouse: House = {
      ...house,
      marginFloors: { defaultPct: Math.round(defaultPct * 10) / 10, byCategory, overdueDays, ...(warns ? { warns } : {}) },
    }
    const changes: Change[] = [{ id: newId(), of: 'house', item: 'house', was: house, now: nextHouse, by: who, at: now }]

    if (body.productOverrides && typeof body.productOverrides === 'object' && !Array.isArray(body.productOverrides)) {
      for (const [rowId, pct] of Object.entries(body.productOverrides as Record<string, unknown>)) {
        const row = here.one('row', rowId)
        if (!row || row.bin) return reply({ error: 'row_not_found', row: rowId }, 404)
        if (pct !== null && (typeof pct !== 'number' || !Number.isFinite(pct) || pct < 0 || pct > MAX_MARGIN_FLOOR_PCT)) {
          return reply({ error: 'invalid_product_pct', row: rowId }, 422)
        }
        const { marginFloorPct: _old, ...rest } = row
        const nextRow: Row = pct === null ? { ...rest, by: who, at: now } : { ...rest, marginFloorPct: Math.round(pct * 10) / 10, by: who, at: now }
        changes.push({ id: newId(), of: 'row', item: row.id, was: row, now: nextRow, by: who, at: now })
      }
    }
    await commit(changes)
    return reply({ ok: true, marginFloors: nextHouse.marginFloors })
  }

  if (action === 'queue') {
    return reply(waitingPrices(here, now))
  }

  if (action === 'approve') {
    if (!Array.isArray(body.items) || !body.items.length || body.items.length > MAX_BATCH) {
      return reply({ error: 'invalid_items' }, 400)
    }
    const house = here.one('house', 'house')
    const queue = waitingPrices(here, now)
    const queueByRow = new Map(queue.items.map((q) => [q.row, q]))
    const batchReason = typeof body.reason === 'string' ? body.reason.trim() : ''
    const seen = new Set<string>()
    const outcomes: ApprovePriceOutcome[] = []
    const lines: PriceMove[] = []
    const rowChanges: Change[] = []
    const runId = makeRunId()
    let anyLarge = false

    for (const raw of body.items as ApprovePriceInput[]) {
      const rowId = typeof raw?.row === 'string' ? raw.row.trim() : ''
      const price = raw?.price
      if (!rowId || !valid(price) || price <= 0) {
        outcomes.push({ row: rowId, ok: false, why: 'invalid' })
        continue
      }
      if (seen.has(rowId)) {
        outcomes.push({ row: rowId, ok: false, why: 'duplicate' })
        continue
      }
      seen.add(rowId)
      const row = here.one('row', rowId)
      if (!row || row.bin) { outcomes.push({ row: rowId, ok: false, why: 'gone' }); continue }
      if (row.joined) { outcomes.push({ row: rowId, ok: false, why: 'merged' }); continue }
      const table = here.one('table', row.table)
      const field = table?.sell?.price
      if (!table || !field) { outcomes.push({ row: rowId, ok: false, why: 'no_price_field' }); continue }

      const currency = currencyOf(here, table)
      const previous = centsIn(row.values[field], currency) ?? null
      const qItem = queueByRow.get(rowId)
      const baseCost = costFor(here, table, row)
      const cost = qItem?.cost ?? baseCost
      const floor = marginFloorFor(house, table, row)
      const warning = marginCheck(price, cost, floor.pct)
      const reason = (raw.reason ?? batchReason).trim()

      // Enforce static product floor if set
      if (row.priceRule && price < row.priceRule.floor && !row.priceRule.soft) {
        outcomes.push({ row: rowId, ok: false, warning, why: 'floor' })
        continue
      }
      // Enforce below-cost guard: refused unless explicit allowLowMargin + reason
      if (warning.kind === 'below_cost' && !(raw.allowLowMargin === true && reason)) {
        outcomes.push({ row: rowId, ok: false, warning, why: 'below_cost' })
        continue
      }
      // Enforce category minimum margin floor: requires explicit allowLowMargin confirmation (never silent)
      if (warning.kind === 'low_margin' && raw.allowLowMargin !== true) {
        outcomes.push({ row: rowId, ok: false, warning, why: 'low_margin' })
        continue
      }
      // Enforce large price move guard (>30% or row limit) when changing an existing price
      const limit = row.priceRule?.limit ?? DEFAULT_LIMIT
      if (previous !== null && previous > 0 && BigInt(Math.abs(price - previous)) * 100n > BigInt(previous) * BigInt(limit)) {
        if (raw.confirmLarge !== true) {
          outcomes.push({ row: rowId, ok: false, warning, why: 'large' })
          continue
        }
        anyLarge = true
      }
      if (previous === price && !row.priceWait) {
        outcomes.push({ row: rowId, ok: false, warning, why: 'unchanged' })
        continue
      }

      const { priceWait: wasWait, ...restRow } = row
      const nextValues = setPriceValue(row, field, price, currency)
      const nextRow: Row = {
        ...restRow,
        values: nextValues,
        at: now,
        by: who,
        priceSign: { id: runId, field, large: anyLarge || raw.confirmLarge === true, ...(reason ? { reason } : {}) },
        priceWaitFrom: { runId, ...(wasWait ? { was: wasWait } : {}) },
      }
      lines.push({
        row: row.id,
        field,
        currency,
        previous,
        next: price,
        before: previous,
        after: price,
        prior: row.priceSign?.id ?? null,
      })
      rowChanges.push({ id: newId(), of: 'row', item: row.id, was: row, now: nextRow, by: who, at: now })
      outcomes.push({ row: row.id, ok: true, price, previous, warning })
    }

    if (lines.length) {
      const run: PriceRun = {
        id: runId,
        by: who,
        at: now,
        lines,
        reason: batchReason || 'Approved supplier retail price',
        large: anyLarge,
      }
      const runChange: Change = { id: newId(), of: 'priceRun', item: run.id, was: null, now: run, by: who, at: now }
      await commit([runChange, ...rowChanges])
    }

    return reply({ runId: lines.length ? runId : null, applied: lines.length, items: outcomes })
  }

  if (action === 'dismiss') {
    if (!Array.isArray(body.items) || !body.items.length || body.items.length > MAX_BATCH) {
      return reply({ error: 'invalid_items' }, 400)
    }
    const queue = waitingPrices(here, now)
    const queueByRow = new Map(queue.items.map((q) => [q.row, q]))
    const changes: Change[] = []
    let dismissed = 0

    for (const raw of body.items as { row?: string; seller?: string; code?: string; supplierRetail?: number }[]) {
      const rowId = typeof raw?.row === 'string' ? raw.row.trim() : ''
      const row = here.one('row', rowId)
      if (!row || row.bin) continue
      const q = queueByRow.get(rowId)
      const seller = raw.seller ?? q?.seller
      const code = raw.code ?? q?.supplierCode
      const cents = raw.supplierRetail ?? q?.supplierRetail
      const { priceWait: _cleared, ...rest } = row
      const prev = row.priceWaitDismissed ?? []
      const nextDismissed = seller && code && valid(cents)
        ? [...prev.filter((d) => !(d.seller === seller && d.code.trim().toUpperCase() === code.trim().toUpperCase())), { seller, code, cents, by: who, at: now }]
        : prev
      const nextRow: Row = { ...rest, ...(nextDismissed.length ? { priceWaitDismissed: nextDismissed } : {}), by: who, at: now }
      changes.push({ id: newId(), of: 'row', item: row.id, was: row, now: nextRow, by: who, at: now })
      dismissed += 1
    }
    if (changes.length) await commit(changes)
    return reply({ dismissed })
  }

  if (action === 'undo') {
    const runId = typeof body.runId === 'string' ? body.runId.trim() : ''
    if (!runId) return reply({ error: 'invalid_run' }, 400)
    const run = here.one('priceRun', runId)
    if (!run || run.undo) return reply({ error: 'run_not_found' }, 404)
    if (now>=run.at+604800000) return reply({ error:'expired' },409)
    const undoRun = reverse(run, who)
    if (here.one('priceRun', undoRun.id)) return reply({ error: 'already_undone' }, 409)

    const rowChanges: Change[] = []
    for (const line of undoRun.lines) {
      const row = here.one('row', line.row)
      if (!row || row.bin) return reply({ error: 'row_changed', row: line.row }, 409)
      if (row.priceSign?.id !== run.id) return reply({ error: 'price_changed_since', row: line.row }, 409)
      const { priceWaitFrom, priceSign: _sig, ...rest } = row
      const restoreWait: PriceWait | undefined = priceWaitFrom?.runId === run.id ? priceWaitFrom.was : undefined
      const nextRow: Row = {
        ...rest,
        values: setPriceValue(row, line.field, line.next, line.currency),
        ...(restoreWait ? { priceWait: restoreWait } : {}),
        by: who,
        at: now,
      }
      rowChanges.push({ id: newId(), of: 'row', item: row.id, was: row, now: nextRow, by: who, at: now })
    }
    const undoChange: Change = { id: newId(), of: 'priceRun', item: undoRun.id, was: null, now: undoRun, by: who, at: now }
    await commit([undoChange, ...rowChanges])
    return reply({ ok: true, undoRunId: undoRun.id, restored: rowChanges.length })
  }

  return reply({ error: 'unknown_action' }, 400)
}
