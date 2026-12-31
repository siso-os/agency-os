// uihub: siso:bos-confidence-meter
// How sure an agent is, 0 to 1, as five segments, a word (Thấp, Vừa, Cao) and the percent, never colour alone.
// role="meter" with its values; what the score rests on is on hover.
import { BosFrame, formatPct } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './ai.css'

export interface ConfidenceMeterProps extends BosCommon {
  /** 0 to 1. Values outside are clamped. */
  value: number
  /** What the score rests on: "12 đơn giống nhau trong 30 ngày". */
  basis?: string
}

export function confidenceBand(value: number): 'low' | 'mid' | 'high' {
  return value < 0.5 ? 'low' : value < 0.8 ? 'mid' : 'high'
}

export function ConfidenceMeter({ value, basis, status, why, onRetry, className }: ConfidenceMeterProps) {
  const t = useBosT()
  return (
    <BosFrame inline status={status} why={why} onRetry={onRetry} label={t('conf.label')} width={128}>
      {() => {
        const v = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0
        const band = confidenceBand(v)
        const word = t(band === 'low' ? 'conf.low' : band === 'mid' ? 'conf.mid' : 'conf.high')
        const filled = v === 0 ? 0 : Math.max(1, Math.round(v * 5))
        const aria = t('conf.aria', { pct: formatPct(v, 0), word })
        return (
          <span className={['bos-conf', className].filter(Boolean).join(' ')} data-band={band} role="meter" aria-valuemin={0} aria-valuemax={100}
            aria-valuenow={Math.round(v * 100)} aria-valuetext={aria} aria-label={t('conf.label')} title={basis ? t('conf.basis', { basis }) : aria}>
            <span className="bos-conf-segs" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <span key={i} data-on={i < filled || undefined} />)}</span>
            <span className="bos-conf-word">{word}</span>
            <span className="bos-num bos-muted">{formatPct(v, 0)}</span>
          </span>
        )
      }}
    </BosFrame>
  )
}
