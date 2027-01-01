// origin: siso build. DST-safe dual-clock helpers for outreach: quiet hours wrapping midnight, good-for-both call slots, and confirmation messages in their words.
import type { House, Lang } from '../base/model.ts'
import { DAY, HOUR, MINUTE, fromWall, keyOf, wall, wallOf } from '../calendar/times.ts'
import { isOpen } from '../inbox/opening.ts'
import { clocksOf } from '../inbox/there.ts'
import { digits } from '../base/phones.ts'
import { calledBy } from '../base/called.ts'

export const DEFAULT_QUIET = { from: '21:00', until: '09:00' }

export interface ZoneGuess {
  zones: string[]
  /** True when the calling code spans multiple clocks and a person has not confirmed yet. */
  ambiguous: boolean
  zone?: string
}

const hhmm = (value: string, fallback: number): number => {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value)
  return m ? Number(m[1]) * 60 + Number(m[2]) : fallback
}

/** Longest calling-code match via inbox/there.ts; multi-zone countries stay flagged until confirmed. */
export function guessZone(phone?: string, confirmed?: string): ZoneGuess {
  if (confirmed) return { zones: [confirmed], ambiguous: false, zone: confirmed }
  const clean = phone ? digits(phone).replace(/^00/, '') : ''
  if (!clean) return { zones: [], ambiguous: false }
  const zones = clocksOf(clean)
  if (zones.length === 1) return { zones, ambiguous: false, zone: zones[0] }
  if (zones.length > 1) return { zones, ambiguous: true }
  return { zones: [], ambiguous: false }
}

/** Minutes since midnight in a given IANA zone (DST-safe). */
export function minutesInZone(at: number, zone: string): number {
  const shown = wall(at, zone)
  const d = new Date(shown)
  return d.getUTCHours() * 60 + d.getUTCMinutes()
}

/** True if `at` falls inside quiet hours [from, until) in `zone`. Handles overnight wrap (e.g. 21:00 -> 09:00). */
export function isQuietThere(at: number, zone: string, from = DEFAULT_QUIET.from, until = DEFAULT_QUIET.until): boolean {
  if (!zone) return false
  const f = hhmm(from, 21 * 60)
  const u = hhmm(until, 9 * 60)
  if (f === u) return false
  const m = minutesInZone(at, zone)
  return f > u ? m >= f || m < u : m >= f && m < u
}

/** Next timestamp when quiet hours end in `zone` (two-pass DST-safe via `fromWall`). */
export function nextAwakeAt(at: number, zone: string, from = DEFAULT_QUIET.from, until = DEFAULT_QUIET.until): number {
  if (!zone || !isQuietThere(at, zone, from, until)) return at
  const u = hhmm(until, 9 * 60)
  const shown = wall(at, zone)
  const day = keyOf(shown)
  const targetSameDay = wallOf(day) + u * MINUTE
  const candidate = targetSameDay > shown ? targetSameDay : targetSameDay + DAY
  return fromWall(candidate, zone)
}

/** Format HH:mm in a zone using Intl (24-hour). */
export function formatClock(at: number, zone: string, lang: Lang = 'en'): string {
  try {
    return new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', ...(zone ? { timeZone: zone } : {}) }).format(at)
  } catch {
    return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at)
  }
}

/** Format weekday + day + month + time in a zone (DST-safe). */
export function formatWhen(at: number, zone: string, lang: Lang = 'en'): string {
  try {
    return new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', ...(zone ? { timeZone: zone } : {}) }).format(at)
  } catch {
    return new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at)
  }
}

/** Short city name from an IANA timezone id. */
export const cityName = (zone: string): string => {
  if (!zone) return ''
  if (/^(\+?00:00|Z|UTC|Etc\/UTC)$/i.test(zone)) return 'UTC'
  return zone.split('/').at(-1)!.replaceAll('_', ' ')
}

export interface CallSlot {
  start: number
  end: number
  theirLabel: string
  ourLabel: string
  /** True when awake for them and open for us. */
  goodForBoth: boolean
}

/** Upcoming hourly call slots over the next `days`, sorted with "good for both" slots first. */
export function goodSlots(
  house: House | undefined,
  theirZone: string,
  now = Date.now(),
  days = 4,
  quietFrom = DEFAULT_QUIET.from,
  quietUntil = DEFAULT_QUIET.until,
): CallSlot[] {
  const ourZone = house?.zone ?? ''
  const lang = house?.lang ?? 'en'
  const startAt = Math.ceil((now + 30 * MINUTE) / HOUR) * HOUR
  const slots: CallSlot[] = []
  const maxHours = Math.max(24, days * 24)
  for (let i = 0; i < maxHours; i += 1) {
    const start = startAt + i * HOUR
    const end = start + 30 * MINUTE
    const awakeThem = theirZone ? !isQuietThere(start, theirZone, quietFrom, quietUntil) : true
    const openUs = isOpen(house, start)
    const theirHour = theirZone ? Math.floor(minutesInZone(start, theirZone) / 60) : 10
    const ourHour = Math.floor(minutesInZone(start, ourZone) / 60)
    // Skip deep night hours for ourselves when listing alternatives.
    if (!openUs && (ourHour < 7 || ourHour >= 22)) continue
    if (!awakeThem && (theirHour < 7 || theirHour >= 23)) continue
    slots.push({
      start,
      end,
      theirLabel: theirZone ? formatWhen(start, theirZone, lang) : formatWhen(start, ourZone, lang),
      ourLabel: formatWhen(start, ourZone, lang),
      goodForBoth: awakeThem && openUs,
    })
  }
  const good = slots.filter((s) => s.goodForBoth)
  const rest = slots.filter((s) => !s.goodForBoth)
  return [...good.slice(0, 16), ...rest.slice(0, 8)]
}

/** Ready-to-copy message with the time in their words first, ours in parentheses. DST-safe. */
export function confirmCallMessage(
  start: number,
  theirZone: string,
  ourZone: string,
  lang: Lang = 'en',
  name?: string,
): string {
  const theirs = formatWhen(start, theirZone || ourZone, lang)
  const ours = formatWhen(start, ourZone, lang)
  const city = theirZone ? cityName(theirZone) : ''
  const who = name ? ` ${calledBy(name, lang)}` : ''
  if (lang === 'vi') {
    return `Chào${who}, mình hẹn gọi vào ${theirs}${city ? ` (giờ ${city})` : ''} được không? (Bên mình là ${ours}.)`
  }
  return `Hi${who}, would ${theirs}${city ? ` (${city} time)` : ''} work for a quick call? (${ours} my time.)`
}

export type CallState = 'ahead' | 'now' | 'needs_outcome' | 'logged'

/** Countdown flips to Now during the call, then asks for what came of it once it is over. */
export function callClockState(callAt?: number, callEnd?: number, hasOutcome?: boolean, now = Date.now()): CallState | undefined {
  if (!callAt) return undefined
  if (hasOutcome) return 'logged'
  const end = callEnd ?? callAt + 30 * MINUTE
  if (now < callAt) return 'ahead'
  if (now < end) return 'now'
  return 'needs_outcome'
}

/** Compact countdown text ("2h 15m", "3d", "12m"). */
export function countdownWords(at: number, now: number, lang: Lang = 'en'): string {
  const diff = Math.max(0, at - now)
  const mins = Math.round(diff / MINUTE)
  if (mins < 60) return lang === 'vi' ? `${mins} phút` : `${mins}m`
  const hours = Math.floor(mins / 60)
  if (hours < 24) {
    const rem = mins % 60
    return lang === 'vi' ? `${hours} giờ${rem ? ` ${rem} phút` : ''}` : `${hours}h${rem ? ` ${rem}m` : ''}`
  }
  const days = Math.floor(hours / 24)
  return lang === 'vi' ? `${days} ngày` : `${days}d`
}
