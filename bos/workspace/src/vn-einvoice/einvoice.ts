// Pure Circular 32/2025/TT-BTC & Decree 70/2025/NĐ-CP e-invoice payload builder
// (with backward-compatible Circular 78/2021 parsing), exact integer VND VAT calculator,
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
  type EinvoiceRegulationMeta,
  type EinvoiceSchemaVersion,
  type EinvoiceSeller,
  type EinvoiceSeriesTypeCode,
  type EinvoiceSignature,
  type EinvoiceState,
  type EinvoiceStatus,
  type EinvoiceVatBreakdown,
  type EinvoiceWrittenAgreement,
  type ParsedInvoiceSeries,
  type TvanCancelResponse,
  type TvanIssueResponse,
  type TvanStatusResponse,
  type TvanTransport,
  type VnVatRate,
} from './model.ts'
import { assertValidVietnamMst } from './tax-registry.ts'

const SERIES_PATTERN_C32 = /^([CK])(\d{2})([TDLMNBGHX])([A-Z0-9]{2})$/
const SERIES_PATTERN_LEGACY = /^([CK])(\d{2})([A-Z])([A-Z0-9]{2})$/
const ALLOWED_FORM_CODES_C32 = new Set<EinvoiceFormCode>(['1', '2', '3', '4', '5', '6', '7'])
const ALLOWED_FORM_CODES_C78 = new Set<EinvoiceFormCode>(['1', '2', '3', '4', '5', '6'])
const ALLOWED_PAYMENT_METHODS = new Set<EinvoicePaymentMethod>(['TM', 'CK', 'TM/CK'])
const ALLOWED_VAT_SET = new Set<VnVatRate>(ALLOWED_VN_VAT_RATES)
const ALLOWED_STATUSES = new Set<EinvoiceStatus>([
  'draft',
  'signed',
  'submitted_tvan',
  'tax_authority_accepted',
  'rejected',
  'cancelled',
  'replaced',
  'adjusted',
])

/** Effective date of Circular 78/2021/TT-BTC & Decree 123/2020/NĐ-CP mandatory e-invoicing. */
export const CIRCULAR_78_FROM = Date.parse('2022-07-01T00:00:00+07:00')
/** Effective date of Circular 32/2025/TT-BTC & Decree 70/2025/NĐ-CP (replaces Circular 78 and abolishes silent cancel). */
export const CIRCULAR_32_FROM = Date.parse('2025-06-01T00:00:00+07:00')
/** Date from which Decree 70/2025/NĐ-CP banned unilateral/silent cancellation of issued e-invoices. */
export const DECREE_70_CANCEL_BAN_FROM = CIRCULAR_32_FROM

export const CIRCULAR_78_REGULATION: EinvoiceRegulationMeta = {
  circular: 'Circular 78/2021/TT-BTC',
  decree: 'Decree 123/2020/NĐ-CP',
  schemaVersion: 'CIRCULAR_78_2021',
  xmlVersion: '2.0.1',
  effectiveFrom: '2022-07-01',
  effectiveUntil: '2025-05-31',
}

export const CIRCULAR_32_REGULATION: EinvoiceRegulationMeta = {
  circular: 'Circular 32/2025/TT-BTC',
  decree: 'Decree 70/2025/NĐ-CP',
  schemaVersion: 'CIRCULAR_32_2025',
  xmlVersion: '2.1.0',
  effectiveFrom: '2025-06-01',
}

/** Returns the active Vietnam e-invoice regulation metadata for an issuance timestamp, or `undefined` before 2022-07-01. */
export function einvoiceRegulationFor(issuedAtMs: number): EinvoiceRegulationMeta | undefined {
  if (typeof issuedAtMs !== 'number' || !Number.isSafeInteger(issuedAtMs) || issuedAtMs < CIRCULAR_78_FROM) {
    return undefined
  }
  return issuedAtMs >= CIRCULAR_32_FROM ? CIRCULAR_32_REGULATION : CIRCULAR_78_REGULATION
}

/** Returns true when an issuance timestamp falls within supported Vietnam e-invoice regulations (C78 legacy or C32/Decree 70). */
export const einvoiceFormatInForce = (issuedAtMs: number): boolean => einvoiceRegulationFor(issuedAtMs) !== undefined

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

/** Validates and parses a Circular 32/2025 invoice series (`C26TAA`, `C26MAA`, `1C26MAA`, `7K26XAA`). */
export function parseInvoiceSeries(raw: string, explicitFormCode?: EinvoiceFormCode): ParsedInvoiceSeries {
  if (typeof raw !== 'string') {
    throw new VnEinvoiceError('INVALID_INVOICE_SERIES', 'invoiceSeries must be a string.')
  }
  const cleaned = raw.trim().toUpperCase()
  let formCode: EinvoiceFormCode | undefined = explicitFormCode
  let series = cleaned
  if (/^[1-7][CK]\d{2}/.test(cleaned)) {
    const prefix = cleaned[0] as EinvoiceFormCode
    if (explicitFormCode && explicitFormCode !== prefix) {
      throw new VnEinvoiceError(
        'INVALID_INVOICE_SERIES',
        `invoiceFormCode ${explicitFormCode} conflicts with series prefix ${prefix}.`,
      )
    }
    formCode = prefix
    series = cleaned.slice(1)
  }
  const match = SERIES_PATTERN_C32.exec(series)
  if (!match) {
    throw new VnEinvoiceError(
      'INVALID_INVOICE_SERIES',
      `invoiceSeries must match Circular 32/2025 format ([CK]YY[TDLMNBGHX][A-Z0-9]{2}, e.g. C26TAA, C26MAA, K26XAA); got ${JSON.stringify(raw)}.`,
    )
  }
  const [, codeFlag, yearTwoDigit, typeRaw, sellerCode] = match
  const typeCode = typeRaw as EinvoiceSeriesTypeCode
  const resolvedForm: EinvoiceFormCode =
    formCode ?? (typeCode === 'X' ? '7' : typeCode === 'N' || typeCode === 'B' ? '6' : '1')
  if (!ALLOWED_FORM_CODES_C32.has(resolvedForm)) {
    throw new VnEinvoiceError('INVALID_INVOICE_SERIES', `Unsupported invoiceFormCode ${String(resolvedForm)}.`)
  }
  if (resolvedForm === '7' && typeCode !== 'X') {
    throw new VnEinvoiceError('INVALID_INVOICE_SERIES', 'E-commerce form code 7 requires series type X.')
  }
  if (typeCode === 'X' && resolvedForm !== '7') {
    throw new VnEinvoiceError('INVALID_INVOICE_SERIES', 'Series type X requires e-commerce form code 7.')
  }
  if (resolvedForm === '6' && typeCode !== 'N' && typeCode !== 'B') {
    throw new VnEinvoiceError('INVALID_INVOICE_SERIES', 'Form code 6 requires series type N or B.')
  }
  if ((typeCode === 'N' || typeCode === 'B') && resolvedForm !== '6') {
    throw new VnEinvoiceError('INVALID_INVOICE_SERIES', `Series type ${typeCode} requires form code 6.`)
  }
  if (typeCode === 'M' && resolvedForm !== '1' && resolvedForm !== '2' && resolvedForm !== '5') {
    throw new VnEinvoiceError(
      'INVALID_INVOICE_SERIES',
      'POS cash-register M series is only valid for invoice form codes 1, 2, or 5.',
    )
  }
  if ((typeCode === 'G' || typeCode === 'H') && resolvedForm !== '5') {
    throw new VnEinvoiceError('INVALID_INVOICE_SERIES', `Series type ${typeCode} requires form code 5.`)
  }
  return {
    formCode: resolvedForm,
    series,
    fullSymbol: `${resolvedForm}${series}`,
    hasTaxAuthorityCode: codeFlag === 'C',
    yearTwoDigit: yearTwoDigit!,
    typeCode,
    sellerCode: sellerCode!,
    isCashRegisterPos: typeCode === 'M',
    isEcommerce: typeCode === 'X',
  }
}

/** Validates and normalizes an invoice series (e.g. `C26TAA`, `K26TAA`, `C26MAA`, `1C26MAA`). */
export function normalizeInvoiceSeries(raw: string): string {
  return parseInvoiceSeries(raw).series
}

/** Validates a 12-digit Vietnam Citizen Identity / Personal ID (`CCCD` / `<CCCDan>`). */
export function normalizeVietnamPersonalId(raw: string): string {
  if (typeof raw !== 'string' || !/^\d{12}$/.test(raw.trim())) {
    throw new VnEinvoiceError('INVALID_BUYER_ID', 'buyer.personalId (CCCD) must be exactly 12 ASCII digits.')
  }
  return raw.trim()
}

/** Validates a foreign buyer passport number (`<SHChieu>`). */
export function normalizeBuyerPassport(raw: string): string {
  if (typeof raw !== 'string' || !/^[A-Z0-9]{6,20}$/.test(raw.trim().toUpperCase())) {
    throw new VnEinvoiceError('INVALID_BUYER_ID', 'buyer.passportNumber must be 6 to 20 ASCII letters or digits.')
  }
  return raw.trim().toUpperCase()
}

/** Validates a 7-digit state budget unit code (`<MDVQHNSach>`). */
export function normalizeBudgetUnitCode(raw: string): string {
  if (typeof raw !== 'string' || !/^\d{7}$/.test(raw.trim())) {
    throw new VnEinvoiceError('INVALID_BUYER_ID', 'buyer.budgetUnitCode must be exactly 7 ASCII digits.')
  }
  return raw.trim()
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
  let personalId: string | undefined
  if (buyer.personalId !== undefined && buyer.personalId !== null && buyer.personalId.trim() !== '') {
    personalId = normalizeVietnamPersonalId(buyer.personalId)
  }
  let passportNumber: string | undefined
  if (buyer.passportNumber !== undefined && buyer.passportNumber !== null && buyer.passportNumber.trim() !== '') {
    passportNumber = normalizeBuyerPassport(buyer.passportNumber)
  }
  const nationality = buyer.nationality?.trim() ? buyer.nationality.trim() : undefined
  if (passportNumber && !nationality) {
    throw new VnEinvoiceError('INVALID_BUYER_ID', 'buyer.nationality is required when buyer.passportNumber is set.')
  }
  if (!passportNumber && nationality) {
    throw new VnEinvoiceError('INVALID_BUYER_ID', 'buyer.passportNumber is required when buyer.nationality is set.')
  }
  let budgetUnitCode: string | undefined
  if (buyer.budgetUnitCode !== undefined && buyer.budgetUnitCode !== null && buyer.budgetUnitCode.trim() !== '') {
    budgetUnitCode = normalizeBudgetUnitCode(buyer.budgetUnitCode)
  }
  const address = buyer.address?.trim() ? buyer.address.trim() : undefined
  return {
    mst: normalizedMst,
    ...(personalId !== undefined ? { personalId } : {}),
    ...(passportNumber !== undefined ? { passportNumber, nationality: nationality! } : {}),
    ...(budgetUnitCode !== undefined ? { budgetUnitCode } : {}),
    legalName,
    ...(address !== undefined ? { address } : {}),
  }
}

function validateWrittenAgreement(
  raw: EinvoiceWrittenAgreement | undefined,
  requireAgreement: boolean,
  isB2bBuyer: boolean,
): EinvoiceWrittenAgreement | undefined {
  if (!raw) {
    if (requireAgreement) {
      throw new VnEinvoiceError(
        'WRITTEN_AGREEMENT_REQUIRED',
        'Decree 70/2025/NĐ-CP requires a written agreement/record (documentNo, signedAtMs, reason) before adjusting or replacing an issued invoice.',
      )
    }
    return undefined
  }
  if (typeof raw !== 'object') {
    throw new VnEinvoiceError('WRITTEN_AGREEMENT_REQUIRED', 'writtenAgreement must be an object.')
  }
  const documentNo = typeof raw.documentNo === 'string' && raw.documentNo.trim() ? raw.documentNo.trim() : ''
  const reason = typeof raw.reason === 'string' && raw.reason.trim() ? raw.reason.trim() : ''
  if (!documentNo || !reason) {
    throw new VnEinvoiceError(
      'WRITTEN_AGREEMENT_REQUIRED',
      'writtenAgreement requires non-empty documentNo and reason under Decree 70/2025/NĐ-CP.',
    )
  }
  assertClockMs(raw.signedAtMs, 'writtenAgreement.signedAtMs')
  const noticeMethod = raw.noticeMethod ?? 'written_agreement'
  if (noticeMethod !== 'written_agreement' && noticeMethod !== 'direct_notice' && noticeMethod !== 'website_notice') {
    throw new VnEinvoiceError('INVALID_INPUT', 'writtenAgreement.noticeMethod is invalid.')
  }
  if (isB2bBuyer && noticeMethod !== 'written_agreement') {
    throw new VnEinvoiceError(
      'WRITTEN_AGREEMENT_REQUIRED',
      'Decree 70/2025/NĐ-CP requires a bilateral written agreement (written_agreement) for B2B buyers.',
    )
  }
  return {
    documentNo,
    signedAtMs: raw.signedAtMs,
    reason,
    ...(raw.buyerConfirmed !== undefined ? { buyerConfirmed: Boolean(raw.buyerConfirmed) } : {}),
    noticeMethod,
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

function buildPayloadWithSchema(
  input: BuildEinvoicePayloadInput,
  schemaVersion: EinvoiceSchemaVersion,
): EinvoicePayload {
  if (!input || typeof input !== 'object') {
    throw new VnEinvoiceError('INVALID_INPUT', 'Invoice payload input is required.')
  }
  assertClockMs(input.issuedAtMs, 'issuedAtMs')
  const orderId = assertNonEmptyString(input.orderId, 'orderId')
  const paymentMethod: EinvoicePaymentMethod = input.paymentMethod ?? 'TM/CK'
  if (!ALLOWED_PAYMENT_METHODS.has(paymentMethod)) {
    throw new VnEinvoiceError('INVALID_INPUT', `paymentMethod must be 'TM', 'CK', or 'TM/CK'.`)
  }
  if (schemaVersion === 'CIRCULAR_32_2025' && input.issuedAtMs < CIRCULAR_32_FROM) {
    throw new VnEinvoiceError(
      'INVALID_CLOCK',
      'Circular 32/2025/TT-BTC payloads require issuedAtMs on or after 2025-06-01T00:00:00+07:00.',
    )
  }

  let invoiceFormCode: EinvoiceFormCode
  let invoiceSeries: string
  let seriesTypeCode: EinvoiceSeriesTypeCode | undefined
  let isCashRegisterPos = false

  if (schemaVersion === 'CIRCULAR_32_2025') {
    const parsed = parseInvoiceSeries(input.invoiceSeries, input.invoiceFormCode)
    invoiceFormCode = parsed.formCode
    invoiceSeries = parsed.series
    seriesTypeCode = parsed.typeCode
    isCashRegisterPos = parsed.isCashRegisterPos
  } else {
    invoiceFormCode = input.invoiceFormCode ?? '1'
    if (!ALLOWED_FORM_CODES_C78.has(invoiceFormCode)) {
      throw new VnEinvoiceError('INVALID_INPUT', `Legacy Circular 78 invoiceFormCode must be '1'..'6'.`)
    }
    if (typeof input.invoiceSeries !== 'string') {
      throw new VnEinvoiceError('INVALID_INVOICE_SERIES', 'invoiceSeries must be a string.')
    }
    const trimmed = input.invoiceSeries.trim().toUpperCase()
    const legacyMatch = SERIES_PATTERN_LEGACY.exec(trimmed)
    if (!legacyMatch) {
      throw new VnEinvoiceError(
        'INVALID_INVOICE_SERIES',
        `invoiceSeries must match Circular 78 format (e.g. C25TAA or K25TAA); got ${JSON.stringify(input.invoiceSeries)}.`,
      )
    }
    invoiceSeries = trimmed
    isCashRegisterPos = legacyMatch[3] === 'M'
    if (SERIES_PATTERN_C32.test(trimmed)) {
      seriesTypeCode = legacyMatch[3] as EinvoiceSeriesTypeCode
    }
  }

  const cashRegisterCode = input.cashRegisterCode?.trim() ? input.cashRegisterCode.trim() : undefined
  if (cashRegisterCode && !isCashRegisterPos) {
    throw new VnEinvoiceError(
      'INVALID_INVOICE_SERIES',
      'cashRegisterCode requires a POS cash-register M series (e.g. C26MAA).',
    )
  }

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
  const idempotencyKey = `vn-einv:${invoiceSeries}:${invoiceNumber}:${orderId}`

  const replacesInvoiceId = input.replacesInvoiceId?.trim() ? input.replacesInvoiceId.trim() : undefined
  const adjustsInvoiceId = input.adjustsInvoiceId?.trim() ? input.adjustsInvoiceId.trim() : undefined
  if (replacesInvoiceId && adjustsInvoiceId) {
    throw new VnEinvoiceError('INVALID_INPUT', 'An invoice cannot simultaneously replace and adjust another invoice.')
  }

  const isCorrection = Boolean(replacesInvoiceId || adjustsInvoiceId)
  const isB2bBuyer = Boolean(buyer.mst || buyer.budgetUnitCode)
  const writtenAgreement = validateWrittenAgreement(
    input.writtenAgreement,
    schemaVersion === 'CIRCULAR_32_2025' && isCorrection,
    isB2bBuyer,
  )

  const regulation = schemaVersion === 'CIRCULAR_32_2025' ? CIRCULAR_32_REGULATION : CIRCULAR_78_REGULATION

  return {
    schemaVersion,
    xmlVersion: regulation.xmlVersion,
    regulation,
    idempotencyKey,
    orderId,
    invoiceFormCode,
    invoiceSeries,
    ...(seriesTypeCode !== undefined ? { seriesTypeCode } : {}),
    isCashRegisterPos,
    ...(cashRegisterCode !== undefined ? { cashRegisterCode } : {}),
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
    ...(writtenAgreement !== undefined ? { writtenAgreement } : {}),
  }
}

/**
 * Pure Circular 32/2025/TT-BTC & Decree 70/2025/NĐ-CP e-invoice payload builder (`PBan 2.1.0`).
 * Supports POS cash-register `M` series, e-commerce `X` / form `7`, buyer MST/CCCD/passport/budget unit code,
 * Decree 70 written agreement validation, and exact BigInt integer VND totals.
 */
export function buildCircular32Payload(input: BuildEinvoicePayloadInput): EinvoicePayload {
  return buildPayloadWithSchema(input, 'CIRCULAR_32_2025')
}

/**
 * Legacy Circular 78/2021/TT-BTC & Decree 123/2020/NĐ-CP e-invoice payload builder (`PBan 2.0.1`).
 * Retained for backward-compatible testing and historical pre-2025-06-01 record handling.
 */
export function buildCircular78Payload(input: BuildEinvoicePayloadInput): EinvoicePayload {
  return buildPayloadWithSchema(input, 'CIRCULAR_78_2021')
}

/**
 * Auto-selects the active Vietnam e-invoice payload format by `issuedAtMs` (or explicit `schemaVersion`):
 * Circular 32/2025 (`PBan 2.1.0`) on/after `2025-06-01`, legacy Circular 78 (`PBan 2.0.1`) before `2025-06-01`.
 */
export function buildEinvoicePayload(input: BuildEinvoicePayloadInput): EinvoicePayload {
  if (!input || typeof input !== 'object') {
    throw new VnEinvoiceError('INVALID_INPUT', 'Invoice payload input is required.')
  }
  assertClockMs(input.issuedAtMs, 'issuedAtMs')
  const schemaVersion: EinvoiceSchemaVersion =
    input.schemaVersion ?? (input.issuedAtMs >= CIRCULAR_32_FROM ? 'CIRCULAR_32_2025' : 'CIRCULAR_78_2021')
  return buildPayloadWithSchema(input, schemaVersion)
}

function parseBigIntVnd(value: unknown, label: string): bigint {
  if (typeof value === 'bigint') {
    if (value < 0n) throw new VnEinvoiceError('INVALID_MONEY', `${label} must be >= 0n.`)
    return value
  }
  if (value && typeof value === 'object' && '$vnd' in value && typeof (value as { $vnd: unknown }).$vnd === 'string') {
    const raw = (value as { $vnd: string }).$vnd
    if (!/^(0|[1-9]\d*)$/.test(raw)) throw new VnEinvoiceError('INVALID_MONEY', `${label} contains invalid VND digits.`)
    return BigInt(raw)
  }
  if (typeof value === 'string' && /^(0|[1-9]\d*)$/.test(value)) {
    return BigInt(value)
  }
  throw new VnEinvoiceError('INVALID_MONEY', `${label} must be a non-negative integer VND bigint.`)
}

/**
 * Backward-compatible parser/validator for serialized `EinvoicePayload` records
 * (supports both legacy `CIRCULAR_78_2021` and current `CIRCULAR_32_2025` payloads).
 */
export function parseEinvoicePayload(raw: unknown): EinvoicePayload {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new VnEinvoiceError('INVALID_INPUT', 'Serialized payload must be an object.')
  }
  const obj = raw as Record<string, unknown>
  const schemaVersion = obj.schemaVersion
  if (schemaVersion !== 'CIRCULAR_78_2021' && schemaVersion !== 'CIRCULAR_32_2025') {
    throw new VnEinvoiceError('INVALID_INPUT', `Unsupported e-invoice schemaVersion: ${String(schemaVersion)}.`)
  }
  if (obj.currency !== 'VND') {
    throw new VnEinvoiceError('INVALID_MONEY', `Unsupported e-invoice currency: ${String(obj.currency)}.`)
  }
  const rawLines = obj.lines
  if (!Array.isArray(rawLines) || rawLines.length === 0) {
    throw new VnEinvoiceError('EMPTY_LINES', 'Serialized e-invoice payload has no lines.')
  }
  const lines: EinvoiceLineInput[] = rawLines.map((item, idx) => {
    if (!item || typeof item !== 'object') {
      throw new VnEinvoiceError('INVALID_INPUT', `Serialized lines[${idx}] is invalid.`)
    }
    const line = item as Record<string, unknown>
    return {
      ...(typeof line.sku === 'string' && line.sku.trim() ? { sku: line.sku } : {}),
      itemName: String(line.itemName ?? ''),
      unit: String(line.unit ?? ''),
      quantity: parseBigIntVnd(line.quantity, `lines[${idx}].quantity`),
      unitPriceVnd: parseBigIntVnd(line.unitPriceVnd, `lines[${idx}].unitPriceVnd`),
      discountVnd: line.discountVnd === undefined ? 0n : parseBigIntVnd(line.discountVnd, `lines[${idx}].discountVnd`),
      vatRate: line.vatRate as VnVatRate,
      ...(line.vatAmountVnd !== undefined
        ? { vatAmountVnd: parseBigIntVnd(line.vatAmountVnd, `lines[${idx}].vatAmountVnd`) }
        : {}),
    }
  })

  const rebuilt = buildPayloadWithSchema(
    {
      schemaVersion,
      orderId: String(obj.orderId ?? ''),
      invoiceFormCode: obj.invoiceFormCode as EinvoiceFormCode | undefined,
      invoiceSeries: String(obj.invoiceSeries ?? ''),
      invoiceNumber: String(obj.invoiceNumber ?? ''),
      issuedAtMs: Number(obj.issuedAtMs),
      paymentMethod: obj.paymentMethod as EinvoicePaymentMethod | undefined,
      seller: obj.seller as EinvoiceSeller,
      buyer: obj.buyer as EinvoiceBuyer,
      lines,
      ...(typeof obj.cashRegisterCode === 'string' ? { cashRegisterCode: obj.cashRegisterCode } : {}),
      ...(typeof obj.replacesInvoiceId === 'string' ? { replacesInvoiceId: obj.replacesInvoiceId } : {}),
      ...(typeof obj.adjustsInvoiceId === 'string' ? { adjustsInvoiceId: obj.adjustsInvoiceId } : {}),
      ...(obj.adjustment && typeof obj.adjustment === 'object'
        ? { adjustment: obj.adjustment as EinvoicePayload['adjustment'] }
        : {}),
      ...(obj.writtenAgreement && typeof obj.writtenAgreement === 'object'
        ? { writtenAgreement: obj.writtenAgreement as EinvoiceWrittenAgreement }
        : {}),
    },
    schemaVersion,
  )

  // Fail closed if persisted totals do not match recomputed BigInt totals.
  const storedPreTax = parseBigIntVnd(obj.totalPreTaxVnd, 'totalPreTaxVnd')
  const storedVat = parseBigIntVnd(obj.totalVatVnd, 'totalVatVnd')
  const storedGrand = parseBigIntVnd(obj.grandTotalVnd, 'grandTotalVnd')
  if (
    storedPreTax !== rebuilt.totalPreTaxVnd ||
    storedVat !== rebuilt.totalVatVnd ||
    storedGrand !== rebuilt.grandTotalVnd
  ) {
    throw new VnEinvoiceError('INVALID_MONEY', 'Serialized e-invoice totals do not reconcile with line items.')
  }

  return rebuilt
}

/**
 * Backward-compatible parser/validator for serialized `EinvoiceRecord` entries
 * (handles both legacy Circular 78 rows stored before 2025-06-01 and Circular 32/2025 rows).
 */
export function parseEinvoiceRecord(raw: unknown): EinvoiceRecord {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new VnEinvoiceError('INVALID_INPUT', 'Serialized e-invoice record must be an object.')
  }
  const obj = raw as Record<string, unknown>
  const invoiceId = assertNonEmptyString(String(obj.invoiceId ?? ''), 'invoiceId')
  const status = obj.status as EinvoiceStatus
  if (!ALLOWED_STATUSES.has(status)) {
    throw new VnEinvoiceError('INVALID_INPUT', `Invalid e-invoice status: ${String(obj.status)}.`)
  }
  const payload = parseEinvoicePayload(obj.payload)
  assertClockMs(Number(obj.createdAtMs), 'createdAtMs')
  assertClockMs(Number(obj.updatedAtMs), 'updatedAtMs')
  const signature = obj.signature === null || obj.signature === undefined ? null : (obj.signature as EinvoiceSignature)
  if (signature !== null) {
    assertNonEmptyString(signature.signerCertSerial, 'signature.signerCertSerial')
    assertNonEmptyString(signature.signatureHash, 'signature.signatureHash')
    assertClockMs(signature.signedAtMs, 'signature.signedAtMs')
  }
  const history = Array.isArray(obj.history) ? (obj.history as EinvoiceAuditEntry[]) : []
  return {
    invoiceId,
    status,
    payload,
    signature,
    tvanSubmissionId: typeof obj.tvanSubmissionId === 'string' ? obj.tvanSubmissionId : null,
    taxAuthorityCode: typeof obj.taxAuthorityCode === 'string' ? obj.taxAuthorityCode : null,
    rejectionReason: typeof obj.rejectionReason === 'string' ? obj.rejectionReason : null,
    cancellationReason: typeof obj.cancellationReason === 'string' ? obj.cancellationReason : null,
    cancelledAtMs: typeof obj.cancelledAtMs === 'number' ? obj.cancelledAtMs : null,
    replacedByInvoiceId: typeof obj.replacedByInvoiceId === 'string' ? obj.replacedByInvoiceId : null,
    adjustedByInvoiceId: typeof obj.adjustedByInvoiceId === 'string' ? obj.adjustedByInvoiceId : null,
    createdAtMs: Number(obj.createdAtMs),
    updatedAtMs: Number(obj.updatedAtMs),
    history,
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

  const payload = buildEinvoicePayload(options.payloadInput)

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
 * Cancels an accepted legacy pre-2025-06-01 e-invoice (`tax_authority_accepted` -> `cancelled`).
 * Under Decree 70/2025/NĐ-CP (effective 2025-06-01), silent/unilateral cancellation of issued e-invoices
 * is prohibited (`CANCEL_PROHIBITED`): issue an adjustment or replacement with a written agreement instead.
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
  if (existing.payload.issuedAtMs >= DECREE_70_CANCEL_BAN_FROM || input.cancelledAtMs >= DECREE_70_CANCEL_BAN_FROM) {
    throw new VnEinvoiceError(
      'CANCEL_PROHIBITED',
      'Decree 70/2025/NĐ-CP prohibits silent cancellation of issued e-invoices from 2025-06-01; issue a replacement or adjustment with a written agreement instead.',
    )
  }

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
 * Creates a replacement draft linked to an issued e-invoice.
 * Under Decree 70/2025/NĐ-CP (`>= 2025-06-01`), replaces a `tax_authority_accepted` invoice directly
 * (transitioning original -> `replaced` without cancelling) and requires a `writtenAgreement`.
 * For legacy pre-2025-06-01 invoices, also accepts `cancelled` originals.
 */
export function createReplacementDraft(
  state: EinvoiceState,
  originalInvoiceId: string,
  options: CreateDraftOptions,
): { readonly state: EinvoiceState; readonly original: EinvoiceRecord; readonly replacement: EinvoiceRecord } {
  const original = getRecordOrThrow(state, originalInvoiceId)
  const decree70Applies =
    options.createdAtMs >= CIRCULAR_32_FROM ||
    options.payloadInput.issuedAtMs >= CIRCULAR_32_FROM ||
    original.payload.issuedAtMs >= CIRCULAR_32_FROM

  if (decree70Applies) {
    if (original.status !== 'tax_authority_accepted' && original.status !== 'cancelled') {
      throw new VnEinvoiceError(
        'INVALID_TRANSITION',
        `Replacement under Decree 70/2025 requires original invoice ${original.invoiceId} to be tax_authority_accepted (got ${original.status}).`,
      )
    }
  } else if (original.status !== 'cancelled') {
    throw new VnEinvoiceError(
      'INVALID_TRANSITION',
      `Legacy Circular 78 replacement requires original invoice ${original.invoiceId} to be cancelled (got ${original.status}).`,
    )
  }

  if (original.replacedByInvoiceId !== null) {
    throw new VnEinvoiceError(
      'DOUBLE_ISSUANCE',
      `Invoice ${original.invoiceId} is already replaced by ${original.replacedByInvoiceId}.`,
    )
  }

  const isB2bBuyer = Boolean(
    original.payload.buyer.mst ||
      original.payload.buyer.budgetUnitCode ||
      options.payloadInput.buyer.mst ||
      options.payloadInput.buyer.budgetUnitCode,
  )
  const agreement = validateWrittenAgreement(options.payloadInput.writtenAgreement, decree70Applies, isB2bBuyer)

  // Release active order lock when replacing directly from tax_authority_accepted (Decree 70).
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
      replacesInvoiceId: original.invoiceId,
      ...(agreement ? { writtenAgreement: agreement } : {}),
    },
  })

  const nextOriginalStatus: EinvoiceStatus = original.status === 'cancelled' ? 'cancelled' : 'replaced'
  const updatedOriginal: EinvoiceRecord = {
    ...original,
    status: nextOriginalStatus,
    replacedByInvoiceId: draftRes.record.invoiceId,
    updatedAtMs: options.createdAtMs,
    history: appendAudit(
      original,
      nextOriginalStatus,
      options.createdAtMs,
      `Replaced by draft ${draftRes.record.invoiceId}${agreement ? ` (agreement ${agreement.documentNo})` : ''}`,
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
 * Under Decree 70/2025/NĐ-CP (`>= 2025-06-01`), requires a `writtenAgreement` record.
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

  const decree70Applies =
    options.createdAtMs >= CIRCULAR_32_FROM ||
    options.payloadInput.issuedAtMs >= CIRCULAR_32_FROM ||
    original.payload.issuedAtMs >= CIRCULAR_32_FROM
  const isB2bBuyer = Boolean(
    original.payload.buyer.mst ||
      original.payload.buyer.budgetUnitCode ||
      options.payloadInput.buyer.mst ||
      options.payloadInput.buyer.budgetUnitCode,
  )
  const agreement = validateWrittenAgreement(options.payloadInput.writtenAgreement, decree70Applies, isB2bBuyer)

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
      ...(agreement ? { writtenAgreement: agreement } : {}),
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
      `Adjusted by draft ${draftRes.record.invoiceId}${agreement ? ` (agreement ${agreement.documentNo})` : ''}`,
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

/**
 * Cancels an accepted legacy pre-2025-06-01 e-invoice via `TvanTransport`.
 * Refuses before calling transport (`CANCEL_PROHIBITED`) for invoices issued on/after 2025-06-01 (Decree 70/2025).
 */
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
  if (existing.payload.issuedAtMs >= DECREE_70_CANCEL_BAN_FROM) {
    throw new VnEinvoiceError(
      'CANCEL_PROHIBITED',
      'Decree 70/2025/NĐ-CP prohibits silent cancellation of issued e-invoices from 2025-06-01; issue a replacement or adjustment with a written agreement instead.',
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
