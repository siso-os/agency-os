// origin: kit build (the listbox pattern of the ARIA practices guide; the scoring idea of cmdk's command-score, MIT, github.com/pacocoursey/cmdk)
// Type, see the answers over the page, take one with Enter: a customer, a product, a document. `find` asks the server (or
// ranks a list you hold: `rank`). Made for a hand scanner too: it types a code and Enter faster than any server answers,
// so an Enter that comes early waits for its answer and takes it only when it is the one exact or the only match.
import { useEffect, useId, useImperativeHandle, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react'
import { same, usePickSearch, useRowInView } from './use-pick-search.ts'
import { LoaderCircle, Search, X } from '../icons/index.ts'
import { fold } from './kit.ts'
import { cursorNextFrame } from './start-in.ts'
import { best, lastTaken, rememberTaken } from './rank.ts'
import { useOutside, useOver } from './use-over.ts'
import { usePartT } from './words.ts'
import './search-pick.css'

export interface PickAnswer {
  value: string
  label: string
  /** Under the name: a phone number, a code. */
  hint?: ReactNode
  /** At the right: the price, how many are left. */
  meta?: ReactNode
  /** Before the name: a small photo. Leave it out when there is none, so no empty box is drawn. */
  image?: ReactNode
  /** Answers with the same group sit under one small heading. */
  group?: string
  /** Shown but not pickable; say why in `hint`. */
  disabled?: boolean
  /** Other codes an early Enter may match exactly: a barcode, an old code. */
  codes?: readonly string[]
}

export interface SearchPickProps {
  label: string
  /** The label is only read aloud; the placeholder says it on the screen. */
  hideLabel?: boolean
  placeholder?: string
  find: (query: string, signal: AbortSignal) => Promise<readonly PickAnswer[]> | readonly PickAnswer[]
  onPick: (answer: PickAnswer) => void
  /** What stands under "Không thấy": usually one button that makes a new one. Gets what was typed. */
  none?: (query: string) => ReactNode
  /** Enter when nothing fits, the keyboard's way to that button. */
  onEnterNone?: (query: string) => void
  /** One row under the answers, always there: "Thêm khách mới". */
  foot?: (query: string) => ReactNode
  /** Letters before it asks. 0 asks as soon as the field is entered: the last ones used. */
  minChars?: number
  /** A name for this kind of thing ("khach"): the last ones taken show as soon as the field is entered, for this visit. */
  remember?: string
  /** Milliseconds after the last letter. */
  delay?: number
  /** Keep what was typed after a pick (default: the field empties, ready for the next one). */
  keep?: boolean
  onQueryChange?: (query: string) => void
  autoFocus?: boolean
  /** The field itself, to put the cursor in it from outside. */
  inputRef?: Ref<HTMLInputElement>
  name?: string
  disabled?: boolean
  className?: string
}

/** The best first (./rank.ts), for a list the screen already holds: `find={(q) => rank(q, products)}`. */
export function rank<T extends PickAnswer>(query: string, list: readonly T[], most = 50): T[] {
  return best(query, list, (a) => ({ label: a.label, codes: [a.value, ...(a.codes ?? []), typeof a.hint === 'string' ? a.hint : null] })).slice(0, most)
}

export function SearchPick({
  label, hideLabel, placeholder, find, onPick, none, onEnterNone, foot, minChars = 1, remember, delay = 160, keep, onQueryChange, autoFocus, inputRef, name, disabled, className,
}: SearchPickProps) {
  const t = usePartT()
  const lastWords = t('recent')
  const id = useId()
  const listId = `${id}-list`
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const touched = useRef(false)
  useImperativeHandle<HTMLInputElement | null, HTMLInputElement | null>(inputRef, () => input.current, [])

  // Inside a drawer the dialog takes the focus as it opens, after this field's own autoFocus: ask for it once more.
  useEffect(() => (autoFocus ? cursorNextFrame(() => input.current) : undefined), [autoFocus])

  const pick = (answer: PickAnswer) => {
    if (answer.disabled) return
    early.current = false
    touched.current = false
    setOpen(false)
    if (remember) rememberTaken(remember, answer)
    if (!keep) { setQuery(''); onQueryChange?.(''); setAnswers([]); setState('idle'); settledQuery.current = null }
    onPick(answer)
  }
  const search = usePickSearch({ query, open, find, minChars, delay, remember, lastWords, pick, onEnterNone })
  const { state, setState, answers, setAnswers, active, setActive, early, settledQuery, activeRun, again } = search

  const shown = open && state !== 'idle'
  useOver(shown, box, panel, { minWidth: 280 })
  useOutside(open, root, () => setOpen(false))
  useRowInView(shown ? `${listId}-${active}` : null, '.ds-pick-list', answers)

  const move = (by: 1 | -1) => {
    if (!answers.length) return
    touched.current = true
    let next = active
    for (let i = 0; i < answers.length; i++) { next = (next + by + answers.length) % answers.length; if (!answers[next]?.disabled) break }
    setActive(next)
  }
  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return // a Vietnamese typing tool is still building the word
    const q = query.trim()
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) setOpen(true); else move(e.key === 'ArrowDown' ? 1 : -1)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (q.length < minChars && !shown) return
      const fresh = state === 'ready' && (!q || q.length < minChars || settledQuery.current === q)
      if (!open) {
        early.current = true
        setOpen(true)
        again()
      } else if (!fresh) {
        early.current = true
        const cur = activeRun.current
        if (cur && cur.q === q) {
          if (!cur.inFlight) cur.fireNow?.()
        } else {
          again()
        }
      } else if (answers[active]) {
        const can = answers.filter((a) => !a.disabled)
        const exact = q ? can.filter((a) => same(a, fold(q))) : []
        if (touched.current || exact.length === 1 || can.length === 1) {
          pick(touched.current ? answers[active] : (exact[0] ?? can[0]!))
        }
      } else if (!answers.length) {
        onEnterNone?.(q)
      }
    } else if (e.key === 'Escape' && (shown || query)) {
      e.preventDefault(); e.stopPropagation()
      early.current = false
      touched.current = false
      if (shown) setOpen(false); else type('')
    }
  }
  const type = (next: string) => {
    early.current = false
    touched.current = false
    settledQuery.current = null
    setQuery(next)
    setOpen(true)
    if (next.trim().length >= minChars) setState('asking')
    onQueryChange?.(next)
  }

  const q = query.trim()
  let group: string | undefined
  return (
    <div ref={root} className={['ds-pick', className].filter(Boolean).join(' ')} data-state={state}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'ds-label'}>{label}</label>
      <div ref={box} className="ds-pick-box">
        {state === 'asking' && open ? <LoaderCircle className="ds-turn" size={16} aria-hidden="true" /> : <Search size={16} aria-hidden="true" />}
        <input ref={input} id={id} name={name} type="text" inputMode="search" enterKeyHint="search" value={query} placeholder={placeholder} disabled={disabled} autoFocus={autoFocus}
          autoComplete="off" autoCorrect="off" spellCheck={false} role="combobox" aria-expanded={shown} aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={shown && answers[active] ? `${listId}-${active}` : undefined}
          onFocus={() => { if (minChars === 0 || q || remember) setOpen(true) }} onClick={() => setOpen(true)} onChange={(e) => type(e.target.value)} onKeyDown={key} />
        {query ? <button type="button" className="ds-pick-x" aria-label={t('clear')} onMouseDown={(e) => e.preventDefault()} onClick={() => { type(''); input.current?.focus() }}><X size={14} aria-hidden="true" /></button> : null}
      </div>
      {shown ? (
        <div ref={panel} popover="manual" className="ds-over ds-pick-over" onMouseDown={(e) => { if (!(e.target as HTMLElement).closest('button, a, input')) e.preventDefault() }}>
          {state === 'failed' ? <p className="ds-pick-say" role="alert" data-tone="crit">{t('searchFailed')}</p>
            : state === 'asking' && !answers.length ? <p className="ds-pick-say" aria-hidden="true">{t('searching')}</p>
              : state === 'ready' && !answers.length ? <div className="ds-pick-say"><span>{t('nothing', { q })}</span>{none?.(q)}</div> : null}
          <ul id={listId} role="listbox" aria-label={label} aria-busy={state === 'asking'} className="ds-pick-list" hidden={!answers.length}>
            {answers.map((a, i) => {
              const head = a.group && a.group !== group ? a.group : null
              group = a.group
              return [
                head ? <li key={`g-${head}`} role="presentation" className="ds-pick-group">{head}</li> : null,
                <li key={a.value} id={`${listId}-${i}`} role="option" aria-selected={i === active} aria-disabled={a.disabled || undefined} data-value={a.value}
                  onMouseMove={() => { if (i !== active && !a.disabled) { touched.current = true; setActive(i) } }} onClick={() => pick(a)}>
                  {a.image}
                  <span className="ds-pick-main"><span title={a.label}>{a.label}</span>{a.hint ? <small>{a.hint}</small> : null}</span>
                  {a.meta === undefined ? null : <span className="ds-pick-meta">{a.meta}</span>}
                </li>,
              ]
            })}
          </ul>
          {foot ? <div className="ds-pick-foot">{foot(q)}</div> : null}
        </div>
      ) : null}
      <span className="sr-only" role="status">{shown ? state === 'asking' ? t('searching') : state === 'ready' ? answers.length ? t('answers', { n: answers.length }) : t('nothing', { q }) : '' : ''}</span>
    </div>
  )
}
