// uihub: siso:bos-rhythm-card
// The week as seven columns, as tall as the day was full, and the weeks before it as a row of marks. It forgives: a day off
// is drawn as one, a quiet week spends a week off in hand, and nothing here says "missed".
import { formatNumber } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { Emblem } from '../art/index.ts'
import type { Rhythm } from './engine.ts'
import { dayLetter, longDay, shortDay } from './look.ts'
import './game.css'

export interface RhythmCardProps extends BosCommon {
  /** From `rhythm` or `standing(...).rhythm`. */
  rhythm: Rhythm
}

export function RhythmCard({ rhythm, status, why, onRetry, className }: RhythmCardProps) {
  const t = useBosT()
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('rhythm.label')} height={172}>{() => {
      const { now, run, best, passes, weeks } = rhythm, most = Math.max(1, ...now.days.map((d) => d.points))
      return (
        <div className={['bos bos-rhythm', className].filter(Boolean).join(' ')}>
          <div className="bos-rhythm-head">
            <Emblem shape="shield" mark="flame" tone={run >= 13 ? 'gold' : run >= 6 ? 'silver' : run ? 'bronze' : 'ink'} locked={!run} progress={run ? undefined : now.goal ? now.done / now.goal : 0} size={46} />
            <div><p className="bos-game-title">{run ? t('rhythm.run', { count: run }) : t('rhythm.start')}</p><p className="bos-game-note">{now.state === 'kept' ? t('rhythm.kept', { goal: now.done }) : t('rhythm.goal', { done: now.done, goal: now.goal })}</p></div>
          </div>
          <ol className="bos-rhythm-days">{now.days.map((d) => (
            <li key={d.day} data-state={d.state} data-today={d.today}>
              <span className="bos-rhythm-col" aria-hidden="true"><i style={{ blockSize: d.state === 'done' ? `${Math.max(26, (d.points / most) * 100)}%` : undefined }} /></span>
              <span aria-hidden="true">{dayLetter(d.day)}</span>
              <span className="sr-only">{t(`rhythm.day.${d.state}`, { day: longDay(d.day), points: formatNumber(d.points) })}</span>
            </li>
          ))}</ol>
          <div className="bos-rhythm-foot">
            <ol className="bos-rhythm-weeks">{weeks.map((w) => <li key={w.start} data-state={w.state} title={t(`rhythm.week.${w.state}`, { day: shortDay(w.start) })}><span className="sr-only">{t(`rhythm.week.${w.state}`, { day: shortDay(w.start) })}</span></li>)}</ol>
            <span className="bos-game-note">{passes ? t('rhythm.passes', { count: passes }) : t('rhythm.best', { count: formatNumber(best) })}</span>
          </div>
        </div>
      )
    }}</BosFrame>
  )
}
