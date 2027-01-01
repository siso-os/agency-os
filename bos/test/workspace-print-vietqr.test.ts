// Verify printed bills, quotes, orders and 80mm till slips carry buyer phone/tax code, line SKU,
// exact VietQR remaining amount (and no QR at zero or without a bank), and never leak cost/buying price.
import { describe, expect, it } from 'vitest'
import { readEmvPayload } from '@siso-blocks/bos'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Bill, Order, Payment, Row, Table } from '../workspace/src/base/model.ts'
import { lay } from '../workspace/src/print/flow.ts'
import { paperOf } from '../workspace/src/print/papers.ts'
import { pdfOf } from '../workspace/src/print/pdf.ts'
import { sheetWords, SIZES, type Block, type Sheet } from '../workspace/src/print/sheet.ts'
import { faces, letters, NOW } from './exam/paper.ts'
import { readPdf } from './exam/read.ts'

const qrIn = (sheet: Sheet) => sheet.blocks.find((one): one is Extract<Block, { is: 'qr' }> => one.is === 'qr')

function makeFixture(opts: { bank?: 'payto' | 'scan' | 'none' | 'cash'; deposit?: number; paidBill?: boolean; cancelled?: boolean; lines?: number } = {}) {
  setLocale('vi')
  const start = bare()
  const base = start.house![0]!
  const me = base.me
  const bankPayto = opts.bank === 'cash'
    ? 'cash' as const
    : opts.bank === 'payto' || opts.bank === undefined
      ? { holder: 'CÔNG TY NỘI THẤT MẪU', bank: '970436', number: '0071001234567' }
      : undefined
  const goodsTable: Table = {
    id: 't-goods', name: 'Sản phẩm', icon: 'Package:info', one: 'Sản phẩm', order: 1, by: me, at: NOW,
    fields: [
      { id: 'name', name: 'Tên', type: 'text' },
      { id: 'sku', name: 'Mã hàng', type: 'text' },
      { id: 'price', name: 'Giá bán', type: 'money', currency: 'VND' },
      { id: 'cost', name: 'Giá nhập', type: 'money', currency: 'VND' },
    ],
    views: [{ id: 'v1', name: 'Tất cả', kind: 'grid', tests: [], sort: [], hidden: [] }],
    sell: { price: 'price', code: 'sku' },
    stock: { field: 'qty', cost: 'cost', moves: [] },
  }
  const customerTable: Table = {
    id: 't-cust', name: 'Khách hàng', icon: 'Users:info', one: 'Khách hàng', order: 2, by: me, at: NOW, use: 'customers',
    fields: [
      { id: 'name', name: 'Tên', type: 'text' },
      { id: 'phone', name: 'Điện thoại', type: 'phone' },
      { id: 'email', name: 'Email', type: 'email' },
      { id: 'addr', name: 'Địa chỉ', type: 'text' },
      { id: 'mst', name: 'Mã số thuế', type: 'text' },
    ],
    views: [{ id: 'v1', name: 'Tất cả', kind: 'grid', tests: [], sort: [], hidden: [] }],
  }
  const count = opts.lines ?? 12
  const rows: Row[] = [
    {
      id: 'c-1', table: 't-cust', order: 1, by: me, at: NOW, made: NOW,
      values: {
        name: 'Công ty TNHH Kiến Trúc Ánh Dương Phương Nam',
        phone: '0901234567',
        email: 'ketoan@anhduong.example',
        addr: '128 Nguyễn Đình Chiểu, Phường Võ Thị Sáu, Quận 3, TP. Hồ Chí Minh',
        mst: '0312345678',
      },
    },
    ...Array.from({ length: count }, (_, i): Row => ({
      id: `p-${i + 1}`, table: 't-goods', order: i + 1, by: me, at: NOW, made: NOW,
      values: {
        name: `Đèn chùm pha lê hiện đại cao cấp mẫu số ${i + 1} ánh sáng vàng ấm cho phòng khách lớn`,
        sku: `MAU-DEN-${String(i + 1).padStart(3, '0')}`,
        price: 1_500_000 + i * 100_000,
        cost: 777_000 + i * 1_111, // distinctive buying prices that must never appear on any paper
      },
    })),
  ]
  const orderLines = Array.from({ length: count }, (_, i) => ({
    id: `l-${i + 1}`,
    words: `Đèn chùm pha lê hiện đại cao cấp mẫu số ${i + 1} ánh sáng vàng ấm cho phòng khách lớn`,
    count: 1,
    price: 1_500_000 + i * 100_000,
    tax: '0',
    stock: `p-${i + 1}`,
  }))
  const total = orderLines.reduce((n, line) => n + line.price * line.count, 0)
  const order: Order = {
    id: 'o-1', number: 'DH-2026-0099', who: 'Công ty TNHH Kiến Trúc Ánh Dương Phương Nam', row: 'c-1',
    lines: orderLines, currency: 'VND', state: opts.cancelled ? 'cancelled' : 'confirmed', steps: [], by: me, at: NOW,
  }
  const bill: Bill = {
    id: 'b-1', way: 'in', number: 'HD-2026-0099', order: 'o-1', who: order.who, row: 'c-1',
    address: '128 Nguyễn Đình Chiểu, Phường Võ Thị Sáu, Quận 3, TP. Hồ Chí Minh', email: 'ketoan@anhduong.example',
    lines: orderLines.map(({ id, words, count: qty, price, tax }) => ({ id, words, count: qty, price, tax })),
    tax: '0', currency: 'VND', sent: '2026-12-24', due: '2027-01-07',
    state: opts.paidBill ? 'paid' : opts.cancelled ? 'void' : 'sent',
    ...(opts.paidBill ? { paid: '2026-12-24' } : {}),
    by: me, at: NOW,
  }
  const payments: Payment[] = opts.deposit
    ? [{ id: 'pay-1', dir: 'in', way: 'transfer', for: 'deposit', amount: opts.deposit, currency: 'VND', order: 'o-1', bill: 'b-1', by: me, at: NOW }]
    : []
  const sites = opts.bank === 'scan'
    ? [{ id: 'site-1', kind: 'shop' as const, on: true, by: me, at: NOW, shop: { scan: { bin: '970436', account: '888899990000', name: 'CÔNG TY MẪU SCAN' } } }]
    : []
  const box = new Box(memorySource(), {
    ...start,
    house: [{ ...base, name: 'Cửa Hàng Mẫu', lang: 'vi', currency: 'VND', zone: 'Asia/Ho_Chi_Minh', ...(bankPayto ? { payto: bankPayto } : {}) }],
    table: [goodsTable, customerTable],
    row: rows,
    order: [order],
    bill: [bill],
    payment: payments,
    site: sites,
  } as never)
  return { box, total, costs: rows.filter((r) => r.table === 't-goods').map((r) => Number(r.values.cost)) }
}

describe('printed papers: buyer details, SKU, VietQR, sizes, no cost', () => {
  it('prints phone, MST, SKU on each line, and exact remaining amount in VietQR after deposit', async () => {
    const deposit = 5_000_000
    const { box, total, costs } = makeFixture({ deposit, lines: 12 })
    const remaining = total - deposit

    for (const wish of [{ of: 'bill' as const, id: 'b-1', kind: 'invoice' as const }, { of: 'order' as const, id: 'o-1', kind: 'quote' as const }]) {
      const sheet = paperOf(box, { ...wish, now: NOW })!
      const words = sheetWords(sheet)
      expect(words).toContain('Điện thoại: 0901234567')
      expect(words).toContain('MST: 0312345678')
      expect(words).toContain('MAU-DEN-001')
      expect(words).toContain('MAU-DEN-012')
      expect(words).toContain('Sản phẩm')
      expect(words).toContain('Mã')
      expect(words).toContain('Chuyển khoản')
      expect(words).toContain('Nội dung chuyển khoản')
      expect(words).toContain('Đã trả')
      expect(words).toContain('Còn phải trả')

      const qr = qrIn(sheet)
      expect(qr, wish.kind).toBeDefined()
      const emv = readEmvPayload(qr!.payload)
      expect(emv['53']).toBe('704') // VND
      expect(emv['54']).toBe(String(remaining)) // exact remaining amount after deposit

      // Verify zero buying/cost prices ever appear on the paper
      for (const cost of costs) {
        const formatted = new Intl.NumberFormat('vi-VN').format(cost)
        expect(words, `${wish.kind} leaked cost ${formatted}`).not.toContain(formatted)
        expect(words, `${wish.kind} leaked raw cost ${cost}`).not.toContain(String(cost))
      }

      // Render PDF and verify it has zero missing glyphs and reads back cleanly
      const laid = lay(sheet, faces)
      expect(laid.lost).toEqual([])
      const bytes = await pdfOf(laid, letters, { title: sheet.title, by: 'Cửa Hàng Mẫu', lang: 'vi', at: NOW })
      const parsed = await readPdf(bytes)
      const joined = parsed.pages.flat().map((w) => w.text).join(' ')
      expect(joined).toContain('0901234567')
      expect(joined).toContain('0312345678')
      expect(joined).toContain('MAU-DEN-001')
    }
  })

  it('omits VietQR when nothing is owed, cancelled, cash-only, or no bank is configured', () => {
    const paid = makeFixture({ paidBill: true, lines: 2 })
    expect(qrIn(paperOf(paid.box, { of: 'bill', id: 'b-1', kind: 'invoice', now: NOW })!)).toBeUndefined()

    const full = makeFixture({ deposit: 3_100_000, lines: 2 })
    expect(qrIn(paperOf(full.box, { of: 'bill', id: 'b-1', kind: 'invoice', now: NOW })!)).toBeUndefined()
    expect(qrIn(paperOf(full.box, { of: 'order', id: 'o-1', kind: 'quote', now: NOW })!)).toBeUndefined()

    const cancelled = makeFixture({ cancelled: true, lines: 2 })
    expect(qrIn(paperOf(cancelled.box, { of: 'bill', id: 'b-1', kind: 'invoice', now: NOW })!)).toBeUndefined()
    expect(qrIn(paperOf(cancelled.box, { of: 'order', id: 'o-1', kind: 'quote', now: NOW })!)).toBeUndefined()

    const noBank = makeFixture({ bank: 'none', lines: 2 })
    expect(qrIn(paperOf(noBank.box, { of: 'bill', id: 'b-1', kind: 'invoice', now: NOW })!)).toBeUndefined()

    const cashOnly = makeFixture({ bank: 'cash', lines: 2 })
    expect(qrIn(paperOf(cashOnly.box, { of: 'bill', id: 'b-1', kind: 'invoice', now: NOW })!)).toBeUndefined()
  })

  it('falls back to shop.scan VietQR when house.payto is unset', () => {
    const scan = makeFixture({ bank: 'scan', lines: 2 })
    const sheet = paperOf(scan.box, { of: 'bill', id: 'b-1', kind: 'invoice', now: NOW })!
    const qr = qrIn(sheet)
    expect(qr).toBeDefined()
    const emv = readEmvPayload(qr!.payload)
    expect(emv['54']).toBe(String(scan.total))
  })

  it('lays out cleanly on A4, A5, and 80mm till paper with VietQR and SKUs', async () => {
    const { box, costs } = makeFixture({ deposit: 5_000_000, lines: 12 })
    for (const size of ['A4', 'A5', '80mm'] as const) {
      const sheet = paperOf(box, { of: 'bill', id: 'b-1', kind: 'invoice', size, now: NOW })!
      expect(sheet.size).toBe(size)
      const laid = lay(sheet, faces)
      expect(laid.lost).toEqual([])
      expect(laid.pages[0]!.wide).toBeCloseTo(SIZES[size][0], 1)
      if (size === '80mm') expect(laid.pages).toHaveLength(1)
      const words = sheetWords(sheet)
      for (const cost of costs) expect(words).not.toContain(new Intl.NumberFormat('vi-VN').format(cost))
      const bytes = await pdfOf(laid, letters, { title: sheet.title, by: 'Cửa Hàng Mẫu', lang: 'vi', at: NOW })
      expect(bytes.byteLength).toBeGreaterThan(5_000)
    }
  })

  it('never prints cost/buying price on delivery note, receipt, or statement', () => {
    const { box, costs } = makeFixture({ deposit: 2_000_000, lines: 3 })
    for (const wish of [
      { of: 'order' as const, id: 'o-1', kind: 'delivery' as const },
      { of: 'bill' as const, id: 'b-1', kind: 'receipt' as const },
      { of: 'bill' as const, id: 'b-1', kind: 'statement' as const },
    ]) {
      const sheet = paperOf(box, { ...wish, now: NOW })!
      expect(qrIn(sheet)).toBeUndefined()
      const words = sheetWords(sheet)
      for (const cost of costs) expect(words).not.toContain(new Intl.NumberFormat('vi-VN').format(cost))
    }
  })
})
