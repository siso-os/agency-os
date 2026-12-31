// origin: siso build. Goal steps strip (up to 5 steps, what happens at each step, tip-rush warmth glow 0..3,
// and edge-light sweep on goal reached — completely still under prefers-reduced-motion).
import { useHouse } from '../base/box.ts'
import type { Show } from '../base/model.ts'
import { goalPlanOf, warmthOf } from './goals.ts'
import { formatGoalValue, formatWhole } from './shows.ts'
import { useT } from './words.ts'

export function GoalStepsStrip({ show, now, onDark }: { show: Show; now: number; onDark?: boolean }) {
  const t = useT()
  const { lang } = useHouse()
  const plan = goalPlanOf(show)
  if (!show.goal || !plan.steps.length) return null

  const giftTimes = (show.talk ?? []).filter((one) => !one.held && (one.kind === 'gift' || (one.amount ?? 0) > 0)).map((one) => one.at)
  const figTimes = show.figures.filter((one) => (one.amount ?? 0) > 0).map((one) => one.at)
  const warmth = warmthOf([...giftTimes, ...figTimes], now)

  return (
    <div
      className={onDark ? 'ws-shw-steps ws-shw-steps-dark' : 'ws-shw-steps'}
      data-warm={warmth}
      data-reached={plan.reached || undefined}
      aria-label={t.goalSteps}
    >
      <div className="ws-shw-steps-head">
        <div>
          <b>{plan.activeStep?.label ?? show.goal.label}</b>
          {plan.activeStep?.then ? <span className="ws-shw-steps-then"> · {plan.activeStep.then}</span> : null}
        </div>
        <span className="ws-shw-steps-num">
          {show.goal.currency
            ? `${formatGoalValue(plan.current, show.goal, lang)} / ${formatGoalValue(plan.target, show.goal, lang)}`
            : `${formatWhole(plan.current, lang)} / ${formatWhole(plan.target, lang)}`}
          {plan.mode === 'repeat' && plan.laps > 0 ? ` · ×${plan.laps + 1}` : ''}
          {warmth >= 2 ? <em className="ws-shw-warm-tag">{t.warmthLabel}</em> : null}
        </span>
      </div>

      <ol className="ws-shw-steps-track">
        {plan.steps.map((step) => (
          <li key={step.id} className="ws-shw-step" data-done={step.done || undefined} data-active={step.active || undefined}>
            <div className="ws-shw-step-bar" aria-hidden="true">
              <i style={{ inlineSize: `${Math.round(step.fill * 100)}%` }} />
            </div>
            <div className="ws-shw-step-meta">
              <span>{step.label}</span>
              <small>{formatGoalValue(step.end, show.goal, lang)}</small>
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
