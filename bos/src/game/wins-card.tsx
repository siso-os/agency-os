// uihub: siso:bos-wins-card
// The same few facts as the strip, stood up for a side column: the level and how near the next is, this week day by day,
// and the quest that is closest. One link opens the page with everything.
import { ArrowRight } from 'lucide-react'
import { formatNumber } from '@siso-blocks/ui'
import { BosFrame, Trunc } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import { Emblem } from '../art/index.ts'
import type { Standing } from './engine.ts'
import { dayLetter, levelLook } from './look.ts'
import { QuestBar } from './quest-list.tsx'
import './game.css'

export interface WinsCardProps extends BosCommon {
  /** From `standing(...)`. */
  standing: Standing
  /** The page with everything. */
  href?: string
}

export function WinsCard({ standing: s, href, status, why, onRetry, readOnly, className }: WinsCardProps) {
  const t = useBosT()
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('strip.label')} height={220}>{() => {
      const quest = s.quests.find((q) => !q.done) ?? s.quests[0], most = Math.max(1, ...s.rhythm.now.days.map((d) => d.points))
      return (
        <div className={['bos bos-wins', className].filter(Boolean).join(' ')}>
          <div className="bos-wins-top">
            <Emblem {...levelLook(s.level.level)} size={60} />
            <div><b className="bos-wins-level">{t('level.name', { n: formatNumber(s.level.level) })}</b><span className="bos-game-note">{t('level.points', { count: s.level.points, points: formatNumber(s.level.points) })}</span>
              <span className="bos-level-bar" role="img" aria-label={t('level.left', { points: formatNumber(s.level.left), n: formatNumber(s.level.level + 1) })}><span style={{ inlineSize: `${s.level.share * 100}%` }} /></span></div>
          </div>
          <ol className="bos-wins-week" aria-label={t('rhythm.label')}>{s.rhythm.now.days.map((d) => <li key={d.day} data-state={d.state} data-today={d.today}><span><i style={{ blockSize: `${d.points ? 22 + 78 * (d.points / most) : 0}%` }} /></span><em>{dayLetter(d.day)}</em></li>)}</ol>
          {quest ? <div className="bos-wins-quest"><Trunc>{quest.name}</Trunc><small>{formatNumber(quest.have)}/{formatNumber(quest.need)}</small><QuestBar have={quest.have} need={quest.need} done={quest.done} label={`${quest.have}/${quest.need}`} /></div> : null}
          {href && !readOnly ? <a className="bos-wins-more" href={href}>{t('strip.open')}<ArrowRight aria-hidden="true" /></a> : null}
        </div>
      )
    }}</BosFrame>
  )
}
