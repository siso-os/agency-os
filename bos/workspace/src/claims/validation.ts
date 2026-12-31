// Pure validation guards for external-sale claim payloads, money, and proof attachments.
import {
  ClaimError,
  type ClaimActor,
  type ClaimActorRole,
  type ClaimPolicy,
  type ProofAttachment,
} from './model.ts'

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/
const SHA256_RE = /^[0-9a-f]{64}$/
const STORAGE_REF_RE = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,255}$/
const FILENAME_RE = /^[A-Za-z0-9][A-Za-z0-9 ._-]{0,179}$/
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/
const VALID_ROLES = new Set<ClaimActorRole>(['staff', 'manager', 'finance', 'owner'])
const ISO_CURRENCIES = new Set<string>(Intl.supportedValuesOf('currency'))
const MAX_SIGNED_INT64 = (1n << 63n) - 1n

export function assertClockMs(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new ClaimError('INVALID_CLOCK', `${field} must be a non-negative safe integer timestamp in ms`)
  }
  return value
}

export function assertIdentifier(value: unknown, field: string): string {
  if (typeof value !== 'string' || !ID_RE.test(value)) {
    throw new ClaimError('INVALID_INPUT', `${field} must be a valid identifier`)
  }
  return value
}

export function assertCleanText(value: unknown, field: string, maxLength = 500): string {
  if (
    typeof value !== 'string' ||
    value.trim().length === 0 ||
    value.length > maxLength ||
    CONTROL_CHAR_RE.test(value)
  ) {
    throw new ClaimError('INVALID_INPUT', `${field} must be a clean non-empty string (<= ${maxLength} chars)`)
  }
  return value.trim()
}

export function assertActor(actor: ClaimActor): ClaimActor {
  const id = assertIdentifier(actor?.id, 'actor.id')
  if (!VALID_ROLES.has(actor?.role)) {
    throw new ClaimError('INVALID_INPUT', `unsupported actor role "${String(actor?.role)}"`)
  }
  return Object.freeze({ id, role: actor.role })
}

export function assertPositiveMinor(value: unknown, field = 'amountMinor'): bigint {
  if (typeof value !== 'bigint' || value <= 0n || value > MAX_SIGNED_INT64) {
    throw new ClaimError(
      'INVALID_MONEY',
      `${field} must be a positive integer bigint within signed 64-bit bounds`,
    )
  }
  return value
}

export function assertCurrency(code: unknown, field = 'currency'): string {
  if (typeof code !== 'string' || !ISO_CURRENCIES.has(code)) {
    throw new ClaimError('INVALID_CURRENCY', `${field} must be a valid ISO 4217 currency code`)
  }
  return code
}

export function validateProofAttachments(
  proofs: readonly ProofAttachment[],
  policy: ClaimPolicy,
): readonly ProofAttachment[] {
  if (!Array.isArray(proofs) || proofs.length === 0) {
    throw new ClaimError('PROOF_REQUIRED', 'at least one picture proof attachment is required')
  }
  if (proofs.length > policy.maxProofCount) {
    throw new ClaimError(
      'INVALID_PROOF_METADATA',
      `proof count (${proofs.length}) exceeds maximum allowed (${policy.maxProofCount})`,
    )
  }

  const allowedMimes = new Set(policy.allowedProofMimeTypes.map((m) => m.toLowerCase()))
  const seenIds = new Set<string>()
  const normalized: ProofAttachment[] = []

  for (const proof of proofs) {
    if (!proof || typeof proof !== 'object') {
      throw new ClaimError('INVALID_PROOF_METADATA', 'proof attachment must be an object')
    }
    const id = assertIdentifier(proof.id, 'proof.id')
    if (seenIds.has(id)) {
      throw new ClaimError('INVALID_PROOF_METADATA', `duplicate proof id "${id}"`)
    }
    seenIds.add(id)

    if (typeof proof.filename !== 'string' || !FILENAME_RE.test(proof.filename) || proof.filename.includes('..')) {
      throw new ClaimError('INVALID_PROOF_METADATA', `proof "${id}" has an invalid filename`)
    }

    const mimeType = typeof proof.mimeType === 'string' ? proof.mimeType.trim().toLowerCase() : ''
    if (!allowedMimes.has(mimeType)) {
      throw new ClaimError(
        'INVALID_PROOF_MIME',
        `proof "${id}" mimeType "${mimeType || '(empty)'}" is not in the picture allowlist`,
      )
    }

    if (typeof proof.byteLength !== 'number' || !Number.isSafeInteger(proof.byteLength) || proof.byteLength <= 0) {
      throw new ClaimError('INVALID_PROOF_METADATA', `proof "${id}" byteLength must be a positive safe integer`)
    }
    if (proof.byteLength > policy.maxProofBytes) {
      throw new ClaimError(
        'PROOF_TOO_LARGE',
        `proof "${id}" byteLength (${proof.byteLength}) exceeds limit (${policy.maxProofBytes})`,
      )
    }

    if (typeof proof.sha256 !== 'string' || !SHA256_RE.test(proof.sha256)) {
      throw new ClaimError('INVALID_PROOF_METADATA', `proof "${id}" sha256 must be 64 lowercase hex characters`)
    }

    if (
      typeof proof.storageRef !== 'string' ||
      !STORAGE_REF_RE.test(proof.storageRef) ||
      proof.storageRef.includes('..') ||
      proof.storageRef.includes('//')
    ) {
      throw new ClaimError('INVALID_PROOF_METADATA', `proof "${id}" storageRef is invalid or unsafe`)
    }

    normalized.push(
      Object.freeze({
        id,
        filename: proof.filename,
        mimeType,
        byteLength: proof.byteLength,
        sha256: proof.sha256,
        storageRef: proof.storageRef,
      }),
    )
  }

  return Object.freeze(normalized)
}
