// Pure white-label domain model, currency specifications, and error types for
// the 30-second URL-to-sandbox public demo generator and SaaS-replacement +
// token-economics calculator. Zero external dependencies; safe in Node and browser.

export const SANDBOX_SCHEMA_VERSION = 'sandbox.demo/1' as const
export const MAX_URL_LENGTH = 2048
export const MAX_HTML_SCAN_BYTES = 262_144
export const DEFAULT_SURFACE_HEX = '#FFFFFF'
export const DEFAULT_MIN_CONTRAST_RATIO = 4.5
export const DEFAULT_SANDBOX_TTL_SECONDS = 1800
export const MIN_SANDBOX_TTL_SECONDS = 60
export const MAX_SANDBOX_TTL_SECONDS = 86_400
export const DEFAULT_HORIZON_MONTHS = 36
export const DEFAULT_DAYS_PER_MONTH = 30
export const BPS_DENOMINATOR = 10_000n
export const TOKENS_PER_MILLION = 1_000_000n
export const DEFAULT_SANDBOX_EPOCH_MS = 1_760_000_000_000

export type BusinessIndustry =
  | 'retail_shop'
  | 'agency'
  | 'clinic'
  | 'hospitality'
  | 'services'

export const BUSINESS_INDUSTRIES: readonly BusinessIndustry[] = [
  'retail_shop',
  'clinic',
  'hospitality',
  'agency',
  'services',
] as const

export type SandboxCurrency = 'VND' | 'USD' | 'GBP' | 'EUR'

export type SandboxLocale = 'vi' | 'en'

export interface CurrencySpec {
  readonly code: SandboxCurrency
  readonly symbol: string
  readonly minorUnitDigits: number
  readonly minorUnitsPerMajor: bigint
  readonly defaultTaxBps: bigint
}

export const CURRENCY_SPECS: Readonly<Record<SandboxCurrency, CurrencySpec>> = {
  VND: {
    code: 'VND',
    symbol: '₫',
    minorUnitDigits: 0,
    minorUnitsPerMajor: 1n,
    defaultTaxBps: 800n,
  },
  USD: {
    code: 'USD',
    symbol: '$',
    minorUnitDigits: 2,
    minorUnitsPerMajor: 100n,
    defaultTaxBps: 825n,
  },
  GBP: {
    code: 'GBP',
    symbol: '£',
    minorUnitDigits: 2,
    minorUnitsPerMajor: 100n,
    defaultTaxBps: 2000n,
  },
  EUR: {
    code: 'EUR',
    symbol: '€',
    minorUnitDigits: 2,
    minorUnitsPerMajor: 100n,
    defaultTaxBps: 1900n,
  },
}

export type DemoSandboxErrorCode =
  | 'INVALID_HEX_COLOR'
  | 'INVALID_CONTRAST_TARGET'
  | 'INVALID_SEED_OPTIONS'
  | 'INVALID_ROI_INPUT'
  | 'MISSING_TOKEN_RATE'
  | 'UNBALANCED_LEDGER'

export class DemoSandboxError extends Error {
  readonly code: DemoSandboxErrorCode

  constructor(code: DemoSandboxErrorCode, message: string) {
    super(message)
    this.name = 'DemoSandboxError'
    this.code = code
  }
}

export type UrlRefusalCode =
  | 'EMPTY_URL'
  | 'URL_TOO_LONG'
  | 'INVALID_URL'
  | 'DISALLOWED_SCHEME'
  | 'CREDENTIALS_NOT_ALLOWED'
  | 'EMPTY_HOST'
  | 'LOCALHOST_BLOCKED'
  | 'PRIVATE_IPV4_BLOCKED'
  | 'LOOPBACK_IPV4_BLOCKED'
  | 'LINK_LOCAL_IPV4_BLOCKED'
  | 'RESERVED_IPV4_BLOCKED'
  | 'PRIVATE_OR_LOOPBACK_IPV6_BLOCKED'
  | 'INTERNAL_TLD_BLOCKED'
  | 'NUMERIC_HOST_OBFUSCATION_BLOCKED'
  | 'INVALID_PORT'

export interface ValidatedUrl {
  readonly ok: true
  readonly normalizedUrl: string
  readonly origin: string
  readonly scheme: 'https' | 'http'
  readonly hostname: string
  readonly port: number | null
  readonly pathname: string
}

export interface RefusedUrl {
  readonly ok: false
  readonly code: UrlRefusalCode
  readonly reason: string
  readonly inputPreview: string
}

export type UrlValidationResult = ValidatedUrl | RefusedUrl

export interface ContrastAdjustment {
  readonly originalHex: string
  readonly adjustedHex: string
  readonly surfaceHex: string
  readonly originalRatio: number
  readonly adjustedRatio: number
  readonly targetRatio: number
  readonly wasAdjusted: boolean
  readonly meetsWcagAa: boolean
  readonly onPrimaryInkHex: '#FFFFFF' | '#111827'
  readonly onPrimaryContrastRatio: number
}

export interface BrandProfile {
  readonly sourceUrl: string
  readonly hostname: string
  readonly brandName: string
  readonly tagline: string
  readonly primaryHex: string
  readonly surfaceHex: string
  readonly contrast: ContrastAdjustment
  readonly currency: SandboxCurrency
  readonly locale: SandboxLocale
  readonly industry: BusinessIndustry
  readonly industryConfidence: 'matched' | 'fallback'
  readonly matchedIndustrySignals: readonly string[]
  readonly extractionSource: 'html_metadata' | 'url_fallback'
}

export interface BrandIntakeOptions {
  readonly html?: string
  readonly surfaceHex?: string
  readonly minContrastRatio?: number
  readonly fallbackIndustry?: BusinessIndustry
  readonly fallbackCurrency?: SandboxCurrency
  readonly fallbackLocale?: SandboxLocale
  /** What somebody picked themselves: it goes before anything read or guessed. */
  readonly chosenHex?: string
  readonly chosenCurrency?: SandboxCurrency
  readonly chosenLocale?: SandboxLocale
}

export type BrandIntakeResult =
  | {
      readonly ok: true
      readonly url: ValidatedUrl
      readonly brand: BrandProfile
    }
  | {
      readonly ok: false
      readonly url: RefusedUrl
    }

export interface SandboxSafetyPolicy {
  readonly mode: 'ephemeral_sandbox'
  readonly readOnlyBanner: true
  readonly outboundDisabled: true
  readonly outboundMessagingAllowed: false
  readonly webhookDeliveryAllowed: false
  readonly realPaymentsAllowed: false
  readonly syntheticDataOnly: true
}

export interface SandboxExpiryToken {
  readonly sandboxId: string
  readonly token: string
  readonly issuedAtMs: number
  readonly expiresAtMs: number
  readonly expiresAt: string
  readonly ttlSeconds: number
  readonly bannerLabel: string
}

export interface SandboxProduct {
  readonly id: string
  readonly sku: string
  readonly name: string
  readonly category: string
  readonly unitPriceMinor: bigint
  readonly unitCostMinor: bigint
  readonly stockQty: number
  readonly active: boolean
}

export type CustomerSegment = 'vip' | 'repeat' | 'new'

export interface SandboxCustomer {
  readonly id: string
  readonly code: string
  readonly name: string
  readonly segment: CustomerSegment
  readonly city: string
  readonly syntheticEmail: string
  readonly lifetimeSpendMinor: bigint
}

export type SandboxOrderStatus = 'paid' | 'fulfilled' | 'pending'

export interface SandboxOrderLine {
  readonly productId: string
  readonly sku: string
  readonly name: string
  readonly qty: number
  readonly unitPriceMinor: bigint
  readonly lineTotalMinor: bigint
}

export interface SandboxOrder {
  readonly id: string
  readonly orderNumber: string
  readonly customerId: string
  readonly status: SandboxOrderStatus
  readonly createdAtMs: number
  readonly lines: readonly SandboxOrderLine[]
  readonly subtotalMinor: bigint
  readonly taxMinor: bigint
  readonly totalMinor: bigint
}

export type LedgerAccountCode =
  | '1000_CASH'
  | '1200_AR'
  | '1300_INVENTORY'
  | '2100_TAX_PAYABLE'
  | '4000_REVENUE'
  | '5000_COGS'

export const LEDGER_ACCOUNT_NAMES: Readonly<Record<LedgerAccountCode, string>> = {
  '1000_CASH': 'Cash & Bank',
  '1200_AR': 'Accounts Receivable',
  '1300_INVENTORY': 'Inventory & Fulfillment Cost Pool',
  '2100_TAX_PAYABLE': 'Sales / VAT Tax Payable',
  '4000_REVENUE': 'Operating Revenue',
  '5000_COGS': 'Cost of Goods & Delivery',
}

export interface JournalLine {
  readonly lineId: string
  readonly accountCode: LedgerAccountCode
  readonly accountName: string
  readonly debitMinor: bigint
  readonly creditMinor: bigint
  readonly memo: string
}

export interface JournalEntry {
  readonly entryId: string
  readonly referenceId: string
  readonly postedAtMs: number
  readonly description: string
  readonly lines: readonly JournalLine[]
  readonly totalDebitMinor: bigint
  readonly totalCreditMinor: bigint
  readonly balanced: boolean
}

export interface LedgerSummary {
  readonly entryCount: number
  readonly lineCount: number
  readonly totalDebitsMinor: bigint
  readonly totalCreditsMinor: bigint
  readonly isBalanced: boolean
  readonly trialBalanceMinor: Readonly<Record<LedgerAccountCode, bigint>>
}

export type SandboxStaffRole = 'owner' | 'manager' | 'operator' | 'finance' | 'support'

export interface SandboxStaffMember {
  readonly id: string
  readonly name: string
  readonly role: SandboxStaffRole
  readonly permissions: readonly string[]
  readonly syntheticHandle: string
}

export interface SandboxSeedOptions {
  readonly nowMs?: number
  readonly ttlSeconds?: number
  readonly seedSalt?: string
  readonly productCount?: number
  readonly customerCount?: number
  readonly orderCount?: number
}

export interface SandboxMetrics {
  readonly productCount: number
  readonly customerCount: number
  readonly orderCount: number
  readonly paidRevenueMinor: bigint
  readonly pendingReceivableMinor: bigint
  readonly taxPayableMinor: bigint
  readonly grossMarginBps: number
}

export interface SandboxDataset {
  readonly schemaVersion: typeof SANDBOX_SCHEMA_VERSION
  readonly seed: number
  readonly brand: BrandProfile
  readonly policy: SandboxSafetyPolicy
  readonly session: SandboxExpiryToken
  readonly products: readonly SandboxProduct[]
  readonly customers: readonly SandboxCustomer[]
  readonly orders: readonly SandboxOrder[]
  readonly journalEntries: readonly JournalEntry[]
  readonly ledgerSummary: LedgerSummary
  readonly staff: readonly SandboxStaffMember[]
  readonly metrics: SandboxMetrics
}

export type SaasToolCategory =
  | 'pos_erp'
  | 'crm'
  | 'invoicing'
  | 'helpdesk'
  | 'project_management'
  | 'ecommerce_plugins'
  | 'other'

export type SaasToolPricingModel = 'per_seat' | 'flat_monthly' | 'hybrid'

export interface SaasStackItem {
  readonly id: string
  readonly name: string
  readonly category: SaasToolCategory
  readonly pricingModel: SaasToolPricingModel
  readonly baseMonthlyMinor: bigint
  readonly perSeatMonthlyMinor: bigint
  readonly activeSeats?: number
  readonly revenueShareBps?: number
}

export type AiTokenBudgetMode = 'byok' | 'prepaid_wallet'

export interface AiTokenBudgetInput {
  readonly mode: AiTokenBudgetMode
  readonly monthlyCapMinor: bigint
  readonly estimatedMonthlyInputTokens?: bigint
  readonly estimatedMonthlyOutputTokens?: bigint
  readonly inputRatePerMillionTokensMinor?: bigint
  readonly outputRatePerMillionTokensMinor?: bigint
}

export interface OwnedDeploymentCostInput {
  readonly oneTimeSetupMinor: bigint
  readonly monthlyHostingMinor: bigint
  readonly monthlySupportRetainerMinor?: bigint
  readonly perSeatLicenseMinor?: bigint
}

export interface RoiCalculatorInput {
  readonly currency: SandboxCurrency
  readonly seatCount: number
  readonly monthlyGmvMinor?: bigint
  readonly horizonMonths?: number
  readonly daysPerMonth?: number
  readonly saasStack: readonly SaasStackItem[]
  readonly ownedDeployment: OwnedDeploymentCostInput
  readonly aiTokenBudget: AiTokenBudgetInput
}

export interface SaasItemCostBreakdown {
  readonly id: string
  readonly name: string
  readonly category: SaasToolCategory
  readonly pricingModel: SaasToolPricingModel
  readonly effectiveSeats: number
  readonly baseMonthlyMinor: bigint
  readonly seatMonthlyMinor: bigint
  readonly revenueFeeMonthlyMinor: bigint
  readonly totalMonthlyMinor: bigint
}

export interface RoiAssumption {
  readonly key: string
  readonly label: string
  readonly value: string
  readonly source: 'caller_input' | 'explicit_default' | 'derived_formula'
}

export interface RoiConservationCheck {
  readonly saasItemsSumMatchesMonthlyTotal: boolean
  readonly ownedRecurringSumMatchesComponents: boolean
  readonly horizonDeltaMatchesExactDifference: boolean
  readonly perSeatDeltaMatchesExactDifference: boolean
}

export type BreakEvenStatus = 'immediate' | 'achievable' | 'never_at_current_inputs'

export interface RoiCalculatorResult {
  readonly currency: SandboxCurrency
  readonly seatCount: number
  readonly horizonMonths: number
  readonly daysPerMonth: number
  readonly saasBreakdown: readonly SaasItemCostBreakdown[]
  readonly saasMonthlyTotalMinor: bigint
  readonly saasHorizonTotalMinor: bigint
  readonly saasPerSeatMarginalMonthlyMinor: bigint
  readonly aiTokenMode: AiTokenBudgetMode
  readonly aiMonthlyCapMinor: bigint
  readonly aiEstimatedUsageMonthlyMinor: bigint | null
  readonly aiEffectiveMonthlyMinor: bigint
  readonly ownedOneTimeSetupMinor: bigint
  readonly ownedMonthlyInfraMinor: bigint
  readonly ownedMonthlySeatTaxMinor: bigint
  readonly ownedMonthlyRecurringMinor: bigint
  readonly ownedHorizonTotalMinor: bigint
  readonly ownedPerSeatMarginalMonthlyMinor: bigint
  readonly monthlyDeltaMinor: bigint
  readonly horizonDeltaMinor: bigint
  readonly savingsPctBps: number
  readonly breakEvenMonths: number | null
  readonly breakEvenDays: number | null
  readonly breakEvenStatus: BreakEvenStatus
  readonly conservationCheck: RoiConservationCheck
  readonly assumptions: readonly RoiAssumption[]
}

export interface DemoSandboxPackageInput {
  readonly url: string
  readonly intake?: BrandIntakeOptions
  readonly seed?: SandboxSeedOptions
  readonly roi?: Omit<RoiCalculatorInput, 'currency'> & { readonly currency?: SandboxCurrency }
}

export type DemoSandboxPackageResult =
  | {
      readonly ok: true
      readonly url: ValidatedUrl
      readonly brand: BrandProfile
      readonly sandbox: SandboxDataset
      readonly roi: RoiCalculatorResult | null
    }
  | {
      readonly ok: false
      readonly url: RefusedUrl
    }

export function isValidCurrency(value: string): value is SandboxCurrency {
  return value === 'VND' || value === 'USD' || value === 'GBP' || value === 'EUR'
}

export function isValidIndustry(value: string): value is BusinessIndustry {
  return (
    value === 'retail_shop' ||
    value === 'agency' ||
    value === 'clinic' ||
    value === 'hospitality' ||
    value === 'services'
  )
}
