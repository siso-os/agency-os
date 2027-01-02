// Comprehensive unit, REST API, MCP, and RBAC tests for unified channel post links,
// auto-channel detection, canonical cross-door dedupe, bulk 1..50 recording + clarification,
// 24-hour undo, consent/revoke removal, linkless posts, and staff self-report.
import { afterEach, describe, expect, it } from 'vitest'
import type { Role } from '../workspace/src/base/model.ts'
import { dayKey } from '../workspace/src/fields/values.ts'
import { hands, speak } from '../workspace/src/hands/mcp.ts'
import {
  MAX_POST_LINK_BATCH,
  POST_LINK_UNDO_MS,
  canonicalPostUrl,
  collectPostLinks,
  detectPostChannelFromUrl,
  normalizeSafeUrl,
  postLinksFunnelOf,
  postLinksReportOf,
  recordPostLinks,
  revokePostLink,
  safeHref,
  undoPostLink,
} from '../workspace/src/marketing/post-links.ts'
import { channelCoverageOf } from '../workspace/src/marketing/copy/article-links.ts'
import { doneOf } from '../workspace/src/marketing/team.ts'
import { goodsOf } from '../workspace/src/till/goods.ts'
import { came, open, shutAll } from './workspace-ways-kit.ts'

afterEach(async () => { await shutAll() })

function seedShop(os: Awaited<ReturnType<typeof open>>, now = Date.now()) {
  const table = os.box.all('table')[0]!
  const currency = os.box.one('house', 'house')!.currency
  os.box.put('table', {
    ...table,
    fields: [
      { id: 'name', name: 'Tên sản phẩm', type: 'text' },
      { id: 'code', name: 'Mã hàng', type: 'text' },
      { id: 'price', name: 'Giá bán', type: 'money', currency },
      { id: 'cost', name: 'Giá vốn', type: 'money', currency },
      { id: 'qty', name: 'Tồn kho', type: 'number' },
    ],
    sell: { price: 'price', code: 'code' },
    stock: { field: 'qty', moves: [], cost: 'cost' },
  })
  os.box.put('row', { id: 'p1', table: table.id, order: 1, by: 'ann', at: now, made: now, values: { name: 'Đèn bàn học', code: 'DEN-01', price: 450_000, cost: 210_000 } })
  os.box.put('row', { id: 'p2', table: table.id, order: 2, by: 'ann', at: now, made: now, values: { name: 'Đèn ngủ cảm ứng', code: 'DEN-02', price: 320_000, cost: 140_000 } })
  os.box.put('row', { id: 'p3', table: table.id, order: 3, by: 'ann', at: now, made: now, values: { name: 'Ghế xoay văn phòng', code: 'GHE-03', price: 1_900_000, cost: 980_000 } })
  os.box.put('row', { id: 'p4', table: table.id, order: 4, by: 'ann', at: now, made: now, values: { name: 'Bàn phím cơ', code: 'BP-04', price: 1_200_000, cost: 650_000 } })
  os.box.put('outlet', { id: 'out-fb', net: 'facebook', name: 'Trang Facebook chính', by: 'ann', at: now })
  os.box.put('outlet', { id: 'out-ig', net: 'instagram', name: 'Trang Instagram chính', by: 'ann', at: now })
  return { table, now }
}

describe('URL validation, auto-channel detection, and canonicalization', () => {
  it('auto-detects all 6 channels from valid http(s) URLs and rejects unsafe schemes', () => {
    expect(detectPostChannelFromUrl('https://facebook.com/example/posts/1')).toBe('facebook')
    expect(detectPostChannelFromUrl('https://www.fb.com/example/posts/1')).toBe('facebook')
    expect(detectPostChannelFromUrl('https://fb.watch/example1/')).toBe('facebook')
    expect(detectPostChannelFromUrl('https://instagram.com/p/example1')).toBe('instagram')
    expect(detectPostChannelFromUrl('https://instagr.am/p/example1')).toBe('instagram')
    expect(detectPostChannelFromUrl('https://tiktok.com/@example/video/1')).toBe('tiktok')
    expect(detectPostChannelFromUrl('https://youtube.com/watch?v=example1')).toBe('youtube')
    expect(detectPostChannelFromUrl('https://youtu.be/example1')).toBe('youtube')
    expect(detectPostChannelFromUrl('https://g.page/r/example1')).toBe('google_business')
    expect(detectPostChannelFromUrl('https://maps.google.com/?cid=12345')).toBe('google_business')
    expect(detectPostChannelFromUrl('https://www.google.com/maps/place/Example')).toBe('google_business')
    expect(detectPostChannelFromUrl('https://business.google.com/posts/l/1')).toBe('google_business')
    expect(detectPostChannelFromUrl('https://shop.example.com/products/den-01')).toBe('web')
    expect(detectPostChannelFromUrl('http://shop.example.com/products/den-01')).toBe('web')

    for (const bad of [
      'javascript:alert(1)',
      'JAVASCRIPT:alert(document.cookie)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      'ftp://example.com/post/1',
      'file:///etc/passwd',
      'https://user:pass@example.com/post/1',
      'https://localhost/post/1',
      'not-a-url',
      '',
    ]) {
      expect(normalizeSafeUrl(bad), bad).toBeUndefined()
      expect(detectPostChannelFromUrl(bad), bad).toBeUndefined()
      expect(safeHref(bad), bad).toBeUndefined()
    }
  })

  it('canonicalizes host case, www/m prefix, trailing slash, tracking params, and fragment', () => {
    const a = canonicalPostUrl('https://WWW.Facebook.com/example/posts/1/?fbclid=xyz&utm_source=ig#top')
    const b = canonicalPostUrl('https://m.facebook.com/example/posts/1')
    const c = canonicalPostUrl('https://facebook.com/example/posts/1/')
    expect(a).toBe('https://facebook.com/example/posts/1')
    expect(b).toBe(a)
    expect(c).toBe(a)
  })
})

describe('unified single-source post links, bulk recording, dedupe, 24h undo, and revoke', () => {
  it('supports bulk 1..50 recording, rejects >50, returns needs_clarification for ambiguous products, and keeps exact funnel parity', async () => {
    const os = await open()
    const { now } = seedShop(os)
    const owner = os.box.one('person', 'ann')!

    const res = recordPostLinks(os.box, owner, {
      via: 'api',
      items: [
        { productRef: 'DEN-01', url: 'https://facebook.com/example/posts/1' },
        { productRef: 'DEN-01', url: 'https://www.facebook.com/example/posts/1/?fbclid=dup' }, // duplicate in same batch
        { productRef: 'Đèn', url: 'https://instagram.com/p/example1' }, // ambiguous: matches p1 and p2
        { productRef: 'GHE-03', url: 'https://tiktok.com/@example/video/1' },
        { productRef: 'BP-04', channel: 'youtube' }, // linkless published post
        { productRef: 'GHE-03', url: 'javascript:alert(1)' }, // XSS rejected
        { productRef: 'NO-SUCH-99', url: 'https://g.page/r/example1' }, // unmatched
      ],
    }, now)

    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.summary).toEqual({
      recorded: 3,
      alreadyRecorded: 1,
      needsClarification: 1,
      unmatched: 1,
      invalid: 1,
      total: 7,
    })

    const clar = res.items.find((i) => i.status === 'needs_clarification')!
    expect(clar.candidates?.map((c) => c.id).sort()).toEqual(['p1', 'p2'])
    expect(res.items.find((i) => i.status === 'invalid')?.reason).toBe('invalid_url')

    os.box.take(res.changes)

    // Verify single-source funnel parity: every counter equals its exact list length.
    const funnel = postLinksFunnelOf(os.box, { now })
    expect(funnel.totalWeekCount).toBe(3)
    for (const row of funnel.byChannel) {
      expect(row.weekCount).toBe(row.weekPosts.length)
      expect(row.missingCount).toBe(row.missingProducts.length)
      expect(row.coveredCount + row.missingCount).toBe(funnel.totalProducts)
    }
    const yt = funnel.byChannel.find((c) => c.channel === 'youtube')!
    expect(yt.weekCount).toBe(1)
    expect(yt.weekPosts[0]!.url).toBeUndefined() // linkless post counted!
    expect(yt.missingCount).toBe(3)

    const fb = funnel.byChannel.find((c) => c.channel === 'facebook')!
    expect(fb.weekCount).toBe(1)
    expect(fb.missingProducts.map((p) => p.id).sort()).toEqual(['p2', 'p3', 'p4'])

    const personRow = funnel.byPerson.find((p) => p.id === 'ann')!
    expect(personRow.count).toBe(3)
    expect(personRow.posts).toHaveLength(3)

    // Batch limit: 50 items succeeds, 51 items rejected.
    const fifty = recordPostLinks(os.box, owner, {
      items: Array.from({ length: MAX_POST_LINK_BATCH }, (_, i) => ({
        productRef: 'DEN-01',
        url: `https://shop.example.com/posts/${i + 1}`,
      })),
    }, now + 10)
    expect(fifty.ok).toBe(true)
    const fiftyOne = recordPostLinks(os.box, owner, {
      items: Array.from({ length: MAX_POST_LINK_BATCH + 1 }, (_, i) => ({
        productRef: 'DEN-01',
        url: `https://shop.example.com/posts/over-${i + 1}`,
      })),
    }, now + 20)
    expect(fiftyOne).toEqual({ ok: false, stop: 'too_many' })
  })

  it('deduplicates canonical URLs across ALL write doors (article-links, post-links HTTP, MCP, and Pitch)', async () => {
    const os = await open()
    const { now } = seedShop(os)
    // Seed a published Pitch with a Facebook URL.
    os.box.put('pitch', {
      id: 'pitch-1',
      words: 'Giới thiệu đèn bàn học mới',
      good: 'p1',
      state: 'yes',
      to: [{ outlet: 'out-fb', state: 'out', at: now - 1000, by: 'ann', url: 'https://facebook.com/example/posts/10' }],
      by: 'ann',
      at: now - 2000,
    })
    await os.box.settled()

    const editor = await came(os, 'bob')

    // 1. Recording the same Facebook Pitch URL via POST /api/modules/marketing/post-links returns already_recorded.
    const rPitchDup = await editor.say<{ ok: boolean; summary: { recorded: number; alreadyRecorded: number } }>(
      'POST',
      '/api/modules/marketing/post-links',
      { items: [{ productRef: 'DEN-01', url: 'https://www.facebook.com/example/posts/10/?utm_source=test' }] },
    )
    expect(rPitchDup.status).toBe(200)
    expect(rPitchDup.summary.recorded).toBe(0)
    expect(rPitchDup.summary.alreadyRecorded).toBe(1)

    // 2. Record web link via POST /api/modules/marketing/article-links, then re-record via post-links -> already_recorded.
    const rArt = await editor.say<{ ok: boolean; summary: { created: number } }>(
      'POST',
      '/api/modules/marketing/article-links',
      { text: 'DEN-01 https://shop.example.com/bai/den-01', channel: 'web_article' },
    )
    expect(rArt.status).toBe(200)
    expect(rArt.summary.created).toBe(1)

    const rPostDup = await editor.say<{ ok: boolean; summary: { recorded: number; alreadyRecorded: number } }>(
      'POST',
      '/api/modules/marketing/post-links',
      { items: [{ productRef: 'DEN-01', url: 'https://WWW.shop.example.com/bai/den-01/' }] },
    )
    expect(rPostDup.status).toBe(200)
    expect(rPostDup.summary.recorded).toBe(0)
    expect(rPostDup.summary.alreadyRecorded).toBe(1)

    // 3. Reverse direction: record web link via post-links, then re-submit via article-links -> duplicate.
    const rPostNew = await editor.say<{ ok: boolean; summary: { recorded: number } }>(
      'POST',
      '/api/modules/marketing/post-links',
      { items: [{ productRef: 'GHE-03', url: 'https://shop.example.com/bai/ghe-03' }] },
    )
    expect(rPostNew.status).toBe(200)
    expect(rPostNew.summary.recorded).toBe(1)

    const rArtDup = await editor.say<{ ok: boolean; summary: { created: number; duplicate: number } }>(
      'POST',
      '/api/modules/marketing/article-links',
      { text: 'GHE-03 https://shop.example.com/bai/ghe-03', channel: 'web_article' },
    )
    expect(rArtDup.status).toBe(200)
    expect(rArtDup.summary.created).toBe(0)
    expect(rArtDup.summary.duplicate).toBe(1)
  })

  it('enforces 24h undo window, actor/owner permission, and consistent consent/revoke removal across all views', async () => {
    const os = await open()
    const { now } = seedShop(os)
    const bob = os.box.one('person', 'bob')!
    const cy = os.box.one('person', 'cy')!
    const ann = os.box.one('person', 'ann')!

    const rec = recordPostLinks(os.box, bob, {
      items: [
        { productRef: 'DEN-01', url: 'https://instagram.com/p/example1' },
        { productRef: 'GHE-03', url: 'https://tiktok.com/@example/video/1' },
      ],
    }, now)
    expect(rec.ok).toBe(true)
    if (!rec.ok) return
    os.box.take(rec.changes)
    const firstId = rec.items[0]!.id!
    const secondId = rec.items[1]!.id!

    // Another non-owner colleague cannot undo Bob's post link.
    expect(undoPostLink(os.box, cy, { id: firstId }, now + 1000)).toEqual({ ok: false, stop: 'denied' })

    // After 24h, even Bob and Owner are rejected by undoPostLink (window_expired).
    expect(undoPostLink(os.box, bob, { id: firstId }, now + POST_LINK_UNDO_MS + 1)).toEqual({ ok: false, stop: 'window_expired' })
    expect(undoPostLink(os.box, ann, { id: firstId }, now + POST_LINK_UNDO_MS + 1)).toEqual({ ok: false, stop: 'window_expired' })

    // Within 24h, Bob can undo his recorded post link -> disappears from funnel & coverage immediately.
    const u1 = undoPostLink(os.box, bob, { id: firstId }, now + 60_000)
    expect(u1.ok).toBe(true)
    if (u1.ok) os.box.take(u1.changes)
    expect(collectPostLinks(os.box, now + 60_000).some((e) => e.id === firstId)).toBe(false)
    expect(postLinksFunnelOf(os.box, { now: now + 60_000 }).byChannel.find((c) => c.channel === 'instagram')!.weekCount).toBe(0)

    // Owner can undo remaining item in batch within 24h.
    const u2 = undoPostLink(os.box, ann, { id: secondId }, now + 120_000)
    expect(u2.ok).toBe(true)
    if (u2.ok) os.box.take(u2.changes)
    expect(collectPostLinks(os.box, now + 120_000)).toHaveLength(0)

    // Consent/revoke removal across Pitch + Copy + Stint removes consistently from counters, drawers, channel matrix, and team log!
    os.box.put('pitch', {
      id: 'pitch-revoke',
      words: 'Bài cần gỡ',
      good: 'p1',
      state: 'yes',
      to: [{ outlet: 'out-fb', state: 'out', at: now, by: 'bob', url: 'https://facebook.com/example/posts/99' }],
      by: 'bob',
      at: now,
    })
    os.box.put('copy', {
      id: 'copy-revoke',
      good: 'p1',
      channel: 'web_article',
      state: 'yes',
      words: 'https://shop.example.com/bai/revoke-me',
      publishedUrl: 'https://shop.example.com/bai/revoke-me',
      publishedAt: now,
      publishedBy: 'bob',
      by: 'bob',
      at: now,
    })
    expect(collectPostLinks(os.box, now)).toHaveLength(2)
    expect(doneOf(os.box.all('stint'), os.box.all('pitch'), os.box.all('outlet'))).toHaveLength(1)

    const revPitch = revokePostLink(os.box, bob, { id: 'pitch:pitch-revoke:out-fb' }, now + 500)
    expect(revPitch.ok).toBe(true)
    if (revPitch.ok) os.box.take(revPitch.changes)

    const revCopy = revokePostLink(os.box, bob, { id: 'copy:copy-revoke' }, now + 500)
    expect(revCopy.ok).toBe(true)
    if (revCopy.ok) os.box.take(revCopy.changes)

    expect(collectPostLinks(os.box, now + 500)).toHaveLength(0)
    expect(doneOf(os.box.all('stint'), os.box.all('pitch'), os.box.all('outlet'))).toHaveLength(0)
    expect(channelCoverageOf(os.box, goodsOf(os.box), os.box.all('copy')).find((c) => c.channel === 'web_article')!.has).toBe(0)
  })
})

describe('MCP /mcp tools (record_post_links, undo_post_link, post_links_report) & strict RBAC', () => {
  it('executes record_post_links directly without approval wait, reports today/week/missing, and supports 24h undo over MCP', async () => {
    const os = await open()
    const { now } = seedShop(os)
    const today = dayKey(now)

    const mktRole: Role = {
      id: 'r-mkt', name: 'Tiếp thị', icon: 'Megaphone:info', order: 10, opens: ['marketing', 'posts'], by: 'ann', at: now,
      tables: {}, rest: { sees: 'all' },
      parts: { marketing: { sees: 'all', add: true, change: true } },
    }
    os.box.put('role', mktRole)
    os.box.patch('person', 'scout', { roles: ['r-mkt'] })

    // 1. Bulk record via MCP speak()
    const recRes = speak({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: {
        name: 'record_post_links',
        arguments: {
          items: [
            { productRef: 'DEN-01', url: 'https://facebook.com/example/posts/1' },
            { productRef: 'DEN-02', url: 'https://youtube.com/watch?v=example1' },
            { productRef: 'Đèn', url: 'https://instagram.com/p/example1' }, // ambiguous
          ],
        },
      },
    }, os.box, 'scout')
    expect(recRes.status).toBe(200)
    const recText = ((recRes.body as { result: { content: { text: string }[]; isError?: boolean } }).result)
    expect(recText.isError).toBeUndefined()
    // Tool executes directly (no "waits for somebody to say yes")
    expect(recText.content[0]!.text).not.toContain('waits for somebody to say yes')
    const recJson = JSON.parse(recText.content[0]!.text.split('\n(deed/')[0]!) as {
      ok: boolean
      batchId: string
      summary: { recorded: number; needsClarification: number }
      items: { status: string; id?: string; candidates?: { id: string }[] }[]
    }
    expect(recJson.ok).toBe(true)
    expect(recJson.summary.recorded).toBe(2)
    expect(recJson.summary.needsClarification).toBe(1)

    // 2. Self-report via MCP post_links_report (read-only)
    const repRes = speak({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: {
        name: 'post_links_report',
        arguments: { channel: 'facebook', day: today },
      },
    }, os.box, 'scout')
    const repBody = (repRes.body as { result: { content: { text: string }[]; isError?: boolean } }).result
    expect(repBody.isError).toBeUndefined()
    const repJson = JSON.parse(repBody.content[0]!.text) as {
      ok: boolean
      today: { count: number; byChannel: Record<string, number> }
      thisWeek: { count: number }
      missingByChannel: { channel: string; missingCount: number; products: { id: string; sku: string; name: string }[] }[]
    }
    expect(repJson.ok).toBe(true)
    expect(repJson.today.count).toBe(2)
    expect(repJson.thisWeek.count).toBe(2)
    expect(repJson.missingByChannel).toHaveLength(1)
    expect(repJson.missingByChannel[0]!.missingCount).toBe(3)
    // Zero cost/margin leak anywhere in report payload!
    expect(repBody.content[0]!.text).not.toMatch(/\b(210000|140000|980000|650000|cost|margin)\b/i)

    // 3. Undo batch via MCP undo_post_link within 24h
    const undoRes = speak({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: 'undo_post_link',
        arguments: { batchId: recJson.batchId },
      },
    }, os.box, 'scout')
    const undoBody = (undoRes.body as { result: { content: { text: string }[]; isError?: boolean } }).result
    expect(undoBody.isError).toBeUndefined()
    const undoJson = JSON.parse(undoBody.content[0]!.text.split('\n(deed/')[0]!) as { ok: boolean; undoneIds: string[] }
    expect(undoJson.ok).toBe(true)
    expect(undoJson.undoneIds).toHaveLength(2)
    expect(collectPostLinks(os.box)).toHaveLength(0)
  })

  it('refuses seller/read-only roles with 403 on write routes and never leaks cost/margin in reports', async () => {
    const os = await open()
    const { table, now } = seedShop(os)
    const sellerRole: Role = {
      id: 'r-seller', name: 'Bán hàng', icon: 'Tag:info', order: 20, opens: ['orders'], by: 'ann', at: now,
      tables: { [table.id]: { sees: 'all', columns: { cost: 'hidden' } } },
      rest: { sees: 'all' },
      parts: { marketing: { sees: 'all' } }, // read-only: no add, no change
    }
    os.box.put('role', sellerRole)
    os.box.patch('person', 'cy', { roles: ['r-seller'] })
    // Ann records a link so there is data in the house.
    const seeded = recordPostLinks(os.box, os.box.one('person', 'ann'), {
      items: [{ productRef: 'DEN-01', url: 'https://facebook.com/example/posts/55' }],
    }, now)
    if (seeded.ok) os.box.take(seeded.changes)
    const annLinkId = seeded.ok ? seeded.items[0]!.id! : ''
    await os.box.settled()

    const seller = await came(os, 'cy')

    // Write routes return 403 denied
    const rRec = await seller.say<{ ok: boolean; why: string }>('POST', '/api/modules/marketing/post-links', {
      items: [{ productRef: 'DEN-01', url: 'https://instagram.com/p/example9' }],
    })
    expect(rRec.status).toBe(403)
    expect(rRec.why).toBe('denied')

    const rUndo = await seller.say<{ ok: boolean; why: string }>('POST', '/api/modules/marketing/post-links/undo', { id: annLinkId })
    expect(rUndo.status).toBe(403)
    expect(rUndo.why).toBe('denied')

    const rRevoke = await seller.say<{ ok: boolean; why: string }>('POST', '/api/modules/marketing/post-links/revoke', { id: annLinkId })
    expect(rRevoke.status).toBe(403)
    expect(rRevoke.why).toBe('denied')

    // Seller calling GET report cannot impersonate Ann and sees zero cost/margin data
    const rRep = await seller.ask('GET', '/api/modules/marketing/post-links/report?actor=ann')
    expect(rRep.status).toBe(200)
    const raw = await rRep.text()
    const parsed = JSON.parse(raw) as { ok: boolean; actor: { id: string }; today: { count: number } }
    expect(parsed.ok).toBe(true)
    expect(parsed.actor.id).toBe('cy') // Forced to own actor slice!
    expect(parsed.today.count).toBe(0)
    expect(raw).not.toMatch(/210000|140000|980000|650000|"cost"|"margin"/i)

    // Same via MCP HTTP hands() for seller app token -> refused on write!
    os.box.app = {
      id: 'app-seller',
      name: 'Seller AI',
      may: { rows: 'alone', pages: 'alone', talk: 'never', customers: 'never', days: 'never', money: 'never', setup: 'never', people: 'never', delete: 'never' },
      reads: false,
    } as never
    const mcpResp = await hands(
      new Request('http://team.test/mcp', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 9,
          method: 'tools/call',
          params: {
            name: 'record_post_links',
            arguments: { items: [{ productRef: 'DEN-01', url: 'https://instagram.com/p/example9' }] },
          },
        }),
      }),
      'cy',
      os.box,
    )
    const mcpJson = (await mcpResp.json()) as { result: { isError?: boolean; content: { text: string }[] } }
    expect(mcpJson.result.isError).toBe(true)
    expect(mcpJson.result.content[0]!.text).toMatch(/Permission denied/i)
    expect(postLinksReportOf(os.box, os.box.one('person', 'cy')!).ok).toBe(true)
  })
})
