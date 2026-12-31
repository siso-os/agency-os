// origin: siso build. Shared pure scale, spline, and formatting helpers for hand-drawn SVG charts in bos/src/boards.
import { formatDayMonth, formatDongShort, formatNumber } from '@siso-blocks/ui'

export { formatDayMonth }

/** Linear interpolation map from [d0, d1] to [r0, r1]. Handles degenerate domains safely. */
export function linearScale(domain: readonly [number, number], range: readonly [number, number]): (value: number) => number {
  const [d0, d1] = domain
  const [r0, r1] = range
  const span = d1 - d0
  if (!Number.isFinite(span) || span === 0) return () => (r0 + r1) / 2
  return (value: number) => r0 + ((value - d0) / span) * (r1 - r0)
}

/** Human-friendly axis ticks (3 to 6 clean round numbers spanning [min, max]). */
export function niceTicks(min: number, max: number, count = 4): { min: number; max: number; ticks: number[] } {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: 0, max: 1, ticks: [0, 1] }
  if (min === max) {
    const pad = min === 0 ? 1 : Math.abs(min) * 0.2
    const lo = min >= 0 ? 0 : min - pad
    const hi = max <= 0 ? 0 : max + pad
    return niceTicks(lo, hi, count)
  }
  const lo = Math.min(min, max)
  const hi = Math.max(min, max)
  const rawStep = (hi - lo) / Math.max(1, count - 1)
  const pow = Math.pow(10, Math.floor(Math.log10(rawStep)))
  const frac = rawStep / pow
  const niceFrac = frac <= 1 ? 1 : frac <= 2 ? 2 : frac <= 2.5 ? 2.5 : frac <= 5 ? 5 : 10
  const step = niceFrac * pow
  const nMin = Math.floor(lo / step) * step
  const nMax = Math.ceil(hi / step) * step
  const ticks: number[] = []
  for (let v = nMin; v <= nMax + step * 0.001; v += step) ticks.push(Number(v.toPrecision(10)))
  return { min: nMin, max: nMax, ticks }
}

/** Format a chart value compactly for axes and pins. */
export function chartValue(value: number | null | undefined, opts?: { money?: boolean; unit?: string; percent?: boolean }): string {
  if (value == null || !Number.isFinite(value)) return '—'
  if (opts?.money) return formatDongShort(value)
  if (opts?.percent) return `${formatNumber(Math.round(value * 10) / 10)}%`
  const n = formatNumber(Math.round(value * 100) / 100)
  return opts?.unit ? `${n} ${opts.unit}` : n
}

/** Format a date key (YYYY-MM-DD) as dd/mm, or return label verbatim. */
export function shortDateLabel(raw: string): string {
  return /^\d{4}-\d{2}-\d{2}/.test(raw) ? formatDayMonth(raw) : raw
}

export interface Pt { x: number; y: number }

/** Monotone cubic Hermite spline (Fritsch-Carlson) so curved lines never overshoot peaks or dip below zero. */
export function monotonePath(pts: readonly Pt[]): string {
  const n = pts.length
  if (n === 0) return ''
  if (n === 1) return `M${pts[0]!.x.toFixed(1)} ${pts[0]!.y.toFixed(1)}`
  if (n === 2) return `M${pts[0]!.x.toFixed(1)} ${pts[0]!.y.toFixed(1)} L${pts[1]!.x.toFixed(1)} ${pts[1]!.y.toFixed(1)}`
  const dx: number[] = []
  const m: number[] = []
  for (let i = 0; i < n - 1; i++) {
    const d = pts[i + 1]!.x - pts[i]!.x || 1e-6
    dx.push(d)
    m.push((pts[i + 1]!.y - pts[i]!.y) / d)
  }
  const t: number[] = [m[0]!]
  for (let i = 1; i < n - 1; i++) {
    t.push(m[i - 1]! * m[i]! <= 0 ? 0 : (m[i - 1]! + m[i]!) / 2)
  }
  t.push(m[n - 2]!)
  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(m[i]!) < 1e-9) { t[i] = 0; t[i + 1] = 0; continue }
    const a = t[i]! / m[i]!
    const b = t[i + 1]! / m[i]!
    const h = a * a + b * b
    if (h > 9) {
      const k = 3 / Math.sqrt(h)
      t[i] = k * a * m[i]!
      t[i + 1] = k * b * m[i]!
    }
  }
  let d = `M${pts[0]!.x.toFixed(1)} ${pts[0]!.y.toFixed(1)}`
  for (let i = 0; i < n - 1; i++) {
    const s = dx[i]! / 3
    const c1x = pts[i]!.x + s
    const c1y = pts[i]!.y + t[i]! * s
    const c2x = pts[i + 1]!.x - s
    const c2y = pts[i + 1]!.y - t[i + 1]! * s
    d += ` C${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${pts[i + 1]!.x.toFixed(1)} ${pts[i + 1]!.y.toFixed(1)}`
  }
  return d
}

/** Downsample an array cleanly to at most `max` buckets preserving min/max shape. */
export function sampleSeries<T>(items: readonly T[], max = 180): T[] {
  if (items.length <= max) return [...items]
  const out: T[] = []
  const step = (items.length - 1) / Math.max(1, max - 1)
  for (let i = 0; i < max; i++) out.push(items[Math.round(i * step)]!)
  return out
}

/** Polar to cartesian on SVG circle (0 deg = top / 12 o'clock). */
export function polar(cx: number, cy: number, r: number, angleDeg: number): Pt {
  const rad = ((angleDeg - 90) * Math.PI) / 180
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) }
}

/** SVG arc path from startDeg to endDeg clockwise. */
export function arcPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const span = Math.max(0, Math.min(359.99, endDeg - startDeg))
  const s = polar(cx, cy, r, startDeg)
  const e = polar(cx, cy, r, startDeg + span)
  const large = span > 180 ? 1 : 0
  return `M${s.x.toFixed(2)} ${s.y.toFixed(2)} A${r.toFixed(2)} ${r.toFixed(2)} 0 ${large} 1 ${e.x.toFixed(2)} ${e.y.toFixed(2)}`
}
