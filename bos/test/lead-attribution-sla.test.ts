// Pure unit tests for lead attribution (first-touch/last-touch UTM & channel),
// lead assignment & first-response SLA classification, and Seller EOD / Channel rollups.
import { describe, expect, it } from 'vitest'
import {
  AdAttributionError,
  DEFAULT_SLA_MINUTES,
  applyLeadAssignment,
  applyLeadFirstReply,
  buildLeadEodSlaReport,
  classifyLeadSla,
  computeMedianInteger,
  computeRateBps,
  containsContactPii,
  emptyAdSpendLedger,
  ingestAdSpendRows,
  normalizeAttributionChannel,
  parseUtmAttribution,
  sanitizeLeadDisplayLabel,
  touchesFromWorkspaceCame,
  type LeadRecordInput,
} from '../workspace/src/ad-attribution/index.ts'

describe('ad-attribution lead-sla: UTM parsing, channel normalization & PII stripping', () => {
  it('parses UTM & click-ID parameters and strips embedded email/phone PII', () => {
    const touch = parseUtmAttribution(
      new URLSearchParams(
        'utm_source=FB_Ads&utm_medium=cpc&utm_campaign=summer_2026&utm_content=buyer@example.com&ad_id=ad-501&fbclid=abc123',
      ),
      '2026-12-28T08:00:00Z',
    )
    expect(touch).toEqual({
      channel: 'meta',
      campaignId: 'summer_2026',
      utmCampaign: 'summer_2026',
      utmSource: 'FB_Ads',
      utmMedium: 'cpc',
      adId: 'ad-501',
      touchedAtIso: '2026-12-28T08:00:00Z',
    })
    // PII email in utm_content was stripped completely.
    expect(touch?.utmContent).toBeUndefined()

    const googleClick = parseUtmAttribution({ gclid: 'g-click-99' }, '2026-12-28T09:00:00Z')
    expect(googleClick?.channel).toBe('google')

    const tiktokClick = parseUtmAttribution({ ttclid: 'tt-click-77' }, '2026-12-28T09:00:00Z')
    expect(tiktokClick?.channel).toBe('tiktok')

    expect(parseUtmAttribution({}, '2026-12-28T09:00:00Z')).toBeNull()
  })

  it('detects and redacts phone/email PII in lead display labels', () => {
    expect(containsContactPii('alice@domain.example')).toBe(true)
    expect(containsContactPii('+1-202-555-0142')).toBe(true)
    expect(containsContactPii('0901234567')).toBe(true)
    expect(containsContactPii('Minh Nguyen')).toBe(false)

    expect(sanitizeLeadDisplayLabel('0901234567', 'lead-abc12345')).toBe('Lead #lead-abc')
    expect(sanitizeLeadDisplayLabel('buyer@example.com', 'lead-xyz')).toBe('Lead #lead-xyz')
    expect(sanitizeLeadDisplayLabel('Minh Nguyen', 'lead-xyz')).toBe('Minh Nguyen')
  })

  it('converts workspace Came touches into firstTouch/lastTouch records', () => {
    const firstAt = Date.parse('2026-12-28T08:00:00Z')
    const lastAt = Date.parse('2026-12-28T09:30:00Z')
    const converted = touchesFromWorkspaceCame({
      first: { at: firstAt, net: 'facebook', source: 'fb', campaign: 'cmp-awareness', ad: 'ad-1' },
      last: { at: lastAt, net: 'google', source: 'google', campaign: 'cmp-brand', ad: 'ad-2' },
    })
    expect(converted.firstTouch?.channel).toBe('meta')
    expect(converted.firstTouch?.campaignId).toBe('cmp-awareness')
    expect(converted.lastTouch?.channel).toBe('google')
    expect(converted.lastTouch?.campaignId).toBe('cmp-brand')
    expect(normalizeAttributionChannel('Instagram')).toBe('meta')
    expect(normalizeAttributionChannel('TikTok_VN')).toBe('tiktok')
  })
})

describe('ad-attribution lead-sla: deterministic SLA classification & state transitions', () => {
  it('classifies unassigned, on_time, at_risk, breached, and converted deterministically', () => {
    const unassigned = classifyLeadSla({
      createdAtIso: '2026-12-28T08:00:00Z',
      nowIso: '2026-12-28T08:05:00Z',
    })
    expect(unassigned.status).toBe('unassigned')
    expect(unassigned.slaOutcome).toBe('unassigned')
    expect(unassigned.slaMinutes).toBe(DEFAULT_SLA_MINUTES)

    // Assigned at 08:00, SLA 15m -> deadline 08:15; at 08:05 -> on_time (pending reply, 600s left)
    const pendingOnTime = classifyLeadSla({
      createdAtIso: '2026-12-28T08:00:00Z',
      assignedTo: 'seller-1',
      assignedAtIso: '2026-12-28T08:00:00Z',
      nowIso: '2026-12-28T08:05:00Z',
    })
    expect(pendingOnTime.status).toBe('on_time')
    expect(pendingOnTime.remainingSec).toBe(600)
    expect(pendingOnTime.uncontacted).toBe(true)

    // At 08:12 (12m / 15m = 80% >= 75%) -> at_risk
    const atRisk = classifyLeadSla({
      createdAtIso: '2026-12-28T08:00:00Z',
      assignedTo: 'seller-1',
      assignedAtIso: '2026-12-28T08:00:00Z',
      nowIso: '2026-12-28T08:12:00Z',
    })
    expect(atRisk.status).toBe('at_risk')
    expect(atRisk.remainingSec).toBe(180)

    // At 08:15:01 without reply -> breached
    const breachedUncontacted = classifyLeadSla({
      createdAtIso: '2026-12-28T08:00:00Z',
      assignedTo: 'seller-1',
      assignedAtIso: '2026-12-28T08:00:00Z',
      nowIso: '2026-12-28T08:15:01Z',
    })
    expect(breachedUncontacted.status).toBe('breached')
    expect(breachedUncontacted.remainingSec).toBe(-1)

    // Replied at exact deadline 08:15:00 -> on_time (900s)
    const exactBoundary = classifyLeadSla({
      createdAtIso: '2026-12-28T08:00:00Z',
      assignedTo: 'seller-1',
      assignedAtIso: '2026-12-28T08:00:00Z',
      firstReplyAtIso: '2026-12-28T08:15:00Z',
      nowIso: '2026-12-28T10:00:00Z',
    })
    expect(exactBoundary.status).toBe('on_time')
    expect(exactBoundary.responseSec).toBe(900)
    expect(exactBoundary.uncontacted).toBe(false)

    // Converted after late reply -> status is converted, slaOutcome stays breached
    const convertedLate = classifyLeadSla({
      createdAtIso: '2026-12-28T08:00:00Z',
      assignedTo: 'seller-1',
      assignedAtIso: '2026-12-28T08:00:00Z',
      firstReplyAtIso: '2026-12-28T08:25:00Z',
      converted: true,
      nowIso: '2026-12-28T10:00:00Z',
    })
    expect(convertedLate.status).toBe('converted')
    expect(convertedLate.slaOutcome).toBe('breached')
    expect(convertedLate.responseSec).toBe(1500)
  })

  it('tracks assign, reassign, and idempotent first-reply history', () => {
    const first = applyLeadAssignment(null, {
      leadId: 'L-1',
      assignedTo: 'bob',
      assignedBy: 'mgr',
      assignedAtIso: '2026-12-28T08:00:00Z',
      slaMinutes: 20,
    })
    expect(first.assignedTo).toBe('bob')
    expect(first.slaMinutes).toBe(20)
    expect(first.history).toHaveLength(1)
    expect(first.history[0]?.type).toBe('assigned')

    const reassigned = applyLeadAssignment(first, {
      leadId: 'L-1',
      assignedTo: 'carol',
      assignedBy: 'mgr',
      assignedAtIso: '2026-12-28T08:05:00Z',
      note: 'shift handover',
    })
    expect(reassigned.assignedTo).toBe('carol')
    expect(reassigned.slaMinutes).toBe(20)
    expect(reassigned.history).toHaveLength(2)
    expect(reassigned.history[1]).toMatchObject({ type: 'reassigned', from: 'bob', to: 'carol', note: 'shift handover' })

    const replied = applyLeadFirstReply(reassigned, {
      leadId: 'L-1',
      repliedBy: 'carol',
      repliedAtIso: '2026-12-28T08:10:00Z',
    })
    expect(replied.firstReplyAtIso).toBe('2026-12-28T08:10:00Z')

    // Later reply does not overwrite true first reply
    const repeat = applyLeadFirstReply(replied, {
      leadId: 'L-1',
      repliedBy: 'carol',
      repliedAtIso: '2026-12-28T08:40:00Z',
    })
    expect(repeat.firstReplyAtIso).toBe('2026-12-28T08:10:00Z')
    expect(repeat.history).toHaveLength(3)
  })
})

describe('ad-attribution lead-sla: integer bps/median math and Seller EOD + Channel rollups', () => {
  it('computes exact integer bps and medians safely', () => {
    expect(computeRateBps(0, 0)).toBeNull()
    expect(computeRateBps(2, 3)).toBe(6666)
    expect(computeRateBps(3, 3)).toBe(10_000)
    expect(computeMedianInteger([])).toBeNull()
    expect(computeMedianInteger([300, 120, 600])).toBe(300)
    expect(computeMedianInteger([100, 200, 400, 900])).toBe(300)
  })

  it('rolls up multiple sellers & channels with first-touch vs last-touch and optional spend/ROAS/CPA', () => {
    const leads: LeadRecordInput[] = [
      {
        leadId: 'L1',
        displayLabel: 'Customer One',
        createdAtIso: '2026-12-28T08:00:00Z',
        firstTouch: { channel: 'meta', campaignId: 'cmp-winter', adId: 'ad-1', touchedAtIso: '2026-12-27T10:00:00Z' },
        lastTouch: { channel: 'google', campaignId: 'cmp-brand', adId: 'ad-2', touchedAtIso: '2026-12-28T07:55:00Z' },
        assignedTo: 'bob',
        assignedBy: 'mgr',
        assignedAtIso: '2026-12-28T08:00:00Z',
        firstReplyAtIso: '2026-12-28T08:05:00Z', // 300s (on time)
        convertedOrderId: 'ORD-1',
        convertedAtIso: '2026-12-28T09:00:00Z',
        attributedRevenueMinor: 2_000_000n,
        currency: 'VND',
      },
      {
        leadId: 'L2',
        displayLabel: 'Customer Two',
        createdAtIso: '2026-12-28T08:10:00Z',
        lastTouch: { channel: 'meta', campaignId: 'cmp-winter', adId: 'ad-1', touchedAtIso: '2026-12-28T08:09:00Z' },
        assignedTo: 'bob',
        assignedBy: 'mgr',
        assignedAtIso: '2026-12-28T08:10:00Z',
        firstReplyAtIso: '2026-12-28T08:30:00Z', // 1200s (breached 15m)
        currency: 'VND',
      },
      {
        leadId: 'L3',
        displayLabel: 'Customer Three',
        createdAtIso: '2026-12-28T08:20:00Z',
        lastTouch: { channel: 'meta', campaignId: 'cmp-winter', adId: 'ad-1', touchedAtIso: '2026-12-28T08:18:00Z' },
        assignedTo: 'carol',
        assignedBy: 'mgr',
        assignedAtIso: '2026-12-28T08:20:00Z',
        firstReplyAtIso: '2026-12-28T08:22:00Z', // 120s (on time)
        convertedOrderId: 'ORD-2',
        convertedAtIso: '2026-12-28T09:30:00Z',
        attributedRevenueMinor: 1_500_000n,
        currency: 'VND',
      },
      {
        leadId: 'L4',
        displayLabel: 'Customer Four',
        createdAtIso: '2026-12-28T08:40:00Z',
        lastTouch: { channel: 'tiktok', campaignId: 'cmp-launch', touchedAtIso: '2026-12-28T08:39:00Z' },
        assignedTo: 'carol',
        assignedBy: 'mgr',
        assignedAtIso: '2026-12-28T08:40:00Z',
        // Uncontacted at 09:00 -> breached (>15m)
        currency: 'VND',
      },
      {
        leadId: 'L5',
        displayLabel: 'Customer Five',
        createdAtIso: '2026-12-28T08:50:00Z',
        // Organic + unassigned
        currency: 'VND',
      },
    ]

    const ledger = ingestAdSpendRows(
      emptyAdSpendLedger(),
      [
        { channel: 'meta', date: '2026-12-28', campaignId: 'cmp-winter', adId: 'ad-1', spendMinor: 500_000n, currency: 'VND' },
        { channel: 'google', date: '2026-12-28', campaignId: 'cmp-brand', adId: 'ad-2', spendMinor: 400_000n, currency: 'VND' },
      ],
      { ingestedAtIso: '2026-12-28T09:00:00Z' },
    ).state

    // Last-touch report WITH spend (owner view)
    const lastTouch = buildLeadEodSlaReport({
      leads,
      nowIso: '2026-12-28T09:00:00Z',
      fromDate: '2026-12-28',
      toDate: '2026-12-28',
      attributionMode: 'last_touch',
      spendLedger: ledger,
      currency: 'VND',
    })

    expect(lastTouch.totals).toEqual({
      totalLeads: 5,
      assignedLeads: 4,
      unassignedLeads: 1,
      repliedWithinSla: 2,
      slaAtRisk: 0,
      slaBreached: 2,
      uncontactedCount: 2, // L4 (assigned, breached) + L5 (unassigned)
      slaHitRateBps: 5_000, // 2 / (2 + 2)
      medianResponseSec: 300, // median([120, 300, 1200])
      ordersClosed: 2,
      conversionRateBps: 4_000, // 2 / 5
      attributedRevenueMinor: 3_500_000n,
      totalSpendMinor: 900_000n,
    })

    const bobRow = lastTouch.bySeller.find((s) => s.sellerId === 'bob')!
    expect(bobRow).toEqual({
      sellerId: 'bob',
      leadsAssigned: 2,
      repliedWithinSla: 1,
      slaAtRisk: 0,
      slaBreached: 1,
      uncontactedCount: 0,
      slaHitRateBps: 5_000,
      medianResponseSec: 750, // floor((300 + 1200) / 2)
      ordersClosed: 1,
      conversionRateBps: 5_000,
      attributedRevenueMinor: 2_000_000n,
    })

    const carolRow = lastTouch.bySeller.find((s) => s.sellerId === 'carol')!
    expect(carolRow).toEqual({
      sellerId: 'carol',
      leadsAssigned: 2,
      repliedWithinSla: 1,
      slaAtRisk: 0,
      slaBreached: 1,
      uncontactedCount: 1,
      slaHitRateBps: 5_000,
      medianResponseSec: 120,
      ordersClosed: 1,
      conversionRateBps: 5_000,
      attributedRevenueMinor: 1_500_000n,
    })

    const googleRow = lastTouch.byChannel.find((c) => c.channel === 'google' && c.campaignId === 'cmp-brand')!
    expect(googleRow.attributedRevenueMinor).toBe(2_000_000n)
    expect(googleRow.spendMinor).toBe(400_000n)
    expect(googleRow.roasBps).toBe(50_000n) // 5.00x
    expect(googleRow.cpaMinor).toBe(400_000n)

    const metaRow = lastTouch.byChannel.find((c) => c.channel === 'meta' && c.campaignId === 'cmp-winter')!
    expect(metaRow.leadsCount).toBe(2)
    expect(metaRow.ordersClosed).toBe(1)
    expect(metaRow.attributedRevenueMinor).toBe(1_500_000n)
    expect(metaRow.spendMinor).toBe(500_000n)
    expect(metaRow.roasBps).toBe(30_000n) // 3.00x

    // First-touch report WITHOUT spend (cost-blind view): L1 shifts to meta/cmp-winter, spend fields omitted!
    const firstTouchNoSpend = buildLeadEodSlaReport({
      leads,
      nowIso: '2026-12-28T09:00:00Z',
      attributionMode: 'first_touch',
      currency: 'VND',
    })
    expect(firstTouchNoSpend.totals.totalSpendMinor).toBeUndefined()
    const metaFirst = firstTouchNoSpend.byChannel.find((c) => c.channel === 'meta' && c.campaignId === 'cmp-winter')!
    expect(metaFirst.leadsCount).toBe(3)
    expect(metaFirst.ordersClosed).toBe(2)
    expect(metaFirst.attributedRevenueMinor).toBe(3_500_000n)
    expect(metaFirst.spendMinor).toBeUndefined()
    expect(metaFirst.roasBps).toBeUndefined()
    expect(metaFirst.cpaMinor).toBeUndefined()
  })

  it('rejects mixed currencies and invalid timestamps', () => {
    expect(() =>
      buildLeadEodSlaReport({
        leads: [
          { leadId: 'a', displayLabel: 'A', createdAtIso: '2026-12-28T08:00:00Z', currency: 'VND' },
          { leadId: 'b', displayLabel: 'B', createdAtIso: '2026-12-28T08:00:00Z', currency: 'USD' },
        ],
        nowIso: '2026-12-28T09:00:00Z',
      }),
    ).toThrow(AdAttributionError)

    expect(() =>
      classifyLeadSla({
        createdAtIso: '2026-12-28 08:00:00',
        nowIso: '2026-12-28T09:00:00Z',
      }),
    ).toThrow(AdAttributionError)
  })
})
