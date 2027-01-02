// origin: siso build. Pure browser-safe exports of the competitor price reader.
// Server-side network fetching lives in `./fetch.ts` so browser bundles never pull `node:*` modules.
export {
  detectPriceAnomaly,
  extractCompetitorPrice,
  extractFromJsonLd,
  extractFromOpenGraph,
  extractFromShopJson,
  extractHeuristicFallback,
  normalizeAvailability,
  normalizeCurrency,
  parsePriceToMinor,
  type AnomalyOptions,
  type Availability,
  type ExtractedPrice,
  type ExtractInput,
  type ExtractOptions,
  type ExtractionConfidence,
  type ExtractionTier,
  type PriceAnomaly,
} from './extract.ts'
export {
  evaluateCompetitorOffer,
  toRivalBringPayload,
  type EvaluatedOffer,
  type EvaluateOfferInput,
  type ReviewReason,
  type RivalBringPayload,
} from './match.ts'
