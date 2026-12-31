// uihub: arc:combobox (Arc's combobox look and keyboard model, ./arc/combobox; rebuilt for long lists)
// A searchable select for long lists: SKUs, customers, suppliers (thousands of rows). What Arc's combobox lacked here:
// search without accent marks ("ao khoac" finds "Áo khoác"), every word must match, a second line and a right-hand
// figure per option (code, stock, price), only the first `maxResults` drawn with the rest counted, Enter takes the top
// match, a loading state. What opens is the kit's one list (../pick): in the browser's top layer, so a table cell or a drawer
// never clips it, and a sheet with its own search on a phone.
// For a short fixed list (under ~12 options) use the plain Arc Combobox or SegmentedControl instead.
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { PickList, PickRow, type PickOption } from '../pick/pick-list.tsx'
import { PickPop } from '../pick/pick-pop.tsx'
import { usePhoneWidth } from '../pick/phone.ts'
import { useTap } from '../pick/tap.ts'
import { ChevronDown, LoaderCircle, Search, X } from 'lucide-react'
import styles from '../arc/combobox/combobox.module.css'
import { formatNumber, matches } from '../format/format.ts'
import './search-select.css'
import { kitT, useKitT } from '../i18n/kit.ts'
import { scrollInList } from '../scroll-in-list.ts'

/** A row: a name, a second line (searched too), a figure at the right (not searched), and what stands before it: a face, a picture, a colour. */
export interface SearchSelectOption extends Omit<PickOption, 'group' | 'keywords'> {
  /** Extra words to match: old codes, barcodes, nicknames. */
  keywords?: string[]
}

export interface SearchSelectProps {
  label: string
  /** Keep the label for screen readers only (a POS line). */
  hideLabel?: boolean
  options: SearchSelectOption[]
  value?: string | null
  onValueChange?: (value: string | null, option: SearchSelectOption | null) => void
  placeholder?: string
  description?: string
  error?: string
  disabled?: boolean
  loading?: boolean
  /** Options drawn at once; the rest are counted. Default 50. */
  maxResults?: number
  emptyMessage?: string
  /** A line at the foot of the list, such as a button that adds what is not in it. As a function it is given what was typed. Tab goes to it, and a
   *  press of a button or link in it shuts the list. */
  footer?: ReactNode | ((query: string) => ReactNode)
  /** Told of each change of what is typed: a letter, and the emptying when one is picked, on Escape and on a press elsewhere. */
  onQueryChange?: (query: string) => void
  id?: string
  className?: string
}

export function SearchSelect({
  label, hideLabel, options, value, onValueChange, onQueryChange, placeholder = kitT('select.placeholder'), description, error, disabled, loading,
  maxResults = 50, emptyMessage = kitT('select.empty'), footer, id, className,
}: SearchSelectProps) {
  const t = useKitT()
  const generated = useId()
  const controlId = id ?? generated
  const listboxId = `${controlId}-listbox`
  const hintId = description ? `${controlId}-hint` : undefined
  const errorId = error ? `${controlId}-error` : undefined
  const controlRef = useRef<HTMLDivElement>(null)
  const footRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const type = useCallback((next: string) => { setQuery(next); onQueryChange?.(next) }, [onQueryChange])
  const [active, setActive] = useState(0)
  const phone = usePhoneWidth(), close = useCallback(() => { setOpen(false); type('') }, [type])
  const selected = options.find((option) => option.value === value) ?? null

  // While it fades out it stays as it was. Emptied at once, all the rows would flash by under the pointer.
  const drawn = useRef('')
  if (open) drawn.current = query
  const asked = drawn.current
  const found = useMemo(() => options.filter((option) => matches(asked, option.label, option.hint, ...(option.keywords ?? []))), [options, asked, t])
  // The one that is chosen is drawn too, however far down it stands.
  const chosenAt = found.findIndex((option) => option.value === value), shown = found.slice(0, asked ? maxResults : Math.max(maxResults, chosenAt + 10))
  const more = found.length - shown.length

  useEffect(() => {
    if (!open) return
    scrollInList(document.getElementById(`${controlId}-opt-${active}`)) // its list only, not the page
  }, [active, open, controlId])

  const choose = (option: SearchSelectOption | null) => {
    if (option?.disabled) return
    onValueChange?.(option?.value ?? null, option)
    close()
    if (!phone) inputRef.current?.focus()
  }
  const openList = () => { if (!disabled && !open) { setOpen(true); setActive(Math.max(options.findIndex((option) => option.value === value), 0)) } }
  const tap = useTap(() => { inputRef.current?.focus({ preventScroll: true }); openList() }, phone && !disabled)

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) return openList()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive((index) => Math.min(Math.max(index + step, 0), Math.max(shown.length - 1, 0)))
    } else if (event.key === 'Enter' && open) {
      if (event.nativeEvent.isComposing || event.keyCode === 229) return // it ends the word that is being put together
      event.preventDefault()
      const option = shown[active] ?? shown[0]
      if (option) choose(option)
    } else if (event.key === 'Escape' && open) {
      event.preventDefault()
      close()
    } else if (event.key === 'Tab' && open) {
      // The list stands at the end of the page, so the next stop by itself would be somewhere else.
      const first = event.shiftKey ? null : footRef.current?.querySelector<HTMLElement>('button:not(:disabled), a[href], input')
      if (first) { event.preventDefault(); first.focus() } else close()
    } else if (!open && (event.key.length === 1 || /^(Backspace|Delete|Process)$/.test(event.key))) {
      // The name that stands there was picked, not typed: the next letter begins a new search and is not added to it.
      event.currentTarget.select()
    }
  }
  const leaveFoot = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape' && event.key !== 'Tab') return
    event.preventDefault(); event.stopPropagation()
    // The field opens the list when it is gone into, so it is shut after.
    inputRef.current?.focus()
    if (event.key === 'Escape') close()
  }

  const activeOption = open ? shown[active] : undefined
  const foot = footer ? <div ref={footRef} className="kit-ss-foot" onKeyDown={leaveFoot} onClick={(event) => { if ((event.target as Element).closest('button, a')) close() }}>{typeof footer === 'function' ? footer(asked.trim()) : footer}</div> : null
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined

  return (
    <div className={[styles.field, 'kit-ss', className].filter(Boolean).join(' ')} data-invalid={error ? '' : undefined}>
      <label htmlFor={controlId} className={hideLabel ? 'sr-only' : undefined}>{label}</label>
      <div ref={controlRef} className={[styles.control, open ? styles.open : '', disabled ? styles.disabled : ''].filter(Boolean).join(' ')}>
        {loading ? <LoaderCircle className={`${styles.searchIcon} kit-ss-spin`} size={16} aria-hidden="true" /> : <Search className={styles.searchIcon} size={16} strokeWidth={1.75} aria-hidden="true" />}
        <input
          ref={inputRef}
          id={controlId}
          className="kit-ss-input"
          type="text"
          role="combobox"
          autoComplete="off"
          spellCheck={false} // a name that was picked is no spelling mistake
          value={open && !phone ? query : selected?.label ?? ''}
          placeholder={selected?.label ?? (loading ? t('loading.list') : placeholder)}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          aria-expanded={open}
          aria-controls={open ? listboxId : undefined}
          aria-autocomplete="list"
          aria-busy={loading || undefined}
          aria-activedescendant={activeOption ? `${controlId}-opt-${active}` : undefined}
          readOnly={phone} // the sheet has a search of its own; the keyboard waits until that is pressed
          onFocus={phone ? undefined : openList}
          onClick={openList}
          {...tap}
          onChange={(event) => { type(event.target.value); setOpen(true); setActive(0) }}
          onKeyDown={onKeyDown}
        />
        {selected && !disabled ? (
          <button type="button" className={`${styles.clear} kit-ss-clear`} aria-label={t('select.clear', { label: String(label) })} onMouseDown={(event) => event.preventDefault()} onClick={() => choose(null)}>
            <X size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        ) : null}
        <ChevronDown className={styles.chevron} size={16} strokeWidth={1.75} aria-hidden="true" />
      </div>
      {error ? <span id={errorId} className="kit-ss-error">{error}</span> : description ? <span id={hintId} className={styles.hint}>{description}</span> : null}
      {phone ? (
        <PickPop anchor={controlRef} open={open} onClose={close} label={label} back={inputRef}>
          <PickList label={label} options={options} chosen={value} find loading={loading} empty={emptyMessage} footer={foot} onQuery={type} onLeave={close} onPick={(next) => choose(options.find((option) => option.value === next) ?? null)} />
        </PickPop>
      ) : (
        <PickPop anchor={controlRef} open={open} onClose={close} label={label} still>
          <div className="kit-pick-list">
            <div id={listboxId} className="kit-pick-rows" role="listbox" aria-label={label}>
              {loading ? <p className="kit-pick-none" role="status">{t('loading.list')}</p>
                : shown.length ? shown.map((option, index) => <PickRow key={option.value} id={`${controlId}-opt-${index}`} one={option} typed={asked} on={option.value === value} now={index === active} onNow={() => setActive(index)} onTake={() => choose(option)} />)
                  : <p className="kit-pick-none" role="status">{emptyMessage}</p>}
            </div>
            {more > 0 ? <div className="kit-ss-more" role="status">{t('select.more', { count: formatNumber(more) })}</div> : null}
            {foot}
          </div>
        </PickPop>
      )}
    </div>
  )
}
