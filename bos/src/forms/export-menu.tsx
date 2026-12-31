// uihub: siso:bos-export-menu
// One honest CSV export menu: says which rows (selected vs all matching), lets a person pick columns, shows the exact
// count and optional reconciliation sum before downloading through our formula-safe CSV writer.
import { useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import { Button, formatNumber } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import { downloadCsv, toCsv, type CsvScalar } from './csv.ts'
import './forms.css'

export interface ExportColumn<T> {
  id: string
  label: string
  value: (row: T) => CsvScalar
  /** Include in the export by default. */
  defaultOn?: boolean
}

export interface ExportMenuProps<T> extends BosCommon {
  rows: readonly T[]
  selectedRows?: readonly T[]
  columns: readonly ExportColumn<T>[]
  filename?: string
  /** Optional integer minor-unit sum column for reconciliation readout. */
  sumLabel?: string
  sumOf?: (rows: readonly T[]) => string
  /** Called with the generated CSV text when downloaded. */
  onExport?: (info: { scope: 'selected' | 'all'; rows: number; columns: string[]; csv: string }) => void
  /** Render the panel directly open (useful for drawers/demos). */
  defaultOpen?: boolean
}

export function ExportMenu<T>({
  rows,
  selectedRows = [],
  columns,
  filename = 'export.csv',
  sumLabel,
  sumOf,
  onExport,
  defaultOpen = true,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: ExportMenuProps<T>) {
  const t = useBosT()
  const [open, setOpen] = useState(defaultOpen)
  const [scope, setScope] = useState<'selected' | 'all'>(selectedRows.length > 0 ? 'selected' : 'all')
  const [picked, setPicked] = useState<Set<string>>(
    () => new Set(columns.filter((c) => c.defaultOn !== false).map((c) => c.id)),
  )
  const [doneCount, setDoneCount] = useState<number | null>(null)

  const activeScope: 'selected' | 'all' = scope === 'selected' && selectedRows.length > 0 ? 'selected' : 'all'
  const targetRows = activeScope === 'selected' ? selectedRows : rows
  const activeCols = useMemo(() => columns.filter((c) => picked.has(c.id)), [columns, picked])

  const toggleCol = (id: string) => {
    setDoneCount(null)
    setPicked((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const run = () => {
    if (!activeCols.length || readOnly) return
    const header = activeCols.map((c) => c.label)
    const body = targetRows.map((row) => activeCols.map((c) => c.value(row)))
    const csv = toCsv(header, body)
    if (onExport) onExport({ scope: activeScope, rows: targetRows.length, columns: activeCols.map((c) => c.id), csv })
    else downloadCsv(filename, csv)
    setDoneCount(targetRows.length)
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('exp.label')} height={220}>{() => (
      <div className={['bos bos-exp', className].filter(Boolean).join(' ')}>
        {!open ? (
          <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
            <Download aria-hidden="true" />{t('exp.trigger')}
          </Button>
        ) : (
          <div className="bos-exp-panel" role="region" aria-label={t('exp.heading')}>
            <div className="bos-exp-head">
              <span>{t('exp.heading')}</span>
              {doneCount !== null ? <small>{t('exp.done', { rows: formatNumber(doneCount) })}</small> : null}
            </div>
            <div className="bos-exp-scopes" role="radiogroup" aria-label={t('exp.heading')}>
              <label className="bos-exp-scope" data-on={activeScope === 'selected'} data-disabled={!selectedRows.length}>
                <input
                  type="radio"
                  name="bos-exp-scope"
                  checked={activeScope === 'selected'}
                  disabled={!selectedRows.length || readOnly}
                  onChange={() => { setScope('selected'); setDoneCount(null) }}
                />
                <span>{selectedRows.length ? t('exp.selected', { n: formatNumber(selectedRows.length) }) : t('exp.noneSelected')}</span>
              </label>
              <label className="bos-exp-scope" data-on={activeScope === 'all'}>
                <input
                  type="radio"
                  name="bos-exp-scope"
                  checked={activeScope === 'all'}
                  disabled={readOnly}
                  onChange={() => { setScope('all'); setDoneCount(null) }}
                />
                <span>{t('exp.all', { n: formatNumber(rows.length) })}</span>
              </label>
            </div>
            <div>
              <div className="bos-exp-meta" style={{ marginBlockEnd: 6 }}>
                <span>{t('exp.columns', { n: formatNumber(activeCols.length), total: formatNumber(columns.length) })}</span>
              </div>
              <div className="bos-exp-cols">
                {columns.map((c) => {
                  const on = picked.has(c.id)
                  return (
                    <button
                      key={c.id}
                      type="button"
                      className="bos-exp-col"
                      data-on={on}
                      aria-pressed={on}
                      disabled={readOnly}
                      onClick={() => toggleCol(c.id)}
                    >
                      {c.label}
                    </button>
                  )
                })}
              </div>
            </div>
            <div className="bos-exp-meta">
              <span>{t('exp.safeNote')}</span>
              {sumOf ? <strong>{sumLabel ?? t('exp.sumLabel')}: {sumOf(targetRows)}</strong> : null}
            </div>
            {!activeCols.length ? <p className="bos-imp-alert">{t('exp.needColumn')}</p> : null}
            <Button
              size="sm"
              disabled={!activeCols.length || readOnly}
              onClick={run}
            >
              <Download aria-hidden="true" />
              {t('exp.download', { rows: formatNumber(targetRows.length), cols: formatNumber(activeCols.length) })}
            </Button>
          </div>
        )}
      </div>
    )}</BosFrame>
  )
}
