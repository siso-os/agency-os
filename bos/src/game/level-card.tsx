// uihub: siso:bos-level-card
// Where one person stands: the level as an emblem, the way to the next one as a bar, and what today and this week gave.
import { formatNumber } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { Emblem } from '../art/index.ts'
import type { LevelState } from './engine.ts'
import { levelLook } from './look.ts'
import './game.css'

export interface LevelCardProps extends BosCommon {
  /** From `levelAt` or `standing(...).level`. */
  state: LevelState
  /** What the business calls this level: "Senior", "Gold". Default "Level 6". */
  name?: string
  today?: number
  week?: number
}

export function LevelCard({ state, name, today, week, status, why, onRetry, className }: LevelCardProps) {
  const t = useBosT()
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('level.label')} height={96}>{() => (
      <div className={['bos bos-level', className].filter(Boolean).join(' ')}>
        <Emblem {...levelLook(state.level)} size={84} />
        <div className="bos-level-words">
          <p className="bos-level-name">{name ?? t('level.name', { n: formatNumber(state.level) })}</p>
          <div className="bos-level-bar" role="progressbar" aria-valuemin={state.from} aria-valuemax={state.to} aria-valuenow={state.points} aria-valuetext={t('level.points', { count: state.points, points: formatNumber(state.points) })} aria-label={t('level.label')}><span style={{ inlineSize: `${Math.max(2, state.share * 100)}%` }} /></div>
          <p className="bos-game-note">{t('level.left', { points: formatNumber(state.left), n: formatNumber(state.level + 1) })}</p>
        </div>
        {today === undefined && week === undefined ? null : <dl className="bos-level-sums">
          {today === undefined ? null : <div><dd>{today ? `+${formatNumber(today)}` : '0'}</dd><dt>{t('level.today')}</dt></div>}
          {week === undefined ? null : <div><dd>{week ? `+${formatNumber(week)}` : '0'}</dd><dt>{t('level.week')}</dt></div>}
        </dl>}
      </div>
    )}</BosFrame>
  )
}
