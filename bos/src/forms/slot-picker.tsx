// uihub: siso:bos-slot-picker
// Free appointment times in a day formatted in any IANA time zone, clearly marking busy and past slots.
import { useMemo } from 'react'
import { Globe } from 'lucide-react'
import { formatNumber, getLocale, intlLocale } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import './forms.css'

export interface TimeSlot {
  /** ISO instant, e.g. "2026-12-23T09:00:00Z". */
  start: string
  /** Duration in minutes. */
  minutes?: number
  state: 'free' | 'busy' | 'past'
}

export interface SlotPickerProps extends BosCommon {
  /** Heading for the day, such as "Tomorrow". */
  dayLabel: string
  slots: readonly TimeSlot[]
  value: string | null
  onChange: (isoStart: string) => void
  /** IANA time zone used to render slot times, e.g. "Asia/Ho_Chi_Minh", "Europe/London", "UTC". */
  timeZone: string
  /** Optional list of time zones the person can switch between. */
  timeZones?: readonly string[]
  onTimeZoneChange?: (tz: string) => void
}

/** Format an ISO instant as HH:mm in any IANA time zone. Falls back to UTC on invalid zone names. */
export function formatSlotInZone(iso: string, timeZone: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  try {
    return new Intl.DateTimeFormat(intlLocale(getLocale()), {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone,
    }).format(d)
  } catch {
    return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' }).format(d)
  }
}

export function SlotPicker({
  dayLabel,
  slots,
  value,
  onChange,
  timeZone,
  timeZones,
  onTimeZoneChange,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: SlotPickerProps) {
  const t = useBosT()
  const freeCount = useMemo(() => slots.filter((s) => s.state === 'free').length, [slots])
  const chosenLabel = value ? formatSlotInZone(value, timeZone) : null

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('slt.label')} height={180}>{() => (
      <div className={['bos bos-slt', className].filter(Boolean).join(' ')}>
        <div className="bos-slt-head">
          <strong>{dayLabel}</strong>
          <div className="bos-slt-zone">
            <Globe size={14} aria-hidden="true" />
            {timeZones && timeZones.length > 1 && onTimeZoneChange && !readOnly ? (
              <select aria-label={t('slt.zone')} value={timeZone} onChange={(e) => onTimeZoneChange(e.target.value)}>
                {timeZones.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
              </select>
            ) : (
              <span>{timeZone}</span>
            )}
          </div>
        </div>
        {!slots.length ? (
          <p className="bos-slt-meta" style={{ margin: 0 }}>{t('slt.empty')}</p>
        ) : (
          <div className="bos-slt-grid" role="group" aria-label={`${t('slt.label')} ${dayLabel}`}>
            {slots.map((slot) => {
              const label = formatSlotInZone(slot.start, timeZone)
              const active = value === slot.start
              const disabled = readOnly || slot.state !== 'free'
              return (
                <button
                  key={slot.start}
                  type="button"
                  className="bos-slt-btn"
                  aria-pressed={active}
                  disabled={disabled}
                  data-state={slot.state}
                  onClick={() => onChange(slot.start)}
                >
                  <span>{label}</span>
                  <small>
                    {slot.state === 'busy' ? t('slt.busy') : slot.state === 'past' ? t('slt.past') : t('slt.duration', { min: slot.minutes ?? 30 })}
                  </small>
                </button>
              )
            })}
          </div>
        )}
        <div className="bos-slt-meta">
          {chosenLabel ? t('slt.chosen', { time: `${chosenLabel} (${timeZone})` }) : t('slt.free', { n: formatNumber(freeCount) })}
        </div>
      </div>
    )}</BosFrame>
  )
}
