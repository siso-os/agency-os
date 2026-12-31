// Unit and planted-fault tests for the pure ad-attribution workspace domain unit
// covering ROW-117 (chat ad_id join), ROW-118 (daily ad spend ingestion), and ROW-119 (commission split).
import { describe, expect, it } from 'vitest'
import {
  AdAttributionError,
  MS_PER_DAY,
  allocateCommissionMinor,
  computeRoasAndCpa,
  emptyAdSpendLedger,
  evaluateAdAttribution,
  ingestAdSpendCsv,
  ingestAdSpendRows,
  parseAdSpendCsv,
  rollupAdSpend,
  type AttributionPolicy,
  type ChatAdTouch,
  type RetailInvoiceInput,
} from '../workspace/src/ad-attribution/index.ts'

const INGEST_TS = '2026-12-28T01:00:00Z'
const EVAL_TS = '2026-12-29T00:00:00Z'

const BASE_POLICY: AttributionPolicy = {
  windowDays: 14,
  commissionPoolBps: 1_000, // 10.00% of effective net revenue
  newCustomerMarketing: { marketingBps: 6_000, salesBps: 4_000 },
  returningBuyerSales: { marketingBps: 1_000, salesBps: 9_000 },
  organicSales: { marketingBps: 0, salesBps: 10_000 },
  roundingMode: 'floor',
}

describe('ad-attribution: ROW-118 daily ad spend ingestion & rollups', () => {
  it('ingests normalized JSON and CSV spend across Meta, Google, and TikTok with idempotent dedup', () => {
    let ledger = emptyAdSpendLedger()

    const metaCsv = [
      '\uFEFFdate_start,campaign_id,ad_id,amount_spent,currency,campaign_name,ad_name,impressions,clicks',
      '2026-12-20,cmp-meta-01,ad-meta-a,500000,VND,"Winter Sale, North","Hero Video, 15s",12000,450',
      '2026-12-21,cmp-meta-01,ad-meta-a,750000,VND,"Winter Sale, North","Hero Video, 15s",15000,520',
    ].join('\r\n')

    const resMeta = ingestAdSpendCsv(ledger, metaCsv, {
      defaultChannel: 'meta',
      ingestedAtIso: INGEST_TS,
    })
    expect(resMeta.addedCount).toBe(2)
    expect(resMeta.duplicateSkippedCount).toBe(0)
    ledger = resMeta.state

    const googleAndTiktok = ingestAdSpendRows(
      ledger,
      [
        {
          channel: 'GOOGLE',
          date: '2026-12-20',
          campaignId: 'cmp-goog-01',
          adId: 'ad-goog-1',
          spendMinor: 300_000,
          currency: 'vnd',
        },
        {
          channel: 'tiktok',
          date: '2026-12-21',
          campaignId: 'cmp-tt-01',
          adId: 'ad-tt-9',
          spendMinor: 450_000n,
          currency: 'VND',
        },
      ],
      { ingestedAtIso: INGEST_TS },
    )
    expect(googleAndTiktok.addedCount).toBe(2)
    ledger = googleAndTiktok.state

    // Exact replay of an already-ingested row is idempotently skipped.
    const replay = ingestAdSpendRows(
      ledger,
      [
        {
          channel: 'meta',
          date: '2026-12-20',
          campaignId: 'cmp-meta-01',
          adId: 'ad-meta-a',
          spendMinor: 500_000n,
          currency: 'VND',
        },
      ],
      { ingestedAtIso: '2026-12-28T02:00:00Z' },
    )
    expect(replay.addedCount).toBe(0)
    expect(replay.duplicateSkippedCount).toBe(1)
    expect(replay.state.entries).toHaveLength(4)

    const rollup = rollupAdSpend(replay.state, { fromDate: '2026-12-20', toDate: '2026-12-21' })
    expect(rollup.currency).toBe('VND')
    expect(rollup.totalSpendMinor).toBe(2_000_000n)
    expect(rollup.byChannel.map((c) => [c.channel, c.totalSpendMinor])).toEqual([
      ['google', 300_000n],
      ['meta', 1_250_000n],
      ['tiktok', 450_000n],
    ])
    expect(rollup.byDate.map((d) => [d.date, d.totalSpendMinor])).toEqual([
      ['2026-12-20', 800_000n],
      ['2026-12-21', 1_200_000n],
    ])
    expect(rollup.byAd.find((a) => a.adId === 'ad-meta-a')).toMatchObject({
      channel: 'meta',
      campaignId: 'cmp-meta-01',
      totalSpendMinor: 1_250_000n,
      dayCount: 2,
      firstDate: '2026-12-20',
      lastDate: '2026-12-21',
    })
  })

  it('rejects conflicting duplicate spend rows instead of silently overwriting', () => {
    const first = ingestAdSpendRows(
      emptyAdSpendLedger(),
      [
        {
          channel: 'meta',
          date: '2026-12-20',
          campaignId: 'cmp-1',
          adId: 'ad-1',
          spendMinor: 500_000n,
          currency: 'VND',
        },
      ],
      { ingestedAtIso: INGEST_TS },
    )

    // Different spendMinor on same (channel, date, adId) -> CONFLICTING_DUPLICATE_SPEND
    expect(() =>
      ingestAdSpendRows(
        first.state,
        [
          {
            channel: 'meta',
            date: '2026-12-20',
            campaignId: 'cmp-1',
            adId: 'ad-1',
            spendMinor: 500_001n,
            currency: 'VND',
          },
        ],
        { ingestedAtIso: INGEST_TS },
      ),
    ).toThrowError(AdAttributionError)

    try {
      ingestAdSpendRows(
        first.state,
        [
          {
            channel: 'meta',
            date: '2026-12-20',
            campaignId: 'cmp-2',
            adId: 'ad-1',
            spendMinor: 500_000n,
            currency: 'VND',
          },
        ],
        { ingestedAtIso: INGEST_TS },
      )
      expect.unreachable('should have rejected conflicting campaignId')
    } catch (err) {
      expect(err).toBeInstanceOf(AdAttributionError)
      expect((err as AdAttributionError).code).toBe('CONFLICTING_DUPLICATE_SPEND')
    }
  })

  it('fails closed on invalid spend values, impossible dates, bad channels, malformed CSV, and cross-currency sums', () => {
    const badRows = [
      { channel: 'snap', date: '2026-12-20', campaignId: 'c1', adId: 'a1', spendMinor: 100n, currency: 'VND', code: 'INVALID_CHANNEL' },
      { channel: 'meta', date: '2026-02-30', campaignId: 'c1', adId: 'a1', spendMinor: 100n, currency: 'VND', code: 'INVALID_DATE' },
      { channel: 'meta', date: '2026-12-20', campaignId: 'c1', adId: 'a1', spendMinor: -1n, currency: 'VND', code: 'INVALID_MONEY' },
      { channel: 'meta', date: '2026-12-20', campaignId: 'c1', adId: 'a1', spendMinor: 12.5, currency: 'VND', code: 'INVALID_MONEY' },
      { channel: 'meta', date: '2026-12-20', campaignId: 'c1', adId: 'a1', spendMinor: Number.NaN, currency: 'VND', code: 'INVALID_MONEY' },
      { channel: 'meta', date: '2026-12-20', campaignId: 'c1', adId: 'a1', spendMinor: '99.5', currency: 'VND', code: 'INVALID_MONEY' },
      { channel: 'meta', date: '2026-12-20', campaignId: 'c1', adId: 'a1', spendMinor: 100n, currency: 'VN', code: 'INVALID_CURRENCY' },
    ] as const

    for (const row of badRows) {
      try {
        ingestAdSpendRows(emptyAdSpendLedger(), [row], { ingestedAtIso: INGEST_TS })
        expect.unreachable(`expected ${row.code}`)
      } catch (err) {
        expect(err).toBeInstanceOf(AdAttributionError)
        expect((err as AdAttributionError).code).toBe(row.code)
      }
    }

    expect(() =>
      parseAdSpendCsv('channel,date,campaign_id,ad_id,spend_minor,currency\nmeta,2026-12-20,"unclosed,a1,100,VND'),
    ).toThrowError(AdAttributionError)

    const mixedLedger = ingestAdSpendRows(
      emptyAdSpendLedger(),
      [
        { channel: 'meta', date: '2026-12-20', campaignId: 'c1', adId: 'a1', spendMinor: 100_000n, currency: 'VND' },
        { channel: 'google', date: '2026-12-20', campaignId: 'c2', adId: 'a2', spendMinor: 1_500n, currency: 'USD' },
      ],
      { ingestedAtIso: INGEST_TS },
    ).state

    try {
      rollupAdSpend(mixedLedger)
      expect.unreachable('must reject cross-currency rollup')
    } catch (err) {
      expect(err).toBeInstanceOf(AdAttributionError)
      expect((err as AdAttributionError).code).toBe('MIXED_CURRENCY_SUM')
    }

    // Explicit currency filter succeeds cleanly.
    expect(rollupAdSpend(mixedLedger, { currency: 'USD' }).totalSpendMinor).toBe(1_500n)
  })
})

describe('ad-attribution: ROW-117 chat-inbox join, ROAS/CPA & ROW-119 commission split', () => {
  it('excludes draft/cancelled/refunded/void invoices, post-settlement touches, and enforces exact window boundaries', () => {
    const ledger = ingestAdSpendRows(
      emptyAdSpendLedger(),
      [
        { channel: 'meta', date: '2026-12-01', campaignId: 'cmp-winter', adId: 'ad-101', spendMinor: 1_000_000n, currency: 'VND' },
        { channel: 'tiktok', date: '2026-12-05', campaignId: 'cmp-tt', adId: 'ad-202', spendMinor: 0n, currency: 'VND' },
      ],
      { ingestedAtIso: INGEST_TS },
    ).state

    const settledBaseMs = Date.parse('2026-12-20T12:00:00.000Z')
    const exactBoundaryIso = new Date(settledBaseMs - 14 * MS_PER_DAY).toISOString()
    const oneMsPastWindowIso = new Date(settledBaseMs - 14 * MS_PER_DAY - 1).toISOString()

    const touches: ChatAdTouch[] = [
      // Customer 1: two touches in window -> last-touch wins (ad-101 at Dec 18 beats ad-202 at Dec 10)
      { touchId: 't-1a', customerId: 'cust-1', adId: 'ad-202', channel: 'tiktok', touchedAtIso: '2026-12-10T08:00:00Z' },
      { touchId: 't-1b', customerId: 'cust-1', adId: 'ad-101', channel: 'meta', touchedAtIso: '2026-12-18T08:00:00Z' },
      // Customer 1: post-settlement touch MUST be ignored!
      { touchId: 't-1-post', customerId: 'cust-1', adId: 'ad-202', channel: 'tiktok', touchedAtIso: '2026-12-20T12:00:00.001Z' },
      // Customer 2: touch at EXACT inclusive 14-day window boundary -> attributed
      { touchId: 't-2', customerId: 'cust-2', adId: 'ad-101', channel: 'meta', touchedAtIso: exactBoundaryIso },
      // Customer 3: touch 1ms OUTSIDE 14-day window -> NOT attributed (returning_buyer_sales fallback)
      { touchId: 't-3', customerId: 'cust-3', adId: 'ad-101', channel: 'meta', touchedAtIso: oneMsPastWindowIso },
      // Customer 4: touch at EXACT settlement instant (not strictly before!) -> ignored -> organic_sales
      { touchId: 't-4-same', customerId: 'cust-4', adId: 'ad-101', channel: 'meta', touchedAtIso: '2026-12-20T12:00:00.000Z' },
      // Customer 5: zero-spend ad touch to verify ROAS/CPA null safety
      { touchId: 't-5', customerId: 'cust-5', adId: 'ad-202', channel: 'tiktok', touchedAtIso: '2026-12-19T10:00:00Z' },
    ]

    const invoices: RetailInvoiceInput[] = [
      { invoiceId: 'inv-1', customerId: 'cust-1', settledAtIso: '2026-12-20T12:00:00.000Z', netRevenueMinor: 3_000_000n, currency: 'VND', status: 'settled', salesRepId: 'rep-a' },
      // Partial refund reduces effective revenue from 2,000,000 to 1,500,000
      { invoiceId: 'inv-2', customerId: 'cust-2', settledAtIso: '2026-12-20T12:00:00.000Z', netRevenueMinor: 2_000_000n, refundedMinor: 500_000n, currency: 'VND', status: 'settled', salesRepId: 'rep-a' },
      { invoiceId: 'inv-3', customerId: 'cust-3', settledAtIso: '2026-12-20T12:00:00.000Z', netRevenueMinor: 1_000_000n, currency: 'VND', status: 'settled', salesRepId: 'rep-b' },
      { invoiceId: 'inv-4', customerId: 'cust-4', settledAtIso: '2026-12-20T12:00:00.000Z', netRevenueMinor: 800_000n, currency: 'VND', status: 'settled', salesRepId: 'rep-b' },
      { invoiceId: 'inv-5', customerId: 'cust-5', settledAtIso: '2026-12-20T12:00:00.000Z', netRevenueMinor: 600_000n, currency: 'VND', status: 'settled', salesRepId: 'rep-c' },
      // Non-settled and fully refunded invoices MUST be excluded
      { invoiceId: 'inv-draft', customerId: 'cust-1', settledAtIso: '2026-12-20T12:00:00.000Z', netRevenueMinor: 5_000_000n, currency: 'VND', status: 'draft', salesRepId: 'rep-a' },
      { invoiceId: 'inv-cancel', customerId: 'cust-1', settledAtIso: '2026-12-20T12:00:00.000Z', netRevenueMinor: 5_000_000n, currency: 'VND', status: 'cancelled', salesRepId: 'rep-a' },
      { invoiceId: 'inv-ref', customerId: 'cust-1', settledAtIso: '2026-12-20T12:00:00.000Z', netRevenueMinor: 5_000_000n, currency: 'VND', status: 'refunded', salesRepId: 'rep-a' },
      { invoiceId: 'inv-void', customerId: 'cust-1', settledAtIso: '2026-12-20T12:00:00.000Z', netRevenueMinor: 5_000_000n, currency: 'VND', status: 'void', salesRepId: 'rep-a' },
      { invoiceId: 'inv-full-ref', customerId: 'cust-1', settledAtIso: '2026-12-20T12:00:00.000Z', netRevenueMinor: 900_000n, refundedMinor: 900_000n, currency: 'VND', status: 'settled', salesRepId: 'rep-a' },
    ]

    const report = evaluateAdAttribution({
      ledger,
      touches,
      invoices,
      policy: BASE_POLICY,
      evaluatedAtIso: EVAL_TS,
    })

    expect(report.totals.settledInvoiceCount).toBe(5)
    expect(report.totals.excludedInvoiceCount).toBe(5)
    expect(report.excludedInvoices.map((e) => [e.invoiceId, e.reason])).toEqual([
      ['inv-cancel', 'not_settled'],
      ['inv-draft', 'not_settled'],
      ['inv-full-ref', 'fully_refunded'],
      ['inv-ref', 'not_settled'],
      ['inv-void', 'not_settled'],
    ])

    const byId = new Map(report.attributedInvoices.map((r) => [r.invoiceId, r]))
    expect(byId.get('inv-1')).toMatchObject({
      category: 'new_customer_marketing',
      matchedCampaignId: 'cmp-winter',
      commissionPoolMinor: 300_000n,
      marketingCommissionMinor: 180_000n,
      salesCommissionMinor: 120_000n,
      unallocatedPoolMinor: 0n,
    })
    expect(byId.get('inv-1')!.matchedTouch?.adId).toBe('ad-101')

    // Exact 14-day boundary attributed, with partial refund applied cleanly.
    expect(byId.get('inv-2')).toMatchObject({
      category: 'new_customer_marketing',
      effectiveRevenueMinor: 1_500_000n,
      commissionPoolMinor: 150_000n,
      marketingCommissionMinor: 90_000n,
      salesCommissionMinor: 60_000n,
      touchAgeMs: 14 * MS_PER_DAY,
    })

    // 1ms outside attribution window -> returning_buyer_sales split, no attributed ad.
    expect(byId.get('inv-3')).toMatchObject({
      category: 'returning_buyer_sales',
      matchedTouch: null,
      commissionPoolMinor: 100_000n,
      marketingCommissionMinor: 10_000n,
      salesCommissionMinor: 90_000n,
    })

    // Touch at exact settlement instant ignored -> organic_sales (sales-only).
    expect(byId.get('inv-4')).toMatchObject({
      category: 'organic_sales',
      matchedTouch: null,
      commissionPoolMinor: 80_000n,
      marketingCommissionMinor: 0n,
      salesCommissionMinor: 80_000n,
    })

    // ROAS & CPA checks:
    const metaPerf = report.performanceByAd.find((p) => p.adId === 'ad-101')!
    expect(metaPerf.spendMinor).toBe(1_000_000n)
    expect(metaPerf.attributedRevenueMinor).toBe(4_500_000n)
    expect(metaPerf.attributedConversions).toBe(2)
    expect(metaPerf.roas).toBe(4.5)
    expect(metaPerf.roasBps).toBe(45_000n)
    expect(metaPerf.cpaMinor).toBe(500_000n)

    // Zero-spend ad returns explicit null for ROAS and CPA (never Infinity / NaN).
    const zeroSpendPerf = report.performanceByAd.find((p) => p.adId === 'ad-202')!
    expect(zeroSpendPerf.spendMinor).toBe(0n)
    expect(zeroSpendPerf.attributedRevenueMinor).toBe(600_000n)
    expect(zeroSpendPerf.attributedConversions).toBe(1)
    expect(zeroSpendPerf.roas).toBeNull()
    expect(zeroSpendPerf.roasBps).toBeNull()
    expect(zeroSpendPerf.cpaMinor).toBeNull()
  })

  it('classifies returning buyers across repeat orders, priorSettledCustomerIds, and optional re-engagement window', () => {
    const ledger = ingestAdSpendRows(
      emptyAdSpendLedger(),
      [{ channel: 'google', date: '2026-12-01', campaignId: 'cmp-g', adId: 'ad-g1', spendMinor: 400_000n, currency: 'VND' }],
      { ingestedAtIso: INGEST_TS },
    ).state

    const report = evaluateAdAttribution({
      ledger,
      priorSettledCustomerIds: ['cust-historic'],
      touches: [
        { customerId: 'cust-repeat', adId: 'ad-g1', channel: 'google', touchedAtIso: '2026-12-01T08:00:00Z' },
        { customerId: 'cust-historic', adId: 'ad-g1', channel: 'google', touchedAtIso: '2026-12-19T08:00:00Z' },
      ],
      invoices: [
        // Deliberately unsorted input to prove chronological determinism
        { invoiceId: 'inv-second', customerId: 'cust-repeat', settledAtIso: '2026-12-10T09:00:00Z', netRevenueMinor: 1_000_000n, currency: 'VND', status: 'settled', salesRepId: 'rep-1' },
        { invoiceId: 'inv-first', customerId: 'cust-repeat', settledAtIso: '2026-12-02T09:00:00Z', netRevenueMinor: 1_000_000n, currency: 'VND', status: 'settled', salesRepId: 'rep-1' },
        { invoiceId: 'inv-hist', customerId: 'cust-historic', settledAtIso: '2026-12-20T09:00:00Z', netRevenueMinor: 1_000_000n, currency: 'VND', status: 'settled', salesRepId: 'rep-2' },
      ],
      policy: {
        ...BASE_POLICY,
        reengagementWindowDays: 3,
        returningBuyerReengaged: { marketingBps: 3_000, salesBps: 7_000 },
      },
      evaluatedAtIso: EVAL_TS,
    })

    const byId = new Map(report.attributedInvoices.map((r) => [r.invoiceId, r]))
    expect(byId.get('inv-first')).toMatchObject({
      category: 'new_customer_marketing',
      isReturningBuyer: false,
      marketingBps: 6_000,
      salesBps: 4_000,
    })
    // Second order for cust-repeat is 9 days after touch (> 3-day reengagementWindowDays) -> plain returning_buyer_sales
    expect(byId.get('inv-second')).toMatchObject({
      category: 'returning_buyer_sales',
      isReturningBuyer: true,
      reengaged: false,
      marketingBps: 1_000,
      salesBps: 9_000,
    })
    // Historic customer touched 1 day ago (<= 3-day reengagementWindowDays) -> returning_buyer_sales with reengaged split
    expect(byId.get('inv-hist')).toMatchObject({
      category: 'returning_buyer_sales',
      isReturningBuyer: true,
      reengaged: true,
      marketingBps: 3_000,
      salesBps: 7_000,
    })
  })

  it('rejects bps overflow / negative bps and conserves exact integer remainder without exceeding pool', () => {
    expect(() =>
      allocateCommissionMinor(100_000n, { marketingBps: 6_001, salesBps: 4_000 }),
    ).toThrowError(AdAttributionError)

    expect(() =>
      allocateCommissionMinor(100_000n, { marketingBps: -100, salesBps: 5_000 }),
    ).toThrowError(AdAttributionError)

    // Odd pool (100_001n) split 3333 / 6667 bps = 10000 bps total
    const floored = allocateCommissionMinor(100_001n, { marketingBps: 3_333, salesBps: 6_667 }, 'floor')
    expect(floored.marketingCommissionMinor + floored.salesCommissionMinor + floored.unallocatedPoolMinor).toBe(100_001n)
    expect(floored.marketingCommissionMinor + floored.salesCommissionMinor).toBeLessThanOrEqual(100_001n)
    expect(floored.unallocatedPoolMinor).toBe(1n)

    const distributed = allocateCommissionMinor(100_001n, { marketingBps: 3_333, salesBps: 6_667 }, 'largest_remainder')
    expect(distributed.marketingCommissionMinor + distributed.salesCommissionMinor + distributed.unallocatedPoolMinor).toBe(100_001n)
    expect(distributed.unallocatedPoolMinor).toBe(0n)

    // Zero conversions with positive spend yields finite ROAS (0) and null CPA.
    expect(computeRoasAndCpa(500_000n, 0n, 0)).toEqual({
      roas: 0,
      roasBps: 0n,
      cpaMinor: null,
    })
  })
})

describe('ad-attribution: planted-fault verification checks', () => {
  it('planted fault 1: post-settlement touch injection cannot hijack attribution of a settled organic invoice', () => {
    const ledger = ingestAdSpendRows(
      emptyAdSpendLedger(),
      [{ channel: 'meta', date: '2026-12-20', campaignId: 'cmp-pf', adId: 'ad-pf', spendMinor: 200_000n, currency: 'VND' }],
      { ingestedAtIso: INGEST_TS },
    ).state

    const invoice: RetailInvoiceInput = {
      invoiceId: 'inv-pf-1',
      customerId: 'cust-pf',
      settledAtIso: '2026-12-20T10:00:00.000Z',
      netRevenueMinor: 1_000_000n,
      currency: 'VND',
      status: 'settled',
      salesRepId: 'rep-pf',
    }

    // Planted fault: attacker/bug logs an ad touch 1 second AFTER the invoice already settled.
    const plantedTouch: ChatAdTouch = {
      customerId: 'cust-pf',
      adId: 'ad-pf',
      channel: 'meta',
      touchedAtIso: '2026-12-20T10:00:01.000Z',
    }

    const report = evaluateAdAttribution({
      ledger,
      touches: [plantedTouch],
      invoices: [invoice],
      policy: BASE_POLICY,
      evaluatedAtIso: EVAL_TS,
    })

    // Guard proof: marketing MUST get 0 commission and ad-pf MUST get 0 attributed revenue.
    expect(report.attributedInvoices[0]!.category).toBe('organic_sales')
    expect(report.attributedInvoices[0]!.matchedTouch).toBeNull()
    expect(report.attributedInvoices[0]!.marketingCommissionMinor).toBe(0n)
    expect(report.performanceByAd[0]!.attributedRevenueMinor).toBe(0n)
    expect(report.performanceByAd[0]!.attributedConversions).toBe(0)
  })

  it('planted fault 2: silently tampering spend on a duplicate daily ad row fails closed and preserves original ledger', () => {
    const clean = ingestAdSpendRows(
      emptyAdSpendLedger(),
      [{ channel: 'tiktok', date: '2026-12-22', campaignId: 'cmp-tt', adId: 'ad-tt-1', spendMinor: 900_000n, currency: 'VND' }],
      { ingestedAtIso: INGEST_TS },
    ).state

    // Planted fault: second export drops spend to 100_000n to artificially inflate ROAS 9x.
    let caughtCode: string | null = null
    try {
      ingestAdSpendRows(
        clean,
        [{ channel: 'tiktok', date: '2026-12-22', campaignId: 'cmp-tt', adId: 'ad-tt-1', spendMinor: 100_000n, currency: 'VND' }],
        { ingestedAtIso: '2026-12-28T03:00:00Z' },
      )
    } catch (err) {
      if (err instanceof AdAttributionError) caughtCode = err.code
    }

    expect(caughtCode).toBe('CONFLICTING_DUPLICATE_SPEND')
    // Immutability proof: original ledger entry retains original 900_000n spend.
    expect(clean.entries[0]!.spendMinor).toBe(900_000n)
  })

  it('planted fault 3: over-refunding a settled invoice or overflowing bps fails closed before payout calculation', () => {
    expect(() =>
      evaluateAdAttribution({
        ledger: emptyAdSpendLedger(),
        touches: [],
        invoices: [
          {
            invoiceId: 'inv-bad-refund',
            customerId: 'cust-1',
            settledAtIso: '2026-12-20T10:00:00Z',
            netRevenueMinor: 500_000n,
            refundedMinor: 500_001n,
            currency: 'VND',
            status: 'settled',
            salesRepId: 'rep-1',
          },
        ],
        policy: BASE_POLICY,
        evaluatedAtIso: EVAL_TS,
      }),
    ).toThrowError(AdAttributionError)

    expect(() =>
      evaluateAdAttribution({
        ledger: emptyAdSpendLedger(),
        touches: [],
        invoices: [],
        policy: {
          ...BASE_POLICY,
          newCustomerMarketing: { marketingBps: 7_000, salesBps: 3_001 },
        },
        evaluatedAtIso: EVAL_TS,
      }),
    ).toThrowError(AdAttributionError)
  })
})
