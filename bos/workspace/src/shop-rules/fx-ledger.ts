export type Rate = Readonly<{ rateScaled: bigint; scale: bigint }>
export type DailyRate = Rate & Readonly<{
  pair: string
  effectiveDate: string
  source: string
  recordedAt: string
}>
export type RateEntry = DailyRate & Readonly<{
  revision: number
  reason?: string
}>
export type LineOverride = Rate & Readonly<{
  lineId: string
  pair: string
  asOf: string
  actorId: string
  recordedAt: string
  reason: string
}>
export type FxLookup = Readonly<{
  lineId: string
  pair: string
  asOf: string
  maxAgeDays?: number
  override?: LineOverride
}>

function day(date: string): number {
  const ms = Date.parse(date)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(ms) ||
      new Date(ms).toISOString().slice(0, 10) !== date) throw Error("FX_INVALID_DATE")
  return ms / 86_400_000
}

function timestamp(value: string): number {
  if (!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?Z$/.test(value))
    throw Error("FX_INVALID_TIMESTAMP")
  day(value.slice(0, 10))
  return Date.parse(value)
}

function checkPair(pair: string) {
  if (!/^[A-Z]{3}\/[A-Z]{3}$/.test(pair) || pair.slice(0, 3) === pair.slice(4))
    throw Error("FX_INVALID_PAIR")
}

function checkRate(rateScaled: bigint, scale: bigint) {
  if (typeof rateScaled !== "bigint" || typeof scale !== "bigint" || rateScaled <= 0n || scale <= 0n)
    throw Error("FX_INVALID_RATE")
}

/** Nearest integer, ties to even. The denominator is the scale itself (e.g. 10000n). */
export function convertMinorUnits(amountMinor: bigint, rateScaled: bigint, scale: bigint): bigint {
  checkRate(rateScaled, scale)
  const product = amountMinor * rateScaled
  const absolute = product < 0n ? -product : product
  const whole = absolute / scale
  const twiceRemainder = 2n * (absolute % scale)
  const up = twiceRemainder > scale || (twiceRemainder === scale && whole % 2n === 1n)
  const rounded = up ? whole + 1n : whole
  return product < 0n ? -rounded : rounded
}

export class FxLedger {
  #entries: RateEntry[] = []

  get entries(): readonly RateEntry[] {
    return Object.freeze([...this.#entries])
  }

  append(rate: DailyRate, correction?: { supersedes: RateEntry; reason: string }): RateEntry {
    const { pair, effectiveDate, source, recordedAt, rateScaled, scale } = rate
    checkPair(pair)
    day(effectiveDate)
    checkRate(rateScaled, scale)
    const recorded = timestamp(recordedAt)
    if (!source.trim()) throw Error("FX_SOURCE_REQUIRED")
    const prior = this.#entries.findLast(r => r.pair === pair && r.effectiveDate === effectiveDate)
    if (prior && !correction) throw Error("FX_RATE_DUPLICATE")
    if (correction && (!prior || prior !== correction.supersedes || !correction.reason.trim() ||
        recorded < timestamp(prior.recordedAt))) throw Error("FX_INVALID_CORRECTION")

    const entry = Object.freeze({
      pair, effectiveDate, source, recordedAt, rateScaled, scale,
      revision: (prior?.revision ?? 0) + 1,
      ...(correction && { reason: correction.reason.trim() }),
    })
    this.#entries.push(entry)
    return entry
  }

  lookup({ lineId, pair, asOf, maxAgeDays = 7, override }: FxLookup): RateEntry | LineOverride {
    checkPair(pair)
    const today = day(asOf)
    if (!lineId.trim() || !Number.isSafeInteger(maxAgeDays) || maxAgeDays < 0)
      throw Error("FX_INVALID_LOOKUP")
    if (override !== undefined) {
      if (override.lineId !== lineId || override.pair !== pair || override.asOf !== asOf ||
          !override.actorId.trim() || !override.reason.trim()) throw Error("FX_INVALID_OVERRIDE")
      checkRate(override.rateScaled, override.scale)
      timestamp(override.recordedAt)
      return Object.freeze({ ...override })
    }
    let selected: RateEntry | undefined
    for (const entry of this.#entries) {
      if (entry.pair === pair && entry.effectiveDate <= asOf &&
          (!selected || entry.effectiveDate >= selected.effectiveDate)) selected = entry
    }
    if (!selected) throw Error("FX_RATE_MISSING")
    if (today - day(selected.effectiveDate) > maxAgeDays) throw Error("FX_RATE_STALE")
    return selected
  }
}
