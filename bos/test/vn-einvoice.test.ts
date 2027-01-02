// Comprehensive unit and planted-fault tests for the pure vn-einvoice workspace unit
// (Vietnam MST validation, cacheable tax-registry lookup, Circular 78 integer VND totals,
// and fail-closed T-VAN e-invoice issuance state machine).

import { describe, expect, it } from 'vitest'
import {
  CIRCULAR_32_FROM,
  CIRCULAR_32_REGULATION,
  CIRCULAR_78_REGULATION,
  VnEinvoiceError,
  assertValidVietnamMst,
  buildCircular32Payload,
  buildCircular78Payload,
  buildEinvoicePayload,
  cancelEinvoice,
  cancelEinvoiceViaTvan,
  computeEinvoiceIdempotencyKey,
  computeVietnamMstCheckDigit,
  createAdjustmentDraft,
  createEinvoiceDraft,
  createFakeTvanTransport,
  createReplacementDraft,
  createTaxRegistryCoordinator,
  divideHalfUpVnd,
  einvoiceFormatInForce,
  einvoiceRegulationFor,
  emptyEinvoiceState,
  issueEinvoiceViaTvan,
  normalizeBudgetUnitCode,
  normalizeBuyerPassport,
  normalizeTaxRegistryStatus,
  normalizeVietnamPersonalId,
  parseEinvoicePayload,
  parseEinvoiceRecord,
  parseInvoiceSeries,
  recordTaxAuthorityDecision,
  signEinvoice,
  syncEinvoiceStatusViaTvan,
  validateVietnamMst,
  type BuildEinvoicePayloadInput,
  type EinvoiceRecord,
  type EinvoiceState,
  type EinvoiceWrittenAgreement,
  type RawTaxRegistryResponse,
  type TaxRegistryTransport,
} from '../workspace/src/vn-einvoice/index.ts'
import type { Order } from '../workspace/src/base/model.ts'
import { einvoiceLines, einvoiceStopVi } from '../workspace/src/vn-einvoice/desk.ts'
import type { VnEinvoiceErrorCode } from '../workspace/src/vn-einvoice/model.ts'

const T0 = 1_798_500_000_000

const SELLER = {
  mst: '0100100008',
  legalName: 'Cửa Hàng Mẫu Ánh Dương',
  address: '12 Đường Mẫu, Phường Trung Tâm, Hà Nội',
} as const

const BUYER_B2B = {
  mst: '0300000018',
  legalName: 'Công Ty Mẫu Bình Minh',
  address: '45 Đường Số 2, TP. Hồ Chí Minh',
} as const

function makePayloadInput(overrides?: Partial<BuildEinvoicePayloadInput>): BuildEinvoicePayloadInput {
  return {
    orderId: 'ord-2026-0001',
    invoiceSeries: 'C26TAA',
    invoiceNumber: 1,
    issuedAtMs: T0,
    paymentMethod: 'TM/CK',
    seller: SELLER,
    buyer: BUYER_B2B,
    lines: [
      {
        sku: 'SKU-01',
        itemName: 'Sản phẩm mẫu A',
        unit: 'Cái',
        quantity: 2n,
        unitPriceVnd: 125_000n,
        vatRate: 8,
      },
    ],
    ...overrides,
  }
}

function expectVnErrorCode(fn: () => unknown, expectedCode: string): void {
  try {
    fn()
  } catch (error) {
    expect(error).toBeInstanceOf(VnEinvoiceError)
    expect((error as VnEinvoiceError).code).toBe(expectedCode)
    return
  }
  throw new Error(`Expected VnEinvoiceError(${expectedCode}) but call succeeded.`)
}

async function expectVnErrorCodeAsync(fn: () => Promise<unknown>, expectedCode: string): Promise<void> {
  try {
    await fn()
  } catch (error) {
    expect(error).toBeInstanceOf(VnEinvoiceError)
    expect((error as VnEinvoiceError).code).toBe(expectedCode)
    return
  }
  throw new Error(`Expected VnEinvoiceError(${expectedCode}) but async call succeeded.`)
}

describe('vn-einvoice: Vietnam MST validator (ROW-084)', () => {
  it('validates official 10-digit enterprise MSTs and 10-3 branch MSTs', () => {
    const base = validateVietnamMst('0100100008')
    expect(base).toEqual({
      valid: true,
      normalized: '0100100008',
      baseMst: '0100100008',
      branchCode: null,
      isBranch: false,
      checkDigit: 8,
    })

    const second = assertValidVietnamMst(' 0300000018 ')
    expect(second.normalized).toBe('0300000018')
    expect(second.checkDigit).toBe(8)

    const third = assertValidVietnamMst('0100100015')
    expect(third.normalized).toBe('0100100015')
    expect(third.checkDigit).toBe(5)

    const branch = validateVietnamMst('0100100008-001')
    expect(branch).toEqual({
      valid: true,
      normalized: '0100100008-001',
      baseMst: '0100100008',
      branchCode: '001',
      isBranch: true,
      checkDigit: 8,
    })

    const branchMax = validateVietnamMst('0100100008-999')
    expect(branchMax.valid).toBe(true)
  })

  it('rejects wrong check digits, remainder-0-mod-11 prefixes, invalid branch codes, and malformed strings', () => {
    const badCheck = validateVietnamMst('0100100007')
    expect(badCheck.valid).toBe(false)
    if (!badCheck.valid) expect(badCheck.code).toBe('INVALID_MST_CHECK_DIGIT')

    // 000000012 -> 1*5 + 2*3 = 11 -> 11 % 11 === 0 -> no valid 10th digit exists.
    expect(computeVietnamMstCheckDigit('000000012')).toBeNull()
    for (let d = 0; d <= 9; d += 1) {
      const res = validateVietnamMst(`000000012${d}`)
      expect(res.valid).toBe(false)
      if (!res.valid) expect(res.code).toBe('INVALID_MST_CHECK_DIGIT')
    }

    const zeroBranch = validateVietnamMst('0100100008-000')
    expect(zeroBranch.valid).toBe(false)
    if (!zeroBranch.valid) expect(zeroBranch.code).toBe('INVALID_MST_BRANCH')

    for (const malformed of ['', '010010000', '0100100008001', '0100100008-01', '010010000A', '0100100008-1234']) {
      const res = validateVietnamMst(malformed)
      expect(res.valid).toBe(false)
      if (!res.valid) expect(res.code).toBe('INVALID_MST_FORMAT')
    }
  })

  it('planted fault: flipping any single digit of a valid MST check position turns validation red', () => {
    const validMst = '0100100008'
    expect(validateVietnamMst(validMst).valid).toBe(true)
    for (let idx = 0; idx < 10; idx += 1) {
      const mutatedDigit = String((Number(validMst[idx]) + 1) % 10)
      const tampered = validMst.slice(0, idx) + mutatedDigit + validMst.slice(idx + 1)
      const res = validateVietnamMst(tampered)
      expect(res.valid).toBe(false)
    }
  })
})

describe('vn-einvoice: cacheable tax-registry coordinator (ROW-084)', () => {
  it('refuses invalid MST fail-closed before ever hitting the transport', async () => {
    let transportCalls = 0
    const transport: TaxRegistryTransport = {
      async lookup() {
        transportCalls += 1
        return { status: 'active', legalName: 'Should Never Run' }
      },
    }
    const coord = createTaxRegistryCoordinator(transport, { ttlMs: 60_000 })

    await expectVnErrorCodeAsync(() => coord.lookup('0100100009', T0), 'INVALID_MST_CHECK_DIGIT')
    await expectVnErrorCodeAsync(() => coord.lookup('0100100008-000', T0), 'INVALID_MST_BRANCH')
    await expectVnErrorCodeAsync(() => coord.lookup('NOT-AN-MST', T0), 'INVALID_MST_FORMAT')
    expect(transportCalls).toBe(0)
    expect(coord.cacheSize()).toBe(0)
  })

  it('normalizes status codes, serves TTL cache hits, refreshes on expiry, and honors stale-cache fallback policy', async () => {
    expect(normalizeTaxRegistryStatus('00')).toBe('active')
    expect(normalizeTaxRegistryStatus('Đang hoạt động')).toBe('active')
    expect(normalizeTaxRegistryStatus('03')).toBe('suspended')
    expect(normalizeTaxRegistryStatus('tạm ngừng')).toBe('suspended')
    expect(normalizeTaxRegistryStatus('01')).toBe('closed')
    expect(normalizeTaxRegistryStatus('giải thể')).toBe('closed')
    expect(normalizeTaxRegistryStatus(null)).toBe('not_found')
    expectVnErrorCode(() => normalizeTaxRegistryStatus('mystery_code_99'), 'REGISTRY_TRANSPORT_ERROR')

    let calls = 0
    let mode: 'ok' | 'suspended' | 'not_found' | 'fail' = 'ok'
    const transport: TaxRegistryTransport = {
      async lookup(): Promise<RawTaxRegistryResponse | null> {
        calls += 1
        if (mode === 'fail') throw new Error('upstream registry timeout')
        if (mode === 'not_found') return null
        if (mode === 'suspended') {
          return { status: '03', legalName: 'Cửa Hàng Mẫu Ánh Dương', taxOffice: 'Chi cục Thuế Mẫu' }
        }
        return {
          status: '00',
          legalName: 'Cửa Hàng Mẫu Ánh Dương',
          address: '12 Đường Mẫu, Hà Nội',
          taxOffice: 'Chi cục Thuế Mẫu',
        }
      },
    }

    const coord = createTaxRegistryCoordinator(transport, {
      ttlMs: 10_000,
      staleIfErrorMs: 30_000,
    })

    // Cache miss -> live fetch
    const first = await coord.lookup(' 0100100008 ', T0)
    expect(first.source).toBe('live')
    expect(first.cacheAgeMs).toBe(0)
    expect(first.record.status).toBe('active')
    expect(first.record.mst).toBe('0100100008')
    expect(calls).toBe(1)

    // Within TTL -> cache hit (no transport call)
    const second = await coord.lookup('0100100008', T0 + 9_999)
    expect(second.source).toBe('cache')
    expect(second.cacheAgeMs).toBe(9_999)
    expect(calls).toBe(1)

    // At TTL boundary (T0 + 10_000) with transport failure -> stale_cache fallback within 30_000ms window
    mode = 'fail'
    const stale = await coord.lookup('0100100008', T0 + 25_000)
    expect(stale.source).toBe('stale_cache')
    expect(stale.record.status).toBe('active')
    expect(stale.cacheAgeMs).toBe(25_000)
    expect(calls).toBe(2)

    // Beyond staleIfErrorMs (T0 + 10_000 + 30_001 = T0 + 40_001) -> fail closed!
    await expectVnErrorCodeAsync(() => coord.lookup('0100100008', T0 + 40_001), 'REGISTRY_TRANSPORT_ERROR')
    expect(calls).toBe(3)

    // Transport recovers with suspended status -> updates cache
    mode = 'suspended'
    const refreshed = await coord.lookup('0100100008', T0 + 41_000)
    expect(refreshed.source).toBe('live')
    expect(refreshed.record.status).toBe('suspended')
    expect(calls).toBe(4)

    // Not found response on a branch MST
    mode = 'not_found'
    const missing = await coord.lookup('0100100008-001', T0 + 42_000)
    expect(missing.source).toBe('live')
    expect(missing.record.status).toBe('not_found')
    expect(missing.record.legalName).toBeNull()
  })

  it('fails closed on transport error when staleIfErrorMs is 0 (default)', async () => {
    let failNow = false
    const coord = createTaxRegistryCoordinator(
      {
        async lookup() {
          if (failNow) throw new Error('network down')
          return { status: 'active', legalName: 'Sample Retail Shop' }
        },
      },
      { ttlMs: 5_000 },
    )

    await coord.lookup('0100100008', T0)
    failNow = true
    await expectVnErrorCodeAsync(() => coord.lookup('0100100008', T0 + 5_000), 'REGISTRY_TRANSPORT_ERROR')
  })
})

describe('vn-einvoice: Circular 78 integer VND payload builder & state machine (ROW-083)', () => {
  it('computes exact integer VND totals and VAT breakdowns across KCT, 0%, 5%, 8%, and 10%', () => {
    expect(divideHalfUpVnd(625n, 100n)).toBe(6n)
    expect(divideHalfUpVnd(650n, 100n)).toBe(7n)
    expect(divideHalfUpVnd(675n, 100n)).toBe(7n)

    const payload = buildCircular78Payload(
      makePayloadInput({
        lines: [
          { itemName: 'VAT-exempt item', unit: 'Cái', quantity: 1n, unitPriceVnd: 100_000n, vatRate: 'KCT' },
          { itemName: 'Export 0% item', unit: 'Cái', quantity: 2n, unitPriceVnd: 50_000n, vatRate: 0 },
          // 1 * 135 = 135 -> 5% = 6.75 -> half-up = 7n
          { itemName: 'Essential 5% item', unit: 'Hộp', quantity: 1n, unitPriceVnd: 135n, vatRate: 5 },
          // 3 * 100_000 - 10_000 discount = 290_000 -> 8% = 23_200
          {
            itemName: 'Retail 8% item',
            unit: 'Cái',
            quantity: 3n,
            unitPriceVnd: 100_000n,
            discountVnd: 10_000n,
            vatRate: 8,
          },
          // 2 * 55_555 = 111_110 -> 10% = 11_111
          { itemName: 'Standard 10% item', unit: 'Bộ', quantity: 2n, unitPriceVnd: 55_555n, vatRate: 10 },
        ],
      }),
    )

    expect(payload.schemaVersion).toBe('CIRCULAR_78_2021')
    expect(payload.invoiceSeries).toBe('C26TAA')
    expect(payload.invoiceNumber).toBe('00000001')
    expect(payload.idempotencyKey).toBe(computeEinvoiceIdempotencyKey('C26TAA', 1, 'ord-2026-0001'))
    expect(payload.totalPreTaxVnd).toBe(100_000n + 100_000n + 135n + 290_000n + 111_110n)
    expect(payload.totalVatVnd).toBe(0n + 0n + 7n + 23_200n + 11_111n)
    expect(payload.grandTotalVnd).toBe(payload.totalPreTaxVnd + payload.totalVatVnd)

    // Breakdown reconciles exactly to invoice totals
    const sumPreTax = payload.vatBreakdown.reduce((acc, row) => acc + row.preTaxVnd, 0n)
    const sumVat = payload.vatBreakdown.reduce((acc, row) => acc + row.vatAmountVnd, 0n)
    expect(sumPreTax).toBe(payload.totalPreTaxVnd)
    expect(sumVat).toBe(payload.totalVatVnd)
    expect(payload.vatBreakdown.map((b) => b.vatRate)).toEqual(['KCT', 0, 5, 8, 10])
  })

  it('rejects invalid seller/buyer MST, invalid VAT rates, bad series/number, and non-bigint money', () => {
    expectVnErrorCode(
      () => buildCircular78Payload(makePayloadInput({ seller: { ...SELLER, mst: '0100100009' } })),
      'INVALID_MST_CHECK_DIGIT',
    )
    expectVnErrorCode(
      () => buildCircular78Payload(makePayloadInput({ buyer: { ...BUYER_B2B, mst: '0100100008-000' } })),
      'INVALID_MST_BRANCH',
    )
    // B2C buyer without MST is permitted
    const b2c = buildCircular78Payload(makePayloadInput({ buyer: { legalName: 'Khách lẻ mẫu' } }))
    expect(b2c.buyer.mst).toBeNull()

    expectVnErrorCode(
      () =>
        buildCircular78Payload(
          makePayloadInput({
            lines: [
              {
                itemName: 'Invalid VAT',
                unit: 'Cái',
                quantity: 1n,
                unitPriceVnd: 10_000n,
                vatRate: 12 as unknown as 10,
              },
            ],
          }),
        ),
      'INVALID_VAT_RATE',
    )
    expectVnErrorCode(
      () =>
        buildCircular78Payload(
          makePayloadInput({
            lines: [
              {
                itemName: 'Float Price Planted Fault',
                unit: 'Cái',
                quantity: 1n,
                unitPriceVnd: 10000.5 as unknown as bigint,
                vatRate: 10,
              },
            ],
          }),
        ),
      'INVALID_MONEY',
    )
    expectVnErrorCode(() => buildCircular78Payload(makePayloadInput({ invoiceSeries: 'BAD' })), 'INVALID_INVOICE_SERIES')
    expectVnErrorCode(() => buildCircular78Payload(makePayloadInput({ invoiceNumber: 0 })), 'INVALID_INVOICE_NUMBER')
    expectVnErrorCode(() => buildCircular78Payload(makePayloadInput({ lines: [] })), 'EMPTY_LINES')
  })

  it('enforces Circular 32/2025 & Decree 70/2025 lifecycle: bans silent cancel, requires written agreement, replaces directly', async () => {
    let clock = T0
    const tvan = createFakeTvanTransport({ clockMs: () => (clock += 1_000) })

    let state = emptyEinvoiceState()
    const draft1 = createEinvoiceDraft(state, {
      invoiceId: 'einv-001',
      createdAtMs: T0,
      payloadInput: makePayloadInput({ orderId: 'ord-100', invoiceNumber: 1 }),
    })
    state = draft1.state
    expect(draft1.record.status).toBe('draft')
    expect(draft1.record.payload.schemaVersion).toBe('CIRCULAR_32_2025')
    expect(draft1.record.payload.xmlVersion).toBe('2.1.0')
    expect(draft1.record.payload.regulation).toEqual(CIRCULAR_32_REGULATION)

    // Refuses double-issuance for the same order while draft is active
    expectVnErrorCode(
      () =>
        createEinvoiceDraft(state, {
          invoiceId: 'einv-001-dup',
          createdAtMs: T0 + 100,
          payloadInput: makePayloadInput({ orderId: 'ord-100', invoiceNumber: 2 }),
        }),
      'DOUBLE_ISSUANCE',
    )

    // Refuses issuing an unsigned draft (does NOT call transport)
    await expectVnErrorCodeAsync(() => issueEinvoiceViaTvan(state, 'einv-001', tvan), 'UNSIGNED_INVOICE')
    expect(tvan.submissions.size).toBe(0)

    // Sign -> Submit -> Accept
    state = signEinvoice(state, 'einv-001', {
      signerCertSerial: 'CERT-SAMPLE-2026',
      signatureHash: 'sig-hash-sample-001',
      signedAtMs: T0 + 500,
    }).state
    expect(state.records['einv-001']?.status).toBe('signed')

    const issued = await issueEinvoiceViaTvan(state, 'einv-001', tvan)
    state = issued.state
    expect(issued.record.status).toBe('submitted_tvan')
    expect(issued.record.tvanSubmissionId).toBe('TVAN-000001')

    const accepted = await syncEinvoiceStatusViaTvan(state, 'einv-001', tvan)
    state = accepted.state
    expect(accepted.record.status).toBe('tax_authority_accepted')
    expect(accepted.record.taxAuthorityCode).toBe('CQT-C26TAA-00000001')

    // Refuses double-issuance for the same order even after acceptance
    expectVnErrorCode(
      () =>
        createEinvoiceDraft(state, {
          invoiceId: 'einv-001-again',
          createdAtMs: T0 + 5_000,
          payloadInput: makePayloadInput({ orderId: 'ord-100', invoiceNumber: 2 }),
        }),
      'DOUBLE_ISSUANCE',
    )

    // Decree 70/2025: silent/unilateral cancel of issued invoices on/after 2025-06-01 is prohibited (ZERO transport cancel calls)
    expectVnErrorCode(
      () => cancelEinvoice(state, 'einv-001', { reason: 'Attempt silent cancel', cancelledAtMs: T0 + 9_000 }),
      'CANCEL_PROHIBITED',
    )
    await expectVnErrorCodeAsync(
      () => cancelEinvoiceViaTvan(state, 'einv-001', 'Attempt silent cancel', tvan),
      'CANCEL_PROHIBITED',
    )
    expect(tvan.submissions.get('TVAN-000001')?.cancelled).toBe(false)

    // Decree 70/2025: replacement requires a written agreement record
    expectVnErrorCode(
      () =>
        createReplacementDraft(state, 'einv-001', {
          invoiceId: 'einv-002',
          createdAtMs: T0 + 10_000,
          payloadInput: makePayloadInput({ orderId: 'ord-100', invoiceNumber: 2 }),
        }),
      'WRITTEN_AGREEMENT_REQUIRED',
    )
    // B2B buyer cannot use unilateral direct_notice instead of written_agreement
    expectVnErrorCode(
      () =>
        createReplacementDraft(state, 'einv-001', {
          invoiceId: 'einv-002',
          createdAtMs: T0 + 10_000,
          payloadInput: makePayloadInput({
            orderId: 'ord-100',
            invoiceNumber: 2,
            writtenAgreement: {
              documentNo: 'TB-001',
              signedAtMs: T0 + 9_500,
              reason: 'Address fix',
              noticeMethod: 'direct_notice',
            },
          }),
        }),
      'WRITTEN_AGREEMENT_REQUIRED',
    )

    const agreement: EinvoiceWrittenAgreement = {
      documentNo: 'BBTT-2026-001',
      signedAtMs: T0 + 9_500,
      reason: 'Buyer requested buyer address correction',
      buyerConfirmed: true,
    }

    // Refuses reusing the exact same (series, number, orderId) idempotency key
    expectVnErrorCode(
      () =>
        createReplacementDraft(state, 'einv-001', {
          invoiceId: 'einv-002',
          createdAtMs: T0 + 10_000,
          payloadInput: makePayloadInput({ orderId: 'ord-100', invoiceNumber: 1, writtenAgreement: agreement }),
        }),
      'DOUBLE_ISSUANCE',
    )

    // Direct Decree 70 replacement transitions original tax_authority_accepted -> replaced (never cancelled)
    const replaced = createReplacementDraft(state, 'einv-001', {
      invoiceId: 'einv-002',
      createdAtMs: T0 + 10_000,
      payloadInput: makePayloadInput({ orderId: 'ord-100', invoiceNumber: 2, writtenAgreement: agreement }),
    })
    state = replaced.state
    expect(replaced.original.status).toBe('replaced')
    expect(replaced.original.replacedByInvoiceId).toBe('einv-002')
    expect(replaced.replacement.payload.replacesInvoiceId).toBe('einv-001')
    expect(replaced.replacement.payload.writtenAgreement?.documentNo).toBe('BBTT-2026-001')

    // Issue + accept replacement, then enforce written agreement on adjustment
    state = signEinvoice(state, 'einv-002', {
      signerCertSerial: 'CERT-SAMPLE-2026',
      signatureHash: 'sig-hash-sample-002',
      signedAtMs: T0 + 11_000,
    }).state
    state = (await issueEinvoiceViaTvan(state, 'einv-002', tvan)).state
    state = (await syncEinvoiceStatusViaTvan(state, 'einv-002', tvan)).state

    expectVnErrorCode(
      () =>
        createAdjustmentDraft(state, 'einv-002', {
          invoiceId: 'einv-003',
          createdAtMs: T0 + 15_000,
          payloadInput: makePayloadInput({ orderId: 'ord-100', invoiceNumber: 3 }),
        }),
      'WRITTEN_AGREEMENT_REQUIRED',
    )

    const adjAgreement: EinvoiceWrittenAgreement = {
      documentNo: 'BBTT-2026-002',
      signedAtMs: T0 + 14_500,
      reason: 'Line discount adjustment',
      buyerConfirmed: true,
    }
    const adjusted = createAdjustmentDraft(state, 'einv-002', {
      invoiceId: 'einv-003',
      createdAtMs: T0 + 15_000,
      payloadInput: makePayloadInput({ orderId: 'ord-100', invoiceNumber: 3, writtenAgreement: adjAgreement }),
    })
    state = adjusted.state
    expect(adjusted.original.status).toBe('adjusted')
    expect(adjusted.original.adjustedByInvoiceId).toBe('einv-003')
    expect(adjusted.adjustment.payload.adjustsInvoiceId).toBe('einv-002')
    expect(adjusted.adjustment.payload.writtenAgreement?.documentNo).toBe('BBTT-2026-002')
  })

  it('supports Circular 32/2025 POS M-series, e-commerce 7/X-series, buyer CCCD/passport/budget code, and backward-compatible legacy C78 parsing', async () => {
    const LEGACY_T0 = Date.parse('2025-05-15T10:00:00+07:00')
    expect(einvoiceFormatInForce(Date.parse('2022-06-30T23:59:59+07:00'))).toBe(false)
    expect(einvoiceRegulationFor(LEGACY_T0)).toEqual(CIRCULAR_78_REGULATION)
    expect(einvoiceRegulationFor(CIRCULAR_32_FROM)).toEqual(CIRCULAR_32_REGULATION)

    // POS cash-register M series + CCCD personal ID
    const posSeries = parseInvoiceSeries('1C25MAA')
    expect(posSeries).toMatchObject({ formCode: '1', series: 'C25MAA', typeCode: 'M', isCashRegisterPos: true, isEcommerce: false })
    const posPayload = buildCircular32Payload(
      makePayloadInput({
        invoiceSeries: 'C25MAA',
        cashRegisterCode: 'POS-REG-01',
        issuedAtMs: CIRCULAR_32_FROM,
        buyer: { legalName: 'Khách lẻ POS', personalId: '001099000123' },
      }),
    )
    expect(posPayload.schemaVersion).toBe('CIRCULAR_32_2025')
    expect(posPayload.isCashRegisterPos).toBe(true)
    expect(posPayload.cashRegisterCode).toBe('POS-REG-01')
    expect(posPayload.buyer.personalId).toBe('001099000123')

    // E-commerce form 7 / X series + foreign passport + nationality + budget unit code checks
    const ecomPayload = buildEinvoicePayload(
      makePayloadInput({
        invoiceFormCode: '7',
        invoiceSeries: 'K25XAA',
        issuedAtMs: CIRCULAR_32_FROM,
        buyer: { legalName: 'Foreign Customer', passportNumber: 'ab1234567', nationality: 'SG' },
      }),
    )
    expect(ecomPayload.invoiceFormCode).toBe('7')
    expect(ecomPayload.buyer.passportNumber).toBe('AB1234567')
    expect(ecomPayload.buyer.nationality).toBe('SG')
    expect(normalizeVietnamPersonalId('079200012345')).toBe('079200012345')
    expect(normalizeBuyerPassport('p1234567')).toBe('P1234567')
    expect(normalizeBudgetUnitCode('1054321')).toBe('1054321')

    // Planted faults: invalid buyer IDs, mismatched form/series, pre-June-2025 C32 payload
    expectVnErrorCode(() => normalizeVietnamPersonalId('12345'), 'INVALID_BUYER_ID')
    expectVnErrorCode(() => normalizeBuyerPassport('BAD!'), 'INVALID_BUYER_ID')
    expectVnErrorCode(() => normalizeBudgetUnitCode('123456'), 'INVALID_BUYER_ID')
    expectVnErrorCode(
      () => buildCircular32Payload(makePayloadInput({ issuedAtMs: CIRCULAR_32_FROM, buyer: { legalName: 'A', passportNumber: 'AB1234567' } })),
      'INVALID_BUYER_ID',
    )
    expectVnErrorCode(() => parseInvoiceSeries('C25TAA', '7'), 'INVALID_INVOICE_SERIES')
    expectVnErrorCode(() => parseInvoiceSeries('C25MAA', '6'), 'INVALID_INVOICE_SERIES')
    expectVnErrorCode(() => buildCircular32Payload(makePayloadInput({ issuedAtMs: LEGACY_T0 })), 'INVALID_CLOCK')

    // Legacy pre-2025-06-01 lifecycle (cancel -> ALREADY_CANCELLED -> replace) & backward-compatible deserialization
    let legacyClock = LEGACY_T0
    const legacyTvan = createFakeTvanTransport({ clockMs: () => (legacyClock += 1_000) })
    let legacyState = emptyEinvoiceState()
    const legacyDraft = createEinvoiceDraft(legacyState, {
      invoiceId: 'einv-leg-1',
      createdAtMs: LEGACY_T0,
      payloadInput: makePayloadInput({ orderId: 'ord-leg-1', invoiceSeries: 'C25TAA', invoiceNumber: 1, issuedAtMs: LEGACY_T0 }),
    })
    expect(legacyDraft.record.payload.schemaVersion).toBe('CIRCULAR_78_2021')
    legacyState = signEinvoice(legacyDraft.state, 'einv-leg-1', {
      signerCertSerial: 'CERT-2025',
      signatureHash: 'sig-leg-1',
      signedAtMs: LEGACY_T0 + 500,
    }).state
    legacyState = (await issueEinvoiceViaTvan(legacyState, 'einv-leg-1', legacyTvan)).state
    legacyState = (await syncEinvoiceStatusViaTvan(legacyState, 'einv-leg-1', legacyTvan)).state
    const cancelled = await cancelEinvoiceViaTvan(legacyState, 'einv-leg-1', 'Legacy cancellation', legacyTvan)
    legacyState = cancelled.state
    expect(cancelled.record.status).toBe('cancelled')
    expectVnErrorCode(
      () => cancelEinvoice(legacyState, 'einv-leg-1', { reason: 'Dup', cancelledAtMs: LEGACY_T0 + 5_000 }),
      'ALREADY_CANCELLED',
    )
    const legacyRepl = createReplacementDraft(legacyState, 'einv-leg-1', {
      invoiceId: 'einv-leg-2',
      createdAtMs: LEGACY_T0 + 6_000,
      payloadInput: makePayloadInput({ orderId: 'ord-leg-1', invoiceSeries: 'C25TAA', invoiceNumber: 2, issuedAtMs: LEGACY_T0 + 6_000 }),
    })
    expect(legacyRepl.replacement.payload.replacesInvoiceId).toBe('einv-leg-1')

    // Backward-compatible parseEinvoiceRecord / parseEinvoicePayload handles legacy serialized C78 JSON (with $vnd bigints)
    const serialized = JSON.stringify(cancelled.record, (_, v) => (typeof v === 'bigint' ? { $vnd: String(v) } : v))
    const hydrated = parseEinvoiceRecord(JSON.parse(serialized))
    expect(hydrated.payload.schemaVersion).toBe('CIRCULAR_78_2021')
    expect(hydrated.payload.grandTotalVnd).toBe(cancelled.record.payload.grandTotalVnd)
    expectVnErrorCode(
      () => parseEinvoicePayload({ ...JSON.parse(serialized).payload, grandTotalVnd: { $vnd: '9999999' } }),
      'INVALID_MONEY',
    )
  })

  it('handles tax-authority rejection and releases order lock for corrected re-issuance', async () => {
    const tvan = createFakeTvanTransport({
      clockMs: () => T0 + 2_000,
      decide: () => ({ status: 'rejected', rejectionReason: 'Invalid tax period code' }),
    })

    let state = emptyEinvoiceState()
    state = createEinvoiceDraft(state, {
      invoiceId: 'einv-rej-1',
      createdAtMs: T0,
      payloadInput: makePayloadInput({ orderId: 'ord-200', invoiceNumber: 10 }),
    }).state
    state = signEinvoice(state, 'einv-rej-1', {
      signerCertSerial: 'CERT-SAMPLE-2026',
      signatureHash: 'sig-hash-rej-1',
      signedAtMs: T0 + 100,
    }).state
    state = (await issueEinvoiceViaTvan(state, 'einv-rej-1', tvan)).state
    const polled = await syncEinvoiceStatusViaTvan(state, 'einv-rej-1', tvan)
    state = polled.state
    expect(polled.record.status).toBe('rejected')
    expect(polled.record.rejectionReason).toBe('Invalid tax period code')

    // Cannot cancel a rejected invoice
    expectVnErrorCode(
      () => cancelEinvoice(state, 'einv-rej-1', { reason: 'Cannot cancel rejected', cancelledAtMs: T0 + 3_000 }),
      'INVALID_TRANSITION',
    )

    // Cannot re-record decision on a rejected invoice
    expectVnErrorCode(
      () =>
        recordTaxAuthorityDecision(state, 'einv-rej-1', {
          decision: 'accepted',
          taxAuthorityCode: 'CQT-LATE',
          decidedAtMs: T0 + 3_000,
        }),
      'INVALID_TRANSITION',
    )

    // Can create a fresh corrected draft for the same order with a new invoice number
    const retry = createEinvoiceDraft(state, {
      invoiceId: 'einv-rej-2',
      createdAtMs: T0 + 4_000,
      payloadInput: makePayloadInput({ orderId: 'ord-200', invoiceNumber: 11 }),
    })
    expect(retry.record.status).toBe('draft')
  })

  it('planted fault: tampered signed record with corrupted seller MST or stripped signature is refused before T-VAN call', async () => {
    let tvanCalls = 0
    const tvan = createFakeTvanTransport({
      clockMs: () => T0 + 5_000,
    })
    const spyTransport = {
      async issue(p: Parameters<typeof tvan.issue>[0], s: Parameters<typeof tvan.issue>[1]) {
        tvanCalls += 1
        return tvan.issue(p, s)
      },
      queryStatus: tvan.queryStatus,
      cancel: tvan.cancel,
    }

    let state = emptyEinvoiceState()
    state = createEinvoiceDraft(state, {
      invoiceId: 'einv-tamper',
      createdAtMs: T0,
      payloadInput: makePayloadInput({ orderId: 'ord-300', invoiceNumber: 20 }),
    }).state
    state = signEinvoice(state, 'einv-tamper', {
      signerCertSerial: 'CERT-SAMPLE-2026',
      signatureHash: 'sig-hash-tamper',
      signedAtMs: T0 + 100,
    }).state

    const original = state.records['einv-tamper']!

    // Planted fault 1: corrupt seller MST in stored state
    const badMstRecord: EinvoiceRecord = {
      ...original,
      payload: { ...original.payload, seller: { ...original.payload.seller, mst: '0100100009' } },
    }
    const badMstState: EinvoiceState = {
      ...state,
      records: { ...state.records, 'einv-tamper': badMstRecord },
    }
    await expectVnErrorCodeAsync(
      () => issueEinvoiceViaTvan(badMstState, 'einv-tamper', spyTransport),
      'INVALID_MST_CHECK_DIGIT',
    )
    expect(tvanCalls).toBe(0)

    // Planted fault 2: strip signature while leaving status === 'signed'
    const unsignedCorrupt: EinvoiceRecord = { ...original, signature: null }
    const unsignedState: EinvoiceState = {
      ...state,
      records: { ...state.records, 'einv-tamper': unsignedCorrupt },
    }
    await expectVnErrorCodeAsync(
      () => issueEinvoiceViaTvan(unsignedState, 'einv-tamper', spyTransport),
      'UNSIGNED_INVOICE',
    )
    expect(tvanCalls).toBe(0)
  })
})

describe('vn-einvoice: what a Vietnamese reader is told', () => {
  it('has its own words for every reason that is not a tax code or the transport', () => {
    const codes: VnEinvoiceErrorCode[] = ['INVALID_CLOCK', 'INVALID_INPUT', 'INVALID_MONEY', 'INVALID_QUANTITY', 'INVALID_INVOICE_SERIES', 'INVALID_INVOICE_NUMBER', 'INVALID_VAT_RATE', 'INVALID_BUYER_ID', 'EMPTY_LINES', 'INVOICE_NOT_FOUND', 'DOUBLE_ISSUANCE', 'INVALID_TRANSITION', 'UNSIGNED_INVOICE', 'ALREADY_CANCELLED', 'CANCEL_PROHIBITED', 'WRITTEN_AGREEMENT_REQUIRED']
    const lost = 'Chưa xử lý được hoá đơn. Hãy kiểm tra lại thông tin.', said = codes.map((code) => einvoiceStopVi(new VnEinvoiceError(code, 'English only')))
    expect(new Set(said).size).toBe(16)
    expect(said).not.toContain(lost)
    expect(said.join()).not.toMatch(/English|[A-Z]{3,}_/)
    expect(einvoiceStopVi(new VnEinvoiceError('INVALID_CACHE_POLICY', 'English only'))).toBe(lost)
  })

  it('names the line that has no rate, or no whole count', () => {
    const stop = (tax: string, count = 1) => {
      const order = { id: 'o', number: 'S-1', who: 'Khách', currency: 'VND', state: 'over', by: 'a', at: 1, steps: [], lines: [{ id: 'l', words: 'Món A', count, price: 1000, tax }] } as unknown as Order
      try { einvoiceLines(order, {}, () => [0, count]) } catch (error) { return error as VnEinvoiceError }
      throw new Error('It was let through')
    }
    const bare = stop('')
    expect([bare.code, bare.message, einvoiceStopVi(bare)]).toEqual(['INVALID_VAT_RATE', '"Món A" has no VAT rate.', '“Món A” chưa có thuế suất GTGT.'])
    const half = stop('10', 1.5)
    expect([half.code, half.message, einvoiceStopVi(half)]).toEqual(['INVALID_INPUT', '"Món A": only whole counts can stand on a tax invoice.', 'Số lượng của “Món A” trên hoá đơn phải là số nguyên.'])
  })
})
