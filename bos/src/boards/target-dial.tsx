// uihub: siso:bos-target-dial
// One number against its goal as a crisp semicircular arc dial, showing where the period pace expects you to be and a
// dashed projection arc of where you will land at this pace, plus a plain-language verdict.
import { BosFrame, formatPct } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { arcPath, chartValue, polar } from './scales.ts'
import './boards.css'

export interface TargetDialProps extends BosCommon {
  title: string
  /** The card around it already shows the title: it is only read aloud. */
  bare?: boolean
  subtitle?: string
  actual: number
  goal: number
  /** Fraction of the period elapsed (0 to 1), used to draw the pace notch and projected landing point. */
  elapsed?: number
  money?: boolean
  unit?: string
}

export function TargetDial({
  title,
  bare,
  subtitle,
  actual,
  goal,
  elapsed = 0.5,
  money,
  unit,
  status,
  why,
  onRetry,
  className,
}: TargetDialProps) {
  const t = useBosT()
  const fmt = (v: number) => chartValue(v, { money, unit })
  const safeGoal = goal > 0 ? goal : 0
  const share = safeGoal > 0 ? actual / safeGoal : 0
  const clamped = Math.max(0, Math.min(1, share))
  const safeElapsed = Math.max(0.01, Math.min(1, elapsed))
  const projected = elapsed > 0 ? actual / safeElapsed : actual
  const projShare = safeGoal > 0 ? projected / safeGoal : 0
  const projClamped = Math.max(0, Math.min(1, projShare))

  const startDeg = -115
  const sweepDeg = 230
  const degAt = (ratio: number) => startDeg + Math.max(0, Math.min(1, ratio)) * sweepDeg

  const cx = 130
  const cy = 122
  const r = 92
  const pacePos = polar(cx, cy, r, degAt(safeElapsed))
  const paceIn = polar(cx, cy, r - 14, degAt(safeElapsed))
  const paceOut = polar(cx, cy, r + 14, degAt(safeElapsed))
  const projPos = polar(cx, cy, r, degAt(projClamped))

  const gap = share - safeElapsed
  const tone: 'ok' | 'warn' | 'crit' | 'quiet' = safeGoal <= 0 ? 'quiet'
    : actual < 0 ? 'crit'
    : share >= 1 || gap >= -0.03 ? 'ok'
    : gap < -0.15 ? 'crit' : 'warn'

  const verdict = safeGoal <= 0 ? t('dial.noGoal')
    : share >= 1 ? t('dial.reached', { pct: formatPct(share, 0) })
    : gap >= 0.03 ? t('dial.ahead', { pct: formatPct(gap, 0) })
    : gap >= -0.03 ? t('dial.onPace')
    : t('dial.behind', { pct: formatPct(-gap, 0) })

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('dial.label')} height={230}>
      {() => (
        <figure className={['bos bos-dial', className].filter(Boolean).join(' ')} data-tone={tone} aria-label={title}>
          <figcaption className="bos-dial-head">
            {bare ? null : <h3>{title}</h3>}
            {subtitle ? <p>{subtitle}</p> : null}
          </figcaption>

          <div className="bos-dial-stage">
            <svg className="bos-dial-svg" viewBox="0 0 260 192" role="img" aria-label={`${title}: ${fmt(actual)} / ${fmt(safeGoal)} (${verdict})`}>
              {/* Background track */}
              <path d={arcPath(cx, cy, r, startDeg, startDeg + sweepDeg)} className="bos-dial-track" />

              {/* Projected landing arc (dashed extension beyond current actual) */}
              {safeGoal > 0 && projClamped > clamped ? (
                <path d={arcPath(cx, cy, r, degAt(clamped), degAt(projClamped))} className="bos-dial-proj" />
              ) : null}

              {/* Filled actual arc */}
              {clamped > 0 ? (
                <path d={arcPath(cx, cy, r, startDeg, Math.max(startDeg + 0.5, degAt(clamped)))} className="bos-dial-fill" />
              ) : null}

              {/* Expected pace notch */}
              {safeGoal > 0 ? (
                <line x1={paceIn.x} y1={paceIn.y} x2={paceOut.x} y2={paceOut.y} className="bos-dial-pace" />
              ) : null}

              {/* Projected landing marker */}
              {safeGoal > 0 && projClamped > 0 ? (
                <circle cx={projPos.x} cy={projPos.y} r={5} className="bos-dial-proj-dot" />
              ) : null}

              {/* Clean end labels separated from the arc endpoints */}
              <text x={polar(cx, cy, r + 4, startDeg).x} y={184} textAnchor="middle" className="bos-chart-tick">0</text>
              <text x={polar(cx, cy, r + 4, startDeg + sweepDeg).x} y={184} textAnchor="middle" className="bos-chart-tick">{safeGoal > 0 ? fmt(safeGoal) : '—'}</text>
            </svg>

            <div className="bos-dial-center">
              <strong className="bos-num" data-neg={actual < 0 || undefined}>{fmt(actual)}</strong>
              <span className="bos-num">{safeGoal > 0 ? t('dial.ofGoal', { goal: fmt(safeGoal) }) : t('dial.noGoal')}</span>
            </div>
          </div>

          <div className="bos-dial-foot">
            <span className="bos-dial-verdict">{verdict}</span>
            {safeGoal > 0 && elapsed > 0 && actual >= 0 ? (
              <span className="bos-dial-proj-note bos-num">
                {t('dial.landing', { value: fmt(projected), pct: formatPct(projShare, 0) })}
              </span>
            ) : null}
          </div>
          <span className="sr-only">{pacePos.x ? t('dial.paceAt', { pct: formatPct(safeElapsed, 0) }) : ''}</span>
        </figure>
      )}
    </BosFrame>
  )
}
