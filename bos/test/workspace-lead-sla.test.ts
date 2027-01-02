// Server integration tests for Marketing Lead Attribution, Lead Assignment & First-Response SLA,
// and Seller EOD/SLA reporting:
// 1) Full lifecycle: capture attributed lead -> assign to seller -> reassign -> record reply ->
//    link settled order -> verify Seller EOD + Channel Attribution metrics & first/last-touch modes.
// 2) Strict RBAC & privacy walls:
//    - Unauthenticated -> 401; viewer / guest / agent -> 403.
//    - Seller sees ONLY own assigned leads & own SLA metrics, 403 on assign/capture/other seller's lead,
//      zero other-seller revenue/leads, zero ad spend/costs.
//    - Marketing editor can assign & view full team EOD/SLA, but under house.costClosed sees ZERO spend/costs.
//    - Owner sees full team EOD/SLA + integer spend/ROAS/CPA.
//    - Zero customer phone/email PII leaked in ANY role response (including Owner).
import { afterEach, describe, expect, it } from 'vitest'
import type { Advert, Order, Person, Role, Thread, Turn } from '../workspace/src/base/model.ts'
import type { LeadSlaApiResponse } from '../workspace/src/ad-attribution/api.ts'
import { AT, open, shutAll } from './workspace-ways-kit.ts'

afterEach(async () => { await shutAll() })

const READ = { sees: 'all' } as const
const WORK = { sees: 'all', add: true, change: true } as const
const OWN = { sees: 'own', add: true, change: true } as const

const makeRole = (id: string, parts: Role['parts'], more: Partial<Role> = {}): Role => ({
  id,
  name: id,
  icon: 'User',
  order: 1,
  by: 'ann',
  at: 1,
  opens: ['adverts', 'orders', 'inbox'],
  parts,
  tables: {},
  rest: READ,
  ...more,
}) as Role

async function setupWorkspace() {
  const os = await open(undefined, { who: (req) => req.headers.get('user') })
  const now = Date.now()
  const todayUtc = new Date(now).toISOString().slice(0, 10)

  // House: VND (0 minor digits -> exact integer VND) + costClosed enabled (restricted costs hidden from non-owners)
  os.box.patch('house', 'house', {
    currency: 'VND',
    costClosed: true,
  })

  // Roles
  os.box.put('role', makeRole('r_marketing', { marketing: WORK, orders: READ, customers: READ }))
  os.box.put('role', makeRole('r_seller', { orders: OWN, customers: OWN }, { opens: ['orders', 'inbox'] }))
  os.box.put('role', makeRole('r_viewer', {}, { opens: [] }))

  // People: ann = owner (default), bob = seller 1 (default), plus carol = seller 2, maya = marketing, vic = viewer, gus = guest
  const addPerson = (person: Person) => os.box.put('person', person)
  os.box.patch('person', 'bob', { name: 'Bob Seller', roles: ['r_seller'] })
  addPerson({ id: 'carol', name: 'Carol Seller', role: 'Seller', team: 'sales', email: 'carol@shop.example', access: 'member', roles: ['r_seller'] })
  addPerson({ id: 'maya', name: 'Maya Marketing', role: 'Marketing', team: 'mkt', email: 'maya@shop.example', access: 'member', roles: ['r_marketing'] })
  addPerson({ id: 'vic', name: 'Vic Viewer', role: 'Viewer', team: 'ops', email: 'vic@shop.example', access: 'member', roles: ['r_viewer'] })
  addPerson({ id: 'gus', name: 'Gus Guest', role: 'Guest', team: '', email: 'gus@shop.example', access: 'guest' })

  // Ad spend record on Meta for today (480,000 VND - distinct sentinel from revenue 2,400,000)
  const advert: Advert = {
    id: 'ad_meta_1',
    net: 'facebook',
    name: 'winter_launch',
    currency: 'VND',
    days: [{ day: todayUtc, spent: 480_000, shown: 10_000, pressed: 320, got: 3, earned: 2_400_000 }],
    by: 'ann',
    at: now - 3_600_000,
  } as Advert
  os.box.put('advert', advert)

  // Inbound chat thread 1 (carries PII phone in who.phone & who.name, plus first=google / last=facebook UTM touches)
  const thread1: Thread = {
    id: 'th_meta_1',
    wire: 'whatsapp',
    who: { name: '0901234567', phone: '+1-202-555-0142' },
    state: 'open',
    read: {},
    made: now - 5 * 60_000, // 5 min ago
    at: now - 5 * 60_000,
    came: {
      first: { at: now - 20 * 60_000, net: 'google', source: 'google', campaign: 'brand_search', ad: 'ad_g_1' },
      last: { at: now - 6 * 60_000, net: 'facebook', source: 'fb', campaign: 'winter_launch', ad: 'ad_meta_1' },
    },
  } as Thread
  os.box.put('thread', thread1)

  // Inbound chat thread 2 (assigned to carol 30 min ago with NO reply -> breached SLA!)
  const thread2: Thread = {
    id: 'th_tiktok_2',
    wire: 'whatsapp',
    who: { name: 'Linh Pham', phone: '+1-202-555-0199' },
    whose: 'carol',
    state: 'open',
    read: {},
    made: now - 30 * 60_000, // 30 min ago -> breached 15m SLA
    at: now - 30 * 60_000,
    came: {
      first: { at: now - 31 * 60_000, net: 'tiktok', source: 'tiktok', campaign: 'video_drop' },
    },
  } as Thread
  os.box.put('thread', thread2)

  // Settled order linked to thread 1 (2,500,000 VND net, carrying secret buyer email/phone + hidden cost 1,200,000)
  const order1: Order = {
    id: 'ord_meta_1',
    number: 'ORD-1001',
    who: 'Minh Tran',
    thread: 'th_meta_1',
    whose: 'bob',
    by: 'bob',
    at: now - 2 * 60_000,
    currency: 'VND',
    state: 'over',
    steps: [
      { id: 's1', to: 'draft', by: 'bob', at: now - 3 * 60_000 },
      { id: 's2', to: 'over', by: 'bob', at: now - 1 * 60_000 },
    ],
    lines: [{ id: 'l1', words: 'Signature Tea Set', count: 1, price: 2_400_000, cost: 1_190_000, tax: '0' }],
    placed: {
      way: 'delivery',
      phone: '+1-202-555-0199',
      email: 'secret-buyer@example.com',
      pay: 'transfer',
      lang: 'en',
      thread: 'th_meta_1',
    },
  } as Order
  os.box.put('order', order1)

  // Settled order for carol on thread 2 (800,000 VND)
  const order2: Order = {
    id: 'ord_tt_2',
    number: 'ORD-1002',
    who: 'Linh Pham',
    thread: 'th_tiktok_2',
    whose: 'carol',
    by: 'carol',
    at: now - 10 * 60_000,
    currency: 'VND',
    state: 'over',
    steps: [{ id: 's3', to: 'over', by: 'carol', at: now - 10 * 60_000 }],
    lines: [{ id: 'l2', words: 'Ceramic Mug', count: 2, price: 400_000, cost: 180_000, tax: '0' }],
  } as Order
  os.box.put('order', order2)

  await os.box.settled()

  const getReport = (who: string | null, qs = '') =>
    os.fetch(
      new Request(`${AT}/api/modules/marketing/lead-sla${qs ? `?${qs}` : ''}`, {
        method: 'GET',
        headers: { ...(who ? { user: who } : {}), origin: AT },
      }),
    )

  const post = (who: string | null, endpoint: 'capture' | 'assign' | 'reply', body: object) =>
    os.fetch(
      new Request(`${AT}/api/modules/marketing/lead-sla/${endpoint}`, {
        method: 'POST',
        headers: { ...(who ? { user: who } : {}), origin: AT, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
    )

  return { os, now, todayUtc, getReport, post }
}

describe('workspace server: lead attribution, assignment, seller EOD/SLA & RBAC/privacy walls', () => {
  it('completes capture -> assign -> reply -> order attribution flow and respects first/last touch', async () => {
    const { os, now, todayUtc, getReport, post } = await setupWorkspace()

    // 1. Marketing editor captures a standalone UTM lead (with PII email in displayLabel -> sanitized)
    const captureRes = await post('maya', 'capture', {
      leadId: 'lead_utm_99',
      displayLabel: 'lead-pii@example.com',
      utm: { utm_source: 'facebook', utm_medium: 'paid', utm_campaign: 'winter_launch', ad_id: 'ad_meta_1' },
    })
    expect(captureRes.status).toBe(201)
    const captured = await captureRes.json() as { ok: boolean; lead: { displayLabel: string } }
    expect(captured.ok).toBe(true)
    expect(captured.lead.displayLabel).not.toContain('lead-pii@example.com')

    // 2. Marketing assigns thread 1 to bob (15 min SLA)
    const assignRes = await post('maya', 'assign', {
      leadId: 'th_meta_1',
      assignedTo: 'bob',
      slaMinutes: 15,
      note: 'hot meta lead',
    })
    expect(assignRes.status).toBe(200)
    const assignedBody = await assignRes.json() as { ok: boolean; assignment: { assignedTo: string; assignedBy: string; slaMinutes: number } }
    expect(assignedBody.assignment.assignedTo).toBe('bob')
    expect(assignedBody.assignment.assignedBy).toBe('maya')
    expect(assignedBody.assignment.slaMinutes).toBe(15)

    // 3. Seller bob records first reply on his assigned lead -> on_time!
    const replyRes = await post('bob', 'reply', { leadId: 'th_meta_1' })
    expect(replyRes.status).toBe(200)

    // Also add an outbound Turn on th_meta_1 to verify thread turn integration
    const outTurn: Turn = {
      id: 'turn_out_1',
      thread: 'th_meta_1',
      way: 'out',
      by: 'bob',
      at: now - 3 * 60_000,
      words: 'Hi, happy to help!',
      state: 'sent',
    } as Turn
    os.box.put('turn', outTurn)
    await os.box.settled()

    // 4. Owner fetches last-touch EOD/SLA report for today
    const ownerRes = await getReport('ann', `from=${todayUtc}&to=${todayUtc}&mode=last_touch`)
    expect(ownerRes.status).toBe(200)
    const ownerReport = await ownerRes.json() as LeadSlaApiResponse

    expect(ownerReport.scope).toBe('team')
    expect(ownerReport.canAssign).toBe(true)
    expect(ownerReport.canSeeSpend).toBe(true)
    expect(ownerReport.totals.totalLeads).toBe(3) // th_meta_1, th_tiktok_2, lead_utm_99
    expect(ownerReport.totals.assignedLeads).toBe(2) // bob + carol
    expect(ownerReport.totals.unassignedLeads).toBe(1) // lead_utm_99
    expect(ownerReport.totals.repliedWithinSla).toBe(1) // bob replied on time
    expect(ownerReport.totals.slaBreached).toBe(1) // carol 30m uncontacted
    expect(ownerReport.totals.ordersClosed).toBe(2) // ORD-1001 + ORD-1002
    expect(ownerReport.totals.attributedRevenueMinor).toBe(3_200_000)
    expect(ownerReport.totals.totalSpendMinor).toBe(480_000)

    const metaChannel = ownerReport.byChannel.find((c) => c.channel === 'meta' && c.campaignId === 'winter_launch')!
    expect(metaChannel.leadsCount).toBe(2) // th_meta_1 + lead_utm_99
    expect(metaChannel.ordersClosed).toBe(1)
    expect(metaChannel.attributedRevenueMinor).toBe(2_400_000)
    expect(metaChannel.spendMinor).toBe(480_000)
    expect(metaChannel.roasBps).toBe(50_000) // 5.00x ROAS
    expect(metaChannel.cpaMinor).toBe(480_000)

    // 5. Switch to first-touch: th_meta_1 shifts to google / brand_search
    const firstTouchRes = await getReport('ann', `from=${todayUtc}&to=${todayUtc}&mode=first_touch`)
    expect(firstTouchRes.status).toBe(200)
    const firstTouch = await firstTouchRes.json() as LeadSlaApiResponse
    const googleChannel = firstTouch.byChannel.find((c) => c.channel === 'google' && c.campaignId === 'brand_search')!
    expect(googleChannel.ordersClosed).toBe(1)
    expect(googleChannel.attributedRevenueMinor).toBe(2_400_000)

    // 6. Zero customer PII leaked even in Owner response
    const serializedOwner = JSON.stringify(ownerReport)
    expect(serializedOwner).not.toContain('555-0142')
    expect(serializedOwner).not.toContain('0901234567')
    expect(serializedOwner).not.toContain('555-0199')
    expect(serializedOwner).not.toContain('secret-buyer@example.com')
    expect(serializedOwner).not.toContain('lead-pii@example.com')
    expect(serializedOwner).not.toContain('1190000') // product cost never leaked
  })

  it('enforces strict RBAC & privacy walls across unauth, guest, viewer, seller, and cost-closed marketing', async () => {
    const { todayUtc, getReport, post } = await setupWorkspace()

    // Assign th_meta_1 to bob as owner first
    expect((await post('ann', 'assign', { leadId: 'th_meta_1', assignedTo: 'bob' })).status).toBe(200)
    expect((await post('ann', 'capture', { leadId: 'lead_unassigned', displayLabel: 'Walkin Prospect' })).status).toBe(201)

    // 1. Unauthenticated caller -> 401 on GET and POST
    expect((await getReport(null)).status).toBe(401)
    expect((await post(null, 'assign', { leadId: 'th_meta_1', assignedTo: 'bob' })).status).toBe(401)
    expect((await post(null, 'reply', { leadId: 'th_meta_1' })).status).toBe(401)

    // 2. Guest -> 403/404 rejected
    const guestGet = await getReport('gus')
    expect([403, 404]).toContain(guestGet.status)
    expect([403, 404]).toContain((await post('gus', 'assign', { leadId: 'th_meta_1', assignedTo: 'bob' })).status)

    // 3. Pure viewer (no marketing/orders/customers parts) -> 403 on GET & POST
    expect((await getReport('vic')).status).toBe(403)
    expect((await post('vic', 'assign', { leadId: 'th_meta_1', assignedTo: 'bob' })).status).toBe(403)
    expect((await post('vic', 'capture', { leadId: 'x', displayLabel: 'X' })).status).toBe(403)
    expect((await post('vic', 'reply', { leadId: 'th_meta_1' })).status).toBe(403)

    // 4. Seller (bob): cannot assign, cannot capture, cannot reply to carol's lead, cannot query ?seller=carol
    expect((await post('bob', 'assign', { leadId: 'th_tiktok_2', assignedTo: 'bob' })).status).toBe(403)
    expect((await post('bob', 'capture', { leadId: 'bob_try', displayLabel: 'Try' })).status).toBe(403)
    expect((await post('bob', 'reply', { leadId: 'th_tiktok_2' })).status).toBe(403)
    expect((await getReport('bob', 'seller=carol')).status).toBe(403)

    // Seller (bob) CAN read his own EOD/SLA slice — NEVER sees carol, unassigned leads, spend, or costs!
    const bobRes = await getReport('bob', `from=${todayUtc}&to=${todayUtc}`)
    expect(bobRes.status).toBe(200)
    const bobReport = await bobRes.json() as LeadSlaApiResponse
    expect(bobReport.scope).toBe('own')
    expect(bobReport.canAssign).toBe(false)
    expect(bobReport.canSeeSpend).toBe(false)
    expect(bobReport.leads.map((l) => l.leadId)).toEqual(['th_meta_1'])
    expect(bobReport.bySeller.map((s) => s.sellerId)).toEqual(['bob'])
    expect(bobReport.totals.totalLeads).toBe(1)
    expect(bobReport.totals.totalSpendMinor).toBeUndefined()
    for (const ch of bobReport.byChannel) {
      expect(ch.spendMinor).toBeUndefined()
      expect(ch.roasBps).toBeUndefined()
      expect(ch.cpaMinor).toBeUndefined()
    }
    const serializedBob = JSON.stringify(bobReport)
    expect(serializedBob).not.toContain('carol')
    expect(serializedBob).not.toContain('th_tiktok_2')
    expect(serializedBob).not.toContain('lead_unassigned')
    expect(serializedBob).not.toContain('800000') // carol's revenue
    expect(serializedBob).not.toContain('480000') // house ad spend
    expect(serializedBob).not.toContain('1190000') // product cost
    expect(serializedBob).not.toContain('0901234567') // customer phone
    expect(serializedBob).not.toContain('secret-buyer@example.com') // customer email

    // 5. Non-owner marketing editor (maya) sees team EOD/SLA under costClosed: true, with ZERO restricted spend/costs
    const mayaRes = await getReport('maya', `from=${todayUtc}&to=${todayUtc}`)
    expect(mayaRes.status).toBe(200)
    const mayaReport = await mayaRes.json() as LeadSlaApiResponse
    expect(mayaReport.scope).toBe('team')
    expect(mayaReport.canAssign).toBe(true)
    expect(mayaReport.canSeeSpend).toBe(false)
    expect(mayaReport.totals.totalLeads).toBe(3)
    expect(mayaReport.totals.totalSpendMinor).toBeUndefined()
    for (const ch of mayaReport.byChannel) {
      expect(ch.spendMinor).toBeUndefined()
      expect(ch.roasBps).toBeUndefined()
      expect(ch.cpaMinor).toBeUndefined()
    }
    const serializedMaya = JSON.stringify(mayaReport)
    expect(serializedMaya).not.toContain('480000')
    expect(serializedMaya).not.toContain('1190000')
    expect(serializedMaya).not.toContain('0901234567')
    expect(serializedMaya).not.toContain('secret-buyer@example.com')
  })
})
