// origin: siso build. Every edge case of the shop parts, on made-up products, people and businesses.
import { defineDemo, w, type BankDemo } from '../core/types.ts'
import { HUGE, LONG_NAME, LONG_PRODUCT, NEGATIVE, RTL_NAME, many } from '../core/fixtures.ts'
import { around } from '../game/demos.tsx'
import { GROUNDS } from '../pictures/index.ts'
import { SellPage, type SellPageProps, type SellProduct } from './sell-page.tsx'
import { PaySheet, type PaySheetProps } from './pay-sheet.tsx'
import { SaleDone, type SaleDoneProps } from './sale-done.tsx'
import { DayClose, type DayCloseProps } from './day-close.tsx'
import { ReceiptView, type ReceiptData, type ReceiptViewProps } from './receipt.tsx'
import { LabelSheet, type LabelItem, type LabelSheetProps } from './label-sheet.tsx'
import { CountPage, type CountPageItem, type CountPageProps } from './count-page.tsx'
import { ReceivePage, type ReceivePageProps } from './receive-page.tsx'
import { ProductCard, type ProductCardProps } from './product-card.tsx'
import { ProductPage, type ProductPageProps } from './product-page.tsx'
import { LoyaltyCard, type LoyaltyCardProps } from './loyalty-card.tsx'
import { DEFAULT_CASH_REASONS, DEFAULT_TENDERS, type CashUpConfig } from './rules.ts'

const pic = (name: string) => GROUNDS.find((g) => g.name === name)?.url

const sellProducts = (): SellProduct[] => [
  { id: 'p1', name: w('Cà phê rang mộc 250g', 'House roast beans 250g'), sku: 'CF-250', barcode: '8938505974194', category: w('Cà phê', 'Coffee'), price: 145_000, unit: w('túi', 'bag'), onHand: 18, image: pic('kitchen pass'), glyph: 'box' },
  { id: 'p2', name: w('Chậu đất nung 16cm', 'Terracotta pot 16cm'), sku: 'PT-16', barcode: '8938505974200', category: w('Cây cảnh', 'Plants'), price: 85_000, unit: w('chậu', 'pot'), onHand: 3, image: pic('plant nursery'), glyph: 'leaf' },
  { id: 'p3', name: w('Sổ tay khâu gáy A5', 'Sewn notebook A5'), sku: 'NB-A5', barcode: 'NB-A5-001', category: w('Văn phòng', 'Stationery'), price: 95_000, unit: w('quyển', 'book'), onHand: 24, image: pic('print workshop'), glyph: 'book' },
  { id: 'p4', name: w('Khăn linen gấp tay', 'Linen table cloth'), sku: 'LN-01', category: w('Gia dụng', 'Home'), price: 320_000, unit: w('chiếc', 'pc'), onHand: 9, image: pic('folded cloth'), glyph: 'star' },
  { id: 'p5', name: w('Bộ ốc vít đồng M6', 'Brass fastener set M6'), sku: 'HW-M6', category: w('Phụ kiện', 'Hardware'), price: 65_000, unit: w('hộp', 'box'), onHand: 42, image: pic('parts shelf'), glyph: 'coin' },
  { id: 'p6', name: w('Đế đồng terrazzo', 'Terrazzo brass tray'), sku: 'TR-02', category: w('Gia dụng', 'Home'), price: 480_000, unit: w('chiếc', 'pc'), onHand: 2, image: pic('terrazzo and brass'), glyph: 'star' },
  { id: 'p7', name: w('Bản in hết hàng', 'Sold out print'), sku: 'PR-00', category: w('Văn phòng', 'Stationery'), price: 110_000, unit: w('tờ', 'sheet'), onHand: 0, hidden: true },
]

const sell = defineDemo<SellPageProps>({
  id: 'sell-page',
  page: true,
  Component: SellPage,
  cases: () => around<SellPageProps>({
    products: sellProducts(),
    cart: [{ id: 'p1', sku: 'CF-250', name: w('Cà phê rang mộc 250g', 'House roast beans 250g'), unit: w('túi', 'bag'), qty: 2, price: 145_000 }],
    taxLabel: w('GTGT', 'VAT'),
    taxRatePct: 8,
    pricesIncludeTax: true,
    onPay: () => {},
  }, {
    longText: { products: [{ ...sellProducts()[0]!, name: LONG_PRODUCT }, ...sellProducts().slice(1)] },
    huge: { products: [{ ...sellProducts()[0]!, price: HUGE }, ...sellProducts().slice(1)] },
    negative: { discountMinor: 50_000 },
    zero: { products: [], cart: [] },
    manyItems: { products: many(10_000, (i) => ({ ...sellProducts()[i % 6]!, id: `pm-${i}`, name: `${w('Món', 'Item')} ${i + 1}`, sku: `SKU-${i + 1}` })) },
    rtl: { products: [{ ...sellProducts()[0]!, name: RTL_NAME }, ...sellProducts().slice(1)] },
  }),
})

const pay = defineDemo<PaySheetProps>({
  id: 'pay-sheet',
  Component: PaySheet,
  cases: () => around<PaySheetProps>({
    due: 290_000,
    version: 3,
    notes: [500_000, 200_000, 100_000, 50_000, 20_000, 10_000],
    accountCustomer: { id: 'c-1', name: 'Harbour Roasters', availableMinor: 2_500_000 },
    onPay: () => {},
  }, {
    longText: { accountCustomer: { id: 'c-1', name: LONG_NAME, availableMinor: 2_500_000 } },
    huge: { due: HUGE },
    negative: { conflict: { why: w('Đã thêm 1 món ở quầy 2', '1 item added at Till 2'), onReload: () => {} } },
    zero: { due: 0 },
    manyItems: { notes: [1_000_000, 500_000, 200_000, 100_000, 50_000, 20_000, 10_000] },
    rtl: { accountCustomer: { id: 'c-1', name: RTL_NAME } },
  }),
})

const done = defineDemo<SaleDoneProps>({
  id: 'sale-done',
  Component: SaleDone,
  cases: () => around<SaleDoneProps>({
    outcome: { kind: 'sold', total: 290_000, change: 210_000, methodLabel: w('Tiền mặt', 'Cash'), receiptNumber: 'B1-T1-RC-000142' },
    onReceipt: () => {},
    onShare: () => {},
    onNext: () => {},
  }, {
    longText: { outcome: { kind: 'sold', total: 290_000, change: 210_000, methodLabel: LONG_NAME } },
    huge: { outcome: { kind: 'sold', total: HUGE, change: 500_000_000, methodLabel: w('Chuyển khoản', 'Transfer') } },
    negative: { outcome: { kind: 'refused', title: w('Rượu vang đỏ', 'Red wine'), time: '20:15', reasons: [{ text: w('Khách chưa đủ tuổi tối thiểu', 'Customer is under the minimum age'), source: 'Age gate' }] } },
    zero: { outcome: { kind: 'sold', total: 290_000, change: 0, methodLabel: w('Thẻ', 'Card') } },
    manyItems: { outcome: { kind: 'refused', title: 'Order #412', time: '20:15', reasons: many(6, (i) => ({ text: `${w('Lý do', 'Reason')} ${i + 1}` })) } },
    rtl: { outcome: { kind: 'sold', total: 290_000, change: 10_000, methodLabel: RTL_NAME } },
  }),
})

const cashCfg: CashUpConfig = {
  tenders: DEFAULT_TENDERS,
  denominations: [500_000, 200_000, 100_000, 50_000, 20_000, 10_000],
  tolerance: 10_000,
  tzOffset: '+07:00',
  reasons: DEFAULT_CASH_REASONS,
}
const ledger = {
  sales: [
    { id: 's1', at: '2026-12-23T09:10:00+07:00', total: 290_000, tender: 'cash' },
    { id: 's2', at: '2026-12-23T11:30:00+07:00', total: 480_000, tender: 'card' },
    { id: 's3', at: '2026-12-23T14:20:00+07:00', total: 145_000, tender: 'transfer' },
    { id: 's4', at: '2026-12-22T18:00:00+07:00', total: 85_000, tender: 'cash', voided: true },
  ],
  refunds: [{ id: 'r1', at: '2026-12-23T15:00:00+07:00', amount: 40_000, tender: 'cash' }],
  closes: [{
    id: 'z-1', z: 1, day: '2026-12-22', at: '2026-12-22T21:00:00+07:00', staffId: 'an', approvedBy: 'hoa',
    floatAmount: 1_000_000, expectedCash: 1_500_000, countedCash: 1_500_000, diff: 0,
    totals: { sales: 5, gross: 1_200_000, byTender: { cash: { count: 3, amount: 500_000 }, transfer: { count: 1, amount: 400_000 }, qr: { count: 0, amount: 0 }, card: { count: 1, amount: 300_000 } }, voids: 0, voidAmount: 0, refunds: 0, refundAmount: 0, refundByTender: {}, lateVoids: 0, lateVoidAmount: 0, lateVoidByTender: {}, refused: 0, imported: 0, net: 1_200_000 },
    saleIds: ['s4'], lateVoidIds: [],
  }],
}

const dayCloseDemo = defineDemo<DayCloseProps>({
  id: 'day-close',
  page: true,
  Component: DayClose,
  cases: () => around<DayCloseProps>({
    shopName: 'Harbour Goods',
    place: w('Chi nhánh 1 · Quầy 1', 'Branch 1 · Till 1'),
    at: '2026-12-23T21:00:00+07:00',
    ledger,
    config: cashCfg,
    floatAmount: 1_000_000,
    staffId: 'an',
    approvedBy: 'hoa',
    names: { an: 'Minh An', hoa: 'Thu Hoa' },
    onCloseDay: () => {},
  }, {
    longText: { shopName: LONG_NAME },
    huge: { floatAmount: HUGE },
    negative: { canApprove: false },
    zero: { ledger: { sales: [] }, floatAmount: 0 },
    manyItems: { ledger: { sales: many(10_000, (i) => ({ id: `sm-${i}`, at: '2026-12-23T10:00:00+07:00', total: 10_000, tender: 'cash' })) } },
    rtl: { shopName: RTL_NAME },
  }),
})

const receiptDoc = (): ReceiptData => ({
  kind: 'tax',
  number: 'B1-T1-INV-000142',
  issuedAt: '2026-12-23 14:22',
  seller: { name: 'Harbour Goods Co.', address: w('18 Phố Cảng, Đà Nẵng', '18 Harbour Lane'), taxId: '0401234567', phone: '0236 555 0199' },
  buyer: { name: 'Oakwood Studio', address: w('42 Đường Sông', '42 River St'), taxId: '0309876543' },
  lines: [
    { name: w('Cà phê rang mộc 250g', 'House roast beans 250g'), sku: 'CF-250', unit: w('túi', 'bag'), qty: 2, price: 145_000 },
    { name: w('Sổ tay khâu gáy A5', 'Sewn notebook A5'), sku: 'NB-A5', unit: w('quyển', 'book'), qty: 3, price: 95_000 },
  ],
  taxLabel: w('GTGT', 'VAT'),
  taxRatePct: 8,
  pricesIncludeTax: true,
  paid: { method: w('Tiền mặt', 'Cash'), amount: 600_000, change: 25_000 },
  barcode: '8938505974194',
})

const receiptDemo = defineDemo<ReceiptViewProps>({
  id: 'receipt',
  Component: ReceiptView,
  cases: () => around<ReceiptViewProps>({
    doc: receiptDoc(),
    paper: '80mm',
  }, {
    longText: { doc: { ...receiptDoc(), seller: { name: LONG_NAME } } },
    huge: { doc: { ...receiptDoc(), lines: [{ name: w('Lô hàng lớn', 'Bulk lot'), unit: w('lô', 'lot'), qty: 1, price: HUGE }] } },
    negative: { doc: { ...receiptDoc(), kind: 'credit', draft: true } },
    zero: { doc: { ...receiptDoc(), lines: [] } },
    manyItems: { doc: { ...receiptDoc(), lines: many(30, (i) => ({ name: `${w('Hàng', 'Item')} ${i + 1}`, unit: w('cái', 'pc'), qty: 1, price: 10_000 })) } },
    rtl: { doc: { ...receiptDoc(), buyer: { name: RTL_NAME } } },
  }),
})

const labelItems = (): LabelItem[] => [
  { id: 'l1', name: w('Cà phê rang mộc 250g', 'House roast beans 250g'), code: '8938505974194', sku: 'CF-250', price: 145_000, copies: 2 },
  { id: 'l2', name: w('Sổ tay khâu gáy A5', 'Sewn notebook A5'), code: 'NB-A5-001234', sku: 'NB-A5', price: 95_000, copies: 2 },
  { id: 'l3', name: w('Chậu đất nung 16cm', 'Terracotta pot 16cm'), code: '8938505974200', sku: 'PT-16', price: 85_000, copies: 2 },
]

const labelsDemo = defineDemo<LabelSheetProps>({
  id: 'label-sheet',
  Component: LabelSheet,
  cases: () => around<LabelSheetProps>({
    items: labelItems(),
  }, {
    longText: { items: [{ ...labelItems()[0]!, name: LONG_PRODUCT }] },
    huge: { items: [{ ...labelItems()[0]!, price: HUGE }] },
    negative: { items: [{ ...labelItems()[0]!, code: 'BAD' }] },
    zero: { items: [] },
    manyItems: { items: many(10_000, (i) => ({ id: `lm-${i}`, name: `Item ${i}`, code: `SKU-${String(i).padStart(6, '0')}`, price: 10_000 })) },
    rtl: { items: [{ ...labelItems()[0]!, name: RTL_NAME }] },
  }),
})

const countItems = (): CountPageItem[] => [
  { id: 'c1', name: w('Cà phê rang mộc 250g', 'House roast beans 250g'), sku: 'CF-250', barcode: '8938505974194', unit: w('túi', 'bag'), expected: 20, counted: 20, version: 2 },
  { id: 'c2', name: w('Chậu đất nung 16cm', 'Terracotta pot 16cm'), sku: 'PT-16', unit: w('chậu', 'pot'), expected: 10, counted: 8, version: 1, reason: 'miscount' },
  { id: 'c3', name: w('Sổ tay khâu gáy A5', 'Sewn notebook A5'), sku: 'NB-A5', unit: w('quyển', 'book'), expected: 24, counted: null, version: 1 },
]

const countDemo = defineDemo<CountPageProps>({
  id: 'count-page',
  page: true,
  Component: CountPage,
  cases: () => around<CountPageProps>({
    items: countItems(),
    activeCounters: ['Minh An', 'Lan Chi'],
    conflicts: [{ itemId: 'c2', baseVersion: 1, serverVersion: 2, serverCounted: 9, serverBy: 'Lan Chi' }],
    onSave: () => {},
  }, {
    longText: { items: [{ ...countItems()[0]!, name: LONG_PRODUCT }] },
    huge: { items: [{ ...countItems()[0]!, expected: 1_000_000, counted: 999_999 }] },
    negative: { items: [{ ...countItems()[1]!, expected: 10, counted: 0 }] },
    zero: { items: [] },
    manyItems: { items: many(10_000, (i) => ({ ...countItems()[0]!, id: `cm-${i}`, name: `${w('Hàng', 'Item')} ${i + 1}`, sku: `S-${i}` })) },
    rtl: { items: [{ ...countItems()[0]!, name: RTL_NAME }] },
  }),
})

const receiveDemo = defineDemo<ReceivePageProps>({
  id: 'receive-page',
  page: true,
  Component: ReceivePage,
  cases: () => around<ReceivePageProps>({
    id: 'gr-2026-1223',
    supplierId: 'sup-1',
    supplierName: w('Xưởng Rang Cao Nguyên', 'Highland Roasters'),
    branchId: 'b1',
    docNo: 'DN-8821',
    at: '2026-12-23T08:45:00+07:00',
    lines: [
      { itemId: 'i1', name: w('Cà phê rang mộc 250g', 'House roast beans 250g'), unit: w('túi', 'bag'), ordered: 50, received: 48, damaged: 2, unitCost: 92_000, billedUnitCost: 96_000 },
      { itemId: 'i2', name: w('Sổ tay khâu gáy A5', 'Sewn notebook A5'), unit: w('quyển', 'book'), ordered: 100, received: 100, unitCost: 55_000 },
    ],
    onAccept: () => {},
    onRefuse: () => {},
  }, {
    longText: { supplierName: LONG_NAME },
    huge: { lines: [{ itemId: 'i1', name: 'Bulk', unit: 'lot', ordered: 10, received: 10, unitCost: HUGE }] },
    negative: { lines: [{ itemId: 'i1', name: w('Sữa hết hạn', 'Expired milk'), unit: w('hộp', 'box'), ordered: 10, received: 10, unitCost: 30_000, expiresOn: '2026-11-01' }] },
    zero: { lines: [] },
    manyItems: { lines: many(25, (i) => ({ itemId: `rm-${i}`, name: `${w('Hàng', 'Item')} ${i + 1}`, unit: 'pc', ordered: 10, received: 10, unitCost: 15_000 })) },
    rtl: { supplierName: RTL_NAME },
  }),
})

const productCardDemo = defineDemo<ProductCardProps>({
  id: 'product-card',
  Component: ProductCard,
  cases: () => around<ProductCardProps>({
    name: w('Cà phê rang mộc 250g', 'House roast beans 250g'),
    sku: 'CF-250',
    unit: w('túi', 'bag'),
    price: 145_000,
    cost: 92_000,
    canSeeMargin: true,
    image: pic('kitchen pass'),
    places: [{ place: w('Cửa hàng chính', 'Main shop'), qty: 12 }, { place: w('Kho sau', 'Back room'), qty: 6 }],
    onOpen: () => {},
  }, {
    readOnly: { canSeeMargin: false },
    longText: { name: LONG_PRODUCT },
    huge: { price: HUGE, cost: 500_000_000_000 },
    negative: { price: 80_000, cost: 95_000, canSeeMargin: true },
    zero: { places: [{ place: w('Cửa hàng chính', 'Main shop'), qty: 0 }] },
    manyItems: { places: many(6, (i) => ({ place: `${w('Kho', 'Site')} ${i + 1}`, qty: i * 4 })) },
    rtl: { name: RTL_NAME },
  }),
})

const productPageDemo = defineDemo<ProductPageProps>({
  id: 'product-page',
  page: true,
  Component: ProductPage,
  cases: () => around<ProductPageProps>({
    name: w('Cà phê rang mộc 250g', 'House roast beans 250g'),
    sku: 'CF-250',
    barcode: '8938505974194',
    category: w('Cà phê', 'Coffee'),
    unit: w('túi', 'bag'),
    price: 145_000,
    cost: 92_000,
    canSeeMargin: true,
    image: pic('kitchen pass'),
    places: [{ place: w('Cửa hàng chính', 'Main shop'), qty: 12 }, { place: w('Kho sau', 'Back room'), qty: 6 }, { place: w('Quầy cảng', 'Harbour kiosk'), qty: 4 }],
    sellsWith: [
      { id: 'sw1', name: w('Phin nhôm lọc cà phê', 'Aluminium drip filter'), price: 45_000 },
      { id: 'sw2', name: w('Cốc gốm mộc', 'Stoneware mug'), price: 115_000 },
    ],
    onBack: () => {},
    onAdd: () => {},
    onPrintLabel: () => {},
  }, {
    readOnly: { canSeeMargin: false },
    longText: { name: LONG_PRODUCT },
    huge: { price: HUGE, cost: 400_000_000_000 },
    negative: { price: 80_000, cost: 95_000, canSeeMargin: true },
    zero: { places: [{ place: w('Cửa hàng chính', 'Main shop'), qty: 0 }], sellsWith: [] },
    manyItems: { sellsWith: many(8, (i) => ({ id: `sw-${i}`, name: `${w('Phụ kiện', 'Add-on')} ${i + 1}`, price: 25_000 })) },
    rtl: { name: RTL_NAME },
  }),
})

const loyaltyDemo = defineDemo<LoyaltyCardProps>({
  id: 'loyalty-card',
  Component: LoyaltyCard,
  cases: () => around<LoyaltyCardProps>({
    account: {
      memberId: 'M-1042',
      name: 'Thu Trang Nguyen',
      tier: w('Vàng', 'Gold'),
      points: 680,
      version: 4,
      coupons: [
        { id: 'cp1', code: 'FREE-CUP-88', title: w('1 ly đồ uống miễn phí', '1 free drink'), termsSnapshot: w('Đơn từ 50.000 ₫, dùng 1 lần', 'Min spend 50,000, single use'), pointsCost: 200, status: 'available' },
        { id: 'cp2', code: 'OFF10-11', title: w('Giảm 10%', '10% off'), termsSnapshot: w('Tối đa 40.000 ₫', 'Up to 40,000'), pointsCost: 150, status: 'used' },
      ],
    },
    rewards: [
      { id: 'rw1', title: w('Giảm 50.000 ₫ đơn kế', '50,000 off next order'), pointsCost: 250, terms: w('Áp dụng tại quầy', 'In-store only') },
      { id: 'rw2', title: w('Túi cà phê 250g', '250g house roast bag'), pointsCost: 900, terms: w('Tuỳ tồn kho', 'Subject to stock') },
    ],
    onRedeemReward: () => {},
    onUseCoupon: () => {},
    onAdjustPoints: () => true,
  }, {
    longText: { account: { memberId: 'M-1042', name: LONG_NAME, points: 680, version: 4, coupons: [] } },
    huge: { account: { memberId: 'M-1042', name: 'Thu Trang', points: HUGE, version: 4, coupons: [] } },
    negative: { conflict: true, onRefresh: () => {} },
    zero: { account: { memberId: 'M-1042', name: 'Thu Trang', points: 0, version: 1, coupons: [] } },
    manyItems: { account: { memberId: 'M-1042', name: 'Thu Trang', points: 1000, version: 4, coupons: many(12, (i) => ({ id: `cp-${i}`, code: `C-${i}`, title: `${w('Phiếu', 'Coupon')} ${i + 1}`, termsSnapshot: 'Single use', pointsCost: 100, status: 'available' as const })) } },
    rtl: { account: { memberId: 'M-1042', name: RTL_NAME, points: 680, version: 4, coupons: [] } },
  }),
})
export const SHOP_DEMOS: BankDemo<any>[] = [
  sell, pay, done, dayCloseDemo, receiptDemo, labelsDemo, countDemo, receiveDemo, productCardDemo, productPageDemo, loyaltyDemo,
]
