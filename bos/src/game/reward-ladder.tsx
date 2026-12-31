// uihub: siso:bos-reward-ladder
// What staying brings: two weeks, a month, half a year, a year. One path with an emblem at each step, walked up to today, and
// under each step what the person gets. For staff, members or clients alike.
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { Emblem } from '../art/index.ts'
import type { Ladder } from './engine.ts'
import { lookOf, shortDay } from './look.ts'
import './game.css'

export interface RewardLadderProps extends BosCommon {
  /** From `ladderOf(plan.ladder, started, today)`. */
  ladder: Ladder
  today?: string
}

export function RewardLadder({ ladder, today, status, why, onRetry, className }: RewardLadderProps) {
  const t = useBosT(), { shown, total, step, showMore, hasMore } = useWindow(ladder.steps, 24)
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('ladder.label')} height={210}>{() => (
      <div className={['bos bos-ladder', className].filter(Boolean).join(' ')}>
        <p className="bos-ladder-head"><b>{t('ladder.days', { count: ladder.days })}</b><span className="bos-game-note">{ladder.next ? `${ladder.next.name}: ${t('ladder.next', { count: ladder.next.daysLeft })}` : t('ladder.all')}</span></p>
        <ol className="bos-ladder-steps">{shown.map((s) => (
          <li key={s.id} data-state={s.state} style={{ ['--walked' as string]: s.state === 'reached' ? 1 : s.state === 'next' ? ladder.share : 0 }} aria-current={s.state === 'next' ? 'step' : undefined}>
            <span className="bos-ladder-way" aria-hidden="true"><i /></span>
            <Emblem {...lookOf(s)} locked={s.state !== 'reached'} progress={s.state === 'next' ? ladder.share : undefined} size={62} />
            <span className="bos-ladder-words"><Trunc>{s.name}</Trunc><span className="bos-ladder-gives">{s.gives}</span><small>{s.state === 'reached' ? t('ladder.reached') : s.state === 'next' ? t('ladder.next', { count: s.daysLeft }) : shortDay(s.on, today)}</small></span>
          </li>
        ))}</ol>
        {hasMore ? <MoreRow shown={shown.length} total={total} step={step} onMore={showMore} /> : null}
      </div>
    )}</BosFrame>
  )
}
