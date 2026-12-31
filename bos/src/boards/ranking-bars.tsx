// uihub: siso:bos-ranking-bars
// Who or what is ahead, with last period's place shown both in words (up 2, down 1, unchanged, new) and as a crisp
// ghost tick on the bar track showing last period's value. Windowed for long lists.
import { useMemo } from 'react'
import { ArrowDown, ArrowUp, Minus } from 'lucide-react'
import { formatNumber } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, formatPct, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { chartValue } from './scales.ts'
import './boards.css'

export interface RankingRow {
  id: string
  label: string
  /** Optional quiet note under the name (e.g. branch, role). */
  note?: string
  value: number
  /** Previous period value (drawn as a vertical tick on the bar track). */
  previousValue?: number | null
  /** Previous period rank (1-indexed). Null/undefined = new entry. */
  previousRank?: number | null
  /** Optional click handler to inspect the row. */
  onOpen?: () => void
}

export interface RankingBarsProps extends BosCommon {
  title: string
  /** The card around it already shows the title: it is only read aloud. */
  bare?: boolean
  subtitle?: string
  rows: readonly RankingRow[]
  money?: boolean
  unit?: string
  /** Show share of total next to the value (default true). */
  showShare?: boolean
  /** Page size before "Show more" (default 8). */
  pageSize?: number
}

export function RankingBars({
  title,
  bare,
  subtitle,
  rows,
  money,
  unit,
  showShare = true,
  pageSize = 8,
  status,
  why,
  onRetry,
  className,
}: RankingBarsProps) {
  const t = useBosT()
  const effective = status == null || status === 'ready' ? (rows.length ? status : 'empty') : status
  const sorted = useMemo(() => [...rows].sort((a, b) => b.value - a.value), [rows])
  const win = useWindow(sorted, pageSize)
  const fmt = (v: number) => chartValue(v, { money, unit })

  const maxVal = useMemo(() => Math.max(1, ...sorted.map((r) => Math.max(0, r.value, r.previousValue ?? 0))), [sorted])
  const total = useMemo(() => sorted.reduce((sum, r) => sum + Math.max(0, r.value), 0), [sorted])
  const hasPrevMarker = useMemo(() => sorted.some((r) => r.previousValue != null && Number.isFinite(r.previousValue)), [sorted])

  return (
    <BosFrame status={effective} why={why} onRetry={onRetry} label={t('rbars.label')} height={240}>
      {() => (
        <figure className={['bos bos-rbars', className].filter(Boolean).join(' ')} aria-label={title}>
          <figcaption className="bos-chart-head">
            <div>
              {bare ? null : <h3>{title}</h3>}
              {subtitle ? <p>{subtitle}</p> : null}
            </div>
            {hasPrevMarker ? (
              <span className="bos-rbars-key">
                <i aria-hidden="true" />
                {t('rbars.prevMark')}
              </span>
            ) : null}
          </figcaption>

          <ol className="bos-rbars-list">
            {win.shown.map((row, idx) => {
              const rank = idx + 1
              const pctWidth = Math.max(0, Math.min(100, (Math.max(0, row.value) / maxVal) * 100))
              const prevPct = row.previousValue != null && row.previousValue >= 0 ? Math.max(0, Math.min(100, (row.previousValue / maxVal) * 100)) : null
              const deltaRank = row.previousRank != null ? row.previousRank - rank : null
              const share = total > 0 ? Math.max(0, row.value) / total : 0

              const moveEl = deltaRank == null ? (
                <span className="bos-rbars-move" data-kind="new">{t('rbars.new')}</span>
              ) : deltaRank > 0 ? (
                <span className="bos-rbars-move" data-kind="up" aria-label={t('rbars.upBy', { count: formatNumber(deltaRank) })}>
                  <ArrowUp aria-hidden="true" />{formatNumber(deltaRank)}
                </span>
              ) : deltaRank < 0 ? (
                <span className="bos-rbars-move" data-kind="down" aria-label={t('rbars.downBy', { count: formatNumber(-deltaRank) })}>
                  <ArrowDown aria-hidden="true" />{formatNumber(-deltaRank)}
                </span>
              ) : (
                <span className="bos-rbars-move" data-kind="flat" aria-label={t('rbars.same')}>
                  <Minus aria-hidden="true" />
                </span>
              )

              const inner = (
                <>
                  <div className="bos-rbars-top">
                    <span className="bos-rbars-pos bos-num">{formatNumber(rank)}</span>
                    <span className="bos-rbars-who">
                      <Trunc>{row.label}</Trunc>
                      {row.note ? <small><Trunc>{row.note}</Trunc></small> : null}
                    </span>
                    {moveEl}
                    <span className="bos-rbars-val bos-num" data-neg={row.value < 0 || undefined}>
                      <strong>{fmt(row.value)}</strong>
                      {showShare && total > 0 ? <em>{formatPct(share, 0)}</em> : null}
                    </span>
                  </div>
                  <div className="bos-rbars-track" aria-hidden="true">
                    <div
                      className="bos-rbars-fill"
                      data-lead={rank === 1 || undefined}
                      style={{ inlineSize: `${pctWidth}%` }}
                    />
                    {prevPct != null ? (
                      <span
                        className="bos-rbars-tick"
                        style={{ insetInlineStart: `${prevPct}%` }}
                        title={`${t('rbars.prevMark')}: ${fmt(row.previousValue!)}`}
                      />
                    ) : null}
                  </div>
                </>
              )

              return (
                <li key={row.id} className="bos-rbars-row" data-rank={rank}>
                  {row.onOpen ? (
                    <button type="button" className="bos-rbars-btn" onClick={row.onOpen}>{inner}</button>
                  ) : inner}
                </li>
              )
            })}
          </ol>

          {win.hasMore ? <MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} /> : null}
        </figure>
      )}
    </BosFrame>
  )
}
