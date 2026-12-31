// Pure domain types and error definitions for automated daily side-by-side shadow sync
// scheduling, VND-exact integer parity diffing, and fail-closed cutover readiness checks.

export type ShadowSyncErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_CLOCK'
  | 'INVALID_TIMEZONE'
  | 'INVALID_LOCAL_DAY'
  | 'INVALID_CUTOFF'
  | 'INVALID_RETRY_POLICY'
  | 'INVALID_MONEY'
  | 'INVALID_QUANTITY'
  | 'DUPLICATE_ORDER_ID'
  | 'DUPLICATE_SKU'
  | 'DUPLICATE_LOCAL_DAY'
  | 'SNAPSHOT_MISMATCH'
  | 'RUN_NOT_FOUND'
  | 'INVALID_TRANSITION'
  | 'RETRY_TOO_EARLY'
  | 'MAX_ATTEMPTS_EXCEEDED'

export class ShadowSyncError extends Error {
  readonly code: ShadowSyncErrorCode

  constructor(code: ShadowSyncErrorCode, message: string) {
    super(message)
    this.name = 'ShadowSyncError'
    this.code = code
  }
}

export type ShadowRunStatus = 'scheduled' | 'running' | 'matched' | 'drifted' | 'failed'

export type SnapshotSource = 'legacy' | 'agency_os'

export interface DailyMoneyTotals {
  readonly orderCount: number
  readonly grossSalesVnd: bigint
  readonly discountsVnd: bigint
  readonly returnsVnd: bigint
  readonly netRevenueVnd: bigint
  readonly cashCollectedVnd: bigint
  readonly bankCollectedVnd: bigint
  readonly codCollectedVnd: bigint
}

export interface SnapshotOrderEntry {
  readonly orderId: string
  readonly grossSalesVnd: bigint
  readonly discountVnd: bigint
  readonly returnsVnd: bigint
  readonly netRevenueVnd: bigint
  readonly cashCollectedVnd: bigint
  readonly bankCollectedVnd: bigint
  readonly codCollectedVnd: bigint
}

export interface SnapshotStockEntry {
  readonly sku: string
  readonly onHandQty: bigint
}

export interface DailyLedgerSnapshot {
  readonly source: SnapshotSource
  readonly businessId: string
  /** Canonical local calendar day `YYYY-MM-DD`. */
  readonly localDay: string
  readonly totals: DailyMoneyTotals
  readonly orders: readonly SnapshotOrderEntry[]
  readonly stockBySku: readonly SnapshotStockEntry[]
}

export type ParityDiscrepancy =
  | {
      readonly kind: 'missing_in_new'
      readonly orderId: string
      readonly legacyNetVnd: bigint
    }
  | {
      readonly kind: 'extra_in_new'
      readonly orderId: string
      readonly newNetVnd: bigint
    }
  | {
      readonly kind: 'amount_mismatch'
      readonly scope: 'ledger_total' | 'order'
      readonly field:
        | 'orderCount'
        | 'grossSalesVnd'
        | 'discountsVnd'
        | 'returnsVnd'
        | 'netRevenueVnd'
        | 'cashCollectedVnd'
        | 'bankCollectedVnd'
        | 'codCollectedVnd'
      readonly orderId?: string
      readonly legacyValue: bigint
      readonly newValue: bigint
      /** Exact signed integer difference (`newValue - legacyValue`). */
      readonly delta: bigint
    }
  | {
      readonly kind: 'stock_mismatch'
      readonly sku: string
      readonly legacyQty: bigint
      readonly newQty: bigint
      /** Exact signed integer difference (`newQty - legacyQty`). */
      readonly deltaQty: bigint
    }

export interface DailyParityReport {
  readonly businessId: string
  readonly localDay: string
  readonly matched: boolean
  readonly totalAbsVndDrift: bigint
  readonly missingOrderCount: number
  readonly extraOrderCount: number
  readonly amountMismatchCount: number
  readonly stockMismatchCount: number
  readonly discrepancies: readonly ParityDiscrepancy[]
}

export interface ShadowRetryPolicy {
  readonly maxAttempts: number
  readonly baseBackoffMs: number
  readonly maxBackoffMs: number
}

export interface DailyShadowScheduleConfig {
  readonly businessId: string
  /** Valid IANA timezone (e.g. `Asia/Ho_Chi_Minh`, `UTC`). */
  readonly timeZone: string
  /** Daily local cutoff hour (`0..23`). */
  readonly cutoffHour: number
  /** Daily local cutoff minute (`0..59`). */
  readonly cutoffMinute: number
  /**
   * Which day becomes eligible once local time reaches cutoff:
   * - `0` (default): reconcile today's local day after cutoff; before cutoff reconcile yesterday.
   * - `-1`: reconcile yesterday's local day after cutoff; before cutoff reconcile two days ago.
   */
  readonly targetDayOffset?: 0 | -1
  readonly retryPolicy?: ShadowRetryPolicy
}

export interface ShadowRunAuditEntry {
  readonly atMs: number
  readonly from: ShadowRunStatus | null
  readonly to: ShadowRunStatus
  readonly note: string
}

export interface ShadowSyncRun {
  readonly runKey: string
  readonly businessId: string
  readonly localDay: string
  readonly status: ShadowRunStatus
  readonly attempts: number
  readonly maxAttempts: number
  readonly baseBackoffMs: number
  readonly maxBackoffMs: number
  readonly scheduledAtMs: number
  readonly startedAtMs: number | null
  readonly completedAtMs: number | null
  readonly nextRetryAtMs: number | null
  readonly lastError: string | null
  readonly parityReport: DailyParityReport | null
  readonly history: readonly ShadowRunAuditEntry[]
}

export interface ShadowSyncState {
  readonly runs: Readonly<Record<string, ShadowSyncRun>>
}

export interface CutoverReadinessInput {
  readonly businessId: string
  /** Number of consecutive contiguous clean calendar days required (`>= 1`). */
  readonly requiredConsecutiveDays: number
  readonly runs: readonly ShadowSyncRun[]
  /** Optional anchor `YYYY-MM-DD` day; defaults to the latest run's `localDay`. */
  readonly asOfLocalDay?: string
}

export interface CutoverReadinessVerdict {
  readonly businessId: string
  readonly cutoverSafe: boolean
  readonly requiredConsecutiveDays: number
  readonly consecutiveCleanDays: number
  readonly latestLocalDay: string | null
  readonly windowDays: readonly string[]
  readonly blockingReasons: readonly string[]
}
