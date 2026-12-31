// uihub: siso:bos-week-bars
// A few days as round bars: the shape of the week at a glance, one day picked out in full colour with its figure over it.
// Touch or point at another day and it takes the place. The bars are honest: they stand on nought.
import { useState, type ReactNode } from 'react'
import { formatNumber } from '@siso-blocks/ui'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './loved.css'

export interface WeekBar { id: string; /** Under the bar: "M", "T2". */ label: string; /** Read out in its place: "Monday 21 December". */ name?: string; value: number | null }
export interface WeekBarsProps extends BosCommon {
  title: string
  icon?: ReactNode
  /** Seven or so; it fits up to 31. */
  bars: WeekBar[]
  /** The figure at the top: the week's own, unless one day is being looked at. */
  figure?: ReactNode
  format?: (value: number) => string
  /** The day picked out before anyone touches it. The last with a figure when left out. */
  current?: string
  /** A line to reach. */
  goal?: number
  onOpen?: (bar: WeekBar) => void
}

export function WeekBars({ title, icon, bars, figure, format = formatNumber, current, goal, onOpen, status, why, onRetry, readOnly, className }: WeekBarsProps) {
  const t = useBosT(), [seen, see] = useState<string | null>(null)
  const list = bars.slice(-31), top = Math.max(1, goal ?? 0, ...list.map((b) => b.value ?? 0)), rest = current ?? [...list].reverse().find((b) => b.value !== null)?.id
  const on = seen ?? rest, total = list.reduce((sum, b) => sum + (b.value ?? 0), 0)
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('week.label')} height={190}>{() => (
      <section className={['bos bos-week', className].filter(Boolean).join(' ')} aria-label={title}>
        <header>{icon ? <span className="bos-week-icon" aria-hidden="true">{icon}</span> : <i className="bos-week-live" aria-hidden="true" />}<Trunc className="bos-week-title">{title}</Trunc><b>{figure ?? format(total)}</b></header>
        <ol className="bos-week-bars" data-many={list.length > 10 || undefined} onPointerLeave={() => see(null)}>
          {goal ? <li className="bos-week-goal" style={{ insetBlockEnd: `calc(22px + (100% - 50px) * ${Math.min(1, goal / top)})` }} aria-hidden="true"><span>{format(goal)}</span></li> : null}
          {list.map((bar) => {
            const share = Math.max(0, bar.value ?? 0) / top, said = `${bar.name ?? bar.label}: ${bar.value === null ? t('week.none') : format(bar.value)}`
            const body = <><span className="bos-week-tip" data-long={(bar.value !== null && format(bar.value).length > 5) || undefined} aria-hidden="true">{bar.value === null ? '–' : format(bar.value)}</span><span className="bos-week-track"><i style={{ blockSize: bar.value ? `max(14px, ${share * 100}%)` : '6px' }} data-none={!bar.value || undefined} data-under={(bar.value ?? 0) < 0 || undefined} /></span><small aria-hidden="true">{bar.label}</small></>
            const props = { className: 'bos-week-bar', 'data-on': bar.id === on || undefined, 'aria-label': said, onPointerEnter: () => see(bar.id), onFocus: () => see(bar.id), onBlur: () => see(null) }
            return <li key={bar.id}>{onOpen && !readOnly ? <button type="button" {...props} onClick={() => onOpen(bar)}>{body}</button> : <div {...props} tabIndex={0} role="img">{body}</div>}</li>
          })}
        </ol>
      </section>
    )}</BosFrame>
  )
}
