// origin: siso build; the month is Arc's calendar (uiarc.dev, MIT, ../arc/calendar). The kit's date field, in place of <input type="date">: `value` and what
// `onChange` hears are the same YYYY-MM-DD, so a page changes only the name. In it a person types a day as they say it (./say-date.ts), sees at once what was
// understood, or picks it from a month that starts its weeks where the country does.
import { useImperativeHandle, useRef, useState, type ComponentProps, type FocusEvent, type KeyboardEvent, type ReactNode } from 'react'
import { CalendarDays, CornerDownLeft, X } from 'lucide-react'
import { Calendar } from '../arc/calendar/calendar.tsx'
import { vnDateKey } from '../arc/lib/use-today.ts'
import { useKitT } from '../i18n/kit.ts'
import { Input } from '../input/input.tsx'
import { PickPop } from '../pick/pick-pop.tsx'
import { usePhoneWidth } from '../pick/phone.ts'
import { useTap } from '../pick/tap.ts'
import { getRegion } from '../region/region.ts'
import { dayText, farText } from './day-text.ts'
import { addDaysTo, firstDayIn, monthFirstIn, sayDays, weekStartOf, type SayOptions } from './say-date.ts'
import './date-box.css'

/** What `onChange` hears, in the shape a page reads from a real one. */
export interface BoxEvent { target: { value: string; name: string }; currentTarget: { value: string; name: string } }
export const boxEvent = (value: string, name = ''): BoxEvent => { const target = { value, name }; return { target, currentTarget: target } }

export interface DateBoxProps extends Omit<ComponentProps<'input'>, 'type' | 'value' | 'defaultValue' | 'onChange' | 'min' | 'max' | 'title'> {
  /** YYYY-MM-DD, or '' for none. */
  value?: string
  defaultValue?: string
  onChange?: (event: BoxEvent) => void
  onValueChange?: (day: string) => void
  min?: string
  max?: string
  /** Where a day with no year lies, and which quick days are offered: 'last' for what has been (a birthday, a receipt). */
  lean?: SayOptions['lean']
  /** Its name for a screen reader and the title on a phone, where it has no label of its own. */
  title?: string
  /** False where there must always be a day. */
  clear?: boolean
}
const dateOf = (key: string) => new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10)))
const keyOf = (at: Date) => `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`
const isDay = (one?: string): one is string => /^\d{4}-\d{2}-\d{2}/.test(one ?? '')
/** With no class of its own the field looks like every other field of the kit; with one, that is all its look. */
export const fieldOf = (className?: string) => (className === undefined ? Input : 'input') as typeof Input
export const labelOf = (at: HTMLInputElement | null): string => at?.getAttribute('aria-label') || (at?.labels?.[0]?.textContent ?? '').replace(/\s+/g, ' ').trim()

export function DateBox({ value, defaultValue = '', onChange, onValueChange, min, max, lean, title, clear = true, name, className, ref, placeholder, disabled, readOnly, required, onBlur, onKeyDown, 'aria-invalid': invalid, ...rest }: DateBoxProps) {
  const Box = fieldOf(className), t = useKitT(), phone = usePhoneWidth(), at = useRef<HTMLInputElement>(null), box = useRef<HTMLSpanElement>(null), body = useRef<HTMLDivElement>(null)
  const [own, setOwn] = useState(defaultValue), day = (value ?? own).slice(0, 10), today = vnDateKey(), first = firstDayIn(getRegion().timeZone)
  const [open, setOpen] = useState(false), [typed, setTyped] = useState<string | null>(null), [pick, setPick] = useState(0), [month, setMonth] = useState<Date>(), [called, setCalled] = useState('')
  useImperativeHandle(ref, () => at.current!, [])
  const allowed = (key: string) => (!min || key >= min.slice(0, 10)) && (!max || key <= max.slice(0, 10))
  const read = (said: string) => sayDays(said, { today, weekStart: first, lean, monthFirst: monthFirstIn(getRegion().timeZone) }), all = typed ? read(typed) : [], heard = all.filter(allowed), best = heard[Math.min(pick, heard.length - 1)]

  const tell = (next: string) => { if (next === day) return; if (value === undefined) setOwn(next); onChange?.(boxEvent(next, name)); onValueChange?.(next) }
  const show = () => { if (disabled || readOnly || open) return; setMonth(dateOf(isDay(day) ? day : min && min > today ? min : max && max < today ? max : today)); setCalled(title ?? labelOf(at.current)); setOpen(true) }
  const shut = () => { setOpen(false); setPick(0) }, tap = useTap(() => { at.current?.focus({ preventScroll: true }); show() }, phone && !disabled && !readOnly)
  const settle = (next: string) => { tell(next); setTyped(null); shut() }
  const type = (said: string) => {
    setTyped(said); setPick(0)
    const now = read(said).filter(allowed)
    if (now[0]) setMonth(dateOf(now[0]))
    // A whole date (a paste, a password manager, a test) needs no Enter.
    if (/^\d{4}-\d{2}-\d{2}$/.test(said.trim()) && now[0]) { tell(now[0]); setTyped(null); return }
    if (!open) show()
  }
  const keep = () => { if (typed === null) return; if (!typed.trim()) { if (clear) tell(''); setTyped(null) } else if (best) { tell(best); setTyped(null) } }
  const keys = (event: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(event)
    if (event.defaultPrevented || event.nativeEvent.isComposing) return
    const { key } = event
    if (key === 'Enter' && (open || typed !== null)) { event.preventDefault(); if (typed !== null && typed.trim() && !best) return; keep(); shut() }
    else if (key === 'Escape' && (open || typed !== null)) { event.preventDefault(); event.stopPropagation(); setTyped(null); shut() }
    else if ((key === 'ArrowDown' || key === 'ArrowUp') && heard.length > 1) { event.preventDefault(); const to = Math.max(0, Math.min(heard.length - 1, pick + (key === 'ArrowDown' ? 1 : -1))); setPick(to); setMonth(dateOf(heard[to]!)) }
    else if (key === 'ArrowDown') { event.preventDefault(); if (!open) show(); else body.current?.querySelector<HTMLElement>('[data-date][tabindex="0"]')?.focus() }
  }
  const left = (event: FocusEvent<HTMLInputElement>) => { onBlur?.(event); if (event.relatedTarget instanceof Node && body.current?.contains(event.relatedTarget)) return; keep(); if (!phone) shut() }

  const lost = typed !== null && !!typed.trim() && !best
  const quick = (lean === 'last' ? [['date.today', today], ['date.yesterday', addDaysTo(today, -1)], ['date.weekAgo', addDaysTo(today, -7)]] : [['date.today', today], ['date.tomorrow', addDaysTo(today, 1)], ['date.nextWeek', addDaysTo(weekStartOf(today, 1), 7)]]) as ['date.today', string][]
  const said: ReactNode = typed?.trim() ? (
    <div className="kit-date-heard" role="listbox" aria-label={t('date.heard')} aria-live="polite">
      {heard.map((one, n) => <button key={one} type="button" role="option" tabIndex={-1} aria-selected={one === best} onMouseDown={(event) => event.preventDefault()} onClick={() => settle(one)}><b>{dayText(one, today, true)}</b><small>{farText(one, today)}</small>{one === best && !phone ? <CornerDownLeft size={14} strokeWidth={1.75} aria-hidden="true" /> : null}</button>)}
      {heard.length ? null : <p>{all.length ? t('date.outside') : t('date.unheard')}</p>}
    </div>
  ) : (
    <div className="kit-date-quick">
      {quick.filter(([, one]) => allowed(one)).map(([words, one]) => <button key={words} type="button" aria-pressed={one === day} onMouseDown={(event) => event.preventDefault()} onClick={() => settle(one)}>{t(words)}</button>)}
      {clear && day ? <button type="button" className="kit-date-none" title={t('date.none')} onMouseDown={(event) => event.preventDefault()} onClick={() => settle('')}><X size={13} strokeWidth={2} aria-hidden="true" /><span>{t('date.none')}</span></button> : null}
    </div>
  )
  return (
    <span ref={box} className="kit-date" data-dropped={open || undefined}>
      <Box {...rest} ref={at} type="text" size={13} autoComplete="off" spellCheck={false} className={className} disabled={disabled} required={required} readOnly={readOnly || phone} inputMode={phone ? 'none' : undefined}
        role="combobox" aria-haspopup="dialog" aria-expanded={open} aria-invalid={lost || invalid || undefined} value={typed ?? (isDay(day) ? dayText(day, today) : '')} placeholder={placeholder ?? t('date.type')}
        onChange={(event) => type(event.target.value)} onClick={show} {...tap} onKeyDown={keys} onBlur={left} onFocus={(event) => { rest.onFocus?.(event); if (!phone) event.target.select() }} />
      <CalendarDays className="kit-date-icon" size={15} strokeWidth={1.75} aria-hidden="true" />
      {name ? <input type="hidden" name={name} value={day} disabled={disabled} /> : null}
      <PickPop anchor={box} open={open} onClose={() => { keep(); shut() }} label={called || t('date.placeholder')} className="kit-date-pop" still>
        <div ref={body} className="kit-date-body">
          {phone ? <input className="kit-date-say" type="text" autoComplete="off" value={typed ?? ''} placeholder={t('date.type')} aria-label={called} onChange={(event) => type(event.target.value)} onKeyDown={keys} /> : null}
          {said}
          <Calendar value={best ? dateOf(best) : isDay(day) ? dateOf(day) : undefined} month={month} onMonthChange={setMonth} weekStartsOn={first} minDate={isDay(min) ? dateOf(min) : undefined} maxDate={isDay(max) ? dateOf(max) : undefined} onChange={(one) => { settle(keyOf(one)); if (!phone) at.current?.focus({ preventScroll: true }) }} />
        </div>
      </PickPop>
    </span>
  )
}
