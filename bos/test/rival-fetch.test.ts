import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { shelfOf, standOf, bringPrice } from '../workspace/src/goods-stalls/others.ts'
import { thingOf } from '../workspace/src/goods/door.ts'
import {
  PoliteFetcher,
  checkUrl,
  extractPrice,
  isChallenge,
  isPublicIp,
  isReadableContentType,
  parseRobots,
  parseVnd,
  robotsAllows,
  runRivalFetch,
  withRetry,
  type FetchResp,
  type Fetcher,
} from '../workspace/src/prices/fetch.ts'

const okResp = (url: string, body: string, status = 200): FetchResp => ({
  status, url, body, challenge: false, truncated: false,
})

describe('public IP and URL guards', () => {
  it('blocks private, loopback, CGNAT, link-local, documentation, multicast and embedded IPv4 addresses', () => {
    for (const ip of [
      '0.0.0.0', '10.0.0.1', '100.64.0.1', '127.0.0.1', '169.254.169.254',
      '172.16.0.1', '192.0.2.1', '192.168.1.1', '198.18.0.1', '224.0.0.1', '255.255.255.255',
      '::', '::1', 'fe80::1', 'fc00::1', 'fd00::1', 'ff02::1', '2001:db8::1', '2001::1', '3fff::1',
      '::ffff:127.0.0.1', '::ffff:10.0.0.1', '64:ff9b::10.0.0.1', '2002:7f00:0001::',
    ]) {
      expect(isPublicIp(ip), `expected blocked: ${ip}`).toBe(false)
    }
    for (const ip of ['1.1.1.1', '8.8.8.8', '93.184.216.34', '2606:4700:4700::1111', '::ffff:1.1.1.1']) {
      expect(isPublicIp(ip), `expected public: ${ip}`).toBe(true)
    }
  })

  it('rejects non-HTTPS, credentials, unexpected ports and every IP literal spelling of private hosts', () => {
    for (const url of [
      'http://shop.example.test/p',
      'https://user:pass@shop.example.test/p',
      'https://shop.example.test:8443/p',
      'https://127.0.0.1/p',
      'https://[::1]/p',
      'https://2130706433/p',
      'https://0177.0.0.1/p',
      'https://0x7f.1/p',
    ]) {
      expect(() => checkUrl(url), `expected URL blocked: ${url}`).toThrow()
    }
    expect(checkUrl('https://shop.example.test/products/item-1').hostname).toBe('shop.example.test')
  })
})

describe('robots, challenges and content types', () => {
  it('applies RFC 9309 longest match, wildcards, anchors, Allow tie-break and Crawl-delay', () => {
    const robots = parseRobots(`
      User-agent: *
      Crawl-delay: 3
      Disallow: /products/*
      Allow: /products/kettle$
      Sitemap: https://shop.example.test/sitemap.xml
    `)
    expect(typeof robots).toBe('object')
    if (typeof robots === 'object') {
      expect(robots.crawlDelay).toBe(3)
      expect(robots.sitemaps).toEqual(['https://shop.example.test/sitemap.xml'])
    }
    expect(robotsAllows(robots, '/products/other')).toBe(false)
    expect(robotsAllows(robots, '/products/kettle')).toBe(true)
    expect(robotsAllows(robots, '/products/kettle?v=1')).toBe(false)
    expect(robotsAllows(robots, '/robots.txt')).toBe(true)
  })

  it('detects challenge walls and rejects non-text content types', () => {
    expect(isChallenge(403, '<html>cf-chl-bypass Just a moment</html>')).toBe(true)
    expect(isChallenge(200, 'ok', { 'cf-mitigated': 'challenge' })).toBe(true)
    expect(isChallenge(200, '<html>price</html>')).toBe(false)
    expect(isReadableContentType('text/html; charset=utf-8')).toBe(true)
    expect(isReadableContentType('application/json')).toBe(true)
    expect(isReadableContentType('application/octet-stream')).toBe(false)
    expect(isReadableContentType('image/png')).toBe(false)
  })

  it('enforces per-host delay, serializes same-host requests and handles robots 4xx/5xx/429 semantics', async () => {
    const sleeps: number[] = []
    let clock = 10_000
    let active = 0
    let maxActive = 0
    const raw = async (url: string) => {
      active++
      maxActive = Math.max(maxActive, active)
      await new Promise((r) => setTimeout(r, 5))
      active--
      if (url.endsWith('/robots.txt')) {
        if (url.includes('allow404')) return okResp(url, '', 404)
        if (url.includes('deny500')) return okResp(url, '', 500)
        if (url.includes('temp429')) return okResp(url, '', 429)
        return okResp(url, 'User-agent: *\nCrawl-delay: 2\nAllow: /')
      }
      return okResp(url, '{}')
    }
    const fetcher = new PoliteFetcher(raw, {
      now: () => clock,
      sleep: async (ms) => { sleeps.push(ms); clock += ms },
    })
    await Promise.all([
      fetcher.get('https://shop-a.example.test/p1'),
      fetcher.get('https://shop-a.example.test/p2'),
    ])
    expect(maxActive).toBe(1)
    expect(sleeps.some((ms) => ms >= 2000)).toBe(true)
    expect((await fetcher.get('https://allow404.example.test/p')).status).toBe(200)
    await expect(fetcher.get('https://deny500.example.test/p')).rejects.toThrow()
    await expect(fetcher.get('https://temp429.example.test/p')).rejects.toThrow()

    let tries = 0
    const retrySleeps: number[] = []
    const retrying = withRetry({
      get: async (url) => (++tries < 3 ? okResp(url, '', 503) : okResp(url, 'ok', 200)),
    }, async (ms) => { retrySleeps.push(ms) })
    expect((await retrying.get('https://shop-a.example.test/p')).status).toBe(200)
    expect(retrySleeps).toEqual([1000, 2000])
  })
})

describe('VND parsing and extraction ladder', () => {
  it('parses VND formats faithfully and rejects points, orders, foreign currency and codes', () => {
    expect(parseVnd('1.290.000đ')).toBe(1_290_000)
    expect(parseVnd('1.290.000,00 VNĐ')).toBe(1_290_000)
    expect(parseVnd('1 290 000 ₫')).toBe(1_290_000)
    expect(parseVnd('12tr5')).toBe(12_500_000)
    expect(parseVnd('1tr500k')).toBe(1_500_000)
    expect(parseVnd('1,5 triệu')).toBe(1_500_000)
    expect(parseVnd('2000 điểm')).toBeNull()
    expect(parseVnd('1500 đơn')).toBeNull()
    expect(parseVnd('$199 USD')).toBeNull()
    expect(parseVnd('50%')).toBeNull()
    expect(parseVnd('HD9252')).toBeNull()
    expect(parseVnd(true)).toBeNull()
    expect(parseVnd(500)).toBeNull()
  })

  it('extracts via platform JSON, Woo Store API, JSON-LD and meta tags, and flags spikes without dropping them', async () => {
    const pages = new Map<string, FetchResp>([
      ['https://s1.example.test/products/kettle.js', okResp('https://s1.example.test/products/kettle.js', JSON.stringify({
        title: 'Kettle', variants: [{ id: 1, title: 'Default', price: 25000000, compare_at_price: 30000000, available: true }],
      }))],
      ['https://s2.example.test/product/pot.js', okResp('https://s2.example.test/product/pot.js', '', 404)],
      ['https://s2.example.test/wp-json/wc/store/v1/products?slug=pot', okResp('https://s2.example.test/wp-json/wc/store/v1/products?slug=pot', JSON.stringify([
        { name: 'Pot', is_in_stock: true, prices: { currency_code: 'VND', currency_minor_unit: 0, price: '450000', regular_price: '500000' } },
      ]))],
      ['https://s3.example.test/p', okResp('https://s3.example.test/p', '<script type="application/ld+json">{"@type":"Product","name":"Pan","offers":{"@type":"AggregateOffer","priceCurrency":"VND","lowPrice":300000,"highPrice":350000}}</script>')],
      ['https://s4.example.test/p', okResp('https://s4.example.test/p', '<meta property="product:price:currency" content="VND"><meta property="product:price:amount" content="990.000">')],
    ])
    const fake: Fetcher = { get: async (url) => pages.get(url) ?? okResp(url, '', 404) }
    expect((await extractPrice(fake, 'https://s1.example.test/products/kettle')).price).toBe(250_000)
    expect((await extractPrice(fake, 'https://s2.example.test/product/pot')).price).toBe(450_000)
    const ld = await extractPrice(fake, 'https://s3.example.test/p')
    expect(ld.price).toBe(300_000)
    expect(ld.confidence).toBe('low')
    const meta = await extractPrice(fake, 'https://s4.example.test/p', { previousPrice: 300_000, myPrice: 300_000 })
    expect(meta.price).toBe(990_000)
    expect(meta.flags).toContain('price_spike')
    expect(meta.confidence).toBe('low')
  })
})

describe('runRivalFetch and standOf failed state', () => {
  const seedBox = (rivalFetch?: { on?: boolean }) => {
    const held = bare({ name: 'Test Shop', currency: 'VND', lang: 'vi', zone: 'Asia/Ho_Chi_Minh' })
    held.house![0] = { ...held.house![0]!, me: 'owner-1', ...(rivalFetch ? { rivalFetch } : {}) }
    held.person = [{ id: 'owner-1', name: 'Owner', email: 'owner@example.com', role: '', team: '', access: 'owner', roles: [] }]
    held.table = [{
      id: 'goods', name: 'Products', one: 'Product', icon: 'Box', order: 1, views: [], by: 'owner-1', at: 1000,
      fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'code', name: 'Code', type: 'text' }, { id: 'price', name: 'Price', type: 'number' }],
      sell: { price: 'price', code: 'code', facts: [] },
    }]
    held.row = [{ id: 'p-1', table: 'goods', order: 1, values: { name: 'Kettle KT82', code: 'KT82', price: 300_000 }, by: 'owner-1', at: 1000, made: 1000 }]
    held.rival = [
      { id: 'r-ok', row: 'p-1', shop: 'Shop A', url: 'https://a.example.test/products/k', said: { same: true, by: 'owner-1', at: 1000 }, seen: [{ cents: 290_000, currency: 'VND', at: 1_000_000, by: 'owner-1' }], by: 'owner-1', at: 1000 },
      { id: 'r-fail', row: 'p-1', shop: 'Shop B', url: 'https://b.example.test/products/k', said: { same: true, by: 'owner-1', at: 1000 }, seen: [{ cents: 250_000, currency: 'VND', at: 2_000_000, by: 'owner-1' }], by: 'owner-1', at: 1000 },
    ]
    return new Box(memorySource(), held as never)
  }

  it('stays strictly OFF unless house.rivalFetch.on === true', async () => {
    const offUnset = seedBox()
    let calls = 0
    const r1 = await runRivalFetch(offUnset, { force: true, fetcher: { get: async (u) => { calls++; return okResp(u, '', 200) } } })
    expect(r1).toEqual({ ran: false, reason: 'off', checked: 0, ok: 0, failed: 0 })
    const offExplicit = seedBox({ on: false })
    const r2 = await runRivalFetch(offExplicit, { force: true, fetcher: { get: async (u) => { calls++; return okResp(u, '', 200) } } })
    expect(r2).toEqual({ ran: false, reason: 'off', checked: 0, ok: 0, failed: 0 })
    expect(calls).toBe(0)
  })

  it('appends good prices, preserves old seen on failure with lastOk, excludes failed from comparison, and never edits selling price', async () => {
    const box = seedBox({ on: true })
    const now1 = 200_000_000
    const res1 = await runRivalFetch(box, {
      force: true,
      now: () => now1,
      fetcher: {
        get: async (url) => {
          if (url === 'https://a.example.test/products/k.js') {
            return okResp(url, JSON.stringify({ title: 'Kettle', variants: [{ id: 1, title: 'Default', price: 28000000, available: true }] }))
          }
          return okResp(url, '', 503)
        },
      },
    })
    expect(res1).toEqual({ ran: true, checked: 2, ok: 1, failed: 1, status: 'partial' })
    expect(box.one('row', 'p-1')!.values.price).toBe(300_000)

    const okRival = box.one('rival', 'r-ok')!
    expect(okRival.seen.at(-1)?.cents).toBe(280_000)
    expect(okRival.failed).toBeUndefined()

    const failRival = box.one('rival', 'r-fail')!
    expect(failRival.seen).toEqual([{ cents: 250_000, currency: 'VND', at: 2_000_000, by: 'owner-1' }])
    expect(failRival.failed).toEqual({ at: now1, reason: 'http_error', lastOk: 2_000_000 })

    // Second failure preserves the original lastOk timestamp.
    const now2 = 300_000_000
    await runRivalFetch(box, { force: true, now: () => now2, fetcher: { get: async (u) => okResp(u, '', 503) } })
    expect(box.one('rival', 'r-fail')!.failed?.lastOk).toBe(2_000_000)
    expect(box.one('rival', 'r-ok')!.failed?.lastOk).toBe(now1)

    // standOf marks both failed and excludes them from count/cheapest/gap.
    const row = box.one('row', 'p-1')!
    const table = box.one('table', 'goods')!
    const house = box.one('house', 'house')!
    const thing = thingOf(box, house, table, row)!
    const stand = standOf(shelfOf(box), thing, box.all('rival'), now2)
    expect(stand.count).toHaveLength(0)
    expect(stand.cheapest).toBeUndefined()
    expect(stand.all.every((x) => x.quiet === 'failed')).toBe(true)

    // Manual price entry clears failed state.
    bringPrice(box, 'p-1', { shop: 'Shop A', url: 'https://a.example.test/products/k', cents: 295_000, currency: 'VND' }, now2 + 1000)
    expect(box.one('rival', 'r-ok')!.failed).toBeUndefined()
  })
})
