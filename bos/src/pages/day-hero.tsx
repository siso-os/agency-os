// uihub: siso:bos-day-hero
// The top of the morning: a greeting, the day in one line a person can act on (what is late, what waits, what is due),
// and a drawing that says at a glance whether it is a busy day or a clear one. Every number in the line is a door.
import type { ReactNode } from 'react'
import { formatNumber } from '@siso-blocks/ui'
import { Scene, type SceneName } from '../art/scenes.tsx'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import './pages.css'

export interface DayLine { id: string; count: number; label: string; href?: string; onOpen?: () => void; tone?: 'crit' | 'warn' | 'ok' | 'plain' }
export interface DayHeroProps extends BosCommon {
  /** "Good morning, An". */
  title: string
  /** The date, written out. */
  date: string
  /** What the day holds, most pressing first. A line with a count of 0 is left out. */
  lines: DayLine[]
  /** Said when every line is 0. */
  clear?: string
  /** At most two buttons. */
  actions?: ReactNode
  /** Chosen from the lines when left out: `plan` on a day with work, `calm` on a clear one. */
  scene?: SceneName
  /** Optional cover node (e.g. a Backdrop, picture, or image URL) drawn behind the hero. */
  cover?: ReactNode
}

export function DayHero({ title, date, lines, clear, actions, scene, cover, status, why, onRetry, readOnly, className }: DayHeroProps) {
  const t = useBosT()
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('hero.label')} height={136}>{() => {
      const said = lines.filter((line) => line.count > 0)
      return (
        <header className={['bos bos-hero', className].filter(Boolean).join(' ')} data-clear={said.length ? undefined : ''} data-cover={cover ? '' : undefined}>
          {cover ? (
            <div className="bos-hero-cover" aria-hidden="true">
              {typeof cover === 'string' ? <img src={cover} alt="" /> : cover}
              <span className="bos-hero-scrim" />
            </div>
          ) : null}
          <div className="bos-hero-words">
            <p className="bos-hero-date">{date}</p>
            <h1 dir="auto">{title}</h1>
            {said.length ? <ul className="bos-hero-lines">{said.map((line) => {
              const inside = <><b>{formatNumber(line.count)}</b> <span>{line.label}</span></>
              return <li key={line.id} data-tone={line.tone ?? 'plain'}>{line.href ? <a href={line.href}>{inside}</a> : line.onOpen ? <button type="button" onClick={line.onOpen}>{inside}</button> : <span className="bos-hero-line">{inside}</span>}</li>
            })}</ul> : <p className="bos-hero-clear">{clear ?? t('hero.clear')}</p>}
            {actions && !readOnly ? <div className="bos-hero-actions">{actions}</div> : null}
          </div>
          {cover ? null : <Scene name={scene ?? (said.length ? 'plan' : 'calm')} width={196} className="bos-hero-scene" />}
        </header>
      )
    }}</BosFrame>
  )
}
