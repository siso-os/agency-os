// Comprehensive unit, boundary, tenant-isolation, idempotency, rate-limit, and planted-fault tests
// for the pure workspace domain units: targets (Track 2b #7) and room-automations (Track 2b #8).
import { describe, expect, it } from 'vitest'
import {
  ALL_EXCLUSION_REASONS,
  TargetError,
  daysInCalendarMonth,
  defineMonthlyTarget,
  emptyTargetsState,
  evaluateClientMonth,
  evaluateMonthlyTarget,
  evaluateTargetProgress,
  getMonthlyTarget,
  listTargets,
  resolveMonthWindow,
  updateMonthlyTarget,
  type ContentPostCandidate,
} from '../workspace/src/targets/index.ts'
import {
  ONE_HOUR_MS,
  RoomAutomationError,
  createRoomAutomation,
  disableRoomAutomation,
  emptyRoomAutomationsState,
  enableRoomAutomation,
  executeRoomAutomation,
  getClientRoom,
  getRoomAutomation,
  inspectRuleRateLimit,
  listRoomMessages,
  registerClientRoom,
  setClientRoomStatus,
  type RoomAutomationsState,
} from '../workspace/src/room-automations/index.ts'

// ---------------------------------------------------------------------------
// 1. TARGETS UNIT (Track 2b #7 — Monthly Content Targets)
// ---------------------------------------------------------------------------
describe('targets unit (monthly content targets counting verified real published posts only)', () => {
  const MARCH_START = Date.UTC(2026, 2, 1, 0, 0, 0, 0)
  const MARCH_MID = Date.UTC(2026, 2, 16, 12, 0, 0, 0)
  const MARCH_END = Date.UTC(2026, 3, 1, 0, 0, 0, 0)

  function makePost(overrides: Partial<ContentPostCandidate> = {}): ContentPostCandidate {
    return {
      id: 'post-001',
      clientId: 'client-northstar',
      channelId: 'ch-social-main',
      platform: 'instagram',
      contentKind: 'reel',
      status: 'published',
      verified: true,
      externalPostId: 'ext-1001',
      externalUrl: 'https://social.example/reel/ext-1001',
      publishedAtMs: Date.UTC(2026, 2, 5, 10, 0, 0, 0),
      ...overrides,
    }
  }

  function makeBaseTargetsState() {
    return defineMonthlyTarget(emptyTargetsState(), {
      id: 'tgt-ns-2026-03',
      clientId: 'client-northstar',
      channelId: 'ch-social-main',
      month: '2026-03',
      timeZone: 'UTC',
      targetCount: 10,
      allowedPlatforms: ['instagram', 'youtube'],
      allowedContentKinds: ['reel', 'short'],
      label: 'March Short-Form Target',
      nowMs: MARCH_START,
      createdBy: 'owner-alex',
    })
  }

  it('counts verified real published posts and computes exact integer progress and basis points', () => {
    const state = makeBaseTargetsState()
    const posts: ContentPostCandidate[] = [
      makePost({ id: 'p-1', externalPostId: 'ig-1', externalUrl: 'https://social.example/p/1', publishedAtMs: Date.UTC(2026, 2, 2, 9, 0, 0) }),
      makePost({ id: 'p-2', platform: 'YouTube', contentKind: 'SHORT', externalPostId: 'yt-2', externalUrl: 'https://video.example/s/2', publishedAtMs: Date.UTC(2026, 2, 4, 9, 0, 0) }),
      makePost({ id: 'p-3', externalPostId: 'ig-3', externalUrl: 'https://social.example/p/3', publishedAtMs: Date.UTC(2026, 2, 10, 9, 0, 0) }),
    ]

    const report = evaluateMonthlyTarget(state, 'tgt-ns-2026-03', posts, MARCH_MID)
    expect(report.counted).toBe(3)
    expect(report.target).toBe(10)
    expect(report.remaining).toBe(7)
    expect(report.surplus).toBe(0)
    expect(report.met).toBe(false)
    expect(report.completionBps).toBe(3_000)
    expect(report.countedPosts).toHaveLength(3)
    expect(report.excludedPosts).toHaveLength(0)
    expect(report.countedPosts[1]?.platform).toBe('youtube')
    expect(report.countedPosts[1]?.contentKind).toBe('short')
    expect(report.monthStartMs).toBe(MARCH_START)
    expect(report.monthEndMs).toBe(MARCH_END)
  })

  it('enforces exact 1ms half-open [monthStartMs, monthEndMs) boundaries in UTC and leap-year months', () => {
    const state = makeBaseTargetsState()
    const posts: ContentPostCandidate[] = [
      makePost({ id: 'before-1ms', externalPostId: 'ext-before', publishedAtMs: MARCH_START - 1 }),
      makePost({ id: 'exact-start', externalPostId: 'ext-start', publishedAtMs: MARCH_START }),
      makePost({ id: 'exact-last-ms', externalPostId: 'ext-last', publishedAtMs: MARCH_END - 1 }),
      makePost({ id: 'exact-end-ms', externalPostId: 'ext-end', publishedAtMs: MARCH_END }),
    ]

    const report = evaluateMonthlyTarget(state, 'tgt-ns-2026-03', posts, MARCH_END + 10_000)
    expect(report.countedPosts.map((p) => p.id)).toEqual(['exact-start', 'exact-last-ms'])
    expect(report.excludedPosts.map((e) => [e.postId, e.reason])).toEqual([
      ['before-1ms', 'OUT_OF_WINDOW_BEFORE'],
      ['exact-end-ms', 'OUT_OF_WINDOW_AFTER'],
    ])
    expect(report.countedPosts.length + report.excludedPosts.length).toBe(posts.length)

    // Leap year vs non-leap year February and December year rollover.
    const feb2024 = resolveMonthWindow('2024-02', 'UTC')
    expect(feb2024.daysInMonth).toBe(29)
    expect(feb2024.endMs - feb2024.startMs).toBe(29 * 86_400_000)

    const feb2026 = resolveMonthWindow('2026-02', 'UTC')
    expect(feb2026.daysInMonth).toBe(28)
    expect(feb2026.endMs - feb2026.startMs).toBe(28 * 86_400_000)

    const dec2026 = resolveMonthWindow('2026-12', 'UTC')
    expect(dec2026.startMs).toBe(Date.UTC(2026, 11, 1, 0, 0, 0))
    expect(dec2026.endMs).toBe(Date.UTC(2027, 0, 1, 0, 0, 0))
    expect(daysInCalendarMonth(2026, 12)).toBe(31)
  })

  it('computes exact timezone-aware month boundaries across DST transitions (America/New_York and Asia/Tokyo)', () => {
    // 2026-03 in America/New_York: March 1 is EST (UTC-5), April 1 is EDT (UTC-4) -> 743 hours.
    const nyWindow = resolveMonthWindow('2026-03', 'America/New_York')
    expect(nyWindow.startMs).toBe(Date.UTC(2026, 2, 1, 5, 0, 0, 0))
    expect(nyWindow.endMs).toBe(Date.UTC(2026, 3, 1, 4, 0, 0, 0))
    expect(nyWindow.durationMs).toBe((31 * 24 - 1) * 3_600_000)

    const state = defineMonthlyTarget(emptyTargetsState(), {
      id: 'tgt-ny-2026-03',
      clientId: 'client-northstar',
      channelId: 'ch-ny',
      month: '2026-03',
      timeZone: 'America/New_York',
      targetCount: 5,
      nowMs: nyWindow.startMs,
      createdBy: 'owner-alex',
    })

    const report = evaluateMonthlyTarget(
      state,
      'tgt-ny-2026-03',
      [
        makePost({ id: 'ny-before', channelId: 'ch-ny', externalPostId: 'e1', publishedAtMs: nyWindow.startMs - 1 }),
        makePost({ id: 'ny-first', channelId: 'ch-ny', externalPostId: 'e2', publishedAtMs: nyWindow.startMs }),
        makePost({ id: 'ny-last', channelId: 'ch-ny', externalPostId: 'e3', publishedAtMs: nyWindow.endMs - 1 }),
        makePost({ id: 'ny-after', channelId: 'ch-ny', externalPostId: 'e4', publishedAtMs: nyWindow.endMs }),
      ],
      nyWindow.endMs + 1_000,
    )
    expect(report.countedPosts.map((p) => p.id)).toEqual(['ny-first', 'ny-last'])
    expect(report.excludedPosts.map((e) => [e.postId, e.reason])).toEqual([
      ['ny-before', 'OUT_OF_WINDOW_BEFORE'],
      ['ny-after', 'OUT_OF_WINDOW_AFTER'],
    ])

    // Asia/Tokyo (UTC+9): 2026-03 starts 2026-02-28T15:00:00Z, ends 2026-03-31T15:00:00Z.
    const tokyoWindow = resolveMonthWindow('2026-03', 'Asia/Tokyo')
    expect(tokyoWindow.startMs).toBe(Date.UTC(2026, 1, 28, 15, 0, 0, 0))
    expect(tokyoWindow.endMs).toBe(Date.UTC(2026, 2, 31, 15, 0, 0, 0))
  })

  it('explicitly excludes drafts, deleted/retracted, unverified, future, cross-client, and disallowed posts with zero silent drops', () => {
    const state = makeBaseTargetsState()
    const posts: ContentPostCandidate[] = [
      makePost({ id: 'good-1', externalPostId: 'ext-good-1' }),
      makePost({ id: 'draft-1', externalPostId: 'ext-d1', status: 'draft' }),
      makePost({ id: 'sched-1', externalPostId: 'ext-s1', status: 'scheduled' }),
      makePost({ id: 'pending-1', externalPostId: 'ext-p1', status: 'in_review' }),
      makePost({ id: 'deleted-status', externalPostId: 'ext-del1', status: 'deleted' }),
      makePost({ id: 'retracted-status', externalPostId: 'ext-ret1', status: 'retracted' }),
      makePost({ id: 'deleted-flag', externalPostId: 'ext-del2', status: 'published', deletedAtMs: Date.UTC(2026, 2, 6) }),
      makePost({ id: 'retracted-flag', externalPostId: 'ext-ret2', status: 'published', retracted: true }),
      makePost({ id: 'unverified-1', externalPostId: 'ext-unv1', verified: false }),
      makePost({ id: 'no-ext-id', externalPostId: '   ' }),
      makePost({ id: 'bad-url-http', externalPostId: 'ext-http', externalUrl: 'http://social.example/reel/1' }),
      makePost({ id: 'bad-url-js', externalPostId: 'ext-js', externalUrl: 'javascript:alert(1)' }),
      makePost({ id: 'other-client', clientId: 'client-meridian', externalPostId: 'ext-other-c' }),
      makePost({ id: 'other-channel', channelId: 'ch-other', externalPostId: 'ext-other-ch' }),
      makePost({ id: 'wrong-platform', platform: 'tiktok', externalPostId: 'ext-tt' }),
      makePost({ id: 'wrong-kind', contentKind: 'story', externalPostId: 'ext-story' }),
      makePost({ id: 'future-post', externalPostId: 'ext-future', publishedAtMs: MARCH_MID + 1 }),
      makePost({ id: 'bad-ts', externalPostId: 'ext-badts', publishedAtMs: null }),
    ]

    const report = evaluateMonthlyTarget(state, 'tgt-ns-2026-03', posts, MARCH_MID)
    expect(report.counted).toBe(1)
    expect(report.countedPosts.map((p) => p.id)).toEqual(['good-1'])
    expect(report.countedPosts.length + report.excludedPosts.length).toBe(posts.length)

    const byPost = new Map(report.excludedPosts.map((e) => [e.postId, e.reason]))
    expect(byPost.get('draft-1')).toBe('NOT_PUBLISHED_DRAFT')
    expect(byPost.get('sched-1')).toBe('NOT_PUBLISHED_SCHEDULED')
    expect(byPost.get('pending-1')).toBe('NOT_PUBLISHED_PENDING')
    expect(byPost.get('deleted-status')).toBe('POST_DELETED_OR_RETRACTED')
    expect(byPost.get('retracted-status')).toBe('POST_DELETED_OR_RETRACTED')
    expect(byPost.get('deleted-flag')).toBe('POST_DELETED_OR_RETRACTED')
    expect(byPost.get('retracted-flag')).toBe('POST_DELETED_OR_RETRACTED')
    expect(byPost.get('unverified-1')).toBe('POST_NOT_VERIFIED')
    expect(byPost.get('no-ext-id')).toBe('MISSING_EXTERNAL_POST_ID')
    expect(byPost.get('bad-url-http')).toBe('INVALID_EXTERNAL_URL')
    expect(byPost.get('bad-url-js')).toBe('INVALID_EXTERNAL_URL')
    expect(byPost.get('other-client')).toBe('CLIENT_MISMATCH')
    expect(byPost.get('other-channel')).toBe('CHANNEL_MISMATCH')
    expect(byPost.get('wrong-platform')).toBe('PLATFORM_NOT_ALLOWED')
    expect(byPost.get('wrong-kind')).toBe('CONTENT_KIND_NOT_ALLOWED')
    expect(byPost.get('future-post')).toBe('FUTURE_PUBLISHED_AT')
    expect(byPost.get('bad-ts')).toBe('INVALID_PUBLISHED_AT')

    // Sum of exclusionCounts equals excludedPosts.length across every defined reason.
    const totalReasons = ALL_EXCLUSION_REASONS.reduce(
      (sum, reason) => sum + report.exclusionCounts[reason],
      0,
    )
    expect(totalReasons).toBe(report.excludedPosts.length)
  })

  it('deduplicates (platform, externalPostId) and internal post.id without letting prior drafts poison real posts', () => {
    const state = makeBaseTargetsState()
    const posts: ContentPostCandidate[] = [
      // Prior draft sharing externalPostId must NOT poison the real published record below.
      makePost({ id: 'draft-pre', status: 'draft', externalPostId: 'ig-shared' }),
      makePost({ id: 'pub-first', platform: 'instagram', externalPostId: 'ig-shared' }),
      makePost({ id: 'pub-dup-ext', platform: 'INSTAGRAM', externalPostId: '  ig-shared  ' }),
      makePost({ id: 'pub-first', platform: 'youtube', contentKind: 'short', externalPostId: 'yt-other' }),
      // Same externalPostId on a DIFFERENT platform IS a distinct post and counts.
      makePost({ id: 'pub-diff-plat', platform: 'youtube', contentKind: 'short', externalPostId: 'ig-shared' }),
    ]

    const report = evaluateMonthlyTarget(state, 'tgt-ns-2026-03', posts, MARCH_MID)
    expect(report.countedPosts.map((p) => p.id)).toEqual(['pub-first', 'pub-diff-plat'])
    expect(report.excludedPosts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ postId: 'draft-pre', reason: 'NOT_PUBLISHED_DRAFT' }),
        expect.objectContaining({
          postId: 'pub-dup-ext',
          reason: 'DUPLICATE_EXTERNAL_POST',
          duplicateOfPostId: 'pub-first',
        }),
        expect.objectContaining({
          postId: 'pub-first',
          reason: 'DUPLICATE_POST_ID',
          duplicateOfPostId: 'pub-first',
        }),
      ]),
    )
  })

  it('never rounds completionBps up to 10000 before target is met and computes deterministic daily pacing across phases', () => {
    // 9999 / 10000 -> completionBps must floor to 9999, never 10000.
    const bigState = defineMonthlyTarget(emptyTargetsState(), {
      id: 'tgt-floor-check',
      clientId: 'client-northstar',
      channelId: 'ch-bulk',
      month: '2026-04',
      targetCount: 10_000,
      nowMs: Date.UTC(2026, 3, 1),
      createdBy: 'owner-alex',
    })
    const bigTarget = getMonthlyTarget(bigState, 'tgt-floor-check')
    const nineNineNineNine: ContentPostCandidate[] = Array.from({ length: 9_999 }, (_, i) =>
      makePost({
        id: `bulk-${i}`,
        channelId: 'ch-bulk',
        externalPostId: `ext-bulk-${i}`,
        externalUrl: `https://social.example/p/${i}`,
        publishedAtMs: Date.UTC(2026, 3, 1, 1, 0, 0) + i,
      }),
    )
    const almostDone = evaluateTargetProgress(bigTarget, nineNineNineNine, Date.UTC(2026, 3, 29))
    expect(almostDone.met).toBe(false)
    expect(almostDone.remaining).toBe(1)
    expect(almostDone.completionBps).toBe(9_999)

    // Pacing lifecycle for a 30-day month (April 2026) with target 10.
    const aprStart = Date.UTC(2026, 3, 1, 0, 0, 0)
    const aprMid = Date.UTC(2026, 3, 16, 0, 0, 0) // exactly 15 of 30 days elapsed -> expected 5
    const aprEnd = Date.UTC(2026, 4, 1, 0, 0, 0)
    const aprState = defineMonthlyTarget(emptyTargetsState(), {
      id: 'tgt-apr',
      clientId: 'client-northstar',
      channelId: 'ch-social-main',
      month: '2026-04',
      targetCount: 10,
      nowMs: aprStart,
      createdBy: 'owner-alex',
    })
    const makeAprPosts = (count: number) =>
      Array.from({ length: count }, (_, i) =>
        makePost({
          id: `apr-${i}`,
          externalPostId: `apr-ext-${i}`,
          publishedAtMs: aprStart + (i + 1) * 60_000,
        }),
      )

    // Before start
    const notStarted = evaluateMonthlyTarget(aprState, 'tgt-apr', [], aprStart - 1)
    expect(notStarted.pacing.phase).toBe('not_started')
    expect(notStarted.pacing.status).toBe('not_started')
    expect(notStarted.pacing.expectedCountByNow).toBe(0)

    // First millisecond of month: 0 counted vs 0 expected -> on_track (not falsely behind)
    const startMoment = evaluateMonthlyTarget(aprState, 'tgt-apr', [], aprStart)
    expect(startMoment.pacing.phase).toBe('active')
    expect(startMoment.pacing.status).toBe('on_track')
    expect(startMoment.pacing.expectedCountByNow).toBe(0)

    // Mid-month: expectedCountByNow === 5
    const behind = evaluateMonthlyTarget(aprState, 'tgt-apr', makeAprPosts(4), aprMid)
    expect(behind.pacing.expectedCountByNow).toBe(5)
    expect(behind.pacing.status).toBe('behind')
    expect(behind.pacing.varianceCount).toBe(-1)
    expect(behind.pacing.elapsedBps).toBe(5_000)
    expect(behind.pacing.daysElapsed).toBe(15)
    expect(behind.pacing.daysRemaining).toBe(15)
    expect(behind.pacing.minPostsPerRemainingDay).toBe(1) // ceil(6 / 15) = 1

    const onTrack = evaluateMonthlyTarget(aprState, 'tgt-apr', makeAprPosts(5), aprMid)
    expect(onTrack.pacing.status).toBe('on_track')

    const ahead = evaluateMonthlyTarget(aprState, 'tgt-apr', makeAprPosts(7), aprMid)
    expect(ahead.pacing.status).toBe('ahead')
    expect(ahead.pacing.varianceCount).toBe(2)

    const metEarly = evaluateMonthlyTarget(aprState, 'tgt-apr', makeAprPosts(12), aprMid)
    expect(metEarly.met).toBe(true)
    expect(metEarly.remaining).toBe(0)
    expect(metEarly.surplus).toBe(2)
    expect(metEarly.completionBps).toBe(12_000)
    expect(metEarly.pacing.status).toBe('met')
    expect(metEarly.pacing.minPostsPerRemainingDay).toBe(0)

    // Closed month: missed vs met
    const missed = evaluateMonthlyTarget(aprState, 'tgt-apr', makeAprPosts(9), aprEnd)
    expect(missed.pacing.phase).toBe('closed')
    expect(missed.pacing.status).toBe('missed')
    expect(missed.pacing.minPostsPerRemainingDay).toBe(0)

    const metClosed = evaluateMonthlyTarget(aprState, 'tgt-apr', makeAprPosts(10), aprEnd)
    expect(metClosed.pacing.phase).toBe('closed')
    expect(metClosed.pacing.status).toBe('met')
  })

  it('supports target updates, client-month rollups, and fails closed on invalid config', () => {
    let state = makeBaseTargetsState()
    state = defineMonthlyTarget(state, {
      id: 'tgt-ns-2026-03-blog',
      clientId: 'client-northstar',
      channelId: 'ch-editorial',
      month: '2026-03',
      targetCount: 4,
      nowMs: MARCH_START,
      createdBy: 'owner-alex',
    })
    state = updateMonthlyTarget(state, {
      targetId: 'tgt-ns-2026-03',
      targetCount: 6,
      nowMs: MARCH_START + 1_000,
      updatedBy: 'owner-alex',
    })

    expect(listTargets(state, { clientId: 'client-northstar', month: '2026-03' })).toHaveLength(2)

    const summary = evaluateClientMonth(
      state,
      'client-northstar',
      '2026-03',
      [
        ...Array.from({ length: 6 }, (_, i) =>
          makePost({ id: `s-${i}`, externalPostId: `s-ext-${i}`, publishedAtMs: MARCH_START + i * 1_000 }),
        ),
        makePost({
          id: 'b-1',
          channelId: 'ch-editorial',
          platform: 'blog',
          contentKind: 'article',
          externalPostId: 'art-1',
          publishedAtMs: MARCH_START + 5_000,
        }),
      ],
      MARCH_MID,
    )
    expect(summary.totalTargets).toBe(2)
    expect(summary.targetsMet).toBe(1)
    expect(summary.totalCounted).toBe(7)
    expect(summary.totalTargetCount).toBe(10)
    expect(summary.totalRemaining).toBe(3)
    expect(summary.overallCompletionBps).toBe(7_000)

    // Invalid config guards
    expect(() =>
      defineMonthlyTarget(state, {
        id: 'tgt-dup-scope',
        clientId: 'client-northstar',
        channelId: 'ch-social-main',
        month: '2026-03',
        targetCount: 5,
        nowMs: MARCH_START,
        createdBy: 'owner-alex',
      }),
    ).toThrowError(TargetError)

    expect(() =>
      defineMonthlyTarget(emptyTargetsState(), {
        id: 'tgt-zero',
        clientId: 'client-northstar',
        channelId: 'ch-1',
        month: '2026-03',
        targetCount: 0,
        nowMs: MARCH_START,
        createdBy: 'owner-alex',
      }),
    ).toThrow(/INVALID_TARGET_COUNT|safe integer/)

    expect(() => resolveMonthWindow('2026-13', 'UTC')).toThrowError(TargetError)
    expect(() => resolveMonthWindow('2026-03', 'Mars/Olympus_Mons')).toThrowError(TargetError)
    expect(() =>
      defineMonthlyTarget(emptyTargetsState(), {
        id: 'tgt-empty-filter',
        clientId: 'client-northstar',
        channelId: 'ch-1',
        month: '2026-03',
        targetCount: 5,
        allowedPlatforms: [],
        nowMs: MARCH_START,
        createdBy: 'owner-alex',
      }),
    ).toThrowError(TargetError)
  })

  it('planted-fault checks: poisoning any verification/scope/window field immediately drops counted from 1 to 0', () => {
    const state = makeBaseTargetsState()
    const valid = makePost({ id: 'baseline', externalPostId: 'ext-base', publishedAtMs: MARCH_START + 1_000 })
    expect(evaluateMonthlyTarget(state, 'tgt-ns-2026-03', [valid], MARCH_MID).counted).toBe(1)

    const plantedFaults: Array<[Partial<ContentPostCandidate>, string]> = [
      [{ status: 'draft' }, 'NOT_PUBLISHED_DRAFT'],
      [{ verified: false }, 'POST_NOT_VERIFIED'],
      [{ retracted: true }, 'POST_DELETED_OR_RETRACTED'],
      [{ clientId: 'client-other' }, 'CLIENT_MISMATCH'],
      [{ channelId: 'ch-other' }, 'CHANNEL_MISMATCH'],
      [{ externalPostId: '' }, 'MISSING_EXTERNAL_POST_ID'],
      [{ externalUrl: 'ftp://social.example/post/1' }, 'INVALID_EXTERNAL_URL'],
      [{ publishedAtMs: MARCH_START - 1 }, 'OUT_OF_WINDOW_BEFORE'],
      [{ publishedAtMs: MARCH_END }, 'OUT_OF_WINDOW_AFTER'],
      [{ publishedAtMs: MARCH_MID + 1 }, 'FUTURE_PUBLISHED_AT'],
    ]

    for (const [mutation, expectedReason] of plantedFaults) {
      const res = evaluateMonthlyTarget(state, 'tgt-ns-2026-03', [{ ...valid, ...mutation }], MARCH_MID)
      expect(res.counted).toBe(0)
      expect(res.excludedPosts).toHaveLength(1)
      expect(res.excludedPosts[0]?.reason).toBe(expectedReason)
    }
  })
})

// ---------------------------------------------------------------------------
// 2. ROOM-AUTOMATIONS UNIT (Track 2b #8 — Client-Scoped Room Automations)
// ---------------------------------------------------------------------------
describe('room-automations unit (client-scoped automations writing strictly inside client room)', () => {
  const T0 = 1_700_000_000_000

  function makeBaseAutomationState(overrides?: {
    maxWritesPerHour?: number
    maxPayloadBytes?: number
    maxFields?: number
  }): RoomAutomationsState {
    let state = emptyRoomAutomationsState()
    state = registerClientRoom(state, {
      id: 'room-northstar-ops',
      clientId: 'client-northstar',
      name: 'Northstar Ops Room',
      nowMs: T0,
    })
    state = registerClientRoom(state, {
      id: 'room-northstar-vip',
      clientId: 'client-northstar',
      name: 'Northstar VIP Room',
      nowMs: T0 + 1,
    })
    state = registerClientRoom(state, {
      id: 'room-meridian-ops',
      clientId: 'client-meridian',
      name: 'Meridian Ops Room',
      nowMs: T0 + 2,
    })
    state = createRoomAutomation(state, {
      id: 'rule-ns-target-alert',
      clientId: 'client-northstar',
      roomId: 'room-northstar-ops',
      name: 'Northstar Target Alert',
      triggerKind: 'target_met',
      maxWritesPerHour: overrides?.maxWritesPerHour ?? 3,
      maxPayloadBytes: overrides?.maxPayloadBytes ?? 1_024,
      maxFields: overrides?.maxFields ?? 5,
      nowMs: T0 + 10,
      createdBy: 'owner-alex',
    })
    state = createRoomAutomation(state, {
      id: 'rule-md-target-alert',
      clientId: 'client-meridian',
      roomId: 'room-meridian-ops',
      name: 'Meridian Target Alert',
      triggerKind: 'target_met',
      maxWritesPerHour: 2,
      nowMs: T0 + 11,
      createdBy: 'owner-sam',
    })
    return state
  }

  it('writes live room message strictly inside the bound client room with full receipt and audit trail', () => {
    const state = makeBaseAutomationState()
    const res = executeRoomAutomation(state, {
      ruleId: 'rule-ns-target-alert',
      idempotencyKey: 'idem-001',
      event: {
        id: 'evt-001',
        clientId: 'client-northstar',
        kind: 'target_met',
        occurredAtMs: T0 + 1_000,
      },
      payload: {
        body: '  Target reached: 10/10 verified posts published.  ',
        metadata: { month: '2026-03', counted: 10, met: true },
      },
      nowMs: T0 + 1_000,
    })

    expect(res.ok).toBe(true)
    if (!res.ok) return

    expect(res.receipt.mode).toBe('live')
    expect(res.receipt.written).toBe(true)
    expect(res.receipt.replayed).toBe(false)
    expect(res.receipt.messageId).toBe('rmsg-000001')
    expect(res.receipt.clientId).toBe('client-northstar')
    expect(res.receipt.roomId).toBe('room-northstar-ops')
    expect(res.receipt.rateLimit.usedInWindow).toBe(1)
    expect(res.receipt.rateLimit.remaining).toBe(2)

    expect(res.message).not.toBeNull()
    expect(res.message?.body).toBe('Target reached: 10/10 verified posts published.')
    expect(res.message?.metadata).toEqual({ month: '2026-03', counted: 10, met: true })

    expect(listRoomMessages(res.state, 'client-northstar', 'room-northstar-ops')).toHaveLength(1)
    expect(listRoomMessages(res.state, 'client-meridian', 'room-meridian-ops')).toHaveLength(0)
    expect(res.state.audit.at(-1)).toMatchObject({
      kind: 'write_committed',
      ruleId: 'rule-ns-target-alert',
      clientId: 'client-northstar',
      roomId: 'room-northstar-ops',
    })
  })

  it('fails closed on cross-client room escape at creation, execution, tampered state, and read time', () => {
    const state = makeBaseAutomationState()

    // 1. Creation refusal when client tries to bind to another client's room.
    expect(() =>
      createRoomAutomation(state, {
        id: 'rule-escape-create',
        clientId: 'client-northstar',
        roomId: 'room-meridian-ops',
        name: 'Forbidden Escape Rule',
        triggerKind: 'target_met',
        nowMs: T0 + 100,
        createdBy: 'owner-alex',
      }),
    ).toThrowError(RoomAutomationError)
    try {
      createRoomAutomation(state, {
        id: 'rule-escape-create',
        clientId: 'client-northstar',
        roomId: 'room-meridian-ops',
        name: 'Forbidden Escape Rule',
        triggerKind: 'target_met',
        nowMs: T0 + 100,
        createdBy: 'owner-alex',
      })
    } catch (err) {
      expect((err as RoomAutomationError).code).toBe('CROSS_CLIENT_ROOM_FORBIDDEN')
    }

    // 2. Execution refusal when caller supplies another client's room in targetRoomId.
    const escapeExec = executeRoomAutomation(state, {
      ruleId: 'rule-ns-target-alert',
      targetRoomId: 'room-meridian-ops',
      idempotencyKey: 'idem-escape-1',
      event: {
        id: 'evt-escape-1',
        clientId: 'client-northstar',
        kind: 'target_met',
        occurredAtMs: T0 + 1_000,
      },
      payload: { body: 'Attempting cross-client room write' },
      nowMs: T0 + 1_000,
    })
    expect(escapeExec.ok).toBe(false)
    if (!escapeExec.ok) {
      expect(escapeExec.code).toBe('CROSS_CLIENT_ROOM_FORBIDDEN')
      expect(escapeExec.state.messages).toHaveLength(0)
      expect(escapeExec.state.rateEvents).toHaveLength(0)
      expect(escapeExec.state.audit.at(-1)?.code).toBe('CROSS_CLIENT_ROOM_FORBIDDEN')
    }

    // 3. Planted tampered-state fault: room ownership mutated in storage behind the rule's back.
    const tamperedState: RoomAutomationsState = Object.freeze({
      ...state,
      rooms: Object.freeze({
        ...state.rooms,
        'room-northstar-ops': Object.freeze({
          ...getClientRoom(state, 'room-northstar-ops'),
          clientId: 'client-meridian',
        }),
      }),
    })
    const tamperedExec = executeRoomAutomation(tamperedState, {
      ruleId: 'rule-ns-target-alert',
      idempotencyKey: 'idem-tampered-1',
      event: {
        id: 'evt-tampered-1',
        clientId: 'client-northstar',
        kind: 'target_met',
        occurredAtMs: T0 + 1_500,
      },
      payload: { body: 'Must fail closed on tampered room ownership' },
      nowMs: T0 + 1_500,
    })
    expect(tamperedExec.ok).toBe(false)
    if (!tamperedExec.ok) {
      expect(tamperedExec.code).toBe('CROSS_CLIENT_ROOM_FORBIDDEN')
      expect(tamperedExec.state.messages).toHaveLength(0)
    }

    // 4. Same-client different-room refusal (strict 1-rule -> 1-room binding).
    const wrongSameClientRoom = executeRoomAutomation(state, {
      ruleId: 'rule-ns-target-alert',
      targetRoomId: 'room-northstar-vip',
      idempotencyKey: 'idem-other-room',
      event: {
        id: 'evt-other-room',
        clientId: 'client-northstar',
        kind: 'target_met',
        occurredAtMs: T0 + 1_600,
      },
      payload: { body: 'Must not cross into unbound room even of same client' },
      nowMs: T0 + 1_600,
    })
    expect(wrongSameClientRoom.ok).toBe(false)
    if (!wrongSameClientRoom.ok) {
      expect(wrongSameClientRoom.code).toBe('ROOM_SCOPE_MISMATCH')
      expect(wrongSameClientRoom.state.messages).toHaveLength(0)
    }

    // 5. Cross-client room read refusal.
    expect(() => listRoomMessages(state, 'client-northstar', 'room-meridian-ops')).toThrowError(
      RoomAutomationError,
    )
  })

  it('fails closed on cross-client event injection and trigger kind mismatch', () => {
    const state = makeBaseAutomationState()

    const injected = executeRoomAutomation(state, {
      ruleId: 'rule-ns-target-alert',
      idempotencyKey: 'idem-inject',
      event: {
        id: 'evt-meridian',
        clientId: 'client-meridian',
        kind: 'target_met',
        occurredAtMs: T0 + 2_000,
      },
      payload: { body: 'Cross-client event injection' },
      nowMs: T0 + 2_000,
    })
    expect(injected.ok).toBe(false)
    if (!injected.ok) {
      expect(injected.code).toBe('CROSS_CLIENT_EVENT_FORBIDDEN')
      expect(injected.state.messages).toHaveLength(0)
      expect(injected.state.rateEvents).toHaveLength(0)
    }

    const wrongTrigger = executeRoomAutomation(state, {
      ruleId: 'rule-ns-target-alert',
      idempotencyKey: 'idem-wrong-kind',
      event: {
        id: 'evt-wrong-kind',
        clientId: 'client-northstar',
        kind: 'invoice_paid',
        occurredAtMs: T0 + 2_100,
      },
      payload: { body: 'Wrong trigger kind' },
      nowMs: T0 + 2_100,
    })
    expect(wrongTrigger.ok).toBe(false)
    if (!wrongTrigger.ok) {
      expect(wrongTrigger.code).toBe('TRIGGER_MISMATCH')
      expect(wrongTrigger.state.messages).toHaveLength(0)
    }
  })

  it('refuses execution when room is archived or locked, or when rule is disabled', () => {
    let state = makeBaseAutomationState()

    // Archived room
    const archivedState = setClientRoomStatus(state, {
      roomId: 'room-northstar-ops',
      status: 'archived',
      actorId: 'owner-alex',
      nowMs: T0 + 500,
    })
    const resArchived = executeRoomAutomation(archivedState, {
      ruleId: 'rule-ns-target-alert',
      idempotencyKey: 'idem-arch',
      event: { id: 'e1', clientId: 'client-northstar', kind: 'target_met', occurredAtMs: T0 + 600 },
      payload: { body: 'Should fail on archived room' },
      nowMs: T0 + 600,
    })
    expect(resArchived.ok).toBe(false)
    if (!resArchived.ok) expect(resArchived.code).toBe('ROOM_ARCHIVED')

    // Locked room
    const lockedState = setClientRoomStatus(state, {
      roomId: 'room-northstar-ops',
      status: 'locked',
      actorId: 'owner-alex',
      nowMs: T0 + 500,
    })
    const resLocked = executeRoomAutomation(lockedState, {
      ruleId: 'rule-ns-target-alert',
      idempotencyKey: 'idem-lock',
      event: { id: 'e2', clientId: 'client-northstar', kind: 'target_met', occurredAtMs: T0 + 600 },
      payload: { body: 'Should fail on locked room' },
      nowMs: T0 + 600,
    })
    expect(resLocked.ok).toBe(false)
    if (!resLocked.ok) expect(resLocked.code).toBe('ROOM_LOCKED')

    // Disabled rule -> refused, re-enabled -> succeeds
    state = disableRoomAutomation(state, {
      ruleId: 'rule-ns-target-alert',
      actorId: 'owner-alex',
      nowMs: T0 + 700,
    })
    expect(getRoomAutomation(state, 'rule-ns-target-alert').enabled).toBe(false)
    const resDisabled = executeRoomAutomation(state, {
      ruleId: 'rule-ns-target-alert',
      idempotencyKey: 'idem-disabled',
      event: { id: 'e3', clientId: 'client-northstar', kind: 'target_met', occurredAtMs: T0 + 800 },
      payload: { body: 'Should fail while disabled' },
      nowMs: T0 + 800,
    })
    expect(resDisabled.ok).toBe(false)
    if (!resDisabled.ok) expect(resDisabled.code).toBe('RULE_DISABLED')

    state = enableRoomAutomation(state, {
      ruleId: 'rule-ns-target-alert',
      actorId: 'owner-alex',
      nowMs: T0 + 900,
    })
    const resEnabled = executeRoomAutomation(state, {
      ruleId: 'rule-ns-target-alert',
      idempotencyKey: 'idem-disabled',
      event: { id: 'e3', clientId: 'client-northstar', kind: 'target_met', occurredAtMs: T0 + 1_000 },
      payload: { body: 'Now succeeds after re-enable' },
      nowMs: T0 + 1_000,
    })
    expect(resEnabled.ok).toBe(true)
  })

  it('enforces payload byte size, field count, and prototype-pollution / invalid-value guards', () => {
    const state = makeBaseAutomationState({ maxPayloadBytes: 128, maxFields: 2 })

    // Too large (multi-byte UTF-8 included)
    const tooLarge = executeRoomAutomation(state, {
      ruleId: 'rule-ns-target-alert',
      idempotencyKey: 'idem-big',
      event: { id: 'e-big', clientId: 'client-northstar', kind: 'target_met', occurredAtMs: T0 + 100 },
      payload: { body: 'A'.repeat(140) },
      nowMs: T0 + 100,
    })
    expect(tooLarge.ok).toBe(false)
    if (!tooLarge.ok) expect(tooLarge.code).toBe('PAYLOAD_TOO_LARGE')

    // Too many metadata fields
    const tooManyFields = executeRoomAutomation(state, {
      ruleId: 'rule-ns-target-alert',
      idempotencyKey: 'idem-fields',
      event: { id: 'e-fields', clientId: 'client-northstar', kind: 'target_met', occurredAtMs: T0 + 101 },
      payload: { body: 'ok', metadata: { a: 1, b: 2, c: 3 } },
      nowMs: T0 + 101,
    })
    expect(tooManyFields.ok).toBe(false)
    if (!tooManyFields.ok) expect(tooManyFields.code).toBe('PAYLOAD_FIELD_LIMIT_EXCEEDED')

    // Prototype-pollution key
    const protoPayload = JSON.parse('{"__proto__":"polluted"}') as Record<string, string>
    const protoRes = executeRoomAutomation(state, {
      ruleId: 'rule-ns-target-alert',
      idempotencyKey: 'idem-proto',
      event: { id: 'e-proto', clientId: 'client-northstar', kind: 'target_met', occurredAtMs: T0 + 102 },
      payload: { body: 'ok', metadata: protoPayload },
      nowMs: T0 + 102,
    })
    expect(protoRes.ok).toBe(false)
    if (!protoRes.ok) expect(protoRes.code).toBe('INVALID_PAYLOAD')

    // Control char in body
    const ctrlRes = executeRoomAutomation(state, {
      ruleId: 'rule-ns-target-alert',
      idempotencyKey: 'idem-ctrl',
      event: { id: 'e-ctrl', clientId: 'client-northstar', kind: 'target_met', occurredAtMs: T0 + 103 },
      payload: { body: 'hello\u0000world' },
      nowMs: T0 + 103,
    })
    expect(ctrlRes.ok).toBe(false)
    if (!ctrlRes.ok) expect(ctrlRes.code).toBe('INVALID_PAYLOAD')
  })

  it('returns idempotent receipt without duplicate writes or extra rate slots on exact replay, and refuses conflicting replays', () => {
    let state = makeBaseAutomationState({ maxWritesPerHour: 1 })
    const event = {
      id: 'evt-idem-1',
      clientId: 'client-northstar',
      kind: 'target_met',
      occurredAtMs: T0 + 1_000,
    }

    const first = executeRoomAutomation(state, {
      ruleId: 'rule-ns-target-alert',
      idempotencyKey: 'idem-key-1',
      event,
      payload: { body: 'Target met!', metadata: { month: '2026-03', counted: 10 } },
      nowMs: T0 + 1_000,
    })
    expect(first.ok).toBe(true)
    if (!first.ok) return
    state = first.state
    expect(first.receipt.replayed).toBe(false)
    expect(first.receipt.messageId).toBe('rmsg-000001')

    // Exact replay EVEN AFTER the rule's 1/hour quota is exhausted still returns the original receipt!
    const replay = executeRoomAutomation(state, {
      ruleId: 'rule-ns-target-alert',
      idempotencyKey: 'idem-key-1',
      event,
      // Reordered metadata keys are canonically equivalent.
      payload: { body: 'Target met!', metadata: { counted: 10, month: '2026-03' } },
      nowMs: T0 + 5_000,
    })
    expect(replay.ok).toBe(true)
    if (!replay.ok) return
    expect(replay.receipt.replayed).toBe(true)
    expect(replay.receipt.messageId).toBe('rmsg-000001')
    expect(replay.receipt.written).toBe(true)
    expect(replay.state.messages).toHaveLength(1)
    expect(replay.state.rateEvents).toHaveLength(1)

    // Conflicting payload with the same idempotencyKey fails closed with IDEMPOTENCY_CONFLICT.
    const conflict = executeRoomAutomation(replay.state, {
      ruleId: 'rule-ns-target-alert',
      idempotencyKey: 'idem-key-1',
      event,
      payload: { body: 'Tampered body for same key', metadata: { month: '2026-03', counted: 10 } },
      nowMs: T0 + 6_000,
    })
    expect(conflict.ok).toBe(false)
    if (!conflict.ok) {
      expect(conflict.code).toBe('IDEMPOTENCY_CONFLICT')
      expect(conflict.state.messages).toHaveLength(1)
    }

    // Cross-client caller guessing an existing idempotencyKey gets CROSS_CLIENT_EVENT_FORBIDDEN, never the receipt.
    const crossGuess = executeRoomAutomation(replay.state, {
      ruleId: 'rule-ns-target-alert',
      idempotencyKey: 'idem-key-1',
      event: { ...event, clientId: 'client-meridian' },
      payload: { body: 'Target met!', metadata: { month: '2026-03', counted: 10 } },
      nowMs: T0 + 7_000,
    })
    expect(crossGuess.ok).toBe(false)
    if (!crossGuess.ok) expect(crossGuess.code).toBe('CROSS_CLIENT_EVENT_FORBIDDEN')
  })

  it('enforces per-hour sliding-window rate cap per rule with exact 1ms boundary expiry', () => {
    let state = makeBaseAutomationState({ maxWritesPerHour: 2 })

    const r1 = executeRoomAutomation(state, {
      ruleId: 'rule-ns-target-alert',
      idempotencyKey: 'rate-1',
      event: { id: 'e1', clientId: 'client-northstar', kind: 'target_met', occurredAtMs: T0 + 1_000 },
      payload: { body: 'Write 1' },
      nowMs: T0 + 1_000,
    })
    expect(r1.ok).toBe(true)
    if (!r1.ok) return
    state = r1.state

    const r2 = executeRoomAutomation(state, {
      ruleId: 'rule-ns-target-alert',
      idempotencyKey: 'rate-2',
      event: { id: 'e2', clientId: 'client-northstar', kind: 'target_met', occurredAtMs: T0 + 10_000 },
      payload: { body: 'Write 2' },
      nowMs: T0 + 10_000,
    })
    expect(r2.ok).toBe(true)
    if (!r2.ok) return
    state = r2.state

    // 1 ms before the oldest write expires -> RATE_LIMITED with retryAfterMs === 1.
    const blockedAt = T0 + 1_000 + ONE_HOUR_MS - 1
    const r3Blocked = executeRoomAutomation(state, {
      ruleId: 'rule-ns-target-alert',
      idempotencyKey: 'rate-3',
      event: { id: 'e3', clientId: 'client-northstar', kind: 'target_met', occurredAtMs: blockedAt },
      payload: { body: 'Write 3 too early' },
      nowMs: blockedAt,
    })
    expect(r3Blocked.ok).toBe(false)
    if (!r3Blocked.ok) {
      expect(r3Blocked.code).toBe('RATE_LIMITED')
      expect(r3Blocked.retryAfterMs).toBe(1)
      expect(r3Blocked.resetAtMs).toBe(T0 + 1_000 + ONE_HOUR_MS)
      expect(r3Blocked.state.messages).toHaveLength(2)
    }

    // Another client's independent rule is unaffected by Northstar's rate limit.
    const otherRule = executeRoomAutomation(state, {
      ruleId: 'rule-md-target-alert',
      idempotencyKey: 'md-1',
      event: { id: 'md-e1', clientId: 'client-meridian', kind: 'target_met', occurredAtMs: blockedAt },
      payload: { body: 'Meridian independent budget' },
      nowMs: blockedAt,
    })
    expect(otherRule.ok).toBe(true)

    // Exact expiry boundary (T0 + 1_000 + ONE_HOUR_MS) -> allowed!
    const exactExpiry = T0 + 1_000 + ONE_HOUR_MS
    const inspect = inspectRuleRateLimit(state, 'rule-ns-target-alert', exactExpiry)
    expect(inspect.allowed).toBe(true)
    expect(inspect.usedInWindow).toBe(1)

    const r3Allowed = executeRoomAutomation(state, {
      ruleId: 'rule-ns-target-alert',
      idempotencyKey: 'rate-3',
      event: { id: 'e3', clientId: 'client-northstar', kind: 'target_met', occurredAtMs: exactExpiry },
      payload: { body: 'Write 3 at exact expiry' },
      nowMs: exactExpiry,
    })
    expect(r3Allowed.ok).toBe(true)
    if (!r3Allowed.ok) return
    expect(r3Allowed.state.messages).toHaveLength(3)
  })

  it('produces explicit dryRun receipts without writing messages, consuming quota, or burning live idempotency keys', () => {
    const state = makeBaseAutomationState({ maxWritesPerHour: 1 })
    const event = {
      id: 'evt-dry-1',
      clientId: 'client-northstar',
      kind: 'target_met',
      occurredAtMs: T0 + 1_000,
    }

    const dry = executeRoomAutomation(state, {
      ruleId: 'rule-ns-target-alert',
      idempotencyKey: 'idem-dry-to-live',
      event,
      payload: { body: 'Preview alert message', metadata: { month: '2026-03' } },
      nowMs: T0 + 1_000,
      dryRun: true,
    })
    expect(dry.ok).toBe(true)
    if (!dry.ok) return
    expect(dry.receipt.mode).toBe('dry_run')
    expect(dry.receipt.written).toBe(false)
    expect(dry.receipt.replayed).toBe(false)
    expect(dry.receipt.messageId).toBeNull()
    expect(dry.receipt.writtenAtMs).toBeNull()
    expect(dry.receipt.previewMessage).toMatchObject({
      clientId: 'client-northstar',
      roomId: 'room-northstar-ops',
      body: 'Preview alert message',
    })
    expect(dry.message).toBeNull()
    expect(dry.state.messages).toHaveLength(0)
    expect(dry.state.rateEvents).toHaveLength(0)
    expect(Object.keys(dry.state.idempotency)).toHaveLength(0)

    // Dry-run STILL fails closed on cross-client escape.
    const dryEscape = executeRoomAutomation(dry.state, {
      ruleId: 'rule-ns-target-alert',
      targetRoomId: 'room-meridian-ops',
      idempotencyKey: 'idem-dry-escape',
      event,
      payload: { body: 'Preview escape must fail' },
      nowMs: T0 + 1_100,
      dryRun: true,
    })
    expect(dryEscape.ok).toBe(false)
    if (!dryEscape.ok) expect(dryEscape.code).toBe('CROSS_CLIENT_ROOM_FORBIDDEN')

    // Subsequent LIVE execution using the exact same idempotencyKey writes cleanly.
    const live = executeRoomAutomation(dry.state, {
      ruleId: 'rule-ns-target-alert',
      idempotencyKey: 'idem-dry-to-live',
      event,
      payload: { body: 'Preview alert message', metadata: { month: '2026-03' } },
      nowMs: T0 + 1_200,
      dryRun: false,
    })
    expect(live.ok).toBe(true)
    if (!live.ok) return
    expect(live.receipt.mode).toBe('live')
    expect(live.receipt.written).toBe(true)
    expect(live.receipt.replayed).toBe(false)
    expect(live.receipt.messageId).toBe('rmsg-000001')
    expect(live.state.messages).toHaveLength(1)
    expect(live.state.rateEvents).toHaveLength(1)
  })

  it('composes targets + room-automations cleanly: verified target met writes strictly to that client room', () => {
    const start = Date.UTC(2026, 2, 1, 0, 0, 0)
    const now = Date.UTC(2026, 2, 20, 12, 0, 0)

    const targetState = defineMonthlyTarget(emptyTargetsState(), {
      id: 'tgt-compose-1',
      clientId: 'client-northstar',
      channelId: 'ch-main',
      month: '2026-03',
      targetCount: 2,
      nowMs: start,
      createdBy: 'owner-alex',
    })

    const report = evaluateMonthlyTarget(
      targetState,
      'tgt-compose-1',
      [
        {
          id: 'p1',
          clientId: 'client-northstar',
          channelId: 'ch-main',
          platform: 'instagram',
          contentKind: 'reel',
          status: 'published',
          verified: true,
          externalPostId: 'ig-101',
          externalUrl: 'https://social.example/reel/ig-101',
          publishedAtMs: Date.UTC(2026, 2, 5),
        },
        {
          id: 'p2',
          clientId: 'client-northstar',
          channelId: 'ch-main',
          platform: 'instagram',
          contentKind: 'reel',
          status: 'published',
          verified: true,
          externalPostId: 'ig-102',
          externalUrl: 'https://social.example/reel/ig-102',
          publishedAtMs: Date.UTC(2026, 2, 12),
        },
        {
          id: 'p-draft',
          clientId: 'client-northstar',
          channelId: 'ch-main',
          platform: 'instagram',
          contentKind: 'reel',
          status: 'draft',
          verified: false,
          externalPostId: '',
          externalUrl: '',
          publishedAtMs: null,
        },
      ],
      now,
    )
    expect(report.met).toBe(true)
    expect(report.counted).toBe(2)

    const autoState = makeBaseAutomationState()
    const write = executeRoomAutomation(autoState, {
      ruleId: 'rule-ns-target-alert',
      idempotencyKey: `target-met:${report.targetId}:${report.month}`,
      event: {
        id: `evt-target-met-${report.targetId}`,
        clientId: report.clientId,
        kind: 'target_met',
        occurredAtMs: now,
      },
      payload: {
        body: `Monthly target ${report.month} met: ${report.counted}/${report.target} verified published posts.`,
        metadata: {
          month: report.month,
          counted: report.counted,
          target: report.target,
          completionBps: report.completionBps,
        },
      },
      nowMs: now,
    })

    expect(write.ok).toBe(true)
    if (!write.ok) return
    expect(listRoomMessages(write.state, 'client-northstar', 'room-northstar-ops')).toHaveLength(1)
    expect(listRoomMessages(write.state, 'client-meridian', 'room-meridian-ops')).toHaveLength(0)
  })
})
