// Clean-room live Google Sheet supplier stock polling engine for Agency OS.
// Supports multi-tab polling, configurable header-row & column mapping, SHA-256 content dedup,
// safety holds (>30% per-line price jump and >10% missing SKUs), and supplier privacy redaction.
import { createHash } from 'node:crypto'
import {
  createGoogleSheetsAuth,
  GoogleAuthError,
  type GoogleServiceAccount,
  type GoogleSheetsAuth,
} from './google-sheets-auth.ts'

import { DEFAULT_POLL_INTERVAL_MS } from './lists.ts'
export { DEFAULT_POLL_INTERVAL_MS }
export const DEFAULT_PRICE_JUMP_HOLD_PCT = 30
export const DEFAULT_MISSING_SKU_HOLD_PCT = 10

export type SupplierSheetField =
  | 'code'
  | 'name'
  | 'barcode'
  | 'quantity'
  | 'costPrice'
  | 'retailPrice'
  | 'currency'
  | 'arrivalDate'
  | 'statusText'
  | 'inStock'
  | 'note'
  | 'origin'
  | 'productUrl'
  | 'imageUrl'
  | 'videoUrl'
  | 'warranty'
  | 'model'
  | 'brand'
  | 'category'

export interface GoogleSheetSourceConfig {
  id: string | number
  supplierId: string | number
  supplierName?: string
  name: string
  sheetId: string
  tab?: string | null
  headerRow: number
  columnMap: Partial<Record<SupplierSheetField, string>> & Record<string, string | undefined>
  columnPermissions?: Record<string, unknown>
  staleAfterHours?: number | null
  stockKind?: 'inventory' | 'catalog'
  currency?: string
  decimalMark?: '.' | ','
  active: boolean
  pollIntervalMs?: number
}

export interface SupplierStockLine {
  code: string
  rowNumber: number
  name: string
  barcode?: string
  quantity?: number
  costPrice?: number
  retailPrice?: number
  currency: string
  arrivalDate?: string
  statusText?: string
  inStock?: boolean
  note?: string
  supplierId?: string | number
  supplierName?: string
  extra?: Record<string, string>
}

export interface PriceJumpBreach {
  code: string
  priorPrice: number
  nextPrice: number
  deltaPct: number
}

export type SafetyHoldReason =
  | {
      code: 'price_jump'
      thresholdPct: number
      breaches: PriceJumpBreach[]
    }
  | {
      code: 'missing_skus'
      thresholdPct: number
      priorCount: number
      missingCount: number
      missingPct: number
      missingCodes: string[]
    }

export interface SyncStructuredError {
  code: 'MISSING_REQUIRED_COLUMNS' | 'HEADER_ROW_OUT_OF_RANGE' | 'EMPTY_SHEET' | 'FETCH_ERROR' | 'AUTH_ERROR'
  message: string
  status?: number
  missingColumns?: string[]
  details?: Record<string, unknown>
}

export type SheetPullStatus = 'applied' | 'skipped' | 'held_for_review' | 'error'

export interface SheetPullOutcome {
  status: SheetPullStatus
  sourceId: string | number
  checksum?: string
  lines?: SupplierStockLine[]
  acceptedLines: SupplierStockLine[]
  holds?: SafetyHoldReason[]
  error?: SyncStructuredError
  pulledAt: number
}

const normalizeHeader = (text: string): string =>
  text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()

const parseLocalizedNumber = (raw: string, decimalMark: '.' | ',' = ','): number | undefined => {
  const cleaned = raw.replace(/[^\d.,-]/g, '').trim()
  if (!cleaned) return undefined

  let normalized = cleaned
  if (decimalMark === ',') {
    if (/^-?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(cleaned)) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.')
    } else if (cleaned.includes(',') && !cleaned.includes('.')) {
      normalized = cleaned.replace(',', '.')
    } else if (/^-?\d{1,3}(?:\.\d{3})+$/.test(cleaned)) {
      normalized = cleaned.replace(/\./g, '')
    }
  } else if (/^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(cleaned)) {
    normalized = cleaned.replace(/,/g, '')
  }

  const value = Number(normalized)
  return Number.isFinite(value) ? value : undefined
}

const parseInStock = (raw: string): boolean | undefined => {
  const norm = normalizeHeader(raw)
  if (!norm) return undefined
  if (/^(true|yes|co|con|con hang|san|san kho|in stock|available)\b/.test(norm)) return true
  if (/^(false|no|khong|het|het hang|out|out of stock|sold out)\b/.test(norm)) return false
  return undefined
}

const EXTRA_KEYS = ['origin', 'productUrl', 'imageUrl', 'videoUrl', 'warranty', 'model', 'brand', 'category'] as const

export function mapSheetRowsWithColumnMap(
  values: readonly (readonly unknown[])[],
  source: GoogleSheetSourceConfig,
  requiredKeys: readonly string[] = ['code'],
): { ok: true; lines: SupplierStockLine[]; headers: string[] } | { ok: false; error: SyncStructuredError } {
  if (!values.length) {
    return { ok: false, error: { code: 'EMPTY_SHEET', message: 'Google Sheet returned no rows' } }
  }

  const headerIndex = Math.max(1, source.headerRow || 1) - 1
  if (headerIndex >= values.length) {
    return {
      ok: false,
      error: {
        code: 'HEADER_ROW_OUT_OF_RANGE',
        message: `Configured header row ${source.headerRow} exceeds sheet length (${values.length})`,
      },
    }
  }

  const headers = values[headerIndex]!.map((cell) => String(cell ?? '').trim())
  const exactIndex = new Map<string, number>()
  const normalizedIndex = new Map<string, number>()
  headers.forEach((h, idx) => {
    if (!h) return
    if (!exactIndex.has(h)) exactIndex.set(h, idx)
    const norm = normalizeHeader(h)
    if (norm && !normalizedIndex.has(norm)) normalizedIndex.set(norm, idx)
  })

  const columnIndexes = new Map<string, number>()
  const missingColumns: string[] = []
  const requiredSet = new Set(requiredKeys)

  for (const [field, expectedHeader] of Object.entries(source.columnMap ?? {})) {
    if (typeof expectedHeader !== 'string') continue
    const trimmed = expectedHeader.trim()
    if (!trimmed || trimmed.startsWith('@')) continue
    const idx = exactIndex.get(trimmed) ?? normalizedIndex.get(normalizeHeader(trimmed))
    if (idx === undefined) {
      if (requiredSet.has(field)) missingColumns.push(field)
    } else {
      columnIndexes.set(field, idx)
    }
  }

  for (const req of requiredSet) {
    const mapped = source.columnMap?.[req]
    if (typeof mapped === 'string' && mapped.trim().startsWith('@')) continue
    if (!columnIndexes.has(req) && !missingColumns.includes(req)) {
      missingColumns.push(req)
    }
  }

  if (missingColumns.length > 0) {
    return {
      ok: false,
      error: {
        code: 'MISSING_REQUIRED_COLUMNS',
        message: `Missing required mapped columns in header row ${source.headerRow}: ${missingColumns.join(', ')}`,
        missingColumns,
      },
    }
  }

  const cellAt = (row: readonly unknown[], field: string): string => {
    const idx = columnIndexes.get(field)
    if (idx === undefined) return ''
    return String(row[idx] ?? '').trim()
  }
  const numberAt = (row: readonly unknown[], field: string, decimalMark: '.' | ','): number | undefined => {
    const idx = columnIndexes.get(field)
    if (idx === undefined) return undefined
    const raw = row[idx]
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : undefined
    const text = String(raw ?? '').trim()
    return text ? parseLocalizedNumber(text, decimalMark) : undefined
  }

  const currency = source.currency || 'VND'
  const decimalMark = source.decimalMark ?? ','
  const lines: SupplierStockLine[] = []
  const seenCodes = new Set<string>()

  for (let i = headerIndex + 1; i < values.length; i++) {
    const row = values[i]!
    const hasAnyCell = row.some((c) => String(c ?? '').trim() !== '')
    if (!hasAnyCell) continue

    const code = cellAt(row, 'code').replace(/\s+/g, ' ').slice(0, 100)
    if (!code || seenCodes.has(code)) continue
    seenCodes.add(code)

    const name = cellAt(row, 'name') || code
    const barcodeRaw = cellAt(row, 'barcode')
    const inStockRaw = cellAt(row, 'inStock')
    const arrivalDate = cellAt(row, 'arrivalDate')
    const note = cellAt(row, 'note')
    const rowCurrency = cellAt(row, 'currency').toUpperCase() || currency

    const quantity = numberAt(row, 'quantity', decimalMark)
    // Many write words under their stock heading ("Còn hàng", "Hết hàng"). They are read as the words they are, like in a file.
    const statusText = cellAt(row, 'statusText') || (quantity === undefined ? cellAt(row, 'quantity') : '')
    const costPrice = numberAt(row, 'costPrice', decimalMark)
    const retailPrice = numberAt(row, 'retailPrice', decimalMark)
    const inStock = inStockRaw ? parseInStock(inStockRaw) : undefined

    const extra: Record<string, string> = {}
    for (const extraKey of EXTRA_KEYS) {
      const val = cellAt(row, extraKey)
      if (val) extra[extraKey] = val
    }

    const line: SupplierStockLine = {
      code,
      rowNumber: i + 1,
      name,
      currency: rowCurrency,
      ...(barcodeRaw ? { barcode: barcodeRaw.replace(/[\s-]+/g, '') } : {}),
      ...(quantity !== undefined ? { quantity } : {}),
      ...(costPrice !== undefined ? { costPrice } : {}),
      ...(retailPrice !== undefined ? { retailPrice } : {}),
      ...(arrivalDate ? { arrivalDate } : {}),
      ...(statusText ? { statusText } : {}),
      ...(inStock !== undefined ? { inStock } : {}),
      ...(note ? { note } : {}),
      ...(source.supplierId !== undefined ? { supplierId: source.supplierId } : {}),
      ...(source.supplierName ? { supplierName: source.supplierName } : {}),
      ...(Object.keys(extra).length > 0 ? { extra } : {}),
    }
    lines.push(line)
  }

  return { ok: true, lines, headers }
}

/** Deterministic SHA-256 content hash over normalized supplier stock lines (order-independent). */
export function computeSnapshotChecksum(lines: readonly SupplierStockLine[]): string {
  const canonical = [...lines]
    .sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0))
    .map((line) => ({
      code: line.code,
      name: line.name,
      barcode: line.barcode ?? null,
      quantity: line.quantity ?? null,
      costPrice: line.costPrice ?? null,
      retailPrice: line.retailPrice ?? null,
      currency: line.currency,
      arrivalDate: line.arrivalDate ?? null,
      statusText: line.statusText ?? null,
      inStock: line.inStock ?? null,
      note: line.note ?? null,
      extra: line.extra
        ? Object.fromEntries(Object.entries(line.extra).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
        : null,
    }))
  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex')
}

export interface SafetyHoldThresholds {
  priceJumpPct?: number
  missingSkuPct?: number
}

/**
 * Evaluates supplier stock sync safety holds:
 * - price_jump: any mapped line's cost price changes by > 30% vs prior accepted snapshot.
 * - missing_skus: > 10% of previously present SKUs disappear in one pull.
 */
export function evaluateSafetyHolds(
  priorAccepted: readonly SupplierStockLine[],
  nextLines: readonly SupplierStockLine[],
  thresholds: SafetyHoldThresholds = {},
): SafetyHoldReason[] {
  if (!priorAccepted.length) return []

  const priceJumpPct = thresholds.priceJumpPct ?? DEFAULT_PRICE_JUMP_HOLD_PCT
  const missingSkuPct = thresholds.missingSkuPct ?? DEFAULT_MISSING_SKU_HOLD_PCT
  const holds: SafetyHoldReason[] = []

  const nextByCode = new Map(nextLines.map((line) => [line.code, line]))
  const breaches: PriceJumpBreach[] = []
  const missingCodes: string[] = []

  for (const prior of priorAccepted) {
    const next = nextByCode.get(prior.code)
    if (!next) {
      missingCodes.push(prior.code)
      continue
    }
    if (
      prior.costPrice !== undefined &&
      prior.costPrice > 0 &&
      next.costPrice !== undefined &&
      next.costPrice >= 0
    ) {
      const deltaPct = Math.round((Math.abs(next.costPrice - prior.costPrice) / prior.costPrice) * 10000) / 100
      if (deltaPct > priceJumpPct) {
        breaches.push({
          code: prior.code,
          priorPrice: prior.costPrice,
          nextPrice: next.costPrice,
          deltaPct,
        })
      }
    }
  }

  if (breaches.length > 0) {
    holds.push({ code: 'price_jump', thresholdPct: priceJumpPct, breaches })
  }

  const missingPct = Math.round((missingCodes.length / priorAccepted.length) * 10000) / 100
  if (missingPct > missingSkuPct) {
    holds.push({
      code: 'missing_skus',
      thresholdPct: missingSkuPct,
      priorCount: priorAccepted.length,
      missingCount: missingCodes.length,
      missingPct,
      missingCodes,
    })
  }

  return holds
}

export function buildSheetRange(tab?: string | null): string {
  const trimmed = tab?.trim()
  if (!trimmed) return 'A1:ZZ'
  const escaped = trimmed.replace(/'/g, "''")
  return `'${escaped}'!A1:ZZ`
}

export async function fetchGoogleSheetValues(
  sheetId: string,
  tab: string | null | undefined,
  auth: GoogleSheetsAuth,
  fetchFn: typeof globalThis.fetch = globalThis.fetch,
  apiBase = 'https://sheets.googleapis.com',
): Promise<unknown[][]> {
  const range = buildSheetRange(tab)
  const base = apiBase.replace(/\/+$/, '')
  const url =
    `${base}/v4/spreadsheets/${encodeURIComponent(sheetId)}` +
    `/values/${encodeURIComponent(range)}?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING`

  const attempt = async (forceRefresh: boolean): Promise<Response> => {
    const token = await auth.getAccessToken(forceRefresh)
    return fetchFn(url, {
      method: 'GET',
      headers: { authorization: `Bearer ${token}` },
    })
  }

  let response = await attempt(false)
  if (response.status === 401) {
    auth.invalidate()
    response = await attempt(true)
  }

  if (!response.ok) {
    const err = new Error(`Google Sheets API responded with HTTP ${response.status}`) as Error & { status?: number }
    err.status = response.status
    throw err
  }

  const body = (await response.json()) as { values?: unknown[][] }
  return Array.isArray(body.values) ? body.values : []
}

export interface PollerSourceState {
  lastPolledAt?: number
  lastChecksum?: string
  acceptedLines: SupplierStockLine[]
  pendingHold?: {
    pulledAt: number
    checksum: string
    lines: SupplierStockLine[]
    holds: SafetyHoldReason[]
  }
}

export interface GoogleSheetPollerOptions {
  serviceAccount: string | GoogleServiceAccount
  sources: readonly GoogleSheetSourceConfig[]
  fetch?: typeof globalThis.fetch
  apiBase?: string
  now?: () => number
  pollIntervalMs?: number
  thresholds?: SafetyHoldThresholds
  initialState?: ReadonlyMap<string | number, PollerSourceState>
  onApply?: (source: GoogleSheetSourceConfig, outcome: SheetPullOutcome) => Promise<void> | void
  onHold?: (source: GoogleSheetSourceConfig, outcome: SheetPullOutcome) => Promise<void> | void
  onError?: (source: GoogleSheetSourceConfig, outcome: SheetPullOutcome) => Promise<void> | void
}

export function createGoogleSheetPoller(options: GoogleSheetPollerOptions) {
  const fetchFn = options.fetch ?? globalThis.fetch
  const now = options.now ?? (() => Date.now())
  const defaultIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS
  const auth = createGoogleSheetsAuth(options.serviceAccount, { fetch: fetchFn, now })
  const states = new Map<string | number, PollerSourceState>()

  if (options.initialState) {
    for (const [id, st] of options.initialState) {
      states.set(id, { ...st, acceptedLines: [...st.acceptedLines] })
    }
  }

  const getState = (sourceId: string | number): PollerSourceState => {
    let st = states.get(sourceId)
    if (!st) {
      st = { acceptedLines: [] }
      states.set(sourceId, st)
    }
    return st
  }

  async function pollSource(source: GoogleSheetSourceConfig, at = now()): Promise<SheetPullOutcome> {
    const st = getState(source.id)
    st.lastPolledAt = at

    let rawValues: unknown[][]
    try {
      rawValues = await fetchGoogleSheetValues(source.sheetId, source.tab, auth, fetchFn, options.apiBase)
    } catch (err) {
      const isAuth = err instanceof GoogleAuthError
      const status = err && typeof err === 'object' && 'status' in err && typeof err.status === 'number'
        ? err.status
        : undefined
      const outcome: SheetPullOutcome = {
        status: 'error',
        sourceId: source.id,
        acceptedLines: st.acceptedLines,
        error: {
          code: isAuth ? 'AUTH_ERROR' : 'FETCH_ERROR',
          message: err instanceof Error ? err.message : 'Google Sheet fetch failed',
          ...(status !== undefined ? { status } : {}),
        },
        pulledAt: at,
      }
      await options.onError?.(source, outcome)
      return outcome
    }

    const mapped = mapSheetRowsWithColumnMap(rawValues, source)
    if (!mapped.ok) {
      const outcome: SheetPullOutcome = {
        status: 'error',
        sourceId: source.id,
        acceptedLines: st.acceptedLines,
        error: mapped.error,
        pulledAt: at,
      }
      await options.onError?.(source, outcome)
      return outcome
    }

    const checksum = computeSnapshotChecksum(mapped.lines)
    if (st.lastChecksum && st.lastChecksum === checksum) {
      return {
        status: 'skipped',
        sourceId: source.id,
        checksum,
        lines: mapped.lines,
        acceptedLines: st.acceptedLines,
        pulledAt: at,
      }
    }

    const holds = evaluateSafetyHolds(st.acceptedLines, mapped.lines, options.thresholds)
    if (holds.length > 0) {
      st.pendingHold = { pulledAt: at, checksum, lines: mapped.lines, holds }
      const outcome: SheetPullOutcome = {
        status: 'held_for_review',
        sourceId: source.id,
        checksum,
        lines: mapped.lines,
        acceptedLines: st.acceptedLines,
        holds,
        pulledAt: at,
      }
      await options.onHold?.(source, outcome)
      return outcome
    }

    st.acceptedLines = mapped.lines
    st.lastChecksum = checksum
    st.pendingHold = undefined

    const outcome: SheetPullOutcome = {
      status: 'applied',
      sourceId: source.id,
      checksum,
      lines: mapped.lines,
      acceptedLines: st.acceptedLines,
      pulledAt: at,
    }
    await options.onApply?.(source, outcome)
    return outcome
  }

  async function pollDue(at = now()): Promise<SheetPullOutcome[]> {
    const results: SheetPullOutcome[] = []
    for (const source of options.sources) {
      if (!source.active) continue
      const st = getState(source.id)
      const interval = source.pollIntervalMs ?? defaultIntervalMs
      if (st.lastPolledAt !== undefined && at - st.lastPolledAt < interval) continue
      results.push(await pollSource(source, at))
    }
    return results
  }

  let timer: ReturnType<typeof setInterval> | null = null
  function start(tickMs = Math.min(defaultIntervalMs, 60_000)): void {
    if (timer) return
    timer = setInterval(() => {
      void pollDue()
    }, tickMs)
    if (typeof timer === 'object' && 'unref' in timer && typeof timer.unref === 'function') {
      timer.unref()
    }
  }

  function stop(): void {
    if (!timer) return
    clearInterval(timer)
    timer = null
  }

  return {
    pollSource,
    pollDue,
    start,
    stop,
    hydrateSourceState(sourceId: string | number, state: PollerSourceState) {
      states.set(sourceId, { ...state, acceptedLines: [...state.acceptedLines] })
    },
    getAcceptedLines: (sourceId: string | number) => [...getState(sourceId).acceptedLines],
    getState: (sourceId: string | number) => ({ ...getState(sourceId) }),
  }
}

// ---- Supplier privacy wall ----

export const RESTRICTED_SUPPLIER_ROLES: ReadonlySet<string> = new Set([
  'R-SELLER',
  'R-MARKETING',
  'RETAIL_SALES',
  'MARKETING',
])

export interface SupplierViewerContext {
  role?: string | null
  roles?: readonly string[]
  hideSuppliers?: boolean
  noSuppliers?: boolean
  restrictedRoles?: ReadonlySet<string>
}

export function isSupplierRestrictedViewer(viewer: SupplierViewerContext): boolean {
  if (viewer.hideSuppliers === true || viewer.noSuppliers === true) return true
  const restricted = viewer.restrictedRoles ?? RESTRICTED_SUPPLIER_ROLES
  const allRoles = [
    ...(viewer.role ? [viewer.role] : []),
    ...(viewer.roles ?? []),
  ]
  return allRoles.some((r) => restricted.has(r.trim().toUpperCase()))
}

const REDACTED_KEYS: ReadonlySet<string> = new Set([
  'costPrice',
  'price',
  'unitCost',
  'supplierId',
  'supplierName',
  'seller',
  'sellerName',
  'code',
  'supplierCode',
  'sheetId',
  'url',
  'sourceName',
])

function stripSensitiveDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripSensitiveDeep(item)) as unknown as T
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (REDACTED_KEYS.has(k)) continue
      out[k] = stripSensitiveDeep(v)
    }
    return out as T
  }
  return value
}

/**
 * Strips all supplier cost and supplier-identifying fields for restricted viewers
 * (retail/marketing roles or any viewer marked hideSuppliers/noSuppliers).
 */
export function redactSupplierStockForViewer<T>(records: readonly T[], viewer: SupplierViewerContext): T[] {
  if (!isSupplierRestrictedViewer(viewer)) {
    return records.map((item) => (item && typeof item === 'object' ? { ...item } : item))
  }
  return records.map((item) => stripSensitiveDeep(item))
}
