// uihub: siso:bos-pivot-table
// Two-axis pivot table: group records by any row field and column field, show row totals, column totals, and grand total,
// shaded gently with --sys-action tints. Clicking any cell opens a Sheet listing the exact underlying rows.
import { useMemo, useState } from 'react'
import { Sheet, SheetContent, SheetHeader, SheetTitle, formatNumber } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { chartValue } from './scales.ts'
import './boards.css'

export interface PivotRecord {
  id: string
  /** Display label inside the drilldown sheet. */
  label: string
  /** Group on the vertical axis (e.g. branch, region). */
  row: string
  /** Group on the horizontal axis (e.g. channel, month). */
  col: string
  /** Numeric value to aggregate. */
  value: number
  /** Optional short secondary detail in the drilldown sheet. */
  detail?: string
}

export interface PivotTableProps extends BosCommon {
  title: string
  subtitle?: string
  records: readonly PivotRecord[]
  /** Label for the top-left corner cell. */
  rowLabel?: string
  aggregate?: 'sum' | 'count' | 'avg'
  money?: boolean
  unit?: string
}

export function PivotTable({
  title,
  subtitle,
  records,
  rowLabel,
  aggregate = 'sum',
  money,
  unit,
  status,
  why,
  onRetry,
  className,
}: PivotTableProps) {
  const t = useBosT()
  const [picked, setPicked] = useState<{ row: string; col: string } | null>(null)
  const effective = status == null || status === 'ready' ? (records.length ? status : 'empty') : status
  const fmt = (v: number) => chartValue(v, { money: aggregate === 'count' ? false : money, unit: aggregate === 'count' ? undefined : unit })

  const model = useMemo(() => {
    const rowSet = new Set<string>()
    const colSet = new Set<string>()
    const buckets = new Map<string, PivotRecord[]>()

    for (const rec of records) {
      rowSet.add(rec.row)
      colSet.add(rec.col)
      const key = `${rec.row}\0${rec.col}`
      const arr = buckets.get(key)
      if (arr) arr.push(rec)
      else buckets.set(key, [rec])
    }

    const calc = (items: readonly PivotRecord[]): number => {
      if (!items.length) return 0
      if (aggregate === 'count') return items.length
      const sum = items.reduce((s, r) => s + r.value, 0)
      return aggregate === 'avg' ? sum / items.length : sum
    }

    const rows = [...rowSet].sort()
    const cols = [...colSet].sort()
    let maxCell = 0
    for (const items of buckets.values()) {
      const v = calc(items)
      if (v > maxCell) maxCell = v
    }

    const rowTotals = new Map<string, number>()
    for (const r of rows) rowTotals.set(r, calc(records.filter((x) => x.row === r)))
    const colTotals = new Map<string, number>()
    for (const c of cols) colTotals.set(c, calc(records.filter((x) => x.col === c)))
    const grandTotal = calc(records)

    return { rows, cols, buckets, calc, maxCell, rowTotals, colTotals, grandTotal }
  }, [records, aggregate])

  const drillRows = useMemo(() => {
    if (!picked) return []
    return model.buckets.get(`${picked.row}\0${picked.col}`) ?? []
  }, [picked, model.buckets])

  return (
    <BosFrame status={effective} why={why} onRetry={onRetry} label={t('pivot.label')} height={260}>
      {() => (
        <figure className={['bos bos-pivot', className].filter(Boolean).join(' ')} aria-label={title}>
          <figcaption className="bos-chart-head">
            <div>
              <h3>{title}</h3>
              {subtitle ? <p>{subtitle}</p> : null}
            </div>
            <div className="bos-chart-total">
              <strong className="bos-num">{fmt(model.grandTotal)}</strong>
              <span>{t(`pivot.agg_${aggregate}`)}</span>
            </div>
          </figcaption>

          <div className="bos-pivot-scroll">
            <table className="bos-pivot-table">
              <thead>
                <tr>
                  <th scope="col" className="bos-pivot-corner">{rowLabel ?? t('pivot.group')}</th>
                  {model.cols.map((col) => (
                    <th key={col} scope="col" className="num">{col}</th>
                  ))}
                  <th scope="col" className="num bos-pivot-total-col">{t('pivot.total')}</th>
                </tr>
              </thead>
              <tbody>
                {model.rows.map((row) => (
                  <tr key={row}>
                    <th scope="row">{row}</th>
                    {model.cols.map((col) => {
                      const items = model.buckets.get(`${row}\0${col}`) ?? []
                      const val = model.calc(items)
                      const strength = model.maxCell > 0 && val > 0 ? Math.min(36, Math.round((val / model.maxCell) * 34)) : 0
                      return (
                        <td key={col} className="num">
                          {items.length ? (
                            <button
                              type="button"
                              className="bos-pivot-cell bos-num"
                              style={strength > 0 ? { background: `color-mix(in oklab, var(--sys-action) ${strength}%, var(--sys-surface))` } : undefined}
                              onClick={() => setPicked({ row, col })}
                              aria-label={`${row}, ${col}: ${fmt(val)} (${formatNumber(items.length)} ${t('pivot.rows')})`}
                            >
                              {fmt(val)}
                            </button>
                          ) : (
                            <span className="bos-pivot-empty">—</span>
                          )}
                        </td>
                      )
                    })}
                    <td className="num bos-pivot-total-col bos-num"><strong>{fmt(model.rowTotals.get(row) ?? 0)}</strong></td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">{t('pivot.total')}</th>
                  {model.cols.map((col) => (
                    <td key={col} className="num bos-num"><strong>{fmt(model.colTotals.get(col) ?? 0)}</strong></td>
                  ))}
                  <td className="num bos-pivot-grand bos-num"><strong>{fmt(model.grandTotal)}</strong></td>
                </tr>
              </tfoot>
            </table>
          </div>

          <Sheet open={picked != null} onOpenChange={(o) => { if (!o) setPicked(null) }}>
            <SheetContent side="right" className="bos-pivot-sheet">
              <SheetHeader>
                <SheetTitle>{picked ? `${picked.row} · ${picked.col}` : ''}</SheetTitle>
              </SheetHeader>
              <p className="bos-pivot-sheet-sub">{t('pivot.detailCount', { count: formatNumber(drillRows.length) })}</p>
              <ul className="bos-pivot-rows">
                {drillRows.map((r) => (
                  <li key={r.id}>
                    <div>
                      <strong>{r.label}</strong>
                      {r.detail ? <span>{r.detail}</span> : null}
                    </div>
                    <strong className="bos-num">{chartValue(r.value, { money, unit })}</strong>
                  </li>
                ))}
              </ul>
            </SheetContent>
          </Sheet>
        </figure>
      )}
    </BosFrame>
  )
}
