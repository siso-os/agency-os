// uihub: siso:bos-doc-timeline
// Where a document is in its life (draft -> sent -> approved -> paid), with who moved it and when.
// Completed and active steps sit on the primary bar with aria-current="step"; cancelled or dropped stages are isolated
// in a separate terminal list below. Imported entries with actor === null display honestly as "Unknown (imported)".
import { Check, CircleDashed, CircleDot, SkipForward, X } from 'lucide-react'
import { formatVnDateTime } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './docs.css'

export type DocStepState = 'done' | 'current' | 'todo' | 'skipped' | 'failed'

export interface DocStep {
  key: string
  /** The step's name as defined by the host workflow. */
  label: string
  state: DocStepState
  /** When it happened, ISO with offset. */
  at?: string
  /** Who did it. Pass `null` for imported legacy entries with an unknown actor (never substituted with "System"). */
  by?: string | null
  /** One line: the reason for a cancel, the approval note. */
  note?: string
}

export interface DocTimelineProps extends BosCommon {
  steps: DocStep[]
}

const ICON = { done: Check, current: CircleDot, todo: CircleDashed, skipped: SkipForward, failed: X }

/** Orders imported status history newest-first, caps at `limit` (default 500), and preserves `by: null` untouched. */
export function normalizeImportedHistory(entries: readonly DocStep[], limit = 500): DocStep[] {
  const safeLimit = Math.max(0, Math.floor(limit))
  return [...entries]
    .sort((a, b) => {
      const ta = a.at ? Date.parse(a.at) : Number.NEGATIVE_INFINITY
      const tb = b.at ? Date.parse(b.at) : Number.NEGATIVE_INFINITY
      return tb - ta
    })
    .slice(0, safeLimit)
    .map((entry) => ({ ...entry, by: entry.by === undefined ? undefined : entry.by }))
}

export function DocTimeline({ steps, status, why, onRetry, className }: DocTimelineProps) {
  const t = useBosT()
  const effective = (status == null || status === 'ready') && !steps.length ? 'empty' : status
  return (
    <BosFrame status={effective} why={why} onRetry={onRetry} label={t('timeline.label')} height={72}>
      {() => {
        const primarySteps = steps.filter((step) => step.state !== 'failed')
        const droppedSteps = steps.filter((step) => step.state === 'failed')
        const renderMeta = (step: DocStep) => {
          const actor = step.by === null ? t('timeline.unknownImported') : step.by ? t('timeline.by', { name: step.by }) : ''
          if (!step.at && !actor) return null
          return (
            <span className="bos-sub bos-num">
              {step.at ? formatVnDateTime(step.at) : ''}
              {step.at && actor ? ' · ' : ''}
              {actor}
            </span>
          )
        }
        return (
          <div className={['bos bos-tl-wrap', className].filter(Boolean).join(' ')}>
            {primarySteps.length ? (
              <ol className="bos-tl" aria-label={t('timeline.caption')}>
                {primarySteps.map((step) => {
                  const Icon = ICON[step.state]
                  return (
                    <li key={step.key} className="bos-tl-step" data-state={step.state} aria-current={step.state === 'current' ? 'step' : undefined}>
                      <span className="bos-tl-dot" aria-hidden="true"><Icon size={14} /></span>
                      <div className="bos-tl-text">
                        <span className="bos-tl-label"><span dir="auto">{step.label}</span><span className="sr-only">: {t(`timeline.${step.state}`)}</span></span>
                        {renderMeta(step)}
                        {step.note ? <span className="bos-sub bos-tl-note" dir="auto">{step.note}</span> : null}
                      </div>
                    </li>
                  )
                })}
              </ol>
            ) : null}
            {droppedSteps.length ? (
              <ul className="bos-tl-dropped" aria-label={t('timeline.dropped')}>
                {droppedSteps.map((step) => {
                  const Icon = ICON.failed
                  return (
                    <li key={step.key} className="bos-tl-dropped-item" data-state="failed">
                      <span className="bos-tl-dot" aria-hidden="true"><Icon size={14} /></span>
                      <div className="bos-tl-text">
                        <span className="bos-tl-label"><span dir="auto">{step.label}</span><span className="sr-only">: {t('timeline.failed')}</span></span>
                        {renderMeta(step)}
                        {step.note ? <span className="bos-sub bos-tl-note" dir="auto">{step.note}</span> : null}
                      </div>
                    </li>
                  )
                })}
              </ul>
            ) : null}
          </div>
        )
      }}
    </BosFrame>
  )
}
