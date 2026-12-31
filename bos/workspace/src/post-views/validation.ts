// Pure validation helpers and key canonicalization for post view snapshots.
import {
  PostViewsError,
  SUPPORTED_PLATFORMS,
  type ConnectedAccount,
  type ConnectedAccountStatus,
  type PostKey,
  type PostMetrics,
  type PostViewsPolicy,
  type SocialPlatform,
} from './model.ts'

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/
const HANDLE_RE = /^@?[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/
const PLATFORM_SET = new Set<string>(SUPPORTED_PLATFORMS)
const STATUS_SET = new Set<ConnectedAccountStatus>(['connected', 'paused', 'disconnected'])

export function assertClockMs(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new PostViewsError('INVALID_CLOCK', `${field} must be a non-negative safe integer timestamp in ms`)
  }
  return value
}

export function assertPositiveDurationMs(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
    throw new PostViewsError('INVALID_INPUT', `${field} must be a positive safe integer in ms`)
  }
  return value
}

export function assertIdentifier(value: unknown, field: string): string {
  if (typeof value !== 'string' || !ID_RE.test(value)) {
    throw new PostViewsError('INVALID_INPUT', `${field} must be a valid identifier`)
  }
  return value
}

export function assertHandle(value: unknown, field = 'handle'): string {
  if (typeof value !== 'string' || !HANDLE_RE.test(value.trim())) {
    throw new PostViewsError('INVALID_INPUT', `${field} must be a valid account handle`)
  }
  return value.trim()
}

export function assertOptionalNote(value: unknown, field = 'note', maxLength = 300): string | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > maxLength || CONTROL_CHAR_RE.test(value)) {
    throw new PostViewsError('INVALID_INPUT', `${field} must be a clean non-empty string (<= ${maxLength} chars)`)
  }
  return value.trim()
}

export function assertPlatform(value: unknown, field = 'platform'): SocialPlatform {
  if (typeof value !== 'string' || !PLATFORM_SET.has(value)) {
    throw new PostViewsError('INVALID_PLATFORM', `${field} "${String(value)}" is not a supported platform`)
  }
  return value as SocialPlatform
}

export function assertAccountStatus(value: unknown, field = 'status'): ConnectedAccountStatus {
  if (typeof value !== 'string' || !STATUS_SET.has(value as ConnectedAccountStatus)) {
    throw new PostViewsError('INVALID_INPUT', `${field} "${String(value)}" is not a valid account status`)
  }
  return value as ConnectedAccountStatus
}

export function assertNonNegativeInt(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new PostViewsError('INVALID_METRICS', `${field} must be a non-negative safe integer`)
  }
  return value
}

export function validatePostMetrics(metrics: PostMetrics): PostMetrics {
  if (!metrics || typeof metrics !== 'object') {
    throw new PostViewsError('INVALID_METRICS', 'metrics must be an object')
  }
  return Object.freeze({
    views: assertNonNegativeInt(metrics.views, 'metrics.views'),
    likes: assertNonNegativeInt(metrics.likes, 'metrics.likes'),
    comments: assertNonNegativeInt(metrics.comments, 'metrics.comments'),
    shares: assertNonNegativeInt(metrics.shares, 'metrics.shares'),
  })
}

export function validatePostViewsPolicy(policy: PostViewsPolicy): PostViewsPolicy {
  if (
    policy.monotonicityMode !== 'strict_views' &&
    policy.monotonicityMode !== 'strict_all' &&
    policy.monotonicityMode !== 'allow_regression'
  ) {
    throw new PostViewsError('INVALID_INPUT', `unsupported monotonicityMode "${String(policy.monotonicityMode)}"`)
  }
  if (typeof policy.maxClockSkewMs !== 'number' || !Number.isSafeInteger(policy.maxClockSkewMs) || policy.maxClockSkewMs < 0) {
    throw new PostViewsError('INVALID_INPUT', 'policy.maxClockSkewMs must be a non-negative safe integer')
  }
  assertPositiveDurationMs(policy.defaultMaxStaleMs, 'policy.defaultMaxStaleMs')
  return policy
}

export function makeCanonicalPostKey(key: PostKey): string {
  return [
    encodeURIComponent(key.clientId),
    encodeURIComponent(key.accountId),
    encodeURIComponent(key.platform),
    encodeURIComponent(key.externalPostId),
  ].join('|')
}

export function metricsEqual(a: PostMetrics, b: PostMetrics): boolean {
  return (
    a.views === b.views &&
    a.likes === b.likes &&
    a.comments === b.comments &&
    a.shares === b.shares
  )
}

export function assertAccountOwnedByClient(
  account: ConnectedAccount | undefined,
  clientId: string,
  accountId: string,
): ConnectedAccount {
  if (!account) {
    throw new PostViewsError('ACCOUNT_NOT_FOUND', `connected account "${accountId}" does not exist`)
  }
  if (account.clientId !== clientId) {
    throw new PostViewsError(
      'CROSS_CLIENT_ACCOUNT_FORBIDDEN',
      `account "${accountId}" belongs to another client and cannot be accessed by "${clientId}"`,
    )
  }
  return account
}

export function compareCodepoint(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}
