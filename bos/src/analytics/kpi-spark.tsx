// uihub: siso:bos-kpi-spark
// One KPI for a report's glance band: the value (short money, full on hover), the change against the previous period
// with a good or bad tone (goodWhen: refunds are good when they go down), and a sparkline of the period. The kit's
// KpiTile has no trend and its Sparkline is a whole chart; this is the one-line composite a report row needs. The line
// is a small inline SVG on --sys roles (pattern: hub arc:sparkline, reviewed), downsampled so 10.000 points draw as 120.
// Several of them side by side stand in a KpiRow. Under the pointer the line says what each moment on it was.
import { useId, useState, type PointerEvent, type ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight, Minus, RotateCcw } from 'lucide-react'
import { Button } from '@siso-blocks/ui'
import { BosFrame, formatPct } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { changeTone, fullValue, relChange, shortValue, type GoodWhen } from './format.ts'
import './kpi.css'

export interface KpiSparkProps extends BosCommon {
  /** What the number is: Doanh thu, Đơn hàng. */
  label: string
  value: number
  /** One quiet line of context below the change. */
  secondary?: ReactNode
  /** The same figure last period; null or missing hides the change, 0 reads Mới. */
  previous?: number | null
  /** Optional consumer wording for the change (including a zero baseline); default keeps New and percentages. */
  changeLabel?: string
  /** The period's points, oldest first. */
  series?: number[]
  /** Money in integer đồng (short on screen, full on hover). */
  money?: boolean
  /** Unit for a count: đơn, khách. */
  unit?: string
  /** Which way is good (default up). */
  goodWhen?: GoodWhen
  /** The previous period in words: tuần trước, tháng 10. */
  periodLabel?: string
  /** The comparison in the page's own words, in place of "vs {periodLabel}"; `KpiWords` gives it a short form for a phone. */
  against?: ReactNode
  /** The period before, on the same scale and drawn faint behind the line; it may run further than `series` has come. */
  under?: readonly number[]
  /** What stands until it is changed (a balance) goes in steps: a slope would show sums that never were. */
  steps?: boolean
  /** Click (or Enter) opens the report behind the figure: the whole tile becomes one button. */
  onOpen?: () => void
  /** The page behind the figure: the whole tile is one link, which also opens beside this page. */
  href?: string
  /** The figure as the page draws it (one whose digits roll, say); left out, it is written short. */
  shown?: ReactNode
  /** The figure in full, for hover and screen readers, where it is no đồng: a sum in the business's own money. */
  full?: string
  /** The figure itself is bad news: money that is late. */
  loud?: boolean
  /** What each point of the period was, in words, as many as `series`: said while the pointer is over the line. */
  points?: readonly string[]
  /** In place of a line, a bar each: days that stand apart, or what the figure is made of. `now`: the one the figure itself is. */
  parts?: readonly { words: string; value: number; now?: boolean }[]
}

const MAX_POINTS = 120

/** Averages a long series down to at most `max` points, so a 10.000-point series is still one short path. */
export function downsample(series: readonly number[], max = MAX_POINTS): number[] {
  if (series.length <= max) return [...series]
  const size = series.length / max
  return Array.from({ length: max }, (_, i) => {
    const part = series.slice(Math.floor(i * size), Math.floor((i + 1) * size))
    return part.reduce((sum, n) => sum + n, 0) / Math.max(1, part.length)
  })
}

/** The sparkline path in a 120 × 32 box (min at the bottom, max at the top; a flat line sits in the middle). */
export function sparkPath(series: readonly number[], width = 120, height = 32): string {
  const points = downsample(series)
  if (!points.length) return ''
  const min = Math.min(...points)
  const max = Math.max(...points)
  const span = max - min
  const step = points.length > 1 ? width / (points.length - 1) : 0
  return points.map((n, i) => {
    const x = points.length > 1 ? i * step : width / 2
    const y = span === 0 ? height / 2 : 2 + (1 - (n - min) / span) * (height - 4)
    return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`
  }).join(' ')
}

/** The same line drawn soft. It goes through every point and never above or below its neighbours, so it shows no peak that was not there. */
export function softPath(series: readonly number[], width = 120, height = 32): string {
  const points = downsample(series), min = Math.min(...points), span = Math.max(...points) - min
  return points.length < 3 ? sparkPath(series, width, height) : soft(points.map((one) => (span === 0 ? height / 2 : 2 + (1 - (one - min) / span) * (height - 4))), width / (points.length - 1))
}
const at1 = (one: number) => one.toFixed(1)
function soft(y: readonly number[], step: number): string {
  const rise = y.slice(1).map((one, i) => (one - y[i]!) / step)
  const lean = y.map((_, i) => { const a = rise[i - 1], z = rise[i]; return a === undefined || z === undefined ? 0 : a * z <= 0 ? 0 : (2 * a * z) / (a + z) })
  return y.reduce((path, one, i) => (i ? `${path} C${at1((i - 1) * step + step / 3)} ${at1(y[i - 1]! + (lean[i - 1]! * step) / 3)} ${at1(i * step - step / 3)} ${at1(one - (lean[i]! * step) / 3)} ${at1(i * step)} ${at1(one)}` : `M0.0 ${at1(one)}`), '')
}
const stepped = (y: readonly number[], step: number) => y.reduce((path, one, i) => (i ? `${path} H${at1(i * step)} V${at1(one)}` : `M0.0 ${at1(one)}`), '')

/** The line, the ground under it, the period before behind it, and one dot: on this moment, or on the one under the pointer. */
function Line({ series, under, steps, at, label, onAt }: { series: readonly number[]; under?: readonly number[]; steps?: boolean; at?: number; label: string; onAt?: (n: number | undefined) => void }) {
  const ground = useId(), points = downsample(series), before = under?.length && series.length <= MAX_POINTS ? under : [], many = Math.max(points.length, before.length), min = Math.min(...points, ...before), span = Math.max(...points, ...before) - min
  const step = many > 1 ? 120 / (many - 1) : 0, on = Math.min(at ?? points.length - 1, points.length - 1), high = (one: number) => (span === 0 ? 16 : 2 + (1 - (one - min) / span) * 28), draw = steps ? stepped : soft, path = draw(points.map(high), step)
  const over = onAt && series.length === points.length ? (event: PointerEvent<HTMLSpanElement>) => {
    if (event.pointerType === 'touch') return
    const box = event.currentTarget.getBoundingClientRect(), part = (event.clientX - box.left) / Math.max(1, box.width)
    onAt(Math.max(0, Math.min(points.length - 1, Math.round((getComputedStyle(event.currentTarget).direction === 'rtl' ? 1 - part : part) * (many - 1)))))
  } : undefined
  return (
    <span className="bos-kpi-spark" onPointerMove={over} onPointerLeave={over ? () => onAt!(undefined) : undefined}>
      <svg viewBox="0 0 120 32" preserveAspectRatio="none" role="img" aria-label={label}>
        {before.length > 1 ? <path d={draw(before.map(high), step)} className="bos-kpi-before" vectorEffect="non-scaling-stroke" /> : null}
        {points.length > 1 ? <><linearGradient id={ground} x1="0" x2="0" y1="0" y2="1"><stop className="bos-kpi-ground" stopOpacity=".16" /><stop className="bos-kpi-ground" offset="1" stopOpacity="0" /></linearGradient><path d={`${path} V32 H0 Z`} fill={`url(#${ground})`} /></> : null}
        <path d={path} className="bos-kpi-line" vectorEffect="non-scaling-stroke" />
      </svg>
      {many > 1 ? <i className="bos-kpi-dot" style={{ insetInlineStart: `${(on / (many - 1)) * 100}%`, insetBlockStart: `${(high(points[on]!) / 32) * 100}%` }} /> : null}
    </span>
  )
}
/** Words that have a short form: in a tile too narrow for the whole of them only the short one stands. */
export const KpiWords = ({ words, brief }: { words: string; brief?: string }) => (brief && brief !== words ? <><span className="bos-kpi-wide">{words}</span><span className="bos-kpi-brief">{brief}</span></> : <>{words}</>)
/** The largest fills the height; one with nothing in it keeps its place as a hair. */
function Parts({ parts, at, label, onAt }: { parts: NonNullable<KpiSparkProps['parts']>; at?: number; label: string; onAt: (n: number | undefined) => void }) {
  const most = Math.max(...parts.map((one) => one.value), 1)
  return <span className="bos-kpi-spark bos-kpi-parts" role="img" aria-label={label} onPointerLeave={() => onAt(undefined)}>
    {parts.map((one, n) => <i key={n} data-none={!one.value || undefined} data-now={one.now || undefined} data-at={at === n || undefined} onPointerEnter={(event) => { if (event.pointerType !== 'touch') onAt(n) }}><b style={{ blockSize: one.value ? `${Math.max(8, (one.value / most) * 100)}%` : undefined }} /></i>)}
  </span>
}

export function KpiSpark({ label, value, secondary, previous, changeLabel, series, money, unit, goodWhen = 'up', periodLabel, onOpen, href, shown, full, loud, points, parts, against, under, steps, status, why, onRetry, readOnly, className }: KpiSparkProps) {
  const t = useBosT(), [at, setAt] = useState<number>()
  // A figure that did not load is a calm line in its own tile, with Thử lại: never the frame's red notice, and never the
  // server's own words (a status code, a stack line) in front of a person.
  if (status === 'error' || status === 'offline') {
    return (
      <div className={['bos bos-kpi-calm', className].filter(Boolean).join(' ')} role="status" data-kind={status}>
        <span className="bos-kpi-label">{label}</span>
        <span className="bos-kpi-calm-text">{t(status === 'offline' ? 'kpi.offline' : 'kpi.notLoaded')}</span>
        {onRetry ? <Button size="sm" variant="outline" onClick={onRetry}><RotateCcw aria-hidden="true" />{t('core.retry')}</Button> : null}
      </div>
    )
  }
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('kpi.label')} height={96}>
      {() => {
        const period = periodLabel ?? t('kpi.prevPeriod')
        const change = relChange(value, previous)
        const isNew = previous === 0 && value !== 0
        const delta = previous == null ? 0 : value - previous
        const tone = previous == null ? 'quiet' : changeTone(delta, goodWhen)
        const Icon = delta > 0 ? ArrowUpRight : delta < 0 ? ArrowDownRight : Minus
        const changeWord = change == null ? '' : delta > 0 ? t('kpi.up', { pct: formatPct(change) }) : delta < 0 ? t('kpi.down', { pct: formatPct(Math.abs(change)) }) : t('kpi.same')
        const whole = full ?? fullValue(value, money, unit)
        const summary = previous == null && secondary != null ? `${label}: ${whole}.`
          : previous == null || (changeLabel == null && (isNew || change == null))
          ? t('kpi.summaryNew', { label, value: whole })
          : full != null ? `${label}: ${whole}. ${changeLabel ?? changeWord} ${t('kpi.vsPrev', { period })}`
          : t('kpi.summary', { label, value: whole, change: changeLabel ?? changeWord, period, prev: fullValue(previous, money, unit) })
        const opens = !!(onOpen || href) && !readOnly
        const said = at === undefined ? undefined : parts?.length ? parts[at]?.words : points?.[at]
        const inside = <>
            <span className="sr-only">{summary}</span>
            <span className="bos-kpi-text">
              <span className="bos-kpi-label" aria-hidden="true"><span className="bos-trunc" dir="auto" title={label}>{label}</span></span>
              <span className="bos-kpi-value bos-num tabular-nums" aria-hidden="true" data-neg={value < 0 || undefined} title={whole}>{shown ?? shortValue(value, money, unit)}</span>
              {said ? <span className="bos-kpi-change bos-kpi-said bos-num" aria-hidden="true">{said}</span> : previous == null ? null : (
                <span className="bos-kpi-change bos-num" aria-hidden="true">
                  {changeLabel != null ? <b><Icon size={14} aria-hidden="true" />{changeLabel}</b> : isNew ? <span className="bos-chip" data-tone="info">{t('kpi.new')}</span> : (
                    <b><Icon size={14} aria-hidden="true" />{change == null || delta === 0 ? t('kpi.flat') : formatPct(change, 1, true)}</b>
                  )}
                  <span className="bos-muted"> {against ?? t('kpi.vsPrev', { period })}</span>
                </span>
              )}
              {secondary && !(said && previous == null) ? <span className="bos-kpi-secondary">{secondary}</span> : null}
            </span>
            {parts?.length ? <Parts parts={parts} at={at} onAt={setAt} label={t('kpi.trend', { label })} />
              : series?.length ? <Line series={series} under={under} steps={steps} at={at} onAt={points?.length ? setAt : undefined} label={`${t('kpi.trend', { label })}${series.length > MAX_POINTS ? `, ${t('kpi.points', { count: series.length })}` : ''}`} /> : null}
        </>
        const root = { className: ['bos bos-kpi', className].filter(Boolean).join(' '), 'data-tone': tone, 'data-loud': loud || undefined, 'data-open': opens || undefined }
        return opens && href ? <a {...root} href={href} onClick={onOpen}>{inside}</a>
          : opens ? <button {...root} type="button" onClick={onOpen}>{inside}</button>
            : <div {...root}>{inside}</div>
      }}
    </BosFrame>
  )
}
