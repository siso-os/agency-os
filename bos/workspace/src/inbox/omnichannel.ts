// origin: siso build. Fail-closed omnichannel webhook signature verifiers and payload normalizers
// for Meta Messenger, Zalo OA v3, TikTok Messaging, and Website Chat.
// Security invariants:
// 1. Missing or empty webhook secret ALWAYS fails closed (`ok: false, reason: 'unconfigured'`).
// 2. All signature & token checks use `crypto.timingSafeEqual` BEFORE trusting or parsing JSON payloads.
// 3. Attachment URLs allow ONLY public `https://` URLs (rejects javascript:, data:, http:, loopback/private IPs).
// 4. Strictly inbound normalization + draft-only routing; NEVER auto-sends messages to customers.

import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { routeInboundMessage, type RouteDecision } from './agent-router.ts'

export type OmnichannelSource = 'website' | 'messenger' | 'zalo_oa' | 'tiktok'

export interface NormalizedAttachment {
  kind: 'image' | 'video' | 'audio' | 'file'
  url: string
  mimeType?: string
  name?: string
}

export interface NormalizedInboundMessage {
  channel: OmnichannelSource
  externalThreadId: string
  externalMessageId: string
  senderExternalId: string
  senderName?: string
  text: string
  attachments: NormalizedAttachment[]
  receivedAt: number
  idempotencyKey: string
}

export type WebhookVerifyFailureReason =
  | 'unconfigured'
  | 'missing_signature'
  | 'malformed_signature'
  | 'invalid_signature'
  | 'stale_timestamp'
  | 'future_timestamp'
  | 'invalid_timestamp'
  | 'invalid_token'
  | 'invalid_payload'

export type WebhookVerifyResult =
  | { ok: true; challenge?: string; timestampMs?: number }
  | { ok: false; reason: WebhookVerifyFailureReason }

export interface RoutedInboundItem {
  message: NormalizedInboundMessage
  route: RouteDecision
}

export type OmnichannelIngestResult =
  | {
      ok: true
      channel: OmnichannelSource
      messages: NormalizedInboundMessage[]
      routed: RoutedInboundItem[]
      autoSendAllowed: false
    }
  | {
      ok: false
      channel: OmnichannelSource
      reason: WebhookVerifyFailureReason
    }

/** Default replay window: +/- 5 minutes. */
export const DEFAULT_REPLAY_WINDOW_MS = 5 * 60 * 1000

const HEX_64_RE = /^[0-9a-f]{64}$/i
const MESSENGER_SIG_RE = /^sha256=([0-9a-f]{64})$/i
const ZALO_SIG_RE = /^mac=([0-9a-f]{64})$/i
const TIKTOK_COMBINED_SIG_RE = /^t=(\d{10,13})\s*,\s*s=([0-9a-f]{64})$/i
const TIKTOK_SPLIT_SIG_RE = /^(?:sha256=)?([0-9a-f]{64})$/i
const ZALO_TS_EXTRACT_RE = /"timestamp"\s*:\s*"?(\d{10,13})"?/
const MAX_URL_LENGTH = 2048
const MAX_TEXT_LENGTH = 8000

const MIME_BY_KIND: Record<NormalizedAttachment['kind'], string> = {
  image: 'image/jpeg',
  video: 'video/mp4',
  audio: 'audio/mp4',
  file: 'application/octet-stream',
}

type Json = Record<string, unknown>

function toBuffer(rawBody: string | Uint8Array): Buffer {
  return typeof rawBody === 'string' ? Buffer.from(rawBody, 'utf8') : Buffer.from(rawBody)
}

function constantTimeHexEqual(actualHex: string, expectedDigest: Buffer): boolean {
  if (!HEX_64_RE.test(actualHex)) return false
  const actualBuf = Buffer.from(actualHex.toLowerCase(), 'hex')
  if (actualBuf.length !== expectedDigest.length) return false
  return timingSafeEqual(actualBuf, expectedDigest)
}

function constantTimeTokenEqual(actual: string, expected: string): boolean {
  if (!actual || !expected) return false
  const aHash = createHash('sha256').update(actual, 'utf8').digest()
  const bHash = createHash('sha256').update(expected, 'utf8').digest()
  return timingSafeEqual(aHash, bHash)
}

function parseTimestampMs(raw: string | number | null | undefined): { rawStr: string; ms: number } | null {
  if (raw === null || raw === undefined) return null
  const rawStr = typeof raw === 'number' ? String(Math.trunc(raw)) : String(raw).trim()
  if (!/^\d{10,13}$/.test(rawStr)) return null
  const num = Number(rawStr)
  if (!Number.isSafeInteger(num) || num <= 0) return null
  const ms = rawStr.length <= 10 ? num * 1000 : num
  return { rawStr, ms }
}

function checkReplayWindow(timestampMs: number, nowMs: number, maxSkewMs: number): WebhookVerifyFailureReason | null {
  const skew = Number.isFinite(maxSkewMs) && maxSkewMs >= 0 ? maxSkewMs : DEFAULT_REPLAY_WINDOW_MS
  if (nowMs - timestampMs > skew) return 'stale_timestamp'
  if (timestampMs - nowMs > skew) return 'future_timestamp'
  return null
}

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '')
  if (!host) return true
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    return true
  }

  // Reject any IPv6 literal (loopback [::1], unspecified [::], ULA fc00::/7, link-local fe80::/10, mapped ::ffff:).
  if (host.startsWith('[') || host.includes(':')) return true

  // Check IPv4 dotted-quad literal.
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)
  if (ipv4) {
    const a = Number(ipv4[1])
    const b = Number(ipv4[2])
    const c = Number(ipv4[3])
    const d = Number(ipv4[4])
    if (a > 255 || b > 255 || c > 255 || d > 255) return true
    if (a === 0 || a === 10 || a === 127) return true
    if (a === 169 && b === 254) return true
    if (a === 172 && b >= 16 && b <= 31) return true
    if (a === 192 && b === 168) return true
    if (a === 100 && b >= 64 && b <= 127) return true
    if (a >= 224) return true
  }

  // Reject numeric-only single-label hosts (decimal/hex IPv4 tricks) or hosts without a public dot.
  if (!host.includes('.') || /^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) return true
  return false
}

/**
 * Validates and sanitizes an attachment URL.
 * Allows ONLY public `https://` URLs with no embedded credentials, rejecting
 * `javascript:`, `data:`, `http:`, `file:`, loopback, link-local, and private network hosts.
 */
export function sanitizeAttachmentUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null
  const trimmed = rawUrl.trim()
  if (!trimmed || trimmed.length > MAX_URL_LENGTH || /[\u0000-\u001f\u007f]/.test(trimmed)) return null
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return null
  }
  if (parsed.protocol !== 'https:') return null
  if (parsed.username || parsed.password) return null
  if (parsed.port && parsed.port !== '443') return null
  if (isPrivateOrLoopbackHost(parsed.hostname)) return null
  return parsed.toString()
}

// ---------------------------------------------------------------------------
// 1. Meta Messenger Webhook Verification
// ---------------------------------------------------------------------------

/** Signs a raw Messenger webhook body (`sha256=<hmac-sha256>`). */
export function signMessengerWebhook(rawBody: string | Uint8Array, appSecret: string): string {
  const hex = createHmac('sha256', appSecret).update(toBuffer(rawBody)).digest('hex')
  return `sha256=${hex}`
}

/**
 * Constant-time Meta Messenger `X-Hub-Signature-256` verifier (`sha256=<hmac-sha256(appSecret, rawBody)>`).
 * Fails closed (`reason: 'unconfigured'`) when `appSecret` is missing or blank.
 */
export function verifyMessengerWebhook(input: {
  rawBody: string | Uint8Array
  signatureHeader?: string | null
  appSecret?: string | null
}): WebhookVerifyResult {
  const secret = input.appSecret?.trim() ?? ''
  if (!secret) return { ok: false, reason: 'unconfigured' }

  const header = input.signatureHeader?.trim() ?? ''
  if (!header) return { ok: false, reason: 'missing_signature' }

  const match = MESSENGER_SIG_RE.exec(header)
  if (!match?.[1]) return { ok: false, reason: 'malformed_signature' }

  const expected = createHmac('sha256', secret).update(toBuffer(input.rawBody)).digest()
  if (!constantTimeHexEqual(match[1], expected)) {
    return { ok: false, reason: 'invalid_signature' }
  }
  return { ok: true }
}

/**
 * Constant-time Meta Messenger GET subscription challenge verification (`hub.verify_token`).
 * Fails closed when `expectedVerifyToken` is missing or empty.
 */
export function verifyMessengerChallenge(input: {
  mode?: string | null
  verifyToken?: string | null
  challenge?: string | null
  expectedVerifyToken?: string | null
}): WebhookVerifyResult {
  const expected = input.expectedVerifyToken?.trim() ?? ''
  if (!expected) return { ok: false, reason: 'unconfigured' }

  const mode = input.mode?.trim() ?? ''
  const token = input.verifyToken?.trim() ?? ''
  const challenge = input.challenge?.trim() ?? ''
  if (mode !== 'subscribe' || !token || !challenge) {
    return { ok: false, reason: 'invalid_token' }
  }
  if (!constantTimeTokenEqual(token, expected)) {
    return { ok: false, reason: 'invalid_token' }
  }
  return { ok: true, challenge }
}

// ---------------------------------------------------------------------------
// 2. Zalo OA v3 Webhook Verification
// ---------------------------------------------------------------------------

/** Signs a Zalo OA v3 webhook payload (`mac=<sha256(appId + rawBody + timestamp + oaSecretKey)>`). */
export function signZaloOaWebhook(input: {
  appId: string
  rawBody: string | Uint8Array
  timestamp: string | number
  oaSecretKey: string
}): string {
  const tsStr = String(input.timestamp).trim()
  const hex = createHash('sha256')
    .update(Buffer.concat([
      Buffer.from(input.appId, 'utf8'),
      toBuffer(input.rawBody),
      Buffer.from(tsStr, 'utf8'),
      Buffer.from(input.oaSecretKey, 'utf8'),
    ]))
    .digest('hex')
  return `mac=${hex}`
}

/**
 * Constant-time Zalo OA v3 `X-ZEvent-Signature` verifier (`mac=<sha256(appId + rawBody + timestamp + oaSecretKey)>`)
 * with default +/- 5 min replay window guard. Verifies BEFORE JSON parsing and fails closed if unconfigured.
 */
export function verifyZaloOaWebhook(input: {
  rawBody: string | Uint8Array
  signatureHeader?: string | null
  appId?: string | null
  timestamp?: string | number | null
  oaSecretKey?: string | null
  nowMs?: number
  maxSkewMs?: number
}): WebhookVerifyResult {
  const oaSecretKey = input.oaSecretKey?.trim() ?? ''
  const appId = input.appId?.trim() ?? ''
  if (!oaSecretKey || !appId) return { ok: false, reason: 'unconfigured' }

  const header = input.signatureHeader?.trim() ?? ''
  if (!header) return { ok: false, reason: 'missing_signature' }

  const match = ZALO_SIG_RE.exec(header)
  if (!match?.[1]) return { ok: false, reason: 'malformed_signature' }

  const rawBuf = toBuffer(input.rawBody)
  const rawTsInput = input.timestamp ?? ZALO_TS_EXTRACT_RE.exec(rawBuf.toString('utf8'))?.[1]
  const parsedTs = parseTimestampMs(rawTsInput)
  if (!parsedTs) return { ok: false, reason: 'invalid_timestamp' }

  const expected = createHash('sha256')
    .update(Buffer.concat([
      Buffer.from(appId, 'utf8'),
      rawBuf,
      Buffer.from(parsedTs.rawStr, 'utf8'),
      Buffer.from(oaSecretKey, 'utf8'),
    ]))
    .digest()

  if (!constantTimeHexEqual(match[1], expected)) {
    return { ok: false, reason: 'invalid_signature' }
  }

  const nowMs = input.nowMs ?? Date.now()
  const replayError = checkReplayWindow(parsedTs.ms, nowMs, input.maxSkewMs ?? DEFAULT_REPLAY_WINDOW_MS)
  if (replayError) return { ok: false, reason: replayError }

  return { ok: true, timestampMs: parsedTs.ms }
}

// ---------------------------------------------------------------------------
// 3. TikTok Messaging Webhook Verification
// ---------------------------------------------------------------------------

/** Signs a TikTok Messaging webhook body (`t=<ts>,s=<hmac-sha256(appSecret, timestamp + '.' + rawBody)>`). */
export function signTikTokWebhook(input: {
  rawBody: string | Uint8Array
  timestamp: string | number
  appSecret: string
}): string {
  const tsStr = String(input.timestamp).trim()
  const hex = createHmac('sha256', input.appSecret)
    .update(Buffer.concat([Buffer.from(`${tsStr}.`, 'utf8'), toBuffer(input.rawBody)]))
    .digest('hex')
  return `t=${tsStr},s=${hex}`
}

/**
 * Constant-time TikTok Messaging HMAC-SHA256 webhook verifier supporting both combined (`t=<ts>,s=<hex>`)
 * and split (`signatureHeader` + `timestampHeader`) formats over `${timestamp}.${rawBody}` with +/- 5 min replay guard.
 * Fails closed (`reason: 'unconfigured'`) when `appSecret` is missing or empty.
 */
export function verifyTikTokWebhook(input: {
  rawBody: string | Uint8Array
  signatureHeader?: string | null
  timestampHeader?: string | number | null
  appSecret?: string | null
  nowMs?: number
  maxSkewMs?: number
}): WebhookVerifyResult {
  const appSecret = input.appSecret?.trim() ?? ''
  if (!appSecret) return { ok: false, reason: 'unconfigured' }

  const header = input.signatureHeader?.trim() ?? ''
  if (!header) return { ok: false, reason: 'missing_signature' }

  let sigHex: string
  let parsedTs: { rawStr: string; ms: number } | null

  const combined = TIKTOK_COMBINED_SIG_RE.exec(header)
  if (combined?.[1] && combined[2]) {
    parsedTs = parseTimestampMs(combined[1])
    sigHex = combined[2]
  } else {
    const split = TIKTOK_SPLIT_SIG_RE.exec(header)
    if (!split?.[1]) return { ok: false, reason: 'malformed_signature' }
    sigHex = split[1]
    parsedTs = parseTimestampMs(input.timestampHeader)
  }

  if (!parsedTs) return { ok: false, reason: 'invalid_timestamp' }

  const expected = createHmac('sha256', appSecret)
    .update(Buffer.concat([Buffer.from(`${parsedTs.rawStr}.`, 'utf8'), toBuffer(input.rawBody)]))
    .digest()

  if (!constantTimeHexEqual(sigHex, expected)) {
    return { ok: false, reason: 'invalid_signature' }
  }

  const nowMs = input.nowMs ?? Date.now()
  const replayError = checkReplayWindow(parsedTs.ms, nowMs, input.maxSkewMs ?? DEFAULT_REPLAY_WINDOW_MS)
  if (replayError) return { ok: false, reason: replayError }

  return { ok: true, timestampMs: parsedTs.ms }
}

// ---------------------------------------------------------------------------
// 4. Canonical Payload Normalizers (4 channels -> NormalizedInboundMessage[])
// ---------------------------------------------------------------------------

function asRecord(val: unknown): Json | null {
  return val && typeof val === 'object' && !Array.isArray(val) ? (val as Json) : null
}

function asString(val: unknown, max = MAX_TEXT_LENGTH): string {
  return typeof val === 'string' ? val.trim().slice(0, max) : ''
}

function normalizeKind(raw: unknown): NormalizedAttachment['kind'] {
  const s = typeof raw === 'string' ? raw.toLowerCase().trim() : ''
  if (s === 'image' || s === 'photo' || s === 'gif' || s === 'sticker') return 'image'
  if (s === 'video') return 'video'
  if (s === 'audio' || s === 'voice') return 'audio'
  return 'file'
}

function normalizeEpochMs(raw: unknown, fallback: number): number {
  const parsed = parseTimestampMs(typeof raw === 'string' || typeof raw === 'number' ? raw : undefined)
  return parsed ? parsed.ms : fallback
}

function normalizeAttachmentList(rawList: unknown): NormalizedAttachment[] {
  if (!Array.isArray(rawList)) return []
  const out: NormalizedAttachment[] = []
  for (const item of rawList) {
    const rec = asRecord(item)
    if (!rec) continue
    const payload = asRecord(rec.payload)
    const rawUrl = rec.url ?? payload?.url ?? payload?.thumbnail ?? rec.media_url
    const safeUrl = sanitizeAttachmentUrl(rawUrl)
    if (!safeUrl) continue
    const kind = normalizeKind(rec.kind ?? rec.type)
    const mimeType = asString(rec.mimeType ?? rec.mime_type ?? payload?.mime_type, 120) || MIME_BY_KIND[kind]
    const name = asString(rec.name ?? rec.filename ?? payload?.name ?? payload?.title, 180)
    out.push({ kind, url: safeUrl, mimeType, ...(name ? { name } : {}) })
  }
  return out
}

/** Normalizes a verified Meta Messenger (`object: "page"`) payload into canonical inbound messages. */
export function normalizeMessengerPayload(payload: unknown, nowMs = Date.now()): NormalizedInboundMessage[] {
  const body = asRecord(payload)
  if (!body || body.object !== 'page' || !Array.isArray(body.entry)) return []

  const out: NormalizedInboundMessage[] = []
  for (const rawEntry of body.entry) {
    const entry = asRecord(rawEntry)
    if (!entry || !Array.isArray(entry.messaging)) continue
    const pageId = asString(entry.id, 64)
    for (const rawEvent of entry.messaging) {
      const event = asRecord(rawEvent)
      if (!event) continue
      const sender = asRecord(event.sender)
      const recipient = asRecord(event.recipient)
      const senderId = asString(sender?.id, 64)
      const recipientId = asString(recipient?.id, 64) || pageId
      if (!senderId || (pageId && senderId === pageId)) continue

      const msg = asRecord(event.message)
      const postback = asRecord(event.postback)
      if (msg && (msg.is_echo === true || msg.is_deleted === true || msg.is_unsupported === true)) continue

      const receivedAt = normalizeEpochMs(event.timestamp, nowMs)
      const externalThreadId = recipientId ? `${recipientId}:${senderId}` : senderId
      const senderName = asString(sender?.name, 120)

      if (msg) {
        const mid = asString(msg.mid, 128)
        if (!mid) continue
        const text = asString(msg.text)
        const attachments = normalizeAttachmentList(msg.attachments)
        if (!text && attachments.length === 0) continue
        out.push({
          channel: 'messenger',
          externalThreadId,
          externalMessageId: mid,
          senderExternalId: senderId,
          ...(senderName ? { senderName } : {}),
          text,
          attachments,
          receivedAt,
          idempotencyKey: `messenger:${mid}`,
        })
      } else if (postback) {
        const text = asString(postback.title) || asString(postback.payload)
        if (!text) continue
        const mid = asString(postback.mid, 128) || `pb-${senderId}-${receivedAt}`
        out.push({
          channel: 'messenger',
          externalThreadId,
          externalMessageId: mid,
          senderExternalId: senderId,
          ...(senderName ? { senderName } : {}),
          text,
          attachments: [],
          receivedAt,
          idempotencyKey: `messenger:${mid}`,
        })
      }
    }
  }
  return out
}

/** Normalizes a verified Zalo OA v3 webhook payload into canonical inbound messages (skips OA echoes). */
export function normalizeZaloOaPayload(payload: unknown, nowMs = Date.now()): NormalizedInboundMessage[] {
  const body = asRecord(payload)
  if (!body) return []

  const eventName = asString(body.event_name, 64)
  if (!eventName || !eventName.startsWith('user_')) return []

  const sender = asRecord(body.sender)
  const recipient = asRecord(body.recipient)
  const message = asRecord(body.message)
  const senderId = asString(sender?.id, 64)
  const oaId = asString(recipient?.id, 64)
  const msgId = asString(message?.msg_id ?? body.msg_id, 128)
  if (!senderId || !msgId) return []

  const text = asString(message?.text ?? asRecord(body.info)?.title)
  const attachments = normalizeAttachmentList(message?.attachments)
  if (!text && attachments.length === 0) return []

  const receivedAt = normalizeEpochMs(body.timestamp, nowMs)
  const senderName = asString(sender?.name ?? sender?.display_name, 120)
  const externalThreadId = oaId ? `${oaId}:${senderId}` : senderId

  return [
    {
      channel: 'zalo_oa',
      externalThreadId,
      externalMessageId: msgId,
      senderExternalId: senderId,
      ...(senderName ? { senderName } : {}),
      text,
      attachments,
      receivedAt,
      idempotencyKey: `zalo_oa:${msgId}`,
    },
  ]
}

/** Normalizes a verified TikTok Messaging webhook payload into canonical inbound messages (skips self/outbound echoes). */
export function normalizeTikTokPayload(payload: unknown, nowMs = Date.now()): NormalizedInboundMessage[] {
  const body = asRecord(payload)
  if (!body) return []

  const data = asRecord(body.data) ?? body
  const rawItems: Json[] = Array.isArray(data.messages)
    ? data.messages.map(asRecord).filter((x): x is Json => x !== null)
    : [asRecord(data.message) ?? data]

  const out: NormalizedInboundMessage[] = []
  for (const item of rawItems) {
    if (item.from_self === true || item.is_echo === true || item.direction === 'outbound') continue
    const sender = asRecord(item.sender) ?? asRecord(data.sender)
    const content = asRecord(item.content) ?? item
    const senderId = asString(sender?.id ?? item.sender_id ?? item.from_user_id, 64)
    const messageId = asString(item.message_id ?? item.id ?? data.message_id, 128)
    if (!senderId || !messageId) continue

    const conversationId = asString(item.conversation_id ?? data.conversation_id, 128) || senderId
    const senderName = asString(sender?.display_name ?? sender?.name ?? item.sender_name, 120)
    const text = asString(content.text ?? item.text)
    const attachments = normalizeAttachmentList(content.attachments ?? item.attachments)
    if (!text && attachments.length === 0) continue

    const receivedAt = normalizeEpochMs(item.create_time ?? item.timestamp ?? data.create_time ?? body.timestamp, nowMs)
    out.push({
      channel: 'tiktok',
      externalThreadId: conversationId,
      externalMessageId: messageId,
      senderExternalId: senderId,
      ...(senderName ? { senderName } : {}),
      text,
      attachments,
      receivedAt,
      idempotencyKey: `tiktok:${messageId}`,
    })
  }
  return out
}

/** Normalizes a Website Chat inbound payload into canonical inbound messages. */
export function normalizeWebsitePayload(payload: unknown, nowMs = Date.now()): NormalizedInboundMessage[] {
  const body = asRecord(payload)
  if (!body) return []

  const senderExternalId = asString(body.senderExternalId ?? body.visitorId ?? body.user, 128)
  const externalMessageId = asString(body.externalMessageId ?? body.messageId ?? body.id, 128)
  if (!senderExternalId || !externalMessageId) return []

  const externalThreadId = asString(body.externalThreadId ?? body.threadId, 128) || senderExternalId
  const senderName = asString(body.senderName ?? body.name, 120)
  const text = asString(body.text ?? body.words)
  const attachments = normalizeAttachmentList(body.attachments)
  if (!text && attachments.length === 0) return []

  const receivedAt = normalizeEpochMs(body.receivedAt ?? body.at, nowMs)
  return [
    {
      channel: 'website',
      externalThreadId,
      externalMessageId,
      senderExternalId,
      ...(senderName ? { senderName } : {}),
      text,
      attachments,
      receivedAt,
      idempotencyKey: `website:${externalMessageId}`,
    },
  ]
}

/** Dispatches normalization for any supported omnichannel source. */
export function normalizeOmnichannelPayload(
  channel: OmnichannelSource,
  payload: unknown,
  nowMs = Date.now(),
): NormalizedInboundMessage[] {
  switch (channel) {
    case 'messenger':
      return normalizeMessengerPayload(payload, nowMs)
    case 'zalo_oa':
      return normalizeZaloOaPayload(payload, nowMs)
    case 'tiktok':
      return normalizeTikTokPayload(payload, nowMs)
    case 'website':
      return normalizeWebsitePayload(payload, nowMs)
  }
}

export interface OmnichannelCameFile {
  at: string
  type: string
  name?: string
}

export interface OmnichannelCame {
  id: string
  at: number
  who: { user: string; name?: string }
  words: string
  files?: OmnichannelCameFile[]
}

/** Maps a normalized inbound message into Agency OS's `Came` shape (for inbox ingestion). */
export function normalizedToCame(msg: NormalizedInboundMessage): OmnichannelCame {
  const files: OmnichannelCameFile[] = msg.attachments.map((att) => ({
    at: att.url,
    type: att.mimeType ?? MIME_BY_KIND[att.kind],
    ...(att.name ? { name: att.name } : {}),
  }))
  return {
    id: msg.idempotencyKey,
    at: msg.receivedAt,
    who: {
      user: msg.senderExternalId,
      ...(msg.senderName ? { name: msg.senderName } : {}),
    },
    words: msg.text,
    ...(files.length ? { files } : {}),
  }
}

// ---------------------------------------------------------------------------
// 5. Verified-First Unified Ingest Pipeline (Fail-Closed + Draft-Only Routing)
// ---------------------------------------------------------------------------

export interface OmnichannelSecrets {
  messenger?: { appSecret?: string | null; verifyToken?: string | null }
  zalo_oa?: { appId?: string | null; oaSecretKey?: string | null }
  tiktok?: { appSecret?: string | null }
  website?: { webhookSecret?: string | null }
}

/**
 * Verifies cryptographic webhook signature FIRST (before any JSON.parse),
 * normalizes payloads into canonical `NormalizedInboundMessage[]`,
 * and attaches deterministic draft-only routing decisions. Never auto-sends.
 */
export function verifyAndNormalizeWebhook(input: {
  channel: OmnichannelSource
  rawBody: string | Uint8Array
  headers: Record<string, string | null | undefined>
  secrets: OmnichannelSecrets
  nowMs?: number
  maxSkewMs?: number
}): OmnichannelIngestResult {
  const nowMs = input.nowMs ?? Date.now()
  const lowerHeaders = new Map<string, string>()
  for (const [k, v] of Object.entries(input.headers)) {
    if (typeof v === 'string') lowerHeaders.set(k.toLowerCase(), v)
  }

  let verify: WebhookVerifyResult
  if (input.channel === 'messenger') {
    verify = verifyMessengerWebhook({
      rawBody: input.rawBody,
      signatureHeader: lowerHeaders.get('x-hub-signature-256'),
      appSecret: input.secrets.messenger?.appSecret,
    })
  } else if (input.channel === 'zalo_oa') {
    verify = verifyZaloOaWebhook({
      rawBody: input.rawBody,
      signatureHeader: lowerHeaders.get('x-zevent-signature'),
      appId: input.secrets.zalo_oa?.appId,
      timestamp: lowerHeaders.get('x-zevent-timestamp'),
      oaSecretKey: input.secrets.zalo_oa?.oaSecretKey,
      nowMs,
      maxSkewMs: input.maxSkewMs,
    })
  } else if (input.channel === 'tiktok') {
    verify = verifyTikTokWebhook({
      rawBody: input.rawBody,
      signatureHeader: lowerHeaders.get('tiktok-signature') ?? lowerHeaders.get('x-tiktok-signature'),
      timestampHeader: lowerHeaders.get('tiktok-timestamp') ?? lowerHeaders.get('x-tiktok-timestamp'),
      appSecret: input.secrets.tiktok?.appSecret,
      nowMs,
      maxSkewMs: input.maxSkewMs,
    })
  } else {
    // Website webhook ingestion also fails closed if a webhook secret is configured or missing.
    const webSecret = input.secrets.website?.webhookSecret?.trim() ?? ''
    if (!webSecret) {
      verify = { ok: false, reason: 'unconfigured' }
    } else {
      verify = verifyMessengerWebhook({
        rawBody: input.rawBody,
        signatureHeader: lowerHeaders.get('x-webhook-signature') ?? lowerHeaders.get('x-hub-signature-256'),
        appSecret: webSecret,
      })
    }
  }

  if (!verify.ok) {
    return { ok: false, channel: input.channel, reason: verify.reason }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(toBuffer(input.rawBody).toString('utf8'))
  } catch {
    return { ok: false, channel: input.channel, reason: 'invalid_payload' }
  }

  const messages = normalizeOmnichannelPayload(input.channel, parsed, nowMs)
  const routed: RoutedInboundItem[] = messages.map((message) => ({
    message,
    route: routeInboundMessage(message.text),
  }))

  return {
    ok: true,
    channel: input.channel,
    messages,
    routed,
    autoSendAllowed: false,
  }
}

/**
 * HTTP Request/Response wrapper for fail-closed omnichannel webhook endpoints.
 * Never echoes secrets, raw headers, or customer PII in responses.
 */
export function handleOmnichannelWebhook(input: {
  channel: OmnichannelSource
  request: Request
  rawBody: Uint8Array
  secrets: OmnichannelSecrets
  nowMs?: number
  maxSkewMs?: number
}): { response: Response; result?: Extract<OmnichannelIngestResult, { ok: true }> } {
  const jsonResponse = (body: unknown, status: number) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    })

  if (input.channel === 'messenger' && input.request.method === 'GET') {
    const params = new URL(input.request.url).searchParams
    const check = verifyMessengerChallenge({
      mode: params.get('hub.mode'),
      verifyToken: params.get('hub.verify_token'),
      challenge: params.get('hub.challenge'),
      expectedVerifyToken: input.secrets.messenger?.verifyToken,
    })
    if (!check.ok) {
      return {
        response: jsonResponse({ ok: false, reason: check.reason }, check.reason === 'unconfigured' ? 503 : 403),
      }
    }
    return {
      response: new Response(check.challenge ?? '', {
        status: 200,
        headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
      }),
    }
  }

  if (input.request.method !== 'POST') {
    return { response: jsonResponse({ ok: false, reason: 'invalid_payload' }, 405) }
  }

  const headers: Record<string, string> = {}
  input.request.headers.forEach((value, key) => {
    headers[key] = value
  })

  const res = verifyAndNormalizeWebhook({
    channel: input.channel,
    rawBody: input.rawBody,
    headers,
    secrets: input.secrets,
    nowMs: input.nowMs,
    maxSkewMs: input.maxSkewMs,
  })

  if (!res.ok) {
    const status = res.reason === 'unconfigured' ? 503 : res.reason === 'invalid_payload' ? 400 : 401
    return { response: jsonResponse({ ok: false, reason: res.reason }, status) }
  }

  return {
    result: res,
    response: jsonResponse(
      {
        ok: true,
        channel: res.channel,
        received: res.messages.length,
        autoSendAllowed: false,
        decisions: res.routed.map(({ message, route }) => ({
          idempotencyKey: message.idempotencyKey,
          lane: route.lane,
          targetAgent: route.targetAgent,
          confidence: route.confidence,
          requiresHuman: route.requiresHuman,
          ...(route.escalationReason ? { escalationReason: route.escalationReason } : {}),
          reasons: route.reasons,
          suggestedAction: route.suggestedAction,
          autoDraftOnly: route.autoDraftOnly,
        })),
      },
      200,
    ),
  }
}
