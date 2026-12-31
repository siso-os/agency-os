// uihub: siso:bos-change-approval
// A set of field changes to approve one by one: before (struck through) and after, a tick per field, then
// "Áp dụng N thay đổi" or "Bỏ tất cả". Money reads as đồng. Read-only draws the diff alone (an agent proposal, history).
import { useMemo } from 'react'
import { useFollowing } from '../hooks/page.ts'
import { ArrowRight } from 'lucide-react'
import { Button, Money, formatNumber } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './ai.css'

export interface FieldChange {
  id: string
  /** The field's name as the user knows it: Giá bán, Số điện thoại. */
  field: string
  before: string | number | null
  after: string | number | null
  /** money: integer đồng; number: a count; text (default). */
  kind?: 'money' | 'number' | 'text'
}

export interface ChangeApprovalProps extends BosCommon {
  changes: FieldChange[]
  /** Ids ticked; uncontrolled (all ticked) when left out. */
  accepted?: string[]
  onAcceptedChange?: (ids: string[]) => void
  /** Apply the ticked changes. */
  onApply?: (ids: string[]) => void
  onRejectAll?: () => void
  /** Applying now: buttons wait. */
  busy?: boolean
}

function Value({ change, side }: { change: FieldChange; side: 'before' | 'after' }) {
  const t = useBosT()
  const value = change[side]
  if (value == null || value === '') return <span className="bos-muted">{t('diff.empty')}</span>
  if (change.kind === 'money' && typeof value === 'number') return <Money value={value} tone={value < 0 ? 'auto' : 'plain'} />
  if (change.kind === 'number' && typeof value === 'number') return <span className="bos-num">{formatNumber(value)}</span>
  return <Trunc lines={2}>{String(value)}</Trunc>
}

export function ChangeApproval({ changes, accepted, onAcceptedChange, onApply, onRejectAll, busy, readOnly, status, why, onRetry, className }: ChangeApprovalProps) {
  const t = useBosT()
  const idsKey = changes.map((change) => change.id).join('|')
  const [own, setOwn] = useFollowing<string[]>(changes.map((change) => change.id), idsKey)
  const ticked = accepted ?? own
  const tickedSet = useMemo(() => new Set(ticked), [ticked])
  const win = useWindow(changes, 50)
  const set = (ids: string[]) => { if (!accepted) setOwn(ids); onAcceptedChange?.(ids) }
  const effective = (status ?? 'ready') === 'ready' && !changes.length ? 'empty' : status
  return (
    <BosFrame status={effective} why={why} onRetry={onRetry} label={t('diff.label')} height={200}>
      {() => (
        <div className={['bos bos-diff', className].filter(Boolean).join(' ')}>
          <ul className="bos-list" aria-label={t('diff.caption')}>
            {win.shown.map((change) => {
              const on = tickedSet.has(change.id)
              const row = (
                <>
                  <span className="bos-diff-field"><Trunc>{change.field}</Trunc></span>
                  <span className="bos-diff-before" data-gone={change.before != null && change.before !== '' || undefined}><span className="sr-only">{t('diff.before')}: </span><Value change={change} side="before" /></span>
                  <ArrowRight size={14} aria-hidden="true" className="bos-diff-arrow" />
                  <span className="bos-diff-after"><span className="sr-only">{t('diff.after')}: </span><Value change={change} side="after" /></span>
                </>
              )
              return (
                <li key={change.id} className="bos-diff-row" data-off={!readOnly && !on ? '' : undefined}>
                  {readOnly ? <div className="bos-diff-line">{row}</div> : (
                    <label className="bos-diff-line">
                      <input type="checkbox" className="bos-check" checked={on} disabled={busy}
                        aria-label={t('diff.accept', { field: change.field })}
                        onChange={() => set(on ? ticked.filter((id) => id !== change.id) : [...ticked, change.id])} />
                      {row}
                    </label>
                  )}
                </li>
              )
            })}
          </ul>
          {win.hasMore ? <MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} /> : null}
          {readOnly ? null : (
            <div className="bos-diff-actions">
              {ticked.length < changes.length ? <Button size="sm" variant="ghost" disabled={busy} onClick={() => set(changes.map((change) => change.id))}>{t('diff.selectAll')}</Button> : null}
              <span className="bos-diff-spacer" />
              {onRejectAll ? <Button size="sm" variant="outline" disabled={busy} onClick={onRejectAll}>{t('diff.rejectAll')}</Button> : null}
              <Button size="sm" disabled={busy || !ticked.length || !onApply} onClick={() => onApply?.(ticked)}>
                {ticked.length ? t('diff.apply', { count: ticked.length }) : t('diff.noneChosen')}
              </Button>
            </div>
          )}
        </div>
      )}
    </BosFrame>
  )
}
