// uihub: siso:bos-funnel-flow
// Visual SVG ribbon funnel showing how many get through each stage and exactly where they fall out, with the steepest
// drop-off marked. Complements bos/src/analytics's list-style FunnelSteps without duplicating its id or export.
import { useMemo } from 'react'
import { formatNumber } from '@siso-blocks/ui'
import { BosFrame, formatPct } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './boards.css'

export interface FunnelFlowStage {
  id: string
  label: string
  value: number
}

export interface FunnelFlowProps extends BosCommon {
  title: string
  subtitle?: string
  stages: readonly FunnelFlowStage[]
  /** Compact height of the ribbon SVG (default 150). */
  height?: number
}

export function FunnelFlow({ title, subtitle, stages, height = 150, status, why, onRetry, className }: FunnelFlowProps) {
  const t = useBosT()
  const effective = status == null || status === 'ready' ? (stages.length ? status : 'empty') : status

  const model = useMemo(() => {
    const first = stages[0]?.value ?? 0
    const maxVal = Math.max(1, ...stages.map((s) => Math.max(0, s.value)))
    let worstIdx = -1
    let worstLoss = 0
    for (let i = 1; i < stages.length; i++) {
      const prev = stages[i - 1]!.value
      if (prev <= 0) continue
      const lossRate = 1 - stages[i]!.value / prev
      if (lossRate > worstLoss) { worstLoss = lossRate; worstIdx = i }
    }
    const items = stages.map((s, i) => {
      const prev = i > 0 ? stages[i - 1]!.value : null
      const ratio = maxVal > 0 ? Math.max(0, s.value) / maxVal : 0
      const stepRate = prev != null && prev > 0 ? s.value / prev : null
      const totalRate = first > 0 ? s.value / first : null
      const lost = prev != null && prev > s.value ? prev - s.value : 0
      return { ...s, ratio, stepRate, totalRate, lost, isDrop: i === worstIdx && worstLoss > 0 }
    })
    return { items, first, worstIdx }
  }, [stages])

  const W = 720
  const H = Math.max(120, height)
  const colCount = Math.max(1, model.items.length)
  const colW = W / colCount
  const midY = H / 2
  const maxBand = H - 24

  return (
    <BosFrame status={effective} why={why} onRetry={onRetry} label={t('fflow.label')} height={H + 96}>
      {() => (
        <figure className={['bos bos-fflow', className].filter(Boolean).join(' ')} aria-label={title}>
          <figcaption className="bos-chart-head">
            <div>
              <h3>{title}</h3>
              {subtitle ? <p>{subtitle}</p> : null}
            </div>
            {model.items.length >= 2 && model.first > 0 ? (
              <div className="bos-chart-total">
                <strong className="bos-num">{formatPct(model.items[model.items.length - 1]!.value / model.first, 1)}</strong>
                <span>{t('fflow.overall')}</span>
              </div>
            ) : null}
          </figcaption>

          <div className="bos-fflow-plot">
            <svg viewBox={`0 0 ${W} ${H}`} className="bos-fflow-svg" role="img" aria-label={model.items.map((s) => `${s.label}: ${formatNumber(s.value)}`).join(' → ')}>
              {model.items.map((s, i) => {
                const x0 = i * colW
                const x1 = x0 + colW
                const h0 = Math.max(s.value > 0 ? 12 : 2, s.ratio * maxBand)
                const next = model.items[i + 1]
                const h1 = next ? Math.max(next.value > 0 ? 12 : 2, next.ratio * maxBand) : h0
                const y0Top = midY - h0 / 2
                const y0Bot = midY + h0 / 2
                const y1Top = midY - h1 / 2
                const y1Bot = midY + h1 / 2
                const barW = colW * 0.64
                const barX = x0 + (colW - barW) / 2
                const cx = (barX + barW + (x1 + (colW - barW) / 2)) / 2
                const fillPct = Math.round(100 - (i / Math.max(1, colCount - 1)) * 55)

                return (
                  <g key={s.id}>
                    {next ? (
                      <path
                        d={`M${(barX + barW).toFixed(1)} ${y0Top.toFixed(1)} C${cx.toFixed(1)} ${y0Top.toFixed(1)}, ${cx.toFixed(1)} ${y1Top.toFixed(1)}, ${(x1 + (colW - barW) / 2).toFixed(1)} ${y1Top.toFixed(1)} L${(x1 + (colW - barW) / 2).toFixed(1)} ${y1Bot.toFixed(1)} C${cx.toFixed(1)} ${y1Bot.toFixed(1)}, ${cx.toFixed(1)} ${y0Bot.toFixed(1)}, ${(barX + barW).toFixed(1)} ${y0Bot.toFixed(1)} Z`}
                        className="bos-fflow-ribbon"
                        data-drop={next.isDrop || undefined}
                      />
                    ) : null}
                    <rect
                      x={barX}
                      y={y0Top}
                      width={barW}
                      height={h0}
                      rx={8}
                      fill={s.isDrop ? 'var(--sys-crit)' : `color-mix(in oklab, var(--sys-action) ${fillPct}%, var(--sys-surface))`}
                    />
                    <text
                      x={barX + barW / 2}
                      y={midY + 5}
                      textAnchor="middle"
                      className="bos-fflow-count"
                      data-dark={s.isDrop || fillPct >= 55 || undefined}
                    >
                      {formatNumber(s.value)}
                    </text>
                  </g>
                )
              })}
            </svg>
          </div>

          <ol className="bos-fflow-meta" style={{ gridTemplateColumns: `repeat(${Math.min(colCount, 6)}, minmax(0, 1fr))` }}>
            {model.items.map((s) => (
              <li key={s.id} data-drop={s.isDrop || undefined}>
                <strong>{s.label}</strong>
                <span className="bos-num">
                  {s.stepRate != null ? formatPct(s.stepRate, 0) : '100%'}
                  {s.lost > 0 ? ` · −${formatNumber(s.lost)}` : ''}
                </span>
                {s.isDrop ? <em className="bos-fflow-flag">{t('fflow.biggestDrop')}</em> : null}
              </li>
            ))}
          </ol>
        </figure>
      )}
    </BosFrame>
  )
}
