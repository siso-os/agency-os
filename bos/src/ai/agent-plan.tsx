// uihub: siso:bos-agent-plan
// An agent's ordered plan with steps, live progress count, expandable details, and stop/retry controls.
// Shape from ai-elements:plan (Apache-2.0) and hyperblur:agent-steps (MIT), rewritten on --sys tokens.
import { useState } from 'react'
import { Check, ChevronDown, Circle, LoaderCircle, RotateCcw, Square, X } from 'lucide-react'
import { Button, StatusBadge, type Tone } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './ai.css'

export type PlanStepStatus = 'pending' | 'active' | 'done' | 'failed' | 'skipped' | 'stopped'

export interface PlanStep {
  id: string
  title: string
  detail?: string
  status: PlanStepStatus
}

export interface AgentPlanProps extends BosCommon {
  title: string
  description?: string
  steps: PlanStep[]
  /** Stop the running plan. */
  onStop?: () => void
  defaultOpen?: boolean
}

function overallState(steps: PlanStep[]): { key: 'running' | 'failed' | 'stopped' | 'done' | 'pending'; tone: Tone } {
  if (steps.some((s) => s.status === 'failed')) return { key: 'failed', tone: 'crit' }
  if (steps.some((s) => s.status === 'active')) return { key: 'running', tone: 'live' }
  if (steps.some((s) => s.status === 'stopped')) return { key: 'stopped', tone: 'warn' }
  if (steps.length && steps.every((s) => s.status === 'done' || s.status === 'skipped')) return { key: 'done', tone: 'ok' }
  return { key: 'pending', tone: 'quiet' }
}

export function AgentPlan({
  title,
  description,
  steps,
  onStop,
  defaultOpen = true,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: AgentPlanProps) {
  const t = useBosT()
  const [open, setOpen] = useState(defaultOpen)
  const effective = (status ?? 'ready') === 'ready' && !steps.length ? 'empty' : status
  const win = useWindow(steps, 40)

  return (
    <BosFrame status={effective} why={why} onRetry={onRetry} label={t('plan.label')} height={180}>
      {() => {
        const state = overallState(steps)
        const doneCount = steps.filter((s) => s.status === 'done' || s.status === 'skipped').length
        const pct = steps.length ? Math.round((doneCount / steps.length) * 100) : 0

        return (
          <section className={['bos bos-panel bos-plan', className].filter(Boolean).join(' ')} data-state={state.key} aria-label={title}>
            <header className="bos-plan-head">
              <div className="bos-plan-head-copy">
                <div className="bos-plan-title-row">
                  <h3 className="bos-title"><Trunc>{title}</Trunc></h3>
                  <StatusBadge tone={state.tone}>{t(`plan.state.${state.key}`)}</StatusBadge>
                </div>
                {description ? <p className="bos-sub" dir="auto">{description}</p> : null}
              </div>
              <div className="bos-plan-head-tools">
                <span className="bos-num bos-muted bos-plan-count">{doneCount}/{steps.length}</span>
                {!readOnly && state.key === 'running' && onStop ? (
                  <Button size="sm" variant="outline" onClick={onStop}>
                    <Square size={12} aria-hidden="true" />
                    {t('plan.stop')}
                  </Button>
                ) : null}
                {!readOnly && (state.key === 'failed' || state.key === 'stopped') && onRetry ? (
                  <Button size="sm" variant="outline" onClick={onRetry}>
                    <RotateCcw size={12} aria-hidden="true" />
                    {t('core.retry')}
                  </Button>
                ) : null}
                <button
                  type="button"
                  className="bos-plan-toggle"
                  aria-expanded={open}
                  aria-label={t('plan.toggle')}
                  onClick={() => setOpen((v) => !v)}
                >
                  <ChevronDown size={15} aria-hidden="true" />
                </button>
              </div>
            </header>

            <div className="bos-plan-progress" aria-hidden="true">
              <span style={{ inlineSize: `${pct}%` }} />
            </div>

            {open ? (
              <>
                <ol className="bos-plan-steps">
                  {win.shown.map((step, i) => (
                    <li
                      key={step.id}
                      className="bos-plan-step"
                      data-status={step.status}
                      aria-current={step.status === 'active' ? 'step' : undefined}
                    >
                      {i < win.shown.length - 1 ? <span className="bos-plan-line" aria-hidden="true" /> : null}
                      <span className="bos-plan-mark" aria-hidden="true">
                        {step.status === 'done' ? <Check size={11} /> :
                         step.status === 'failed' ? <X size={11} /> :
                         step.status === 'active' ? <LoaderCircle size={12} className="bos-ai-spin" /> :
                         step.status === 'stopped' ? <Square size={9} /> :
                         <Circle size={6} />}
                      </span>
                      <div className="bos-plan-step-body">
                        <span className="bos-plan-step-title">
                          <Trunc lines={2}>{step.title}</Trunc>
                          <span className="sr-only"> ({t(`plan.step.${step.status}`)})</span>
                        </span>
                        {step.detail ? <p className="bos-plan-step-detail" dir="auto">{step.detail}</p> : null}
                      </div>
                    </li>
                  ))}
                </ol>
                {win.hasMore ? <MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} /> : null}
              </>
            ) : null}
          </section>
        )
      }}
    </BosFrame>
  )
}
