import { describe, expect, it } from 'vitest'
import { NotThere, openReach } from '../server/reach.ts'
import { checkDocLink, checkDocLinks, extractDocUrls, type DocUrlProbe } from './doc-links.ts'

describe('product documentation dead-link checker', () => {
  it('classifies healthy 200, HEAD->GET 405 fallback, 404/410, 5xx, timeout, and redirect loops', async () => {
    const probe: DocUrlProbe = async (url, { method, signal }) => {
      switch (url.href) {
        case 'https://docs.example.com/manual.pdf':
          return { status: 200 }
        case 'https://docs.example.com/no-head.pdf':
          return method === 'HEAD' ? { status: 405 } : { status: 200 }
        case 'https://docs.example.com/missing.pdf':
          return { status: 404 }
        case 'https://docs.example.com/retired.pdf':
          return { status: 410 }
        case 'https://docs.example.com/broken.pdf':
          return { status: 503 }
        case 'https://docs.example.com/loop-a':
          return { status: 302, location: 'https://docs.example.com/loop-b' }
        case 'https://docs.example.com/loop-b':
          return { status: 302, location: 'https://docs.example.com/loop-a' }
        case 'https://docs.example.com/slow.pdf':
          return await new Promise((_, reject) => {
            signal.addEventListener('abort', () => reject(new DOMException('timed out', 'TimeoutError')))
          })
        default:
          return { status: 404 }
      }
    }

    const report = await checkDocLinks(
      [
        { url: 'https://docs.example.com/manual.pdf', productId: 'sku-1', field: 'manual' },
        { url: 'https://docs.example.com/no-head.pdf', productId: 'sku-2', field: 'datasheet' },
        { url: 'https://docs.example.com/missing.pdf', productId: 'sku-3', field: 'manual' },
        { url: 'https://docs.example.com/retired.pdf', productId: 'sku-4', field: 'manual' },
        { url: 'https://docs.example.com/broken.pdf', productId: 'sku-5', field: 'warranty' },
        { url: 'https://docs.example.com/loop-a', productId: 'sku-6', field: 'spec' },
        { url: 'https://docs.example.com/slow.pdf', productId: 'sku-7', field: 'spec' },
      ],
      { probe, timeoutMs: 40, concurrency: 3 },
    )

    expect(report.total).toBe(7)
    expect(report.healthy).toBe(2)
    expect(report.dead).toBe(5)
    expect(report.counts.ok).toBe(2)
    expect(report.counts['404']).toBe(2)
    expect(report.counts['5xx']).toBe(1)
    expect(report.counts.redirect_loop).toBe(1)
    expect(report.counts.timeout).toBe(1)
    expect(report.results.find((r) => r.productId === 'sku-6')?.classification).toBe('redirect_loop')
    expect(report.results.find((r) => r.productId === 'sku-7')?.classification).toBe('timeout')
  })

  it('PLANTED FAULT: blocks SSRF private IPs on both initial URL and redirect hops', async () => {
    const direct = await checkDocLink('http://127.0.0.1/internal.pdf', { reach: openReach() })
    expect(direct.ok).toBe(false)
    expect(direct.classification).toBe('ssrf_blocked')

    const metadata = await checkDocLink('http://169.254.169.254/latest/meta-data/')
    expect(metadata.ok).toBe(false)
    expect(metadata.classification).toBe('ssrf_blocked')

    const redirectToPrivate: DocUrlProbe = async (url) => {
      if (url.href === 'https://docs.example.com/bounce') {
        return { status: 302, location: 'http://10.0.0.1/secret-manual.pdf' }
      }
      throw new NotThere('inside')
    }
    const bounced = await checkDocLink('https://docs.example.com/bounce', { probe: redirectToPrivate })
    expect(bounced.ok).toBe(false)
    expect(bounced.classification).toBe('ssrf_blocked')
  })

  it('enforces bounded concurrency and deduplicates shared doc URLs across products', async () => {
    let active = 0
    let maxActive = 0
    let probes = 0

    const probe: DocUrlProbe = async () => {
      probes += 1
      active += 1
      maxActive = Math.max(maxActive, active)
      await new Promise((r) => setTimeout(r, 15))
      active -= 1
      return { status: 200 }
    }

    const items = [
      { url: 'https://docs.example.com/shared.pdf', productId: 'p1' },
      { url: 'https://docs.example.com/shared.pdf', productId: 'p2' },
      { url: 'https://docs.example.com/a.pdf', productId: 'p3' },
      { url: 'https://docs.example.com/b.pdf', productId: 'p4' },
      { url: 'https://docs.example.com/c.pdf', productId: 'p5' },
      { url: 'https://docs.example.com/d.pdf', productId: 'p6' },
      { url: 'https://docs.example.com/e.pdf', productId: 'p7' },
    ]

    const report = await checkDocLinks(items, { probe, concurrency: 2 })
    expect(report.total).toBe(7)
    expect(report.uniqueUrls).toBe(6)
    expect(probes).toBe(6)
    expect(maxActive).toBeLessThanOrEqual(2)
    expect(report.healthy).toBe(7)
  })

  it('extracts documentation URLs from Markdown and plain product notes', () => {
    const urls = extractDocUrls(
      'See [User Guide](https://docs.example.com/guide.pdf) and datasheet at https://docs.example.com/spec-v2.pdf.',
    )
    expect(urls).toEqual(['https://docs.example.com/guide.pdf', 'https://docs.example.com/spec-v2.pdf'])
  })
})
