// Zero-PII 100-client fleet heartbeat receiver (`ops.client-health/2`).
// Hard-refuses any heartbeat > 1024 bytes or containing unexpected fields, arbitrary
// strings, or PII (emails, names, file paths, SQL, prompts), and computes 100-client
// fleet SLA summaries (`healthy`, `degraded`, `offline`, `backup_stale`, `disk_low`) in < 5ms.

import { createHmac } from 'node:crypto'
import {
  AiBillingError,
  HEARTBEAT_SCHEMA_V2,
  MAX_HEARTBEAT_BYTES,
  type ClientFleetEvaluation,
  type FleetHealthStatus,
  type FleetHeartbeatStore,
  type FleetHeartbeatV2,
  type FleetSlaPolicy,
  type FleetSlaSummary,
  type HeartbeatValidationResult,
  type IngestHeartbeatResult,
} from './model.ts'

export const DEFAULT_FLEET_SLA_POLICY: FleetSlaPolicy = {
  offlineAfterSec: 300,
  maxFutureSkewSec: 60,
  backupStaleAfterSec: 86_400,
  diskLowBelowMb: 2_048,
  ramLowBelowMb: 512,
  degradedP95Ms: 1_000,
  degradedErrorCount5m: 10,
  degradedPendingOutbox: 100,
}

const ALLOWED_HEARTBEAT_KEYS = new Set([
  'schema',
  'clientHash',
  'ts',
  'appVersion',
  'uptimeSec',
  'diskFreeMb',
  'ramFreeMb',
  'sqliteIntegrityOk',
  'backupAgeSec',
  'p95Ms',
  'errorCount5m',
  'pendingOutbox',
  'aiSpendTodayMicroUsd',
])

const INTEGER_METRIC_KEYS = [
  'ts',
  'uptimeSec',
  'diskFreeMb',
  'ramFreeMb',
  'backupAgeSec',
  'p95Ms',
  'errorCount5m',
  'pendingOutbox',
  'aiSpendTodayMicroUsd',
] as const

const CLIENT_HASH_HEX = /^[0-9a-f]{16,64}$/
const NUMERIC_SEMVER_PATTERN = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/
const PII_KEY_HINT = /(?:email|mail|name|user|client|customer|staff|phone|addr|path|file|dir|sql|query|prompt|msg|message|body|host|ip|token|secret|key)/i
const PII_VALUE_HINT = /(?:@|[/\\]|select\s+|insert\s+|update\s+|delete\s+|drop\s+|\s)/i

const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder('utf-8', { fatal: true })

const STATUS_SEVERITY: Readonly<Record<FleetHealthStatus, number>> = {
  offline: 4,
  disk_low: 3,
  backup_stale: 2,
  degraded: 1,
  healthy: 0,
}

function assertSec(value: number, label: string): void {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new AiBillingError('INVALID_CLOCK', `${label} must be a non-negative safe integer epoch seconds.`)
  }
}

function looksLikePiiValue(value: unknown): boolean {
  if (typeof value === 'string') return value.length > 0
  if (Array.isArray(value)) return value.some(looksLikePiiValue)
  if (value && typeof value === 'object') return Object.values(value).some(looksLikePiiValue)
  return false
}

/**
 * Derives a deterministic zero-PII lowercase hex `clientHash` (32 hex chars) from an
 * opaque client identifier and a deployment-local salt.
 */
export function deriveClientHash(clientId: string, salt: string): string {
  if (typeof clientId !== 'string' || clientId.trim().length === 0) {
    throw new AiBillingError('INVALID_INPUT', 'clientId must be a non-empty string.')
  }
  if (typeof salt !== 'string' || salt.length < 8) {
    throw new AiBillingError('INVALID_SECRET', 'salt must be at least 8 characters.')
  }
  return createHmac('sha256', salt).update(clientId.trim(), 'utf8').digest('hex').slice(0, 32)
}

/**
 * Strictly parses and validates a raw `ops.client-health/2` heartbeat payload.
 * Hard-refuses any payload > 1024 bytes, any unexpected key, any non-integer metric,
 * or any string/PII content (never echoing untrusted values back in error text).
 */
export function parseAndValidateHeartbeat(raw: string | Uint8Array): HeartbeatValidationResult {
  const bytes = typeof raw === 'string' ? textEncoder.encode(raw) : raw instanceof Uint8Array ? raw : null
  if (!bytes) {
    return {
      ok: false,
      httpStatus: 422,
      code: 'HEARTBEAT_INVALID_JSON',
      reason: 'Heartbeat payload must be a UTF-8 string or Uint8Array.',
    }
  }
  if (bytes.byteLength === 0) {
    return {
      ok: false,
      httpStatus: 422,
      code: 'HEARTBEAT_INVALID_JSON',
      reason: 'Heartbeat payload cannot be empty.',
    }
  }
  if (bytes.byteLength > MAX_HEARTBEAT_BYTES) {
    return {
      ok: false,
      httpStatus: 413,
      code: 'HEARTBEAT_PAYLOAD_TOO_LARGE',
      reason: `Heartbeat payload is ${bytes.byteLength} bytes, exceeding hard limit of ${MAX_HEARTBEAT_BYTES} bytes.`,
    }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(textDecoder.decode(bytes))
  } catch {
    return {
      ok: false,
      httpStatus: 422,
      code: 'HEARTBEAT_INVALID_JSON',
      reason: 'Heartbeat payload is not valid UTF-8 JSON.',
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      httpStatus: 422,
      code: 'HEARTBEAT_INVALID_SCHEMA',
      reason: 'Heartbeat payload must be a flat JSON object.',
    }
  }

  const record = parsed as Record<string, unknown>
  const keys = Object.keys(record)

  for (const key of keys) {
    if (!ALLOWED_HEARTBEAT_KEYS.has(key)) {
      const value = record[key]
      if (PII_KEY_HINT.test(key) || looksLikePiiValue(value)) {
        return {
          ok: false,
          httpStatus: 422,
          code: 'HEARTBEAT_PII_DETECTED',
          reason: 'Heartbeat rejected: unexpected string or PII-bearing field is forbidden by zero-PII policy.',
        }
      }
      return {
        ok: false,
        httpStatus: 422,
        code: 'HEARTBEAT_UNEXPECTED_FIELD',
        reason: 'Heartbeat rejected: unexpected field outside strict ops.client-health/2 allowlist.',
      }
    }
  }

  if (record.schema !== HEARTBEAT_SCHEMA_V2) {
    return {
      ok: false,
      httpStatus: 422,
      code: 'HEARTBEAT_INVALID_SCHEMA',
      reason: `Heartbeat schema must be exactly ${HEARTBEAT_SCHEMA_V2}.`,
    }
  }

  if (keys.length !== ALLOWED_HEARTBEAT_KEYS.size) {
    return {
      ok: false,
      httpStatus: 422,
      code: 'HEARTBEAT_INVALID_SCHEMA',
      reason: 'Heartbeat is missing one or more required ops.client-health/2 fields.',
    }
  }

  if (typeof record.clientHash !== 'string' || !CLIENT_HASH_HEX.test(record.clientHash)) {
    const pii = typeof record.clientHash === 'string' && PII_VALUE_HINT.test(record.clientHash)
    return {
      ok: false,
      httpStatus: 422,
      code: pii ? 'HEARTBEAT_PII_DETECTED' : 'HEARTBEAT_INVALID_VALUE',
      reason: 'clientHash must be a lowercase hex digest (16..64 hex characters) with zero PII.',
    }
  }

  const rawVersion = record.appVersion
  let appVersion: number | string
  if (typeof rawVersion === 'number' && Number.isSafeInteger(rawVersion) && rawVersion >= 0) {
    appVersion = rawVersion
  } else if (typeof rawVersion === 'string' && NUMERIC_SEMVER_PATTERN.test(rawVersion)) {
    appVersion = rawVersion
  } else {
    return {
      ok: false,
      httpStatus: 422,
      code: typeof rawVersion === 'string' ? 'HEARTBEAT_PII_DETECTED' : 'HEARTBEAT_INVALID_VALUE',
      reason: 'appVersion must be a non-negative safe integer or strict numeric semver (X.Y.Z).',
    }
  }

  const integrity = record.sqliteIntegrityOk
  if (typeof integrity !== 'number' || (integrity !== 0 && integrity !== 1)) {
    return {
      ok: false,
      httpStatus: 422,
      code: typeof integrity === 'string' ? 'HEARTBEAT_PII_DETECTED' : 'HEARTBEAT_INVALID_VALUE',
      reason: 'sqliteIntegrityOk must be integer 0 or 1.',
    }
  }

  for (const field of INTEGER_METRIC_KEYS) {
    const val = record[field]
    if (typeof val === 'string') {
      return {
        ok: false,
        httpStatus: 422,
        code: 'HEARTBEAT_PII_DETECTED',
        reason: `Metric field ${field} rejected string value; ops.client-health/2 allows integers only.`,
      }
    }
    if (typeof val !== 'number' || !Number.isSafeInteger(val) || val < 0) {
      return {
        ok: false,
        httpStatus: 422,
        code: 'HEARTBEAT_INVALID_VALUE',
        reason: `Metric field ${field} must be a non-negative safe integer.`,
      }
    }
  }

  const heartbeat: FleetHeartbeatV2 = {
    schema: HEARTBEAT_SCHEMA_V2,
    clientHash: record.clientHash,
    ts: record.ts as number,
    appVersion,
    uptimeSec: record.uptimeSec as number,
    diskFreeMb: record.diskFreeMb as number,
    ramFreeMb: record.ramFreeMb as number,
    sqliteIntegrityOk: integrity,
    backupAgeSec: record.backupAgeSec as number,
    p95Ms: record.p95Ms as number,
    errorCount5m: record.errorCount5m as number,
    pendingOutbox: record.pendingOutbox as number,
    aiSpendTodayMicroUsd: BigInt(record.aiSpendTodayMicroUsd as number),
  }

  return {
    ok: true,
    httpStatus: 200,
    byteLength: bytes.byteLength,
    heartbeat,
  }
}

/** Creates an empty fleet heartbeat receiver store. */
export function emptyFleetHeartbeatStore(): FleetHeartbeatStore {
  return {
    latestByClientHash: {},
    acceptedCount: 0,
    rejectedCount: 0,
  }
}

/**
 * Validates and ingests a raw `ops.client-health/2` heartbeat into the fleet store.
 * Refuses oversized payloads, PII/unexpected fields, and future-skewed timestamps;
 * ignores stale out-of-order packets without regressing newer telemetry.
 */
export function ingestHeartbeat(
  store: FleetHeartbeatStore,
  rawPayload: string | Uint8Array,
  nowSec: number,
  policy: FleetSlaPolicy = DEFAULT_FLEET_SLA_POLICY,
): IngestHeartbeatResult {
  assertSec(nowSec, 'nowSec')
  const parsed = parseAndValidateHeartbeat(rawPayload)
  if (!parsed.ok) {
    return {
      ok: false,
      httpStatus: parsed.httpStatus,
      code: parsed.code,
      reason: parsed.reason,
      store: {
        ...store,
        rejectedCount: store.rejectedCount + 1,
      },
    }
  }

  if (parsed.heartbeat.ts - nowSec > policy.maxFutureSkewSec) {
    return {
      ok: false,
      httpStatus: 422,
      code: 'HEARTBEAT_TIMESTAMP_FUTURE',
      reason: 'Heartbeat timestamp exceeds allowed future clock skew.',
      store: {
        ...store,
        rejectedCount: store.rejectedCount + 1,
      },
    }
  }

  const existing = store.latestByClientHash[parsed.heartbeat.clientHash]
  if (existing && parsed.heartbeat.ts < existing.ts) {
    return {
      ok: true,
      httpStatus: 200,
      store,
      heartbeat: existing,
      staleIgnored: true,
      byteLength: parsed.byteLength,
    }
  }

  return {
    ok: true,
    httpStatus: 200,
    store: {
      latestByClientHash: {
        ...store.latestByClientHash,
        [parsed.heartbeat.clientHash]: parsed.heartbeat,
      },
      acceptedCount: store.acceptedCount + 1,
      rejectedCount: store.rejectedCount,
    },
    heartbeat: parsed.heartbeat,
    staleIgnored: false,
    byteLength: parsed.byteLength,
  }
}

/** Evaluates a single client's SLA status and alert flags at `nowSec`. */
export function evaluateClientHealth(
  hb: FleetHeartbeatV2,
  nowSec: number,
  policy: FleetSlaPolicy = DEFAULT_FLEET_SLA_POLICY,
): ClientFleetEvaluation {
  const ageSec = nowSec >= hb.ts ? nowSec - hb.ts : 0
  const flags: FleetHealthStatus[] = []

  if (ageSec > policy.offlineAfterSec) {
    flags.push('offline')
  }
  if (hb.diskFreeMb < policy.diskLowBelowMb) {
    flags.push('disk_low')
  }
  if (hb.backupAgeSec > policy.backupStaleAfterSec) {
    flags.push('backup_stale')
  }
  if (
    hb.sqliteIntegrityOk === 0 ||
    hb.ramFreeMb < policy.ramLowBelowMb ||
    hb.p95Ms > policy.degradedP95Ms ||
    hb.errorCount5m >= policy.degradedErrorCount5m ||
    hb.pendingOutbox >= policy.degradedPendingOutbox
  ) {
    flags.push('degraded')
  }

  const status: FleetHealthStatus = flags[0] ?? 'healthy'

  return {
    clientHash: hb.clientHash,
    status,
    flags,
    ageSec,
    sqliteIntegrityOk: hb.sqliteIntegrityOk === 1,
    diskFreeMb: hb.diskFreeMb,
    ramFreeMb: hb.ramFreeMb,
    backupAgeSec: hb.backupAgeSec,
    p95Ms: hb.p95Ms,
    errorCount5m: hb.errorCount5m,
    pendingOutbox: hb.pendingOutbox,
    aiSpendTodayMicroUsd: hb.aiSpendTodayMicroUsd,
  }
}

/**
 * Computes a deterministic fleet SLA summary across all tracked clients in a single O(N) pass.
 * Easily executes in < 5ms for 100+ clients.
 */
export function summarizeFleetSla(
  store: FleetHeartbeatStore,
  nowSec: number,
  policy: FleetSlaPolicy = DEFAULT_FLEET_SLA_POLICY,
): FleetSlaSummary {
  assertSec(nowSec, 'nowSec')

  const counts: Record<FleetHealthStatus, number> = {
    healthy: 0,
    degraded: 0,
    offline: 0,
    backup_stale: 0,
    disk_low: 0,
  }

  let offlineAlerts = 0
  let diskLowAlerts = 0
  let backupStaleAlerts = 0
  let degradedAlerts = 0
  let sqliteIntegrityFailed = 0
  let totalAiSpendTodayMicroUsd = 0n
  let maxP95Ms = 0
  let totalClients = 0

  const worstClients: ClientFleetEvaluation[] = []

  for (const hb of Object.values(store.latestByClientHash)) {
    totalClients += 1
    const evaluation = evaluateClientHealth(hb, nowSec, policy)
    counts[evaluation.status] += 1
    totalAiSpendTodayMicroUsd += hb.aiSpendTodayMicroUsd
    if (hb.p95Ms > maxP95Ms) maxP95Ms = hb.p95Ms
    if (hb.sqliteIntegrityOk === 0) sqliteIntegrityFailed += 1

    for (const flag of evaluation.flags) {
      if (flag === 'offline') offlineAlerts += 1
      else if (flag === 'disk_low') diskLowAlerts += 1
      else if (flag === 'backup_stale') backupStaleAlerts += 1
      else if (flag === 'degraded') degradedAlerts += 1
    }

    if (evaluation.status !== 'healthy') {
      worstClients.push(evaluation)
    }
  }

  worstClients.sort(
    (a, b) =>
      STATUS_SEVERITY[b.status] - STATUS_SEVERITY[a.status] ||
      b.flags.length - a.flags.length ||
      a.clientHash.localeCompare(b.clientHash),
  )

  const healthyRatioBps = totalClients === 0 ? 10_000 : Math.floor((counts.healthy * 10_000) / totalClients)

  return {
    evaluatedAtSec: nowSec,
    totalClients,
    counts,
    alertCounts: {
      offline: offlineAlerts,
      disk_low: diskLowAlerts,
      backup_stale: backupStaleAlerts,
      degraded: degradedAlerts,
      sqliteIntegrityFailed,
    },
    healthyRatioBps,
    totalAiSpendTodayMicroUsd,
    maxP95Ms,
    worstClients,
  }
}
