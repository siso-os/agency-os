// Pure barcode (GTIN-8 / UPC-A / EAN-13 / GTIN-14) check-digit validation
// and normalized manufacturer/maker-code extraction for Agency OS catalogue goods.

export type BarcodeFormat = 'GTIN-8' | 'UPC-A' | 'EAN-13' | 'GTIN-14'

export type BarcodeInvalidReason =
  | 'empty'
  | 'non_numeric'
  | 'unsupported_length'
  | 'all_zeros'
  | 'invalid_check_digit'

export type BarcodeValidationResult =
  | {
      readonly ok: true
      readonly format: BarcodeFormat
      readonly digits: string
      readonly gtin14: string
      readonly checkDigit: number
      readonly internalOnly: boolean
    }
  | {
      readonly ok: false
      readonly reason: BarcodeInvalidReason
      readonly raw: string
      readonly cleaned: string
      readonly expectedCheckDigit?: number
      readonly actualCheckDigit?: number
    }

export interface ExtractedMakerCode {
  readonly raw: string
  readonly normalized: string
  readonly canonicalKey: string
  readonly sourceHint: 'labeled' | 'token'
}

export type MakerCodeValidationResult =
  | {
      readonly ok: true
      readonly normalized: string
      readonly canonicalKey: string
    }
  | {
      readonly ok: false
      readonly reason: 'empty' | 'too_short' | 'too_long' | 'invalid_chars' | 'unit_like' | 'numeric_only'
      readonly raw: string
    }

const FORMAT_BY_LENGTH: Readonly<Record<number, BarcodeFormat>> = {
  8: 'GTIN-8',
  12: 'UPC-A',
  13: 'EAN-13',
  14: 'GTIN-14',
}

const ZERO_WIDTH_RE = /[\u200B-\u200D\uFEFF]/g
const SCANNER_SYMBOLOGY_PREFIX_RE = /^\][A-Za-z]\d/
const UNIT_ONLY_RE = /^\d+(?:\.\d+)?(?:MM|CM|M|KM|MG|G|KG|ML|L|OZ|LB|W|KW|V|KV|MV|A|MA|MAH|HZ|KHZ|MHZ|GHZ|LM|K|H|HR|HRS|MIN|SEC|PCS|PC|PACK|BOX|SET|X\d+)$/i
const LABELED_MAKER_RE = /\b(?:MPN|MODEL|PART(?:\s*(?:NO|NUM|NUMBER|#))?|MAKER(?:\s*CODE)?|REF|ITEM(?:\s*NO)?)\s*[:#=-]\s*([A-Za-z0-9][A-Za-z0-9./_-]{2,47})/gi
const TOKEN_RE = /\b[A-Za-z0-9][A-Za-z0-9./_-]{2,47}\b/g

/** Compute the standard GS1 Modulo-10 check digit for a 7, 11, 12, or 13 digit payload. */
export function computeGs1CheckDigit(body: string): number {
  if (!/^\d{7}$|^\d{11}$|^\d{12}$|^\d{13}$/.test(body)) {
    throw new RangeError(`GS1 check digit requires 7, 11, 12, or 13 digits; got length ${body.length}`)
  }
  let sum = 0
  // Standard GS1 right-to-left alternating weights: 3, 1, 3, 1, ...
  for (let offset = 0; offset < body.length; offset += 1) {
    const digit = body.charCodeAt(body.length - 1 - offset) - 48
    const weight = offset % 2 === 0 ? 3 : 1
    sum += digit * weight
  }
  return (10 - (sum % 10)) % 10
}

/** Verify the trailing GS1 check digit on an 8, 12, 13, or 14 digit numeric string. */
export function verifyGs1CheckDigit(digits: string): boolean {
  if (!/^\d{8}$|^\d{12}$|^\d{13}$|^\d{14}$/.test(digits)) return false
  const body = digits.slice(0, -1)
  const actual = digits.charCodeAt(digits.length - 1) - 48
  return computeGs1CheckDigit(body) === actual
}

/** Normalize raw scanner/sheet input by removing symbology prefixes, invisible characters, spaces, and hyphens. */
export function cleanBarcodeInput(raw: string): string {
  const trimmed = raw.replace(ZERO_WIDTH_RE, '').trim().replace(SCANNER_SYMBOLOGY_PREFIX_RE, '')
  if (/^[\d\s-]+$/.test(trimmed)) return trimmed.replace(/[\s-]+/g, '')
  return trimmed
}

function isInternalPrefix(format: BarcodeFormat, digits: string): boolean {
  if (format === 'EAN-13') {
    const prefix3 = Number(digits.slice(0, 3))
    return prefix3 >= 200 && prefix3 <= 299
  }
  if (format === 'UPC-A') {
    return digits.startsWith('2') || digits.startsWith('4')
  }
  if (format === 'GTIN-8') {
    return digits.startsWith('0') || digits.startsWith('2')
  }
  if (format === 'GTIN-14') {
    const innerPrefix3 = Number(digits.slice(1, 4))
    return innerPrefix3 >= 200 && innerPrefix3 <= 299
  }
  return false
}

/** Strictly validate a GTIN-8, UPC-A, EAN-13, or GTIN-14 barcode including its GS1 check digit. */
export function validateBarcode(raw: string): BarcodeValidationResult {
  const cleaned = cleanBarcodeInput(raw)
  if (!cleaned) {
    return { ok: false, reason: 'empty', raw, cleaned }
  }
  if (!/^\d+$/.test(cleaned)) {
    return { ok: false, reason: 'non_numeric', raw, cleaned }
  }
  const format = FORMAT_BY_LENGTH[cleaned.length]
  if (!format) {
    return { ok: false, reason: 'unsupported_length', raw, cleaned }
  }
  if (/^0+$/.test(cleaned)) {
    return { ok: false, reason: 'all_zeros', raw, cleaned }
  }
  const expectedCheckDigit = computeGs1CheckDigit(cleaned.slice(0, -1))
  const actualCheckDigit = cleaned.charCodeAt(cleaned.length - 1) - 48
  if (expectedCheckDigit !== actualCheckDigit) {
    return {
      ok: false,
      reason: 'invalid_check_digit',
      raw,
      cleaned,
      expectedCheckDigit,
      actualCheckDigit,
    }
  }
  return {
    ok: true,
    format,
    digits: cleaned,
    gtin14: cleaned.padStart(14, '0'),
    checkDigit: actualCheckDigit,
    internalOnly: isInternalPrefix(format, cleaned),
  }
}

/** Normalize a manufacturer/maker code for display (uppercase, trimmed, single hyphens/slashes). */
export function normalizeMakerCode(raw: string): string {
  return raw
    .replace(ZERO_WIDTH_RE, '')
    .trim()
    .replace(/[\s]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-./_]+|[-./_]+$/g, '')
    .toUpperCase()
}

/** Canonical comparison key for a maker code: strips punctuation separators so `KX-500/A` matches `KX500A`. */
export function canonicalMakerKey(raw: string): string {
  return normalizeMakerCode(raw).replace(/[^A-Z0-9]/g, '')
}

/** Validate a normalized manufacturer/maker code (MPN / model number). */
export function validateMakerCode(raw: string): MakerCodeValidationResult {
  const normalized = normalizeMakerCode(raw)
  if (!normalized) {
    return { ok: false, reason: 'empty', raw }
  }
  if (normalized.length < 3) {
    return { ok: false, reason: 'too_short', raw }
  }
  if (normalized.length > 48) {
    return { ok: false, reason: 'too_long', raw }
  }
  if (!/^[A-Z0-9][A-Z0-9./_-]*[A-Z0-9]$/.test(normalized)) {
    return { ok: false, reason: 'invalid_chars', raw }
  }
  const canonicalKey = canonicalMakerKey(normalized)
  if (canonicalKey.length < 3) {
    return { ok: false, reason: 'too_short', raw }
  }
  if (/^\d+$/.test(canonicalKey)) {
    return { ok: false, reason: 'numeric_only', raw }
  }
  if (UNIT_ONLY_RE.test(canonicalKey)) {
    return { ok: false, reason: 'unit_like', raw }
  }
  if (!/[A-Z]/.test(canonicalKey) || !/\d/.test(canonicalKey)) {
    return { ok: false, reason: 'invalid_chars', raw }
  }
  return { ok: true, normalized, canonicalKey }
}

/**
 * Extract normalized manufacturer/maker codes from free-form text (product titles,
 * supplier sheets, or packaging labels). Labeled codes (`MPN:`, `Model:`, `Part #:`)
 * are returned ahead of bare alphanumeric tokens.
 */
export function extractMakerCodes(text: string): ExtractedMakerCode[] {
  const cleaned = text.replace(ZERO_WIDTH_RE, '')
  const byKey = new Map<string, ExtractedMakerCode>()

  for (const match of cleaned.matchAll(LABELED_MAKER_RE)) {
    const raw = match[1]
    if (!raw) continue
    const check = validateMakerCode(raw)
    if (!check.ok) continue
    if (!byKey.has(check.canonicalKey)) {
      byKey.set(check.canonicalKey, {
        raw,
        normalized: check.normalized,
        canonicalKey: check.canonicalKey,
        sourceHint: 'labeled',
      })
    }
  }

  for (const match of cleaned.matchAll(TOKEN_RE)) {
    const raw = match[0]
    if (!raw) continue
    // Skip valid barcodes that happen to appear inline in text
    if (/^\d{8,14}$/.test(raw)) continue
    const check = validateMakerCode(raw)
    if (!check.ok) continue
    if (!byKey.has(check.canonicalKey)) {
      byKey.set(check.canonicalKey, {
        raw,
        normalized: check.normalized,
        canonicalKey: check.canonicalKey,
        sourceHint: 'token',
      })
    }
  }

  return [...byKey.values()]
}
