// uihub: siso:bos-period-compare
// Two periods side by side: each figure this period, last period, the change and its percent, coloured by which way is
// good for that figure. Money rows show short amounts (full on hover); a 10.000-row list is drawn a page at a time.
import { BosFrame, MoreRow, Trunc, formatPct, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { changeTone, fullValue, relChange, shortValue, type GoodWhen } from './format.ts'
import './analytics.css'

export interface CompareRow {
  id: string
  label: string
  current: number
  /** Null when last period had no figure. */
  previous: number | null
  money?: boolean
  unit?: string
  goodWhen?: GoodWhen
}

export interface PeriodCompareProps extends BosCommon {
  rows: CompareRow[]
  /** Column words: Tháng 11, Tháng 10. Defaults: Kỳ này, Kỳ trước. */
  currentLabel?: string
  previousLabel?: string
}

export function PeriodCompare({ rows, currentLabel, previousLabel, status, why, onRetry, className }: PeriodCompareProps) {
  const t = useBosT()
  const win = useWindow(rows, 50)
  const effective = status == null || status === 'ready' ? (rows.length ? status : 'empty') : status
  return (
    <BosFrame status={effective} why={why} onRetry={onRetry} label={t('cmp.label')} height={44 * Math.min(6, Math.max(rows.length, 3)) + 36}>
      {() => (
        <div className={['bos bos-cmp', className].filter(Boolean).join(' ')}>
          <table className="bos-table">
            <caption className="sr-only">{t('cmp.caption')}</caption>
            <thead><tr>
              <th scope="col">{t('cmp.metric')}</th>
              <th scope="col" data-num="">{currentLabel ?? t('cmp.current')}</th>
              <th scope="col" data-num="" className="bos-cmp-prev">{previousLabel ?? t('cmp.previous')}</th>
              <th scope="col" data-num="">{t('cmp.change')}</th>
            </tr></thead>
            <tbody>
              {win.shown.map((row) => {
                const delta = row.previous == null ? null : row.current - row.previous
                const pct = relChange(row.current, row.previous)
                const tone = delta == null ? 'quiet' : changeTone(delta, row.goodWhen)
                return (
                  <tr key={row.id}>
                    <th scope="row"><Trunc>{row.label}</Trunc></th>
                    <td data-num="" title={fullValue(row.current, row.money, row.unit)} data-neg={row.current < 0 || undefined}>{shortValue(row.current, row.money, row.unit)}</td>
                    <td data-num="" className="bos-muted bos-cmp-prev" title={fullValue(row.previous, row.money, row.unit)}>{shortValue(row.previous, row.money, row.unit)}</td>
                    <td data-num="" className="bos-cmp-change" data-tone={tone}>
                      {delta == null ? <span className="bos-chip" data-tone="info">{t('cmp.new')}</span> : (
                        <>
                          <span title={fullValue(delta, row.money, row.unit)}>{delta > 0 ? '+' : ''}{shortValue(delta, row.money)}</span>
                          <span className="bos-cmp-pct">{pct == null ? '' : formatPct(pct, 1, true)}</span>
                        </>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {win.hasMore ? <MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} /> : null}
        </div>
      )}
    </BosFrame>
  )
}
