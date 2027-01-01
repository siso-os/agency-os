// @vitest-environment node
// Tests Part 2: daily marketing agent post proposal (photo/form/theme, zero invented facts/cost),
// week summary counts per channel & person + shared article counter, deputy/owner approval gates,
// Meta Page/IG publishing through the same vault door (`wire/messenger`, `wire/instagram`),
// idempotency (never double-posts on retry), plain-word errors, and `"chưa có số"` insights fallback.
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { House, Outlet, Person, Pitch, Role, Row, Table } from '../workspace/src/base/model.ts'
import { channelCoverageOf } from '../workspace/src/marketing/copy/article-links.ts'
import { yesPitch } from '../workspace/src/marketing/acts.ts'
import { publishPitchToOutlet, refreshPitchInsights } from '../workspace/src/marketing/publish.ts'
import { weekSummaryOf } from '../workspace/src/marketing/week.tsx'
import { marketingDraftJob } from '../workspace/src/shop-jobs/marketing-draft.ts'
import { DEFAULT_SHOP_JOBS } from '../workspace/src/shop-jobs/spec.ts'
import { goodsOf } from '../workspace/src/till/goods.ts'
import { fetchMetaPostInsights, META_POST_RIGHTS, publishMetaPost, type MetaPublishKeys } from '../workspace/src/wires/meta-publish.ts'

const META_KEYS: MetaPublishKeys = {
  pageId: '100200300400',
  key: 'test-meta-token-xyz',
  secret: 'dummy-sig',
  check: 'verify-tok',
}

function makeMarketingBox() {
  const box = new Box(memorySource(), bare())
  const house: House = {
    id: 'house', name: 'Tiệm Đèn Mẫu', look: 'moss', mode: 'light', currency: 'VND',
    zone: 'Asia/Ho_Chi_Minh', lang: 'vi', ground: 'plain', places: ['goods', 'posts', 'words', 'tables'], me: 'owner',
  }
  const owner: Person = { id: 'owner', name: 'Linh Chủ', role: 'Chủ shop', team: 'Quản lý', email: 'o@shop.test', access: 'owner' }
  const deputyRole: Role = {
    id: 'r_deputy', name: 'Phó quản lý', icon: 'Shield', order: 1, opens: ['posts', 'words', 'goods'],
    parts: { marketing: { sees: 'all', add: true, change: true } }, tables: { goods: { sees: 'all' } }, by: 'owner', at: 1,
  }
  const salesRole: Role = {
    id: 'r_sales', name: 'Bán hàng', icon: 'User', order: 2, opens: ['goods'],
    parts: { marketing: { sees: 'all' } }, tables: { goods: { sees: 'all' } }, by: 'owner', at: 1,
  }
  const deputy: Person = { id: 'deputy', name: 'Mai Phó', role: 'Phó quản lý', team: 'Vận hành', email: 'd@shop.test', access: 'member', roles: ['r_deputy'], boss: 'owner' }
  const seller: Person = { id: 'seller', name: 'My Bán', role: 'Bán hàng', team: 'Bán hàng', email: 's@shop.test', access: 'member', roles: ['r_sales'], boss: 'deputy' }
  const agent: Person = { id: 'bot', name: 'Trợ lý Nội dung', role: 'Agent', team: 'AI', email: 'b@shop.test', access: 'member', agent: true }

  const goodsTable: Table = {
    id: 'goods', name: 'Sản phẩm', one: 'Sản phẩm', icon: 'Package', order: 0,
    fields: [
      { id: 'name', name: 'Tên', type: 'text' },
      { id: 'code', name: 'Mã', type: 'text' },
      { id: 'price', name: 'Giá bán', type: 'money', currency: 'VND' },
      { id: 'cost', name: 'Giá vốn', type: 'money', currency: 'VND' },
      { id: 'supplier', name: 'Nhà cung cấp', type: 'text' },
      { id: 'stock', name: 'Tồn kho', type: 'number' },
      { id: 'photo', name: 'Ảnh', type: 'picture' },
    ],
    stock: { field: 'stock', cost: 'cost', moves: [] },
    sell: { price: 'price', code: 'code', picture: 'photo' },
    views: [], by: 'owner', at: 1,
  }
  const rNoPhoto: Row = {
    id: 'g-nophoto', table: 'goods', order: 0,
    values: { name: 'Bóng LED ấm', code: 'BL-01', price: 95_000, cost: 40_000, supplier: 'NCC Bí Mật A', stock: 20 },
    by: 'owner', at: 1, made: 1,
  }
  const rWithPhoto: Row = {
    id: 'g-lamp', table: 'goods', order: 1,
    values: {
      name: 'Đèn thả đồng cổ điển', code: 'DT-09', price: 2_450_000, cost: 1_100_000,
      supplier: 'NCC Bí Mật B', stock: 8, photo: 'https://cdn.example.test/lamp.jpg',
    },
    by: 'owner', at: 1, made: 1,
  }
  const fb: Outlet = { id: 'out-fb', net: 'facebook', name: 'Trang Đèn Mẫu', by: 'owner', at: 1 }
  const ig: Outlet = { id: 'out-ig', net: 'instagram', name: '@tiemdenmau', by: 'owner', at: 1 }

  box.quietly(() => {
    box.put('house', house)
    box.put('role', deputyRole)
    box.put('role', salesRole)
    for (const p of [owner, deputy, seller, agent]) box.put('person', p)
    box.put('table', goodsTable)
    box.put('row', rNoPhoto)
    box.put('row', rWithPhoto)
    box.put('outlet', fb)
    box.put('outlet', ig)
  })
  box.me = 'owner'
  return { box, owner, deputy, seller, agent, fb, ig, rWithPhoto }
}

describe('Part 2: daily marketing agent proposal + safety', () => {
  it('prefers an in-stock product with a real photo and proposes Copy + Pitch with {giá}, zero cost/supplier leak', async () => {
    const { box, agent, fb, ig } = makeMarketingBox()
    const spec = DEFAULT_SHOP_JOBS.find((s) => s.id === 'marketing_draft')!
    const result = await marketingDraftJob({
      box,
      spec: { ...spec, mode: 'propose' },
      now: Date.UTC(2026, 11, 31, 2, 0),
      day: '2026-12-31',
      lang: 'vi',
      sender: agent.id,
      ai: { hasKey: false, complete: async () => '' },
    })
    expect(result.deeds).toHaveLength(1)
    const changes = result.deeds![0]!.deed.changes
    const pitchChange = changes.find((c) => c.of === 'pitch')
    const copyChange = changes.find((c) => c.of === 'copy')
    expect(copyChange).toBeTruthy()
    expect(pitchChange).toBeTruthy()
    const pitch = pitchChange!.now as Pitch
    expect(pitch.good).toBe('g-lamp')
    expect(pitch.form).toBe('photos')
    expect(pitch.theme).toBe('product')
    expect(pitch.state).toBe('asks')
    expect(pitch.words).toContain('{giá}')
    expect(pitch.words).not.toContain('2.450.000')
    expect(pitch.words).not.toMatch(/1\.100\.000|1100000|NCC Bí Mật|giá vốn/i)
    expect(pitch.to.map((t) => t.outlet).sort()).toEqual([fb.id, ig.id].sort())
  })
})

describe('Part 2: week summary & shared article counter', () => {
  it('counts planned, waiting, and posted per channel and per person using the shared article counter', () => {
    const { box, owner, deputy, fb, ig } = makeMarketingBox()
    const p1: Pitch = { id: 'p1', title: 'Bài chờ duyệt', words: 'Sản phẩm đẹp', good: 'g-lamp', state: 'asks', to: [{ outlet: fb.id, state: 'waits' }], when: '2026-12-29T10:00', by: deputy.id, at: 1 }
    const p2: Pitch = { id: 'p2', title: 'Bài đã đăng', words: 'Hàng mới về', good: 'g-lamp', state: 'yes', said: { by: owner.id, at: 2 }, to: [{ outlet: fb.id, state: 'out', at: 3, seen: 420 }, { outlet: ig.id, state: 'out', at: 3 }], when: '2026-12-30T11:00', by: deputy.id, at: 2 }
    const p3: Pitch = { id: 'p3', title: 'Bài lên lịch', words: 'Tuần mới', good: 'g-lamp', state: 'yes', said: { by: owner.id, at: 2 }, to: [{ outlet: ig.id, state: 'waits' }], when: '2026-12-31T18:00', by: owner.id, at: 3 }
    const people = new Map([[owner.id, { name: owner.name }], [deputy.id, { name: deputy.name }]])
    const entries = [p1, p2, p3].map((post) => ({ post, to: post.to.map((t) => t.outlet), time: post.when! }))
    const sum = weekSummaryOf(entries, { from: '2026-12-28', until: '2027-01-03' }, [fb, ig], people, '2026-12-31T08:00')
    expect(sum.planned).toBe(1)
    expect(sum.asks).toBe(1)
    expect(sum.out).toBe(1)
    expect(sum.byChannel.find((c) => c.key === fb.id)).toMatchObject({ planned: 0, asks: 1, out: 1 })
    expect(sum.byChannel.find((c) => c.key === ig.id)).toMatchObject({ planned: 1, asks: 0, out: 1 })
    expect(sum.byPerson.find((p) => p.id === deputy.id)).toMatchObject({ planned: 0, asks: 1, out: 1 })
    expect(sum.byPerson.find((p) => p.id === owner.id)).toMatchObject({ planned: 1, asks: 0, out: 0 })

    // Shared article coverage counter returns exact product totals (2 products × 4 channels).
    const cov = channelCoverageOf(box, goodsOf(box), [])
    expect(cov.every((row) => row.total === 2 && row.missing === 2 && row.has === 0)).toBe(true)
  })
})

describe('Part 2: human approval gate, Meta publish, idempotency, plain errors & insights', () => {
  it('blocks publishing without human approval, by agents, by unauthorized sellers, or on price drift', async () => {
    const { box, owner, deputy, seller, agent, fb } = makeMarketingBox()
    let calls = 0
    const spyFetch: typeof fetch = async () => { calls += 1; return Response.json({ id: 'fb_999' }) }
    const getKeys = async () => META_KEYS

    const draftPitch: Pitch = { id: 'pd', words: 'Đèn {giá}', good: 'g-lamp', state: 'asks', to: [{ outlet: fb.id, state: 'waits' }], by: agent.id, at: 1 }
    box.quietly(() => { box.put('pitch', draftPitch) })

    // 1. Unapproved post blocked.
    const rUnapproved = await publishPitchToOutlet({ box, me: owner, pitchId: draftPitch.id, outletId: fb.id, getKeys, fetch: spyFetch })
    expect(rUnapproved.ok).toBe(false)
    expect(rUnapproved.status).toBe(409)

    // 2. Agent-approved post blocked even if state was forged as 'yes'.
    box.quietly(() => { box.put('pitch', { ...draftPitch, id: 'pa', state: 'yes', said: { by: agent.id, at: 5 }, price: { cents: 2_450_000, currency: 'VND' } }) })
    const rAgentYes = await publishPitchToOutlet({ box, me: owner, pitchId: 'pa', outletId: fb.id, getKeys, fetch: spyFetch })
    expect(rAgentYes.ok).toBe(false)
    expect(rAgentYes.status).toBe(409)

    // 3. Deputy approves agent's post properly; agent/seller still cannot publish.
    box.me = deputy.id
    expect(yesPitch(box, draftPitch.id)).toBeUndefined()
    const rByAgent = await publishPitchToOutlet({ box, me: agent, pitchId: draftPitch.id, outletId: fb.id, getKeys, fetch: spyFetch })
    expect(rByAgent.status).toBe(403)
    const rBySeller = await publishPitchToOutlet({ box, me: seller, pitchId: draftPitch.id, outletId: fb.id, getKeys, fetch: spyFetch })
    expect(rBySeller.status).toBe(403)

    // 4. Price drift after approval blocks publish.
    box.quietly(() => {
      const row = box.one('row', 'g-lamp')!
      box.put('row', { ...row, values: { ...row.values, price: 2_690_000 } })
    })
    const rDrift = await publishPitchToOutlet({ box, me: deputy, pitchId: draftPitch.id, outletId: fb.id, getKeys, fetch: spyFetch })
    expect(rDrift.ok).toBe(false)
    expect(rDrift.status).toBe(409)
    expect(calls).toBe(0)
  })

  it('publishes once to Facebook & Instagram via same Meta door, retries safely, never double-posts, and translates errors plainly', async () => {
    const { box, owner, deputy, fb, ig } = makeMarketingBox()
    const pitch: Pitch = { id: 'p-live', title: 'Đèn thả', words: 'Đèn thả đồng giá {giá}', good: 'g-lamp', state: 'asks', to: [{ outlet: fb.id, state: 'waits' }, { outlet: ig.id, state: 'waits' }], by: deputy.id, at: 1 }
    box.quietly(() => { box.put('pitch', pitch) })
    box.me = owner.id
    expect(yesPitch(box, pitch.id)).toBeUndefined()

    // First attempt fails with expired token (190) -> plain Vietnamese message, not marked 'out'.
    let fbCalls = 0
    const failRes = await publishPitchToOutlet({
      box, me: owner, pitchId: pitch.id, outletId: fb.id,
      getKeys: async () => META_KEYS,
      fetch: async () => { fbCalls += 1; return Response.json({ error: { code: 190, message: 'OAuthException expired' } }, { status: 401 }) },
    })
    expect(failRes.ok).toBe(false)
    expect(failRes.why).toContain('hết hạn')
    const afterFail = box.one('pitch', pitch.id)!.to.find((t) => t.outlet === fb.id)!
    expect(afterFail.state).toBe('failed')
    expect(afterFail.tries).toBe(1)

    // Retry succeeds -> marked 'out' with extId. Calling a 3rd time MUST NOT call Meta again!
    const okRes = await publishPitchToOutlet({
      box, me: owner, pitchId: pitch.id, outletId: fb.id,
      getKeys: async () => META_KEYS,
      fetch: async () => { fbCalls += 1; return Response.json({ post_id: '100200300400_555666' }) },
    })
    expect(okRes.ok).toBe(true)
    expect(fbCalls).toBe(2)

    const dupRes = await publishPitchToOutlet({
      box, me: owner, pitchId: pitch.id, outletId: fb.id,
      getKeys: async () => META_KEYS,
      fetch: async () => { fbCalls += 1; return Response.json({ post_id: 'SHOULD_NOT_HAPPEN' }) },
    })
    expect(dupRes).toMatchObject({ ok: true, already: true })
    expect(fbCalls).toBe(2)

    // Instagram 2-step publish (`media` -> `media_publish` -> permalink).
    const seenUrls: string[] = []
    const igRes = await publishMetaPost({
      channel: 'instagram',
      keys: META_KEYS,
      message: 'Đèn thả đồng cổ điển',
      imageUrl: 'https://cdn.example.test/lamp.jpg',
      fetch: async (input) => {
        const u = String(input)
        seenUrls.push(u)
        if (u.endsWith('/media')) return Response.json({ id: 'ig_container_1' })
        if (u.endsWith('/media_publish')) return Response.json({ id: 'ig_media_9' })
        return Response.json({ permalink: 'https://www.instagram.com/p/AbCdEf/' })
      },
    })
    expect(igRes).toEqual({ ok: true, id: 'ig_media_9', url: 'https://www.instagram.com/p/AbCdEf/' })
    expect(seenUrls.length).toBe(3)

    // Instagram without public HTTPS photo fails plainly without hitting Meta.
    let igNoPicCalled = false
    const igNoPic = await publishMetaPost({
      channel: 'instagram',
      keys: META_KEYS,
      message: 'No photo',
      fetch: async () => { igNoPicCalled = true; return Response.json({}) },
    })
    expect(igNoPic.ok).toBe(false)
    expect(igNoPicCalled).toBe(false)
    if (!igNoPic.ok) expect(igNoPic.why).toContain('HTTPS')

    // Insights: returns real figures when Meta gives them, plain "chưa có số" when denied/missing.
    const insOk = await refreshPitchInsights({
      box, me: owner, pitchId: pitch.id, outletId: fb.id,
      getKeys: async () => META_KEYS,
      fetch: async () => Response.json({
        data: [
          { name: 'post_impressions', values: [{ value: 1240 }] },
          { name: 'post_clicks', values: [{ value: 58 }] },
        ],
      }),
    })
    expect(insOk).toMatchObject({ ok: true, seen: 1240, pressed: 58 })
    expect(box.one('pitch', pitch.id)!.to.find((t) => t.outlet === fb.id)!.seen).toBe(1240)

    const insMissing = await fetchMetaPostInsights({
      channel: 'instagram', keys: META_KEYS, postId: 'ig_media_9',
      fetch: async () => Response.json({ error: { code: 10, message: 'No permission' } }, { status: 403 }),
    })
    expect(insMissing).toEqual({ ok: false, why: 'chưa có số' })

    // Verify required Meta permissions list includes posting, insights, and docs-only ads_read.
    expect(META_POST_RIGHTS.facebookPage).toContain('pages_manage_posts')
    expect(META_POST_RIGHTS.instagram).toContain('instagram_content_publish')
    expect(META_POST_RIGHTS.adsReadOnlyDocs[0]).toBe('ads_read')
  })
})
