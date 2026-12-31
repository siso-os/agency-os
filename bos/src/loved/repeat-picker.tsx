// uihub: siso:bos-repeat-picker
// How often something comes round. Shut, it is one pill that says so in words; pressed, it opens in place into day, week
// or month, the days themselves as seven round keys, and the next times it will fall.
import { useId, useState } from 'react'
import { ChevronDown, Minus, Plus, Repeat as RepeatIcon } from 'lucide-react'
import { DateField, SegmentedControl, getLocale, intlLocale } from '@siso-blocks/ui'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT, type BosKey } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { nextRepeats, weekdayOf, type Repeat } from './repeat-engine.ts'
import './loved.css'

export interface RepeatPickerProps extends BosCommon {
  value: Repeat
  onChange?: (next: Repeat) => void
  /** The first day, YYYY-MM-DD: what "every week" is counted from. */
  start: string
  label?: string
  defaultOpen?: boolean
}

// 2026-01-05 was a Monday: a week to read the days' names from.
const named = (weekday: number, width: 'short' | 'long' | 'narrow') => new Intl.DateTimeFormat(intlLocale(getLocale()), { weekday: width, timeZone: 'UTC' }).format(Date.UTC(2026, 0, 4 + weekday))
const dated = (day: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(intlLocale(getLocale()), { ...options, timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`))

/** The rule as a person would say it. */
export function useRepeatText() {
  const t = useBosT()
  return (value: Repeat, start: string): string => {
    const step = Math.max(1, value.step ?? 1)
    if (value.every === 'never') return t('repeat.never')
    const rate = t(`repeat.${value.every}${step === 1 ? '1' : 'N'}` as BosKey, { count: step })
    const days = value.every === 'week' ? [...(value.days?.length ? value.days : [weekdayOf(start)])].sort((a, b) => a - b) : []
    const on = value.every === 'week' ? days.length === 7 ? t('repeat.everyDay') : days.join() === '1,2,3,4,5' ? t('repeat.workdays') : days.map((d) => named(d, 'short')).join(', ')
      : value.every === 'month' ? t('repeat.onDate', { date: value.date ?? Number(start.slice(8)) }) : ''
    return [rate, on, value.until ? t('repeat.until', { date: dated(value.until, { day: 'numeric', month: 'short', year: 'numeric' }) }) : ''].filter(Boolean).join(', ')
  }
}

const asDate = (day: string) => { const [y, m, d] = day.split('-').map(Number); return new Date(y!, m! - 1, d) }
const asDay = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const Until = ({ value, start, label, ever, onChange }: { value: string | null; start: string; label: string; ever: string; onChange: (until: string | null) => void }) => <DateField label={label} placeholder={ever} value={value ? asDate(value) : undefined} minDate={asDate(start)} onChange={(next) => onChange(next ? asDay(next) : null)} />

export function RepeatPicker({ value, onChange, start, label, defaultOpen = false, status, why, onRetry, readOnly, className }: RepeatPickerProps) {
  const t = useBosT(), id = useId(), text = useRepeatText()
  const [open, setOpen] = useState(defaultOpen), step = Math.max(1, value.step ?? 1), can = !readOnly && Boolean(onChange)
  const days = value.days?.length ? value.days : [weekdayOf(start)], next = nextRepeats(value, start, start, 5)
  const set = (part: Partial<Repeat>) => onChange?.({ ...value, ...part })
  const toggle = (day: number) => { const left = days.includes(day) ? days.filter((d) => d !== day) : [...days, day]; if (left.length) set({ days: left.sort((a, b) => a - b) }) }
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('repeat.label')} height={48}>{() => (
      <div className={['bos bos-rep', className].filter(Boolean).join(' ')} data-open={(open && can) || undefined}>
        <button type="button" className="bos-rep-pill" aria-expanded={open && can} aria-controls={`${id}-body`} disabled={!can} onClick={() => setOpen(!open)}>
          <RepeatIcon aria-hidden="true" /><span className="bos-rep-name">{label ?? t('repeat.label')}</span><Trunc className="bos-rep-now">{text(value, start)}</Trunc>{can ? <ChevronDown className="bos-me-turn" data-open={open || undefined} aria-hidden="true" /> : null}
        </button>
        {open && can ? (
          <div className="bos-rep-body" id={`${id}-body`}>
            <SegmentedControl label={label ?? t('repeat.label')} value={value.every} onValueChange={(every) => set({ every: every as Repeat['every'] })} options={(['never', 'day', 'week', 'month'] as const).map((one) => ({ value: one, label: t(`repeat.pick.${one}` as BosKey) }))} />
            {value.every === 'never' ? null : <>
              {value.every === 'week' ? <div className="bos-rep-days" role="group" aria-label={t('repeat.which')}>{[1, 2, 3, 4, 5, 6, 7].map((day) => (
                <button key={day} type="button" data-day={day} aria-pressed={days.includes(day)} aria-label={named(day, 'long')} onClick={() => toggle(day)}>{named(day, 'short')}</button>
              ))}</div> : null}
              {value.every === 'month' ? <div className="bos-rep-dates" role="group" aria-label={t('repeat.which')}>{Array.from({ length: 31 }, (_, i) => i + 1).map((date) => (
                <button key={date} type="button" data-date={date} aria-pressed={(value.date ?? Number(start.slice(8))) === date} onClick={() => set({ date })}>{date}</button>
              ))}</div> : null}
              <div className="bos-rep-more">
                <span className="bos-rep-step" role="group" aria-label={t('repeat.step')}>
                  <button type="button" aria-label={t('repeat.less')} disabled={step <= 1} onClick={() => set({ step: step - 1 })}><Minus aria-hidden="true" /></button>
                  <b aria-live="polite">{t(`repeat.${value.every}${step === 1 ? '1' : 'N'}` as BosKey, { count: step })}</b>
                  <button type="button" aria-label={t('repeat.more')} disabled={step >= 30} onClick={() => set({ step: step + 1 })}><Plus aria-hidden="true" /></button>
                </span>
                <span className="bos-rep-until"><Until value={value.until ?? null} start={start} label={t('repeat.ends')} ever={t('repeat.never')} onChange={(until) => set({ until })} /></span>
              </div>
              <div className="bos-rep-next">
                <span>{next.length ? t('repeat.next') : t('repeat.none')}</span>
                <ol>{next.map((day) => <li key={day}><small>{dated(day, { month: 'short' })}</small><b>{Number(day.slice(8))}</b><small>{named(weekdayOf(day), 'short')}</small></li>)}</ol>
              </div>
            </>}
          </div>
        ) : null}
      </div>
    )}</BosFrame>
  )
}
