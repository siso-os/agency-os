// Pure client-scoped room automation rules with fail-closed tenant isolation,
// idempotent replay, sliding-window per-hour rate limiting, and explicit dryRun vs live receipts.
import {
  DEFAULT_MAX_FIELDS,
  DEFAULT_MAX_FIELD_STRING_LENGTH,
  DEFAULT_MAX_PAYLOAD_BYTES,
  DEFAULT_MAX_WRITES_PER_HOUR,
  HARD_MAX_FIELDS,
  HARD_MAX_PAYLOAD_BYTES,
  ONE_HOUR_MS,
  RoomAutomationError,
  type ClientRoomRecord,
  type CreateRoomAutomationInput,
  type ExecuteRoomAutomationInput,
  type ExecuteRoomAutomationResult,
  type IdempotencyRecord,
  type RegisterClientRoomInput,
  type RoomAutomationAuditEntry,
  type RoomAutomationErrorCode,
  type RoomAutomationPayload,
  type RoomAutomationReceipt,
  type RoomAutomationRule,
  type RoomAutomationsState,
  type RoomMessage,
  type RoomMessagePreview,
  type RoomPayloadPrimitive,
  type RoomStatus,
  type RuleRateLimitDecision,
  type SetClientRoomStatusInput,
  type ToggleRoomAutomationInput,
} from './model.ts'
import {
  assertClockMs,
  evaluateRuleRateLimit,
  pruneRuleRateEvents,
  validateRatePolicy,
} from './rate-limit.ts'

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/
const FIELD_KEY_RE = /^[A-Za-z_][A-Za-z0-9_.-]{0,63}$/
const CONTROL_CHAR_STRICT_RE = /[\x00-\x1f\x7f]/
const CONTROL_CHAR_BODY_RE = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/
const VALID_ROOM_STATUSES = new Set<RoomStatus>(['active', 'archived', 'locked'])
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])
const UTF8_ENCODER = new TextEncoder()

function utf8ByteLength(value: string): number {
  return UTF8_ENCODER.encode(value).byteLength
}

function assertIdentifier(value: unknown, field: string): string {
  if (typeof value !== 'string' || !ID_RE.test(value)) {
    throw new RoomAutomationError('INVALID_INPUT', `${field} must be a valid identifier`)
  }
  return value
}

function isValidIdentifier(value: unknown): value is string {
  return typeof value === 'string' && ID_RE.test(value)
}

function assertCleanName(value: unknown, field: string, maxLength = 160): string {
  if (
    typeof value !== 'string' ||
    value.trim().length === 0 ||
    value.length > maxLength ||
    CONTROL_CHAR_STRICT_RE.test(value)
  ) {
    throw new RoomAutomationError(
      'INVALID_INPUT',
      `${field} must be a clean non-empty string (<= ${maxLength} chars)`,
    )
  }
  return value.trim()
}

function appendAudit(
  state: RoomAutomationsState,
  entry: Omit<RoomAutomationAuditEntry, 'seq'>,
): readonly RoomAutomationAuditEntry[] {
  const next: RoomAutomationAuditEntry = Object.freeze({
    seq: state.audit.length + 1,
    ...entry,
  })
  return Object.freeze([...state.audit, next])
}

function maxRetentionMs(state: RoomAutomationsState, fallbackWindowMs: number): number {
  let longest = fallbackWindowMs
  for (const rule of Object.values(state.rules)) {
    if (rule.windowMs > longest) longest = rule.windowMs
  }
  return longest
}

function idempotencyStorageKey(ruleId: string, idempotencyKey: string): string {
  return `${ruleId}\u0000${idempotencyKey}`
}

function canonicalPayloadFingerprint(
  ruleId: string,
  roomId: string,
  eventId: string,
  eventClientId: string,
  eventKind: string,
  body: string,
  metadata: Readonly<Record<string, RoomPayloadPrimitive>>,
): string {
  const sortedMeta = Object.keys(metadata)
    .sort()
    .map((key) => [key, metadata[key]])
  return JSON.stringify([ruleId, roomId, eventId, eventClientId, eventKind, body, sortedMeta])
}

type ValidatedPayloadResult =
  | {
      readonly ok: true
      readonly body: string
      readonly metadata: Readonly<Record<string, RoomPayloadPrimitive>>
      readonly payloadBytes: number
    }
  | {
      readonly ok: false
      readonly code: RoomAutomationErrorCode
      readonly message: string
    }

function validateExecutionPayload(
  payload: RoomAutomationPayload | null | undefined,
  rule: RoomAutomationRule,
): ValidatedPayloadResult {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, code: 'INVALID_PAYLOAD', message: 'payload must be an object' }
  }

  if (
    typeof payload.body !== 'string' ||
    payload.body.trim().length === 0 ||
    CONTROL_CHAR_BODY_RE.test(payload.body)
  ) {
    return {
      ok: false,
      code: 'INVALID_PAYLOAD',
      message: 'payload.body must be a non-empty string without disallowed control characters',
    }
  }
  const body = payload.body.trim()

  const cleanMeta: Record<string, RoomPayloadPrimitive> = Object.create(null) as Record<
    string,
    RoomPayloadPrimitive
  >
  if (payload.metadata !== undefined) {
    if (
      payload.metadata === null ||
      typeof payload.metadata !== 'object' ||
      Array.isArray(payload.metadata)
    ) {
      return { ok: false, code: 'INVALID_PAYLOAD', message: 'payload.metadata must be a plain object' }
    }
    const keys = Object.keys(payload.metadata)
    if (keys.length > rule.maxFields) {
      return {
        ok: false,
        code: 'PAYLOAD_FIELD_LIMIT_EXCEEDED',
        message: `payload.metadata has ${keys.length} fields, exceeding rule limit of ${rule.maxFields}`,
      }
    }
    for (const key of keys) {
      if (FORBIDDEN_KEYS.has(key) || !FIELD_KEY_RE.test(key)) {
        return {
          ok: false,
          code: 'INVALID_PAYLOAD',
          message: `payload.metadata key "${key}" is invalid or forbidden`,
        }
      }
      const value = payload.metadata[key]
      if (typeof value === 'string') {
        if (value.length > DEFAULT_MAX_FIELD_STRING_LENGTH || CONTROL_CHAR_STRICT_RE.test(value)) {
          return {
            ok: false,
            code: 'INVALID_PAYLOAD',
            message: `payload.metadata["${key}"] string value is invalid or exceeds ${DEFAULT_MAX_FIELD_STRING_LENGTH} chars`,
          }
        }
        cleanMeta[key] = value
      } else if (typeof value === 'number') {
        if (!Number.isFinite(value)) {
          return {
            ok: false,
            code: 'INVALID_PAYLOAD',
            message: `payload.metadata["${key}"] must be a finite number`,
          }
        }
        cleanMeta[key] = value
      } else if (typeof value === 'boolean') {
        cleanMeta[key] = value
      } else {
        return {
          ok: false,
          code: 'INVALID_PAYLOAD',
          message: `payload.metadata["${key}"] must be a string, finite number, or boolean`,
        }
      }
    }
  }

  const frozenMeta = Object.freeze({ ...cleanMeta })
  const payloadBytes = utf8ByteLength(JSON.stringify({ body, metadata: frozenMeta }))
  if (payloadBytes > rule.maxPayloadBytes) {
    return {
      ok: false,
      code: 'PAYLOAD_TOO_LARGE',
      message: `serialized payload (${payloadBytes} bytes) exceeds rule limit (${rule.maxPayloadBytes} bytes)`,
    }
  }

  return { ok: true, body, metadata: frozenMeta, payloadBytes }
}

function refuse(
  state: RoomAutomationsState,
  code: RoomAutomationErrorCode,
  message: string,
  auditContext: {
    readonly atMs: number
    readonly ruleId?: string
    readonly clientId?: string
    readonly roomId?: string
    readonly eventId?: string
    readonly idempotencyKey?: string
  },
  extra?: { readonly retryAfterMs?: number; readonly resetAtMs?: number },
): ExecuteRoomAutomationResult {
  const nextState: RoomAutomationsState = Object.freeze({
    rooms: state.rooms,
    rules: state.rules,
    messages: state.messages,
    rateEvents: state.rateEvents,
    idempotency: state.idempotency,
    audit: appendAudit(state, {
      atMs: auditContext.atMs,
      kind: 'execution_refused',
      ...(auditContext.ruleId !== undefined ? { ruleId: auditContext.ruleId } : {}),
      ...(auditContext.clientId !== undefined ? { clientId: auditContext.clientId } : {}),
      ...(auditContext.roomId !== undefined ? { roomId: auditContext.roomId } : {}),
      ...(auditContext.eventId !== undefined ? { eventId: auditContext.eventId } : {}),
      ...(auditContext.idempotencyKey !== undefined
        ? { idempotencyKey: auditContext.idempotencyKey }
        : {}),
      code,
      detail: message,
    }),
    nextMessageSeq: state.nextMessageSeq,
  })

  return Object.freeze({
    ok: false,
    code,
    message,
    state: nextState,
    ...(extra?.retryAfterMs !== undefined ? { retryAfterMs: extra.retryAfterMs } : {}),
    ...(extra?.resetAtMs !== undefined ? { resetAtMs: extra.resetAtMs } : {}),
  })
}

export function emptyRoomAutomationsState(): RoomAutomationsState {
  return Object.freeze({
    rooms: Object.freeze({}),
    rules: Object.freeze({}),
    messages: Object.freeze([]),
    rateEvents: Object.freeze([]),
    idempotency: Object.freeze({}),
    audit: Object.freeze([]),
    nextMessageSeq: 1,
  })
}

export function registerClientRoom(
  state: RoomAutomationsState,
  input: RegisterClientRoomInput,
): RoomAutomationsState {
  const id = assertIdentifier(input.id, 'id')
  if (Object.prototype.hasOwnProperty.call(state.rooms, id)) {
    throw new RoomAutomationError('DUPLICATE_ROOM_ID', `room "${id}" already exists`)
  }
  const clientId = assertIdentifier(input.clientId, 'clientId')
  const name = assertCleanName(input.name, 'name')
  const status = input.status ?? 'active'
  if (!VALID_ROOM_STATUSES.has(status)) {
    throw new RoomAutomationError('INVALID_INPUT', `unsupported room status "${String(status)}"`)
  }
  const nowMs = assertClockMs(input.nowMs, 'nowMs')

  const room: ClientRoomRecord = Object.freeze({
    id,
    clientId,
    name,
    status,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  })

  return Object.freeze({
    rooms: Object.freeze({ ...state.rooms, [id]: room }),
    rules: state.rules,
    messages: state.messages,
    rateEvents: state.rateEvents,
    idempotency: state.idempotency,
    audit: appendAudit(state, {
      atMs: nowMs,
      kind: 'room_registered',
      clientId,
      roomId: id,
      detail: `registered room "${name}" (${status})`,
    }),
    nextMessageSeq: state.nextMessageSeq,
  })
}

export function setClientRoomStatus(
  state: RoomAutomationsState,
  input: SetClientRoomStatusInput,
): RoomAutomationsState {
  const roomId = assertIdentifier(input.roomId, 'roomId')
  const actorId = assertIdentifier(input.actorId, 'actorId')
  const nowMs = assertClockMs(input.nowMs, 'nowMs')
  if (!VALID_ROOM_STATUSES.has(input.status)) {
    throw new RoomAutomationError('INVALID_INPUT', `unsupported room status "${String(input.status)}"`)
  }
  const existing = state.rooms[roomId]
  if (!existing) {
    throw new RoomAutomationError('ROOM_NOT_FOUND', `room "${roomId}" does not exist`)
  }

  const updated: ClientRoomRecord = Object.freeze({
    ...existing,
    status: input.status,
    updatedAtMs: nowMs,
  })

  return Object.freeze({
    rooms: Object.freeze({ ...state.rooms, [roomId]: updated }),
    rules: state.rules,
    messages: state.messages,
    rateEvents: state.rateEvents,
    idempotency: state.idempotency,
    audit: appendAudit(state, {
      atMs: nowMs,
      kind: 'room_status_changed',
      clientId: existing.clientId,
      roomId,
      actorId,
      detail: `${existing.status} -> ${input.status}`,
    }),
    nextMessageSeq: state.nextMessageSeq,
  })
}

export function createRoomAutomation(
  state: RoomAutomationsState,
  input: CreateRoomAutomationInput,
): RoomAutomationsState {
  const id = assertIdentifier(input.id, 'id')
  if (Object.prototype.hasOwnProperty.call(state.rules, id)) {
    throw new RoomAutomationError('DUPLICATE_RULE_ID', `automation rule "${id}" already exists`)
  }
  const clientId = assertIdentifier(input.clientId, 'clientId')
  const roomId = assertIdentifier(input.roomId, 'roomId')
  const name = assertCleanName(input.name, 'name')
  const triggerKind = assertIdentifier(input.triggerKind, 'triggerKind')
  const createdBy = assertIdentifier(input.createdBy, 'createdBy')
  const nowMs = assertClockMs(input.nowMs, 'nowMs')

  const room = state.rooms[roomId]
  if (!room) {
    throw new RoomAutomationError('ROOM_NOT_FOUND', `room "${roomId}" does not exist`)
  }
  if (room.clientId !== clientId) {
    throw new RoomAutomationError(
      'CROSS_CLIENT_ROOM_FORBIDDEN',
      `cannot bind rule for client "${clientId}" to room "${roomId}" owned by client "${room.clientId}"`,
    )
  }
  if (room.status === 'archived') {
    throw new RoomAutomationError(
      'ROOM_ARCHIVED',
      `cannot create automation rule on archived room "${roomId}"`,
    )
  }
  if (room.status === 'locked') {
    throw new RoomAutomationError(
      'ROOM_LOCKED',
      `cannot create automation rule on locked room "${roomId}"`,
    )
  }

  const maxWritesPerHour = input.maxWritesPerHour ?? DEFAULT_MAX_WRITES_PER_HOUR
  const windowMs = input.windowMs ?? ONE_HOUR_MS
  const ratePolicy = validateRatePolicy(maxWritesPerHour, windowMs)

  const maxPayloadBytes = input.maxPayloadBytes ?? DEFAULT_MAX_PAYLOAD_BYTES
  if (
    !Number.isSafeInteger(maxPayloadBytes) ||
    maxPayloadBytes < 64 ||
    maxPayloadBytes > HARD_MAX_PAYLOAD_BYTES
  ) {
    throw new RoomAutomationError(
      'INVALID_RULE_CONFIG',
      `maxPayloadBytes must be a safe integer between 64 and ${HARD_MAX_PAYLOAD_BYTES}`,
    )
  }

  const maxFields = input.maxFields ?? DEFAULT_MAX_FIELDS
  if (!Number.isSafeInteger(maxFields) || maxFields < 0 || maxFields > HARD_MAX_FIELDS) {
    throw new RoomAutomationError(
      'INVALID_RULE_CONFIG',
      `maxFields must be a safe integer between 0 and ${HARD_MAX_FIELDS}`,
    )
  }

  const rule: RoomAutomationRule = Object.freeze({
    id,
    clientId,
    roomId,
    name,
    triggerKind,
    enabled: input.enabled ?? true,
    maxWritesPerHour: ratePolicy.maxWritesPerHour,
    windowMs: ratePolicy.windowMs,
    maxPayloadBytes,
    maxFields,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
    createdBy,
  })

  return Object.freeze({
    rooms: state.rooms,
    rules: Object.freeze({ ...state.rules, [id]: rule }),
    messages: state.messages,
    rateEvents: state.rateEvents,
    idempotency: state.idempotency,
    audit: appendAudit(state, {
      atMs: nowMs,
      kind: 'rule_created',
      ruleId: id,
      clientId,
      roomId,
      actorId: createdBy,
      detail: `bound trigger "${triggerKind}" (cap=${ratePolicy.maxWritesPerHour}/window)`,
    }),
    nextMessageSeq: state.nextMessageSeq,
  })
}

function setRuleEnabled(
  state: RoomAutomationsState,
  input: ToggleRoomAutomationInput,
  enabled: boolean,
): RoomAutomationsState {
  const ruleId = assertIdentifier(input.ruleId, 'ruleId')
  const actorId = assertIdentifier(input.actorId, 'actorId')
  const nowMs = assertClockMs(input.nowMs, 'nowMs')
  const existing = state.rules[ruleId]
  if (!existing) {
    throw new RoomAutomationError('RULE_NOT_FOUND', `automation rule "${ruleId}" does not exist`)
  }
  const updated: RoomAutomationRule = Object.freeze({
    ...existing,
    enabled,
    updatedAtMs: nowMs,
  })
  return Object.freeze({
    rooms: state.rooms,
    rules: Object.freeze({ ...state.rules, [ruleId]: updated }),
    messages: state.messages,
    rateEvents: state.rateEvents,
    idempotency: state.idempotency,
    audit: appendAudit(state, {
      atMs: nowMs,
      kind: enabled ? 'rule_enabled' : 'rule_disabled',
      ruleId,
      clientId: existing.clientId,
      roomId: existing.roomId,
      actorId,
    }),
    nextMessageSeq: state.nextMessageSeq,
  })
}

export function enableRoomAutomation(
  state: RoomAutomationsState,
  input: ToggleRoomAutomationInput,
): RoomAutomationsState {
  return setRuleEnabled(state, input, true)
}

export function disableRoomAutomation(
  state: RoomAutomationsState,
  input: ToggleRoomAutomationInput,
): RoomAutomationsState {
  return setRuleEnabled(state, input, false)
}

/**
 * Executes a client-scoped room automation rule in fail-closed order:
 * 1. Clock, identifiers, rule existence, rule enabled
 * 2. Event client ownership (`CROSS_CLIENT_EVENT_FORBIDDEN`) and trigger kind match
 * 3. Room existence, room ownership (`CROSS_CLIENT_ROOM_FORBIDDEN`), strict single-room scope, room active
 * 4. Payload schema, field count, and UTF-8 byte-size bounds
 * 5. Idempotency replay (`replayed: true`) or payload-mismatch rejection (`IDEMPOTENCY_CONFLICT`)
 * 6. Per-hour sliding-window rate cap (`RATE_LIMITED`)
 * 7. Dry-run preview receipt (zero message write, zero rate slot) OR live room write receipt
 */
export function executeRoomAutomation(
  state: RoomAutomationsState,
  input: ExecuteRoomAutomationInput,
): ExecuteRoomAutomationResult {
  const nowMs = assertClockMs(input.nowMs, 'nowMs')
  const dryRun = input.dryRun === true

  if (!isValidIdentifier(input.ruleId)) {
    return refuse(state, 'INVALID_INPUT', 'ruleId must be a valid identifier', { atMs: nowMs })
  }
  if (!isValidIdentifier(input.idempotencyKey)) {
    return refuse(state, 'INVALID_INPUT', 'idempotencyKey must be a valid identifier', {
      atMs: nowMs,
      ruleId: input.ruleId,
    })
  }
  if (
    !input.event ||
    typeof input.event !== 'object' ||
    !isValidIdentifier(input.event.id) ||
    !isValidIdentifier(input.event.clientId) ||
    !isValidIdentifier(input.event.kind)
  ) {
    return refuse(state, 'INVALID_INPUT', 'event must include valid id, clientId, and kind', {
      atMs: nowMs,
      ruleId: input.ruleId,
      idempotencyKey: input.idempotencyKey,
    })
  }
  if (
    typeof input.event.occurredAtMs !== 'number' ||
    !Number.isSafeInteger(input.event.occurredAtMs) ||
    input.event.occurredAtMs < 0
  ) {
    return refuse(
      state,
      'INVALID_CLOCK',
      'event.occurredAtMs must be a non-negative safe integer timestamp in ms',
      {
        atMs: nowMs,
        ruleId: input.ruleId,
        eventId: input.event.id,
        idempotencyKey: input.idempotencyKey,
      },
    )
  }
  if (input.targetRoomId !== undefined && !isValidIdentifier(input.targetRoomId)) {
    return refuse(state, 'INVALID_INPUT', 'targetRoomId must be a valid identifier when provided', {
      atMs: nowMs,
      ruleId: input.ruleId,
      eventId: input.event.id,
      idempotencyKey: input.idempotencyKey,
    })
  }

  const rule = state.rules[input.ruleId]
  if (!rule) {
    return refuse(state, 'RULE_NOT_FOUND', `automation rule "${input.ruleId}" does not exist`, {
      atMs: nowMs,
      ruleId: input.ruleId,
      eventId: input.event.id,
      idempotencyKey: input.idempotencyKey,
    })
  }

  const baseAudit = {
    atMs: nowMs,
    ruleId: rule.id,
    clientId: rule.clientId,
    roomId: input.targetRoomId ?? rule.roomId,
    eventId: input.event.id,
    idempotencyKey: input.idempotencyKey,
  }

  if (!rule.enabled) {
    return refuse(state, 'RULE_DISABLED', `automation rule "${rule.id}" is disabled`, baseAudit)
  }

  // Tenant isolation wall 1: event client must match rule client.
  if (input.event.clientId !== rule.clientId) {
    return refuse(
      state,
      'CROSS_CLIENT_EVENT_FORBIDDEN',
      `event for client "${input.event.clientId}" cannot trigger rule owned by client "${rule.clientId}"`,
      baseAudit,
    )
  }

  if (input.event.kind !== rule.triggerKind) {
    return refuse(
      state,
      'TRIGGER_MISMATCH',
      `event kind "${input.event.kind}" does not match rule trigger "${rule.triggerKind}"`,
      baseAudit,
    )
  }

  // Tenant isolation wall 2: destination room must exist, belong strictly to rule.clientId, and match rule.roomId.
  const effectiveRoomId = input.targetRoomId ?? rule.roomId
  const targetRoom = state.rooms[effectiveRoomId]
  if (!targetRoom) {
    return refuse(state, 'ROOM_NOT_FOUND', `room "${effectiveRoomId}" does not exist`, baseAudit)
  }
  if (targetRoom.clientId !== rule.clientId) {
    return refuse(
      state,
      'CROSS_CLIENT_ROOM_FORBIDDEN',
      `rule for client "${rule.clientId}" cannot write to room "${effectiveRoomId}" owned by client "${targetRoom.clientId}"`,
      baseAudit,
    )
  }
  if (input.targetRoomId !== undefined && input.targetRoomId !== rule.roomId) {
    return refuse(
      state,
      'ROOM_SCOPE_MISMATCH',
      `rule "${rule.id}" is bound exclusively to room "${rule.roomId}", not "${input.targetRoomId}"`,
      baseAudit,
    )
  }
  if (targetRoom.status === 'archived') {
    return refuse(
      state,
      'ROOM_ARCHIVED',
      `room "${targetRoom.id}" is archived and refuses automation writes`,
      baseAudit,
    )
  }
  if (targetRoom.status === 'locked') {
    return refuse(
      state,
      'ROOM_LOCKED',
      `room "${targetRoom.id}" is locked and refuses automation writes`,
      baseAudit,
    )
  }

  // Payload validation & size/field bounds.
  const checkedPayload = validateExecutionPayload(input.payload, rule)
  if (!checkedPayload.ok) {
    return refuse(state, checkedPayload.code, checkedPayload.message, baseAudit)
  }

  // Idempotency deduplication (after tenant/room/payload checks so cross-client callers never observe receipts).
  const idemKey = idempotencyStorageKey(rule.id, input.idempotencyKey)
  const fingerprint = canonicalPayloadFingerprint(
    rule.id,
    targetRoom.id,
    input.event.id,
    input.event.clientId,
    input.event.kind,
    checkedPayload.body,
    checkedPayload.metadata,
  )
  const existingIdem = state.idempotency[idemKey]
  if (existingIdem) {
    if (existingIdem.fingerprint !== fingerprint) {
      return refuse(
        state,
        'IDEMPOTENCY_CONFLICT',
        `idempotencyKey "${input.idempotencyKey}" was already used for rule "${rule.id}" with a different payload or event`,
        baseAudit,
      )
    }

    const replayReceipt: RoomAutomationReceipt = Object.freeze({
      ...existingIdem.receipt,
      mode: dryRun ? 'dry_run' : 'live',
      written: dryRun ? false : existingIdem.receipt.written,
      replayed: true,
      evaluatedAtMs: nowMs,
    })
    const existingMessage =
      existingIdem.receipt.messageId !== null
        ? (state.messages.find((msg) => msg.id === existingIdem.receipt.messageId) ?? null)
        : null

    const nextState: RoomAutomationsState = Object.freeze({
      rooms: state.rooms,
      rules: state.rules,
      messages: state.messages,
      rateEvents: state.rateEvents,
      idempotency: state.idempotency,
      audit: appendAudit(state, {
        atMs: nowMs,
        kind: dryRun ? 'dry_run_evaluated' : 'write_replayed',
        ruleId: rule.id,
        clientId: rule.clientId,
        roomId: targetRoom.id,
        eventId: input.event.id,
        idempotencyKey: input.idempotencyKey,
        detail: `idempotent replay of ${existingIdem.receipt.messageId ?? 'prior receipt'}`,
      }),
      nextMessageSeq: state.nextMessageSeq,
    })

    return Object.freeze({
      ok: true,
      state: nextState,
      receipt: replayReceipt,
      message: dryRun ? null : existingMessage,
    })
  }

  // Deterministic sliding-window per-hour rate cap per rule.
  const rateDecision = evaluateRuleRateLimit(
    state.rateEvents,
    rule.id,
    rule.maxWritesPerHour,
    rule.windowMs,
    nowMs,
    !dryRun,
  )
  if (!rateDecision.allowed) {
    return refuse(
      state,
      'RATE_LIMITED',
      `rule "${rule.id}" exceeded rate limit (${rateDecision.usedInWindow}/${rateDecision.limit} per ${rateDecision.windowMs}ms window)`,
      baseAudit,
      { retryAfterMs: rateDecision.retryAfterMs, resetAtMs: rateDecision.resetAtMs },
    )
  }

  const previewMessage: RoomMessagePreview = Object.freeze({
    clientId: targetRoom.clientId,
    roomId: targetRoom.id,
    ruleId: rule.id,
    eventId: input.event.id,
    triggerKind: rule.triggerKind,
    idempotencyKey: input.idempotencyKey,
    body: checkedPayload.body,
    metadata: checkedPayload.metadata,
    payloadBytes: checkedPayload.payloadBytes,
  })

  const rateSnapshot = Object.freeze({
    windowMs: rateDecision.windowMs,
    usedInWindow: rateDecision.usedInWindow,
    remaining: rateDecision.remaining,
    limit: rateDecision.limit,
    resetAtMs: rateDecision.resetAtMs,
  })

  if (dryRun) {
    const dryReceipt: RoomAutomationReceipt = Object.freeze({
      mode: 'dry_run',
      written: false,
      replayed: false,
      messageId: null,
      ruleId: rule.id,
      clientId: targetRoom.clientId,
      roomId: targetRoom.id,
      eventId: input.event.id,
      idempotencyKey: input.idempotencyKey,
      evaluatedAtMs: nowMs,
      writtenAtMs: null,
      payloadBytes: checkedPayload.payloadBytes,
      rateLimit: rateSnapshot,
      previewMessage,
    })

    const nextState: RoomAutomationsState = Object.freeze({
      rooms: state.rooms,
      rules: state.rules,
      messages: state.messages,
      rateEvents: state.rateEvents,
      idempotency: state.idempotency,
      audit: appendAudit(state, {
        atMs: nowMs,
        kind: 'dry_run_evaluated',
        ruleId: rule.id,
        clientId: targetRoom.clientId,
        roomId: targetRoom.id,
        eventId: input.event.id,
        idempotencyKey: input.idempotencyKey,
        detail: `dry-run passed (${checkedPayload.payloadBytes} bytes)`,
      }),
      nextMessageSeq: state.nextMessageSeq,
    })

    return Object.freeze({
      ok: true,
      state: nextState,
      receipt: dryReceipt,
      message: null,
    })
  }

  // Live write strictly inside targetRoom.id owned by targetRoom.clientId === rule.clientId.
  const messageId = `rmsg-${String(state.nextMessageSeq).padStart(6, '0')}`
  const message: RoomMessage = Object.freeze({
    id: messageId,
    clientId: targetRoom.clientId,
    roomId: targetRoom.id,
    ruleId: rule.id,
    eventId: input.event.id,
    triggerKind: rule.triggerKind,
    idempotencyKey: input.idempotencyKey,
    body: checkedPayload.body,
    metadata: checkedPayload.metadata,
    payloadBytes: checkedPayload.payloadBytes,
    writtenAtMs: nowMs,
  })

  const liveReceipt: RoomAutomationReceipt = Object.freeze({
    mode: 'live',
    written: true,
    replayed: false,
    messageId,
    ruleId: rule.id,
    clientId: targetRoom.clientId,
    roomId: targetRoom.id,
    eventId: input.event.id,
    idempotencyKey: input.idempotencyKey,
    evaluatedAtMs: nowMs,
    writtenAtMs: nowMs,
    payloadBytes: checkedPayload.payloadBytes,
    rateLimit: rateSnapshot,
    previewMessage,
  })

  const retentionMs = maxRetentionMs(state, rule.windowMs)
  const prunedRateEvents = pruneRuleRateEvents(state.rateEvents, nowMs, retentionMs)
  const nextRateEvents = Object.freeze([
    ...prunedRateEvents,
    Object.freeze({ ruleId: rule.id, atMs: nowMs }),
  ])

  const nextIdemRecord: IdempotencyRecord = Object.freeze({
    key: input.idempotencyKey,
    ruleId: rule.id,
    fingerprint,
    receipt: liveReceipt,
  })

  const nextState: RoomAutomationsState = Object.freeze({
    rooms: state.rooms,
    rules: state.rules,
    messages: Object.freeze([...state.messages, message]),
    rateEvents: nextRateEvents,
    idempotency: Object.freeze({ ...state.idempotency, [idemKey]: nextIdemRecord }),
    audit: appendAudit(state, {
      atMs: nowMs,
      kind: 'write_committed',
      ruleId: rule.id,
      clientId: targetRoom.clientId,
      roomId: targetRoom.id,
      eventId: input.event.id,
      idempotencyKey: input.idempotencyKey,
      detail: `wrote ${messageId} (${checkedPayload.payloadBytes} bytes)`,
    }),
    nextMessageSeq: state.nextMessageSeq + 1,
  })

  return Object.freeze({
    ok: true,
    state: nextState,
    receipt: liveReceipt,
    message,
  })
}

export function getClientRoom(state: RoomAutomationsState, roomId: string): ClientRoomRecord {
  const id = assertIdentifier(roomId, 'roomId')
  const room = state.rooms[id]
  if (!room) {
    throw new RoomAutomationError('ROOM_NOT_FOUND', `room "${id}" does not exist`)
  }
  return room
}

export function getRoomAutomation(state: RoomAutomationsState, ruleId: string): RoomAutomationRule {
  const id = assertIdentifier(ruleId, 'ruleId')
  const rule = state.rules[id]
  if (!rule) {
    throw new RoomAutomationError('RULE_NOT_FOUND', `automation rule "${id}" does not exist`)
  }
  return rule
}

export function listRoomMessages(
  state: RoomAutomationsState,
  clientId: string,
  roomId: string,
): readonly RoomMessage[] {
  const cleanClientId = assertIdentifier(clientId, 'clientId')
  const cleanRoomId = assertIdentifier(roomId, 'roomId')
  const room = state.rooms[cleanRoomId]
  if (!room) {
    throw new RoomAutomationError('ROOM_NOT_FOUND', `room "${cleanRoomId}" does not exist`)
  }
  if (room.clientId !== cleanClientId) {
    throw new RoomAutomationError(
      'CROSS_CLIENT_ROOM_FORBIDDEN',
      `client "${cleanClientId}" cannot read messages of room "${cleanRoomId}" owned by "${room.clientId}"`,
    )
  }
  return Object.freeze(
    state.messages.filter((msg) => msg.clientId === cleanClientId && msg.roomId === cleanRoomId),
  )
}

export function inspectRuleRateLimit(
  state: RoomAutomationsState,
  ruleId: string,
  nowMs: number,
): RuleRateLimitDecision {
  const rule = getRoomAutomation(state, ruleId)
  return evaluateRuleRateLimit(
    state.rateEvents,
    rule.id,
    rule.maxWritesPerHour,
    rule.windowMs,
    nowMs,
    false,
  )
}
