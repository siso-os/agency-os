// origin: siso build (x50-bank). Every edge case of the money components (made-up data, core/fixtures.ts).
import { useState } from 'react'
import { defineDemo, w } from '../core/types.ts'
import { HUGE, HUGER, LONG_NAME, NEGATIVE, RTL_NAME, DAY, many } from '../core/fixtures.ts'
import { CashTender, type CashTenderProps } from './cash-tender.tsx'
import { PriceTiers, type PriceTier, type PriceTiersProps } from './price-tiers.tsx'
import { MarginBadge, type MarginBadgeProps } from './margin-badge.tsx'
import { FxAmount, type FxAmountProps } from './fx-amount.tsx'
import { PaymentProgress, type PaymentProgressProps } from './payment-progress.tsx'

const retry = () => {}

const tender: CashTenderProps = { due: 1_285_000, tendered: 1_300_000, onRetry: retry }
const cashTender = defineDemo<CashTenderProps>({
  id: 'cash-tender',
  Component: CashTender,
  Live: function LiveTender({ base }) {
    const [given, setGiven] = useState(base.tendered)
    return <CashTender {...base} tendered={given} onTenderedChange={setGiven} />
  },
  cases: () => ({
    ready: tender,
    loading: { ...tender, status: 'loading' },
    empty: { ...tender, tendered: null },
    error: { ...tender, status: 'error', why: w('Máy chủ không trả lời (mã 503).', 'The server did not answer (503).') },
    stale: { ...tender, status: 'stale', why: w('Giỏ hàng chưa đồng bộ 5 phút.', 'The cart has not synced for 5 minutes.') },
    offline: { ...tender, status: 'offline' },
    forbidden: { ...tender, status: 'forbidden', why: w('Chỉ thu ngân có ca mở được thu tiền.', 'Only a cashier with an open shift can take cash.') },
    readOnly: { ...tender, readOnly: true },
    longText: { ...tender, due: 999_999_999_999, tendered: 999_999_999_999 },
    huge: { ...tender, due: HUGE, tendered: 990_000_000_000 },
    negative: { ...tender, due: NEGATIVE, tendered: null },
    zero: { ...tender, due: 0, tendered: null },
    manyItems: { ...tender, due: 7_777_777, tendered: 7_000_000, quick: [7_780_000, 7_800_000, 8_000_000, 10_000_000] },
    rtl: tender,
    narrow: { ...tender, tendered: 1_200_000 },
  }),
})

const TIERS: PriceTier[] = [
  { id: 'le', name: 'Giá lẻ', price: 450_000 },
  { id: 'si', name: 'Giá sỉ', price: 405_000, minQty: 10 },
  { id: 'dl1', name: 'Đại lý cấp 1', price: 382_500, minQty: 50 },
  { id: 'dl2', name: 'Đại lý cấp 2', price: 360_000, minQty: 200 },
]
const tiers: PriceTiersProps = { tiers: TIERS, currentId: 'si', unit: 'cái', onRetry: retry }
const priceTiers = defineDemo<PriceTiersProps>({
  id: 'price-tiers',
  Component: PriceTiers,
  cases: () => ({
    ready: tiers,
    loading: { ...tiers, status: 'loading' },
    empty: { ...tiers, tiers: [], why: w('Sản phẩm mới, chưa đặt giá. Vào Bảng giá để thêm.', 'New product, no price yet. Add one in Price list.') },
    error: { ...tiers, status: 'error' },
    stale: { ...tiers, status: 'stale', why: w('Bảng giá cập nhật lúc 08:00.', 'Price list from 08:00.') },
    offline: { ...tiers, status: 'offline' },
    forbidden: { ...tiers, status: 'forbidden' },
    readOnly: { ...tiers, readOnly: true },
    longText: { ...tiers, tiers: [{ ...TIERS[0]!, name: LONG_NAME }, ...TIERS.slice(1)] },
    huge: { ...tiers, tiers: TIERS.map((tier, i) => ({ ...tier, price: HUGE - i * 1_000_000_000 })), unit: 'lô' },
    negative: { ...tiers, cost: 390_000, currentId: 'dl2' },
    zero: { ...tiers, tiers: [{ id: 'free', name: 'Hàng tặng', price: 0 }, ...TIERS.slice(1)], base: 450_000 },
    manyItems: { ...tiers, tiers: many(10_000, (i) => ({ id: `q${i}`, name: `Mức ${i + 1}`, price: 450_000 - i * 10, minQty: (i + 1) * 5 })) },
    rtl: { ...tiers, tiers: [{ ...TIERS[0]!, name: RTL_NAME }, ...TIERS.slice(1)] },
    narrow: tiers,
  }),
})

const margin: MarginBadgeProps = { price: 450_000, cost: 310_000, onRetry: retry }
const marginBadge = defineDemo<MarginBadgeProps>({
  id: 'margin-badge',
  Component: MarginBadge,
  cases: () => ({
    ready: margin,
    loading: { ...margin, status: 'loading' },
    empty: { ...margin, cost: null },
    error: { ...margin, status: 'error' },
    stale: { ...margin, status: 'stale', why: w('Giá vốn của lô trước.', 'Cost from the previous lot.') },
    offline: { ...margin, status: 'offline' },
    forbidden: { ...margin, hidden: true },
    readOnly: { ...margin, readOnly: true },
    longText: { ...margin, unit: 'bộ nồi chảo inox ba lớp' },
    huge: { ...margin, price: HUGE, cost: 900_000_000_000 },
    negative: { ...margin, price: 300_000, cost: 345_000 },
    zero: { ...margin, price: 0, cost: 0 },
    manyItems: { ...margin, price: 450_000, cost: 420_000 },
    rtl: margin,
    narrow: margin,
  }),
})

const fx: FxAmountProps = { amount: 12_480.5, currency: 'USD', rate: 25_410, rateDate: DAY, onRetry: retry }
const fxAmount = defineDemo<FxAmountProps>({
  id: 'fx-amount',
  Component: FxAmount,
  cases: () => ({
    ready: fx,
    loading: { ...fx, status: 'loading' },
    empty: { ...fx, rate: null },
    error: { ...fx, status: 'error' },
    stale: { ...fx, status: 'stale', why: w('Tỷ giá 3 ngày trước.', 'Rate from 3 days ago.'), rateDate: '2026-11-06' },
    offline: { ...fx, status: 'offline' },
    forbidden: { ...fx, status: 'forbidden' },
    readOnly: { ...fx, readOnly: true },
    longText: { ...fx, currency: 'CNY', amount: 88_888_888.88, rate: 3_560 },
    huge: { ...fx, amount: 38_000_000, rate: 25_410 },
    negative: { ...fx, amount: -1_250.75 },
    zero: { ...fx, amount: 0 },
    manyItems: { ...fx, currency: 'EUR', rate: 27_380 },
    rtl: fx,
    narrow: fx,
  }),
})

const pay: PaymentProgressProps = { total: 48_500_000, paid: 20_000_000, dueDate: '2026-11-20', today: DAY, onRetry: retry }
const paymentProgress = defineDemo<PaymentProgressProps>({
  id: 'payment-progress',
  Component: PaymentProgress,
  cases: () => ({
    ready: pay,
    loading: { ...pay, status: 'loading' },
    empty: { ...pay, status: 'empty', why: w('Hoá đơn chưa có khoản thanh toán nào.', 'No payment on this invoice yet.') },
    error: { ...pay, status: 'error' },
    stale: { ...pay, status: 'stale', why: w('Sổ quỹ đồng bộ lúc 07:45.', 'Cash book synced at 07:45.') },
    offline: { ...pay, status: 'offline' },
    forbidden: { ...pay, status: 'forbidden' },
    readOnly: { ...pay, readOnly: true },
    longText: { ...pay, total: 999_999_999_999, paid: 123_456_789_012 },
    huge: { ...pay, total: HUGER, paid: HUGE },
    negative: { ...pay, total: NEGATIVE, paid: 0 },
    zero: { ...pay, total: 0, paid: 0 },
    manyItems: { ...pay, paid: 50_000_000 },
    rtl: { ...pay, dueDate: '2026-11-01' },
    narrow: { ...pay, dueDate: '2026-11-01' },
  }),
})

export const MONEY_DEMOS = [cashTender, priceTiers, marginBadge, fxAmount, paymentProgress]
