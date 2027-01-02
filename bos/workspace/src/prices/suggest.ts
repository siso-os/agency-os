// Pure price-suggestion engine combining cost/margin floors with comparable rival prices.
// Exact integer minor-unit arithmetic only (BigInt for ceilings and ratios); never fabricates 0 cost.

export type SuggestionReason =
  | 'below_margin_floor'
  | 'rival_below_floor'
  | 'overpriced_vs_rival'
  | 'missing_cost'
  | 'underpriced_vs_rival'

export type SuggestionAction =
  | 'raise_to_floor'
  | 'hold_floor'
  | 'match_rival'
  | 'review_cost'
  | 'raise_toward_rival'

export type SuggestionStatus = 'pending' | 'applied' | 'dismissed'
export type FloorSource = 'product' | 'category' | 'default' | 'custom'

export const DEFAULT_FLOOR_BPS = 1500
export const DEFAULT_OVERPRICED_BPS = 500
export const DEFAULT_UNDERPRICED_BPS = 1000
export const DEFAULT_OUTLIER_PCT = 50
export const MAX_BPS = 50_000

export const SUGGESTION_REASONS: readonly SuggestionReason[] = [
  'below_margin_floor',
  'rival_below_floor',
  'overpriced_vs_rival',
  'missing_cost',
  'underpriced_vs_rival',
]

const REASON_PRIORITY: Record<SuggestionReason, number> = {
  below_margin_floor: 0,
  rival_below_floor: 1,
  overpriced_vs_rival: 2,
  missing_cost: 3,
  underpriced_vs_rival: 4,
}

export interface RivalQuote {
  shop: string
  cents: number
  currency: string
  at: number
  url?: string
}

export interface SuggestionInput {
  row: string
  table: string
  name: string
  code: string
  currency: string
  /** Current selling price in exact integer minor units, or null when unset. */
  currentPrice: number | null
  /** Buying/landed cost in exact integer minor units, or null when missing. Never treated as 0. */
  cost: number | null
  /** Target minimum markup over cost in basis points (100 bps = 1%). */
  floorBps: number
  floorSource?: FloorSource
  /** Optional static per-product minimum price in integer minor units (`row.priceRule.floor`). */
  staticFloor?: number | null
  /** Fresh comparable rival quotes. */
  rivals: readonly RivalQuote[]
}

export interface SuggestionOptions {
  /** Exceed lowest rival by strictly more than this bps to suggest matching (default 500 = 5%). */
  overpricedBps?: number
  /** Below lowest rival by strictly more than this bps to signal underpriced (default 1000 = 10%). */
  underpricedBps?: number
  /** Optional integer minor units to undercut lowest rival by (default 0, always clamped >= floor). */
  undercutMinor?: number
  /** Optional override of target margin floor in basis points (integer 0..50000). */
  floorBpsOverride?: number
  /** Exclude rival quotes deviating >= outlierPct% from median when >= 3 rivals (default 50). */
  outlierPct?: number
}

export interface RivalSummary {
  count: number
  min: number | null
  minShop: string | null
  median: number | null
  max: number | null
  latestAt: number | null
}

export interface PriceSuggestion {
  row: string
  table: string
  name: string
  code: string
  currency: string
  reason: SuggestionReason
  action: SuggestionAction
  status: SuggestionStatus
  fingerprint: string
  currentPrice: number | null
  cost: number | null
  /** Gross margin of currentPrice: round((sell - cost) * 10000 / sell), or null. */
  currentMarginBps: number | null
  /** Gross margin of suggestedPrice: round((suggested - cost) * 10000 / suggested), or null. */
  suggestedMarginBps: number | null
  /** Target minimum markup over cost in basis points. */
  floorBps: number
  floorSource: FloorSource
  /** Exact ceil(cost * (10000 + floorBps) / 10000), or null when cost is missing. */
  marginFloor: number | null
  /** Effective minimum price = max(marginFloor, staticFloor), or null. */
  floorPrice: number | null
  rivalCount: number
  rivalMin: number | null
  rivalMinShop: string | null
  rivalMedian: number | null
  rivalMax: number | null
  rivalLatestAt: number | null
  rivalBelowFloor: boolean
  /** Suggested sell price in exact integer minor units, or null when cost must be reviewed first. Never < floorPrice. */
  suggestedPrice: number | null
  /** Exact integer delta (suggestedPrice - currentPrice), or null. */
  deltaMinor: number | null
  /** Gap vs lowest rival in bps: round((current - rivalMin) * 10000 / rivalMin), or null. */
  gapVsRivalBps: number | null
}

export interface SuggestionSummary {
  total: number
  byReason: Record<SuggestionReason, number>
}

const isPositiveInt = (n: unknown): n is number =>
  typeof n === 'number' && Number.isSafeInteger(n) && n > 0

const isNonNegativeInt = (n: unknown): n is number =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= 0

const clampBps = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= MAX_BPS ? value : fallback

const shopKey = (shop: string): string => shop.trim().toLowerCase().replace(/^www\./, '')

/** Exact ceiling of `cost * (10000 + floorBps) / 10000` in integer minor units. */
export function computeMarginFloor(costMinor: number, floorBps: number): number {
  if (!isPositiveInt(costMinor)) throw new RangeError('costMinor must be a positive safe integer')
  if (!isNonNegativeInt(floorBps) || floorBps > MAX_BPS) throw new RangeError('floorBps must be an integer in 0..50000')
  const num = BigInt(costMinor) * (10_000n + BigInt(floorBps))
  return Number((num + 9_999n) / 10_000n)
}

/** Exact integer rounded gross margin in bps: round((sell - cost) * 10000 / sell). */
export function computeGrossMarginBps(sellMinor: number | null, costMinor: number | null): number | null {
  if (!isPositiveInt(sellMinor) || !isPositiveInt(costMinor)) return null
  const num = BigInt(sellMinor - costMinor) * 10_000n
  const denom = BigInt(sellMinor)
  const half = denom / 2n
  return Number(num >= 0n ? (num + half) / denom : (num - half) / denom)
}

/** Exact integer rounded gap in bps: round((ours - rival) * 10000 / rival). */
export function computeGapBps(oursMinor: number | null, rivalMinor: number | null): number | null {
  if (!isNonNegativeInt(oursMinor) || !isPositiveInt(rivalMinor)) return null
  const num = BigInt(oursMinor - rivalMinor) * 10_000n
  const denom = BigInt(rivalMinor)
  const half = denom / 2n
  return Number(num >= 0n ? (num + half) / denom : (num - half) / denom)
}

function integerMedian(sortedAscending: readonly number[]): number | null {
  const n = sortedAscending.length
  if (!n) return null
  const mid = Math.floor(n / 2)
  if (n % 2 === 1) return sortedAscending[mid]!
  const a = BigInt(sortedAscending[mid - 1]!)
  const b = BigInt(sortedAscending[mid]!)
  return Number((a + b + 1n) / 2n)
}

/** Deduplicate by shop (keeping newest), exclude median outliers (>= 3 quotes), and summarize in exact integer minor units. */
export function summarizeRivals(
  rivals: readonly RivalQuote[],
  currency: string,
  outlierPct = DEFAULT_OUTLIER_PCT,
): RivalSummary {
  const latestByShop = new Map<string, RivalQuote>()
  for (const quote of rivals) {
    if (!quote || quote.currency !== currency || !isPositiveInt(quote.cents)) continue
    const key = shopKey(quote.shop)
    if (!key) continue
    const prior = latestByShop.get(key)
    if (!prior || quote.at >= prior.at) latestByShop.set(key, quote)
  }
  const deduped = [...latestByShop.values()].sort((a, b) => a.cents - b.cents || a.shop.localeCompare(b.shop))
  if (!deduped.length) {
    return { count: 0, min: null, minShop: null, median: null, max: null, latestAt: null }
  }
  const cut = Number.isInteger(outlierPct) && outlierPct >= 10 && outlierPct <= 90 ? outlierPct : DEFAULT_OUTLIER_PCT
  const rawMedian = integerMedian(deduped.map((q) => q.cents))!
  const filtered = deduped.length >= 3
    ? deduped.filter((q) => BigInt(Math.abs(q.cents - rawMedian)) * 100n < BigInt(rawMedian) * BigInt(cut))
    : deduped
  const active = filtered.length ? filtered : deduped
  const centsList = active.map((q) => q.cents)
  let latestAt = active[0]!.at
  for (const q of active) if (q.at > latestAt) latestAt = q.at
  return {
    count: active.length,
    min: active[0]!.cents,
    minShop: active[0]!.shop,
    median: integerMedian(centsList),
    max: active[active.length - 1]!.cents,
    latestAt,
  }
}

export function suggestionFingerprint(parts: {
  row: string
  reason: SuggestionReason
  currentPrice: number | null
  cost: number | null
  floorPrice: number | null
  rivalMin: number | null
  suggestedPrice: number | null
}): string {
  return [
    parts.row,
    parts.reason,
    parts.currentPrice ?? 'null',
    parts.cost ?? 'null',
    parts.floorPrice ?? 'null',
    parts.rivalMin ?? 'null',
    parts.suggestedPrice ?? 'null',
  ].join('|')
}

export function emptyReasonCounts(): Record<SuggestionReason, number> {
  return {
    below_margin_floor: 0,
    rival_below_floor: 0,
    overpriced_vs_rival: 0,
    missing_cost: 0,
    underpriced_vs_rival: 0,
  }
}

/** Compute a deterministic price suggestion for one SKU, or null when pricing is healthy and aligned. */
export function suggestPrice(input: SuggestionInput, opts: SuggestionOptions = {}): PriceSuggestion | null {
  const currentPrice = isNonNegativeInt(input.currentPrice) ? input.currentPrice : null
  const cost = isPositiveInt(input.cost) ? input.cost : null
  const hasOverride = typeof opts.floorBpsOverride === 'number' && Number.isSafeInteger(opts.floorBpsOverride)
    && opts.floorBpsOverride >= 0 && opts.floorBpsOverride <= MAX_BPS
  const floorBps = hasOverride ? opts.floorBpsOverride! : clampBps(input.floorBps, DEFAULT_FLOOR_BPS)
  const floorSource: FloorSource = hasOverride ? 'custom' : (input.floorSource ?? 'default')
  const overpricedBps = clampBps(opts.overpricedBps, DEFAULT_OVERPRICED_BPS)
  const underpricedBps = clampBps(opts.underpricedBps, DEFAULT_UNDERPRICED_BPS)
  const undercutMinor = isNonNegativeInt(opts.undercutMinor) ? opts.undercutMinor : 0
  const staticFloor = isPositiveInt(input.staticFloor) ? input.staticFloor : null

  const rival = summarizeRivals(input.rivals, input.currency, opts.outlierPct)
  const gapVsRivalBps = computeGapBps(currentPrice, rival.min)

  // Signal 1: Missing cost (never fabricate 0 cost) whenever a sell price or rival quote exists.
  if (cost === null) {
    if (currentPrice === null && rival.count === 0) return null
    const reason: SuggestionReason = 'missing_cost'
    return {
      row: input.row,
      table: input.table,
      name: input.name,
      code: input.code,
      currency: input.currency,
      reason,
      action: 'review_cost',
      status: 'pending',
      fingerprint: suggestionFingerprint({
        row: input.row,
        reason,
        currentPrice,
        cost: null,
        floorPrice: staticFloor,
        rivalMin: rival.min,
        suggestedPrice: null,
      }),
      currentPrice,
      cost: null,
      currentMarginBps: null,
      suggestedMarginBps: null,
      floorBps,
      floorSource,
      marginFloor: null,
      floorPrice: staticFloor,
      rivalCount: rival.count,
      rivalMin: rival.min,
      rivalMinShop: rival.minShop,
      rivalMedian: rival.median,
      rivalMax: rival.max,
      rivalLatestAt: rival.latestAt,
      rivalBelowFloor: staticFloor !== null && rival.min !== null && rival.min < staticFloor,
      suggestedPrice: null,
      deltaMinor: null,
      gapVsRivalBps,
    }
  }

  // Cost is known; if no selling price is set yet, there is no live selling price to reprice.
  if (currentPrice === null) return null

  const marginFloor = computeMarginFloor(cost, floorBps)
  const floorPrice = staticFloor !== null && staticFloor > marginFloor ? staticFloor : marginFloor
  const rivalBelowFloor = rival.min !== null && rival.min < floorPrice

  const make = (reason: SuggestionReason, action: SuggestionAction, rawSuggested: number): PriceSuggestion => {
    // Hard invariant: never recommend selling below effective floorPrice.
    const suggestedPrice = rawSuggested < floorPrice ? floorPrice : rawSuggested
    return {
      row: input.row,
      table: input.table,
      name: input.name,
      code: input.code,
      currency: input.currency,
      reason,
      action,
      status: 'pending',
      fingerprint: suggestionFingerprint({
        row: input.row,
        reason,
        currentPrice,
        cost,
        floorPrice,
        rivalMin: rival.min,
        suggestedPrice,
      }),
      currentPrice,
      cost,
      currentMarginBps: computeGrossMarginBps(currentPrice, cost),
      suggestedMarginBps: computeGrossMarginBps(suggestedPrice, cost),
      floorBps,
      floorSource,
      marginFloor,
      floorPrice,
      rivalCount: rival.count,
      rivalMin: rival.min,
      rivalMinShop: rival.minShop,
      rivalMedian: rival.median,
      rivalMax: rival.max,
      rivalLatestAt: rival.latestAt,
      rivalBelowFloor,
      suggestedPrice,
      deltaMinor: suggestedPrice - currentPrice,
      gapVsRivalBps,
    }
  }

  // Signal 2: Current sell price is below margin/static floor -> raise to floor immediately.
  if (currentPrice < floorPrice) {
    return make('below_margin_floor', 'raise_to_floor', floorPrice)
  }

  // Signal 3: Lowest rival is below our floor -> flag hold_floor warning, NEVER suggest below floor.
  if (rivalBelowFloor) {
    return make('rival_below_floor', 'hold_floor', floorPrice)
  }

  // Signal 4: Overpriced vs lowest rival by strictly > overpricedBps, and rival >= floor.
  if (rival.min !== null && currentPrice > rival.min) {
    const exceedsThreshold = BigInt(currentPrice - rival.min) * 10_000n > BigInt(rival.min) * BigInt(overpricedBps)
    if (exceedsThreshold) {
      const target = rival.min - undercutMinor
      const clamped = target < floorPrice ? floorPrice : target
      if (clamped < currentPrice) {
        return make('overpriced_vs_rival', 'match_rival', clamped)
      }
    }
  }

  // Signal 5: Underpriced vs all rivals by strictly > underpricedBps with healthy margin.
  if (rival.min !== null && rival.min > currentPrice) {
    const belowThreshold = BigInt(rival.min - currentPrice) * 10_000n > BigInt(rival.min) * BigInt(underpricedBps)
    if (belowThreshold) {
      const candidate = undercutMinor > 0 && rival.min - undercutMinor > currentPrice ? rival.min - undercutMinor : rival.min
      if (candidate > currentPrice) {
        return make('underpriced_vs_rival', 'raise_toward_rival', candidate)
      }
    }
  }

  return null
}

/** Build a deterministically sorted queue and summary across all candidate SKUs. */
export function buildPriceSuggestionQueue(
  inputs: readonly SuggestionInput[],
  opts: SuggestionOptions = {},
): { items: PriceSuggestion[]; summary: SuggestionSummary } {
  const byReason = emptyReasonCounts()
  const items: PriceSuggestion[] = []
  for (const input of inputs) {
    const suggestion = suggestPrice(input, opts)
    if (!suggestion) continue
    items.push(suggestion)
    byReason[suggestion.reason] += 1
  }
  items.sort((a, b) =>
    REASON_PRIORITY[a.reason] - REASON_PRIORITY[b.reason]
    || Math.abs(b.deltaMinor ?? 0) - Math.abs(a.deltaMinor ?? 0)
    || a.name.localeCompare(b.name)
    || a.row.localeCompare(b.row),
  )
  return {
    items,
    summary: {
      total: items.length,
      byReason,
    },
  }
}
