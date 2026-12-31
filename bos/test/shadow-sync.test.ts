// Comprehensive unit and planted-fault tests for the pure shadow-sync workspace unit
// (timezone-aware daily planner, retry/backoff state machine, VND-exact bigint parity diff,
// and fail-closed N-consecutive-clean-day cutover gate).

import { describe, expect, it } from 'vitest'
import {
  ShadowSyncError,
  buildDailyLedgerSnapshot,
  compareDailySnapshots,
  completeShadowSyncRun,
  computeRetryBackoffMs,
  computeShadowRunKey,
  emptyShadowSyncState,
  evaluateCutoverReadiness,
  failShadowSyncRun,
  planDailyShadowSync,
  resolveLocalDateTime,
  resolveTargetShadowDay,
  retryShadowSyncRun,
  scheduleShadowSyncRun,
  shiftLocalDay,
  startShadowSyncRun,
  type DailyLedgerSnapshot,
  type ShadowSyncRun,
  type SnapshotOrderEntry,
  type SnapshotStockEntry,
} from '../workspace/src/shadow-sync/index.ts'

const BIZ = 'shop-sample-01'

function makeOrders(): readonly SnapshotOrderEntry[] {
  return [
    {
      orderId: 'ord-001',
      grossSalesVnd: 500_000n,
      discountVnd: 50_000n,
      returnsVnd: 0n,
      netRevenueVnd: 450_000n,
      cashCollectedVnd: 450_000n,
      bankCollectedVnd: 0n,
      codCollectedVnd: 0n,
    },
    {
      orderId: 'ord-002',
      grossSalesVnd: 1_200_000n,
      discountVnd: 0n,
      returnsVnd: 200_000n,
      netRevenueVnd: 1_000_000n,
      cashCollectedVnd: 0n,
      bankCollectedVnd: 600_000n,
      codCollectedVnd: 400_000n,
    },
  ]
}

function makeStock(): readonly SnapshotStockEntry[] {
  return [
    { sku: 'SKU-ALPHA', onHandQty: 25n },
    { sku: 'SKU-BETA', onHandQty: 10n },
  ]
}

function makeMatchingPair(localDay: string): { legacy: DailyLedgerSnapshot; agencyOs: DailyLedgerSnapshot } {
  const orders = makeOrders()
  const stockBySku = makeStock()
  return {
    legacy: buildDailyLedgerSnapshot({ source: 'legacy', businessId: BIZ, localDay, orders, stockBySku }),
    agencyOs: buildDailyLedgerSnapshot({ source: 'agency_os', businessId: BIZ, localDay, orders, stockBySku }),
  }
}

function expectShadowError(fn: () => unknown, code: string): void {
  try {
    fn()
  } catch (error) {
    expect(error).toBeInstanceOf(ShadowSyncError)
    expect((error as ShadowSyncError).code).toBe(code)
    return
  }
  throw new Error(`Expected ShadowSyncError(${code}) but call succeeded.`)
}

function runCleanDay(day: string, baseMs: number): ShadowSyncRun {
  const { legacy, agencyOs } = makeMatchingPair(day)
  const report = compareDailySnapshots(legacy, agencyOs)
  const scheduled = scheduleShadowSyncRun(emptyShadowSyncState(), {
    businessId: BIZ,
    localDay: day,
    scheduledAtMs: baseMs,
  })
  const started = startShadowSyncRun(scheduled.state, scheduled.run.runKey, baseMs + 100)
  const done = completeShadowSyncRun(started.state, scheduled.run.runKey, report, baseMs + 200)
  return done.run
}

describe('shadow-sync: timezone-aware daily planner & retry state machine (ROW-106)', () => {
  it('resolves Asia/Ho_Chi_Minh daily cutoff accurately before and after cutoff', () => {
    // 2026-12-29T15:59:00Z === 2026-12-29 22:59 in Asia/Ho_Chi_Minh (UTC+7) -> before 23:00 cutoff -> targets 2026-12-28
    const beforeCutoffMs = Date.UTC(2026, 11, 29, 15, 59, 0)
    expect(resolveLocalDateTime(beforeCutoffMs, 'Asia/Ho_Chi_Minh')).toEqual({
      localDay: '2026-12-29',
      hour: 22,
      minute: 59,
    })

    const cfg = {
      businessId: BIZ,
      timeZone: 'Asia/Ho_Chi_Minh',
      cutoffHour: 23,
      cutoffMinute: 0,
    }
    const beforeRes = resolveTargetShadowDay(cfg, beforeCutoffMs)
    expect(beforeRes.pastCutoff).toBe(false)
    expect(beforeRes.targetLocalDay).toBe('2026-12-28')

    // 2026-12-29T16:00:00Z === 2026-12-29 23:00 in Asia/Ho_Chi_Minh -> at cutoff -> targets 2026-12-29
    const atCutoffMs = Date.UTC(2026, 11, 29, 16, 0, 0)
    const afterRes = resolveTargetShadowDay(cfg, atCutoffMs)
    expect(afterRes.pastCutoff).toBe(true)
    expect(afterRes.targetLocalDay).toBe('2026-12-29')

    // Leap-year date shifting works purely without DST distortion
    expect(shiftLocalDay('2024-03-01', -1)).toBe('2024-02-29')
    expect(shiftLocalDay('2026-03-01', -1)).toBe('2026-02-28')

    expectShadowError(() => resolveLocalDateTime(atCutoffMs, 'Invalid/Zone_99'), 'INVALID_TIMEZONE')
    expectShadowError(() => computeShadowRunKey(BIZ, '2026-02-30'), 'INVALID_LOCAL_DAY')
  })

  it('plans runs idempotently and enforces exponential retry backoff + maxAttempts', () => {
    const t0 = Date.UTC(2026, 11, 29, 16, 5, 0)
    const cfg = {
      businessId: BIZ,
      timeZone: 'Asia/Ho_Chi_Minh',
      cutoffHour: 23,
      cutoffMinute: 0,
      retryPolicy: { maxAttempts: 3, baseBackoffMs: 10_000, maxBackoffMs: 25_000 },
    }

    const first = planDailyShadowSync(emptyShadowSyncState(), cfg, t0)
    expect(first.created).toBe(true)
    expect(first.run.runKey).toBe('shadow:shop-sample-01:2026-12-29')
    expect(first.run.status).toBe('scheduled')

    // Planning again for the same day is an idempotent no-op
    const dup = planDailyShadowSync(first.state, cfg, t0 + 1_000)
    expect(dup.created).toBe(false)
    expect(dup.run).toEqual(first.run)

    // Attempt 1 -> fail -> backoff 10_000ms
    let state = startShadowSyncRun(first.state, first.run.runKey, t0 + 1_000).state
    const fail1 = failShadowSyncRun(state, first.run.runKey, 'legacy export timeout', t0 + 2_000)
    state = fail1.state
    expect(fail1.run.status).toBe('failed')
    expect(fail1.run.attempts).toBe(1)
    expect(fail1.run.nextRetryAtMs).toBe(t0 + 12_000)

    // Refuses retry before backoff window elapses
    expectShadowError(() => retryShadowSyncRun(state, first.run.runKey, t0 + 11_999), 'RETRY_TOO_EARLY')

    // Retry allowed at exact backoff boundary -> Attempt 2 -> fail -> backoff 20_000ms
    state = retryShadowSyncRun(state, first.run.runKey, t0 + 12_000).state
    state = startShadowSyncRun(state, first.run.runKey, t0 + 12_100).state
    const fail2 = failShadowSyncRun(state, first.run.runKey, 'legacy export 503', t0 + 13_000)
    state = fail2.state
    expect(fail2.run.attempts).toBe(2)
    expect(fail2.run.nextRetryAtMs).toBe(t0 + 33_000)

    // Attempt 3 -> fail -> exhausted (maxAttempts = 3)
    state = retryShadowSyncRun(state, first.run.runKey, t0 + 33_000).state
    state = startShadowSyncRun(state, first.run.runKey, t0 + 33_100).state
    const fail3 = failShadowSyncRun(state, first.run.runKey, 'legacy db unreachable', t0 + 34_000)
    state = fail3.state
    expect(fail3.run.attempts).toBe(3)
    expect(fail3.run.nextRetryAtMs).toBeNull()

    expectShadowError(() => retryShadowSyncRun(state, first.run.runKey, t0 + 999_000), 'MAX_ATTEMPTS_EXCEEDED')
    expect(computeRetryBackoffMs(3, 10_000, 25_000)).toBe(25_000)
  })
})

describe('shadow-sync: VND-exact integer parity comparator (ROW-106)', () => {
  it('returns matched=true with 0n drift on identical snapshots', () => {
    const { legacy, agencyOs } = makeMatchingPair('2026-12-29')
    const report = compareDailySnapshots(legacy, agencyOs)
    expect(report.matched).toBe(true)
    expect(report.totalAbsVndDrift).toBe(0n)
    expect(report.missingOrderCount).toBe(0)
    expect(report.extraOrderCount).toBe(0)
    expect(report.amountMismatchCount).toBe(0)
    expect(report.stockMismatchCount).toBe(0)
    expect(report.discrepancies).toEqual([])
  })

  it('detects even a 1-VND drift in net revenue or payment channel totals', () => {
    const { legacy } = makeMatchingPair('2026-12-29')
    const driftedOrders = makeOrders().map((order) =>
      order.orderId === 'ord-001'
        ? { ...order, netRevenueVnd: order.netRevenueVnd + 1n, cashCollectedVnd: order.cashCollectedVnd + 1n }
        : order,
    )
    const agencyOs = buildDailyLedgerSnapshot({
      source: 'agency_os',
      businessId: BIZ,
      localDay: '2026-12-29',
      orders: driftedOrders,
      stockBySku: makeStock(),
    })

    const report = compareDailySnapshots(legacy, agencyOs)
    expect(report.matched).toBe(false)
    expect(report.totalAbsVndDrift).toBeGreaterThan(0n)
    expect(report.discrepancies).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'amount_mismatch',
          scope: 'ledger_total',
          field: 'netRevenueVnd',
          delta: 1n,
        }),
        expect.objectContaining({
          kind: 'amount_mismatch',
          scope: 'ledger_total',
          field: 'cashCollectedVnd',
          delta: 1n,
        }),
        expect.objectContaining({
          kind: 'amount_mismatch',
          scope: 'order',
          orderId: 'ord-001',
          field: 'netRevenueVnd',
          delta: 1n,
        }),
      ]),
    )
  })

  it('detects missing_in_new, extra_in_new, and stock_mismatch by SKU', () => {
    const { legacy } = makeMatchingPair('2026-12-29')
    const agencyOs = buildDailyLedgerSnapshot({
      source: 'agency_os',
      businessId: BIZ,
      localDay: '2026-12-29',
      orders: [
        makeOrders()[0]!,
        // ord-002 missing; ord-003 extra
        {
          orderId: 'ord-003',
          grossSalesVnd: 300_000n,
          discountVnd: 0n,
          returnsVnd: 0n,
          netRevenueVnd: 300_000n,
          cashCollectedVnd: 300_000n,
          bankCollectedVnd: 0n,
          codCollectedVnd: 0n,
        },
      ],
      stockBySku: [
        { sku: 'SKU-ALPHA', onHandQty: 24n }, // -1 mismatch
        // SKU-BETA missing -> 0n vs 10n mismatch
        { sku: 'SKU-GAMMA', onHandQty: 5n }, // extra SKU -> 5n vs 0n mismatch
      ],
    })

    const report = compareDailySnapshots(legacy, agencyOs)
    expect(report.matched).toBe(false)
    expect(report.missingOrderCount).toBe(1)
    expect(report.extraOrderCount).toBe(1)
    expect(report.stockMismatchCount).toBe(3)
    expect(report.discrepancies).toEqual(
      expect.arrayContaining([
        { kind: 'missing_in_new', orderId: 'ord-002', legacyNetVnd: 1_000_000n },
        { kind: 'extra_in_new', orderId: 'ord-003', newNetVnd: 300_000n },
        { kind: 'stock_mismatch', sku: 'SKU-ALPHA', legacyQty: 25n, newQty: 24n, deltaQty: -1n },
        { kind: 'stock_mismatch', sku: 'SKU-BETA', legacyQty: 10n, newQty: 0n, deltaQty: -10n },
        { kind: 'stock_mismatch', sku: 'SKU-GAMMA', legacyQty: 0n, newQty: 5n, deltaQty: 5n },
      ]),
    )
  })
})

describe('shadow-sync: fail-closed N-consecutive-clean-day cutover gate & planted faults (ROW-106)', () => {
  it('approves cutover ONLY when N contiguous calendar days are clean with 0 VND drift and 0 missing orders', () => {
    const baseMs = Date.UTC(2026, 11, 20, 16, 0, 0)
    const cleanRuns = ['2026-12-27', '2026-12-28', '2026-12-29'].map((day, idx) =>
      runCleanDay(day, baseMs + idx * 86_400_000),
    )

    const verdict3 = evaluateCutoverReadiness({
      businessId: BIZ,
      requiredConsecutiveDays: 3,
      runs: cleanRuns,
    })
    expect(verdict3.cutoverSafe).toBe(true)
    expect(verdict3.consecutiveCleanDays).toBe(3)
    expect(verdict3.blockingReasons).toEqual([])
    expect(verdict3.windowDays).toEqual(['2026-12-27', '2026-12-28', '2026-12-29'])

    // Requiring 4 consecutive days when only 3 exist fails closed
    const verdict4 = evaluateCutoverReadiness({
      businessId: BIZ,
      requiredConsecutiveDays: 4,
      runs: cleanRuns,
    })
    expect(verdict4.cutoverSafe).toBe(false)
    expect(verdict4.consecutiveCleanDays).toBe(3)
    expect(verdict4.blockingReasons[0]).toContain('2026-12-26: missing daily shadow sync run')
  })

  it('refuses cutover when any day in the window drifted, failed, or was skipped', () => {
    const baseMs = Date.UTC(2026, 11, 20, 16, 0, 0)

    // Case 1: Drifted day in the middle breaks the 3-day window
    const day1 = runCleanDay('2026-12-27', baseMs)
    const day3 = runCleanDay('2026-12-29', baseMs + 2 * 86_400_000)

    const { legacy } = makeMatchingPair('2026-12-28')
    const driftedNew = buildDailyLedgerSnapshot({
      source: 'agency_os',
      businessId: BIZ,
      localDay: '2026-12-28',
      orders: makeOrders(),
      stockBySku: [
        { sku: 'SKU-ALPHA', onHandQty: 26n }, // 1 unit stock drift
        { sku: 'SKU-BETA', onHandQty: 10n },
      ],
    })
    const driftReport = compareDailySnapshots(legacy, driftedNew)
    const sched2 = scheduleShadowSyncRun(emptyShadowSyncState(), {
      businessId: BIZ,
      localDay: '2026-12-28',
      scheduledAtMs: baseMs + 86_400_000,
    })
    const start2 = startShadowSyncRun(sched2.state, sched2.run.runKey, baseMs + 86_400_100)
    const day2Drifted = completeShadowSyncRun(start2.state, sched2.run.runKey, driftReport, baseMs + 86_400_200).run
    expect(day2Drifted.status).toBe('drifted')

    const verdictDrifted = evaluateCutoverReadiness({
      businessId: BIZ,
      requiredConsecutiveDays: 3,
      runs: [day1, day2Drifted, day3],
    })
    expect(verdictDrifted.cutoverSafe).toBe(false)
    expect(verdictDrifted.consecutiveCleanDays).toBe(1)
    expect(verdictDrifted.blockingReasons.some((r) => r.includes('2026-12-28: run status is drifted'))).toBe(true)

    // Case 2: Skipped calendar day (gap between 2026-12-26 and 2026-12-28) breaks contiguous streak
    const day0 = runCleanDay('2026-12-26', baseMs - 86_400_000)
    const day2Clean = runCleanDay('2026-12-28', baseMs + 86_400_000)
    const verdictGap = evaluateCutoverReadiness({
      businessId: BIZ,
      requiredConsecutiveDays: 3,
      runs: [day0, day2Clean, day3],
    })
    expect(verdictGap.cutoverSafe).toBe(false)
    expect(verdictGap.consecutiveCleanDays).toBe(2)
    expect(verdictGap.blockingReasons.some((r) => r.includes('2026-12-27: missing daily shadow sync run'))).toBe(true)
  })

  it('planted faults: tampering a matched run report, passing float money, or cross-business compare fails closed', () => {
    const baseMs = Date.UTC(2026, 11, 29, 16, 0, 0)
    const clean = runCleanDay('2026-12-29', baseMs)
    expect(
      evaluateCutoverReadiness({ businessId: BIZ, requiredConsecutiveDays: 1, runs: [clean] }).cutoverSafe,
    ).toBe(true)

    // Planted fault 1: status claims 'matched' while parityReport has 1n VND drift
    const tamperedRun: ShadowSyncRun = {
      ...clean,
      parityReport: {
        ...clean.parityReport!,
        totalAbsVndDrift: 1n,
      },
    }
    const tamperedVerdict = evaluateCutoverReadiness({
      businessId: BIZ,
      requiredConsecutiveDays: 1,
      runs: [tamperedRun],
    })
    expect(tamperedVerdict.cutoverSafe).toBe(false)
    expect(tamperedVerdict.blockingReasons[0]).toContain('non-zero VND drift')

    // Planted fault 2: float money injected into snapshot fails closed
    const { legacy, agencyOs } = makeMatchingPair('2026-12-29')
    const floatAgency: DailyLedgerSnapshot = {
      ...agencyOs,
      totals: {
        ...agencyOs.totals,
        netRevenueVnd: 1450000.5 as unknown as bigint,
      },
    }
    expectShadowError(() => compareDailySnapshots(legacy, floatAgency), 'INVALID_MONEY')

    // Planted fault 3: comparing snapshots from different days fails closed
    const nextDay = buildDailyLedgerSnapshot({
      source: 'agency_os',
      businessId: BIZ,
      localDay: '2026-12-30',
      orders: makeOrders(),
      stockBySku: makeStock(),
    })
    expectShadowError(() => compareDailySnapshots(legacy, nextDay), 'SNAPSHOT_MISMATCH')
  })
})
