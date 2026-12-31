/** Round the ratio straight to the nearest step. A halfway value goes to the even step. */
export function nearest(numerator: bigint, denominator: bigint, step = 1): number {
  if (!Number.isSafeInteger(step) || step < 1 || denominator <= 0n) throw new RangeError('step')
  const unit = denominator * BigInt(step), value = numerator < 0n ? -numerator : numerator
  const whole = value / unit, twice = (value % unit) * 2n
  const result = Number((whole + (twice > unit || (twice === unit && whole % 2n) ? 1n : 0n)) * BigInt(step))
  return numerator < 0n ? -result : result
}

export function discounted(cents: number, percent: number, whole: boolean) {
  if (!Number.isSafeInteger(cents) || !Number.isFinite(percent)) return NaN
  const n = BigInt(cents) * BigInt(Math.round((100 - percent) * 1e6))
  return nearest(n, 100_000_000n, whole && n >= 10_000n * 100_000_000n ? 1000 : 1)
}
