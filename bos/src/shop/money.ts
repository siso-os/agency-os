// Exact integer minor-unit money math for shop rules, built on bos/src/docs/money-math.ts (BigInt half-up, no float drift).
import {
  assertSafeMoney,
  decimalToRational,
  divHalfAwayFromZero,
  divHalfUp,
  signedTaxFromExclusive,
  signedTaxFromInclusive,
} from '../docs/money-math.ts'

/** Converts a percentage number (e.g. 7.5 for 7.5%) to an exact decimal rate string ("0.075") without float division. */
function pctToRate(ratePct: number): string {
  const { num, den } = decimalToRational(ratePct, 'ratePct')
  let scale = 2
  let d = den
  while (d > 1n) {
    d /= 10n
    scale += 1
  }
  const digits = num.toString().padStart(scale + 1, '0')
  return `${digits.slice(0, -scale)}.${digits.slice(-scale)}`
}

/** Round a finite number to the nearest integer using exact BigInt half-away-from-zero. */
export function roundHalfUp(value: number): number {
  if (!Number.isFinite(value)) return 0
  if (Number.isInteger(value)) return value === 0 ? 0 : value
  const { num, den } = decimalToRational(Math.abs(value), 'value')
  const rounded = divHalfAwayFromZero(value < 0 ? -num : num, den)
  return assertSafeMoney(Number(rounded), 'roundHalfUp')
}

/** Sum integer minor units safely without float drift. */
export function sumMinor(values: readonly number[]): number {
  let total = 0n
  for (const v of values) total += BigInt(roundHalfUp(v))
  return assertSafeMoney(Number(total), 'sumMinor')
}

/** Multiply a minor-unit price by a possibly fractional quantity (e.g. 1.5 kg), rounded half-up via BigInt. */
export function lineMinor(qty: number, unitPriceMinor: number, discountMinor = 0): number {
  if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(unitPriceMinor)) return 0
  const unit = roundHalfUp(unitPriceMinor)
  if (unit <= 0) return 0
  const { num, den } = decimalToRational(qty, 'qty')
  const gross = assertSafeMoney(Number(divHalfUp(BigInt(unit) * num, den)), 'lineMinor')
  const disc = Math.max(0, roundHalfUp(discountMinor))
  return Math.max(0, gross - disc)
}

/** Split tax out of a tax-inclusive minor-unit total using exact BigInt half-up rounding: net + tax === total always holds. */
export function splitTax(totalMinor: number, ratePct: number): { net: number; tax: number } {
  const total = roundHalfUp(totalMinor)
  if (!Number.isFinite(ratePct) || ratePct <= 0) return { net: total, tax: 0 }
  const { net, tax } = signedTaxFromInclusive(total, pctToRate(ratePct))
  return { net, tax }
}

/** Add tax on top of a tax-exclusive minor-unit base using exact BigInt half-up rounding. */
export function addTax(netMinor: number, ratePct: number): { net: number; tax: number; total: number } {
  const net = roundHalfUp(netMinor)
  if (!Number.isFinite(ratePct) || ratePct <= 0) return { net, tax: 0, total: net }
  return signedTaxFromExclusive(net, pctToRate(ratePct))
}

/** Compute margin as a ratio (0..1, or negative on loss), or null when cost is missing or price is 0. */
export function marginRatio(priceMinor: number, costMinor: number | null | undefined): number | null {
  if (costMinor == null || !Number.isFinite(costMinor) || !Number.isFinite(priceMinor)) return null
  if (priceMinor === 0) return costMinor > 0 ? -1 : 0
  return (priceMinor - costMinor) / Math.abs(priceMinor)
}
