// origin: kit build. Change one value where it is read: tap it, type, Enter. No drawer, no "Sửa" button, no "Lưu".
// Enter or leaving the field saves, Escape puts the old value back. The new value shows at once; if the server refuses, the field stays
// open with what was typed and says why. The value never moves: the field is exactly as tall and starts at the same place.
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useNextFrame } from '../hooks/time.ts'
import { useSwapFocus } from './use-swap-focus.ts'
import { LoaderCircle, Pencil } from '../icons/index.ts'
import { formatDong, formatNumber, parseDong } from './kit.ts'
import { usePartT } from './words.ts'
import './inline-edit.css'

type Shared = {
  /** What it is, for a screen reader and the message: "Số điện thoại". */
  label: string
  /** How it reads when it is not the plain value. */
  display?: ReactNode
  placeholder?: string
  disabled?: boolean
  /** At the right of its cell, as numbers are. */
  end?: boolean
  className?: string
}
type OfText = Shared & { kind?: 'text'; value: string | null; onSave: (next: string) => Promise<string | void> | string | void; check?: (next: string) => string | null | undefined }
type OfNumber = Shared & { kind: 'number' | 'money'; value: number | null; onSave: (next: number | null) => Promise<string | void> | string | void; check?: (next: number | null) => string | null | undefined }
/** `onSave` returns (or rejects with) words when the value was refused. */
export type InlineEditProps = OfText | OfNumber

const written = (kind: InlineEditProps['kind'], value: string | number | null) =>
  value === null || value === '' ? '' : kind === 'money' ? formatDong(Number(value)) : kind === 'number' ? formatNumber(Number(value)) : String(value)

const INVISIBLE_RE = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g

/** Strip zero-width and direction-override marks from plain text names. */
export function stripInvisible(text: string): string {
  return text.replace(INVISIBLE_RE, '')
}

/** Normalize URL scheme to lowercase and reject invisible BiDi/zero-width marks with a plain error key. */
export function normalizeSaveUrl(raw: string): { ok: true; url: string } | { ok: false; error: 'invisible' | 'invalid' } {
  const trimmed = raw.trim()
  if (!trimmed) return { ok: false, error: 'invalid' }
  if (INVISIBLE_RE.test(trimmed)) { INVISIBLE_RE.lastIndex = 0; return { ok: false, error: 'invisible' } }
  const normalized = trimmed.replace(/^([A-Za-z][A-Za-z\d+\-.]*):/, (_, scheme: string) => `${scheme.toLowerCase()}:`)
  try {
    const parsed = new URL(normalized)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:' && parsed.protocol !== 'mailto:' && parsed.protocol !== 'tel:') {
      return { ok: false, error: 'invalid' }
    }
    return { ok: true, url: normalized }
  } catch {
    return { ok: false, error: 'invalid' }
  }
}

/** Format an integer with locale grouping while preserving the caret after the same number of digits. */
export function formatWithCaret(raw: string, caret: number): { text: string; caret: number } {
  const digitsBefore = raw.slice(0, Math.max(0, caret)).replace(/\D+/g, '').length
  const digits = raw.replace(/\D+/g, '')
  if (!digits) return { text: raw.trim() === '' ? '' : raw, caret: Math.min(caret, raw.length) }
  const parsed = Number(digits)
  if (!Number.isSafeInteger(parsed)) return { text: raw, caret }
  const text = formatNumber(parsed)
  if (digitsBefore === 0) return { text, caret: 0 }
  let seen = 0
  for (let i = 0; i < text.length; i++) {
    if (/\d/.test(text[i]!)) {
      seen++
      if (seen === digitsBefore) return { text, caret: i + 1 }
    }
  }
  return { text, caret: text.length }
}

export function InlineEdit(props: InlineEditProps) {
  const { label, display, placeholder, disabled, end, className, kind = 'text', value } = props
  const t = usePartT()
  const id = useId()
  const [typed, setTyped] = useState<string | null>(null) // null: reading
  const [ahead, setAhead] = useState<{ is: string | number | null; over: string | number | null } | null>(null) // saved, not yet back from the parent
  const [busy, setBusy] = useState(false)
  const [wrong, setWrong] = useState<string | null>(null)
  const view = useRef<HTMLButtonElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const back = useRef(false), soon = useNextFrame()
  const now = ahead && Object.is(ahead.over, value) ? ahead.is : value

  useSwapFocus(typed !== null, field, view, back)

  const open = () => { setWrong(null); setTyped(kind === 'text' ? String(now ?? '') : now === null ? '' : formatNumber(Number(now))) }
  const leave = (focus: boolean) => { back.current = focus; setWrong(null); setTyped(null) }
  const save = async (focus: boolean) => {
    if (typed === null || busy) return
    const next = kind === 'text' ? typed.trim() : typed.trim() === '' ? null : parseDong(typed)
    if (kind !== 'text' && typed.trim() !== '' && next === null) { setWrong(t('badNumber')); return }
    if (Object.is(next, now ?? (kind === 'text' ? '' : null))) { leave(focus); return }
    const no = (props.check as ((v: unknown) => string | null | undefined) | undefined)?.(next)
    if (no) { setWrong(no); return }
    setBusy(true)
    let refused: string | void
    try { refused = await (props.onSave as (v: unknown) => Promise<string | void> | string | void)(next) } catch (e) { refused = (e instanceof Error && e.message) || t('saveFailed') }
    setBusy(false)
    if (refused) { setWrong(refused); field.current?.focus(); return }
    setAhead({ is: next, over: value })
    leave(focus)
  }
  const key = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Enter') { e.preventDefault(); void save(true) }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); leave(true) }
  }

  const words = written(kind, now)
  return (
    <span className={['ds-edit', className].filter(Boolean).join(' ')} data-end={end || undefined} data-open={typed !== null || undefined}>
      {typed === null
        ? <button ref={view} type="button" className="ds-edit-view" disabled={disabled} title={t('edit', { name: label })} aria-label={`${label}: ${words || t('empty')}`} onClick={(e) => { e.stopPropagation(); open() }}>
          <span data-empty={!words || undefined}>{(words && display) || words || placeholder || t('empty')}</span><Pencil size={13} aria-hidden="true" />
        </button>
        : <>
          <input ref={field} className="ds-edit-field" value={typed} aria-label={label} aria-invalid={wrong ? true : undefined} aria-describedby={wrong ? `${id}-no` : undefined} aria-busy={busy || undefined}
            inputMode={kind === 'text' ? undefined : 'numeric'} enterKeyHint="done" autoComplete="off" readOnly={busy} onClick={(e) => e.stopPropagation()}
            onChange={(e) => {
              const { value: v, selectionStart: at } = e.target
              setWrong(null)
              if (kind !== 'text' && /^[\d.,\s]*$/.test(v)) {
                const next = formatWithCaret(v, at ?? v.length)
                setTyped(next.text)
                soon(() => field.current?.setSelectionRange(next.caret, next.caret))
                return
              }
              setTyped(v)
            }} onKeyDown={key} onBlur={() => void save(false)} />
          {busy ? <LoaderCircle className="ds-turn" size={14} aria-label={t('saving')} /> : null}
          {wrong ? <span id={`${id}-no`} className="ds-edit-no" role="alert">{wrong}</span> : null}
        </>}
    </span>
  )
}
