// origin: siso build (kit2-money). Exact integer minor-unit arithmetic for Agency OS money parts.
// All money values are whole minor units (safe integers). Products, rates, tax, splits and ratios run in BigInt
// with half-up rounding (half away from zero), never through floating-point multiplication or rounding.
// Invalid inputs (NaN, Infinity, non-integers, unsafe integers, negative amounts where disallowed, bad rates) throw RangeError.

import { digitsOf } from '@siso-blocks/ui/region'

const PLAIN_DECIMAL = /^(-)?(\d+)(?:\.(\d+))?$/
const CURRENCY_CODE = /^[A-Z]{3}$/
const DEFAULT_MAX_RATE_DECIMALS = 10
const MIN_SAFE = BigInt(Number.MIN_SAFE_INTEGER)
const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER)

export interface MinorOptions {
  /** Allow negative minor-unit values (refunds, credit notes, losses). Defaults to false. */
  allowNegative?: boolean
  /** Field label used in thrown error messages. */
  name?: string
}

export interface DecimalOptions {
  /** Maximum fraction digits allowed after trimming trailing zeros. Defaults to 10. */
  maxDecimals?: number
  /** Allow negative values. Defaults to false. */
  allowNegative?: boolean
  /** Field label used in thrown error messages. */
  name?: string
}

export interface ParsedDecimal {
  /** Unscaled signed integer value (e.g. "0.785" -> 785n). */
  value: bigint
  /** Power of 10 denominator (e.g. "0.785" -> 1000n). */
  scale: bigint
  /** Number of fraction digits preserved after parsing. */
  decimals: number
}

/** Converts a BigInt back to a JS safe integer, throwing RangeError on overflow instead of rounding. */
export function safeInt(value: bigint, name = 'amount'): number {
  if (value < MIN_SAFE || value > MAX_SAFE) {
    throw new RangeError(`${name}: ${value.toString()} is outside safe integer range`)
  }
  return Number(value)
}

/** Validates that a number is a finite safe integer in minor units. */
export function assertMinor(value: number, opts: MinorOptions = {}): number {
  const { allowNegative = false, name = 'amount' } = opts
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${name}: must be a finite integer, got ${String(value)}`)
  }
  if (!Number.isInteger(value)) {
    throw new RangeError(`${name}: must be a whole minor-unit integer, got ${String(value)}`)
  }
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${name}: ${String(value)} is outside safe integer range`)
  }
  if (!allowNegative && value < 0) {
    throw new RangeError(`${name}: negative amount ${String(value)} is not allowed`)
  }
  return value === 0 ? 0 : value
}

/** Number of minor-unit decimal digits for an ISO 4217 currency code (VND/JPY 0, USD/GBP/EUR 2, KWD/BHD 3). */
export function minorDigits(currency: string): number {
  const code = currency.trim().toUpperCase()
  if (!CURRENCY_CODE.test(code)) {
    throw new RangeError(`currency: invalid ISO 4217 code "${currency}"`)
  }
  return digitsOf(code)
}

/** Expands a finite JS number to plain decimal text without scientific notation (e.g. 1e-7 -> "0.0000001"). */
function numberToPlainDecimal(n: number, name: string): string {
  if (!Number.isFinite(n)) throw new RangeError(`${name}: must be finite, got ${String(n)}`)
  const text = String(n)
  const exp = /^(-)?(\d+)(?:\.(\d+))?[eE]([+-]?\d+)$/.exec(text)
  if (!exp) return text
  const sign = exp[1] ?? ''
  const intPart = exp[2]!
  const fracPart = exp[3] ?? ''
  const power = Number(exp[4])
  const digits = intPart + fracPart
  const dot = intPart.length + power
  if (dot <= 0) return `${sign}0.${'0'.repeat(-dot)}${digits}`
  if (dot >= digits.length) return `${sign}${digits}${'0'.repeat(dot - digits.length)}`
  return `${sign}${digits.slice(0, dot)}.${digits.slice(dot)}`
}

/**
 * Parses a decimal rate, factor, or major-unit amount into an exact BigInt numerator and power-of-10 scale.
 * Refuses NaN, Infinity, scientific notation strings, blank text, non-digits, negatives (unless allowed),
 * and non-zero fraction digits beyond `maxDecimals`.
 */
export function parseDecimal(input: string | number, opts: DecimalOptions = {}): ParsedDecimal {
  const { maxDecimals = DEFAULT_MAX_RATE_DECIMALS, allowNegative = false, name = 'decimal' } = opts
  if (!Number.isInteger(maxDecimals) || maxDecimals < 0) {
    throw new RangeError(`${name}: maxDecimals must be a non-negative integer`)
  }
  const raw = typeof input === 'number' ? numberToPlainDecimal(input, name) : typeof input === 'string' ? input.trim() : ''
  const m = PLAIN_DECIMAL.exec(raw)
  if (!m) throw new RangeError(`${name}: invalid decimal "${String(input)}"`)
  const negative = Boolean(m[1])
  const intPart = m[2]!
  const fracRaw = m[3] ?? ''
  const fracTrimmed = fracRaw.replace(/0+$/, '')
  if (fracTrimmed.length > maxDecimals) {
    throw new RangeError(`${name}: too many decimal digits in "${raw}" (max ${maxDecimals})`)
  }
  const rawValue = BigInt(intPart + fracTrimmed)
  if (negative && !allowNegative && rawValue !== 0n) {
    throw new RangeError(`${name}: negative value "${raw}" is not allowed`)
  }
  const value = negative && rawValue !== 0n ? -rawValue : rawValue
  const decimals = fracTrimmed.length
  return { value, scale: 10n ** BigInt(decimals), decimals }
}

/** Formats a decimal rate as plain text with no trailing zeros and no scientific notation (max 10 fraction digits). */
export function formatRate(rate: string | number, maxDecimals = DEFAULT_MAX_RATE_DECIMALS): string {
  const parsed = parseDecimal(rate, { maxDecimals, allowNegative: false, name: 'rate' })
  if (parsed.decimals === 0) return parsed.value.toString()
  const digits = parsed.value.toString().padStart(parsed.decimals + 1, '0')
  const whole = digits.slice(0, -parsed.decimals)
  const frac = digits.slice(-parsed.decimals).replace(/0+$/, '')
  return frac ? `${whole}.${frac}` : whole
}

/** Exact integer division with half-up rounding (half away from zero). Refuses division by zero. */
export function roundHalfUpDiv(numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) throw new RangeError('division by zero')
  const negative = (numerator < 0n) !== (denominator < 0n)
  const an = numerator < 0n ? -numerator : numerator
  const ad = denominator < 0n ? -denominator : denominator
  const q = (an * 2n + ad) / (ad * 2n)
  return negative && q !== 0n ? -q : q
}

/** Sums an array of minor-unit integers in BigInt and checks safe-integer bounds. */
export function sumMinor(values: readonly number[], opts: MinorOptions = {}): number {
  let total = 0n
  for (let i = 0; i < values.length; i++) {
    total += BigInt(assertMinor(values[i]!, { allowNegative: opts.allowNegative, name: opts.name ? `${opts.name}[${i}]` : `values[${i}]` }))
  }
  return safeInt(total, opts.name ?? 'sum')
}

/** Adds minor-unit integers exactly (throws on overflow or invalid input). */
export function addMinor(a: number, b: number, opts: MinorOptions = {}): number {
  return safeInt(BigInt(assertMinor(a, opts)) + BigInt(assertMinor(b, opts)), opts.name ?? 'sum')
}

/** Subtracts two minor-unit integers exactly. Allows a negative result only when `allowNegative` is true. */
export function subMinor(a: number, b: number, opts: MinorOptions = {}): number {
  const result = BigInt(assertMinor(a, { allowNegative: opts.allowNegative, name: 'a' })) - BigInt(assertMinor(b, { allowNegative: opts.allowNegative, name: 'b' }))
  if (!opts.allowNegative && result < 0n) {
    throw new RangeError(`${opts.name ?? 'difference'}: result ${result.toString()} is negative`)
  }
  return safeInt(result, opts.name ?? 'difference')
}

/** Multiplies an integer minor-unit amount by a non-negative decimal rate/factor with BigInt half-up rounding. */
export function mulRate(amountMinor: number, rate: string | number, opts: DecimalOptions = {}): number {
  const { allowNegative = false, maxDecimals = DEFAULT_MAX_RATE_DECIMALS, name = 'amount' } = opts
  const amount = BigInt(assertMinor(amountMinor, { allowNegative, name }))
  const factor = parseDecimal(rate, { maxDecimals, allowNegative: false, name: 'rate' })
  return safeInt(roundHalfUpDiv(amount * factor.value, factor.scale), name)
}

/** Computes tax/VAT in integer minor units from a base minor-unit amount and decimal rate (e.g. "0.08" or 0.1). */
export function taxMinor(baseMinor: number, rate: string | number, opts: DecimalOptions = {}): number {
  return mulRate(baseMinor, rate, { allowNegative: opts.allowNegative, maxDecimals: opts.maxDecimals, name: opts.name ?? 'tax' })
}

/**
 * Parses a major-unit decimal amount (e.g. "12.50" USD, "1000" VND, "1.250" KWD) into exact minor units.
 * Refuses more non-zero fraction digits than the currency has, so nothing is silently rounded away.
 */
export function parseMajorToMinor(amount: string | number, currency: string, opts: MinorOptions = {}): number {
  const digits = minorDigits(currency)
  const parsed = parseDecimal(amount, { maxDecimals: digits, allowNegative: opts.allowNegative, name: opts.name ?? 'amount' })
  const scaleUp = 10n ** BigInt(digits - parsed.decimals)
  return safeInt(parsed.value * scaleUp, opts.name ?? 'amount')
}

/**
 * Converts integer minor units of `fromCurrency` into integer minor units of `toCurrency` using `rate`
 * (units of `toCurrency` per 1 major unit of `fromCurrency`, up to 10 fraction digits).
 * When `fromCurrency` and `toCurrency` match, no conversion or rounding occurs.
 */
export function convertCurrency(
  amountMinor: number,
  fromCurrency: string,
  toCurrency: string,
  rate: string | number,
  opts: DecimalOptions = {},
): number {
  const from = fromCurrency.trim().toUpperCase()
  const to = toCurrency.trim().toUpperCase()
  const fromDigits = minorDigits(from)
  const toDigits = minorDigits(to)
  const validated = assertMinor(amountMinor, { allowNegative: opts.allowNegative, name: opts.name ?? 'amount' })
  if (from === to) return validated
  const parsedRate = parseDecimal(rate, { maxDecimals: opts.maxDecimals ?? DEFAULT_MAX_RATE_DECIMALS, allowNegative: false, name: 'rate' })
  if (parsedRate.value <= 0n) throw new RangeError(`rate: must be positive, got "${String(rate)}"`)
  const numerator = BigInt(validated) * parsedRate.value * 10n ** BigInt(toDigits)
  const denominator = 10n ** BigInt(fromDigits) * parsedRate.scale
  return safeInt(roundHalfUpDiv(numerator, denominator), opts.name ?? 'converted')
}

/** Splits an integer minor-unit amount evenly across `parts`, placing remainder units on the first shares. */
export function splitMinor(totalMinor: number, parts: number, opts: MinorOptions = {}): number[] {
  const total = BigInt(assertMinor(totalMinor, { allowNegative: opts.allowNegative, name: opts.name ?? 'total' }))
  if (typeof parts !== 'number' || !Number.isSafeInteger(parts) || parts < 1) {
    throw new RangeError(`parts: must be a positive safe integer, got ${String(parts)}`)
  }
  const count = BigInt(parts)
  const base = total / count
  const rem = total % count
  const step = rem > 0n ? 1n : -1n
  const remCount = rem < 0n ? -rem : rem
  const out: number[] = []
  for (let i = 0n; i < count; i++) {
    out.push(safeInt(i < remCount ? base + step : base, `shares[${i.toString()}]`))
  }
  return out
}

/**
 * Allocates an integer minor-unit amount proportionally by non-negative integer weights using the largest-remainder
 * method so the shares always sum back to `totalMinor` exactly.
 */
export function allocateMinor(totalMinor: number, weights: readonly number[], opts: MinorOptions = {}): number[] {
  const total = BigInt(assertMinor(totalMinor, { allowNegative: opts.allowNegative, name: opts.name ?? 'total' }))
  if (!weights.length) throw new RangeError('weights: must not be empty')
  const bigWeights: bigint[] = []
  let weightSum = 0n
  for (let i = 0; i < weights.length; i++) {
    const w = weights[i]!
    if (typeof w !== 'number' || !Number.isSafeInteger(w) || w < 0) {
      throw new RangeError(`weights[${i}]: must be a non-negative safe integer, got ${String(w)}`)
    }
    const bw = BigInt(w)
    bigWeights.push(bw)
    weightSum += bw
  }
  if (weightSum === 0n) throw new RangeError('weights: sum must be positive')
  const negative = total < 0n
  const absTotal = negative ? -total : total
  const shares: bigint[] = []
  const remainders: Array<{ index: number; rem: bigint }> = []
  let assigned = 0n
  for (let i = 0; i < bigWeights.length; i++) {
    const num = absTotal * bigWeights[i]!
    const share = num / weightSum
    shares.push(share)
    assigned += share
    remainders.push({ index: i, rem: num % weightSum })
  }
  remainders.sort((a, b) => (b.rem > a.rem ? 1 : b.rem < a.rem ? -1 : a.index - b.index))
  let left = absTotal - assigned
  for (let i = 0; left > 0n && i < remainders.length; i++) {
    shares[remainders[i]!.index]! += 1n
    left -= 1n
  }
  return shares.map((s, i) => safeInt(negative && s !== 0n ? -s : s, `shares[${i}]`))
}

/**
 * Exact ratio in integer basis points (10000 = 100%, 150 = 1.5%), half-up rounded in BigInt.
 * Returns null when `whole` is 0.
 */
export function percentBps(part: number, whole: number): number | null {
  const p = BigInt(assertMinor(part, { allowNegative: true, name: 'part' }))
  const w = BigInt(assertMinor(whole, { allowNegative: true, name: 'whole' }))
  if (w === 0n) return null
  return safeInt(roundHalfUpDiv(p * 10_000n, w), 'percentBps')
}

/** Exact integer percentage (0..100+ rounded half-up in BigInt). Returns null when `whole` is 0. */
export function percentInt(part: number, whole: number): number | null {
  const p = BigInt(assertMinor(part, { allowNegative: true, name: 'part' }))
  const w = BigInt(assertMinor(whole, { allowNegative: true, name: 'whole' }))
  if (w === 0n) return null
  return safeInt(roundHalfUpDiv(p * 100n, w), 'percentInt')
}

/** Exact check: is `part / whole < target` without float division drift? (target is a fraction like 0.15). */
export function isRatioBelow(part: number, whole: number, target: string | number): boolean {
  const p = BigInt(assertMinor(part, { allowNegative: true, name: 'part' }))
  const w = BigInt(assertMinor(whole, { allowNegative: true, name: 'whole' }))
  if (w <= 0n) throw new RangeError(`whole: must be positive, got ${String(whole)}`)
  const t = parseDecimal(target, { allowNegative: true, name: 'target' })
  return p * t.scale < t.value * w
}
