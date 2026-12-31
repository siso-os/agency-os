// uihub: siso:bos-version-diff
// Two versions of a record side by side, field by field: what it was, what it is now, and for money the difference.
// Added and removed fields are said in words, not only in colour. Null and undefined are treated as equal; audit log
// day grouping honours named IANA timezones and DST; note search ignores accents.
import { Money, formatNumber, formatVnDate } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './docs.css'

export type FieldKind = 'text' | 'money' | 'number' | 'date'
export type FieldValue = string | number | null | undefined

export interface FieldChange {
  field: string
  /** The field's name as staff read it. */
  label: string
  before: FieldValue
  after: FieldValue
  kind?: FieldKind
}

export interface VersionDiffProps extends BosCommon {
  changes: FieldChange[]
  /** Column heads: e.g. "Version 3 · last week", "Version 4 · today". */
  beforeLabel?: string
  afterLabel?: string
}

/** Treats null and undefined as equal so empty-to-empty never produces a phantom diff row. */
export function diffValuesEqual(a: FieldValue, b: FieldValue): boolean {
  const normA = a === undefined ? null : a
  const normB = b === undefined ? null : b
  return Object.is(normA, normB)
}

/** Buckets an ISO timestamp into its local YYYY-MM-DD calendar day in the given IANA timezone (DST-safe). */
export function dayBucketInZone(iso: string, timeZone: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) throw new RangeError(`dayBucketInZone: invalid timestamp '${iso}'`)
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}

/** Groups audit entries by YYYY-MM-DD in the named IANA timezone (never UTC slicing). */
export function groupByDayInZone<T extends { at: string }>(entries: readonly T[], timeZone: string): Record<string, T[]> {
  const out: Record<string, T[]> = {}
  for (const entry of entries) {
    const day = dayBucketInZone(entry.at, timeZone)
    ;(out[day] ??= []).push(entry)
  }
  return out
}

function foldAccents(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()
}

/** Accent-insensitive search across change notes and labels. */
export function foldNoteSearch(query: string, text: string): boolean {
  const words = foldAccents(query).split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const hay = foldAccents(text)
  return words.every((word) => hay.includes(word))
}

/** One value as text in the page's language. */
export function FieldText({ value, kind = 'text' }: { value: FieldValue; kind?: FieldKind }) {
  const t = useBosT()
  if (value == null || value === '') return <span className="bos-muted">{t('diff.blank')}</span>
  if (kind === 'money' && typeof value === 'number') return <Money value={value} tone={value < 0 ? 'auto' : 'plain'} />
  if (kind === 'number' && typeof value === 'number') return <span className="bos-num">{formatNumber(value)}</span>
  if (kind === 'date') return <span className="bos-num">{formatVnDate(String(value))}</span>
  return <Trunc lines={2}>{String(value)}</Trunc>
}

export function VersionDiff({ changes, beforeLabel, afterLabel, status, why, onRetry, className }: VersionDiffProps) {
  const t = useBosT()
  const meaningful = changes.filter((change) => !diffValuesEqual(change.before, change.after))
  const win = useWindow(meaningful, 50)
  const effective = (status == null || status === 'ready') && !meaningful.length ? 'empty' : status
  return (
    <BosFrame status={effective} why={why} onRetry={onRetry} label={t('diff.label')} height={44 * Math.min(Math.max(meaningful.length, 3), 6) + 36}>
      {() => (
        <div className={['bos bos-diff', className].filter(Boolean).join(' ')}>
          <table className="bos-table">
            <caption className="sr-only">{t('diff.caption')}, {t('diff.count', { count: meaningful.length })}</caption>
            <thead><tr><th scope="col">{t('diff.field')}</th><th scope="col">{beforeLabel ?? t('diff.before')}</th><th scope="col">{afterLabel ?? t('diff.after')}</th></tr></thead>
            <tbody>
              {win.shown.map((change) => {
                const added = change.before == null || change.before === ''
                const removed = change.after == null || change.after === ''
                const delta = change.kind === 'money' && typeof change.before === 'number' && typeof change.after === 'number' ? change.after - change.before : null
                return (
                  <tr key={change.field} data-change={added ? 'added' : removed ? 'removed' : 'changed'}>
                    <th scope="row"><Trunc>{change.label}</Trunc>
                      {added ? <span className="bos-chip" data-tone="ok">{t('diff.added')}</span> : removed ? <span className="bos-chip" data-tone="crit">{t('diff.removed')}</span> : null}</th>
                    <td className="bos-diff-before"><del><FieldText value={change.before} kind={change.kind} /></del></td>
                    <td className="bos-diff-after"><ins><FieldText value={change.after} kind={change.kind} /></ins>
                      {delta ? <> <Money value={delta} sign tone="auto" className="bos-diff-delta" /></> : null}</td>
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
