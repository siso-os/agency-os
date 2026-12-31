// uihub: siso:bos-quest-list
// A few things worth finishing, each with how far it is and what it gives. Small ones are drawn as steps to fill, long ones
// as a bar. Done ones stay, ticked, until their time is over.
import { Check } from 'lucide-react'
import { formatNumber } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { Emblem } from '../art/index.ts'
import type { QuestState } from './engine.ts'
import './game.css'

export interface QuestListProps extends BosCommon {
  /** From `questsOf` or `standing(...).quests`. */
  quests: QuestState[]
  /** Opens where the work of a quest is done. */
  onOpen?: (quest: QuestState) => void
}

export function QuestBar({ have, need, done, label }: { have: number; need: number; done?: boolean; label: string }) {
  return need <= 10
    ? <span className="bos-quest-steps" data-done={done || undefined} role="img" aria-label={label}>{Array.from({ length: need }, (_, i) => <i key={i} data-on={i < have || undefined} />)}</span>
    : <span className="bos-quest-bar" data-done={done || undefined} role="img" aria-label={label}><i style={{ inlineSize: `${Math.min(100, (have / Math.max(1, need)) * 100)}%` }} /></span>
}

export function QuestList({ quests, onOpen, status, why, onRetry, readOnly, className }: QuestListProps) {
  const t = useBosT(), { shown, total, step, showMore, hasMore } = useWindow(quests, 20)
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('quest.label')} height={200}>{() => (
      <div className={['bos', className].filter(Boolean).join(' ')}>
        <ul className="bos-quests">{shown.map((q) => {
          const left = q.done ? null : q.per === 'day' ? t('quest.day') : q.daysLeft <= 0 ? t('quest.last') : t('quest.days', { count: q.daysLeft })
          const body = <>
            <Emblem shape="tile" mark={q.done ? 'check' : q.mark ?? 'target'} tone={q.done ? 'ok' : 'action'} size={38} />
            <span className="bos-quest-words"><Trunc lines={2}>{q.name}</Trunc><QuestBar have={q.have} need={q.need} done={q.done} label={t('quest.of', { have: formatNumber(q.have), need: formatNumber(q.need) })} /></span>
            <span className="bos-quest-end"><b data-done={q.done || undefined}>{q.done ? <Check size={14} aria-hidden="true" /> : null}<span aria-hidden="true">{t('quest.reward', { points: formatNumber(q.points) })}</span><span className="sr-only">{t('quest.rewardSaid', { points: formatNumber(q.points) })}</span></b><small>{q.done ? t('quest.done') : left}</small></span>
          </>
          return <li key={q.id} data-done={q.done || undefined}>{onOpen && !readOnly ? <button type="button" onClick={() => onOpen(q)}>{body}</button> : <div>{body}</div>}</li>
        })}</ul>
        {hasMore ? <MoreRow shown={shown.length} total={total} step={step} onMore={showMore} /> : null}
      </div>
    )}</BosFrame>
  )
}
