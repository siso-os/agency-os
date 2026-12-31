// Pure domain types and error definitions for period revenue-share invoicing with strict FX freshness.

export type RoundingMode = 'half_even' | 'half_up' | 'floor'

export type SaleSettlementStatus = 'settled' | 'pending' | 'refunded' | 'voided'

export type RevshareErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_CLOCK'
  | 'INVALID_PERIOD'
  | 'INVALID_MONEY'
  | 'INVALID_CURRENCY'
  | 'INVALID_SHARE_BPS'
  | 'INVALID_FX_POLICY'
  | 'DUPLICATE_SALE_ID'
  | 'UNSETTLED_SALE'
  | 'SALE_OUTSIDE_PERIOD'
  | 'FX_RATE_MISSING'
  | 'FX_RATE_NON_POSITIVE'
  | 'FX_CURRENCY_MISMATCH'
  | 'FX_QUOTE_IN_FUTURE'
  | 'FX_RATE_STALE'
  | 'FX_QUOTE_AMBIGUOUS'

export class RevshareError extends Error {
  readonly code: RevshareErrorCode

  constructor(code: RevshareErrorCode, message: string) {
    super(message)
    this.name = 'RevshareError'
    this.code = code
  }
}

export interface InvoicePeriod {
  /** Inclusive start timestamp in epoch milliseconds. */
  readonly startMs: number
  /** Exclusive end timestamp in epoch milliseconds (`startMs < endMs`). */
  readonly endMs: number
}

export interface SettledSaleInput {
  readonly saleId: string
  readonly settledAtMs: number
  readonly status: SaleSettlementStatus
  readonly currency: string
  readonly netAmountMinor: bigint
  readonly description?: string
}

/**
 * Exact rational exchange rate between minor units of `baseCurrency` and `quoteCurrency`:
 *   convertedMinor = round(sourceMinor * rateNumerator / rateDenominator)
 * Zero floating-point numbers are permitted.
 */
export interface FxQuote {
  readonly quoteId: string
  readonly baseCurrency: string
  readonly quoteCurrency: string
  readonly rateNumerator: bigint
  readonly rateDenominator: bigint
  readonly asOfMs: number
  readonly source: string
}

export interface FxFreshnessPolicy {
  /** Maximum permitted age (`issuedAtMs - quote.asOfMs`) in milliseconds. Inclusive boundary. */
  readonly maxAgeMs: number
  /** Rounding mode for integer FX conversion and share calculation. Defaults to `'half_even'`. */
  readonly roundingMode?: RoundingMode
}

export interface IssueRevshareInvoiceInput {
  readonly invoiceId: string
  readonly partnerId: string
  readonly period: InvoicePeriod
  readonly issuedAtMs: number
  readonly invoiceCurrency: string
  /** Revenue share in basis points (`0..10000`, where `10000` = 100.00%). */
  readonly shareBps: number
  readonly sales: readonly SettledSaleInput[]
  readonly fxQuotes: readonly FxQuote[]
  readonly fxPolicy: FxFreshnessPolicy
}

export type AppliedFxRate =
  | {
      readonly kind: 'identity'
      readonly currency: string
    }
  | {
      readonly kind: 'quoted'
      readonly quoteId: string
      readonly baseCurrency: string
      readonly quoteCurrency: string
      readonly rateNumerator: bigint
      readonly rateDenominator: bigint
      readonly asOfMs: number
      readonly ageMs: number
      readonly source: string
    }

export interface RevshareInvoiceLine {
  readonly saleId: string
  readonly settledAtMs: number
  readonly sourceCurrency: string
  readonly sourceAmountMinor: bigint
  readonly invoiceCurrency: string
  readonly convertedGrossMinor: bigint
  readonly shareBps: number
  readonly shareAmountMinor: bigint
  readonly fx: AppliedFxRate
  readonly description?: string
}

export interface RevshareCurrencySummary {
  readonly sourceCurrency: string
  readonly saleCount: number
  readonly sourceGrossMinor: bigint
  readonly convertedGrossMinor: bigint
  readonly shareAmountMinor: bigint
  readonly fx: AppliedFxRate
}

export interface RevshareInvoice {
  readonly invoiceId: string
  readonly partnerId: string
  readonly period: InvoicePeriod
  readonly issuedAtMs: number
  readonly invoiceCurrency: string
  readonly shareBps: number
  readonly roundingMode: RoundingMode
  readonly maxFxAgeMs: number
  readonly saleCount: number
  readonly totalConvertedGrossMinor: bigint
  readonly totalShareMinor: bigint
  readonly lines: readonly RevshareInvoiceLine[]
  readonly byCurrency: readonly RevshareCurrencySummary[]
}

export const BPS_DENOMINATOR = 10_000n
export const MAX_SHARE_BPS = 10_000
export const DEFAULT_MAX_FX_AGE_MS = 24 * 60 * 60 * 1_000 // 24 hours
