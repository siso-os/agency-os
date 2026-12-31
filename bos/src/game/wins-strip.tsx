// uihub: siso:bos-wins-strip
// The game on the morning page, in one row: level, the week, the nearest quest and what comes next. It takes the room of a
// headline and links to the page with the rest, so the work stays first.
import { formatNumber } from '@siso-blocks/ui'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { Emblem } from '../art/index.ts'
import type { Ladder, Standing } from './engine.ts'
import { dayLetter, levelLook, lookOf } from './look.ts'
import { QuestBar } from './quest-list.tsx'
import './game.css'

export interface WinsStripProps extends BosCommon {
  /** From `standing(...)`. */
  standing: Standing
  /** From `ladderOf(...)`: shows the next reward in place of the next badge. */
  ladder?: Ladder
  /** The page with everything. */
  href?: string
}

export function WinsStrip({ standing: s, ladder, href, status, why, onRetry, readOnly, className }: WinsStripProps) {
  const t = useBosT()
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('strip.label')} height={76}>{() => {
      const quest = s.quests.find((q) => !q.done) ?? s.quests[0], step = ladder?.next, most = Math.max(1, ...s.rhythm.now.days.map((d) => d.points))
      const inside = <>
        <span className="bos-strip-cell"><Emblem {...levelLook(s.level.level)} size={52} /><span><b>{t('level.points', { count: s.level.points, points: formatNumber(s.level.points) })}</b><span className="bos-level-bar"><span style={{ inlineSize: `${Math.max(2, s.level.share * 100)}%` }} /></span><small>{t('level.left', { points: formatNumber(s.level.left), n: formatNumber(s.level.level + 1) })}</small></span></span>
        <span className="bos-strip-cell"><span className="bos-strip-week" aria-hidden="true">{s.rhythm.now.days.map((d) => <i key={d.day} data-state={d.state} data-today={d.today}><u style={{ blockSize: d.state === 'done' ? `${Math.max(30, (d.points / most) * 100)}%` : undefined }} /><em>{dayLetter(d.day)}</em></i>)}</span><span><b>{s.rhythm.run ? t('rhythm.run', { count: s.rhythm.run }) : t('rhythm.start')}</b><small>{s.rhythm.now.state === 'kept' ? t('rhythm.kept', { goal: s.rhythm.now.done }) : t('rhythm.goal', { done: s.rhythm.now.done, goal: s.rhythm.now.goal })}</small></span></span>
        {quest ? <span className="bos-strip-cell"><span><small>{t('strip.quest')}</small><Trunc>{quest.name}</Trunc><QuestBar have={quest.have} need={quest.need} done={quest.done} label={t('quest.of', { have: formatNumber(quest.have), need: formatNumber(quest.need) })} /></span></span> : null}
        {step ? <span className="bos-strip-cell"><Emblem {...lookOf(step)} locked progress={ladder.share} size={46} /><span><small>{t('strip.reward')}</small><Trunc>{step.gives}</Trunc><small>{t('ladder.next', { count: step.daysLeft })}</small></span></span>
          : s.next ? <span className="bos-strip-cell"><Emblem {...lookOf(s.next)} locked progress={s.next.have / Math.max(1, s.next.need)} size={46} /><span><small>{t('strip.badge')}</small><Trunc>{s.next.name}</Trunc><small>{t('quest.of', { have: formatNumber(s.next.have), need: formatNumber(s.next.need) })}</small></span></span> : null}
      </>
      const name = ['bos bos-strip', className].filter(Boolean).join(' ')
      return href && !readOnly ? <a className={name} href={href} aria-label={t('strip.label')}>{inside}</a> : <section className={name} aria-label={t('strip.label')}>{inside}</section>
    }}</BosFrame>
  )
}
