// uihub: siso:bos-tag-input
// Multi-value tag input with Enter/comma commit, duplicate blocking, Backspace removal, and optional suggestions.
import { useState, type KeyboardEvent } from 'react'
import { X } from 'lucide-react'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import './forms.css'

export interface TagInputProps extends BosCommon {
  value: readonly string[]
  onChange: (tags: string[]) => void
  suggestions?: readonly string[]
  maxTags?: number
  placeholder?: string
  label?: string
}

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().trim()

/** Pure helper to add a tag safely (trims, rejects empty/duplicates/over-max). */
export function addTag(
  tags: readonly string[],
  raw: string,
  maxTags?: number,
): { tags: string[]; added: boolean; reason?: 'empty' | 'duplicate' | 'max' } {
  const clean = raw.trim().replace(/,+$/, '').trim()
  if (!clean) return { tags: [...tags], added: false, reason: 'empty' }
  if (maxTags != null && tags.length >= maxTags) return { tags: [...tags], added: false, reason: 'max' }
  if (tags.some((existing) => norm(existing) === norm(clean))) {
    return { tags: [...tags], added: false, reason: 'duplicate' }
  }
  return { tags: [...tags, clean], added: true }
}

export function TagInput({
  value,
  onChange,
  suggestions = [],
  maxTags,
  placeholder,
  label,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: TagInputProps) {
  const t = useBosT()
  const [draft, setDraft] = useState('')
  const [note, setNote] = useState('')

  const commit = (raw: string) => {
    if (readOnly) return
    const res = addTag(value, raw, maxTags)
    if (res.added) {
      onChange(res.tags)
      setDraft('')
      setNote('')
    } else if (res.reason === 'duplicate') {
      setNote(t('tag.duplicate', { tag: raw.trim() }))
    } else if (res.reason === 'max') {
      setNote(t('tag.maxReached', { max: String(maxTags ?? 0) }))
    }
  }

  const remove = (idx: number) => {
    if (readOnly) return
    setNote('')
    onChange(value.filter((_, i) => i !== idx))
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      commit(draft)
    } else if (e.key === 'Backspace' && draft === '' && value.length > 0) {
      remove(value.length - 1)
    }
  }

  const remaining = suggestions.filter((s) => !value.some((v) => norm(v) === norm(s)))

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={label ?? t('tag.label')} height={76}>{() => (
      <div className={['bos bos-tag', className].filter(Boolean).join(' ')}>
        <div className="bos-tag-box" role="group" aria-label={label ?? t('tag.label')}>
          {value.map((tag, i) => (
            <span key={tag} className="bos-tag-chip">
              <span>{tag}</span>
              {!readOnly ? (
                <button type="button" aria-label={t('tag.remove', { tag })} onClick={() => remove(i)}>
                  <X size={13} aria-hidden="true" />
                </button>
              ) : null}
            </span>
          ))}
          {!readOnly ? (
            <input
              type="text"
              className="bos-tag-input"
              aria-label={label ?? t('tag.label')}
              placeholder={placeholder ?? t('tag.placeholder')}
              value={draft}
              onChange={(e) => {
                const v = e.target.value
                if (v.includes(',')) {
                  const parts = v.split(',')
                  const tail = parts.pop() ?? ''
                  let next = [...value]
                  let lastNote = ''
                  for (const part of parts) {
                    const res = addTag(next, part, maxTags)
                    if (res.added) next = res.tags
                    else if (res.reason === 'duplicate') lastNote = t('tag.duplicate', { tag: part.trim() })
                    else if (res.reason === 'max') lastNote = t('tag.maxReached', { max: String(maxTags ?? 0) })
                  }
                  onChange(next)
                  setDraft(tail)
                  setNote(lastNote)
                } else {
                  setDraft(v)
                  if (note) setNote('')
                }
              }}
              onKeyDown={onKeyDown}
            />
          ) : null}
        </div>
        <p className="bos-tag-note" role={note ? 'alert' : undefined}>{note}</p>
        {!readOnly && remaining.length > 0 ? (
          <div className="bos-tag-suggest" aria-label={t('tag.suggest')}>
            {remaining.slice(0, 8).map((s) => (
              <button key={s} type="button" onClick={() => commit(s)}>+ {s}</button>
            ))}
          </div>
        ) : null}
      </div>
    )}</BosFrame>
  )
}
