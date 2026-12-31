// origin: siso build. The kit's drop-down. The browser's own <select> stays in the page: the label, the form, the keyboard's letters, a screen reader and
// a test all meet the real thing, and `onChange` is the real event. Only what drops down is ours (../pick): the chosen row in view and ticked, search
// over eight rows, faces and lines of help, a sheet on a phone. So `<select` becomes `<Select` and nothing else on the page has to change.
import { useCallback, useImperativeHandle, useRef, useState, type ComponentProps, type KeyboardEvent, type MouseEvent } from 'react'
import { PickList, PickMark, type PickOption } from '../pick/pick-list.tsx'
import { PickPop } from '../pick/pick-pop.tsx'
import { useTap } from '../pick/tap.ts'
import './select.css'

export type SelectOption = PickOption
export interface SelectProps extends Omit<ComponentProps<'select'>, 'multiple' | 'size'> {
  /** Rows with more to them than a name. Without it the <option>s written inside are the rows; with both, those are only what the field says. */
  options?: readonly SelectOption[]
  /** Told of the choice by its value; `onChange` hears the browser's event as ever. */
  onValueChange?: (value: string) => void
  /** Its title on a phone and for a screen reader. Left out, the words of its label. */
  title?: string
  /** A search above the rows. Left out: when there are more than eight. */
  find?: boolean
  /** A row at the foot that makes what is not there; it is told what was typed. */
  onMake?: (words: string) => void
  makeLabel?: string
}

const said = (node: Element | null): string => {
  const copy = node?.cloneNode(true) as Element | undefined
  copy?.querySelectorAll('select, input, textarea, button, small, svg').forEach((one) => one.remove())
  return (copy?.textContent ?? '').replace(/\s+/g, ' ').trim()
}
/** What the field is called on the page: what it opens is called the same. */
const nameOf = (at: HTMLSelectElement): string => at.getAttribute('aria-label') || (at.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean).map((id) => said(document.getElementById(id))).join(' ') || said(at.labels?.[0] ?? null)
/** The rows as the page has them now. An <option> may carry `data-hint`, `data-tone` and `data-picture`. */
const rowsOf = (at: HTMLSelectElement): PickOption[] => [...at.options].filter((one) => !one.hidden).map((one) => {
  const over = one.parentElement instanceof HTMLOptGroupElement ? one.parentElement : null
  return { value: one.value, label: one.label || one.text || ' ', disabled: one.disabled || !!over?.disabled, group: over?.label, hint: one.dataset.hint, tone: one.dataset.tone, picture: one.dataset.picture }
})
/** The choice made as a person makes it: React and the page hear `input` and `change`. */
export function choose(at: HTMLSelectElement, value: string): void {
  if (at.value === value) return
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')!.set!.call(at, value)
  at.dispatchEvent(new Event('input', { bubbles: true })); at.dispatchEvent(new Event('change', { bubbles: true }))
}

export function Select({ options, onValueChange, title, find, onMake, makeLabel, className, children, ref, onChange, onKeyDown, onMouseDown, onTouchStart, onTouchEnd, style, ...rest }: SelectProps) {
  const at = useRef<HTMLSelectElement>(null), pressed = useRef(0)
  const [open, setOpen] = useState(false), [rows, setRows] = useState<readonly PickOption[]>([]), [name, setName] = useState('')
  useImperativeHandle(ref, () => at.current!, [])
  const show = () => {
    const box = at.current
    if (!box || box.disabled) return
    setRows(options ?? rowsOf(box)); setName(title ?? nameOf(box)); setOpen(true)
  }
  const shut = useCallback(() => setOpen(false), [])
  const pick = (value: string) => { if (at.current) choose(at.current, value); shut() }

  // The browser opens its own list on the press of a mouse and at the end of a tap: both are taken, and ours opens.
  const press = (event: MouseEvent<HTMLSelectElement>) => {
    onMouseDown?.(event)
    if (event.defaultPrevented || event.button !== 0) return
    event.preventDefault()
    if (open) return shut()
    at.current?.focus({ preventScroll: true }); pressed.current = event.timeStamp
    show()
    // Pressed, drawn along and let go on a row, as a menu of the system does it.
    document.addEventListener('mouseup', (up) => { const row = up.target instanceof Element ? up.target.closest<HTMLElement>('.kit-pick-row') : null; if (row && up.timeStamp - pressed.current > 280) row.click() }, { once: true })
  }
  const tap = useTap(show)
  const keys = (event: KeyboardEvent<HTMLSelectElement>) => {
    onKeyDown?.(event)
    if (event.defaultPrevented || event.ctrlKey || event.metaKey) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === ' ' || event.key === 'Enter') { event.preventDefault(); show() }
  }
  const mark = options?.find((one) => one.value === String(rest.value ?? rest.defaultValue ?? '')), marked = !!mark && !!(mark.mark || mark.picture || mark.tone)
  const field = (
    <select {...rest} ref={at} className={['kit-select', className].filter(Boolean).join(' ')} style={style} data-dropped={open || undefined} data-marked={marked || undefined} data-plain={className === undefined || undefined} aria-haspopup="listbox" aria-expanded={open}
      onChange={(event) => { onChange?.(event); onValueChange?.(event.target.value) }} onMouseDown={press} onTouchStart={(event) => { onTouchStart?.(event); tap.onTouchStart(event) }} onTouchEnd={(event) => { onTouchEnd?.(event); tap.onTouchEnd(event) }} onKeyDown={keys}>
      {children ?? options?.map((one) => <option key={one.value} value={one.value} disabled={one.disabled}>{one.label}</option>)}
    </select>
  )
  return (
    <>
      {marked ? <span className="kit-select-at">{field}<PickMark one={mark!} /></span> : field}
      <PickPop anchor={at} open={open} onClose={shut} label={name}>
        <PickList label={name} options={rows} chosen={at.current?.value} onPick={pick} find={find} onMake={onMake ? (words) => { shut(); onMake(words) } : undefined} makeLabel={makeLabel} onLeave={(why) => { if (why === 'tab') at.current?.focus({ preventScroll: true }); shut() }} />
      </PickPop>
    </>
  )
}
