// Public domain entry for period revenue-share invoice calculation with fail-closed FX freshness.
export {
  BPS_DENOMINATOR,
  DEFAULT_MAX_FX_AGE_MS,
  MAX_SHARE_BPS,
  RevshareError,
  type AppliedFxRate,
  type FxFreshnessPolicy,
  type FxQuote,
  type InvoicePeriod,
  type IssueRevshareInvoiceInput,
  type RevshareCurrencySummary,
  type RevshareErrorCode,
  type RevshareInvoice,
  type RevshareInvoiceLine,
  type RoundingMode,
  type SaleSettlementStatus,
  type SettledSaleInput,
} from './model.ts'
export {
  assertClockMs,
  assertCurrency,
  assertNonNegativeMinor,
  assertRoundingMode,
  convertAmountMinor,
  divideRoundBigInt,
  resolveFxRate,
  validateFxPolicy,
  validateFxQuote,
} from './fx.ts'
export {
  assertShareBps,
  issueRevshareInvoice,
  selectSettledPeriodSales,
} from './invoice.ts'
export { billedOn, billFor, made as madeInvoice } from './kept.ts'
export type { FxRate, ShareInvoice, ShareSale } from './kinds.ts'
