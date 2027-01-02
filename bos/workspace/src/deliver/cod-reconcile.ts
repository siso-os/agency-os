// origin: siso build. Pure integer-money (BigInt) carrier COD reconciliation & return-to-warehouse discrepancy tracking.
// Zero float math, zero PII/cost leakage, strict idempotent batch replay protection, and server-side RBAC planners.
import { fold } from '../base/fold.ts'
import { isOwner, standsFor, works, type World } from '../base/line.ts'
import { same } from '../base/merge.ts'
import { newId, type Change, type House, type Order, type Parcel, type ParcelGot, type Payment, type Person } from '../base/model.ts'
import { limitsOf } from '../roles/api.ts'
import type {
  CodBatch,
  CodDiscrepancyState,
  CodDispute,
  CodDisputeAsk,
  CodImportAsk,
  CodPayoutBatchLine,
  CodPayoutInputRow,
  CodReconcileQuery,
  CodReturnConfirmAsk,
  ReturnCondition,
} from './kinds.ts'
import { bornOn, carrierOf, carriersOf, ownName, stepOf } from './parcel.ts'

export const DEFAULT_OVERDUE_DAYS = 3
export const MAX_OVERDUE_DAYS = 365
export const MAX_BATCH_ROWS = 5000

export const ACTIONABLE_STATES: readonly CodDiscrepancyState[] = [
  'overdue_cod',
  'short_remit',
  'over_remit',
  'return_missing',
  'unknown_tracking',
  'duplicate_batch',
]

export const ALL_COD_STATES: readonly CodDiscrepancyState[] = [
  'overdue_cod',
  'short_remit',
  'over_remit',
  'return_missing',
  'unknown_tracking',
  'duplicate_batch',
  'pending_cod',
  'return_received',
  'matched',
]

const DAY_MS = 86_400_000
const FAILED_RETURN_RE = /\b(failed[_\s-]?delivery|returning|returned|return[_\s-]?to[_\s-]?sender|chuyen[_\s-]?hoan|hoan[_\s-]?hang)\b/i

export type CodHere = Pick<World, 'all' | 'one'>

/** Format epoch ms as local-independent UTC YYYY-MM-DD key. */
export function isoDayOf(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10)
}

/** Validate a real calendar YYYY-MM-DD date string. */
export function isValidDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const dt = new Date(Date.UTC(y!, m! - 1, d!))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m! - 1 && dt.getUTCDate() === d
}

/** Exact integer day difference (`end - start` in whole days). */
export function daysBetween(start: string, end: string): number {
  if (!isValidDay(start) || !isValidDay(end)) return 0
  const [sy, sm, sd] = start.split('-').map(Number)
  const [ey, em, ed] = end.split('-').map(Number)
  const sMs = Date.UTC(sy!, sm! - 1, sd!)
  const eMs = Date.UTC(ey!, em! - 1, ed!)
  return Math.trunc((eMs - sMs) / DAY_MS)
}

/** Normalize tracking codes, batch refs, and identifiers for deterministic matching. */
export function normCode(value: string | undefined): string {
  return (value ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
}

/** Normalize carrier label/id for matching. */
function normCarrier(value: string | undefined): string {
  return fold(value ?? '').replace(/[^a-z0-9]+/g, '')
}

/** Parse an exact integer minor-unit amount into BigInt; rejects floats, NaN, Infinity, or malformed text. */
export function parseExactMinor(value: unknown, { allowNegative = false }: { allowNegative?: boolean } = {}): bigint | null {
  if (typeof value === 'bigint') {
    if (!allowNegative && value < 0n) return null
    return value
  }
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) return null
    if (!allowNegative && value < 0) return null
    return BigInt(value)
  }
  if (typeof value === 'string') {
    const cleaned = value.trim()
    if (!cleaned) return null
    if (!/^-?\d+$/.test(cleaned)) return null
    const parsed = BigInt(cleaned)
    if (!allowNegative && parsed < 0n) return null
    return parsed
  }
  return null
}

/** Convert BigInt minor units to a safe JS integer; throws if out of safe integer range. */
export function toSafeMinor(value: bigint): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new RangeError('Minor unit value exceeds safe integer range')
  }
  return Number(value)
}

/** Map ParcelGot.how <-> API ReturnCondition. */
export function gotToCondition(how: ParcelGot['how']): ReturnCondition {
  return how === 'whole' ? 'good' : how === 'broken' ? 'damaged' : 'missing_items'
}

export function conditionToGot(condition: ReturnCondition): ParcelGot['how'] {
  return condition === 'good' ? 'whole' : condition === 'damaged' ? 'broken' : 'short'
}

export function isReturnCondition(value: unknown): value is ReturnCondition {
  return value === 'good' || value === 'damaged' || value === 'missing_items'
}

/** Resolve effective overdue COD threshold in days. */
export function overdueThresholdOf(house: Pick<House, 'codOverdueDays'> | undefined, override?: unknown): number {
  const pick = (v: unknown): number | undefined => {
    const n = typeof v === 'string' && /^\d+$/.test(v.trim()) ? Number(v.trim()) : typeof v === 'number' ? v : NaN
    return Number.isSafeInteger(n) && n >= 1 && n <= MAX_OVERDUE_DAYS ? n : undefined
  }
  return pick(override) ?? pick(house?.codOverdueDays) ?? DEFAULT_OVERDUE_DAYS
}

/** True when a parcel is in returning/returned/failed-delivery status. */
export function isReturningParcel(parcel: Pick<Parcel, 'state' | 'steps'>): boolean {
  if (parcel.state === 'back') return true
  if (parcel.state === 'out' || parcel.state === 'taken') {
    const last = parcel.steps.at(-1)
    if (last?.why && FAILED_RETURN_RE.test(last.why)) return true
  }
  return false
}

// ---- RBAC walls

/** Finance, owner, owner cover, deputy, or a role with full bills write access. Never agents, guests, sellers, or read-only viewers. */
export function canWriteCodReconcile(here: CodHere, me: Person | undefined): boolean {
  if (!me || me.agent || me.access === 'guest' || !works(me)) return false
  if (isOwner(me)) return true
  if (here.all('person').some((p) => isOwner(p) && standsFor(here as World, p) === me.id)) return true
  const limits = limitsOf(here as World, me)
  if (!limits.length) return false
  if (limits.some(({ roles }) => roles.some((r) => r.deputy))) return true
  return limits.some(({ roles }) =>
    roles.some((r) => r.parts.bills?.sees === 'all' && (r.parts.bills?.change === true || r.parts.bills?.add === true)),
  )
}

/** Warehouse, owner, owner cover, deputy, or a role with full orders edit access (e.g. warehouse/manager). Never agents or guests. */
export function canConfirmReturn(here: CodHere, me: Person | undefined): boolean {
  if (!me || me.agent || me.access === 'guest' || !works(me)) return false
  if (isOwner(me)) return true
  if (here.all('person').some((p) => isOwner(p) && standsFor(here as World, p) === me.id)) return true
  const limits = limitsOf(here as World, me)
  if (!limits.length) return false
  if (limits.some(({ roles }) => roles.some((r) => r.deputy))) return true
  return limits.some(({ roles }) =>
    roles.some((r) => r.parts.orders?.sees === 'all' && r.parts.orders?.change === true),
  )
}

/** Read access for COD reconciliation queue: finance, warehouse, deputy, or owner. Sellers & viewers get 403. */
export function canViewCodReconcile(here: CodHere, me: Person | undefined): boolean {
  return canWriteCodReconcile(here, me) || canConfirmReturn(here, me)
}

// ---- CSV parsing (exact integer minor units)

function splitCsvLine(line: string, delimiter: string): string[] {
  const out: string[] = []
  let cur = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i += 1 }
      else if (ch === '"') inQuotes = false
      else cur += ch
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === delimiter) {
      out.push(cur.trim())
      cur = ''
    } else {
      cur += ch
    }
  }
  out.push(cur.trim())
  return out
}

const HEADER_ALIASES: Record<keyof CodPayoutInputRow, readonly string[]> = {
  carrier: ['carrier', 'carrierid', 'carriername', 'donvi', 'nhavanchuyen', 'dvvc'],
  trackingCode: ['trackingcode', 'tracking', 'trackingnumber', 'trackingno', 'waybill', 'waybillno', 'mavandon', 'sovanđon', 'sovandon', 'mavd'],
  remittedMinor: ['remittedminor', 'remitted', 'cod', 'codamount', 'codremitted', 'tienthuho', 'thuho', 'thucnhan', 'sotienthuho'],
  shippingFeeMinor: ['shippingfeeminor', 'shippingfee', 'fee', 'deliveryfee', 'phiship', 'phigiao', 'phivanchuyen', 'cuocphi'],
  returnFeeMinor: ['returnfeeminor', 'returnfee', 'phihoan', 'phichuyenhoan'],
  settledAt: ['settledat', 'settledon', 'paidon', 'paymentdate', 'ngaydoisoat', 'ngaythanhtoan', 'ngaychuyentien'],
  batchRef: ['batchref', 'batch', 'statementref', 'maphien', 'madoisoat', 'mabangke'],
}

function normHeader(raw: string): string {
  return fold(raw).replace(/[^a-z0-9]/g, '')
}

export interface ParsedPayoutResult {
  ok: true
  rows: ValidatedPayoutRow[]
}

export interface ParsedPayoutError {
  ok: false
  error: string
  row?: number
}

export interface ValidatedPayoutRow {
  row: number
  carrier: string
  trackingCode: string
  remittedMinor: bigint
  shippingFeeMinor: bigint
  returnFeeMinor: bigint
  settledAt: string
  batchRef: string
}

/** Parse carrier payout CSV text into validated exact-integer rows (zero floats). */
export function parseCodPayoutCsv(
  csvText: string,
  defaults: { carrier?: string; batchRef?: string; settledAt?: string; today: string },
): ParsedPayoutResult | ParsedPayoutError {
  const clean = csvText.replace(/^\uFEFF/, '').trim()
  if (!clean) return { ok: false, error: 'empty_csv' }
  const rawLines = clean.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  if (rawLines.length < 2) return { ok: false, error: 'missing_rows' }
  const first = rawLines[0]!
  const delimiter = first.includes('\t') ? '\t' : first.split(';').length > first.split(',').length ? ';' : ','
  const headers = splitCsvLine(first, delimiter).map(normHeader)
  const col = (field: keyof CodPayoutInputRow): number =>
    headers.findIndex((h) => HEADER_ALIASES[field].includes(h))

  const idx = {
    carrier: col('carrier'),
    trackingCode: col('trackingCode'),
    remittedMinor: col('remittedMinor'),
    shippingFeeMinor: col('shippingFeeMinor'),
    returnFeeMinor: col('returnFeeMinor'),
    settledAt: col('settledAt'),
    batchRef: col('batchRef'),
  }
  if (idx.trackingCode < 0 || idx.remittedMinor < 0) return { ok: false, error: 'missing_headers' }
  if (rawLines.length - 1 > MAX_BATCH_ROWS) return { ok: false, error: 'too_many_rows' }

  const rawRows: CodPayoutInputRow[] = []
  for (let i = 1; i < rawLines.length; i += 1) {
    const cells = splitCsvLine(rawLines[i]!, delimiter)
    const trackingCode = (cells[idx.trackingCode] ?? '').trim()
    if (!trackingCode) continue
    const remittedRaw = (cells[idx.remittedMinor] ?? '').replace(/[\s,_]/g, '')
    const shipRaw = idx.shippingFeeMinor >= 0 ? (cells[idx.shippingFeeMinor] ?? '').replace(/[\s,_]/g, '') : ''
    const retRaw = idx.returnFeeMinor >= 0 ? (cells[idx.returnFeeMinor] ?? '').replace(/[\s,_]/g, '') : ''
    const remitted = parseExactMinor(remittedRaw)
    if (remitted === null) return { ok: false, error: 'invalid_remitted_minor', row: i + 1 }
    const shipFee = shipRaw ? parseExactMinor(shipRaw) : 0n
    if (shipFee === null) return { ok: false, error: 'invalid_shipping_fee_minor', row: i + 1 }
    const retFee = retRaw ? parseExactMinor(retRaw) : 0n
    if (retFee === null) return { ok: false, error: 'invalid_return_fee_minor', row: i + 1 }
    rawRows.push({
      carrier: (idx.carrier >= 0 ? cells[idx.carrier] : '') || defaults.carrier || '',
      trackingCode,
      remittedMinor: remitted,
      shippingFeeMinor: shipFee,
      returnFeeMinor: retFee,
      settledAt: (idx.settledAt >= 0 ? cells[idx.settledAt] : '') || defaults.settledAt || defaults.today,
      batchRef: (idx.batchRef >= 0 ? cells[idx.batchRef] : '') || defaults.batchRef || '',
    })
  }
  return validatePayoutRows(rawRows, defaults)
}

/** Validate raw JSON/parsed payout rows with strict exact-integer minor units and valid dates. */
export function validatePayoutRows(
  rows: readonly CodPayoutInputRow[],
  defaults: { carrier?: string; batchRef?: string; settledAt?: string; today: string },
): ParsedPayoutResult | ParsedPayoutError {
  if (!Array.isArray(rows) || !rows.length) return { ok: false, error: 'empty_rows' }
  if (rows.length > MAX_BATCH_ROWS) return { ok: false, error: 'too_many_rows' }
  const out: ValidatedPayoutRow[] = []
  for (let i = 0; i < rows.length; i += 1) {
    const raw = rows[i]
    const rowNum = i + 1
    if (!raw || typeof raw !== 'object') return { ok: false, error: 'invalid_row', row: rowNum }
    const carrier = (typeof raw.carrier === 'string' ? raw.carrier : defaults.carrier ?? '').trim()
    const trackingCode = (typeof raw.trackingCode === 'string' ? raw.trackingCode : '').trim()
    const batchRef = (typeof raw.batchRef === 'string' ? raw.batchRef : defaults.batchRef ?? '').trim()
    const settledAt = (typeof raw.settledAt === 'string' ? raw.settledAt : defaults.settledAt ?? defaults.today).trim()
    if (!carrier || carrier.length > 60) return { ok: false, error: 'missing_carrier', row: rowNum }
    if (!trackingCode || trackingCode.length > 80) return { ok: false, error: 'missing_tracking', row: rowNum }
    if (!batchRef || batchRef.length > 80) return { ok: false, error: 'missing_batch_ref', row: rowNum }
    if (!isValidDay(settledAt) || settledAt > defaults.today) return { ok: false, error: 'invalid_settled_at', row: rowNum }
    const remittedMinor = parseExactMinor(raw.remittedMinor)
    if (remittedMinor === null) return { ok: false, error: 'invalid_remitted_minor', row: rowNum }
    const shippingFeeMinor = raw.shippingFeeMinor === undefined ? 0n : parseExactMinor(raw.shippingFeeMinor)
    if (shippingFeeMinor === null) return { ok: false, error: 'invalid_shipping_fee_minor', row: rowNum }
    const returnFeeMinor = raw.returnFeeMinor === undefined ? 0n : parseExactMinor(raw.returnFeeMinor)
    if (returnFeeMinor === null) return { ok: false, error: 'invalid_return_fee_minor', row: rowNum }
    // Ensure safe integer bounds before JSON serialization.
    try {
      toSafeMinor(remittedMinor)
      toSafeMinor(shippingFeeMinor)
      toSafeMinor(returnFeeMinor)
    } catch {
      return { ok: false, error: 'amount_out_of_range', row: rowNum }
    }
    out.push({ row: rowNum, carrier, trackingCode, remittedMinor, shippingFeeMinor, returnFeeMinor, settledAt, batchRef })
  }
  return { ok: true, rows: out }
}

// ---- Order balance helper (zero cross-module internal imports)

function orderTotalMinor(order: Order): bigint {
  let gross = 0n
  for (const line of order.lines) {
    gross += BigInt(line.count) * BigInt(line.price)
  }
  const off = order.off ? ('cents' in order.off ? BigInt(order.off.cents) : 0n) : 0n
  return gross > off ? gross - off : 0n
}

function orderNetPaidMinor(payments: readonly Payment[], orderId: string): bigint {
  let net = 0n
  for (const p of payments) {
    if (p.order !== orderId || p.turns || p.over) continue
    if (p.dir === 'in') net += BigInt(p.amount)
    else if (p.dir === 'back') net -= BigInt(p.amount)
  }
  return net
}

function isOrderFullyPaid(here: CodHere, orderId: string): boolean {
  const order = here.one('order', orderId)
  if (!order) return false
  const total = orderTotalMinor(order)
  if (total <= 0n) return true
  const paid = orderNetPaidMinor(here.all('payment'), orderId)
  return paid >= total
}

// ---- Carrier id resolution & parcel index

function resolveCarrierId(house: Pick<House, 'carriers'> | undefined, raw: string): string {
  const key = normCarrier(raw)
  const list = carriersOf(house)
  const exact = list.find((c) => normCarrier(c.id) === key || normCarrier(c.name) === key)
  return exact ? exact.id : raw.trim()
}

function carrierLabelOf(house: Pick<House, 'carriers' | 'lang'> | undefined, id: string): string {
  const c = carrierOf(house, id)
  return c.id === 'own' ? ownName(house?.lang ?? 'en', c.name) : c.name
}

interface ParcelLookup {
  find(trackingCode: string, carrierId?: string): Parcel | undefined
}

function buildParcelLookup(here: CodHere): ParcelLookup {
  const active = here.all('parcel').filter((p) => p.state !== 'off')
  const byCode = new Map<string, Parcel[]>()
  const byNumber = new Map<string, Parcel[]>()
  const byOrderNumber = new Map<string, Parcel[]>()
  const push = (map: Map<string, Parcel[]>, k: string, p: Parcel) => {
    if (!k) return
    const list = map.get(k)
    if (list) list.push(p)
    else map.set(k, [p])
  }
  for (const p of active) {
    push(byCode, normCode(p.code), p)
    push(byNumber, normCode(p.number), p)
    const ord = here.one('order', p.order)
    if (ord?.number) push(byOrderNumber, normCode(ord.number), p)
  }
  const pick = (list: Parcel[] | undefined, carrierId?: string): Parcel | undefined => {
    if (!list?.length) return undefined
    if (carrierId) {
      const sameCarrier = list.filter((p) => normCarrier(p.carrier) === normCarrier(carrierId))
      if (sameCarrier.length === 1) return sameCarrier[0]
      if (sameCarrier.length > 1) return sameCarrier.at(-1)
    }
    if (list.length === 1) return list[0]
    return list.at(-1)
  }
  return {
    find(trackingCode: string, carrierId?: string): Parcel | undefined {
      const k = normCode(trackingCode)
      if (!k) return undefined
      return pick(byCode.get(k), carrierId) ?? pick(byNumber.get(k), carrierId) ?? pick(byOrderNumber.get(k), carrierId)
    },
  }
}

// ---- Core pure reconciliation engine

export interface ReconcileBatchResult {
  batch: CodBatch
  lines: CodPayoutBatchLine[]
  counts: Record<CodDiscrepancyState, number>
  duplicateCount: number
  allDuplicates: boolean
}

function emptyCounts(): Record<CodDiscrepancyState, number> {
  return {
    matched: 0,
    pending_cod: 0,
    overdue_cod: 0,
    short_remit: 0,
    over_remit: 0,
    return_missing: 0,
    return_received: 0,
    unknown_tracking: 0,
    duplicate_batch: 0,
  }
}

const batchTrackKey = (batchRef: string, trackingCode: string) => `${normCode(batchRef)}::${normCode(trackingCode)}`

/** Reconcile a validated carrier payout batch against existing deliver parcels & prior batches using exact BigInt arithmetic. */
export function reconcilePayoutBatch(
  here: CodHere,
  rows: readonly ValidatedPayoutRow[],
  options: { by: string; at: number; file?: string },
): ReconcileBatchResult {
  const house = here.one('house', 'house')
  const currency = house?.currency ?? 'VND'
  const lookup = buildParcelLookup(here)
  const existingBatches = here.all('codBatch')

  // Idempotency indices across all previously applied batches.
  const seenBatchTrack = new Set<string>()
  const settledParcelBatch = new Map<string, string>()
  for (const b of existingBatches) {
    for (const line of b.lines) {
      if (line.state === 'duplicate_batch') continue
      seenBatchTrack.add(batchTrackKey(line.batchRef, line.trackingCode))
      if (line.parcelId && line.remittedMinor > 0) {
        settledParcelBatch.set(line.parcelId, line.batchRef)
      }
    }
  }

  const inThisBatchTrack = new Set<string>()
  const inThisBatchParcel = new Set<string>()
  const lines: CodPayoutBatchLine[] = []
  const counts = emptyCounts()

  let expectedTotal = 0n
  let remittedTotal = 0n
  let shippingFeeTotal = 0n
  let returnFeeTotal = 0n
  let deltaTotal = 0n
  let duplicateCount = 0

  for (const row of rows) {
    const carrierId = resolveCarrierId(house, row.carrier)
    const parcel = lookup.find(row.trackingCode, carrierId)
    const btKey = batchTrackKey(row.batchRef, row.trackingCode)

    const isPriorDuplicate = seenBatchTrack.has(btKey)
    const isIntraBatchDuplicate = inThisBatchTrack.has(btKey)
    const priorParcelBatch = parcel ? settledParcelBatch.get(parcel.id) : undefined
    const isParcelAlreadyRemitted = !!parcel && row.remittedMinor > 0n && (!!priorParcelBatch || inThisBatchParcel.has(parcel.id))

    if (isPriorDuplicate || isIntraBatchDuplicate || isParcelAlreadyRemitted) {
      duplicateCount += 1
      counts.duplicate_batch += 1
      const why = isPriorDuplicate
        ? 'duplicate_batch_ref'
        : isIntraBatchDuplicate
          ? 'duplicate_in_batch'
          : `already_settled:${priorParcelBatch ?? row.batchRef}`
      lines.push({
        row: row.row,
        carrier: carrierId,
        trackingCode: row.trackingCode,
        ...(parcel ? { parcelId: parcel.id, orderId: parcel.order } : {}),
        expectedMinor: parcel ? parcel.cod : 0,
        remittedMinor: toSafeMinor(row.remittedMinor),
        shippingFeeMinor: toSafeMinor(row.shippingFeeMinor),
        returnFeeMinor: toSafeMinor(row.returnFeeMinor),
        deltaMinor: 0,
        settledAt: row.settledAt,
        batchRef: row.batchRef,
        state: 'duplicate_batch',
        why,
      })
      continue
    }

    inThisBatchTrack.add(btKey)
    if (parcel && row.remittedMinor > 0n) inThisBatchParcel.add(parcel.id)

    if (!parcel) {
      const delta = row.remittedMinor
      remittedTotal += row.remittedMinor
      shippingFeeTotal += row.shippingFeeMinor
      returnFeeTotal += row.returnFeeMinor
      deltaTotal += delta
      counts.unknown_tracking += 1
      lines.push({
        row: row.row,
        carrier: carrierId,
        trackingCode: row.trackingCode,
        expectedMinor: 0,
        remittedMinor: toSafeMinor(row.remittedMinor),
        shippingFeeMinor: toSafeMinor(row.shippingFeeMinor),
        returnFeeMinor: toSafeMinor(row.returnFeeMinor),
        deltaMinor: toSafeMinor(delta),
        settledAt: row.settledAt,
        batchRef: row.batchRef,
        state: 'unknown_tracking',
        why: 'no_matching_parcel',
      })
      continue
    }

    const returning = isReturningParcel(parcel)
    const expected = returning ? 0n : BigInt(parcel.cod)
    const delta = row.remittedMinor - expected
    const feeDelta = parcel.fee !== undefined && row.shippingFeeMinor > 0n ? row.shippingFeeMinor - BigInt(parcel.fee) : undefined

    let state: CodDiscrepancyState
    let why: string | undefined
    if (returning) {
      if (row.remittedMinor > 0n) {
        state = 'over_remit'
        why = 'remitted_on_returned_parcel'
      } else {
        state = parcel.got ? 'return_received' : 'return_missing'
      }
    } else if (delta === 0n) {
      state = 'matched'
    } else if (delta < 0n) {
      state = 'short_remit'
      if (feeDelta !== undefined && feeDelta > 0n) why = 'carrier_fee_overcharge'
    } else {
      state = 'over_remit'
    }

    expectedTotal += expected
    remittedTotal += row.remittedMinor
    shippingFeeTotal += row.shippingFeeMinor
    returnFeeTotal += row.returnFeeMinor
    deltaTotal += delta
    counts[state] += 1

    lines.push({
      row: row.row,
      carrier: parcel.carrier,
      trackingCode: row.trackingCode,
      parcelId: parcel.id,
      orderId: parcel.order,
      expectedMinor: toSafeMinor(expected),
      remittedMinor: toSafeMinor(row.remittedMinor),
      shippingFeeMinor: toSafeMinor(row.shippingFeeMinor),
      returnFeeMinor: toSafeMinor(row.returnFeeMinor),
      deltaMinor: toSafeMinor(delta),
      ...(feeDelta !== undefined ? { feeDeltaMinor: toSafeMinor(feeDelta) } : {}),
      settledAt: row.settledAt,
      batchRef: row.batchRef,
      state,
      ...(why ? { why } : {}),
    })
  }

  const firstRow = rows[0]!
  const primaryCarrier = resolveCarrierId(house, firstRow.carrier)
  const batch: CodBatch = {
    id: newId(),
    batchRef: firstRow.batchRef,
    carrier: primaryCarrier,
    currency,
    settledAt: rows.map((r) => r.settledAt).sort().at(-1) ?? firstRow.settledAt,
    ...(options.file ? { file: options.file } : {}),
    lines,
    expectedTotalMinor: toSafeMinor(expectedTotal),
    remittedTotalMinor: toSafeMinor(remittedTotal),
    shippingFeeTotalMinor: toSafeMinor(shippingFeeTotal),
    returnFeeTotalMinor: toSafeMinor(returnFeeTotal),
    deltaTotalMinor: toSafeMinor(deltaTotal),
    by: options.by,
    at: options.at,
  }

  return {
    batch,
    lines,
    counts,
    duplicateCount,
    allDuplicates: lines.length > 0 && duplicateCount === lines.length,
  }
}

// ---- Reconciliation summary & per-carrier rollup

export interface CodReconcileItem {
  key: string
  carrier: string
  carrierName: string
  trackingCode: string
  parcelId?: string
  parcelNumber?: string
  orderId?: string
  orderNumber?: string
  currency: string
  state: CodDiscrepancyState
  expectedMinor: number
  remittedMinor: number
  shippingFeeMinor: number
  returnFeeMinor: number
  deltaMinor: number
  feeDeltaMinor?: number
  deliveredOn?: string
  daysSinceDelivered?: number
  settledAt?: string
  batchRef?: string
  returnConfirmedAt?: number
  returnConfirmedBy?: string
  returnCondition?: ReturnCondition
  returnNote?: string
  why?: string
  dispute?: {
    id: string
    status: 'disputed' | 'resolved'
    reason: string
    by: string
    at: number
    history: CodDispute['history']
  }
}

export interface CarrierRollup {
  carrier: string
  carrierName: string
  currency: string
  totalExpectedMinor: number
  totalRemittedMinor: number
  outstandingOverdueMinor: number
  netDiscrepancyDeltaMinor: number
  shippingFeeTotalMinor: number
  returnFeeTotalMinor: number
  pendingReturnsCount: number
  receivedReturnsCount: number
  discrepancyCount: number
  counts: Record<CodDiscrepancyState, number>
  totalCount: number
}

export interface CodReconcileSummary {
  today: string
  currency: string
  overdueDays: number
  totals: {
    totalExpectedMinor: number
    totalRemittedMinor: number
    outstandingOverdueMinor: number
    netDiscrepancyDeltaMinor: number
    shippingFeeTotalMinor: number
    returnFeeTotalMinor: number
    pendingReturnsCount: number
    receivedReturnsCount: number
    discrepancyCount: number
    counts: Record<CodDiscrepancyState, number>
    totalCount: number
  }
  byCarrier: CarrierRollup[]
  items: CodReconcileItem[]
  batchCount: number
}

const STATE_PRIORITY: Record<CodDiscrepancyState, number> = {
  overdue_cod: 0,
  short_remit: 1,
  over_remit: 2,
  return_missing: 3,
  unknown_tracking: 4,
  duplicate_batch: 5,
  pending_cod: 6,
  return_received: 7,
  matched: 8,
}

export const itemKeyForParcel = (parcelId: string) => `parcel:${parcelId}`
export const itemKeyForBatchLine = (batchId: string, row: number) => `batch:${batchId}:${row}`

/** Compute full COD & return reconciliation state and per-carrier rollups using exact BigInt sums. */
export function reconcileCodAndReturns(
  here: CodHere,
  query: CodReconcileQuery = {},
  nowMs = Date.now(),
): CodReconcileSummary {
  const house = here.one('house', 'house')
  const currency = house?.currency ?? 'VND'
  const today = isValidDay(query.today) ? query.today : isoDayOf(nowMs)
  const overdueDays = overdueThresholdOf(house, query.overdueDays)

  const batches = [...here.all('codBatch')].sort((a, z) => a.at - z.at)
  const disputes = here.all('codDispute')
  const disputeByKey = new Map<string, CodDispute>()
  const disputeByParcel = new Map<string, CodDispute>()
  for (const d of disputes) {
    disputeByKey.set(d.key, d)
    if (d.parcelId) disputeByParcel.set(d.parcelId, d)
  }

  // Aggregate non-duplicate batch lines per parcel using exact BigInt.
  interface ParcelRemitAgg {
    remitted: bigint
    shippingFee: bigint
    returnFee: bigint
    feeDelta?: bigint
    settledAt: string
    batchRef: string
    why?: string
  }
  const remitByParcel = new Map<string, ParcelRemitAgg>()
  const extraItems: CodReconcileItem[] = []

  for (const batch of batches) {
    for (const line of batch.lines) {
      if (line.state === 'unknown_tracking' || line.state === 'duplicate_batch') {
        const key = itemKeyForBatchLine(batch.id, line.row)
        const dispute = disputeByKey.get(key)
        extraItems.push({
          key,
          carrier: line.carrier,
          carrierName: carrierLabelOf(house, line.carrier),
          trackingCode: line.trackingCode,
          ...(line.parcelId ? { parcelId: line.parcelId } : {}),
          ...(line.orderId ? { orderId: line.orderId } : {}),
          currency: batch.currency,
          state: line.state,
          expectedMinor: line.expectedMinor,
          remittedMinor: line.remittedMinor,
          shippingFeeMinor: line.shippingFeeMinor,
          returnFeeMinor: line.returnFeeMinor,
          deltaMinor: line.deltaMinor,
          settledAt: line.settledAt,
          batchRef: line.batchRef,
          ...(line.why ? { why: line.why } : {}),
          ...(dispute ? { dispute: { id: dispute.id, status: dispute.status, reason: dispute.reason, by: dispute.by, at: dispute.at, history: dispute.history } } : {}),
        })
        continue
      }
      if (!line.parcelId) continue
      const prev = remitByParcel.get(line.parcelId)
      const nextRemit = (prev?.remitted ?? 0n) + BigInt(line.remittedMinor)
      const nextShip = (prev?.shippingFee ?? 0n) + BigInt(line.shippingFeeMinor)
      const nextRet = (prev?.returnFee ?? 0n) + BigInt(line.returnFeeMinor)
      remitByParcel.set(line.parcelId, {
        remitted: nextRemit,
        shippingFee: nextShip,
        returnFee: nextRet,
        ...(line.feeDeltaMinor !== undefined ? { feeDelta: BigInt(line.feeDeltaMinor) } : prev?.feeDelta !== undefined ? { feeDelta: prev.feeDelta } : {}),
        settledAt: line.settledAt,
        batchRef: line.batchRef,
        ...(line.why ? { why: line.why } : prev?.why ? { why: prev.why } : {}),
      })
    }
  }

  const allItems: CodReconcileItem[] = []
  const parcels = here.all('parcel').filter((p) => p.state !== 'off')

  for (const parcel of parcels) {
    const order = here.one('order', parcel.order)
    const returning = isReturningParcel(parcel)
    const agg = remitByParcel.get(parcel.id)
    const hasCod = parcel.cod > 0
    if (!returning && !hasCod && !agg) continue
    // Only include non-returning COD parcels once delivered or reconciled in a batch.
    if (!returning && parcel.state !== 'over' && !agg) continue

    const key = itemKeyForParcel(parcel.id)
    const dispute = disputeByKey.get(key) ?? disputeByParcel.get(parcel.id)
    const trackingCode = parcel.code || parcel.number
    const deliveredOn = parcel.state === 'over' ? (stepOf(parcel, 'over')?.on ?? bornOn(parcel)) : undefined
    const daysSinceDelivered = deliveredOn ? Math.max(0, daysBetween(deliveredOn, today)) : undefined

    const expected = returning ? 0n : BigInt(parcel.cod)
    let remitted = agg?.remitted ?? 0n
    const shippingFee = agg?.shippingFee ?? 0n
    const returnFee = agg?.returnFee ?? 0n
    let delta = 0n
    let state: CodDiscrepancyState
    let why = agg?.why

    if (returning) {
      if (remitted > 0n) {
        state = 'over_remit'
        delta = remitted
        why = why ?? 'remitted_on_returned_parcel'
      } else {
        state = parcel.got ? 'return_received' : 'return_missing'
        delta = 0n
      }
    } else if (agg) {
      delta = remitted - expected
      state = delta === 0n ? 'matched' : delta < 0n ? 'short_remit' : 'over_remit'
    } else if (isOrderFullyPaid(here, parcel.order)) {
      remitted = expected
      delta = 0n
      state = 'matched'
    } else if ((daysSinceDelivered ?? 0) > overdueDays) {
      state = 'overdue_cod'
      delta = -expected
    } else {
      state = 'pending_cod'
      delta = 0n
    }

    const got = parcel.got
    allItems.push({
      key,
      carrier: parcel.carrier,
      carrierName: carrierLabelOf(house, parcel.carrier),
      trackingCode,
      parcelId: parcel.id,
      parcelNumber: parcel.number,
      orderId: parcel.order,
      ...(order?.number ? { orderNumber: order.number } : {}),
      currency: parcel.currency,
      state,
      expectedMinor: toSafeMinor(expected),
      remittedMinor: toSafeMinor(remitted),
      shippingFeeMinor: toSafeMinor(shippingFee),
      returnFeeMinor: toSafeMinor(returnFee),
      deltaMinor: toSafeMinor(delta),
      ...(agg?.feeDelta !== undefined ? { feeDeltaMinor: toSafeMinor(agg.feeDelta) } : {}),
      ...(deliveredOn ? { deliveredOn, daysSinceDelivered } : {}),
      ...(agg?.settledAt ? { settledAt: agg.settledAt } : {}),
      ...(agg?.batchRef ? { batchRef: agg.batchRef } : {}),
      ...(got ? { returnConfirmedAt: got.at, returnConfirmedBy: got.by, returnCondition: gotToCondition(got.how), ...(got.why ? { returnNote: got.why } : {}) } : {}),
      ...(why ? { why } : {}),
      ...(dispute ? { dispute: { id: dispute.id, status: dispute.status, reason: dispute.reason, by: dispute.by, at: dispute.at, history: dispute.history } } : {}),
    })
  }

  const combined = [...allItems, ...extraItems].sort(
    (a, z) => STATE_PRIORITY[a.state] - STATE_PRIORITY[z.state]
      || Math.abs(z.deltaMinor) - Math.abs(a.deltaMinor)
      || (z.daysSinceDelivered ?? 0) - (a.daysSinceDelivered ?? 0)
      || a.trackingCode.localeCompare(z.trackingCode),
  )

  // Per-carrier & overall BigInt rollups (single-currency rollup matching house currency, or all items when matching).
  interface BigRollup {
    carrier: string
    carrierName: string
    currency: string
    expected: bigint
    remitted: bigint
    overdue: bigint
    netDelta: bigint
    shipFee: bigint
    retFee: bigint
    pendingReturns: number
    receivedReturns: number
    discrepancyCount: number
    counts: Record<CodDiscrepancyState, number>
    totalCount: number
  }
  const byCarrierMap = new Map<string, BigRollup>()
  const totalAgg: BigRollup = {
    carrier: '',
    carrierName: '',
    currency,
    expected: 0n,
    remitted: 0n,
    overdue: 0n,
    netDelta: 0n,
    shipFee: 0n,
    retFee: 0n,
    pendingReturns: 0,
    receivedReturns: 0,
    discrepancyCount: 0,
    counts: emptyCounts(),
    totalCount: 0,
  }

  const carrierFilter = query.carrier?.trim() ? resolveCarrierId(house, query.carrier.trim()) : ''

  const accumulate = (target: BigRollup, item: CodReconcileItem) => {
    target.counts[item.state] += 1
    target.totalCount += 1
    if (ACTIONABLE_STATES.includes(item.state) && item.dispute?.status !== 'resolved') {
      target.discrepancyCount += 1
    }
    if (item.state === 'return_missing') target.pendingReturns += 1
    if (item.state === 'return_received') target.receivedReturns += 1
    if (item.state === 'duplicate_batch') return
    if (item.currency !== currency) return
    target.expected += BigInt(item.expectedMinor)
    target.remitted += BigInt(item.remittedMinor)
    target.shipFee += BigInt(item.shippingFeeMinor)
    target.retFee += BigInt(item.returnFeeMinor)
    if (item.state === 'overdue_cod') {
      target.overdue += BigInt(item.expectedMinor)
    }
    if (item.state === 'short_remit' || item.state === 'over_remit' || item.state === 'unknown_tracking') {
      target.netDelta += BigInt(item.deltaMinor)
    }
  }

  for (const item of combined) {
    if (carrierFilter && normCarrier(item.carrier) !== normCarrier(carrierFilter)) continue
    let entry = byCarrierMap.get(item.carrier)
    if (!entry) {
      entry = {
        carrier: item.carrier,
        carrierName: item.carrierName,
        currency,
        expected: 0n,
        remitted: 0n,
        overdue: 0n,
        netDelta: 0n,
        shipFee: 0n,
        retFee: 0n,
        pendingReturns: 0,
        receivedReturns: 0,
        discrepancyCount: 0,
        counts: emptyCounts(),
        totalCount: 0,
      }
      byCarrierMap.set(item.carrier, entry)
    }
    accumulate(entry, item)
    accumulate(totalAgg, item)
  }

  const toRollup = (r: BigRollup): CarrierRollup => ({
    carrier: r.carrier,
    carrierName: r.carrierName,
    currency: r.currency,
    totalExpectedMinor: toSafeMinor(r.expected),
    totalRemittedMinor: toSafeMinor(r.remitted),
    outstandingOverdueMinor: toSafeMinor(r.overdue),
    netDiscrepancyDeltaMinor: toSafeMinor(r.netDelta),
    shippingFeeTotalMinor: toSafeMinor(r.shipFee),
    returnFeeTotalMinor: toSafeMinor(r.retFee),
    pendingReturnsCount: r.pendingReturns,
    receivedReturnsCount: r.receivedReturns,
    discrepancyCount: r.discrepancyCount,
    counts: r.counts,
    totalCount: r.totalCount,
  })

  const byCarrier = [...byCarrierMap.values()]
    .map(toRollup)
    .sort((a, z) => z.outstandingOverdueMinor - a.outstandingOverdueMinor
      || Math.abs(z.netDiscrepancyDeltaMinor) - Math.abs(a.netDiscrepancyDeltaMinor)
      || z.pendingReturnsCount - a.pendingReturnsCount
      || a.carrierName.localeCompare(z.carrierName))

  const stateFilter = query.state && query.state !== 'all' ? query.state : undefined
  const filteredItems = combined.filter((item) => {
    if (carrierFilter && normCarrier(item.carrier) !== normCarrier(carrierFilter)) return false
    if (!stateFilter) return true
    if (stateFilter === 'actionable') return ACTIONABLE_STATES.includes(item.state)
    return item.state === stateFilter
  })

  return {
    today,
    currency,
    overdueDays,
    totals: {
      totalExpectedMinor: toSafeMinor(totalAgg.expected),
      totalRemittedMinor: toSafeMinor(totalAgg.remitted),
      outstandingOverdueMinor: toSafeMinor(totalAgg.overdue),
      netDiscrepancyDeltaMinor: toSafeMinor(totalAgg.netDelta),
      shippingFeeTotalMinor: toSafeMinor(totalAgg.shipFee),
      returnFeeTotalMinor: toSafeMinor(totalAgg.retFee),
      pendingReturnsCount: totalAgg.pendingReturns,
      receivedReturnsCount: totalAgg.receivedReturns,
      discrepancyCount: totalAgg.discrepancyCount,
      counts: totalAgg.counts,
      totalCount: totalAgg.totalCount,
    },
    byCarrier,
    items: filteredItems,
    batchCount: batches.length,
  }
}

// ---- Write validators for `deliver/server.ts`

export function wrongCodBatch(here: CodHere, me: Person, was: CodBatch | null, now: CodBatch | null): true | 'agent' | 'owner' | 'fixed' | 'name' {
  if (me.agent) return 'agent'
  if (!canWriteCodReconcile(here, me)) return 'owner'
  // Batches are strictly append-only immutable audit records.
  if (was || !now) return 'fixed'
  if (now.by !== me.id) return 'name'
  if (!now.batchRef?.trim() || !now.carrier?.trim() || !isValidDay(now.settledAt)) return 'fixed'
  if (!Array.isArray(now.lines) || !now.lines.length || now.lines.length > MAX_BATCH_ROWS) return 'fixed'
  const ints = [now.expectedTotalMinor, now.remittedTotalMinor, now.shippingFeeTotalMinor, now.returnFeeTotalMinor, now.deltaTotalMinor]
  if (!ints.every((n) => Number.isSafeInteger(n))) return 'fixed'
  return true
}

export function wrongCodDispute(here: CodHere, me: Person, was: CodDispute | null, now: CodDispute | null): true | 'agent' | 'owner' | 'fixed' | 'name' | 'unfilled' {
  if (me.agent) return 'agent'
  if (!canWriteCodReconcile(here, me)) return 'owner'
  if (!now) return 'fixed'
  if (!now.key?.trim() || !now.trackingCode?.trim() || !now.carrier?.trim()) return 'fixed'
  if (now.status !== 'disputed' && now.status !== 'resolved') return 'fixed'
  if (typeof now.reason !== 'string' || now.reason.trim().length < 3) return 'unfilled'
  if (!Array.isArray(now.history) || !now.history.length) return 'fixed'
  const last = now.history.at(-1)!
  if (last.by !== me.id || now.by !== me.id || last.status !== now.status || last.reason !== now.reason.trim()) return 'name'
  if (was) {
    if (was.key !== now.key || was.parcelId !== now.parcelId) return 'fixed'
    if (now.history.length !== was.history.length + 1) return 'fixed'
    if (!same(now.history.slice(0, was.history.length), was.history)) return 'fixed'
  } else if (now.history.length !== 1) {
    return 'fixed'
  }
  return true
}

// ---- Server action planners (called by `deliver/server.ts`)

export type CodStop =
  | 'forbidden'
  | 'not_found'
  | 'invalid_input'
  | 'reason_required'
  | 'invalid_state'
  | 'already_confirmed'
  | 'no_discrepancy'

export interface CodImportPlanOk {
  ok: true
  preview: boolean
  idempotent: boolean
  duplicate: boolean
  batch: CodBatch
  counts: Record<CodDiscrepancyState, number>
  duplicateCount: number
  changes: Change[]
}

export function planCodBatchImport(
  here: CodHere,
  me: Person | undefined,
  ask: CodImportAsk,
  nowMs = Date.now(),
): CodImportPlanOk | { ok: false; stop: CodStop; error?: string; row?: number } {
  if (!canWriteCodReconcile(here, me) || !me) return { ok: false, stop: 'forbidden' }
  const today = isoDayOf(nowMs)
  const defaults = {
    ...(ask.carrier ? { carrier: ask.carrier } : {}),
    ...(ask.batchRef ? { batchRef: ask.batchRef } : {}),
    ...(ask.settledAt ? { settledAt: ask.settledAt } : {}),
    today,
  }
  const parsed = typeof ask.csv === 'string' && ask.csv.trim()
    ? parseCodPayoutCsv(ask.csv, defaults)
    : Array.isArray(ask.rows)
      ? validatePayoutRows(ask.rows, defaults)
      : { ok: false as const, error: 'missing_rows_or_csv' }
  if (!parsed.ok) {
    return { ok: false, stop: 'invalid_input', error: parsed.error, ...(parsed.row ? { row: parsed.row } : {}) }
  }

  const result = reconcilePayoutBatch(here, parsed.rows, {
    by: me.id,
    at: nowMs,
    ...(ask.file ? { file: ask.file } : {}),
  })

  if (ask.preview) {
    return {
      ok: true,
      preview: true,
      idempotent: result.allDuplicates,
      duplicate: result.allDuplicates,
      batch: result.batch,
      counts: result.counts,
      duplicateCount: result.duplicateCount,
      changes: [],
    }
  }

  // Idempotent replay guard: if every row duplicates already-settled data, persist NOTHING and never double-count.
  if (result.allDuplicates) {
    return {
      ok: true,
      preview: false,
      idempotent: true,
      duplicate: true,
      batch: result.batch,
      counts: result.counts,
      duplicateCount: result.duplicateCount,
      changes: [],
    }
  }

  const changes: Change[] = [
    {
      id: newId(),
      of: 'codBatch',
      item: result.batch.id,
      was: null,
      now: result.batch,
      by: me.id,
      at: nowMs,
    },
  ]
  return {
    ok: true,
    preview: false,
    idempotent: false,
    duplicate: false,
    batch: result.batch,
    counts: result.counts,
    duplicateCount: result.duplicateCount,
    changes,
  }
}

export interface CodReturnConfirmPlanOk {
  ok: true
  parcelId: string
  trackingCode: string
  state: 'return_received'
  returnConfirmedAt: number
  returnConfirmedBy: string
  condition: ReturnCondition
  note?: string
  changes: Change[]
}

export function planConfirmReturnReceipt(
  here: CodHere,
  me: Person | undefined,
  ask: CodReturnConfirmAsk,
  nowMs = Date.now(),
): CodReturnConfirmPlanOk | { ok: false; stop: CodStop } {
  if (!canConfirmReturn(here, me) || !me) return { ok: false, stop: 'forbidden' }
  if (!isReturnCondition(ask.condition)) return { ok: false, stop: 'invalid_input' }
  const note = typeof ask.note === 'string' ? ask.note.trim() : ''
  if (ask.condition !== 'good' && note.length < 2) return { ok: false, stop: 'reason_required' }

  const lookup = buildParcelLookup(here)
  const parcel = (ask.parcelId ? here.one('parcel', ask.parcelId) : undefined)
    ?? (ask.trackingCode ? lookup.find(ask.trackingCode) : undefined)
  if (!parcel || parcel.state === 'off') return { ok: false, stop: 'not_found' }
  if (parcel.got) return { ok: false, stop: 'already_confirmed' }
  if (!isReturningParcel(parcel)) return { ok: false, stop: 'invalid_state' }

  const action: ParcelGot['then'] = ask.action === 'again' && ask.condition === 'good' ? 'again' : 'shelf'
  const got: ParcelGot = {
    how: conditionToGot(ask.condition),
    then: action,
    ...(note ? { why: note } : {}),
    by: me.id,
    at: nowMs,
  }
  const today = isoDayOf(nowMs)
  const nextSteps = parcel.state === 'back'
    ? parcel.steps
    : [...parcel.steps, { id: newId(), to: 'back' as const, on: today, from: 'hand' as const, by: me.id, at: nowMs, ...(note ? { why: note } : {}) }]

  const updatedParcel: Parcel = {
    ...parcel,
    state: 'back',
    steps: nextSteps,
    got,
  }

  const changes: Change[] = [
    {
      id: newId(),
      of: 'parcel',
      item: parcel.id,
      was: parcel,
      now: updatedParcel,
      by: me.id,
      at: nowMs,
    },
  ]

  // Close open carrier COD transit when return is confirmed back to shelf so COD is no longer tracked as held.
  if (action === 'shelf') {
    const lang = here.one('house', 'house')?.lang ?? 'en'
    const backWords = lang === 'vi' ? 'Hàng hoàn đã về kho' : 'Return confirmed at warehouse'
    for (const transit of here.all('transit')) {
      if (transit.order === parcel.order && transit.how === 'carrier' && !transit.off) {
        changes.push({
          id: newId(),
          of: 'transit',
          item: transit.id,
          was: transit,
          now: { ...transit, off: { by: me.id, at: nowMs, why: backWords } },
          by: me.id,
          at: nowMs,
        })
      }
    }
  }

  return {
    ok: true,
    parcelId: parcel.id,
    trackingCode: parcel.code || parcel.number,
    state: 'return_received',
    returnConfirmedAt: nowMs,
    returnConfirmedBy: me.id,
    condition: ask.condition,
    ...(note ? { note } : {}),
    changes,
  }
}

export interface CodDisputePlanOk {
  ok: true
  dispute: CodDispute
  changes: Change[]
}

export function planRecordCodDispute(
  here: CodHere,
  me: Person | undefined,
  ask: CodDisputeAsk,
  nowMs = Date.now(),
): CodDisputePlanOk | { ok: false; stop: CodStop } {
  if (!canWriteCodReconcile(here, me) || !me) return { ok: false, stop: 'forbidden' }
  if (ask.status !== 'disputed' && ask.status !== 'resolved') return { ok: false, stop: 'invalid_input' }
  const reason = typeof ask.reason === 'string' ? ask.reason.trim() : ''
  if (reason.length < 3 || reason.length > 500) return { ok: false, stop: 'reason_required' }

  const summary = reconcileCodAndReturns(here, {}, nowMs)
  const wantTrack = normCode(ask.trackingCode)
  const item = summary.items.find((one) =>
    (ask.key && one.key === ask.key)
    || (ask.parcelId && one.parcelId === ask.parcelId)
    || (wantTrack && normCode(one.trackingCode) === wantTrack && (!ask.batchRef || one.batchRef === ask.batchRef)),
  )
  if (!item) return { ok: false, stop: 'not_found' }
  if (item.state === 'matched' || item.state === 'pending_cod') return { ok: false, stop: 'no_discrepancy' }

  const existing = here.all('codDispute').find((d) => d.key === item.key) ?? null
  const entry = { status: ask.status, reason, by: me.id, at: nowMs }
  const next: CodDispute = existing
    ? {
        ...existing,
        discrepancy: item.state,
        deltaMinor: item.deltaMinor,
        status: ask.status,
        reason,
        history: [...existing.history, entry],
        by: me.id,
        at: nowMs,
      }
    : {
        id: newId(),
        key: item.key,
        carrier: item.carrier,
        trackingCode: item.trackingCode,
        ...(item.parcelId ? { parcelId: item.parcelId } : {}),
        ...(item.orderId ? { orderId: item.orderId } : {}),
        ...(item.batchRef ? { batchRef: item.batchRef } : {}),
        discrepancy: item.state,
        deltaMinor: item.deltaMinor,
        currency: item.currency,
        status: ask.status,
        reason,
        history: [entry],
        by: me.id,
        at: nowMs,
      }

  return {
    ok: true,
    dispute: next,
    changes: [
      {
        id: newId(),
        of: 'codDispute',
        item: next.id,
        was: existing,
        now: next,
        by: me.id,
        at: nowMs,
      },
    ],
  }
}
