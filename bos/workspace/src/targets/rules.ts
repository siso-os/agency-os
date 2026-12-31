// Pure rules for defining monthly content targets and counting verified real published posts.
import { assertClockMs, resolveMonthWindow } from './calendar.ts'
import {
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
  type PostExclusionReason,
  type TargetPacing,
  type TargetPacingStatus,
  type TargetProgressReport,
  type TargetsState,
  type TargetWindowPhase,
  type UpdateMonthlyTargetInput,
} from './model.ts'

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/
const TOKEN_LOWER_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/
const BPS_SCALE = 10_000n

const PENDING_STATUSES = new Set(['queued', 'pending', 'in_review'])
const DELETED_STATUSES = new Set(['deleted', 'retracted', 'archived', 'failed'])

function assertIdentifier(value: unknown, field: string): string {
  if (typeof value !== 'string' || !ID_RE.test(value)) {
    throw new TargetError('INVALID_INPUT', `${field} must be a valid identifier`)
  }
  return value
}

function assertCleanOptionalLabel(value: unknown): string | undefined {
  if (value === undefined) return undefined
  if (
    typeof value !== 'string' ||
    value.trim().length === 0 ||
    value.length > 200 ||
    CONTROL_CHAR_RE.test(value)
  ) {
    throw new TargetError('INVALID_INPUT', 'label must be a clean non-empty string (<= 200 chars)')
  }
  return value.trim()
}

function assertTargetCount(value: unknown): number {
  if (
    typeof value !== 'number' ||
    !Number.isSafeInteger(value) ||
    value < 1 ||
    value > MAX_MONTHLY_TARGET_COUNT
  ) {
    throw new TargetError(
      'INVALID_TARGET_COUNT',
      `targetCount must be a safe integer between 1 and ${MAX_MONTHLY_TARGET_COUNT}`,
    )
  }
  return value
}

function normalizeFilterList(
  values: readonly string[] | undefined,
  field: string,
): readonly string[] | undefined {
  if (values === undefined) return undefined
  if (!Array.isArray(values) || values.length === 0) {
    throw new TargetError('INVALID_FILTER', `${field} must be a non-empty array when provided`)
  }
  const seen = new Set<string>()
  const normalized: string[] = []
  for (const raw of values) {
    if (typeof raw !== 'string') {
      throw new TargetError('INVALID_FILTER', `${field} entries must be strings`)
    }
    const token = raw.trim().toLowerCase()
    if (!TOKEN_LOWER_RE.test(token)) {
      throw new TargetError('INVALID_FILTER', `${field} entry "${raw}" is not a valid token`)
    }
    if (!seen.has(token)) {
      seen.add(token)
      normalized.push(token)
    }
  }
  return Object.freeze(normalized)
}

function isValidExternalPostId(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  return trimmed.length > 0 && trimmed.length <= 256 && !CONTROL_CHAR_RE.test(trimmed) && !/\s/.test(trimmed)
}

function isValidExternalUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (trimmed.length === 0 || trimmed.length > 2_048 || CONTROL_CHAR_RE.test(trimmed) || /\s/.test(trimmed)) {
    return false
  }
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' && parsed.hostname.length > 0
  } catch {
    return false
  }
}

function normalizeToken(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const token = value.trim().toLowerCase()
  return TOKEN_LOWER_RE.test(token) ? token : null
}

function computeFloorBps(numerator: number, denominator: number): number {
  if (denominator <= 0 || numerator <= 0) return 0
  return Number((BigInt(numerator) * BPS_SCALE) / BigInt(denominator))
}

function createEmptyExclusionCounts(): Record<PostExclusionReason, number> {
  const counts = Object.create(null) as Record<PostExclusionReason, number>
  for (const reason of ALL_EXCLUSION_REASONS) {
    counts[reason] = 0
  }
  return counts
}

function buildPacing(
  target: MonthlyContentTarget,
  counted: number,
  nowMs: number,
): TargetPacing {
  const { startMs, endMs, daysInMonth, durationMs } = target.window
  const remaining = Math.max(0, target.targetCount - counted)
  const met = counted >= target.targetCount

  let phase: TargetWindowPhase
  let elapsedMs: number
  let daysElapsed: number
  let daysRemaining: number
  let elapsedBps: number
  let expectedCountByNow: number
  let status: TargetPacingStatus
  let minPostsPerRemainingDay: number

  if (nowMs < startMs) {
    phase = 'not_started'
    elapsedMs = 0
    daysElapsed = 0
    daysRemaining = daysInMonth
    elapsedBps = 0
    expectedCountByNow = 0
    status = met ? 'met' : 'not_started'
    minPostsPerRemainingDay = remaining === 0 ? 0 : Math.ceil(remaining / Math.max(1, daysRemaining))
  } else if (nowMs >= endMs) {
    phase = 'closed'
    elapsedMs = durationMs
    daysElapsed = daysInMonth
    daysRemaining = 0
    elapsedBps = 10_000
    expectedCountByNow = target.targetCount
    status = met ? 'met' : 'missed'
    minPostsPerRemainingDay = 0
  } else {
    phase = 'active'
    elapsedMs = nowMs - startMs
    elapsedBps = Number((BigInt(elapsedMs) * BPS_SCALE) / BigInt(durationMs))
    daysElapsed = Math.min(
      daysInMonth,
      Number((BigInt(elapsedMs) * BigInt(daysInMonth)) / BigInt(durationMs)),
    )
    daysRemaining = Math.max(1, daysInMonth - daysElapsed)
    expectedCountByNow = Number((BigInt(target.targetCount) * BigInt(elapsedMs)) / BigInt(durationMs))
    if (met) {
      status = 'met'
    } else if (counted > expectedCountByNow) {
      status = 'ahead'
    } else if (counted === expectedCountByNow) {
      status = 'on_track'
    } else {
      status = 'behind'
    }
    minPostsPerRemainingDay = remaining === 0 ? 0 : Math.ceil(remaining / daysRemaining)
  }

  return Object.freeze({
    phase,
    status,
    asOfMs: nowMs,
    daysInMonth,
    daysElapsed,
    daysRemaining,
    elapsedMs,
    windowDurationMs: durationMs,
    elapsedBps,
    expectedCountByNow,
    varianceCount: counted - expectedCountByNow,
    minPostsPerRemainingDay,
  })
}

export function emptyTargetsState(): TargetsState {
  return Object.freeze({ targets: Object.freeze({}) })
}

export function defineMonthlyTarget(
  state: TargetsState,
  input: DefineMonthlyTargetInput,
): TargetsState {
  const id = assertIdentifier(input.id, 'id')
  if (Object.prototype.hasOwnProperty.call(state.targets, id)) {
    throw new TargetError('DUPLICATE_TARGET_ID', `monthly target "${id}" already exists`)
  }
  const clientId = assertIdentifier(input.clientId, 'clientId')
  const channelId = assertIdentifier(input.channelId, 'channelId')
  const createdBy = assertIdentifier(input.createdBy, 'createdBy')
  const nowMs = assertClockMs(input.nowMs, 'nowMs')
  const targetCount = assertTargetCount(input.targetCount)
  const timeZone = input.timeZone ?? DEFAULT_TIME_ZONE
  const window = resolveMonthWindow(input.month, timeZone)
  const allowedPlatforms = normalizeFilterList(input.allowedPlatforms, 'allowedPlatforms')
  const allowedContentKinds = normalizeFilterList(input.allowedContentKinds, 'allowedContentKinds')
  const label = assertCleanOptionalLabel(input.label)

  for (const existing of Object.values(state.targets)) {
    if (
      existing.clientId === clientId &&
      existing.channelId === channelId &&
      existing.month === window.month
    ) {
      throw new TargetError(
        'DUPLICATE_TARGET_SCOPE',
        `target already exists for client "${clientId}", channel "${channelId}", month "${window.month}"`,
      )
    }
  }

  const target: MonthlyContentTarget = Object.freeze({
    id,
    clientId,
    channelId,
    month: window.month,
    timeZone: window.timeZone,
    window,
    targetCount,
    ...(allowedPlatforms !== undefined ? { allowedPlatforms } : {}),
    ...(allowedContentKinds !== undefined ? { allowedContentKinds } : {}),
    ...(label !== undefined ? { label } : {}),
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
    createdBy,
  })

  return Object.freeze({
    targets: Object.freeze({ ...state.targets, [id]: target }),
  })
}

export function updateMonthlyTarget(
  state: TargetsState,
  input: UpdateMonthlyTargetInput,
): TargetsState {
  const targetId = assertIdentifier(input.targetId, 'targetId')
  const existing = state.targets[targetId]
  if (!existing) {
    throw new TargetError('TARGET_NOT_FOUND', `monthly target "${targetId}" does not exist`)
  }
  assertIdentifier(input.updatedBy, 'updatedBy')
  const nowMs = assertClockMs(input.nowMs, 'nowMs')

  const nextCount =
    input.targetCount !== undefined ? assertTargetCount(input.targetCount) : existing.targetCount
  const nextPlatforms =
    input.allowedPlatforms === null
      ? undefined
      : input.allowedPlatforms !== undefined
        ? normalizeFilterList(input.allowedPlatforms, 'allowedPlatforms')
        : existing.allowedPlatforms
  const nextKinds =
    input.allowedContentKinds === null
      ? undefined
      : input.allowedContentKinds !== undefined
        ? normalizeFilterList(input.allowedContentKinds, 'allowedContentKinds')
        : existing.allowedContentKinds
  const nextLabel =
    input.label !== undefined ? assertCleanOptionalLabel(input.label) : existing.label

  const updated: MonthlyContentTarget = Object.freeze({
    id: existing.id,
    clientId: existing.clientId,
    channelId: existing.channelId,
    month: existing.month,
    timeZone: existing.timeZone,
    window: existing.window,
    targetCount: nextCount,
    ...(nextPlatforms !== undefined ? { allowedPlatforms: nextPlatforms } : {}),
    ...(nextKinds !== undefined ? { allowedContentKinds: nextKinds } : {}),
    ...(nextLabel !== undefined ? { label: nextLabel } : {}),
    createdAtMs: existing.createdAtMs,
    updatedAtMs: nowMs,
    createdBy: existing.createdBy,
  })

  return Object.freeze({
    targets: Object.freeze({ ...state.targets, [targetId]: updated }),
  })
}

export function getMonthlyTarget(state: TargetsState, targetId: string): MonthlyContentTarget {
  const id = assertIdentifier(targetId, 'targetId')
  const target = state.targets[id]
  if (!target) {
    throw new TargetError('TARGET_NOT_FOUND', `monthly target "${id}" does not exist`)
  }
  return target
}

export function listTargets(
  state: TargetsState,
  filter?: { readonly clientId?: string; readonly month?: string; readonly channelId?: string },
): readonly MonthlyContentTarget[] {
  const items = Object.values(state.targets).filter((target) => {
    if (filter?.clientId !== undefined && target.clientId !== filter.clientId) return false
    if (filter?.month !== undefined && target.month !== filter.month) return false
    if (filter?.channelId !== undefined && target.channelId !== filter.channelId) return false
    return true
  })
  items.sort(
    (a, b) =>
      a.month.localeCompare(b.month) ||
      a.clientId.localeCompare(b.clientId) ||
      a.channelId.localeCompare(b.channelId) ||
      a.id.localeCompare(b.id),
  )
  return Object.freeze(items)
}

/**
 * Evaluates a monthly target against a list of candidate post records at deterministic `nowMs`.
 *
 * Counts ONLY verified real published posts matching client, channel, allowed filters,
 * and `[monthStartMs, monthEndMs)` (with `publishedAtMs <= nowMs`), deduplicated by
 * `(platform, externalPostId)` and `post.id`. Every non-counted record is returned
 * in `excludedPosts` with an explicit reason so nothing is silently dropped.
 */
export function evaluateTargetProgress(
  target: MonthlyContentTarget,
  posts: readonly ContentPostCandidate[],
  nowMs: number,
): TargetProgressReport {
  assertClockMs(nowMs, 'nowMs')
  if (!Array.isArray(posts)) {
    throw new TargetError('INVALID_INPUT', 'posts must be an array')
  }

  const allowedPlatforms = target.allowedPlatforms ? new Set(target.allowedPlatforms) : null
  const allowedContentKinds = target.allowedContentKinds ? new Set(target.allowedContentKinds) : null

  const countedPosts: CountedPublishedPost[] = []
  const excludedPosts: ExcludedPostRecord[] = []
  const exclusionCounts = createEmptyExclusionCounts()
  const seenPostIds = new Map<string, string>()
  const seenExternalKeys = new Map<string, string>()

  const exclude = (
    post: ContentPostCandidate,
    reason: PostExclusionReason,
    detail: string,
    duplicateOfPostId?: string,
  ) => {
    exclusionCounts[reason] += 1
    excludedPosts.push(
      Object.freeze({
        postId: typeof post?.id === 'string' ? post.id : '(invalid)',
        clientId: typeof post?.clientId === 'string' ? post.clientId : '',
        channelId: typeof post?.channelId === 'string' ? post.channelId : '',
        platform: typeof post?.platform === 'string' ? post.platform : '',
        externalPostId: typeof post?.externalPostId === 'string' ? post.externalPostId : '',
        reason,
        detail,
        ...(duplicateOfPostId !== undefined ? { duplicateOfPostId } : {}),
      }),
    )
  }

  for (const post of posts) {
    if (!post || typeof post !== 'object') {
      exclude(
        {
          id: '(invalid)',
          clientId: '',
          channelId: '',
          platform: '',
          contentKind: '',
          status: '',
          verified: false,
          externalPostId: '',
          externalUrl: '',
          publishedAtMs: null,
        },
        'INVALID_POST_STATUS',
        'post record must be an object',
      )
      continue
    }

    // 1. Strict tenant & channel scoping first.
    if (post.clientId !== target.clientId) {
      exclude(
        post,
        'CLIENT_MISMATCH',
        `post belongs to client "${post.clientId}", expected "${target.clientId}"`,
      )
      continue
    }

    if (post.channelId !== target.channelId) {
      exclude(
        post,
        'CHANNEL_MISMATCH',
        `post belongs to channel "${post.channelId}", expected "${target.channelId}"`,
      )
      continue
    }

    // 2. Real published status & deletion/retraction guards.
    if (post.retracted === true || (post.deletedAtMs !== undefined && post.deletedAtMs !== null)) {
      exclude(
        post,
        'POST_DELETED_OR_RETRACTED',
        'post is marked deleted or retracted and cannot count toward monthly targets',
      )
      continue
    }

    if (post.status !== 'published') {
      if (post.status === 'draft') {
        exclude(post, 'NOT_PUBLISHED_DRAFT', 'draft posts never count toward monthly targets')
      } else if (post.status === 'scheduled') {
        exclude(post, 'NOT_PUBLISHED_SCHEDULED', 'scheduled posts do not count until actually published')
      } else if (PENDING_STATUSES.has(post.status)) {
        exclude(post, 'NOT_PUBLISHED_PENDING', `post status "${post.status}" is not published`)
      } else if (DELETED_STATUSES.has(post.status)) {
        exclude(post, 'POST_DELETED_OR_RETRACTED', `post status "${post.status}" is excluded`)
      } else {
        exclude(post, 'INVALID_POST_STATUS', `unsupported post status "${String(post.status)}"`)
      }
      continue
    }

    // 3. Verified external publication proof.
    if (post.verified !== true) {
      exclude(post, 'POST_NOT_VERIFIED', 'post is not verified against an external platform receipt')
      continue
    }

    if (!isValidExternalPostId(post.externalPostId)) {
      exclude(post, 'MISSING_EXTERNAL_POST_ID', 'verified published post requires a non-empty externalPostId')
      continue
    }

    if (!isValidExternalUrl(post.externalUrl)) {
      exclude(post, 'INVALID_EXTERNAL_URL', 'verified published post requires a valid https:// externalUrl')
      continue
    }

    const platform = normalizeToken(post.platform)
    if (!platform) {
      exclude(post, 'INVALID_PLATFORM', `post platform "${String(post.platform)}" is invalid`)
      continue
    }

    const contentKind = normalizeToken(post.contentKind)
    if (!contentKind) {
      exclude(post, 'INVALID_CONTENT_KIND', `post contentKind "${String(post.contentKind)}" is invalid`)
      continue
    }

    if (allowedPlatforms && !allowedPlatforms.has(platform)) {
      exclude(post, 'PLATFORM_NOT_ALLOWED', `platform "${platform}" is not allowed for this target`)
      continue
    }

    if (allowedContentKinds && !allowedContentKinds.has(contentKind)) {
      exclude(post, 'CONTENT_KIND_NOT_ALLOWED', `contentKind "${contentKind}" is not allowed for this target`)
      continue
    }

    // 4. Exact half-open [monthStartMs, monthEndMs) and non-future timestamp check.
    const publishedAtMs = post.publishedAtMs
    if (typeof publishedAtMs !== 'number' || !Number.isSafeInteger(publishedAtMs) || publishedAtMs < 0) {
      exclude(post, 'INVALID_PUBLISHED_AT', 'publishedAtMs must be a non-negative safe integer timestamp')
      continue
    }

    if (publishedAtMs < target.window.startMs) {
      exclude(
        post,
        'OUT_OF_WINDOW_BEFORE',
        `publishedAtMs (${publishedAtMs}) precedes monthStartMs (${target.window.startMs})`,
      )
      continue
    }

    if (publishedAtMs >= target.window.endMs) {
      exclude(
        post,
        'OUT_OF_WINDOW_AFTER',
        `publishedAtMs (${publishedAtMs}) is at or after monthEndMs (${target.window.endMs})`,
      )
      continue
    }

    if (publishedAtMs > nowMs) {
      exclude(
        post,
        'FUTURE_PUBLISHED_AT',
        `publishedAtMs (${publishedAtMs}) is in the future relative to asOfMs (${nowMs})`,
      )
      continue
    }

    // 5. Deduplicate by post id and (platform, externalPostId).
    const postId = typeof post.id === 'string' && ID_RE.test(post.id) ? post.id : ''
    if (!postId) {
      exclude(post, 'INVALID_POST_STATUS', 'post id must be a valid identifier')
      continue
    }

    const dupById = seenPostIds.get(postId)
    if (dupById !== undefined) {
      exclude(post, 'DUPLICATE_POST_ID', `duplicate post id "${postId}"`, dupById)
      continue
    }

    const externalPostId = post.externalPostId.trim()
    const externalKey = `${platform}\u0000${externalPostId}`
    const dupByExternal = seenExternalKeys.get(externalKey)
    if (dupByExternal !== undefined) {
      exclude(
        post,
        'DUPLICATE_EXTERNAL_POST',
        `duplicate external post (${platform}, ${externalPostId}) already counted via "${dupByExternal}"`,
        dupByExternal,
      )
      continue
    }

    seenPostIds.set(postId, postId)
    seenExternalKeys.set(externalKey, postId)
    countedPosts.push(
      Object.freeze({
        id: postId,
        clientId: post.clientId,
        channelId: post.channelId,
        platform,
        contentKind,
        externalPostId,
        externalUrl: post.externalUrl.trim(),
        publishedAtMs,
      }),
    )
  }

  const counted = countedPosts.length
  const remaining = Math.max(0, target.targetCount - counted)
  const surplus = Math.max(0, counted - target.targetCount)
  const met = counted >= target.targetCount
  const completionBps = computeFloorBps(counted, target.targetCount)
  const pacing = buildPacing(target, counted, nowMs)

  return Object.freeze({
    targetId: target.id,
    clientId: target.clientId,
    channelId: target.channelId,
    month: target.month,
    timeZone: target.timeZone,
    monthStartMs: target.window.startMs,
    monthEndMs: target.window.endMs,
    asOfMs: nowMs,
    counted,
    target: target.targetCount,
    remaining,
    surplus,
    met,
    completionBps,
    pacing,
    countedPosts: Object.freeze(countedPosts),
    excludedPosts: Object.freeze(excludedPosts),
    exclusionCounts: Object.freeze({ ...exclusionCounts }),
  })
}

export function evaluateMonthlyTarget(
  state: TargetsState,
  targetId: string,
  posts: readonly ContentPostCandidate[],
  nowMs: number,
): TargetProgressReport {
  const target = getMonthlyTarget(state, targetId)
  return evaluateTargetProgress(target, posts, nowMs)
}

export function evaluateClientMonth(
  state: TargetsState,
  clientId: string,
  month: string,
  posts: readonly ContentPostCandidate[],
  nowMs: number,
): ClientMonthSummary {
  const cleanClient = assertIdentifier(clientId, 'clientId')
  assertClockMs(nowMs, 'nowMs')
  const targets = listTargets(state, { clientId: cleanClient, month })
  const reports = targets.map((target) => evaluateTargetProgress(target, posts, nowMs))

  let targetsMet = 0
  let totalCounted = 0
  let totalTargetCount = 0
  let totalRemaining = 0
  for (const report of reports) {
    if (report.met) targetsMet += 1
    totalCounted += report.counted
    totalTargetCount += report.target
    totalRemaining += report.remaining
  }

  return Object.freeze({
    clientId: cleanClient,
    month,
    asOfMs: nowMs,
    totalTargets: reports.length,
    targetsMet,
    totalCounted,
    totalTargetCount,
    totalRemaining,
    overallCompletionBps: computeFloorBps(totalCounted, totalTargetCount),
    reports: Object.freeze(reports),
  })
}
