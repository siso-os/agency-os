// Pure domain types and error definitions for Vietnam MST tax-code verification
// and Circular 32/2025/TT-BTC + Decree 70/2025/NĐ-CP T-VAN e-invoice issuance
// (with backward-compatible parsing for legacy Circular 78/2021 records).

export type VnEinvoiceErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_CLOCK'
  | 'INVALID_MST_FORMAT'
  | 'INVALID_MST_CHECK_DIGIT'
  | 'INVALID_MST_BRANCH'
  | 'INVALID_BUYER_ID'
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
  | 'CANCEL_PROHIBITED'
  | 'WRITTEN_AGREEMENT_REQUIRED'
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

export type EinvoiceSchemaVersion = 'CIRCULAR_32_2025' | 'CIRCULAR_78_2021'

export type EinvoiceXmlVersion = '2.1.0' | '2.0.1'

export interface EinvoiceRegulationMeta {
  readonly circular: string
  readonly decree: string
  readonly schemaVersion: EinvoiceSchemaVersion
  readonly xmlVersion: EinvoiceXmlVersion
  readonly effectiveFrom: string
  readonly effectiveUntil?: string
}

/** Circular 32/2025/TT-BTC invoice form codes (`KHMSHDon` 1..7, with 7 = e-commerce). */
export type EinvoiceFormCode = '1' | '2' | '3' | '4' | '5' | '6' | '7'

/** Circular 32/2025/TT-BTC series type code (4th character of `KHHDon`, including `M` for POS cash register and `X` for e-commerce). */
export type EinvoiceSeriesTypeCode = 'T' | 'D' | 'L' | 'M' | 'N' | 'B' | 'G' | 'H' | 'X'

export interface ParsedInvoiceSeries {
  readonly formCode: EinvoiceFormCode
  readonly series: string
  readonly fullSymbol: string
  readonly hasTaxAuthorityCode: boolean
  readonly yearTwoDigit: string
  readonly typeCode: EinvoiceSeriesTypeCode
  readonly sellerCode: string
  readonly isCashRegisterPos: boolean
  readonly isEcommerce: boolean
}

export type EinvoicePaymentMethod = 'TM' | 'CK' | 'TM/CK'

export type EinvoiceStatus =
  | 'draft'
  | 'signed'
  | 'submitted_tvan'
  | 'tax_authority_accepted'
  | 'rejected'
  | 'cancelled'
  | 'replaced'
  | 'adjusted'

export interface EinvoiceSeller {
  readonly mst: string
  readonly legalName: string
  readonly address: string
}

export interface EinvoiceBuyer {
  /** Optional for retail B2C buyers; validated strictly when present. */
  readonly mst?: string | null
  /** 12-digit Citizen ID / Personal Identification Number (`CCCD` / `<CCCDan>`). */
  readonly personalId?: string | null
  /** Foreign buyer passport or travel document number (`<SHChieu>`). */
  readonly passportNumber?: string | null
  /** Foreign buyer nationality (`<QGia>`, required when `passportNumber` is supplied). */
  readonly nationality?: string | null
  /** 7-digit state budget unit code (`<MDVQHNSach>`). */
  readonly budgetUnitCode?: string | null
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

/** Decree 70/2025 Art. 19 written agreement / notification record required before adjusting or replacing an issued invoice. */
export interface EinvoiceWrittenAgreement {
  readonly documentNo: string
  readonly signedAtMs: number
  readonly reason: string
  readonly buyerConfirmed?: boolean
  readonly noticeMethod?: 'written_agreement' | 'direct_notice' | 'website_notice'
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
  /** Defaults to `CIRCULAR_32_2025` for `issuedAtMs >= 2025-06-01` and `CIRCULAR_78_2021` for legacy pre-June-2025 dates. */
  readonly schemaVersion?: EinvoiceSchemaVersion
  readonly invoiceFormCode?: EinvoiceFormCode
  /** Circular 32/2025 invoice series (e.g. `C26TAA`, `K26TAA`, `C26MAA` POS cash register, `K26XAA` e-commerce). */
  readonly invoiceSeries: string
  /** Positive integer invoice number (`1..99999999`), normalized to 8 digits. */
  readonly invoiceNumber: number | string
  readonly issuedAtMs: number
  readonly paymentMethod?: EinvoicePaymentMethod
  readonly seller: EinvoiceSeller
  readonly buyer: EinvoiceBuyer
  readonly lines: readonly EinvoiceLineInput[]
  readonly cashRegisterCode?: string
  readonly replacesInvoiceId?: string
  readonly adjustsInvoiceId?: string
  readonly adjustment?: EinvoiceAdjustment
  /** Written agreement / record required by Decree 70/2025 Art. 19 for adjustments and replacements on/after 2025-06-01. */
  readonly writtenAgreement?: EinvoiceWrittenAgreement
}

export interface EinvoicePayload {
  readonly schemaVersion: EinvoiceSchemaVersion
  readonly xmlVersion?: EinvoiceXmlVersion
  readonly regulation?: EinvoiceRegulationMeta
  readonly idempotencyKey: string
  readonly orderId: string
  readonly invoiceFormCode: EinvoiceFormCode
  readonly invoiceSeries: string
  readonly seriesTypeCode?: EinvoiceSeriesTypeCode
  readonly isCashRegisterPos?: boolean
  readonly cashRegisterCode?: string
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
  readonly writtenAgreement?: EinvoiceWrittenAgreement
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
