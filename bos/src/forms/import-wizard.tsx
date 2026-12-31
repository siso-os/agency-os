// uihub: siso:bos-import-wizard
// Full-page spreadsheet importer: drop/paste CSV or TSV (size-capped), auto-match columns with editable guesses,
// inspect and fix every problem directly inside its own cell, download a formula-safe error report, and import
// all or nothing. Handles UTF-8 BOM / UTF-16 / Windows-1258, quoted newlines, VI/EN numbers, Excel dates only in
// date columns, long IDs kept as text, and optional preservation of human-approved fields.
import { useMemo, useRef, useState, type DragEvent } from 'react'
import { Check, Download, FileSpreadsheet, Upload } from 'lucide-react'
import { Button, Textarea, formatNumber, getLocale } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import { downloadCsv } from './csv.ts'
import {
  DEFAULT_SHEET_LIMITS,
  autoMap,
  decodeSheetBytes,
  errorReport,
  parseDelimitedCapped,
  planImport,
  type ImportErrorCode,
  type ImportFieldSpec,
  type ImportMapping,
  type ImportPlan,
  type ImportRowResult,
  type ImportValue,
  type SheetLimits,
} from './import-engine.ts'
import './forms.css'

export interface ImportWizardProps extends BosCommon {
  fields: readonly ImportFieldSpec[]
  /** Identifies existing records for update detection & approved-field preservation. */
  keyField?: string
  existingKeys?: ReadonlySet<string>
  existingRecords?: ReadonlyMap<string, Record<string, ImportValue>>
  approvedKeys?: ReadonlySet<string>
  /** Called only when every row is valid and every required field is mapped. */
  onImport: (rows: ImportRowResult[], plan: ImportPlan) => void | Promise<void>
  title?: string
  limits?: SheetLimits
  /** Pre-filled spreadsheet text (template or demo). */
  initialText?: string
  /** Optional starting step for previews/demos (default 0). */
  initialStep?: 0 | 1 | 2 | 3
  /** Maximum rows rendered at once in the check table (default 80). */
  previewRows?: number
}

type Step = 0 | 1 | 2 | 3

export function ImportWizard({
  fields,
  keyField,
  existingKeys,
  existingRecords,
  approvedKeys,
  onImport,
  title,
  limits,
  initialText = '',
  initialStep = 0,
  previewRows = 80,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: ImportWizardProps) {
  const t = useBosT()
  const cap = { ...DEFAULT_SHEET_LIMITS, ...limits }
  const fileRef = useRef<HTMLInputElement>(null)

  const initialParsed = useMemo(() => {
    if (!initialText.trim()) return null
    const res = parseDelimitedCapped(initialText, { limits: cap })
    return res.ok ? res.rows : null
  }, [])

  const [step, setStep] = useState<Step>(initialParsed && initialStep > 0 ? initialStep : 0)
  const [raw, setRaw] = useState(initialText)
  const [hasHeader, setHasHeader] = useState(true)
  const [table, setTable] = useState<string[][]>(() => initialParsed ?? [])
  const [mapping, setMapping] = useState<ImportMapping>(() =>
    initialParsed && initialParsed[0]
      ? autoMap(initialParsed[0], fields)
      : Object.fromEntries(fields.map((f) => [f.key, null])),
  )
  const [onlyErrors, setOnlyErrors] = useState(false)
  const [drag, setDrag] = useState(false)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const [imported, setImported] = useState(0)

  const heads = hasHeader ? table[0] ?? [] : (table[0] ?? []).map((_, i) => `${t('imp.sourceCol')} ${i + 1}`)
  const data = useMemo(() => (hasHeader ? table.slice(1) : table), [hasHeader, table])

  const plan = useMemo(
    () =>
      step >= 2
        ? planImport(data, mapping, fields, {
            keyField,
            existingKeys,
            existingRecords,
            approvedKeys,
            headerRow: hasHeader,
            rejectLargeNumericIds: true,
          })
        : null,
    [step, data, mapping, fields, keyField, existingKeys, existingRecords, approvedKeys, hasHeader],
  )

  const describe = (code: ImportErrorCode) => t(`imp.err.${code}`)
  const fieldLabel = (key: string) => fields.find((f) => f.key === key)?.label ?? key
  const matchedCount = fields.filter((f) => mapping[f.key] != null).length
  const keptCount = plan ? plan.rows.filter((r) => r.warnings.length > 0).length : 0
  const shown = plan
    ? (onlyErrors ? plan.rows.filter((r) => r.errors.length > 0) : plan.rows).slice(0, previewRows)
    : []

  const loadText = (text: string) => {
    const res = parseDelimitedCapped(text, { limits: cap })
    if (!res.ok) {
      setProblem(
        t(`imp.${res.code}`, {
          actual: formatNumber(res.actual),
          limit: formatNumber(res.limit),
        }),
      )
      return
    }
    const body = hasHeader ? res.rows.slice(1) : res.rows
    if (!body.length) {
      setProblem(t('imp.emptyFile'))
      return
    }
    setProblem('')
    setTable(res.rows)
    setMapping(hasHeader ? autoMap(res.rows[0]!, fields) : Object.fromEntries(fields.map((f) => [f.key, null])))
    setStep(1)
  }

  const readFile = async (file: File | undefined) => {
    if (!file || readOnly) return
    if (file.size > cap.maxBytes) {
      setProblem(t('imp.tooLargeBytes', { actual: formatNumber(file.size), limit: formatNumber(cap.maxBytes) }))
      return
    }
    const buf = await file.arrayBuffer()
    const loc = getLocale() === 'en' ? 'en' : 'vi'
    const text = decodeSheetBytes(buf, loc)
    setRaw(text)
    loadText(text)
  }

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDrag(false)
    void readFile(e.dataTransfer.files?.[0])
  }

  /** Fix one problematic cell right inside the preview table. */
  const editCell = (dataRowIndex: number, colIndex: number, nextValue: string) => {
    setTable((prev) => {
      const targetIdx = hasHeader ? dataRowIndex + 1 : dataRowIndex
      const row = [...(prev[targetIdx] ?? [])]
      row[colIndex] = nextValue
      const copy = [...prev]
      copy[targetIdx] = row
      return copy
    })
  }

  const commit = async () => {
    if (!plan || !plan.canCommitAll || readOnly) return
    setBusy(true)
    try {
      await onImport(plan.rows, plan)
      setImported(plan.rows.length)
      setStep(3)
    } finally {
      setBusy(false)
    }
  }

  const reset = () => {
    setStep(0)
    setRaw('')
    setTable([])
    setMapping(Object.fromEntries(fields.map((f) => [f.key, null])))
    setOnlyErrors(false)
    setProblem('')
    setImported(0)
  }

  const steps = [t('imp.stepFile'), t('imp.stepMap'), t('imp.stepCheck'), t('imp.stepDone')]

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('imp.label')} height={380}>{() => (
      <section className={['bos bos-imp', className].filter(Boolean).join(' ')} aria-label={title ?? t('imp.title')}>
        <header className="bos-imp-head">
          <h2>{title ?? t('imp.title')}</h2>
          <ol className="bos-imp-steps" aria-label={t('imp.label')}>
            {steps.map((s, i) => (
              <li key={s} data-state={i === step ? 'now' : i < step ? 'done' : 'next'} aria-current={i === step ? 'step' : undefined}>
                {i + 1}. {s}
              </li>
            ))}
          </ol>
        </header>

        {step === 0 ? (
          <>
            <div
              className="bos-imp-drop"
              data-drag={drag}
              role="button"
              tabIndex={readOnly ? -1 : 0}
              onClick={() => !readOnly && fileRef.current?.click()}
              onKeyDown={(e) => { if (!readOnly && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); fileRef.current?.click() } }}
              onDragOver={(e) => { e.preventDefault(); if (!readOnly) setDrag(true) }}
              onDragLeave={() => setDrag(false)}
              onDrop={onDrop}
            >
              <Upload size={24} aria-hidden="true" />
              <strong>{t('imp.drop')}</strong>
              <small>
                {t('imp.capNote', {
                  rows: formatNumber(cap.maxRows),
                  cols: formatNumber(cap.maxCols),
                  mb: String(Math.round((cap.maxBytes / (1024 * 1024)) * 10) / 10),
                })}
              </small>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
                hidden
                disabled={readOnly}
                onChange={(e) => void readFile(e.target.files?.[0])}
              />
            </div>

            <div className="bos-imp-paste">
              <label htmlFor="bos-imp-paste">{t('imp.orPaste')}</label>
              <Textarea
                id="bos-imp-paste"
                rows={5}
                placeholder={t('imp.pasteHint')}
                value={raw}
                readOnly={readOnly}
                onChange={(e) => setRaw(e.target.value)}
              />
            </div>

            <label className="bos-imp-opt">
              <input type="checkbox" checked={hasHeader} disabled={readOnly} onChange={(e) => setHasHeader(e.target.checked)} />
              <span>{t('imp.headerRow')}</span>
            </label>

            {problem ? <p className="bos-imp-alert" role="alert">{problem}</p> : null}

            <div className="bos-imp-actions">
              <span />
              <Button disabled={!raw.trim() || readOnly} onClick={() => loadText(raw)}>
                <FileSpreadsheet aria-hidden="true" />{t('imp.read')}
              </Button>
            </div>
          </>
        ) : null}

        {step === 1 ? (
          <>
            <div className="bos-imp-stats">
              <span className="bos-imp-pill" data-tone="info">{t('imp.rowsRead', { rows: formatNumber(data.length), cols: formatNumber(heads.length) })}</span>
              <span className="bos-imp-pill" data-tone="ok">{t('imp.autoMatched', { n: formatNumber(matchedCount) })}</span>
            </div>
            <div className="bos-imp-scroll">
              <table className="bos-imp-table">
                <thead>
                  <tr>
                    <th>{t('imp.targetField')}</th>
                    <th>{t('imp.sourceCol')}</th>
                    <th>{t('imp.sample')}</th>
                  </tr>
                </thead>
                <tbody>
                  {fields.map((f) => {
                    const col = mapping[f.key]
                    const sample = col != null ? data[0]?.[col] ?? '' : ''
                    return (
                      <tr key={f.key}>
                        <td>
                          <strong>{f.label}</strong>
                          {f.required ? <span className="bos-imp-pill" data-tone="warn" style={{ marginInlineStart: 6 }}>{t('imp.required')}</span> : null}
                        </td>
                        <td>
                          <select
                            className="bos-imp-select"
                            aria-label={`${t('imp.sourceCol')}: ${f.label}`}
                            value={col == null ? '' : String(col)}
                            disabled={readOnly}
                            onChange={(e) => setMapping({ ...mapping, [f.key]: e.target.value === '' ? null : Number(e.target.value) })}
                          >
                            <option value="">{t('imp.notImported')}</option>
                            {heads.map((h, i) => <option key={i} value={i}>{h || `${t('imp.sourceCol')} ${i + 1}`}</option>)}
                          </select>
                        </td>
                        <td style={{ color: 'var(--sys-ink-muted)' }}>{sample || '—'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="bos-imp-actions">
              <Button variant="outline" onClick={() => setStep(0)}>{t('imp.back')}</Button>
              <Button onClick={() => setStep(2)}>{t('imp.next')}</Button>
            </div>
          </>
        ) : null}

        {step === 2 && plan ? (
          <>
            {plan.unmapped.length > 0 ? (
              <p className="bos-imp-alert" role="alert">
                {t('imp.unmapped', { fields: plan.unmapped.map(fieldLabel).join(', ') })}
              </p>
            ) : null}
            {plan.skip > 0 && plan.unmapped.length === 0 ? (
              <p className="bos-imp-alert" role="alert">
                {t('imp.allOrNothing', { n: formatNumber(plan.skip) })}
              </p>
            ) : null}

            <div className="bos-imp-stats">
              <span className="bos-imp-pill" data-tone="ok">{t('imp.willCreate', { n: formatNumber(plan.create) })}</span>
              <span className="bos-imp-pill" data-tone="info">{t('imp.willUpdate', { n: formatNumber(plan.update) })}</span>
              <span className="bos-imp-pill" data-tone={plan.skip ? 'crit' : undefined}>{t('imp.willSkip', { n: formatNumber(plan.skip) })}</span>
              {keptCount > 0 ? <span className="bos-imp-pill" data-tone="warn">{t('imp.keptNote', { n: formatNumber(keptCount) })}</span> : null}
              <label className="bos-imp-opt" style={{ marginInlineStart: 'auto' }}>
                <input type="checkbox" checked={onlyErrors} onChange={(e) => setOnlyErrors(e.target.checked)} />
                <span>{t('imp.onlyErrors')}</span>
              </label>
              {plan.skip > 0 ? (
                <Button size="sm" variant="outline" onClick={() => downloadCsv('import-errors.csv', errorReport(plan, describe))}>
                  <Download aria-hidden="true" />{t('imp.downloadErrors')}
                </Button>
              ) : null}
            </div>

            <div className="bos-imp-scroll">
              <table className="bos-imp-table">
                <thead>
                  <tr>
                    <th>{t('imp.line')}</th>
                    {fields.map((f) => <th key={f.key}>{f.label}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => {
                    const rowIdx = r.line - (hasHeader ? 2 : 1)
                    return (
                      <tr key={r.line}>
                        <td style={{ color: 'var(--sys-ink-muted)', fontVariantNumeric: 'tabular-nums' }}>{r.line}</td>
                        {fields.map((f) => {
                          const err = r.errors.find((e) => e.field === f.key)
                          const warn = r.warnings.find((w) => w.field === f.key)
                          const col = mapping[f.key]
                          const v = r.values[f.key]
                          return (
                            <td key={f.key} data-err={!!err || undefined} data-warn={!err && !!warn || undefined}>
                              {err && col != null && !readOnly ? (
                                <>
                                  <input
                                    type="text"
                                    className="bos-imp-cell-input"
                                    aria-label={t('imp.editCell', { field: f.label, line: String(r.line) })}
                                    value={r.rawCells[col] ?? ''}
                                    onChange={(e) => editCell(rowIdx, col, e.target.value)}
                                  />
                                  <div className="bos-imp-cell-err">{describe(err.code)}</div>
                                </>
                              ) : err ? (
                                <>
                                  <span>{err.raw || '—'}</span>
                                  <div className="bos-imp-cell-err">{describe(err.code)}</div>
                                </>
                              ) : (
                                <>
                                  <span>{v == null ? '—' : String(v)}</span>
                                  {warn ? (
                                    <div className="bos-imp-cell-warn">
                                      {t('imp.keptWarn', { existing: String(warn.existing ?? '') })}
                                    </div>
                                  ) : null}
                                </>
                              )}
                            </td>
                          )
                        })}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <div className="bos-imp-actions">
              <Button variant="outline" onClick={() => setStep(1)}>{t('imp.back')}</Button>
              <Button disabled={!plan.canCommitAll || !plan.rows.length || busy || readOnly} onClick={() => void commit()}>
                {busy ? t('imp.committing') : t('imp.commit', { n: formatNumber(plan.rows.length) })}
              </Button>
            </div>
          </>
        ) : null}

        {step === 3 ? (
          <div className="bos-imp-done" role="status">
            <Check size={28} aria-hidden="true" />
            <strong>{t('imp.done', { n: formatNumber(imported) })}</strong>
            {!readOnly ? <Button variant="outline" onClick={reset}>{t('imp.again')}</Button> : null}
          </div>
        ) : null}
      </section>
    )}</BosFrame>
  )
}
