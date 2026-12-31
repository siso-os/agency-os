// Pure sliding-window per-hour rate limiter with injected clock.
import {
  IntakeError,
  type IntakeRateEvent,
  type IntakeRateLimitPolicy,
  type RateLimitDecision,
} from './model.ts'

export function assertClockMs(nowMs: number, label = 'nowMs'): number {
  if (typeof nowMs !== 'number' || !Number.isSafeInteger(nowMs) || nowMs < 0) {
    throw new IntakeError('INVALID_CLOCK', `${label} must be a non-negative safe integer timestamp in ms`)
  }
  return nowMs
}

export function validateRateLimitPolicy(policy: IntakeRateLimitPolicy): IntakeRateLimitPolicy {
  const { windowMs, maxPerSourcePerWindow, maxPerLinkPerWindow } = policy
  if (!Number.isSafeInteger(windowMs) || windowMs <= 0) {
    throw new IntakeError('INVALID_LINK_CONFIG', 'rateLimit.windowMs must be a positive safe integer')
  }
  if (!Number.isSafeInteger(maxPerSourcePerWindow) || maxPerSourcePerWindow <= 0) {
    throw new IntakeError(
      'INVALID_LINK_CONFIG',
      'rateLimit.maxPerSourcePerWindow must be a positive safe integer',
    )
  }
  if (!Number.isSafeInteger(maxPerLinkPerWindow) || maxPerLinkPerWindow < maxPerSourcePerWindow) {
    throw new IntakeError(
      'INVALID_LINK_CONFIG',
      'rateLimit.maxPerLinkPerWindow must be a safe integer >= maxPerSourcePerWindow',
    )
  }
  return Object.freeze({ windowMs, maxPerSourcePerWindow, maxPerLinkPerWindow })
}

/**
 * Drops events strictly outside the active sliding window (`nowMs - event.atMs >= retentionMs`).
 * Events with `event.atMs > nowMs` are preserved so clock rewinds fail closed.
 */
export function pruneRateEvents(
  events: readonly IntakeRateEvent[],
  nowMs: number,
  retentionMs: number,
): readonly IntakeRateEvent[] {
  assertClockMs(nowMs)
  if (!Number.isSafeInteger(retentionMs) || retentionMs <= 0) {
    throw new IntakeError('INVALID_LINK_CONFIG', 'retentionMs must be a positive safe integer')
  }
  const cutoff = nowMs - retentionMs
  return Object.freeze(events.filter((entry) => entry.atMs > cutoff))
}

/**
 * Evaluates both the per-source and aggregate per-link sliding-window quotas at `nowMs`.
 * An event at `t0` expires at `t0 + windowMs` (`nowMs - t0 >= windowMs`).
 */
export function evaluateSlidingWindow(
  events: readonly IntakeRateEvent[],
  linkId: string,
  sourceKey: string,
  policy: IntakeRateLimitPolicy,
  nowMs: number,
): RateLimitDecision {
  assertClockMs(nowMs)
  const cutoff = nowMs - policy.windowMs

  let sourceCount = 0
  let oldestSourceAt = Number.POSITIVE_INFINITY
  let linkCount = 0
  let oldestLinkAt = Number.POSITIVE_INFINITY

  for (const event of events) {
    if (event.linkId !== linkId) continue
    if (event.atMs <= cutoff) continue
    linkCount += 1
    if (event.atMs < oldestLinkAt) oldestLinkAt = event.atMs
    if (event.sourceKey === sourceKey) {
      sourceCount += 1
      if (event.atMs < oldestSourceAt) oldestSourceAt = event.atMs
    }
  }

  if (sourceCount >= policy.maxPerSourcePerWindow) {
    const resetAtMs = oldestSourceAt + policy.windowMs
    const retryAfterMs = Math.max(1, resetAtMs - nowMs)
    return Object.freeze({
      allowed: false,
      scope: 'source',
      windowMs: policy.windowMs,
      count: sourceCount,
      limit: policy.maxPerSourcePerWindow,
      retryAfterMs,
      resetAtMs,
    })
  }

  if (linkCount >= policy.maxPerLinkPerWindow) {
    const resetAtMs = oldestLinkAt + policy.windowMs
    const retryAfterMs = Math.max(1, resetAtMs - nowMs)
    return Object.freeze({
      allowed: false,
      scope: 'link',
      windowMs: policy.windowMs,
      count: linkCount,
      limit: policy.maxPerLinkPerWindow,
      retryAfterMs,
      resetAtMs,
    })
  }

  const nextSourceCount = sourceCount + 1
  const nextLinkCount = linkCount + 1
  const oldestAfterAccept = Number.isFinite(oldestSourceAt) ? oldestSourceAt : nowMs

  return Object.freeze({
    allowed: true,
    windowMs: policy.windowMs,
    remainingForSource: policy.maxPerSourcePerWindow - nextSourceCount,
    remainingForLink: policy.maxPerLinkPerWindow - nextLinkCount,
    resetAtMs: oldestAfterAccept + policy.windowMs,
  })
}
