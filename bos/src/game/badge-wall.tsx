// uihub: siso:bos-badge-wall
// Every badge there is: the earned ones in colour with their day, the others in outline with the way so far round their edge.
// The one nearest to being earned stands first, larger, with what is left of it.
import { formatNumber } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { Emblem } from '../art/index.ts'
import { nextBadge, type BadgeState } from './engine.ts'
import { lookOf, shortDay } from './look.ts'
import { QuestBar } from './quest-list.tsx'
import './game.css'

export interface BadgeWallProps extends BosCommon {
  /** From `badgesOf` or `standing(...).badges`. */
  badges: BadgeState[]
  /** Today, "2026-12-23": a badge earned today or yesterday is marked new, and another year is written out. */
  today?: string
  onOpen?: (badge: BadgeState) => void
}

export function BadgeWall({ badges, today, onOpen, status, why, onRetry, readOnly, className }: BadgeWallProps) {
  const t = useBosT(), earned = badges.filter((b) => b.at).sort((a, b) => (a.at! < b.at! ? 1 : -1)), next = nextBadge(badges)
  const { shown, total, step, showMore, hasMore } = useWindow([...earned, ...badges.filter((b) => !b.at)], 24)
  const fresh = (at: string) => !!today && (Date.parse(today) - Date.parse(at)) / 864e5 <= 1
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('badge.label')} height={300}>{() => (
      <div className={['bos bos-badges', className].filter(Boolean).join(' ')}>
        {next ? <div className="bos-badge-next">
          <Emblem {...lookOf(next)} locked progress={next.have / Math.max(1, next.need)} size={72} />
          <div><small>{t('badge.next')}</small><Trunc lines={2}>{next.name}</Trunc><p className="bos-game-note">{next.why}</p><QuestBar have={next.have} need={next.need} label={t('quest.of', { have: formatNumber(next.have), need: formatNumber(next.need) })} /></div>
        </div> : null}
        <p className="bos-game-note">{t('badge.count', { have: formatNumber(earned.length), total: formatNumber(badges.length) })}</p>
        <ul className="bos-badge-grid">{shown.map((b) => {
          const body = <>
            {b.at && fresh(b.at) ? <em>{t('badge.new')}</em> : null}
            <Emblem {...lookOf(b)} locked={!b.at} progress={b.at ? undefined : b.have / Math.max(1, b.need)} size={66} />
            <Trunc lines={2}>{b.name}</Trunc>
            <small>{b.at ? t('badge.earned', { day: shortDay(b.at, today) }) : t('quest.of', { have: formatNumber(b.have), need: formatNumber(b.need) })}</small>
          </>
          return <li key={b.id} data-earned={!!b.at || undefined} title={b.why}>{onOpen && !readOnly ? <button type="button" onClick={() => onOpen(b)}>{body}</button> : <div>{body}</div>}</li>
        })}</ul>
        {hasMore ? <MoreRow shown={shown.length} total={total} step={step} onMore={showMore} /> : null}
      </div>
    )}</BosFrame>
  )
}
