// origin: siso build (x50-bank). Every edge case of the stock components (made-up data, core/fixtures.ts).
import { useState } from 'react'
import { defineDemo, w } from '../core/types.ts'
import { DAY, HUGE, LONG_NAME, RTL_NAME, many } from '../core/fixtures.ts'
import { StockQty, type StockQtyProps, type StockUnit } from './stock-qty.tsx'
import { LotChip, type LotChipProps } from './lot-chip.tsx'
import { LowStockBadge, type LowStockBadgeProps } from './low-stock-badge.tsx'
import { WarehousePicker, type Warehouse, type WarehousePickerProps } from './warehouse-picker.tsx'
import { BrandMark, type BrandMarkProps } from './brand-mark.tsx'

const retry = () => {}

const UNITS = (): StockUnit[] => [{ name: w('thùng', 'box'), per: 12 }, { name: w('cái', 'pc'), per: 1 }]
const stockQty = defineDemo<StockQtyProps>({
  id: 'stock-qty',
  Component: StockQty,
  cases: () => {
    const base: StockQtyProps = { qty: 40, units: UNITS(), onRetry: retry }
    return {
      ready: base,
      loading: { ...base, status: 'loading' },
      empty: { ...base, status: 'empty', why: w('Sản phẩm chưa nhập kho lần nào.', 'Never received into stock.') },
      error: { ...base, status: 'error' },
      stale: { ...base, status: 'stale', why: w('Kiểm kho lần cuối hôm qua.', 'Last counted yesterday.') },
      offline: { ...base, status: 'offline' },
      forbidden: { ...base, status: 'forbidden' },
      readOnly: { ...base, readOnly: true },
      longText: { ...base, units: [{ name: w('thùng carton lớn 24 hộp', 'large carton of 24 packs'), per: 24 }, { name: w('hộp quà tặng', 'gift box'), per: 1 }], qty: 53 },
      huge: { ...base, qty: HUGE, units: [{ name: w('container', 'container'), per: 1_000_000 }, ...UNITS()] },
      negative: { ...base, qty: -15 },
      zero: { ...base, qty: 0 },
      manyItems: { ...base, qty: 1_234, units: [{ name: w('pallet', 'pallet'), per: 480 }, { name: w('thùng', 'box'), per: 24 }, { name: w('lốc', 'pack'), per: 6 }, { name: w('cái', 'pc'), per: 1 }] },
      rtl: { ...base, units: [{ name: 'صندوق', per: 12 }, { name: 'قطعة', per: 1 }] },
      narrow: base,
    }
  },
})

const lot: LotChipProps = { lot: 'L2611-03', qty: 120, unit: 'cái', expiry: '2026-11-30', fifoRank: 1, today: DAY, onRetry: retry }
const lotChip = defineDemo<LotChipProps>({
  id: 'lot-chip',
  Component: LotChip,
  cases: () => ({
    ready: lot,
    loading: { ...lot, status: 'loading' },
    empty: { ...lot, status: 'empty', why: w('Hàng không quản lý theo lô.', 'This product is not tracked by lot.') },
    error: { ...lot, status: 'error' },
    stale: { ...lot, status: 'stale', why: w('Số lô từ lần nhập trước.', 'Lots from the previous receipt.') },
    offline: { ...lot, status: 'offline' },
    forbidden: { ...lot, status: 'forbidden' },
    readOnly: { ...lot, readOnly: true, fifoRank: 2, expiry: '2027-06-01' },
    longText: { ...lot, lot: 'L-2026-11-09-NCC-HOANGPHAT-0003-B', unit: w('thùng carton', 'cartons') },
    huge: { ...lot, qty: HUGE, expiry: undefined },
    negative: { ...lot, qty: -6, expiry: '2026-10-20' },
    zero: { ...lot, qty: 0, expiry: DAY },
    manyItems: { ...lot, fifoRank: 9_999, expiry: '2027-12-31' },
    rtl: lot,
    narrow: lot,
  }),
})

const low: LowStockBadgeProps = { onHand: 8, reorderAt: 10, unit: 'cái', onRetry: retry }
const lowStock = defineDemo<LowStockBadgeProps>({
  id: 'low-stock-badge',
  Component: LowStockBadge,
  cases: () => ({
    ready: low,
    loading: { ...low, status: 'loading' },
    empty: { ...low, status: 'empty', why: w('Chưa đặt mức đặt lại.', 'No reorder point set.') },
    error: { ...low, status: 'error' },
    stale: { ...low, status: 'stale', why: w('Tồn kho lúc 06:00.', 'Stock as of 06:00.') },
    offline: { ...low, status: 'offline' },
    forbidden: { ...low, status: 'forbidden' },
    readOnly: { ...low, onHand: 140, readOnly: true },
    longText: { ...low, unit: w('bộ nồi chảo inox ba lớp', 'three-ply steel pan sets') },
    huge: { ...low, onHand: HUGE, reorderAt: 1_000 },
    negative: { ...low, onHand: -12 },
    zero: { ...low, onHand: 0 },
    manyItems: { ...low, onHand: 10_000, reorderAt: 10_000 },
    rtl: { ...low, unit: 'قطعة' },
    narrow: low,
  }),
})

const WAREHOUSES = (): Warehouse[] => [
  { id: 'q1', name: w('Kho Quận 1', 'District 1 store'), onHand: 42, note: '12 Lê Lợi, Q.1' },
  { id: 'td', name: w('Kho Thủ Đức', 'Thu Duc warehouse'), onHand: 310, note: '45 Võ Văn Ngân' },
  { id: 'bd', name: w('Kho Bình Dương', 'Binh Duong warehouse'), onHand: 6, note: 'KCN VSIP 1' },
]
const warehousePicker = defineDemo<WarehousePickerProps>({
  id: 'warehouse-picker',
  Component: WarehousePicker,
  Live: function LivePicker({ base }) {
    const [value, setValue] = useState(base.value)
    return <WarehousePicker {...base} value={value} onChange={setValue} />
  },
  cases: () => {
    const warehouses = WAREHOUSES()
    const base: WarehousePickerProps = { warehouses, value: 'td', need: 20, unit: 'cái', onRetry: retry }
    return {
      ready: base,
      loading: { ...base, status: 'loading' },
      empty: { ...base, warehouses: [], why: w('Công ty chưa khai báo kho nào.', 'No warehouse set up yet.') },
      error: { ...base, status: 'error' },
      stale: { ...base, status: 'stale', why: w('Tồn kho từ 15 phút trước.', 'Stock from 15 minutes ago.') },
      offline: { ...base, status: 'offline' },
      forbidden: { ...base, status: 'forbidden', why: w('Bạn chỉ xem được kho của cửa hàng mình.', 'You can see only your own store\'s warehouse.') },
      readOnly: { ...base, readOnly: true },
      longText: { ...base, warehouses: [{ ...warehouses[0]!, name: LONG_NAME, note: 'Lô B12, Đường số 7, Khu công nghiệp Tân Tạo mở rộng, Phường Tân Tạo A, Quận Bình Tân' }, ...warehouses.slice(1)] },
      huge: { ...base, warehouses: warehouses.map((wh, i) => ({ ...wh, onHand: HUGE - i })), need: 900_000_000_000 },
      negative: { ...base, warehouses: [{ ...warehouses[0]!, onHand: -4 }, ...warehouses.slice(1)] },
      zero: { ...base, warehouses: warehouses.map((wh) => ({ ...wh, onHand: 0 })), value: null },
      manyItems: { ...base, warehouses: many(10_000, (i) => ({ id: `w${i}`, name: `${w('Kho', 'Warehouse')} ${i + 1}`, onHand: (i * 37) % 500 })), value: 'w1' },
      rtl: { ...base, warehouses: [{ ...warehouses[0]!, name: RTL_NAME }, ...warehouses.slice(1)] },
      narrow: base,
    }
  },
})

const brand: BrandMarkProps = { name: 'WMF', onRetry: retry }
const brandMark = defineDemo<BrandMarkProps>({
  id: 'brand-mark',
  Component: BrandMark,
  cases: () => ({
    ready: brand,
    loading: { ...brand, status: 'loading' },
    empty: { ...brand, name: w('Hãng chưa đặt', 'No brand set') },
    error: { ...brand, status: 'error' },
    stale: { ...brand, status: 'stale', why: w('Danh mục lúc 06:00.', 'Catalogue as of 06:00.') },
    offline: { ...brand, status: 'offline' },
    forbidden: { ...brand, status: 'forbidden' },
    readOnly: { ...brand, name: 'Fissler', readOnly: true },
    longText: { ...brand, name: LONG_NAME },
    huge: { ...brand, name: 'SMEG' },
    negative: { ...brand, name: w('Lock&Lock (không có logo)', 'Lock&Lock (no logo)') },
    zero: { ...brand, name: 'Tefal', logoOnly: true },
    manyItems: { ...brand, name: 'Zwilling' },
    rtl: { ...brand, name: RTL_NAME },
    narrow: { ...brand, name: "De'Longhi" },
  }),
})

export const STOCK_DEMOS = [stockQty, lotChip, lowStock, warehousePicker, brandMark]
