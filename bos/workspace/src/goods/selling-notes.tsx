// origin: siso build. Per-product selling notes ("Ghi chú bán hàng"), stored in Docs (Doc.selling) and shared with Knowledge search.
import { useState } from 'react'
import { EyeOff, Plus, ThumbsUp, Undo2 } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { dayKey } from '../fields/api.ts'
import { to, words } from '../base/words.ts'
import { Piece } from '../store/life.tsx'
import {
  SELLING_KINDS,
  addSellingNote,
  canHideSellingNote,
  canUnhideSellingNote,
  sellingKindLabel,
  sellingNoteBody,
  sellingNotesFor,
  sellingVoteCount,
  setSellingNoteHidden,
  toggleUsefulVote,
  type SellingNoteKind,
} from '../docs/door.ts'

const useT = words(
  {
    title: 'Selling notes',
    add: 'Add note',
    empty: 'No selling notes yet. Share what helps customers buy.',
    placeholder: 'What helps sell this product? (No customer phone, email, or address)',
    save: 'Save',
    cancel: 'Cancel',
    useful: 'Useful',
    ownVote: 'Your note',
    hide: 'Hide',
    unhide: 'Show again',
    hidden: 'Hidden',
  },
  {
    title: 'Ghi chú bán hàng',
    add: 'Thêm ghi chú',
    empty: 'Chưa có ghi chú bán hàng. Chia sẻ điều giúp tư vấn khách nhanh hơn.',
    placeholder: 'Điều gì giúp bán món này? (Không ghi SĐT, email, địa chỉ khách)',
    save: 'Lưu',
    cancel: 'Huỷ',
    useful: 'Hữu ích',
    ownVote: 'Ghi chú của bạn',
    hide: 'Ẩn',
    unhide: 'Hiện lại',
    hidden: 'Đã ẩn',
  },
)

export function SellingNotes({ rowId }: { rowId: string }) {
  useAll('doc')
  const box = useBox(), house = useHouse(), me = useMe(), people = usePeople(), t = useT()
  const [open, setOpen] = useState(false)
  const [kind, setKind] = useState<SellingNoteKind>('key_ban')
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const notes = sellingNotesFor(box, rowId, me)
  const canWrite = !box.still && !me.agent && me.access !== 'guest'

  const submit = () => {
    const res = addSellingNote(box, rowId, kind, draft, house.lang)
    if (!res.ok) {
      setError(res.error)
      return
    }
    setDraft('')
    setError('')
    setOpen(false)
  }

  if (!notes.length && !canWrite) return null
  return (
    <Piece title={t.title} aside={canWrite && !open ? <button type="button" className="gt-sell-add" onClick={() => setOpen(true)}><Plus aria-hidden="true" /><span>{t.add}</span></button> : undefined}>
      {open ? (
        <div className="gt-sell-form">
          <div className="gt-sell-kinds" role="radiogroup" aria-label={t.title}>
            {SELLING_KINDS.map((one) => (
              <button key={one.id} type="button" role="radio" aria-checked={kind === one.id} onClick={() => setKind(one.id)}>
                {house.lang === 'vi' ? one.vi : one.en}
              </button>
            ))}
          </div>
          <textarea
            value={draft}
            placeholder={t.placeholder}
            rows={3}
            onChange={(event) => { setDraft(event.target.value); if (error) setError('') }}
          />
          {error ? <p className="gt-sell-err" role="alert">{error}</p> : null}
          <div className="gt-sell-actions">
            <Button onClick={submit}>{t.save}</Button>
            <Button variant="ghost" onClick={() => { setOpen(false); setError('') }}>{t.cancel}</Button>
          </div>
        </div>
      ) : null}
      {!notes.length && !open ? <p className="gt-words" data-none="">{t.empty}</p> : null}
      {notes.length ? (
        <ul className="gt-sell-list">
          {notes.map((doc) => {
            const count = sellingVoteCount(doc)
            const mine = doc.by === me.id
            const voted = !!doc.selling?.votes[me.id]
            const hidden = !!doc.selling?.hiddenBy
            const author = people.get(doc.by)?.name ?? ''
            const canHide = hidden ? canUnhideSellingNote(box, me, doc) : canHideSellingNote(box, me, doc)
            return (
              <li key={doc.id} data-hidden={hidden || undefined}>
                <div className="gt-sell-meta">
                  <span className="gt-sell-tag">{sellingKindLabel(doc.selling!.kind, house.lang)}</span>
                  {hidden ? <span className="gt-sell-tag" data-dim="">{t.hidden}</span> : null}
                  <small>{[author, dayKey(doc.made)].filter(Boolean).join(' · ')}</small>
                </div>
                <p><a href={to('docs', doc.id)}>{sellingNoteBody(doc) || doc.title}</a></p>
                <div className="gt-sell-foot">
                  <button
                    type="button"
                    className="gt-sell-vote"
                    aria-pressed={voted}
                    disabled={mine || !canWrite}
                    title={mine ? t.ownVote : t.useful}
                    onClick={() => toggleUsefulVote(box, doc)}
                  >
                    <ThumbsUp aria-hidden="true" />
                    <span>{t.useful}</span>
                    {count > 0 ? <b>{count}</b> : null}
                  </button>
                  {canHide ? (
                    <button type="button" className="gt-sell-hide" onClick={() => setSellingNoteHidden(box, doc, !hidden)}>
                      {hidden ? <Undo2 aria-hidden="true" /> : <EyeOff aria-hidden="true" />}
                      <span>{hidden ? t.unhide : t.hide}</span>
                    </button>
                  ) : null}
                </div>
              </li>
            )
          })}
        </ul>
      ) : null}
    </Piece>
  )
}
