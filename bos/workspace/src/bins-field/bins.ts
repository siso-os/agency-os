// origin: siso build. Fail-closed warehouse bin/shelf location registry, SKU placements, put-away/pick movements, and deterministic pick-path planner.
import { newId, type Change } from '../base/model.ts'
import type { ServerHere } from '../base/server-kind.ts'
import type { BinPlacement, WarehouseBin } from './kinds.ts'

export type BinErrorCode =
  | 'invalid_bin_code'
  | 'invalid_warehouse'
  | 'invalid_capacity'
  | 'capacity_below_occupied'
  | 'duplicate_bin'
  | 'bin_not_found'
  | 'bin_inactive'
  | 'invalid_sku'
  | 'invalid_qty'
  | 'over_capacity'
  | 'insufficient_stock'

export type BinFailure = { ok: false; status: number; error: BinErrorCode; why: string; details?: Record<string, unknown> }

export interface NormalizedBinCode {
  code: string
  zone: string
  aisle: string
  shelf: string
  bin: string
}

export interface RegisterBinInput {
  code?: string
  warehouse?: string
  zone?: string
  aisle?: string
  shelf?: string
  bin?: string
  capacity: number
  active?: boolean
  createOnly?: boolean
}

export interface BindPlacementInput {
  sku: string
  binCode: string
  warehouse?: string
  qty: number
}

export interface MoveBinStockInput {
  sku: string
  binCode: string
  warehouse?: string
  qty: number
}

export interface PickPlanInput {
  sku: string
  qty: number
  warehouse?: string
}

export interface PickPlanStep {
  binCode: string
  warehouse: string
  zone: string
  aisle: string
  shelf: string
  bin: string
  availableQty: number
  pickQty: number
}

export interface PickPlanResult {
  ok: true
  sku: string
  warehouse?: string
  requestedQty: number
  allocatedQty: number
  shortfall: number
  fulfilled: boolean
  picks: PickPlanStep[]
}

const DEFAULT_WAREHOUSE = 'main'
const SEGMENT_RE = /^[A-Z0-9]{1,8}$/
const WAREHOUSE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/
const SKU_RE = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,95}$/

const fail = (status: number, error: BinErrorCode, why: string, details?: Record<string, unknown>): BinFailure => ({
  ok: false,
  status,
  error,
  why,
  ...(details ? { details } : {}),
})

function normalizeSegment(raw: unknown, padTwoDigits: boolean): string | null {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null
  const trimmed = String(raw).trim().toUpperCase()
  if (!SEGMENT_RE.test(trimmed)) return null
  if (padTwoDigits && /^\d{1,2}$/.test(trimmed)) return trimmed.padStart(2, '0')
  return trimmed
}

export function normalizeWarehouse(raw: unknown): { ok: true; warehouse: string } | BinFailure {
  if (raw === undefined) return { ok: true, warehouse: DEFAULT_WAREHOUSE }
  if (typeof raw !== 'string') return fail(400, 'invalid_warehouse', 'Warehouse must be a non-empty string.')
  const trimmed = raw.trim()
  if (!WAREHOUSE_RE.test(trimmed)) return fail(400, 'invalid_warehouse', 'Warehouse code is invalid or empty.')
  return { ok: true, warehouse: trimmed }
}

export function normalizeSku(raw: unknown): { ok: true; sku: string } | BinFailure {
  if (typeof raw !== 'string') return fail(400, 'invalid_sku', 'SKU must be a non-empty string.')
  const trimmed = raw.trim()
  if (!SKU_RE.test(trimmed)) return fail(400, 'invalid_sku', 'SKU is invalid or empty.')
  return { ok: true, sku: trimmed }
}

/**
 * Normalizes a structured warehouse bin address to `ZONE-AISLE-SHELF-BIN` (e.g. `A-02-03-01`).
 * Accepts either `code`, individual `(zone, aisle, shelf, bin)` fields, or both (validating consistency).
 */
export function normalizeBinCode(input: {
  code?: unknown
  zone?: unknown
  aisle?: unknown
  shelf?: unknown
  bin?: unknown
}): ({ ok: true } & NormalizedBinCode) | BinFailure {
  const hasCode = input.code !== undefined && input.code !== null && String(input.code).trim() !== ''
  const hasParts = input.zone !== undefined || input.aisle !== undefined || input.shelf !== undefined || input.bin !== undefined

  let fromCode: NormalizedBinCode | null = null
  if (hasCode) {
    if (typeof input.code !== 'string') return fail(400, 'invalid_bin_code', 'Bin code must be a string in ZONE-AISLE-SHELF-BIN format.')
    const parts = input.code.trim().split('-')
    if (parts.length !== 4) return fail(400, 'invalid_bin_code', 'Bin code must have 4 dash-separated segments: ZONE-AISLE-SHELF-BIN.')
    const zone = normalizeSegment(parts[0], false)
    const aisle = normalizeSegment(parts[1], true)
    const shelf = normalizeSegment(parts[2], true)
    const bin = normalizeSegment(parts[3], true)
    if (!zone || !aisle || !shelf || !bin) return fail(400, 'invalid_bin_code', 'Bin code segments must be 1-8 alphanumeric characters.')
    fromCode = { code: `${zone}-${aisle}-${shelf}-${bin}`, zone, aisle, shelf, bin }
  }

  let fromParts: NormalizedBinCode | null = null
  if (hasParts) {
    const zone = normalizeSegment(input.zone, false)
    const aisle = normalizeSegment(input.aisle, true)
    const shelf = normalizeSegment(input.shelf, true)
    const bin = normalizeSegment(input.bin, true)
    if (!zone || !aisle || !shelf || !bin) return fail(400, 'invalid_bin_code', 'Zone, aisle, shelf, and bin must each be 1-8 alphanumeric characters.')
    fromParts = { code: `${zone}-${aisle}-${shelf}-${bin}`, zone, aisle, shelf, bin }
  }

  if (!fromCode && !fromParts) return fail(400, 'invalid_bin_code', 'Provide code (ZONE-AISLE-SHELF-BIN) or zone/aisle/shelf/bin.')
  if (fromCode && fromParts && fromCode.code !== fromParts.code) {
    return fail(400, 'invalid_bin_code', `Bin code ${fromCode.code} does not match components ${fromParts.code}.`)
  }
  return { ok: true, ...(fromCode ?? fromParts!) }
}

const naturalCmp = (a: string, b: string): number =>
  a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' }) || (a < b ? -1 : a > b ? 1 : 0)

export interface WarehouseBinView {
  id: string
  code: string
  warehouse: string
  zone: string
  aisle: string
  shelf: string
  bin: string
  capacity: number
  active: boolean
  by: string
  at: number
}

export function toBinView(record: WarehouseBin): WarehouseBinView {
  const { binSlot, ...rest } = record
  return { ...rest, bin: binSlot }
}

/** Deterministic warehouse walk comparator: `zone -> aisle -> shelf -> bin` (then `warehouse` tie-breaker). */
export function compareBinOrder(
  a: Pick<WarehouseBin, 'zone' | 'aisle' | 'shelf' | 'binSlot' | 'warehouse'>,
  b: Pick<WarehouseBin, 'zone' | 'aisle' | 'shelf' | 'binSlot' | 'warehouse'>,
): number {
  return (
    naturalCmp(a.zone, b.zone) ||
    naturalCmp(a.aisle, b.aisle) ||
    naturalCmp(a.shelf, b.shelf) ||
    naturalCmp(a.binSlot, b.binSlot) ||
    naturalCmp(a.warehouse, b.warehouse)
  )
}

export function findBin(here: ServerHere, binCode: string, warehouse?: string): WarehouseBin | undefined {
  const bins = here.all('warehouseBin')
  if (warehouse !== undefined) {
    return bins.find((one) => one.code === binCode && one.warehouse === warehouse)
  }
  const matches = bins.filter((one) => one.code === binCode)
  return matches.length === 1 ? matches[0] : matches.find((one) => one.warehouse === DEFAULT_WAREHOUSE)
}

export function occupiedQtyInBin(here: ServerHere, binCode: string, warehouse: string, excludeSku?: string): number {
  let total = 0
  for (const placement of here.all('binPlacement')) {
    if (placement.binCode === binCode && placement.warehouse === warehouse && placement.sku !== excludeSku) {
      total += placement.qty
    }
  }
  return total
}

export function listBins(
  here: ServerHere,
  filter: { warehouse?: string; zone?: string; sku?: string; activeOnly?: boolean } = {},
): { bins: WarehouseBinView[]; placements: BinPlacement[] } {
  const zoneNorm = filter.zone?.trim().toUpperCase() || undefined
  const warehouseNorm = filter.warehouse?.trim() || undefined
  const skuNorm = filter.sku?.trim() || undefined

  const bins = here
    .all('warehouseBin')
    .filter((one) => {
      if (warehouseNorm && one.warehouse !== warehouseNorm) return false
      if (zoneNorm && one.zone !== zoneNorm) return false
      if (filter.activeOnly && !one.active) return false
      return true
    })
    .sort(compareBinOrder)

  const binKeys = new Set(bins.map((one) => `${one.warehouse}\0${one.code}`))
  const placements = here
    .all('binPlacement')
    .filter((one) => {
      if (!binKeys.has(`${one.warehouse}\0${one.binCode}`)) return false
      if (skuNorm && one.sku !== skuNorm) return false
      return true
    })
    .sort((a, b) => naturalCmp(a.binCode, b.binCode) || naturalCmp(a.sku, b.sku))

  return { bins: bins.map(toBinView), placements }
}

export function planRegisterBin(
  here: ServerHere,
  actorId: string,
  input: RegisterBinInput,
  now = Date.now(),
): { ok: true; created: boolean; bin: WarehouseBinView; record: WarehouseBin; changes: Change[] } | BinFailure {
  const norm = normalizeBinCode(input)
  if (!norm.ok) return norm
  const wh = normalizeWarehouse(input.warehouse)
  if (!wh.ok) return wh
  if (typeof input.capacity !== 'number' || !Number.isSafeInteger(input.capacity) || input.capacity < 1) {
    return fail(400, 'invalid_capacity', 'Bin capacity must be a positive integer.')
  }
  if (input.active !== undefined && typeof input.active !== 'boolean') {
    return fail(400, 'invalid_bin_code', 'Bin active flag must be a boolean.')
  }

  const existing = here.all('warehouseBin').find((one) => one.code === norm.code && one.warehouse === wh.warehouse) ?? null
  if (existing && input.createOnly) {
    return fail(409, 'duplicate_bin', `Bin ${norm.code} already exists in warehouse ${wh.warehouse}.`)
  }

  const occupied = occupiedQtyInBin(here, norm.code, wh.warehouse)
  if (input.capacity < occupied) {
    return fail(409, 'capacity_below_occupied', `Cannot reduce capacity to ${input.capacity} while ${occupied} units are placed in ${norm.code}.`, {
      occupied,
      capacity: input.capacity,
    })
  }

  const next: WarehouseBin = {
    id: existing?.id ?? newId(),
    code: norm.code,
    warehouse: wh.warehouse,
    zone: norm.zone,
    aisle: norm.aisle,
    shelf: norm.shelf,
    binSlot: norm.bin,
    capacity: input.capacity,
    active: input.active ?? existing?.active ?? true,
    by: actorId,
    at: now,
  }
  const change: Change = { id: newId(), of: 'warehouseBin', item: next.id, was: existing, now: next, by: actorId, at: now }
  return { ok: true, created: !existing, bin: toBinView(next), record: next, changes: [change] }
}

export function planBindPlacement(
  here: ServerHere,
  actorId: string,
  input: BindPlacementInput,
  now = Date.now(),
): { ok: true; placement: BinPlacement; bin: WarehouseBinView; changes: Change[] } | BinFailure {
  const skuRes = normalizeSku(input.sku)
  if (!skuRes.ok) return skuRes
  const codeRes = normalizeBinCode({ code: input.binCode })
  if (!codeRes.ok) return codeRes
  const whRes = input.warehouse === undefined ? { ok: true as const, warehouse: undefined } : normalizeWarehouse(input.warehouse)
  if (!whRes.ok) return whRes
  if (typeof input.qty !== 'number' || !Number.isSafeInteger(input.qty) || input.qty < 0) {
    return fail(400, 'invalid_qty', 'Placement qty must be a non-negative integer.')
  }

  const bin = findBin(here, codeRes.code, whRes.warehouse)
  if (!bin) return fail(404, 'bin_not_found', `Bin ${codeRes.code} was not found.`)
  if (!bin.active) return fail(409, 'bin_inactive', `Bin ${bin.code} is inactive.`)

  const otherQty = occupiedQtyInBin(here, bin.code, bin.warehouse, skuRes.sku)
  if (otherQty + input.qty > bin.capacity) {
    return fail(409, 'over_capacity', `Placing ${input.qty} units exceeds bin ${bin.code} capacity (${bin.capacity}).`, {
      binCode: bin.code,
      capacity: bin.capacity,
      occupiedOther: otherQty,
      requestedQty: input.qty,
      remainingCapacity: Math.max(0, bin.capacity - otherQty),
    })
  }

  const existing = here.all('binPlacement').find(
    (one) => one.sku === skuRes.sku && one.binCode === bin.code && one.warehouse === bin.warehouse,
  ) ?? null

  const next: BinPlacement = {
    id: existing?.id ?? newId(),
    sku: skuRes.sku,
    warehouse: bin.warehouse,
    binCode: bin.code,
    qty: input.qty,
    by: actorId,
    at: now,
  }
  const change: Change = { id: newId(), of: 'binPlacement', item: next.id, was: existing, now: next, by: actorId, at: now }
  return { ok: true, placement: next, bin: toBinView(bin), changes: [change] }
}

export function putAwayToBin(
  here: ServerHere,
  actorId: string,
  input: MoveBinStockInput,
  now = Date.now(),
): { ok: true; placement: BinPlacement; bin: WarehouseBinView; movedQty: number; changes: Change[] } | BinFailure {
  const skuRes = normalizeSku(input.sku)
  if (!skuRes.ok) return skuRes
  const codeRes = normalizeBinCode({ code: input.binCode })
  if (!codeRes.ok) return codeRes
  const whRes = input.warehouse === undefined ? { ok: true as const, warehouse: undefined } : normalizeWarehouse(input.warehouse)
  if (!whRes.ok) return whRes
  if (typeof input.qty !== 'number' || !Number.isSafeInteger(input.qty) || input.qty <= 0) {
    return fail(400, 'invalid_qty', 'Put-away qty must be a positive integer.')
  }

  const bin = findBin(here, codeRes.code, whRes.warehouse)
  if (!bin) return fail(404, 'bin_not_found', `Bin ${codeRes.code} was not found.`)
  if (!bin.active) return fail(409, 'bin_inactive', `Bin ${bin.code} is inactive.`)

  const currentTotal = occupiedQtyInBin(here, bin.code, bin.warehouse)
  if (currentTotal + input.qty > bin.capacity) {
    return fail(409, 'over_capacity', `Putting away ${input.qty} units exceeds bin ${bin.code} capacity (${bin.capacity}).`, {
      binCode: bin.code,
      capacity: bin.capacity,
      occupied: currentTotal,
      requestedQty: input.qty,
      remainingCapacity: Math.max(0, bin.capacity - currentTotal),
    })
  }

  const existing = here.all('binPlacement').find(
    (one) => one.sku === skuRes.sku && one.binCode === bin.code && one.warehouse === bin.warehouse,
  ) ?? null

  const next: BinPlacement = {
    id: existing?.id ?? newId(),
    sku: skuRes.sku,
    warehouse: bin.warehouse,
    binCode: bin.code,
    qty: (existing?.qty ?? 0) + input.qty,
    by: actorId,
    at: now,
  }
  const change: Change = { id: newId(), of: 'binPlacement', item: next.id, was: existing, now: next, by: actorId, at: now }
  return { ok: true, placement: next, bin: toBinView(bin), movedQty: input.qty, changes: [change] }
}

export function pickFromBin(
  here: ServerHere,
  actorId: string,
  input: MoveBinStockInput,
  now = Date.now(),
): { ok: true; placement: BinPlacement; bin: WarehouseBinView; pickedQty: number; changes: Change[] } | BinFailure {
  const skuRes = normalizeSku(input.sku)
  if (!skuRes.ok) return skuRes
  const codeRes = normalizeBinCode({ code: input.binCode })
  if (!codeRes.ok) return codeRes
  const whRes = input.warehouse === undefined ? { ok: true as const, warehouse: undefined } : normalizeWarehouse(input.warehouse)
  if (!whRes.ok) return whRes
  if (typeof input.qty !== 'number' || !Number.isSafeInteger(input.qty) || input.qty <= 0) {
    return fail(400, 'invalid_qty', 'Pick qty must be a positive integer.')
  }

  const bin = findBin(here, codeRes.code, whRes.warehouse)
  if (!bin) return fail(404, 'bin_not_found', `Bin ${codeRes.code} was not found.`)
  if (!bin.active) return fail(409, 'bin_inactive', `Bin ${bin.code} is inactive.`)

  const existing = here.all('binPlacement').find(
    (one) => one.sku === skuRes.sku && one.binCode === bin.code && one.warehouse === bin.warehouse,
  ) ?? null
  const available = existing?.qty ?? 0
  if (!existing || available < input.qty) {
    return fail(409, 'insufficient_stock', `Cannot pick ${input.qty} of ${skuRes.sku} from ${bin.code}: only ${available} available.`, {
      binCode: bin.code,
      sku: skuRes.sku,
      availableQty: available,
      requestedQty: input.qty,
    })
  }

  const next: BinPlacement = {
    ...existing,
    qty: available - input.qty,
    by: actorId,
    at: now,
  }
  const change: Change = { id: newId(), of: 'binPlacement', item: next.id, was: existing, now: next, by: actorId, at: now }
  return { ok: true, placement: next, bin: toBinView(bin), pickedQty: input.qty, changes: [change] }
}

/**
 * Deterministic Pick Path Planner: allocates requested SKU quantity across active bins sorted by
 * `zone -> aisle -> shelf -> bin` to minimize warehouse walking, flagging exact shortfall when stock < requested.
 */
export function suggestPickPlan(here: ServerHere, input: PickPlanInput): PickPlanResult | BinFailure {
  const skuRes = normalizeSku(input.sku)
  if (!skuRes.ok) return skuRes
  const whRes = input.warehouse === undefined ? { ok: true as const, warehouse: undefined } : normalizeWarehouse(input.warehouse)
  if (!whRes.ok) return whRes
  if (typeof input.qty !== 'number' || !Number.isSafeInteger(input.qty) || input.qty <= 0) {
    return fail(400, 'invalid_qty', 'Requested pick qty must be a positive integer.')
  }

  const activeBins = new Map<string, WarehouseBin>()
  for (const bin of here.all('warehouseBin')) {
    if (!bin.active) continue
    if (whRes.warehouse !== undefined && bin.warehouse !== whRes.warehouse) continue
    activeBins.set(`${bin.warehouse}\0${bin.code}`, bin)
  }

  const candidates: { bin: WarehouseBin; qty: number }[] = []
  for (const placement of here.all('binPlacement')) {
    if (placement.sku !== skuRes.sku || placement.qty <= 0) continue
    const bin = activeBins.get(`${placement.warehouse}\0${placement.binCode}`)
    if (!bin) continue
    candidates.push({ bin, qty: placement.qty })
  }

  candidates.sort((a, b) => compareBinOrder(a.bin, b.bin))

  let remaining = input.qty
  let allocatedQty = 0
  const picks: PickPlanStep[] = []
  for (const { bin, qty } of candidates) {
    if (remaining <= 0) break
    const pickQty = Math.min(remaining, qty)
    picks.push({
      binCode: bin.code,
      warehouse: bin.warehouse,
      zone: bin.zone,
      aisle: bin.aisle,
      shelf: bin.shelf,
      bin: bin.binSlot,
      availableQty: qty,
      pickQty,
    })
    allocatedQty += pickQty
    remaining -= pickQty
  }

  const shortfall = Math.max(0, input.qty - allocatedQty)
  return {
    ok: true,
    sku: skuRes.sku,
    ...(whRes.warehouse !== undefined ? { warehouse: whRes.warehouse } : {}),
    requestedQty: input.qty,
    allocatedQty,
    shortfall,
    fulfilled: shortfall === 0,
    picks,
  }
}
