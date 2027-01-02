import { describe, expect, it } from 'vitest'
import { NotThere, openReach, type Brought, type Reach } from '../../server/reach.ts'
import {
  detectPriceAnomaly,
  extractCompetitorPrice,
  extractFromJsonLd,
  extractFromOpenGraph,
  extractFromShopJson,
  extractHeuristicFallback,
  parsePriceToMinor,
} from './extract.ts'
import { evaluateCompetitorOffer, toRivalBringPayload } from './match.ts'
import { fetchCompetitorPrice, HostRateLimiter, isAllowedByRobots, parseRobotsTxt } from './fetch.ts'

const utf8 = (text: string): Uint8Array<ArrayBuffer> => {
  const encoded = new TextEncoder().encode(text)
  const buf = new ArrayBuffer(encoded.byteLength)
  new Uint8Array(buf).set(encoded)
  return new Uint8Array(buf)
}

function mockReach(routes: Record<string, { body: string; type?: string; at?: string } | Error>): Reach {
  return async (address) => {
    const hit = routes[address]
    if (!hit) throw new NotThere('gone')
    if (hit instanceof Error) throw hit
    const res: Brought = {
      bytes: utf8(hit.body),
      type: hit.type ?? 'text/html; charset=utf-8',
      at: hit.at ?? address,
    }
    return res
  }
}

describe('competitor price extractor (multi-tier)', () => {
  it('Tier 1: parses Shopify product.json and selects matching variant', () => {
    const shopifyJson = {
      product: {
        title: 'Ceramic Pour-Over Kettle 800ml',
        vendor: 'BrewCraft',
        currency: 'USD',
        variants: [
          { id: 101, title: 'Matte Black', sku: 'BC-800-BLK', barcode: '8930001000012', price: '64.50', available: true },
          { id: 102, title: 'Brushed Steel', sku: 'BC-800-STL', barcode: '8930001000029', price: '69.00', available: false },
        ],
      },
    }

    const res = extractCompetitorPrice({
      json: shopifyJson,
      variantId: 'BC-800-STL',
      url: 'https://shop.example.com/products/kettle.json',
    })
    expect(res).toMatchObject({
      tier: 'shop_json',
      confidence: 'high',
      lowConfidence: false,
      title: 'Ceramic Pour-Over Kettle 800ml',
      variant: 'Brushed Steel',
      sku: 'BC-800-STL',
      gtin: '8930001000029',
      brand: 'BrewCraft',
      cents: 6900,
      currency: 'USD',
      availability: 'out_of_stock',
    })
  })

  it('Tier 1: parses WooCommerce Store API JSON with zero-decimal VND currency', () => {
    const woo = {
      name: 'Vacuum Insulated Bottle 750ml',
      sku: 'VB-750',
      is_in_stock: true,
      prices: { price: '420000', currency_code: 'VND', currency_minor_unit: 0 },
    }
    const res = extractFromShopJson(woo)
    expect(res).toMatchObject({
      tier: 'shop_json',
      confidence: 'high',
      lowConfidence: false,
      cents: 420000,
      currency: 'VND',
      availability: 'in_stock',
    })
  })

  it('Tier 2: extracts schema.org/Product + Offer JSON-LD inside @graph', () => {
    const html = `<!doctype html><html><head>
      <script type="application/ld+json">{
        "@context": "https://schema.org",
        "@graph": [
          { "@type": "Organization", "name": "Example Store" },
          {
            "@type": "Product",
            "name": "Cast Iron Skillet 26cm",
            "sku": "CI-26",
            "gtin13": "4901234567894",
            "brand": { "@type": "Brand", "name": "ForgeLine" },
            "offers": {
              "@type": "Offer",
              "price": "49.95",
              "priceCurrency": "USD",
              "availability": "https://schema.org/InStock"
            }
          }
        ]
      }</script>
      <meta property="product:price:amount" content="99.99" />
    </head><body><h1>Cast Iron Skillet 26cm</h1><p>$19.99</p></body></html>`

    const res = extractCompetitorPrice({ html, url: 'https://shop.example.com/p/skillet' })
    expect(res).toMatchObject({
      tier: 'json_ld',
      confidence: 'high',
      lowConfidence: false,
      title: 'Cast Iron Skillet 26cm',
      sku: 'CI-26',
      gtin: '4901234567894',
      brand: 'ForgeLine',
      cents: 4995,
      currency: 'USD',
      availability: 'in_stock',
    })
  })

  it('Tier 3: falls back to OpenGraph / meta tags when JSON-LD is absent', () => {
    const html = `<!doctype html><html><head>
      <meta property="og:title" content="Bamboo Cutting Board Large" />
      <meta property="product:price:amount" content="28.50" />
      <meta property="product:price:currency" content="EUR" />
      <meta property="product:availability" content="in stock" />
      <meta property="product:retailer_item_id" content="BCB-L" />
    </head><body></body></html>`

    const res = extractCompetitorPrice({ html, url: 'https://shop.example.com/p/board' })
    expect(res).toMatchObject({
      tier: 'open_graph',
      confidence: 'medium',
      lowConfidence: false,
      title: 'Bamboo Cutting Board Large',
      sku: 'BCB-L',
      cents: 2850,
      currency: 'EUR',
      availability: 'in_stock',
    })
  })

  it('Tier 4: marks heuristic text extraction as explicit lowConfidence requiring review', () => {
    const html = `<!doctype html><html><head><title>Hand Grinder Pro</title></head>
      <body><h1>Hand Grinder Pro</h1><div class="price">1.250.000 ₫</div></body></html>`

    const res = extractCompetitorPrice({ html, url: 'https://shop.example.com/p/grinder' })
    expect(res).toMatchObject({
      tier: 'heuristic',
      confidence: 'low',
      lowConfidence: true,
      title: 'Hand Grinder Pro',
      cents: 1250000,
      currency: 'VND',
    })
    expect(res?.warnings).toContain('heuristic_fallback_requires_review')

    const evaluated = evaluateCompetitorOffer({ extracted: res!, referenceMinor: 1200000, referenceCurrency: 'VND' })
    expect(evaluated.needsReview).toBe(true)
    expect(evaluated.reasons).toContain('low_confidence_extraction')
  })

  it('parses localized currency numbers cleanly across zero-decimal and two-decimal currencies', () => {
    expect(parsePriceToMinor('1.250.000', 'VND')).toBe(1250000)
    expect(parsePriceToMinor('1,250,000', 'VND')).toBe(1250000)
    expect(parsePriceToMinor('$1,299.50', 'USD')).toBe(129950)
    expect(parsePriceToMinor('49,99 €', 'EUR')).toBe(4999)
    expect(parsePriceToMinor('-10.00', 'USD')).toBeUndefined()
    expect(extractFromJsonLd('<html><body>no jsonld</body></html>')).toBeNull()
    expect(extractFromOpenGraph('<html><body>no og</body></html>')).toBeNull()
    expect(extractHeuristicFallback('<html><body>no price here</body></html>')).toBeNull()
  })
})

describe('robots.txt, rate limiting, and planted-fault guards', () => {
  it('PLANTED FAULT: blocks SSRF private/loopback/link-local IPs using real server/reach.ts guard', async () => {
    const realReach = openReach()
    const targets = [
      'http://127.0.0.1/products/secret',
      'http://169.254.169.254/latest/meta-data/',
      'http://10.0.0.5/internal-price',
      'http://192.168.1.10/admin',
      'http://[::1]/local',
    ]
    for (const url of targets) {
      const res = await fetchCompetitorPrice(url, { reach: realReach })
      expect(res.ok).toBe(false)
      if (!res.ok) {
        expect(res.reason).toBe('ssrf_blocked')
      }
    }
  })

  it('PLANTED FAULT: respects robots.txt Disallow and never fetches the disallowed product URL', async () => {
    const fetched: string[] = []
    const reach: Reach = async (address) => {
      fetched.push(address)
      if (address === 'https://rival.example.com/robots.txt') {
        return {
          bytes: utf8('User-agent: *\nDisallow: /private/\nAllow: /private/public-promo\n'),
          type: 'text/plain',
          at: address,
        }
      }
      return {
        bytes: utf8('<meta property="product:price:amount" content="19.99"><meta property="product:price:currency" content="USD">'),
        type: 'text/html',
        at: address,
      }
    }

    const blocked = await fetchCompetitorPrice('https://rival.example.com/private/sku-123', { reach })
    expect(blocked.ok).toBe(false)
    if (!blocked.ok) expect(blocked.reason).toBe('robots_disallowed')
    expect(fetched).toEqual(['https://rival.example.com/robots.txt'])

    // Longest-match Allow overrides shorter Disallow per RFC 9309.
    const allowed = await fetchCompetitorPrice('https://rival.example.com/private/public-promo', { reach })
    expect(allowed.ok).toBe(true)
    if (allowed.ok) expect(allowed.extracted.cents).toBe(1999)
  })

  it('enforces per-host rate limits and honors robots.txt Crawl-delay', async () => {
    let clock = 10_000
    const sleeps: number[] = []
    const limiter = new HostRateLimiter({
      minIntervalMs: 1_000,
      now: () => clock,
      sleep: async (ms) => {
        sleeps.push(ms)
        clock += ms
      },
    })
    const robotsCache = new Map()
    const reach = mockReach({
      'https://slowshop.example.com/robots.txt': { body: 'User-agent: *\nCrawl-delay: 2\n', type: 'text/plain' },
      'https://slowshop.example.com/p/1': {
        body: '<meta property="product:price:amount" content="15.00"><meta property="product:price:currency" content="USD">',
      },
      'https://slowshop.example.com/p/2': {
        body: '<meta property="product:price:amount" content="16.00"><meta property="product:price:currency" content="USD">',
      },
    })

    const first = await fetchCompetitorPrice('https://slowshop.example.com/p/1', { reach, rateLimiter: limiter, robotsCache })
    expect(first.ok).toBe(true)

    // In reject mode, immediate second request within 2000ms Crawl-delay is rejected.
    clock += 500
    const rejected = await fetchCompetitorPrice('https://slowshop.example.com/p/2', {
      reach,
      rateLimiter: limiter,
      robotsCache,
      rateLimitMode: 'reject',
    })
    expect(rejected.ok).toBe(false)
    if (!rejected.ok) {
      expect(rejected.reason).toBe('rate_limited')
      expect(rejected.retryAfterMs).toBe(1500)
    }

    // In wait mode, limiter sleeps the remaining 1500ms before fetching.
    const waited = await fetchCompetitorPrice('https://slowshop.example.com/p/2', {
      reach,
      rateLimiter: limiter,
      robotsCache,
      rateLimitMode: 'wait',
    })
    expect(waited.ok).toBe(true)
    if (waited.ok) expect(waited.waitedMs).toBe(1500)
    expect(sleeps).toEqual([1500])
  })

  it('PLANTED FAULT: flags anomalous price spikes (>3x jump and <0.2x drop) for human review', async () => {
    const spikeHigh = detectPriceAnomaly(35000, 10000)
    expect(spikeHigh).toMatchObject({ flagged: true, reason: 'spike_high', ratio: 3.5 })

    const spikeLow = detectPriceAnomaly(1500, 10000)
    expect(spikeLow).toMatchObject({ flagged: true, reason: 'spike_low', ratio: 0.15 })

    const normal = detectPriceAnomaly(12500, 10000)
    expect(normal.flagged).toBe(false)

    const reach = mockReach({
      'https://rival.example.com/robots.txt': { body: 'User-agent: *\nAllow: /\n', type: 'text/plain' },
      'https://rival.example.com/p/mug': {
        body: `<script type="application/ld+json">{
          "@type": "Product",
          "name": "Travel Mug 400ml",
          "sku": "TM-400",
          "offers": { "@type": "Offer", "price": "199.00", "priceCurrency": "USD", "availability": "https://schema.org/InStock" }
        }</script>`,
      },
    })

    // Previous reading was $25.00 (2500 cents) -> $199.00 is a 7.96x spike (>3x).
    const res = await fetchCompetitorPrice('https://rival.example.com/p/mug', {
      reach,
      lastSeenMinor: 2500,
      lastSeenCurrency: 'USD',
    })
    expect(res.ok).toBe(true)
    if (res.ok) {
      expect(res.anomaly.flagged).toBe(true)
      expect(res.anomaly.reason).toBe('spike_high')
      expect(res.needsReview).toBe(true)
      expect(res.reasons).toContain('price_spike_high')

      const payload = toRivalBringPayload(res.evaluated)
      expect(payload.needsReview).toBe(true)
      expect(payload.cents).toBe(19900)
    }
  })

  it('parses exact User-agent groups ahead of wildcard groups in robots.txt', () => {
    const parsed = parseRobotsTxt(`
      User-agent: *
      Disallow: /

      User-agent: business-os
      Allow: /products/
      Disallow: /checkout/
      Crawl-delay: 3
    `)
    expect(isAllowedByRobots(parsed, '/products/item-1')).toBe(true)
    expect(isAllowedByRobots(parsed, '/checkout/cart')).toBe(false)
    expect(parsed.crawlDelaySeconds).toBe(3)
  })
})
