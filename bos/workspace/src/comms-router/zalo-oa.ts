// Pure Zalo OA webhook parser, constant-time HMAC-SHA256 / MAC signature verifier
// with fail-closed 5-minute replay-window checks, event normalizer, and outbound
// message envelope builder with 1-tap quick-reply action buttons.

import {
  CommsRouterError,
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

export type ZaloSignatureMode = 'hmac-sha256' | 'zalo-mac'

export type ZaloSupportedEventName =
  | 'user_send_text'
  | 'user_send_image'
  | 'oa_send_text'
  | 'user_click_button'

export interface SignZaloOaWebhookInput {
  readonly secret: string
  readonly appId: string
  readonly timestampMs: number
  readonly rawBody: string | Uint8Array
  readonly mode?: ZaloSignatureMode
}

export interface VerifyZaloOaSignatureInput {
  readonly secret: string
  readonly appId: string
  readonly signature: string | undefined | null
  readonly timestampMs: number
  readonly rawBody: string | Uint8Array
  readonly nowMs: number
  readonly mode?: ZaloSignatureMode
  /** Maximum past age in ms (`nowMs - timestampMs`). Defaults to 300_000 (5 min). */
  readonly maxPastSkewMs?: number
  /** Maximum future skew in ms (`timestampMs - nowMs`). Defaults to 30_000 (30 s). */
  readonly maxFutureSkewMs?: number
}

export type ZaloSignatureVerificationResult =
  | {
      readonly ok: true
      readonly payloadSha256: string
      readonly ageMs: number
      readonly mode: ZaloSignatureMode
    }
  | {
      readonly ok: false
      readonly code:
        | 'ZALO_SIGNATURE_MISSING'
        | 'ZALO_SIGNATURE_MALFORMED'
        | 'ZALO_SIGNATURE_INVALID'
        | 'ZALO_TIMESTAMP_EXPIRED'
        | 'ZALO_TIMESTAMP_FUTURE'
      readonly reason: string
    }

export interface ParseZaloOaWebhookInput {
  readonly isolatedHouseId: string
  readonly secret: string
  readonly appId: string
  readonly signature: string | undefined | null
  readonly timestampMs?: number
  readonly rawBody: string | Uint8Array
  readonly nowMs: number
  readonly mode?: ZaloSignatureMode
  readonly maxPastSkewMs?: number
  readonly maxFutureSkewMs?: number
}

export type ZaloOaParseResult =
  | {
      readonly ok: true
      readonly eventName: ZaloSupportedEventName
      readonly message: NormalizedInboundMessage
      readonly ageMs: number
    }
  | {
      readonly ok: false
      readonly code:
        | 'ZALO_SIGNATURE_MISSING'
        | 'ZALO_SIGNATURE_MALFORMED'
        | 'ZALO_SIGNATURE_INVALID'
        | 'ZALO_TIMESTAMP_EXPIRED'
        | 'ZALO_TIMESTAMP_FUTURE'
        | 'ZALO_PAYLOAD_INVALID'
        | 'ZALO_APP_MISMATCH'
        | 'ZALO_EVENT_UNSUPPORTED'
      readonly reason: string
    }

export interface ZaloQuickReplyButton {
  readonly title: string
  readonly payload: string
  readonly type?: 'oa.query.show' | 'oa.query.hide'
}

export interface BuildZaloOaEnvelopeInput {
  readonly recipientUserId: string
  readonly text: string
  readonly quickReplies?: readonly ZaloQuickReplyButton[]
}

export interface ZaloOaOutboundEnvelope {
  readonly recipient: {
    readonly user_id: string
  }
  readonly message: {
    readonly text: string
    readonly attachment?: {
      readonly type: 'template'
      readonly payload: {
        readonly template_type: 'list'
        readonly buttons: readonly {
          readonly title: string
          readonly type: 'oa.query.show' | 'oa.query.hide'
          readonly payload: string
        }[]
      }
    }
  }
}

const MAX_ZALO_QUICK_REPLIES = 5
const MAX_ZALO_BUTTON_TITLE_LEN = 32
const MAX_ZALO_TEXT_LEN = 2_000
const HEX_64_RE = /^[0-9a-f]{64}$/i

function extractDigestHex(signature: string): string | null {
  const trimmed = signature.trim()
  const raw = trimmed.startsWith('mac=')
    ? trimmed.slice('mac='.length)
    : trimmed.startsWith('sha256=')
      ? trimmed.slice('sha256='.length)
      : trimmed
  if (!HEX_64_RE.test(raw)) return null
  return raw.toLowerCase()
}

/** `timestamp`: as it stands in the body, for that is what the sender hashed. */
function computeExpectedDigestHex(
  mode: ZaloSignatureMode,
  secret: string,
  appId: string,
  timestamp: string,
  body: string | Uint8Array,
): string {
  if (mode === 'zalo-mac') return sha256Hex(appId, body, timestamp, secret)
  return hmacSha256Hex(secret, `${appId}.${timestamp}.`, body)
}

type ZaloRefusal = Extract<ZaloSignatureVerificationResult, { ok: false }>

/** Is it theirs? Over the exact bytes that arrived, and nothing else in them is looked at. */
function refuseSignature(
  { signature, rawBody, mode = 'hmac-sha256' }: Pick<VerifyZaloOaSignatureInput, 'signature' | 'rawBody' | 'mode'>,
  secret: string,
  appId: string,
  timestamp: string,
): ZaloRefusal | null {
  if (typeof signature !== 'string' || signature.trim().length === 0) {
    return { ok: false, code: 'ZALO_SIGNATURE_MISSING', reason: 'Missing Zalo OA webhook signature header.' }
  }
  const providedHex = extractDigestHex(signature)
  if (!providedHex) {
    return {
      ok: false,
      code: 'ZALO_SIGNATURE_MALFORMED',
      reason: 'Zalo OA webhook signature must be a 64-character hex digest (optionally prefixed with mac= or sha256=).',
    }
  }
  if (!timingSafeHexEqual(providedHex, computeExpectedDigestHex(mode, secret, appId, timestamp, rawBody))) {
    return { ok: false, code: 'ZALO_SIGNATURE_INVALID', reason: 'Zalo OA webhook signature verification failed.' }
  }
  return null
}

function refuseAge(
  { nowMs, maxPastSkewMs, maxFutureSkewMs }: Pick<VerifyZaloOaSignatureInput, 'nowMs' | 'maxPastSkewMs' | 'maxFutureSkewMs'>,
  timestampMs: number,
): ZaloRefusal | null {
  const mostPast = assertReplaySkew(maxPastSkewMs ?? DEFAULT_REPLAY_WINDOW_MS, 'maxPastSkewMs')
  const mostFuture = assertReplaySkew(maxFutureSkewMs ?? DEFAULT_MAX_FUTURE_SKEW_MS, 'maxFutureSkewMs')
  const ageMs = nowMs - timestampMs
  if (ageMs > mostPast) {
    return {
      ok: false,
      code: 'ZALO_TIMESTAMP_EXPIRED',
      reason: `Zalo OA webhook timestamp expired (age ${ageMs}ms exceeds ${mostPast}ms replay window).`,
    }
  }
  if (-ageMs > mostFuture) {
    return {
      ok: false,
      code: 'ZALO_TIMESTAMP_FUTURE',
      reason: `Zalo OA webhook timestamp is in the future (${-ageMs}ms exceeds ${mostFuture}ms skew limit).`,
    }
  }
  return null
}

/**
 * Deterministically signs a Zalo OA webhook payload.
 * Default mode (`hmac-sha256`) emits `sha256=<64-hex>`; `zalo-mac` emits `mac=<64-hex>`.
 */
export function signZaloOaWebhook(input: SignZaloOaWebhookInput): string {
  const secret = assertSecret(input.secret, 'zaloOaSecret')
  const appId = assertNonEmptyString(input.appId, 'appId')
  assertClockMs(input.timestampMs, 'timestampMs')
  const mode: ZaloSignatureMode = input.mode ?? 'hmac-sha256'
  const digest = computeExpectedDigestHex(mode, secret, appId, String(input.timestampMs), input.rawBody)
  return mode === 'zalo-mac' ? `mac=${digest}` : `sha256=${digest}`
}

/**
 * Fail-closed constant-time Zalo OA signature and replay-window verifier.
 * Refuses missing, malformed, tampered, expired (> 5 min), or future-skewed deliveries.
 */
export function verifyZaloOaSignature(input: VerifyZaloOaSignatureInput): ZaloSignatureVerificationResult {
  const secret = assertSecret(input.secret, 'zaloOaSecret')
  const appId = assertNonEmptyString(input.appId, 'appId')
  assertClockMs(input.timestampMs, 'timestampMs')
  assertClockMs(input.nowMs, 'nowMs')
  const refused = refuseAge(input, input.timestampMs) ?? refuseSignature(input, secret, appId, String(input.timestampMs))
  return refused ?? {
    ok: true,
    payloadSha256: sha256Hex(input.rawBody),
    ageMs: input.nowMs - input.timestampMs,
    mode: input.mode ?? 'hmac-sha256',
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseTimestampField(raw: unknown): number | null {
  let num: number
  if (typeof raw === 'number') {
    num = raw
  } else if (typeof raw === 'string' && /^\d{10,16}$/.test(raw.trim())) {
    num = Number(raw.trim())
  } else {
    return null
  }
  if (!Number.isSafeInteger(num) || num < 0) return null
  // Convert 10-digit Unix seconds to ms; leave 13-digit ms timestamps unchanged.
  return num < 10_000_000_000 ? num * 1_000 : num
}

function extractString(obj: Record<string, unknown> | null, key: string): string | null {
  if (!obj) return null
  const val = obj[key]
  if (typeof val !== 'string') return null
  const trimmed = val.trim()
  return trimmed.length > 0 ? trimmed : null
}

function extractQuickReplyPayload(
  parsed: Record<string, unknown>,
  messageObj: Record<string, unknown>,
): string | undefined {
  const direct =
    extractString(messageObj, 'quick_reply_payload') ??
    extractString(parsed, 'quick_reply_payload') ??
    extractString(parsed, 'payload')
  if (direct) return direct

  const quickReply = isRecord(messageObj.quick_reply) ? messageObj.quick_reply : null
  const nested = extractString(quickReply, 'payload')
  if (nested) return nested

  const attachments = Array.isArray(messageObj.attachments) ? messageObj.attachments : []
  for (const item of attachments) {
    if (!isRecord(item)) continue
    const payload = isRecord(item.payload) ? item.payload : null
    const buttonPayload = extractString(payload, 'payload') ?? extractString(item, 'payload')
    if (buttonPayload) return buttonPayload
  }
  return undefined
}

function countImageAttachments(messageObj: Record<string, unknown>): number {
  const attachments = Array.isArray(messageObj.attachments) ? messageObj.attachments : []
  let count = 0
  for (const item of attachments) {
    if (!isRecord(item)) continue
    const type = extractString(item, 'type')
    if (type === 'image' || type === 'photo') {
      count += 1
    }
  }
  return count
}

/**
 * Verifies a raw Zalo OA webhook delivery fail-closed and normalizes supported events
 * (`user_send_text`, `user_send_image`, `oa_send_text`, quick-reply button payloads)
 * into a house-pinned `NormalizedInboundMessage`.
 */
export function parseZaloOaWebhookEvent(input: ParseZaloOaWebhookInput): ZaloOaParseResult {
  const isolatedHouseId = assertHouseId(input.isolatedHouseId)
  const secret = assertSecret(input.secret, 'zaloOaSecret')
  const appId = assertNonEmptyString(input.appId, 'appId')
  assertClockMs(input.nowMs, 'nowMs')
  const body = normalizeRawBody(input.rawBody)

  let parsedUnknown: unknown
  try {
    parsedUnknown = JSON.parse(body)
  } catch {
    return {
      ok: false,
      code: 'ZALO_PAYLOAD_INVALID',
      reason: 'Zalo OA webhook body is not valid JSON.',
    }
  }

  if (!isRecord(parsedUnknown)) {
    return {
      ok: false,
      code: 'ZALO_PAYLOAD_INVALID',
      reason: 'Zalo OA webhook body must be a JSON object.',
    }
  }

  const parsedTimestamp = parseTimestampField(parsedUnknown.timestamp)
  const effectiveTimestampMs = input.timestampMs ?? parsedTimestamp
  if (effectiveTimestampMs === null) {
    return {
      ok: false,
      code: 'ZALO_PAYLOAD_INVALID',
      reason: 'Zalo OA webhook payload is missing a valid numeric timestamp.',
    }
  }

  // The time is read out of the body because the signature is made with it. Nothing more is, and nothing is said of it, until the signature holds.
  assertClockMs(effectiveTimestampMs, 'timestampMs')
  const stamp = input.timestampMs === undefined ? String(parsedUnknown.timestamp) : String(input.timestampMs)
  const refused = refuseSignature(input, secret, appId, stamp) ?? refuseAge(input, effectiveTimestampMs)
  if (refused) return refused

  const payloadAppId = extractString(parsedUnknown, 'app_id')
  if (!payloadAppId || payloadAppId !== appId) {
    return {
      ok: false,
      code: 'ZALO_APP_MISMATCH',
      reason: 'Zalo OA webhook payload app_id does not match the configured OA appId.',
    }
  }

  const payloadHouseId = extractString(parsedUnknown, 'isolated_house_id')
  if (payloadHouseId && payloadHouseId !== isolatedHouseId) {
    return {
      ok: false,
      code: 'ZALO_PAYLOAD_INVALID',
      reason: 'Zalo OA webhook payload isolated_house_id conflicts with target house.',
    }
  }

  const rawEventName = extractString(parsedUnknown, 'event_name')
  if (
    rawEventName !== 'user_send_text' &&
    rawEventName !== 'user_send_image' &&
    rawEventName !== 'oa_send_text' &&
    rawEventName !== 'user_click_button'
  ) {
    return {
      ok: false,
      code: 'ZALO_EVENT_UNSUPPORTED',
      reason: `Unsupported Zalo OA event_name: ${rawEventName ?? '(missing)'}.`,
    }
  }

  const senderObj = isRecord(parsedUnknown.sender) ? parsedUnknown.sender : null
  const senderId = extractString(senderObj, 'id')
  if (!senderId) {
    return {
      ok: false,
      code: 'ZALO_PAYLOAD_INVALID',
      reason: 'Zalo OA webhook payload is missing sender.id.',
    }
  }

  const messageObj = isRecord(parsedUnknown.message) ? parsedUnknown.message : {}
  const messageId = extractString(messageObj, 'msg_id') ?? extractString(parsedUnknown, 'event_id')
  if (!messageId) {
    return {
      ok: false,
      code: 'ZALO_PAYLOAD_INVALID',
      reason: 'Zalo OA webhook payload is missing message.msg_id.',
    }
  }

  const text = extractString(messageObj, 'text') ?? ''
  const quickReplyPayload = extractQuickReplyPayload(parsedUnknown, messageObj)
  const imageCount = countImageAttachments(messageObj)

  if (rawEventName === 'user_send_image' && imageCount === 0) {
    return {
      ok: false,
      code: 'ZALO_PAYLOAD_INVALID',
      reason: 'user_send_image event requires at least one image attachment.',
    }
  }
  if (rawEventName === 'user_click_button' && !quickReplyPayload) {
    return {
      ok: false,
      code: 'ZALO_PAYLOAD_INVALID',
      reason: 'user_click_button event requires a quick-reply payload.',
    }
  }
  if ((rawEventName === 'user_send_text' || rawEventName === 'oa_send_text') && !text && !quickReplyPayload) {
    return {
      ok: false,
      code: 'ZALO_PAYLOAD_INVALID',
      reason: `${rawEventName} event requires message.text or a quick-reply payload.`,
    }
  }

  const kind: NormalizedInboundMessage['kind'] = quickReplyPayload
    ? 'quick_reply'
    : rawEventName === 'user_send_image'
      ? 'image'
      : rawEventName === 'oa_send_text'
        ? 'oa_outbound_echo'
        : 'text'

  const occurredAtMs = parsedTimestamp ?? effectiveTimestampMs

  return {
    ok: true,
    eventName: rawEventName,
    ageMs: input.nowMs - effectiveTimestampMs,
    message: {
      messageId,
      channel: 'zalo_oa',
      isolatedHouseId,
      senderId,
      kind,
      text,
      ...(quickReplyPayload ? { quickReplyPayload } : {}),
      imageCount,
      occurredAtMs,
      receivedAtMs: input.nowMs,
      payloadSha256: sha256Hex(input.rawBody),
    },
  }
}

/**
 * Pure outbound Zalo OA message envelope builder with optional 1-tap quick-reply
 * action buttons. Produces a serializable JSON payload without performing any network I/O.
 */
export function buildZaloOaEnvelope(input: BuildZaloOaEnvelopeInput): ZaloOaOutboundEnvelope {
  const recipientUserId = assertNonEmptyString(input.recipientUserId, 'recipientUserId')
  const text = assertNonEmptyString(input.text, 'text')
  if (text.length > MAX_ZALO_TEXT_LEN) {
    throw new CommsRouterError('INVALID_INPUT', `Zalo OA text exceeds ${MAX_ZALO_TEXT_LEN} characters.`)
  }

  const quickReplies = input.quickReplies ?? []
  if (quickReplies.length === 0) {
    return {
      recipient: { user_id: recipientUserId },
      message: { text },
    }
  }

  if (quickReplies.length > MAX_ZALO_QUICK_REPLIES) {
    throw new CommsRouterError(
      'INVALID_INPUT',
      `Zalo OA quick-reply buttons cannot exceed ${MAX_ZALO_QUICK_REPLIES} items.`,
    )
  }

  const buttons = quickReplies.map((btn, index) => {
    const title = assertNonEmptyString(btn.title, `quickReplies[${index}].title`)
    if (title.length > MAX_ZALO_BUTTON_TITLE_LEN) {
      throw new CommsRouterError(
        'INVALID_INPUT',
        `Zalo OA quick-reply title exceeds ${MAX_ZALO_BUTTON_TITLE_LEN} characters.`,
      )
    }
    const payload = assertNonEmptyString(btn.payload, `quickReplies[${index}].payload`)
    return {
      title,
      type: btn.type ?? ('oa.query.hide' as const),
      payload,
    }
  })

  return {
    recipient: { user_id: recipientUserId },
    message: {
      text,
      attachment: {
        type: 'template',
        payload: {
          template_type: 'list',
          buttons,
        },
      },
    },
  }
}
