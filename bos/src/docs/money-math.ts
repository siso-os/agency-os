// origin: siso build (kit2-papers). Exact integer minor-unit money and tax math (BigInt half-up, no float drift).
// Country-neutral: callers supply amounts in whole minor units of their currency and decimal tax rates (e.g. 0.075).
import { digitsOf, getLocale, intlLocale } from '@siso-blocks/ui'

/** Rejects floats, NaN, Infinity, non-numbers and values outside IEEE-754 safe integers. */
export function assertSafeMoney(value: unknown, label = 'amount'): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isInteger(value) || !Number.isSafeInteger(value)) {
    throw new RangeError(`${label}: expected a safe integer minor-unit amount, got ${String(value)}`)
  }
  return value
}

/** Like assertSafeMoney, and also rejects negative amounts. */
export function assertNonNegativeMoney(value: unknown, label = 'amount'): number {
  const checked = assertSafeMoney(value, label)
  if (checked < 0) throw new RangeError(`${label}: expected a non-negative amount, got ${checked}`)
  return checked
}

export interface Rational {
  num: bigint
  den: bigint
}

/** Parses a finite non-negative decimal number (or string) into an exact fraction without binary float error. */
export function decimalToRational(value: number | string, label = 'rate'): Rational {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new RangeError(`${label}: expected a finite number, got ${String(value)}`)
    if (value < 0) throw new RangeError(`${label}: expected a non-negative value, got ${value}`)
    return decimalToRational(String(value), label)
  }
  const raw = value.trim()
  const match = raw.match(/^(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/)
  if (!match) throw new RangeError(`${label}: invalid decimal value '${value}'`)
  const whole = match[1]!
  const frac = match[2] ?? ''
  const exp = match[3] ? Number(match[3]) : 0
  if (!Number.isSafeInteger(exp)) throw new RangeError(`${label}: exponent out of range in '${value}'`)
  const digits = `${whole}${frac}`
  const scale = exp - frac.length
  if (scale >= 0) return { num: BigInt(digits) * (10n ** BigInt(scale)), den: 1n }
  return { num: BigInt(digits), den: 10n ** BigInt(-scale) }
}

/** Exact half-up division for non-negative num and positive den. */
export function divHalfUp(num: bigint, den: bigint): bigint {
  if (den <= 0n) throw new RangeError('denominator must be positive')
  if (num < 0n) throw new RangeError('numerator must be non-negative')
  return (num * 2n + den) / (2n * den)
}

/** Exact half-away-from-zero division for signed num and positive den (used for credit notes). */
export function divHalfAwayFromZero(num: bigint, den: bigint): bigint {
  if (den <= 0n) throw new RangeError('denominator must be positive')
  return num < 0n ? -divHalfUp(-num, den) : divHalfUp(num, den)
}

function toSafeNumber(value: bigint, label = 'result'): number {
  const n = Number(value)
  if (!Number.isSafeInteger(n)) throw new RangeError(`${label}: result ${value.toString()} exceeds safe integer range`)
  return n
}

/** Exact half-up percentage of a non-negative integer amount (e.g. percentage(1500, 4.1) === 62). */
export function percentage(amount: number, percent: number | string): number {
  const base = assertNonNegativeMoney(amount, 'amount')
  const { num, den } = decimalToRational(percent, 'percent')
  return toSafeNumber(divHalfUp(BigInt(base) * num, 100n * den), 'percentage')
}

export interface TaxSplit {
  net: number
  tax: number
  total: number
}

/** Adds tax on top of a non-negative net amount; net + tax === total exactly. */
export function taxFromExclusive(net: number, rate: number | string): TaxSplit {
  const n = assertNonNegativeMoney(net, 'net')
  const { num, den } = decimalToRational(rate, 'rate')
  const tax = toSafeNumber(divHalfUp(BigInt(n) * num, den), 'tax')
  const total = assertSafeMoney(n + tax, 'total')
  return { net: n, tax, total }
}

/** Extracts tax already included inside a non-negative gross amount; net + tax === total exactly. */
export function taxFromInclusive(gross: number, rate: number | string): TaxSplit {
  const g = assertNonNegativeMoney(gross, 'gross')
  const { num, den } = decimalToRational(rate, 'rate')
  const tax = num === 0n ? 0 : toSafeNumber(divHalfUp(BigInt(g) * num, den + num), 'tax')
  const net = assertSafeMoney(g - tax, 'net')
  return { net, tax, total: g }
}

/** Signed exclusive tax helper for invoices and credit notes (negative net). Always satisfies net + tax === total. */
export function signedTaxFromExclusive(net: number, rate: number | string): TaxSplit {
  const n = assertSafeMoney(net, 'net')
  if (n >= 0) return taxFromExclusive(n, rate)
  const pos = taxFromExclusive(-n, rate)
  return { net: n, tax: -pos.tax, total: -pos.total }
}

/** Signed inclusive tax helper for invoices and credit notes (negative gross). Always satisfies net + tax === total. */
export function signedTaxFromInclusive(gross: number, rate: number | string): TaxSplit {
  const g = assertSafeMoney(gross, 'gross')
  if (g >= 0) return taxFromInclusive(g, rate)
  const pos = taxFromInclusive(-g, rate)
  return { net: -pos.net, tax: -pos.tax, total: g }
}

/**
 * Allocates a non-negative integer total across weights using BigInt largest-remainder math.
 * Earlier index wins ties. Conserves sum strictly; refuses all-zero weights when total > 0.
 */
export function splitLargestRemainder(total: number, weights: readonly number[]): number[] {
  const target = assertNonNegativeMoney(total, 'total')
  if (!weights.length) {
    if (target > 0) throw new RangeError('splitLargestRemainder: cannot allocate a positive total across empty weights')
    return []
  }
  let weightSum = 0n
  const bigWeights = weights.map((w, i) => {
    const checked = assertNonNegativeMoney(w, `weights[${i}]`)
    const b = BigInt(checked)
    weightSum += b
    return b
  })
  if (weightSum === 0n) {
    if (target > 0) throw new RangeError('splitLargestRemainder: cannot allocate a positive total across all-zero weights')
    return weights.map(() => 0)
  }
  const bigTotal = BigInt(target)
  const baseShares: bigint[] = []
  const remainders: { index: number; rem: bigint }[] = []
  let allocated = 0n
  for (let i = 0; i < bigWeights.length; i++) {
    const scaled = bigTotal * bigWeights[i]!
    const share = scaled / weightSum
    const rem = scaled % weightSum
    baseShares.push(share)
    remainders.push({ index: i, rem })
    allocated += share
  }
  const leftover = Number(bigTotal - allocated)
  remainders.sort((a, b) => (a.rem > b.rem ? -1 : a.rem < b.rem ? 1 : a.index - b.index))
  for (let k = 0; k < leftover; k++) {
    const idx = remainders[k]!.index
    baseShares[idx] = baseShares[idx]! + 1n
  }
  return baseShares.map((share, i) => toSafeNumber(share, `share[${i}]`))
}

/**
 * Allocates a sequence of percentage deductions from the remaining integer balance.
 * Conserves sum(parts) + remainder === gross with no negative shares.
 */
export function splitChain(gross: number, percents: readonly (number | string)[]): { parts: number[]; remainder: number } {
  let remaining = assertNonNegativeMoney(gross, 'gross')
  const parts: number[] = []
  for (let i = 0; i < percents.length; i++) {
    const { num, den } = decimalToRational(percents[i]!, `percents[${i}]`)
    if (num > 100n * den) throw new RangeError(`percents[${i}]: cannot exceed 100%, got ${String(percents[i])}`)
    const part = toSafeNumber(divHalfUp(BigInt(remaining) * num, 100n * den), `parts[${i}]`)
    parts.push(part)
    remaining -= part
  }
  return { parts, remainder: remaining }
}

/**
 * Remaining owed derived from the current billed/amended worth minus surviving deductions and payments, plus payouts.
 * Never resets to an un-amended gross figure when a payment is removed.
 */
export function balanceOwed(input: { billed: number; paid?: number; deductions?: number; payouts?: number }): number {
  const billed = assertSafeMoney(input.billed, 'billed')
  const paid = assertNonNegativeMoney(input.paid ?? 0, 'paid')
  const deductions = assertNonNegativeMoney(input.deductions ?? 0, 'deductions')
  const payouts = assertNonNegativeMoney(input.payouts ?? 0, 'payouts')
  return assertSafeMoney(billed - deductions - paid + payouts, 'owed')
}

export interface ReversibleLine {
  id: string
  qty: number
  net: number
  discount: number
  tax: number
  commission: number
}

export interface ReversedAmounts {
  id: string
  qty: number
  net: number
  discount: number
  tax: number
  commission: number
}

/**
 * Computes exact proportional reversals for returned quantities against original booked line values,
 * tracking previously reversed totals so a full return always sums strictly to zero (no cent drift).
 */
export function proportionalReversal(
  original: ReversibleLine,
  priorReversed: Omit<ReversedAmounts, 'id'> = { qty: 0, net: 0, discount: 0, tax: 0, commission: 0 },
  returnQty: number,
): ReversedAmounts {
  const origQty = assertNonNegativeMoney(original.qty, 'original.qty')
  const prevQty = assertNonNegativeMoney(priorReversed.qty, 'priorReversed.qty')
  const retQty = assertNonNegativeMoney(returnQty, 'returnQty')
  if (prevQty + retQty > origQty) {
    throw new RangeError(`returnQty: returning ${retQty} plus prior ${prevQty} exceeds sold ${origQty} for line ${original.id}`)
  }
  const cumQty = prevQty + retQty
  const cumShare = (booked: number, prior: number, field: string): number => {
    const b = assertSafeMoney(booked, `original.${field}`)
    const p = assertSafeMoney(prior, `priorReversed.${field}`)
    if (origQty === 0) return 0
    if (cumQty === origQty) return assertSafeMoney(b - p, `reversal.${field}`)
    const targetCum = toSafeNumber(divHalfAwayFromZero(BigInt(b) * BigInt(cumQty), BigInt(origQty)), `cum.${field}`)
    return assertSafeMoney(targetCum - p, `reversal.${field}`)
  }
  return {
    id: original.id,
    qty: retQty,
    net: cumShare(original.net, priorReversed.net, 'net'),
    discount: cumShare(original.discount, priorReversed.discount, 'discount'),
    tax: cumShare(original.tax, priorReversed.tax, 'tax'),
    commission: cumShare(original.commission, priorReversed.commission, 'commission'),
  }
}

/** Decimal digits for any ISO 4217 currency code (e.g. 0 for JPY/VND, 2 for USD/GBP/EUR). */
export const currencyDigitsFor = digitsOf

const docMoneyFormatCache = new Map<string, Intl.NumberFormat>()
/** Formats whole minor units in an explicit ISO 4217 currency without assuming a country. */
export function formatDocMoney(value: number | null | undefined, currency: string, options: { sign?: boolean } = {}): string {
  if (value == null || !Number.isFinite(value)) return '—'
  const rounded = Math.round(value)
  const locale = intlLocale(getLocale())
  const code = currency.toUpperCase()
  const digits = currencyDigitsFor(code)
  const key = `${locale}|${code}`
  let fmt = docMoneyFormatCache.get(key)
  if (!fmt) {
    fmt = new Intl.NumberFormat(locale, { style: 'currency', currency: code, currencyDisplay: 'narrowSymbol', minimumFractionDigits: digits, maximumFractionDigits: digits })
    docMoneyFormatCache.set(key, fmt)
  }
  const sign = options.sign && rounded > 0 ? '+' : rounded < 0 ? '−' : ''
  return `${sign}${fmt.format(Math.abs(rounded) / 10 ** digits)}`
}

/** Parses a controlled numeric input string: empty/whitespace is null (never 0 or NaN). */
export function parseAmountInput(text: string): number | null {
  const trimmed = text.trim()
  if (trimmed === '') return null
  const cleaned = trimmed.replace(/\s+/g, '')
  if (!/^-?\d+$/.test(cleaned)) return Number.NaN
  const n = Number(cleaned)
  return Number.isSafeInteger(n) ? n : Number.NaN
}
