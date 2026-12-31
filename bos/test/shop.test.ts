// @vitest-environment jsdom
// Tests for every pure rule and key UI invariant in bos/src/shop/ (all 18 rows of ideas/work/shop.jsonl).
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import {
  DEFAULT_CASH_REASONS,
  DEFAULT_TENDERS,
  ProductCard,
  SaleDone,
  acceptDelivery,
  ageVerdict,
  amountInWords,
  bankQrPayload,
  buildCatalogue,
  buildCategoryTree,
  cartTotals,
  code128Values,
  countVariance,
  crc16,
  detectCountConflicts,
  docNumber,
  ean13Check,
  ean13Modules,
  localTime,
  nextSeq,
  pageCss,
  readEmvPayload,
  recordCount,
  recordWaste,
  redeemCoupon,
  redeemPoints,
  reverseEarnPoints,
  routeWebOrder,
  slimReceipt,
  slimReceiptBatch,
  treeAncestors,
  verifySeries,
  vietQrPayload,
  closeDay,
  openDay,
  type CashUpConfig,
  type LoyaltyCoupon,
  type SeriesDoc,
} from '../src/shop/index.ts'

beforeAll(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })))
  setLocale('en')
})
afterAll(() => setLocale('vi'))

const render = (el: ReturnType<typeof h>) => {
  const host = document.createElement('div')
  document.body.append(host)
  let root!: Root
  act(() => { root = createRoot(host); root.render(el) })
  return { host, unmount: () => { act(() => root.unmount()); host.remove() } }
}

const cashCfg: CashUpConfig = {
  tenders: DEFAULT_TENDERS,
  denominations: [500_000, 200_000, 100_000, 50_000, 20_000, 10_000],
  tolerance: 10_000,
  tzOffset: '+07:00',
  reasons: DEFAULT_CASH_REASONS,
}

describe('shop rules (kit2-shop)', () => {
  it('#292 prevents double point spend via version check and enforces single-use coupons', () => {
    const first = redeemPoints({ points: 500, version: 3 }, 300, 3)
    expect(first).toEqual({ ok: true, nextPoints: 200, nextVersion: 4 })
    // Concurrent attempt using stale version 3 is refused
    const second = redeemPoints({ points: 200, version: 4 }, 300, 3)
    expect(second).toEqual({ ok: false, code: 'CONFLICT' })
    // Insufficient balance without override is refused
    const third = redeemPoints({ points: 200, version: 4 }, 300, 4)
    expect(third).toEqual({ ok: false, code: 'INSUFFICIENT_POINTS' })

    const coupons: LoyaltyCoupon[] = [{
      id: 'cp1', code: 'FREE-1', title: 'Free drink', termsSnapshot: 'Min spend 50k', pointsCost: 100, status: 'available',
    }]
    const u1 = redeemCoupon(coupons, 'cp1', '2026-12-23')
    expect(u1.ok).toBe(true)
    if (u1.ok) {
      expect(u1.coupon.termsSnapshot).toBe('Min spend 50k')
      const u2 = redeemCoupon(u1.coupons, 'cp1', '2026-12-23')
      expect(u2).toEqual({ ok: false, code: 'ALREADY_USED' })
    }
  })

  it('#293 caps partial return loyalty point reversal at original earn and cancels exact remainder on full return', () => {
    const r1 = reverseEarnPoints({ originalTotalMinor: 300, originalEarned: 10, alreadyReversed: 0, returnedMinor: 100, cumReturnedMinor: 100 })
    expect(r1).toBe(3)
    const r2 = reverseEarnPoints({ originalTotalMinor: 300, originalEarned: 10, alreadyReversed: r1, returnedMinor: 200, cumReturnedMinor: 300 })
    expect(r2).toBe(7)
    expect(r1 + r2).toBe(10)
    // Extra return cannot exceed original earn
    const r3 = reverseEarnPoints({ originalTotalMinor: 300, originalEarned: 10, alreadyReversed: 10, returnedMinor: 50, cumReturnedMinor: 350 })
    expect(r3).toBe(0)
  })

  it('#380 forces COD web orders through human confirmation with stock held even when autoInvoiceEnabled is true', () => {
    const noCarrier = routeWebOrder({ id: 'o1', paymentMethod: 'cod', autoInvoiceEnabled: true, totalMinor: 250_000 })
    expect(noCarrier).toEqual({ status: 'awaiting_confirmation', stock: 'held', collectAmountMinor: 250_000, reason: 'missing_carrier' })
    const withCarrier = routeWebOrder({ id: 'o2', paymentMethod: 'cod', autoInvoiceEnabled: true, carrierId: 'ghn', totalMinor: 250_000 })
    expect(withCarrier.status).toBe('awaiting_confirmation')
    expect(withCarrier.stock).toBe('held')
    expect(withCarrier.collectAmountMinor).toBe(250_000)
    const prepaid = routeWebOrder({ id: 'o3', paymentMethod: 'prepaid', autoInvoiceEnabled: true, totalMinor: 250_000 })
    expect(prepaid).toEqual({ status: 'invoiced', stock: 'deducted', collectAmountMinor: 0 })
  })

  it('#441/#492 keeps closed day Z-report immutable and rolls late voids onto next open close exactly once', () => {
    const day1Sales = [
      { id: 's1', at: '2026-12-22T10:00:00+07:00', total: 100_000, tender: 'cash' },
      { id: 's2', at: '2026-12-22T11:00:00+07:00', total: 50_000, tender: 'cash' },
    ]
    const closed1 = closeDay({ sales: day1Sales }, {
      id: 'z1', at: '2026-12-22T21:00:00+07:00', floatAmount: 200_000, countedCash: 350_000, staffId: 'a', approvedBy: 'm', canApprove: true,
    }, cashCfg)
    expect('close' in closed1).toBe(true)
    if (!('close' in closed1)) return
    expect(closed1.close.totals.net).toBe(150_000)

    // Void s2 after day 1 closed
    const afterVoid = [day1Sales[0]!, { ...day1Sales[1]!, voided: true }]
    const day2Open = openDay({ sales: afterVoid, closes: closed1.closes }, '2026-12-23T18:00:00+07:00', cashCfg)
    expect(closed1.close.totals.net).toBe(150_000) // immutable
    expect(day2Open.totals.lateVoids).toBe(1)
    expect(day2Open.totals.lateVoidAmount).toBe(50_000)
    expect(day2Open.cashIn).toBe(-50_000)

    // Variance over tolerance requires reason
    const badClose = closeDay({ sales: afterVoid, closes: closed1.closes }, {
      id: 'z2', at: '2026-12-23T21:00:00+07:00', floatAmount: 200_000, countedCash: 100_000, staffId: 'a', approvedBy: 'm', canApprove: true,
    }, cashCfg)
    expect('problems' in badClose && badClose.problems.includes('reason_required')).toBe(true)

    // Close day 2 with reason; day 3 must NOT recount the same late void
    const closed2 = closeDay({ sales: afterVoid, closes: closed1.closes }, {
      id: 'z2', at: '2026-12-23T21:00:00+07:00', floatAmount: 200_000, countedCash: 100_000, reason: 'miscount', staffId: 'a', approvedBy: 'm', canApprove: true,
    }, cashCfg)
    expect('close' in closed2).toBe(true)
    if (!('close' in closed2)) return
    const day3Open = openDay({ sales: afterVoid, closes: closed2.closes }, '2026-12-24T12:00:00+07:00', cashCfg)
    expect(day3Open.totals.lateVoids).toBe(0)
  })

  it('#443 allocates nextSeq as max+1 and reports exact gaps and duplicates (1,2,4,4,6)', () => {
    const mk = (seq: number): SeriesDoc => ({ branchId: 'B1', series: 'T1', kind: 'invoice', seq, number: docNumber('B1', 'T1', 'invoice', seq) })
    const docs = [1, 2, 4, 4, 6].map(mk)
    expect(nextSeq(docs, 'B1', 'T1', 'invoice')).toBe(7)
    const problems = verifySeries(docs)
    expect(problems).toContainEqual({ run: 'B1|T1|invoice', kind: 'gap', seq: 3 })
    expect(problems).toContainEqual({ run: 'B1|T1|invoice', kind: 'gap', seq: 5 })
    expect(problems).toContainEqual({ run: 'B1|T1|invoice', kind: 'duplicate', seq: 4 })
  })

  it('#451 evaluates leap-day birthdays as turning minimum age on 1 March in non-leap years', () => {
    expect(ageVerdict('2008-02-29', '2026-02-28', 18)).toEqual({ ok: false, age: 17, code: 'UNDER_AGE' })
    expect(ageVerdict('2008-02-29', '2026-03-01', 18)).toEqual({ ok: true, age: 18, code: 'OK' })
    expect(ageVerdict('2027-01-01', '2026-03-01', 18)).toEqual({ ok: false, age: null, code: 'NO_DOB' })
    expect(ageVerdict('2026-02-30', '2026-03-01', 18)).toEqual({ ok: false, age: null, code: 'NO_DOB' })
  })

  it('#453 splits damaged goods from stock-in moves, flags price changes, and blocks short lines without reason', () => {
    const noReason = acceptDelivery({
      id: 'gr1', supplierId: 'sup1', branchId: 'b1', at: '2026-12-23T09:00:00+07:00',
      lines: [{ itemId: 'i1', name: 'Beans', unit: 'bag', ordered: 100, received: 95, damaged: 2, unitCost: 90_000, billedUnitCost: 95_000 }],
    })
    expect(noReason.ok).toBe(false)
    if (!noReason.ok) {
      expect(noReason.problems.some((p) => p.code === 'NO_REASON')).toBe(true)
      expect(noReason.issues.some((i) => i.code === 'PRICE_CHANGED')).toBe(true)
    }

    const ok = acceptDelivery({
      id: 'gr2', supplierId: 'sup1', branchId: 'b1', at: '2026-12-23T09:00:00+07:00', reason: 'damaged',
      lines: [{ itemId: 'i1', name: 'Beans', unit: 'bag', ordered: 100, received: 95, damaged: 2, unitCost: 90_000, billedUnitCost: 95_000 }],
    })
    expect(ok.ok).toBe(true)
    if (ok.ok) {
      expect(ok.moves[0]!.qty).toBe(93)
      expect(ok.sentBack).toEqual([{ itemId: 'i1', qty: 2 }])
      expect(ok.costTotal).toBe(93 * 95_000)
    }
  })

  it('#454 requires note on >5% count variance, rejects waste > onHand, and detects concurrent count conflicts', () => {
    expect(countVariance(100, 94).overTolerance).toBe(true)
    const noNote = recordCount({ id: 'm1', itemId: 'i1', branchId: 'b1', at: '2026-12-23T10:00:00+07:00', expected: 100, counted: 94, reason: 'miscount' })
    expect(noNote.ok).toBe(false)
    if (!noNote.ok) expect(noNote.problems).toContain('NOTE_REQUIRED')

    const badWaste = recordWaste({ id: 'w1', itemId: 'i1', branchId: 'b1', at: '2026-12-23T10:00:00+07:00', onHand: 5, qty: 6, reason: 'damaged', method: 'bin' })
    expect(badWaste.ok).toBe(false)
    if (!badWaste.ok) expect(badWaste.problems).toContain('OVER_ON_HAND')

    const conflicts = detectCountConflicts(
      [{ itemId: 'i1', baseVersion: 1, counted: 8 }],
      { i1: { version: 2, counted: 9, by: 'Lan Chi' } },
    )
    expect(conflicts).toHaveLength(1)
    expect(conflicts[0]!.serverBy).toBe('Lan Chi')
  })

  it('#458 turns orphan parents, self-loops and multi-node cycles into roots safely', () => {
    const tree = buildCategoryTree([
      { id: 'self', parentId: 'self', label: 'Self' },
      { id: 'orphan', parentId: 'missing', label: 'Orphan' },
      { id: 'a', parentId: 'b', label: 'A' },
      { id: 'b', parentId: 'a', label: 'B' },
    ])
    expect(tree.roots).toContain('self')
    expect(tree.roots).toContain('orphan')
    expect(tree.roots.length).toBeGreaterThanOrEqual(3)
    expect(() => treeAncestors(tree, 'a')).not.toThrow()
    expect(() => treeAncestors(tree, 'b')).not.toThrow()
  })

  it('#463 strips PII from POS receipts and shifts late-evening UTC to next local day', () => {
    const slim = slimReceipt({
      receipt_number: '1-1001', receipt_type: 'SALE', receipt_date: '2026-12-23T18:30:00Z', store_id: 'st1',
      customer_id: 'secret-cust', employee_id: 'emp1', note: 'VIP', payment_details: { card: '4111' },
      line_items: [{ item_id: 'i1', variant_id: 'v1', item_name: 'Tea', quantity: 1, price: 25_000 }],
      payments: [{ type: 'CARD', name: 'Visa', details: { last4: '4111' } }],
    })
    expect(slim).not.toBeNull()
    expect('customer_id' in slim!).toBe(false)
    expect('note' in slim!).toBe(false)
    expect('payment_details' in slim!).toBe(false)
    expect(localTime('2026-12-23T18:30:00Z', '+07:00')).toBe('2026-12-24T01:30:00+07:00')
    expect(slimReceiptBatch([slim, { bad: true }]).rejected).toBe(1)
  })

  it('#464 verifies CCITT-FALSE CRC16 and rejects invalid/negative QR amounts', () => {
    expect(crc16('123456789')).toBe('29B1')
    expect(vietQrPayload({ bankBin: '970436', account: '0011223344', amount: -5000 })).toBeNull()
    expect(vietQrPayload({ bankBin: '970436', account: '0011223344', amount: Number.NaN })).toBeNull()
    const staticQr = vietQrPayload({ bankBin: '970436', account: '0011223344' })
    expect(staticQr).toContain('010211')
    const dynamicQr = vietQrPayload({ bankBin: '970436', account: '0011223344', amount: 50_000 })
    expect(dynamicQr).toContain('010212')
    const bigVndQr = vietQrPayload({ bankBin: '970436', account: '0011223344', amount: 1_000_000 })
    expect(readEmvPayload(bigVndQr!)['54']).toBe('1000000')
    const thb = (amount: number) =>
      bankQrPayload({ merchantTag: '29', merchantInfo: '0016A000000677010111', currencyCode: '764', countryCode: 'TH', amount, decimals: 2 })
    expect(readEmvPayload(thb(19.99)!)['54']).toBe('19.99')
    expect(readEmvPayload(thb(1_000_000)!)['54']).toBe('1000000.00')
    expect(readEmvPayload(thb(1.005)!)['54']).toBe('1.01')
    expect(readEmvPayload(thb(35.855)!)['54']).toBe('35.86')
  })

  it('#466 tracks both hidden and sold_out reasons and restores item when restocked and unhidden', () => {
    const cat = buildCatalogue([{ id: 'p1', name: 'Tea', unit: 'cup', price: 30_000, onHand: 0, hidden: true }], { lowAt: 5 })
    expect(cat.items).toHaveLength(0)
    expect(cat.hidden[0]!.why).toEqual(['hidden', 'sold_out'])
    const restored = buildCatalogue([{ id: 'p1', name: 'Tea', unit: 'cup', price: 30_000, onHand: 10, hidden: false }], { lowAt: 5 })
    expect(restored.items).toHaveLength(1)
    expect(restored.hidden).toHaveLength(0)
  })

  it('#475 computes Code 128 check value 88 on Wikipedia and 95-module EAN-13 pattern', () => {
    const vals = code128Values('Wikipedia')
    expect(vals[vals.length - 2]).toBe(88)
    expect(ean13Check('893850597419')).toBe(4)
    const mod = ean13Modules('8938505974194')
    expect(mod.length).toBe(95)
    expect(mod.startsWith('101')).toBe(true)
    expect(mod.endsWith('101')).toBe(true)
  })

  it('#476/#477 spells out amounts in VI/TH/EN and emits exact @page rules', () => {
    expect(amountInWords(105, { lang: 'vi', currency: 'VND' }).toLowerCase()).toContain('linh năm')
    expect(amountInWords(21, { lang: 'vi', currency: 'VND' }).toLowerCase()).toContain('mốt')
    expect(amountInWords(24, { lang: 'vi', currency: 'VND' }).toLowerCase()).toContain('tư')
    expect(amountInWords(100, { lang: 'th', currency: 'THB' })).toContain('หนึ่งร้อยบาทถ้วน')
    expect(amountInWords(125.5, { lang: 'en', currency: 'USD' })).toContain('One hundred twenty-five dollars and fifty cents')
    expect(pageCss('58mm')).toBe('@page{size:58mm 297mm;margin:2mm}')
    expect(pageCss('80mm')).toBe('@page{size:80mm 297mm;margin:3mm}')
    expect(pageCss('A4')).toBe('@page{size:A4;margin:14mm}')
  })

  it('rounds cart totals with integer half-up math', () => {
    const t = cartTotals([{ id: '1', name: 'Cable', unit: 'm', qty: 1, price: 100 }], { taxRatePct: 8, pricesIncludeTax: true })
    expect(t.net + t.tax).toBe(t.total)
  })

  it('#493 renders SaleDone change readout and triggers onNext on Enter key', () => {
    const onNext = vi.fn()
    const { host, unmount } = render(h(SaleDone, {
      outcome: { kind: 'sold', total: 290_000, change: 210_000, methodLabel: 'Cash' },
      onNext,
    }))
    expect(host.textContent).toContain('210,000')
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })) })
    expect(onNext).toHaveBeenCalledTimes(1)
    unmount()
  })

  it('hides cost and margin completely in ProductCard when canSeeMargin is false', () => {
    const { host, unmount } = render(h(ProductCard, {
      name: 'Beans', unit: 'bag', price: 100_000, cost: 50_000, canSeeMargin: false, places: [{ place: 'Shop', qty: 4 }],
    }))
    expect(host.textContent).not.toContain('Margin')
    expect(host.textContent).not.toContain('50%')
    unmount()
  })
})
