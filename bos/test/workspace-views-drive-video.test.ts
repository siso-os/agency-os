// Comprehensive unit, tenant-isolation, path-safety, idempotency, delta-math, and state-machine tests
// for the pure workspace domain units: post-views and client-drive. The film job that was here is Studio's now: workspace-studio-render.test.ts.
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_MAX_STALE_SYNC_MS,
  PostViewsError,
  computeClientPeriodRollup,
  computePostDelta,
  detectStaleAccounts,
  emptyPostViewsState,
  ingestPostViewBatch,
  ingestPostViewSnapshot,
  listPostSnapshots,
  recordAccountSync,
  registerConnectedAccount,
  updateConnectedAccountStatus,
  type PostViewsPolicy,
} from '../workspace/src/post-views/index.ts'
import {
  ClientDriveError,
  DEFAULT_MAX_DRIVE_FILE_BYTES,
  advanceReviewerWatermark,
  archiveDriveItem,
  emptyClientDriveState,
  getDriveAudit,
  getDriveItem,
  getReviewerWatermark,
  listDriveItems,
  listNewDriveItems,
  markDriveItemSeen,
  normalizeDrivePath,
  restoreDriveItem,
  uploadDriveItem,
} from '../workspace/src/client-drive/index.ts'

const T0 = 1_700_000_000_000
const HOUR_MS = 3_600_000
const HASH_A = 'a'.repeat(64)
const HASH_B = 'b'.repeat(64)

function expectErrorCode<TError extends Error & { readonly code: string }>(
  fn: () => unknown,
  ErrorCtor: new (...args: never[]) => TError,
  code: TError['code'],
): void {
  let caught: unknown
  try {
    fn()
  } catch (err) {
    caught = err
  }
  expect(caught).toBeInstanceOf(ErrorCtor)
  expect((caught as TError).code).toBe(code)
}

// ---------------------------------------------------------------------------
// 1. POST-VIEWS (Connected-account post view snapshots, deltas, stale-sync)
// ---------------------------------------------------------------------------
describe('post-views unit (connected-account snapshot ledger, deltas, stale-sync)', () => {
  function setupTwoClients() {
    let state = emptyPostViewsState()
    state = registerConnectedAccount(state, {
      accountId: 'acct-alpha-ig',
      clientId: 'client-alpha',
      platform: 'instagram',
      handle: '@alpha_studio',
      connectedAtMs: T0,
    })
    state = registerConnectedAccount(state, {
      accountId: 'acct-alpha-tt',
      clientId: 'client-alpha',
      platform: 'tiktok',
      handle: '@alpha_tok',
      connectedAtMs: T0,
      maxStaleMs: 2 * HOUR_MS,
    })
    state = registerConnectedAccount(state, {
      accountId: 'acct-beta-ig',
      clientId: 'client-beta',
      platform: 'instagram',
      handle: '@beta_brand',
      connectedAtMs: T0,
    })
    return state
  }

  it('ingests snapshots, maintains ascending capturedAtMs order on out-of-order backfill, and logs audit', () => {
    let state = setupTwoClients()

    // Ingest newer snapshot first (T0 + 2h), then backfill older snapshot (T0 + 1h).
    const r2 = ingestPostViewSnapshot(state, {
      clientId: 'client-alpha',
      accountId: 'acct-alpha-ig',
      platform: 'instagram',
      externalPostId: 'post-100',
      capturedAtMs: T0 + 2 * HOUR_MS,
      receivedAtMs: T0 + 2 * HOUR_MS + 500,
      metrics: { views: 2_500, likes: 210, comments: 25, shares: 14 },
    })
    expect(r2.outcome).toBe('ingested')
    state = r2.state

    const r1 = ingestPostViewSnapshot(state, {
      clientId: 'client-alpha',
      accountId: 'acct-alpha-ig',
      platform: 'instagram',
      externalPostId: 'post-100',
      capturedAtMs: T0 + HOUR_MS,
      receivedAtMs: T0 + 2 * HOUR_MS + 900,
      metrics: { views: 1_000, likes: 95, comments: 10, shares: 4 },
    })
    expect(r1.outcome).toBe('ingested')
    state = r1.state

    const snaps = listPostSnapshots(state, {
      clientId: 'client-alpha',
      accountId: 'acct-alpha-ig',
      platform: 'instagram',
      externalPostId: 'post-100',
    })
    expect(snaps.map((s) => s.capturedAtMs)).toEqual([T0 + HOUR_MS, T0 + 2 * HOUR_MS])
    expect(snaps.map((s) => s.metrics.views)).toEqual([1_000, 2_500])
    expect(Object.isFrozen(snaps)).toBe(true)
    expect(state.accounts['acct-alpha-ig']?.lastSyncedAtMs).toBe(T0 + 2 * HOUR_MS + 900)
    expect(state.audit.filter((a) => a.action === 'snapshot_ingested')).toHaveLength(2)
  })

  it('deduplicates identical snapshot replays idempotently and rejects conflicting payloads', () => {
    let state = setupTwoClients()
    const payload = {
      snapshotId: 'snap-fixed-01',
      clientId: 'client-alpha',
      accountId: 'acct-alpha-ig',
      platform: 'instagram' as const,
      externalPostId: 'post-200',
      capturedAtMs: T0 + HOUR_MS,
      receivedAtMs: T0 + HOUR_MS + 100,
      metrics: { views: 500, likes: 50, comments: 5, shares: 2 },
    }

    const first = ingestPostViewSnapshot(state, payload)
    expect(first.outcome).toBe('ingested')
    state = first.state

    // Exact replay by snapshotId is an idempotent no-op.
    const replaySameId = ingestPostViewSnapshot(state, payload)
    expect(replaySameId.outcome).toBe('duplicate_noop')
    expect(replaySameId.state).toBe(state)
    expect(replaySameId.snapshot).toEqual(first.snapshot)

    // Replay with new snapshotId at same (postKey, capturedAtMs) and identical metrics is also a no-op.
    const replaySameTime = ingestPostViewSnapshot(state, {
      ...payload,
      snapshotId: 'snap-different-id',
      receivedAtMs: T0 + HOUR_MS + 5_000,
    })
    expect(replaySameTime.outcome).toBe('duplicate_noop')
    expect(
      listPostSnapshots(replaySameTime.state, {
        clientId: 'client-alpha',
        accountId: 'acct-alpha-ig',
        platform: 'instagram',
        externalPostId: 'post-200',
      }),
    ).toHaveLength(1)

    // Conflicting metrics at same snapshotId fails closed.
    expectErrorCode(
      () =>
        ingestPostViewSnapshot(state, {
          ...payload,
          metrics: { views: 501, likes: 50, comments: 5, shares: 2 },
        }),
      PostViewsError,
      'CONFLICTING_SNAPSHOT',
    )

    // Conflicting metrics at same capturedAtMs with different snapshotId fails closed.
    expectErrorCode(
      () =>
        ingestPostViewSnapshot(state, {
          ...payload,
          snapshotId: 'snap-conflict-2',
          metrics: { views: 600, likes: 50, comments: 5, shares: 2 },
        }),
      PostViewsError,
      'CONFLICTING_SNAPSHOT',
    )
  })

  it('ingests batches atomically and counts new vs duplicate snapshots', () => {
    const state = setupTwoClients()
    const batch = ingestPostViewBatch(state, [
      {
        clientId: 'client-alpha',
        accountId: 'acct-alpha-ig',
        platform: 'instagram',
        externalPostId: 'post-b1',
        capturedAtMs: T0 + 1_000,
        receivedAtMs: T0 + 2_000,
        metrics: { views: 100, likes: 10, comments: 1, shares: 0 },
      },
      {
        clientId: 'client-alpha',
        accountId: 'acct-alpha-ig',
        platform: 'instagram',
        externalPostId: 'post-b1',
        capturedAtMs: T0 + 1_000,
        receivedAtMs: T0 + 2_500,
        metrics: { views: 100, likes: 10, comments: 1, shares: 0 },
      },
      {
        clientId: 'client-alpha',
        accountId: 'acct-alpha-ig',
        platform: 'instagram',
        externalPostId: 'post-b1',
        capturedAtMs: T0 + 5_000,
        receivedAtMs: T0 + 6_000,
        metrics: { views: 300, likes: 30, comments: 3, shares: 1 },
      },
    ])
    expect(batch.ingestedCount).toBe(2)
    expect(batch.duplicateCount).toBe(1)
    expect(batch.snapshots).toHaveLength(3)

    // Invalid entry inside batch throws without mutating original state.
    expectErrorCode(
      () =>
        ingestPostViewBatch(state, [
          {
            clientId: 'client-alpha',
            accountId: 'acct-alpha-ig',
            platform: 'instagram',
            externalPostId: 'post-ok',
            capturedAtMs: T0 + 1_000,
            receivedAtMs: T0 + 2_000,
            metrics: { views: 10, likes: 1, comments: 0, shares: 0 },
          },
          {
            clientId: 'client-beta',
            accountId: 'acct-alpha-ig',
            platform: 'instagram',
            externalPostId: 'post-bad',
            capturedAtMs: T0 + 1_000,
            receivedAtMs: T0 + 2_000,
            metrics: { views: 10, likes: 1, comments: 0, shares: 0 },
          },
        ]),
      PostViewsError,
      'CROSS_CLIENT_ACCOUNT_FORBIDDEN',
    )
    expect(Object.keys(state.snapshotsByPost)).toHaveLength(0)
  })

  it('enforces CROSS_CLIENT_ACCOUNT_FORBIDDEN across registration, ingestion, sync, status, and queries', () => {
    let state = setupTwoClients()
    state = ingestPostViewSnapshot(state, {
      snapshotId: 'alpha-only-snap',
      clientId: 'client-alpha',
      accountId: 'acct-alpha-ig',
      platform: 'instagram',
      externalPostId: 'post-1',
      capturedAtMs: T0 + 1_000,
      receivedAtMs: T0 + 2_000,
      metrics: { views: 100, likes: 10, comments: 1, shares: 0 },
    }).state

    // Cross-client re-registration
    expectErrorCode(
      () =>
        registerConnectedAccount(state, {
          accountId: 'acct-alpha-ig',
          clientId: 'client-beta',
          platform: 'instagram',
          handle: '@hijack',
          connectedAtMs: T0 + 100,
        }),
      PostViewsError,
      'CROSS_CLIENT_ACCOUNT_FORBIDDEN',
    )

    // Cross-client ingestion
    expectErrorCode(
      () =>
        ingestPostViewSnapshot(state, {
          clientId: 'client-beta',
          accountId: 'acct-alpha-ig',
          platform: 'instagram',
          externalPostId: 'post-1',
          capturedAtMs: T0 + 3_000,
          receivedAtMs: T0 + 4_000,
          metrics: { views: 200, likes: 20, comments: 2, shares: 1 },
        }),
      PostViewsError,
      'CROSS_CLIENT_ACCOUNT_FORBIDDEN',
    )

    // Cross-client snapshotId replay
    expectErrorCode(
      () =>
        ingestPostViewSnapshot(state, {
          snapshotId: 'alpha-only-snap',
          clientId: 'client-beta',
          accountId: 'acct-beta-ig',
          platform: 'instagram',
          externalPostId: 'post-1',
          capturedAtMs: T0 + 1_000,
          receivedAtMs: T0 + 2_000,
          metrics: { views: 100, likes: 10, comments: 1, shares: 0 },
        }),
      PostViewsError,
      'CROSS_CLIENT_ACCOUNT_FORBIDDEN',
    )

    // Cross-client status update & sync heartbeat
    expectErrorCode(
      () =>
        updateConnectedAccountStatus(state, {
          clientId: 'client-beta',
          accountId: 'acct-alpha-ig',
          status: 'disconnected',
          nowMs: T0 + 5_000,
        }),
      PostViewsError,
      'CROSS_CLIENT_ACCOUNT_FORBIDDEN',
    )
    expectErrorCode(
      () =>
        recordAccountSync(state, {
          clientId: 'client-beta',
          accountId: 'acct-alpha-ig',
          syncedAtMs: T0 + 5_000,
        }),
      PostViewsError,
      'CROSS_CLIENT_ACCOUNT_FORBIDDEN',
    )

    // Cross-client queries & rollups
    expectErrorCode(
      () =>
        listPostSnapshots(state, {
          clientId: 'client-beta',
          accountId: 'acct-alpha-ig',
          platform: 'instagram',
          externalPostId: 'post-1',
        }),
      PostViewsError,
      'CROSS_CLIENT_ACCOUNT_FORBIDDEN',
    )
    expectErrorCode(
      () =>
        computePostDelta(state, {
          clientId: 'client-beta',
          accountId: 'acct-alpha-ig',
          platform: 'instagram',
          externalPostId: 'post-1',
          startMs: T0,
          endMs: T0 + HOUR_MS,
        }),
      PostViewsError,
      'CROSS_CLIENT_ACCOUNT_FORBIDDEN',
    )
    expectErrorCode(
      () =>
        computeClientPeriodRollup(state, {
          clientId: 'client-beta',
          accountId: 'acct-alpha-ig',
          startMs: T0,
          endMs: T0 + HOUR_MS,
        }),
      PostViewsError,
      'CROSS_CLIENT_ACCOUNT_FORBIDDEN',
    )
  })

  it('rejects negative/non-integer metrics, platform mismatches, future clocks, and disconnected accounts', () => {
    let state = setupTwoClients()

    for (const badMetrics of [
      { views: -1, likes: 0, comments: 0, shares: 0 },
      { views: 10.5, likes: 0, comments: 0, shares: 0 },
      { views: 10, likes: -2, comments: 0, shares: 0 },
      { views: 10, likes: 0, comments: Number.NaN, shares: 0 },
      { views: 10, likes: 0, comments: 0, shares: Number.POSITIVE_INFINITY },
    ]) {
      expectErrorCode(
        () =>
          ingestPostViewSnapshot(state, {
            clientId: 'client-alpha',
            accountId: 'acct-alpha-ig',
            platform: 'instagram',
            externalPostId: 'post-bad',
            capturedAtMs: T0 + 1_000,
            receivedAtMs: T0 + 1_500,
            metrics: badMetrics,
          }),
        PostViewsError,
        'INVALID_METRICS',
      )
    }

    // Zero counters are valid.
    state = ingestPostViewSnapshot(state, {
      clientId: 'client-alpha',
      accountId: 'acct-alpha-ig',
      platform: 'instagram',
      externalPostId: 'post-zero',
      capturedAtMs: T0 + 1_000,
      receivedAtMs: T0 + 1_000,
      metrics: { views: 0, likes: 0, comments: 0, shares: 0 },
    }).state

    // Platform mismatch
    expectErrorCode(
      () =>
        ingestPostViewSnapshot(state, {
          clientId: 'client-alpha',
          accountId: 'acct-alpha-ig',
          platform: 'tiktok',
          externalPostId: 'post-1',
          capturedAtMs: T0 + 1_000,
          receivedAtMs: T0 + 1_500,
          metrics: { views: 10, likes: 1, comments: 0, shares: 0 },
        }),
      PostViewsError,
      'PLATFORM_MISMATCH',
    )

    // Future capturedAtMs relative to receivedAtMs
    expectErrorCode(
      () =>
        ingestPostViewSnapshot(state, {
          clientId: 'client-alpha',
          accountId: 'acct-alpha-ig',
          platform: 'instagram',
          externalPostId: 'post-1',
          capturedAtMs: T0 + 5_000,
          receivedAtMs: T0 + 4_000,
          metrics: { views: 10, likes: 1, comments: 0, shares: 0 },
        }),
      PostViewsError,
      'INVALID_CLOCK',
    )

    // Disconnected account refuses ingestion
    state = updateConnectedAccountStatus(state, {
      clientId: 'client-alpha',
      accountId: 'acct-alpha-ig',
      status: 'disconnected',
      nowMs: T0 + 10_000,
      note: 'token revoked',
    })
    expectErrorCode(
      () =>
        ingestPostViewSnapshot(state, {
          clientId: 'client-alpha',
          accountId: 'acct-alpha-ig',
          platform: 'instagram',
          externalPostId: 'post-after-disc',
          capturedAtMs: T0 + 11_000,
          receivedAtMs: T0 + 11_500,
          metrics: { views: 10, likes: 1, comments: 0, shares: 0 },
        }),
      PostViewsError,
      'ACCOUNT_DISCONNECTED',
    )
  })

  it('enforces monotonicity policies and supports explicit counter corrections', () => {
    let state = setupTwoClients()
    state = ingestPostViewSnapshot(state, {
      clientId: 'client-alpha',
      accountId: 'acct-alpha-ig',
      platform: 'instagram',
      externalPostId: 'post-mono',
      capturedAtMs: T0 + 2_000,
      receivedAtMs: T0 + 2_100,
      metrics: { views: 1_000, likes: 100, comments: 10, shares: 5 },
    }).state

    // Default strict_views rejects lower views at later timestamp.
    expectErrorCode(
      () =>
        ingestPostViewSnapshot(state, {
          clientId: 'client-alpha',
          accountId: 'acct-alpha-ig',
          platform: 'instagram',
          externalPostId: 'post-mono',
          capturedAtMs: T0 + 4_000,
          receivedAtMs: T0 + 4_100,
          metrics: { views: 950, likes: 100, comments: 10, shares: 5 },
        }),
      PostViewsError,
      'NON_MONOTONIC_VIEWS',
    )

    // Default strict_views also rejects out-of-order backfill with higher views than a subsequent snapshot.
    expectErrorCode(
      () =>
        ingestPostViewSnapshot(state, {
          clientId: 'client-alpha',
          accountId: 'acct-alpha-ig',
          platform: 'instagram',
          externalPostId: 'post-mono',
          capturedAtMs: T0 + 1_000,
          receivedAtMs: T0 + 5_000,
          metrics: { views: 1_200, likes: 100, comments: 10, shares: 5 },
        }),
      PostViewsError,
      'NON_MONOTONIC_VIEWS',
    )

    // Under strict_all, a likes dip also fails closed.
    const strictAll: PostViewsPolicy = {
      monotonicityMode: 'strict_all',
      maxClockSkewMs: 0,
      defaultMaxStaleMs: DEFAULT_MAX_STALE_SYNC_MS,
    }
    expectErrorCode(
      () =>
        ingestPostViewSnapshot(
          state,
          {
            clientId: 'client-alpha',
            accountId: 'acct-alpha-ig',
            platform: 'instagram',
            externalPostId: 'post-mono',
            capturedAtMs: T0 + 4_000,
            receivedAtMs: T0 + 4_100,
            metrics: { views: 1_050, likes: 98, comments: 10, shares: 5 },
          },
          strictAll,
        ),
      PostViewsError,
      'NON_MONOTONIC_METRICS',
    )

    // Explicit allowCounterCorrection accepts platform fraud-purge adjustment and tags it.
    const corrected = ingestPostViewSnapshot(state, {
      clientId: 'client-alpha',
      accountId: 'acct-alpha-ig',
      platform: 'instagram',
      externalPostId: 'post-mono',
      capturedAtMs: T0 + 4_000,
      receivedAtMs: T0 + 4_100,
      metrics: { views: 920, likes: 95, comments: 10, shares: 5 },
      allowCounterCorrection: true,
    })
    expect(corrected.snapshot.correction).toBe(true)
    expect(corrected.snapshot.regressed).toBe(true)
  })

  it('computes exact period deltas over half-open [startMs, endMs) and client rollups', () => {
    let state = setupTwoClients()
    // Post 1: snapshots at T0+0h (100), T0+2h (450), T0+5h (900), T0+6h (1500 - at exact endMs boundary)
    state = ingestPostViewBatch(state, [
      {
        clientId: 'client-alpha',
        accountId: 'acct-alpha-ig',
        platform: 'instagram',
        externalPostId: 'post-1',
        capturedAtMs: T0,
        receivedAtMs: T0 + 100,
        metrics: { views: 100, likes: 10, comments: 2, shares: 1 },
      },
      {
        clientId: 'client-alpha',
        accountId: 'acct-alpha-ig',
        platform: 'instagram',
        externalPostId: 'post-1',
        capturedAtMs: T0 + 2 * HOUR_MS,
        receivedAtMs: T0 + 2 * HOUR_MS + 100,
        metrics: { views: 450, likes: 40, comments: 5, shares: 3 },
      },
      {
        clientId: 'client-alpha',
        accountId: 'acct-alpha-ig',
        platform: 'instagram',
        externalPostId: 'post-1',
        capturedAtMs: T0 + 5 * HOUR_MS,
        receivedAtMs: T0 + 5 * HOUR_MS + 100,
        metrics: { views: 900, likes: 85, comments: 9, shares: 6 },
      },
      {
        clientId: 'client-alpha',
        accountId: 'acct-alpha-ig',
        platform: 'instagram',
        externalPostId: 'post-1',
        capturedAtMs: T0 + 6 * HOUR_MS,
        receivedAtMs: T0 + 6 * HOUR_MS + 100,
        metrics: { views: 1_500, likes: 120, comments: 12, shares: 9 },
      },
      // Post 2 on TikTok: published inside [T0+1h, T0+6h), so baseline is zero_origin
      {
        clientId: 'client-alpha',
        accountId: 'acct-alpha-tt',
        platform: 'tiktok',
        externalPostId: 'post-2',
        publishedAtMs: T0 + HOUR_MS + 500,
        capturedAtMs: T0 + 3 * HOUR_MS,
        receivedAtMs: T0 + 3 * HOUR_MS + 100,
        metrics: { views: 2_000, likes: 200, comments: 20, shares: 15 },
      },
      // Post on Beta client must NEVER leak into Alpha's rollup
      {
        clientId: 'client-beta',
        accountId: 'acct-beta-ig',
        platform: 'instagram',
        externalPostId: 'beta-post-1',
        publishedAtMs: T0 + 2 * HOUR_MS,
        capturedAtMs: T0 + 3 * HOUR_MS,
        receivedAtMs: T0 + 3 * HOUR_MS + 100,
        metrics: { views: 99_999, likes: 9_999, comments: 999, shares: 99 },
      },
    ]).state

    // Window [T0+1h, T0+6h): post-1 prior baseline is T0 (100), ending is T0+5h (900); T0+6h is excluded!
    const d1 = computePostDelta(state, {
      clientId: 'client-alpha',
      accountId: 'acct-alpha-ig',
      platform: 'instagram',
      externalPostId: 'post-1',
      startMs: T0 + HOUR_MS,
      endMs: T0 + 6 * HOUR_MS,
    })
    expect(d1.baselineKind).toBe('prior_snapshot')
    expect(d1.observationCount).toBe(2)
    expect(d1.delta).toEqual({ views: 800, likes: 75, comments: 7, shares: 5 })

    // Window [T0, T0+6h): T0 is inclusive (inWindow[0]), no prior snapshot -> first_in_window (900 - 100 = 800)
    const d1First = computePostDelta(state, {
      clientId: 'client-alpha',
      accountId: 'acct-alpha-ig',
      platform: 'instagram',
      externalPostId: 'post-1',
      startMs: T0,
      endMs: T0 + 6 * HOUR_MS,
    })
    expect(d1First.baselineKind).toBe('first_in_window')
    expect(d1First.delta).toEqual({ views: 800, likes: 75, comments: 7, shares: 5 })

    // With prior_or_zero baselineMode on [T0, T0+6h): delta is full ending 900.
    const d1Zero = computePostDelta(state, {
      clientId: 'client-alpha',
      accountId: 'acct-alpha-ig',
      platform: 'instagram',
      externalPostId: 'post-1',
      startMs: T0,
      endMs: T0 + 6 * HOUR_MS,
      baselineMode: 'prior_or_zero',
    })
    expect(d1Zero.baselineKind).toBe('zero_origin')
    expect(d1Zero.delta).toEqual({ views: 900, likes: 85, comments: 9, shares: 6 })

    // Empty window yields zero delta
    const dEmpty = computePostDelta(state, {
      clientId: 'client-alpha',
      accountId: 'acct-alpha-ig',
      platform: 'instagram',
      externalPostId: 'post-1',
      startMs: T0 + 10 * HOUR_MS,
      endMs: T0 + 12 * HOUR_MS,
    })
    expect(dEmpty.observationCount).toBe(0)
    expect(dEmpty.baselineKind).toBe('none')
    expect(dEmpty.delta).toEqual({ views: 0, likes: 0, comments: 0, shares: 0 })

    // Client rollup combines post-1 (800) + post-2 (2000 from zero_origin) = 2800 views, excluding Beta
    const rollup = computeClientPeriodRollup(state, {
      clientId: 'client-alpha',
      startMs: T0 + HOUR_MS,
      endMs: T0 + 6 * HOUR_MS,
    })
    expect(rollup.postCount).toBe(2)
    expect(rollup.totals).toEqual({ views: 2_800, likes: 275, comments: 27, shares: 20 })

    // Invalid period throws
    expectErrorCode(
      () =>
        computePostDelta(state, {
          clientId: 'client-alpha',
          accountId: 'acct-alpha-ig',
          platform: 'instagram',
          externalPostId: 'post-1',
          startMs: T0 + HOUR_MS,
          endMs: T0 + HOUR_MS,
        }),
      PostViewsError,
      'INVALID_PERIOD',
    )
  })

  it('detects stale syncs accurately at exact deterministic clock boundaries', () => {
    let state = setupTwoClients()
    // acct-alpha-ig uses default 6h threshold; acct-alpha-tt has custom 2h threshold.
    state = recordAccountSync(state, {
      clientId: 'client-alpha',
      accountId: 'acct-alpha-ig',
      syncedAtMs: T0 + HOUR_MS,
    })

    // At T0 + 2h: acct-alpha-tt (never synced, connected at T0) has age === 2h (NOT stale yet).
    const atBoundary = detectStaleAccounts(state, {
      clientId: 'client-alpha',
      nowMs: T0 + 2 * HOUR_MS,
    })
    expect(atBoundary.map((a) => [a.accountId, a.isStale, a.neverSynced])).toEqual([
      ['acct-alpha-ig', false, false],
      ['acct-alpha-tt', false, true],
    ])

    // At T0 + 2h + 1ms: acct-alpha-tt flips stale, acct-alpha-ig stays fresh.
    const oneMsLater = detectStaleAccounts(state, {
      clientId: 'client-alpha',
      nowMs: T0 + 2 * HOUR_MS + 1,
    })
    expect(oneMsLater.map((a) => [a.accountId, a.isStale])).toEqual([
      ['acct-alpha-ig', false],
      ['acct-alpha-tt', true],
    ])

    // At T0 + 7h + 1ms: acct-alpha-ig (synced at T0+1h, age 6h+1ms > 6h) is now stale too.
    const sevenHoursLater = detectStaleAccounts(state, {
      clientId: 'client-alpha',
      nowMs: T0 + 7 * HOUR_MS + 1,
    })
    expect(sevenHoursLater.every((a) => a.isStale)).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// 2. CLIENT-DRIVE (Client-scoped media drive with safe paths & "new" inbox)
// ---------------------------------------------------------------------------
describe('client-drive unit (tenant isolation, path safety, SHA-256 dedupe, and "new" inbox)', () => {
  it('refuses path traversal, null bytes, backslashes, and absolute paths while normalizing valid paths', () => {
    expect(normalizeDrivePath('campaigns/2026/hero-cut.mp4')).toBe('campaigns/2026/hero-cut.mp4')
    expect(normalizeDrivePath('  campaigns//2026///hero (v1).mp4  ')).toBe('campaigns/2026/hero (v1).mp4')

    const unsafePaths = [
      '',
      '   ',
      '../secrets.txt',
      'campaigns/../../etc/passwd',
      './hero.mp4',
      'campaigns/./hero.mp4',
      '/etc/passwd',
      '~/private.mp4',
      'C:/Users/file.mp4',
      'C:\\Users\\file.mp4',
      'campaigns\\hero.mp4',
      'campaigns/hero\0.mp4',
      'campaigns/hero\n.mp4',
      'campaigns/%2e%2e/secret.mp4',
      'campaigns/folder/',
    ]
    for (const badPath of unsafePaths) {
      expectErrorCode(() => normalizeDrivePath(badPath), ClientDriveError, 'UNSAFE_PATH')
    }
  })

  it('validates MIME allowlist, file sizes, SHA-256 checksums, and storageRefs', () => {
    const state = emptyClientDriveState()
    const base = {
      id: 'itm-1',
      clientId: 'client-alpha',
      path: 'raw/clip.mp4',
      mimeType: 'video/mp4',
      byteLength: 1024,
      sha256: HASH_A,
      storageRef: 'drive/client-alpha/itm-1.mp4',
      uploadedBy: 'creator-1',
      uploadedAtMs: T0,
    }

    expectErrorCode(
      () => uploadDriveItem(state, { ...base, mimeType: 'application/x-msdownload' }),
      ClientDriveError,
      'INVALID_MIME',
    )
    expectErrorCode(
      () => uploadDriveItem(state, { ...base, byteLength: 0 }),
      ClientDriveError,
      'INVALID_FILE_SIZE',
    )
    expectErrorCode(
      () => uploadDriveItem(state, { ...base, byteLength: DEFAULT_MAX_DRIVE_FILE_BYTES + 1 }),
      ClientDriveError,
      'FILE_TOO_LARGE',
    )
    expectErrorCode(
      () => uploadDriveItem(state, { ...base, sha256: 'not-a-sha256' }),
      ClientDriveError,
      'INVALID_CHECKSUM',
    )
    expectErrorCode(
      () => uploadDriveItem(state, { ...base, storageRef: '../escape/file.mp4' }),
      ClientDriveError,
      'INVALID_STORAGE_REF',
    )
  })

  it('enforces strict clientId isolation (CROSS_CLIENT_DRIVE_FORBIDDEN) and never deduplicates across clients', () => {
    let state = emptyClientDriveState()
    const alphaUpload = uploadDriveItem(state, {
      id: 'itm-alpha-1',
      clientId: 'client-alpha',
      path: 'launch/teaser.mp4',
      mimeType: 'video/mp4',
      byteLength: 4_000_000,
      sha256: HASH_A,
      storageRef: 'drive/client-alpha/itm-alpha-1.mp4',
      uploadedBy: 'creator-a',
      uploadedAtMs: T0,
    })
    expect(alphaUpload.deduplicated).toBe(false)
    state = alphaUpload.state

    // Client B uploading the EXACT same SHA-256 gets its own isolated item (zero cross-client dedupe leak).
    const betaUpload = uploadDriveItem(state, {
      id: 'itm-beta-1',
      clientId: 'client-beta',
      path: 'launch/teaser.mp4',
      mimeType: 'video/mp4',
      byteLength: 4_000_000,
      sha256: HASH_A,
      storageRef: 'drive/client-beta/itm-beta-1.mp4',
      uploadedBy: 'creator-b',
      uploadedAtMs: T0 + 1_000,
    })
    expect(betaUpload.deduplicated).toBe(false)
    expect(betaUpload.item.id).toBe('itm-beta-1')
    expect(betaUpload.item.clientId).toBe('client-beta')
    state = betaUpload.state

    // Cross-client itemId collision, read, seen, archive, restore, and audit all fail closed.
    expectErrorCode(
      () =>
        uploadDriveItem(state, {
          id: 'itm-alpha-1',
          clientId: 'client-beta',
          path: 'other/file.mp4',
          mimeType: 'video/mp4',
          byteLength: 1000,
          sha256: HASH_B,
          storageRef: 'drive/client-beta/other.mp4',
          uploadedBy: 'creator-b',
          uploadedAtMs: T0 + 2_000,
        }),
      ClientDriveError,
      'CROSS_CLIENT_DRIVE_FORBIDDEN',
    )
    expectErrorCode(
      () => getDriveItem(state, { clientId: 'client-beta', itemId: 'itm-alpha-1' }),
      ClientDriveError,
      'CROSS_CLIENT_DRIVE_FORBIDDEN',
    )
    expectErrorCode(
      () =>
        markDriveItemSeen(state, {
          clientId: 'client-beta',
          itemId: 'itm-alpha-1',
          reviewerId: 'rev-b',
          seenAtMs: T0 + 2_000,
        }),
      ClientDriveError,
      'CROSS_CLIENT_DRIVE_FORBIDDEN',
    )
    expectErrorCode(
      () =>
        archiveDriveItem(state, {
          clientId: 'client-beta',
          itemId: 'itm-alpha-1',
          actorId: 'rev-b',
          archivedAtMs: T0 + 2_000,
        }),
      ClientDriveError,
      'CROSS_CLIENT_DRIVE_FORBIDDEN',
    )
    expectErrorCode(
      () => getDriveAudit(state, 'client-beta', 'itm-alpha-1'),
      ClientDriveError,
      'CROSS_CLIENT_DRIVE_FORBIDDEN',
    )

    // Listings strictly isolate client drives.
    expect(listDriveItems(state, { clientId: 'client-alpha' }).map((i) => i.id)).toEqual(['itm-alpha-1'])
    expect(listDriveItems(state, { clientId: 'client-beta' }).map((i) => i.id)).toEqual(['itm-beta-1'])
  })

  it('deduplicates active uploads by SHA-256 within the same client and allows re-upload after archiving', () => {
    let state = emptyClientDriveState()
    const first = uploadDriveItem(state, {
      id: 'itm-1',
      clientId: 'client-alpha',
      path: 'raw/a.mp4',
      mimeType: 'video/mp4',
      byteLength: 2_000_000,
      sha256: HASH_A,
      storageRef: 'drive/client-alpha/a.mp4',
      uploadedBy: 'creator-1',
      uploadedAtMs: T0,
    })
    state = first.state

    // Same SHA-256 at another path deduplicates to the existing active item.
    const dup = uploadDriveItem(state, {
      id: 'itm-2',
      clientId: 'client-alpha',
      path: 'raw/a-copy.mp4',
      mimeType: 'video/mp4',
      byteLength: 2_000_000,
      sha256: HASH_A,
      storageRef: 'drive/client-alpha/a-copy.mp4',
      uploadedBy: 'creator-1',
      uploadedAtMs: T0 + 5_000,
    })
    expect(dup.deduplicated).toBe(true)
    expect(dup.item.id).toBe('itm-1')
    expect(Object.keys(dup.state.items)).toEqual(['itm-1'])
    expect(dup.state.audit.at(-1)?.action).toBe('deduplicated_upload')
    state = dup.state

    // Different SHA-256 at same occupied active path throws PATH_ALREADY_EXISTS.
    expectErrorCode(
      () =>
        uploadDriveItem(state, {
          id: 'itm-3',
          clientId: 'client-alpha',
          path: 'raw/a.mp4',
          mimeType: 'video/mp4',
          byteLength: 2_500_000,
          sha256: HASH_B,
          storageRef: 'drive/client-alpha/b.mp4',
          uploadedBy: 'creator-1',
          uploadedAtMs: T0 + 6_000,
        }),
      ClientDriveError,
      'PATH_ALREADY_EXISTS',
    )

    // After archiving itm-1, re-uploading HASH_A creates a new active item.
    state = archiveDriveItem(state, {
      clientId: 'client-alpha',
      itemId: 'itm-1',
      actorId: 'editor-1',
      archivedAtMs: T0 + 10_000,
      reason: 'superseded',
    })
    const reupload = uploadDriveItem(state, {
      id: 'itm-4',
      clientId: 'client-alpha',
      path: 'raw/a.mp4',
      mimeType: 'video/mp4',
      byteLength: 2_000_000,
      sha256: HASH_A,
      storageRef: 'drive/client-alpha/a-v2.mp4',
      uploadedBy: 'creator-1',
      uploadedAtMs: T0 + 12_000,
    })
    expect(reupload.deduplicated).toBe(false)
    expect(reupload.item.id).toBe('itm-4')

    // Restoring itm-1 while itm-4 occupies raw/a.mp4 fails closed with PATH_ALREADY_EXISTS.
    expectErrorCode(
      () =>
        restoreDriveItem(reupload.state, {
          clientId: 'client-alpha',
          itemId: 'itm-1',
          actorId: 'editor-1',
          restoredAtMs: T0 + 15_000,
        }),
      ClientDriveError,
      'PATH_ALREADY_EXISTS',
    )
  })

  it('powers the first-class "new" inbox list with newest-first deterministic sorting, watermarks, seen receipts, and archive/restore', () => {
    let state = emptyClientDriveState()

    // Upload 4 items (two share an identical timestamp to test deterministic codepoint id tie-breaker).
    state = uploadDriveItem(state, {
      id: 'itm-old',
      clientId: 'client-alpha',
      path: 'photos/old.jpg',
      mimeType: 'image/jpeg',
      byteLength: 500_000,
      sha256: '1'.repeat(64),
      storageRef: 'drive/alpha/old.jpg',
      uploadedBy: 'u1',
      uploadedAtMs: T0 + 1_000,
    }).state
    state = uploadDriveItem(state, {
      id: 'itm-tie-b',
      clientId: 'client-alpha',
      path: 'videos/tie-b.mp4',
      mimeType: 'video/mp4',
      byteLength: 1_500_000,
      sha256: '2'.repeat(64),
      storageRef: 'drive/alpha/tie-b.mp4',
      uploadedBy: 'u1',
      uploadedAtMs: T0 + 3_000,
    }).state
    state = uploadDriveItem(state, {
      id: 'itm-tie-a',
      clientId: 'client-alpha',
      path: 'videos/tie-a.mp4',
      mimeType: 'video/mp4',
      byteLength: 1_600_000,
      sha256: '3'.repeat(64),
      storageRef: 'drive/alpha/tie-a.mp4',
      uploadedBy: 'u1',
      uploadedAtMs: T0 + 3_000,
    }).state
    state = uploadDriveItem(state, {
      id: 'itm-newest',
      clientId: 'client-alpha',
      path: 'videos/newest.mp4',
      mimeType: 'video/mp4',
      byteLength: 2_000_000,
      sha256: '4'.repeat(64),
      storageRef: 'drive/alpha/newest.mp4',
      uploadedBy: 'u1',
      uploadedAtMs: T0 + 5_000,
    }).state

    // Newest-first with deterministic id tie-break ('itm-tie-a' before 'itm-tie-b').
    expect(listNewDriveItems(state, { clientId: 'client-alpha' }).map((i) => i.id)).toEqual([
      'itm-newest',
      'itm-tie-a',
      'itm-tie-b',
      'itm-old',
    ])

    // Filter by pathPrefix and mimePrefix.
    expect(
      listNewDriveItems(state, { clientId: 'client-alpha', pathPrefix: 'videos', mimePrefix: 'video/' }).map((i) => i.id),
    ).toEqual(['itm-newest', 'itm-tie-a', 'itm-tie-b'])

    // Reviewer 1 marks itm-old and itm-newest as seen.
    state = markDriveItemSeen(state, {
      clientId: 'client-alpha',
      itemId: 'itm-old',
      reviewerId: 'rev-1',
      seenAtMs: T0 + 6_000,
      note: 'approved photo',
    })
    state = markDriveItemSeen(state, {
      clientId: 'client-alpha',
      itemId: 'itm-newest',
      reviewerId: 'rev-1',
      seenAtMs: T0 + 6_500,
    })

    // Without watermark, global "new" list shows only unreviewed items (itm-tie-a, itm-tie-b).
    expect(listNewDriveItems(state, { clientId: 'client-alpha' }).map((i) => i.id)).toEqual([
      'itm-tie-a',
      'itm-tie-b',
    ])

    // Reviewer 2 has watermark at T0 + 2_000:
    // - itm-newest (uploaded T0+5_000 > watermark, not seen by rev-2) IS in rev-2's "new" list!
    // - itm-tie-a & itm-tie-b (unreviewed & after watermark) ARE in rev-2's "new" list!
    // - itm-old (uploaded T0+1_000 <= watermark AND already reviewed) is NOT in rev-2's "new" list!
    state = advanceReviewerWatermark(state, {
      clientId: 'client-alpha',
      reviewerId: 'rev-2',
      watermarkMs: T0 + 2_000,
      updatedAtMs: T0 + 7_000,
    })
    expect(getReviewerWatermark(state, 'client-alpha', 'rev-2')?.watermarkMs).toBe(T0 + 2_000)
    expect(
      listNewDriveItems(state, { clientId: 'client-alpha', reviewerId: 'rev-2' }).map((i) => i.id),
    ).toEqual(['itm-newest', 'itm-tie-a', 'itm-tie-b'])

    // Reviewer 1 already saw itm-newest, so even with watermark T0+2_000 itm-newest stays cleared for rev-1.
    expect(
      listNewDriveItems(state, {
        clientId: 'client-alpha',
        reviewerId: 'rev-1',
        sinceWatermarkMs: T0 + 2_000,
      }).map((i) => i.id),
    ).toEqual(['itm-tie-a', 'itm-tie-b'])

    // Watermark cannot move backward.
    expectErrorCode(
      () =>
        advanceReviewerWatermark(state, {
          clientId: 'client-alpha',
          reviewerId: 'rev-2',
          watermarkMs: T0 + 1_500,
          updatedAtMs: T0 + 7_500,
        }),
      ClientDriveError,
      'WATERMARK_REGRESSION',
    )

    // Archive itm-tie-a -> disappears from "new"; cannot be marked seen while archived; restore brings it back as 'new'.
    state = archiveDriveItem(state, {
      clientId: 'client-alpha',
      itemId: 'itm-tie-a',
      actorId: 'rev-1',
      archivedAtMs: T0 + 8_000,
      reason: 'hold',
    })
    expect(listNewDriveItems(state, { clientId: 'client-alpha' }).map((i) => i.id)).toEqual(['itm-tie-b'])
    expectErrorCode(
      () =>
        markDriveItemSeen(state, {
          clientId: 'client-alpha',
          itemId: 'itm-tie-a',
          reviewerId: 'rev-1',
          seenAtMs: T0 + 8_500,
        }),
      ClientDriveError,
      'INVALID_STATE_TRANSITION',
    )

    state = restoreDriveItem(state, {
      clientId: 'client-alpha',
      itemId: 'itm-tie-a',
      actorId: 'rev-1',
      restoredAtMs: T0 + 9_000,
    })
    expect(getDriveItem(state, { clientId: 'client-alpha', itemId: 'itm-tie-a' }).status).toBe('new')
    expect(listNewDriveItems(state, { clientId: 'client-alpha' }).map((i) => i.id)).toEqual([
      'itm-tie-a',
      'itm-tie-b',
    ])

    // Archive & restore a previously reviewed item preserves 'reviewed' status.
    state = archiveDriveItem(state, {
      clientId: 'client-alpha',
      itemId: 'itm-old',
      actorId: 'rev-1',
      archivedAtMs: T0 + 9_100,
    })
    state = restoreDriveItem(state, {
      clientId: 'client-alpha',
      itemId: 'itm-old',
      actorId: 'rev-1',
      restoredAtMs: T0 + 9_200,
    })
    expect(getDriveItem(state, { clientId: 'client-alpha', itemId: 'itm-old' }).status).toBe('reviewed')
    expect(getDriveAudit(state, 'client-alpha', 'itm-old').map((e) => e.action)).toEqual([
      'uploaded',
      'seen',
      'archived',
      'restored',
    ])
  })
})
