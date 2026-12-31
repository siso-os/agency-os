// Pure domain types, constants, and error definitions for client-scoped room automations.

export const ONE_HOUR_MS = 3_600_000
export const DEFAULT_MAX_WRITES_PER_HOUR = 20
export const HARD_MAX_WRITES_PER_HOUR = 1_000
export const DEFAULT_MAX_PAYLOAD_BYTES = 4_096
export const HARD_MAX_PAYLOAD_BYTES = 32_768
export const DEFAULT_MAX_FIELDS = 16
export const HARD_MAX_FIELDS = 64
export const DEFAULT_MAX_FIELD_STRING_LENGTH = 512

export type RoomStatus = 'active' | 'archived' | 'locked'

export type RoomAutomationMode = 'live' | 'dry_run'

export type RoomAutomationErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_CLOCK'
  | 'INVALID_RULE_CONFIG'
  | 'DUPLICATE_ROOM_ID'
  | 'DUPLICATE_RULE_ID'
  | 'ROOM_NOT_FOUND'
  | 'ROOM_ARCHIVED'
  | 'ROOM_LOCKED'
  | 'RULE_NOT_FOUND'
  | 'RULE_DISABLED'
  | 'CROSS_CLIENT_ROOM_FORBIDDEN'
  | 'CROSS_CLIENT_EVENT_FORBIDDEN'
  | 'ROOM_SCOPE_MISMATCH'
  | 'TRIGGER_MISMATCH'
  | 'PAYLOAD_TOO_LARGE'
  | 'PAYLOAD_FIELD_LIMIT_EXCEEDED'
  | 'INVALID_PAYLOAD'
  | 'IDEMPOTENCY_CONFLICT'
  | 'RATE_LIMITED'

export class RoomAutomationError extends Error {
  readonly code: RoomAutomationErrorCode
  readonly retryAfterMs?: number
  readonly resetAtMs?: number

  constructor(
    code: RoomAutomationErrorCode,
    message: string,
    extra?: { retryAfterMs?: number; resetAtMs?: number },
  ) {
    super(message)
    this.name = 'RoomAutomationError'
    this.code = code
    if (extra?.retryAfterMs !== undefined) this.retryAfterMs = extra.retryAfterMs
    if (extra?.resetAtMs !== undefined) this.resetAtMs = extra.resetAtMs
  }
}

export interface ClientRoomRecord {
  readonly id: string
  readonly clientId: string
  readonly name: string
  readonly status: RoomStatus
  readonly createdAtMs: number
  readonly updatedAtMs: number
}

export interface RegisterClientRoomInput {
  readonly id: string
  readonly clientId: string
  readonly name: string
  readonly status?: RoomStatus
  readonly nowMs: number
}

export interface SetClientRoomStatusInput {
  readonly roomId: string
  readonly status: RoomStatus
  readonly actorId: string
  readonly nowMs: number
}

export interface RoomAutomationRule {
  readonly id: string
  readonly clientId: string
  readonly roomId: string
  readonly name: string
  readonly triggerKind: string
  readonly enabled: boolean
  readonly maxWritesPerHour: number
  readonly windowMs: number
  readonly maxPayloadBytes: number
  readonly maxFields: number
  readonly createdAtMs: number
  readonly updatedAtMs: number
  readonly createdBy: string
}

export interface CreateRoomAutomationInput {
  readonly id: string
  readonly clientId: string
  readonly roomId: string
  readonly name: string
  readonly triggerKind: string
  readonly enabled?: boolean
  readonly maxWritesPerHour?: number
  readonly windowMs?: number
  readonly maxPayloadBytes?: number
  readonly maxFields?: number
  readonly nowMs: number
  readonly createdBy: string
}

export interface ToggleRoomAutomationInput {
  readonly ruleId: string
  readonly actorId: string
  readonly nowMs: number
}

export type RoomPayloadPrimitive = string | number | boolean

export interface RoomAutomationTriggerEvent {
  readonly id: string
  readonly clientId: string
  readonly kind: string
  readonly occurredAtMs: number
}

export interface RoomAutomationPayload {
  readonly body: string
  readonly metadata?: Readonly<Record<string, RoomPayloadPrimitive>>
}

export interface ExecuteRoomAutomationInput {
  readonly ruleId: string
  /** Optional explicit destination room check; must still match rule.roomId and rule.clientId. */
  readonly targetRoomId?: string
  readonly idempotencyKey: string
  readonly event: RoomAutomationTriggerEvent
  readonly payload: RoomAutomationPayload
  readonly nowMs: number
  readonly dryRun?: boolean
}

export interface RoomMessage {
  readonly id: string
  readonly clientId: string
  readonly roomId: string
  readonly ruleId: string
  readonly eventId: string
  readonly triggerKind: string
  readonly idempotencyKey: string
  readonly body: string
  readonly metadata: Readonly<Record<string, RoomPayloadPrimitive>>
  readonly payloadBytes: number
  readonly writtenAtMs: number
}

export interface RoomMessagePreview {
  readonly clientId: string
  readonly roomId: string
  readonly ruleId: string
  readonly eventId: string
  readonly triggerKind: string
  readonly idempotencyKey: string
  readonly body: string
  readonly metadata: Readonly<Record<string, RoomPayloadPrimitive>>
  readonly payloadBytes: number
}

export interface RuleRateEvent {
  readonly ruleId: string
  readonly atMs: number
}

export type RuleRateLimitDecision =
  | {
      readonly allowed: true
      readonly windowMs: number
      readonly usedInWindow: number
      readonly remaining: number
      readonly limit: number
      readonly resetAtMs: number
    }
  | {
      readonly allowed: false
      readonly windowMs: number
      readonly usedInWindow: number
      readonly remaining: 0
      readonly limit: number
      readonly retryAfterMs: number
      readonly resetAtMs: number
    }

export interface RoomAutomationReceipt {
  readonly mode: RoomAutomationMode
  readonly written: boolean
  readonly replayed: boolean
  readonly messageId: string | null
  readonly ruleId: string
  readonly clientId: string
  readonly roomId: string
  readonly eventId: string
  readonly idempotencyKey: string
  readonly evaluatedAtMs: number
  readonly writtenAtMs: number | null
  readonly payloadBytes: number
  readonly rateLimit: {
    readonly windowMs: number
    readonly usedInWindow: number
    readonly remaining: number
    readonly limit: number
    readonly resetAtMs: number
  }
  readonly previewMessage: RoomMessagePreview
}

export interface IdempotencyRecord {
  readonly key: string
  readonly ruleId: string
  readonly fingerprint: string
  readonly receipt: RoomAutomationReceipt
}

export type RoomAutomationAuditKind =
  | 'room_registered'
  | 'room_status_changed'
  | 'rule_created'
  | 'rule_enabled'
  | 'rule_disabled'
  | 'write_committed'
  | 'write_replayed'
  | 'dry_run_evaluated'
  | 'execution_refused'

export interface RoomAutomationAuditEntry {
  readonly seq: number
  readonly atMs: number
  readonly kind: RoomAutomationAuditKind
  readonly ruleId?: string
  readonly clientId?: string
  readonly roomId?: string
  readonly eventId?: string
  readonly idempotencyKey?: string
  readonly actorId?: string
  readonly code?: RoomAutomationErrorCode
  readonly detail?: string
}

export interface RoomAutomationsState {
  readonly rooms: Readonly<Record<string, ClientRoomRecord>>
  readonly rules: Readonly<Record<string, RoomAutomationRule>>
  readonly messages: readonly RoomMessage[]
  readonly rateEvents: readonly RuleRateEvent[]
  readonly idempotency: Readonly<Record<string, IdempotencyRecord>>
  readonly audit: readonly RoomAutomationAuditEntry[]
  readonly nextMessageSeq: number
}

export type ExecuteRoomAutomationResult =
  | {
      readonly ok: true
      readonly state: RoomAutomationsState
      readonly receipt: RoomAutomationReceipt
      readonly message: RoomMessage | null
    }
  | {
      readonly ok: false
      readonly code: RoomAutomationErrorCode
      readonly message: string
      readonly state: RoomAutomationsState
      readonly retryAfterMs?: number
      readonly resetAtMs?: number
    }
