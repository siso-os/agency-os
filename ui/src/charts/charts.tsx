// origin: siso:charts (packages/ui/packages/siso-charts, copied to ../library/charts by scripts/siso-port.mjs).
// the kit's charts: the SISO library's charts with the kit's defaults (the --sys series in order, numbers vi-VN, money in
// đồng, days dd/mm, Vietnamese labels). Each draws on whatever holds it: put it in a Widget for a title and states.
import type { ReactNode } from 'react'
import { Rectangle, Text } from 'recharts'
import type { Row } from '../library/charts/quick.tsx'
import { makeConfig, type SeriesColor } from '../library/charts/palettes.ts'
import { LibAreaChart } from '../library/charts/charts/area-chart.tsx'
import { LibBarChart } from '../library/charts/charts/bar-chart.tsx'
import { LibLineChart } from '../library/charts/charts/line-chart.tsx'
import { LibPieChart } from '../library/charts/charts/pie-chart.tsx'
import { LibRadialChart } from '../library/charts/charts/radial-chart.tsx'
import { LibFunnel } from '../library/charts/extra/funnel.tsx'
import { LibMatrixHeatmap } from '../library/charts/extra/heatmap-matrix.tsx'
import { LibTrendCard } from '../library/charts/extra/trend-card.tsx'
import { LibRangeArea } from '../library/charts/extra/range-area.tsx'
import { LibWaterfall } from '../library/charts/series/waterfall.tsx'
import { LibTreemap } from '../library/charts/special/treemap.tsx'
import { LibWaffleChart } from '../library/charts/special/waffle.tsx'
import { LibBulletChart } from '../library/charts/special/bullet.tsx'
import { LibCohortHeatmap } from '../library/charts/special/cohort.tsx'
import { LibContributionHeatmap, LibGoalRing } from '../library/charts/special/owned-basics.tsx'
import { Gauge as ArcGauge } from '../library/charts/arc/gauge/gauge.tsx'
import { Sparkline as ArcSparkline } from '../library/charts/arc/sparkline/sparkline.tsx'
import { formatDong, formatDongShort, formatNumber } from '../format/format.ts'
import './charts.css'
import { kitT, useKitT } from '../i18n/charts.ts'


export type { Row as ChartRow }

/** the kit's series colours in order: the five --sys series, then two softer steps of the first two. Both themes follow. */
export const SERIES_COLORS = [
  'var(--sys-series-1)', 'var(--sys-series-2)', 'var(--sys-series-3)', 'var(--sys-series-4)', 'var(--sys-series-5)',
  'color-mix(in oklab, var(--sys-series-1) 55%, var(--sys-surface))', 'color-mix(in oklab, var(--sys-series-2) 55%, var(--sys-surface))',
]
const SERIES: SeriesColor[] = SERIES_COLORS.map((c) => ({ light: [c], dark: [c] }))
/** Softer fills for tiles that carry a label inside (treemap, waffle): ink reads on them in both themes. */
const TINTS = ['var(--sys-action-tint)', 'var(--sys-info-tint)', 'var(--sys-ok-tint)', 'var(--sys-warn-tint)', 'var(--sys-crit-tint)', 'var(--sys-surface-sunken)']

/** "2026-11-07" or a Date -> "07/11", the way the shop writes a day on a chart. */
export function formatDayMonth(value: string | Date): string {
  const key = typeof value === 'string' ? value : value.toISOString().slice(0, 10)
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(key)
  return m ? `${m[3]}/${m[2]}` : String(value)
}

interface Frame {
  /** What the chart shows, read aloud and shown to search: "Doanh thu 30 ngày". */
  label: string
  /** px. Default 240. */
  height?: number
}
interface Cartesian extends Frame {
  data: Row[]
  /** Series keys, one per area, bar or line. Plain ids (a-z, 0-9, _): recharts turns each into a CSS variable name, so
   *  'Sở hữu %' draws black. The words the reader sees go in `labels`. */
  keys: string[]
  /** The key naming each row (the x axis). Day keys (YYYY-MM-DD) are drawn dd/mm. */
  xKey: string
  /** Vietnamese names for the series keys: { le: 'Lẻ', web: 'Web' }. */
  labels?: Record<string, string>
  legend?: boolean
}

function Box({ label, height = 240, children }: Frame & { children: ReactNode }) {
  return <div className="kit-chart" role="figure" aria-label={label} style={{ height }}>{children}</div>
}
const dayTick = (v: string) => (/^\d{4}-\d{2}-\d{2}/.test(v) ? formatDayMonth(v) : v)

// The recharts charts are drawn through SISO's compound API (what quick.tsx's one-liners wrap), the same pieces in the
// same order, without click-to-select: a legend or series that reacts to a click must be a button, and these are not.
const cfg = (keys: string[], labels?: Record<string, string>) => makeConfig(keys, SERIES, labels)
const FRAME = 'kit-chart-plot'

/** Values over time as filled areas: revenue by day, stock in and out. */
export function AreaChart({ stacked, ...p }: Cartesian & { stacked?: boolean }) {
  const C: any = LibAreaChart
  return (
    <Box {...p}>
      <C data={p.data} config={cfg(p.keys, p.labels)} className={FRAME} xDataKey={p.xKey} curveType="monotone" stackType={stacked ? 'stacked' : 'default'}>
        <C.Grid />
        <C.XAxis dataKey={p.xKey} tickFormatter={dayTick} />
        {(p.legend ?? p.keys.length > 1) && <C.Legend />}
        <C.Tooltip />
        {p.keys.map((k) => <C.Area key={k} dataKey={k} variant="gradient" strokeVariant="solid"><C.ActiveDot variant="colored-border" /></C.Area>)}
      </C>
    </Box>
  )
}

/** One name under a bar, wrapped to two lines inside that bar's slot (the axis width ÷ the bars), ellipsis after. */
function SlotTick({ payload, tickFormatter, visibleTicksCount, padding: _padding, index, width, ...rest }: Record<string, any>) {
  const slot = Number(width) > 0 && visibleTicksCount > 0 ? Number(width) / visibleTicksCount : 72
  const value = typeof tickFormatter === 'function' ? tickFormatter(payload?.value, index) : payload?.value
  return <Text {...rest} width={Math.max(36, slot - 6)} maxLines={2} verticalAnchor="start">{String(value ?? '')}</Text>
}

/** Amounts side by side in slim bars: sales by channel, by staff, by hour. (SISO's horizontal layout misplots here: not
 *  offered until it is fixed at the source.) `allNames`: a few named bars (shareholders, staff): every name is drawn,
 *  wrapped to two lines in its slot, where recharts would drop the names that collide (at 390 px the first went). */
export function BarChart({ stacked, allNames, barAttributes, ...p }: Cartesian & { stacked?: boolean | 'percent'; allNames?: boolean; /** Accessible labels and data hooks on each real bar. */ barAttributes?: (row: Row) => Record<string, string | number | boolean> }) {
  const C: any = LibBarChart
  return (
    <Box {...p}>
      <C data={p.data} config={cfg(p.keys, p.labels)} className={FRAME} xDataKey={p.xKey} stackType={stacked === 'percent' ? 'percent' : stacked ? 'stacked' : 'default'}
        animationType="none" layout="vertical" barCategoryGap={34} barGap={2} barRadius={2}>
        <C.Grid />
        <C.XAxis dataKey={p.xKey} tickFormatter={dayTick} {...(allNames ? { interval: 0, height: 40, tick: SlotTick } : {})} />
        {(p.legend ?? p.keys.length > 1) && <C.Legend />}
        <C.Tooltip />
        {p.keys.map((k) => <C.Bar key={k} dataKey={k} variant="default" barProps={{ barSize: 14, ...(barAttributes ? { shape: (props: any) => <g {...barAttributes(props.payload)} tabIndex={0} role="img"><title>{barAttributes(props.payload)['aria-label']}</title><Rectangle x={props.x} y={props.y} width={props.width} height={props.height} radius={2} fill={props.fill} /></g> } : {}) }} />)}
      </C>
    </Box>
  )
}

/** Lines over time where the shape matters more than the amount: this period against the last, price, margin %. */
export function LineChart({ dots, fit, ...p }: Cartesian & { dots?: boolean; fit?: boolean }) {
  const C: any = LibLineChart
  return (
    <Box {...p}>
      <C data={p.data} config={cfg(p.keys, p.labels)} className={FRAME} xDataKey={p.xKey} curveType="monotone">
        <C.XAxis dataKey={p.xKey} tickFormatter={dayTick} />
        {/* fit: prices sit far from 0, so a 0-based axis draws a 10 % gap as a flat line; fit the data ±3 % and show đồng ticks. */}
        {fit && <C.YAxis domain={[(lo: number) => Math.floor(lo * 0.97), (hi: number) => Math.ceil(hi * 1.03)]} tickFormatter={formatDongShort} tickCount={4} />}
        {(p.legend ?? p.keys.length > 1) && <C.Legend />}
        <C.Tooltip />
        {p.keys.map((k, i) => <C.Line key={k} dataKey={k} strokeVariant={i === 0 ? 'solid' : 'dashed'}>{dots && <C.Dot variant="border" />}<C.ActiveDot variant="colored-border" /></C.Line>)}
      </C>
    </Box>
  )
}

interface Slices extends Frame { data: Row[]; nameKey: string; valueKey: string; legend?: boolean }
// A slice's colour is a CSS variable named after its key, and "Nồi chảo" cannot name one: slices get plain keys (s0, s1
// ...) and keep their Vietnamese names as labels in the legend and tooltip.
function slices(p: Slices) {
  const data = p.data.map((r, i) => ({ ...r, slice: `s${i}` }))
  const labels = Object.fromEntries(p.data.map((r, i) => [`s${i}`, String(r[p.nameKey])]))
  return { data, config: makeConfig(data.map((r) => r.slice), SERIES, labels) }
}
/** Parts of one whole, five slices at most: stock value by group, sales by channel today. */
export function DonutChart({ pie, ...p }: Slices & { pie?: boolean }) {
  const C: any = LibPieChart
  const { data, config } = slices(p)
  return (
    <Box {...p}>
      <C className={FRAME} data={data} dataKey={p.valueKey} nameKey="slice" config={config}>
        {(p.legend ?? true) && <C.Legend />}
        <C.Tooltip />
        <C.Pie innerRadius={pie ? 0 : 60} />
      </C>
    </Box>
  )
}
/** Shares as rings, full or a half circle: each channel against its month target. */
export function RadialChart({ semi, ...p }: Slices & { semi?: boolean }) {
  const C: any = LibRadialChart
  const { data, config } = slices(p)
  return (
    <Box {...p}>
      <C className={FRAME} data={data} nameKey="slice" config={config} variant={semi ? 'semi' : 'full'}>
        {(p.legend ?? true) && <C.Legend />}
        <C.Tooltip />
        <C.RadialBar dataKey={p.valueKey} />
      </C>
    </Box>
  )
}

/** Steps that lose people on the way: báo giá -> đơn -> giao -> thu tiền. */
export function FunnelChart({ label, stages }: { label: string; stages: { name: string; value: number }[] }) {
  return <div className="kit-chart-free" role="figure" aria-label={label}><LibFunnel stages={stages} palette={SERIES_COLORS} /></div>
}

/** Rows by columns shaded by amount: sales by weekday and hour, by store and month. */
export function HeatmapMatrix({ rows, cols, values, caption, valueLabel, tone = 'amber' }: { rows: string[]; cols: string[]; values: number[][]; caption: string; valueLabel: string; tone?: 'red' | 'amber' | 'blue' }) {
  return <div className="kit-chart-free"><LibMatrixHeatmap rows={rows} cols={cols} values={values} tone={tone} caption={caption} valueLabel={valueLabel} /></div>
}

/** A low-high band with a middle line: a forecast, the spread of prices from suppliers. */
export function RangeArea({ data, xKey, lowKey, highKey, midKey, midLabel, label, height = 240, money = true }: { data: Row[]; xKey: string; lowKey: string; highKey: string; midKey?: string; midLabel?: string; label: string; height?: number; money?: boolean }) {
  return <div className="kit-chart-free"><LibRangeArea data={data.map((r) => ({ ...r, [xKey]: dayTick(String(r[xKey])) }))} xDataKey={xKey} lowKey={lowKey} highKey={highKey} midKey={midKey ?? null} midLabel={midLabel} title={label} surface="light" accent="var(--sys-series-1)" valueFormat={money ? formatDongShort : formatNumber} height={height} /></div>
}

/** How one number became another, step by step: opening cash, takings, purchases, wages, closing cash. */
export function Waterfall({ data, label, note, start = 0, height = 260 }: { data: { label: string; value: number; kind?: 'delta' | 'total' }[]; label: string; note?: string; start?: number; height?: number }) {
  return <div className="kit-chart-free"><LibWaterfall data={data} initialValue={start} title={label} description={note} height={height} formatValue={formatDongShort} /></div>
}

interface Part { id: string; label: string; value: number }
/** Parts of a whole by area, many parts: stock value by group, then by item. */
export function Treemap({ data, label, height = 260, money = true }: { data: Part[]; label: string; height?: number; money?: boolean }) {
  const t = useKitT()
  return <div className="kit-chart-free kit-chart-tiles"><LibTreemap data={data.map((d, i) => ({ ...d, color: TINTS[i % TINTS.length] }))} title={label} height={height} formatValue={money ? formatDongShort : formatNumber} emptyLabel={t('empty.data')} /></div>
}
/** Shares as 100 counted squares: "38 of every 100 orders come from the web". */
export function Waffle({ data, label, height = 220 }: { data: Part[]; label: string; height?: number }) {
  const t = useKitT()
  return <div className="kit-chart-free"><LibWaffleChart data={data.map((d, i) => ({ ...d, color: SERIES_COLORS[i % SERIES_COLORS.length] }))} title={label} height={height} emptyLabel={t('empty.data')} /></div>
}
/** Actual against target with bands: each store or salesperson against the month's target. */
export function BulletChart({ data, label, height = 220, money = true }: { data: { id: string; label: string; value: number; target: number; max: number; ranges?: number[] }[]; label: string; height?: number; money?: boolean }) {
  const t = useKitT()
  return <div className="kit-chart-free"><LibBulletChart data={data.map((d) => ({ ...d, color: 'var(--sys-series-1)' }))} title={label} height={height} formatValue={money ? formatDongShort : formatNumber} emptyLabel={t('empty.data')} /></div>
}
/** Who comes back: customers first bought in a month, and the share buying again each month after. */
export function CohortHeatmap({ data, label, periodLabel = kitT('chart.month') }: { data: { id: string; label: string; size: number; retained: (number | null)[] }[]; label: string; periodLabel?: string }) {
  const t = useKitT()
  return <div className="kit-chart-free"><LibCohortHeatmap data={data} title={label} periodLabel={periodLabel} color="var(--sys-series-2)" emptyLabel={t('empty.data')} /></div>
}

type Tone = 'accent' | 'success' | 'warning' | 'danger'
/** A trend in a line of text: a KPI tile's last 14 days. Hover or arrow keys read each day. */
export function Sparkline({ data, label, value, change, tone = 'accent', days, money = true, width = 160, height = 48 }: { data: number[]; label: string; value?: string; change?: string; tone?: Tone; days?: string[]; money?: boolean; width?: number; height?: number }) {
  return <div className="kit-arc"><ArcSparkline data={data} label={label} value={value} change={change} tone={tone} labels={days?.map(dayTick)} width={width} height={height} formatValue={(v: number) => (money ? formatDong(v) : formatNumber(v))} /></div>
}

/** A value against a maximum, with bands that name the state: stock cover in days, a till's cash against its limit. */
export function Gauge({ value, max = 100, min = 0, label, detail, bands }: { value: number; max?: number; min?: number; label: string; detail?: string; bands?: { from: number; tone: Tone; label: string }[] }) {
  return <div className="kit-arc kit-gauge"><ArcGauge value={value} min={min} max={max} label={label} detail={detail} thresholds={bands} /></div>
}

/** A count against a goal as a ring: orders delivered today against the plan. */
export function GoalRing({ value, goal, label, unit = kitT('chart.of'), size = 180 }: { value: number; goal: number; label: string; unit?: string; size?: number }) {
  const t = useKitT()
  return <div className="kit-chart-free"><LibGoalRing value={value} goal={goal} label={unit} title={label} size={size} color="var(--sys-series-1)" emptyLabel={t('empty.data')} /></div>
}

/** Every day of a period as a square shaded by amount: sales or receipts by day over months. Weeks start Monday. */
export function CalendarHeat({ days, label, period, unit = { one: kitT('chart.orders', { count: 1 }), other: kitT('chart.orders', { count: 2 }) }, height = 180 }: { days: { date: string; count: number }[]; label: string; period?: string; unit?: { one: string; other: string }; height?: number }) {
  const t = useKitT()
  return <div className="kit-chart-free"><LibContributionHeatmap days={days} label={label} title={label} period={period} weekStartsOn={1} unit={unit} height={height} color="var(--sys-series-1)" emptyLabel={t('empty.data')} /></div>
}

/** A KPI with its own small chart: this week against last week. */
export function TrendCard({ title, value, delta, baseline, tone = 'neutral', data, xKey, currentKey, compareKey, currentLabel = kitT('chart.thisWeek'), compareLabel = kitT('chart.lastWeek'), money = true }: {
  title: string; value: string | number; delta?: string; baseline?: string; tone?: 'up' | 'down' | 'neutral'; data: Row[]; xKey: string; currentKey: string; compareKey: string; currentLabel?: string; compareLabel?: string; money?: boolean
}) {
  useKitT()
  return <div className="kit-chart-free kit-trend"><LibTrendCard title={title} value={value} delta={delta} baseline={baseline} tone={tone} data={data} xDataKey={xKey} currentKey={currentKey} compareKey={compareKey} currentLabel={currentLabel} compareLabel={compareLabel} surface="light" accent="var(--sys-series-1)" valueFormat={money ? formatDongShort : formatNumber} /></div>
}

/** Money owed by age, 0-30, 31-60, 61-90, over 90 days: one bar per customer group or one for the whole book. */
export function DebtAgeing({ buckets, label }: { buckets: { name: string; value: number }[]; label: string }) {
  const total = buckets.reduce((sum, b) => sum + Math.max(0, b.value), 0)
  const tones = ['var(--sys-ok)', 'var(--sys-warn)', 'var(--sys-action)', 'var(--sys-crit)']
  return (
    <figure className="kit-ageing" aria-label={label}>
      <div className="kit-ageing-bar" aria-hidden="true">
        {buckets.map((b, i) => <span key={b.name} style={{ flexGrow: Math.max(0, b.value), background: tones[Math.min(i, tones.length - 1)] }} />)}
      </div>
      <dl className="kit-ageing-legend">
        {buckets.map((b, i) => (
          <div key={b.name}>
            <dt><i style={{ background: tones[Math.min(i, tones.length - 1)] }} />{b.name}</dt>
            <dd>{formatDong(b.value)} <span>{total ? `${Math.round((b.value / total) * 100)}%` : '—'}</span></dd>
          </div>
        ))}
      </dl>
    </figure>
  )
}
