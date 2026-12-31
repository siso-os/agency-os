// origin: siso build. Every edge case of the boards parts, on made-up people and businesses.
import { useState } from 'react'
import { formatNumber } from '@siso-blocks/ui'
import { formatPct } from '../core/frame.tsx'
import { defineDemo, w, type BankDemo } from '../core/types.ts'
import { HUGE, LONG_NAME, NEGATIVE, RTL_NAME, many } from '../core/fixtures.ts'
import { around } from '../game/demos.tsx'
import { WidgetBoard, type WidgetBoardProps } from './widget-board.tsx'
import type { BoardLayout, BoardWidgetDef } from './board-layout.ts'
import { TrendChart, type TrendChartProps, type TrendPoint } from './trend-chart.tsx'
import { ShareChart, type ShareChartProps, type ShareSlice } from './share-chart.tsx'
import { RankingBars, type RankingBarsProps, type RankingRow } from './ranking-bars.tsx'
import { CalendarHeat, type CalendarHeatDay, type CalendarHeatProps } from './calendar-heat.tsx'
import { FunnelFlow, type FunnelFlowProps, type FunnelFlowStage } from './funnel-flow.tsx'
import { TargetDial, type TargetDialProps } from './target-dial.tsx'
import { NumberBand, NumberTile, type NumberTileProps } from './number-tile.tsx'
import { ReportPage, type ReportPageProps } from './report-page.tsx'
import { PivotTable, type PivotRecord, type PivotTableProps } from './pivot-table.tsx'

const retry = () => {}

const TREND_DAYS: TrendPoint[] = [
  { date: '2026-12-01', value: 18_400_000, previous: 15_900_000 },
  { date: '2026-12-02', value: 21_200_000, previous: 17_400_000 },
  { date: '2026-12-03', value: 19_800_000, previous: 18_100_000 },
  { date: '2026-12-04', value: 23_500_000, previous: 19_200_000 },
  { date: '2026-12-05', value: 26_100_000, previous: 20_800_000 },
  { date: '2026-12-06', value: 22_400_000, previous: 19_500_000 },
  { date: '2026-12-07', value: 20_900_000, previous: 18_800_000 },
  { date: '2026-12-08', value: 25_600_000, previous: 21_000_000 },
  { date: '2026-12-09', value: 29_400_000, previous: 22_600_000 },
  { date: '2026-12-10', value: 27_800_000, previous: 23_100_000 },
  { date: '2026-12-11', value: 31_200_000, previous: 24_000_000 },
  { date: '2026-12-12', value: 34_800_000, previous: 25_400_000 },
  { date: '2026-12-13', value: 32_100_000, previous: 24_900_000 },
  { date: '2026-12-14', value: 28_600_000, previous: 23_800_000 },
]

const SHARES = (): ShareSlice[] => [
  { id: 'direct', label: w('Trực tiếp tại quầy', 'In-store'), value: 412_000_000 },
  { id: 'web', label: w('Website', 'Website'), value: 238_000_000 },
  { id: 'chat', label: w('Nhắn tin', 'Chat orders'), value: 146_000_000 },
  { id: 'b2b', label: w('Đại lý', 'Wholesale'), value: 64_000_000 },
  { id: 'other', label: w('Khác', 'Other'), value: 28_000_000, other: true },
]

const RANKS = (): RankingRow[] => [
  { id: '1', label: 'Trần Quốc Tuấn', note: w('Bến cảng', 'Harbour'), value: 142_000_000, previousValue: 126_000_000, previousRank: 2 },
  { id: '2', label: 'Lê Thị Hồng', note: w('Trung tâm', 'Central'), value: 128_500_000, previousValue: 134_000_000, previousRank: 1 },
  { id: '3', label: 'Phạm Minh Khoa', note: w('Ga tàu', 'Station'), value: 94_200_000, previousValue: 88_000_000, previousRank: 3 },
  { id: '4', label: 'Võ Thanh Hà', note: w('Bến cảng', 'Harbour'), value: 78_600_000, previousValue: null, previousRank: null },
  { id: '5', label: 'Đặng Gia Bảo', note: w('Trung tâm', 'Central'), value: 61_400_000, previousValue: 74_200_000, previousRank: 4 },
]

const YEAR_DAYS = (n = 365): CalendarHeatDay[] => {
  const end = new Date('2026-12-23T12:00:00Z')
  return Array.from({ length: n }, (_, i) => {
    const dt = new Date(end.getTime() - (n - 1 - i) * 86400_000)
    const dow = dt.getUTCDay()
    const wave = Math.sin(i * 0.19) * 6 + Math.cos(i * 0.07) * 5
    const base = dow === 0 ? 2 : dow === 6 ? 18 : 11
    const spike = i === n - 14 ? 26 : 0
    const count = Math.max(0, Math.round(base + wave + spike))
    return { date: dt.toISOString().slice(0, 10), value: count }
  })
}

const STAGES = (): FunnelFlowStage[] => [
  { id: 'visit', label: w('Lượt xem', 'Inquiries'), value: 1240 },
  { id: 'quote', label: w('Báo giá', 'Quoted'), value: 680 },
  { id: 'review', label: w('Đang duyệt', 'Negotiating'), value: 295 },
  { id: 'won', label: w('Chốt đơn', 'Paid orders'), value: 214 },
]

const PIVOT_RECORDS: PivotRecord[] = [
  { id: 'p1', label: 'Harbour Cafe · #1041', row: 'Harbour', col: 'In-store', value: 42_000_000, detail: '2026-12-03' },
  { id: 'p2', label: 'Oakwood School · #1042', row: 'Harbour', col: 'Wholesale', value: 68_500_000, detail: '2026-12-07' },
  { id: 'p3', label: 'Marcus Bell · #1043', row: 'Harbour', col: 'Website', value: 24_200_000, detail: '2026-12-09' },
  { id: 'p4', label: 'Priya Nair · #1044', row: 'Central', col: 'In-store', value: 51_000_000, detail: '2026-12-05' },
  { id: 'p5', label: 'North Pier Hotel · #1045', row: 'Central', col: 'Wholesale', value: 84_000_000, detail: '2026-12-11' },
  { id: 'p6', label: 'Lucia Marin · #1046', row: 'Central', col: 'Website', value: 37_800_000, detail: '2026-12-14' },
  { id: 'p7', label: 'Sam Osei · #1047', row: 'Station', col: 'In-store', value: 29_400_000, detail: '2026-12-06' },
  { id: 'p8', label: 'Tom Ito · #1048', row: 'Station', col: 'Chat', value: 19_600_000, detail: '2026-12-12' },
  { id: 'p9', label: 'Harbour Bistro · #1049', row: 'Station', col: 'Website', value: 31_200_000, detail: '2026-12-18' },
  { id: 'p10', label: 'Riverwalk Bakery · #1050', row: 'Harbour', col: 'Chat', value: 16_800_000, detail: '2026-12-19' },
]

const sampleWidgets = (opts?: { long?: boolean; rtl?: boolean; failing?: boolean }): BoardWidgetDef[] => [
  {
    id: 'revenue',
    title: opts?.rtl ? RTL_NAME : opts?.long ? LONG_NAME : w('Doanh thu 14 ngày', '14-day revenue'),
    description: w('Doanh thu thuần theo ngày, so với kỳ trước.', 'Net revenue by day against last period.'),
    source: w('Sổ bán hàng · 5 phút trước', 'Sales ledger · 5m ago'),
    size: 'M',
    minWidth: 380,
    locked: true,
    render: () => (
      <TrendChart
        title={w('Doanh thu thuần', 'Net revenue')}
        points={TREND_DAYS}
        target={28_000_000}
        money
        height={180}
      />
    ),
  },
  {
    id: 'dial',
    title: w('Mục tiêu tháng 12', 'December goal'),
    description: w('Tiến độ và dự báo cuối tháng theo nhịp hiện tại.', 'Pace and end-of-month landing at current run rate.'),
    source: w('Kế hoạch kinh doanh', 'Operating plan'),
    size: 'S',
    minWidth: 260,
    status: opts?.failing ? 'error' : 'ready',
    why: opts?.failing ? w('Chưa đọc được bảng mục tiêu.', 'Could not read the goals table.') : undefined,
    onRetry: retry,
    render: () => (
      <TargetDial
        title={w('Doanh thu tháng', 'Monthly revenue')}
        actual={371_800_000}
        goal={480_000_000}
        elapsed={0.74}
        money
      />
    ),
  },
  {
    id: 'orders',
    title: w('Nhịp đơn hàng', 'Order cadence'),
    description: w('Nguồn đồng bộ từ kho vận.', 'Live sync from fulfilment.'),
    source: w('Kho vận · lỗi lúc 08:12', 'Fulfilment · paused 08:12'),
    size: 'S',
    minWidth: 260,
    status: 'error',
    why: w('Nguồn dữ liệu đơn hàng không phản hồi.', 'The orders source did not respond.'),
    onRetry: retry,
    render: () => <p style={{ margin: 0 }}>{formatNumber(148)}</p>,
  },
  {
    id: 'share',
    title: w('Tỷ trọng kênh bán', 'Sales mix by channel'),
    description: w('Đóng góp doanh thu của từng kênh.', 'Share of net revenue per channel.'),
    source: w('Báo cáo bán hàng', 'Sales report'),
    size: 'M',
    minWidth: 340,
    render: () => <ShareChart title={w('Cơ cấu doanh thu', 'Revenue split')} slices={SHARES()} money />,
  },
  {
    id: 'team',
    title: w('Xếp hạng đội ngũ', 'Team leaderboard'),
    description: w('So sánh hạng và doanh số với kỳ trước.', 'Current rank and movement against last period.'),
    source: w('CRM · mỗi giờ', 'CRM · hourly'),
    size: 'M',
    minWidth: 320,
    render: () => <RankingBars title={w('Doanh số theo người', 'Sales by person')} rows={RANKS()} money pageSize={4} />,
  },
  {
    id: 'notes',
    title: w('Tồn kho bán chậm', 'Slow-moving stock'),
    description: w('14 mã hàng tồn quá 60 ngày chưa bán.', '14 SKUs unsold past 60 days.'),
    source: w('Kho tổng', 'Main warehouse'),
    size: 'L',
    minWidth: 320,
    defaultOn: false,
    render: () => (
      <p style={{ margin: 0, color: 'var(--sys-ink-muted)', fontSize: 'var(--sys-text-sm)' }}>
        {w('14 mã hàng chiếm 18% giá trị tồn cần xem lại giá bán.', '14 SKUs holding 18% of inventory value need a markdown review.')}
      </p>
    ),
  },
  {
    id: 'bank-sync',
    title: w('Đối soát ngân hàng', 'Bank reconciliation'),
    description: w('Tự động khớp giao dịch chuyển khoản.', 'Auto-match incoming bank transfers.'),
    size: 'M',
    defaultOn: false,
    unavailable: w('Cần quyền Kế toán trưởng để bật ô này.', 'Requires Finance Admin role to enable this widget.'),
    render: () => null,
  },
]

function WidgetBoardLive({ base }: { base: WidgetBoardProps }) {
  const [layout, setLayout] = useState<BoardLayout | undefined>(base.value)
  return <WidgetBoard {...base} value={layout} onChange={setLayout} />
}

const widgetBoard = defineDemo<WidgetBoardProps>({
  id: 'widget-board',
  page: true,
  Component: WidgetBoard,
  Live: WidgetBoardLive,
  cases: () => around<WidgetBoardProps>({
    title: w('Tổng quan tháng 12', 'December overview'),
    subtitle: w('Kéo ô để sắp xếp · bố cục lưu theo từng người', 'Drag widgets to arrange · layout saves per person'),
    band: (
      <NumberBand>
        <NumberTile label={w('Doanh thu', 'Revenue')} value={371_800_000} previous={330_800_000} period={w('kỳ trước', 'last month')} money trend={[22, 24, 21, 26, 29, 32, 35]} />
        <NumberTile label={w('Đơn hàng', 'Orders')} value={418} previous={392} period={w('kỳ trước', 'last month')} trend={[42, 49, 51, 56, 54, 62, 68]} />
        <NumberTile label={w('Hoàn trả', 'Refunds')} value={11} previous={16} period={w('kỳ trước', 'last month')} goodWhen="down" trend={[4, 3, 2, 3, 1, 2, 1]} />
        <NumberTile label={w('Khách nợ', 'Receivables')} value={52_400_000} previous={52_400_000} period={w('kỳ trước', 'last month')} money />
      </NumberBand>
    ),
    widgets: sampleWidgets(),
  }, {
    longText: { title: LONG_NAME, widgets: sampleWidgets({ long: true }) },
    huge: { widgets: sampleWidgets() },
    negative: { widgets: sampleWidgets({ failing: true }) },
    zero: { widgets: sampleWidgets().map((item) => ({ ...item, defaultOn: false, locked: false })) },
    manyItems: { widgets: many(16, (i) => ({ id: `w${i}`, title: `${w('Ô', 'Widget')} ${i + 1}`, size: (['S', 'S', 'S', 'M', 'M', 'L'] as const)[i % 6], render: () => <strong style={{ fontSize: 'var(--sys-text-xl)' }}>{formatNumber((i + 1) * 42)}</strong> })) },
    rtl: { title: RTL_NAME, widgets: sampleWidgets({ rtl: true }) },
  }),
})

const trendDemo = defineDemo<TrendChartProps>({
  id: 'trend-chart',
  Component: TrendChart,
  cases: () => around<TrendChartProps>({
    title: w('Doanh thu thuần 14 ngày', 'Net revenue, 14 days'),
    subtitle: w('So sánh với 14 ngày liền trước · đường mục tiêu 28 tr', 'Against previous 14 days · target line 28M'),
    points: TREND_DAYS,
    target: 28_000_000,
    money: true,
  }, {
    longText: { title: LONG_NAME, subtitle: LONG_NAME },
    huge: { points: TREND_DAYS.map((p) => ({ ...p, value: p.value * 1000, previous: (p.previous ?? 0) * 1000 })), target: 28_000_000_000 },
    negative: { points: TREND_DAYS.map((p, i) => ({ ...p, value: i % 3 === 0 ? -p.value : p.value })) },
    zero: { points: [] },
    manyItems: { points: many(10_000, (i) => ({ date: `D-${i}`, value: 100 + Math.round(Math.sin(i * 0.05) * 40) })) },
    rtl: { title: RTL_NAME },
  }),
})

const shareDemo = defineDemo<ShareChartProps>({
  id: 'share-chart',
  Component: ShareChart,
  cases: () => around<ShareChartProps>({
    title: w('Cơ cấu doanh thu theo kênh', 'Revenue split by channel'),
    subtitle: w('Tháng 12 · tổng doanh thu đã xuất hoá đơn', 'December · invoiced revenue'),
    slices: SHARES(),
    money: true,
  }, {
    readOnly: { variant: 'ring' },
    longText: { title: LONG_NAME, slices: SHARES().map((s) => ({ ...s, label: LONG_NAME })) },
    huge: { slices: SHARES().map((s) => ({ ...s, value: s.value * 1000 })) },
    negative: { slices: [{ id: 'a', label: 'A', value: 100 }, { id: 'b', label: 'B', value: -20 }] },
    zero: { slices: SHARES().map((s) => ({ ...s, value: 0 })) },
    manyItems: { slices: many(8, (i) => ({ id: `s${i}`, label: `${w('Kênh', 'Channel')} ${i + 1}`, value: (8 - i) * 15_000_000 })) },
    rtl: { title: RTL_NAME, slices: SHARES().map((s) => ({ ...s, label: RTL_NAME })) },
  }),
})

const rankDemo = defineDemo<RankingBarsProps>({
  id: 'ranking-bars',
  Component: RankingBars,
  cases: () => around<RankingBarsProps>({
    title: w('Doanh số theo nhân viên', 'Sales by salesperson'),
    subtitle: w('Vạch dọc là kết quả kỳ trước', 'Vertical tick marks last period'),
    rows: RANKS(),
    money: true,
  }, {
    longText: { title: LONG_NAME, rows: RANKS().map((r) => ({ ...r, label: LONG_NAME, note: LONG_NAME })) },
    huge: { rows: RANKS().map((r) => ({ ...r, value: HUGE })) },
    negative: { rows: RANKS().map((r, i) => ({ ...r, value: i === 4 ? NEGATIVE : r.value })) },
    zero: { rows: RANKS().map((r) => ({ ...r, value: 0, previousValue: 0 })) },
    manyItems: { rows: many(10_000, (i) => ({ id: `r${i}`, label: `${w('Mục', 'Item')} ${i + 1}`, value: 10_000 - i, previousRank: i + 2 })) },
    rtl: { title: RTL_NAME, rows: RANKS().map((r) => ({ ...r, label: RTL_NAME })) },
  }),
})

const heatDemo = defineDemo<CalendarHeatProps>({
  id: 'calendar-heat',
  Component: CalendarHeat,
  cases: () => around<CalendarHeatProps>({
    title: w('Đơn hàng mỗi ngày trong năm', 'Daily orders across the year'),
    subtitle: w('52 tuần gần nhất · dùng phím mũi tên để duyệt từng ngày', 'Last 52 weeks · arrow keys move across days'),
    days: YEAR_DAYS(),
    unit: w('đơn', 'orders'),
  }, {
    longText: { title: LONG_NAME, subtitle: LONG_NAME },
    huge: { days: YEAR_DAYS(120).map((d) => ({ ...d, value: d.value * 1000 })) },
    negative: { days: YEAR_DAYS(120).map((d, i) => ({ ...d, value: i % 11 === 0 ? -5 : d.value })) },
    zero: { days: YEAR_DAYS(120).map((d) => ({ ...d, value: 0 })) },
    manyItems: { days: YEAR_DAYS(365) },
    rtl: { title: RTL_NAME },
  }),
})

const funnelDemo = defineDemo<FunnelFlowProps>({
  id: 'funnel-flow',
  Component: FunnelFlow,
  cases: () => around<FunnelFlowProps>({
    title: w('Phễu từ hỏi hàng đến thanh toán', 'Inquiry to paid order funnel'),
    subtitle: w('Tháng 12 · 4 bước chính', 'December · four stages'),
    stages: STAGES(),
  }, {
    longText: { title: LONG_NAME, stages: STAGES().map((s) => ({ ...s, label: LONG_NAME })) },
    huge: { stages: STAGES().map((s) => ({ ...s, value: s.value * 100_000 })) },
    negative: { stages: STAGES().map((s, i) => ({ ...s, value: i === 2 ? -10 : s.value })) },
    zero: { stages: STAGES().map((s) => ({ ...s, value: 0 })) },
    manyItems: { stages: many(6, (i) => ({ id: `f${i}`, label: `${w('Bước', 'Step')} ${i + 1}`, value: 1000 - i * 160 })) },
    rtl: { title: RTL_NAME, stages: STAGES().map((s) => ({ ...s, label: RTL_NAME })) },
  }),
})

const dialDemo = defineDemo<TargetDialProps>({
  id: 'target-dial',
  Component: TargetDial,
  cases: () => around<TargetDialProps>({
    title: w('Mục tiêu doanh thu tháng 12', 'December revenue target'),
    subtitle: w('Ngày 23 / 31 của tháng', 'Day 23 of 31'),
    actual: 371_800_000,
    goal: 480_000_000,
    elapsed: 0.74,
    money: true,
  }, {
    longText: { title: LONG_NAME, subtitle: LONG_NAME },
    huge: { actual: HUGE * 0.8, goal: HUGE },
    negative: { actual: NEGATIVE, goal: 100_000_000 },
    zero: { actual: 0, goal: 0 },
    manyItems: { actual: 520_000_000, goal: 480_000_000, elapsed: 0.9 },
    rtl: { title: RTL_NAME },
  }),
})

const tileDemo = defineDemo<NumberTileProps>({
  id: 'number-tile',
  Component: NumberTile,
  cases: () => around<NumberTileProps>({
    label: w('Doanh thu tháng này', 'Revenue this month'),
    value: 371_800_000,
    previous: 330_800_000,
    period: w('tháng trước', 'last month'),
    trend: [22, 24, 21, 26, 29, 32, 35],
    note: w('Gồm 418 đơn đã chốt', 'Across 418 confirmed orders'),
    money: true,
  }, {
    longText: { label: LONG_NAME, note: LONG_NAME },
    huge: { value: HUGE, previous: HUGE * 0.9 },
    negative: { value: NEGATIVE, previous: 20_000_000 },
    zero: { value: 0, previous: 0 },
    manyItems: { trend: many(200, (i) => 10 + (i % 15)) },
    rtl: { label: RTL_NAME },
  }),
})

const reportDemo = defineDemo<ReportPageProps>({
  id: 'report-page',
  page: true,
  Component: ReportPage,
  cases: () => around<ReportPageProps>({
    organisation: 'Harbour Supply Co.',
    title: w('Báo cáo vận hành tháng 12', 'Monthly operating report'),
    period: w('Tháng 12 / 2026', 'December 2026'),
    preparedBy: 'Hana Le',
    headline: w('Doanh thu tăng 12,4% lên 371,8 triệu khi kênh bán trực tuyến và đại lý cùng bứt tốc.', 'Revenue rose 12.4% to 371.8M as online and wholesale orders accelerated together.'),
    highlights: [
      { id: 'h1', figure: `+${formatPct(0.124)}`, title: w('Doanh thu thuần tăng', 'Net revenue climbed'), note: w('Cao hơn tháng trước 41 triệu, vượt mốc 34 triệu ngày 12.', 'Up 41M from November, peaking at 34.8M on 12 Dec.') },
      { id: 'h2', figure: `−${formatPct(0.3125, 0)}`, title: w('Hoàn trả giảm', 'Refunds fell'), note: w('Chỉ còn 11 đơn hoàn trả, giảm từ 16 đơn tháng trước.', 'Down to 11 refunded orders from 16 the month before.') },
      { id: 'h3', figure: formatPct(0.173), title: w('Chuyển đổi phễu', 'Funnel conversion'), note: w('214 trong 1.240 lượt hỏi trở thành đơn đã thanh toán.', '214 of 1,240 inquiries became paid orders.') },
    ],
    sections: [
      {
        id: 's1',
        title: w('Xu hướng doanh thu 14 ngày', '14-day revenue trend'),
        takeaway: w('Bảy ngày cuối giữ nhịp ổn định trên 28 triệu đồng mỗi ngày.', 'The second week held steadily above the 28M daily target line.'),
        chart: <TrendChart title={w('Doanh thu thuần', 'Net revenue')} points={TREND_DAYS} target={28_000_000} money height={200} />,
      },
      {
        id: 's2',
        title: w('Cơ cấu theo kênh bán', 'Mix by channel'),
        takeaway: w('Cửa hàng và Website đóng góp 73% tổng doanh thu tháng.', 'In-store and Website together accounted for 73% of monthly sales.'),
        chart: <ShareChart title={w('Tỷ trọng kênh bán', 'Sales mix')} slices={SHARES()} money />,
      },
      {
        id: 's3',
        title: w('Hiệu suất đội ngũ', 'Team performance'),
        takeaway: w('Trần Quốc Tuấn vươn lên dẫn đầu với 142 triệu đồng.', 'Trần Quốc Tuấn moved into first place with 142M invoiced.'),
        chart: <RankingBars title={w('Doanh số theo người', 'Sales by person')} rows={RANKS()} money pageSize={5} />,
      },
    ],
    table: {
      caption: w('Bảng tổng hợp chỉ số', 'Key metrics summary'),
      currentLabel: w('Tháng 12', 'December'),
      previousLabel: w('Tháng 11', 'November'),
      rows: [
        { id: 'r1', label: w('Doanh thu thuần', 'Net revenue'), current: 371_800_000, previous: 330_800_000, money: true, note: w('Vượt kế hoạch 3%', '3% above plan') },
        { id: 'r2', label: w('Số đơn chốt', 'Confirmed orders'), current: 418, previous: 392, note: w('Tăng đều cả 3 chi nhánh', 'Up across all 3 branches') },
        { id: 'r3', label: w('Đơn hoàn trả', 'Refunds'), current: 11, previous: 16, goodWhen: 'down', note: w('Cải thiện đóng gói', 'Fewer packing errors') },
        { id: 'r4', label: w('Công nợ khách hàng', 'Receivables'), current: 52_400_000, previous: 61_000_000, money: true, goodWhen: 'down', note: w('Thu hồi đúng hạn', 'Collected faster') },
      ],
    },
  }, {
    longText: { title: LONG_NAME, headline: LONG_NAME },
    huge: { highlights: [{ id: 'h1', figure: '987B', title: 'Scale', note: 'Huge' }] },
    zero: { highlights: [], sections: [], table: undefined },
    rtl: { title: RTL_NAME },
  }),
})

const pivotDemo = defineDemo<PivotTableProps>({
  id: 'pivot-table',
  Component: PivotTable,
  cases: () => around<PivotTableProps>({
    title: w('Doanh thu theo chi nhánh và kênh', 'Revenue by branch and channel'),
    subtitle: w('Chọn bất kỳ ô nào để xem danh sách đơn hàng gốc', 'Select any cell to inspect its underlying records'),
    rowLabel: w('Chi nhánh', 'Branch'),
    records: PIVOT_RECORDS,
    money: true,
  }, {
    readOnly: { aggregate: 'count' },
    longText: { title: LONG_NAME, rowLabel: LONG_NAME },
    huge: { records: PIVOT_RECORDS.map((r) => ({ ...r, value: HUGE / 10 })) },
    negative: { records: PIVOT_RECORDS.map((r, i) => ({ ...r, value: i === 2 ? NEGATIVE : r.value })) },
    zero: { records: [] },
    manyItems: { records: many(240, (i) => ({ id: `m${i}`, label: `Order #${1000 + i}`, row: ['Harbour', 'Central', 'Station'][i % 3]!, col: ['In-store', 'Website', 'Chat', 'Wholesale'][i % 4]!, value: 5_000_000 + (i % 7) * 1_500_000 })) },
    rtl: { title: RTL_NAME },
  }),
})
export const BOARDS_DEMOS: BankDemo<any>[] = [
  widgetBoard,
  trendDemo,
  shareDemo,
  rankDemo,
  heatDemo,
  funnelDemo,
  dialDemo,
  tileDemo,
  reportDemo,
  pivotDemo,
]
