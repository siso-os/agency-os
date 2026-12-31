// Pure zero-dependency stateless HMAC-SHA256 virtual-key minting & constant-time
// verification with instant revocation (revokedKeyIds / minKeyVersion), model-scope
// checks, and per-request microUsd budget ceilings.

import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import {
  AiBillingError,
  VIRTUAL_KEY_PREFIX,
  type FundingMode,
  type MintVirtualKeyInput,
  type MintedVirtualKey,
  type VerifyVirtualKeyInput,
  type VirtualKeyClaims,
  type VirtualKeyVerificationResult,
} from './model.ts'

const B64URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const B64URL_PATTERN = /^[A-Za-z0-9_-]+$/
const B64URL_LOOKUP = new Int16Array(128).fill(-1)
for (let i = 0; i < B64URL_ALPHABET.length; i += 1) {
  B64URL_LOOKUP[B64URL_ALPHABET.charCodeAt(i)] = i
}

const VALID_MODES = new Set<FundingMode>(['byok', 'prepaid_wallet', 'managed_cap'])
const SAFE_ID_PATTERN = /^[A-Za-z0-9._:@/-]{1,128}$/
const DECIMAL_BIGINT_PATTERN = /^[1-9][0-9]*$/
const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder('utf-8', { fatal: true })

function encodeBase64Url(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i]!
    const has1 = i + 1 < bytes.length
    const has2 = i + 2 < bytes.length
    const b1 = has1 ? bytes[i + 1]! : 0
    const b2 = has2 ? bytes[i + 2]! : 0
    out += B64URL_ALPHABET[b0 >> 2]
    out += B64URL_ALPHABET[((b0 & 0x03) << 4) | (b1 >> 4)]
    if (has1) out += B64URL_ALPHABET[((b1 & 0x0f) << 2) | (b2 >> 6)]
    if (has2) out += B64URL_ALPHABET[b2 & 0x3f]
  }
  return out
}

function decodeBase64Url(input: string): Uint8Array | null {
  if (input.length === 0 || input.length % 4 === 1 || !B64URL_PATTERN.test(input)) {
    return null
  }
  const outLen = Math.floor((input.length * 3) / 4)
  const out = new Uint8Array(outLen)
  let outIdx = 0
  for (let i = 0; i < input.length; i += 4) {
    const c0 = B64URL_LOOKUP[input.charCodeAt(i)] ?? -1
    const c1 = B64URL_LOOKUP[input.charCodeAt(i + 1)] ?? -1
    const has2 = i + 2 < input.length
    const has3 = i + 3 < input.length
    const c2 = has2 ? (B64URL_LOOKUP[input.charCodeAt(i + 2)] ?? -1) : 0
    const c3 = has3 ? (B64URL_LOOKUP[input.charCodeAt(i + 3)] ?? -1) : 0
    if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) return null
    out[outIdx++] = (c0 << 2) | (c1 >> 4)
    if (has2 && outIdx < outLen) out[outIdx++] = ((c1 & 0x0f) << 4) | (c2 >> 2)
    if (has3 && outIdx < outLen) out[outIdx++] = ((c2 & 0x03) << 6) | c3
  }
  // Reject non-canonical trailing bits so two encodings cannot alias one payload/MAC.
  if (encodeBase64Url(out) !== input) return null
  return out
}

function assertSecret(secret: string): string {
  if (typeof secret !== 'string' || secret.length < 16) {
    throw new AiBillingError('INVALID_SECRET', 'Virtual-key signing secret must be at least 16 characters.')
  }
  return secret
}

function assertClockMs(value: number, label: string): void {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new AiBillingError('INVALID_CLOCK', `${label} must be a non-negative safe integer epoch ms.`)
  }
}

function normalizeAllowedModels(models: readonly string[]): readonly string[] {
  if (!Array.isArray(models) || models.length === 0) {
    throw new AiBillingError('INVALID_INPUT', 'allowedModels must be a non-empty array of model identifiers.')
  }
  const unique = new Set<string>()
  for (const raw of models) {
    if (typeof raw !== 'string' || !SAFE_ID_PATTERN.test(raw.trim())) {
      throw new AiBillingError('INVALID_INPUT', 'Each allowed model must be a safe non-empty identifier.')
    }
    unique.add(raw.trim())
  }
  return [...unique].sort()
}

function deriveDeterministicKeyId(input: {
  readonly clientId: string
  readonly mode: FundingMode
  readonly keyVersion: number
  readonly issuedAt: number
  readonly expiresAt: number
  readonly allowedModels: readonly string[]
  readonly maxRequestMicroUsd: bigint
}): string {
  const seed = [
    input.clientId,
    input.mode,
    String(input.keyVersion),
    String(input.issuedAt),
    String(input.expiresAt),
    input.allowedModels.join(','),
    input.maxRequestMicroUsd.toString(),
  ].join('|')
  return `vkid_${createHash('sha256').update(seed, 'utf8').digest('hex').slice(0, 16)}`
}

interface WirePayloadV1 {
  readonly v: 1
  readonly keyId: string
  readonly clientId: string
  readonly mode: FundingMode
  readonly keyVersion: number
  readonly issuedAt: number
  readonly expiresAt: number
  readonly allowedModels: readonly string[]
  readonly maxRequestMicroUsd: string
}

const EXPECTED_WIRE_KEYS = new Set([
  'v',
  'keyId',
  'clientId',
  'mode',
  'keyVersion',
  'issuedAt',
  'expiresAt',
  'allowedModels',
  'maxRequestMicroUsd',
])

function parseWireClaims(jsonBytes: Uint8Array): VirtualKeyClaims | null {
  let raw: unknown
  try {
    raw = JSON.parse(textDecoder.decode(jsonBytes))
  } catch {
    return null
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const record = raw as Record<string, unknown>
  const keys = Object.keys(record)
  if (keys.length !== EXPECTED_WIRE_KEYS.size || keys.some((k) => !EXPECTED_WIRE_KEYS.has(k))) {
    return null
  }
  if (record.v !== 1) return null
  if (typeof record.keyId !== 'string' || !SAFE_ID_PATTERN.test(record.keyId)) return null
  if (typeof record.clientId !== 'string' || !SAFE_ID_PATTERN.test(record.clientId)) return null
  if (typeof record.mode !== 'string' || !VALID_MODES.has(record.mode as FundingMode)) return null
  if (typeof record.keyVersion !== 'number' || !Number.isSafeInteger(record.keyVersion) || record.keyVersion < 1) {
    return null
  }
  if (typeof record.issuedAt !== 'number' || !Number.isSafeInteger(record.issuedAt) || record.issuedAt < 0) {
    return null
  }
  if (
    typeof record.expiresAt !== 'number' ||
    !Number.isSafeInteger(record.expiresAt) ||
    record.expiresAt <= record.issuedAt
  ) {
    return null
  }
  if (!Array.isArray(record.allowedModels) || record.allowedModels.length === 0) return null
  const allowedModels: string[] = []
  for (const model of record.allowedModels) {
    if (typeof model !== 'string' || !SAFE_ID_PATTERN.test(model)) return null
    allowedModels.push(model)
  }
  if (typeof record.maxRequestMicroUsd !== 'string' || !DECIMAL_BIGINT_PATTERN.test(record.maxRequestMicroUsd)) {
    return null
  }

  return {
    keyId: record.keyId,
    clientId: record.clientId,
    mode: record.mode as FundingMode,
    keyVersion: record.keyVersion,
    issuedAt: record.issuedAt,
    expiresAt: record.expiresAt,
    allowedModels,
    maxRequestMicroUsd: BigInt(record.maxRequestMicroUsd),
  }
}

function hmacSignSigningInput(secret: string, signingInput: string): Uint8Array {
  return new Uint8Array(createHmac('sha256', secret).update(signingInput, 'utf8').digest())
}

/**
 * Mints a stateless HMAC-SHA256 virtual-key token (`vk1.<payload>.<mac>`) encoding
 * client identity, funding mode, keyVersion, validity window, allowedModels, and per-request microUsd cap.
 */
export function mintVirtualKey(input: MintVirtualKeyInput): MintedVirtualKey {
  const secret = assertSecret(input.secret)
  if (typeof input.clientId !== 'string' || !SAFE_ID_PATTERN.test(input.clientId.trim())) {
    throw new AiBillingError('INVALID_INPUT', 'clientId must be a safe non-empty identifier.')
  }
  const clientId = input.clientId.trim()
  if (!VALID_MODES.has(input.mode)) {
    throw new AiBillingError('INVALID_INPUT', 'mode must be byok, prepaid_wallet, or managed_cap.')
  }
  if (!Number.isSafeInteger(input.keyVersion) || input.keyVersion < 1) {
    throw new AiBillingError('INVALID_INPUT', 'keyVersion must be a positive safe integer.')
  }
  assertClockMs(input.issuedAt, 'issuedAt')
  assertClockMs(input.expiresAt, 'expiresAt')
  if (input.expiresAt <= input.issuedAt) {
    throw new AiBillingError('INVALID_CLOCK', 'expiresAt must be strictly greater than issuedAt.')
  }
  if (typeof input.maxRequestMicroUsd !== 'bigint' || input.maxRequestMicroUsd <= 0n) {
    throw new AiBillingError('INVALID_AMOUNT', 'maxRequestMicroUsd must be a positive bigint.')
  }

  const allowedModels = normalizeAllowedModels(input.allowedModels)
  const keyId =
    input.keyId !== undefined
      ? (() => {
          if (typeof input.keyId !== 'string' || !SAFE_ID_PATTERN.test(input.keyId.trim())) {
            throw new AiBillingError('INVALID_INPUT', 'keyId must be a safe non-empty identifier.')
          }
          return input.keyId.trim()
        })()
      : deriveDeterministicKeyId({
          clientId,
          mode: input.mode,
          keyVersion: input.keyVersion,
          issuedAt: input.issuedAt,
          expiresAt: input.expiresAt,
          allowedModels,
          maxRequestMicroUsd: input.maxRequestMicroUsd,
        })

  const wire: WirePayloadV1 = {
    v: 1,
    keyId,
    clientId,
    mode: input.mode,
    keyVersion: input.keyVersion,
    issuedAt: input.issuedAt,
    expiresAt: input.expiresAt,
    allowedModels,
    maxRequestMicroUsd: input.maxRequestMicroUsd.toString(),
  }

  const payloadB64 = encodeBase64Url(textEncoder.encode(JSON.stringify(wire)))
  const signingInput = `${VIRTUAL_KEY_PREFIX}.${payloadB64}`
  const macB64 = encodeBase64Url(hmacSignSigningInput(secret, signingInput))
  const token = `${signingInput}.${macB64}`

  return {
    token,
    claims: {
      keyId,
      clientId,
      mode: input.mode,
      keyVersion: input.keyVersion,
      issuedAt: input.issuedAt,
      expiresAt: input.expiresAt,
      allowedModels,
      maxRequestMicroUsd: input.maxRequestMicroUsd,
    },
  }
}

/**
 * Constant-time fail-closed virtual-key verifier.
 * Verifies HMAC-SHA256 signature BEFORE parsing JSON claims, then enforces expiry,
 * instant revocation (`revokedKeyIds` and `minKeyVersion`), client scope, model scope,
 * and per-request `maxRequestMicroUsd` ceiling.
 */
export function verifyVirtualKey(input: VerifyVirtualKeyInput): VirtualKeyVerificationResult {
  const secret = assertSecret(input.secret)
  assertClockMs(input.nowMs, 'nowMs')
  const maxFutureSkewMs = input.maxFutureSkewMs ?? 0
  if (!Number.isSafeInteger(maxFutureSkewMs) || maxFutureSkewMs < 0) {
    throw new AiBillingError('INVALID_CLOCK', 'maxFutureSkewMs must be a non-negative safe integer.')
  }
  if (
    input.estimatedCostMicroUsd !== undefined &&
    (typeof input.estimatedCostMicroUsd !== 'bigint' || input.estimatedCostMicroUsd < 0n)
  ) {
    throw new AiBillingError('INVALID_AMOUNT', 'estimatedCostMicroUsd must be a non-negative bigint.')
  }

  if (typeof input.token !== 'string' || input.token.length === 0) {
    return { ok: false, httpStatus: 401, code: 'VKEY_MALFORMED', reason: 'Virtual-key token is missing.' }
  }

  const parts = input.token.split('.')
  if (parts.length !== 3 || parts[0] !== VIRTUAL_KEY_PREFIX) {
    return { ok: false, httpStatus: 401, code: 'VKEY_MALFORMED', reason: 'Virtual-key token format is invalid.' }
  }

  const payloadB64 = parts[1]!
  const macB64 = parts[2]!
  const providedMac = decodeBase64Url(macB64)
  if (!providedMac || providedMac.length !== 32) {
    return { ok: false, httpStatus: 401, code: 'VKEY_MALFORMED', reason: 'Virtual-key signature encoding is invalid.' }
  }

  const expectedMac = hmacSignSigningInput(secret, `${VIRTUAL_KEY_PREFIX}.${payloadB64}`)
  if (!timingSafeEqual(providedMac, expectedMac)) {
    return {
      ok: false,
      httpStatus: 401,
      code: 'VKEY_SIGNATURE_INVALID',
      reason: 'Virtual-key HMAC-SHA256 verification failed.',
    }
  }

  const payloadBytes = decodeBase64Url(payloadB64)
  if (!payloadBytes) {
    return { ok: false, httpStatus: 401, code: 'VKEY_MALFORMED', reason: 'Virtual-key payload encoding is invalid.' }
  }

  const claims = parseWireClaims(payloadBytes)
  if (!claims) {
    return { ok: false, httpStatus: 401, code: 'VKEY_MALFORMED', reason: 'Virtual-key claims failed schema validation.' }
  }

  if (input.nowMs >= claims.expiresAt) {
    return { ok: false, httpStatus: 401, code: 'VKEY_EXPIRED', reason: 'Virtual-key token has expired.' }
  }
  if (input.nowMs + maxFutureSkewMs < claims.issuedAt) {
    return {
      ok: false,
      httpStatus: 401,
      code: 'VKEY_NOT_YET_VALID',
      reason: 'Virtual-key token is not valid yet at current timestamp.',
    }
  }

  if (input.expectedClientId !== undefined && claims.clientId !== input.expectedClientId) {
    return {
      ok: false,
      httpStatus: 403,
      code: 'VKEY_CLIENT_MISMATCH',
      reason: 'Virtual-key clientId does not match expected client.',
    }
  }

  const isRevokedId =
    input.revokedKeyIds instanceof Set
      ? input.revokedKeyIds.has(claims.keyId)
      : Array.isArray(input.revokedKeyIds)
        ? input.revokedKeyIds.includes(claims.keyId)
        : false
  if (isRevokedId) {
    return { ok: false, httpStatus: 401, code: 'VKEY_REVOKED', reason: 'Virtual-key keyId has been revoked.' }
  }

  const clientMinVersion = input.minKeyVersionByClient?.[claims.clientId] ?? 0
  const globalMinVersion = input.minKeyVersion ?? 0
  const requiredMinVersion = Math.max(clientMinVersion, globalMinVersion)
  if (claims.keyVersion < requiredMinVersion) {
    return {
      ok: false,
      httpStatus: 401,
      code: 'VKEY_VERSION_REVOKED',
      reason: `Virtual-key keyVersion ${claims.keyVersion} is below minimum active version ${requiredMinVersion}.`,
    }
  }

  if (input.requestedModel !== undefined && !claims.allowedModels.includes(input.requestedModel)) {
    return {
      ok: false,
      httpStatus: 403,
      code: 'VKEY_MODEL_NOT_ALLOWED',
      reason: `Requested model ${input.requestedModel} is outside virtual-key allowedModels.`,
    }
  }

  if (input.estimatedCostMicroUsd !== undefined && input.estimatedCostMicroUsd > claims.maxRequestMicroUsd) {
    return {
      ok: false,
      httpStatus: 402,
      code: 'VKEY_BUDGET_EXCEEDED',
      reason: 'Estimated request cost exceeds virtual-key maxRequestMicroUsd ceiling.',
    }
  }

  return {
    ok: true,
    httpStatus: 200,
    claims,
  }
}

/** Verifies a virtual key and throws `AiBillingError` with the matching HTTP status on any failure. */
export function assertValidVirtualKey(input: VerifyVirtualKeyInput): VirtualKeyClaims {
  const result = verifyVirtualKey(input)
  if (!result.ok) {
    throw new AiBillingError(result.code, result.reason, result.httpStatus)
  }
  return result.claims
}
