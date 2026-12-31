// Pure domain types, constants, validation helpers, and currency formatters for white-label
// POS thermal receipt printing, RJ-11 cash drawer control, VietQR customer displays, and shift reconciliation.
import { stripDiacritics } from '../base/fold.ts'

export const PAPER_WIDTHS = ['58mm', '80mm'] as const
export type PaperWidth = (typeof PAPER_WIDTHS)[number]

export const PAPER_COLUMNS: Readonly<Record<PaperWidth, 32 | 48>> = {
  '58mm': 32,
  '80mm': 48,
}

export const RECEIPT_ENCODINGS = ['utf8', 'tcvn3', 'cp1258', 'ascii-folded'] as const
export type ReceiptEncoding = (typeof RECEIPT_ENCODINGS)[number]

export const DEFAULT_CODEPAGE_TABLES: Readonly<Record<ReceiptEncoding, number>> = {
  'ascii-folded': 0,
  tcvn3: 30,
  cp1258: 47,
  utf8: 255,
}

export const RECEIPT_CURRENCIES = ['VND', 'USD'] as const
export type ReceiptCurrency = (typeof RECEIPT_CURRENCIES)[number]

export const CURRENCY_DECIMALS: Readonly<Record<ReceiptCurrency, 0 | 2>> = {
  VND: 0,
  USD: 2,
}

export const CUT_MODES = ['partial', 'full', 'none'] as const
export type CutMode = (typeof CUT_MODES)[number]

export const DRAWER_PINS = ['pin2', 'pin5'] as const
export type DrawerPin = (typeof DRAWER_PINS)[number]

export const QR_ERROR_CORRECTION_LEVELS = ['L', 'M', 'Q', 'H'] as const
export type QrErrorCorrectionLevel = (typeof QR_ERROR_CORRECTION_LEVELS)[number]

export const DISPLAY_STATES = [
  'IDLE',
  'CART_ACTIVE',
  'AWAITING_VIETQR',
  'PAID_CONFIRMED',
  'THANK_YOU',
] as const
export type TillDisplayStatus = (typeof DISPLAY_STATES)[number]

export const SHIFT_MOVEMENT_TYPES = [
  'cash_sale',
  'cash_refund',
  'cash_payout',
  'cash_topup',
  'non_cash_sale',
  'non_cash_refund',
] as const
export type ShiftMovementType = (typeof SHIFT_MOVEMENT_TYPES)[number]

export const MARKETPLACE_CHANNELS = [
  'pos',
  'storefront',
  'shopee',
  'tiktok_shop',
  'carrier_cod',
  'bank_transfer',
  'other',
] as const
export type MarketplaceChannel = (typeof MARKETPLACE_CHANNELS)[number]

export const RECON_ORDER_STATUSES = [
  'completed',
  'cancelled',
  'returned',
  'return_pending',
] as const
export type ReconOrderStatus = (typeof RECON_ORDER_STATUSES)[number]

export type PosHardwareErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_IDENTIFIER'
  | 'INVALID_AMOUNT'
  | 'INVALID_CURRENCY'
  | 'INVALID_TIMESTAMP'
  | 'INVALID_PAPER_WIDTH'
  | 'INVALID_ENCODING'
  | 'INVALID_QR_PAYLOAD'
  | 'INVALID_VIETQR_CONFIG'
  | 'RECEIPT_TOTAL_MISMATCH'
  | 'DRAWER_KICK_UNAUTHORIZED'
  | 'INVALID_DISPLAY_TRANSITION'
  | 'SHIFT_ALREADY_CLOSED'
  | 'DUPLICATE_DENOMINATION'
  | 'MOVEMENT_TAMPERING_CONFLICT'
  | 'VARIANCE_MANAGER_REASON_REQUIRED'
  | 'INVALID_ORDER_MATH'
  | 'INVALID_SETTLEMENT_MATH'
  | 'DUPLICATE_ORDER_REF'

export class PosHardwareError extends Error {
  readonly code: PosHardwareErrorCode

  constructor(code: PosHardwareErrorCode, message: string) {
    super(message)
    this.name = 'PosHardwareError'
    this.code = code
  }
}

export function assertIdentifier(value: string, field: string, maxLength = 128): string {
  if (typeof value !== 'string') {
    throw new PosHardwareError('INVALID_IDENTIFIER', `${field} must be a string`)
  }
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > maxLength) {
    throw new PosHardwareError(
      'INVALID_IDENTIFIER',
      `${field} must be a non-empty string up to ${maxLength} characters`,
    )
  }
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) {
    throw new PosHardwareError('INVALID_IDENTIFIER', `${field} must not contain control characters`)
  }
  return trimmed
}

export function assertNonNegativeBigInt(value: bigint, field: string): bigint {
  if (typeof value !== 'bigint' || value < 0n) {
    throw new PosHardwareError('INVALID_AMOUNT', `${field} must be a non-negative bigint`)
  }
  return value
}

export function assertPositiveBigInt(value: bigint, field: string): bigint {
  if (typeof value !== 'bigint' || value <= 0n) {
    throw new PosHardwareError('INVALID_AMOUNT', `${field} must be a positive bigint`)
  }
  return value
}

export function assertCurrency(value: string, field = 'currency'): ReceiptCurrency {
  if (value !== 'VND' && value !== 'USD') {
    throw new PosHardwareError('INVALID_CURRENCY', `${field} must be VND or USD (got ${JSON.stringify(value)})`)
  }
  return value
}

export function assertIsoTimestamp(value: string, field: string): string {
  if (typeof value !== 'string') {
    throw new PosHardwareError('INVALID_TIMESTAMP', `${field} must be an ISO-8601 string`)
  }
  const trimmed = value.trim()
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/.test(trimmed)) {
    throw new PosHardwareError('INVALID_TIMESTAMP', `${field} must be a valid ISO-8601 timestamp with timezone`)
  }
  const ms = Date.parse(trimmed)
  if (!Number.isFinite(ms)) {
    throw new PosHardwareError('INVALID_TIMESTAMP', `${field} is not a valid calendar timestamp`)
  }
  return trimmed
}

export function absBigInt(value: bigint): bigint {
  return value < 0n ? -value : value
}

/** Pure UTF-8 encoder with zero runtime/DOM dependencies. */
export function encodeUtf8(text: string): Uint8Array {
  const bytes: number[] = []
  for (let i = 0; i < text.length; i += 1) {
    let cp = text.charCodeAt(i)
    if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1)
      if (next >= 0xdc00 && next <= 0xdfff) {
        cp = 0x10000 + ((cp - 0xd800) << 10) + (next - 0xdc00)
        i += 1
      }
    }
    if (cp <= 0x7f) {
      bytes.push(cp)
    } else if (cp <= 0x7ff) {
      bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f))
    } else if (cp <= 0xffff) {
      bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f))
    } else {
      bytes.push(
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 0x3f),
        0x80 | ((cp >> 6) & 0x3f),
        0x80 | (cp & 0x3f),
      )
    }
  }
  return new Uint8Array(bytes)
}

/** Format integer string with thousands separator (no floating-point conversion). */
function groupIntegerDigits(digits: string, separator: string): string {
  let out = ''
  for (let i = 0; i < digits.length; i += 1) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += separator
    out += digits[i]
  }
  return out
}

export interface FormatMoneyOptions {
  readonly includeCurrencyCode?: boolean
  readonly vndThousandsSeparator?: '.' | ','
}

/**
 * Exact BigInt minor-unit money formatter:
 * - VND: 0 decimal places (e.g. `125,000 VND` or `125.000`)
 * - USD: 2 decimal places (e.g. `$12.50` or `12.50 USD`)
 */
export function formatMinorMoney(
  amountMinor: bigint,
  currency: ReceiptCurrency,
  options: FormatMoneyOptions = {},
): string {
  if (typeof amountMinor !== 'bigint') {
    throw new PosHardwareError('INVALID_AMOUNT', 'amountMinor must be a bigint')
  }
  const negative = amountMinor < 0n
  const abs = negative ? -amountMinor : amountMinor
  const sign = negative ? '-' : ''

  if (currency === 'VND') {
    const sep = options.vndThousandsSeparator ?? ','
    const grouped = groupIntegerDigits(abs.toString(10), sep)
    return options.includeCurrencyCode ? `${sign}${grouped} VND` : `${sign}${grouped}d`
  }

  const whole = abs / 100n
  const cents = (abs % 100n).toString(10).padStart(2, '0')
  const grouped = groupIntegerDigits(whole.toString(10), ',')
  return options.includeCurrencyCode ? `${sign}${grouped}.${cents} USD` : `${sign}$${grouped}.${cents}`
}

/** Fold Vietnamese diacritics and common typographic punctuation cleanly to 7-bit printable ASCII. */
export function foldVietnameseToAscii(text: string): string {
  const preMapped = stripDiacritics(
    text
      .replace(/₫/g, 'VND')
      .replace(/[\u2013\u2014]/g, '-')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/\u2026/g, '...')
      .replace(/\u00A0/g, ' '),
  )

  let out = ''
  for (let i = 0; i < preMapped.length; i += 1) {
    const code = preMapped.charCodeAt(i)
    if (code === 0x0a || (code >= 0x20 && code <= 0x7e)) {
      out += preMapped[i]
    } else if (code === 0x0d || code === 0x09) {
      out += code === 0x09 ? ' ' : ''
    } else {
      out += '?'
    }
  }
  return out
}

/** Count printable display columns of a Unicode string (NFC precomposed characters = 1 col each). */
export function displayColumnLength(text: string): number {
  const normalized = text.normalize('NFC')
  let count = 0
  for (const ch of normalized) {
    const cp = ch.codePointAt(0) ?? 0
    // Skip zero-width combining marks if any remain after NFC
    if (cp >= 0x0300 && cp <= 0x036f) continue
    count += 1
  }
  return count
}
