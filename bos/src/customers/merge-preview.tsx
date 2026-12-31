// uihub: siso:bos-merge-preview
// Two records of the same customer (a shop sale and a Zalo chat, a typo in a phone): side by side, one choice per field
// that differs, the merged result shown before anything is written, and one Gộp button that says how many fields it keeps.
import { useId } from 'react'
import { GitMerge } from 'lucide-react'
import { Button } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { normalizePhone } from './customer-card.tsx'
import './customers.css'

export interface MergeField {
  key: string
  /** The field in words: Tên, Số điện thoại, Địa chỉ. */
  label: string
  /** Record A's value (null when empty). */
  a: string | null
  b: string | null
}

export type MergeSide = 'a' | 'b'

export interface ExistingMergeProposal {
  id: string
  href?: string
  onOpen?: () => void
}

/** Match duplicate customers by normalised phone or external ID, never by name alone. */
export function isDuplicateCustomer(
  a: { phone?: string | null; externalId?: string | null; name?: string | null },
  b: { phone?: string | null; externalId?: string | null; name?: string | null },
): boolean {
  if (a.externalId && b.externalId && a.externalId.trim() === b.externalId.trim()) return true
  const pa = a.phone ? normalizePhone(a.phone) : ''
  const pb = b.phone ? normalizePhone(b.phone) : ''
  if (pa.length >= 7 && pb.length >= 7 && pa === pb) return true
  return false
}

export interface MergePreviewProps extends BosCommon {
  /** Record A's name for the head: "KH-00042 (cửa hàng)". */
  aLabel: string
  bLabel: string
  fields: MergeField[]
  /** Which side wins per field key; a field not in here keeps A, or B when A is empty. */
  pick?: Record<string, MergeSide>
  /** Already-open merge proposal for this pair; replaces submit with a link to it. */
  existingProposal?: ExistingMergeProposal
  onPick?: (key: string, side: MergeSide) => void
  onMerge?: () => void
  busy?: boolean
}

/** The side that wins for a field: the pick, else A, else B when A is empty. */
export function mergeWinner(field: MergeField, pick: Record<string, MergeSide> = {}): MergeSide {
  return pick[field.key] ?? (field.a == null || field.a === '' ? 'b' : 'a')
}

export function MergePreview({ aLabel, bLabel, fields, pick = {}, existingProposal, onPick, onMerge, busy, status, why, onRetry, readOnly, className }: MergePreviewProps) {
  const t = useBosT()
  const group = useId()
  const win = useWindow(fields, 50)
  const effective = (status ?? 'ready') === 'ready' && !fields.length ? 'empty' : status
  return (
    <BosFrame status={effective} why={why} onRetry={onRetry} label={t('merge.label')} height={240}>
      {() => {
        const conflicts = fields.filter((field) => (field.a ?? '') !== (field.b ?? '')).length
        const value = (text: string | null) => (text == null || text === '' ? <span className="bos-muted">{t('merge.empty')}</span> : <Trunc>{text}</Trunc>)
        return (
          <section className={['bos bos-panel bos-merge', className].filter(Boolean).join(' ')} aria-label={t('merge.title')}>
            <header className="bos-head">
              <h3 className="bos-title">{t('merge.title')}</h3>
              <span className="bos-sub">{t('merge.conflicts', { count: conflicts })}</span>
            </header>
            <div className="bos-merge-row bos-merge-cols" aria-hidden="true">
              <span>{t('merge.field')}</span><span><Trunc>{`A · ${aLabel}`}</Trunc></span><span><Trunc>{`B · ${bLabel}`}</Trunc></span><span>{t('merge.result')}</span>
            </div>
            <ul className="bos-list">
              {win.shown.map((field) => {
                const same = (field.a ?? '') === (field.b ?? '')
                const winner = mergeWinner(field, pick)
                const name = `${group}-${field.key}`
                return (
                  <li key={field.key}>
                    <fieldset className="bos-merge-row" data-conflict={same ? undefined : ''} disabled={readOnly || same || busy}>
                      <legend className="bos-merge-label"><Trunc>{field.label}</Trunc>
                        <span className="bos-chip" data-tone={same ? 'quiet' : 'warn'}>{same ? t('merge.same') : t('merge.conflict')}</span></legend>
                      {(['a', 'b'] as const).map((side) => (
                        <label key={side} className="bos-merge-choice" data-side={side}>
                          <input type="radio" name={name} checked={winner === side} onChange={() => onPick?.(field.key, side)}
                            aria-label={`${side === 'a' ? t('merge.keepA') : t('merge.keepB')}: ${field[side] ?? t('merge.empty')}`} />
                          {value(field[side])}
                        </label>
                      ))}
                      <span className="bos-merge-result" aria-label={t('merge.result')}>{value(field[winner])}</span>
                    </fieldset>
                  </li>
                )
              })}
            </ul>
            {win.hasMore ? <MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} /> : null}
            <div className="bos-actions">
              {existingProposal ? (
                <>
                  <p className="bos-sub">{t('merge.existing')}</p>
                  {existingProposal.href ? (
                    <a className="bos-chip" data-tone="info" href={existingProposal.href}>{t('merge.openExisting')}</a>
                  ) : existingProposal.onOpen ? (
                    <Button size="sm" variant="outline" onClick={existingProposal.onOpen}>{t('merge.openExisting')}</Button>
                  ) : null}
                </>
              ) : readOnly ? <p className="bos-sub">{t('merge.readOnly')}</p> : onMerge ? (
                <Button size="sm" onClick={onMerge} disabled={busy}><GitMerge aria-hidden="true" />{t('merge.do', { count: fields.length })}</Button>
              ) : null}
            </div>
          </section>
        )
      }}
    </BosFrame>
  )
}
