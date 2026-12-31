// uihub: siso:bos-target-progress
// A target for the period with where it should be by now: one bar for the actual, a mark for the pace (the share of the
// period gone), and the verdict in words (ahead, on pace, behind, reached). Past 100% is said, not drawn past the end.
// Pattern from another SISO product packages/ui/src/progress/progress.tsx and the kit's BulletChart, as one row for a report.
import { BosFrame, Trunc, formatPct } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { fullValue, shortValue } from './format.ts'
import './analytics.css'

export interface TargetProgressProps extends BosCommon {
  /** What the target is: Doanh thu tháng 11. */
  label: string
  actual: number
  /** Null or 0 when no target is set. */
  target: number | null
  /** Share of the period gone, 0 to 1 (10 of 30 days = 0.33). */
  elapsed: number
  money?: boolean
  unit?: string
}

export function TargetProgress({ label, actual, target, elapsed, money, unit, status, why, onRetry, className }: TargetProgressProps) {
  const t = useBosT()
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('target.label')} height={64}>
      {() => {
        const pace = Math.max(0, Math.min(1, elapsed))
        const head = (
          <div className="bos-head">
            <span className="bos-target-label"><Trunc>{label}</Trunc></span>
            <span className="bos-num bos-target-of" title={target ? `${fullValue(actual, money, unit)} / ${fullValue(target, money, unit)}` : fullValue(actual, money, unit)}>
              {target ? t('target.of', { actual: shortValue(actual, money, unit), target: shortValue(target, money, unit) }) : shortValue(actual, money, unit)}
            </span>
          </div>
        )
        if (!target) return <div className={['bos bos-target', className].filter(Boolean).join(' ')} data-tone="quiet">{head}<p className="bos-sub">{t('target.noTarget')}</p></div>
        const share = actual / target
        const fill = Math.max(0, Math.min(1, share))
        const gap = share - pace
        const verdict = actual < 0 ? t('target.below', { amount: fullValue(-actual, money, unit) })
          : share >= 1 ? (share > 1 ? t('target.done', { over: shortValue(actual - target, money, unit) }) : t('target.reached'))
          : Math.abs(gap) < 0.02 ? t('target.on') : gap > 0 ? t('target.ahead', { pct: formatPct(gap, 0) }) : t('target.behind', { pct: formatPct(-gap, 0) })
        const tone = actual < 0 ? 'crit' : share >= 1 || gap >= -0.02 ? 'ok' : gap < -0.15 ? 'crit' : 'warn'
        return (
          <div className={['bos bos-target', className].filter(Boolean).join(' ')} data-tone={tone}>
            {head}
            <div className="bos-target-track">
              <div className="bos-bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fill * 100)} aria-valuetext={`${formatPct(share, 0)} · ${verdict}`}><span style={{ inlineSize: `${fill * 100}%` }} /></div>
              <span className="bos-target-pace" style={{ insetInlineStart: `${pace * 100}%` }} title={t('target.pace', { pct: formatPct(pace, 0) })} aria-hidden="true" />
            </div>
            <p className="bos-sub bos-target-verdict"><span className="bos-num">{formatPct(share, 0)}</span> · {verdict}</p>
          </div>
        )
      }}
    </BosFrame>
  )
}
