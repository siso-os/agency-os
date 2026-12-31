// Pure domain types, policy defaults, and errors for connected-account post view snapshot ingestion.

export type SocialPlatform =
  | 'instagram'
  | 'tiktok'
  | 'youtube'
  | 'x'
  | 'linkedin'
  | 'facebook'
  | 'threads'

export type ConnectedAccountStatus = 'connected' | 'paused' | 'disconnected'

export type MonotonicityMode = 'strict_views' | 'strict_all' | 'allow_regression'

export type DeltaBaselineMode = 'prior_or_first' | 'prior_or_zero'

export type DeltaBaselineKind =
  | 'prior_snapshot'
  | 'first_in_window'
  | 'zero_origin'
  | 'none'

export type PostViewsErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_CLOCK'
  | 'INVALID_PLATFORM'
  | 'INVALID_METRICS'
  | 'INVALID_PERIOD'
  | 'DUPLICATE_ACCOUNT_ID'
  | 'ACCOUNT_NOT_FOUND'
  | 'ACCOUNT_DISCONNECTED'
  | 'CROSS_CLIENT_ACCOUNT_FORBIDDEN'
  | 'PLATFORM_MISMATCH'
  | 'CONFLICTING_SNAPSHOT'
  | 'NON_MONOTONIC_VIEWS'
  | 'NON_MONOTONIC_METRICS'

export class PostViewsError extends Error {
  readonly code: PostViewsErrorCode

  constructor(code: PostViewsErrorCode, message: string) {
    super(message)
    this.name = 'PostViewsError'
    this.code = code
  }
}

export interface PostMetrics {
  readonly views: number
  readonly likes: number
  readonly comments: number
  readonly shares: number
}

export interface ConnectedAccount {
  readonly accountId: string
  readonly clientId: string
  readonly platform: SocialPlatform
  readonly handle: string
  readonly status: ConnectedAccountStatus
  readonly connectedAtMs: number
  readonly updatedAtMs: number
  readonly lastSyncedAtMs?: number
  readonly maxStaleMs?: number
}

export interface PostKey {
  readonly clientId: string
  readonly accountId: string
  readonly platform: SocialPlatform
  readonly externalPostId: string
}

export interface PostViewSnapshot {
  readonly snapshotId: string
  readonly clientId: string
  readonly accountId: string
  readonly platform: SocialPlatform
  readonly externalPostId: string
  readonly capturedAtMs: number
  readonly receivedAtMs: number
  readonly publishedAtMs?: number
  readonly metrics: PostMetrics
  readonly correction: boolean
  readonly regressed: boolean
}

export type PostViewsAuditAction =
  | 'account_registered'
  | 'account_status_changed'
  | 'account_synced'
  | 'snapshot_ingested'
  | 'snapshot_deduplicated'

export interface PostViewsAuditEntry {
  readonly seq: number
  readonly action: PostViewsAuditAction
  readonly atMs: number
  readonly clientId: string
  readonly accountId: string
  readonly platform: SocialPlatform
  readonly externalPostId?: string
  readonly snapshotId?: string
  readonly note?: string
}

export interface PostViewsState {
  readonly accounts: Readonly<Record<string, ConnectedAccount>>
  readonly snapshotsByPost: Readonly<Record<string, readonly PostViewSnapshot[]>>
  readonly snapshotsById: Readonly<Record<string, PostViewSnapshot>>
  readonly audit: readonly PostViewsAuditEntry[]
}

export interface PostViewsPolicy {
  readonly monotonicityMode: MonotonicityMode
  readonly maxClockSkewMs: number
  readonly defaultMaxStaleMs: number
}

export interface RegisterConnectedAccountInput {
  readonly accountId: string
  readonly clientId: string
  readonly platform: SocialPlatform
  readonly handle: string
  readonly connectedAtMs: number
  readonly maxStaleMs?: number
}

export interface UpdateConnectedAccountStatusInput {
  readonly clientId: string
  readonly accountId: string
  readonly status: ConnectedAccountStatus
  readonly nowMs: number
  readonly note?: string
}

export interface RecordAccountSyncInput {
  readonly clientId: string
  readonly accountId: string
  readonly syncedAtMs: number
  readonly note?: string
}

export interface IngestPostViewSnapshotInput {
  readonly snapshotId?: string
  readonly clientId: string
  readonly accountId: string
  readonly platform: SocialPlatform
  readonly externalPostId: string
  readonly capturedAtMs: number
  readonly receivedAtMs: number
  readonly publishedAtMs?: number
  readonly metrics: PostMetrics
  readonly allowCounterCorrection?: boolean
}

export type IngestSnapshotOutcome = 'ingested' | 'duplicate_noop'

export interface IngestSnapshotResult {
  readonly state: PostViewsState
  readonly outcome: IngestSnapshotOutcome
  readonly snapshot: PostViewSnapshot
}

export interface IngestBatchResult {
  readonly state: PostViewsState
  readonly ingestedCount: number
  readonly duplicateCount: number
  readonly snapshots: readonly PostViewSnapshot[]
}

export interface ComputePostDeltaInput {
  readonly clientId: string
  readonly accountId: string
  readonly platform: SocialPlatform
  readonly externalPostId: string
  readonly startMs: number
  readonly endMs: number
  readonly baselineMode?: DeltaBaselineMode
}

export interface PostPeriodDelta {
  readonly clientId: string
  readonly accountId: string
  readonly platform: SocialPlatform
  readonly externalPostId: string
  readonly startMs: number
  readonly endMs: number
  readonly observationCount: number
  readonly baselineKind: DeltaBaselineKind
  readonly baselineSnapshot: PostViewSnapshot | null
  readonly endingSnapshot: PostViewSnapshot | null
  readonly delta: PostMetrics
}

export interface ComputeClientPeriodRollupInput {
  readonly clientId: string
  readonly startMs: number
  readonly endMs: number
  readonly accountId?: string
  readonly platform?: SocialPlatform
  readonly baselineMode?: DeltaBaselineMode
}

export interface ClientPeriodRollup {
  readonly clientId: string
  readonly startMs: number
  readonly endMs: number
  readonly postCount: number
  readonly totals: PostMetrics
  readonly posts: readonly PostPeriodDelta[]
}

export interface DetectStaleAccountsInput {
  readonly nowMs: number
  readonly clientId?: string
  readonly maxStaleMs?: number
  readonly includePaused?: boolean
}

export interface AccountSyncHealth {
  readonly accountId: string
  readonly clientId: string
  readonly platform: SocialPlatform
  readonly handle: string
  readonly status: ConnectedAccountStatus
  readonly connectedAtMs: number
  readonly lastSyncedAtMs: number | null
  readonly neverSynced: boolean
  readonly ageMs: number
  readonly thresholdMs: number
  readonly isStale: boolean
}

export const SUPPORTED_PLATFORMS: readonly SocialPlatform[] = Object.freeze([
  'instagram',
  'tiktok',
  'youtube',
  'x',
  'linkedin',
  'facebook',
  'threads',
])

export const DEFAULT_MAX_STALE_SYNC_MS = 6 * 60 * 60 * 1000 // 6 hours

export const DEFAULT_POST_VIEWS_POLICY: PostViewsPolicy = Object.freeze({
  monotonicityMode: 'strict_views',
  maxClockSkewMs: 0,
  defaultMaxStaleMs: DEFAULT_MAX_STALE_SYNC_MS,
})
