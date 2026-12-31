// Pure domain types, hybrid logical clock (HLC), canonical BigInt-safe serialization,
// and zero-dependency FIPS 180-4 SHA-256 hashing for workspace-wide local-first offline sync.

export type SyncErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_ENTITY'
  | 'INVALID_SCOPE'
  | 'INVALID_HLC'
  | 'INVALID_OP_ID'
  | 'INVALID_DIGEST'
  | 'TAMPERED_PAYLOAD'
  | 'INVALID_RECEIPT'
  | 'INVALID_RETRY_POLICY'
  | 'DUPLICATE_OP_ID'
  | 'MUTATION_NOT_FOUND'
  | 'CONFLICT_POLICY_MISMATCH'
  | 'SERVER_AUTHORITATIVE_REJECTED'
  | 'LEDGER_IMMUTABLE'
  | 'UNAUTHORIZED_EGRESS'
  | 'INVALID_ENDPOINT'
  | 'MANIFEST_MISMATCH'
  | 'LEDGER_DRIFT'
  | 'INVALID_BUNDLE'
  | 'RESIDENCY_MISMATCH'

export class SyncError extends Error {
  readonly code: SyncErrorCode

  constructor(code: SyncErrorCode, message: string) {
    super(message)
    this.name = 'SyncError'
    this.code = code
  }
}

export const SYNC_ENTITY_KINDS = [
  'order',
  'payment',
  'stock_move',
  'customer',
  'task',
  'note',
  'invoice',
] as const

export type SyncEntityKind = (typeof SYNC_ENTITY_KINDS)[number]

const ENTITY_KIND_SET: ReadonlySet<string> = new Set(SYNC_ENTITY_KINDS)

export const SYNC_OPERATION_TYPES = [
  'create',
  'update',
  'delete',
  'append',
  'compensate',
] as const

export type SyncOperationType = (typeof SYNC_OPERATION_TYPES)[number]

const OPERATION_TYPE_SET: ReadonlySet<string> = new Set(SYNC_OPERATION_TYPES)

export interface SyncScope {
  readonly installationId: string
  readonly houseId: string
  readonly principalId: string
  readonly deviceId: string
}

export interface HlcTimestamp {
  readonly physicalMs: number
  readonly counter: number
  readonly deviceId: string
}

export type OutboxItemStatus = 'pending' | 'acked' | 'dead_letter'

export interface SyncRetryPolicy {
  readonly baseDelayMs: number
  readonly multiplier: number
  readonly maxDelayMs: number
  readonly maxRetries: number
}

export interface SyncMutationInput<TPayload = Record<string, unknown>> {
  readonly opId: string
  readonly scope: SyncScope
  readonly entity: SyncEntityKind
  readonly aggregateId: string
  readonly operation: SyncOperationType
  readonly payload: TPayload
  readonly expectedVersion?: number
  readonly createdAtMs?: number
}

export interface SyncAckReceipt {
  readonly opId: string
  readonly idempotencyKey: string
  readonly payloadDigest: string
  readonly serverSeq: number
  readonly ackedAtMs: number
  readonly fingerprint: string
}

export interface OutboxMutation<TPayload = Record<string, unknown>> {
  readonly seq: number
  readonly opId: string
  readonly idempotencyKey: string
  readonly scope: SyncScope
  readonly entity: SyncEntityKind
  readonly aggregateId: string
  readonly operation: SyncOperationType
  readonly hlc: HlcTimestamp
  readonly payload: TPayload
  readonly payloadDigest: string
  readonly expectedVersion?: number
  readonly status: OutboxItemStatus
  readonly attempts: number
  readonly nextAttemptAtMs: number
  readonly createdAtMs: number
  readonly lastError?: string
  readonly deadLetteredAtMs?: number
  readonly receipt?: SyncAckReceipt
}

export interface BrowserStorageAdapter {
  getItem(key: string): string | null | Promise<string | null>
  setItem(key: string, value: string): void | Promise<void>
  removeItem(key: string): void | Promise<void>
}

export interface SyncOutboxStore {
  append(mutation: OutboxMutation): Promise<{ readonly inserted: boolean; readonly existing?: OutboxMutation }>
  get(idempotencyKey: string): Promise<OutboxMutation | undefined>
  listPending(): Promise<OutboxMutation[]>
  listDeadLetters(): Promise<OutboxMutation[]>
  listAcked(): Promise<SyncAckReceipt[]>
  hasAck(idempotencyKey: string): Promise<SyncAckReceipt | undefined>
  update(mutation: OutboxMutation): Promise<void>
  markAcked(idempotencyKey: string, receipt: SyncAckReceipt): Promise<void>
  nextSeq(): Promise<number>
}

export type ConflictPolicy =
  | 'append_only_ledger'
  | 'field_lww_hlc'
  | 'server_authoritative'

export const SHA256_HEX_RE = /^[a-f0-9]{64}$/

export function assertNonEmpty(value: unknown, label: string, code: SyncErrorCode = 'INVALID_INPUT'): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new SyncError(code, `${label} must be a non-empty string`)
  }
  return value.trim()
}

export function assertSafeNonNegativeInt(
  value: unknown,
  label: string,
  code: SyncErrorCode = 'INVALID_INPUT',
): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new SyncError(code, `${label} must be a safe non-negative integer`)
  }
  return value
}

export function assertValidEntity(entity: unknown): SyncEntityKind {
  if (typeof entity !== 'string' || !ENTITY_KIND_SET.has(entity)) {
    throw new SyncError(
      'INVALID_ENTITY',
      `Unsupported workspace sync entity "${String(entity)}". Expected one of: ${SYNC_ENTITY_KINDS.join(', ')}`,
    )
  }
  return entity as SyncEntityKind
}

export function assertValidOperation(operation: unknown): SyncOperationType {
  if (typeof operation !== 'string' || !OPERATION_TYPE_SET.has(operation)) {
    throw new SyncError(
      'INVALID_INPUT',
      `Unsupported sync operation "${String(operation)}". Expected one of: ${SYNC_OPERATION_TYPES.join(', ')}`,
    )
  }
  return operation as SyncOperationType
}

export function assertValidScope(scope: unknown): SyncScope {
  if (!scope || typeof scope !== 'object') {
    throw new SyncError('INVALID_SCOPE', 'Sync scope must be an object')
  }
  const candidate = scope as Record<string, unknown>
  return {
    installationId: assertNonEmpty(candidate['installationId'], 'scope.installationId', 'INVALID_SCOPE'),
    houseId: assertNonEmpty(candidate['houseId'], 'scope.houseId', 'INVALID_SCOPE'),
    principalId: assertNonEmpty(candidate['principalId'], 'scope.principalId', 'INVALID_SCOPE'),
    deviceId: assertNonEmpty(candidate['deviceId'], 'scope.deviceId', 'INVALID_SCOPE'),
  }
}

export function assertValidHlc(hlc: unknown): HlcTimestamp {
  if (!hlc || typeof hlc !== 'object') {
    throw new SyncError('INVALID_HLC', 'HLC timestamp must be an object')
  }
  const candidate = hlc as Record<string, unknown>
  const physicalMs = assertSafeNonNegativeInt(candidate['physicalMs'], 'hlc.physicalMs', 'INVALID_HLC')
  const counter = assertSafeNonNegativeInt(candidate['counter'], 'hlc.counter', 'INVALID_HLC')
  const deviceId = assertNonEmpty(candidate['deviceId'], 'hlc.deviceId', 'INVALID_HLC')
  if (deviceId.includes(':')) {
    throw new SyncError('INVALID_HLC', 'hlc.deviceId must not contain ":"')
  }
  return { physicalMs, counter, deviceId }
}

export function createHlc(physicalMs: number, deviceId: string, counter = 0): HlcTimestamp {
  return assertValidHlc({ physicalMs, counter, deviceId })
}

/**
 * Monotonic HLC local tick: advances physical wall time when ahead, otherwise increments
 * the logical counter so timestamps never regress even under backward wall-clock skew.
 */
export function tickHlc(last: HlcTimestamp | undefined, nowMs: number, deviceId: string): HlcTimestamp {
  const safeNow = assertSafeNonNegativeInt(nowMs, 'nowMs', 'INVALID_HLC')
  const safeDevice = assertNonEmpty(deviceId, 'deviceId', 'INVALID_HLC')
  if (safeDevice.includes(':')) {
    throw new SyncError('INVALID_HLC', 'deviceId must not contain ":"')
  }
  if (!last) {
    return { physicalMs: safeNow, counter: 0, deviceId: safeDevice }
  }
  const prev = assertValidHlc(last)
  if (safeNow > prev.physicalMs) {
    return { physicalMs: safeNow, counter: 0, deviceId: safeDevice }
  }
  return { physicalMs: prev.physicalMs, counter: prev.counter + 1, deviceId: safeDevice }
}

/**
 * Monotonic HLC receive merge: advances the local clock past both local and remote HLCs.
 */
export function receiveHlc(
  local: HlcTimestamp | undefined,
  remote: HlcTimestamp,
  nowMs: number,
  deviceId: string,
): HlcTimestamp {
  const safeNow = assertSafeNonNegativeInt(nowMs, 'nowMs', 'INVALID_HLC')
  const safeRemote = assertValidHlc(remote)
  const safeDevice = assertNonEmpty(deviceId, 'deviceId', 'INVALID_HLC')
  if (safeDevice.includes(':')) {
    throw new SyncError('INVALID_HLC', 'deviceId must not contain ":"')
  }
  if (!local) {
    if (safeNow > safeRemote.physicalMs) {
      return { physicalMs: safeNow, counter: 0, deviceId: safeDevice }
    }
    return { physicalMs: safeRemote.physicalMs, counter: safeRemote.counter + 1, deviceId: safeDevice }
  }
  const safeLocal = assertValidHlc(local)
  const maxPhysical = Math.max(safeLocal.physicalMs, safeRemote.physicalMs, safeNow)
  if (maxPhysical === safeLocal.physicalMs && maxPhysical === safeRemote.physicalMs) {
    return {
      physicalMs: maxPhysical,
      counter: Math.max(safeLocal.counter, safeRemote.counter) + 1,
      deviceId: safeDevice,
    }
  }
  if (maxPhysical === safeLocal.physicalMs) {
    return { physicalMs: maxPhysical, counter: safeLocal.counter + 1, deviceId: safeDevice }
  }
  if (maxPhysical === safeRemote.physicalMs) {
    return { physicalMs: maxPhysical, counter: safeRemote.counter + 1, deviceId: safeDevice }
  }
  return { physicalMs: maxPhysical, counter: 0, deviceId: safeDevice }
}

/**
 * Total order over HLC timestamps: physicalMs -> counter -> lexicographical deviceId.
 */
export function compareHlc(a: HlcTimestamp, b: HlcTimestamp): -1 | 0 | 1 {
  if (a.physicalMs !== b.physicalMs) return a.physicalMs < b.physicalMs ? -1 : 1
  if (a.counter !== b.counter) return a.counter < b.counter ? -1 : 1
  if (a.deviceId !== b.deviceId) return a.deviceId < b.deviceId ? -1 : 1
  return 0
}

export function formatHlc(hlc: HlcTimestamp): string {
  const valid = assertValidHlc(hlc)
  const msPart = String(valid.physicalMs).padStart(15, '0')
  const counterPart = valid.counter.toString(16).padStart(8, '0')
  return `${msPart}:${counterPart}:${valid.deviceId}`
}

export function parseHlc(encoded: string): HlcTimestamp {
  const parts = encoded.split(':')
  if (parts.length !== 3) {
    throw new SyncError('INVALID_HLC', `Malformed HLC string "${encoded}"`)
  }
  const [msPart, counterPart, deviceId] = parts
  if (!msPart || !/^\d{15}$/.test(msPart) || !counterPart || !/^[0-9a-f]{8}$/.test(counterPart) || !deviceId) {
    throw new SyncError('INVALID_HLC', `Malformed HLC string "${encoded}"`)
  }
  return assertValidHlc({
    physicalMs: Number(msPart),
    counter: Number.parseInt(counterPart, 16),
    deviceId,
  })
}

export function computeIdempotencyKey(scope: SyncScope, opId: string): string {
  const validScope = assertValidScope(scope)
  const validOpId = assertNonEmpty(opId, 'opId', 'INVALID_OP_ID')
  return JSON.stringify([
    validScope.installationId,
    validScope.houseId,
    validScope.principalId,
    validScope.deviceId,
    validOpId,
  ])
}

export function aggregateKeyOf(entity: SyncEntityKind, aggregateId: string): string {
  return `${assertValidEntity(entity)}:${assertNonEmpty(aggregateId, 'aggregateId')}`
}

/**
 * Deterministic, collision-free canonical serialization supporting primitives, arrays,
 * sorted plain objects, and exact bigint integers without precision loss.
 */
export function canonicalStringify(value: unknown): string {
  if (value === null) return 'null'
  switch (typeof value) {
    case 'boolean':
      return value ? 'true' : 'false'
    case 'number':
      if (!Number.isFinite(value)) {
        throw new SyncError('INVALID_INPUT', 'Non-finite numbers are not allowed in canonical sync payloads')
      }
      return Object.is(value, -0) ? '0' : JSON.stringify(value)
    case 'bigint':
      return `${value.toString()}n`
    case 'string':
      return JSON.stringify(value)
    case 'undefined':
      return 'undefined'
    case 'object': {
      if (Array.isArray(value)) {
        return `[${value.map((item) => (item === undefined ? 'null' : canonicalStringify(item))).join(',')}]`
      }
      if (value instanceof Date) {
        const ms = value.getTime()
        if (!Number.isFinite(ms)) {
          throw new SyncError('INVALID_INPUT', 'Invalid Date in canonical sync payload')
        }
        return `date(${value.toISOString()})`
      }
      const record = value as Record<string, unknown>
      const keys = Object.keys(record)
        .filter((key) => record[key] !== undefined)
        .sort()
      const entries = keys.map((key) => `${JSON.stringify(key)}:${canonicalStringify(record[key])}`)
      return `{${entries.join(',')}}`
    }
    default:
      throw new SyncError('INVALID_INPUT', `Unsupported value type "${typeof value}" in sync payload`)
  }
}

const BIGINT_TAG_KEY = '__syncBigInt'

/**
 * Lossless JSON serialization preserving bigint values for browser storage and export bundles.
 */
export function serializeJsonWithBigInt(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => {
    if (typeof item === 'bigint') {
      return { [BIGINT_TAG_KEY]: item.toString() }
    }
    if (typeof item === 'number' && !Number.isFinite(item)) {
      throw new SyncError('INVALID_INPUT', 'Non-finite numbers cannot be serialized in sync storage')
    }
    return item
  })
}

export function parseJsonWithBigInt<T = unknown>(raw: string): T {
  return JSON.parse(raw, (_key, item: unknown) => {
    if (
      item &&
      typeof item === 'object' &&
      !Array.isArray(item) &&
      Object.keys(item).length === 1 &&
      BIGINT_TAG_KEY in item
    ) {
      const encoded = (item as Record<string, unknown>)[BIGINT_TAG_KEY]
      if (typeof encoded === 'string' && /^-?\d+$/.test(encoded)) {
        return BigInt(encoded)
      }
    }
    return item
  }) as T
}

export function cloneSyncValue<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) {
    return value.map((item) => cloneSyncValue(item)) as unknown as T
  }
  if (value instanceof Date) {
    return new Date(value.getTime()) as unknown as T
  }
  const out: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (item !== undefined) {
      out[key] = cloneSyncValue(item)
    }
  }
  return out as T
}

// Pure FIPS 180-4 SHA-256 implementation (zero external dependencies, synchronous in browser & Node).
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
])

const SHA256_INIT = new Uint32Array([
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
  0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
])

const UTF8_ENCODER = new TextEncoder()

function rotr32(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits))
}

export function sha256Hex(input: string | Uint8Array): string {
  const bytes = typeof input === 'string' ? UTF8_ENCODER.encode(input) : input
  const bitLen = bytes.length * 8
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64
  const padded = new Uint8Array(paddedLen)
  padded.set(bytes)
  padded[bytes.length] = 0x80
  const view = new DataView(padded.buffer)
  const highBits = Math.floor(bitLen / 0x1_0000_0000)
  const lowBits = bitLen >>> 0
  view.setUint32(paddedLen - 8, highBits, false)
  view.setUint32(paddedLen - 4, lowBits, false)

  let h0 = SHA256_INIT[0]!
  let h1 = SHA256_INIT[1]!
  let h2 = SHA256_INIT[2]!
  let h3 = SHA256_INIT[3]!
  let h4 = SHA256_INIT[4]!
  let h5 = SHA256_INIT[5]!
  let h6 = SHA256_INIT[6]!
  let h7 = SHA256_INIT[7]!

  const w = new Uint32Array(64)

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false)
    }
    for (let i = 16; i < 64; i += 1) {
      const w15 = w[i - 15]!
      const w2 = w[i - 2]!
      const s0 = rotr32(w15, 7) ^ rotr32(w15, 18) ^ (w15 >>> 3)
      const s1 = rotr32(w2, 17) ^ rotr32(w2, 19) ^ (w2 >>> 10)
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0
    }

    let a = h0
    let b = h1
    let c = h2
    let d = h3
    let e = h4
    let f = h5
    let g = h6
    let h = h7

    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25)
      const ch = (e & f) ^ (~e & g)
      const temp1 = (h + S1 + ch + SHA256_K[i]! + w[i]!) >>> 0
      const S0 = rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22)
      const maj = (a & b) ^ (a & c) ^ (b & c)
      const temp2 = (S0 + maj) >>> 0

      h = g
      g = f
      f = e
      e = (d + temp1) >>> 0
      d = c
      c = b
      b = a
      a = (temp1 + temp2) >>> 0
    }

    h0 = (h0 + a) >>> 0
    h1 = (h1 + b) >>> 0
    h2 = (h2 + c) >>> 0
    h3 = (h3 + d) >>> 0
    h4 = (h4 + e) >>> 0
    h5 = (h5 + f) >>> 0
    h6 = (h6 + g) >>> 0
    h7 = (h7 + h) >>> 0
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((word) => word.toString(16).padStart(8, '0'))
    .join('')
}

export function sha256Canonical(value: unknown): string {
  return sha256Hex(canonicalStringify(value))
}
