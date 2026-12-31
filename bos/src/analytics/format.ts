// origin: siso build (x50-bank). Shared number, period, and attribution helpers for the analytics components.
import { formatDong, formatDongShort, formatNumber } from '@siso-blocks/ui'

export type GoodWhen = 'up' | 'down'

/** A number with its unit: a percent sits on it (35%, as the change chips write it), a word unit after a space. */
const withUnit = (n: string, unit?: string) => (!unit ? n : unit === '%' ? `${n}%` : `${n} ${unit}`)

/** Glance form: 1,25 tr / 1.25M for money, 1.234 pcs for counts. Replaces ambiguous bare single-letter 'N' in Vietnamese. */
export function shortValue(value: number | null | undefined, money?: boolean, unit?: string): string {
  if (value == null) return '—'
  if (money) {
    const raw = formatDongShort(value)
    return raw.replace(/\sN$/, ' nghìn')
  }
  return withUnit(formatNumber(value), unit)
}

/** Full form for hover and screen readers: exact integer amount in the region currency. */
export function fullValue(value: number | null | undefined, money?: boolean, unit?: string): string {
  if (value == null) return '—'
  if (money) return formatDong(value)
  return withUnit(formatNumber(value), unit)
}

/** Relative change, or null when there is nothing to compare with (no previous, or previous 0). */
export function relChange(current: number, previous: number | null | undefined): number | null {
  if (previous == null || previous === 0) return null
  return (current - previous) / Math.abs(previous)
}

/** ok when the change goes the good way, crit when it goes the bad way, quiet when flat. */
export function changeTone(delta: number, goodWhen: GoodWhen = 'up'): 'ok' | 'crit' | 'quiet' {
  if (delta === 0) return 'quiet'
  return (delta > 0) === (goodWhen === 'up') ? 'ok' : 'crit'
}

export interface DateRange {
  /** Inclusive ISO calendar day (YYYY-MM-DD). */
  from: string
  /** Inclusive ISO calendar day (YYYY-MM-DD). */
  to: string
}

export type PeriodKind = 'month' | 'quarter' | 'year' | 'custom'

function parseKey(key: string): [number, number, number] {
  const match = key.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) throw new RangeError(`period: invalid date key '${key}'`)
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

function formatKey(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function daysInMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate()
}

function shiftMonthsClamped(key: string, deltaMonths: number): string {
  const [y, m, d] = parseKey(key)
  const total = y * 12 + (m - 1) + deltaMonths
  const ny = Math.floor(total / 12)
  const nm = (total % 12 + 12) % 12 + 1
  const nd = Math.min(d, daysInMonth(ny, nm))
  return formatKey(ny, nm, nd)
}

/**
 * Calendar-aware previous period for comparisons:
 * - month / quarter / year: shifts day-for-day back by 1 / 3 / 12 months, clamping month-ends (Mar 31 -> Feb 28).
 * - custom: trailing range of equal inclusive day length ending the day before `from`.
 */
export function previousPeriod(range: DateRange, kind: PeriodKind = 'custom'): DateRange {
  const [fy, fm, fd] = parseKey(range.from)
  const [ty, tm, td] = parseKey(range.to)
  const startMs = Date.UTC(fy, fm - 1, fd)
  const endMs = Date.UTC(ty, tm - 1, td)
  if (endMs < startMs) throw new RangeError(`period: end ${range.to} is before start ${range.from}`)
  if (kind === 'month') return { from: shiftMonthsClamped(range.from, -1), to: shiftMonthsClamped(range.to, -1) }
  if (kind === 'quarter') return { from: shiftMonthsClamped(range.from, -3), to: shiftMonthsClamped(range.to, -3) }
  if (kind === 'year') return { from: shiftMonthsClamped(range.from, -12), to: shiftMonthsClamped(range.to, -12) }
  const dayMs = 86_400_000
  const spanDays = Math.round((endMs - startMs) / dayMs) + 1
  const prevEnd = new Date(startMs - dayMs)
  const prevStart = new Date(startMs - spanDays * dayMs)
  return {
    from: formatKey(prevStart.getUTCFullYear(), prevStart.getUTCMonth() + 1, prevStart.getUTCDate()),
    to: formatKey(prevEnd.getUTCFullYear(), prevEnd.getUTCMonth() + 1, prevEnd.getUTCDate()),
  }
}

export interface AccountLike {
  isService?: boolean
  kind?: string
  role?: string
  email?: string | null
}

/** Single shared predicate excluding synthetic probe/monitor accounts from staff counts, reports and feeds. */
export function isServiceAccount(account: AccountLike): boolean {
  if (account.isService === true) return true
  const kind = account.kind?.toLowerCase()
  const role = account.role?.toLowerCase()
  if (kind === 'service' || kind === 'probe' || kind === 'bot' || kind === 'monitor') return true
  if (role === 'service' || role === 'probe' || role === 'monitor') return true
  const email = account.email?.trim().toLowerCase() ?? ''
  if (email.endsWith('.invalid') || email.startsWith('probe+') || email.startsWith('healthcheck+')) return true
  return false
}

export interface AttributionSource {
  source: string
  clickIds: Record<string, string | null | undefined>
}

/**
 * Picks all click-attribution IDs strictly from the single first source carrying at least one non-empty click ID.
 * Never merges click IDs from different sources (e.g. referrer search ID + landing social ID).
 */
export function pickClickAttribution(sources: readonly AttributionSource[]): { source: string; clickIds: Record<string, string> } | null {
  for (const entry of sources) {
    const picked: Record<string, string> = {}
    for (const [key, value] of Object.entries(entry.clickIds)) {
      const trimmed = value?.trim()
      if (trimmed) picked[key] = trimmed
    }
    if (Object.keys(picked).length > 0) {
      return { source: entry.source, clickIds: picked }
    }
  }
  return null
}
