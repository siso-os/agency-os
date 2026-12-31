// Pure state transitions, idempotent snapshot ingestion, period deltas, and stale-sync detection.
import {
  DEFAULT_POST_VIEWS_POLICY,
  PostViewsError,
  type AccountSyncHealth,
  type ClientPeriodRollup,
  type ComputeClientPeriodRollupInput,
  type ComputePostDeltaInput,
  type ConnectedAccount,
  type DeltaBaselineKind,
  type DetectStaleAccountsInput,
  type IngestBatchResult,
  type IngestPostViewSnapshotInput,
  type IngestSnapshotResult,
  type PostKey,
  type PostMetrics,
  type PostPeriodDelta,
  type PostViewSnapshot,
  type PostViewsAuditEntry,
  type PostViewsPolicy,
  type PostViewsState,
  type RecordAccountSyncInput,
  type RegisterConnectedAccountInput,
  type UpdateConnectedAccountStatusInput,
} from './model.ts'
import {
  assertAccountOwnedByClient,
  assertAccountStatus,
  assertClockMs,
  assertHandle,
  assertIdentifier,
  assertOptionalNote,
  assertPlatform,
  assertPositiveDurationMs,
  compareCodepoint,
  makeCanonicalPostKey,
  metricsEqual,
  validatePostMetrics,
  validatePostViewsPolicy,
} from './validation.ts'

const ZERO_METRICS: PostMetrics = Object.freeze({
  views: 0,
  likes: 0,
  comments: 0,
  shares: 0,
})

export function emptyPostViewsState(): PostViewsState {
  return Object.freeze({
    accounts: Object.freeze({}),
    snapshotsByPost: Object.freeze({}),
    snapshotsById: Object.freeze({}),
    audit: Object.freeze([]),
  })
}

function appendAudit(
  state: PostViewsState,
  entry: Omit<PostViewsAuditEntry, 'seq'>,
): readonly PostViewsAuditEntry[] {
  const next: PostViewsAuditEntry = Object.freeze({
    seq: state.audit.length + 1,
    ...entry,
  })
  return Object.freeze([...state.audit, next])
}

/**
 * Register a client-owned creator account for post view ingestion.
 * Refuses re-registering an accountId owned by another client with CROSS_CLIENT_ACCOUNT_FORBIDDEN.
 */
export function registerConnectedAccount(
  state: PostViewsState,
  input: RegisterConnectedAccountInput,
): PostViewsState {
  const accountId = assertIdentifier(input.accountId, 'accountId')
  const clientId = assertIdentifier(input.clientId, 'clientId')
  const platform = assertPlatform(input.platform, 'platform')
  const handle = assertHandle(input.handle, 'handle')
  const connectedAtMs = assertClockMs(input.connectedAtMs, 'connectedAtMs')
  const maxStaleMs =
    input.maxStaleMs !== undefined
      ? assertPositiveDurationMs(input.maxStaleMs, 'maxStaleMs')
      : undefined

  const existing = state.accounts[accountId]
  if (existing) {
    if (existing.clientId !== clientId) {
      throw new PostViewsError(
        'CROSS_CLIENT_ACCOUNT_FORBIDDEN',
        `account "${accountId}" is already registered to another client`,
      )
    }
    throw new PostViewsError('DUPLICATE_ACCOUNT_ID', `account "${accountId}" is already registered`)
  }

  const account: ConnectedAccount = Object.freeze({
    accountId,
    clientId,
    platform,
    handle,
    status: 'connected',
    connectedAtMs,
    updatedAtMs: connectedAtMs,
    ...(maxStaleMs !== undefined ? { maxStaleMs } : {}),
  })

  return Object.freeze({
    ...state,
    accounts: Object.freeze({ ...state.accounts, [accountId]: account }),
    audit: appendAudit(state, {
      action: 'account_registered',
      atMs: connectedAtMs,
      clientId,
      accountId,
      platform,
    }),
  })
}

export function updateConnectedAccountStatus(
  state: PostViewsState,
  input: UpdateConnectedAccountStatusInput,
): PostViewsState {
  const clientId = assertIdentifier(input.clientId, 'clientId')
  const accountId = assertIdentifier(input.accountId, 'accountId')
  const status = assertAccountStatus(input.status, 'status')
  const nowMs = assertClockMs(input.nowMs, 'nowMs')
  const note = assertOptionalNote(input.note, 'note')
  const existing = assertAccountOwnedByClient(state.accounts[accountId], clientId, accountId)

  if (nowMs < existing.updatedAtMs) {
    throw new PostViewsError('INVALID_CLOCK', 'nowMs cannot precede account.updatedAtMs')
  }

  const updated: ConnectedAccount = Object.freeze({
    ...existing,
    status,
    updatedAtMs: nowMs,
  })

  return Object.freeze({
    ...state,
    accounts: Object.freeze({ ...state.accounts, [accountId]: updated }),
    audit: appendAudit(state, {
      action: 'account_status_changed',
      atMs: nowMs,
      clientId,
      accountId,
      platform: existing.platform,
      ...(note !== undefined ? { note } : {}),
    }),
  })
}

/**
 * Record a heartbeat sync timestamp for a connected account (e.g., sync ran with zero new posts).
 */
export function recordAccountSync(
  state: PostViewsState,
  input: RecordAccountSyncInput,
): PostViewsState {
  const clientId = assertIdentifier(input.clientId, 'clientId')
  const accountId = assertIdentifier(input.accountId, 'accountId')
  const syncedAtMs = assertClockMs(input.syncedAtMs, 'syncedAtMs')
  const note = assertOptionalNote(input.note, 'note')
  const existing = assertAccountOwnedByClient(state.accounts[accountId], clientId, accountId)

  if (existing.status === 'disconnected') {
    throw new PostViewsError('ACCOUNT_DISCONNECTED', `account "${accountId}" is disconnected`)
  }
  if (syncedAtMs < existing.connectedAtMs) {
    throw new PostViewsError('INVALID_CLOCK', 'syncedAtMs cannot precede account.connectedAtMs')
  }

  const nextLastSynced =
    existing.lastSyncedAtMs === undefined
      ? syncedAtMs
      : Math.max(existing.lastSyncedAtMs, syncedAtMs)

  const updated: ConnectedAccount = Object.freeze({
    ...existing,
    lastSyncedAtMs: nextLastSynced,
    updatedAtMs: Math.max(existing.updatedAtMs, syncedAtMs),
  })

  return Object.freeze({
    ...state,
    accounts: Object.freeze({ ...state.accounts, [accountId]: updated }),
    audit: appendAudit(state, {
      action: 'account_synced',
      atMs: syncedAtMs,
      clientId,
      accountId,
      platform: existing.platform,
      ...(note !== undefined ? { note } : {}),
    }),
  })
}

function checkMetricsRegressed(earlier: PostMetrics, later: PostMetrics): {
  viewsRegressed: boolean
  anyRegressed: boolean
} {
  const viewsRegressed = later.views < earlier.views
  const anyRegressed =
    viewsRegressed ||
    later.likes < earlier.likes ||
    later.comments < earlier.comments ||
    later.shares < earlier.shares
  return { viewsRegressed, anyRegressed }
}

function defaultSnapshotId(key: PostKey, capturedAtMs: number): string {
  return `${key.accountId}:${key.platform}:${key.externalPostId}@${capturedAtMs}`
}

/**
 * Ingest a single post view snapshot for a connected creator account.
 * - Enforces strict client ownership (CROSS_CLIENT_ACCOUNT_FORBIDDEN) and platform match.
 * - Deduplicates identical replays idempotently by (clientId, accountId, platform, externalPostId, capturedAtMs) or snapshotId.
 * - Rejects conflicting duplicate snapshots with different counts.
 * - Keeps snapshots sorted ascending by capturedAtMs, supporting out-of-order backfills while enforcing monotonicity policy.
 */
export function ingestPostViewSnapshot(
  state: PostViewsState,
  input: IngestPostViewSnapshotInput,
  policy: PostViewsPolicy = DEFAULT_POST_VIEWS_POLICY,
): IngestSnapshotResult {
  const activePolicy = validatePostViewsPolicy(policy)
  const clientId = assertIdentifier(input.clientId, 'clientId')
  const accountId = assertIdentifier(input.accountId, 'accountId')
  const platform = assertPlatform(input.platform, 'platform')
  const externalPostId = assertIdentifier(input.externalPostId, 'externalPostId')
  const capturedAtMs = assertClockMs(input.capturedAtMs, 'capturedAtMs')
  const receivedAtMs = assertClockMs(input.receivedAtMs, 'receivedAtMs')
  const publishedAtMs =
    input.publishedAtMs !== undefined
      ? assertClockMs(input.publishedAtMs, 'publishedAtMs')
      : undefined
  const metrics = validatePostMetrics(input.metrics)

  if (capturedAtMs > receivedAtMs + activePolicy.maxClockSkewMs) {
    throw new PostViewsError(
      'INVALID_CLOCK',
      `capturedAtMs (${capturedAtMs}) exceeds receivedAtMs (${receivedAtMs}) + maxClockSkewMs (${activePolicy.maxClockSkewMs})`,
    )
  }
  if (publishedAtMs !== undefined && publishedAtMs > capturedAtMs) {
    throw new PostViewsError('INVALID_CLOCK', 'publishedAtMs cannot be after capturedAtMs')
  }

  const account = assertAccountOwnedByClient(state.accounts[accountId], clientId, accountId)
  if (account.platform !== platform) {
    throw new PostViewsError(
      'PLATFORM_MISMATCH',
      `account "${accountId}" is registered for "${account.platform}", not "${platform}"`,
    )
  }
  if (account.status === 'disconnected') {
    throw new PostViewsError('ACCOUNT_DISCONNECTED', `account "${accountId}" is disconnected`)
  }

  const postKey: PostKey = { clientId, accountId, platform, externalPostId }
  const canonicalKey = makeCanonicalPostKey(postKey)
  const snapshotId =
    input.snapshotId !== undefined
      ? assertIdentifier(input.snapshotId, 'snapshotId')
      : defaultSnapshotId(postKey, capturedAtMs)

  // Check duplicate by snapshotId first.
  const existingById = state.snapshotsById[snapshotId]
  if (existingById) {
    if (existingById.clientId !== clientId) {
      throw new PostViewsError(
        'CROSS_CLIENT_ACCOUNT_FORBIDDEN',
        `snapshotId "${snapshotId}" belongs to another client`,
      )
    }
    const sameIdentity =
      existingById.accountId === accountId &&
      existingById.platform === platform &&
      existingById.externalPostId === externalPostId &&
      existingById.capturedAtMs === capturedAtMs
    if (sameIdentity && metricsEqual(existingById.metrics, metrics)) {
      return Object.freeze({ state, outcome: 'duplicate_noop', snapshot: existingById })
    }
    throw new PostViewsError(
      'CONFLICTING_SNAPSHOT',
      `snapshotId "${snapshotId}" already exists with conflicting payload`,
    )
  }

  const series = state.snapshotsByPost[canonicalKey] ?? []

  // Check duplicate at exact same capturedAtMs for this post.
  const sameTime = series.find((s) => s.capturedAtMs === capturedAtMs)
  if (sameTime) {
    if (metricsEqual(sameTime.metrics, metrics)) {
      return Object.freeze({ state, outcome: 'duplicate_noop', snapshot: sameTime })
    }
    throw new PostViewsError(
      'CONFLICTING_SNAPSHOT',
      `post "${externalPostId}" already has a different snapshot at capturedAtMs=${capturedAtMs}`,
    )
  }

  // Locate insertion index in ascending capturedAtMs order (handles out-of-order backfills).
  let insertAt = series.length
  for (let i = 0; i < series.length; i += 1) {
    const entry = series[i]!
    if (capturedAtMs < entry.capturedAtMs) {
      insertAt = i
      break
    }
  }

  const prev = insertAt > 0 ? series[insertAt - 1] : undefined
  const next = insertAt < series.length ? series[insertAt] : undefined

  const allowCorrection = input.allowCounterCorrection === true
  let regressed = false

  if (prev) {
    const check = checkMetricsRegressed(prev.metrics, metrics)
    if (check.anyRegressed) regressed = true
    if (!allowCorrection) {
      if (activePolicy.monotonicityMode === 'strict_views' && check.viewsRegressed) {
        throw new PostViewsError(
          'NON_MONOTONIC_VIEWS',
          `views (${metrics.views}) at ${capturedAtMs} regressed below prior snapshot views (${prev.metrics.views}) at ${prev.capturedAtMs}`,
        )
      }
      if (activePolicy.monotonicityMode === 'strict_all' && check.anyRegressed) {
        throw new PostViewsError(
          'NON_MONOTONIC_METRICS',
          `metrics at ${capturedAtMs} regressed below prior snapshot at ${prev.capturedAtMs}`,
        )
      }
    }
  }

  if (next) {
    const check = checkMetricsRegressed(metrics, next.metrics)
    if (check.anyRegressed) regressed = true
    if (!allowCorrection) {
      if (activePolicy.monotonicityMode === 'strict_views' && check.viewsRegressed) {
        throw new PostViewsError(
          'NON_MONOTONIC_VIEWS',
          `out-of-order views (${metrics.views}) at ${capturedAtMs} exceed subsequent snapshot views (${next.metrics.views}) at ${next.capturedAtMs}`,
        )
      }
      if (activePolicy.monotonicityMode === 'strict_all' && check.anyRegressed) {
        throw new PostViewsError(
          'NON_MONOTONIC_METRICS',
          `out-of-order metrics at ${capturedAtMs} exceed subsequent snapshot at ${next.capturedAtMs}`,
        )
      }
    }
  }

  const snapshot: PostViewSnapshot = Object.freeze({
    snapshotId,
    clientId,
    accountId,
    platform,
    externalPostId,
    capturedAtMs,
    receivedAtMs,
    ...(publishedAtMs !== undefined ? { publishedAtMs } : {}),
    metrics,
    correction: allowCorrection && regressed,
    regressed,
  })

  const nextSeries = Object.freeze([
    ...series.slice(0, insertAt),
    snapshot,
    ...series.slice(insertAt),
  ])

  const nextLastSynced =
    account.lastSyncedAtMs === undefined
      ? receivedAtMs
      : Math.max(account.lastSyncedAtMs, receivedAtMs)

  const updatedAccount: ConnectedAccount = Object.freeze({
    ...account,
    lastSyncedAtMs: nextLastSynced,
    updatedAtMs: Math.max(account.updatedAtMs, receivedAtMs),
  })

  const nextState: PostViewsState = Object.freeze({
    accounts: Object.freeze({ ...state.accounts, [accountId]: updatedAccount }),
    snapshotsByPost: Object.freeze({ ...state.snapshotsByPost, [canonicalKey]: nextSeries }),
    snapshotsById: Object.freeze({ ...state.snapshotsById, [snapshotId]: snapshot }),
    audit: appendAudit(state, {
      action: 'snapshot_ingested',
      atMs: receivedAtMs,
      clientId,
      accountId,
      platform,
      externalPostId,
      snapshotId,
    }),
  })

  return Object.freeze({ state: nextState, outcome: 'ingested', snapshot })
}

/**
 * Atomically ingest an array of snapshots. If any entry fails validation or ownership,
 * the entire batch throws without partial mutation.
 */
export function ingestPostViewBatch(
  state: PostViewsState,
  inputs: readonly IngestPostViewSnapshotInput[],
  policy: PostViewsPolicy = DEFAULT_POST_VIEWS_POLICY,
): IngestBatchResult {
  if (!Array.isArray(inputs)) {
    throw new PostViewsError('INVALID_INPUT', 'inputs must be an array')
  }
  let current = state
  let ingestedCount = 0
  let duplicateCount = 0
  const snapshots: PostViewSnapshot[] = []

  for (const input of inputs) {
    const res = ingestPostViewSnapshot(current, input, policy)
    current = res.state
    if (res.outcome === 'ingested') ingestedCount += 1
    else duplicateCount += 1
    snapshots.push(res.snapshot)
  }

  return Object.freeze({
    state: current,
    ingestedCount,
    duplicateCount,
    snapshots: Object.freeze(snapshots),
  })
}

export function listPostSnapshots(
  state: PostViewsState,
  key: PostKey,
): readonly PostViewSnapshot[] {
  const clientId = assertIdentifier(key.clientId, 'clientId')
  const accountId = assertIdentifier(key.accountId, 'accountId')
  const platform = assertPlatform(key.platform, 'platform')
  const externalPostId = assertIdentifier(key.externalPostId, 'externalPostId')
  const account = assertAccountOwnedByClient(state.accounts[accountId], clientId, accountId)
  if (account.platform !== platform) {
    throw new PostViewsError(
      'PLATFORM_MISMATCH',
      `account "${accountId}" is registered for "${account.platform}", not "${platform}"`,
    )
  }
  const canonicalKey = makeCanonicalPostKey({ clientId, accountId, platform, externalPostId })
  return state.snapshotsByPost[canonicalKey] ?? Object.freeze([])
}

function subtractMetrics(end: PostMetrics, start: PostMetrics): PostMetrics {
  return Object.freeze({
    views: end.views - start.views,
    likes: end.likes - start.likes,
    comments: end.comments - start.comments,
    shares: end.shares - start.shares,
  })
}

function computeSeriesDelta(
  key: PostKey,
  series: readonly PostViewSnapshot[],
  startMs: number,
  endMs: number,
  baselineMode: 'prior_or_first' | 'prior_or_zero',
): PostPeriodDelta {
  let baselineBefore: PostViewSnapshot | null = null
  const inWindow: PostViewSnapshot[] = []

  for (const snap of series) {
    if (snap.capturedAtMs < startMs) {
      baselineBefore = snap
    } else if (snap.capturedAtMs < endMs) {
      inWindow.push(snap)
    } else {
      break
    }
  }

  if (inWindow.length === 0) {
    return Object.freeze({
      clientId: key.clientId,
      accountId: key.accountId,
      platform: key.platform,
      externalPostId: key.externalPostId,
      startMs,
      endMs,
      observationCount: 0,
      baselineKind: 'none',
      baselineSnapshot: baselineBefore,
      endingSnapshot: null,
      delta: ZERO_METRICS,
    })
  }

  const firstInWindow = inWindow[0]!
  const endingSnapshot = inWindow[inWindow.length - 1]!

  let baselineKind: DeltaBaselineKind
  let baselineSnapshot: PostViewSnapshot | null
  let delta: PostMetrics

  if (baselineBefore !== null) {
    baselineKind = 'prior_snapshot'
    baselineSnapshot = baselineBefore
    delta = subtractMetrics(endingSnapshot.metrics, baselineBefore.metrics)
  } else if (
    baselineMode === 'prior_or_zero' ||
    (firstInWindow.publishedAtMs !== undefined && firstInWindow.publishedAtMs >= startMs)
  ) {
    baselineKind = 'zero_origin'
    baselineSnapshot = null
    delta = subtractMetrics(endingSnapshot.metrics, ZERO_METRICS)
  } else {
    baselineKind = 'first_in_window'
    baselineSnapshot = firstInWindow
    delta = subtractMetrics(endingSnapshot.metrics, firstInWindow.metrics)
  }

  return Object.freeze({
    clientId: key.clientId,
    accountId: key.accountId,
    platform: key.platform,
    externalPostId: key.externalPostId,
    startMs,
    endMs,
    observationCount: inWindow.length,
    baselineKind,
    baselineSnapshot,
    endingSnapshot,
    delta,
  })
}

/**
 * Compute integer metric deltas for a single post over half-open period [startMs, endMs).
 */
export function computePostDelta(
  state: PostViewsState,
  input: ComputePostDeltaInput,
): PostPeriodDelta {
  const clientId = assertIdentifier(input.clientId, 'clientId')
  const accountId = assertIdentifier(input.accountId, 'accountId')
  const platform = assertPlatform(input.platform, 'platform')
  const externalPostId = assertIdentifier(input.externalPostId, 'externalPostId')
  const startMs = assertClockMs(input.startMs, 'startMs')
  const endMs = assertClockMs(input.endMs, 'endMs')
  if (startMs >= endMs) {
    throw new PostViewsError('INVALID_PERIOD', 'startMs must be strictly less than endMs')
  }
  const baselineMode = input.baselineMode ?? 'prior_or_first'
  if (baselineMode !== 'prior_or_first' && baselineMode !== 'prior_or_zero') {
    throw new PostViewsError('INVALID_INPUT', `unsupported baselineMode "${String(baselineMode)}"`)
  }

  const series = listPostSnapshots(state, { clientId, accountId, platform, externalPostId })
  return computeSeriesDelta(
    { clientId, accountId, platform, externalPostId },
    series,
    startMs,
    endMs,
    baselineMode,
  )
}

/**
 * Compute aggregated period deltas across all posts belonging to a client (optionally filtered by accountId or platform).
 */
export function computeClientPeriodRollup(
  state: PostViewsState,
  input: ComputeClientPeriodRollupInput,
): ClientPeriodRollup {
  const clientId = assertIdentifier(input.clientId, 'clientId')
  const startMs = assertClockMs(input.startMs, 'startMs')
  const endMs = assertClockMs(input.endMs, 'endMs')
  if (startMs >= endMs) {
    throw new PostViewsError('INVALID_PERIOD', 'startMs must be strictly less than endMs')
  }
  const baselineMode = input.baselineMode ?? 'prior_or_first'
  if (baselineMode !== 'prior_or_first' && baselineMode !== 'prior_or_zero') {
    throw new PostViewsError('INVALID_INPUT', `unsupported baselineMode "${String(baselineMode)}"`)
  }

  let filterAccountId: string | undefined
  if (input.accountId !== undefined) {
    filterAccountId = assertIdentifier(input.accountId, 'accountId')
    assertAccountOwnedByClient(state.accounts[filterAccountId], clientId, filterAccountId)
  }
  const filterPlatform =
    input.platform !== undefined ? assertPlatform(input.platform, 'platform') : undefined

  const posts: PostPeriodDelta[] = []
  let totalViews = 0
  let totalLikes = 0
  let totalComments = 0
  let totalShares = 0

  const entries = Object.values(state.snapshotsByPost)
    .filter((series) => {
      const first = series[0]
      if (!first || first.clientId !== clientId) return false
      if (filterAccountId !== undefined && first.accountId !== filterAccountId) return false
      if (filterPlatform !== undefined && first.platform !== filterPlatform) return false
      return true
    })
    .sort((a, b) => {
      const fa = a[0]!
      const fb = b[0]!
      return (
        compareCodepoint(fa.accountId, fb.accountId) ||
        compareCodepoint(fa.platform, fb.platform) ||
        compareCodepoint(fa.externalPostId, fb.externalPostId)
      )
    })

  for (const series of entries) {
    const first = series[0]!
    const delta = computeSeriesDelta(
      {
        clientId: first.clientId,
        accountId: first.accountId,
        platform: first.platform,
        externalPostId: first.externalPostId,
      },
      series,
      startMs,
      endMs,
      baselineMode,
    )
    posts.push(delta)
    totalViews += delta.delta.views
    totalLikes += delta.delta.likes
    totalComments += delta.delta.comments
    totalShares += delta.delta.shares
  }

  return Object.freeze({
    clientId,
    startMs,
    endMs,
    postCount: posts.length,
    totals: Object.freeze({
      views: totalViews,
      likes: totalLikes,
      comments: totalComments,
      shares: totalShares,
    }),
    posts: Object.freeze(posts),
  })
}

/**
 * Evaluate sync freshness for connected accounts at deterministic timestamp `nowMs`.
 * An account is stale when `nowMs - (lastSyncedAtMs ?? connectedAtMs) > thresholdMs`.
 */
export function detectStaleAccounts(
  state: PostViewsState,
  input: DetectStaleAccountsInput,
  policy: PostViewsPolicy = DEFAULT_POST_VIEWS_POLICY,
): readonly AccountSyncHealth[] {
  const activePolicy = validatePostViewsPolicy(policy)
  const nowMs = assertClockMs(input.nowMs, 'nowMs')
  const clientId =
    input.clientId !== undefined ? assertIdentifier(input.clientId, 'clientId') : undefined
  const overrideMaxStaleMs =
    input.maxStaleMs !== undefined
      ? assertPositiveDurationMs(input.maxStaleMs, 'maxStaleMs')
      : undefined
  const includePaused = input.includePaused === true

  const accounts = Object.values(state.accounts)
    .filter((acc) => {
      if (clientId !== undefined && acc.clientId !== clientId) return false
      if (acc.status === 'disconnected') return false
      if (acc.status === 'paused' && !includePaused) return false
      return true
    })
    .sort((a, b) => compareCodepoint(a.accountId, b.accountId))

  const results: AccountSyncHealth[] = accounts.map((acc) => {
    const referenceMs = acc.lastSyncedAtMs ?? acc.connectedAtMs
    const ageMs = nowMs > referenceMs ? nowMs - referenceMs : 0
    const thresholdMs = overrideMaxStaleMs ?? acc.maxStaleMs ?? activePolicy.defaultMaxStaleMs
    return Object.freeze({
      accountId: acc.accountId,
      clientId: acc.clientId,
      platform: acc.platform,
      handle: acc.handle,
      status: acc.status,
      connectedAtMs: acc.connectedAtMs,
      lastSyncedAtMs: acc.lastSyncedAtMs ?? null,
      neverSynced: acc.lastSyncedAtMs === undefined,
      ageMs,
      thresholdMs,
      isStale: ageMs > thresholdMs,
    })
  })

  return Object.freeze(results)
}
