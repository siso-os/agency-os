// Pure deterministic daily shadow-sync scheduler, timezone-aware cutoff planner,
// idempotent run-key management, and fail-closed retry/backoff state transitions.

import {
  ShadowSyncError,
  type DailyParityReport,
  type DailyShadowScheduleConfig,
  type ShadowRetryPolicy,
  type ShadowRunAuditEntry,
  type ShadowRunStatus,
  type ShadowSyncRun,
  type ShadowSyncState,
} from './model.ts'

export const DEFAULT_SHADOW_RETRY_POLICY: ShadowRetryPolicy = {
  maxAttempts: 5,
  baseBackoffMs: 60_000,
  maxBackoffMs: 3_600_000,
}

const LOCAL_DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const ONE_DAY_MS = 86_400_000

export function assertClockMs(value: number, label: string): void {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new ShadowSyncError('INVALID_CLOCK', `${label} must be a non-negative safe integer epoch ms.`)
  }
}

export function assertNonEmptyString(value: string, label: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new ShadowSyncError('INVALID_INPUT', `${label} must be a non-empty string.`)
  }
  return value.trim()
}

/** Validates a canonical `YYYY-MM-DD` calendar date (including real month/leap-year boundaries). */
export function assertValidLocalDay(localDay: string): string {
  if (typeof localDay !== 'string') {
    throw new ShadowSyncError('INVALID_LOCAL_DAY', 'localDay must be a YYYY-MM-DD string.')
  }
  const trimmed = localDay.trim()
  const match = LOCAL_DAY_PATTERN.exec(trimmed)
  if (!match) {
    throw new ShadowSyncError('INVALID_LOCAL_DAY', `localDay must match YYYY-MM-DD; got ${JSON.stringify(localDay)}.`)
  }
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const utc = new Date(Date.UTC(year, month - 1, day))
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() + 1 !== month ||
    utc.getUTCDate() !== day
  ) {
    throw new ShadowSyncError('INVALID_LOCAL_DAY', `Invalid calendar date: ${JSON.stringify(localDay)}.`)
  }
  return trimmed
}

/** Pure UTC calendar arithmetic shifting a `YYYY-MM-DD` local day by `deltaDays` (immune to DST). */
export function shiftLocalDay(localDay: string, deltaDays: number): string {
  const valid = assertValidLocalDay(localDay)
  if (!Number.isSafeInteger(deltaDays)) {
    throw new ShadowSyncError('INVALID_INPUT', 'deltaDays must be a safe integer.')
  }
  const [y, m, d] = valid.split('-').map(Number) as [number, number, number]
  const shifted = new Date(Date.UTC(y, m - 1, d) + deltaDays * ONE_DAY_MS)
  const sy = String(shifted.getUTCFullYear()).padStart(4, '0')
  const sm = String(shifted.getUTCMonth() + 1).padStart(2, '0')
  const sd = String(shifted.getUTCDate()).padStart(2, '0')
  return `${sy}-${sm}-${sd}`
}

export function previousLocalDay(localDay: string): string {
  return shiftLocalDay(localDay, -1)
}

export function nextLocalDay(localDay: string): string {
  return shiftLocalDay(localDay, 1)
}

/** Resolves an epoch timestamp into local calendar day, hour (`0..23`), and minute (`0..59`) in an IANA timezone. */
export function resolveLocalDateTime(
  epochMs: number,
  timeZone: string,
): { readonly localDay: string; readonly hour: number; readonly minute: number } {
  assertClockMs(epochMs, 'epochMs')
  const tz = assertNonEmptyString(timeZone, 'timeZone')

  let formatter: Intl.DateTimeFormat
  try {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
  } catch {
    throw new ShadowSyncError('INVALID_TIMEZONE', `Invalid IANA timezone: ${JSON.stringify(timeZone)}.`)
  }

  const parts = formatter.formatToParts(new Date(epochMs))
  const get = (type: Intl.DateTimeFormatPartTypes): string => {
    const found = parts.find((part) => part.type === type)?.value
    if (!found) {
      throw new ShadowSyncError('INVALID_TIMEZONE', `Could not resolve ${type} for timezone ${tz}.`)
    }
    return found
  }

  const year = get('year')
  const month = get('month')
  const day = get('day')
  // Some ICU implementations emit '24' for midnight even under h23; normalize to 0.
  const rawHour = Number(get('hour'))
  const hour = rawHour === 24 ? 0 : rawHour
  const minute = Number(get('minute'))

  return {
    localDay: assertValidLocalDay(`${year}-${month}-${day}`),
    hour,
    minute,
  }
}

/** Deterministic idempotent run key per `(businessId, localDay)`. */
export function computeShadowRunKey(businessId: string, localDay: string): string {
  const biz = assertNonEmptyString(businessId, 'businessId')
  const day = assertValidLocalDay(localDay)
  return `shadow:${biz}:${day}`
}

export function validateRetryPolicy(policy?: ShadowRetryPolicy): ShadowRetryPolicy {
  const effective = policy ?? DEFAULT_SHADOW_RETRY_POLICY
  if (!effective || typeof effective !== 'object') {
    throw new ShadowSyncError('INVALID_RETRY_POLICY', 'retryPolicy must be an object.')
  }
  if (!Number.isSafeInteger(effective.maxAttempts) || effective.maxAttempts < 1) {
    throw new ShadowSyncError('INVALID_RETRY_POLICY', 'maxAttempts must be a safe integer >= 1.')
  }
  if (!Number.isSafeInteger(effective.baseBackoffMs) || effective.baseBackoffMs < 1) {
    throw new ShadowSyncError('INVALID_RETRY_POLICY', 'baseBackoffMs must be a safe integer >= 1.')
  }
  if (!Number.isSafeInteger(effective.maxBackoffMs) || effective.maxBackoffMs < effective.baseBackoffMs) {
    throw new ShadowSyncError('INVALID_RETRY_POLICY', 'maxBackoffMs must be >= baseBackoffMs.')
  }
  return {
    maxAttempts: effective.maxAttempts,
    baseBackoffMs: effective.baseBackoffMs,
    maxBackoffMs: effective.maxBackoffMs,
  }
}

/** Pure deterministic exponential retry backoff (`min(maxBackoffMs, baseBackoffMs * 2^(attempt - 1))`). */
export function computeRetryBackoffMs(
  attempt: number,
  baseBackoffMs: number,
  maxBackoffMs: number,
): number {
  if (!Number.isSafeInteger(attempt) || attempt < 1) {
    throw new ShadowSyncError('INVALID_RETRY_POLICY', 'attempt must be a safe integer >= 1.')
  }
  const shift = Math.min(attempt - 1, 30)
  const raw = baseBackoffMs * (1 << shift)
  if (!Number.isSafeInteger(raw) || raw > maxBackoffMs) {
    return maxBackoffMs
  }
  return raw
}

export function emptyShadowSyncState(): ShadowSyncState {
  return { runs: {} }
}

function getRunOrThrow(state: ShadowSyncState, runKey: string): ShadowSyncRun {
  const key = assertNonEmptyString(runKey, 'runKey')
  const run = state.runs[key]
  if (!run) {
    throw new ShadowSyncError('RUN_NOT_FOUND', `Shadow sync run ${key} does not exist.`)
  }
  return run
}

function appendAudit(
  run: ShadowSyncRun,
  to: ShadowRunStatus,
  atMs: number,
  note: string,
): readonly ShadowRunAuditEntry[] {
  return [...run.history, { atMs, from: run.status, to, note }]
}

/**
 * Resolves the target `localDay` eligible for shadow sync at `nowMs` given a timezone-aware daily cutoff.
 */
export function resolveTargetShadowDay(
  config: DailyShadowScheduleConfig,
  nowMs: number,
): { readonly targetLocalDay: string; readonly currentLocalDay: string; readonly pastCutoff: boolean } {
  assertClockMs(nowMs, 'nowMs')
  if (!Number.isSafeInteger(config.cutoffHour) || config.cutoffHour < 0 || config.cutoffHour > 23) {
    throw new ShadowSyncError('INVALID_CUTOFF', 'cutoffHour must be an integer between 0 and 23.')
  }
  if (!Number.isSafeInteger(config.cutoffMinute) || config.cutoffMinute < 0 || config.cutoffMinute > 59) {
    throw new ShadowSyncError('INVALID_CUTOFF', 'cutoffMinute must be an integer between 0 and 59.')
  }
  const targetOffset = config.targetDayOffset ?? 0
  if (targetOffset !== 0 && targetOffset !== -1) {
    throw new ShadowSyncError('INVALID_CUTOFF', 'targetDayOffset must be 0 or -1.')
  }

  const local = resolveLocalDateTime(nowMs, config.timeZone)
  const pastCutoff =
    local.hour > config.cutoffHour ||
    (local.hour === config.cutoffHour && local.minute >= config.cutoffMinute)
  const offset = targetOffset + (pastCutoff ? 0 : -1)
  return {
    targetLocalDay: shiftLocalDay(local.localDay, offset),
    currentLocalDay: local.localDay,
    pastCutoff,
  }
}

/**
 * Schedules a shadow sync run for `(businessId, localDay)` idempotently.
 * If a run for that `(businessId, localDay)` already exists, returns it unchanged with `created: false`.
 */
export function scheduleShadowSyncRun(
  state: ShadowSyncState,
  input: {
    readonly businessId: string
    readonly localDay: string
    readonly scheduledAtMs: number
    readonly retryPolicy?: ShadowRetryPolicy
  },
): { readonly state: ShadowSyncState; readonly run: ShadowSyncRun; readonly created: boolean } {
  const businessId = assertNonEmptyString(input.businessId, 'businessId')
  const localDay = assertValidLocalDay(input.localDay)
  assertClockMs(input.scheduledAtMs, 'scheduledAtMs')
  const policy = validateRetryPolicy(input.retryPolicy)
  const runKey = computeShadowRunKey(businessId, localDay)

  const existing = state.runs[runKey]
  if (existing) {
    return { state, run: existing, created: false }
  }

  const run: ShadowSyncRun = {
    runKey,
    businessId,
    localDay,
    status: 'scheduled',
    attempts: 0,
    maxAttempts: policy.maxAttempts,
    baseBackoffMs: policy.baseBackoffMs,
    maxBackoffMs: policy.maxBackoffMs,
    scheduledAtMs: input.scheduledAtMs,
    startedAtMs: null,
    completedAtMs: null,
    nextRetryAtMs: null,
    lastError: null,
    parityReport: null,
    history: [{ atMs: input.scheduledAtMs, from: null, to: 'scheduled', note: `Scheduled for ${localDay}` }],
  }

  return {
    created: true,
    run,
    state: {
      runs: { ...state.runs, [runKey]: run },
    },
  }
}

/**
 * Plans and idempotently schedules the eligible daily shadow sync run for `nowMs` using the configured timezone cutoff.
 */
export function planDailyShadowSync(
  state: ShadowSyncState,
  config: DailyShadowScheduleConfig,
  nowMs: number,
): {
  readonly state: ShadowSyncState
  readonly run: ShadowSyncRun
  readonly created: boolean
  readonly targetLocalDay: string
  readonly pastCutoff: boolean
} {
  const resolved = resolveTargetShadowDay(config, nowMs)
  const scheduled = scheduleShadowSyncRun(state, {
    businessId: config.businessId,
    localDay: resolved.targetLocalDay,
    scheduledAtMs: nowMs,
    retryPolicy: config.retryPolicy,
  })
  return {
    ...scheduled,
    targetLocalDay: resolved.targetLocalDay,
    pastCutoff: resolved.pastCutoff,
  }
}

/** Transitions a shadow sync run from `scheduled` -> `running` and increments `attempts`. */
export function startShadowSyncRun(
  state: ShadowSyncState,
  runKey: string,
  startedAtMs: number,
): { readonly state: ShadowSyncState; readonly run: ShadowSyncRun } {
  const existing = getRunOrThrow(state, runKey)
  assertClockMs(startedAtMs, 'startedAtMs')
  if (existing.status !== 'scheduled') {
    throw new ShadowSyncError(
      'INVALID_TRANSITION',
      `Cannot start shadow sync run ${existing.runKey} from status ${existing.status}; expected scheduled.`,
    )
  }
  const attempts = existing.attempts + 1
  const run: ShadowSyncRun = {
    ...existing,
    status: 'running',
    attempts,
    startedAtMs,
    nextRetryAtMs: null,
    history: appendAudit(existing, 'running', startedAtMs, `Started attempt ${attempts}`),
  }
  return {
    run,
    state: { runs: { ...state.runs, [existing.runKey]: run } },
  }
}

/** Transitions a `running` shadow sync run to `matched` (if 0 discrepancies) or `drifted`. */
export function completeShadowSyncRun(
  state: ShadowSyncState,
  runKey: string,
  parityReport: DailyParityReport,
  completedAtMs: number,
): { readonly state: ShadowSyncState; readonly run: ShadowSyncRun } {
  const existing = getRunOrThrow(state, runKey)
  assertClockMs(completedAtMs, 'completedAtMs')
  if (existing.status !== 'running') {
    throw new ShadowSyncError(
      'INVALID_TRANSITION',
      `Cannot complete shadow sync run ${existing.runKey} from status ${existing.status}; expected running.`,
    )
  }
  if (parityReport.businessId !== existing.businessId || parityReport.localDay !== existing.localDay) {
    throw new ShadowSyncError(
      'SNAPSHOT_MISMATCH',
      `Parity report (${parityReport.businessId}/${parityReport.localDay}) does not match run ${existing.runKey}.`,
    )
  }

  const nextStatus: ShadowRunStatus = parityReport.matched ? 'matched' : 'drifted'
  const note = parityReport.matched
    ? 'Parity matched with 0 VND drift and 0 discrepancies'
    : `Parity drifted (${parityReport.discrepancies.length} discrepancy(ies), abs VND drift=${parityReport.totalAbsVndDrift})`

  const run: ShadowSyncRun = {
    ...existing,
    status: nextStatus,
    completedAtMs,
    lastError: null,
    nextRetryAtMs: null,
    parityReport,
    history: appendAudit(existing, nextStatus, completedAtMs, note),
  }
  return {
    run,
    state: { runs: { ...state.runs, [existing.runKey]: run } },
  }
}

/** Transitions a `running` shadow sync run to `failed` and schedules deterministic retry backoff if attempts remain. */
export function failShadowSyncRun(
  state: ShadowSyncState,
  runKey: string,
  errorReason: string,
  failedAtMs: number,
): { readonly state: ShadowSyncState; readonly run: ShadowSyncRun } {
  const existing = getRunOrThrow(state, runKey)
  assertClockMs(failedAtMs, 'failedAtMs')
  const reason = assertNonEmptyString(errorReason, 'errorReason')
  if (existing.status !== 'running') {
    throw new ShadowSyncError(
      'INVALID_TRANSITION',
      `Cannot fail shadow sync run ${existing.runKey} from status ${existing.status}; expected running.`,
    )
  }

  const canRetry = existing.attempts < existing.maxAttempts
  const backoffMs = canRetry
    ? computeRetryBackoffMs(existing.attempts, existing.baseBackoffMs, existing.maxBackoffMs)
    : null
  const nextRetryAtMs = backoffMs !== null ? failedAtMs + backoffMs : null

  const run: ShadowSyncRun = {
    ...existing,
    status: 'failed',
    completedAtMs: failedAtMs,
    lastError: reason,
    nextRetryAtMs,
    history: appendAudit(
      existing,
      'failed',
      failedAtMs,
      canRetry ? `Failed (${reason}); retry eligible after ${backoffMs}ms` : `Failed permanently (${reason})`,
    ),
  }
  return {
    run,
    state: { runs: { ...state.runs, [existing.runKey]: run } },
  }
}

/** Transitions a `failed` run back to `scheduled` once retry backoff has elapsed and attempts remain. */
export function retryShadowSyncRun(
  state: ShadowSyncState,
  runKey: string,
  nowMs: number,
): { readonly state: ShadowSyncState; readonly run: ShadowSyncRun } {
  const existing = getRunOrThrow(state, runKey)
  assertClockMs(nowMs, 'nowMs')
  if (existing.status !== 'failed') {
    throw new ShadowSyncError(
      'INVALID_TRANSITION',
      `Cannot retry shadow sync run ${existing.runKey} in status ${existing.status}; expected failed.`,
    )
  }
  if (existing.attempts >= existing.maxAttempts || existing.nextRetryAtMs === null) {
    throw new ShadowSyncError(
      'MAX_ATTEMPTS_EXCEEDED',
      `Shadow sync run ${existing.runKey} exhausted ${existing.maxAttempts} attempt(s).`,
    )
  }
  if (nowMs < existing.nextRetryAtMs) {
    throw new ShadowSyncError(
      'RETRY_TOO_EARLY',
      `Shadow sync run ${existing.runKey} cannot retry before ${existing.nextRetryAtMs} (now=${nowMs}).`,
    )
  }

  const run: ShadowSyncRun = {
    ...existing,
    status: 'scheduled',
    nextRetryAtMs: null,
    history: appendAudit(existing, 'scheduled', nowMs, `Re-scheduled after failure (attempt ${existing.attempts}/${existing.maxAttempts})`),
  }
  return {
    run,
    state: { runs: { ...state.runs, [existing.runKey]: run } },
  }
}
