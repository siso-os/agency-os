// origin: siso build. Competitor offer evaluation and anomaly/review gating.
import type { Rival } from '../../base/model.ts'
import { detectPriceAnomaly, type ExtractedPrice, type PriceAnomaly } from './extract.ts'

export type ReviewReason =
  | 'low_confidence_extraction'
  | 'price_spike_high'
  | 'price_spike_low'
  | 'non_positive_price'
  | 'currency_mismatch'
  | 'missing_product_title'

export interface EvaluateOfferInput {
  extracted: ExtractedPrice
  /** Our own SKU price in minor units (used for cross-reference sanity check). */
  referenceMinor?: number
  referenceCurrency?: string
  /** Previous observed price from this same competitor listing in minor units. */
  lastSeenMinor?: number
  lastSeenCurrency?: string
  /** Default 3x jump threshold. */
  maxJumpRatio?: number
  /** Default 0.2x drop threshold. */
  minDropRatio?: number
}

export interface EvaluatedOffer {
  extracted: ExtractedPrice
  anomaly: PriceAnomaly
  /** True whenever human review is required before this price can count automatically. */
  needsReview: boolean
  reasons: ReviewReason[]
}

export interface RivalBringPayload {
  shop?: string
  url?: string
  title?: string
  variant?: string
  code?: string
  /** Undefined when out of stock so the listing is recorded as gone. */
  cents?: number
  currency: string
  tier?: Rival['tier']
  replace?: string
  needsReview: boolean
  extractionTier: ExtractedPrice['tier']
  anomaly: PriceAnomaly
}

function anomalyToReason(reason: PriceAnomaly['reason']): ReviewReason | undefined {
  switch (reason) {
    case 'spike_high':
      return 'price_spike_high'
    case 'spike_low':
      return 'price_spike_low'
    case 'non_positive':
      return 'non_positive_price'
    case 'currency_mismatch':
      return 'currency_mismatch'
    default:
      return undefined
  }
}

/**
 * Evaluate an extracted competitor price for confidence and anomalous spikes.
 * Checks against both the rival's own last-seen price and our reference price.
 */
export function evaluateCompetitorOffer(input: EvaluateOfferInput): EvaluatedOffer {
  const { extracted } = input
  const reasons: ReviewReason[] = []

  if (extracted.lowConfidence || extracted.confidence === 'low') {
    reasons.push('low_confidence_extraction')
  }
  if (!extracted.title?.trim() && !extracted.sku?.trim() && !extracted.gtin?.trim()) {
    reasons.push('missing_product_title')
  }

  const effectiveMinor = extracted.availability === 'out_of_stock' ? undefined : extracted.cents

  // Check against previous reading on the same listing first, then against our own reference price.
  let anomaly = detectPriceAnomaly(effectiveMinor, input.lastSeenMinor, {
    maxRatio: input.maxJumpRatio ?? 3,
    minRatio: input.minDropRatio ?? 0.2,
    currentCurrency: extracted.currency,
    referenceCurrency: input.lastSeenCurrency,
  })

  if (!anomaly.flagged && input.referenceMinor !== undefined) {
    anomaly = detectPriceAnomaly(effectiveMinor, input.referenceMinor, {
      maxRatio: input.maxJumpRatio ?? 3,
      minRatio: input.minDropRatio ?? 0.2,
      currentCurrency: extracted.currency,
      referenceCurrency: input.referenceCurrency,
    })
  }

  if (anomaly.flagged) {
    const mapped = anomalyToReason(anomaly.reason)
    if (mapped && !reasons.includes(mapped)) reasons.push(mapped)
  }

  return {
    extracted,
    anomaly,
    needsReview: reasons.length > 0,
    reasons,
  }
}

/** Convert an evaluated competitor offer into a payload ready for `bringExtractedPrice` / `bringPrice`. */
export function toRivalBringPayload(
  evaluated: EvaluatedOffer,
  opts: { url?: string; shop?: string; tier?: Rival['tier']; replace?: string; fallbackCurrency?: string } = {},
): RivalBringPayload {
  const { extracted } = evaluated
  const outOfStock = extracted.availability === 'out_of_stock'
  return {
    shop: opts.shop,
    url: opts.url ?? extracted.url,
    title: extracted.title,
    variant: extracted.variant,
    code: extracted.gtin ?? extracted.sku,
    cents: outOfStock ? undefined : extracted.cents,
    currency: extracted.currency ?? opts.fallbackCurrency ?? 'USD',
    tier: opts.tier,
    replace: opts.replace,
    needsReview: evaluated.needsReview,
    extractionTier: extracted.tier,
    anomaly: evaluated.anomaly,
  }
}
