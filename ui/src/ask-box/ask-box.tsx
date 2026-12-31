// uihub: uselayouts:prompt-box
// Ask the assistant without giving it a column: a small pill that grows into the composer when pressed and folds back
// when it is empty and loses focus. The slot's pick is uselayouts' prompt box (a collapsed pill that grows into the
// composer); the feel is the AI input (21st:aghasisahakyan1__ai-input).
// Rebuilt on the
// --sys roles; never pasted. Enter asks, Shift+Enter breaks the line, Esc folds it; a Vietnamese input method still
// composing a word never sends. Suggestions fill the box, they do not send. Busy shows the answer is on its way.
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { kitT, useKitT } from '../i18n/kit.ts'
import { ArrowUp, LoaderCircle, X } from 'lucide-react'
import { AskSign } from './ask-sign.tsx'
import './ask-box.css'

export interface AskBoxProps {
  /** The question, trimmed. The box clears and stays open for the next one. */
  onAsk: (question: string) => void
  /** The pill's words and the field's name. */
  label?: string
  placeholder?: string
  /** Up to four questions people ask here, to start from. */
  suggestions?: string[]
  /** An answer is on its way: the send button turns and the field waits. */
  busy?: boolean
  /** Why asking is closed (signed out, no permission); the pill says so and does not open. */
  disabledReason?: string
  /** Keep an embedded composer available when focus leaves it. */
  collapsible?: boolean
  defaultOpen?: boolean
  /** What is typed, where the host keeps it (a draft that outlives the box, words that are spoken). */
  draft?: string
  onDraft?: (text: string) => void
  /** With it, "stop" stands exactly where "send" was while an answer is on its way, and the next question can be typed meanwhile. */
  onStop?: () => void
  /** Over the field: what it sees of the page. */
  above?: ReactNode
  /** Beside the send button: the microphone. */
  tools?: ReactNode
  /** In place of the field, while somebody speaks. */
  instead?: ReactNode
  /** Embedded at the foot of a conversation: no spark, no hint, one row until the words need more. */
  compact?: boolean
  /** Put the caret in the field when it opens. */
  autoFocus?: boolean
  className?: string
}

export function AskBox({
  onAsk, label = kitT('ask.label'), placeholder = kitT('ask.placeholder'), suggestions = [], busy = false,
  disabledReason, defaultOpen = false, collapsible = true, draft, onDraft, onStop, above, tools, instead, compact = false, autoFocus = false, className,
}: AskBoxProps) {
  const t = useKitT()
  const [open, setOpen] = useState(defaultOpen)
  const [own, setOwn] = useState(''), text = draft ?? own, setText = (next: string) => { if (draft === undefined) setOwn(next); onDraft?.(next) }
  const field = useRef<HTMLTextAreaElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const pill = useRef<HTMLButtonElement>(null)
  const hintId = useId()

  useEffect(() => { if (open && (!defaultOpen || autoFocus)) field.current?.focus({ preventScroll: true }) }, [open, defaultOpen, autoFocus])
  // The field is as tall as its text (or its placeholder), up to 140 px. Measured again once the web font has loaded and
  // when the width changes, because both rewrap the placeholder. It never drops under its empty height while text is
  // typed: a placeholder on two lines and a first word on one pulled the card up under the finger.
  const emptyHeight = useRef(0)
  useEffect(() => {
    const node = field.current
    if (!node) return
    const fit = () => {
      node.style.height = 'auto'
      const h = Math.min(node.scrollHeight, 140)
      if (!node.value) emptyHeight.current = h
      node.style.height = `${Math.max(h, node.value ? emptyHeight.current : 0)}px`
    }
    fit()
    let live = true
    void document.fonts?.ready.then(() => { if (live) fit() })
    let width = node.clientWidth
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => { if (node.clientWidth !== width) { width = node.clientWidth; fit() } })
    watch?.observe(node)
    return () => { live = false; watch?.disconnect() }
  }, [text, open, !instead])

  const fold = () => { setOpen(false); requestAnimationFrame(() => pill.current?.focus()) }
  const ask = () => {
    const question = text.trim()
    if (!question || busy) return
    onAsk(question)
    setText('')
  }
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (collapsible && event.key === 'Escape' && !text) { event.preventDefault(); fold(); return }
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return
    event.preventDefault()
    ask()
  }

  if (!open) {
    return (
      <div className={['ab', className].filter(Boolean).join(' ')} data-state="closed">
        <button ref={pill} type="button" className="ab-pill" onClick={() => setOpen(true)} disabled={Boolean(disabledReason)} title={disabledReason}>
          <AskSign size={18} />{label}
        </button>
        {disabledReason ? <span className="ab-why">{disabledReason}</span> : null}
      </div>
    )
  }

  // One button in one place: it sends, and while an answer comes it stops it. The two marks cross over inside it, so nothing under the finger moves.
  const stops = busy && !!onStop
  const send = (
    <button type="button" className="ab-send" data-stops={stops || undefined} onClick={stops ? onStop : ask} disabled={stops ? false : !text.trim() || busy} aria-label={stops ? t('ask.stop') : busy ? t('ask.busy') : t('ask.send')}>
      {busy && !stops ? <LoaderCircle size={16} strokeWidth={2} className="ab-turn" aria-hidden="true" /> : <>
        <ArrowUp size={16} strokeWidth={2} aria-hidden="true" /><i aria-hidden="true" /></>}
    </button>
  )

  return (
    <div
      ref={root}
      className={['ab', className].filter(Boolean).join(' ')}
      data-state="open"
      data-compact={compact || undefined}
      onBlur={(event) => { if (collapsible && !text && !busy && !root.current?.contains(event.relatedTarget as Node | null)) setOpen(false) }}
    >
      <div className="ab-card">
        {above}
        <div className="ab-row">
          {compact ? null : <AskSign size={18} className="ab-note" />}
          {/* It keeps its place in the page and the caret while something stands in its place, so Esc and the next word still find it. */}
          {instead}
          <textarea
            data-aside={instead ? '' : undefined}
            ref={field}
            rows={1}
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            aria-label={label}
            aria-describedby={compact ? undefined : hintId}
            readOnly={!!instead || (busy && !onStop)}
            enterKeyHint="send"
          />
          {compact ? <>{tools}{send}</> : null}
          {collapsible ? <button type="button" className="ab-fold" aria-label={t('ask.collapse')} onClick={fold}><X size={16} strokeWidth={1.75} aria-hidden="true" /></button> : null}
        </div>
        {/* Once a question is typed the suggestions step aside, but stay in the page, hidden (data-hidden, inert): a host
            that lays them beside the field (the Desk) keeps their room, so the field does not jump wider at the first
            key. */}
        {suggestions.length ? (
          <div className="ab-suggest" role="group" aria-label={t('ask.suggestions')} data-hidden={text ? '' : undefined} aria-hidden={text ? true : undefined} inert={text ? true : undefined}>
            {suggestions.slice(0, 4).map((suggestion) => (
              <button key={suggestion} type="button" onClick={() => { setText(suggestion); field.current?.focus() }}>{suggestion}</button>
            ))}
          </div>
        ) : null}
        {compact ? null : <div className="ab-foot">
          <span id={hintId} className="ab-hint">{busy ? t('ask.answering') : t('ask.hint')}</span>
          {tools}{send}
        </div>}
      </div>
    </div>
  )
}
