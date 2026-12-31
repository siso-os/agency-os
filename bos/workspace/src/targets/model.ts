// Pure domain types, constants, and error definitions for monthly content targets.

export type TargetErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_CLOCK'
  | 'INVALID_MONTH'
  | 'INVALID_TIMEZONE'
  | 'INVALID_TARGET_COUNT'
  | 'INVALID_FILTER'
  | 'DUPLICATE_TARGET_ID'
  | 'DUPLICATE_TARGET_SCOPE'
  | 'TARGET_NOT_FOUND'

export class TargetError extends Error {
  readonly code: TargetErrorCode

  constructor(code: TargetErrorCode, message: string) {
    super(message)
    this.name = 'TargetError'
    this.code = code
  }
}

export const MAX_MONTHLY_TARGET_COUNT = 1_000_000
export const DEFAULT_TIME_ZONE = 'UTC'

export type PostStatus =
  | 'published'
  | 'draft'
  | 'scheduled'
  | 'queued'
  | 'pending'
  | 'in_review'
  | 'deleted'
  | 'retracted'
  | 'archived'
  | 'failed'

export type PostExclusionReason =
  | 'CLIENT_MISMATCH'
  | 'CHANNEL_MISMATCH'
  | 'NOT_PUBLISHED_DRAFT'
  | 'NOT_PUBLISHED_SCHEDULED'
  | 'NOT_PUBLISHED_PENDING'
  | 'POST_DELETED_OR_RETRACTED'
  | 'INVALID_POST_STATUS'
  | 'POST_NOT_VERIFIED'
  | 'MISSING_EXTERNAL_POST_ID'
  | 'INVALID_EXTERNAL_URL'
  | 'INVALID_PLATFORM'
  | 'INVALID_CONTENT_KIND'
  | 'PLATFORM_NOT_ALLOWED'
  | 'CONTENT_KIND_NOT_ALLOWED'
  | 'INVALID_PUBLISHED_AT'
  | 'OUT_OF_WINDOW_BEFORE'
  | 'OUT_OF_WINDOW_AFTER'
  | 'FUTURE_PUBLISHED_AT'
  | 'DUPLICATE_POST_ID'
  | 'DUPLICATE_EXTERNAL_POST'

export const ALL_EXCLUSION_REASONS: readonly PostExclusionReason[] = Object.freeze([
  'CLIENT_MISMATCH',
  'CHANNEL_MISMATCH',
  'NOT_PUBLISHED_DRAFT',
  'NOT_PUBLISHED_SCHEDULED',
  'NOT_PUBLISHED_PENDING',
  'POST_DELETED_OR_RETRACTED',
  'INVALID_POST_STATUS',
  'POST_NOT_VERIFIED',
  'MISSING_EXTERNAL_POST_ID',
  'INVALID_EXTERNAL_URL',
  'INVALID_PLATFORM',
  'INVALID_CONTENT_KIND',
  'PLATFORM_NOT_ALLOWED',
  'CONTENT_KIND_NOT_ALLOWED',
  'INVALID_PUBLISHED_AT',
  'OUT_OF_WINDOW_BEFORE',
  'OUT_OF_WINDOW_AFTER',
  'FUTURE_PUBLISHED_AT',
  'DUPLICATE_POST_ID',
  'DUPLICATE_EXTERNAL_POST',
])

export interface MonthWindow {
  readonly month: string
  readonly year: number
  readonly monthNumber: number
  readonly timeZone: string
  readonly startMs: number
  readonly endMs: number
  readonly daysInMonth: number
  readonly durationMs: number
}

export interface MonthlyContentTarget {
  readonly id: string
  readonly clientId: string
  readonly channelId: string
  readonly month: string
  readonly timeZone: string
  readonly window: MonthWindow
  readonly targetCount: number
  readonly allowedPlatforms?: readonly string[]
  readonly allowedContentKinds?: readonly string[]
  readonly label?: string
  readonly createdAtMs: number
  readonly updatedAtMs: number
  readonly createdBy: string
}

export interface DefineMonthlyTargetInput {
  readonly id: string
  readonly clientId: string
  readonly channelId: string
  readonly month: string
  readonly timeZone?: string
  readonly targetCount: number
  readonly allowedPlatforms?: readonly string[]
  readonly allowedContentKinds?: readonly string[]
  readonly label?: string
  readonly nowMs: number
  readonly createdBy: string
}

export interface UpdateMonthlyTargetInput {
  readonly targetId: string
  readonly targetCount?: number
  readonly allowedPlatforms?: readonly string[] | null
  readonly allowedContentKinds?: readonly string[] | null
  readonly label?: string
  readonly nowMs: number
  readonly updatedBy: string
}

export interface ContentPostCandidate {
  readonly id: string
  readonly clientId: string
  readonly channelId: string
  readonly platform: string
  readonly contentKind: string
  readonly status: PostStatus | string
  readonly verified: boolean
  readonly externalPostId: string
  readonly externalUrl: string
  readonly publishedAtMs: number | null | undefined
  readonly deletedAtMs?: number | null
  readonly retracted?: boolean
}

export interface CountedPublishedPost {
  readonly id: string
  readonly clientId: string
  readonly channelId: string
  readonly platform: string
  readonly contentKind: string
  readonly externalPostId: string
  readonly externalUrl: string
  readonly publishedAtMs: number
}

export interface ExcludedPostRecord {
  readonly postId: string
  readonly clientId: string
  readonly channelId: string
  readonly platform: string
  readonly externalPostId: string
  readonly reason: PostExclusionReason
  readonly detail: string
  readonly duplicateOfPostId?: string
}

export type TargetWindowPhase = 'not_started' | 'active' | 'closed'

export type TargetPacingStatus =
  | 'not_started'
  | 'ahead'
  | 'on_track'
  | 'behind'
  | 'met'
  | 'missed'

export interface TargetPacing {
  readonly phase: TargetWindowPhase
  readonly status: TargetPacingStatus
  readonly asOfMs: number
  readonly daysInMonth: number
  readonly daysElapsed: number
  readonly daysRemaining: number
  readonly elapsedMs: number
  readonly windowDurationMs: number
  /** Integer basis points of the month window elapsed (0..10000). */
  readonly elapsedBps: number
  /** Floor of pro-rata target posts expected by `asOfMs`. */
  readonly expectedCountByNow: number
  /** Signed variance: `counted - expectedCountByNow`. */
  readonly varianceCount: number
  /** Ceiling posts per remaining day required to still hit target (0 when met or closed). */
  readonly minPostsPerRemainingDay: number
}

export interface TargetProgressReport {
  readonly targetId: string
  readonly clientId: string
  readonly channelId: string
  readonly month: string
  readonly timeZone: string
  readonly monthStartMs: number
  readonly monthEndMs: number
  readonly asOfMs: number
  readonly counted: number
  readonly target: number
  readonly remaining: number
  readonly surplus: number
  readonly met: boolean
  /** Exact integer completion basis points (10000 = 100.00%, floored to prevent premature 100%). */
  readonly completionBps: number
  readonly pacing: TargetPacing
  readonly countedPosts: readonly CountedPublishedPost[]
  readonly excludedPosts: readonly ExcludedPostRecord[]
  readonly exclusionCounts: Readonly<Record<PostExclusionReason, number>>
}

export interface ClientMonthSummary {
  readonly clientId: string
  readonly month: string
  readonly asOfMs: number
  readonly totalTargets: number
  readonly targetsMet: number
  readonly totalCounted: number
  readonly totalTargetCount: number
  readonly totalRemaining: number
  readonly overallCompletionBps: number
  readonly reports: readonly TargetProgressReport[]
}

export interface TargetsState {
  readonly targets: Readonly<Record<string, MonthlyContentTarget>>
}
