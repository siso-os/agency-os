// uihub: siso:bos-trend-chart
// One line or area over time with the one thing worth knowing marked directly on it (best day, steepest drop, or target
// crossed), an optional previous-period dashed comparison, a mouse/touch/arrow-key scrubber, and a full screen-reader table.
import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { formatNumber } from '@siso-blocks/ui'
import { BosFrame, formatPct } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { chartValue, linearScale, monotonePath, niceTicks, sampleSeries, shortDateLabel } from './scales.ts'
import { useWidth } from './use-width.ts'
import './boards.css'

export interface TrendPoint {
  /** ISO day (YYYY-MM-DD) or short label. */
  date: string
  value: number
  /** Same slot in the previous period, for comparison. */
  previous?: number | null
}

export interface TrendCallout {
  /** Index in `points`. */
  index: number
  /** Short headline: "Best day", "Target crossed", "Drop". */
  label: string
}

export interface TrendChartProps extends BosCommon {
  /** Accessible title / figure caption. */
  title: string
  /** Optional quiet line beneath the title (e.g. "Last 30 days · net revenue"). */
  subtitle?: string
  /** Ordered series, oldest first. */
  points: readonly TrendPoint[]
  /** Line (default) or area with a soft tint fill under `--sys-action`. */
  variant?: 'line' | 'area'
  /** Optional target reference line. */
  target?: number | null
  /** Optional label for the target line. */
  targetLabel?: string
  /** Format values as money. */
  money?: boolean
  /** Unit appended for counts. */
  unit?: string
  /** Optional explicit highlight, or auto-pick peak / drop / target crossed. */
  callout?: TrendCallout | null
  highlight?: 'auto' | 'best' | 'drop' | 'target' | 'none'
  /** Optional summary headline override (defaults to period total or latest point). */
  summaryMode?: 'sum' | 'latest' | 'avg'
  /** Previous period label (e.g. "Last month"). */
  previousLabel?: string
  /** Plot height in px (default 220). */
  height?: number
}

interface DetectedNote {
  index: number
  kind: 'best' | 'drop' | 'target' | 'custom'
  label: string
}

const MAX_PLOT = 160

export function TrendChart({
  title,
  subtitle,
  points,
  variant = 'area',
  target = null,
  targetLabel,
  money,
  unit,
  callout,
  highlight = 'auto',
  summaryMode = 'sum',
  previousLabel,
  height = 220,
  status,
  why,
  onRetry,
  className,
}: TrendChartProps) {
  const t = useBosT()
  const [active, setActive] = useState<number | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)

  const effective = status == null || status === 'ready' ? (points.length ? status : 'empty') : status

  const sampled = useMemo(() => sampleSeries(points, MAX_PLOT), [points])

  const hasPrev = useMemo(() => sampled.some((p) => p.previous != null && Number.isFinite(p.previous)), [sampled])

  const summary = useMemo(() => {
    if (!points.length) return { current: 0, previous: null as number | null, delta: null as number | null }
    const validPrev = points.filter((p) => p.previous != null && Number.isFinite(p.previous))
    const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)
    const vals = points.map((p) => p.value)
    const prevVals = validPrev.map((p) => p.previous as number)
    const current = summaryMode === 'latest' ? vals[vals.length - 1]! : summaryMode === 'avg' ? sum(vals) / vals.length : sum(vals)
    const previous = !prevVals.length ? null : summaryMode === 'latest' ? prevVals[prevVals.length - 1]! : summaryMode === 'avg' ? sum(prevVals) / prevVals.length : sum(prevVals)
    const delta = previous != null && previous !== 0 ? (current - previous) / Math.abs(previous) : null
    return { current, previous, delta }
  }, [points, summaryMode])

  const note = useMemo<DetectedNote | null>(() => {
    if (highlight === 'none' || !sampled.length) return null
    if (callout && callout.index >= 0 && callout.index < sampled.length) {
      return { index: callout.index, kind: 'custom', label: callout.label }
    }
    const findBest = () => {
      let idx = 0
      for (let i = 1; i < sampled.length; i++) if (sampled[i]!.value > sampled[idx]!.value) idx = i
      return idx
    }
    const findDrop = () => {
      let idx = -1
      let worst = 0
      for (let i = 1; i < sampled.length; i++) {
        const prev = sampled[i - 1]!.value
        const delta = sampled[i]!.value - prev
        if (delta < worst) { worst = delta; idx = i }
      }
      return idx
    }
    const findTarget = () => {
      if (target == null || !Number.isFinite(target)) return -1
      for (let i = 1; i < sampled.length; i++) {
        if (sampled[i - 1]!.value < target && sampled[i]!.value >= target) return i
      }
      return -1
    }
    if (highlight === 'target') {
      const idx = findTarget()
      return idx >= 0 ? { index: idx, kind: 'target', label: t('trend.crossed') } : null
    }
    if (highlight === 'drop') {
      const idx = findDrop()
      return idx >= 0 ? { index: idx, kind: 'drop', label: t('trend.drop') } : null
    }
    if (highlight === 'best') {
      return { index: findBest(), kind: 'best', label: t('trend.best') }
    }
    // Auto: prefer target crossed, else biggest drop if it's more than 45% of peak swing, else best day.
    const tIdx = findTarget()
    if (tIdx >= 0) return { index: tIdx, kind: 'target', label: t('trend.crossed') }
    const bIdx = findBest()
    const dIdx = findDrop()
    if (dIdx >= 0) {
      const min = Math.min(...sampled.map((p) => p.value))
      const span = sampled[bIdx]!.value - min
      const dropMag = sampled[dIdx - 1]!.value - sampled[dIdx]!.value
      if (span > 0 && dropMag / span >= 0.55) {
        return { index: dIdx, kind: 'drop', label: t('trend.drop') }
      }
    }
    return { index: bIdx, kind: 'best', label: t('trend.best') }
  }, [sampled, target, highlight, callout, t])

  const [wrapRef, W] = useWidth<HTMLDivElement>()
  const H = Math.max(150, height)
  const PAD_R = 20
  const PAD_T = 30
  const PAD_B = 28
  const plotH = H - PAD_T - PAD_B

  const allVals = useMemo(() => {
    const xs = sampled.map((p) => p.value)
    for (const p of sampled) if (p.previous != null && Number.isFinite(p.previous)) xs.push(p.previous)
    if (target != null && Number.isFinite(target)) xs.push(target)
    if (xs.every((v) => v >= 0)) xs.push(0)
    return xs
  }, [sampled, target])

  const scaleInfo = useMemo(() => {
    const lo = Math.min(...allVals)
    const hi = Math.max(...allVals)
    return niceTicks(lo, hi, 4)
  }, [allVals])

  const fmt = (v: number | null | undefined) => chartValue(v, { money, unit })
  const PAD_L = Math.max(30, Math.round(Math.max(...scaleInfo.ticks.map((tick) => fmt(tick).length)) * 6.3) + 14)
  const plotW = W - PAD_L - PAD_R
  const xAt = useMemo(() => linearScale([0, Math.max(1, sampled.length - 1)], [PAD_L, W - PAD_R]), [sampled.length, PAD_L, W])
  const yAt = useMemo(() => linearScale([scaleInfo.min, scaleInfo.max], [PAD_T + plotH, PAD_T]), [scaleInfo.min, scaleInfo.max, plotH])

  const pts = useMemo(() => sampled.map((p, i) => ({ x: sampled.length === 1 ? PAD_L + plotW / 2 : xAt(i), y: yAt(p.value) })), [sampled, xAt, yAt, plotW])
  const linePath = useMemo(() => monotonePath(pts), [pts])
  const baseY = yAt(Math.max(scaleInfo.min, Math.min(scaleInfo.max, 0)))
  const areaPath = pts.length > 1 ? `${linePath} L${pts[pts.length - 1]!.x.toFixed(1)} ${baseY.toFixed(1)} L${pts[0]!.x.toFixed(1)} ${baseY.toFixed(1)} Z` : ''

  const prevPath = useMemo(() => {
    if (!hasPrev) return ''
    const prevPts = sampled
      .map((p, i) => (p.previous != null && Number.isFinite(p.previous) ? { x: sampled.length === 1 ? PAD_L + plotW / 2 : xAt(i), y: yAt(p.previous) } : null))
      .filter((p): p is { x: number; y: number } => p != null)
    return monotonePath(prevPts)
  }, [hasPrev, sampled, xAt, yAt, plotW])

  const pickIndexFromPointer = (clientX: number) => {
    const el = svgRef.current
    if (!el || sampled.length <= 1) return 0
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0) return 0
    const svgX = ((clientX - rect.left) / rect.width) * W
    const ratio = (svgX - PAD_L) / plotW
    return Math.max(0, Math.min(sampled.length - 1, Math.round(ratio * (sampled.length - 1))))
  }

  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    setActive(pickIndexFromPointer(e.clientX))
  }

  const onKeyDown = (e: KeyboardEvent<SVGSVGElement>) => {
    if (!sampled.length) return
    if (e.key === 'ArrowRight') { e.preventDefault(); setActive((i) => Math.min(sampled.length - 1, (i ?? -1) + 1)) }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); setActive((i) => Math.max(0, (i ?? sampled.length) - 1)) }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0) }
    else if (e.key === 'End') { e.preventDefault(); setActive(sampled.length - 1) }
    else if (e.key === 'Escape') { setActive(null) }
  }

  const focusedIdx = active != null ? active : note?.index ?? null
  const focusedPoint = focusedIdx != null ? sampled[focusedIdx] : null
  const focusX = focusedIdx != null ? pts[focusedIdx]?.x ?? 0 : 0
  const focusY = focusedIdx != null ? pts[focusedIdx]?.y ?? 0 : 0

  const xTickIndices = useMemo(() => {
    const n = sampled.length
    if (n <= 4) return sampled.map((_, i) => i)
    const count = Math.min(Math.max(2, Math.floor(plotW / 104)), n)
    // Evenly apart, counted back from the newest day.
    const step = Math.ceil((n - 1) / (count - 1))
    return Array.from({ length: Math.floor((n - 1) / step) + 1 }, (_, i) => n - 1 - i * step).reverse()
  }, [sampled, plotW])

  const prevLabelText = previousLabel ?? t('trend.previous')
  // Four places for the target's name (either end, above or below its line): the one furthest from the drawing.
  const targetText = target != null ? `${targetLabel ?? t('trend.target')} ${fmt(target)}` : ''
  const targetAt = useMemo(() => {
    const line = target != null ? yAt(target) : 0, wide = targetText.length * 6.4 + 12
    const places = [true, false].flatMap((end) => [-7, 15].map((down) => {
      const x = end ? W - PAD_R - 4 : PAD_L + 6, middle = line + down - 4
      const near = pts.filter((p) => end ? p.x > x - wide : p.x < x + wide)
      const clear = near.length ? Math.min(...near.map((p) => Math.abs(p.y - middle))) : 99
      const off = line + down > PAD_T + plotH - 2 || line + down < PAD_T - 6
      return { x, y: line + down, end, clear: off ? -1 : Math.min(clear, 16) }
    }))
    return places.reduce((best, one) => one.clear > best.clear ? one : best)
  }, [target, targetText, yAt, pts, W, PAD_L, plotH])

  const notePt = note ? pts[note.index] : null
  const noteAnchor = notePt ? (notePt.x > W - 150 ? 'end' : notePt.x < PAD_L + 110 ? 'start' : 'middle') : 'middle'

  return (
    <BosFrame status={effective} why={why} onRetry={onRetry} label={t('trend.label')} height={height + 78}>
      {() => (
        <figure className={['bos bos-trend', className].filter(Boolean).join(' ')} aria-label={title}>
          <figcaption className="bos-trend-head">
            <div className="bos-trend-title">
              <h3>{title}</h3>
              {subtitle ? <p>{subtitle}</p> : null}
            </div>
            <div className="bos-trend-readout">
              <strong className="bos-num">{fmt(active != null ? focusedPoint?.value : summary.current)}</strong>
              {active != null && focusedPoint ? (
                <span className="bos-trend-sub bos-num">
                  {shortDateLabel(focusedPoint.date)}
                  {focusedPoint.previous != null ? ` · ${prevLabelText} ${fmt(focusedPoint.previous)}` : ''}
                </span>
              ) : summary.delta != null ? (
                <span className="bos-trend-sub bos-num" data-tone={summary.delta > 0 ? 'ok' : summary.delta < 0 ? 'crit' : 'flat'}>
                  {summary.delta > 0 ? t('trend.up', { pct: formatPct(summary.delta) }) : summary.delta < 0 ? t('trend.down', { pct: formatPct(-summary.delta) }) : t('trend.flat')}
                </span>
              ) : note ? (
                <span className="bos-trend-sub">{note.label}: {shortDateLabel(sampled[note.index]!.date)}</span>
              ) : null}
            </div>
          </figcaption>

          <div className="bos-trend-wrap" ref={wrapRef}>
            <svg
              ref={svgRef}
              className="bos-trend-svg"
              viewBox={`0 0 ${W} ${H}`}
              height={H}
              role="img"
              tabIndex={0}
              aria-label={t('trend.a11yHint', { title, count: formatNumber(points.length) })}
              onPointerMove={onPointerMove}
              onPointerDown={onPointerMove}
              onPointerLeave={() => setActive(null)}
              onKeyDown={onKeyDown}
              onBlur={() => setActive(null)}
            >
              {/* Horizontal gridlines */}
              {scaleInfo.ticks.map((tick) => {
                const y = yAt(tick)
                return (
                  <g key={tick}>
                    <line x1={PAD_L} y1={y} x2={W - PAD_R} y2={y} className="bos-chart-grid" />
                    <text x={PAD_L - 8} y={y + 4} textAnchor="end" className="bos-chart-tick">{fmt(tick)}</text>
                  </g>
                )
              })}

              {/* X-axis dates */}
              {xTickIndices.map((idx) => (
                <text key={idx} x={pts[idx]!.x} y={H - 8} textAnchor={pts[idx]!.x < PAD_L + 12 ? 'start' : idx === sampled.length - 1 ? 'end' : 'middle'} className="bos-chart-tick">
                  {shortDateLabel(sampled[idx]!.date)}
                </text>
              ))}

              {/* Target line */}
              {target != null && Number.isFinite(target) ? (
                <g>
                  <line x1={PAD_L} y1={yAt(target)} x2={W - PAD_R} y2={yAt(target)} className="bos-trend-target" />
                </g>
              ) : null}

              {/* Previous period dashed line */}
              {prevPath ? <path d={prevPath} className="bos-trend-prev" /> : null}

              {/* Main area fill */}
              {variant === 'area' && areaPath ? <path d={areaPath} className="bos-trend-area" /> : null}

              {/* Main line */}
              {linePath ? <path d={linePath} className="bos-trend-line" /> : null}

              {/* The target's name, at whichever end the line leaves room, over everything else */}
              {target != null && Number.isFinite(target) ? (
                <text x={targetAt.x} y={targetAt.y} textAnchor={targetAt.end ? 'end' : 'start'} className="bos-chart-tick bos-trend-target-label">
                  {targetText}
                </text>
              ) : null}

              {/* Highlighted note pin (shown when not scrubbing another index) */}
              {note && notePt && active == null ? (
                <g className="bos-trend-note" data-kind={note.kind}>
                  <line x1={notePt.x} y1={PAD_T - 4} x2={notePt.x} y2={PAD_T + plotH} className="bos-trend-pin" />
                  <circle cx={notePt.x} cy={notePt.y} r={5} className="bos-trend-dot" />
                  <text x={notePt.x} y={16} textAnchor={noteAnchor} className="bos-trend-note-text">
                    {note.label} · {fmt(sampled[note.index]!.value)}
                  </text>
                </g>
              ) : null}

              {/* Interactive scrubber crosshair */}
              {active != null && focusedPoint ? (
                <g className="bos-trend-scrub">
                  <line x1={focusX} y1={PAD_T - 6} x2={focusX} y2={PAD_T + plotH} className="bos-trend-cursor" />
                  {focusedPoint.previous != null ? <circle cx={focusX} cy={yAt(focusedPoint.previous)} r={3.5} className="bos-trend-prev-dot" /> : null}
                  <circle cx={focusX} cy={focusY} r={5.5} className="bos-trend-dot" />
                </g>
              ) : null}
            </svg>
          </div>

          <div className="bos-trend-legend">
            <span><i className="bos-legend-line" data-kind="main" />{t('trend.current')}</span>
            {hasPrev ? <span><i className="bos-legend-line" data-kind="prev" />{prevLabelText}</span> : null}
            {target != null ? <span><i className="bos-legend-line" data-kind="target" />{targetLabel ?? t('trend.target')}</span> : null}
            {note ? <span className="bos-trend-note-cap">{note.label}: {shortDateLabel(sampled[note.index]!.date)} ({fmt(sampled[note.index]!.value)})</span> : null}
          </div>

          {/* Full accessible data table for screen readers */}
          <div className="sr-only">
            <table>
              <caption>{title}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('trend.colDate')}</th>
                  <th scope="col">{t('trend.colValue')}</th>
                  {hasPrev ? <th scope="col">{prevLabelText}</th> : null}
                </tr>
              </thead>
              <tbody>
                {sampled.map((p, i) => (
                  <tr key={`${p.date}-${i}`}>
                    <td>{p.date}</td>
                    <td>{fmt(p.value)}</td>
                    {hasPrev ? <td>{fmt(p.previous)}</td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </figure>
      )}
    </BosFrame>
  )
}
