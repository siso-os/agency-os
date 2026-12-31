// Pure sliding-window per-hour rate limiter for room automation rules with injected clock.
import {
  HARD_MAX_WRITES_PER_HOUR,
  RoomAutomationError,
  type RuleRateEvent,
  type RuleRateLimitDecision,
} from './model.ts'

export function assertClockMs(value: unknown, label = 'nowMs'): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new RoomAutomationError(
      'INVALID_CLOCK',
      `${label} must be a non-negative safe integer timestamp in ms`,
    )
  }
  return value
}

export function validateRatePolicy(
  maxWritesPerHour: number,
  windowMs: number,
): { readonly maxWritesPerHour: number; readonly windowMs: number } {
  if (
    !Number.isSafeInteger(maxWritesPerHour) ||
    maxWritesPerHour < 1 ||
    maxWritesPerHour > HARD_MAX_WRITES_PER_HOUR
  ) {
    throw new RoomAutomationError(
      'INVALID_RULE_CONFIG',
      `maxWritesPerHour must be a safe integer between 1 and ${HARD_MAX_WRITES_PER_HOUR}`,
    )
  }
  if (!Number.isSafeInteger(windowMs) || windowMs <= 0) {
    throw new RoomAutomationError(
      'INVALID_RULE_CONFIG',
      'windowMs must be a positive safe integer in milliseconds',
    )
  }
  return Object.freeze({ maxWritesPerHour, windowMs })
}

/**
 * Drops events strictly outside the active sliding window (`nowMs - event.atMs >= retentionMs`).
 * Future-stamped events (`event.atMs > nowMs`) are retained so clock rewinds fail closed.
 */
export function pruneRuleRateEvents(
  events: readonly RuleRateEvent[],
  nowMs: number,
  retentionMs: number,
): readonly RuleRateEvent[] {
  assertClockMs(nowMs, 'nowMs')
  if (!Number.isSafeInteger(retentionMs) || retentionMs <= 0) {
    throw new RoomAutomationError('INVALID_RULE_CONFIG', 'retentionMs must be a positive safe integer')
  }
  const cutoff = nowMs - retentionMs
  return Object.freeze(events.filter((entry) => entry.atMs > cutoff))
}

/**
 * Evaluates a rule's per-window sliding rate cap at `nowMs`.
 * An event at `t0` expires at exact boundary `t0 + windowMs` (`nowMs - t0 >= windowMs`).
 * When `consume` is false (dry-run or read-only inspection), remaining reflects current unused capacity.
 */
export function evaluateRuleRateLimit(
  events: readonly RuleRateEvent[],
  ruleId: string,
  limit: number,
  windowMs: number,
  nowMs: number,
  consume = true,
): RuleRateLimitDecision {
  assertClockMs(nowMs, 'nowMs')
  const cutoff = nowMs - windowMs

  let count = 0
  let oldestAt = Number.POSITIVE_INFINITY

  for (const event of events) {
    if (event.ruleId !== ruleId) continue
    if (event.atMs <= cutoff) continue
    count += 1
    if (event.atMs < oldestAt) oldestAt = event.atMs
  }

  if (count >= limit) {
    const resetAtMs = oldestAt + windowMs
    const retryAfterMs = Math.max(1, resetAtMs - nowMs)
    return Object.freeze({
      allowed: false,
      windowMs,
      usedInWindow: count,
      remaining: 0,
      limit,
      retryAfterMs,
      resetAtMs,
    })
  }

  const usedAfter = consume ? count + 1 : count
  const oldestReference = Number.isFinite(oldestAt) ? oldestAt : nowMs

  return Object.freeze({
    allowed: true,
    windowMs,
    usedInWindow: usedAfter,
    remaining: Math.max(0, limit - usedAfter),
    limit,
    resetAtMs: oldestReference + windowMs,
  })
}
