// Comprehensive white-label unit and planted-discrepancy tests for the pure pos-hardware
// workspace domain unit: 58mm/80mm ESC/POS VN thermal receipts, RJ-11 drawer kick guards,
// EMVCo VietQR CRC-16/CCITT-FALSE till displays, and BigInt POS shift / marketplace reconciliation.
import { describe, expect, it } from 'vitest'
import {
  ESC,
  GS,
  NAPAS_GUID,
  PosHardwareError,
  STANDARD_VND_DENOMINATIONS,
  buildIdempotentReceiptPrintJob,
  buildVietQrPayload,
  closePosShift,
  computeCrc16CcittFalse,
  containsByteSequence,
  countCashDenominations,
  createPrintJobRegistry,
  createTillDisplayState,
  displayColumnLength,
  encodeCashDrawerKick,
  encodeReceiptText,
  encodeThermalReceipt,
  encodeUtf8,
  foldVietnameseToAscii,
  formatMinorMoney,
  openPosShift,
  reconcileMarketplacePayouts,
  recordShiftMovement,
  renderTillDisplayHtml,
  renderVietQrDisplaySvg,
  transitionTillDisplay,
  verifyVietQrPayload,
  type ThermalReceiptInput,
} from '../workspace/src/pos-hardware/index.ts'

const SHOP_NAME = 'Cửa Hàng Mẫu Ánh Dương'
const SAMPLE_VIETQR_INPUT = {
  bankBin: '970436',
  accountNumber: '0123456789',
  amountVndMinor: 350_000n,
  orderReference: 'ORD-2026-0199',
  merchantName: SHOP_NAME,
  merchantCity: 'Ho Chi Minh',
} as const

function makeSampleReceipt(overrides: Partial<ThermalReceiptInput> = {}): ThermalReceiptInput {
  return {
    receiptNumber: 'HD-2026-0199',
    shopName: SHOP_NAME,
    shopAddress: '123 Đường Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh',
    shopPhone: '028 3800 1234',
    shopTaxId: '0301234567',
    issuedAtLabel: '29/12/2026 14:35',
    cashierName: 'Nguyễn Minh Anh',
    tillId: 'TILL-01',
    customerName: 'Trần Quốc Bảo',
    currency: 'VND',
    items: [
      {
        name: 'Cà Phê Sữa Đá Đặc Biệt Nguyên Chất Rang Xay Thủ Công',
        quantity: 2,
        unitPriceMinor: 85_000n,
        lineTotalMinor: 170_000n,
        note: 'Ít đường, nhiều sữa',
      },
      {
        name: 'Bánh Mì Thịt Nướng Thảo Mộc',
        quantity: 2,
        unitPriceMinor: 90_000n,
        lineTotalMinor: 180_000n,
      },
    ],
    subtotalMinor: 350_000n,
    discountMinor: 25_000n,
    taxMinor: 26_000n,
    taxLabel: 'VAT 8%',
    totalMinor: 351_000n,
    payments: [{ method: 'cash', amountMinor: 400_000n }],
    changeDueMinor: 49_000n,
    footerLines: ['Cảm ơn quý khách đã mua hàng!', 'Hẹn gặp lại tại Cửa Hàng Mẫu Ánh Dương'],
    ...overrides,
  }
}

describe('pos-hardware: 58mm & 80mm ESC/POS Vietnamese thermal receipt driver', () => {
  it('emits exact ESC/POS init, codepage, alignment, bold, double-height, QR, cut, and drawer kick bytes', () => {
    const qr = buildVietQrPayload({ ...SAMPLE_VIETQR_INPUT, amountVndMinor: 351_000n })
    const receipt = makeSampleReceipt({
      vietQr: {
        payload: qr.payload,
        title: 'Quét mã VietQR',
        captionLines: ['BIN 970436 - 0123456789'],
      },
    })

    const res = encodeThermalReceipt(receipt, {
      paperWidth: '80mm',
      encoding: 'utf8',
      cutMode: 'partial',
      openCashDrawer: true,
      drawerPin: 'pin2',
      drawerOnTime: 25,
      drawerOffTime: 250,
    })

    expect(res.columns).toBe(48)
    expect(res.drawerKicked).toBe(true)
    expect(res.drawerGuardReason).toBe('KICKED_CASH_RECEIVED')
    expect(res.qrEmbedded).toBe(true)

    // Starts with ESC @ (0x1B 0x40) followed by ESC t 255 (UTF-8 default codepage table)
    expect(res.bytes[0]).toBe(ESC)
    expect(res.bytes[1]).toBe(0x40)
    expect(res.bytes[2]).toBe(ESC)
    expect(res.bytes[3]).toBe(0x74)
    expect(res.bytes[4]).toBe(255)

    // Center align (ESC a 1), Bold on (ESC E 1), Double-height (GS ! 0x01)
    expect(containsByteSequence(res.bytes, [ESC, 0x61, 0x01])).toBe(true)
    expect(containsByteSequence(res.bytes, [ESC, 0x45, 0x01])).toBe(true)
    expect(containsByteSequence(res.bytes, [GS, 0x21, 0x01])).toBe(true)

    // Native ESC/POS QR code commands: Model 2, size 6 (80mm), EC M (49), Store (fn=80) with exact pL/pH, Print (fn=81)
    const payloadBytes = encodeUtf8(qr.payload)
    const storeLen = payloadBytes.length + 3
    expect(containsByteSequence(res.bytes, [GS, 0x28, 0x6b, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00])).toBe(true)
    expect(containsByteSequence(res.bytes, [GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x43, 0x06])).toBe(true)
    expect(containsByteSequence(res.bytes, [GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x45, 0x31])).toBe(true)
    expect(
      containsByteSequence(res.bytes, [
        GS,
        0x28,
        0x6b,
        storeLen & 0xff,
        (storeLen >> 8) & 0xff,
        0x31,
        0x50,
        0x30,
        ...payloadBytes,
      ]),
    ).toBe(true)
    expect(containsByteSequence(res.bytes, [GS, 0x28, 0x6b, 0x03, 0x00, 0x31, 0x51, 0x30])).toBe(true)

    // Partial paper cut (GS V 66 0)
    expect(containsByteSequence(res.bytes, [GS, 0x56, 0x42, 0x00])).toBe(true)

    // RJ-11 cash drawer kick (ESC p 0 25 250)
    expect(containsByteSequence(res.bytes, [ESC, 0x70, 0x00, 25, 250])).toBe(true)

    // UTF-8 Vietnamese shop name bytes present verbatim
    expect(containsByteSequence(res.bytes, [...encodeUtf8(SHOP_NAME)])).toBe(true)
  })

  it('respects strict 32-column (58mm) and 48-column (80mm) line wrapping and supports full/none cut modes', () => {
    const receipt = makeSampleReceipt({
      items: [
        {
          name: 'SUPERLONGPRODUCTSKU1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ999999999',
          quantity: 1,
          unitPriceMinor: 350_000n,
          lineTotalMinor: 350_000n,
        },
      ],
    })

    const narrow = encodeThermalReceipt(receipt, { paperWidth: '58mm', cutMode: 'full' })
    const wide = encodeThermalReceipt(receipt, { paperWidth: '80mm', cutMode: 'none' })

    expect(narrow.columns).toBe(32)
    expect(wide.columns).toBe(48)

    for (const line of narrow.previewLines) {
      expect(displayColumnLength(line), `58mm overflow: ${line}`).toBeLessThanOrEqual(32)
    }
    for (const line of wide.previewLines) {
      expect(displayColumnLength(line), `80mm overflow: ${line}`).toBeLessThanOrEqual(48)
    }

    // Exact divider widths
    expect(narrow.previewLines).toContain('='.repeat(32))
    expect(narrow.previewLines).toContain('-'.repeat(32))
    expect(narrow.previewLines).toContain('.'.repeat(32))
    expect(wide.previewLines).toContain('='.repeat(48))

    // Full cut (0x1D 0x56 0x41) vs no cut
    expect(containsByteSequence(narrow.bytes, [GS, 0x56, 0x41, 0x00])).toBe(true)
    expect(containsByteSequence(wide.bytes, [GS, 0x56])).toBe(false)
  })

  it('encodes Vietnamese accurately in ASCII-folded, TCVN3, and CP1258 modes with zero mojibake', () => {
    // ASCII-folded fallback guarantees strictly 7-bit printable ASCII bytes
    expect(foldVietnameseToAscii('Cửa Hàng Mẫu Ánh Dương — 125.000₫')).toBe(
      'Cua Hang Mau Anh Duong - 125.000VND',
    )
    const asciiBytes = encodeReceiptText('Đơn hàng: Cửa Hàng Mẫu Ánh Dương (500.000₫)', 'ascii-folded')
    for (const b of asciiBytes) {
      expect(b === 0x0a || (b >= 0x20 && b <= 0x7e)).toBe(true)
    }

    const asciiReceipt = encodeThermalReceipt(makeSampleReceipt(), {
      paperWidth: '58mm',
      encoding: 'ascii-folded',
    })
    expect(containsByteSequence(asciiReceipt.bytes, [ESC, 0x74, 0x00])).toBe(true)
    expect(asciiReceipt.previewLines.some((l) => l.includes('Cua Hang Mau Anh Duong'))).toBe(true)
    expect(asciiReceipt.previewLines.some((l) => /[à-ỹÀ-ỸđĐ]/.test(l))).toBe(false)

    // TCVN3 single-byte codepage (ESC t 30): đ=0xAE, Đ=0xA7, ư=0xAD, ơ=0xAC, ệ=0xD6
    const tcvnBytes = encodeReceiptText('Đẹp đẽ tươi', 'tcvn3')
    expect([...tcvnBytes]).toEqual([0xa7, 0xd1, 0x70, 0x20, 0xae, 0xcf, 0x20, 0x74, 0xad, 0xac, 0x69])
    const tcvnReceipt = encodeThermalReceipt(makeSampleReceipt(), { encoding: 'tcvn3' })
    expect(containsByteSequence(tcvnReceipt.bytes, [ESC, 0x74, 30])).toBe(true)

    // CP1258 decomposing codepage (ESC t 47): ệ = ê (0xEA) + dot-below (0xF2), đ = 0xF0, Á = A (0x41) + acute (0xEC), ₫ = 0xFE
    const cp1258Bytes = encodeReceiptText('Ánh điện₫', 'cp1258')
    expect([...cp1258Bytes]).toEqual([0x41, 0xec, 0x6e, 0x68, 0x20, 0xf0, 0x69, 0xea, 0xf2, 0x6e, 0xfe])
    const cp1258Receipt = encodeThermalReceipt(makeSampleReceipt(), { encoding: 'cp1258' })
    expect(containsByteSequence(cp1258Receipt.bytes, [ESC, 0x74, 47])).toBe(true)
  })

  it('formats zero-decimal VND and 2-decimal USD right-aligned totals and fails closed on total mismatch', () => {
    expect(formatMinorMoney(1_250_000n, 'VND')).toBe('1,250,000d')
    expect(formatMinorMoney(1_250_000n, 'VND', { includeCurrencyCode: true, vndThousandsSeparator: '.' })).toBe(
      '1.250.000 VND',
    )
    expect(formatMinorMoney(1250n, 'USD')).toBe('$12.50')
    expect(formatMinorMoney(-505n, 'USD', { includeCurrencyCode: true })).toBe('-5.05 USD')

    const usdReceipt = encodeThermalReceipt(
      {
        receiptNumber: 'INV-USD-001',
        shopName: 'Sunrise Sample Coffee',
        issuedAtLabel: '2026-12-29 14:35',
        cashierName: 'Linh',
        currency: 'USD',
        locale: 'en',
        items: [{ name: 'Flat White', quantity: 2, unitPriceMinor: 475n, lineTotalMinor: 950n }],
        subtotalMinor: 950n,
        discountMinor: 50n,
        taxMinor: 90n,
        totalMinor: 990n,
        payments: [{ method: 'card', amountMinor: 990n }],
      },
      { paperWidth: '58mm', encoding: 'ascii-folded' },
    )
    expect(usdReceipt.previewLines.some((l) => l.includes('Subtotal') && l.endsWith('$9.50'))).toBe(true)
    expect(usdReceipt.previewLines.some((l) => l.includes('Discount') && l.endsWith('-$0.50'))).toBe(true)
    expect(usdReceipt.previewLines.some((l) => l.includes('TOTAL') && l.endsWith('$9.90'))).toBe(true)

    // Planted math discrepancy fails closed
    expect(() =>
      encodeThermalReceipt(makeSampleReceipt({ totalMinor: 999_999n })),
    ).toThrow(PosHardwareError)
  })

  it('refuses RJ-11 drawer kick on QR/card-only orders, allows manual authorized override, and blocks duplicate kicks via printJobKey', () => {
    const qrOnlyReceipt = makeSampleReceipt({
      payments: [{ method: 'vietqr', amountMinor: 351_000n, reference: 'FT26363999' }],
      changeDueMinor: 0n,
    })

    // 1. Non-cash QR order requesting openCashDrawer MUST refuse and emit ZERO ESC p bytes
    const qrResult = encodeThermalReceipt(qrOnlyReceipt, { openCashDrawer: true })
    expect(qrResult.drawerKicked).toBe(false)
    expect(qrResult.drawerGuardReason).toBe('NON_CASH_ORDER_REFUSED')
    expect(containsByteSequence(qrResult.bytes, [ESC, 0x70])).toBe(false)

    // 2. Direct encodeCashDrawerKick without cash or manual authorization throws
    expect(() => encodeCashDrawerKick({ cashReceivedMinor: 0n })).toThrow(PosHardwareError)
    expect(() =>
      encodeCashDrawerKick({ cashReceivedMinor: 0n, manualAuthorized: true, authorizedBy: '', reason: '' }),
    ).toThrow(PosHardwareError)

    // 3. Explicit manual authorization with pin5 emits ESC p 1 t1 t2
    const manualBytes = encodeCashDrawerKick({
      cashReceivedMinor: 0n,
      manualAuthorized: true,
      authorizedBy: 'mgr-lan',
      reason: 'Make small change for customer',
      pin: 'pin5',
      onTime: 30,
      offTime: 120,
    })
    expect([...manualBytes]).toEqual([ESC, 0x70, 0x01, 30, 120])

    // 4. Idempotent printJobKey prevents duplicate drawer kicks on retry while allowing new jobs
    const cashReceipt = makeSampleReceipt()
    const reg0 = createPrintJobRegistry()
    const first = buildIdempotentReceiptPrintJob(reg0, 'print-job-hd-0199', cashReceipt, {
      openCashDrawer: true,
    })
    expect(first.attemptNumber).toBe(1)
    expect(first.duplicateRetry).toBe(false)
    expect(first.drawerKicked).toBe(true)
    expect(first.drawerGuardReason).toBe('KICKED_CASH_RECEIVED')
    expect(containsByteSequence(first.bytes, [ESC, 0x70])).toBe(true)

    const retry = buildIdempotentReceiptPrintJob(first.nextRegistry, 'print-job-hd-0199', cashReceipt, {
      openCashDrawer: true,
    })
    expect(retry.attemptNumber).toBe(2)
    expect(retry.duplicateRetry).toBe(true)
    expect(retry.drawerKicked).toBe(false)
    expect(retry.drawerGuardReason).toBe('DUPLICATE_PRINT_JOB_KEY_SUPPRESSED')
    expect(containsByteSequence(retry.bytes, [ESC, 0x70])).toBe(false)
    expect(retry.previewLines.some((l) => l.includes('IN LẠI'))).toBe(true)

    // New printJobKey kicks cleanly
    const nextOrder = buildIdempotentReceiptPrintJob(retry.nextRegistry, 'print-job-hd-0200', cashReceipt, {
      openCashDrawer: true,
    })
    expect(nextOrder.drawerKicked).toBe(true)
    expect(nextOrder.duplicateRetry).toBe(false)
  })
})

describe('pos-hardware: EMVCo VietQR CRC-16/CCITT-FALSE & /display/:tillId customer display', () => {
  it('matches standard CRC-16/CCITT-FALSE test vectors and round-trips EMVCo NAPAS VietQR payloads', () => {
    // ISO/IEC 13239 / CCITT-FALSE canonical vectors
    expect(computeCrc16CcittFalse('123456789')).toBe('29B1')
    expect(computeCrc16CcittFalse('')).toBe('FFFF')
    // EMVCo MPM QR specification vector check (Tag 00..6304)
    const emvSampleNoCrc =
      '00020101021238540010A00000072701240006970436011001234567890208QRIBFTTA530370454063500005802VN6304'
    const expectedCrc = computeCrc16CcittFalse(emvSampleNoCrc)
    const verifiedSample = verifyVietQrPayload(`${emvSampleNoCrc}${expectedCrc}`)
    expect(verifiedSample.valid).toBe(true)
    expect(verifiedSample.bankBin).toBe('970436')
    expect(verifiedSample.accountNumber).toBe('0123456789')
    expect(verifiedSample.amountVndMinor).toBe(350_000n)

    // Build dynamic VietQR payload with order reference & merchant metadata
    const built = buildVietQrPayload(SAMPLE_VIETQR_INPUT)
    expect(built.initiationMethod).toBe('12')
    expect(built.payload).toContain(NAPAS_GUID)
    expect(built.payload.endsWith(`6304${built.crc16}`)).toBe(true)

    const verified = verifyVietQrPayload(built.payload)
    expect(verified).toMatchObject({
      valid: true,
      errors: [],
      expectedCrc: built.crc16,
      actualCrc: built.crc16,
      initiationMethod: '12',
      bankBin: '970436',
      accountNumber: '0123456789',
      serviceCode: 'QRIBFTTA',
      currencyCode: '704',
      countryCode: 'VN',
      amountVndMinor: 350_000n,
      orderReference: 'ORD-2026-0199',
    })

    // Planted 1-digit tamper breaks CRC verification immediately
    const tampered = built.payload.replace('350000', '350001')
    const tamperedCheck = verifyVietQrPayload(tampered)
    expect(tamperedCheck.valid).toBe(false)
    expect(tamperedCheck.errors.some((e) => e.includes('CRC-16/CCITT-FALSE mismatch'))).toBe(true)

    // Invalid BIN / negative amount fail closed
    expect(() => buildVietQrPayload({ ...SAMPLE_VIETQR_INPUT, bankBin: '9704' })).toThrow(PosHardwareError)
    expect(() => buildVietQrPayload({ ...SAMPLE_VIETQR_INPUT, amountVndMinor: 0n })).toThrow(PosHardwareError)
  })

  it('enforces deterministic /display/:tillId state transitions and guards against illegal jumps', () => {
    const t0 = createTillDisplayState({
      tillId: 'till-01',
      shopName: SHOP_NAME,
      currency: 'VND',
      atIso: '2026-12-29T09:00:00Z',
    })
    expect(t0.status).toBe('IDLE')
    expect(t0.displayPath).toBe('/display/till-01')

    // Illegal jump IDLE -> PAID_CONFIRMED or IDLE -> REQUEST_VIETQR fails closed
    expect(() =>
      transitionTillDisplay(t0, {
        type: 'CONFIRM_PAYMENT',
        method: 'vietqr',
        paidMinor: 100_000n,
        paymentRef: 'FT1',
        atIso: '2026-12-29T09:01:00Z',
      }),
    ).toThrow(PosHardwareError)
    expect(() =>
      transitionTillDisplay(t0, {
        type: 'REQUEST_VIETQR',
        bankBin: '970436',
        bankName: 'Sample Bank',
        accountNumber: '0123456789',
        accountName: SHOP_NAME,
        orderReference: 'ORD-1',
        atIso: '2026-12-29T09:01:00Z',
      }),
    ).toThrow(PosHardwareError)

    // IDLE -> CART_ACTIVE
    const t1 = transitionTillDisplay(t0, {
      type: 'UPDATE_CART',
      items: [{ name: 'Trà Đào Cam Sả', quantity: 2, unitPriceMinor: 55_000n, lineTotalMinor: 110_000n }],
      discountMinor: 10_000n,
      atIso: '2026-12-29T09:02:00Z',
    })
    expect(t1.status).toBe('CART_ACTIVE')
    expect(t1.totalMinor).toBe(100_000n)

    // CART_ACTIVE -> AWAITING_VIETQR
    const t2 = transitionTillDisplay(t1, {
      type: 'REQUEST_VIETQR',
      bankBin: '970436',
      bankName: 'Ngân Hàng Mẫu',
      accountNumber: '0123456789',
      accountName: SHOP_NAME,
      orderReference: 'ORD-2026-0888',
      atIso: '2026-12-29T09:03:00Z',
    })
    expect(t2.status).toBe('AWAITING_VIETQR')
    expect(t2.vietQr).not.toBeNull()
    expect(verifyVietQrPayload(t2.vietQr!.payload).valid).toBe(true)

    // Non-cash underpayment fails closed
    expect(() =>
      transitionTillDisplay(t2, {
        type: 'CONFIRM_PAYMENT',
        method: 'vietqr',
        paidMinor: 99_000n,
        paymentRef: 'FT-SHORT',
        atIso: '2026-12-29T09:04:00Z',
      }),
    ).toThrow(PosHardwareError)

    // AWAITING_VIETQR -> PAID_CONFIRMED -> THANK_YOU -> IDLE
    const t3 = transitionTillDisplay(t2, {
      type: 'CONFIRM_PAYMENT',
      method: 'vietqr',
      paidMinor: 100_000n,
      paymentRef: 'FT263630888',
      atIso: '2026-12-29T09:04:30Z',
    })
    expect(t3.status).toBe('PAID_CONFIRMED')
    expect(t3.payment?.changeDueMinor).toBe(0n)

    const t4 = transitionTillDisplay(t3, {
      type: 'SHOW_THANK_YOU',
      message: 'Cảm ơn quý khách!',
      atIso: '2026-12-29T09:04:35Z',
    })
    expect(t4.status).toBe('THANK_YOU')

    const t5 = transitionTillDisplay(t4, { type: 'RESET', atIso: '2026-12-29T09:05:00Z' })
    expect(t5.status).toBe('IDLE')
    expect(t5.items).toEqual([])
    expect(t5.vietQr).toBeNull()
    expect(t5.version).toBe(6)
  })

  it('renders strictly XSS-safe HTML and SVG display cards escaping hostile markup', () => {
    const xssPayload = '<script>alert("xss")</script><img src=x onerror=alert(1)>'
    const base = createTillDisplayState({
      tillId: 'till-02',
      shopName: `${SHOP_NAME} ${xssPayload}`,
      currency: 'VND',
      atIso: '2026-12-29T10:00:00Z',
    })
    const cart = transitionTillDisplay(base, {
      type: 'UPDATE_CART',
      items: [{ name: `Bánh ${xssPayload}`, quantity: 1, unitPriceMinor: 75_000n, lineTotalMinor: 75_000n }],
      atIso: '2026-12-29T10:01:00Z',
    })
    const awaiting = transitionTillDisplay(cart, {
      type: 'REQUEST_VIETQR',
      bankBin: '970422',
      bankName: `Bank " onclick="alert(1)`,
      accountNumber: '88889999',
      accountName: `Owner <svg/onload=alert(1)>`,
      orderReference: 'ORD-XSS-1',
      atIso: '2026-12-29T10:02:00Z',
    })

    const html = renderTillDisplayHtml(awaiting)
    const svg = renderVietQrDisplaySvg(awaiting)

    for (const rendered of [html, svg]) {
      expect(rendered).not.toContain('<script>')
      expect(rendered).not.toContain('<img ')
      expect(rendered).not.toContain('<svg/')
      // Strip safely double-quoted attribute values inside opening tags and prove zero live event handler attributes exist
      const tagsWithoutQuotedValues = (rendered.match(/<[a-z][^>]*>/gi) ?? []).map((tag) =>
        tag.replace(/"[^"]*"/g, '""'),
      )
      for (const tag of tagsWithoutQuotedValues) {
        expect(tag).not.toMatch(/\bon[a-z]+\s*=/i)
      }
      expect(rendered).toContain('&lt;script&gt;')
      expect(rendered).toContain('&lt;img src=x onerror=alert(1)&gt;')
      expect(rendered).toContain('Bank &quot; onclick=&quot;alert(1)')
      expect(rendered).toContain('Owner &lt;svg/onload=alert(1)&gt;')
    }
    expect(html).toContain('data-display-path="/display/till-02"')
    expect(html).toContain(`data-crc16="${awaiting.vietQr!.crc16}"`)
  })
})

describe('pos-hardware: BigInt POS shift cash count & marketplace payout reconciliation', () => {
  it('computes exact BigInt cash drawer expectations, enforces variance manager reasons, and guards tampering', () => {
    // High-value BigInt denomination check (> Number.MAX_SAFE_INTEGER) proves zero float precision loss
    const hugeCount = countCashDenominations([
      { denominationMinor: 500_000n, quantity: 20_000_000_001 },
      { denominationMinor: 1_000n, quantity: 3 },
    ])
    expect(hugeCount.totalMinor).toBe(10_000_000_000_503_000n)
    expect(STANDARD_VND_DENOMINATIONS[0]).toBe(500_000n)

    // Duplicate denomination fails closed
    expect(() =>
      countCashDenominations([
        { denominationMinor: 50_000n, quantity: 2 },
        { denominationMinor: 50_000n, quantity: 1 },
      ]),
    ).toThrow(PosHardwareError)

    // Full shift lifecycle
    let shift = openPosShift({
      shiftId: 'SHIFT-2026-12-29-AM',
      tillId: 'TILL-01',
      cashierId: 'staff-minh-anh',
      currency: 'VND',
      openingDenominations: [
        { denominationMinor: 100_000n, quantity: 10 },
        { denominationMinor: 50_000n, quantity: 10 },
        { denominationMinor: 20_000n, quantity: 25 },
      ],
      openedAtIso: '2026-12-29T07:00:00Z',
    })
    expect(shift.openingFloatMinor).toBe(2_000_000n)

    shift = recordShiftMovement(shift, {
      movementId: 'mov-1',
      type: 'cash_sale',
      amountMinor: 1_450_000n,
      reference: 'HD-101',
      atIso: '2026-12-29T08:15:00Z',
    }).state

    // Exact duplicate movementId is idempotently skipped
    const dup = recordShiftMovement(shift, {
      movementId: 'mov-1',
      type: 'cash_sale',
      amountMinor: 1_450_000n,
      atIso: '2026-12-29T08:15:00Z',
    })
    expect(dup.duplicateSkipped).toBe(true)

    // Tampered movementId with different amount throws MOVEMENT_TAMPERING_CONFLICT
    expect(() =>
      recordShiftMovement(shift, {
        movementId: 'mov-1',
        type: 'cash_sale',
        amountMinor: 1_400_000n,
        atIso: '2026-12-29T08:16:00Z',
      }),
    ).toThrow(PosHardwareError)

    shift = recordShiftMovement(shift, {
      movementId: 'mov-2',
      type: 'cash_refund',
      amountMinor: 150_000n,
      atIso: '2026-12-29T09:00:00Z',
    }).state
    shift = recordShiftMovement(shift, {
      movementId: 'mov-3',
      type: 'cash_payout',
      amountMinor: 300_000n,
      note: 'Mua đá viên & túi giấy',
      atIso: '2026-12-29T10:00:00Z',
    }).state
    // Non-cash VietQR sales do NOT affect expected cash drawer
    shift = recordShiftMovement(shift, {
      movementId: 'mov-4',
      type: 'non_cash_sale',
      amountMinor: 2_800_000n,
      reference: 'VIETQR-BATCH',
      atIso: '2026-12-29T11:00:00Z',
    }).state

    // Expected drawer = 2,000,000 + 1,450,000 - 150,000 - 300,000 = 3,000,000 VND
    // 1. Balanced close
    const balanced = closePosShift(shift, {
      countedDenominations: [{ denominationMinor: 500_000n, quantity: 6 }],
      closedAtIso: '2026-12-29T14:00:00Z',
    })
    expect(balanced.expectedCashDrawerMinor).toBe(3_000_000n)
    expect(balanced.countedCashMinor).toBe(3_000_000n)
    expect(balanced.varianceMinor).toBe(0n)
    expect(balanced.varianceStatus).toBe('BALANCED')
    expect(balanced.managerApprovalRequired).toBe(false)
    expect(balanced.nonCashSalesMinor).toBe(2_800_000n)
    expect(balanced.totalNetSalesMinor).toBe(4_100_000n)

    // Closed shift rejects further movements
    expect(() =>
      recordShiftMovement(balanced.closedShift, {
        movementId: 'mov-late',
        type: 'cash_sale',
        amountMinor: 50_000n,
        atIso: '2026-12-29T14:05:00Z',
      }),
    ).toThrow(PosHardwareError)

    // 2. Short by 50,000 VND > 10,000 VND tolerance WITHOUT manager reason fails closed
    expect(() =>
      closePosShift(shift, {
        countedDenominations: [
          { denominationMinor: 500_000n, quantity: 5 },
          { denominationMinor: 100_000n, quantity: 4 },
          { denominationMinor: 50_000n, quantity: 1 },
        ],
        varianceToleranceMinor: 10_000n,
        closedAtIso: '2026-12-29T14:00:00Z',
      }),
    ).toThrow(PosHardwareError)

    // 3. Same short count WITH manager approval succeeds and preserves exact signed variance
    const shortApproved = closePosShift(shift, {
      countedDenominations: [
        { denominationMinor: 500_000n, quantity: 5 },
        { denominationMinor: 100_000n, quantity: 4 },
        { denominationMinor: 50_000n, quantity: 1 },
      ],
      varianceToleranceMinor: 10_000n,
      managerApproval: {
        managerId: 'mgr-hoang',
        reason: 'Thiếu 50,000d do trả nhầm tiền lẻ đơn HD-101, đã lập biên bản',
      },
      closedAtIso: '2026-12-29T14:00:00Z',
    })
    expect(shortApproved.varianceMinor).toBe(-50_000n)
    expect(shortApproved.varianceStatus).toBe('SHORT')
    expect(shortApproved.managerApprovalRequired).toBe(true)
    expect(shortApproved.managerApproval?.managerId).toBe('mgr-hoang')
    expect(shortApproved.countedCashMinor - shortApproved.varianceMinor).toBe(
      shortApproved.expectedCashDrawerMinor,
    )
  })

  it('reconciles marketplace & carrier COD payouts with BigInt sum conservation and flags all planted discrepancies', () => {
    const report = reconcileMarketplacePayouts({
      reconciledAtIso: '2026-12-29T20:00:00Z',
      orders: [
        // 1. Clean exact match (Shopee)
        {
          orderId: 'ord-1',
          orderRef: 'SHP-1001',
          channel: 'shopee',
          status: 'completed',
          grossMinor: 500_000n,
          expectedFeeMinor: 40_000n,
          expectedNetPayoutMinor: 460_000n,
          currency: 'VND',
        },
        // 2. Underpaid / overcharged platform fee (TikTok Shop)
        {
          orderId: 'ord-2',
          orderRef: 'TTK-2002',
          channel: 'tiktok_shop',
          status: 'completed',
          grossMinor: 800_000n,
          expectedFeeMinor: 56_000n,
          expectedNetPayoutMinor: 744_000n,
          currency: 'VND',
        },
        // 3. Missing payout (Carrier COD)
        {
          orderId: 'ord-3',
          orderRef: 'COD-3003',
          channel: 'carrier_cod',
          status: 'completed',
          grossMinor: 620_000n,
          expectedFeeMinor: 20_000n,
          expectedNetPayoutMinor: 600_000n,
          currency: 'VND',
        },
        // 4. Unresolved return (return_pending)
        {
          orderId: 'ord-4',
          orderRef: 'SHP-4004',
          channel: 'shopee',
          status: 'return_pending',
          grossMinor: 300_000n,
          expectedFeeMinor: 0n,
          expectedNetPayoutMinor: 0n,
          currency: 'VND',
        },
        // 5. Cleanly resolved return (payout + exact clawback = 0)
        {
          orderId: 'ord-5',
          orderRef: 'TTK-5005',
          channel: 'tiktok_shop',
          status: 'returned',
          grossMinor: 250_000n,
          expectedFeeMinor: 0n,
          expectedNetPayoutMinor: 0n,
          currency: 'VND',
        },
        // 6. Cancelled order that erroneously received a payout
        {
          orderId: 'ord-6',
          orderRef: 'POS-6006',
          channel: 'bank_transfer',
          status: 'cancelled',
          grossMinor: 150_000n,
          expectedFeeMinor: 0n,
          expectedNetPayoutMinor: 0n,
          currency: 'VND',
        },
      ],
      settlements: [
        // Exact match for SHP-1001
        {
          settlementId: 'SET-001',
          batchId: 'BATCH-SHP-1229',
          channel: 'shopee',
          orderRef: 'SHP-1001',
          settledGrossMinor: 500_000n,
          deductedFeeMinor: 40_000n,
          netPayoutMinor: 460_000n,
          currency: 'VND',
          settledAtIso: '2026-12-29T18:00:00Z',
        },
        // Planted duplicate settlement reference (same settlementId re-imported)
        {
          settlementId: 'SET-001',
          batchId: 'BATCH-SHP-1229-RETRY',
          channel: 'shopee',
          orderRef: 'SHP-1001',
          settledGrossMinor: 500_000n,
          deductedFeeMinor: 40_000n,
          netPayoutMinor: 460_000n,
          currency: 'VND',
          settledAtIso: '2026-12-29T18:05:00Z',
        },
        // Planted fee overcharge on TTK-2002 (deducted 76,000 instead of 56,000 -> underpaid by 20,000)
        {
          settlementId: 'SET-002',
          batchId: 'BATCH-TTK-1229',
          channel: 'tiktok_shop',
          orderRef: 'TTK-2002',
          settledGrossMinor: 800_000n,
          deductedFeeMinor: 76_000n,
          netPayoutMinor: 724_000n,
          currency: 'VND',
          settledAtIso: '2026-12-29T18:10:00Z',
        },
        // Cleanly offset returned order TTK-5005 (+250,000 then -250,000 clawback)
        {
          settlementId: 'SET-005A',
          batchId: 'BATCH-TTK-1228',
          channel: 'tiktok_shop',
          orderRef: 'TTK-5005',
          settledGrossMinor: 250_000n,
          deductedFeeMinor: 0n,
          netPayoutMinor: 250_000n,
          currency: 'VND',
          settledAtIso: '2026-12-28T18:00:00Z',
        },
        {
          settlementId: 'SET-005B',
          batchId: 'BATCH-TTK-1229',
          channel: 'tiktok_shop',
          orderRef: 'TTK-5005',
          settledGrossMinor: -250_000n,
          deductedFeeMinor: 0n,
          netPayoutMinor: -250_000n,
          currency: 'VND',
          settledAtIso: '2026-12-29T18:12:00Z',
          isReturnAdjustment: true,
        },
        // Planted payout on cancelled order POS-6006
        {
          settlementId: 'SET-006',
          batchId: 'BATCH-BANK-1229',
          channel: 'bank_transfer',
          orderRef: 'POS-6006',
          settledGrossMinor: 150_000n,
          deductedFeeMinor: 0n,
          netPayoutMinor: 150_000n,
          currency: 'VND',
          settledAtIso: '2026-12-29T18:15:00Z',
        },
        // Planted orphan settlement for unknown order
        {
          settlementId: 'SET-999',
          batchId: 'BATCH-COD-1229',
          channel: 'carrier_cod',
          orderRef: 'COD-GHOST-999',
          settledGrossMinor: 110_000n,
          deductedFeeMinor: 10_000n,
          netPayoutMinor: 100_000n,
          currency: 'VND',
          settledAtIso: '2026-12-29T18:20:00Z',
        },
      ],
    })

    // Exact match count & strict BigInt conservation proof
    expect(report.matched).toHaveLength(1)
    expect(report.matched[0]?.orderRef).toBe('SHP-1001')
    expect(report.summary.conservationVerified).toBe(true)

    // Verify all planted discrepancies were caught with exact BigInt deltas
    const byKind = (kind: string) => report.discrepancies.filter((d) => d.kind === kind)
    expect(byKind('FEE_OVERCHARGE_OR_UNDERPAID')).toHaveLength(1)
    expect(byKind('FEE_OVERCHARGE_OR_UNDERPAID')[0]).toMatchObject({
      orderRef: 'TTK-2002',
      feeVarianceMinor: 20_000n,
      payoutVarianceMinor: -20_000n,
    })

    expect(byKind('MISSING_PAYOUT')).toHaveLength(1)
    expect(byKind('MISSING_PAYOUT')[0]).toMatchObject({
      orderRef: 'COD-3003',
      expectedNetMinor: 600_000n,
      payoutVarianceMinor: -600_000n,
    })

    expect(byKind('DUPLICATE_SETTLEMENT_REF')).toHaveLength(1)
    expect(byKind('DUPLICATE_SETTLEMENT_REF')[0]).toMatchObject({
      settlementId: 'SET-001',
      settledNetMinor: 460_000n,
    })

    expect(byKind('UNRESOLVED_RETURN')).toHaveLength(1)
    expect(byKind('UNRESOLVED_RETURN')[0]?.orderRef).toBe('SHP-4004')

    expect(byKind('PAYOUT_ON_CANCELLED_ORDER')).toHaveLength(1)
    expect(byKind('ORPHAN_SETTLEMENT')).toHaveLength(1)

    // Explicit BigInt sum conservation verification
    expect(report.summary.totalExpectedNetMinor).toBe(460_000n + 744_000n + 600_000n)
    expect(
      report.summary.matchedExpectedNetMinor +
        report.summary.discrepancyExpectedNetMinor +
        report.summary.missingPayoutMinor,
    ).toBe(report.summary.totalExpectedNetMinor)
    expect(
      report.summary.matchedSettledNetMinor +
        report.summary.discrepancySettledNetMinor +
        report.summary.duplicateSettledNetMinor +
        report.summary.orphanSettledNetMinor +
        report.summary.cancelledOrderPayoutMinor +
        report.summary.returnRelatedSettledNetMinor,
    ).toBe(report.summary.totalSettledNetMinor)
  })
})
