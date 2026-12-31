// Keeping a business running: health, offline, alerts and who fixes them, ledgers, hours and pay, checks, spend caps.
export { HealthPage, type HealthPageProps } from './health-page.tsx'
export { OfflineBanner, type OfflineBannerProps, type OfflineConnectionState } from './offline-banner.tsx'
export { AlertCard, type AlertCardProps } from './alert-card.tsx'
export { Timesheet, type TimesheetProps } from './timesheet.tsx'
export { Ledger, type LedgerProps } from './ledger.tsx'
export { ChecksPanel, type ChecksPanelProps } from './checks-panel.tsx'
export { SpendMeter, type SpendMeterProps } from './spend-meter.tsx'
export {
  checkAudioLevelDb,
  isCheckGreen,
  runIsolatedChecks,
  sortHealthParts,
  summarizeHealth,
  validateAlertSink,
  type AlertSinkConfig,
  type AlertSinkValidation,
  type AudioLevelStatus,
  type HealthPart,
  type HealthState,
  type HealthSummary,
  type IsolatedRunResult,
  type NamedCheck,
} from './health-core.ts'
export {
  GENESIS_HASH,
  appendAudit,
  checkEntryBalance,
  ledgerTotals,
  postLedgerEntry,
  refuseLedgerMutation,
  reverseLedgerEntry,
  reversedIdsOf,
  verifyAudit,
  type AuditEventInput,
  type AuditRecord,
  type AuditVerification,
  type LedgerDraft,
  type LedgerEntry,
  type LedgerLine,
  type LedgerSide,
  type LedgerWriteResult,
} from './ledger-core.ts'
export {
  MAX_DAY_HOURS,
  PAY_PERIOD_TRANSITIONS,
  approvePayPeriod,
  checkTimesheetDays,
  computePeriodPay,
  effectivePayTotal,
  rejectPayPeriod,
  roundHalfUp,
  submitPayPeriod,
  validateDayHours,
  type HoursCheck,
  type PayPeriod,
  type PayPeriodCommand,
  type PayPeriodResult,
  type PayPeriodState,
  type PaySnapshot,
  type TimesheetDay,
} from './timesheet-core.ts'
export {
  evaluateChecks,
  formatFinding,
  type CheckFinding,
  type CheckRule,
  type CheckSeverity,
  type CheckTest,
  type CheckVars,
  type ChecksResult,
} from './checks-core.ts'
export {
  checkSpendCap,
  nextReconnectDelayMs,
  shouldPageHuman,
  shouldStartReconnect,
  sortAlerts,
  type AlertOwner,
  type BackoffOptions,
  type ControlAlert,
  type SpendCapCheckInput,
  type SpendCapDecision,
} from './control-core.ts'
