// Pure path normalization and metadata validation guards for client-drive.
import {
  ClientDriveError,
  type ClientDrivePolicy,
} from './model.ts'

const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/
const SHA256_RE = /^[0-9a-f]{64}$/
const STORAGE_REF_RE = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,255}$/
const SEGMENT_RE = /^[A-Za-z0-9._() -]{1,180}$/
const TAG_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/
const WINDOWS_DRIVE_RE = /^[A-Za-z]:/
const ENCODED_TRAVERSAL_RE = /%2e%2e|%2f|%5c|%00/i

export function assertClockMs(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new ClientDriveError('INVALID_CLOCK', `${field} must be a non-negative safe integer timestamp in ms`)
  }
  return value
}

export function assertIdentifier(value: unknown, field: string): string {
  if (typeof value !== 'string' || !ID_RE.test(value)) {
    throw new ClientDriveError('INVALID_INPUT', `${field} must be a valid identifier`)
  }
  return value
}

export function assertOptionalText(value: unknown, field: string, maxLength = 300): string | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > maxLength || CONTROL_CHAR_RE.test(value)) {
    throw new ClientDriveError('INVALID_INPUT', `${field} must be a clean non-empty string (<= ${maxLength} chars)`)
  }
  return value.trim()
}

export function assertSha256(value: unknown, field = 'sha256'): string {
  if (typeof value !== 'string' || !SHA256_RE.test(value)) {
    throw new ClientDriveError('INVALID_CHECKSUM', `${field} must be 64 lowercase hexadecimal characters`)
  }
  return value
}

export function assertStorageRef(value: unknown, field = 'storageRef'): string {
  if (
    typeof value !== 'string' ||
    !STORAGE_REF_RE.test(value) ||
    value.includes('..') ||
    value.includes('//') ||
    value.includes('\\') ||
    CONTROL_CHAR_RE.test(value)
  ) {
    throw new ClientDriveError('INVALID_STORAGE_REF', `${field} is invalid or unsafe`)
  }
  return value
}

export function assertByteLength(value: unknown, policy: ClientDrivePolicy): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) {
    throw new ClientDriveError('INVALID_FILE_SIZE', 'byteLength must be a positive safe integer')
  }
  if (value > policy.maxFileBytes) {
    throw new ClientDriveError(
      'FILE_TOO_LARGE',
      `byteLength (${value}) exceeds maximum allowed (${policy.maxFileBytes})`,
    )
  }
  return value
}

export function assertAllowedMime(value: unknown, policy: ClientDrivePolicy): string {
  const mime = typeof value === 'string' ? value.trim().toLowerCase() : ''
  const allowed = new Set(policy.allowedMimeTypes.map((m) => m.toLowerCase()))
  if (!mime || !allowed.has(mime)) {
    throw new ClientDriveError(
      'INVALID_MIME',
      `mimeType "${mime || '(empty)'}" is not in the drive allowlist`,
    )
  }
  return mime
}

/**
 * Validate and normalize a client-drive relative file path.
 * Refuses null bytes, control characters, backslashes, absolute paths, Windows drive letters,
 * home prefixes, encoded traversal sequences, `.` / `..` segments, and trailing slashes.
 */
export function normalizeDrivePath(rawPath: unknown, maxLength = 512): string {
  if (typeof rawPath !== 'string') {
    throw new ClientDriveError('UNSAFE_PATH', 'path must be a string')
  }
  if (rawPath.includes('\0') || CONTROL_CHAR_RE.test(rawPath)) {
    throw new ClientDriveError('UNSAFE_PATH', 'path must not contain null bytes or control characters')
  }
  const trimmed = rawPath.trim()
  if (trimmed.length === 0) {
    throw new ClientDriveError('UNSAFE_PATH', 'path must not be empty')
  }
  if (trimmed.includes('\\')) {
    throw new ClientDriveError('UNSAFE_PATH', 'path must use forward slashes only')
  }
  if (trimmed.startsWith('/') || trimmed.startsWith('~') || WINDOWS_DRIVE_RE.test(trimmed)) {
    throw new ClientDriveError('UNSAFE_PATH', 'path must be relative and cannot be an absolute or drive path')
  }
  if (trimmed.endsWith('/')) {
    throw new ClientDriveError('UNSAFE_PATH', 'file path must not end with a trailing slash')
  }
  if (ENCODED_TRAVERSAL_RE.test(trimmed)) {
    throw new ClientDriveError('UNSAFE_PATH', 'path contains forbidden percent-encoded traversal characters')
  }

  const rawSegments = trimmed.split('/')
  const cleanSegments: string[] = []

  for (const segment of rawSegments) {
    if (segment.length === 0) {
      // Collapse consecutive interior slashes during normalization.
      continue
    }
    if (segment === '.' || segment === '..' || segment.includes('..')) {
      throw new ClientDriveError('UNSAFE_PATH', `path contains forbidden traversal segment "${segment}"`)
    }
    if (segment.trim() !== segment || !SEGMENT_RE.test(segment)) {
      throw new ClientDriveError('UNSAFE_PATH', `path segment "${segment}" contains invalid characters`)
    }
    cleanSegments.push(segment)
  }

  if (cleanSegments.length === 0) {
    throw new ClientDriveError('UNSAFE_PATH', 'path has no valid segments')
  }

  const normalized = cleanSegments.join('/')
  if (normalized.length > maxLength) {
    throw new ClientDriveError('UNSAFE_PATH', `path exceeds maximum length of ${maxLength} characters`)
  }

  return normalized
}

export function normalizeDrivePathPrefix(rawPrefix: unknown, maxLength = 512): string {
  if (typeof rawPrefix !== 'string') {
    throw new ClientDriveError('UNSAFE_PATH', 'pathPrefix must be a string')
  }
  const stripped = rawPrefix.trim().replace(/\/+$/, '')
  return normalizeDrivePath(stripped, maxLength)
}

export function validateTags(tags: readonly string[] | undefined, maxTags: number): readonly string[] {
  if (tags === undefined) return Object.freeze([])
  if (!Array.isArray(tags)) {
    throw new ClientDriveError('INVALID_INPUT', 'tags must be an array of strings')
  }
  if (tags.length > maxTags) {
    throw new ClientDriveError('INVALID_INPUT', `tag count (${tags.length}) exceeds maximum (${maxTags})`)
  }
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of tags) {
    if (typeof raw !== 'string') {
      throw new ClientDriveError('INVALID_INPUT', 'every tag must be a string')
    }
    const normalized = raw.trim().toLowerCase()
    if (!TAG_RE.test(normalized)) {
      throw new ClientDriveError('INVALID_INPUT', `tag "${raw}" is invalid`)
    }
    if (!seen.has(normalized)) {
      seen.add(normalized)
      out.push(normalized)
    }
  }
  return Object.freeze(out)
}

export function makeWatermarkKey(clientId: string, reviewerId: string): string {
  return `${encodeURIComponent(clientId)}|${encodeURIComponent(reviewerId)}`
}

export function compareCodepoint(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}
