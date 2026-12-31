// Pure domain types and error definitions for public tokened intake form links.

export type IntakeErrorCode =
  | 'INVALID_LINK_CONFIG'
  | 'INVALID_CLOCK'
  | 'LINK_NOT_FOUND'
  | 'LINK_DISABLED'
  | 'LINK_REVOKED'
  | 'LINK_EXPIRED'
  | 'INVALID_TOKEN'
  | 'HONEYPOT_TRIGGERED'
  | 'PAYLOAD_TOO_LARGE'
  | 'INVALID_FIELD'
  | 'MISSING_REQUIRED_FIELD'
  | 'UNKNOWN_FIELD'
  | 'RATE_LIMITED'
  | 'DUPLICATE_SUBMISSION_ID'

export class IntakeError extends Error {
  readonly code: IntakeErrorCode
  readonly field?: string
  readonly retryAfterMs?: number

  constructor(
    code: IntakeErrorCode,
    message: string,
    extra?: { field?: string; retryAfterMs?: number },
  ) {
    super(message)
    this.name = 'IntakeError'
    this.code = code
    if (extra?.field !== undefined) this.field = extra.field
    if (extra?.retryAfterMs !== undefined) this.retryAfterMs = extra.retryAfterMs
  }
}

export type IntakeFieldKind =
  | 'text'
  | 'email'
  | 'number'
  | 'integer'
  | 'boolean'
  | 'select'
  | 'url'
  | 'date'

export interface IntakeFieldSpec {
  readonly key: string
  readonly label: string
  readonly kind: IntakeFieldKind
  readonly required?: boolean
  readonly maxLength?: number
  readonly min?: number
  readonly max?: number
  readonly options?: readonly string[]
  readonly targetColumn?: string
}

export interface IntakeRateLimitPolicy {
  /** Sliding window duration in milliseconds. Defaults to 3_600_000 (1 hour). */
  readonly windowMs: number
  /** Maximum requests allowed per source key on one link within `windowMs`. */
  readonly maxPerSourcePerWindow: number
  /** Maximum aggregate requests allowed across all sources on one link within `windowMs`. */
  readonly maxPerLinkPerWindow: number
}

export type IntakeLinkStatus = 'active' | 'disabled' | 'revoked'

export interface IntakeLink {
  readonly id: string
  readonly token: string
  readonly tableId: string
  readonly title: string
  readonly fields: readonly IntakeFieldSpec[]
  readonly honeypotField: string
  readonly maxPayloadBytes: number
  readonly rateLimit: IntakeRateLimitPolicy
  readonly status: IntakeLinkStatus
  readonly createdAtMs: number
  readonly expiresAtMs?: number
  readonly revokedAtMs?: number
  readonly revokedBy?: string
  readonly revokedReason?: string
}

export interface IntakeRateEvent {
  readonly atMs: number
  readonly linkId: string
  readonly sourceKey: string
}

export type IntakeFieldValue = string | number | boolean | null

export interface IntakeTableRow {
  readonly id: string
  readonly tableId: string
  readonly linkId: string
  readonly submittedAtMs: number
  readonly sourceKey: string
  readonly values: Readonly<Record<string, IntakeFieldValue>>
}

export type IntakeAuditKind =
  | 'link_created'
  | 'link_disabled'
  | 'link_enabled'
  | 'link_revoked'
  | 'submission_accepted'
  | 'submission_rejected'

export interface IntakeAuditEvent {
  readonly seq: number
  readonly atMs: number
  readonly kind: IntakeAuditKind
  readonly linkId: string
  readonly actorId?: string
  readonly sourceKey?: string
  readonly submissionId?: string
  readonly code?: IntakeErrorCode
  readonly reason?: string
}

export interface IntakeState {
  readonly links: Readonly<Record<string, IntakeLink>>
  readonly rows: readonly IntakeTableRow[]
  readonly rateEvents: readonly IntakeRateEvent[]
  readonly audit: readonly IntakeAuditEvent[]
}

export interface CreateIntakeLinkInput {
  readonly id: string
  readonly token: string
  readonly tableId: string
  readonly title: string
  readonly fields: readonly IntakeFieldSpec[]
  readonly honeypotField?: string
  readonly maxPayloadBytes?: number
  readonly rateLimit?: Partial<IntakeRateLimitPolicy>
  readonly createdAtMs: number
  readonly createdBy: string
  readonly expiresAtMs?: number
}

export interface ToggleIntakeLinkInput {
  readonly linkId: string
  readonly actorId: string
  readonly nowMs: number
  readonly reason?: string
}

export interface SubmitIntakeInput {
  readonly linkId: string
  readonly token: string
  readonly sourceKey: string
  readonly submissionId: string
  readonly nowMs: number
  readonly payload: Readonly<Record<string, unknown>>
  readonly honeypotValue?: unknown
}

export type RateLimitDecision =
  | {
      readonly allowed: true
      readonly windowMs: number
      readonly remainingForSource: number
      readonly remainingForLink: number
      readonly resetAtMs: number
    }
  | {
      readonly allowed: false
      readonly scope: 'source' | 'link'
      readonly windowMs: number
      readonly count: number
      readonly limit: number
      readonly retryAfterMs: number
      readonly resetAtMs: number
    }

export type SubmitIntakeResult =
  | {
      readonly ok: true
      readonly state: IntakeState
      readonly row: IntakeTableRow
      readonly rateLimit: Extract<RateLimitDecision, { readonly allowed: true }>
    }
  | {
      readonly ok: false
      readonly code: IntakeErrorCode
      readonly message: string
      readonly state: IntakeState
      readonly field?: string
      readonly retryAfterMs?: number
    }

export const ONE_HOUR_MS = 3_600_000
export const DEFAULT_HONEYPOT_FIELD = '_hp_website'
export const DEFAULT_MAX_PAYLOAD_BYTES = 16_384
export const HARD_MAX_PAYLOAD_BYTES = 262_144
export const DEFAULT_RATE_LIMIT: IntakeRateLimitPolicy = Object.freeze({
  windowMs: ONE_HOUR_MS,
  maxPerSourcePerWindow: 10,
  maxPerLinkPerWindow: 100,
})
