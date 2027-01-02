// origin: siso build. Multi-tier competitor price extractor for Agency OS.
// Tiers in strict order: structured shop JSON -> JSON-LD (schema.org/Product|Offer) -> OpenGraph/meta -> explicit low-confidence heuristic fallback.
import { minorDigits } from '@siso-blocks/bos'

export type ExtractionTier = 'shop_json' | 'json_ld' | 'open_graph' | 'heuristic'
export type ExtractionConfidence = 'high' | 'medium' | 'low'
export type Availability = 'in_stock' | 'out_of_stock' | 'preorder' | 'unknown'

export interface ExtractedPrice {
  tier: ExtractionTier
  confidence: ExtractionConfidence
  /** Always true when extracted from heuristic/unstructured text; callers must route to human review. */
  lowConfidence: boolean
  title?: string
  variant?: string
  sku?: string
  gtin?: string
  brand?: string
  /** Integer minor units (cents, or whole currency units for 0-decimal currencies like VND/JPY). */
  cents?: number
  currency?: string
  availability: Availability
  rawPrice?: string
  url?: string
  warnings: string[]
}

export interface PriceAnomaly {
  flagged: boolean
  reason?: 'spike_high' | 'spike_low' | 'non_positive' | 'currency_mismatch'
  ratio?: number
  referenceMinor?: number
  currentMinor?: number
}

export interface ExtractOptions {
  url?: string
  defaultCurrency?: string
  variantId?: string
}

export interface ExtractInput extends ExtractOptions {
  html?: string
  json?: unknown
  contentType?: string
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  '$': 'USD',
  'US$': 'USD',
  '€': 'EUR',
  '£': 'GBP',
  '¥': 'JPY',
  '₫': 'VND',
  'VNĐ': 'VND',
  'VND': 'VND',
  'S$': 'SGD',
  'A$': 'AUD',
  'C$': 'CAD',
  '฿': 'THB',
  '₱': 'PHP',
  'RM': 'MYR',
  'Rp': 'IDR',
}

const ISO_CURRENCY_RE = /\b(USD|EUR|GBP|VND|JPY|KRW|SGD|AUD|CAD|THB|IDR|MYR|PHP|CNY|HKD|TWD|CHF|NZD|INR)\b/i

function digitsFor(currency: string): number {
  try {
    return minorDigits(currency.toUpperCase())
  } catch {
    return 2
  }
}

export function normalizeCurrency(raw: string | undefined, fallback?: string): string | undefined {
  if (!raw) return fallback?.toUpperCase()
  const trimmed = raw.trim()
  if (!trimmed) return fallback?.toUpperCase()
  const upper = trimmed.toUpperCase()
  if (/^[A-Z]{3}$/.test(upper)) return upper
  const direct = CURRENCY_SYMBOLS[trimmed] ?? CURRENCY_SYMBOLS[upper]
  if (direct) return direct
  const iso = ISO_CURRENCY_RE.exec(trimmed)
  if (iso?.[1]) return iso[1].toUpperCase()
  for (const [symbol, code] of Object.entries(CURRENCY_SYMBOLS)) {
    if (trimmed.includes(symbol)) return code
  }
  return fallback?.toUpperCase()
}

/** Parse a price string or number into integer minor units for the given currency. */
export function parsePriceToMinor(raw: string | number | null | undefined, currency = 'USD'): number | undefined {
  if (raw === null || raw === undefined) return undefined
  const digits = digitsFor(currency)
  const scale = 10 ** digits

  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0) return undefined
    return Math.round(raw * scale)
  }

  let text = String(raw).trim()
  if (!text) return undefined
  // Strip currency codes, symbols, and surrounding text while keeping digits, dots, commas, and spaces.
  text = text.replace(/[^\d.,\s-]/g, '').trim()
  if (!text || text.startsWith('-')) return undefined
  // Collapse whitespace thousand separators (e.g. "1 250 000").
  text = text.replace(/\s+/g, '')
  if (!/^\d[\d.,]*$/.test(text)) return undefined

  const hasDot = text.includes('.')
  const hasComma = text.includes(',')
  let normalized = text

  if (hasDot && hasComma) {
    // Whichever separator appears last is the decimal separator.
    const lastDot = text.lastIndexOf('.')
    const lastComma = text.lastIndexOf(',')
    if (lastComma > lastDot) {
      normalized = text.replace(/\./g, '').replace(',', '.')
    } else {
      normalized = text.replace(/,/g, '')
    }
  } else if (hasDot || hasComma) {
    const sep = hasDot ? '.' : ','
    const parts = text.split(sep)
    if (parts.length > 2) {
      // Multiple identical separators => thousand separators (e.g. "1.250.000" or "1,250,000").
      normalized = parts.join('')
    } else {
      const fractional = parts[1] ?? ''
      // For 0-decimal currencies (VND/JPY), 3 trailing digits is always a thousand separator.
      // For 2-decimal currencies, 3 trailing digits (e.g. "1,200" or "1.200") is a thousand separator.
      if (fractional.length === 3 && (digits === 0 || (parts[0]?.length ?? 0) >= 1)) {
        normalized = parts.join('')
      } else {
        normalized = `${parts[0]}.${fractional}`
      }
    }
  }

  const num = Number(normalized)
  if (!Number.isFinite(num) || num < 0) return undefined
  return Math.round(num * scale)
}

export function normalizeAvailability(raw: unknown): Availability {
  if (typeof raw === 'boolean') return raw ? 'in_stock' : 'out_of_stock'
  if (typeof raw !== 'string') return 'unknown'
  const val = raw.trim().toLowerCase()
  if (!val) return 'unknown'
  if (/(?:outofstock|out[\s_-]?of[\s_-]?stock|sold[\s_-]?out|discontinued|unavailable|het[\s_-]?hang)/.test(val)) {
    return 'out_of_stock'
  }
  if (/(?:preorder|pre[\s_-]?order|backorder|back[\s_-]?order)/.test(val)) {
    return 'preorder'
  }
  if (/(?:instock|in[\s_-]?stock|available|limitedavailability|onlineonly|con[\s_-]?hang)/.test(val)) {
    return 'in_stock'
  }
  return 'unknown'
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null
}

function asString(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const t = value.trim()
    return t || undefined
  }
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return undefined
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, ' ')
    .trim()
}

/** Tier 1: Structured shop JSON (Shopify product.json / .js, WooCommerce Store API, or generic commerce JSON). */
export function extractFromShopJson(payload: unknown, opts: ExtractOptions = {}): ExtractedPrice | null {
  const root = asRecord(payload)
  if (!root) return null

  // Shopify /products/<handle>.json -> { product: { title, vendor, variants: [...] } }
  const shopifyProduct = asRecord(root.product)
  if (shopifyProduct && Array.isArray(shopifyProduct.variants)) {
    const variants = shopifyProduct.variants.map(asRecord).filter((v): v is Record<string, unknown> => v !== null)
    const chosen = (opts.variantId
      ? variants.find((v) => String(v.id ?? '') === opts.variantId || asString(v.sku) === opts.variantId)
      : undefined) ?? variants.find((v) => v.available !== false) ?? variants[0]
    if (!chosen) return null
    const currency = normalizeCurrency(asString(chosen.price_currency) ?? asString(shopifyProduct.currency), opts.defaultCurrency) ?? 'USD'
    const rawPrice = asString(chosen.price)
    const cents = parsePriceToMinor(rawPrice, currency)
    if (cents === undefined) return null
    const variantTitle = asString(chosen.title)
    return {
      tier: 'shop_json',
      confidence: 'high',
      lowConfidence: false,
      title: asString(shopifyProduct.title),
      ...(variantTitle && variantTitle !== 'Default Title' ? { variant: variantTitle } : {}),
      sku: asString(chosen.sku),
      gtin: asString(chosen.barcode),
      brand: asString(shopifyProduct.vendor),
      cents,
      currency,
      availability: chosen.available === undefined
        ? (typeof chosen.inventory_quantity === 'number' ? (chosen.inventory_quantity > 0 ? 'in_stock' : 'out_of_stock') : 'unknown')
        : normalizeAvailability(chosen.available),
      rawPrice,
      url: opts.url,
      warnings: [],
    }
  }

  // WooCommerce Store API -> { name, sku, prices: { price, currency_code, currency_minor_unit }, is_in_stock }
  const wooPrices = asRecord(root.prices)
  if (wooPrices && (wooPrices.price !== undefined || wooPrices.sale_price !== undefined)) {
    const currency = normalizeCurrency(asString(wooPrices.currency_code), opts.defaultCurrency) ?? 'USD'
    const rawMinor = asString(wooPrices.price ?? wooPrices.sale_price)
    if (rawMinor !== undefined && /^\d+$/.test(rawMinor)) {
      const minorUnit = typeof wooPrices.currency_minor_unit === 'number' ? wooPrices.currency_minor_unit : digitsFor(currency)
      const targetDigits = digitsFor(currency)
      let cents = Number(rawMinor)
      if (minorUnit !== targetDigits) {
        cents = Math.round(cents * 10 ** (targetDigits - minorUnit))
      }
      return {
        tier: 'shop_json',
        confidence: 'high',
        lowConfidence: false,
        title: asString(root.name),
        sku: asString(root.sku),
        brand: asString(root.brand),
        cents,
        currency,
        availability: normalizeAvailability(root.is_in_stock ?? root.stock_status),
        rawPrice: rawMinor,
        url: opts.url,
        warnings: [],
      }
    }
  }

  // Shopify /products/<handle>.js -> { title, vendor, price (minor int), variants: [...] }
  if (typeof root.price === 'number' && Array.isArray(root.variants)) {
    const variants = root.variants.map(asRecord).filter((v): v is Record<string, unknown> => v !== null)
    const chosen = (opts.variantId
      ? variants.find((v) => String(v.id ?? '') === opts.variantId || asString(v.sku) === opts.variantId)
      : undefined) ?? variants.find((v) => v.available !== false) ?? variants[0]
    const priceInt = typeof chosen?.price === 'number' ? chosen.price : root.price
    if (!Number.isFinite(priceInt) || priceInt < 0) return null
    const currency = normalizeCurrency(asString(root.currency), opts.defaultCurrency) ?? 'USD'
    const variantTitle = asString(chosen?.title)
    return {
      tier: 'shop_json',
      confidence: 'high',
      lowConfidence: false,
      title: asString(root.title),
      ...(variantTitle && variantTitle !== 'Default Title' ? { variant: variantTitle } : {}),
      sku: asString(chosen?.sku),
      gtin: asString(chosen?.barcode),
      brand: asString(root.vendor),
      cents: Math.round(priceInt),
      currency,
      availability: normalizeAvailability(chosen?.available ?? root.available),
      rawPrice: String(priceInt),
      url: opts.url,
      warnings: [],
    }
  }

  // Generic structured shop JSON -> { name|title, price, currency, sku, availability }
  if (root.price !== undefined && (root.title !== undefined || root.name !== undefined || root.sku !== undefined)) {
    const currency = normalizeCurrency(asString(root.currency) ?? asString(root.priceCurrency), opts.defaultCurrency) ?? 'USD'
    const rawPrice = asString(root.price)
    const cents = parsePriceToMinor(typeof root.price === 'number' ? root.price : rawPrice, currency)
    if (cents === undefined) return null
    return {
      tier: 'shop_json',
      confidence: 'high',
      lowConfidence: false,
      title: asString(root.title) ?? asString(root.name),
      variant: asString(root.variant),
      sku: asString(root.sku),
      gtin: asString(root.gtin) ?? asString(root.barcode),
      brand: asString(root.brand),
      cents,
      currency,
      availability: normalizeAvailability(root.availability ?? root.inStock ?? root.available),
      rawPrice,
      url: opts.url,
      warnings: [],
    }
  }

  return null
}

function typesOf(node: Record<string, unknown>): string[] {
  const raw = node['@type']
  if (typeof raw === 'string') return [raw.toLowerCase()]
  if (Array.isArray(raw)) return raw.filter((v): v is string => typeof v === 'string').map((v) => v.toLowerCase())
  return []
}

function collectNodes(value: unknown, out: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (Array.isArray(value)) {
    for (const item of value) collectNodes(item, out)
    return out
  }
  const rec = asRecord(value)
  if (!rec) return out
  out.push(rec)
  if (rec['@graph']) collectNodes(rec['@graph'], out)
  if (rec.mainEntity) collectNodes(rec.mainEntity, out)
  if (rec.hasVariant) collectNodes(rec.hasVariant, out)
  return out
}

function readBrand(raw: unknown): string | undefined {
  if (typeof raw === 'string') return raw.trim() || undefined
  const rec = asRecord(raw)
  return rec ? asString(rec.name) : undefined
}

function pickOffer(rawOffers: unknown, variantId?: string): Record<string, unknown> | null {
  if (Array.isArray(rawOffers)) {
    const list = rawOffers.map(asRecord).filter((v): v is Record<string, unknown> => v !== null)
    if (variantId) {
      const exact = list.find((o) => asString(o.sku) === variantId || asString(o.url)?.includes(variantId))
      if (exact) return exact
    }
    const inStock = list.find((o) => normalizeAvailability(o.availability) === 'in_stock')
    return inStock ?? list[0] ?? null
  }
  const single = asRecord(rawOffers)
  if (!single) return null
  if (Array.isArray(single.offers)) {
    const nested = pickOffer(single.offers, variantId)
    if (nested) return nested
  }
  return single
}

function priceFromOffer(offer: Record<string, unknown>): { raw?: string | number; currency?: string } {
  if (offer.price !== undefined) {
    return { raw: typeof offer.price === 'number' ? offer.price : asString(offer.price), currency: asString(offer.priceCurrency) }
  }
  if (offer.lowPrice !== undefined) {
    return { raw: typeof offer.lowPrice === 'number' ? offer.lowPrice : asString(offer.lowPrice), currency: asString(offer.priceCurrency) }
  }
  const specRaw = offer.priceSpecification
  const specs = Array.isArray(specRaw) ? specRaw.map(asRecord) : [asRecord(specRaw)]
  for (const spec of specs) {
    if (spec && spec.price !== undefined) {
      return {
        raw: typeof spec.price === 'number' ? spec.price : asString(spec.price),
        currency: asString(spec.priceCurrency) ?? asString(offer.priceCurrency),
      }
    }
  }
  return { currency: asString(offer.priceCurrency) }
}

/** Tier 2: JSON-LD (`schema.org/Product` / `ProductGroup` / `Offer`). */
export function extractFromJsonLd(html: string, opts: ExtractOptions = {}): ExtractedPrice | null {
  const scriptRe = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  const nodes: Record<string, unknown>[] = []
  for (const match of html.matchAll(scriptRe)) {
    const body = match[1]?.trim()
    if (!body) continue
    try {
      collectNodes(JSON.parse(body), nodes)
    } catch {
      // Ignore malformed JSON-LD script blocks and continue scanning remaining blocks.
    }
  }

  for (const node of nodes) {
    const types = typesOf(node)
    const isProduct = types.some((t) => t === 'product' || t === 'productgroup' || t.endsWith('/product'))
    const isOffer = types.some((t) => t === 'offer' || t === 'aggregateoffer' || t.endsWith('/offer'))

    if (isProduct) {
      const offer = pickOffer(node.offers, opts.variantId)
      if (!offer) continue
      const { raw, currency: offerCurrency } = priceFromOffer(offer)
      const currency = normalizeCurrency(offerCurrency, opts.defaultCurrency) ?? 'USD'
      const cents = parsePriceToMinor(raw, currency)
      if (cents === undefined) continue
      const gtin = asString(node.gtin) ?? asString(node.gtin13) ?? asString(node.gtin14) ?? asString(node.gtin12) ?? asString(node.gtin8) ?? asString(offer.gtin)
      const sku = asString(offer.sku) ?? asString(node.sku) ?? asString(node.mpn)
      return {
        tier: 'json_ld',
        confidence: 'high',
        lowConfidence: false,
        title: asString(node.name),
        sku,
        gtin,
        brand: readBrand(node.brand),
        cents,
        currency,
        availability: normalizeAvailability(offer.availability),
        rawPrice: raw !== undefined ? String(raw) : undefined,
        url: asString(offer.url) ?? asString(node.url) ?? opts.url,
        warnings: [],
      }
    }

    if (isOffer) {
      const { raw, currency: offerCurrency } = priceFromOffer(node)
      const currency = normalizeCurrency(offerCurrency, opts.defaultCurrency) ?? 'USD'
      const cents = parsePriceToMinor(raw, currency)
      if (cents === undefined) continue
      const item = asRecord(node.itemOffered)
      return {
        tier: 'json_ld',
        confidence: 'high',
        lowConfidence: false,
        title: asString(item?.name) ?? asString(node.name),
        sku: asString(node.sku) ?? asString(item?.sku),
        gtin: asString(item?.gtin) ?? asString(item?.gtin13),
        brand: readBrand(item?.brand),
        cents,
        currency,
        availability: normalizeAvailability(node.availability),
        rawPrice: raw !== undefined ? String(raw) : undefined,
        url: asString(node.url) ?? opts.url,
        warnings: [],
      }
    }
  }

  return null
}

function parseMetaTags(html: string): Map<string, string> {
  const metas = new Map<string, string>()
  const metaRe = /<meta\b[^>]*>/gi
  const attrRe = /([a-zA-Z0-9:_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g
  for (const [tag] of html.matchAll(metaRe)) {
    const attrs: Record<string, string> = {}
    for (const m of tag.matchAll(attrRe)) {
      const key = m[1]?.toLowerCase()
      const val = m[2] ?? m[3] ?? m[4] ?? ''
      if (key) attrs[key] = decodeHtmlEntities(val)
    }
    const key = (attrs.property ?? attrs.name ?? attrs.itemprop ?? '').toLowerCase()
    const content = attrs.content ?? ''
    if (key && content && !metas.has(key)) {
      metas.set(key, content)
    }
  }
  return metas
}

/** Tier 3: OpenGraph / Microdata meta tags. */
export function extractFromOpenGraph(html: string, opts: ExtractOptions = {}): ExtractedPrice | null {
  const metas = parseMetaTags(html)
  const rawPrice =
    metas.get('product:price:amount') ??
    metas.get('og:price:amount') ??
    metas.get('price') ??
    metas.get('twitter:data1')
  if (!rawPrice) return null

  const rawCurrency =
    metas.get('product:price:currency') ??
    metas.get('og:price:currency') ??
    metas.get('pricecurrency')
  const currency = normalizeCurrency(rawCurrency ?? rawPrice, opts.defaultCurrency) ?? 'USD'
  const cents = parsePriceToMinor(rawPrice, currency)
  if (cents === undefined) return null

  return {
    tier: 'open_graph',
    confidence: 'medium',
    lowConfidence: false,
    title: metas.get('og:title') ?? metas.get('twitter:title'),
    sku: metas.get('product:retailer_item_id') ?? metas.get('sku'),
    brand: metas.get('product:brand') ?? metas.get('brand'),
    cents,
    currency,
    availability: normalizeAvailability(metas.get('product:availability') ?? metas.get('og:availability') ?? metas.get('availability')),
    rawPrice,
    url: metas.get('og:url') ?? opts.url,
    warnings: [],
  }
}

/** Tier 4: Explicit low-confidence heuristic fallback when no structured shop JSON, JSON-LD, or OpenGraph tags exist. */
export function extractHeuristicFallback(html: string, opts: ExtractOptions = {}): ExtractedPrice | null {
  const cleaned = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' ')

  const titleMatch = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(cleaned) ?? /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(cleaned)
  const title = titleMatch?.[1] ? decodeHtmlEntities(titleMatch[1].replace(/<[^>]+>/g, ' ')) : undefined

  const text = decodeHtmlEntities(cleaned.replace(/<[^>]+>/g, ' '))

  // Match currency symbol/code before or after a numeric price.
  const prefixRe = /(US\$|S\$|A\$|C\$|RM|Rp|\$|€|£|¥|₫|USD|EUR|GBP|VND)\s*(\d{1,3}(?:[.,\s]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)/i
  const suffixRe = /(\d{1,3}(?:[.,\s]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(₫|VNĐ|VND|USD|EUR|GBP|SGD|AUD|CAD|THB|\$|€|£)/i

  const pre = prefixRe.exec(text)
  const suf = suffixRe.exec(text)
  const chosen = pre && suf ? (pre.index <= suf.index ? { raw: pre[2]!, sym: pre[1]! } : { raw: suf[1]!, sym: suf[2]! })
    : pre ? { raw: pre[2]!, sym: pre[1]! }
    : suf ? { raw: suf[1]!, sym: suf[2]! }
    : null

  if (!chosen) return null
  const currency = normalizeCurrency(chosen.sym, opts.defaultCurrency) ?? 'USD'
  const cents = parsePriceToMinor(chosen.raw, currency)
  if (cents === undefined) return null

  return {
    tier: 'heuristic',
    confidence: 'low',
    lowConfidence: true,
    title,
    cents,
    currency,
    availability: 'unknown',
    rawPrice: `${chosen.sym} ${chosen.raw}`.trim(),
    url: opts.url,
    warnings: ['heuristic_fallback_requires_review'],
  }
}

/** Run the multi-tier price extraction pipeline in strict confidence order. */
export function extractCompetitorPrice(input: ExtractInput): ExtractedPrice | null {
  const opts: ExtractOptions = {
    url: input.url,
    defaultCurrency: input.defaultCurrency,
    variantId: input.variantId,
  }

  // Tier 1: Explicit JSON object or JSON response body.
  if (input.json !== undefined) {
    const found = extractFromShopJson(input.json, opts)
    if (found) return found
  }

  const body = input.html?.trim() ?? ''
  if (!body) return null

  const looksJson = Boolean(input.contentType?.toLowerCase().includes('json')) || (body.startsWith('{') && body.endsWith('}'))
  if (looksJson) {
    try {
      const parsed: unknown = JSON.parse(body)
      const found = extractFromShopJson(parsed, opts)
      if (found) return found
    } catch {
      // Not valid JSON; continue to HTML tiers.
    }
  }

  // Tier 2: JSON-LD.
  const ld = extractFromJsonLd(body, opts)
  if (ld) return ld

  // Tier 3: OpenGraph / meta tags.
  const og = extractFromOpenGraph(body, opts)
  if (og) return og

  // Tier 4: Explicit low-confidence heuristic fallback.
  return extractHeuristicFallback(body, opts)
}

export interface AnomalyOptions {
  /** Flag when currentMinor > referenceMinor * maxRatio (default: 3x). */
  maxRatio?: number
  /** Flag when currentMinor < referenceMinor * minRatio (default: 0.2x). */
  minRatio?: number
  currentCurrency?: string
  referenceCurrency?: string
}

/** Flag anomalous price spikes (>3x) or drops (<0.2x), non-positive prices, or currency mismatches. */
export function detectPriceAnomaly(
  currentMinor: number | undefined,
  referenceMinor: number | undefined,
  opts: AnomalyOptions = {},
): PriceAnomaly {
  if (currentMinor === undefined) return { flagged: false }
  if (!Number.isFinite(currentMinor) || currentMinor <= 0) {
    return { flagged: true, reason: 'non_positive', currentMinor, referenceMinor }
  }
  if (
    opts.currentCurrency &&
    opts.referenceCurrency &&
    opts.currentCurrency.toUpperCase() !== opts.referenceCurrency.toUpperCase()
  ) {
    return { flagged: true, reason: 'currency_mismatch', currentMinor, referenceMinor }
  }
  if (referenceMinor === undefined || !Number.isFinite(referenceMinor) || referenceMinor <= 0) {
    return { flagged: false, currentMinor, referenceMinor }
  }

  const maxRatio = opts.maxRatio ?? 3
  const minRatio = opts.minRatio ?? 0.2
  const ratio = currentMinor / referenceMinor

  if (ratio > maxRatio) {
    return { flagged: true, reason: 'spike_high', ratio, referenceMinor, currentMinor }
  }
  if (ratio < minRatio) {
    return { flagged: true, reason: 'spike_low', ratio, referenceMinor, currentMinor }
  }
  return { flagged: false, ratio, referenceMinor, currentMinor }
}
