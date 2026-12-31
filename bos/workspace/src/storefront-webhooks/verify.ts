// Pure constant-time HMAC-SHA256 webhook signature signing and verification
// with fail-closed replay-window timestamp guards.

import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import {
  DEFAULT_MAX_FUTURE_SKEW_MS,
  DEFAULT_MAX_PAST_SKEW_MS,
  StorefrontWebhookError,
  type SignWebhookInput,
  type VerifyWebhookInput,
  type WebhookVerificationResult,
} from './model.ts'

const HEX_64_PATTERN = /^[0-9a-f]{64}$/i
const textDecoder = new TextDecoder()

function assertClockMs(value: number, label: string): void {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new StorefrontWebhookError('INVALID_CLOCK', `${label} must be a non-negative safe integer epoch ms.`)
  }
}

function assertSecret(secret: string): string {
  if (typeof secret !== 'string' || secret.length === 0) {
    throw new StorefrontWebhookError('INVALID_SECRET', 'Webhook signing secret must be a non-empty string.')
  }
  return secret
}

function normalizeRawBody(rawBody: string | Uint8Array): string {
  if (typeof rawBody === 'string') return rawBody
  if (rawBody instanceof Uint8Array) return textDecoder.decode(rawBody)
  throw new StorefrontWebhookError('INVALID_INPUT', 'rawBody must be a string or Uint8Array.')
}

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2)
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  }
  return bytes
}

function extractSignatureHex(signature: string): string | null {
  if (typeof signature !== 'string') return null
  const trimmed = signature.trim()
  const rawHex = trimmed.startsWith('sha256=')
    ? trimmed.slice('sha256='.length)
    : trimmed.startsWith('v1=')
      ? trimmed.slice('v1='.length)
      : trimmed
  if (!HEX_64_PATTERN.test(rawHex)) {
    return null
  }
  return rawHex.toLowerCase()
}

/** Computes a deterministic SHA-256 hex digest of a raw webhook payload. */
export function hashRawWebhookBody(rawBody: string | Uint8Array): string {
  const text = normalizeRawBody(rawBody)
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

/**
 * Computes a deterministic HMAC-SHA256 webhook signature (`sha256=<64-hex>`)
 * over the canonical timestamp-bound message `${timestampMs}.${rawBody}`.
 */
export function signWebhookPayload(input: SignWebhookInput): string {
  const secret = assertSecret(input.secret)
  assertClockMs(input.timestampMs, 'timestampMs')
  const body = normalizeRawBody(input.rawBody)
  const hex = createHmac('sha256', secret)
    .update(`${input.timestampMs}.${body}`, 'utf8')
    .digest('hex')
  return `sha256=${hex}`
}

/**
 * Constant-time HMAC-SHA256 webhook verifier with fail-closed replay-window timestamp guards.
 * Rejects expired timestamps, future-skewed timestamps, malformed headers, and tampered bodies/signatures.
 */
export function verifyWebhookSignature(input: VerifyWebhookInput): WebhookVerificationResult {
  const secret = assertSecret(input.secret)
  assertClockMs(input.timestampMs, 'timestampMs')
  assertClockMs(input.nowMs, 'nowMs')
  const body = normalizeRawBody(input.rawBody)

  const maxPastSkewMs = input.maxPastSkewMs ?? DEFAULT_MAX_PAST_SKEW_MS
  const maxFutureSkewMs = input.maxFutureSkewMs ?? DEFAULT_MAX_FUTURE_SKEW_MS
  if (
    typeof maxPastSkewMs !== 'number' ||
    !Number.isSafeInteger(maxPastSkewMs) ||
    maxPastSkewMs < 0
  ) {
    throw new StorefrontWebhookError('INVALID_INPUT', 'maxPastSkewMs must be a non-negative safe integer.')
  }
  if (
    typeof maxFutureSkewMs !== 'number' ||
    !Number.isSafeInteger(maxFutureSkewMs) ||
    maxFutureSkewMs < 0
  ) {
    throw new StorefrontWebhookError('INVALID_INPUT', 'maxFutureSkewMs must be a non-negative safe integer.')
  }

  const ageMs = input.nowMs - input.timestampMs
  if (ageMs > maxPastSkewMs) {
    return {
      ok: false,
      code: 'WEBHOOK_TIMESTAMP_EXPIRED',
      reason: `Webhook timestamp is too old (age ${ageMs}ms exceeds maxPastSkewMs ${maxPastSkewMs}ms).`,
    }
  }
  if (-ageMs > maxFutureSkewMs) {
    return {
      ok: false,
      code: 'WEBHOOK_TIMESTAMP_FUTURE',
      reason: `Webhook timestamp is too far in the future (${-ageMs}ms exceeds maxFutureSkewMs ${maxFutureSkewMs}ms).`,
    }
  }

  const providedHex = extractSignatureHex(input.signature)
  if (!providedHex) {
    return {
      ok: false,
      code: 'WEBHOOK_SIGNATURE_MALFORMED',
      reason: 'Webhook signature must be a 64-character hex SHA-256 digest (optionally prefixed with sha256= or v1=).',
    }
  }

  const expectedDigest = new Uint8Array(
    createHmac('sha256', secret).update(`${input.timestampMs}.${body}`, 'utf8').digest(),
  )
  const providedDigest = hexToBytes(providedHex)

  if (providedDigest.length !== expectedDigest.length || !timingSafeEqual(providedDigest, expectedDigest)) {
    return {
      ok: false,
      code: 'WEBHOOK_SIGNATURE_INVALID',
      reason: 'Webhook HMAC-SHA256 signature verification failed.',
    }
  }

  return {
    ok: true,
    payloadSha256: hashRawWebhookBody(body),
    ageMs,
  }
}

/** Verifies a webhook signature and throws `StorefrontWebhookError` on any timestamp or MAC failure. */
export function assertValidWebhookSignature(
  input: VerifyWebhookInput,
): { readonly payloadSha256: string; readonly ageMs: number } {
  const res = verifyWebhookSignature(input)
  if (!res.ok) {
    throw new StorefrontWebhookError(res.code, res.reason)
  }
  return { payloadSha256: res.payloadSha256, ageMs: res.ageMs }
}
