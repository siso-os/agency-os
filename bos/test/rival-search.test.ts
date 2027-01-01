// Targeted tests for the daily organic search pass, one-hop redirect wrapper, same-product guard,
// four-number board summary, access control (no cost leaked), UI copy guards, and Step 3 connect copy.
// Made-up data only; zero live network calls.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { thingsOf } from '../workspace/src/goods/list.ts'
import type { Fetcher, FetchResp } from '../workspace/src/prices/fetch.ts'
import { fromJsonLd, runRivalFetch } from '../workspace/src/prices/fetch.ts'
import { buildSearchBoard, fourNumbers, ownSearchRank, searchPosition, vnDay } from '../workspace/src/prices/search-board.ts'
import {
  OneHopFetcher,
  farPrices,
  parseSearchReply,
  runRivalSearch,
  sameProduct,
  searchFromEnv,
  type SearchSource,
} from '../workspace/src/prices/search.ts'

const NOW = Date.UTC(2026, 11, 20, 4, 0, 0) // 11:00 VN

function makeBox(overrides: {
  on?: boolean
  ownDomains?: string[]
  engines?: string[]
  dailyCap?: number
  perRun?: number
  minGapS?: number
  cost?: number
  price?: number | null
  title?: string
  brand?: string
} = {}) {
  const held = bare({ name: 'Test Shop', currency: 'VND', lang: 'vi', zone: 'Asia/Ho_Chi_Minh' })
  held.house![0] = {
    ...held.house![0]!,
    me: 'owner-1',
    currency: 'VND',
    ownAi: { on: true, deputyRoles: ['role-deputy'], contentRoles: ['role-product'], productCap: 20, priceBandPct: 10 },
    ...(overrides.on !== undefined || overrides.ownDomains !== undefined ? {
      rivalSearch: {
        on: overrides.on ?? true,
        ownDomains: overrides.ownDomains ?? ['myshop.example'],
        engines: overrides.engines ?? ['google', 'duckduckgo', 'bing', 'brave'],
        dailyCap: overrides.dailyCap ?? 100,
        perRun: overrides.perRun ?? 6,
        minGapS: overrides.minGapS ?? 5,
        restHours: 24,
        dailyDefault: 20,
      },
    } : {}),
  }
  held.role = [
    { id: 'role-deputy', name: 'Deputy', icon: 'Shield', order: 1, opens: ['tables'], parts: {}, tables: { goods: { sees: 'all', change: true, columns: {} } }, by: 'owner-1', at: 1 },
    { id: 'role-deputy-no-cost', name: 'Deputy restricted', icon: 'Shield', order: 2, opens: ['tables'], parts: {}, tables: { goods: { sees: 'all', change: true, columns: { cost: 'hidden' } } }, by: 'owner-1', at: 1 },
    { id: 'role-product', name: 'Product', icon: 'Package', order: 3, opens: ['tables'], parts: {}, tables: { goods: { sees: 'all', change: true, columns: { cost: 'hidden' } } }, by: 'owner-1', at: 1 },
    { id: 'role-sales', name: 'Sales', icon: 'Tag', order: 4, opens: ['tables'], parts: {}, tables: { goods: { sees: 'all', change: false, columns: { cost: 'hidden' } } }, by: 'owner-1', at: 1 },
  ]
  held.person = [
    { id: 'owner-1', name: 'Owner', email: 'owner@example.com', role: '', team: '', access: 'owner', roles: [] },
    { id: 'deputy-1', name: 'Deputy', email: 'deputy1@example.com', role: '', team: '', access: 'member', roles: ['role-deputy'] },
    { id: 'deputy-2', name: 'Deputy restricted', email: 'deputy2@example.com', role: '', team: '', access: 'member', roles: ['role-deputy-no-cost'] },
    { id: 'prod-1', name: 'Product', email: 'prod@example.com', role: '', team: '', access: 'member', roles: ['role-product'] },
    { id: 'sales-1', name: 'Sales', email: 'sales@example.com', role: '', team: '', access: 'member', roles: ['role-sales'] },
    { id: 'guest-1', name: 'Guest', email: 'guest@example.com', role: '', team: '', access: 'guest', roles: [] },
  ]
  held.table = [{
    id: 'goods',
    name: 'Goods',
    one: 'Good',
    icon: 'Box',
    order: 1,
    views: [],
    by: 'owner-1',
    at: 1,
    fields: [
      { id: 'name', name: 'Name', type: 'text' },
      { id: 'brand', name: 'Brand', type: 'text' },
      { id: 'sku', name: 'SKU', type: 'text' },
      { id: 'price', name: 'Price', type: 'money', currency: 'VND' },
      { id: 'cost', name: 'Cost', type: 'money', currency: 'VND' },
    ],
    sell: { price: 'price', code: 'sku', brand: 'brand', facts: [] },
    stock: { field: 'sku', cost: 'cost', moves: [] },
  }]
  const price = overrides.price === undefined ? 1_200_000 : overrides.price
  held.row = [{
    id: 'p-1',
    table: 'goods',
    order: 1,
    values: {
      name: overrides.title ?? 'Air Fryer Philips HD9252/90',
      brand: overrides.brand ?? 'Philips',
      sku: 'HD9252',
      ...(price === null ? {} : { price }),
      cost: overrides.cost ?? 777_000,
    },
    by: 'owner-1',
    at: 1,
    made: 1,
  }]
  return new Box(memorySource(), held)
}

const jsonLdPage = (url: string, name: string, price: number, opts: { sku?: string; inStock?: boolean; extraType?: boolean } = {}): FetchResp => ({
  status: 200,
  url,
  challenge: false,
  truncated: false,
  body: `<html><head><script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Product',
    name,
    url,
    ...(opts.sku ? { sku: opts.sku, mpn: opts.sku } : {}),
    offers: { '@type': 'Offer', priceCurrency: 'VND', price, availability: opts.inStock === false ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock' },
  })}</script></head></html>`,
})

describe('parseSearchReply', () => {
  it('handles ok, rong, lac_de, tu_choi, hong, drops IP hosts, deduplicates and caps at 10', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({
      url: `https://shop${i}.example/p/hd9252`,
      title: `Philips HD9252/90 #${i}`,
      engine: 'google',
    }))
    const ok = parseSearchReply({
      status: 200,
      body: JSON.stringify({
        results: [
          { url: 'http://127.0.0.1/secret', title: 'HD9252', engine: 'google' },
          { url: 'https://[::1]/secret', title: 'HD9252', engine: 'google' },
          many[0],
          many[0], // duplicate
          ...many.slice(1),
        ],
      }),
    }, 'google', 'HD925290')
    expect(ok.kind).toBe('ok')
    if (ok.kind === 'ok') {
      expect(ok.results).toHaveLength(10)
      expect(ok.results[0]!.domain).toBe('shop0.example')
      expect(ok.results[0]!.rank).toBe(1)
    }

    expect(parseSearchReply({ status: 200, body: JSON.stringify({ results: [] }) }, 'google', 'HD925290').kind).toBe('rong')
    expect(parseSearchReply({
      status: 200,
      body: JSON.stringify({ results: [{ url: 'https://social.example/post', title: 'Unrelated post', engine: 'google' }] }),
    }, 'google', 'HD925290').kind).toBe('lac_de')
    expect(parseSearchReply({
      status: 200,
      body: JSON.stringify({ results: [], unresponsive_engines: [['google', 'CAPTCHA']] }),
    }, 'google', 'HD925290').kind).toBe('tu_choi')
    expect(parseSearchReply({ status: 0, body: '' }, 'google', 'HD925290').kind).toBe('hong')
    expect(parseSearchReply({ status: 502, body: 'bad' }, 'google', 'HD925290').kind).toBe('hong')
    expect(parseSearchReply({ status: 200, body: '{not-json' }, 'google', 'HD925290').kind).toBe('hong')
  })
})

describe('OneHopFetcher', () => {
  it('follows one same-host/www redirect and refuses other hosts, http, private IP, and a second hop', async () => {
    const calls: string[] = []
    const responses = new Map<string, FetchResp>([
      ['https://shop.example/old', { status: 301, url: 'https://shop.example/old', body: '', challenge: false, truncated: false, location: 'https://www.shop.example/new' }],
      ['https://www.shop.example/new', { status: 302, url: 'https://www.shop.example/new', body: '', challenge: false, truncated: false, location: 'https://www.shop.example/final' }],
      ['https://shop.example/cross', { status: 302, url: 'https://shop.example/cross', body: '', challenge: false, truncated: false, location: 'https://other.example/x' }],
      ['https://shop.example/http', { status: 301, url: 'https://shop.example/http', body: '', challenge: false, truncated: false, location: 'http://shop.example/x' }],
      ['https://shop.example/ip', { status: 301, url: 'https://shop.example/ip', body: '', challenge: false, truncated: false, location: 'https://127.0.0.1/x' }],
      ['https://127.0.0.1/self-ip', { status: 301, url: 'https://127.0.0.1/self-ip', body: '', challenge: false, truncated: false, location: 'https://127.0.0.1/x' }],
    ])
    const inner: Fetcher = { async get(url) { calls.push(url); return responses.get(url)! } }
    const hop = new OneHopFetcher(inner)

    const r1 = await hop.get('https://shop.example/old')
    expect(r1.status).toBe(302) // second hop NOT followed
    expect(hop.followed).toEqual([{ from: 'https://shop.example/old', to: 'https://www.shop.example/new' }])

    expect((await hop.get('https://shop.example/cross')).status).toBe(302)
    expect((await hop.get('https://shop.example/http')).status).toBe(301)
    expect((await hop.get('https://shop.example/ip')).status).toBe(301)
    expect((await hop.get('https://127.0.0.1/self-ip')).status).toBe(301)
    expect(hop.skipped.map((s) => s.reason)).toEqual(['other_host', 'blocked_url', 'other_host', 'blocked_url'])
    expect(calls).toEqual([
      'https://shop.example/old',
      'https://www.shop.example/new',
      'https://shop.example/cross',
      'https://shop.example/http',
      'https://shop.example/ip',
      'https://127.0.0.1/self-ip',
    ])
  })
})

describe('sameProduct & farPrices & JSON-LD ma', () => {
  it('verifies model/codes/bundles/conflicts and flags far outliers', () => {
    const p = { name: 'Air Fryer Philips HD9252/90 4.1L', brand: 'Philips' }
    expect(sameProduct(p, ['Philips HD9252/90 4.1L'], [], 'Philips').outcome).toBe('ok')
    expect(sameProduct(p, ['Air Fryer'], ['HD9252/90'], 'Philips').outcome).toBe('ok')
    expect(sameProduct(p, ['Philips HD9252/90 6.2L'], [], 'Philips').outcome).toBe('khac_sp')
    expect(sameProduct(p, ['Philips HD9252/90 + HR2041/10'], [], 'Philips')).toEqual({ outcome: 'khac_sp', flags: ['ma_khac'] })
    expect(sameProduct(p, ['Bộ đôi Philips HD9252/90'], [], 'Philips')).toEqual({ outcome: 'khac_sp', flags: ['bo'] })
    expect(sameProduct(p, ['Philips HD9252/90 tặng quà'], [], 'Philips')).toEqual({ outcome: 'khac_sp', flags: ['combo'] })
    expect(sameProduct(p, ['Bosch HD9252/90'], [], 'Bosch').outcome).toBe('khac_sp')
    expect(sameProduct(p, ['Air Fryer 4.1L'], [], 'Philips').outcome).toBe('khong_ma')

    const parsed = fromJsonLd('https://a.example/p', jsonLdPage('https://a.example/p', 'Philips HD9252/90', 1_100_000, { sku: 'HD9252/90' }).body)
    expect(parsed?.ma).toEqual(['HD9252/90'])

    expect(farPrices([1_000_000])).toEqual([false])
    expect(farPrices([1_000_000, 4_000_000])).toEqual([true, true])
    expect(farPrices([1_000_000, 1_100_000, 5_000_000])).toEqual([false, false, true])
  })
})

describe('runRivalSearch', () => {
  it('stays strictly off without opt-in, env, or ownDomains', async () => {
    expect(searchFromEnv({})).toBeNull()
    expect(searchFromEnv({ COMPET_SEARXNG_URL: 'https://search.local', ZERO_EGRESS: '1' })).toBeNull()

    let calls = 0
    const src: SearchSource = { async ask() { calls++; return { status: 200, body: '{}' } } }
    const boxOff = makeBox({ on: false })
    expect((await runRivalSearch(boxOff, { source: src })).reason).toBe('off')
    const boxNoEnv = makeBox({ on: true })
    expect((await runRivalSearch(boxNoEnv, { source: null })).reason).toBe('no_source')
    const boxNoDomain = makeBox({ on: true, ownDomains: [] })
    expect((await runRivalSearch(boxNoDomain, { source: src })).reason).toBe('no_own_domain')
    expect(calls).toBe(0)
  })

  it('keeps own rank without counting price, deduplicates shops, ignores OOS, preserves selling price, and persists cap before call', async () => {
    const box = makeBox({ on: true, ownDomains: ['myshop.example'], price: 1_200_000 })
    let capDuringCall: number | undefined
    const src: SearchSource = {
      async ask(_q, engine) {
        capDuringCall = box.one('house', 'house')?.rivalSearch?.askedCount
        expect(engine).toBe('google')
        return {
          status: 200,
          body: JSON.stringify({
            results: [
              { url: 'https://shop-a.example/hd9252', title: 'Philips HD9252/90', engine: 'google' },
              { url: 'https://www.myshop.example/hd9252', title: 'My Philips HD9252/90', engine: 'google' },
              { url: 'https://shop-a.example/hd9252-dup', title: 'Philips HD9252/90 second page', engine: 'google' },
              { url: 'https://shop-b.example/hd9252', title: 'Philips HD9252/90', engine: 'google' },
              { url: 'https://shop-c.example/hd9252', title: 'Philips HD9252/90', engine: 'google' },
              { url: 'https://shop-oos.example/hd9252', title: 'Philips HD9252/90', engine: 'google' },
            ],
          }),
        }
      },
    }
    const pages = new Map<string, FetchResp>([
      ['https://shop-a.example/hd9252', jsonLdPage('https://shop-a.example/hd9252', 'Philips HD9252/90', 1_000_000)],
      ['https://shop-b.example/hd9252', jsonLdPage('https://shop-b.example/hd9252', 'Philips HD9252/90', 1_100_000)],
      ['https://shop-c.example/hd9252', jsonLdPage('https://shop-c.example/hd9252', 'Philips HD9252/90', 1_300_000)],
      ['https://shop-oos.example/hd9252', jsonLdPage('https://shop-oos.example/hd9252', 'Philips HD9252/90', 900_000, { inStock: false })],
    ])
    const fetcher: Fetcher = { async get(url) { return pages.get(url) ?? { status: 404, url, body: '', challenge: false, truncated: false } } }

    const res = await runRivalSearch(box, { source: src, fetcher, now: () => NOW, sleep: async () => {}, random: () => 0 })
    expect(capDuringCall).toBe(1) // persisted BEFORE sending
    expect(res.ok).toBe(1)
    expect(box.one('row', 'p-1')!.values.price).toBe(1_200_000) // never changes selling price

    const saved = box.one('row', 'p-1')!.rivalSearch!
    expect(saved.lastOkAt).toBe(NOW)
    expect(saved.results!.find((r) => r.rank === 2)?.reason).toBe('shop_minh')
    expect(saved.results!.find((r) => r.rank === 3)?.reason).toBe('trung_shop')
    expect(saved.results!.find((r) => r.rank === 6)?.reason).toBe('het_hang')

    const nums = fourNumbers(saved.results!, ['myshop.example'])
    expect(nums).toMatchObject({ low: 1_000_000, mid: 1_100_000, high: 1_300_000, shops: 3 })
    expect(ownSearchRank(saved.results!, ['myshop.example'])).toBe(2)
    expect(searchPosition(1_200_000, nums)).toMatchObject({ comparedTo: 'top5', side: 'inside' })

    // Mark as a daily key product so the next VN day asks again; a later off-topic reply never overwrites lastOkAt or results!
    box.patch('row', 'p-1', { rivalSearch: { ...box.one('row', 'p-1')!.rivalSearch, key: true } })
    const later = NOW + 86_400_000
    const offTopic: SearchSource = {
      async ask() {
        return { status: 200, body: JSON.stringify({ results: [{ url: 'https://random.example/x', title: 'Random news', engine: 'google' }] }) }
      },
    }
    await runRivalSearch(box, { source: offTopic, fetcher, now: () => later, sleep: async () => {}, random: () => 0 })
    const afterOff = box.one('row', 'p-1')!.rivalSearch!
    expect(afterOff.lastOutcome).toBe('lac_de')
    expect(afterOff.lastOkAt).toBe(NOW)
    expect(afterOff.results).toHaveLength(6)
    expect(ownSearchRank(afterOff.results!, ['myshop.example'])).toBe(2)
  })

  it('stops after 3 refusals resting engines, and stops on hong resting NO engine', async () => {
    const boxRefuse = makeBox({ on: true, engines: ['google', 'duckduckgo', 'bing', 'brave'] })
    const asked: string[] = []
    const refuseSrc: SearchSource = {
      async ask(_q, engine) {
        asked.push(engine)
        return { status: 200, body: JSON.stringify({ results: [], unresponsive_engines: [[engine, 'CAPTCHA']] }) }
      },
    }
    const r1 = await runRivalSearch(boxRefuse, { source: refuseSrc, now: () => NOW, sleep: async () => {}, random: () => 0 })
    expect(asked).toEqual(['google', 'duckduckgo', 'bing'])
    expect(r1.stop).toBe('refused')
    const resting = boxRefuse.one('house', 'house')!.rivalSearch!.restingEngines!
    expect(Object.keys(resting).sort()).toEqual(['bing', 'duckduckgo', 'google'])

    const boxDown = makeBox({ on: true, engines: ['google', 'duckduckgo'] })
    const downSrc: SearchSource = { async ask() { return { status: 0, body: '' } } }
    const r2 = await runRivalSearch(boxDown, { source: downSrc, now: () => NOW, sleep: async () => {}, random: () => 0 })
    expect(r2.stop).toBe('source_down')
    expect(Object.keys(boxDown.one('house', 'house')!.rivalSearch!.restingEngines!)).toEqual([])
    expect(boxDown.one('house', 'house')!.rivalSearch!.askedDay).toBe(vnDay(NOW))
  })

  it('never fetches rejected rival pairs in runRivalFetch', async () => {
    const box = makeBox({ on: false })
    box.patch('house', 'house', { rivalFetch: { on: true } })
    box.put('rival', { id: 'rej-1', row: 'p-1', shop: 'Bad', url: 'https://bad.example/p', said: { same: false, by: 'owner-1', at: 1 }, seen: [], by: 'owner-1', at: 1 })
    let fetched = 0
    const res = await runRivalFetch(box, { fetcher: { async get(url) { fetched++; return jsonLdPage(url, 'x', 100_000) } }, force: true })
    expect(res.ran).toBe(false)
    expect(fetched).toBe(0)
  })
})

describe('access control & copy rules', () => {
  it('shows cost to owner and any staff allowed by the app cost rule; hides cost key when cost is hidden and denies guest', () => {
    const box = makeBox({ on: true, cost: 777_000, price: 1_200_000 })
    const things = thingsOf(box)

    for (const id of ['owner-1', 'deputy-1']) {
      const board = buildSearchBoard(box, things, box.one('person', id), NOW)
      expect(board.allowed).toBe(true)
      expect(board.canManage).toBe(true)
      expect(board.canSeeCost).toBe(true)
      expect(board.items[0]!.cost).toBe(777_000)
    }

    for (const id of ['deputy-2', 'prod-1', 'sales-1']) {
      const board = buildSearchBoard(box, things, box.one('person', id), NOW)
      expect(board.allowed).toBe(true)
      expect(board.canSeeCost).toBe(false)
      expect('cost' in board.items[0]!).toBe(false)
      expect('marginPct' in board.items[0]!).toBe(false)
      expect(board.canManage).toBe(id === 'deputy-2')
      expect(board.canAsk).toBe(id === 'deputy-2' || id === 'prod-1')
    }

    const guestBoard = buildSearchBoard(box, things, box.one('person', 'guest-1'), NOW)
    expect(guestBoard.allowed).toBe(false)
    expect(guestBoard.items).toEqual([])
  })

  it('never names the search backend in UI copy and fixes ChatGPT/Claude Step 3 copy to sign-in only', () => {
    const srcRoot = join(import.meta.dirname, '../workspace/src')
    for (const rel of ['goods-stalls/search.tsx', 'goods-stalls/search-words.ts', 'goods-stalls/search.css']) {
      expect(readFileSync(join(srcRoot, rel), 'utf8')).not.toMatch(/searxng/i)
    }
    const apps = readFileSync(join(srcRoot, 'apps/apps.tsx'), 'utf8')
    const chatgptLines = apps.match(/step3ChatGpt:\s*'[^']+'/g) ?? []
    const claudeLines = apps.match(/step3Claude:\s*'[^']+'/g) ?? []
    expect(chatgptLines).toHaveLength(2)
    expect(claudeLines).toHaveLength(2)
    for (const line of [...chatgptLines, ...claudeLines]) {
      expect(line).not.toMatch(/paste your key|dán khoá/i)
    }
    expect(apps).toMatch(/step3Muse:.*paste your key/i)
  })
})
