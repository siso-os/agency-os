import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { detectExportProfile, mapOrderColumns, normalizeHeader } from './columns.ts'
import {
  importSellerOrders,
  importSellerProducts,
  parseDelimited,
  parseMoneyMinorUnits,
} from './import.ts'

describe('integer minor-unit money parser (zero parseFloat drift)', () => {
  it('parses exact integer minor units across SEA and international currencies without floating-point drift', () => {
    expect(parseMoneyMinorUnits('19.99', 'USD')).toEqual({ ok: true, minorUnits: 1999, currency: 'USD', minorDigits: 2 })
    expect(parseMoneyMinorUnits('18.95', 'SGD')).toEqual({ ok: true, minorUnits: 1895, currency: 'SGD', minorDigits: 2 })
    expect(parseMoneyMinorUnits('$1,234.56', 'USD')).toEqual({ ok: true, minorUnits: 123456, currency: 'USD', minorDigits: 2 })
    expect(parseMoneyMinorUnits('1.234,50', 'EUR')).toEqual({ ok: true, minorUnits: 123450, currency: 'EUR', minorDigits: 2 })
    expect(parseMoneyMinorUnits('₫ 1.250.000', 'VND')).toEqual({ ok: true, minorUnits: 1250000, currency: 'VND', minorDigits: 0 })
    expect(parseMoneyMinorUnits('250,000', 'VND')).toEqual({ ok: true, minorUnits: 250000, currency: 'VND', minorDigits: 0 })
    expect(parseMoneyMinorUnits('250000.00', 'VND')).toEqual({ ok: true, minorUnits: 250000, currency: 'VND', minorDigits: 0 })
    expect(parseMoneyMinorUnits('RM 49.90', 'MYR')).toEqual({ ok: true, minorUnits: 4990, currency: 'MYR', minorDigits: 2 })
  })

  it('planted fault: refuses precision overflow, negative amounts, scientific notation, and NaN strings', () => {
    expect(parseMoneyMinorUnits('10.999', 'USD')).toMatchObject({ ok: false, code: 'PRECISION_OVERFLOW' })
    expect(parseMoneyMinorUnits('100.5', 'VND')).toMatchObject({ ok: false, code: 'PRECISION_OVERFLOW' })
    expect(parseMoneyMinorUnits('-12.00', 'USD')).toMatchObject({ ok: false, code: 'NEGATIVE_NOT_ALLOWED' })
    expect(parseMoneyMinorUnits('1e5', 'USD')).toMatchObject({ ok: false, code: 'MALFORMED' })
    expect(parseMoneyMinorUnits('free', 'USD')).toMatchObject({ ok: false, code: 'MALFORMED' })
    expect(parseMoneyMinorUnits('   ', 'USD')).toMatchObject({ ok: false, code: 'EMPTY' })
  })

  it('source guard: import.ts never calls parseFloat', () => {
    const src = readFileSync(fileURLToPath(new URL('./import.ts', import.meta.url)), 'utf8')
    expect(src).not.toMatch(/\bparseFloat\s*\(/)
  })
})

describe('seller-centre CSV/TSV column mapping and import', () => {
  it('imports Shopee CSV exports with BOM, Vietnamese/English headers, and exact minor-unit totals', () => {
    const csv = [
      '\uFEFFOrder ID,SKU Reference No.,Product Name,Quantity,Deal Price,Total Amount,Order Status,Order Creation Date,Tracking Number',
      'SHP-2026-001,LAMP-01,"Desk Lamp, Warm White",2,"250.000","500.000",READY_TO_SHIP,2026-12-28 14:30:00,VNX1001',
      'SHP-2026-002,FAN-09,"Ceiling Fan ""Quiet""",1,"1.450.000","1.450.000",COMPLETED,2026-12-28 15:00:00,VNX1002',
    ].join('\r\n')

    const res = importSellerOrders(csv, { defaultCurrency: 'VND' })
    expect(res.ok).toBe(true)
    expect(res.profile).toBe('shopee')
    expect(res.delimiter).toBe(',')
    expect(res.quarantined).toHaveLength(0)
    expect(res.duplicates).toHaveLength(0)
    expect(res.imported).toEqual([
      {
        rowNumber: 2,
        orderId: 'SHP-2026-001',
        sku: 'LAMP-01',
        productName: 'Desk Lamp, Warm White',
        quantity: 2,
        unitPriceMinor: 250000,
        totalAmountMinor: 500000,
        currency: 'VND',
        status: 'READY_TO_SHIP',
        createdAt: '2026-12-28T14:30:00.000Z',
        trackingCode: 'VNX1001',
      },
      {
        rowNumber: 3,
        orderId: 'SHP-2026-002',
        sku: 'FAN-09',
        productName: 'Ceiling Fan "Quiet"',
        quantity: 1,
        unitPriceMinor: 1450000,
        totalAmountMinor: 1450000,
        currency: 'VND',
        status: 'COMPLETED',
        createdAt: '2026-12-28T15:00:00.000Z',
        trackingCode: 'VNX1002',
      },
    ])
  })

  it('imports TikTok Shop TSV exports and Lazada exports with auto profile detection', () => {
    const tsv = [
      'Order ID\tSeller SKU\tProduct Name\tQuantity\tSKU Unit Original Price\tSKU Subtotal After Discount\tOrder Substatus\tCreated Time',
      'TT-9001\tDRILL-12V\tCompact Drill\t1\t39.95\t39.95\tAwaiting Shipment\t2026-12-29T08:15:00Z',
    ].join('\n')

    const res = importSellerOrders(tsv, { defaultCurrency: 'SGD' })
    expect(res.ok).toBe(true)
    expect(res.profile).toBe('tiktok_shop')
    expect(res.delimiter).toBe('\t')
    expect(res.imported[0]).toMatchObject({
      orderId: 'TT-9001',
      sku: 'DRILL-12V',
      unitPriceMinor: 3995,
      totalAmountMinor: 3995,
      currency: 'SGD',
    })

    expect(
      detectExportProfile(['Order Number', 'Seller SKU', 'Paid Price', 'Quantity']),
    ).toBe('lazada')
    expect(normalizeHeader('Mã đơn hàng')).toBe('ma don hang')
    expect(mapOrderColumns(['Mã đơn hàng', 'Mã SKU', 'Số lượng', 'Đơn giá']).missingRequired).toEqual([])
  })

  it('enforces duplicate order-ID idempotency within a file and across re-imports', () => {
    const csv = [
      'Order ID,Seller SKU,Product Name,Quantity,Unit Price,Order Status',
      'ORD-100,SKU-A,Widget A,1,19.99,PAID',
      'ORD-100,SKU-A,Widget A,1,19.99,PAID',
      'ORD-101,SKU-B,Widget B,2,10.00,PAID',
    ].join('\n')

    const first = importSellerOrders(csv, { defaultCurrency: 'USD' })
    expect(first.imported.map((r) => r.orderId)).toEqual(['ORD-100', 'ORD-101'])
    expect(first.duplicates).toEqual([
      { rowNumber: 3, key: 'ORD-100', reason: 'duplicate_in_file' },
    ])

    // Re-importing the exact same export with already-known order IDs imports ZERO duplicates
    const existing = new Set(first.imported.map((r) => r.orderId))
    const second = importSellerOrders(csv, { defaultCurrency: 'USD', existingOrderIds: existing })
    expect(second.imported).toHaveLength(0)
    expect(second.duplicates).toEqual([
      { rowNumber: 2, key: 'ORD-100', reason: 'already_imported' },
      { rowNumber: 3, key: 'ORD-100', reason: 'already_imported' },
      { rowNumber: 4, key: 'ORD-101', reason: 'already_imported' },
    ])
  })

  it('planted fault: quarantines malformed rows with structured errors while importing valid rows', () => {
    const csv = [
      'Order ID,Seller SKU,Product Name,Quantity,Unit Price,Order Status,Created Time',
      'ORD-OK,SKU-1,Good Item,3,12.50,PAID,2026-12-29T09:00:00Z',
      ',SKU-2,Missing Order ID,1,12.50,PAID,2026-12-29T09:00:00Z',
      'ORD-BAD-QTY,SKU-3,Bad Qty,1.5,12.50,PAID,2026-12-29T09:00:00Z',
      'ORD-BAD-MONEY,SKU-4,Bad Money,1,12.999,PAID,2026-12-29T09:00:00Z',
      'ORD-RAGGED,SKU-5,Too Few Cols,1',
      'ORD-BAD-DATE,SKU-6,Bad Date,1,12.50,PAID,not-a-date',
    ].join('\n')

    const res = importSellerOrders(csv, { defaultCurrency: 'USD' })
    expect(res.ok).toBe(true)
    expect(res.imported).toHaveLength(1)
    expect(res.imported[0]?.orderId).toBe('ORD-OK')
    expect(res.imported[0]?.totalAmountMinor).toBe(3750)

    expect(res.quarantined).toHaveLength(5)
    expect(res.quarantined[0]).toMatchObject({
      rowNumber: 3,
      errors: [{ field: 'orderId', code: 'REQUIRED' }],
    })
    expect(res.quarantined[1]).toMatchObject({
      rowNumber: 4,
      errors: [{ field: 'quantity', code: 'INVALID_QUANTITY' }],
    })
    expect(res.quarantined[2]).toMatchObject({
      rowNumber: 5,
      errors: [{ field: 'unitPrice', code: 'PRECISION_OVERFLOW' }],
    })
    expect(res.quarantined[3]?.errors.some((e) => e.code === 'COLUMN_COUNT_MISMATCH')).toBe(true)
    expect(res.quarantined[4]).toMatchObject({
      rowNumber: 7,
      errors: [{ field: 'createdAt', code: 'INVALID_TIMESTAMP' }],
    })
  })

  it('planted fault: refuses unclosed quotes instead of silently truncating rows', () => {
    const broken = 'Order ID,Seller SKU,Quantity,Unit Price\nORD-1,"Unclosed,1,10.00'
    expect(parseDelimited(broken).ok).toBe(false)
    const res = importSellerOrders(broken, { defaultCurrency: 'USD' })
    expect(res.ok).toBe(false)
    expect(res.parseError).toContain('Unclosed quoted field')
  })

  it('imports Seller Centre product exports with integer prices, stock validation, and SKU deduplication', () => {
    const csv = [
      'Seller SKU,Product Name,Price,Stock,Status,Barcode,Product ID',
      'SKU-10,LED Strip 5M,199.00,25,active,4006381333931,LST-10',
      'SKU-10,LED Strip 5M Dup,199.00,25,active,4006381333931,LST-10',
      'SKU-BAD,Broken Stock,10.00,-5,active,,LST-11',
    ].join('\n')

    const res = importSellerProducts(csv, { defaultCurrency: 'THB' })
    expect(res.ok).toBe(true)
    expect(res.imported).toEqual([
      {
        rowNumber: 2,
        sku: 'SKU-10',
        productName: 'LED Strip 5M',
        priceMinor: 19900,
        currency: 'THB',
        stock: 25,
        status: 'active',
        barcode: '4006381333931',
        listingId: 'LST-10',
      },
    ])
    expect(res.duplicates).toEqual([{ rowNumber: 3, key: 'SKU-10', reason: 'duplicate_in_file' }])
    expect(res.quarantined).toHaveLength(1)
    expect(res.quarantined[0]?.errors[0]?.code).toBe('INVALID_STOCK')
  })
})
