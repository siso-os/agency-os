// origin: siso build. Shared types and pure time/presence helpers for bos/src/profile.
import type { ReactNode } from 'react'
import { getLocale, intlLocale, zoneFormat, type Tone } from '@siso-blocks/ui'
import type { EmblemShape, EmblemTone, GlyphName, SceneName } from '../art/index.ts'

export type PersonPresence = 'online' | 'away' | 'off'

export interface WorkingHours {
  /** Hour of day (0-24) when work starts, in the person's own time zone. */
  start: number
  /** Hour of day (0-24) when work ends, in the person's own time zone. */
  end: number
  /** 1 = Mon ... 7 = Sun. */
  days?: number[]
}

export interface ProfileLink {
  id: string
  label: string
  href: string
}

export interface ProfileMetric {
  id: string
  label: string
  /** Numeric value for the bar fill; null shows —. */
  value: number | null
  /** Maximum value for 100% bar width (defaults to max across metrics or 100). */
  max?: number
  /** Formatted text shown beside the bar. */
  display?: string
  tone?: 'action' | 'ok' | 'warn' | 'crit' | 'info'
}

export interface ProfileBadge {
  id: string
  name: string
  shape?: EmblemShape
  mark?: GlyphName | (string & {})
  tone?: EmblemTone
  tier?: 1 | 2 | 3 | 4 | 5
  locked?: boolean
  progress?: number
  note?: string
}

export interface ProfileActivity {
  id: string
  title: string
  detail?: string
  at?: string
  tone?: Tone
}

export interface PersonRef {
  id: string
  name: string
  role: string
  team?: string
  place?: string
  timeZone?: string
  hours?: WorkingHours
  presence?: PersonPresence
  avatar?: string
  now?: string
  email?: string
  phone?: string
  onOpen?: () => void
  onMessage?: () => void
}

export interface ProfileNow {
  title: string
  /** 0 to 1 progress on the current item. */
  progress?: number
  note?: string
}

export interface ProfilePerson {
  id: string
  name: string
  /** Name as they want it said (e.g. "hahn-ah leh" or a nickname). */
  spokenName?: string
  /** Optional free-text pronouns. */
  pronouns?: string
  role: string
  team: string
  place?: string
  /** IANA time zone, e.g. "Asia/Ho_Chi_Minh". */
  timeZone?: string
  hours?: WorkingHours
  presence?: PersonPresence
  avatar?: string
  /** Custom cover image URL or ReactNode; defaults to a calm drawn Scene. */
  cover?: ReactNode | string
  /** Which Scene drawing to use when no custom cover is passed. */
  coverScene?: SceneName
  about?: string
  now?: ProfileNow
  email?: string
  phone?: string
  handle?: string
  links?: ProfileLink[]
  skills?: string[]
  metrics?: ProfileMetric[]
  badges?: ProfileBadge[]
  manager?: PersonRef
  reports?: PersonRef[]
  activity?: ProfileActivity[]
  joinedAt?: string
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(1, value))
}

export function safeHref(href: string | undefined): string | undefined {
  if (!href) return undefined
  const trimmed = href.trim()
  if (!trimmed) return undefined
  if (trimmed.startsWith('#') || trimmed.startsWith('/') || trimmed.startsWith('mailto:') || trimmed.startsWith('tel:')) return trimmed
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : undefined
  } catch {
    return undefined
  }
}

export interface LocalClock {
  /** e.g. "14:35" */
  clock: string
  /** Decimal hour 0-24 */
  hour: number
  /** Short zone label, e.g. "GMT+7" */
  offset: string
}

/** Deterministic local time readout in an IANA zone; null if unknown or invalid. */
export function localClockIn(timeZone: string | undefined, now: Date): LocalClock | null {
  if (!timeZone) return null
  try {
    const hm = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now)
    const parts = hm.split(':').map(Number)
    const h = Number.isFinite(parts[0]) ? parts[0]! : 0
    const m = Number.isFinite(parts[1]) ? parts[1]! : 0
    const tzPart = new Intl.DateTimeFormat('en-GB', { timeZone, timeZoneName: 'shortOffset' })
      .formatToParts(now)
      .find((part) => part.type === 'timeZoneName')?.value ?? ''
    return { clock: hm, hour: h + m / 60, offset: tzPart }
  } catch {
    return null
  }
}

export function isWithinHours(hours: WorkingHours | undefined, hour: number | null): boolean | null {
  if (!hours || hour == null || !Number.isFinite(hour)) return null
  const { start, end } = hours
  if (start === end) return true
  if (start < end) return hour >= start && hour < end
  return hour >= start || hour < end
}

export function formatHourRange(hours: WorkingHours | undefined): string {
  if (!hours) return '—'
  return `${clockText(hours.start % 24)}–${clockText(hours.end % 24)}`
}

/** 8.5 as 08:30. */
export const clockText = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`
/** Every half hour between two, and the one already kept when it is between halves. */
export const clocks = (from: number, to: number, kept: number) => [...new Set([...Array.from({ length: (to - from) * 2 + 1 }, (_, i) => from + i / 2), kept])].sort((a, b) => a - b)

/** When something happened, short: 10:03 today, "yesterday", day and month, and the year when it is another one. Words that are not a moment stay as given. */
export function whenText(at: string, now: Date): string {
  const then = /^\d{4}-\d\d-\d\dT/.test(at) ? new Date(at) : null
  if (!then || Number.isNaN(then.getTime())) return at
  const tongue = intlLocale(getLocale()), day = zoneFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' })
  const ago = Math.round((Date.parse(day.format(now)) - Date.parse(day.format(then))) / 86_400_000)
  if (ago === 0) return zoneFormat(tongue, { hour: '2-digit', minute: '2-digit' }).format(then)
  if (ago === 1) return new Intl.RelativeTimeFormat(tongue, { numeric: 'auto' }).format(-1, 'day')
  return zoneFormat(tongue, { day: 'numeric', month: 'short', ...(day.format(now).slice(0, 4) === day.format(then).slice(0, 4) ? {} : { year: 'numeric' }) }).format(then)
}
