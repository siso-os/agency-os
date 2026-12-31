// uihub: siso:bos-share-chart
// Parts of a whole as one honest bar with words on wide slices (tiny slivers stay clean and read in the legend below),
// or a crisp ring chart with the total centred. First series is --sys-action, stepping through tonal mixes before hues.
import { useId, useMemo, useState, type CSSProperties } from 'react'
import { BosFrame, formatPct } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { arcPath, chartValue } from './scales.ts'
import './boards.css'

export interface ShareSlice {
  id: string
  label: string
  value: number
  /** Optional "other" / residual flag drawn with a calm neutral hatch. */
  other?: boolean
}

export interface ShareChartProps extends BosCommon {
  title: string
  subtitle?: string
  slices: readonly ShareSlice[]
  /** One horizontal honest bar (default) or a ring with the total centred. */
  variant?: 'bar' | 'ring'
  money?: boolean
  unit?: string
  /** Hide slices under this label threshold inside the bar (always shown in the legend). Default 0.14 (14%). */
  inlineThreshold?: number
}

const SLICE_FILLS = [
  'var(--sys-action)',
  'color-mix(in oklab, var(--sys-action) 68%, var(--sys-surface))',
  'color-mix(in oklab, var(--sys-action) 42%, var(--sys-surface))',
  'var(--sys-series-2)',
  'var(--sys-series-3)',
  'var(--sys-series-4)',
  'var(--sys-series-5)',
]

export function ShareChart({
  title,
  subtitle,
  slices,
  variant = 'bar',
  money,
  unit,
  inlineThreshold = 0.14,
  status,
  why,
  onRetry,
  className,
}: ShareChartProps) {
  const t = useBosT()
  const patternId = useId().replace(/:/g, '')
  const [hovered, setHovered] = useState<string | null>(null)

  const effective = status == null || status === 'ready' ? (slices.length ? status : 'empty') : status
  const fmt = (v: number) => chartValue(v, { money, unit })

  const computed = useMemo(() => {
    const positive = slices.filter((s) => Number.isFinite(s.value) && s.value > 0)
    const total = positive.reduce((sum, s) => sum + s.value, 0)
    const hasNeg = slices.some((s) => s.value < 0)
    let angle = 0
    const parts = positive.map((s, idx) => {
      const share = total > 0 ? s.value / total : 0
      const startDeg = angle
      const endDeg = angle + share * 360
      angle = endDeg
      const fill = s.other ? `url(#${patternId}-other)` : SLICE_FILLS[idx % SLICE_FILLS.length]!
      const swatch = s.other ? 'var(--sys-surface-sunken)' : SLICE_FILLS[idx % SLICE_FILLS.length]!
      return { ...s, share, startDeg, endDeg, fill, swatch, idx }
    })
    return { total, parts, hasNeg }
  }, [slices, patternId])

  const activePart = hovered ? computed.parts.find((p) => p.id === hovered) ?? null : null

  return (
    <BosFrame status={effective} why={why} onRetry={onRetry} label={t('share.label')} height={variant === 'ring' ? 220 : 128}>
      {() => (
        <figure className={['bos bos-share', className].filter(Boolean).join(' ')} data-variant={variant} aria-label={title}>
          <figcaption className="bos-chart-head">
            <div>
              <h3>{title}</h3>
              {subtitle ? <p>{subtitle}</p> : null}
            </div>
            <div className="bos-chart-total">
              <strong className="bos-num">{fmt(activePart ? activePart.value : computed.total)}</strong>
              <span>{activePart ? `${activePart.label} · ${formatPct(activePart.share, 1)}` : t('share.total')}</span>
            </div>
          </figcaption>

          {computed.total <= 0 ? (
            <p className="bos-chart-note">{computed.hasNeg ? t('share.negativeNote') : t('share.zeroNote')}</p>
          ) : variant === 'bar' ? (
            <div className="bos-share-bar" role="img" aria-label={computed.parts.map((p) => `${p.label} ${formatPct(p.share, 0)}`).join(', ')}>
              {computed.parts.map((p) => {
                const showWord = p.share >= inlineThreshold
                return (
                  <button
                    key={p.id}
                    type="button"
                    className="bos-share-seg"
                    data-active={hovered === p.id || undefined}
                    data-other={p.other || undefined}
                    style={{
                      inlineSize: `${Math.max(0.5, p.share * 100)}%`,
                      ...(p.other ? {} : { '--seg': p.swatch }),
                    } as CSSProperties}
                    onPointerEnter={() => setHovered(p.id)}
                    onPointerLeave={() => setHovered(null)}
                    onFocus={() => setHovered(p.id)}
                    onBlur={() => setHovered(null)}
                    aria-label={`${p.label}: ${fmt(p.value)} (${formatPct(p.share, 1)})`}
                  >
                    {showWord ? (
                      <span className="bos-share-seg-text">
                        <em>{p.label}</em>
                        <strong className="bos-num">{formatPct(p.share, 0)}</strong>
                      </span>
                    ) : null}
                  </button>
                )
              })}
            </div>
          ) : (
            <div className="bos-share-ring-wrap">
              <svg className="bos-share-ring" viewBox="0 0 180 180" role="img" aria-label={computed.parts.map((p) => `${p.label} ${formatPct(p.share, 0)}`).join(', ')}>
                <defs>
                  <pattern id={`${patternId}-other`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                    <rect width="6" height="6" fill="var(--sys-surface-sunken)" />
                    <line x1="0" y1="0" x2="0" y2="6" stroke="var(--sys-line-strong)" strokeWidth="2" />
                  </pattern>
                </defs>
                <circle cx="90" cy="90" r="66" className="bos-share-ring-track" />
                {computed.parts.map((p) => {
                  const gap = computed.parts.length > 1 ? 1.5 : 0
                  const d = arcPath(90, 90, 66, p.startDeg + gap / 2, Math.max(p.startDeg + gap / 2 + 0.5, p.endDeg - gap / 2))
                  return (
                    <path
                      key={p.id}
                      d={d}
                      fill="none"
                      stroke={p.fill}
                      strokeWidth={hovered === p.id ? 26 : 22}
                      className="bos-share-arc"
                      data-active={hovered === p.id || undefined}
                      tabIndex={0}
                      onPointerEnter={() => setHovered(p.id)}
                      onPointerLeave={() => setHovered(null)}
                      onFocus={() => setHovered(p.id)}
                      onBlur={() => setHovered(null)}
                      aria-label={`${p.label}: ${fmt(p.value)} (${formatPct(p.share, 1)})`}
                    />
                  )
                })}
              </svg>
              <div className="bos-share-ring-center">
                <strong className="bos-num">{activePart ? formatPct(activePart.share, 0) : fmt(computed.total)}</strong>
                <span>{activePart ? activePart.label : t('share.total')}</span>
              </div>
            </div>
          )}

          <ul className="bos-share-legend">
            {computed.parts.map((p) => (
              <li
                key={p.id}
                data-active={hovered === p.id || undefined}
                onPointerEnter={() => setHovered(p.id)}
                onPointerLeave={() => setHovered(null)}
              >
                <i className="bos-share-swatch" data-other={p.other || undefined} style={p.other ? undefined : { background: p.swatch }} aria-hidden="true" />
                <span className="bos-share-name">{p.label}</span>
                <span className="bos-share-val bos-num">{fmt(p.value)}</span>
                <span className="bos-share-pct bos-num">{formatPct(p.share, 1)}</span>
              </li>
            ))}
          </ul>
        </figure>
      )}
    </BosFrame>
  )
}
