// Exact integer rational FX resolution, freshness enforcement, and deterministic rounding.
import {
  RevshareError,
  type AppliedFxRate,
  type FxFreshnessPolicy,
  type FxQuote,
  type RoundingMode,
} from './model.ts'

const ISO_CURRENCIES = new Set<string>(Intl.supportedValuesOf('currency'))
const MAX_SIGNED_INT64 = (1n << 63n) - 1n
const VALID_ROUNDING = new Set<RoundingMode>(['half_even', 'half_up', 'floor'])

export function assertClockMs(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new RevshareError('INVALID_CLOCK', `${field} must be a non-negative safe integer timestamp in ms`)
  }
  return value
}

export function assertCurrency(code: unknown, field = 'currency'): string {
  if (typeof code !== 'string' || !ISO_CURRENCIES.has(code)) {
    throw new RevshareError('INVALID_CURRENCY', `${field} must be a valid ISO 4217 currency code`)
  }
  return code
}

export function assertNonNegativeMinor(value: unknown, field = 'amountMinor'): bigint {
  if (typeof value !== 'bigint' || value < 0n || value > MAX_SIGNED_INT64) {
    throw new RevshareError(
      'INVALID_MONEY',
      `${field} must be a non-negative integer bigint within signed 64-bit bounds`,
    )
  }
  return value
}

export function assertRoundingMode(mode: RoundingMode | undefined): RoundingMode {
  const chosen = mode ?? 'half_even'
  if (!VALID_ROUNDING.has(chosen)) {
    throw new RevshareError('INVALID_FX_POLICY', `unsupported roundingMode "${String(chosen)}"`)
  }
  return chosen
}

export function validateFxPolicy(policy: FxFreshnessPolicy): {
  readonly maxAgeMs: number
  readonly roundingMode: RoundingMode
} {
  if (!policy || typeof policy !== 'object') {
    throw new RevshareError('INVALID_FX_POLICY', 'fxPolicy is required')
  }
  if (typeof policy.maxAgeMs !== 'number' || !Number.isSafeInteger(policy.maxAgeMs) || policy.maxAgeMs < 0) {
    throw new RevshareError('INVALID_FX_POLICY', 'fxPolicy.maxAgeMs must be a non-negative safe integer')
  }
  const roundingMode = assertRoundingMode(policy.roundingMode)
  return Object.freeze({ maxAgeMs: policy.maxAgeMs, roundingMode })
}

/**
 * Exact arbitrary-precision integer division with deterministic rounding.
 * `numerator` must be non-negative; `denominator` must be strictly positive.
 */
export function divideRoundBigInt(
  numerator: bigint,
  denominator: bigint,
  mode: RoundingMode = 'half_even',
): bigint {
  if (typeof numerator !== 'bigint' || typeof denominator !== 'bigint') {
    throw new RevshareError('INVALID_MONEY', 'numerator and denominator must be bigints')
  }
  if (denominator <= 0n) {
    throw new RevshareError('FX_RATE_NON_POSITIVE', 'denominator must be strictly positive')
  }
  if (numerator < 0n) {
    throw new RevshareError('INVALID_MONEY', 'numerator must be non-negative')
  }
  const whole = numerator / denominator
  const remainder = numerator % denominator
  if (remainder === 0n || mode === 'floor') {
    return whole
  }
  const twiceRemainder = remainder * 2n
  if (mode === 'half_up') {
    return twiceRemainder >= denominator ? whole + 1n : whole
  }
  // half_even (banker's rounding)
  if (twiceRemainder > denominator) return whole + 1n
  if (twiceRemainder < denominator) return whole
  return whole % 2n === 1n ? whole + 1n : whole
}

/**
 * Validates one FX quote structurally (currencies, distinct pair, positive rational ratio, timestamp).
 */
export function validateFxQuote(quote: FxQuote): FxQuote {
  if (!quote || typeof quote !== 'object') {
    throw new RevshareError('FX_RATE_MISSING', 'FX quote must be an object')
  }
  if (typeof quote.quoteId !== 'string' || quote.quoteId.trim().length === 0 || quote.quoteId.length > 128) {
    throw new RevshareError('INVALID_INPUT', 'fxQuote.quoteId must be a non-empty string')
  }
  if (typeof quote.source !== 'string' || quote.source.trim().length === 0 || quote.source.length > 128) {
    throw new RevshareError('INVALID_INPUT', 'fxQuote.source must be a non-empty string')
  }
  const baseCurrency = assertCurrency(quote.baseCurrency, 'fxQuote.baseCurrency')
  const quoteCurrency = assertCurrency(quote.quoteCurrency, 'fxQuote.quoteCurrency')
  if (baseCurrency === quoteCurrency) {
    throw new RevshareError(
      'FX_CURRENCY_MISMATCH',
      `FX quote "${quote.quoteId}" has identical base and quote currency (${baseCurrency})`,
    )
  }
  if (
    typeof quote.rateNumerator !== 'bigint' ||
    typeof quote.rateDenominator !== 'bigint' ||
    quote.rateNumerator <= 0n ||
    quote.rateDenominator <= 0n
  ) {
    throw new RevshareError(
      'FX_RATE_NON_POSITIVE',
      `FX quote "${quote.quoteId}" must have strictly positive bigint rateNumerator and rateDenominator`,
    )
  }
  const asOfMs = assertClockMs(quote.asOfMs, 'fxQuote.asOfMs')
  return Object.freeze({
    quoteId: quote.quoteId.trim(),
    baseCurrency,
    quoteCurrency,
    rateNumerator: quote.rateNumerator,
    rateDenominator: quote.rateDenominator,
    asOfMs,
    source: quote.source.trim(),
  })
}

/**
 * Resolves the required FX rate for converting `baseCurrency -> quoteCurrency` at `issuedAtMs`.
 * Fails closed when quotes are missing, currency-mismatched, non-positive, future-dated,
 * ambiguous at the same timestamp, or strictly older than `maxAgeMs`.
 */
export function resolveFxRate(
  quotes: readonly FxQuote[],
  baseCurrency: string,
  quoteCurrency: string,
  issuedAtMs: number,
  maxAgeMs: number,
): AppliedFxRate {
  assertCurrency(baseCurrency, 'baseCurrency')
  assertCurrency(quoteCurrency, 'quoteCurrency')
  assertClockMs(issuedAtMs, 'issuedAtMs')

  if (baseCurrency === quoteCurrency) {
    return Object.freeze({ kind: 'identity', currency: baseCurrency })
  }

  if (!Array.isArray(quotes) || quotes.length === 0) {
    throw new RevshareError(
      'FX_RATE_MISSING',
      `missing FX quote for ${baseCurrency}/${quoteCurrency}`,
    )
  }

  const matching: FxQuote[] = []
  for (const raw of quotes) {
    if (raw && raw.baseCurrency === baseCurrency && raw.quoteCurrency === quoteCurrency) {
      matching.push(validateFxQuote(raw))
    }
  }

  if (matching.length === 0) {
    throw new RevshareError(
      'FX_CURRENCY_MISMATCH',
      `no FX quote matches required pair ${baseCurrency}/${quoteCurrency}`,
    )
  }

  const eligible = matching.filter((q) => q.asOfMs <= issuedAtMs)
  if (eligible.length === 0) {
    throw new RevshareError(
      'FX_QUOTE_IN_FUTURE',
      `all FX quotes for ${baseCurrency}/${quoteCurrency} are dated after issuedAtMs (${issuedAtMs})`,
    )
  }

  let latestAsOf = -1
  for (const q of eligible) {
    if (q.asOfMs > latestAsOf) latestAsOf = q.asOfMs
  }
  const atLatest = eligible.filter((q) => q.asOfMs === latestAsOf)
  const chosen = atLatest[0]!
  for (const other of atLatest.slice(1)) {
    if (
      chosen.rateNumerator * other.rateDenominator !==
      other.rateNumerator * chosen.rateDenominator
    ) {
      throw new RevshareError(
        'FX_QUOTE_AMBIGUOUS',
        `conflicting FX quotes for ${baseCurrency}/${quoteCurrency} at asOfMs=${latestAsOf}`,
      )
    }
  }

  const ageMs = issuedAtMs - chosen.asOfMs
  if (ageMs > maxAgeMs) {
    throw new RevshareError(
      'FX_RATE_STALE',
      `FX quote "${chosen.quoteId}" for ${baseCurrency}/${quoteCurrency} is ${ageMs}ms old (maxAgeMs=${maxAgeMs})`,
    )
  }

  return Object.freeze({
    kind: 'quoted',
    quoteId: chosen.quoteId,
    baseCurrency: chosen.baseCurrency,
    quoteCurrency: chosen.quoteCurrency,
    rateNumerator: chosen.rateNumerator,
    rateDenominator: chosen.rateDenominator,
    asOfMs: chosen.asOfMs,
    ageMs,
    source: chosen.source,
  })
}

export function convertAmountMinor(
  sourceAmountMinor: bigint,
  fx: AppliedFxRate,
  mode: RoundingMode = 'half_even',
): bigint {
  assertNonNegativeMinor(sourceAmountMinor, 'sourceAmountMinor')
  if (fx.kind === 'identity') {
    return sourceAmountMinor
  }
  const converted = divideRoundBigInt(
    sourceAmountMinor * fx.rateNumerator,
    fx.rateDenominator,
    mode,
  )
  return assertNonNegativeMinor(converted, 'convertedGrossMinor')
}
