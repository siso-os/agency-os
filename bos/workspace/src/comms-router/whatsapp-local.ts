// Pure local WhatsApp daemon loopback ingress parser: enforces loopback-only
// transport, shared-secret HMAC-SHA256 verification, replay-window bounds,
// fail-closed sender allowlist checks, and idempotent messageId deduplication.

import {
  DEFAULT_MAX_FUTURE_SKEW_MS,
  DEFAULT_REPLAY_WINDOW_MS,
  assertClockMs,
  assertHouseId,
  assertNonEmptyString,
  assertReplaySkew,
  assertSecret,
  hmacSha256Hex,
  normalizeRawBody,
  sha256Hex,
  timingSafeHexEqual,
  type NormalizedInboundMessage,
} from './model.ts'

export interface SignWhatsAppLocalInput {
  readonly secret: string
  readonly timestampMs: number
  readonly rawBody: string | Uint8Array
}

export interface VerifyWhatsAppLocalInput {
  readonly remoteAddress: string
  readonly secret: string
  readonly signature: string | undefined | null
  readonly timestampMs: number
  readonly rawBody: string | Uint8Array
  readonly nowMs: number
  readonly maxPastSkewMs?: number
  readonly maxFutureSkewMs?: number
}

export type WhatsAppVerificationResult =
  | {
      readonly ok: true
      readonly payloadSha256: string
      readonly ageMs: number
    }
  | {
      readonly ok: false
      readonly code:
        | 'WHATSAPP_NON_LOOPBACK'
        | 'WHATSAPP_SIGNATURE_MISSING'
        | 'WHATSAPP_SIGNATURE_MALFORMED'
        | 'WHATSAPP_SIGNATURE_INVALID'
        | 'WHATSAPP_TIMESTAMP_EXPIRED'
        | 'WHATSAPP_TIMESTAMP_FUTURE'
      readonly reason: string
    }

export interface WhatsAppSeenRecord {
  readonly messageId: string
  readonly isolatedHouseId: string
  readonly payloadSha256: string
  readonly receivedAtMs: number
}

export interface WhatsAppIngressState {
  readonly seenMessages: Readonly<Record<string, WhatsAppSeenRecord>>
}

export interface ReceiveWhatsAppLocalInput {
  readonly isolatedHouseId: string
  readonly remoteAddress: string
  readonly secret: string
  readonly signature: string | undefined | null
  readonly timestampMs: number
  readonly rawBody: string | Uint8Array
  readonly nowMs: number
  readonly allowedSenderIds: readonly string[] | ReadonlySet<string>
  readonly maxPastSkewMs?: number
  readonly maxFutureSkewMs?: number
}

export type ReceiveWhatsAppLocalResult =
  | {
      readonly ok: true
      readonly status: 'accepted' | 'duplicate'
      readonly deduplicated: boolean
      readonly message: NormalizedInboundMessage
      readonly state: WhatsAppIngressState
    }
  | {
      readonly ok: false
      readonly code:
        | 'WHATSAPP_NON_LOOPBACK'
        | 'WHATSAPP_SIGNATURE_MISSING'
        | 'WHATSAPP_SIGNATURE_MALFORMED'
        | 'WHATSAPP_SIGNATURE_INVALID'
        | 'WHATSAPP_TIMESTAMP_EXPIRED'
        | 'WHATSAPP_TIMESTAMP_FUTURE'
        | 'WHATSAPP_SENDER_DENIED'
        | 'WHATSAPP_PAYLOAD_INVALID'
        | 'WHATSAPP_PAYLOAD_CONFLICT'
      readonly reason: string
      readonly state: WhatsAppIngressState
    }

export interface WhatsAppLocalReplyEnvelope {
  readonly transport: 'local_loopback'
  readonly recipientId: string
  readonly text: string
  readonly replyCodes: readonly string[]
}

const LOOPBACK_HOSTS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1', 'localhost'])
const HEX_64_RE = /^[0-9a-f]{64}$/i

/** Returns true strictly for on-box loopback origins; rejects all remote/LAN/public addresses. */
export function isLoopbackAddress(remoteAddress: string): boolean {
  if (typeof remoteAddress !== 'string') return false
  const normalized = remoteAddress.trim().toLowerCase()
  return LOOPBACK_HOSTS.has(normalized)
}

export function emptyWhatsAppIngressState(): WhatsAppIngressState {
  return { seenMessages: {} }
}

/** Signs a local WhatsApp loopback bridge payload with HMAC-SHA256 (`sha256=<64-hex>`). */
export function signWhatsAppLocalIngress(input: SignWhatsAppLocalInput): string {
  const secret = assertSecret(input.secret, 'whatsappLoopbackSecret')
  assertClockMs(input.timestampMs, 'timestampMs')
  const body = normalizeRawBody(input.rawBody)
  return `sha256=${hmacSha256Hex(secret, `${input.timestampMs}.${body}`)}`
}

function extractHmacHex(signature: string): string | null {
  const trimmed = signature.trim()
  const hex = trimmed.startsWith('sha256=')
    ? trimmed.slice('sha256='.length)
    : trimmed.startsWith('v1=')
      ? trimmed.slice('v1='.length)
      : trimmed
  if (!HEX_64_RE.test(hex)) return null
  return hex.toLowerCase()
}

/**
 * Verifies that a WhatsApp daemon delivery originated on loopback, is within the
 * replay window, and carries a valid constant-time HMAC-SHA256 shared-secret header.
 */
export function verifyWhatsAppLocalIngress(input: VerifyWhatsAppLocalInput): WhatsAppVerificationResult {
  const secret = assertSecret(input.secret, 'whatsappLoopbackSecret')
  assertClockMs(input.timestampMs, 'timestampMs')
  assertClockMs(input.nowMs, 'nowMs')
  const body = normalizeRawBody(input.rawBody)
  const maxPastSkewMs = assertReplaySkew(input.maxPastSkewMs ?? DEFAULT_REPLAY_WINDOW_MS, 'maxPastSkewMs')
  const maxFutureSkewMs = assertReplaySkew(input.maxFutureSkewMs ?? DEFAULT_MAX_FUTURE_SKEW_MS, 'maxFutureSkewMs')

  if (!isLoopbackAddress(input.remoteAddress)) {
    return {
      ok: false,
      code: 'WHATSAPP_NON_LOOPBACK',
      reason: 'WhatsApp ingress is restricted strictly to local loopback addresses.',
    }
  }

  const ageMs = input.nowMs - input.timestampMs
  if (ageMs > maxPastSkewMs) {
    return {
      ok: false,
      code: 'WHATSAPP_TIMESTAMP_EXPIRED',
      reason: `WhatsApp loopback delivery expired (age ${ageMs}ms exceeds ${maxPastSkewMs}ms).`,
    }
  }
  if (-ageMs > maxFutureSkewMs) {
    return {
      ok: false,
      code: 'WHATSAPP_TIMESTAMP_FUTURE',
      reason: `WhatsApp loopback timestamp is in the future (${-ageMs}ms exceeds ${maxFutureSkewMs}ms).`,
    }
  }

  if (typeof input.signature !== 'string' || input.signature.trim().length === 0) {
    return {
      ok: false,
      code: 'WHATSAPP_SIGNATURE_MISSING',
      reason: 'Missing HMAC-SHA256 signature header on local WhatsApp loopback delivery.',
    }
  }

  const providedHex = extractHmacHex(input.signature)
  if (!providedHex) {
    return {
      ok: false,
      code: 'WHATSAPP_SIGNATURE_MALFORMED',
      reason: 'Local WhatsApp HMAC signature must be a 64-character hex digest.',
    }
  }

  const expectedHex = hmacSha256Hex(secret, `${input.timestampMs}.${body}`)
  if (!timingSafeHexEqual(providedHex, expectedHex)) {
    return {
      ok: false,
      code: 'WHATSAPP_SIGNATURE_INVALID',
      reason: 'Local WhatsApp loopback HMAC-SHA256 verification failed.',
    }
  }

  return {
    ok: true,
    payloadSha256: sha256Hex(body),
    ageMs,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function canonicalizeAllowlist(raw: readonly string[] | ReadonlySet<string>): Set<string> {
  const out = new Set<string>()
  for (const item of raw) {
    if (typeof item === 'string' && item.trim().length > 0) {
      out.add(item.trim())
    }
  }
  return out
}

/**
 * Pure local WhatsApp ingress handler: validates loopback origin, shared-secret HMAC,
 * sender allowlist (fail-closed on empty or unlisted sender), and idempotent `messageId`
 * deduplication so duplicate bridge deliveries never double-trigger an agent.
 */
export function receiveWhatsAppLocalMessage(
  state: WhatsAppIngressState,
  input: ReceiveWhatsAppLocalInput,
): ReceiveWhatsAppLocalResult {
  const isolatedHouseId = assertHouseId(input.isolatedHouseId)
  assertClockMs(input.nowMs, 'nowMs')
  const body = normalizeRawBody(input.rawBody)

  const verified = verifyWhatsAppLocalIngress({
    remoteAddress: input.remoteAddress,
    secret: input.secret,
    signature: input.signature,
    timestampMs: input.timestampMs,
    rawBody: body,
    nowMs: input.nowMs,
    maxPastSkewMs: input.maxPastSkewMs,
    maxFutureSkewMs: input.maxFutureSkewMs,
  })
  if (!verified.ok) {
    return { ...verified, state }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(body)
  } catch {
    return {
      ok: false,
      code: 'WHATSAPP_PAYLOAD_INVALID',
      reason: 'Local WhatsApp bridge body is not valid JSON.',
      state,
    }
  }

  if (!isRecord(parsed)) {
    return {
      ok: false,
      code: 'WHATSAPP_PAYLOAD_INVALID',
      reason: 'Local WhatsApp bridge body must be a JSON object.',
      state,
    }
  }

  const messageId = typeof parsed.messageId === 'string' ? parsed.messageId.trim() : ''
  const senderId =
    typeof parsed.senderId === 'string'
      ? parsed.senderId.trim()
      : typeof parsed.from === 'string'
        ? parsed.from.trim()
        : ''
  const text = typeof parsed.text === 'string' ? parsed.text.trim() : ''
  const quickReplyPayload =
    typeof parsed.quickReplyPayload === 'string' && parsed.quickReplyPayload.trim().length > 0
      ? parsed.quickReplyPayload.trim()
      : undefined
  const payloadHouseId =
    typeof parsed.isolatedHouseId === 'string' && parsed.isolatedHouseId.trim().length > 0
      ? parsed.isolatedHouseId.trim()
      : isolatedHouseId
  const mediaType = typeof parsed.mediaType === 'string' ? parsed.mediaType.trim() : 'text'
  const occurredAtMs =
    typeof parsed.occurredAtMs === 'number' && Number.isSafeInteger(parsed.occurredAtMs) && parsed.occurredAtMs >= 0
      ? parsed.occurredAtMs
      : input.timestampMs

  if (!messageId || !senderId) {
    return {
      ok: false,
      code: 'WHATSAPP_PAYLOAD_INVALID',
      reason: 'Local WhatsApp payload requires non-empty messageId and senderId/from.',
      state,
    }
  }
  if (!text && !quickReplyPayload && mediaType !== 'image') {
    return {
      ok: false,
      code: 'WHATSAPP_PAYLOAD_INVALID',
      reason: 'Local WhatsApp payload requires text, quickReplyPayload, or image mediaType.',
      state,
    }
  }

  const allowlist = canonicalizeAllowlist(input.allowedSenderIds)
  if (allowlist.size === 0 || !allowlist.has(senderId)) {
    return {
      ok: false,
      code: 'WHATSAPP_SENDER_DENIED',
      reason: 'Sender is not in the house local WhatsApp allowlist.',
      state,
    }
  }

  const kind: NormalizedInboundMessage['kind'] = quickReplyPayload
    ? 'quick_reply'
    : mediaType === 'image'
      ? 'image'
      : 'text'

  const normalized: NormalizedInboundMessage = {
    messageId,
    channel: 'whatsapp_local',
    isolatedHouseId: payloadHouseId,
    senderId,
    kind,
    text,
    ...(quickReplyPayload ? { quickReplyPayload } : {}),
    imageCount: mediaType === 'image' ? 1 : 0,
    occurredAtMs,
    receivedAtMs: input.nowMs,
    payloadSha256: verified.payloadSha256,
  }

  const dedupKey = `${isolatedHouseId}\0${messageId}`
  const existing = state.seenMessages[dedupKey]
  if (existing) {
    if (existing.payloadSha256 !== verified.payloadSha256) {
      return {
        ok: false,
        code: 'WHATSAPP_PAYLOAD_CONFLICT',
        reason: `Conflicting payload received for duplicate WhatsApp messageId ${messageId}.`,
        state,
      }
    }
    return {
      ok: true,
      status: 'duplicate',
      deduplicated: true,
      message: normalized,
      state,
    }
  }

  const nextState: WhatsAppIngressState = {
    seenMessages: {
      ...state.seenMessages,
      [dedupKey]: {
        messageId,
        isolatedHouseId,
        payloadSha256: verified.payloadSha256,
        receivedAtMs: input.nowMs,
      },
    },
  }

  return {
    ok: true,
    status: 'accepted',
    deduplicated: false,
    message: normalized,
    state: nextState,
  }
}

/** Builds a serializable loopback reply envelope for the local WhatsApp daemon. */
export function buildWhatsAppLocalReplyEnvelope(input: {
  readonly recipientId: string
  readonly text: string
  readonly replyCodes?: readonly string[]
}): WhatsAppLocalReplyEnvelope {
  const recipientId = assertNonEmptyString(input.recipientId, 'recipientId')
  const text = assertNonEmptyString(input.text, 'text')
  const replyCodes = (input.replyCodes ?? []).map((code, idx) =>
    assertNonEmptyString(code, `replyCodes[${idx}]`),
  )
  return {
    transport: 'local_loopback',
    recipientId,
    text,
    replyCodes,
  }
}
