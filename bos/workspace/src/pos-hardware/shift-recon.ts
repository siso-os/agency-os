// Pure BigInt-exact POS shift opening/closing cash drawer reconciliation (denomination count,
// over/short variance with mandatory manager reason guard) and marketplace/carrier COD payout
// reconciliation with strict sum conservation and planted-discrepancy detection.

import {
  PosHardwareError,
  absBigInt,
  assertCurrency,
  assertIdentifier,
  assertIsoTimestamp,
  assertNonNegativeBigInt,
  assertPositiveBigInt,
  type MarketplaceChannel,
  type ReceiptCurrency,
  type ReconOrderStatus,
  type ShiftMovementType,
} from './model.ts'

export const STANDARD_VND_DENOMINATIONS: readonly bigint[] = [
  500_000n,
  200_000n,
  100_000n,
  50_000n,
  20_000n,
  10_000n,
  5_000n,
  2_000n,
  1_000n,
  500n,
] as const

export interface CashDenominationCount {
  readonly denominationMinor: bigint
  readonly quantity: number
}

export interface CountedCashBreakdown {
  readonly totalMinor: bigint
  readonly lines: readonly {
    readonly denominationMinor: bigint
    readonly quantity: number
    readonly subtotalMinor: bigint
  }[]
}

/** Exact BigInt denomination counter rejecting duplicate denominations, non-positive values, or fractional quantities. */
export function countCashDenominations(counts: readonly CashDenominationCount[]): CountedCashBreakdown {
  const seen = new Set<bigint>()
  let totalMinor = 0n
  const lines: { readonly denominationMinor: bigint; readonly quantity: number; readonly subtotalMinor: bigint }[] = []

  for (let i = 0; i < counts.length; i += 1) {
    const entry = counts[i]!
    const denom = assertPositiveBigInt(entry.denominationMinor, `counts[${i}].denominationMinor`)
    if (!Number.isInteger(entry.quantity) || entry.quantity < 0) {
      throw new PosHardwareError('INVALID_INPUT', `counts[${i}].quantity must be a non-negative integer`)
    }
    if (seen.has(denom)) {
      throw new PosHardwareError(
        'DUPLICATE_DENOMINATION',
        `Duplicate denomination ${denom.toString(10)} in cash count`,
      )
    }
    seen.add(denom)
    const subtotalMinor = denom * BigInt(entry.quantity)
    totalMinor += subtotalMinor
    lines.push({ denominationMinor: denom, quantity: entry.quantity, subtotalMinor })
  }

  lines.sort((a, b) => (a.denominationMinor < b.denominationMinor ? 1 : a.denominationMinor > b.denominationMinor ? -1 : 0))
  return { totalMinor, lines }
}

// --- Part A: POS Shift Opening & Closing Cash Drawer Reconciliation ---

export interface ShiftCashMovement {
  readonly movementId: string
  readonly type: ShiftMovementType
  readonly amountMinor: bigint
  readonly reference?: string
  readonly note?: string
  readonly atIso: string
}

export interface PosShiftState {
  readonly shiftId: string
  readonly tillId: string
  readonly cashierId: string
  readonly currency: ReceiptCurrency
  readonly status: 'OPEN' | 'CLOSED'
  readonly openingFloatMinor: bigint
  readonly openedAtIso: string
  readonly movements: readonly ShiftCashMovement[]
  readonly movementsById: ReadonlyMap<string, ShiftCashMovement>
}

export interface OpenPosShiftInput {
  readonly shiftId: string
  readonly tillId: string
  readonly cashierId: string
  readonly currency: ReceiptCurrency
  readonly openingFloatMinor?: bigint
  readonly openingDenominations?: readonly CashDenominationCount[]
  readonly openedAtIso: string
}

export function openPosShift(input: OpenPosShiftInput): PosShiftState {
  const shiftId = assertIdentifier(input.shiftId, 'shiftId')
  const tillId = assertIdentifier(input.tillId, 'tillId')
  const cashierId = assertIdentifier(input.cashierId, 'cashierId')
  const currency = assertCurrency(input.currency)
  const openedAtIso = assertIsoTimestamp(input.openedAtIso, 'openedAtIso')

  let openingFloatMinor: bigint
  if (input.openingDenominations) {
    const counted = countCashDenominations(input.openingDenominations)
    if (input.openingFloatMinor !== undefined && input.openingFloatMinor !== counted.totalMinor) {
      throw new PosHardwareError(
        'INVALID_AMOUNT',
        `openingFloatMinor (${input.openingFloatMinor}) does not match openingDenominations sum (${counted.totalMinor})`,
      )
    }
    openingFloatMinor = counted.totalMinor
  } else if (input.openingFloatMinor !== undefined) {
    openingFloatMinor = assertNonNegativeBigInt(input.openingFloatMinor, 'openingFloatMinor')
  } else {
    throw new PosHardwareError(
      'INVALID_INPUT',
      'openPosShift requires either openingFloatMinor or openingDenominations',
    )
  }

  return {
    shiftId,
    tillId,
    cashierId,
    currency,
    status: 'OPEN',
    openingFloatMinor,
    openedAtIso,
    movements: [],
    movementsById: new Map<string, ShiftCashMovement>(),
  }
}

export interface RecordShiftMovementResult {
  readonly state: PosShiftState
  readonly duplicateSkipped: boolean
}

/**
 * Record an immutable cash or non-cash tender movement on an open POS shift.
 * Idempotent by `movementId`, rejecting any tampered re-submission with different type/amount.
 */
export function recordShiftMovement(
  shift: PosShiftState,
  movement: ShiftCashMovement,
): RecordShiftMovementResult {
  if (shift.status !== 'OPEN') {
    throw new PosHardwareError('SHIFT_ALREADY_CLOSED', `Shift ${shift.shiftId} is already closed`)
  }
  const movementId = assertIdentifier(movement.movementId, 'movementId')
  const amountMinor = assertPositiveBigInt(movement.amountMinor, 'amountMinor')
  const atIso = assertIsoTimestamp(movement.atIso, 'atIso')

  const existing = shift.movementsById.get(movementId)
  if (existing) {
    if (existing.type === movement.type && existing.amountMinor === amountMinor) {
      return { state: shift, duplicateSkipped: true }
    }
    throw new PosHardwareError(
      'MOVEMENT_TAMPERING_CONFLICT',
      `Movement ${movementId} already exists with different type/amount`,
    )
  }

  const normalized: ShiftCashMovement = {
    movementId,
    type: movement.type,
    amountMinor,
    reference: movement.reference?.trim() || undefined,
    note: movement.note?.trim() || undefined,
    atIso,
  }
  const nextById = new Map(shift.movementsById)
  nextById.set(movementId, normalized)

  return {
    state: {
      ...shift,
      movements: [...shift.movements, normalized],
      movementsById: nextById,
    },
    duplicateSkipped: false,
  }
}

export interface ManagerVarianceApproval {
  readonly managerId: string
  readonly reason: string
}

export interface ClosePosShiftInput {
  readonly countedDenominations: readonly CashDenominationCount[]
  readonly closedAtIso: string
  readonly varianceToleranceMinor?: bigint
  readonly managerApproval?: ManagerVarianceApproval
}

export type ShiftVarianceStatus = 'BALANCED' | 'OVER' | 'SHORT'

export interface PosShiftCloseReport {
  readonly shiftId: string
  readonly tillId: string
  readonly cashierId: string
  readonly currency: ReceiptCurrency
  readonly openedAtIso: string
  readonly closedAtIso: string
  readonly openingFloatMinor: bigint
  readonly cashSalesMinor: bigint
  readonly cashTopupsMinor: bigint
  readonly cashRefundsMinor: bigint
  readonly cashPayoutsMinor: bigint
  readonly expectedCashDrawerMinor: bigint
  readonly countedCashMinor: bigint
  readonly countedBreakdown: CountedCashBreakdown
  readonly varianceMinor: bigint
  readonly absVarianceMinor: bigint
  readonly varianceToleranceMinor: bigint
  readonly varianceStatus: ShiftVarianceStatus
  readonly managerApprovalRequired: boolean
  readonly managerApproval: ManagerVarianceApproval | null
  readonly nonCashSalesMinor: bigint
  readonly nonCashRefundsMinor: bigint
  readonly totalNetSalesMinor: bigint
  readonly closedShift: PosShiftState
}

/**
 * Close a POS shift and compute exact BigInt drawer reconciliation:
 * `expectedCashDrawer = openingFloat + cashSales + cashTopups - cashRefunds - cashPayouts`
 * `variance = countedCash - expectedCashDrawer`
 * Fails closed with `VARIANCE_MANAGER_REASON_REQUIRED` whenever `|variance| > tolerance` without manager approval.
 */
export function closePosShift(
  shift: PosShiftState,
  input: ClosePosShiftInput,
): PosShiftCloseReport {
  if (shift.status !== 'OPEN') {
    throw new PosHardwareError('SHIFT_ALREADY_CLOSED', `Shift ${shift.shiftId} is already closed`)
  }
  const closedAtIso = assertIsoTimestamp(input.closedAtIso, 'closedAtIso')
  const tolerance = assertNonNegativeBigInt(input.varianceToleranceMinor ?? 0n, 'varianceToleranceMinor')
  const countedBreakdown = countCashDenominations(input.countedDenominations)

  let cashSalesMinor = 0n
  let cashTopupsMinor = 0n
  let cashRefundsMinor = 0n
  let cashPayoutsMinor = 0n
  let nonCashSalesMinor = 0n
  let nonCashRefundsMinor = 0n

  for (const m of shift.movements) {
    switch (m.type) {
      case 'cash_sale':
        cashSalesMinor += m.amountMinor
        break
      case 'cash_topup':
        cashTopupsMinor += m.amountMinor
        break
      case 'cash_refund':
        cashRefundsMinor += m.amountMinor
        break
      case 'cash_payout':
        cashPayoutsMinor += m.amountMinor
        break
      case 'non_cash_sale':
        nonCashSalesMinor += m.amountMinor
        break
      case 'non_cash_refund':
        nonCashRefundsMinor += m.amountMinor
        break
    }
  }

  const expectedCashDrawerMinor =
    shift.openingFloatMinor + cashSalesMinor + cashTopupsMinor - cashRefundsMinor - cashPayoutsMinor
  const countedCashMinor = countedBreakdown.totalMinor
  const varianceMinor = countedCashMinor - expectedCashDrawerMinor
  const absVarianceMinor = absBigInt(varianceMinor)

  const varianceStatus: ShiftVarianceStatus =
    varianceMinor === 0n ? 'BALANCED' : varianceMinor > 0n ? 'OVER' : 'SHORT'

  const managerApprovalRequired = absVarianceMinor > tolerance
  let managerApproval: ManagerVarianceApproval | null = null

  if (input.managerApproval) {
    const managerId = assertIdentifier(input.managerApproval.managerId, 'managerApproval.managerId')
    const reason = assertIdentifier(input.managerApproval.reason, 'managerApproval.reason', 500)
    if (reason.length < 5) {
      throw new PosHardwareError(
        'VARIANCE_MANAGER_REASON_REQUIRED',
        'Manager variance reason must be at least 5 characters',
      )
    }
    managerApproval = { managerId, reason }
  }

  if (managerApprovalRequired && !managerApproval) {
    throw new PosHardwareError(
      'VARIANCE_MANAGER_REASON_REQUIRED',
      `Cash drawer variance (${varianceMinor}) exceeds tolerance (${tolerance}); managerId and reason are required`,
    )
  }

  const totalNetSalesMinor = cashSalesMinor - cashRefundsMinor + nonCashSalesMinor - nonCashRefundsMinor
  const closedShift: PosShiftState = { ...shift, status: 'CLOSED' }

  return {
    shiftId: shift.shiftId,
    tillId: shift.tillId,
    cashierId: shift.cashierId,
    currency: shift.currency,
    openedAtIso: shift.openedAtIso,
    closedAtIso,
    openingFloatMinor: shift.openingFloatMinor,
    cashSalesMinor,
    cashTopupsMinor,
    cashRefundsMinor,
    cashPayoutsMinor,
    expectedCashDrawerMinor,
    countedCashMinor,
    countedBreakdown,
    varianceMinor,
    absVarianceMinor,
    varianceToleranceMinor: tolerance,
    varianceStatus,
    managerApprovalRequired,
    managerApproval,
    nonCashSalesMinor,
    nonCashRefundsMinor,
    totalNetSalesMinor,
    closedShift,
  }
}

// --- Part B: Marketplace & Carrier COD Payout Reconciliation ---

export interface MarketplaceOrderExpected {
  readonly orderId: string
  readonly orderRef: string
  readonly channel: MarketplaceChannel
  readonly status: ReconOrderStatus
  readonly grossMinor: bigint
  readonly expectedFeeMinor: bigint
  readonly expectedNetPayoutMinor: bigint
  readonly currency: ReceiptCurrency
}

export interface MarketplaceSettlementRow {
  readonly settlementId: string
  readonly batchId: string
  readonly channel: MarketplaceChannel
  readonly orderRef: string
  readonly settledGrossMinor: bigint
  readonly deductedFeeMinor: bigint
  readonly netPayoutMinor: bigint
  readonly currency: ReceiptCurrency
  readonly settledAtIso: string
  readonly isReturnAdjustment?: boolean
}

export type PayoutDiscrepancyKind =
  | 'FEE_OVERCHARGE_OR_UNDERPAID'
  | 'PAYOUT_VARIANCE'
  | 'MISSING_PAYOUT'
  | 'DUPLICATE_SETTLEMENT_REF'
  | 'UNRESOLVED_RETURN'
  | 'ORPHAN_SETTLEMENT'
  | 'PAYOUT_ON_CANCELLED_ORDER'
  | 'CURRENCY_MISMATCH'

export interface PayoutDiscrepancy {
  readonly kind: PayoutDiscrepancyKind
  readonly channel: MarketplaceChannel
  readonly orderRef: string
  readonly orderId?: string
  readonly settlementId?: string
  readonly batchId?: string
  readonly expectedNetMinor: bigint
  readonly settledNetMinor: bigint
  readonly feeVarianceMinor: bigint
  readonly payoutVarianceMinor: bigint
  readonly message: string
}

export interface MatchedPayoutRecord {
  readonly orderId: string
  readonly orderRef: string
  readonly channel: MarketplaceChannel
  readonly settlementId: string
  readonly batchId: string
  readonly expectedNetMinor: bigint
  readonly settledNetMinor: bigint
  readonly expectedFeeMinor: bigint
  readonly deductedFeeMinor: bigint
}

export interface MarketplaceReconcileInput {
  readonly orders: readonly MarketplaceOrderExpected[]
  readonly settlements: readonly MarketplaceSettlementRow[]
  readonly reconciledAtIso: string
  readonly feeToleranceMinor?: bigint
}

export interface MarketplaceReconcileSummary {
  readonly totalOrders: number
  readonly totalSettlementRows: number
  readonly matchedCount: number
  readonly discrepancyCount: number
  readonly missingPayoutCount: number
  readonly feeOverchargeOrUnderpaidCount: number
  readonly duplicateSettlementCount: number
  readonly unresolvedReturnCount: number
  readonly orphanSettlementCount: number
  readonly cancelledOrderPayoutCount: number
  readonly totalExpectedNetMinor: bigint
  readonly matchedExpectedNetMinor: bigint
  readonly discrepancyExpectedNetMinor: bigint
  readonly missingPayoutMinor: bigint
  readonly totalSettledNetMinor: bigint
  readonly matchedSettledNetMinor: bigint
  readonly discrepancySettledNetMinor: bigint
  readonly duplicateSettledNetMinor: bigint
  readonly orphanSettledNetMinor: bigint
  readonly cancelledOrderPayoutMinor: bigint
  readonly returnRelatedSettledNetMinor: bigint
  readonly netVarianceMinor: bigint
  readonly conservationVerified: boolean
}

export interface MarketplaceReconcileReport {
  readonly reconciledAtIso: string
  readonly matched: readonly MatchedPayoutRecord[]
  readonly discrepancies: readonly PayoutDiscrepancy[]
  readonly summary: MarketplaceReconcileSummary
}

/**
 * Reconcile POS/storefront/marketplace orders against carrier COD / Shopee / TikTok Shop / bank
 * settlement batches with exact BigInt conservation proofs and full anomaly flagging.
 */
export function reconcileMarketplacePayouts(
  input: MarketplaceReconcileInput,
): MarketplaceReconcileReport {
  const reconciledAtIso = assertIsoTimestamp(input.reconciledAtIso, 'reconciledAtIso')
  const feeTolerance = assertNonNegativeBigInt(input.feeToleranceMinor ?? 0n, 'feeToleranceMinor')

  const ordersByRef = new Map<string, MarketplaceOrderExpected>()
  for (let i = 0; i < input.orders.length; i += 1) {
    const order = input.orders[i]!
    const orderId = assertIdentifier(order.orderId, `orders[${i}].orderId`)
    const orderRef = assertIdentifier(order.orderRef, `orders[${i}].orderRef`)
    assertCurrency(order.currency, `orders[${i}].currency`)
    assertNonNegativeBigInt(order.grossMinor, `orders[${i}].grossMinor`)
    assertNonNegativeBigInt(order.expectedFeeMinor, `orders[${i}].expectedFeeMinor`)

    if (order.status === 'completed') {
      if (order.grossMinor - order.expectedFeeMinor !== order.expectedNetPayoutMinor) {
        throw new PosHardwareError(
          'INVALID_ORDER_MATH',
          `Order ${orderRef}: gross (${order.grossMinor}) - expectedFee (${order.expectedFeeMinor}) !== expectedNet (${order.expectedNetPayoutMinor})`,
        )
      }
    }
    if (ordersByRef.has(orderRef)) {
      throw new PosHardwareError('DUPLICATE_ORDER_REF', `Duplicate orderRef ${orderRef} in expected orders`)
    }
    ordersByRef.set(orderRef, { ...order, orderId, orderRef })
  }

  const matched: MatchedPayoutRecord[] = []
  const discrepancies: PayoutDiscrepancy[] = []

  const seenSettlementIds = new Set<string>()
  const primarySettledOrderRefs = new Set<string>()
  const rowsByOrderRef = new Map<string, MarketplaceSettlementRow[]>()

  let totalSettledNetMinor = 0n
  let duplicateSettledNetMinor = 0n
  let orphanSettledNetMinor = 0n
  let cancelledOrderPayoutMinor = 0n
  let returnRelatedSettledNetMinor = 0n
  let matchedSettledNetMinor = 0n
  let discrepancySettledNetMinor = 0n

  // Pass 1: Validate every settlement row, detect duplicate settlementIds and orphan/cancelled rows
  for (let i = 0; i < input.settlements.length; i += 1) {
    const row = input.settlements[i]!
    const settlementId = assertIdentifier(row.settlementId, `settlements[${i}].settlementId`)
    const batchId = assertIdentifier(row.batchId, `settlements[${i}].batchId`)
    const orderRef = assertIdentifier(row.orderRef, `settlements[${i}].orderRef`)
    assertCurrency(row.currency, `settlements[${i}].currency`)
    assertIsoTimestamp(row.settledAtIso, `settlements[${i}].settledAtIso`)

    if (row.settledGrossMinor - row.deductedFeeMinor !== row.netPayoutMinor) {
      throw new PosHardwareError(
        'INVALID_SETTLEMENT_MATH',
        `Settlement ${settlementId}: settledGross (${row.settledGrossMinor}) - deductedFee (${row.deductedFeeMinor}) !== netPayout (${row.netPayoutMinor})`,
      )
    }

    totalSettledNetMinor += row.netPayoutMinor

    // Duplicate settlementId across or within batches
    if (seenSettlementIds.has(settlementId)) {
      duplicateSettledNetMinor += row.netPayoutMinor
      discrepancies.push({
        kind: 'DUPLICATE_SETTLEMENT_REF',
        channel: row.channel,
        orderRef,
        orderId: ordersByRef.get(orderRef)?.orderId,
        settlementId,
        batchId,
        expectedNetMinor: 0n,
        settledNetMinor: row.netPayoutMinor,
        feeVarianceMinor: 0n,
        payoutVarianceMinor: row.netPayoutMinor,
        message: `Duplicate settlement reference ${settlementId} in batch ${batchId}`,
      })
      continue
    }
    seenSettlementIds.add(settlementId)

    const order = ordersByRef.get(orderRef)
    if (!order) {
      orphanSettledNetMinor += row.netPayoutMinor
      discrepancies.push({
        kind: 'ORPHAN_SETTLEMENT',
        channel: row.channel,
        orderRef,
        settlementId,
        batchId,
        expectedNetMinor: 0n,
        settledNetMinor: row.netPayoutMinor,
        feeVarianceMinor: 0n,
        payoutVarianceMinor: row.netPayoutMinor,
        message: `Settlement ${settlementId} references unknown order ${orderRef}`,
      })
      continue
    }

    if (order.status === 'cancelled') {
      cancelledOrderPayoutMinor += row.netPayoutMinor
      discrepancies.push({
        kind: 'PAYOUT_ON_CANCELLED_ORDER',
        channel: row.channel,
        orderRef,
        orderId: order.orderId,
        settlementId,
        batchId,
        expectedNetMinor: 0n,
        settledNetMinor: row.netPayoutMinor,
        feeVarianceMinor: 0n,
        payoutVarianceMinor: row.netPayoutMinor,
        message: `Settlement ${settlementId} paid ${row.netPayoutMinor} on cancelled order ${orderRef}`,
      })
      continue
    }

    if (order.status === 'return_pending' || order.status === 'returned') {
      const list = rowsByOrderRef.get(orderRef) ?? []
      list.push({ ...row, settlementId, batchId, orderRef })
      rowsByOrderRef.set(orderRef, list)
      continue
    }

    // Completed order: check duplicate non-adjustment settlement on the same orderRef
    if (!row.isReturnAdjustment && primarySettledOrderRefs.has(orderRef)) {
      duplicateSettledNetMinor += row.netPayoutMinor
      discrepancies.push({
        kind: 'DUPLICATE_SETTLEMENT_REF',
        channel: row.channel,
        orderRef,
        orderId: order.orderId,
        settlementId,
        batchId,
        expectedNetMinor: 0n,
        settledNetMinor: row.netPayoutMinor,
        feeVarianceMinor: 0n,
        payoutVarianceMinor: row.netPayoutMinor,
        message: `Order ${orderRef} already settled; duplicate payout ${settlementId} in batch ${batchId}`,
      })
      continue
    }
    if (!row.isReturnAdjustment) {
      primarySettledOrderRefs.add(orderRef)
    }

    const list = rowsByOrderRef.get(orderRef) ?? []
    list.push({ ...row, settlementId, batchId, orderRef })
    rowsByOrderRef.set(orderRef, list)
  }

  // Pass 2: Evaluate every expected order against its collected settlement rows
  let totalExpectedNetMinor = 0n
  let matchedExpectedNetMinor = 0n
  let discrepancyExpectedNetMinor = 0n
  let missingPayoutMinor = 0n

  for (const order of ordersByRef.values()) {
    const rows = rowsByOrderRef.get(order.orderRef) ?? []

    if (order.status === 'cancelled') {
      continue
    }

    if (order.status === 'return_pending') {
      const settledSum = rows.reduce((acc, r) => acc + r.netPayoutMinor, 0n)
      returnRelatedSettledNetMinor += settledSum
      discrepancies.push({
        kind: 'UNRESOLVED_RETURN',
        channel: order.channel,
        orderRef: order.orderRef,
        orderId: order.orderId,
        settlementId: rows[0]?.settlementId,
        batchId: rows[0]?.batchId,
        expectedNetMinor: 0n,
        settledNetMinor: settledSum,
        feeVarianceMinor: 0n,
        payoutVarianceMinor: settledSum,
        message: `Order ${order.orderRef} has an unresolved return (return_pending) with settled net ${settledSum}`,
      })
      continue
    }

    if (order.status === 'returned') {
      const settledSum = rows.reduce((acc, r) => acc + r.netPayoutMinor, 0n)
      returnRelatedSettledNetMinor += settledSum
      // A cleanly resolved return nets to 0 (no payout or payout + exact clawback adjustment).
      if (settledSum !== 0n) {
        discrepancies.push({
          kind: 'UNRESOLVED_RETURN',
          channel: order.channel,
          orderRef: order.orderRef,
          orderId: order.orderId,
          settlementId: rows[0]?.settlementId,
          batchId: rows[0]?.batchId,
          expectedNetMinor: 0n,
          settledNetMinor: settledSum,
          feeVarianceMinor: 0n,
          payoutVarianceMinor: settledSum,
          message: `Returned order ${order.orderRef} has non-zero residual settlement net (${settledSum}); missing clawback or refund offset`,
        })
      }
      continue
    }

    // Completed order
    totalExpectedNetMinor += order.expectedNetPayoutMinor

    if (rows.length === 0) {
      if (order.expectedNetPayoutMinor > 0n) {
        missingPayoutMinor += order.expectedNetPayoutMinor
        discrepancies.push({
          kind: 'MISSING_PAYOUT',
          channel: order.channel,
          orderRef: order.orderRef,
          orderId: order.orderId,
          expectedNetMinor: order.expectedNetPayoutMinor,
          settledNetMinor: 0n,
          feeVarianceMinor: 0n,
          payoutVarianceMinor: -order.expectedNetPayoutMinor,
          message: `Completed order ${order.orderRef} is missing settlement payout of ${order.expectedNetPayoutMinor}`,
        })
      }
      continue
    }

    const currencyMismatchRow = rows.find((r) => r.currency !== order.currency)
    const settledNetSum = rows.reduce((acc, r) => acc + r.netPayoutMinor, 0n)
    const deductedFeeSum = rows.reduce((acc, r) => acc + r.deductedFeeMinor, 0n)
    const primary = rows[0]!

    if (currencyMismatchRow) {
      discrepancyExpectedNetMinor += order.expectedNetPayoutMinor
      discrepancySettledNetMinor += settledNetSum
      discrepancies.push({
        kind: 'CURRENCY_MISMATCH',
        channel: order.channel,
        orderRef: order.orderRef,
        orderId: order.orderId,
        settlementId: currencyMismatchRow.settlementId,
        batchId: currencyMismatchRow.batchId,
        expectedNetMinor: order.expectedNetPayoutMinor,
        settledNetMinor: settledNetSum,
        feeVarianceMinor: deductedFeeSum - order.expectedFeeMinor,
        payoutVarianceMinor: settledNetSum - order.expectedNetPayoutMinor,
        message: `Currency mismatch on ${order.orderRef}: order is ${order.currency}, settlement is ${currencyMismatchRow.currency}`,
      })
      continue
    }

    const feeVarianceMinor = deductedFeeSum - order.expectedFeeMinor
    const payoutVarianceMinor = settledNetSum - order.expectedNetPayoutMinor

    if (payoutVarianceMinor === 0n && feeVarianceMinor <= feeTolerance) {
      matchedExpectedNetMinor += order.expectedNetPayoutMinor
      matchedSettledNetMinor += settledNetSum
      matched.push({
        orderId: order.orderId,
        orderRef: order.orderRef,
        channel: order.channel,
        settlementId: primary.settlementId,
        batchId: primary.batchId,
        expectedNetMinor: order.expectedNetPayoutMinor,
        settledNetMinor: settledNetSum,
        expectedFeeMinor: order.expectedFeeMinor,
        deductedFeeMinor: deductedFeeSum,
      })
      continue
    }

    discrepancyExpectedNetMinor += order.expectedNetPayoutMinor
    discrepancySettledNetMinor += settledNetSum

    const isFeeOverchargeOrUnderpaid = payoutVarianceMinor < 0n || feeVarianceMinor > feeTolerance
    discrepancies.push({
      kind: isFeeOverchargeOrUnderpaid ? 'FEE_OVERCHARGE_OR_UNDERPAID' : 'PAYOUT_VARIANCE',
      channel: order.channel,
      orderRef: order.orderRef,
      orderId: order.orderId,
      settlementId: primary.settlementId,
      batchId: primary.batchId,
      expectedNetMinor: order.expectedNetPayoutMinor,
      settledNetMinor: settledNetSum,
      feeVarianceMinor,
      payoutVarianceMinor,
      message: isFeeOverchargeOrUnderpaid
        ? `Order ${order.orderRef} underpaid/overcharged fee: expected net ${order.expectedNetPayoutMinor}, settled ${settledNetSum} (fee delta ${feeVarianceMinor})`
        : `Order ${order.orderRef} payout variance: expected ${order.expectedNetPayoutMinor}, settled ${settledNetSum}`,
    })
  }

  // Exact BigInt conservation proofs
  const expectedSumConserved =
    totalExpectedNetMinor === matchedExpectedNetMinor + discrepancyExpectedNetMinor + missingPayoutMinor
  const settledSumConserved =
    totalSettledNetMinor ===
    matchedSettledNetMinor +
      discrepancySettledNetMinor +
      duplicateSettledNetMinor +
      orphanSettledNetMinor +
      cancelledOrderPayoutMinor +
      returnRelatedSettledNetMinor

  const countKind = (kind: PayoutDiscrepancyKind) =>
    discrepancies.filter((d) => d.kind === kind).length

  return {
    reconciledAtIso,
    matched,
    discrepancies,
    summary: {
      totalOrders: input.orders.length,
      totalSettlementRows: input.settlements.length,
      matchedCount: matched.length,
      discrepancyCount: discrepancies.length,
      missingPayoutCount: countKind('MISSING_PAYOUT'),
      feeOverchargeOrUnderpaidCount: countKind('FEE_OVERCHARGE_OR_UNDERPAID'),
      duplicateSettlementCount: countKind('DUPLICATE_SETTLEMENT_REF'),
      unresolvedReturnCount: countKind('UNRESOLVED_RETURN'),
      orphanSettlementCount: countKind('ORPHAN_SETTLEMENT'),
      cancelledOrderPayoutCount: countKind('PAYOUT_ON_CANCELLED_ORDER'),
      totalExpectedNetMinor,
      matchedExpectedNetMinor,
      discrepancyExpectedNetMinor,
      missingPayoutMinor,
      totalSettledNetMinor,
      matchedSettledNetMinor,
      discrepancySettledNetMinor,
      duplicateSettledNetMinor,
      orphanSettledNetMinor,
      cancelledOrderPayoutMinor,
      returnRelatedSettledNetMinor,
      netVarianceMinor: totalSettledNetMinor - totalExpectedNetMinor,
      conservationVerified: expectedSumConserved && settledSumConserved,
    },
  }
}
