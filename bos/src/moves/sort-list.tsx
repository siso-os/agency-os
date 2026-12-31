// uihub: siso:bos-sort-list
// A list whose order means something: what to do first, which product stands on top, the steps of a job. Take a row by its
// grip and carry it, or focus the grip and use the keys. The new order is given back whole.
import { useMemo, useState, type ReactNode } from 'react'
import { useFollowing } from '../hooks/page.ts'
import { ArrowUpToLine, GripVertical } from 'lucide-react'
import { formatNumber } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { Face } from '../art/index.ts'
import { placed, useLift } from './lift.ts'
import './moves.css'

export interface SortRow { id: string; title: string; line?: string; who?: string; photo?: string; icon?: ReactNode; mark?: { text: string; tone?: 'ok' | 'warn' | 'crit' | 'info' | 'quiet' }; /** Already written out. */ value?: string }
export interface SortListProps extends BosCommon {
  rows: SortRow[]
  /** Every id in its new order. Leave it out and the list is for reading. */
  onSort?: (ids: string[]) => void
  /** Numbers the places. */
  numbered?: boolean
  onOpen?: (row: SortRow) => void
  /** A key that sends a row to the top at once. */
  toTop?: boolean
  'aria-label'?: string
}

const LIST = 'all'
export function SortList({ rows, onSort, numbered, onOpen, toTop, status, why, onRetry, readOnly, className, ...rest }: SortListProps) {
  const t = useBosT(), changes = !!onSort && !readOnly && rows.length > 1
  const given = useMemo(() => rows.map((row) => row.id), [rows]), [order, setOrder] = useFollowing(given), [spoken, setSpoken] = useState('')
  const byId = useMemo(() => new Map(rows.map((row) => [row.id, row])), [rows]), known = useMemo(() => order.filter((id) => byId.has(id)), [order, byId])
  const { shown, total, step, showMore, hasMore } = useWindow(known, 50)
  const sort = (id: string, before: string | null) => { const next = placed(known, id, before); setOrder(next); onSort?.(next) }
  const { root, ghost, lifted, grip } = useLift({ lists: [LIST], order: { [LIST]: known }, disabled: !changes, onDrop: (id, spot) => sort(id, spot.before), say: (what, id, spot) => {
    const at = placed(known, id, spot.before).indexOf(id) + 1, name = byId.get(id)?.title ?? ''
    setSpoken(what === 'lift' ? t('say.lift', { name }) : what === 'back' ? t('say.back', { name }) : t('sort.place', { name, place: at, count: known.length }))
  } })
  const inside = (row: SortRow) => <>{row.who ? <Face name={row.who} src={row.photo} size={32} /> : row.icon ? <span className="bos-sort-icon" aria-hidden="true">{row.icon}</span> : null}<span className="bos-sort-words"><Trunc lines={2}>{row.title}</Trunc>{row.line ? <Trunc className="bos-sort-line">{row.line}</Trunc> : null}</span>{row.value ? <b className="bos-sort-value">{row.value}</b> : null}{row.mark ? <span className="bos-sort-mark" data-tone={row.mark.tone ?? 'quiet'}>{row.mark.text}</span> : null}</>
  const drawn = lifted?.by === 'keys' ? placed(shown, lifted.id, lifted.spot.before) : shown, gap = lifted?.by === 'pointer' ? <li key="_gap" className="bos-sort-gap" style={{ blockSize: lifted.height }} aria-hidden="true" /> : null
  return (
    <BosFrame status={status ?? (rows.length ? 'ready' : 'empty')} why={why} onRetry={onRetry} label={t('sort.label')} height={260}>{() => (
      <div ref={root} className={['bos bos-sort', className].filter(Boolean).join(' ')}>
        <p className="sr-only" role="status">{spoken}</p>{changes ? <p className="sr-only" id="bos-sort-how">{t('stage.how')}</p> : null}
        <ol data-lift-list={LIST} aria-label={rest['aria-label'] ?? t('sort.label')}>
          {drawn.flatMap((id) => { const row = byId.get(id)!, name = row.title; return [gap && lifted!.spot.before === id ? gap : null,
            <li key={id} data-lift={id} data-held={lifted?.id === id && lifted.by === 'keys' ? '' : undefined} data-gone={lifted?.id === id && lifted.by === 'pointer' ? '' : undefined}>
              {changes ? <button type="button" className="bos-sort-grip" aria-label={t('sort.grip', { name })} aria-describedby="bos-sort-how" {...grip(id, LIST)}><GripVertical aria-hidden="true" /></button> : null}
              {numbered ? <span className="bos-sort-place">{formatNumber((lifted ? drawn.filter((one) => one !== lifted.id || lifted.by === 'keys').indexOf(id) + (gap && lifted.spot.before !== null && drawn.indexOf(id) >= drawn.indexOf(lifted.spot.before) ? 1 : 0) : drawn.indexOf(id)) + 1)}</span> : null}
              {onOpen ? <button type="button" className="bos-sort-body" onClick={() => onOpen(row)}>{inside(row)}</button> : <div className="bos-sort-body">{inside(row)}</div>}
              {toTop && changes && known[0] !== id ? <button type="button" className="bos-sort-top" aria-label={`${t('sort.top')}: ${name}`} title={t('sort.top')} onClick={() => sort(id, known[0]!)}><ArrowUpToLine aria-hidden="true" /></button> : null}
            </li>] })}
          {gap && (lifted!.spot.before === null || !shown.includes(lifted!.spot.before)) ? gap : null}
        </ol>
        {hasMore ? <MoreRow shown={shown.length} total={total} step={step} onMore={showMore} /> : null}
        {lifted?.by === 'pointer' ? <div ref={ghost} className="bos-stage-ghost bos-sort-ghost" style={{ inlineSize: lifted.width }} aria-hidden="true"><GripVertical /><div className="bos-sort-body">{inside(byId.get(lifted.id)!)}</div></div> : null}
      </div>
    )}</BosFrame>
  )
}
