// uihub: siso:bos-checks-panel
// What must be true before a thing is sent, grouped into blocks and warnings, each with its source and one-tap fix.
// Adapted from packages/ui/ours/checks-panel/ChecksPanel.tsx with per-check fix actions and BosFrame states.
import { useRef } from 'react'
import { useAfter } from '../hooks/time.ts'
import { Check, CircleSlash, TriangleAlert, Wrench } from 'lucide-react'
import { Button } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import type { CheckFinding, ChecksResult } from './checks-core.ts'
import './control.css'

export interface ChecksPanelProps extends BosCommon {
  /** Output of evaluateChecks(rules, ctx, tests); null shows empty frame. */
  result: ChecksResult | null
  /** One-tap fix handler for any blocking or warning finding. */
  onFix?: (finding: CheckFinding) => void
  /** Optional refusal button when blocks stop the send. */
  onRefuse?: () => void
  /** One short line under "All checks pass". */
  goodNote?: string
}

export function ChecksPanel({ result, onFix, onRefuse, goodNote, readOnly, status, why, onRetry, className }: ChecksPanelProps) {
  const t = useBosT()
  const blockRef = useRef<HTMLDivElement>(null)
  const blockKey = result ? result.blocks.map((f) => f.code).join(',') : ''
  useAfter(blockKey, 0, () => blockRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' }))

  const effective = (status ?? 'ready') === 'ready' && !result ? 'empty' : status

  return (
    <BosFrame status={effective} why={why} onRetry={onRetry} label={t('checks.label')} height={140}>
      {() => {
        if (!result) return null
        return (
          <div className={['bos bos-checks', className].filter(Boolean).join(' ')} aria-label={t('checks.label')}>
            {result.blocks.length > 0 ? (
              <div className="bos-checks-group" data-kind="block" ref={blockRef} role="alert">
                <div className="bos-checks-hd">
                  <CircleSlash size={16} aria-hidden="true" />
                  <span>{t('checks.blocked', { count: result.blocks.length })}</span>
                </div>
                <ul className="bos-checks-list">
                  {result.blocks.map((finding) => (
                    <li key={finding.code} className="bos-checks-item">
                      <div className="bos-checks-copy">
                        <span className="bos-checks-text">{finding.text}</span>
                        {finding.source ? <span className="bos-checks-src">{t('checks.source', { source: finding.source })}</span> : null}
                      </div>
                      {onFix && !readOnly ? (
                        <Button size="sm" variant="outline" onClick={() => onFix(finding)}>
                          <Wrench size={12} aria-hidden="true" />{finding.fixLabel ?? t('checks.fix')}
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
                {onRefuse && !readOnly ? (
                  <div className="bos-actions">
                    <Button size="sm" variant="ghost" onClick={onRefuse}>{t('checks.refuse')}</Button>
                  </div>
                ) : null}
              </div>
            ) : null}

            {result.warnings.length > 0 ? (
              <div className="bos-checks-group" data-kind="warn" role="status">
                <div className="bos-checks-hd">
                  <TriangleAlert size={16} aria-hidden="true" />
                  <span>{t('checks.warned', { count: result.warnings.length })}</span>
                </div>
                <ul className="bos-checks-list">
                  {result.warnings.map((finding) => (
                    <li key={finding.code} className="bos-checks-item">
                      <div className="bos-checks-copy">
                        <span className="bos-checks-text">{finding.text}</span>
                        {finding.source ? <span className="bos-checks-src">{t('checks.source', { source: finding.source })}</span> : null}
                      </div>
                      {onFix && !readOnly ? (
                        <Button size="sm" variant="outline" onClick={() => onFix(finding)}>
                          <Wrench size={12} aria-hidden="true" />{finding.fixLabel ?? t('checks.fix')}
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {result.ok ? (
              <div className="bos-checks-group" data-kind="ok" role="status">
                <div className="bos-checks-hd">
                  <Check size={16} aria-hidden="true" />
                  <span>{t('checks.allPass')}</span>
                </div>
                {goodNote ? <p className="bos-sub">{goodNote}</p> : null}
              </div>
            ) : null}
          </div>
        )
      }}
    </BosFrame>
  )
}
