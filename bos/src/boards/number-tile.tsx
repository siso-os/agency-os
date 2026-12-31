// uihub: siso:bos-number-tile
// One figure, its small trend line, and its change stated in plain words that never depend on colour alone. Wraps inside
// NumberBand so neighbouring tiles join edge-to-edge along single hairline dividers (never a row of lonely boxes).
import type { ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { BosFrame, Trunc, formatPct } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { chartValue, linearScale, monotonePath } from './scales.ts'
import './boards.css'

export interface NumberTileProps extends BosCommon {
  /** What the figure counts: Revenue, Active orders, Cash on hand. */
  label: string
  /** Current value (null shows an honest dash, never 0). */
  value: number | null
  /** Previous period value, used to build the plain-language change line. */
  previous?: number | null
  /** Short comparison period name (e.g. "last month"). */
  period?: string
  /** Whether rising is good ('up') or bad ('down', e.g. churn, refunds). */
  goodWhen?: 'up' | 'down'
  /** Optional small trend line (values oldest first). */
  trend?: readonly number[]
  /** Optional quiet context line under the change. */
  note?: string
  money?: boolean
  unit?: string
  percent?: boolean
  href?: string
  onOpen?: () => void
}

/** Joins neighbouring NumberTile components into one bordered hairline band. */
export function NumberBand({ children, label, className }: { children: ReactNode; label?: string; className?: string }) {
  const t = useBosT()
  return (
    <div className={['bos bos-nband', className].filter(Boolean).join(' ')} role="list" aria-label={label ?? t('ntile.bandLabel')}>
      {children}
    </div>
  )
}

export function NumberTile({
  label,
  value,
  previous = null,
  period,
  goodWhen = 'up',
  trend,
  note,
  money,
  unit,
  percent,
  href,
  onOpen,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: NumberTileProps) {
  const t = useBosT()
  const fmt = (v: number | null | undefined) => chartValue(v, { money, unit, percent })

  const spark = (() => {
    if (!trend || trend.length < 2) return ''
    const lo = Math.min(...trend)
    const hi = Math.max(...trend)
    const xAt = linearScale([0, trend.length - 1], [2, 82])
    const yAt = linearScale([lo, hi], [24, 3])
    return monotonePath(trend.map((v, i) => ({ x: xAt(i), y: yAt(v) })))
  })()

  const content = () => {
    const compareName = period ?? t('ntile.prevPeriod')
    let deltaText = ''
    let tone: 'ok' | 'crit' | 'flat' = 'flat'
    let dir: 'up' | 'down' | 'flat' = 'flat'

    if (value != null && previous != null) {
      if (previous === 0 && value !== 0) {
        deltaText = t('ntile.newIn', { period: compareName })
        dir = value > 0 ? 'up' : 'down'
      } else if (previous !== 0) {
        const ratio = (value - previous) / Math.abs(previous)
        if (Math.abs(ratio) < 0.001) {
          deltaText = t('ntile.unchanged', { period: compareName })
          dir = 'flat'
        } else if (ratio > 0) {
          deltaText = t('ntile.up', { pct: formatPct(ratio, 1), period: compareName })
          dir = 'up'
          tone = goodWhen === 'up' ? 'ok' : 'crit'
        } else {
          deltaText = t('ntile.down', { pct: formatPct(-ratio, 1), period: compareName })
          dir = 'down'
          tone = goodWhen === 'down' ? 'ok' : 'crit'
        }
      }
    }

    const Icon = dir === 'up' ? ArrowUpRight : dir === 'down' ? ArrowDownRight : Minus
    const body = (
      <>
        <div className="bos-ntile-top">
          <span className="bos-ntile-label"><Trunc>{label}</Trunc></span>
          {spark ? (
            <svg viewBox="0 0 84 28" className="bos-ntile-spark" aria-hidden="true">
              <path d={spark} className="bos-ntile-spark-line" />
            </svg>
          ) : null}
        </div>
        <strong className="bos-ntile-val bos-num" data-neg={value != null && value < 0 || undefined}>{fmt(value)}</strong>
        {deltaText ? (
          <span className="bos-ntile-delta" data-tone={tone}>
            <Icon aria-hidden="true" />
            <span>{deltaText}</span>
          </span>
        ) : note ? (
          <span className="bos-ntile-note"><Trunc>{note}</Trunc></span>
        ) : null}
        {deltaText && note ? <span className="bos-ntile-note"><Trunc>{note}</Trunc></span> : null}
      </>
    )

    const cls = ['bos bos-ntile', className].filter(Boolean).join(' ')
    if (href && !readOnly) return <a href={href} className={cls} role="listitem">{body}</a>
    if (onOpen && !readOnly) return <button type="button" onClick={onOpen} className={cls} role="listitem">{body}</button>
    return <div className={cls} role="listitem">{body}</div>
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('ntile.label')} height={98}>
      {content}
    </BosFrame>
  )
}
