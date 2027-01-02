// Shared typed interfaces and constant-time cryptographic verification primitives
// for SEA marketplace webhook & order adapters (Shopee, Lazada, TikTok Shop).
// Zero live seller API keys live in this module: secrets are injected per call.

import { createHmac, timingSafeEqual } from 'node:crypto'
import { parseMoneyMinorUnits } from '../market-import/import.ts'

export type SeaMarketplace = 'shopee' | 'lazada' | 'tiktok_shop'

export type CanonicalOrderStatus =
  | 'pending_payment'
  | 'paid'
  | 'ready_to_ship'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'returned'
  | 'unknown'

export interface NormalizedOrderLine {
  readonly sku: string
  readonly itemId: string
  readonly title: string
  readonly quantity: number
  readonly unitPriceMinor: number
  readonly lineTotalMinor: number
}

export interface NormalizedMarketplaceOrder {
  readonly marketplace: SeaMarketplace
  readonly shopId: string
  readonly orderId: string
  readonly status: CanonicalOrderStatus
  readonly rawStatus: string
  readonly currency: string
  readonly totalAmountMinor: number
  readonly createdAt: string
  readonly updatedAt: string
  readonly items: readonly NormalizedOrderLine[]
}

export interface NormalizedWebhookEvent {
  readonly marketplace: SeaMarketplace
  readonly eventType: string
  readonly shopId: string
  readonly orderId?: string
  readonly status?: CanonicalOrderStatus
  readonly rawStatus?: string
  readonly occurredAt: string
  readonly verifiedAt: string
  readonly order?: NormalizedMarketplaceOrder
}

export type WebhookErrorCode =
  | 'MISSING_SECRET'
  | 'MISSING_SIGNATURE'
  | 'MALFORMED_SIGNATURE'
  | 'INVALID_SIGNATURE'
  | 'MISSING_URL'
  | 'MISSING_APP_KEY'
  | 'INVALID_JSON'
  | 'INVALID_PAYLOAD'
  | 'MISSING_TIMESTAMP'
  | 'TIMESTAMP_EXPIRED'
  | 'TIMESTAMP_FUTURE'
  | 'INVALID_MONEY'

export type WebhookVerificationResult =
  | { readonly ok: true; readonly event: NormalizedWebhookEvent }
  | { readonly ok: false; readonly code: WebhookErrorCode; readonly message: string }

export type OrderNormalizationResult =
  | { readonly ok: true; readonly order: NormalizedMarketplaceOrder }
  | { readonly ok: false; readonly code: 'INVALID_PAYLOAD' | 'INVALID_MONEY'; readonly message: string }

export interface WebhookVerificationRequest {
  readonly rawBody: string
  readonly headers: Readonly<Record<string, string | undefined>>
  /** Full callback URL (required by Shopee's `${url}|${rawBody}` HMAC base string). */
  readonly url?: string
  /** Partner app key (used by Lazada / TikTok Shop `${appKey}${rawBody}` HMAC base string). */
  readonly appKey?: string
  /** Caller-supplied webhook signing secret (never hardcoded). */
  readonly webhookSecret: string
  /** Clock override in milliseconds since epoch (defaults to `Date.now()`). */
  readonly nowMs?: number
  /** Maximum accepted webhook age in seconds (default 300s / 5 minutes). */
  readonly maxReplayWindowSec?: number
  /** Maximum accepted future clock skew in seconds (default 30s). */
  readonly maxFutureSkewSec?: number
  /** Optional fallback currency if an embedded order omits currency. */
  readonly defaultCurrency?: string
}

export interface SeaMarketplaceAdapter {
  readonly marketplace: SeaMarketplace
  verifyAndNormalizeWebhook(request: WebhookVerificationRequest): WebhookVerificationResult
  normalizeOrderPayload(payload: unknown, defaultCurrency?: string): OrderNormalizationResult
}

export const DEFAULT_REPLAY_WINDOW_SEC = 300
export const DEFAULT_MAX_FUTURE_SKEW_SEC = 30

/** Case-insensitive lookup in a plain headers object. */
export function readHeader(
  headers: Readonly<Record<string, string | undefined>>,
  name: string,
): string | undefined {
  const target = name.toLowerCase()
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target && typeof value === 'string') {
      const trimmed = value.trim()
      if (trimmed.length > 0) return trimmed
    }
  }
  return undefined
}

/** Compute lowercase hex HMAC-SHA256 digest. */
export function computeHmacSha256Hex(secret: string, baseString: string): string {
  return createHmac('sha256', secret).update(baseString, 'utf8').digest('hex')
}

/**
 * Constant-time hex signature comparison backed by `crypto.timingSafeEqual`.
 * Fails closed on empty, non-hex, odd-length, or mismatched-length inputs.
 */
export function verifyHmacSha256Hex(
  secret: string,
  baseString: string,
  providedSignature: string,
): { readonly ok: true } | { readonly ok: false; readonly code: 'MALFORMED_SIGNATURE' | 'INVALID_SIGNATURE' } {
  const normalized = providedSignature.trim().replace(/^sha256=/i, '')
  if (!/^[0-9a-fA-F]{64}$/.test(normalized)) {
    return { ok: false, code: 'MALFORMED_SIGNATURE' }
  }
  const expectedHex = computeHmacSha256Hex(secret, baseString)
  const expectedBuf = Buffer.from(expectedHex, 'hex')
  const providedBuf = Buffer.from(normalized, 'hex')
  if (expectedBuf.length !== providedBuf.length) {
    return { ok: false, code: 'INVALID_SIGNATURE' }
  }
  return timingSafeEqual(expectedBuf, providedBuf)
    ? { ok: true }
    : { ok: false, code: 'INVALID_SIGNATURE' }
}

/** Validate a Unix epoch timestamp (seconds) against the replay window and future-skew limit. */
export function validateReplayTimestamp(
  timestampSec: number | undefined,
  options: {
    readonly nowMs?: number
    readonly maxReplayWindowSec?: number
    readonly maxFutureSkewSec?: number
  } = {},
):
  | { readonly ok: true; readonly occurredAt: string; readonly verifiedAt: string }
  | { readonly ok: false; readonly code: 'MISSING_TIMESTAMP' | 'TIMESTAMP_EXPIRED' | 'TIMESTAMP_FUTURE'; readonly message: string } {
  if (typeof timestampSec !== 'number' || !Number.isFinite(timestampSec) || timestampSec <= 0) {
    return { ok: false, code: 'MISSING_TIMESTAMP', message: 'Webhook timestamp is missing or invalid' }
  }
  const nowMs = options.nowMs ?? Date.now()
  if (!Number.isFinite(nowMs) || nowMs <= 0) {
    return { ok: false, code: 'MISSING_TIMESTAMP', message: 'Invalid verification clock' }
  }
  const maxReplayWindowSec = options.maxReplayWindowSec ?? DEFAULT_REPLAY_WINDOW_SEC
  const maxFutureSkewSec = options.maxFutureSkewSec ?? DEFAULT_MAX_FUTURE_SKEW_SEC
  const nowSec = Math.floor(nowMs / 1000)
  const ageSec = nowSec - timestampSec

  if (ageSec > maxReplayWindowSec) {
    return {
      ok: false,
      code: 'TIMESTAMP_EXPIRED',
      message: `Webhook timestamp is ${ageSec}s old (max allowed ${maxReplayWindowSec}s)`,
    }
  }
  if (-ageSec > maxFutureSkewSec) {
    return {
      ok: false,
      code: 'TIMESTAMP_FUTURE',
      message: `Webhook timestamp is ${-ageSec}s in the future (max allowed ${maxFutureSkewSec}s)`,
    }
  }

  return {
    ok: true,
    occurredAt: new Date(timestampSec * 1000).toISOString(),
    verifiedAt: new Date(nowMs).toISOString(),
  }
}

/** Convert a webhook money value (string or finite number) into exact integer minor units. */
export function normalizeWebhookMoney(
  value: unknown,
  currency: string,
): { readonly ok: true; readonly minorUnits: number } | { readonly ok: false; readonly message: string } {
  if (typeof value === 'string') {
    const parsed = parseMoneyMinorUnits(value, currency)
    return parsed.ok
      ? { ok: true, minorUnits: parsed.minorUnits }
      : { ok: false, message: parsed.message }
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      return { ok: false, message: 'Non-finite numeric money value' }
    }
    const parsed = parseMoneyMinorUnits(String(value), currency)
    return parsed.ok
      ? { ok: true, minorUnits: parsed.minorUnits }
      : { ok: false, message: parsed.message }
  }
  return { ok: false, message: `Unsupported money value type: ${typeof value}` }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function toUnixSeconds(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    // Auto-normalize millisecond timestamps (>= 1e12) down to seconds
    return value >= 1_000_000_000_000 ? Math.floor(value / 1000) : Math.floor(value)
  }
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const num = Number(value.trim())
    if (Number.isFinite(num) && num > 0) {
      return num >= 1_000_000_000_000 ? Math.floor(num / 1000) : Math.floor(num)
    }
  }
  return undefined
}
