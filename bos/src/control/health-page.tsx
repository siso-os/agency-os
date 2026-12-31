// uihub: siso:bos-health-page
// Is everything working, in plain words: each part of the business carries its own last proof of life, unknown/skipped/
// neutral are never green, faults sort to the top, and each broken part names who is fixing what.
import { useMemo } from 'react'
import { RotateCcw, TriangleAlert, UserRound } from 'lucide-react'
import { Button, formatNumber, formatVnDateTime } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { sortHealthParts, summarizeHealth, type HealthPart, type HealthState } from './health-core.ts'
import './control.css'

export interface HealthPageProps extends BosCommon {
  /** Each part of the business with its own state and last proof of life. */
  parts: readonly HealthPart[]
  /** Optional misconfigured alert sink warning messages (from validateAlertSink). */
  alertSinkIssues?: readonly string[]
  /** Trigger a fresh check across parts. */
  onCheckAgain?: () => void
  /** Open one part's detail/log drawer. */
  onOpenPart?: (part: HealthPart) => void
}

const DOT_TONE: Record<HealthState, 'ok' | 'warn' | 'crit' | 'unknown'> = {
  ok: 'ok',
  degraded: 'warn',
  paused: 'warn',
  down: 'crit',
  blocked: 'crit',
  rejected: 'crit',
  unknown: 'unknown',
  stale: 'unknown',
  skipped: 'unknown',
  neutral: 'unknown',
}

const CHIP_TONE: Record<HealthState, 'ok' | 'warn' | 'crit' | 'quiet'> = {
  ok: 'ok',
  degraded: 'warn',
  paused: 'warn',
  down: 'crit',
  blocked: 'crit',
  rejected: 'crit',
  unknown: 'quiet',
  stale: 'quiet',
  skipped: 'quiet',
  neutral: 'quiet',
}

export function HealthPage({ parts, alertSinkIssues, onCheckAgain, onOpenPart, readOnly, status, why, onRetry, className }: HealthPageProps) {
  const t = useBosT()
  const ranked = useMemo(() => sortHealthParts(parts), [parts])
  const summary = useMemo(() => summarizeHealth(parts), [parts])
  const win = useWindow(ranked, 50)
  const effective = (status ?? 'ready') === 'ready' && !parts.length ? 'empty' : status

  return (
    <BosFrame status={effective} why={why} onRetry={onRetry} label={t('health.label')} height={360}>
      {() => {
        const headline =
          summary.counts.down + summary.counts.blocked + summary.counts.rejected > 0
            ? t('health.someCrit', { count: summary.counts.down + summary.counts.blocked + summary.counts.rejected })
            : summary.counts.paused + summary.counts.degraded > 0
              ? t('health.someWarn', { count: summary.counts.paused + summary.counts.degraded })
              : summary.unknown > 0
                ? t('health.someUnknown', { count: summary.unknown })
                : t('health.allOk')

        return (
          <section className={['bos bos-health', className].filter(Boolean).join(' ')} aria-label={t('health.label')}>
            <header className="bos-health-head">
              <div className="bos-health-lead">
                <h1 className="bos-ctl-display">{headline}</h1>
                <p className="bos-sub bos-num">{t('health.summaryLine', { ok: formatNumber(summary.green), total: formatNumber(summary.total) })}</p>
                <div className="bos-health-counts" role="status">
                  <span className="bos-chip bos-num" data-tone={summary.green > 0 ? 'ok' : 'quiet'}>{t('health.countOk', { n: formatNumber(summary.green) })}</span>
                  <span className="bos-chip bos-num" data-tone={summary.attention > 0 ? 'crit' : 'quiet'}>{t('health.countAttention', { n: formatNumber(summary.attention) })}</span>
                  <span className="bos-chip bos-num" data-tone={summary.unknown > 0 ? 'warn' : 'quiet'}>{t('health.countUnknown', { n: formatNumber(summary.unknown) })}</span>
                </div>
              </div>
              {onCheckAgain && !readOnly ? (
                <Button variant="outline" size="sm" onClick={onCheckAgain}><RotateCcw size={14} aria-hidden="true" />{t('health.checkAgain')}</Button>
              ) : null}
            </header>

            {alertSinkIssues?.length ? (
              <div className="bos-health-sink-warn" role="alert">
                <TriangleAlert size={14} aria-hidden="true" />
                <strong>{t('health.sinkBad')}:</strong>
                <span>{alertSinkIssues.join(' · ')}</span>
              </div>
            ) : null}

            <ul className="bos-health-list">
              {win.shown.map((part) => {
                const isGreen = part.state === 'ok'
                const proofText = part.lastProofAt
                  ? t('health.lastProof', { at: formatVnDateTime(part.lastProofAt) })
                  : t('health.noProof')
                const ownerText = part.owner
                  ? t('health.fixing', { who: part.owner })
                  : (!isGreen ? t('health.unassigned') : '')
                return (
                  <li key={part.id} className="bos-health-row" data-state={part.state} data-green={isGreen ? 'true' : 'false'}>
                    <span className="bos-health-dot" data-tone={DOT_TONE[part.state]} aria-hidden="true" />
                    <div className="bos-health-what">
                      <span className="bos-health-name"><Trunc>{part.name}</Trunc></span>
                      {part.detail ? <span className="bos-sub"><Trunc>{part.detail}</Trunc></span> : null}
                      {part.nextAction && !isGreen ? <span className="bos-sub">{part.nextAction}</span> : null}
                    </div>
                    <div className="bos-health-proof">
                      <span className="bos-num"><Trunc>{proofText}</Trunc></span>
                      {part.proofNote ? <span className="bos-ctl-mono">{part.proofNote}</span> : null}
                      {ownerText ? <span className="bos-health-owner"><UserRound size={12} aria-hidden="true" /><Trunc>{ownerText}</Trunc></span> : null}
                    </div>
                    <div className="bos-health-side">
                      <span className="bos-chip" data-tone={CHIP_TONE[part.state]}>{t(`health.state.${part.state}`)}</span>
                      {onOpenPart && !readOnly ? (
                        <Button variant="ghost" size="sm" onClick={() => onOpenPart(part)}>{t('alert.act')}</Button>
                      ) : null}
                    </div>
                  </li>
                )
              })}
            </ul>
            {win.hasMore ? <MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} /> : null}
          </section>
        )
      }}
    </BosFrame>
  )
}
