// Pure domain types, constants, error taxonomy, and cryptographic/sanitization
// primitives for the sovereign on-box Comms OS wake-on-ping router.

import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

export const ISOLATED_HOUSE_MODE = 'ISOLATED_HOUSE' as const
export type HouseIsolationMode = typeof ISOLATED_HOUSE_MODE

export const DEFAULT_REPLAY_WINDOW_MS = 300_000
export const DEFAULT_MAX_FUTURE_SKEW_MS = 30_000
export const DEFAULT_WAKE_SLA_MS = 3_000
export const DEFAULT_RATE_LIMIT_WINDOW_MS = 60_000
export const DEFAULT_RATE_LIMIT_MAX_EVENTS = 30
export const DEFAULT_POLL_TTL_MS = 14_400_000

export type CommsChannel = 'in_app' | 'zalo_oa' | 'whatsapp_local'
export type CommsLocale = 'en' | 'vi'
export type SenderRole = 'owner' | 'manager' | 'staff'
export type WakePriority = 'urgent_approval' | 'staff_task' | 'owner_question' | 'status_ping'
export type InboundMessageKind = 'text' | 'image' | 'quick_reply' | 'oa_outbound_echo'

export type CommsRouterErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_CLOCK'
  | 'INVALID_SECRET'
  | 'INVALID_HOUSE'
  | 'INVALID_TTL'
  | 'ZALO_SIGNATURE_MISSING'
  | 'ZALO_SIGNATURE_MALFORMED'
  | 'ZALO_SIGNATURE_INVALID'
  | 'ZALO_TIMESTAMP_EXPIRED'
  | 'ZALO_TIMESTAMP_FUTURE'
  | 'ZALO_PAYLOAD_INVALID'
  | 'ZALO_APP_MISMATCH'
  | 'ZALO_EVENT_UNSUPPORTED'
  | 'WHATSAPP_NON_LOOPBACK'
  | 'WHATSAPP_SIGNATURE_MISSING'
  | 'WHATSAPP_SIGNATURE_MALFORMED'
  | 'WHATSAPP_SIGNATURE_INVALID'
  | 'WHATSAPP_TIMESTAMP_EXPIRED'
  | 'WHATSAPP_TIMESTAMP_FUTURE'
  | 'WHATSAPP_SENDER_DENIED'
  | 'WHATSAPP_PAYLOAD_INVALID'
  | 'WHATSAPP_PAYLOAD_CONFLICT'
  | 'HOUSE_ISOLATION_VIOLATION'
  | 'UNKNOWN_SENDER'
  | 'RATE_LIMITED'
  | 'EVENT_PAYLOAD_CONFLICT'
  | 'POLL_ALREADY_EXISTS'
  | 'POLL_NOT_FOUND'
  | 'POLL_OPTION_INVALID'
  | 'POLL_TOKEN_MALFORMED'
  | 'POLL_TOKEN_INVALID'
  | 'POLL_TOKEN_EXPIRED'
  | 'POLL_OWNER_MISMATCH'
  | 'POLL_HOUSE_MISMATCH'
  | 'POLL_EXPIRED'

export class CommsRouterError extends Error {
  readonly code: CommsRouterErrorCode

  constructor(code: CommsRouterErrorCode, message: string) {
    super(message)
    this.name = 'CommsRouterError'
    this.code = code
  }
}

export interface NormalizedInboundMessage {
  readonly messageId: string
  readonly channel: CommsChannel
  readonly isolatedHouseId: string
  readonly senderId: string
  readonly kind: InboundMessageKind
  readonly text: string
  readonly quickReplyPayload?: string
  readonly imageCount: number
  readonly occurredAtMs: number
  readonly receivedAtMs: number
  readonly payloadSha256: string
}

export interface TrustedSender {
  readonly senderId: string
  readonly isolatedHouseId: string
  readonly channel: CommsChannel
  readonly role: SenderRole
  readonly active: boolean
  readonly locale?: CommsLocale
}

export interface CaseWakeEvent {
  readonly wakeId: string
  readonly isolationMode: HouseIsolationMode
  readonly isolatedHouseId: string
  readonly channel: CommsChannel
  readonly messageId: string
  readonly senderHash: string
  readonly senderRole: SenderRole
  readonly priority: WakePriority
  readonly kind: InboundMessageKind
  readonly actionRoute: 'poll_callback' | 'case_triage'
  readonly quickReplyToken?: string
  readonly occurredAtMs: number
  readonly routedAtMs: number
  readonly wakeLatencyMs: number
  readonly withinSla: boolean
  readonly payloadSha256: string
}

export type WakeAuditOutcome = 'routed' | 'deduplicated' | 'refused'

export interface WakeAuditLogEntry {
  readonly auditId: string
  readonly atMs: number
  readonly isolationMode: HouseIsolationMode
  readonly isolatedHouseId: string
  readonly channel: CommsChannel
  readonly outcome: WakeAuditOutcome
  readonly refusalCode?: CommsRouterErrorCode
  readonly priority?: WakePriority
  readonly wakeId?: string
  readonly messageIdHash: string
  readonly senderHash: string
  readonly wakeLatencyMs: number
  readonly withinSla: boolean
  readonly redactedSummary: string
}

const HEX_64_RE = /^[0-9a-f]{64}$/i
const textDecoder = new TextDecoder()

export function assertClockMs(value: number, label: string): void {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new CommsRouterError('INVALID_CLOCK', `${label} must be a non-negative safe integer epoch ms.`)
  }
}

export function assertNonEmptyString(
  value: string,
  label: string,
  code: CommsRouterErrorCode = 'INVALID_INPUT',
): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new CommsRouterError(code, `${label} must be a non-empty string.`)
  }
  return value.trim()
}

export function assertHouseId(houseId: string, label = 'isolatedHouseId'): string {
  const clean = assertNonEmptyString(houseId, label, 'INVALID_HOUSE')
  if (!/^[a-zA-Z0-9._:-]{2,64}$/.test(clean)) {
    throw new CommsRouterError(
      'INVALID_HOUSE',
      `${label} must be 2-64 alphanumeric, dot, dash, underscore, or colon characters.`,
    )
  }
  return clean
}

export function assertSecret(secret: string, label = 'secret'): string {
  if (typeof secret !== 'string' || secret.length < 8) {
    throw new CommsRouterError('INVALID_SECRET', `${label} must be a string of at least 8 characters.`)
  }
  return secret
}

export function normalizeRawBody(rawBody: string | Uint8Array): string {
  if (typeof rawBody === 'string') return rawBody
  if (rawBody instanceof Uint8Array) return textDecoder.decode(rawBody)
  throw new CommsRouterError('INVALID_INPUT', 'rawBody must be a string or Uint8Array.')
}

/** One after the other. Bytes are hashed as they are, never decoded and put together again. */
export function sha256Hex(...parts: readonly (string | Uint8Array)[]): string {
  const hash = createHash('sha256')
  for (const part of parts) hash.update(part)
  return hash.digest('hex')
}

export function hmacSha256Hex(secret: string, ...parts: readonly (string | Uint8Array)[]): string {
  const hash = createHmac('sha256', secret)
  for (const part of parts) hash.update(part)
  return hash.digest('hex')
}

export function hexToBytes(hex: string): Uint8Array | null {
  if (!HEX_64_RE.test(hex)) return null
  const normalized = hex.toLowerCase()
  const out = new Uint8Array(32)
  for (let i = 0; i < 32; i += 1) {
    out[i] = Number.parseInt(normalized.slice(i * 2, i * 2 + 2), 16)
  }
  return out
}

export function timingSafeHexEqual(providedHex: string, expectedHex: string): boolean {
  const a = hexToBytes(providedHex)
  const b = hexToBytes(expectedHex)
  if (!a || !b || a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export function hashOpaqueIdentifier(value: string, salt = 'house-audit-v1'): string {
  return sha256Hex(`${salt}\0${value}`).slice(0, 16)
}

export function assertReplaySkew(value: number, label: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new CommsRouterError('INVALID_INPUT', `${label} must be a non-negative safe integer ms.`)
  }
  return value
}
