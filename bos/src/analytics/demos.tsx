// origin: siso build (x50-bank). Every edge case of the analytics components (made-up data, core/fixtures.ts).
import { defineDemo, w } from '../core/types.ts'
import { HUGE, HUGER, LONG_NAME, NEGATIVE, RTL_NAME, PRODUCTS, many } from '../core/fixtures.ts'
import { KpiSpark, type KpiSparkProps } from './kpi-spark.tsx'
import { KpiRow, type KpiRowProps } from './kpi-row.tsx'
import { PeriodCompare, type CompareRow, type PeriodCompareProps } from './period-compare.tsx'
import { FunnelSteps, type FunnelStep, type FunnelStepsProps } from './funnel-steps.tsx'
import { PnlStatement, type PnlLine, type PnlStatementProps } from './pnl-statement.tsx'
import { TargetProgress, type TargetProgressProps } from './target-progress.tsx'
import { HourHeatmap, type HourHeatmapProps } from './hour-heatmap.tsx'

const retry = () => {}
/** A made-up daily series with a weekly rhythm, deterministic so shots and tests are stable. */
const wave = (n: number, base: number, swing: number) => many(n, (i) => Math.round(base + swing * Math.sin(i / 2.3) + (swing / 3) * Math.sin(i * 1.7) + i * (swing / 40)))

// ------------------------------------------------------------------ KpiSpark
const kpiBase = (): KpiSparkProps => ({ label: w('Doanh thu', 'Revenue'), value: 1_875_400_000, secondary: w('128 đơn hàng', '128 orders'), previous: 1_620_000_000, series: wave(30, 60_000_000, 18_000_000), money: true, periodLabel: w('tháng 10', 'October'), onRetry: retry })
const kpiSpark = defineDemo<KpiSparkProps>({
  id: 'kpi-spark',
  Component: KpiSpark,
  cases: () => {
    const kpi = kpiBase()
    return {
      ready: kpi,
      loading: { ...kpi, status: 'loading' },
      empty: { ...kpi, status: 'empty', why: w('Chưa có đơn nào trong tháng 11.', 'No orders in November yet.') },
      error: { ...kpi, status: 'error', why: w('Báo cáo không trả lời (mã 503).', 'The report did not answer (503).') },
      stale: { ...kpi, status: 'stale', why: w('Số liệu đến 06:00 sáng nay.', 'Figures up to 06:00 this morning.') },
      offline: { ...kpi, status: 'offline' },
      forbidden: { ...kpi, status: 'forbidden', why: w('Chỉ giám đốc xem được doanh thu cả công ty.', 'Only the CEO sees company revenue.') },
      readOnly: { ...kpi, readOnly: true },
      longText: { ...kpi, label: LONG_NAME, periodLabel: w('cùng kỳ năm trước tại chi nhánh Thành phố Hồ Chí Minh', 'the same period last year at the Ho Chi Minh City branch') },
      huge: { ...kpi, value: HUGER, previous: HUGE, series: wave(30, HUGE / 30, HUGE / 90) },
      negative: { ...kpi, label: w('Lợi nhuận', 'Profit'), value: NEGATIVE, previous: 12_500_000, series: wave(30, -1_500_000, 3_000_000) },
      zero: { ...kpi, label: w('Đơn hàng', 'Orders'), money: false, unit: w('đơn', 'orders'), value: 0, previous: 0, series: many(30, () => 0) },
      manyItems: { ...kpi, series: wave(10_000, 60_000_000, 18_000_000), periodLabel: w('năm 2025', '2025') },
      rtl: { ...kpi, label: RTL_NAME },
      narrow: { ...kpi, label: w('Hàng trả', 'Returns'), money: false, unit: w('đơn', 'orders'), value: 38, previous: 52, goodWhen: 'down', series: wave(30, 45, 8) },
    }
  },
})

// ------------------------------------------------------------------ KpiRow
const kpiRow = defineDemo<KpiRowProps>({
  id: 'kpi-row',
  Component: KpiRow,
  cases: () => {
    const days = wave(15, 6_200_000, 2_400_000), run = (each: number[]) => each.reduce<number[]>((all, one) => [...all, (all.at(-1) ?? 0) + one], [])
    const row = (many: number, more: Partial<KpiSparkProps> = {}): KpiRowProps => ({
      label: w('Tiền của tiệm', 'Business money'),
      children: ([
        { label: w('Doanh thu hôm nay', 'Today’s sales'), value: days.at(-1)!, previous: days.at(-8)!, periodLabel: w('cùng giờ thứ ba trước', 'last Tue by now'), parts: days.map((value, n) => ({ value, words: String(n + 1), now: n === 14 })) },
        { label: w('Doanh thu tháng này', 'This month'), value: run(wave(20, 6_000_000, 2_000_000)).at(-1)!, previous: run(wave(20, 5_200_000, 1_400_000)).at(-1)!, periodLabel: w('cùng kỳ tháng 11', 'Nov by now'), series: run(wave(20, 6_000_000, 2_000_000)), under: run(wave(31, 5_200_000, 1_400_000)) },
        { label: w('Tiền mặt & ngân hàng', 'Cash & bank'), value: 84_500_000, previous: 71_000_000, periodLabel: w('tuần trước', 'a week ago'), series: [71, 71, 64, 64, 64, 78, 78, 91, 91, 84.5, 84.5].map((one) => one * 1_000_000), steps: true },
        { label: w('Nợ quá hạn', 'Overdue debts'), value: 12_300_000, goodWhen: 'down', loud: true, secondary: w('3 khoản, trễ đến 30 ngày', '3 invoices, up to 30 days late') },
        { label: w('Đơn hàng', 'Orders'), value: 128, money: false, secondary: w('18 đơn đang giao', '18 on the road') },
        { label: w('Khách mới', 'New customers'), value: 24, money: false, previous: 19, periodLabel: w('tuần trước', 'last week') },
      ] satisfies KpiSparkProps[]).slice(0, many).map((one) => <KpiSpark key={one.label} money href="#" {...one} {...more} />),
    })
    return {
      ready: row(4),
      loading: row(4, { status: 'loading' }),
      empty: row(4, { status: 'empty' }),
      error: row(4, { status: 'error', onRetry: retry }),
      stale: row(4, { status: 'stale' }),
      offline: row(4, { status: 'offline' }),
      forbidden: row(4, { status: 'forbidden' }),
      readOnly: row(4, { readOnly: true }),
      longText: row(4, { label: LONG_NAME }),
      huge: row(4, { value: HUGER }),
      negative: row(3, { value: NEGATIVE }),
      zero: row(4, { value: 0, previous: 0 }),
      manyItems: row(6),
      rtl: row(4, { label: RTL_NAME }),
      narrow: row(5),
    }
  },
})

// ------------------------------------------------------------------ PeriodCompare
const compareRows = (): CompareRow[] => [
  { id: 'rev', label: w('Doanh thu', 'Revenue'), current: 1_875_400_000, previous: 1_620_000_000, money: true },
  { id: 'orders', label: w('Đơn hàng', 'Orders'), current: 4_215, previous: 4_380, unit: w('đơn', 'orders') },
  { id: 'aov', label: w('Giá trị trung bình mỗi đơn', 'Average order value'), current: 444_900, previous: 369_900, money: true },
  { id: 'new', label: w('Khách mới', 'New customers'), current: 312, previous: null, unit: w('khách', 'customers') },
  { id: 'ret', label: w('Hàng trả', 'Returns'), current: 38, previous: 52, unit: w('đơn', 'orders'), goodWhen: 'down' },
  { id: 'ads', label: w('Chi phí quảng cáo', 'Ad spend'), current: 96_000_000, previous: 81_500_000, money: true, goodWhen: 'down' },
]
const periodCompare = defineDemo<PeriodCompareProps>({
  id: 'period-compare',
  Component: PeriodCompare,
  cases: () => {
    const rows = compareRows()
    const base: PeriodCompareProps = { rows, currentLabel: w('Tháng 11', 'November'), previousLabel: w('Tháng 10', 'October'), onRetry: retry }
    return {
      ready: base,
      loading: { ...base, status: 'loading' },
      empty: { ...base, rows: [], why: w('Kỳ trước chưa có số liệu để so.', 'Last period has no figures to compare.') },
      error: { ...base, status: 'error' },
      stale: { ...base, status: 'stale', why: w('Tính lúc 06:00.', 'Worked out at 06:00.') },
      offline: { ...base, status: 'offline' },
      forbidden: { ...base, status: 'forbidden' },
      readOnly: { ...base, readOnly: true },
      longText: { ...base, rows: [{ ...rows[0]!, label: LONG_NAME }, ...rows.slice(1)], currentLabel: w('Tuần 45 (03/11 đến 09/11/2026)', 'Week 45 (3 to 9 Nov 2026)') },
      huge: { ...base, rows: rows.map((row) => (row.money ? { ...row, current: HUGER, previous: HUGE } : row)) },
      negative: { ...base, rows: [{ id: 'profit', label: w('Lợi nhuận', 'Profit'), current: NEGATIVE, previous: 12_500_000, money: true }, ...rows] },
      zero: { ...base, rows: rows.map((row) => ({ ...row, current: 0, previous: 0 })) },
      manyItems: { ...base, rows: many(10_000, (i) => ({ id: `sku${i}`, label: `${PRODUCTS[i % PRODUCTS.length]} · SKU ${String(i + 1).padStart(5, '0')}`, current: 1_000_000 + ((i * 7919) % 900_000), previous: 1_000_000 + ((i * 104_729) % 900_000), money: true })) },
      rtl: { ...base, rows: [{ ...rows[0]!, label: RTL_NAME }, ...rows.slice(1)] },
      narrow: base,
    }
  },
})

// ------------------------------------------------------------------ FunnelSteps
const funnel = (): FunnelStep[] => [
  { id: 'view', label: w('Xem sản phẩm', 'Viewed a product'), value: 48_200 },
  { id: 'cart', label: w('Thêm vào giỏ', 'Added to cart'), value: 9_640 },
  { id: 'checkout', label: w('Bắt đầu thanh toán', 'Started checkout'), value: 3_120 },
  { id: 'order', label: w('Đặt hàng', 'Placed an order'), value: 2_410 },
  { id: 'paid', label: w('Đã thanh toán', 'Paid'), value: 2_255 },
]
const funnelSteps = defineDemo<FunnelStepsProps>({
  id: 'funnel-steps',
  Component: FunnelSteps,
  cases: () => {
    const steps = funnel()
    const base: FunnelStepsProps = { steps, onRetry: retry }
    return {
      ready: base,
      loading: { ...base, status: 'loading' },
      empty: { ...base, steps: [], why: w('Website chưa gửi sự kiện nào hôm nay.', 'The website has sent no events today.') },
      error: { ...base, status: 'error' },
      stale: { ...base, status: 'stale', why: w('Số liệu web cập nhật mỗi giờ.', 'Web figures update hourly.') },
      offline: { ...base, status: 'offline' },
      forbidden: { ...base, status: 'forbidden' },
      readOnly: { ...base, readOnly: true },
      longText: { ...base, steps: [{ ...steps[0]!, label: LONG_NAME }, ...steps.slice(1)] },
      huge: { ...base, steps: steps.map((step, i) => ({ ...step, value: Math.round(HUGE / (i * 3 + 1)) })) },
      negative: { ...base, steps: [...steps, { id: 'adj', label: w('Điều chỉnh huỷ sau giao', 'Cancelled after delivery (adjustment)'), value: -3 }] },
      zero: { ...base, steps: steps.map((step) => ({ ...step, value: 0 })) },
      manyItems: { ...base, steps: many(10_000, (i) => ({ id: `s${i}`, label: w(`Bước ${i + 1}`, `Step ${i + 1}`), value: Math.max(0, 100_000 - i * 9) })) },
      rtl: { ...base, steps: [{ ...steps[0]!, label: RTL_NAME }, ...steps.slice(1)] },
      narrow: base,
    }
  },
})

// ------------------------------------------------------------------ PnlStatement
const pnl = (): PnlLine[] => [
  { id: 'sales', label: w('Doanh thu bán hàng', 'Sales revenue'), value: 1_875_400_000, kind: 'income' },
  { id: 'service', label: w('Doanh thu dịch vụ', 'Service revenue'), value: 124_600_000, kind: 'income' },
  { id: 'cogs', label: w('Giá vốn hàng bán', 'Cost of goods sold'), value: 1_310_000_000, kind: 'cost' },
  { id: 'gross', label: w('Lãi gộp', 'Gross profit'), value: 690_000_000, kind: 'subtotal' },
  { id: 'wages', label: w('Lương nhân viên', 'Wages'), value: 286_000_000, kind: 'cost' },
  { id: 'rent', label: w('Thuê mặt bằng', 'Rent'), value: 120_000_000, kind: 'cost' },
  { id: 'ads', label: w('Quảng cáo', 'Advertising'), value: 96_000_000, kind: 'cost' },
  { id: 'net', label: w('Lãi ròng', 'Net profit'), value: 188_000_000, kind: 'total' },
]
const CATEGORIES = ['wages', 'rent', 'ads'] as const
const pnlStatement = defineDemo<PnlStatementProps>({
  id: 'pnl-statement',
  Component: PnlStatement,
  cases: () => {
    const lines = pnl()
    const base: PnlStatementProps = { lines, onRetry: retry }
    // 10.000 expense entries rolled up by category: a statement shows categories, never every entry.
    const entries = many(10_000, (i) => ({ cat: CATEGORIES[i % 3]!, value: 50_000 + ((i * 7919) % 50_000) }))
    const rolled = lines.map((line) => (CATEGORIES.includes(line.id as never) ? { ...line, value: entries.filter((e) => e.cat === line.id).reduce((s, e) => s + e.value, 0) } : line))
    const opex = rolled.filter((line) => CATEGORIES.includes(line.id as never)).reduce((s, l) => s + l.value, 0)
    return {
      ready: base,
      loading: { ...base, status: 'loading' },
      empty: { ...base, lines: [], why: w('Tháng 11 chưa khoá sổ.', 'November books are not closed yet.') },
      error: { ...base, status: 'error' },
      stale: { ...base, status: 'stale', why: w('Khoá sổ tạm ngày 05/11.', 'Provisional close on 5 Nov.') },
      offline: { ...base, status: 'offline' },
      forbidden: { ...base, hidden: true },
      readOnly: { ...base, readOnly: true },
      longText: { ...base, lines: [{ ...lines[0]!, label: LONG_NAME }, ...lines.slice(1)] },
      huge: { ...base, lines: lines.map((line) => ({ ...line, value: Math.round((line.value / 2_000_000_000) * HUGE) })) },
      negative: { ...base, lines: lines.map((line) => (line.id === 'ads' ? { ...line, value: 420_000_000 } : line.id === 'net' ? { ...line, value: -136_000_000 } : line)) },
      zero: { ...base, lines: lines.map((line) => ({ ...line, value: 0 })) },
      manyItems: { ...base, lines: rolled.map((line) => (line.id === 'net' ? { ...line, value: 690_000_000 - opex } : line)) },
      rtl: { ...base, lines: [{ ...lines[0]!, label: RTL_NAME }, ...lines.slice(1)] },
      narrow: base,
    }
  },
})

// ------------------------------------------------------------------ TargetProgress
const targetProgress = defineDemo<TargetProgressProps>({
  id: 'target-progress',
  Component: TargetProgress,
  cases: () => {
    const base: TargetProgressProps = { label: w('Doanh thu tháng 11', 'November revenue'), actual: 840_000_000, target: 3_000_000_000, elapsed: 9 / 30, money: true, onRetry: retry }
    const orders = many(10_000, (i) => 250_000 + ((i * 7919) % 300_000))
    return {
      ready: base,
      loading: { ...base, status: 'loading' },
      empty: { ...base, target: null, why: w('Giám đốc chưa đặt mục tiêu tháng này.', 'No target set for this month.') },
      error: { ...base, status: 'error' },
      stale: { ...base, status: 'stale', why: w('Doanh thu đến hôm qua.', 'Revenue up to yesterday.') },
      offline: { ...base, status: 'offline' },
      forbidden: { ...base, status: 'forbidden' },
      readOnly: { ...base, readOnly: true },
      longText: { ...base, label: LONG_NAME },
      huge: { ...base, actual: HUGE, target: HUGER },
      negative: { ...base, label: w('Lợi nhuận tháng 11', 'November profit'), actual: NEGATIVE, target: 300_000_000 },
      zero: { ...base, actual: 0, elapsed: 0.3 },
      manyItems: { ...base, label: w('Doanh thu từ 10.000 đơn', 'Revenue from 10,000 orders'), actual: orders.reduce((s, n) => s + n, 0), target: 3_000_000_000, elapsed: 0.6 },
      rtl: { ...base, label: RTL_NAME },
      narrow: { ...base, label: w('Đơn hàng tuần này', 'Orders this week'), money: false, unit: w('đơn', 'orders'), actual: 1_120, target: 1_000, elapsed: 0.85 },
    }
  },
})

// ------------------------------------------------------------------ HourHeatmap
/** Lunch and evening peaks, busier at the weekend. */
const shopHours = (scale = 1) => many(7, (d) => many(24, (h) => {
  if (h < 7 || h > 22) return 0
  const lunch = Math.exp(-((h - 12) ** 2) / 3)
  const evening = Math.exp(-((h - 19.5) ** 2) / 4)
  const weekend = d >= 5 ? 1.6 : 1
  return Math.round((lunch * 6 + evening * 9 + 1) * weekend * 1_000_000 * scale)
}))
const hourHeatmap = defineDemo<HourHeatmapProps>({
  id: 'hour-heatmap',
  Component: HourHeatmap,
  cases: () => {
    const base: HourHeatmapProps = { values: shopHours(), money: true, onRetry: retry }
    const fromOrders = many(7, () => many(24, () => 0))
    for (let i = 0; i < 10_000; i++) { const d = (i * 31) % 7; const h = 8 + ((i * 17) % 14); fromOrders[d]![h]! += 1 }
    const sparse = many(7, () => many(24, () => 0)); sparse[2]![14] = 350_000
    const refunds = shopHours(); refunds[0]![9] = -2_400_000; refunds[3]![21] = -900_000
    return {
      ready: base,
      loading: { ...base, status: 'loading' },
      empty: { ...base, values: [], why: w('Cửa hàng mới mở, chưa có đơn nào.', 'The shop just opened; no orders yet.') },
      error: { ...base, status: 'error' },
      stale: { ...base, status: 'stale', why: w('Tuần trước, chưa có tuần này.', 'Last week; this week is not in yet.') },
      offline: { ...base, status: 'offline' },
      forbidden: { ...base, status: 'forbidden' },
      readOnly: { ...base, readOnly: true },
      longText: { ...base, money: false, unit: w('đơn giao tận nhà trong nội thành', 'home deliveries inside the city'), values: shopHours(0.00001) },
      huge: { ...base, values: shopHours(HUGE / 20_000_000) },
      negative: { ...base, values: refunds },
      zero: { ...base, values: sparse },
      manyItems: { ...base, money: false, unit: w('đơn', 'orders'), values: fromOrders },
      rtl: base,
      narrow: base,
    }
  },
})

export const ANALYTICS_DEMOS = [kpiSpark, kpiRow, periodCompare, funnelSteps, pnlStatement, targetProgress, hourHeatmap]
