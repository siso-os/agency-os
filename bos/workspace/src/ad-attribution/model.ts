// Pure domain types, constants, and error definitions for ad spend ingestion,
// chat-inbox ad_id attribution, ROAS/CPA calculation, and commission splitting.

export const AD_CHANNELS = ['meta', 'google', 'tiktok'] as const
export type AdChannel = (typeof AD_CHANNELS)[number]

export const INVOICE_STATUSES = ['settled', 'draft', 'cancelled', 'refunded', 'void'] as const
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number]

export type AttributionCategory =
  | 'new_customer_marketing'
  | 'returning_buyer_sales'
  | 'organic_sales'

export type CommissionRoundingMode = 'floor' | 'largest_remainder'

export const BPS_DENOMINATOR = 10_000n
export const MAX_BPS = 10_000
export const MS_PER_DAY = 86_400_000

export type AdAttributionErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_CHANNEL'
  | 'INVALID_DATE'
  | 'INVALID_TIMESTAMP'
  | 'INVALID_CURRENCY'
  | 'INVALID_MONEY'
  | 'INVALID_IDENTIFIER'
  | 'INVALID_CSV'
  | 'CONFLICTING_DUPLICATE_SPEND'
  | 'MIXED_CURRENCY_SUM'
  | 'INVALID_POLICY'
  | 'INVALID_BPS'
  | 'DUPLICATE_INVOICE_ID'
  | 'INVALID_REFUND'

export class AdAttributionError extends Error {
  readonly code: AdAttributionErrorCode

  constructor(code: AdAttributionErrorCode, message: string) {
    super(message)
    this.name = 'AdAttributionError'
    this.code = code
  }
}

export interface AdSpendRowInput {
  readonly channel: string
  readonly date: string
  readonly campaignId: string
  readonly adId: string
  readonly spendMinor: bigint | number | string
  readonly currency: string
  readonly impressions?: number
  readonly clicks?: number
  readonly campaignName?: string
  readonly adName?: string
}

export interface NormalizedAdSpendEntry {
  readonly dedupKey: string
  readonly channel: AdChannel
  readonly date: string
  readonly campaignId: string
  readonly adId: string
  readonly spendMinor: bigint
  readonly currency: string
  readonly impressions?: number
  readonly clicks?: number
  readonly campaignName?: string
  readonly adName?: string
  readonly ingestedAtIso: string
}

export interface AdSpendLedgerState {
  readonly entries: readonly NormalizedAdSpendEntry[]
  readonly entriesByKey: ReadonlyMap<string, NormalizedAdSpendEntry>
}

export interface IngestAdSpendOptions {
  readonly ingestedAtIso: string
}

export interface ParseAdSpendCsvOptions {
  readonly defaultChannel?: AdChannel
  readonly defaultCurrency?: string
}

export interface IngestAdSpendCsvOptions extends IngestAdSpendOptions, ParseAdSpendCsvOptions {}

export interface IngestAdSpendResult {
  readonly state: AdSpendLedgerState
  readonly addedCount: number
  readonly duplicateSkippedCount: number
  readonly addedKeys: readonly string[]
  readonly skippedKeys: readonly string[]
}

export interface SpendRollupFilter {
  readonly fromDate?: string
  readonly toDate?: string
  readonly channel?: AdChannel
  readonly campaignId?: string
  readonly adId?: string
  readonly currency?: string
}

export interface AdSpendRollupRow {
  readonly channel: AdChannel
  readonly campaignId: string
  readonly adId: string
  readonly currency: string
  readonly totalSpendMinor: bigint
  readonly dayCount: number
  readonly firstDate: string
  readonly lastDate: string
}

export interface CampaignSpendRollupRow {
  readonly channel: AdChannel
  readonly campaignId: string
  readonly currency: string
  readonly totalSpendMinor: bigint
  readonly adCount: number
  readonly dayCount: number
}

export interface ChannelSpendRollupRow {
  readonly channel: AdChannel
  readonly currency: string
  readonly totalSpendMinor: bigint
  readonly campaignCount: number
  readonly adCount: number
}

export interface DailySpendRollupRow {
  readonly date: string
  readonly currency: string
  readonly totalSpendMinor: bigint
  readonly entryCount: number
}

export interface SpendRollupSummary {
  readonly currency: string | null
  readonly totalSpendMinor: bigint
  readonly entryCount: number
  readonly byAd: readonly AdSpendRollupRow[]
  readonly byCampaign: readonly CampaignSpendRollupRow[]
  readonly byChannel: readonly ChannelSpendRollupRow[]
  readonly byDate: readonly DailySpendRollupRow[]
}

export interface ChatAdTouch {
  readonly touchId?: string
  readonly customerId: string
  readonly adId: string
  readonly channel: AdChannel
  readonly campaignId?: string
  readonly touchedAtIso: string
}

export interface RetailInvoiceInput {
  readonly invoiceId: string
  readonly customerId: string
  readonly settledAtIso: string
  readonly netRevenueMinor: bigint | number
  readonly refundedMinor?: bigint | number
  readonly currency: string
  readonly status: InvoiceStatus
  readonly salesRepId: string
}

export interface CommissionSplitBps {
  /** Marketing commission share in basis points (`0..10000`). */
  readonly marketingBps: number
  /** Sales rep commission share in basis points (`0..10000`). */
  readonly salesBps: number
}

export interface AttributionPolicy {
  /** Attribution lookback window in whole days (e.g. 7, 14, 30). */
  readonly windowDays: number
  /** Optional re-engagement attribution window for returning buyers. */
  readonly reengagementWindowDays?: number
  /** Commission pool as bps of effective settled revenue (defaults to `10000` = 100%). */
  readonly commissionPoolBps?: number
  /** Split applied to first settled order with a valid ad touch inside `windowDays`. */
  readonly newCustomerMarketing: CommissionSplitBps
  /** Split applied to returning buyers or first orders whose touch fell outside `windowDays`. */
  readonly returningBuyerSales: CommissionSplitBps
  /** Optional split applied when a returning buyer is re-engaged within `reengagementWindowDays`. */
  readonly returningBuyerReengaged?: CommissionSplitBps
  /** Split applied to organic first-time settled orders (no valid pre-settlement ad touch). */
  readonly organicSales: CommissionSplitBps
  /** Rounding mode for integer commission allocation. Defaults to `'floor'`. */
  readonly roundingMode?: CommissionRoundingMode
}

export interface ExcludedInvoiceRecord {
  readonly invoiceId: string
  readonly customerId: string
  readonly status: InvoiceStatus
  readonly reason: 'not_settled' | 'fully_refunded'
}

export interface AttributedInvoiceRecord {
  readonly invoiceId: string
  readonly customerId: string
  readonly salesRepId: string
  readonly settledAtIso: string
  readonly currency: string
  readonly grossNetRevenueMinor: bigint
  readonly refundedMinor: bigint
  readonly effectiveRevenueMinor: bigint
  readonly category: AttributionCategory
  readonly isReturningBuyer: boolean
  readonly reengaged: boolean
  readonly matchedTouch: ChatAdTouch | null
  readonly matchedCampaignId: string | null
  readonly touchAgeMs: number | null
  readonly commissionPoolMinor: bigint
  readonly marketingBps: number
  readonly salesBps: number
  readonly marketingCommissionMinor: bigint
  readonly salesCommissionMinor: bigint
  readonly unallocatedPoolMinor: bigint
}

export interface AdPerformanceRow {
  readonly channel: AdChannel
  readonly campaignId: string
  readonly adId: string
  readonly currency: string
  readonly spendMinor: bigint
  readonly attributedRevenueMinor: bigint
  readonly attributedConversions: number
  /** Revenue / Spend ratio, or `null` when `spendMinor === 0n`. Never `Infinity` or `NaN`. */
  readonly roas: number | null
  /** Integer ROAS in basis points (`floor(attributedRevenueMinor * 10000 / spendMinor)`), or `null` when `spendMinor === 0n`. */
  readonly roasBps: bigint | null
  /** Integer cost per acquisition in minor units (`floor(spendMinor / attributedConversions)`), or `null` when `spendMinor === 0n` or `attributedConversions === 0`. */
  readonly cpaMinor: bigint | null
}

export interface EvaluateAttributionInput {
  readonly ledger: AdSpendLedgerState | readonly NormalizedAdSpendEntry[]
  readonly touches: readonly ChatAdTouch[]
  readonly invoices: readonly RetailInvoiceInput[]
  readonly policy: AttributionPolicy
  readonly evaluatedAtIso: string
  readonly priorSettledCustomerIds?: readonly string[]
  readonly spendDateRange?: Pick<SpendRollupFilter, 'fromDate' | 'toDate'>
}

export interface AttributionReport {
  readonly evaluatedAtIso: string
  readonly currency: string | null
  readonly attributedInvoices: readonly AttributedInvoiceRecord[]
  readonly excludedInvoices: readonly ExcludedInvoiceRecord[]
  readonly performanceByAd: readonly AdPerformanceRow[]
  readonly totals: {
    readonly settledInvoiceCount: number
    readonly excludedInvoiceCount: number
    readonly totalEffectiveRevenueMinor: bigint
    readonly attributedRevenueMinor: bigint
    readonly unattributedRevenueMinor: bigint
    readonly totalSpendMinor: bigint
    readonly totalCommissionPoolMinor: bigint
    readonly totalMarketingCommissionMinor: bigint
    readonly totalSalesCommissionMinor: bigint
    readonly totalUnallocatedPoolMinor: bigint
  }
}
