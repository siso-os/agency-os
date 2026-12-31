// Pure Circular 78 / Decree 123 e-invoice payload builder, exact integer VND VAT calculator,
// fail-closed issuance state machine, and pluggable T-VAN transport coordinator.

import {
  ALLOWED_VN_VAT_RATES,
  VnEinvoiceError,
  type BuildEinvoicePayloadInput,
  type EinvoiceAuditEntry,
  type EinvoiceBuyer,
  type EinvoiceFormCode,
  type EinvoiceLineComputed,
  type EinvoiceLineInput,
  type EinvoicePayload,
  type EinvoicePaymentMethod,
  type EinvoiceRecord,
  type EinvoiceSeller,
  type EinvoiceSignature,
  type EinvoiceState,
  type EinvoiceStatus,
  type EinvoiceVatBreakdown,
  type TvanCancelResponse,
  type TvanIssueResponse,
  type TvanStatusResponse,
  type TvanTransport,
  type VnVatRate,
} from './model.ts'
import { assertValidVietnamMst } from './tax-registry.ts'

const SERIES_PATTERN = /^[CK]\d{2}[A-Z][A-Z0-9]{2}$/
const ALLOWED_FORM_CODES = new Set<EinvoiceFormCode>(['1', '2'])
const ALLOWED_PAYMENT_METHODS = new Set<EinvoicePaymentMethod>(['TM', 'CK', 'TM/CK'])
const ALLOWED_VAT_SET = new Set<VnVatRate>(ALLOWED_VN_VAT_RATES)

function assertClockMs(value: number, label: string): void {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new VnEinvoiceError('INVALID_CLOCK', `${label} must be a non-negative safe integer epoch ms.`)
  }
}

function assertNonEmptyString(value: string, label: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new VnEinvoiceError('INVALID_INPUT', `${label} must be a non-empty string.`)
  }
  return value.trim()
}

function assertNonNegativeBigInt(value: bigint, label: string): void {
  if (typeof value !== 'bigint' || value < 0n) {
    throw new VnEinvoiceError('INVALID_MONEY', `${label} must be a non-negative integer bigint.`)
  }
}

function assertPositiveQuantity(value: bigint, label: string): void {
  if (typeof value !== 'bigint' || value <= 0n) {
    throw new VnEinvoiceError('INVALID_QUANTITY', `${label} must be a positive integer bigint.`)
  }
}

/** Exact integer half-up division for non-negative VND minor units (zero floating point). */
export function divideHalfUpVnd(numerator: bigint, denominator: bigint): bigint {
  if (typeof numerator !== 'bigint' || typeof denominator !== 'bigint' || numerator < 0n || denominator <= 0n) {
    throw new VnEinvoiceError('INVALID_MONEY', 'numerator must be >= 0n and denominator must be > 0n.')
  }
  return (numerator + denominator / 2n) / denominator
}

/** When the payload built here was the law: Circular 32/2025 replaced Circular 78 on 1 June 2025, and Decree 70/2025 ended calling an issued invoice off that day. */
const CIRCULAR_78_FROM = Date.parse('2022-07-01T00:00:00+07:00'), CIRCULAR_78_UNTIL = Date.parse('2025-06-01T00:00:00+07:00')
export const einvoiceFormatInForce = (issuedAtMs: number): boolean => issuedAtMs >= CIRCULAR_78_FROM && issuedAtMs < CIRCULAR_78_UNTIL

/** Validates and normalizes a Circular 78 invoice series (e.g. `C26TAA` or `K26TAA`). */
export function normalizeInvoiceSeries(raw: string): string {
  if (typeof raw !== 'string') {
    throw new VnEinvoiceError('INVALID_INVOICE_SERIES', 'invoiceSeries must be a string.')
  }
  const normalized = raw.trim().toUpperCase()
  if (!SERIES_PATTERN.test(normalized)) {
    throw new VnEinvoiceError(
      'INVALID_INVOICE_SERIES',
      `invoiceSeries must match Circular 78 format (e.g. C26TAA or K26TAA); got ${JSON.stringify(raw)}.`,
    )
  }
  return normalized
}

/** Validates and pads an invoice sequence number (`1..99999999`) to 8 digits. */
export function normalizeInvoiceNumber(raw: number | string): string {
  let digits: string
  if (typeof raw === 'number') {
    if (!Number.isSafeInteger(raw) || raw < 1 || raw > 99_999_999) {
      throw new VnEinvoiceError('INVALID_INVOICE_NUMBER', 'invoiceNumber must be an integer between 1 and 99999999.')
    }
    digits = String(raw)
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (!/^\d{1,8}$/.test(trimmed)) {
      throw new VnEinvoiceError('INVALID_INVOICE_NUMBER', 'invoiceNumber must be 1 to 8 ASCII digits.')
    }
    const parsed = Number(trimmed)
    if (!Number.isSafeInteger(parsed) || parsed < 1) {
      throw new VnEinvoiceError('INVALID_INVOICE_NUMBER', 'invoiceNumber must be >= 1.')
    }
    digits = String(parsed)
  } else {
    throw new VnEinvoiceError('INVALID_INVOICE_NUMBER', 'invoiceNumber must be a number or digit string.')
  }
  return digits.padStart(8, '0')
}

/** Deterministic idempotency key per `(invoiceSeries, invoiceNumber, orderId)`. */
export function computeEinvoiceIdempotencyKey(
  invoiceSeries: string,
  invoiceNumber: number | string,
  orderId: string,
): string {
  const series = normalizeInvoiceSeries(invoiceSeries)
  const num = normalizeInvoiceNumber(invoiceNumber)
  const order = assertNonEmptyString(orderId, 'orderId')
  return `vn-einv:${series}:${num}:${order}`
}

function validateSeller(seller: EinvoiceSeller): EinvoiceSeller {
  if (!seller || typeof seller !== 'object') {
    throw new VnEinvoiceError('INVALID_INPUT', 'seller is required.')
  }
  const mst = assertValidVietnamMst(seller.mst).normalized
  const legalName = assertNonEmptyString(seller.legalName, 'seller.legalName')
  const address = assertNonEmptyString(seller.address, 'seller.address')
  return { mst, legalName, address }
}

function validateBuyer(buyer: EinvoiceBuyer): EinvoiceBuyer {
  if (!buyer || typeof buyer !== 'object') {
    throw new VnEinvoiceError('INVALID_INPUT', 'buyer is required.')
  }
  const legalName = assertNonEmptyString(buyer.legalName, 'buyer.legalName')
  let normalizedMst: string | null = null
  if (buyer.mst !== undefined && buyer.mst !== null && buyer.mst.trim() !== '') {
    normalizedMst = assertValidVietnamMst(buyer.mst).normalized
  }
  const address = buyer.address?.trim() ? buyer.address.trim() : undefined
  return {
    mst: normalizedMst,
    legalName,
    ...(address !== undefined ? { address } : {}),
  }
}

function computeLine(line: EinvoiceLineInput, index: number): EinvoiceLineComputed {
  if (!line || typeof line !== 'object') {
    throw new VnEinvoiceError('INVALID_INPUT', `lines[${index}] must be an object.`)
  }
  const itemName = assertNonEmptyString(line.itemName, `lines[${index}].itemName`)
  const unit = assertNonEmptyString(line.unit, `lines[${index}].unit`)
  assertPositiveQuantity(line.quantity, `lines[${index}].quantity`)
  assertNonNegativeBigInt(line.unitPriceVnd, `lines[${index}].unitPriceVnd`)
  const discountVnd = line.discountVnd ?? 0n
  assertNonNegativeBigInt(discountVnd, `lines[${index}].discountVnd`)

  if (!ALLOWED_VAT_SET.has(line.vatRate)) {
    throw new VnEinvoiceError(
      'INVALID_VAT_RATE',
      `lines[${index}].vatRate must be one of KCT, 0, 5, 8, 10; got ${String(line.vatRate)}.`,
    )
  }

  const grossVnd = line.quantity * line.unitPriceVnd
  if (discountVnd > grossVnd) {
    throw new VnEinvoiceError('INVALID_MONEY', `lines[${index}].discountVnd exceeds line gross amount.`)
  }
  const preTaxVnd = grossVnd - discountVnd
  const ownVat =
    line.vatRate === 'KCT' || line.vatRate === 0
      ? 0n
      : divideHalfUpVnd(preTaxVnd * BigInt(line.vatRate), 100n)
  const vatAmountVnd = line.vatAmountVnd ?? ownVat
  assertNonNegativeBigInt(vatAmountVnd, `lines[${index}].vatAmountVnd`)
  const apart = vatAmountVnd > ownVat ? vatAmountVnd - ownVat : ownVat - vatAmountVnd
  if (apart > (ownVat === 0n ? 0n : 2n)) {
    throw new VnEinvoiceError('INVALID_MONEY', `lines[${index}].vatAmountVnd is ${apart} VND away from its rate.`)
  }
  const lineTotalVnd = preTaxVnd + vatAmountVnd

  const sku = line.sku?.trim() ? line.sku.trim() : undefined
  return {
    lineNo: index + 1,
    ...(sku !== undefined ? { sku } : {}),
    itemName,
    unit,
    quantity: line.quantity,
    unitPriceVnd: line.unitPriceVnd,
    grossVnd,
    discountVnd,
    preTaxVnd,
    vatRate: line.vatRate,
    vatAmountVnd,
    lineTotalVnd,
  }
}

/**
 * Pure Circular 78 / Decree 123 e-invoice payload builder.
 * Validates seller/buyer MST, enforces integer minor-unit VND amounts, and computes exact VAT totals.
 */
export function buildCircular78Payload(input: BuildEinvoicePayloadInput): EinvoicePayload {
  if (!input || typeof input !== 'object') {
    throw new VnEinvoiceError('INVALID_INPUT', 'Invoice payload input is required.')
  }
  assertClockMs(input.issuedAtMs, 'issuedAtMs')
  const orderId = assertNonEmptyString(input.orderId, 'orderId')
  const invoiceFormCode: EinvoiceFormCode = input.invoiceFormCode ?? '1'
  if (!ALLOWED_FORM_CODES.has(invoiceFormCode)) {
    throw new VnEinvoiceError('INVALID_INPUT', `invoiceFormCode must be '1' or '2'.`)
  }
  const paymentMethod: EinvoicePaymentMethod = input.paymentMethod ?? 'TM/CK'
  if (!ALLOWED_PAYMENT_METHODS.has(paymentMethod)) {
    throw new VnEinvoiceError('INVALID_INPUT', `paymentMethod must be 'TM', 'CK', or 'TM/CK'.`)
  }
  const invoiceSeries = normalizeInvoiceSeries(input.invoiceSeries)
  const invoiceNumber = normalizeInvoiceNumber(input.invoiceNumber)
  const seller = validateSeller(input.seller)
  const buyer = validateBuyer(input.buyer)

  if (!Array.isArray(input.lines) || input.lines.length === 0) {
    throw new VnEinvoiceError('EMPTY_LINES', 'At least one invoice line is required.')
  }

  const lines = input.lines.map((line, index) => computeLine(line, index))
  const byRate = new Map<VnVatRate, { preTaxVnd: bigint; vatAmountVnd: bigint; totalVnd: bigint }>()
  let totalPreTaxVnd = 0n
  let totalVatVnd = 0n

  for (const line of lines) {
    totalPreTaxVnd += line.preTaxVnd
    totalVatVnd += line.vatAmountVnd
    const prev = byRate.get(line.vatRate) ?? { preTaxVnd: 0n, vatAmountVnd: 0n, totalVnd: 0n }
    byRate.set(line.vatRate, {
      preTaxVnd: prev.preTaxVnd + line.preTaxVnd,
      vatAmountVnd: prev.vatAmountVnd + line.vatAmountVnd,
      totalVnd: prev.totalVnd + line.lineTotalVnd,
    })
  }

  const vatBreakdown: EinvoiceVatBreakdown[] = []
  for (const rate of ALLOWED_VN_VAT_RATES) {
    const bucket = byRate.get(rate)
    if (bucket) {
      vatBreakdown.push({
        vatRate: rate,
        preTaxVnd: bucket.preTaxVnd,
        vatAmountVnd: bucket.vatAmountVnd,
        totalVnd: bucket.totalVnd,
      })
    }
  }

  const grandTotalVnd = totalPreTaxVnd + totalVatVnd
  const idempotencyKey = computeEinvoiceIdempotencyKey(invoiceSeries, invoiceNumber, orderId)

  const replacesInvoiceId = input.replacesInvoiceId?.trim() ? input.replacesInvoiceId.trim() : undefined
  const adjustsInvoiceId = input.adjustsInvoiceId?.trim() ? input.adjustsInvoiceId.trim() : undefined
  if (replacesInvoiceId && adjustsInvoiceId) {
    throw new VnEinvoiceError('INVALID_INPUT', 'An invoice cannot simultaneously replace and adjust another invoice.')
  }

  return {
    schemaVersion: 'CIRCULAR_78_2021',
    idempotencyKey,
    orderId,
    invoiceFormCode,
    invoiceSeries,
    invoiceNumber,
    currency: 'VND',
    issuedAtMs: input.issuedAtMs,
    paymentMethod,
    seller,
    buyer,
    lines,
    vatBreakdown,
    totalPreTaxVnd,
    totalVatVnd,
    grandTotalVnd,
    ...(replacesInvoiceId !== undefined ? { replacesInvoiceId } : {}),
    ...(adjustsInvoiceId !== undefined ? { adjustsInvoiceId } : {}),
    ...(input.adjustment ? { adjustment: { ...input.adjustment } } : {}),
  }
}

export function emptyEinvoiceState(): EinvoiceState {
  return {
    records: {},
    activeOrderIndex: {},
    idempotencyIndex: {},
  }
}

function getRecordOrThrow(state: EinvoiceState, invoiceId: string): EinvoiceRecord {
  const id = assertNonEmptyString(invoiceId, 'invoiceId')
  const record = state.records[id]
  if (!record) {
    throw new VnEinvoiceError('INVOICE_NOT_FOUND', `E-invoice ${id} does not exist.`)
  }
  return record
}

function appendAudit(
  record: EinvoiceRecord,
  to: EinvoiceStatus,
  atMs: number,
  note: string,
): readonly EinvoiceAuditEntry[] {
  return [...record.history, { atMs, from: record.status, to, note }]
}

export interface CreateDraftOptions {
  readonly invoiceId: string
  readonly createdAtMs: number
  readonly payloadInput: BuildEinvoicePayloadInput
}

/**
 * Creates a new `draft` e-invoice record.
 * Refuses duplicate `invoiceId`, duplicate `idempotencyKey`, and double-issuance for an order
 * that already has an active (`draft`, `signed`, `submitted_tvan`, or `tax_authority_accepted`) invoice.
 */
export function createEinvoiceDraft(
  state: EinvoiceState,
  options: CreateDraftOptions,
): { readonly state: EinvoiceState; readonly record: EinvoiceRecord } {
  const invoiceId = assertNonEmptyString(options.invoiceId, 'invoiceId')
  assertClockMs(options.createdAtMs, 'createdAtMs')

  if (state.records[invoiceId]) {
    throw new VnEinvoiceError('DOUBLE_ISSUANCE', `Invoice ID ${invoiceId} already exists.`)
  }

  const payload = buildCircular78Payload(options.payloadInput)

  if (state.idempotencyIndex[payload.idempotencyKey]) {
    throw new VnEinvoiceError(
      'DOUBLE_ISSUANCE',
      `Duplicate idempotency key ${payload.idempotencyKey} already bound to ${state.idempotencyIndex[payload.idempotencyKey]}.`,
    )
  }

  const activeForOrder = state.activeOrderIndex[payload.orderId]
  if (activeForOrder) {
    throw new VnEinvoiceError(
      'DOUBLE_ISSUANCE',
      `Order ${payload.orderId} already has active e-invoice ${activeForOrder}.`,
    )
  }

  const record: EinvoiceRecord = {
    invoiceId,
    status: 'draft',
    payload,
    signature: null,
    tvanSubmissionId: null,
    taxAuthorityCode: null,
    rejectionReason: null,
    cancellationReason: null,
    cancelledAtMs: null,
    replacedByInvoiceId: null,
    adjustedByInvoiceId: null,
    createdAtMs: options.createdAtMs,
    updatedAtMs: options.createdAtMs,
    history: [{ atMs: options.createdAtMs, from: null, to: 'draft', note: 'Draft created' }],
  }

  return {
    record,
    state: {
      records: { ...state.records, [invoiceId]: record },
      activeOrderIndex: { ...state.activeOrderIndex, [payload.orderId]: invoiceId },
      idempotencyIndex: { ...state.idempotencyIndex, [payload.idempotencyKey]: invoiceId },
    },
  }
}

/** Transitions an e-invoice from `draft` -> `signed` with a digital signature record. */
export function signEinvoice(
  state: EinvoiceState,
  invoiceId: string,
  signature: EinvoiceSignature,
): { readonly state: EinvoiceState; readonly record: EinvoiceRecord } {
  const existing = getRecordOrThrow(state, invoiceId)
  if (existing.status !== 'draft') {
    throw new VnEinvoiceError(
      'INVALID_TRANSITION',
      `Cannot sign e-invoice ${existing.invoiceId} in status ${existing.status}; expected draft.`,
    )
  }
  if (!signature || typeof signature !== 'object') {
    throw new VnEinvoiceError('INVALID_INPUT', 'signature is required.')
  }
  const signerCertSerial = assertNonEmptyString(signature.signerCertSerial, 'signature.signerCertSerial')
  const signatureHash = assertNonEmptyString(signature.signatureHash, 'signature.signatureHash')
  assertClockMs(signature.signedAtMs, 'signature.signedAtMs')

  const normalizedSig: EinvoiceSignature = {
    signerCertSerial,
    signatureHash,
    signedAtMs: signature.signedAtMs,
  }

  const record: EinvoiceRecord = {
    ...existing,
    status: 'signed',
    signature: normalizedSig,
    updatedAtMs: signature.signedAtMs,
    history: appendAudit(existing, 'signed', signature.signedAtMs, `Signed with cert ${signerCertSerial}`),
  }

  return {
    record,
    state: {
      ...state,
      records: { ...state.records, [existing.invoiceId]: record },
    },
  }
}

/** Transitions an e-invoice from `signed` -> `submitted_tvan`. Refuses unsigned or invalid-MST invoices. */
export function markEinvoiceSubmitted(
  state: EinvoiceState,
  invoiceId: string,
  submission: { readonly tvanSubmissionId: string; readonly submittedAtMs: number },
): { readonly state: EinvoiceState; readonly record: EinvoiceRecord } {
  const existing = getRecordOrThrow(state, invoiceId)
  if (existing.status === 'draft' || existing.signature === null) {
    throw new VnEinvoiceError(
      'UNSIGNED_INVOICE',
      `Cannot submit unsigned e-invoice ${existing.invoiceId} (status: ${existing.status}).`,
    )
  }
  if (existing.status !== 'signed') {
    throw new VnEinvoiceError(
      'INVALID_TRANSITION',
      `Cannot submit e-invoice ${existing.invoiceId} in status ${existing.status}; expected signed.`,
    )
  }
  // Defense-in-depth MST re-check before submission.
  assertValidVietnamMst(existing.payload.seller.mst)
  if (existing.payload.buyer.mst) {
    assertValidVietnamMst(existing.payload.buyer.mst)
  }

  const tvanSubmissionId = assertNonEmptyString(submission.tvanSubmissionId, 'tvanSubmissionId')
  assertClockMs(submission.submittedAtMs, 'submittedAtMs')

  const record: EinvoiceRecord = {
    ...existing,
    status: 'submitted_tvan',
    tvanSubmissionId,
    updatedAtMs: submission.submittedAtMs,
    history: appendAudit(
      existing,
      'submitted_tvan',
      submission.submittedAtMs,
      `Submitted to T-VAN (${tvanSubmissionId})`,
    ),
  }

  return {
    record,
    state: {
      ...state,
      records: { ...state.records, [existing.invoiceId]: record },
    },
  }
}

export type TaxAuthorityDecision =
  | { readonly decision: 'accepted'; readonly taxAuthorityCode: string; readonly decidedAtMs: number }
  | { readonly decision: 'rejected'; readonly rejectionReason: string; readonly decidedAtMs: number }

/** Transitions an e-invoice from `submitted_tvan` -> `tax_authority_accepted` | `rejected`. */
export function recordTaxAuthorityDecision(
  state: EinvoiceState,
  invoiceId: string,
  decision: TaxAuthorityDecision,
): { readonly state: EinvoiceState; readonly record: EinvoiceRecord } {
  const existing = getRecordOrThrow(state, invoiceId)
  if (existing.status !== 'submitted_tvan') {
    throw new VnEinvoiceError(
      'INVALID_TRANSITION',
      `Cannot record tax authority decision for ${existing.invoiceId} in status ${existing.status}; expected submitted_tvan.`,
    )
  }
  assertClockMs(decision.decidedAtMs, 'decidedAtMs')

  if (decision.decision === 'accepted') {
    const taxAuthorityCode = assertNonEmptyString(decision.taxAuthorityCode, 'taxAuthorityCode')
    const record: EinvoiceRecord = {
      ...existing,
      status: 'tax_authority_accepted',
      taxAuthorityCode,
      rejectionReason: null,
      updatedAtMs: decision.decidedAtMs,
      history: appendAudit(
        existing,
        'tax_authority_accepted',
        decision.decidedAtMs,
        `Accepted by tax authority (${taxAuthorityCode})`,
      ),
    }
    return {
      record,
      state: {
        ...state,
        records: { ...state.records, [existing.invoiceId]: record },
      },
    }
  }

  const rejectionReason = assertNonEmptyString(decision.rejectionReason, 'rejectionReason')
  const record: EinvoiceRecord = {
    ...existing,
    status: 'rejected',
    rejectionReason,
    updatedAtMs: decision.decidedAtMs,
    history: appendAudit(existing, 'rejected', decision.decidedAtMs, `Rejected: ${rejectionReason}`),
  }

  const nextOrderIndex = { ...state.activeOrderIndex }
  if (nextOrderIndex[existing.payload.orderId] === existing.invoiceId) {
    delete nextOrderIndex[existing.payload.orderId]
  }

  return {
    record,
    state: {
      ...state,
      records: { ...state.records, [existing.invoiceId]: record },
      activeOrderIndex: nextOrderIndex,
    },
  }
}

/**
 * Cancels an accepted e-invoice (`tax_authority_accepted` -> `cancelled`).
 * Refuses cancelling an already-cancelled invoice (`ALREADY_CANCELLED`) or any non-accepted invoice (`INVALID_TRANSITION`).
 */
export function cancelEinvoice(
  state: EinvoiceState,
  invoiceId: string,
  input: { readonly reason: string; readonly cancelledAtMs: number },
): { readonly state: EinvoiceState; readonly record: EinvoiceRecord } {
  const existing = getRecordOrThrow(state, invoiceId)
  if (existing.status === 'cancelled') {
    throw new VnEinvoiceError('ALREADY_CANCELLED', `E-invoice ${existing.invoiceId} is already cancelled.`)
  }
  if (existing.status !== 'tax_authority_accepted') {
    throw new VnEinvoiceError(
      'INVALID_TRANSITION',
      `Cannot cancel e-invoice ${existing.invoiceId} in status ${existing.status}; only tax_authority_accepted invoices can be cancelled.`,
    )
  }
  const reason = assertNonEmptyString(input.reason, 'reason')
  assertClockMs(input.cancelledAtMs, 'cancelledAtMs')

  const record: EinvoiceRecord = {
    ...existing,
    status: 'cancelled',
    cancellationReason: reason,
    cancelledAtMs: input.cancelledAtMs,
    updatedAtMs: input.cancelledAtMs,
    history: appendAudit(existing, 'cancelled', input.cancelledAtMs, `Cancelled: ${reason}`),
  }

  const nextOrderIndex = { ...state.activeOrderIndex }
  if (nextOrderIndex[existing.payload.orderId] === existing.invoiceId) {
    delete nextOrderIndex[existing.payload.orderId]
  }

  return {
    record,
    state: {
      ...state,
      records: { ...state.records, [existing.invoiceId]: record },
      activeOrderIndex: nextOrderIndex,
    },
  }
}

/**
 * Creates a replacement draft linked to a `cancelled` e-invoice.
 * Refuses if the original invoice is not `cancelled` or already has a replacement.
 */
export function createReplacementDraft(
  state: EinvoiceState,
  cancelledInvoiceId: string,
  options: CreateDraftOptions,
): { readonly state: EinvoiceState; readonly original: EinvoiceRecord; readonly replacement: EinvoiceRecord } {
  const original = getRecordOrThrow(state, cancelledInvoiceId)
  if (original.status !== 'cancelled') {
    throw new VnEinvoiceError(
      'INVALID_TRANSITION',
      `Replacement requires original invoice ${original.invoiceId} to be cancelled (got ${original.status}).`,
    )
  }
  if (original.replacedByInvoiceId !== null) {
    throw new VnEinvoiceError(
      'DOUBLE_ISSUANCE',
      `Cancelled invoice ${original.invoiceId} is already replaced by ${original.replacedByInvoiceId}.`,
    )
  }

  const draftRes = createEinvoiceDraft(state, {
    ...options,
    payloadInput: {
      ...options.payloadInput,
      replacesInvoiceId: original.invoiceId,
    },
  })

  const updatedOriginal: EinvoiceRecord = {
    ...original,
    replacedByInvoiceId: draftRes.record.invoiceId,
    updatedAtMs: options.createdAtMs,
    history: appendAudit(
      original,
      'cancelled',
      options.createdAtMs,
      `Linked replacement draft ${draftRes.record.invoiceId}`,
    ),
  }

  return {
    original: updatedOriginal,
    replacement: draftRes.record,
    state: {
      ...draftRes.state,
      records: {
        ...draftRes.state.records,
        [updatedOriginal.invoiceId]: updatedOriginal,
      },
    },
  }
}

/**
 * Marks a `tax_authority_accepted` e-invoice as `adjusted` and creates its linked adjustment draft.
 */
export function createAdjustmentDraft(
  state: EinvoiceState,
  originalInvoiceId: string,
  options: CreateDraftOptions,
): { readonly state: EinvoiceState; readonly original: EinvoiceRecord; readonly adjustment: EinvoiceRecord } {
  const original = getRecordOrThrow(state, originalInvoiceId)
  if (original.status !== 'tax_authority_accepted') {
    throw new VnEinvoiceError(
      'INVALID_TRANSITION',
      `Adjustment requires original invoice ${original.invoiceId} to be tax_authority_accepted (got ${original.status}).`,
    )
  }
  if (original.adjustedByInvoiceId !== null) {
    throw new VnEinvoiceError(
      'DOUBLE_ISSUANCE',
      `Invoice ${original.invoiceId} is already adjusted by ${original.adjustedByInvoiceId}.`,
    )
  }

  // Release the active order lock from the original so the linked adjustment draft can bind the order.
  const releasedOrderIndex = { ...state.activeOrderIndex }
  if (releasedOrderIndex[original.payload.orderId] === original.invoiceId) {
    delete releasedOrderIndex[original.payload.orderId]
  }
  const interimState: EinvoiceState = {
    ...state,
    activeOrderIndex: releasedOrderIndex,
  }

  const draftRes = createEinvoiceDraft(interimState, {
    ...options,
    payloadInput: {
      ...options.payloadInput,
      adjustsInvoiceId: original.invoiceId,
    },
  })

  const updatedOriginal: EinvoiceRecord = {
    ...original,
    status: 'adjusted',
    adjustedByInvoiceId: draftRes.record.invoiceId,
    updatedAtMs: options.createdAtMs,
    history: appendAudit(
      original,
      'adjusted',
      options.createdAtMs,
      `Adjusted by draft ${draftRes.record.invoiceId}`,
    ),
  }

  return {
    original: updatedOriginal,
    adjustment: draftRes.record,
    state: {
      ...draftRes.state,
      records: {
        ...draftRes.state.records,
        [updatedOriginal.invoiceId]: updatedOriginal,
      },
    },
  }
}

/** Submits a signed e-invoice through a pluggable `TvanTransport`. Refuses unsigned or invalid-MST before calling transport. */
export async function issueEinvoiceViaTvan(
  state: EinvoiceState,
  invoiceId: string,
  transport: TvanTransport,
): Promise<{ readonly state: EinvoiceState; readonly record: EinvoiceRecord; readonly response: TvanIssueResponse }> {
  const existing = getRecordOrThrow(state, invoiceId)
  if (existing.status === 'draft' || existing.signature === null) {
    throw new VnEinvoiceError(
      'UNSIGNED_INVOICE',
      `Refusing T-VAN issue for unsigned e-invoice ${existing.invoiceId}.`,
    )
  }
  if (existing.status !== 'signed') {
    throw new VnEinvoiceError(
      'INVALID_TRANSITION',
      `Cannot issue e-invoice ${existing.invoiceId} via T-VAN from status ${existing.status}.`,
    )
  }
  assertValidVietnamMst(existing.payload.seller.mst)
  if (existing.payload.buyer.mst) {
    assertValidVietnamMst(existing.payload.buyer.mst)
  }

  let response: TvanIssueResponse
  try {
    response = await transport.issue(existing.payload, existing.signature)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new VnEinvoiceError('TVAN_TRANSPORT_ERROR', `T-VAN issue failed for ${existing.invoiceId}: ${message}`)
  }

  const next = markEinvoiceSubmitted(state, existing.invoiceId, {
    tvanSubmissionId: response.tvanSubmissionId,
    submittedAtMs: response.receivedAtMs,
  })
  return { ...next, response }
}

/** Polls a submitted e-invoice status via `TvanTransport` and advances the state machine on acceptance or rejection. */
export async function syncEinvoiceStatusViaTvan(
  state: EinvoiceState,
  invoiceId: string,
  transport: TvanTransport,
): Promise<{ readonly state: EinvoiceState; readonly record: EinvoiceRecord; readonly response: TvanStatusResponse }> {
  const existing = getRecordOrThrow(state, invoiceId)
  if (existing.status !== 'submitted_tvan' || !existing.tvanSubmissionId) {
    throw new VnEinvoiceError(
      'INVALID_TRANSITION',
      `Cannot query T-VAN status for ${existing.invoiceId} in status ${existing.status}.`,
    )
  }

  let response: TvanStatusResponse
  try {
    response = await transport.queryStatus(existing.tvanSubmissionId)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new VnEinvoiceError('TVAN_TRANSPORT_ERROR', `T-VAN queryStatus failed for ${existing.invoiceId}: ${message}`)
  }

  if (response.status === 'submitted_tvan') {
    return { state, record: existing, response }
  }
  if (response.status === 'tax_authority_accepted') {
    const next = recordTaxAuthorityDecision(state, existing.invoiceId, {
      decision: 'accepted',
      taxAuthorityCode: response.taxAuthorityCode ?? '',
      decidedAtMs: response.checkedAtMs,
    })
    return { ...next, response }
  }
  const next = recordTaxAuthorityDecision(state, existing.invoiceId, {
    decision: 'rejected',
    rejectionReason: response.rejectionReason ?? 'Rejected by tax authority',
    decidedAtMs: response.checkedAtMs,
  })
  return { ...next, response }
}

/** Cancels an accepted e-invoice via `TvanTransport` and records the cancellation in state. */
export async function cancelEinvoiceViaTvan(
  state: EinvoiceState,
  invoiceId: string,
  reason: string,
  transport: TvanTransport,
): Promise<{ readonly state: EinvoiceState; readonly record: EinvoiceRecord; readonly response: TvanCancelResponse }> {
  const existing = getRecordOrThrow(state, invoiceId)
  if (existing.status === 'cancelled') {
    throw new VnEinvoiceError('ALREADY_CANCELLED', `E-invoice ${existing.invoiceId} is already cancelled.`)
  }
  if (existing.status !== 'tax_authority_accepted' || !existing.tvanSubmissionId) {
    throw new VnEinvoiceError(
      'INVALID_TRANSITION',
      `Cannot cancel e-invoice ${existing.invoiceId} via T-VAN in status ${existing.status}.`,
    )
  }
  const cleanReason = assertNonEmptyString(reason, 'reason')

  let response: TvanCancelResponse
  try {
    response = await transport.cancel(existing.tvanSubmissionId, cleanReason)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new VnEinvoiceError('TVAN_TRANSPORT_ERROR', `T-VAN cancel failed for ${existing.invoiceId}: ${message}`)
  }

  const next = cancelEinvoice(state, existing.invoiceId, {
    reason: cleanReason,
    cancelledAtMs: response.cancelledAtMs,
  })
  return { ...next, response }
}

export interface FakeTvanConfig {
  readonly clockMs: () => number
  readonly decide?: (payload: EinvoicePayload) => {
    readonly status: 'submitted_tvan' | 'tax_authority_accepted' | 'rejected'
    readonly taxAuthorityCode?: string
    readonly rejectionReason?: string
  }
}

/** Deterministic offline fake `TvanTransport` for unit proofs and local verification. */
export function createFakeTvanTransport(config: FakeTvanConfig): TvanTransport & {
  readonly submissions: Map<string, { readonly payload: EinvoicePayload; readonly signature: EinvoiceSignature; cancelled: boolean }>
} {
  let seq = 0
  const submissions = new Map<
    string,
    { readonly payload: EinvoicePayload; readonly signature: EinvoiceSignature; cancelled: boolean }
  >()

  return {
    submissions,
    async issue(payload, signature) {
      seq += 1
      const tvanSubmissionId = `TVAN-${String(seq).padStart(6, '0')}`
      submissions.set(tvanSubmissionId, { payload, signature, cancelled: false })
      return {
        tvanSubmissionId,
        receivedAtMs: config.clockMs(),
      }
    },
    async queryStatus(tvanSubmissionId) {
      const entry = submissions.get(tvanSubmissionId)
      if (!entry) {
        throw new Error(`Unknown T-VAN submission ${tvanSubmissionId}`)
      }
      const checkedAtMs = config.clockMs()
      if (config.decide) {
        const decision = config.decide(entry.payload)
        return { ...decision, checkedAtMs }
      }
      return {
        status: 'tax_authority_accepted',
        taxAuthorityCode: `CQT-${entry.payload.invoiceSeries}-${entry.payload.invoiceNumber}`,
        checkedAtMs,
      }
    },
    async cancel(tvanSubmissionId) {
      const entry = submissions.get(tvanSubmissionId)
      if (!entry) {
        throw new Error(`Unknown T-VAN submission ${tvanSubmissionId}`)
      }
      entry.cancelled = true
      return {
        cancelled: true,
        cancelledAtMs: config.clockMs(),
      }
    },
  }
}
