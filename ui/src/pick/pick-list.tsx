// origin: siso build. The list every chooser of the kit opens: rows with a face, a picture or a colour and a line of help, the chosen one in view and
// ticked, search over eight rows, letters that jump, and "make a new one" at the foot. Keyboard model: WAI-ARIA's combobox with a listbox.
import { useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Check, LoaderCircle, Plus, Search } from 'lucide-react'
import { formatNumber } from '../format/format.ts'
import { useKitT } from '../i18n/kit.ts'
import { scrollInList } from '../scroll-in-list.ts'
import { ahead, found, lit } from './find.ts'
import { quiet, useOpening } from './use-opening.ts'
import './pick.css'

export interface PickOption {
  value: string
  label: string
  /** A line of help under the name: what it means, a phone number, an address. Searched too. */
  hint?: string
  /** What stands before the name: a face, an icon. */
  mark?: ReactNode
  /** The address of a picture, drawn before the name. */
  picture?: string
  /** A colour (any CSS colour, best a token), drawn as a dot before the name. */
  tone?: string
  /** A figure at the right: stock, price, how many. Not searched. */
  meta?: ReactNode
  /** The heading it stands under. Rows of one group stand together. */
  group?: string
  disabled?: boolean
  /** More words that find it: old codes, nicknames. */
  keywords?: readonly string[]
}

/** Over this many rows a search stands above them. */
export const FIND_OVER = 8
/** Drawn at once; the rest follow as the list is scrolled. */
const DRAWN = 80

export function PickMark({ one }: { one: Pick<PickOption, 'mark' | 'picture' | 'tone'> }) {
  if (one.mark) return <span className="kit-pick-mark" aria-hidden="true">{one.mark}</span>
  if (one.picture) return <span className="kit-pick-mark" aria-hidden="true"><img src={one.picture} alt="" loading="lazy" /></span>
  return one.tone ? <span className="kit-pick-tone" aria-hidden="true" style={{ background: one.tone }} /> : null
}

/** One row, drawn the same wherever a list opens. The letters that were typed stand out in the name. */
export function PickRow({ id, one, typed = '', on, now, onNow, onTake }: { id: string; one: PickOption; typed?: string; on: boolean; now: boolean; onNow: () => void; onTake: () => void }) {
  return (
    <div id={id} role="option" className="kit-pick-row" aria-selected={on} aria-disabled={one.disabled || undefined} data-now={now || undefined}
      onPointerMove={(event) => { if (event.pointerType !== 'touch') onNow() }} onMouseDown={(event) => event.preventDefault()} onClick={onTake}>
      <PickMark one={one} />
      <span className="kit-pick-text">
        <span className="kit-pick-name">{lit(one.label, typed).map(([text, lights], n) => (lights ? <b key={n}>{text}</b> : text))}</span>
        {one.hint ? <small>{one.hint}</small> : null}
      </span>
      {one.meta != null ? <span className="kit-pick-meta">{one.meta}</span> : null}
      <Check className="kit-pick-tick" size={16} strokeWidth={2.25} aria-hidden="true" />
    </div>
  )
}

export interface PickListProps {
  /** What is being chosen: read aloud, and the title on a phone. */
  label: string
  options: readonly PickOption[]
  /** The one that is chosen, or all of them. */
  chosen?: string | null | readonly string[]
  onPick: (value: string, option: PickOption) => void
  /** A search above the rows. Left out: when there are more than eight. */
  find?: boolean
  placeholder?: string
  /** Adds what was typed when nothing is called that; with nothing typed it is told ''. */
  onMake?: (words: string) => void
  /** The words of that row while nothing is typed: "New customer". Without them it waits until something is. */
  makeLabel?: string
  loading?: boolean
  empty?: string
  footer?: ReactNode
  /** Escape, or Tab out of it. */
  onLeave?: (why: 'escape' | 'tab') => void
  onQuery?: (typed: string) => void
  /** Letters already typed on what opened it. */
  typed?: string
  /** Leave the focus where it is: the list stands in a page, and nobody opened it. */
  still?: boolean
}

export function PickList({ label, options, chosen, onPick, find, placeholder, onMake, makeLabel, loading, empty, footer, onLeave, onQuery, typed = '', still }: PickListProps) {
  const t = useKitT(), id = useId(), list = useRef<HTMLDivElement>(null), field = useRef<HTMLInputElement>(null)
  const searches = find ?? options.length > FIND_OVER
  const [asked, setAsked] = useState(typed)
  const isChosen = (value: string) => (Array.isArray(chosen) ? chosen.includes(value) : chosen === value)
  const rows = useMemo(() => found(options, asked), [options, asked])
  const words = asked.trim(), makes = !!onMake && (words ? !options.some((one) => found([one], words).length && one.label.trim().toLocaleLowerCase() === words.toLocaleLowerCase()) : !!makeLabel)
  const last = rows.length - 1 + (makes ? 1 : 0), first = Math.max(0, rows.findIndex((one) => isChosen(one.value)))
  const [at, setAt] = useState(first), now = Math.min(at, Math.max(last, 0))
  const [most, setMost] = useState(() => Math.max(DRAWN, first + DRAWN / 2)), drawn = rows.slice(0, most)
  const letters = useRef({ said: '', when: 0 })

  useOpening(list, field, searches, still)

  const go = (next: number) => {
    const to = Math.max(0, Math.min(last, next))
    flushSync(() => { if (to >= most) setMost(to + DRAWN); setAt(to) }) // End may ask for a row that is not drawn yet
    scrollInList(document.getElementById(`${id}-${to}`)) // only as far as it must
  }
  const ask = (next: string) => { setAsked(next); onQuery?.(next); setAt(0); setMost(DRAWN); if (list.current) list.current.scrollTop = 0 }
  const take = (index: number) => {
    const one = rows[index]
    if (one) { if (one.disabled) return; onPick(one.value, one); if (Array.isArray(chosen) && asked) ask('') } // the next name can be typed at once
    else if (makes && index === rows.length) onMake!(words)
  }
  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    const { key } = event, inFoot = !!(event.target as Element).closest?.('.kit-pick-foot'), typing = event.target === field.current
    if (event.nativeEvent.isComposing || event.keyCode === 229) return // it ends the word that is being put together
    const done = () => { event.preventDefault(); event.stopPropagation() }
    if (key === 'Escape') { if (asked && typing) { done(); ask('') } else if (onLeave) { done(); onLeave('escape') } } // nobody to tell: what it stands in hears it
    else if (key === 'Tab') { if (!footer) onLeave?.('tab') }
    else if (inFoot) return
    else if (key === 'ArrowDown') { done(); go(now + 1) }
    else if (key === 'ArrowUp') { done(); go(now - 1) }
    else if (key === 'PageDown') { done(); go(now + 7) }
    else if (key === 'PageUp') { done(); go(now - 7) }
    else if (key === 'Home' && !(typing && asked)) { done(); go(0) }
    else if (key === 'End' && !(typing && asked)) { done(); go(last) }
    else if (key === 'Enter' || (key === ' ' && !typing)) { done(); take(now) }
    else if (!typing && key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      if (searches) { quiet(field.current); return } // the letter lands in the search
      done()
      const past = letters.current, fresh = event.timeStamp - past.when > 700, said = fresh ? key : past.said + key
      letters.current = { said, when: event.timeStamp }
      const to = ahead(rows, said, now)
      if (to >= 0) go(to)
    }
  }
  const active = last >= 0 && !loading ? `${id}-${now}` : undefined
  const row = (one: PickOption, index: number) => <PickRow key={one.value} id={`${id}-${index}`} one={one} typed={asked} on={isChosen(one.value)} now={index === now} onNow={() => { if (at !== index) setAt(index) }} onTake={() => take(index)} />
  // While something is typed the best stands first, so the groups are set aside.
  const parts = words ? [{ name: undefined, from: 0, rows: drawn }] : drawn.reduce<{ name?: string; from: number; rows: PickOption[] }[]>((all, one, index) => { const on = all.at(-1); if (on && on.name === one.group) on.rows.push(one); else all.push({ name: one.group, from: index, rows: [one] }); return all }, [])

  return (
    <div className="kit-pick-list" onKeyDown={keys}>
      {searches ? (
        <label className="kit-pick-find">
          <Search size={16} strokeWidth={1.75} aria-hidden="true" />
          <input ref={field} type="text" role="combobox" autoComplete="off" autoCapitalize="off" spellCheck={false} aria-expanded="true" aria-autocomplete="list" aria-controls={id} aria-activedescendant={active}
            aria-label={label} value={asked} placeholder={placeholder ?? t('pick.find')} onChange={(event) => ask(event.target.value)} />
        </label>
      ) : null}
      <div ref={list} id={id} role="listbox" className="kit-pick-rows" aria-label={label} aria-multiselectable={(Array.isArray(chosen) && chosen.length > 1) || undefined} aria-busy={loading || undefined} tabIndex={searches ? -1 : 0} aria-activedescendant={searches ? undefined : active}
        onScroll={(event) => { const box = event.currentTarget; if (most < rows.length && box.scrollHeight - box.scrollTop - box.clientHeight < 600) setMost(most + DRAWN) }}>
        {loading ? <p className="kit-pick-none" role="status"><LoaderCircle className="kit-pick-turn" size={16} aria-hidden="true" />{t('loading.list')}</p>
          : parts.map((part) => (part.name
            ? <div key={`${part.name}-${part.from}`} role="group" aria-label={part.name}><p className="kit-pick-group" aria-hidden="true">{part.name}</p>{part.rows.map((one, n) => row(one, part.from + n))}</div>
            : part.rows.map((one, n) => row(one, part.from + n))))}
        {makes && !loading ? (
          <div id={`${id}-${rows.length}`} role="option" aria-selected="false" className="kit-pick-row kit-pick-make" data-now={now === rows.length || undefined}
            onPointerMove={(event) => { if (event.pointerType !== 'touch') setAt(rows.length) }} onMouseDown={(event) => event.preventDefault()} onClick={() => take(rows.length)}>
            <span className="kit-pick-mark" aria-hidden="true"><Plus size={16} strokeWidth={2} /></span>
            <span className="kit-pick-text"><span className="kit-pick-name">{words ? <>{t('pick.make')} <b>{words}</b></> : makeLabel}</span></span>
          </div>
        ) : null}
      </div>
      {!rows.length && !loading && !(makes && words) ? <p className="kit-pick-none" role="status">{empty ?? t('pick.none')}</p> : null}
      {rows.length ? <span className="sr-only" role="status">{words ? t('pick.count', { count: formatNumber(rows.length) }) : ''}</span> : null}
      {footer ? <div className="kit-pick-foot">{footer}</div> : null}
    </div>
  )
}
