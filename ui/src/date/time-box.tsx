// origin: siso build. The kit's time field, in place of <input type="time">: HH:MM in and out. Type it as you say it ("3pm", "15h30", "9 ruoi") or pick it;
// beside a time it starts from, each row says how long that makes it.
import { useCallback, useId, useImperativeHandle, useMemo, useRef, useState, type ComponentProps, type FocusEvent, type KeyboardEvent } from 'react'
import { Check, Clock } from 'lucide-react'
import { useKitT } from '../i18n/kit.ts'
import { centreRow } from '../pick/centre.ts'
import { PickPop } from '../pick/pick-pop.tsx'
import { usePhoneWidth } from '../pick/phone.ts'
import { useTap } from '../pick/tap.ts'
import { scrollInList } from '../scroll-in-list.ts'
import { boxEvent, DateBox, fieldOf, labelOf, type BoxEvent, type DateBoxProps } from './date-box.tsx'
import { timeText } from './day-text.ts'
import { sayTimes } from './say-date.ts'
import './date-box.css'

const minutes = (at: string) => Number(at.slice(0, 2)) * 60 + Number(at.slice(3, 5))
const clock = (all: number) => `${String(Math.floor(all / 60) % 24).padStart(2, '0')}:${String(all % 60).padStart(2, '0')}`
export interface TimeBoxProps extends Omit<ComponentProps<'input'>, 'type' | 'value' | 'defaultValue' | 'onChange' | 'min' | 'max' | 'step' | 'title'> {
  /** HH:MM, or '' for none. */
  value?: string
  defaultValue?: string
  onChange?: (event: BoxEvent) => void
  onValueChange?: (time: string) => void
  min?: string
  max?: string
  /** Minutes between the rows; what is typed may be any minute. */
  every?: number
  /** The time it starts from: rows begin after it and say how long that is. */
  from?: string
  title?: string
}
export function TimeBox({ value, defaultValue = '', onChange, onValueChange, min, max, every = 15, from, title, name, className, ref, placeholder, disabled, readOnly, onBlur, onKeyDown, 'aria-invalid': invalid, ...rest }: TimeBoxProps) {
  const Box = fieldOf(className), t = useKitT(), id = useId(), phone = usePhoneWidth(), at = useRef<HTMLInputElement>(null), box = useRef<HTMLSpanElement>(null)
  const [own, setOwn] = useState(defaultValue), time = (value ?? own).slice(0, 5), [open, setOpen] = useState(false), [typed, setTyped] = useState<string | null>(null), [now, setNow] = useState(0), [called, setCalled] = useState('')
  useImperativeHandle(ref, () => at.current!, [])
  const twelve = timeText('12:00') !== '12:00' // "12:45 PM" wants more room than "12:45"
  const allowed = (one: string) => (!min || one >= min) && (!max || one <= max)
  const rows = useMemo(() => {
    const heard = typed?.trim() ? sayTimes(typed).filter(allowed) : []
    if (typed?.trim()) return heard.length ? [...heard, ...[1, 2, 3].map((n) => clock(minutes(heard[0]!) + n * every)).filter((one) => !heard.includes(one) && allowed(one))] : []
    const start = from ? minutes(from) + every : 0, all = Array.from({ length: Math.floor((1440 - (start % 1440)) / every) }, (_, n) => clock(start + n * every)).filter(allowed)
    return time && !all.includes(time) && allowed(time) ? [...all, time].sort() : all
  }, [typed, min, max, every, from, time])
  const tell = (next: string) => { if (next === time) return; if (value === undefined) setOwn(next); onChange?.(boxEvent(next, name)); onValueChange?.(next) }
  const show = () => {
    if (disabled || readOnly || open) return
    const near = rows.findIndex((one) => one >= (time || (from ? from : '09:00')))
    setNow(Math.max(0, near)); setCalled(title ?? labelOf(at.current)); setOpen(true)
  }
  const shut = () => setOpen(false), tap = useTap(() => { at.current?.focus({ preventScroll: true }); show() }, phone && !disabled && !readOnly)
  const settle = (next: string) => { tell(next); setTyped(null); shut() }
  const type = (said: string) => { setNow(0); if (/^\d{2}:\d{2}$/.test(said) && allowed(said) && sayTimes(said)[0] === said) { tell(said); setTyped(null); return } setTyped(said); if (!open) show() }
  const keep = () => { if (typed === null) return; if (!typed.trim()) { tell(''); setTyped(null) } else if (rows[now]) { tell(rows[now]!); setTyped(null) } }
  const go = (to: number) => { const next = Math.max(0, Math.min(rows.length - 1, to)); setNow(next); const row = document.getElementById(`${id}-${next}`); scrollInList(row, row?.closest('.kit-pick')) }
  const keys = (event: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(event)
    if (event.defaultPrevented || event.nativeEvent.isComposing) return
    const { key } = event
    if (key === 'ArrowDown' || key === 'ArrowUp') { event.preventDefault(); if (open) go(now + (key === 'ArrowDown' ? 1 : -1)); else show() }
    else if (key === 'PageDown' || key === 'PageUp') { if (open) { event.preventDefault(); go(now + (key === 'PageDown' ? 60 / every : -60 / every)) } }
    else if (key === 'Enter' && open) { event.preventDefault(); if (rows[now]) settle(rows[now]!) }
    else if (key === 'Escape' && (open || typed !== null)) { event.preventDefault(); event.stopPropagation(); setTyped(null); shut() }
  }
  const left = (event: FocusEvent<HTMLInputElement>) => { onBlur?.(event); keep(); if (!phone) shut() }
  // As the list is drawn, not as `open` turns: its pop-up comes a moment later. The time it is now stands in the middle.
  const drawn = useCallback((all: HTMLDivElement | null) => centreRow(all), [])
  const long = (one: string) => { if (!from) return null; const by = minutes(one) - minutes(from), h = Math.floor(by / 60), m = by % 60; return by <= 0 ? null : h ? t(m ? 'time.both' : 'time.hours', { h, m }) : t('time.minutes', { m }) }
  return (
    <span ref={box} className="kit-date" data-time={twelve ? '12' : ''} data-dropped={open || undefined}>
      {/* As wide as a time, or as the words that stand there while there is none ("Add a time"), and a letter of air before the clock. */}
      <Box {...rest} ref={at} type="text" size={Math.max(twelve ? 11 : 7, (placeholder?.length ?? 0) + 1)} autoComplete="off" spellCheck={false} className={className} disabled={disabled} readOnly={readOnly || phone} inputMode={phone ? 'none' : undefined}
        role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? id : undefined} aria-activedescendant={open && rows[now] ? `${id}-${now}` : undefined} aria-invalid={(typed !== null && !!typed.trim() && !rows.length) || invalid || undefined}
        value={typed ?? timeText(time)} placeholder={placeholder ?? '--:--'} onChange={(event) => type(event.target.value)} onClick={show} {...tap} onKeyDown={keys} onBlur={left} onFocus={(event) => { rest.onFocus?.(event); if (!phone) event.target.select() }} />
      <Clock className="kit-date-icon" size={15} strokeWidth={1.75} aria-hidden="true" />
      {name ? <input type="hidden" name={name} value={time} disabled={disabled} /> : null}
      <PickPop anchor={box} open={open} onClose={() => { keep(); shut() }} label={called || t('time.pick')} className="kit-time-pop" still>
        <div className="kit-pick-list">
          {phone ? <input className="kit-date-say" type="text" autoComplete="off" value={typed ?? ''} placeholder={t('time.type', { time: timeText('15:30') })} aria-label={called} onChange={(event) => type(event.target.value)} onKeyDown={keys} /> : null}
          <div ref={drawn} id={id} role="listbox" className="kit-pick-rows" aria-label={called}>
            {rows.map((one, n) => <div key={one} id={`${id}-${n}`} role="option" className="kit-pick-row" aria-selected={one === time} data-now={n === now || undefined} onMouseDown={(event) => event.preventDefault()} onPointerMove={(event) => { if (event.pointerType !== 'touch') setNow(n) }} onClick={() => settle(one)}>
              <span className="kit-pick-text"><span className="kit-pick-name">{timeText(one)}</span></span>{long(one) ? <span className="kit-pick-meta">{long(one)}</span> : null}<Check className="kit-pick-tick" size={16} strokeWidth={2.25} aria-hidden="true" />
            </div>)}
          </div>
          {rows.length ? null : <p className="kit-pick-none" role="status">{t('time.unheard')}</p>}
        </div>
      </PickPop>
    </span>
  )
}

/** A day and a time side by side, in place of <input type="datetime-local">: YYYY-MM-DDTHH:MM in and out. The time waits for its day. */
export function WhenBox({ value: given, defaultValue = '', onChange, onValueChange, className, name, id, title, 'aria-label': label, ...rest }: Omit<DateBoxProps, 'ref'>) {
  const t = useKitT(), [own, setOwn] = useState(defaultValue), value = given ?? own, day = value.slice(0, 10), time = value.slice(11, 16)
  const tell = (next: string) => { if (given === undefined) setOwn(next); onChange?.(boxEvent(next, name)); onValueChange?.(next) }
  return (
    <span className="kit-when">
      <DateBox {...rest} id={id} className={className} title={title} aria-label={label} value={day} onValueChange={(next) => tell(next ? `${next}T${time || '09:00'}` : '')} />
      <TimeBox className={className} aria-label={`${label ?? title ?? ''} ${t('time.pick')}`.trim()} value={time} disabled={rest.disabled || !day} onValueChange={(next) => { if (next) tell(`${day}T${next}`) }} />
      {name ? <input type="hidden" name={name} value={value} /> : null}
    </span>
  )
}
