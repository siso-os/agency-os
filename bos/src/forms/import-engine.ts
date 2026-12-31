// origin: ours/import-wizard/importer.ts, hardened with size caps, long-ID protection, date-only Excel serials,
// enum target validation, preserved human-approved fields, and two-pass replay.
import { toCsv } from './csv.ts'

export type ImportFieldType = 'text' | 'id' | 'int' | 'number' | 'money' | 'date' | 'bool' | 'enum'

export interface ImportFieldSpec {
  key: string
  label: string
  type?: ImportFieldType
  required?: boolean
  /** Other header names that mean this field (any language; matched without accents or case). */
  aliases?: readonly string[]
  /** enum: allowed values; a cell matches a value or its label. */
  options?: readonly { value: string; label: string }[]
  /** No two rows of the file may share this value (e.g. SKU, barcode). */
  unique?: boolean
  min?: number
  max?: number
  /** For `money`, how many minor units per whole unit if decimal values appear (default 1 = already minor units). */
  minorScale?: number
}

export type ImportErrorCode =
  | 'required'
  | 'notNumber'
  | 'notInteger'
  | 'notDate'
  | 'notBool'
  | 'notOption'
  | 'tooSmall'
  | 'tooLarge'
  | 'duplicate'
  | 'unsafeId'
  | 'unmetDependency'

export type ImportValue = string | number | boolean | null
export type Coerced = { ok: true; value: ImportValue } | { ok: false; code: ImportErrorCode }

export interface ImportCellError {
  field: string
  code: ImportErrorCode
  raw: string
}

export interface ImportWarning {
  field: string
  code: 'keptApproved'
  existing: ImportValue
  incoming: ImportValue
}

export interface ImportRowResult {
  line: number
  /** Original raw cell strings for inline cell editing. */
  rawCells: string[]
  values: Record<string, ImportValue>
  errors: ImportCellError[]
  warnings: ImportWarning[]
  action: 'create' | 'update' | 'skip'
}

export interface ImportPlan {
  rows: ImportRowResult[]
  create: number
  update: number
  skip: number
  unmapped: string[]
  canCommitAll: boolean
}

export type ImportMapping = Record<string, number | null>

export interface SheetLimits {
  maxBytes?: number
  maxRows?: number
  maxCols?: number
  maxCellChars?: number
}

export const DEFAULT_SHEET_LIMITS: Required<SheetLimits> = {
  maxBytes: 5 * 1024 * 1024,
  maxRows: 20_000,
  maxCols: 128,
  maxCellChars: 10_000,
}

export type SheetLimitCode = 'tooLargeBytes' | 'tooManyRows' | 'tooManyCols' | 'cellTooLong'
export interface SheetLimitCheck {
  ok: boolean
  code?: SheetLimitCode
  actual?: number
  limit?: number
}

const fold = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().trim()

/** Check claimed spreadsheet bounds (CSV or XLSX header dimensions) before allocating cells. */
export function checkSheetLimits(
  dims: { bytes?: number; rows?: number; cols?: number },
  limits: SheetLimits = {},
): SheetLimitCheck {
  const cap = { ...DEFAULT_SHEET_LIMITS, ...limits }
  if (dims.bytes != null && dims.bytes > cap.maxBytes) {
    return { ok: false, code: 'tooLargeBytes', actual: dims.bytes, limit: cap.maxBytes }
  }
  if (dims.rows != null && dims.rows > cap.maxRows) {
    return { ok: false, code: 'tooManyRows', actual: dims.rows, limit: cap.maxRows }
  }
  if (dims.cols != null && dims.cols > cap.maxCols) {
    return { ok: false, code: 'tooManyCols', actual: dims.cols, limit: cap.maxCols }
  }
  return { ok: true }
}

/** Decode uploaded spreadsheet bytes handling UTF-8 BOM, UTF-16 LE/BE BOM, and Windows-1258 / Windows-874 fallbacks. */
export function decodeSheetBytes(buf: ArrayBuffer | Uint8Array, locale: 'vi' | 'en' | 'th' = 'vi'): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes)
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes)
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    const fallback = locale === 'th' ? 'windows-874' : 'windows-1258'
    return new TextDecoder(fallback).decode(bytes)
  }
}

/** Sniff the delimiter that splits the first non-empty line into the most cells outside quotes. */
export function sniffDelimiter(text: string): string {
  const first = text.replace(/^\uFEFF/, '').split(/\r?\n/).find((l) => l.trim()) ?? ''
  let best = ',', most = 0
  for (const d of ['\t', ';', ',', '|']) {
    let n = 0, q = false
    for (const ch of first) {
      if (ch === '"') q = !q
      else if (ch === d && !q) n++
    }
    if (n > most) { most = n; best = d }
  }
  return best
}

export interface ParsedSheet {
  ok: true
  rows: string[][]
  delimiter: string
}
export interface ParsedSheetError {
  ok: false
  code: SheetLimitCode
  actual: number
  limit: number
}

/** Parse delimited text with strict byte/row/col/cell caps so oversized inputs fail fast with bounded memory. */
export function parseDelimitedCapped(
  text: string,
  opts: { delimiter?: string; limits?: SheetLimits } = {},
): ParsedSheet | ParsedSheetError {
  const cap = { ...DEFAULT_SHEET_LIMITS, ...opts.limits }
  const byteEstimate = new TextEncoder().encode(text).byteLength
  if (byteEstimate > cap.maxBytes) {
    return { ok: false, code: 'tooLargeBytes', actual: byteEstimate, limit: cap.maxBytes }
  }
  const src = text.replace(/^\uFEFF/, '')
  const d = opts.delimiter ?? sniffDelimiter(src)
  const rows: string[][] = []
  let row: string[] = [], cell = '', quoted = false, i = 0
  const pushCell = () => {
    if (cell.length > cap.maxCellChars) throw { code: 'cellTooLong' as const, actual: cell.length, limit: cap.maxCellChars }
    row.push(cell)
    if (row.length > cap.maxCols) throw { code: 'tooManyCols' as const, actual: row.length, limit: cap.maxCols }
    cell = ''
  }
  const pushRow = () => {
    if (row.some((c) => c.trim() !== '')) {
      rows.push(row)
      if (rows.length > cap.maxRows) throw { code: 'tooManyRows' as const, actual: rows.length, limit: cap.maxRows }
    }
    row = []
  }
  try {
    while (i < src.length) {
      const ch = src[i]!
      if (quoted) {
        if (ch === '"') {
          if (src[i + 1] === '"') { cell += '"'; i += 2; continue }
          quoted = false; i++; continue
        }
        cell += ch
        if (cell.length > cap.maxCellChars) throw { code: 'cellTooLong' as const, actual: cell.length, limit: cap.maxCellChars }
        i++; continue
      }
      if (ch === '"' && cell === '') { quoted = true; i++; continue }
      if (ch === d) { pushCell(); i++; continue }
      if (ch === '\r' || ch === '\n') {
        pushCell(); pushRow()
        i += ch === '\r' && src[i + 1] === '\n' ? 2 : 1
        continue
      }
      cell += ch
      if (cell.length > cap.maxCellChars) throw { code: 'cellTooLong' as const, actual: cell.length, limit: cap.maxCellChars }
      i++
    }
    if (cell !== '' || row.length) { pushCell(); pushRow() }
  } catch (err) {
    const e = err as { code: SheetLimitCode; actual: number; limit: number }
    return { ok: false, code: e.code, actual: e.actual, limit: e.limit }
  }
  return { ok: true, rows, delimiter: d }
}

/** Back-compatible helper returning rows directly (throws on cap exceeded). */
export function parseDelimited(text: string, delimiter?: string, limits?: SheetLimits): string[][] {
  const res = parseDelimitedCapped(text, { delimiter, limits })
  if (!res.ok) throw new Error(`import: ${res.code} (${res.actual} > ${res.limit})`)
  return res.rows
}

/** Match spreadsheet headers to target fields without accents or case; each column is assigned at most once. */
export function autoMap(headers: readonly string[], fields: readonly ImportFieldSpec[]): ImportMapping {
  const norm = (s: string) => fold(s).replace(/[^a-z0-9]+/g, '')
  const heads = headers.map(norm)
  const used = new Set<number>()
  const out: ImportMapping = {}
  for (const f of fields) {
    const names = [f.key, f.label, ...(f.aliases ?? [])].map(norm).filter(Boolean)
    const i = heads.findIndex((h, j) => !used.has(j) && names.includes(h))
    out[f.key] = i >= 0 ? i : null
    if (i >= 0) used.add(i)
  }
  return out
}

/** Parse numbers written in Vietnamese/European (1.250,50) or English (1,250.50) forms, currencies, and (1.200) negatives. */
export function parseNumber(raw: string): number | null {
  let s = raw.trim().replace(/[\s\u00A0]/g, '').replace(/(₫|đ|vnd|vnđ|฿|thb|\$|£|€|usd|gbp|eur)$/i, '').replace(/^(₫|฿|\$|£|€)/, '')
  let neg = false
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1) }
  if (s.startsWith('-')) { neg = !neg; s = s.slice(1) } else if (s.startsWith('+')) s = s.slice(1)
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null
  const dot = s.lastIndexOf('.'), comma = s.lastIndexOf(',')
  let norm: string
  if (dot >= 0 && comma >= 0) {
    const dec = dot > comma ? '.' : ','
    const thou = dec === '.' ? ',' : '.'
    const [int, frac, extra] = s.split(dec)
    if (extra !== undefined || !new RegExp(`^\\d{1,3}(\\${thou}\\d{3})*$`).test(int!)) return null
    norm = int!.split(thou).join('') + '.' + frac
  } else if (dot >= 0 || comma >= 0) {
    const sep = dot >= 0 ? '.' : ','
    if (new RegExp(`^\\d{1,3}(\\${sep}\\d{3})+$`).test(s)) norm = s.split(sep).join('')
    else if (s.split(sep).length === 2) norm = s.replace(sep, '.')
    else return null
  } else norm = s
  const n = Number(norm)
  return Number.isFinite(n) ? (neg ? -n : n) : null
}

const pad2 = (n: number) => String(n).padStart(2, '0')
function realDate(y: number, m: number, d: number): string | null {
  const t = new Date(Date.UTC(y, m - 1, d))
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d
    ? `${y}-${pad2(m)}-${pad2(d)}`
    : null
}

/**
 * Parse a date cell as YYYY-MM-DD (only called on columns typed as `date`).
 * Handles ISO, dd/mm/yyyy, dd.mm.yyyy, 2-digit years, Buddhist era, and Excel 1900 serial day numbers.
 */
export function parseDate(raw: string, opts: { buddhistEra?: boolean; allowExcelSerial?: boolean } = {}): string | null {
  const s = raw.trim()
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/)
  if (m) return realDate(+m[1]!, +m[2]!, +m[3]!)
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/)
  if (m) {
    let y = +m[3]!
    if (m[3]!.length === 2) y += 2000
    if (opts.buddhistEra || y > 2400) y -= 543
    return realDate(y, +m[2]!, +m[1]!)
  }
  if (opts.allowExcelSerial !== false && /^\d{5}$/.test(s)) {
    const serial = +s
    if (serial < 1 || serial > 2958465) return null
    const t = new Date((serial - 25569) * 86_400_000)
    return `${t.getUTCFullYear()}-${pad2(t.getUTCMonth() + 1)}-${pad2(t.getUTCDate())}`
  }
  return null
}

const SCIENTIFIC = /^[+-]?\d+(?:\.\d+)?[eE][+-]?\d+$/

/** True when a cell value looks like a rounded or unsafe numeric ID (scientific notation or > MAX_SAFE_INTEGER). */
export function isUnsafeNumericId(raw: string): boolean {
  const s = raw.trim()
  if (SCIENTIFIC.test(s)) return true
  if (/^\d{16,}$/.test(s)) {
    try {
      return BigInt(s) > BigInt(Number.MAX_SAFE_INTEGER)
    } catch {
      return true
    }
  }
  return false
}

const TRUE_SET = new Set(['co', 'yes', 'y', 'true', '1', 'x', 'dung', 'chi', 'tick', '✓', '✔'])
const FALSE_SET = new Set(['khong', 'no', 'n', 'false', '0', 'sai', 'mai', ''])
const THAI_TRUE = new Set(['ใช่', 'มี'])
const THAI_FALSE = new Set(['ไม่', 'ไม่ใช่', 'ไม่มี'])

/** Coerce a single raw cell strictly according to its field's type. Excel serials are only accepted on `date` fields. */
export function coerceCell(raw: string | undefined, f: ImportFieldSpec): Coerced {
  const s = (raw ?? '').trim()
  const type = f.type ?? 'text'
  if (s === '' && type !== 'bool') return f.required ? { ok: false, code: 'required' } : { ok: true, value: null }
  let value: ImportValue
  switch (type) {
    case 'id': {
      // Keep long IDs as exact text; refuse scientific notation that Excel silently rounded.
      if (SCIENTIFIC.test(s)) return { ok: false, code: 'unsafeId' }
      value = s
      break
    }
    case 'text':
      value = s.replace(/\s+/g, ' ')
      break
    case 'int':
    case 'number':
    case 'money': {
      const n = parseNumber(s)
      if (n == null) return { ok: false, code: 'notNumber' }
      if (type === 'money' && f.minorScale && f.minorScale > 1) {
        const scaled = Math.round(n * f.minorScale)
        if (!Number.isSafeInteger(scaled)) return { ok: false, code: 'tooLarge' }
        value = scaled
      } else if ((type === 'int' || type === 'money') && !Number.isInteger(n)) {
        return { ok: false, code: 'notInteger' }
      } else {
        value = n
      }
      break
    }
    case 'date': {
      const d = parseDate(s, { allowExcelSerial: true })
      if (!d) return { ok: false, code: 'notDate' }
      value = d
      break
    }
    case 'bool': {
      const k = fold(s)
      if (TRUE_SET.has(k) || THAI_TRUE.has(s)) value = true
      else if (FALSE_SET.has(k) || THAI_FALSE.has(s)) value = s === '' && f.required ? null : false
      else return { ok: false, code: 'notBool' }
      if (value === null) return { ok: false, code: 'required' }
      break
    }
    case 'enum': {
      const k = fold(s)
      const o = f.options?.find((x) => fold(x.value) === k || fold(x.label) === k)
      if (!o) return { ok: false, code: 'notOption' }
      value = o.value
      break
    }
  }
  if (typeof value === 'number') {
    if (f.min != null && value < f.min) return { ok: false, code: 'tooSmall' }
    if (f.max != null && value > f.max) return { ok: false, code: 'tooLarge' }
  }
  return { ok: true, value }
}

/** Verify every target value in a status/enum map is accepted by the allowed live DB CHECK set. */
export function validateEnumTargets(
  statusMap: Readonly<Record<string, string>>,
  allowedTargets: ReadonlySet<string>,
): { ok: boolean; invalid: Array<{ source: string; target: string }> } {
  const invalid: Array<{ source: string; target: string }> = []
  for (const [source, target] of Object.entries(statusMap)) {
    if (!allowedTargets.has(target)) invalid.push({ source, target })
  }
  return { ok: invalid.length === 0, invalid }
}

export interface PlanImportOptions {
  keyField?: string
  existingKeys?: ReadonlySet<string>
  /** Existing records keyed by `keyField` for preserving human-approved values on re-import. */
  existingRecords?: ReadonlyMap<string, Record<string, ImportValue>>
  /** Record keys that have been human-approved: non-empty existing fields are kept and warned. */
  approvedKeys?: ReadonlySet<string>
  headerRow?: boolean
  /** When true, numeric cells in `id` columns > MAX_SAFE_INTEGER are rejected as unsafeId too. */
  rejectLargeNumericIds?: boolean
}

/**
 * Validate every data row against field specs. In all-or-nothing mode, `canCommitAll` is true only when
 * `unmapped.length === 0 && skip === 0`.
 */
export function planImport(
  data: readonly (readonly string[])[],
  mapping: ImportMapping,
  fields: readonly ImportFieldSpec[],
  opts: PlanImportOptions = {},
): ImportPlan {
  const unmapped = fields.filter((f) => f.required && mapping[f.key] == null).map((f) => f.key)
  const seen = new Map<string, Map<string, number>>()
  const rows: ImportRowResult[] = data.map((cells, i) => {
    const values: Record<string, ImportValue> = {}
    const errors: ImportCellError[] = []
    const warnings: ImportWarning[] = []
    for (const f of fields) {
      const col = mapping[f.key]
      const raw = col == null ? '' : cells[col] ?? ''
      if (col == null && !f.required) { values[f.key] = null; continue }
      if (f.type === 'id' && opts.rejectLargeNumericIds && isUnsafeNumericId(raw)) {
        values[f.key] = null
        errors.push({ field: f.key, code: 'unsafeId', raw })
        continue
      }
      const c = coerceCell(raw, f)
      if (c.ok) values[f.key] = c.value
      else { values[f.key] = null; errors.push({ field: f.key, code: c.code, raw }) }
      if (f.unique && c.ok && c.value != null) {
        const k = fold(String(c.value))
        const m = seen.get(f.key) ?? new Map<string, number>()
        seen.set(f.key, m)
        if (m.has(k)) errors.push({ field: f.key, code: 'duplicate', raw })
        else m.set(k, i)
      }
    }
    const keyVal = opts.keyField ? values[opts.keyField] : null
    const keyStr = keyVal != null ? String(keyVal) : null
    const exists = keyStr != null && (opts.existingKeys?.has(keyStr) || opts.existingRecords?.has(keyStr))
    if (exists && keyStr && opts.approvedKeys?.has(keyStr) && opts.existingRecords) {
      const prior = opts.existingRecords.get(keyStr)
      if (prior) {
        for (const f of fields) {
          if (f.key === opts.keyField) continue
          const prev = prior[f.key]
          const next = values[f.key] ?? null
          if (prev != null && prev !== '' && next !== prev) {
            warnings.push({ field: f.key, code: 'keptApproved', existing: prev, incoming: next })
            values[f.key] = prev
          }
        }
      }
    }
    const action: ImportRowResult['action'] =
      errors.length || unmapped.length ? 'skip' : exists ? 'update' : 'create'
    return { line: i + (opts.headerRow === false ? 1 : 2), rawCells: [...cells], values, errors, warnings, action }
  })
  const create = rows.filter((r) => r.action === 'create').length
  const update = rows.filter((r) => r.action === 'update').length
  const skip = rows.filter((r) => r.action === 'skip').length
  return { rows, unmapped, create, update, skip, canCommitAll: unmapped.length === 0 && skip === 0 }
}

/**
 * Out-of-order two-pass replay (e.g. sales arriving before stock receipts):
 * tries each row once, buffers deferred rows, replays them after pass 1 finishes, and reports any still failing.
 */
export function twoPassPlan<T>(
  items: readonly T[],
  attempt: (item: T) => { ok: true } | { ok: false; defer: boolean; reason: string },
): { committed: T[]; replayed: T[]; failed: Array<{ item: T; reason: string }> } {
  const committed: T[] = []
  const deferred: T[] = []
  const failed: Array<{ item: T; reason: string }> = []
  for (const item of items) {
    const res = attempt(item)
    if (res.ok) committed.push(item)
    else if (res.defer) deferred.push(item)
    else failed.push({ item, reason: res.reason })
  }
  const replayed: T[] = []
  for (const item of deferred) {
    const res = attempt(item)
    if (res.ok) { committed.push(item); replayed.push(item) }
    else failed.push({ item, reason: res.reason })
  }
  return { committed, replayed, failed }
}

/** Safe CSV report of every error cell so whoever prepared the sheet can fix it. */
export function errorReport(plan: ImportPlan, describe: (code: ImportErrorCode) => string = (c) => c): string {
  const rows: (string | number)[][] = []
  for (const r of plan.rows) {
    for (const e of r.errors) rows.push([r.line, e.field, describe(e.code), e.raw])
  }
  return toCsv(['line', 'field', 'error', 'cell'], rows)
}
