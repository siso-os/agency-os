// uihub: siso:os-stage-flow
// All the work of one kind, by stage: a column per stage whose bar is as tall as its share, the count under it and the
// money standing there. A pile-up is seen before it is read. Each column opens the list at that stage. StageRail is the
// same stages for one record: what it passed, where it stands, what is left. StageMark is one stage in a row or a card: a
// small dial that fills as the work moves on, so a list shows how far each line is without a colour to learn.
import { Check } from 'lucide-react'
import { formatMoneyShort, formatNumber } from '@siso-blocks/ui'
import './frame.css'

export interface FlowStage {
  id: string
  name: string
  count: number
  /** Whole minor units standing at this stage. Left out: no money line. */
  money?: number | null
  kind?: 'open' | 'done'
  href?: string
}

export function StageFlow({ stages, label }: { stages: FlowStage[]; label: string }) {
  const top = Math.max(1, ...stages.map((stage) => stage.count))
  return (
    <ol className="osf-flow" aria-label={label} tabIndex={0}>
      {stages.map((stage) => {
        const inside = <>
          <span className="osf-flow-bar" aria-hidden="true" />
          <span className="osf-flow-count">{formatNumber(stage.count)}</span>
          <span className="osf-flow-name">{stage.name}</span>
          {stage.money ? <span className="osf-flow-money">{formatMoneyShort(stage.money)}</span> : null}
        </>
        const shared = { className: 'osf-flow-step', 'data-kind': stage.kind ?? 'open', 'data-empty': stage.count ? undefined : '', style: { '--share': stage.count / top } as React.CSSProperties }
        return <li key={stage.id} data-flow-stage={stage.id}>{stage.href ? <a href={stage.href} {...shared}>{inside}</a> : <div {...shared}>{inside}</div>}</li>
      })}
    </ol>
  )
}

/** One stage with its dial. `share` is how far along the main line it stands, 0 to 1 (`stageShare` works it out). */
export function StageMark({ name, kind = 'open', share = .5 }: { name: string; kind?: RailStage['kind']; share?: number }) {
  return (
    <span className="osf-mark-stage" data-kind={kind}>
      <svg viewBox="0 0 14 14" aria-hidden="true">
        {kind === 'done' || kind === 'dropped' ? <><circle cx="7" cy="7" r="6.5" fill="currentColor" /><path d={kind === 'done' ? 'M4.2 7.3 6.2 9.2 9.9 5.1' : 'M5 5l4 4M9 5l-4 4'} fill="none" stroke="var(--sys-surface)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></>
          : <><circle cx="7" cy="7" r="5.75" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray={kind === 'start' ? '2 1.6' : undefined} />{kind === 'start' ? null : <circle cx="7" cy="7" r="1.9" fill="none" stroke="currentColor" strokeWidth="3.8" pathLength="100" strokeDasharray={`${Math.round(Math.min(.92, Math.max(.12, share)) * 100)} 100`} transform="rotate(-90 7 7)" />}</>}
      </svg>
      <span>{name}</span>
    </span>
  )
}
/** Where a stage stands on the line, 0 at the first to 1 at the last; stages that drop the work are not on it. */
export function stageShare(stages: RailStage[], id: string): number {
  const line = stages.filter((stage) => stage.kind !== 'dropped'), at = line.findIndex((stage) => stage.id === id)
  return line.length > 1 && at >= 0 ? at / (line.length - 1) : 0
}

export interface RailStage { id: string; name: string; kind?: 'start' | 'open' | 'done' | 'dropped' }

/** The main line of the stages (what a record can pass on its way), with the current one marked. A record that was
 *  dropped shows the main line shut at its end. */
export function StageRail({ stages, current, label }: { stages: RailStage[]; current: string; label: string }) {
  const at = stages.find((stage) => stage.id === current)
  const line = stages.filter((stage) => stage.kind !== 'dropped' || stage.id === current)
  const now = line.findIndex((stage) => stage.id === current)
  const ended = at?.kind === 'done' ? 'done' : at?.kind === 'dropped' ? 'dropped' : undefined
  return (
    <ol className="osf-rail" aria-label={label} data-ended={ended}>
      {line.map((stage, index) => {
        const state = index === now ? 'now' : index < now && ended !== 'dropped' ? 'past' : 'left'
        return <li key={stage.id} data-state={state} aria-current={state === 'now' ? 'step' : undefined}><i aria-hidden="true" /><span>{state === 'past' || (state === 'now' && ended === 'done') ? <Check aria-hidden="true" /> : null}{stage.name}</span></li>
      })}
    </ol>
  )
}
