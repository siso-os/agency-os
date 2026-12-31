// origin: siso build (a partner -> Agency OS Wave 1). Clean-room unknown-is-not-zero metric semantics and pure BigInt minor-unit splitting.
// Extends base/reading.ts with explicit MetricValue reasons, DOM/ARIA attributes, percent formatting, and coercion guards
// without adding a second money formatter (money/sums.ts minor() remains the single workspace minor-unit formatter).
import { minorDigits } from '@siso-blocks/bos'
import { getLocale } from '@siso-blocks/ui'
import { normalizeLocaleTag } from './kind.ts'

export type UnknownReason = 'loading' | 'unavailable' | 'denied' | 'stale' | 'error'

export type MetricState = 'known' | 'unknown'

export type MetricValue<T> =
  | { readonly kind: 'known'; readonly value: T }
  | { readonly kind: 'unknown'; readonly reason: UnknownReason; readonly detail?: string }

export type UnknownStyle = 'symbol' | 'label'

export type SignDisplay = 'auto' | 'always' | 'never'

export interface FormatMetricOptions {
  /** 'symbol' renders '—' for non-denied unknowns (still 'Restricted' for denied); 'label' renders explicit words. */
  readonly unknownStyle?: UnknownStyle
  /** Reject formatted strings that look like leaked non-finite tokens ('NaN', 'Infinity', '-Infinity'). Defaults to true. */
  readonly rejectNonFiniteOutput?: boolean
}

export interface FormatPercentOptions extends FormatMetricOptions {
  /** Fraction digits to display after rounding. Defaults to 1. */
  readonly decimals?: number
  /** 'ratio' treats 0.125 as 12.5%; 'percent' treats 12.5 as 12.5%. Defaults to 'ratio'. */
  readonly inputScale?: 'ratio' | 'percent'
  /** Sign display policy for non-zero amounts. Defaults to 'auto'. */
  readonly signDisplay?: SignDisplay
  /** BCP 47 locale tag. Defaults to the active workspace locale. */
  readonly locale?: string
}

export interface FormattedMetric {
  readonly text: string
  readonly state: MetricState
  readonly reason?: UnknownReason
  readonly detail?: string
  readonly 'data-metric-state': MetricState
  readonly 'data-metric-reason'?: UnknownReason
  readonly title?: string
  readonly 'aria-label'?: string
}

export interface MetricDataAttributes {
  readonly 'data-metric-state': MetricState
  readonly 'data-metric-reason'?: UnknownReason
  readonly title?: string
  readonly 'aria-label'?: string
}

export interface MinorBigIntParts {
  readonly code: string
  readonly digits: number
  readonly isNegative: boolean
  readonly isZero: boolean
  readonly isSubUnitNonZero: boolean
  readonly whole: bigint
  readonly fraction: string
}

export const UNKNOWN_DISPLAY: Readonly<Record<UnknownReason, { readonly symbol: string; readonly label: string }>> = Object.freeze({
  loading: Object.freeze({ symbol: '—', label: 'Loading' }),
  unavailable: Object.freeze({ symbol: '—', label: 'Unavailable' }),
  denied: Object.freeze({ symbol: 'Restricted', label: 'Restricted' }),
  stale: Object.freeze({ symbol: '—', label: 'Stale' }),
  error: Object.freeze({ symbol: '—', label: 'Unavailable' }),
})

const NON_FINITE_OUTPUT_RE = /^[+-]?(?:NaN|Infinity)$/i
const ALL_ZEROS_RE = /^0+$/
const UNKNOWN_REASONS = new Set<string>(['loading', 'unavailable', 'denied', 'stale', 'error'])
const percentFormatCache = new Map<string, Intl.NumberFormat>()

/** Construct a known MetricValue wrapper. */
export function knownMetric<T>(value: T): MetricValue<T> {
  return { kind: 'known', value }
}

/** Construct an unknown MetricValue wrapper. */
export function unknownMetric(reason: UnknownReason, detail?: string): { readonly kind: 'unknown'; readonly reason: UnknownReason; readonly detail?: string } {
  return detail !== undefined ? { kind: 'unknown', reason, detail } : { kind: 'unknown', reason }
}

/** Type guard for a known MetricValue. */
export function isKnownMetric<T>(metric: MetricValue<T>): metric is { readonly kind: 'known'; readonly value: T } {
  return metric.kind === 'known'
}

/** Type guard for an unknown MetricValue. */
export function isUnknownMetric<T>(metric: MetricValue<T>): metric is { readonly kind: 'unknown'; readonly reason: UnknownReason; readonly detail?: string } {
  return metric.kind === 'unknown'
}

function isMetricValueObject(value: unknown): value is MetricValue<unknown> {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  if (record['kind'] === 'known' && 'value' in record) return true
  if (record['kind'] === 'unknown' && typeof record['reason'] === 'string' && UNKNOWN_REASONS.has(record['reason'])) return true
  return false
}

/** Lift a possibly missing or non-finite value into MetricValue without ever coercing to zero. */
export function metricFromNullable<T>(
  value: T | null | undefined,
  reason: UnknownReason = 'unavailable',
  detail?: string,
): MetricValue<T> {
  if (value === null || value === undefined) return unknownMetric(reason, detail)
  if (typeof value === 'number' && !Number.isFinite(value)) return unknownMetric(reason, detail ?? 'non-finite number')
  return knownMetric(value)
}

/**
 * Split an exact BigInt minor-unit amount into whole and zero-padded fractional parts using pure BigInt
 * integer division/remainder and @siso-blocks/bos minorDigits (no float / 100 math, no duplicate currency table).
 */
export function splitMinorBigInt(amountMinor: bigint, currency: string, showZeroDecimals = true): MinorBigIntParts {
  const code = currency.trim().toUpperCase()
  const digits = minorDigits(code)
  const isNegative = amountMinor < 0n
  const absAmount = isNegative ? -amountMinor : amountMinor
  const divisor = 10n ** BigInt(digits)
  const whole = absAmount / divisor
  const fullFraction = digits > 0 ? (absAmount % divisor).toString().padStart(digits, '0') : ''
  const dropFraction = !showZeroDecimals && digits > 0 && ALL_ZEROS_RE.test(fullFraction)
  return {
    code,
    digits: dropFraction ? 0 : digits,
    isNegative,
    isZero: absAmount === 0n,
    isSubUnitNonZero: whole === 0n && absAmount > 0n,
    whole,
    fraction: dropFraction ? '' : fullFraction,
  }
}

/** Extract only DOM/ARIA attributes from a FormattedMetric for clean React spreading. */
export function metricDataAttributes(formatted: FormattedMetric): MetricDataAttributes {
  const attrs: {
    'data-metric-state': MetricState
    'data-metric-reason'?: UnknownReason
    title?: string
    'aria-label'?: string
  } = {
    'data-metric-state': formatted['data-metric-state'],
  }
  if (formatted['data-metric-reason'] !== undefined) attrs['data-metric-reason'] = formatted['data-metric-reason']
  if (formatted.title !== undefined) attrs.title = formatted.title
  if (formatted['aria-label'] !== undefined) attrs['aria-label'] = formatted['aria-label']
  return attrs
}

function renderUnknown(reason: UnknownReason, detail: string | undefined, unknownStyle: UnknownStyle = 'symbol'): FormattedMetric {
  const entry = UNKNOWN_DISPLAY[reason]
  const text = unknownStyle === 'label' ? entry.label : entry.symbol
  const description = detail ? `${entry.label}: ${detail}` : entry.label
  return {
    text,
    state: 'unknown',
    reason,
    ...(detail !== undefined ? { detail } : {}),
    'data-metric-state': 'unknown',
    'data-metric-reason': reason,
    title: description,
    'aria-label': description,
  }
}

function renderKnown(text: string): FormattedMetric {
  return {
    text,
    state: 'known',
    'data-metric-state': 'known',
  }
}

function normalizeMetricInput<T>(input: MetricValue<T> | T | null | undefined): MetricValue<T> {
  if (isMetricValueObject(input)) return input as MetricValue<T>
  return metricFromNullable(input)
}

/**
 * Format a MetricValue (or raw nullable value) through a caller-supplied formatter while guaranteeing
 * missing, unknown, denied, stale, loading, errored, or non-finite values never render as 0 or NaN.
 */
export function formatMetricValue<T>(
  metric: MetricValue<T> | T | null | undefined,
  formatter: (value: T) => string,
  options: FormatMetricOptions = {},
): FormattedMetric {
  const { unknownStyle = 'symbol', rejectNonFiniteOutput = true } = options
  const resolved = normalizeMetricInput(metric)
  if (resolved.kind === 'unknown') {
    return renderUnknown(resolved.reason, resolved.detail, unknownStyle)
  }
  const value = resolved.value
  if (value === null || value === undefined) {
    return renderUnknown('unavailable', 'missing value', unknownStyle)
  }
  if (typeof value === 'number' && !Number.isFinite(value)) {
    return renderUnknown('unavailable', 'non-finite numeric value', unknownStyle)
  }
  let text: string
  try {
    text = formatter(value)
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err)
    return renderUnknown('error', detail, unknownStyle)
  }
  if (typeof text !== 'string' || text.length === 0) {
    return renderUnknown('unavailable', 'empty formatted value', unknownStyle)
  }
  if (rejectNonFiniteOutput && NON_FINITE_OUTPUT_RE.test(text.trim())) {
    return renderUnknown('error', `non-finite output "${text}"`, unknownStyle)
  }
  return renderKnown(text)
}

function getPercentFormatter(locale: string, decimals: number, signDisplay: SignDisplay): Intl.NumberFormat {
  const intlSign: Intl.NumberFormatOptions['signDisplay'] = signDisplay === 'always' ? 'exceptZero' : signDisplay
  const key = `${locale}|${decimals}|${intlSign}`
  let cached = percentFormatCache.get(key)
  if (!cached) {
    cached = new Intl.NumberFormat(locale, {
      style: 'percent',
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      signDisplay: intlSign,
    })
    percentFormatCache.set(key, cached)
  }
  return cached
}

/**
 * Format a percentage MetricValue (ratio by default: 0.125 -> '12.5%', or inputScale: 'percent': 12.5 -> '12.5%').
 * Missing, unknown, denied, stale, loading, errored, or non-finite values never render as '0%' or 'NaN%'.
 */
export function formatPercent(
  value: MetricValue<number> | number | null | undefined,
  options: FormatPercentOptions = {},
): FormattedMetric {
  const {
    decimals = 1,
    inputScale = 'ratio',
    signDisplay = 'auto',
    locale = normalizeLocaleTag(getLocale()),
    unknownStyle = 'symbol',
  } = options

  const resolved = normalizeMetricInput(value)
  if (resolved.kind === 'unknown') {
    return renderUnknown(resolved.reason, resolved.detail, unknownStyle)
  }

  const raw: unknown = resolved.value
  if (raw === null || raw === undefined) {
    return renderUnknown('unavailable', 'missing percentage', unknownStyle)
  }
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return renderUnknown('unavailable', 'non-finite percentage', unknownStyle)
  }
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 20) {
    return renderUnknown('error', `invalid decimals: ${String(decimals)}`, unknownStyle)
  }

  let fmt: Intl.NumberFormat
  try {
    fmt = getPercentFormatter(locale, decimals, signDisplay)
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err)
    return renderUnknown('error', detail, unknownStyle)
  }

  const normalized = raw === 0 ? 0 : raw
  const ratio = inputScale === 'percent' ? normalized * 0.01 : normalized
  if (!Number.isFinite(ratio)) {
    return renderUnknown('unavailable', 'non-finite percentage', unknownStyle)
  }
  return renderKnown(fmt.format(ratio))
}

/**
 * Boundary guard rejecting null, undefined, non-finite numbers, and unknown MetricValues so callers
 * fail loudly instead of silently coercing missing data to zero. True zeros (0, 0n) are allowed.
 */
export function assertNeverCoercedToZero<T>(value: T, label = 'metric'): NonNullable<T> {
  if (value === null || value === undefined) {
    throw new TypeError(`${label}: cannot coerce ${String(value)} to zero`)
  }
  if (typeof value === 'number' && !Number.isFinite(value)) {
    throw new TypeError(`${label}: cannot coerce non-finite number ${String(value)} to zero`)
  }
  if (isMetricValueObject(value)) {
    if (value.kind === 'unknown') {
      const suffix = value.detail ? ` (${value.reason}: ${value.detail})` : ` (${value.reason})`
      throw new TypeError(`${label}: cannot coerce unknown metric${suffix} to zero`)
    }
    assertNeverCoercedToZero(value.value, `${label}.value`)
  }
  return value as NonNullable<T>
}
