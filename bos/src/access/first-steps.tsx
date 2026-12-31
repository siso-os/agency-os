// uihub: siso:bos-first-steps
// The onboarding checklist that gets a new business to its first real result: each step opens and works in place,
// can be skipped or resumed later, and ends with a small Confetti finish moment.
import { useMemo, useState, type ReactNode } from 'react'
import { ArrowRight, Check, Clock3, HelpCircle } from 'lucide-react'
import { Button, formatNumber } from '@siso-blocks/ui'
import { Confetti, Scene } from '../art/index.ts'
import { BosFrame, MoreRow, useWindow } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import {
  AccessErrorBanner,
  BusyIcon,
  classifyAccessError,
  type AccessError,
} from './shell.tsx'
import './access.css'

export type FirstStepState = 'todo' | 'done' | 'skipped' | 'paused' | 'unconfirmed'

export interface FirstStepItem {
  id: string
  title: string
  /** One quiet line explaining the real result this step reaches. */
  note?: string
  state?: FirstStepState
  /** Inline content rendered inside the expanded step so work happens in place. */
  body?: ReactNode
  /** Action button label for this step. */
  actionLabel?: string
  skippable?: boolean
}

export interface FirstStepsProps extends BosCommon {
  title?: string
  steps: FirstStepItem[]
  /** Initial expanded step id; defaults to the first undone step. */
  defaultOpenId?: string
  onRunStep?: (stepId: string) => Promise<void>
  onSkipStep?: (stepId: string) => Promise<void>
  onLater?: () => void
  onFinish?: () => void
}

export function FirstSteps({
  title,
  steps,
  defaultOpenId,
  onRunStep,
  onSkipStep,
  onLater,
  onFinish,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: FirstStepsProps) {
  const t = useBosT()
  const [localStates, setLocalStates] = useState<Record<string, FirstStepState>>({})
  const firstTodo = useMemo(() => steps.find((s) => (localStates[s.id] ?? s.state ?? 'todo') === 'todo')?.id ?? null, [steps, localStates])
  const [openId, setOpenId] = useState<string | null>(defaultOpenId ?? firstTodo)
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [localError, setLocalError] = useState<AccessError | null>(null)

  const stateOf = (s: FirstStepItem): FirstStepState => localStates[s.id] ?? s.state ?? 'todo'
  const doneCount = useMemo(() => steps.filter((s) => stateOf(s) === 'done').length, [steps, localStates])
  const resolvedCount = useMemo(() => steps.filter((s) => { const st = stateOf(s); return st === 'done' || st === 'skipped' }).length, [steps, localStates])
  const allComplete = steps.length > 0 && resolvedCount === steps.length
  const pct = steps.length ? (doneCount / steps.length) * 100 : 0

  const { shown, total, step: pageStep, showMore, hasMore } = useWindow(steps, 10)

  const runAction = async (item: FirstStepItem, action: 'run' | 'skip') => {
    if (readOnly || pendingId || stateOf(item) === 'done') return
    setLocalError(null)
    setPendingId(item.id)
    try {
      if (action === 'run') await onRunStep?.(item.id)
      else await onSkipStep?.(item.id)
      const nextState: FirstStepState = action === 'run' ? 'done' : 'skipped'
      setLocalStates((prev) => ({ ...prev, [item.id]: nextState }))
      const nextTodo = steps.find((s) => s.id !== item.id && (localStates[s.id] ?? s.state ?? 'todo') === 'todo')
      setOpenId(nextTodo?.id ?? null)
    } catch (err) {
      setLocalError(classifyAccessError(err, 'generic'))
    } finally {
      setPendingId(null)
    }
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('accSteps.label')} height={340}>{() => (
      <div className={['bos bos-acc-steps', className].filter(Boolean).join(' ')}>
        {allComplete ? (
          <div className="bos-acc-steps-finish">
            <Confetti pieces={52} seed={11} />
            <Scene name="win" width={132} />
            <h2>{t('accSteps.finishTitle')}</h2>
            <p>{t('accSteps.finishHint')}</p>
            {onFinish && !readOnly ? (
              <Button type="button" className="mt-2 h-11 gap-2 rounded-[10px] px-5 text-sm font-semibold" onClick={onFinish}>
                <span>{t('accSteps.finishBtn')}</span>
                <ArrowRight aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        ) : (
          <>
            <div className="bos-acc-steps-head">
              <div>
                <h2>{title ?? t('accSteps.title')}</h2>
              </div>
              <div className="bos-acc-steps-meta">
                <span>{t('accSteps.count', { done: formatNumber(doneCount), total: formatNumber(steps.length) })}</span>
                {onLater && !readOnly ? (
                  <button type="button" className="bos-acc-link" onClick={onLater}>{t('accSteps.later')}</button>
                ) : null}
              </div>
            </div>

            <div
              className="bos-acc-progress"
              style={{ marginBlockStart: 0 }}
              role="progressbar"
              aria-label={t('accSteps.progress')}
              aria-valuemin={0}
              aria-valuemax={Math.max(1, steps.length)}
              aria-valuenow={doneCount}
            >
              <span style={{ inlineSize: `${pct}%` }} />
            </div>

            <AccessErrorBanner error={localError} onRetry={onRetry} />

            <ol className="bos-acc-steps-list">
              {shown.map((item, idx) => {
                const st = stateOf(item)
                const isOpen = !readOnly && openId === item.id && st !== 'done'
                const busyRow = pendingId === item.id
                return (
                  <li key={item.id} className="bos-acc-step-item" data-state={isOpen ? 'open' : st}>
                    <button
                      type="button"
                      className="bos-acc-step-btn"
                      aria-expanded={isOpen}
                      onClick={() => setOpenId(isOpen ? null : item.id)}
                    >
                      <span className="bos-acc-step-dot" aria-hidden="true">
                        {st === 'done' ? <Check /> : st === 'paused' ? <Clock3 /> : st === 'unconfirmed' ? <HelpCircle /> : formatNumber(idx + 1)}
                      </span>
                      <span className="bos-acc-step-title">
                        <b dir="auto">{item.title}</b>
                        {item.note && !isOpen ? <small dir="auto">{item.note}</small> : null}
                      </span>
                      <span className="bos-acc-step-state">
                        {st === 'done' ? t('accSteps.done')
                          : st === 'skipped' ? t('accSteps.skipped')
                            : st === 'paused' ? t('accSteps.paused')
                              : st === 'unconfirmed' ? t('accSteps.unconfirmed')
                                : ''}
                      </span>
                    </button>

                    {isOpen ? (
                      <div className="bos-acc-step-body">
                        {item.note ? <p dir="auto">{item.note}</p> : null}
                        {item.body}
                        <div className="bos-acc-step-actions">
                          <Button
                            type="button"
                            className="h-9 gap-2 rounded-[10px] px-4 text-sm font-semibold max-sm:h-11"
                            disabled={Boolean(pendingId)}
                            onClick={() => void runAction(item, 'run')}
                          >
                            {busyRow ? <BusyIcon /> : null}
                            <span>{busyRow ? t('accSteps.working') : item.actionLabel ?? t('accSteps.start')}</span>
                          </Button>
                          {item.skippable !== false ? (
                            <Button
                              type="button"
                              variant="ghost"
                              className="h-9 rounded-[10px] px-3 text-sm text-[var(--sys-ink-muted)] max-sm:h-11"
                              disabled={Boolean(pendingId)}
                              onClick={() => void runAction(item, 'skip')}
                            >
                              {t('accSteps.skip')}
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    ) : null}
                  </li>
                )
              })}
            </ol>
            {hasMore ? <MoreRow shown={shown.length} total={total} step={pageStep} onMore={showMore} /> : null}
          </>
        )}
      </div>
    )}</BosFrame>
  )
}
