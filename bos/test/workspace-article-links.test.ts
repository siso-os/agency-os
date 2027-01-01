// Real-server and pure tests for per-channel article coverage ("đã có / còn thiếu / cần sửa"),
// missing/needs-fix lists, and the ONE shared server function reportArticleLinks (UI + AI tools).
import { afterEach, describe, expect, it } from 'vitest'
import type { Role } from '../workspace/src/base/model.ts'
import { channelCoverageOf, reportArticleLinks } from '../workspace/src/marketing/copy/article-links.ts'
import { goodsOf } from '../workspace/src/till/goods.ts'
import { came, open, shutAll } from './workspace-ways-kit.ts'

afterEach(async () => { await shutAll() })

function seedCatalogue(os: Awaited<ReturnType<typeof open>>) {
  const table = os.box.all('table')[0]!
  const currency = os.box.one('house', 'house')!.currency
  const now = Date.now()
  os.box.put('table', {
    ...table,
    fields: [
      { id: 'name', name: 'Tên', type: 'text' },
      { id: 'code', name: 'Mã hàng', type: 'text' },
      { id: 'price', name: 'Giá bán', type: 'money', currency },
    ],
    sell: { price: 'price', code: 'code' },
  })
  os.box.put('row', { id: 'p1', table: table.id, order: 1, by: 'ann', at: now, made: now, values: { name: 'Đèn bàn học', code: 'DEN-01', price: 450_000 } })
  os.box.put('row', { id: 'p2', table: table.id, order: 2, by: 'ann', at: now, made: now, values: { name: 'Ghế xoay văn phòng', code: 'GHE-02', price: 1_900_000 } })
  os.box.put('row', { id: 'p3', table: table.id, order: 3, by: 'ann', at: now, made: now, values: { name: 'Bàn phím cơ', code: 'BP-03', price: 1_200_000 } })
  os.box.put('row', { id: 'p4', table: table.id, order: 4, by: 'ann', at: now, made: now, values: { name: 'Chuột không dây', code: 'CHUOT-04', price: 350_000 } })
  // p2 has a rejected web article (cần sửa); p3 has a draft waiting for review (còn thiếu).
  os.box.put('copy', { id: 'c-rej', good: 'p2', channel: 'web_article', state: 'no', words: 'Nháp lỗi', by: 'ann', at: now - 1000 })
  os.box.put('copy', { id: 'c-ask', good: 'p3', channel: 'web_article', state: 'asks', words: 'Nháp chờ duyệt', by: 'ann', at: now - 1000 })
  return { now }
}

describe('articles coverage and shared reportArticleLinks server function', () => {
  it('computes exact per-channel has / missing / needsFix counts and lists', async () => {
    const os = await open()
    const { now } = seedCatalogue(os)
    const me = os.box.one('person', 'ann')!
    // Directly report p1 via the shared server function (same path AI tools call).
    const res = reportArticleLinks(os.box, me, {
      channel: 'web_article',
      entries: [{ sku: 'DEN-01', url: 'https://shop.example.com/bai-viet/den-01' }],
    }, now + 10)
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.summary).toEqual({ created: 1, updated: 0, duplicate: 0, invalid: 0, unmatched: 0, total: 1 })
    const createdCopy = res.changes[0]!.now as never
    os.box.put('copy', createdCopy)

    const cov = channelCoverageOf(os.box, goodsOf(os.box), os.box.all('copy'))
    const web = cov.find((c) => c.channel === 'web_article')!
    expect(web.total).toBe(4)
    expect(web.has).toBe(1)
    expect(web.needsFix).toBe(2)
    expect(web.missing).toBe(1)
    expect(web.needsFixGoods.map((g) => [g.id, g.reason]).sort()).toEqual([['p2', 'rejected'], ['p3', 'gate']])
    expect(web.missingGoods.map((g) => [g.id, g.reason])).toEqual([['p4', 'missing']])
    const social = cov.find((c) => c.channel === 'social')!
    expect(social.has).toBe(0)
    expect(social.missing).toBe(4)
    expect(social.needsFix).toBe(0)
  })

  it('bulk-pastes links over HTTP, handles created/updated/duplicate/invalid/unmatched, and re-paste writes nothing twice', async () => {
    const os = await open()
    seedCatalogue(os)
    await os.box.settled()
    const editor = await came(os, 'bob')
    const url = '/api/modules/marketing/article-links'
    const paste = [
      '# comment line ignored',
      'DEN-01\thttps://shop.example.com/bai/den-01',
      'DEN-01\thttps://shop.example.com/bai/den-01',
      'GHE-02 | web_article | https://shop.example.com/bai/ghe-02',
      'CHUOT-04 social https://social.example.com/post/chuot-04',
      'BP-03 http://insecure.example.com/bp-03',
      'BP-03 javascript:alert(1)',
      'NO-SUCH-99 https://shop.example.com/bai/missing',
    ].join('\n')

    const r1 = await editor.say<{ ok: boolean; summary: { created: number; updated: number; duplicate: number; invalid: number; unmatched: number; total: number } }>('POST', url, { text: paste, channel: 'web_article' })
    expect(r1.status).toBe(200)
    expect(r1.summary).toEqual({ created: 2, updated: 1, duplicate: 1, invalid: 2, unmatched: 1, total: 7 })
    expect(os.box.all('copy').find((c) => c.id === 'c-rej')?.publishedUrl).toBe('https://shop.example.com/bai/ghe-02')
    const countAfterFirst = os.box.all('copy').length
    expect(countAfterFirst).toBe(4)

    // Re-submitting the exact same batch reports all valid links as duplicate with zero new records.
    const r2 = await editor.say<{ ok: boolean; summary: { created: number; updated: number; duplicate: number; invalid: number; unmatched: number } }>('POST', url, { text: paste, channel: 'web_article' })
    expect(r2.status).toBe(200)
    expect(r2.summary.created).toBe(0)
    expect(r2.summary.updated).toBe(0)
    expect(r2.summary.duplicate).toBe(4)
    expect(os.box.all('copy').length).toBe(countAfterFirst)
  })

  it('refuses a read-only person without marketing edit rights on the server', async () => {
    const os = await open()
    seedCatalogue(os)
    const viewerRole: Role = {
      id: 'viewer-mkt', name: 'Chỉ xem', icon: 'Eye:info', order: 99, opens: [], by: 'ann', at: Date.now(),
      tables: {}, rest: { sees: 'all' },
      parts: { marketing: { sees: 'all' } },
    }
    os.box.put('role', viewerRole)
    os.box.patch('person', 'bob', { roles: ['viewer-mkt'] })
    await os.box.settled()

    const viewer = await came(os, 'bob')
    const res = await viewer.say<{ ok: boolean; why: string }>('POST', '/api/modules/marketing/article-links', {
      text: 'DEN-01 https://shop.example.com/bai/den-01',
    })
    expect(res.status).toBe(403)
    expect(res.why).toBe('denied')
    expect(os.box.all('copy').filter((c) => c.publishedUrl)).toHaveLength(0)
  })
})
