// origin: siso build (x50-bank). The analytics components.
export { KpiSpark, KpiWords, downsample, softPath, sparkPath, type KpiSparkProps } from './kpi-spark.tsx'
export { KpiRow, type KpiRowProps } from './kpi-row.tsx'
export { PeriodCompare, type CompareRow, type PeriodCompareProps } from './period-compare.tsx'
export { FunnelSteps, biggestDrop, type FunnelStep, type FunnelStepsProps } from './funnel-steps.tsx'
export {
  PnlStatement,
  waterfall,
  sumBigIntLedger,
  runningBalanceStrings,
  reconcileTotals,
  payoutBalance,
  reconcileEntries,
  type PnlLine,
  type PnlStatementProps,
  type ReconEntry,
} from './pnl-statement.tsx'
export { TargetProgress, type TargetProgressProps } from './target-progress.tsx'
export { HourHeatmap, heatLevel, type HourHeatmapProps } from './hour-heatmap.tsx'
export {
  changeTone,
  relChange,
  shortValue,
  fullValue,
  previousPeriod,
  isServiceAccount,
  pickClickAttribution,
  type GoodWhen,
  type DateRange,
  type PeriodKind,
  type AccountLike,
  type AttributionSource,
} from './format.ts'
