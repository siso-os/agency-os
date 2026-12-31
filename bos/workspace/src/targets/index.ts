// Public domain entry for monthly content targets counting verified real published posts only.
export {
  ALL_EXCLUSION_REASONS,
  DEFAULT_TIME_ZONE,
  MAX_MONTHLY_TARGET_COUNT,
  TargetError,
  type ClientMonthSummary,
  type ContentPostCandidate,
  type CountedPublishedPost,
  type DefineMonthlyTargetInput,
  type ExcludedPostRecord,
  type MonthlyContentTarget,
  type MonthWindow,
  type PostExclusionReason,
  type PostStatus,
  type TargetErrorCode,
  type TargetPacing,
  type TargetPacingStatus,
  type TargetProgressReport,
  type TargetsState,
  type TargetWindowPhase,
  type UpdateMonthlyTargetInput,
} from './model.ts'
export {
  assertClockMs,
  assertTimeZone,
  daysInCalendarMonth,
  monthIn,
  parseMonthKey,
  resolveMonthStartMs,
  resolveMonthWindow,
} from './calendar.ts'
export {
  defineMonthlyTarget,
  emptyTargetsState,
  evaluateClientMonth,
  evaluateMonthlyTarget,
  evaluateTargetProgress,
  getMonthlyTarget,
  listTargets,
  updateMonthlyTarget,
} from './rules.ts'
export { progressOf, wrongPost } from './kept.ts'
export type { ClientPost, PostTarget } from './kinds.ts'
