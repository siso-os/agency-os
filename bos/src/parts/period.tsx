// origin: kit build. Which days a list or a report counts: one button that says it ("Tháng này"), the usual ones one tap
// away, and two dates typed as people write them (3/12 or 03/12/2026). Values are date keys ("2026-12-03"), both days
// counted, in Vietnam's calendar: exactly what a query takes.
import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { CalendarDays, Check, ChevronDown } from '../icons/index.ts'
import { Button, buttonVariants, formatVnDate, parseVnDate, toDateKey, vnDateKey } from './kit.ts'
import { useOutside, useOver } from './use-over.ts'
import { usePartT } from './words.ts'
import './period.css'

export type PeriodId = 'today' | 'yesterday' | '7' | '30' | 'month' | 'lastMonth' | 'quarter' | 'year'
export interface PeriodDays { from: string; to: string }
export const PERIOD_IDS: readonly PeriodId[] = ['today', 'yesterday', '7', '30', 'month', 'lastMonth', 'quarter', 'year']

/** The first and last day of a named period, on a given day (today in Vietnam when left out). */
export function periodDays(id: PeriodId, today: string = vnDateKey()): PeriodDays {
  const [y = 1970, m = 1, d = 1] = today.split('-').map(Number)
  const day = (year: number, month: number, date: number) => toDateKey(new Date(year, month, date))
  const to = today
  switch (id) {
    case 'today': return { from: to, to }
    case 'yesterday': return { from: day(y, m - 1, d - 1), to: day(y, m - 1, d - 1) }
    case '7': return { from: day(y, m - 1, d - 6), to }
    case '30': return { from: day(y, m - 1, d - 29), to }
    case 'month': return { from: day(y, m - 1, 1), to }
    case 'lastMonth': return { from: day(y, m - 2, 1), to: day(y, m - 1, 0) }
    case 'quarter': return { from: day(y, Math.floor((m - 1) / 3) * 3, 1), to }
    case 'year':
    default: return { from: day(y, 0, 1), to }
  }
}

/** "3/12", "03/12/26" or "3.12.2026" to a date key; the year is this one when left out. */
export function typedDay(text: string, today: string = vnDateKey()): string | null {
  const short = /^\s*(\d{1,2})[/.\-](\d{1,2})\s*$/.exec(text)
  const day = parseVnDate(short ? `${short[1]}/${short[2]}/${today.slice(0, 4)}` : text)
  return day ? toDateKey(day) : null
}

/** Local calendar week (Mon–Sun, exactly 7 calendar days) in the given IANA timezone, half-open [from, endExclusive). */
export function localWeekBounds(instant: Date, timeZone: string): { from: string; to: string; endExclusive: string } {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
  const todayKey = fmt.format(instant)
  const [y = 1970, m = 1, d = 1] = todayKey.split('-').map(Number)
  const utc = new Date(Date.UTC(y, m - 1, d))
  const dow = utc.getUTCDay() // 0 Sun .. 6 Sat
  const deltaToMon = dow === 0 ? -6 : 1 - dow
  const keyAt = (offset: number) => {
    const dt = new Date(Date.UTC(y, m - 1, d + offset))
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`
  }
  return { from: keyAt(deltaToMon), to: keyAt(deltaToMon + 6), endExclusive: keyAt(deltaToMon + 7) }
}

export function Period({ value, onValueChange, ids = PERIOD_IDS, label, className }: {
  value: PeriodDays
  onValueChange: (days: PeriodDays, id: PeriodId | null) => void
  /** Which usual periods are offered. */
  ids?: readonly PeriodId[]
  label?: string
  className?: string
}) {
  const t = usePartT()
  const uid = useId()
  const [open, setOpen] = useState(false)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [wrong, setWrong] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  useOver(open, button, panel, { fit: true, maxHeight: 560 })
  useOutside(open, root, () => setOpen(false))
  const now = ids.find((id) => { const p = periodDays(id); return p.from === value.from && p.to === value.to })
  const says = now ? t(`p.${now}`) : value.from === value.to ? formatVnDate(value.from) : `${formatVnDate(value.from)} – ${formatVnDate(value.to)}`

  const show = () => { setFrom(now ? '' : formatVnDate(value.from)); setTo(now ? '' : formatVnDate(value.to)); setWrong(false); setOpen(true) }
  const close = () => { setOpen(false); button.current?.focus() }
  const take = (id: PeriodId) => { onValueChange(periodDays(id), id); close() }
  const typed = () => {
    const a = typedDay(from), b = typedDay(to || from)
    if (!a || !b || a > b) { setWrong(true); return }
    onValueChange({ from: a, to: b }, null); close()
  }
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); close(); return }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    const all = [...(panel.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]') ?? [])]
    if (!all.length || (e.target as HTMLElement).tagName === 'INPUT') return
    e.preventDefault()
    const at = all.indexOf(document.activeElement as HTMLButtonElement)
    all[(at + (e.key === 'ArrowDown' ? 1 : at < 0 ? 0 : -1) + all.length) % all.length]?.focus()
  }
  return (
    <div ref={root} className={['ds-period', className].filter(Boolean).join(' ')} onKeyDown={key}>
      <button ref={button} type="button" className={buttonVariants({ variant: 'outline' })} aria-haspopup="dialog" aria-expanded={open} aria-label={`${label ?? t('period')}: ${says}`} onClick={() => (open ? setOpen(false) : show())}>
        <CalendarDays aria-hidden="true" />{says}<ChevronDown aria-hidden="true" />
      </button>
      {open ? (
        <div ref={panel} popover="manual" className="ds-over ds-period-over" role="dialog" aria-label={label ?? t('period')}>
          <div role="radiogroup" aria-label={label ?? t('period')}>
            {ids.map((id) => <button key={id} type="button" role="radio" aria-checked={id === now} onClick={() => take(id)}><Check size={15} aria-hidden="true" />{t(`p.${id}`)}</button>)}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); typed() }}>
            <label htmlFor={`${uid}-a`}>{t('from')}<input id={`${uid}-a`} inputMode="numeric" autoComplete="off" placeholder="1/12" value={from} onChange={(e) => { setWrong(false); setFrom(e.target.value) }} /></label>
            <label htmlFor={`${uid}-b`}>{t('to')}<input id={`${uid}-b`} inputMode="numeric" autoComplete="off" placeholder="22/12" value={to} onChange={(e) => { setWrong(false); setTo(e.target.value) }} /></label>
            <Button type="submit" variant="outline" disabled={!from.trim()}>{t('show')}</Button>
            {wrong ? <p role="alert">{t('wrongRange')}</p> : null}
          </form>
        </div>
      ) : null}
    </div>
  )
}
