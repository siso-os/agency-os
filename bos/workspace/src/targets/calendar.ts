// Pure calendar, timezone, and half-open [monthStartMs, monthEndMs) boundary math.
import { DEFAULT_TIME_ZONE, TargetError, type MonthWindow } from './model.ts'

const MONTH_KEY_RE = /^(\d{4})-(0[1-9]|1[0-2])$/
const MIN_YEAR = 1970
const MAX_YEAR = 2200

export function assertClockMs(value: unknown, label = 'nowMs'): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new TargetError('INVALID_CLOCK', `${label} must be a non-negative safe integer timestamp in ms`)
  }
  return value
}

export function daysInCalendarMonth(year: number, monthNumber: number): number {
  if (
    !Number.isSafeInteger(year) ||
    year < MIN_YEAR ||
    year > MAX_YEAR ||
    !Number.isSafeInteger(monthNumber) ||
    monthNumber < 1 ||
    monthNumber > 12
  ) {
    throw new TargetError('INVALID_MONTH', `invalid calendar month ${year}-${monthNumber}`)
  }
  return new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()
}

export function parseMonthKey(month: unknown): { readonly year: number; readonly monthNumber: number } {
  if (typeof month !== 'string') {
    throw new TargetError('INVALID_MONTH', 'month must be a YYYY-MM string')
  }
  const match = MONTH_KEY_RE.exec(month)
  if (!match) {
    throw new TargetError('INVALID_MONTH', `month "${month}" must match YYYY-MM (01..12)`)
  }
  const year = Number(match[1])
  const monthNumber = Number(match[2])
  if (year < MIN_YEAR || year > MAX_YEAR) {
    throw new TargetError('INVALID_MONTH', `month year ${year} must be between ${MIN_YEAR} and ${MAX_YEAR}`)
  }
  return Object.freeze({ year, monthNumber })
}

export function assertTimeZone(timeZone: unknown = DEFAULT_TIME_ZONE): string {
  if (timeZone === undefined) return DEFAULT_TIME_ZONE
  if (typeof timeZone !== 'string' || timeZone.trim().length === 0 || timeZone !== timeZone.trim()) {
    throw new TargetError('INVALID_TIMEZONE', 'timeZone must be a non-empty IANA timezone identifier')
  }
  try {
    const resolved = new Intl.DateTimeFormat('en-US', { timeZone }).resolvedOptions().timeZone
    if (!resolved) {
      throw new TargetError('INVALID_TIMEZONE', `unsupported timeZone "${timeZone}"`)
    }
    return timeZone
  } catch (err) {
    if (err instanceof TargetError) throw err
    throw new TargetError('INVALID_TIMEZONE', `unsupported IANA timeZone "${timeZone}"`)
  }
}

function makeFormatter(timeZone: string): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  })
}

function localWallClockAsUtcMs(epochMs: number, formatter: Intl.DateTimeFormat): number {
  const parts = formatter.formatToParts(new Date(epochMs))
  let year = 0
  let month = 0
  let day = 0
  let hour = 0
  let minute = 0
  let second = 0
  for (const part of parts) {
    if (part.type === 'year') year = Number(part.value)
    else if (part.type === 'month') month = Number(part.value)
    else if (part.type === 'day') day = Number(part.value)
    else if (part.type === 'hour') {
      const parsed = Number(part.value)
      hour = parsed === 24 ? 0 : parsed
    } else if (part.type === 'minute') minute = Number(part.value)
    else if (part.type === 'second') second = Number(part.value)
  }
  return Date.UTC(year, month - 1, day, hour, minute, second, 0)
}

/**
 * Resolves the exact UTC epoch millisecond corresponding to local midnight
 * `YYYY-MM-01T00:00:00.000` in `timeZone`.
 *
 * If a DST fall-back makes midnight occur twice, picks the earlier (first) instant.
 * If a DST spring-forward skips midnight, advances to the first valid instant of the month.
 */
export function resolveMonthStartMs(year: number, monthNumber: number, timeZone: string): number {
  const tz = assertTimeZone(timeZone)
  const targetWall = Date.UTC(year, monthNumber - 1, 1, 0, 0, 0, 0)
  if (tz === 'UTC' || tz === 'Etc/UTC') return targetWall

  const formatter = makeFormatter(tz)
  let guess = targetWall
  for (let i = 0; i < 4; i += 1) {
    const observed = localWallClockAsUtcMs(guess, formatter)
    const diff = targetWall - observed
    if (diff === 0) break
    guess += diff
  }

  // Handle fall-back ambiguity deterministically by preferring the earlier occurrence.
  const oneHourEarlier = guess - 3_600_000
  if (oneHourEarlier >= 0 && localWallClockAsUtcMs(oneHourEarlier, formatter) === targetWall) {
    guess = oneHourEarlier
  }

  return guess
}

/**
 * Computes exact half-open `[startMs, endMs)` boundaries for a `YYYY-MM` month
 * in UTC or any valid IANA timezone.
 */
export function resolveMonthWindow(month: string, timeZone: string = DEFAULT_TIME_ZONE): MonthWindow {
  const { year, monthNumber } = parseMonthKey(month)
  const tz = assertTimeZone(timeZone)
  const startMs = resolveMonthStartMs(year, monthNumber, tz)
  const nextYear = monthNumber === 12 ? year + 1 : year
  const nextMonth = monthNumber === 12 ? 1 : monthNumber + 1
  const endMs = resolveMonthStartMs(nextYear, nextMonth, tz)

  if (endMs <= startMs) {
    throw new TargetError('INVALID_MONTH', `computed month window for ${month} (${tz}) is not positive`)
  }

  const daysInMonth = daysInCalendarMonth(year, monthNumber)

  return Object.freeze({
    month,
    year,
    monthNumber,
    timeZone: tz,
    startMs,
    endMs,
    daysInMonth,
    durationMs: endMs - startMs,
  })
}

/** The month a moment lies in, as a `YYYY-MM` key in that timezone. */
export const monthIn = (atMs: number, timeZone: string = DEFAULT_TIME_ZONE): string => new Intl.DateTimeFormat('en-CA', { timeZone: assertTimeZone(timeZone), year: 'numeric', month: '2-digit' }).format(assertClockMs(atMs, 'atMs')).slice(0, 7)
