// Pure CSV/TSV Seller Centre export importer with zero-float integer minor-unit
// money parsing, duplicate order-ID idempotency, and structured malformed-row quarantine.

import {
  mapOrderColumns,
  mapProductColumns,
  type OrderCanonicalField,
  type ProductCanonicalField,
  type SellerExportProfile,
} from './columns.ts'

export type Delimiter = ',' | '\t' | ';'

export type MoneyParseErrorCode =
  | 'EMPTY'
  | 'MALFORMED'
  | 'NEGATIVE_NOT_ALLOWED'
  | 'PRECISION_OVERFLOW'
  | 'SAFE_INTEGER_OVERFLOW'

export type MoneyParseResult =
  | {
      readonly ok: true
      readonly minorUnits: number
      readonly currency: string
      readonly minorDigits: number
    }
  | {
      readonly ok: false
      readonly code: MoneyParseErrorCode
      readonly raw: string
      readonly message: string
    }

export interface RowError {
  readonly field: string
  readonly code: string
  readonly message: string
}

export interface QuarantinedRow {
  readonly rowNumber: number
  readonly rawValues: readonly string[]
  readonly errors: readonly RowError[]
}

export interface DuplicateRecord {
  readonly rowNumber: number
  readonly key: string
  readonly reason: 'already_imported' | 'duplicate_in_file'
}

export interface ImportedSellerOrder {
  readonly rowNumber: number
  readonly orderId: string
  readonly sku: string
  readonly productName: string
  readonly quantity: number
  readonly unitPriceMinor: number
  readonly totalAmountMinor: number
  readonly currency: string
  readonly status: string
  readonly createdAt?: string
  readonly trackingCode?: string
}

export interface ImportedSellerProduct {
  readonly rowNumber: number
  readonly sku: string
  readonly productName: string
  readonly priceMinor: number
  readonly currency: string
  readonly stock?: number
  readonly status?: string
  readonly barcode?: string
  readonly listingId?: string
}

export interface ImportOrdersOptions {
  readonly defaultCurrency: string
  readonly delimiter?: Delimiter | 'auto'
  readonly existingOrderIds?: ReadonlySet<string>
  readonly columnOverrides?: Readonly<Partial<Record<OrderCanonicalField, string>>>
  /**
   * Idempotency key granularity. Default `'order_id'` guarantees one imported record per orderId;
   * `'order_id_and_sku'` allows multi-line orders while deduplicating repeated (orderId, sku) pairs.
   */
  readonly idempotencyScope?: 'order_id' | 'order_id_and_sku'
}

export interface ImportOrdersResult {
  readonly ok: boolean
  readonly profile: SellerExportProfile
  readonly delimiter: Delimiter
  readonly missingRequiredColumns: readonly string[]
  readonly imported: readonly ImportedSellerOrder[]
  readonly duplicates: readonly DuplicateRecord[]
  readonly quarantined: readonly QuarantinedRow[]
  readonly parseError?: string
}

export interface ImportProductsOptions {
  readonly defaultCurrency: string
  readonly delimiter?: Delimiter | 'auto'
  readonly existingSkus?: ReadonlySet<string>
  readonly columnOverrides?: Readonly<Partial<Record<ProductCanonicalField, string>>>
}

export interface ImportProductsResult {
  readonly ok: boolean
  readonly profile: SellerExportProfile
  readonly delimiter: Delimiter
  readonly missingRequiredColumns: readonly string[]
  readonly imported: readonly ImportedSellerProduct[]
  readonly duplicates: readonly DuplicateRecord[]
  readonly quarantined: readonly QuarantinedRow[]
  readonly parseError?: string
}

export const CURRENCY_MINOR_DIGITS: Readonly<Record<string, number>> = {
  VND: 0,
  JPY: 0,
  KRW: 0,
  USD: 2,
  SGD: 2,
  THB: 2,
  MYR: 2,
  PHP: 2,
  IDR: 2,
  EUR: 2,
  GBP: 2,
  AUD: 2,
}

export function minorDigitsForCurrency(currency: string): number {
  const code = currency.trim().toUpperCase()
  return CURRENCY_MINOR_DIGITS[code] ?? 2
}

/**
 * Parse a decimal or integer money string into exact integer minor units using BigInt
 * string digit manipulation only (zero floating-point arithmetic).
 */
export function parseMoneyMinorUnits(
  raw: string,
  currency: string,
  options: { allowNegative?: boolean } = {},
): MoneyParseResult {
  const code = currency.trim().toUpperCase() || 'USD'
  const minorDigits = minorDigitsForCurrency(code)
  const trimmed = raw.replace(/\uFEFF/g, '').trim()
  if (!trimmed) {
    return { ok: false, code: 'EMPTY', raw, message: 'Money field is empty' }
  }

  // Strip known currency symbols and ISO currency codes at the edges only
  let cleaned = trimmed
    .replace(/^(?:USD|VND|SGD|THB|MYR|PHP|IDR|EUR|GBP|JPY|KRW|RM|S\$|Rp|[₫$£€₱฿¥₩])\s*/i, '')
    .replace(/\s*(?:USD|VND|SGD|THB|MYR|PHP|IDR|EUR|GBP|JPY|KRW|RM|[₫$£€₱฿¥₩])$/i, '')
    .replace(/[\u00A0\s]+/g, '')

  if (!cleaned) {
    return { ok: false, code: 'EMPTY', raw, message: 'Money field contains no digits' }
  }

  let negative = false
  if (cleaned.startsWith('-')) {
    negative = true
    cleaned = cleaned.slice(1)
  } else if (cleaned.startsWith('+')) {
    cleaned = cleaned.slice(1)
  }

  if (negative && !options.allowNegative) {
    return { ok: false, code: 'NEGATIVE_NOT_ALLOWED', raw, message: `Negative money value "${raw}" is not allowed` }
  }

  // Reject anything other than digits, commas, and dots (including scientific notation like 1e5)
  if (!/^\d[\d.,]*$/.test(cleaned)) {
    return { ok: false, code: 'MALFORMED', raw, message: `Malformed money string "${raw}"` }
  }

  const dots = [...cleaned].filter((ch) => ch === '.').length
  const commas = [...cleaned].filter((ch) => ch === ',').length

  let integerPart = ''
  let fractionPart = ''

  if (dots > 0 && commas > 0) {
    const lastDot = cleaned.lastIndexOf('.')
    const lastComma = cleaned.lastIndexOf(',')
    const decimalSep = lastDot > lastComma ? '.' : ','
    const thousandsSep = decimalSep === '.' ? ',' : '.'
    const parts = cleaned.split(decimalSep)
    if (parts.length !== 2) {
      return { ok: false, code: 'MALFORMED', raw, message: `Ambiguous decimal separators in "${raw}"` }
    }
    const [rawInt, rawFrac] = parts as [string, string]
    if (!isValidGroupedInteger(rawInt, thousandsSep) || !/^\d+$/.test(rawFrac)) {
      return { ok: false, code: 'MALFORMED', raw, message: `Invalid grouped money value "${raw}"` }
    }
    integerPart = rawInt.split(thousandsSep).join('')
    fractionPart = rawFrac
  } else if (dots > 0 || commas > 0) {
    const sep = dots > 0 ? '.' : ','
    const parts = cleaned.split(sep)
    if (parts.length > 2) {
      // Multiple occurrences of the same separator MUST be valid 3-digit thousand groups (e.g. 1.250.000)
      if (!isValidGroupedInteger(cleaned, sep)) {
        return { ok: false, code: 'MALFORMED', raw, message: `Invalid thousand grouping in "${raw}"` }
      }
      integerPart = parts.join('')
      fractionPart = ''
    } else {
      const [left, right] = parts as [string, string]
      if (!left || !right || !/^\d+$/.test(left) || !/^\d+$/.test(right)) {
        return { ok: false, code: 'MALFORMED', raw, message: `Malformed separator in "${raw}"` }
      }
      // Single separator: if minorDigits === 0 and right has exactly 3 digits (e.g. "250.000" VND), treat as thousands
      // Also if comma separator with 3 trailing digits and <= 3 leading digits (e.g. "1,200"), treat as thousands
      if (right.length === 3 && left.length >= 1 && left.length <= 3 && (minorDigits === 0 || sep === ',')) {
        integerPart = left + right
        fractionPart = ''
      } else {
        integerPart = left
        fractionPart = right
      }
    }
  } else {
    integerPart = cleaned
    fractionPart = ''
  }

  // Trim insignificant trailing fractional zeros only if all remaining digits fit currency precision
  // Example: "250000.00" for VND (0 minor digits) -> 250000; "250000.50" for VND -> PRECISION_OVERFLOW!
  const significantFraction = fractionPart.replace(/0+$/, '')
  if (significantFraction.length > minorDigits) {
    return {
      ok: false,
      code: 'PRECISION_OVERFLOW',
      raw,
      message: `Value "${raw}" exceeds ${minorDigits} fractional digits for ${code}`,
    }
  }

  const paddedFraction = significantFraction.padEnd(minorDigits, '0')
  const combinedDigits = `${integerPart}${paddedFraction}`.replace(/^0+(?=\d)/, '') || '0'
  const big = BigInt(combinedDigits)
  const signed = negative ? -big : big

  if (signed > BigInt(Number.MAX_SAFE_INTEGER) || signed < BigInt(Number.MIN_SAFE_INTEGER)) {
    return {
      ok: false,
      code: 'SAFE_INTEGER_OVERFLOW',
      raw,
      message: `Value "${raw}" exceeds safe integer range`,
    }
  }

  return {
    ok: true,
    minorUnits: Number(signed),
    currency: code,
    minorDigits,
  }
}

function isValidGroupedInteger(text: string, sep: string): boolean {
  const groups = text.split(sep)
  if (groups.length < 2) return false
  const first = groups[0]
  if (!first || !/^\d{1,3}$/.test(first)) return false
  for (let i = 1; i < groups.length; i += 1) {
    const group = groups[i]
    if (!group || !/^\d{3}$/.test(group)) return false
  }
  return true
}

export function detectDelimiter(text: string): Delimiter {
  const cleaned = text.replace(/^\uFEFF/, '')
  let firstLine = ''
  let inQuotes = false
  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i]!
    if (ch === '"') {
      inQuotes = !inQuotes
    } else if (!inQuotes && (ch === '\n' || ch === '\r')) {
      break
    }
    firstLine += ch
  }

  const counts: Record<Delimiter, number> = { ',': 0, '\t': 0, ';': 0 }
  inQuotes = false
  for (let i = 0; i < firstLine.length; i += 1) {
    const ch = firstLine[i]!
    if (ch === '"') {
      inQuotes = !inQuotes
    } else if (!inQuotes && (ch === ',' || ch === '\t' || ch === ';')) {
      counts[ch] += 1
    }
  }
  if (counts['\t'] > counts[','] && counts['\t'] >= counts[';']) return '\t'
  if (counts[';'] > counts[','] && counts[';'] > counts['\t']) return ';'
  return ','
}

export type DelimitedParseResult =
  | { readonly ok: true; readonly delimiter: Delimiter; readonly rows: readonly (readonly string[])[] }
  | { readonly ok: false; readonly delimiter: Delimiter; readonly error: string }

/** Strict RFC-4180 CSV/TSV parser that reports unclosed quotes instead of silently truncating. */
export function parseDelimited(text: string, delimiterOption: Delimiter | 'auto' = 'auto'): DelimitedParseResult {
  const cleaned = text.replace(/^\uFEFF/, '')
  const delimiter: Delimiter = delimiterOption === 'auto' ? detectDelimiter(cleaned) : delimiterOption

  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  let fieldStarted = false

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i]!
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          field += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
      continue
    }

    if (ch === '"') {
      if (!fieldStarted && field.length === 0) {
        inQuotes = true
        fieldStarted = true
      } else {
        return { ok: false, delimiter, error: `Unexpected quote inside unquoted field at row ${rows.length + 1}` }
      }
    } else if (ch === delimiter) {
      row.push(field)
      field = ''
      fieldStarted = false
    } else if (ch === '\r') {
      if (cleaned[i + 1] === '\n') i += 1
      row.push(field)
      rows.push(row)
      row = []
      field = ''
      fieldStarted = false
    } else if (ch === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
      fieldStarted = false
    } else {
      field += ch
      fieldStarted = true
    }
  }

  if (inQuotes) {
    return { ok: false, delimiter, error: `Unclosed quoted field starting before EOF (row ${rows.length + 1})` }
  }

  if (fieldStarted || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  // Drop trailing blank lines only
  while (rows.length > 0 && rows[rows.length - 1]!.every((cell) => cell.trim() === '')) {
    rows.pop()
  }

  return { ok: true, delimiter, rows }
}

function parsePositiveInteger(raw: string): number | null {
  const trimmed = raw.trim()
  if (!/^\d+$/.test(trimmed)) return null
  const value = Number(trimmed)
  if (!Number.isSafeInteger(value) || value <= 0) return null
  return value
}

function parseNonNegativeInteger(raw: string): number | null {
  const trimmed = raw.trim()
  if (!/^\d+$/.test(trimmed)) return null
  const value = Number(trimmed)
  if (!Number.isSafeInteger(value) || value < 0) return null
  return value
}

function normalizeOptionalTimestamp(raw: string): { ok: true; value?: string } | { ok: false } {
  const trimmed = raw.trim()
  if (!trimmed) return { ok: true, value: undefined }
  // Accept ISO-8601 or common seller-centre "YYYY-MM-DD HH:mm(:ss)?" timestamps
  const isoLike = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.test(trimmed)
  if (!isoLike) return { ok: false }
  const normalized = trimmed.includes(' ') && !trimmed.includes('T') ? trimmed.replace(' ', 'T') : trimmed
  const ms = Date.parse(normalized.endsWith('Z') || /[+-]\d{2}:?\d{2}$/.test(normalized) ? normalized : `${normalized}Z`)
  if (!Number.isFinite(ms)) return { ok: false }
  return { ok: true, value: new Date(ms).toISOString() }
}

function cellAt(row: readonly string[], index: number | undefined): string {
  if (index === undefined) return ''
  return (row[index] ?? '').trim()
}

/**
 * Import Seller Centre orders from a CSV or TSV export.
 * Enforces integer minor-unit money, duplicate order-ID idempotency, and malformed-row quarantine.
 */
export function importSellerOrders(input: string, options: ImportOrdersOptions): ImportOrdersResult {
  const parsed = parseDelimited(input, options.delimiter ?? 'auto')
  if (!parsed.ok) {
    return {
      ok: false,
      profile: 'generic',
      delimiter: parsed.delimiter,
      missingRequiredColumns: [],
      imported: [],
      duplicates: [],
      quarantined: [],
      parseError: parsed.error,
    }
  }

  if (parsed.rows.length === 0) {
    return {
      ok: false,
      profile: 'generic',
      delimiter: parsed.delimiter,
      missingRequiredColumns: ['orderId', 'sku', 'quantity', 'unitPrice|totalAmount'],
      imported: [],
      duplicates: [],
      quarantined: [],
      parseError: 'Export file is empty',
    }
  }

  const headerRow = parsed.rows[0]!
  const mapping = mapOrderColumns(headerRow, options.columnOverrides)
  if (mapping.missingRequired.length > 0) {
    return {
      ok: false,
      profile: mapping.detectedProfile,
      delimiter: parsed.delimiter,
      missingRequiredColumns: mapping.missingRequired,
      imported: [],
      duplicates: [],
      quarantined: [],
    }
  }

  const imported: ImportedSellerOrder[] = []
  const duplicates: DuplicateRecord[] = []
  const quarantined: QuarantinedRow[] = []
  const seenInFile = new Set<string>()
  const existing = options.existingOrderIds ?? new Set<string>()
  const scope = options.idempotencyScope ?? 'order_id'
  const expectedCols = headerRow.length

  for (let i = 1; i < parsed.rows.length; i += 1) {
    const row = parsed.rows[i]!
    const rowNumber = i + 1
    if (row.every((c) => c.trim() === '')) continue

    const errors: RowError[] = []
    if (row.length !== expectedCols) {
      errors.push({
        field: '_row',
        code: 'COLUMN_COUNT_MISMATCH',
        message: `Expected ${expectedCols} columns, found ${row.length}`,
      })
    }

    const orderId = cellAt(row, mapping.columns.orderId)
    const sku = cellAt(row, mapping.columns.sku)
    const productName = cellAt(row, mapping.columns.productName)
    const rawQty = cellAt(row, mapping.columns.quantity)
    const rawUnitPrice = cellAt(row, mapping.columns.unitPrice)
    const rawTotal = cellAt(row, mapping.columns.totalAmount)
    const rawStatus = cellAt(row, mapping.columns.status) || 'unknown'
    const rawCreatedAt = cellAt(row, mapping.columns.createdAt)
    const currency = (cellAt(row, mapping.columns.currency) || options.defaultCurrency).toUpperCase()
    const trackingCode = cellAt(row, mapping.columns.trackingCode)

    if (!orderId) {
      errors.push({ field: 'orderId', code: 'REQUIRED', message: 'Missing orderId' })
    }
    if (!sku) {
      errors.push({ field: 'sku', code: 'REQUIRED', message: 'Missing sku' })
    }

    const quantity = parsePositiveInteger(rawQty)
    if (quantity === null) {
      errors.push({ field: 'quantity', code: 'INVALID_QUANTITY', message: `Invalid quantity "${rawQty}"` })
    }

    let unitPriceMinor: number | undefined
    let totalAmountMinor: number | undefined

    if (rawUnitPrice) {
      const parsedUnit = parseMoneyMinorUnits(rawUnitPrice, currency)
      if (!parsedUnit.ok) {
        errors.push({ field: 'unitPrice', code: parsedUnit.code, message: parsedUnit.message })
      } else {
        unitPriceMinor = parsedUnit.minorUnits
      }
    }

    if (rawTotal) {
      const parsedTotal = parseMoneyMinorUnits(rawTotal, currency)
      if (!parsedTotal.ok) {
        errors.push({ field: 'totalAmount', code: parsedTotal.code, message: parsedTotal.message })
      } else {
        totalAmountMinor = parsedTotal.minorUnits
      }
    }

    if (!rawUnitPrice && !rawTotal) {
      errors.push({
        field: 'unitPrice',
        code: 'MISSING_AMOUNT',
        message: 'Row requires a valid unitPrice or totalAmount',
      })
    }

    const ts = normalizeOptionalTimestamp(rawCreatedAt)
    if (!ts.ok) {
      errors.push({ field: 'createdAt', code: 'INVALID_TIMESTAMP', message: `Invalid timestamp "${rawCreatedAt}"` })
    }

    if (errors.length > 0) {
      quarantined.push({ rowNumber, rawValues: row, errors })
      continue
    }

    const idempotencyKey = scope === 'order_id' ? orderId : `${orderId}::${sku}`
    if (existing.has(idempotencyKey)) {
      duplicates.push({ rowNumber, key: idempotencyKey, reason: 'already_imported' })
      continue
    }
    if (seenInFile.has(idempotencyKey)) {
      duplicates.push({ rowNumber, key: idempotencyKey, reason: 'duplicate_in_file' })
      continue
    }
    seenInFile.add(idempotencyKey)

    const finalQty = quantity!
    const computedTotal = totalAmountMinor ?? unitPriceMinor! * finalQty
    const computedUnit = unitPriceMinor ?? Math.trunc(computedTotal / finalQty)

    imported.push({
      rowNumber,
      orderId,
      sku,
      productName,
      quantity: finalQty,
      unitPriceMinor: computedUnit,
      totalAmountMinor: computedTotal,
      currency,
      status: rawStatus,
      ...(ts.ok && ts.value ? { createdAt: ts.value } : {}),
      ...(trackingCode ? { trackingCode } : {}),
    })
  }

  return {
    ok: true,
    profile: mapping.detectedProfile,
    delimiter: parsed.delimiter,
    missingRequiredColumns: [],
    imported,
    duplicates,
    quarantined,
  }
}

/**
 * Import Seller Centre products from a CSV or TSV export with integer minor-unit prices,
 * SKU idempotency, and malformed-row quarantine.
 */
export function importSellerProducts(input: string, options: ImportProductsOptions): ImportProductsResult {
  const parsed = parseDelimited(input, options.delimiter ?? 'auto')
  if (!parsed.ok) {
    return {
      ok: false,
      profile: 'generic',
      delimiter: parsed.delimiter,
      missingRequiredColumns: [],
      imported: [],
      duplicates: [],
      quarantined: [],
      parseError: parsed.error,
    }
  }

  if (parsed.rows.length === 0) {
    return {
      ok: false,
      profile: 'generic',
      delimiter: parsed.delimiter,
      missingRequiredColumns: ['sku', 'productName', 'price'],
      imported: [],
      duplicates: [],
      quarantined: [],
      parseError: 'Export file is empty',
    }
  }

  const headerRow = parsed.rows[0]!
  const mapping = mapProductColumns(headerRow, options.columnOverrides)
  if (mapping.missingRequired.length > 0) {
    return {
      ok: false,
      profile: mapping.detectedProfile,
      delimiter: parsed.delimiter,
      missingRequiredColumns: mapping.missingRequired,
      imported: [],
      duplicates: [],
      quarantined: [],
    }
  }

  const imported: ImportedSellerProduct[] = []
  const duplicates: DuplicateRecord[] = []
  const quarantined: QuarantinedRow[] = []
  const seenInFile = new Set<string>()
  const existing = options.existingSkus ?? new Set<string>()
  const expectedCols = headerRow.length

  for (let i = 1; i < parsed.rows.length; i += 1) {
    const row = parsed.rows[i]!
    const rowNumber = i + 1
    if (row.every((c) => c.trim() === '')) continue

    const errors: RowError[] = []
    if (row.length !== expectedCols) {
      errors.push({
        field: '_row',
        code: 'COLUMN_COUNT_MISMATCH',
        message: `Expected ${expectedCols} columns, found ${row.length}`,
      })
    }

    const sku = cellAt(row, mapping.columns.sku)
    const productName = cellAt(row, mapping.columns.productName)
    const rawPrice = cellAt(row, mapping.columns.price)
    const rawStock = cellAt(row, mapping.columns.stock)
    const status = cellAt(row, mapping.columns.status)
    const currency = (cellAt(row, mapping.columns.currency) || options.defaultCurrency).toUpperCase()
    const barcode = cellAt(row, mapping.columns.barcode)
    const listingId = cellAt(row, mapping.columns.listingId)

    if (!sku) errors.push({ field: 'sku', code: 'REQUIRED', message: 'Missing sku' })
    if (!productName) errors.push({ field: 'productName', code: 'REQUIRED', message: 'Missing productName' })

    const parsedPrice = parseMoneyMinorUnits(rawPrice, currency)
    if (!parsedPrice.ok) {
      errors.push({ field: 'price', code: parsedPrice.code, message: parsedPrice.message })
    }

    let stock: number | undefined
    if (rawStock) {
      const parsedStock = parseNonNegativeInteger(rawStock)
      if (parsedStock === null) {
        errors.push({ field: 'stock', code: 'INVALID_STOCK', message: `Invalid stock "${rawStock}"` })
      } else {
        stock = parsedStock
      }
    }

    if (errors.length > 0) {
      quarantined.push({ rowNumber, rawValues: row, errors })
      continue
    }

    if (existing.has(sku)) {
      duplicates.push({ rowNumber, key: sku, reason: 'already_imported' })
      continue
    }
    if (seenInFile.has(sku)) {
      duplicates.push({ rowNumber, key: sku, reason: 'duplicate_in_file' })
      continue
    }
    seenInFile.add(sku)

    imported.push({
      rowNumber,
      sku,
      productName,
      priceMinor: (parsedPrice as { ok: true; minorUnits: number }).minorUnits,
      currency,
      ...(stock !== undefined ? { stock } : {}),
      ...(status ? { status } : {}),
      ...(barcode ? { barcode } : {}),
      ...(listingId ? { listingId } : {}),
    })
  }

  return {
    ok: true,
    profile: mapping.detectedProfile,
    delimiter: parsed.delimiter,
    missingRequiredColumns: [],
    imported,
    duplicates,
    quarantined,
  }
}
