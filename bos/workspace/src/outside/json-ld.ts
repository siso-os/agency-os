// Safe Schema.org JSON-LD generation for public outside/storefront pages (`Organization`, `Product`, `Offer`).
// Every serialized script block escapes `<`, `>`, `&`, U+2028, and U+2029 so untrusted text can never break out of `<script>`.
import { minorDigits } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import type { Field, House, Offer, Row, Site, Table } from '../base/model.ts'

export const SCHEMA_ORG_CONTEXT = 'https://schema.org' as const

export type SchemaAvailability =
  | 'https://schema.org/InStock'
  | 'https://schema.org/OutOfStock'
  | 'https://schema.org/BackOrder'
  | 'https://schema.org/PreOrder'

export type JsonLdObject = Record<string, unknown>

export interface OrganizationLdInput {
  readonly name: string
  readonly url?: string
  readonly description?: string
  readonly logo?: string
  readonly telephone?: string
  readonly email?: string
  readonly streetAddress?: string
  readonly sameAs?: readonly string[]
}

export interface OfferLdInput {
  readonly priceMinor: number
  readonly currency: string
  readonly availability?: SchemaAvailability
  readonly url?: string
  readonly name?: string
  readonly description?: string
  readonly sellerName?: string
  readonly itemCondition?: string
  readonly priceValidUntil?: string
}

export interface ProductLdInput {
  readonly name: string
  readonly description?: string
  readonly sku?: string
  readonly image?: string | readonly string[]
  readonly url?: string
  readonly brandName?: string
  readonly offers?: OfferLdInput | readonly OfferLdInput[]
}

export interface StorefrontLdContext {
  readonly box: Box
  readonly href: (to: string) => string
  readonly pic: (ref: string | undefined) => string | undefined
  readonly formatField?: (table: Table, row: Row, field: Field) => string
}

const isEmptyValue = (value: unknown): boolean =>
  value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0)

function plainFieldText(row: Row, field: Field): string {
  const value = row.values[field.id]
  if (isEmptyValue(value)) return ''
  if (field.type === 'choice' && typeof value === 'string') {
    return field.options?.find((opt) => opt.id === value)?.label ?? value
  }
  if (field.type === 'choices' && Array.isArray(value)) {
    return value.map((id) => field.options?.find((opt) => opt.id === id)?.label ?? String(id)).join(', ')
  }
  return String(value)
}

const PLAIN_PUBLIC_FIELDS = new Set<Field['type']>([
  'text', 'long', 'number', 'money', 'percent', 'date', 'choice', 'choices', 'check', 'url', 'rating', 'sum', 'picture',
])

const ESCAPE_MAP: Record<string, string> = {
  '<': '\\u003c',
  '>': '\\u003e',
  '&': '\\u0026',
  '\u2028': '\\u2028',
  '\u2029': '\\u2029',
}

/** Escapes JSON text for safe embedding inside `<script type="application/ld+json">` (blocks `</script>`, `<!--`, `-->`, `&`). */
export function escapeJsonLd(json: string): string {
  return json.replace(/[<>&\u2028\u2029]/g, (ch) => ESCAPE_MAP[ch]!)
}

/** Accepts only `https://`, loopback `http://`, or single-slash relative URLs; rejects `javascript:`, `data:`, and `//evil`. */
export function safeSchemaUrl(raw: string | undefined): string | undefined {
  if (typeof raw !== 'string') return undefined
  const trimmed = raw.trim()
  if (!trimmed || /[\s<>"'`\p{Cc}]/u.test(trimmed)) return undefined
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed
  if (!URL.canParse(trimmed)) return undefined
  const parsed = new URL(trimmed)
  if (parsed.protocol === 'https:') return parsed.href
  if (parsed.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)) return parsed.href
  return undefined
}

/** Formats minor currency units (e.g. cents) into an exact Schema.org decimal price string using BigInt arithmetic. */
export function formatSchemaPrice(minorUnits: number, currency: string): string | undefined {
  if (typeof minorUnits !== 'number' || !Number.isFinite(minorUnits) || minorUnits < 0) return undefined
  const code = currency.trim().toUpperCase()
  if (!/^[A-Z]{3}$/.test(code)) return undefined
  const digits = minorDigits(code)
  const rounded = Math.round(minorUnits)
  if (!Number.isSafeInteger(rounded)) return undefined
  if (digits === 0) return String(rounded)
  const factor = 10n ** BigInt(digits)
  const big = BigInt(rounded)
  const whole = big / factor
  const frac = (big % factor).toString().padStart(digits, '0')
  return `${whole.toString()}.${frac}`
}

/** Builds a Schema.org `Organization` JSON-LD node. */
export function organizationJsonLd(input: OrganizationLdInput): JsonLdObject {
  const url = safeSchemaUrl(input.url)
  const logo = safeSchemaUrl(input.logo)
  const sameAs = (input.sameAs ?? []).flatMap((href) => {
    const clean = safeSchemaUrl(href)
    return clean && clean.startsWith('https://') ? [clean] : []
  })
  return {
    '@context': SCHEMA_ORG_CONTEXT,
    '@type': 'Organization',
    name: input.name.trim(),
    ...(url ? { url } : {}),
    ...(input.description?.trim() ? { description: input.description.trim() } : {}),
    ...(logo ? { logo } : {}),
    ...(input.telephone?.trim() ? { telephone: input.telephone.trim() } : {}),
    ...(input.email?.trim() ? { email: input.email.trim() } : {}),
    ...(input.streetAddress?.trim()
      ? { address: { '@type': 'PostalAddress', streetAddress: input.streetAddress.trim() } }
      : {}),
    ...(sameAs.length ? { sameAs } : {}),
  }
}

/** Builds a Schema.org `Offer` JSON-LD node with exact currency minor-unit formatting. */
export function offerJsonLd(input: OfferLdInput, options?: { nested?: boolean }): JsonLdObject | null {
  const price = formatSchemaPrice(input.priceMinor, input.currency)
  if (price === undefined) return null
  const currency = input.currency.trim().toUpperCase()
  const url = safeSchemaUrl(input.url)
  return {
    ...(options?.nested ? {} : { '@context': SCHEMA_ORG_CONTEXT }),
    '@type': 'Offer',
    ...(input.name?.trim() ? { name: input.name.trim() } : {}),
    ...(input.description?.trim() ? { description: input.description.trim() } : {}),
    ...(url ? { url } : {}),
    price,
    priceCurrency: currency,
    availability: input.availability ?? 'https://schema.org/InStock',
    ...(input.itemCondition ? { itemCondition: input.itemCondition } : {}),
    ...(input.priceValidUntil?.trim() ? { priceValidUntil: input.priceValidUntil.trim() } : {}),
    ...(input.sellerName?.trim()
      ? { seller: { '@type': 'Organization', name: input.sellerName.trim() } }
      : {}),
  }
}

/** Builds a Schema.org `Product` JSON-LD node with optional nested `Offer`(s). */
export function productJsonLd(input: ProductLdInput): JsonLdObject {
  const url = safeSchemaUrl(input.url)
  const rawImages = Array.isArray(input.image) ? input.image : input.image ? [input.image] : []
  const images = rawImages.flatMap((src) => {
    const clean = safeSchemaUrl(src)
    return clean ? [clean] : []
  })
  const rawOffers = input.offers
    ? (Array.isArray(input.offers) ? input.offers : [input.offers])
    : []
  const builtOffers = rawOffers
    .map((one) => offerJsonLd(one, { nested: true }))
    .filter((one): one is JsonLdObject => one !== null)

  return {
    '@context': SCHEMA_ORG_CONTEXT,
    '@type': 'Product',
    name: input.name.trim(),
    ...(input.description?.trim() ? { description: input.description.trim() } : {}),
    ...(input.sku?.trim() ? { sku: input.sku.trim() } : {}),
    ...(url ? { url } : {}),
    ...(images.length === 1 ? { image: images[0] } : images.length > 1 ? { image: images } : {}),
    ...(input.brandName?.trim() ? { brand: { '@type': 'Brand', name: input.brandName.trim() } } : {}),
    ...(builtOffers.length === 1
      ? { offers: builtOffers[0] }
      : builtOffers.length > 1
        ? { offers: builtOffers }
        : {}),
  }
}

function withContext(node: JsonLdObject): JsonLdObject {
  return '@context' in node ? node : { '@context': SCHEMA_ORG_CONTEXT, ...node }
}

/** Serializes a JSON-LD object with full `<`, `>`, `&`, and line-separator XSS escaping. */
export function serializeJsonLd(node: JsonLdObject): string {
  return escapeJsonLd(JSON.stringify(withContext(node)))
}

/** Renders one or more JSON-LD objects as safe `<script type="application/ld+json">` tags. */
export function renderJsonLdScript(input: JsonLdObject | readonly JsonLdObject[]): string {
  const nodes = Array.isArray(input) ? input : [input]
  return nodes
    .filter((node): node is JsonLdObject => !!node && typeof node === 'object')
    .map((node) => `<script type="application/ld+json">${serializeJsonLd(node)}</script>`)
    .join('')
}

function visibleGoods(box: Box, site: Site): { table: Table; rows: Row[] } | null {
  const table = box.one('table', site.table)
  const first = table?.fields[0]
  if (!table || !first) return null
  const rows = box
    .all('row')
    .filter((row) => row.table === table.id && !row.bin && !isEmptyValue(row.values[first.id]))
    .sort((a, z) => a.order - z.order)
    .slice(0, 24)
  return rows.length ? { table, rows } : null
}

function isPartOff(site: Site, partId: string): boolean {
  return site.parts?.some((p) => p.id === partId && p.off) ?? false
}

/** Generates Schema.org `Organization`, `Product`, and `Offer` JSON-LD nodes for a public outside storefront page. */
export function storefrontJsonLd(on: StorefrontLdContext, site: Site): JsonLdObject[] {
  const house: House | undefined = on.box.one('house', 'house')
  if (!house) return []
  const businessName = (site.title || house.name || '').trim()
  if (!businessName) return []

  const nodes: JsonLdObject[] = [
    organizationJsonLd({
      name: businessName,
      url: on.href(site.key),
      description: site.about || site.line,
      telephone: site.phone,
      email: site.email,
      streetAddress: site.place,
    }),
  ]

  if (!isPartOff(site, 'goods')) {
    const found = visibleGoods(on.box, site)
    if (found) {
      const { table, rows } = found
      const first = table.fields[0]!
      const shownFields = table.fields.filter((f) => site.fields?.includes(f.id) && PLAIN_PUBLIC_FIELDS.has(f.type))
      const picField = shownFields.find((f) => f.type === 'picture')
      const priceField = shownFields.find((f) => f.type === 'money')
      const textFields = shownFields.filter((f) => f !== picField && f !== priceField && f !== first)

      const readField = (row: Row, field: Field) =>
        (on.formatField ? on.formatField(table, row, field) : plainFieldText(row, field)).trim()

      for (const row of rows) {
        const title = readField(row, first)
        if (!title) continue
        const desc = textFields.map((f) => readField(row, f)).filter(Boolean).join(' · ')
        const rawPic = picField ? on.pic(String([row.values[picField.id] ?? ''].flat()[0] ?? '')) : undefined
        const rawMoney = priceField ? row.values[priceField.id] : undefined
        const priceMinor = typeof rawMoney === 'number' && Number.isFinite(rawMoney) && rawMoney >= 0 ? rawMoney : undefined
        const itemUrl = on.href(`${site.key}/ask/${row.id}`)
        nodes.push(
          productJsonLd({
            name: title,
            ...(desc ? { description: desc } : {}),
            ...(rawPic ? { image: rawPic } : {}),
            url: itemUrl,
            brandName: businessName,
            ...(priceMinor !== undefined
              ? {
                  offers: {
                    priceMinor,
                    currency: house.currency,
                    availability: 'https://schema.org/InStock',
                    url: itemUrl,
                    sellerName: businessName,
                    itemCondition: 'https://schema.org/NewCondition',
                  },
                }
              : {}),
          }),
        )
      }
    }
  }

  if (!isPartOff(site, 'book')) {
    const bookBase = `${site.key}${site.kind === 'front' ? '/book' : ''}`
    const activeOffers: Offer[] = on.box
      .all('offer')
      .filter((one) => one.on && !one.bin)
      .sort((a, z) => a.order - z.order)
    for (const offer of activeOffers) {
      if (offer.price === undefined) continue
      const built = offerJsonLd({
        name: offer.name,
        description: offer.about,
        priceMinor: offer.price,
        currency: house.currency,
        availability: 'https://schema.org/InStock',
        url: on.href(`${bookBase}/${offer.id}`),
        sellerName: businessName,
      })
      if (built) nodes.push(built)
    }
  }

  return nodes
}

/** Renders all Schema.org JSON-LD `<script type="application/ld+json">` tags for a public storefront page. */
export function renderStorefrontJsonLd(on: StorefrontLdContext, site: Site): string {
  return renderJsonLdScript(storefrontJsonLd(on, site))
}
