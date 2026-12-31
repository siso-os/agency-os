// uihub: siso:bos-context-meter
// Compact token/context window usage ring and bar with plain readout ("42k / 200k · 21%"), optional breakdown
// (system, documents, conversation, output), and clear warning words before the assistant runs out of room.
// Shape adapted from ai-elements:context (Apache-2.0) and karaui:context-meter, rewritten on --sys tokens.
import { formatNumber } from '@siso-blocks/ui'
import { BosFrame, formatPct } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './ai.css'

export interface ContextBreakdown {
  system?: number
  docs?: number
  chat?: number
  output?: number
}

export interface ContextMeterProps extends BosCommon {
  /** Tokens currently used. */
  usedTokens: number
  /** Maximum context window tokens. */
  maxTokens: number
  /** Optional segment breakdown for the bar view. */
  breakdown?: ContextBreakdown
  /** Optional model or workspace label. */
  label?: string
  /** Compact inline ring + readout mode. */
  compact?: boolean
}

function formatCompactTokens(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '—'
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 100_000 ? 0 : 1).replace(/\.0$/, '')}k`
  return formatNumber(Math.round(n))
}

export function ContextMeter({
  usedTokens,
  maxTokens,
  breakdown,
  label,
  compact,
  status,
  why,
  onRetry,
  className,
}: ContextMeterProps) {
  const t = useBosT()
  return (
    <BosFrame inline={compact} status={status} why={why} onRetry={onRetry} label={t('ctx.label')} width={140} height={84}>
      {() => {
        const safeMax = Number.isFinite(maxTokens) && maxTokens > 0 ? maxTokens : 1
        const safeUsed = Number.isFinite(usedTokens) && usedTokens > 0 ? Math.min(usedTokens, safeMax) : 0
        const ratio = safeUsed / safeMax
        const tone = ratio >= 0.9 ? 'crit' : ratio >= 0.75 ? 'warn' : 'ok'
        const stateWord = tone === 'crit' ? t('ctx.nearFull') : tone === 'warn' ? t('ctx.gettingFull') : t('ctx.roomy')
        const r = 11
        const c = 2 * Math.PI * r
        const dashOffset = c * (1 - ratio)
        const readout = `${formatCompactTokens(safeUsed)} / ${formatCompactTokens(safeMax)}`

        const segments = breakdown
          ? ([
              { key: 'system', value: Math.max(0, breakdown.system ?? 0) },
              { key: 'docs', value: Math.max(0, breakdown.docs ?? 0) },
              { key: 'chat', value: Math.max(0, breakdown.chat ?? 0) },
              { key: 'output', value: Math.max(0, breakdown.output ?? 0) },
            ] as const).filter((s) => s.value > 0)
          : []

        if (compact) {
          return (
            <span
              className={['bos-ctx-inline', className].filter(Boolean).join(' ')}
              data-tone={tone}
              role="meter"
              aria-valuemin={0}
              aria-valuemax={safeMax}
              aria-valuenow={Math.round(safeUsed)}
              aria-valuetext={`${readout}, ${stateWord}`}
              aria-label={label ?? t('ctx.label')}
            >
              <svg width="24" height="24" viewBox="0 0 28 28" aria-hidden="true">
                <circle cx="14" cy="14" r={r} className="bos-ctx-track" />
                <circle
                  cx="14"
                  cy="14"
                  r={r}
                  className="bos-ctx-arc"
                  strokeDasharray={`${c} ${c}`}
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <span className="bos-num bos-ctx-readout">{readout}</span>
              <span className="bos-ctx-word">{stateWord}</span>
            </span>
          )
        }

        return (
          <section
            className={['bos bos-panel bos-ctx', className].filter(Boolean).join(' ')}
            data-tone={tone}
            role="meter"
            aria-valuemin={0}
            aria-valuemax={safeMax}
            aria-valuenow={Math.round(safeUsed)}
            aria-valuetext={`${readout}, ${stateWord}`}
            aria-label={label ?? t('ctx.label')}
          >
            <header className="bos-ctx-head">
              <div className="bos-ctx-ring-wrap">
                <svg width="34" height="34" viewBox="0 0 28 28" aria-hidden="true">
                  <circle cx="14" cy="14" r={r} className="bos-ctx-track" />
                  <circle
                    cx="14"
                    cy="14"
                    r={r}
                    className="bos-ctx-arc"
                    strokeDasharray={`${c} ${c}`}
                    strokeDashoffset={dashOffset}
                  />
                </svg>
                <div>
                  <span className="bos-ctx-title">{label ?? t('ctx.label')}</span>
                  <strong className="bos-num bos-ctx-big">{readout}</strong>
                </div>
              </div>
              <span className="bos-ctx-pill" data-tone={tone}>
                {stateWord} · <span className="bos-num">{formatPct(ratio, 0)}</span>
              </span>
            </header>

            <div className="bos-ctx-bar" aria-hidden="true">
              {segments.length ? (
                segments.map((seg) => (
                  <span
                    key={seg.key}
                    data-seg={seg.key}
                    style={{ inlineSize: `${Math.min(100, (seg.value / safeMax) * 100)}%` }}
                  />
                ))
              ) : (
                <span data-seg="chat" style={{ inlineSize: `${Math.min(100, ratio * 100)}%` }} />
              )}
            </div>

            {segments.length ? (
              <dl className="bos-ctx-legend">
                {segments.map((seg) => (
                  <div key={seg.key}>
                    <dt><i data-seg={seg.key} aria-hidden="true" />{t(`ctx.seg.${seg.key}`)}</dt>
                    <dd className="bos-num">{formatCompactTokens(seg.value)}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </section>
        )
      }}
    </BosFrame>
  )
}
