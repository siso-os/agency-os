// Pure VND-exact integer (bigint) daily parity comparator between a legacy shop ledger
// and Agency OS, plus a fail-closed N-consecutive-clean-day cutover readiness gate.

import {
  ShadowSyncError,
  type CutoverReadinessInput,
  type CutoverReadinessVerdict,
  type DailyLedgerSnapshot,
  type DailyMoneyTotals,
  type DailyParityReport,
  type ParityDiscrepancy,
  type ShadowSyncRun,
  type SnapshotOrderEntry,
  type SnapshotStockEntry,
} from './model.ts'
import { assertNonEmptyString, assertValidLocalDay, shiftLocalDay } from './schedule.ts'

const TOTAL_MONEY_FIELDS: readonly (keyof Omit<DailyMoneyTotals, 'orderCount'>)[] = [
  'grossSalesVnd',
  'discountsVnd',
  'returnsVnd',
  'netRevenueVnd',
  'cashCollectedVnd',
  'bankCollectedVnd',
  'codCollectedVnd',
] as const

const ORDER_MONEY_FIELDS: readonly {
  readonly orderKey: keyof Omit<SnapshotOrderEntry, 'orderId'>
  readonly reportField:
    | 'grossSalesVnd'
    | 'discountsVnd'
    | 'returnsVnd'
    | 'netRevenueVnd'
    | 'cashCollectedVnd'
    | 'bankCollectedVnd'
    | 'codCollectedVnd'
}[] = [
  { orderKey: 'grossSalesVnd', reportField: 'grossSalesVnd' },
  { orderKey: 'discountVnd', reportField: 'discountsVnd' },
  { orderKey: 'returnsVnd', reportField: 'returnsVnd' },
  { orderKey: 'netRevenueVnd', reportField: 'netRevenueVnd' },
  { orderKey: 'cashCollectedVnd', reportField: 'cashCollectedVnd' },
  { orderKey: 'bankCollectedVnd', reportField: 'bankCollectedVnd' },
  { orderKey: 'codCollectedVnd', reportField: 'codCollectedVnd' },
] as const

function absBigInt(value: bigint): bigint {
  return value < 0n ? -value : value
}

function assertBigIntMoney(value: bigint, label: string): void {
  if (typeof value !== 'bigint') {
    throw new ShadowSyncError('INVALID_MONEY', `${label} must be an integer bigint (no floats permitted).`)
  }
}

function assertBigIntQty(value: bigint, label: string): void {
  if (typeof value !== 'bigint') {
    throw new ShadowSyncError('INVALID_QUANTITY', `${label} must be an integer bigint.`)
  }
}

function validateSnapshot(
  snapshot: DailyLedgerSnapshot,
  expectedSource: 'legacy' | 'agency_os',
): {
  readonly businessId: string
  readonly localDay: string
  readonly orderMap: Map<string, SnapshotOrderEntry>
  readonly stockMap: Map<string, bigint>
} {
  if (!snapshot || typeof snapshot !== 'object') {
    throw new ShadowSyncError('INVALID_INPUT', `${expectedSource} snapshot is required.`)
  }
  if (snapshot.source !== expectedSource) {
    throw new ShadowSyncError(
      'SNAPSHOT_MISMATCH',
      `Expected snapshot source ${expectedSource}; got ${String(snapshot.source)}.`,
    )
  }
  const businessId = assertNonEmptyString(snapshot.businessId, `${expectedSource}.businessId`)
  const localDay = assertValidLocalDay(snapshot.localDay)

  if (!snapshot.totals || typeof snapshot.totals !== 'object') {
    throw new ShadowSyncError('INVALID_INPUT', `${expectedSource}.totals is required.`)
  }
  if (!Number.isSafeInteger(snapshot.totals.orderCount) || snapshot.totals.orderCount < 0) {
    throw new ShadowSyncError('INVALID_INPUT', `${expectedSource}.totals.orderCount must be a non-negative integer.`)
  }
  for (const field of TOTAL_MONEY_FIELDS) {
    assertBigIntMoney(snapshot.totals[field], `${expectedSource}.totals.${field}`)
  }

  const orderMap = new Map<string, SnapshotOrderEntry>()
  for (let i = 0; i < snapshot.orders.length; i += 1) {
    const entry = snapshot.orders[i]!
    const orderId = assertNonEmptyString(entry.orderId, `${expectedSource}.orders[${i}].orderId`)
    if (orderMap.has(orderId)) {
      throw new ShadowSyncError('DUPLICATE_ORDER_ID', `Duplicate orderId ${orderId} in ${expectedSource} snapshot.`)
    }
    for (const { orderKey } of ORDER_MONEY_FIELDS) {
      assertBigIntMoney(entry[orderKey], `${expectedSource}.orders[${i}].${orderKey}`)
    }
    orderMap.set(orderId, { ...entry, orderId })
  }

  const stockMap = new Map<string, bigint>()
  for (let i = 0; i < snapshot.stockBySku.length; i += 1) {
    const entry = snapshot.stockBySku[i]!
    const sku = assertNonEmptyString(entry.sku, `${expectedSource}.stockBySku[${i}].sku`)
    if (stockMap.has(sku)) {
      throw new ShadowSyncError('DUPLICATE_SKU', `Duplicate SKU ${sku} in ${expectedSource} snapshot.`)
    }
    assertBigIntQty(entry.onHandQty, `${expectedSource}.stockBySku[${i}].onHandQty`)
    stockMap.set(sku, entry.onHandQty)
  }

  return { businessId, localDay, orderMap, stockMap }
}

/** Convenience pure builder that derives exact `totals` from a list of daily orders and stock counts. */
export function buildDailyLedgerSnapshot(input: {
  readonly source: 'legacy' | 'agency_os'
  readonly businessId: string
  readonly localDay: string
  readonly orders: readonly SnapshotOrderEntry[]
  readonly stockBySku: readonly SnapshotStockEntry[]
}): DailyLedgerSnapshot {
  let grossSalesVnd = 0n
  let discountsVnd = 0n
  let returnsVnd = 0n
  let netRevenueVnd = 0n
  let cashCollectedVnd = 0n
  let bankCollectedVnd = 0n
  let codCollectedVnd = 0n

  for (const order of input.orders) {
    grossSalesVnd += order.grossSalesVnd
    discountsVnd += order.discountVnd
    returnsVnd += order.returnsVnd
    netRevenueVnd += order.netRevenueVnd
    cashCollectedVnd += order.cashCollectedVnd
    bankCollectedVnd += order.bankCollectedVnd
    codCollectedVnd += order.codCollectedVnd
  }

  const snapshot: DailyLedgerSnapshot = {
    source: input.source,
    businessId: input.businessId,
    localDay: input.localDay,
    totals: {
      orderCount: input.orders.length,
      grossSalesVnd,
      discountsVnd,
      returnsVnd,
      netRevenueVnd,
      cashCollectedVnd,
      bankCollectedVnd,
      codCollectedVnd,
    },
    orders: input.orders,
    stockBySku: input.stockBySku,
  }
  // Validate eagerly so callers get fail-closed errors immediately.
  validateSnapshot(snapshot, input.source)
  return snapshot
}

/**
 * Compares a legacy daily ledger snapshot against an Agency OS daily snapshot in exact integer VND (`bigint`).
 * Detects even a 1-VND drift, missing/extra orders, payment channel discrepancies, and stock-on-hand mismatches by SKU.
 */
export function compareDailySnapshots(
  legacy: DailyLedgerSnapshot,
  agencyOs: DailyLedgerSnapshot,
): DailyParityReport {
  const leg = validateSnapshot(legacy, 'legacy')
  const cur = validateSnapshot(agencyOs, 'agency_os')

  if (leg.businessId !== cur.businessId) {
    throw new ShadowSyncError(
      'SNAPSHOT_MISMATCH',
      `Cannot compare snapshots for different businesses (${leg.businessId} vs ${cur.businessId}).`,
    )
  }
  if (leg.localDay !== cur.localDay) {
    throw new ShadowSyncError(
      'SNAPSHOT_MISMATCH',
      `Cannot compare snapshots for different local days (${leg.localDay} vs ${cur.localDay}).`,
    )
  }

  const discrepancies: ParityDiscrepancy[] = []
  let totalAbsVndDrift = 0n
  let missingOrderCount = 0
  let extraOrderCount = 0
  let amountMismatchCount = 0
  let stockMismatchCount = 0

  // 1. Aggregate order count & VND ledger totals.
  if (legacy.totals.orderCount !== agencyOs.totals.orderCount) {
    const legVal = BigInt(legacy.totals.orderCount)
    const curVal = BigInt(agencyOs.totals.orderCount)
    discrepancies.push({
      kind: 'amount_mismatch',
      scope: 'ledger_total',
      field: 'orderCount',
      legacyValue: legVal,
      newValue: curVal,
      delta: curVal - legVal,
    })
    amountMismatchCount += 1
  }

  for (const field of TOTAL_MONEY_FIELDS) {
    const legVal = legacy.totals[field]
    const curVal = agencyOs.totals[field]
    if (legVal !== curVal) {
      const delta = curVal - legVal
      discrepancies.push({
        kind: 'amount_mismatch',
        scope: 'ledger_total',
        field,
        legacyValue: legVal,
        newValue: curVal,
        delta,
      })
      totalAbsVndDrift += absBigInt(delta)
      amountMismatchCount += 1
    }
  }

  // 2. Order-level presence and VND-exact field comparison (deterministic lexical order).
  const allOrderIds = [...new Set([...leg.orderMap.keys(), ...cur.orderMap.keys()])].sort()
  for (const orderId of allOrderIds) {
    const legOrder = leg.orderMap.get(orderId)
    const curOrder = cur.orderMap.get(orderId)
    if (legOrder && !curOrder) {
      discrepancies.push({
        kind: 'missing_in_new',
        orderId,
        legacyNetVnd: legOrder.netRevenueVnd,
      })
      totalAbsVndDrift += absBigInt(legOrder.netRevenueVnd)
      missingOrderCount += 1
      continue
    }
    if (!legOrder && curOrder) {
      discrepancies.push({
        kind: 'extra_in_new',
        orderId,
        newNetVnd: curOrder.netRevenueVnd,
      })
      totalAbsVndDrift += absBigInt(curOrder.netRevenueVnd)
      extraOrderCount += 1
      continue
    }
    if (legOrder && curOrder) {
      for (const { orderKey, reportField } of ORDER_MONEY_FIELDS) {
        const legVal = legOrder[orderKey]
        const curVal = curOrder[orderKey]
        if (legVal !== curVal) {
          const delta = curVal - legVal
          discrepancies.push({
            kind: 'amount_mismatch',
            scope: 'order',
            field: reportField,
            orderId,
            legacyValue: legVal,
            newValue: curVal,
            delta,
          })
          totalAbsVndDrift += absBigInt(delta)
          amountMismatchCount += 1
        }
      }
    }
  }

  // 3. Stock-on-hand counts by SKU (deterministic lexical order).
  const allSkus = [...new Set([...leg.stockMap.keys(), ...cur.stockMap.keys()])].sort()
  for (const sku of allSkus) {
    const legHas = leg.stockMap.has(sku)
    const curHas = cur.stockMap.has(sku)
    const legQty = leg.stockMap.get(sku) ?? 0n
    const curQty = cur.stockMap.get(sku) ?? 0n
    if (!legHas || !curHas || legQty !== curQty) {
      discrepancies.push({
        kind: 'stock_mismatch',
        sku,
        legacyQty: legQty,
        newQty: curQty,
        deltaQty: curQty - legQty,
      })
      stockMismatchCount += 1
    }
  }

  return {
    businessId: leg.businessId,
    localDay: leg.localDay,
    matched: discrepancies.length === 0,
    totalAbsVndDrift,
    missingOrderCount,
    extraOrderCount,
    amountMismatchCount,
    stockMismatchCount,
    discrepancies,
  }
}

function isRunClean(run: ShadowSyncRun): { readonly clean: boolean; readonly reason?: string } {
  if (run.status !== 'matched') {
    return { clean: false, reason: `${run.localDay}: run status is ${run.status} (must be matched).` }
  }
  const report = run.parityReport
  if (!report) {
    return { clean: false, reason: `${run.localDay}: missing parityReport.` }
  }
  if (!report.matched || report.discrepancies.length > 0) {
    return {
      clean: false,
      reason: `${run.localDay}: parityReport has ${report.discrepancies.length} discrepancy(ies).`,
    }
  }
  if (report.totalAbsVndDrift !== 0n) {
    return { clean: false, reason: `${run.localDay}: non-zero VND drift (${report.totalAbsVndDrift}).` }
  }
  if (report.missingOrderCount > 0 || report.extraOrderCount > 0) {
    return {
      clean: false,
      reason: `${run.localDay}: order drift (missing=${report.missingOrderCount}, extra=${report.extraOrderCount}).`,
    }
  }
  if (report.stockMismatchCount > 0) {
    return { clean: false, reason: `${run.localDay}: ${report.stockMismatchCount} SKU stock mismatch(es).` }
  }
  return { clean: true }
}

/**
 * Fail-closed cutover readiness verdict.
 * Returns `cutoverSafe: true` ONLY when `requiredConsecutiveDays` contiguous calendar days ending at
 * `asOfLocalDay` (or the latest run's day) all passed with `status === 'matched'`, `0n` VND drift,
 * `0` missing/extra orders, and `0` stock mismatches.
 */
export function evaluateCutoverReadiness(input: CutoverReadinessInput): CutoverReadinessVerdict {
  const businessId = assertNonEmptyString(input.businessId, 'businessId')
  if (!Number.isSafeInteger(input.requiredConsecutiveDays) || input.requiredConsecutiveDays < 1) {
    throw new ShadowSyncError('INVALID_INPUT', 'requiredConsecutiveDays must be a safe integer >= 1.')
  }

  const byDay = new Map<string, ShadowSyncRun>()
  for (const run of input.runs) {
    if (run.businessId !== businessId) continue
    const day = assertValidLocalDay(run.localDay)
    if (byDay.has(day)) {
      throw new ShadowSyncError('DUPLICATE_LOCAL_DAY', `Duplicate shadow sync run for ${businessId} on ${day}.`)
    }
    byDay.set(day, run)
  }

  const sortedDays = [...byDay.keys()].sort()
  const latestLocalDay = input.asOfLocalDay
    ? assertValidLocalDay(input.asOfLocalDay)
    : (sortedDays.at(-1) ?? null)

  if (!latestLocalDay) {
    return {
      businessId,
      cutoverSafe: false,
      requiredConsecutiveDays: input.requiredConsecutiveDays,
      consecutiveCleanDays: 0,
      latestLocalDay: null,
      windowDays: [],
      blockingReasons: [`No shadow sync runs recorded for ${businessId}.`],
    }
  }

  // Build exact contiguous N-day window ending on latestLocalDay (oldest -> newest).
  const windowDays: string[] = []
  for (let offset = -(input.requiredConsecutiveDays - 1); offset <= 0; offset += 1) {
    windowDays.push(shiftLocalDay(latestLocalDay, offset))
  }

  const blockingReasons: string[] = []
  // Count trailing consecutive clean days walking backwards from latestLocalDay.
  let consecutiveCleanDays = 0
  let streakAlive = true
  for (let i = windowDays.length - 1; i >= 0; i -= 1) {
    const day = windowDays[i]!
    const run = byDay.get(day)
    if (!run) {
      blockingReasons.push(`${day}: missing daily shadow sync run.`)
      streakAlive = false
      continue
    }
    const check = isRunClean(run)
    if (!check.clean) {
      blockingReasons.push(check.reason!)
      streakAlive = false
      continue
    }
    if (streakAlive) {
      consecutiveCleanDays += 1
    }
  }

  blockingReasons.reverse()
  const cutoverSafe =
    blockingReasons.length === 0 && consecutiveCleanDays >= input.requiredConsecutiveDays

  return {
    businessId,
    cutoverSafe,
    requiredConsecutiveDays: input.requiredConsecutiveDays,
    consecutiveCleanDays,
    latestLocalDay,
    windowDays,
    blockingReasons,
  }
}
