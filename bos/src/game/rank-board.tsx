// uihub: siso:bos-rank-board
// Who gave the most in a stretch of days: three on a podium, the rest as bars, and always your own row with what it takes to
// climb one place. With `names="mine"` nobody but you is named. No points, no rank: nobody is shown as last.
import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp, Minus } from 'lucide-react'
import { formatNumber } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { Emblem, Face } from '../art/index.ts'
import type { BoardRow } from './engine.ts'
import './game.css'

export interface BoardPerson { id: string; name: string; role?: string; src?: string }
export interface RankBoardProps extends BosCommon {
  /** From `board(...)`, in its order. */
  rows: BoardRow[]
  people: BoardPerson[]
  /** The id of the person looking. */
  me?: string
  /** `mine`: only the person looking is named (the default a colleague should get; a manager may see `all`). */
  names?: 'all' | 'mine'
  /** The podium with large faces, where the board has the page to itself. */
  large?: boolean
  /** Without the podium: rows only. */
  plain?: boolean
  /** Under the podium or over the rows: a period switch, for one. */
  head?: ReactNode
  onOpen?: (id: string) => void
}

const METAL = ['gold', 'silver', 'bronze'] as const

export function RankBoard({ rows, people, me, names = 'all', plain, large, head, onOpen, status, why, onRetry, readOnly, className }: RankBoardProps) {
  const t = useBosT(), byId = new Map(people.map((p) => [p.id, p]))
  const who = (id: string) => (id === me ? { name: byId.get(id)?.name ?? t('rank.you'), role: t('rank.you'), src: byId.get(id)?.src } : names === 'all' ? byId.get(id) ?? { name: t('rank.colleague') } : { name: t('rank.colleague') }) as { name: string; role?: string; src?: string }
  const top = plain ? [] : rows.filter((r) => r.rank).slice(0, 3), rest = rows.slice(top.length)
  const { shown, total, step, showMore, hasMore } = useWindow(rest, 12)
  const mine = rows.find((r) => r.who === me), hidden = mine && rest.includes(mine) && !shown.includes(mine)
  const row = (r: BoardRow) => {
    const p = who(r.who), body = <>
      <span className="bos-rank-n" data-none={!r.rank || undefined}>{r.rank ? formatNumber(r.rank) : '–'}<span className="sr-only">{r.rank ? '' : t('rank.none')}</span></span>
      <Face name={names === 'mine' && r.who !== me ? '·' : p.name} src={p.src} size={34} />
      <span className="bos-rank-who"><Trunc>{p.name}</Trunc>{p.role ? <small>{p.role}</small> : null}</span>
      <span className="bos-rank-bar" aria-hidden="true"><i style={{ inlineSize: `${Math.max(r.points ? 2 : 0, r.share * 100)}%` }} /></span>
      <span className="bos-rank-points">{formatNumber(r.points)}</span>
      <Move move={r.move} />
    </>
    return <li key={r.who} data-me={r.who === me || undefined} data-who={r.who}>{onOpen && !readOnly && names === 'all' ? <button type="button" onClick={() => onOpen(r.who)}>{body}</button> : <div>{body}</div>}</li>
  }
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('rank.label')} height={360}>{() => (
      <div className={['bos bos-rank', className].filter(Boolean).join(' ')}>
        {top.length ? <ol className="bos-podium" data-count={top.length}>{top.map((r, i) => {
          const p = who(r.who)
          return <li key={r.who} data-place={i + 1} data-me={r.who === me || undefined}>
            <span className="bos-podium-face"><Face name={names === 'mine' && r.who !== me ? '·' : p.name} src={p.src} size={(i ? 56 : 72) * (large ? 1.75 : 1)} /><Emblem shape="burst" mark={String(r.rank)} tone={METAL[i]} size={i ? 28 : 34} /></span>
            <span className="bos-podium-name"><Trunc lines={2}>{p.name}</Trunc></span>
            <span className="bos-podium-block"><b>{formatNumber(r.points)}</b><Move move={r.move} /></span>
          </li>
        })}</ol> : null}
        {head}
        {mine ? <p className="bos-rank-gap">{mine.gap === null ? (mine.points ? t('rank.top') : t('rank.none')) : t('rank.gap', { points: formatNumber(mine.gap) })}</p> : null}
        {rest.length ? <ol className="bos-rank-rows">{shown.map(row)}{hidden ? <><li className="bos-rank-skip" aria-hidden="true">⋯</li>{row(mine)}</> : null}</ol> : null}
        {hasMore ? <MoreRow shown={shown.length + top.length} total={total + top.length} step={step} onMore={showMore} /> : null}
        {names === 'mine' ? <p className="bos-game-note">{t('rank.private')}</p> : null}
      </div>
    )}</BosFrame>
  )
}

function Move({ move }: { move: number | null }) {
  const t = useBosT()
  if (move === null) return <span className="bos-rank-move" />
  const Icon = move > 0 ? ArrowUp : move < 0 ? ArrowDown : Minus
  return <span className="bos-rank-move" data-way={Math.sign(move)}><Icon size={13} aria-hidden="true" />{move ? <span aria-hidden="true">{formatNumber(Math.abs(move))}</span> : null}<span className="sr-only">{move > 0 ? t('rank.up', { count: move }) : move < 0 ? t('rank.down', { count: -move }) : t('rank.same')}</span></span>
}
