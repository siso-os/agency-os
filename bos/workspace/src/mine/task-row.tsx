// uihub: siso:task-row
import type { ReactNode } from 'react'
import { targetOf } from './plan.ts'
import { PlanButton } from './plan-button.tsx'
import type { Work } from './work.ts'
import { useTaskRow, type Leave } from './use-task-row.ts'
import './task-row.css'

export { useTaskRows, rowWork, useReopen, type Leave } from './use-task-row.ts'

type TaskProps = { quiet?: boolean; one: Work; leaving?: boolean; leave?: Leave; back?: () => void; children: ReactNode; ring?: ReactNode; hidePlan?: boolean; label?: boolean }
export function TaskRow({ quiet, one, leaving, leave, back, children, ring, hidePlan, label }: TaskProps) {
  const { checked, tick, t, disabled } = useTaskRow(one, quiet, leaving, leave)
  return <>
    {one.of === 'make' ? <span className="ws-tick" data-none="" /> :
      <button type="button" className="ws-tick ws-task-tick" aria-label={(checked ? t.undo : t.done) + ': ' + one.title}
        aria-pressed={checked} data-on={checked || undefined} disabled={disabled} aria-hidden={leaving || undefined} tabIndex={leaving ? -1 : undefined} onClick={leaving ? undefined : tick}>
        {ring ?? <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8 6 12 14 4" pathLength="1" /></svg>}
      </button>}
    {children}
    {!hidePlan && !checked ? <PlanButton quiet={quiet} target={targetOf(one)} title={one.title} label={label} /> : leaving && back ? <button type="button" className="ws-quiet ws-task-back" onClick={back}>{t.undo}</button> : null}
  </>
}
