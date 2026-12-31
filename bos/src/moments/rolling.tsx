// origin: siso build
// A figure written the way the reader's country writes it, that rolls when it becomes another. The rolling itself is the kit's `Live` (ui/src/touch), the
// one part for it: this only writes the number. Money and dates the page has already written go straight into `Live`.
import type { CSSProperties, ReactElement } from 'react'
import { Live } from '@siso-blocks/ui/touch'

export type RollingFormat =
  | 'number'
  | 'currency'
  | 'percent'
  | 'compact'
  | 'plain'
  | ((value: number) => string)
  | Intl.NumberFormatOptions

export interface RollingProps {
  value: number | string
  /** Number format style, custom Intl options, or formatter function. */
  format?: RollingFormat
  /** BCP 47 locale tag, e.g. 'en-US', 'en-GB', 'vi-VN'. */
  locale?: string
  /** ISO currency code used when format is 'currency' (e.g. 'USD', 'VND', 'EUR', 'GBP'). */
  currency?: string
  /** Fixed decimal places override. */
  decimals?: number
  /** Accessible label override; defaults to the single final formatted value. */
  label?: string
  className?: string
  style?: CSSProperties
}

const PLAIN_NUMBER_RE = /^[+-−]?\d+(\.\d+)?$/

function formatValue(value: number | string, format: RollingFormat, locale: string, currency: string, decimals?: number): string {
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!PLAIN_NUMBER_RE.test(trimmed)) return trimmed
    const normalized = Number(trimmed.replace('−', '-'))
    if (!Number.isFinite(normalized)) return trimmed
    return formatNumber(Object.is(normalized, -0) ? 0 : normalized, format, locale, currency, decimals)
  }
  const clean = Number.isFinite(value) ? (Object.is(value, -0) ? 0 : value) : 0
  return formatNumber(clean, format, locale, currency, decimals)
}

function formatNumber(n: number, format: RollingFormat, locale: string, currency: string, decimals?: number): string {
  if (format === 'plain') {
    return decimals !== undefined ? n.toFixed(decimals) : String(n)
  }
  if (typeof format === 'function') return format(n)
  const opts: Intl.NumberFormatOptions =
    typeof format === 'object'
      ? { ...format }
      : format === 'currency'
        ? { style: 'currency', currency }
        : format === 'percent'
          ? { style: 'percent' }
          : format === 'compact'
            ? { notation: 'compact', maximumFractionDigits: decimals ?? 1 }
            : { style: 'decimal' }
  if (decimals !== undefined) {
    opts.minimumFractionDigits = decimals
    opts.maximumFractionDigits = decimals
  }
  return new Intl.NumberFormat(locale, opts).format(n)
}

export function Rolling({ value, format = 'number', locale = 'en-US', currency = 'USD', decimals, label, className, style }: RollingProps): ReactElement {
  const written = formatValue(value, format, locale, currency, decimals), figure = <Live className={className} style={style}>{written}</Live>
  return label === undefined || label === written ? figure : <><span className="mo-sr">{label}</span><span aria-hidden="true">{figure}</span></>
}
