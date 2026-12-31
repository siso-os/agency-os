// Public domain entry for automated daily side-by-side shadow sync scheduling,
// VND-exact integer parity diffing, and fail-closed cutover readiness gating.

export {
  ShadowSyncError,
  type CutoverReadinessInput,
  type CutoverReadinessVerdict,
  type DailyLedgerSnapshot,
  type DailyMoneyTotals,
  type DailyParityReport,
  type DailyShadowScheduleConfig,
  type ParityDiscrepancy,
  type ShadowRetryPolicy,
  type ShadowRunAuditEntry,
  type ShadowRunStatus,
  type ShadowSyncErrorCode,
  type ShadowSyncRun,
  type ShadowSyncState,
  type SnapshotOrderEntry,
  type SnapshotSource,
  type SnapshotStockEntry,
} from './model.ts'

export {
  DEFAULT_SHADOW_RETRY_POLICY,
  assertClockMs,
  assertNonEmptyString,
  assertValidLocalDay,
  completeShadowSyncRun,
  computeRetryBackoffMs,
  computeShadowRunKey,
  emptyShadowSyncState,
  failShadowSyncRun,
  nextLocalDay,
  planDailyShadowSync,
  previousLocalDay,
  resolveLocalDateTime,
  resolveTargetShadowDay,
  retryShadowSyncRun,
  scheduleShadowSyncRun,
  shiftLocalDay,
  startShadowSyncRun,
  validateRetryPolicy,
} from './schedule.ts'

export {
  buildDailyLedgerSnapshot,
  compareDailySnapshots,
  evaluateCutoverReadiness,
} from './parity.ts'

export { dayOfBooks, type DayRules } from './day.ts'
export { readLedger, writeLedger } from './file.ts'
