// uihub: siso:bos-funnel-steps
// A funnel as a list a person can read: each step's count, a bar against the top of the funnel, the conversion from the
// step before and from the top, and the biggest drop marked. The kit's FunnelChart draws the shape; this is the table
// form a manager acts on. Idea from 21st:bklitai__funnel-chart, rebuilt as a list on --sys roles.
import { TrendingDown } from 'lucide-react'
import { formatNumber } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, formatPct, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './analytics.css'

export interface FunnelStep {
  id: string
  label: string
  value: number
}

export interface FunnelStepsProps extends BosCommon {
  steps: FunnelStep[]
}

/** The index of the step with the worst conversion from the step before (null with fewer than two usable steps). */
export function biggestDrop(steps: readonly FunnelStep[]): number | null {
  let worst: number | null = null
  let worstRate = Infinity
  for (let i = 1; i < steps.length; i++) {
    const prev = steps[i - 1]!.value
    if (prev <= 0) continue
    const rate = steps[i]!.value / prev
    if (rate < worstRate && rate < 1) { worstRate = rate; worst = i }
  }
  return worst
}

export function FunnelSteps({ steps, status, why, onRetry, className }: FunnelStepsProps) {
  const t = useBosT()
  const win = useWindow(steps, 50)
  const effective = status == null || status === 'ready' ? (steps.length ? status : 'empty') : status
  return (
    <BosFrame status={effective} why={why} onRetry={onRetry} label={t('funnel.label')} height={56 * Math.min(5, Math.max(steps.length, 3))}>
      {() => {
        const top = Math.max(0, ...steps.map((step) => step.value))
        const first = steps[0]?.value ?? 0
        const drop = biggestDrop(steps)
        return (
          <div className={['bos bos-funnel', className].filter(Boolean).join(' ')}>
            <ol className="bos-list" aria-label={t('funnel.caption')}>
              {win.shown.map((step, i) => {
                const prev = i > 0 ? steps[i - 1]!.value : null
                const fromPrev = prev != null && prev > 0 ? step.value / prev : null
                const fromFirst = first > 0 ? step.value / first : null
                const width = top > 0 ? Math.max(0, step.value) / top : 0
                const isDrop = i === drop
                return (
                  <li key={step.id} className="bos-funnel-step" data-drop={isDrop || undefined}>
                    <div className="bos-funnel-head">
                      <span className="bos-funnel-name"><span className="bos-funnel-n bos-num" aria-hidden="true">{i + 1}</span><Trunc>{step.label}</Trunc></span>
                      <span className="bos-num bos-funnel-value" data-neg={step.value < 0 || undefined}>{formatNumber(step.value)}</span>
                    </div>
                    <div className="bos-bar" aria-hidden="true"><span style={{ inlineSize: `${width * 100}%` }} /></div>
                    <p className="bos-sub bos-num bos-funnel-rates">
                      {fromPrev != null ? <span>{t('funnel.fromPrev')} {formatPct(fromPrev)}</span> : null}
                      {i > 0 && fromFirst != null ? <span>{t('funnel.fromFirst')} {formatPct(fromFirst)}</span> : null}
                      {prev != null && prev > step.value ? <span>{t('funnel.dropped', { count: formatNumber(prev - step.value) })}</span> : null}
                      {isDrop ? <span className="bos-chip" data-tone="crit"><TrendingDown size={12} aria-hidden="true" />{t('funnel.biggestDrop')}</span> : null}
                    </p>
                  </li>
                )
              })}
            </ol>
            {win.hasMore ? <MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} /> : null}
          </div>
        )
      }}
    </BosFrame>
  )
}
