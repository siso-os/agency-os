// Pure domain types and error definitions for Vietnam MST tax-code verification
// and Circular 78 / Decree 123 T-VAN e-invoice issuance.

export type VnEinvoiceErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_CLOCK'
  | 'INVALID_MST_FORMAT'
  | 'INVALID_MST_CHECK_DIGIT'
  | 'INVALID_MST_BRANCH'
  | 'INVALID_CACHE_POLICY'
  | 'REGISTRY_TRANSPORT_ERROR'
  | 'INVALID_MONEY'
  | 'INVALID_QUANTITY'
  | 'INVALID_VAT_RATE'
  | 'EMPTY_LINES'
  | 'INVALID_INVOICE_SERIES'
  | 'INVALID_INVOICE_NUMBER'
  | 'INVALID_TRANSITION'
  | 'DOUBLE_ISSUANCE'
  | 'UNSIGNED_INVOICE'
  | 'ALREADY_CANCELLED'
  | 'INVOICE_NOT_FOUND'
  | 'TVAN_TRANSPORT_ERROR'

export class VnEinvoiceError extends Error {
  readonly code: VnEinvoiceErrorCode

  constructor(code: VnEinvoiceErrorCode, message: string) {
    super(message)
    this.name = 'VnEinvoiceError'
    this.code = code
  }
}

export interface ValidMstInfo {
  readonly valid: true
  readonly normalized: string
  readonly baseMst: string
  readonly branchCode: string | null
  readonly isBranch: boolean
  readonly checkDigit: number
}

export interface InvalidMstInfo {
  readonly valid: false
  readonly code: 'INVALID_MST_FORMAT' | 'INVALID_MST_CHECK_DIGIT' | 'INVALID_MST_BRANCH'
  readonly reason: string
}

export type MstValidationResult = ValidMstInfo | InvalidMstInfo

export type TaxRegistryStatus = 'active' | 'suspended' | 'closed' | 'not_found'

export interface RawTaxRegistryResponse {
  readonly status: string
  readonly legalName?: string | null
  readonly address?: string | null
  readonly taxOffice?: string | null
}

export interface TaxRegistryRecord {
  readonly mst: string
  readonly status: TaxRegistryStatus
  readonly legalName: string | null
  readonly address: string | null
  readonly taxOffice: string | null
  readonly fetchedAtMs: number
}

export interface TaxRegistryTransport {
  lookup(normalizedMst: string): Promise<RawTaxRegistryResponse | null>
}

export interface TaxRegistryCachePolicy {
  /** Freshness TTL in milliseconds (must be a positive integer). */
  readonly ttlMs: number
  /**
   * Maximum age past expiry (in milliseconds) for serving stale cached records
   * when the upstream transport fails. Defaults to `0` (fail closed on error).
   */
  readonly staleIfErrorMs?: number
  /** Whether to cache `not_found` responses within `ttlMs`. Defaults to `true`. */
  readonly cacheNotFound?: boolean
}

export interface TaxRegistryCacheEntry {
  readonly record: TaxRegistryRecord
  readonly expiresAtMs: number
}

export interface TaxRegistryLookupResult {
  readonly record: TaxRegistryRecord
  readonly source: 'live' | 'cache' | 'stale_cache'
  readonly cacheAgeMs: number
}

export type VnVatRate = 0 | 5 | 8 | 10 | 'KCT'

export const ALLOWED_VN_VAT_RATES: readonly VnVatRate[] = ['KCT', 0, 5, 8, 10] as const

export type EinvoiceFormCode = '1' | '2'

export type EinvoicePaymentMethod = 'TM' | 'CK' | 'TM/CK'

export type EinvoiceStatus =
  | 'draft'
  | 'signed'
  | 'submitted_tvan'
  | 'tax_authority_accepted'
  | 'rejected'
  | 'cancelled'
  | 'adjusted'

export interface EinvoiceSeller {
  readonly mst: string
  readonly legalName: string
  readonly address: string
}

export interface EinvoiceBuyer {
  /** Optional for retail B2C buyers; validated strictly when present. */
  readonly mst?: string | null
  readonly legalName: string
  readonly address?: string
}

export interface EinvoiceLineInput {
  readonly sku?: string
  readonly itemName: string
  readonly unit: string
  /** Positive integer quantity (> 0n). */
  readonly quantity: bigint
  /** Non-negative integer minor-unit VND price (>= 0n). */
  readonly unitPriceVnd: bigint
  /** Optional non-negative integer minor-unit VND line discount (<= gross). */
  readonly discountVnd?: bigint
  readonly vatRate: VnVatRate
  /** The tax the sale itself was rounded to. It may differ from the line's own rounding by 2 VND at most. */
  readonly vatAmountVnd?: bigint
}

/** Why an invoice follows another, and which filed correction of the order it answers. Amounts stay positive: `decrease` says they come off. */
export interface EinvoiceAdjustment {
  readonly direction: 'decrease' | 'information' | 'replacement'
  readonly correction: string
  readonly reason: string
}

export interface EinvoiceLineComputed {
  readonly lineNo: number
  readonly sku?: string
  readonly itemName: string
  readonly unit: string
  readonly quantity: bigint
  readonly unitPriceVnd: bigint
  readonly grossVnd: bigint
  readonly discountVnd: bigint
  readonly preTaxVnd: bigint
  readonly vatRate: VnVatRate
  readonly vatAmountVnd: bigint
  readonly lineTotalVnd: bigint
}

export interface EinvoiceVatBreakdown {
  readonly vatRate: VnVatRate
  readonly preTaxVnd: bigint
  readonly vatAmountVnd: bigint
  readonly totalVnd: bigint
}

export interface BuildEinvoicePayloadInput {
  readonly orderId: string
  readonly invoiceFormCode?: EinvoiceFormCode
  /** Circular 78 invoice series (e.g. `C26TAA`, `K26TAA`). */
  readonly invoiceSeries: string
  /** Positive integer invoice number (`1..99999999`), normalized to 8 digits. */
  readonly invoiceNumber: number | string
  readonly issuedAtMs: number
  readonly paymentMethod?: EinvoicePaymentMethod
  readonly seller: EinvoiceSeller
  readonly buyer: EinvoiceBuyer
  readonly lines: readonly EinvoiceLineInput[]
  readonly replacesInvoiceId?: string
  readonly adjustsInvoiceId?: string
  readonly adjustment?: EinvoiceAdjustment
}

export interface EinvoicePayload {
  readonly schemaVersion: 'CIRCULAR_78_2021'
  readonly idempotencyKey: string
  readonly orderId: string
  readonly invoiceFormCode: EinvoiceFormCode
  readonly invoiceSeries: string
  readonly invoiceNumber: string
  readonly currency: 'VND'
  readonly issuedAtMs: number
  readonly paymentMethod: EinvoicePaymentMethod
  readonly seller: EinvoiceSeller
  readonly buyer: EinvoiceBuyer
  readonly lines: readonly EinvoiceLineComputed[]
  readonly vatBreakdown: readonly EinvoiceVatBreakdown[]
  readonly totalPreTaxVnd: bigint
  readonly totalVatVnd: bigint
  readonly grandTotalVnd: bigint
  readonly replacesInvoiceId?: string
  readonly adjustsInvoiceId?: string
  readonly adjustment?: EinvoiceAdjustment
}

export interface EinvoiceSignature {
  readonly signerCertSerial: string
  readonly signatureHash: string
  readonly signedAtMs: number
}

export interface EinvoiceAuditEntry {
  readonly atMs: number
  readonly from: EinvoiceStatus | null
  readonly to: EinvoiceStatus
  readonly note: string
}

export interface EinvoiceRecord {
  readonly invoiceId: string
  readonly status: EinvoiceStatus
  readonly payload: EinvoicePayload
  readonly signature: EinvoiceSignature | null
  readonly tvanSubmissionId: string | null
  readonly taxAuthorityCode: string | null
  readonly rejectionReason: string | null
  readonly cancellationReason: string | null
  readonly cancelledAtMs: number | null
  readonly replacedByInvoiceId: string | null
  readonly adjustedByInvoiceId: string | null
  readonly createdAtMs: number
  readonly updatedAtMs: number
  readonly history: readonly EinvoiceAuditEntry[]
}

export interface EinvoiceState {
  readonly records: Readonly<Record<string, EinvoiceRecord>>
  /** Maps active `orderId` -> `invoiceId` to prevent double-issuance. */
  readonly activeOrderIndex: Readonly<Record<string, string>>
  /** Maps deterministic `idempotencyKey` -> `invoiceId`. */
  readonly idempotencyIndex: Readonly<Record<string, string>>
}

export interface TvanIssueResponse {
  readonly tvanSubmissionId: string
  readonly receivedAtMs: number
}

export interface TvanStatusResponse {
  readonly status: 'submitted_tvan' | 'tax_authority_accepted' | 'rejected'
  readonly taxAuthorityCode?: string
  readonly rejectionReason?: string
  readonly checkedAtMs: number
}

export interface TvanCancelResponse {
  readonly cancelled: true
  readonly cancelledAtMs: number
}

export interface TvanTransport {
  issue(payload: EinvoicePayload, signature: EinvoiceSignature): Promise<TvanIssueResponse>
  queryStatus(tvanSubmissionId: string): Promise<TvanStatusResponse>
  cancel(tvanSubmissionId: string, reason: string): Promise<TvanCancelResponse>
}
