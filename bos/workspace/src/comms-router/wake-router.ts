// Sovereign <3s case-wake event router pinned strictly to a single ISOLATED_HOUSE:
// enforces cross-house isolation, trusted sender validation, idempotent replay
// deduplication, sliding-window rate limiting, priority triage, and zero-PII audit logs.

import {
  CommsRouterError,
  DEFAULT_RATE_LIMIT_MAX_EVENTS,
  DEFAULT_RATE_LIMIT_WINDOW_MS,
  DEFAULT_WAKE_SLA_MS,
  ISOLATED_HOUSE_MODE,
  assertClockMs,
  assertHouseId,
  assertNonEmptyString,
  hashOpaqueIdentifier,
  sha256Hex,
  type CaseWakeEvent,
  type CommsRouterErrorCode,
  type InboundMessageKind,
  type NormalizedInboundMessage,
  type SenderRole,
  type TrustedSender,
  type WakeAuditLogEntry,
  type WakePriority,
} from './model.ts'

export interface WakeRouterConfig {
  readonly isolatedHouseId: string
  readonly trustedSenders: readonly TrustedSender[]
  /** Target wake SLA budget in ms (strictly `< wakeSlaMs`). Defaults to 3_000 (<3s). */
  readonly wakeSlaMs?: number
  /** Sliding-window rate limit window in ms. Defaults to 60_000 (1 min). */
  readonly rateLimitWindowMs?: number
  /** Max accepted wake events per sender per sliding window. Defaults to 30. */
  readonly rateLimitMaxEvents?: number
  /** Optional non-secret house salt for opaque audit identifiers. */
  readonly auditSalt?: string
}

export interface ProcessedWakeRecord {
  readonly wakeId: string
  readonly messageId: string
  readonly channel: NormalizedInboundMessage['channel']
  readonly payloadSha256: string
  readonly priority: WakePriority
  readonly routedAtMs: number
}

export interface WakeRouterState {
  readonly isolationMode: typeof ISOLATED_HOUSE_MODE
  readonly isolatedHouseId: string
  readonly processedEvents: Readonly<Record<string, ProcessedWakeRecord>>
  readonly rateLimitBuckets: Readonly<Record<string, readonly number[]>>
  readonly auditLog: readonly WakeAuditLogEntry[]
}

export type RouteWakeResult =
  | {
      readonly ok: true
      readonly status: 'routed'
      readonly wakeEvent: CaseWakeEvent
      readonly auditEntry: WakeAuditLogEntry
      readonly state: WakeRouterState
    }
  | {
      readonly ok: true
      readonly status: 'deduplicated'
      readonly wakeEvent: null
      readonly existingWakeId: string
      readonly auditEntry: WakeAuditLogEntry
      readonly state: WakeRouterState
    }
  | {
      readonly ok: false
      readonly status: 'refused'
      readonly code:
        | 'HOUSE_ISOLATION_VIOLATION'
        | 'UNKNOWN_SENDER'
        | 'RATE_LIMITED'
        | 'EVENT_PAYLOAD_CONFLICT'
      readonly reason: string
      readonly auditEntry: WakeAuditLogEntry
      readonly state: WakeRouterState
    }

export interface CreateInAppMessageInput {
  readonly messageId: string
  readonly isolatedHouseId: string
  readonly senderId: string
  readonly text: string
  readonly quickReplyPayload?: string
  readonly imageCount?: number
  readonly occurredAtMs: number
  readonly receivedAtMs?: number
}

const URGENT_RE = /\b(urgent|approve|approval|reject|pause|confirm|emergency|duyệt|khẩn|tạm dừng|xác nhận)\b/iu
const STATUS_PING_RE = /^\s*(?:ping|status|alive|health|check|kiểm tra|trạng thái)\s*[!?.\s]*$/iu
const QUESTION_RE = /\?|\b(how|what|when|why|where|report|summary|total|revenue|bao nhiêu|tình hình|báo cáo)\b/iu
const NUMERIC_REPLY_RE = /^\s*[1-9]\s*$/

/** Normalizes an In-App Assistant message into the shared sovereign inbound envelope. */
export function createInAppMessage(input: CreateInAppMessageInput): NormalizedInboundMessage {
  const messageId = assertNonEmptyString(input.messageId, 'messageId')
  const isolatedHouseId = assertHouseId(input.isolatedHouseId)
  const senderId = assertNonEmptyString(input.senderId, 'senderId')
  assertClockMs(input.occurredAtMs, 'occurredAtMs')
  const receivedAtMs = input.receivedAtMs ?? input.occurredAtMs
  assertClockMs(receivedAtMs, 'receivedAtMs')

  const text = typeof input.text === 'string' ? input.text.trim() : ''
  const quickReplyPayload =
    typeof input.quickReplyPayload === 'string' && input.quickReplyPayload.trim().length > 0
      ? input.quickReplyPayload.trim()
      : undefined
  const imageCount = input.imageCount ?? 0
  if (!Number.isSafeInteger(imageCount) || imageCount < 0) {
    throw new CommsRouterError('INVALID_INPUT', 'imageCount must be a non-negative safe integer.')
  }
  if (!text && !quickReplyPayload && imageCount === 0) {
    throw new CommsRouterError('INVALID_INPUT', 'In-App message requires text, quickReplyPayload, or images.')
  }

  const kind: InboundMessageKind = quickReplyPayload
    ? 'quick_reply'
    : imageCount > 0 && !text
      ? 'image'
      : 'text'

  const canonical = JSON.stringify({
    channel: 'in_app',
    isolatedHouseId,
    messageId,
    senderId,
    kind,
    text,
    quickReplyPayload: quickReplyPayload ?? null,
    imageCount,
    occurredAtMs: input.occurredAtMs,
  })

  return {
    messageId,
    channel: 'in_app',
    isolatedHouseId,
    senderId,
    kind,
    text,
    ...(quickReplyPayload ? { quickReplyPayload } : {}),
    imageCount,
    occurredAtMs: input.occurredAtMs,
    receivedAtMs,
    payloadSha256: sha256Hex(canonical),
  }
}

/** Creates an empty sovereign wake router state pinned to one isolated house. */
export function createWakeRouterState(isolatedHouseId: string): WakeRouterState {
  const houseId = assertHouseId(isolatedHouseId)
  return {
    isolationMode: ISOLATED_HOUSE_MODE,
    isolatedHouseId: houseId,
    processedEvents: {},
    rateLimitBuckets: {},
    auditLog: [],
  }
}

/** Deterministic priority triage across urgent approvals, owner questions, staff tasks, and status pings. */
export function classifyWakePriority(
  message: Pick<NormalizedInboundMessage, 'kind' | 'text' | 'quickReplyPayload'>,
  senderRole: SenderRole,
): WakePriority {
  if (message.kind === 'quick_reply' || message.quickReplyPayload) {
    return 'urgent_approval'
  }
  if (senderRole === 'owner' && NUMERIC_REPLY_RE.test(message.text)) {
    return 'urgent_approval'
  }
  if (STATUS_PING_RE.test(message.text)) {
    return 'status_ping'
  }
  if (URGENT_RE.test(message.text) && (senderRole === 'owner' || senderRole === 'manager')) {
    return 'urgent_approval'
  }
  if (senderRole === 'owner' && QUESTION_RE.test(message.text)) {
    return 'owner_question'
  }
  if (senderRole === 'owner' && message.kind === 'text') {
    return 'owner_question'
  }
  return 'staff_task'
}

function buildZeroPiiAuditEntry(params: {
  readonly atMs: number
  readonly isolatedHouseId: string
  readonly channel: NormalizedInboundMessage['channel']
  readonly outcome: WakeAuditLogEntry['outcome']
  readonly refusalCode?: CommsRouterErrorCode
  readonly priority?: WakePriority
  readonly wakeId?: string
  readonly messageIdHash: string
  readonly senderHash: string
  readonly wakeLatencyMs: number
  readonly withinSla: boolean
  readonly kind: InboundMessageKind
}): WakeAuditLogEntry {
  // Constructed strictly from structural enums and opaque hashes: raw message text,
  // phone numbers, sender IDs, URLs, and callback tokens are never accepted here.
  const summaryParts = [
    `mode=${ISOLATED_HOUSE_MODE}`,
    `channel=${params.channel}`,
    `outcome=${params.outcome}`,
    `kind=${params.kind}`,
  ]
  if (params.priority) summaryParts.push(`priority=${params.priority}`)
  if (params.refusalCode) summaryParts.push(`refusal=${params.refusalCode}`)

  const auditId = `aud_${sha256Hex(
    `${params.isolatedHouseId}\0${params.channel}\0${params.messageIdHash}\0${params.atMs}\0${params.outcome}\0${params.refusalCode ?? ''}`,
  ).slice(0, 16)}`

  return {
    auditId,
    atMs: params.atMs,
    isolationMode: ISOLATED_HOUSE_MODE,
    isolatedHouseId: params.isolatedHouseId,
    channel: params.channel,
    outcome: params.outcome,
    ...(params.refusalCode ? { refusalCode: params.refusalCode } : {}),
    ...(params.priority ? { priority: params.priority } : {}),
    ...(params.wakeId ? { wakeId: params.wakeId } : {}),
    messageIdHash: params.messageIdHash,
    senderHash: params.senderHash,
    wakeLatencyMs: params.wakeLatencyMs,
    withinSla: params.withinSla,
    redactedSummary: summaryParts.join(' '),
  }
}

function validateRouterConfig(config: WakeRouterConfig): {
  readonly houseId: string
  readonly wakeSlaMs: number
  readonly rateLimitWindowMs: number
  readonly rateLimitMaxEvents: number
  readonly auditSalt: string
} {
  const houseId = assertHouseId(config.isolatedHouseId)
  const wakeSlaMs = config.wakeSlaMs ?? DEFAULT_WAKE_SLA_MS
  const rateLimitWindowMs = config.rateLimitWindowMs ?? DEFAULT_RATE_LIMIT_WINDOW_MS
  const rateLimitMaxEvents = config.rateLimitMaxEvents ?? DEFAULT_RATE_LIMIT_MAX_EVENTS

  if (!Number.isSafeInteger(wakeSlaMs) || wakeSlaMs <= 0) {
    throw new CommsRouterError('INVALID_INPUT', 'wakeSlaMs must be a positive safe integer.')
  }
  if (!Number.isSafeInteger(rateLimitWindowMs) || rateLimitWindowMs <= 0) {
    throw new CommsRouterError('INVALID_INPUT', 'rateLimitWindowMs must be a positive safe integer.')
  }
  if (!Number.isSafeInteger(rateLimitMaxEvents) || rateLimitMaxEvents <= 0) {
    throw new CommsRouterError('INVALID_INPUT', 'rateLimitMaxEvents must be a positive safe integer.')
  }

  return {
    houseId,
    wakeSlaMs,
    rateLimitWindowMs,
    rateLimitMaxEvents,
    auditSalt: config.auditSalt ?? `house:${houseId}`,
  }
}

/**
 * Routes a normalized inbound message from `in_app`, `zalo_oa`, or `whatsapp_local`
 * into a house-pinned `CaseWakeEvent` with fail-closed house isolation, sender verification,
 * replay deduplication, sliding-window rate limiting, priority triage, and zero-PII audit telemetry.
 */
export function routeInboundToCaseWake(
  state: WakeRouterState,
  config: WakeRouterConfig,
  message: NormalizedInboundMessage,
  nowMs: number,
): RouteWakeResult {
  assertClockMs(nowMs, 'nowMs')
  assertClockMs(message.occurredAtMs, 'message.occurredAtMs')
  assertClockMs(message.receivedAtMs, 'message.receivedAtMs')

  const cfg = validateRouterConfig(config)
  const stateHouseId = assertHouseId(state.isolatedHouseId, 'state.isolatedHouseId')
  if (stateHouseId !== cfg.houseId) {
    throw new CommsRouterError(
      'HOUSE_ISOLATION_VIOLATION',
      'WakeRouterState isolatedHouseId does not match WakeRouterConfig isolatedHouseId.',
    )
  }

  const wakeLatencyMs = Math.max(0, nowMs - message.receivedAtMs)
  const withinSla = wakeLatencyMs < cfg.wakeSlaMs
  const senderHash = hashOpaqueIdentifier(message.senderId, `${cfg.auditSalt}:sender`)
  const messageIdHash = hashOpaqueIdentifier(message.messageId, `${cfg.auditSalt}:msg`)

  // 1. Strict single-house isolation boundary (fail-closed)
  if (message.isolatedHouseId !== cfg.houseId) {
    const auditEntry = buildZeroPiiAuditEntry({
      atMs: nowMs,
      isolatedHouseId: cfg.houseId,
      channel: message.channel,
      outcome: 'refused',
      refusalCode: 'HOUSE_ISOLATION_VIOLATION',
      messageIdHash,
      senderHash,
      wakeLatencyMs,
      withinSla,
      kind: message.kind,
    })
    return {
      ok: false,
      status: 'refused',
      code: 'HOUSE_ISOLATION_VIOLATION',
      reason: 'Inbound message isolatedHouseId does not match this router house boundary.',
      auditEntry,
      state: { ...state, auditLog: [...state.auditLog, auditEntry] },
    }
  }

  // 2. Fail-closed trusted sender verification pinned to house + channel
  const trusted = config.trustedSenders.find(
    (s) =>
      s.active &&
      s.isolatedHouseId === cfg.houseId &&
      s.channel === message.channel &&
      s.senderId === message.senderId,
  )
  if (!trusted) {
    const auditEntry = buildZeroPiiAuditEntry({
      atMs: nowMs,
      isolatedHouseId: cfg.houseId,
      channel: message.channel,
      outcome: 'refused',
      refusalCode: 'UNKNOWN_SENDER',
      messageIdHash,
      senderHash,
      wakeLatencyMs,
      withinSla,
      kind: message.kind,
    })
    return {
      ok: false,
      status: 'refused',
      code: 'UNKNOWN_SENDER',
      reason: 'Inbound sender is unknown, inactive, or not authorized for this channel and house.',
      auditEntry,
      state: { ...state, auditLog: [...state.auditLog, auditEntry] },
    }
  }

  // 3. Idempotent replay deduplication
  const dedupKey = `${message.channel}\0${message.messageId}`
  const existing = state.processedEvents[dedupKey]
  if (existing) {
    if (existing.payloadSha256 !== message.payloadSha256) {
      const auditEntry = buildZeroPiiAuditEntry({
        atMs: nowMs,
        isolatedHouseId: cfg.houseId,
        channel: message.channel,
        outcome: 'refused',
        refusalCode: 'EVENT_PAYLOAD_CONFLICT',
        messageIdHash,
        senderHash,
        wakeLatencyMs,
        withinSla,
        kind: message.kind,
      })
      return {
        ok: false,
        status: 'refused',
        code: 'EVENT_PAYLOAD_CONFLICT',
        reason: 'Replayed messageId carried a conflicting payload digest.',
        auditEntry,
        state: { ...state, auditLog: [...state.auditLog, auditEntry] },
      }
    }

    const auditEntry = buildZeroPiiAuditEntry({
      atMs: nowMs,
      isolatedHouseId: cfg.houseId,
      channel: message.channel,
      outcome: 'deduplicated',
      priority: existing.priority,
      wakeId: existing.wakeId,
      messageIdHash,
      senderHash,
      wakeLatencyMs,
      withinSla,
      kind: message.kind,
    })
    return {
      ok: true,
      status: 'deduplicated',
      wakeEvent: null,
      existingWakeId: existing.wakeId,
      auditEntry,
      state: { ...state, auditLog: [...state.auditLog, auditEntry] },
    }
  }

  // 4. Sliding-window rate limiter per (channel, senderHash)
  const bucketKey = `${message.channel}\0${senderHash}`
  const windowCutoff = nowMs - cfg.rateLimitWindowMs
  const recent = (state.rateLimitBuckets[bucketKey] ?? []).filter((ts) => ts > windowCutoff)
  if (recent.length >= cfg.rateLimitMaxEvents) {
    const auditEntry = buildZeroPiiAuditEntry({
      atMs: nowMs,
      isolatedHouseId: cfg.houseId,
      channel: message.channel,
      outcome: 'refused',
      refusalCode: 'RATE_LIMITED',
      messageIdHash,
      senderHash,
      wakeLatencyMs,
      withinSla,
      kind: message.kind,
    })
    return {
      ok: false,
      status: 'refused',
      code: 'RATE_LIMITED',
      reason: `Sender exceeded ${cfg.rateLimitMaxEvents} wake events within ${cfg.rateLimitWindowMs}ms.`,
      auditEntry,
      state: {
        ...state,
        rateLimitBuckets: { ...state.rateLimitBuckets, [bucketKey]: recent },
        auditLog: [...state.auditLog, auditEntry],
      },
    }
  }

  // 5. Priority triage + typed CaseWakeEvent emission
  const priority = classifyWakePriority(message, trusted.role)
  const wakeId = `wake_${sha256Hex(`${cfg.houseId}\0${message.channel}\0${message.messageId}`).slice(0, 16)}`
  const actionRoute: CaseWakeEvent['actionRoute'] =
    message.kind === 'quick_reply' || Boolean(message.quickReplyPayload)
      ? 'poll_callback'
      : 'case_triage'

  const wakeEvent: CaseWakeEvent = {
    wakeId,
    isolationMode: ISOLATED_HOUSE_MODE,
    isolatedHouseId: cfg.houseId,
    channel: message.channel,
    messageId: message.messageId,
    senderHash,
    senderRole: trusted.role,
    priority,
    kind: message.kind,
    actionRoute,
    ...(message.quickReplyPayload ? { quickReplyToken: message.quickReplyPayload } : {}),
    occurredAtMs: message.occurredAtMs,
    routedAtMs: nowMs,
    wakeLatencyMs,
    withinSla,
    payloadSha256: message.payloadSha256,
  }

  const auditEntry = buildZeroPiiAuditEntry({
    atMs: nowMs,
    isolatedHouseId: cfg.houseId,
    channel: message.channel,
    outcome: 'routed',
    priority,
    wakeId,
    messageIdHash,
    senderHash,
    wakeLatencyMs,
    withinSla,
    kind: message.kind,
  })

  const nextState: WakeRouterState = {
    isolationMode: ISOLATED_HOUSE_MODE,
    isolatedHouseId: cfg.houseId,
    processedEvents: {
      ...state.processedEvents,
      [dedupKey]: {
        wakeId,
        messageId: message.messageId,
        channel: message.channel,
        payloadSha256: message.payloadSha256,
        priority,
        routedAtMs: nowMs,
      },
    },
    rateLimitBuckets: {
      ...state.rateLimitBuckets,
      [bucketKey]: [...recent, nowMs],
    },
    auditLog: [...state.auditLog, auditEntry],
  }

  return {
    ok: true,
    status: 'routed',
    wakeEvent,
    auditEntry,
    state: nextState,
  }
}
