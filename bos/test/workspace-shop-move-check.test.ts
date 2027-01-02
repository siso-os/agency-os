import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { goodsIn } from '../workspace/src/shop/goods.ts'
import { moveShop, oldUrls } from '../workspace/src/shop/move.ts'
import {
  formatCutoverReport,
  hasNoindexHeader,
  hasNoindexMeta,
  isSoft404,
  verifyRedirectCutover,
  type CutoverResponse,
  type CutoverTransport,
} from '../workspace/src/shop/move-check.ts'
import { shopHeld } from './shop-goods.ts'

const GOOD_HTML = '<!doctype html><html><head><title>Brook Kettle — Harbour Shop</title></head><body><h1>Brook Kettle</h1><p>Enamelled steel kettle built for daily brewing.</p></body></html>'

function fakeTransport(routes: Record<string, CutoverResponse | (() => never)>): CutoverTransport {
  return async (url) => {
    const parsed = new URL(url)
    const key = parsed.pathname + parsed.search
    const hit = routes[url] ?? routes[key]
    if (!hit) return { status: 404, headers: { 'content-type': 'text/html' }, text: async () => '<html><body>Not Found</body></html>' }
    if (typeof hit === 'function') return hit()
    return hit
  }
}

const redirect = (location: string, status = 301): CutoverResponse => ({
  status,
  headers: { location },
  text: async () => '',
})

const htmlPage = (html: string, headers: Record<string, string> = {}): CutoverResponse => ({
  status: 200,
  headers: { 'content-type': 'text/html; charset=utf-8', ...headers },
  text: async () => html,
})

describe('SEO redirect cutover verifier (shop/move-check.ts)', () => {
  it('passes clean single-hop 301 redirects produced by moveShop()', async () => {
    const store = goodsIn(new Box(memorySource(), shopHeld()))
    const rules = moveShop(store, [{ slug: 'refund-policy' }], oldUrls([
      'https://old.test/products/brook-kettle/',
      '/collections/cooking',
      '/pages/refund-policy',
    ]))
    expect(rules.length).toBe(3)

    const routes: Record<string, CutoverResponse> = {}
    for (const r of rules) {
      routes[r.from] = redirect(r.to, 301)
      routes[r.to] = htmlPage(GOOD_HTML)
    }

    const report = await verifyRedirectCutover('https://shop.example', rules, {
      transport: fakeTransport(routes),
      checkLiveUrls: ['/collections/all'],
    })
    // /collections/all is missing in routes above -> add it and verify green
    expect(report.ok).toBe(false)
    expect(report.issues[0]?.kind).toBe('broken-destination')

    routes['/collections/all'] = htmlPage(GOOD_HTML)
    const green = await verifyRedirectCutover('https://shop.example', rules, {
      transport: fakeTransport(routes),
      checkLiveUrls: ['/collections/all'],
    })
    expect(green.ok).toBe(true)
    expect(green.checked).toBe(4)
    expect(green.passed).toBe(4)
    expect(green.failed).toBe(0)
    expect(green.issues).toEqual([])
    expect(formatCutoverReport(green)).toMatch(/^PASS seo-cutover/)
  })

  it('planted fault: detects multi-hop redirect chains', async () => {
    const transport = fakeTransport({
      '/products/old-kettle': redirect('/products/mid-kettle', 301),
      '/products/mid-kettle': redirect('/products/brook-kettle/kettle-red', 301),
      '/products/brook-kettle/kettle-red': htmlPage(GOOD_HTML),
    })

    const report = await verifyRedirectCutover(
      'https://shop.example',
      [{ from: '/products/old-kettle', to: '/products/brook-kettle/kettle-red' }],
      { transport },
    )
    expect(report.ok).toBe(false)
    expect(report.issues.some((i) => i.kind === 'redirect-chain')).toBe(true)
    expect(report.results[0]?.hops.length).toBe(2)
  })

  it('planted fault: detects redirect loops (self-loop and 2-hop cycle)', async () => {
    const transport = fakeTransport({
      '/products/self': redirect('/products/self', 301),
      '/products/a': redirect('/products/b', 301),
      '/products/b': redirect('/products/a', 301),
    })

    const report = await verifyRedirectCutover(
      'https://shop.example',
      [
        { from: '/products/self', to: '/products/final' },
        { from: '/products/a', to: '/products/final' },
      ],
      { transport },
    )
    expect(report.ok).toBe(false)
    expect(report.failed).toBe(2)
    expect(report.issues.filter((i) => i.kind === 'redirect-loop')).toHaveLength(2)
  })

  it('planted fault: detects fake 200 on unredirected old URL and soft-404 on destination', async () => {
    const transport = fakeTransport({
      // Old URL serves an SPA shell HTTP 200 instead of redirecting
      '/products/old-spa': htmlPage(GOOD_HTML),
      // Old URL redirects, but destination is a soft-404 page returning HTTP 200
      '/products/old-soft': redirect('/products/missing-item', 301),
      '/products/missing-item': htmlPage('<html><head><title>404 — Page not found</title></head><body><h1>Page not found</h1></body></html>'),
      // Old URL redirects, but destination is a blank/minimal 200 shell
      '/products/old-blank': redirect('/products/empty-shell', 301),
      '/products/empty-shell': htmlPage('<html><body><div id="root"></div></body></html>'),
    })

    const report = await verifyRedirectCutover(
      'https://shop.example',
      [
        { from: '/products/old-spa', to: '/products/new-spa' },
        { from: '/products/old-soft', to: '/products/missing-item' },
        { from: '/products/old-blank', to: '/products/empty-shell' },
      ],
      { transport },
    )
    expect(report.ok).toBe(false)
    expect(report.failed).toBe(3)
    expect(report.results[0]?.issues.some((i) => i.kind === 'unexpected-200-on-source')).toBe(true)
    expect(report.results[1]?.issues.some((i) => i.kind === 'soft-404')).toBe(true)
    expect(report.results[2]?.issues.some((i) => i.kind === 'soft-404')).toBe(true)
  })

  it('planted fault: detects stray noindex in X-Robots-Tag header and HTML meta tag (and ignores commented meta)', async () => {
    const transport = fakeTransport({
      '/old/header-noindex': redirect('/new/header-noindex', 301),
      '/new/header-noindex': htmlPage(GOOD_HTML, { 'X-Robots-Tag': 'noindex, nofollow' }),
      '/old/meta-noindex': redirect('/new/meta-noindex', 301),
      '/new/meta-noindex': htmlPage(
        '<html><head><meta content="index, noindex" name="robots"></head><body><h1>Valid product copy that is long enough</h1></body></html>',
      ),
      '/old/commented-ok': redirect('/new/commented-ok', 301),
      '/new/commented-ok': htmlPage(
        '<html><head><!-- <meta name="robots" content="noindex"> --><title>Good</title></head><body><h1>Valid product copy that is long enough</h1></body></html>',
      ),
    })

    const report = await verifyRedirectCutover(
      'https://shop.example',
      [
        { from: '/old/header-noindex', to: '/new/header-noindex' },
        { from: '/old/meta-noindex', to: '/new/meta-noindex' },
        { from: '/old/commented-ok', to: '/new/commented-ok' },
      ],
      { transport },
    )
    expect(report.ok).toBe(false)
    expect(report.results[0]?.issues.some((i) => i.kind === 'stray-noindex')).toBe(true)
    expect(report.results[1]?.issues.some((i) => i.kind === 'stray-noindex')).toBe(true)
    expect(report.results[2]?.ok).toBe(true)
    expect(hasNoindexHeader({ 'x-robots-tag': 'googlebot: noindex' })).toBe(true)
    expect(hasNoindexMeta('<meta name=\'googlebot\' content=\'noindex\'>')).toBe(true)
    expect(isSoft404('<html><body><h1>Không tìm thấy trang</h1></body></html>')).not.toBeNull()
  })

  it('planted fault: flags temporary 302, destination mismatch, missing Location, and transport errors', async () => {
    const transport = fakeTransport({
      '/old/temp': redirect('/new/temp', 302),
      '/new/temp': htmlPage(GOOD_HTML),
      '/old/wrong-dest': redirect('/', 301),
      '/': htmlPage(GOOD_HTML),
      '/old/no-loc': { status: 301, headers: {} },
      '/old/boom': () => { throw new Error('ECONNREFUSED') },
    })

    const report = await verifyRedirectCutover(
      'https://shop.example',
      [
        { from: '/old/temp', to: '/new/temp' },
        { from: '/old/wrong-dest', to: '/new/expected' },
        { from: '/old/no-loc', to: '/new/no-loc' },
        { from: '/old/boom', to: '/new/boom' },
      ],
      { transport },
    )
    expect(report.ok).toBe(false)
    expect(report.results[0]?.issues.some((i) => i.kind === 'temporary-redirect')).toBe(true)
    expect(report.results[1]?.issues.some((i) => i.kind === 'destination-mismatch')).toBe(true)
    expect(report.results[2]?.issues.some((i) => i.kind === 'missing-location')).toBe(true)
    expect(report.results[3]?.issues.some((i) => i.kind === 'fetch-error')).toBe(true)
    expect(formatCutoverReport(report)).toContain('[temporary-redirect]')
  })

  it('fails closed on empty redirect list and invalid baseUrl', async () => {
    const empty = await verifyRedirectCutover('https://shop.example', [], { transport: fakeTransport({}) })
    expect(empty.ok).toBe(false)
    await expect(verifyRedirectCutover('ftp://shop.example', [])).rejects.toThrow(/http or https/)
  })
})
