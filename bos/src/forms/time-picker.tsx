// uihub: siso:bos-time-picker
// Standalone time-of-day picker outputting HH:mm, supporting 24h and 12h formats, ArrowUp/ArrowDown keyboard stepping,
// and large touch targets on phone.
import { ChevronDown, ChevronUp, Clock } from 'lucide-react'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import './forms.css'

export interface TimePickerProps extends BosCommon {
  /** "HH:mm" in 24-hour time, or empty string when unset. */
  value: string
  onChange: (value: string) => void
  /** Display in 12-hour AM/PM mode (output stays "HH:mm"). */
  use12Hour?: boolean
  /** Minute step for keyboard/button stepping (default 5). */
  minuteStep?: number
  label?: string
}

const pad2 = (n: number) => String(n).padStart(2, '0')

export function parseTime(value: string): { h: number; m: number } | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim())
  if (!match) return null
  const h = Number(match[1])
  const m = Number(match[2])
  if (h < 0 || h > 23 || m < 0 || m > 59) return null
  return { h, m }
}

export function stepTime(value: string, unit: 'hour' | 'minute', delta: number): string {
  const parsed = parseTime(value) ?? { h: 9, m: 0 }
  if (unit === 'hour') {
    const h = (parsed.h + delta + 24) % 24
    return `${pad2(h)}:${pad2(parsed.m)}`
  }
  const total = ((parsed.h * 60 + parsed.m + delta) % 1440 + 1440) % 1440
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`
}

export function TimePicker({
  value,
  onChange,
  use12Hour = false,
  minuteStep = 5,
  label,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: TimePickerProps) {
  const t = useBosT()
  const parsed = parseTime(value)
  const h24 = parsed?.h ?? 9
  const min = parsed?.m ?? 0
  const isPm = h24 >= 12
  const displayHour = use12Hour ? (h24 % 12 === 0 ? 12 : h24 % 12) : h24

  const emit = (h: number, m: number) => {
    if (readOnly) return
    onChange(`${pad2((h + 24) % 24)}:${pad2((m + 60) % 60)}`)
  }

  const setHourRaw = (raw: string) => {
    const n = Number(raw.replace(/\D/g, ''))
    if (!Number.isFinite(n)) return
    if (use12Hour) {
      const clamped = Math.min(12, Math.max(1, n))
      emit(isPm ? (clamped === 12 ? 12 : clamped + 12) : (clamped === 12 ? 0 : clamped), min)
    } else {
      emit(Math.min(23, Math.max(0, n)), min)
    }
  }

  const setMinuteRaw = (raw: string) => {
    const n = Number(raw.replace(/\D/g, ''))
    if (!Number.isFinite(n)) return
    emit(h24, Math.min(59, Math.max(0, n)))
  }

  const togglePeriod = (pm: boolean) => {
    if (readOnly || pm === isPm) return
    emit(pm ? h24 + 12 : h24 - 12, min)
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={label ?? t('tim.label')} height={84}>{() => (
      <div className={['bos bos-tim', className].filter(Boolean).join(' ')} role="group" aria-label={label ?? t('tim.label')}>
        <div className="bos-tim-row">
          <Clock size={16} aria-hidden="true" />
          <div className="bos-tim-field">
            {!readOnly ? (
              <button type="button" className="bos-tim-step" aria-label={`+1 ${t('tim.hour')}`} onClick={() => onChange(stepTime(value, 'hour', 1))}>
                <ChevronUp size={14} aria-hidden="true" />
              </button>
            ) : null}
            <input
              type="text"
              inputMode="numeric"
              aria-label={t('tim.hour')}
              value={parsed ? pad2(displayHour) : '--'}
              readOnly={readOnly}
              onChange={(e) => setHourRaw(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowUp') { e.preventDefault(); onChange(stepTime(value, 'hour', 1)) }
                if (e.key === 'ArrowDown') { e.preventDefault(); onChange(stepTime(value, 'hour', -1)) }
              }}
            />
            {!readOnly ? (
              <button type="button" className="bos-tim-step" aria-label={`-1 ${t('tim.hour')}`} onClick={() => onChange(stepTime(value, 'hour', -1))}>
                <ChevronDown size={14} aria-hidden="true" />
              </button>
            ) : null}
          </div>
          <span className="bos-tim-sep" aria-hidden="true">:</span>
          <div className="bos-tim-field">
            {!readOnly ? (
              <button type="button" className="bos-tim-step" aria-label={`+${minuteStep} ${t('tim.minute')}`} onClick={() => onChange(stepTime(value, 'minute', minuteStep))}>
                <ChevronUp size={14} aria-hidden="true" />
              </button>
            ) : null}
            <input
              type="text"
              inputMode="numeric"
              aria-label={t('tim.minute')}
              value={parsed ? pad2(min) : '--'}
              readOnly={readOnly}
              onChange={(e) => setMinuteRaw(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowUp') { e.preventDefault(); onChange(stepTime(value, 'minute', minuteStep)) }
                if (e.key === 'ArrowDown') { e.preventDefault(); onChange(stepTime(value, 'minute', -minuteStep)) }
              }}
            />
            {!readOnly ? (
              <button type="button" className="bos-tim-step" aria-label={`-${minuteStep} ${t('tim.minute')}`} onClick={() => onChange(stepTime(value, 'minute', -minuteStep))}>
                <ChevronDown size={14} aria-hidden="true" />
              </button>
            ) : null}
          </div>
          {use12Hour ? (
            <div className="bos-tim-ampm" role="group" aria-label={t('tim.period')}>
              <button type="button" aria-pressed={!isPm} disabled={readOnly} onClick={() => togglePeriod(false)}>{t('tim.am')}</button>
              <button type="button" aria-pressed={isPm} disabled={readOnly} onClick={() => togglePeriod(true)}>{t('tim.pm')}</button>
            </div>
          ) : null}
        </div>
        <div className="bos-tim-foot">
          <span>{parsed ? `${pad2(parsed.h)}:${pad2(parsed.m)}` : t('tim.placeholder')}</span>
          {!readOnly && parsed ? (
            <button type="button" className="bos-tim-clear" onClick={() => onChange('')}>{t('tim.clear')}</button>
          ) : null}
        </div>
      </div>
    )}</BosFrame>
  )
}
