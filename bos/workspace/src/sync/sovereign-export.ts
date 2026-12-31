// Pure PDPL 2026 zero-egress residency verifier and local switchback bundle builder/importer.
// Guarantees fail-closed refusal on unauthorized third-party cloud egress URLs, 0-minor-unit
// BigInt drift across all money ledgers, and SHA-256 manifest verification on roundtrip import.

import {
  SHA256_HEX_RE,
  SyncError,
  assertNonEmpty,
  assertSafeNonNegativeInt,
  assertValidEntity,
  assertValidHlc,
  assertValidScope,
  cloneSyncValue,
  parseJsonWithBigInt,
  serializeJsonWithBigInt,
  sha256Canonical,
  type HlcTimestamp,
  type SyncEntityKind,
  type SyncScope,
} from './model.ts'

export type RuntimeEndpointKind =
  | 'sync'
  | 'storage'
  | 'auth'
  | 'telemetry'
  | 'webhook'
  | 'backup'
  | 'ai'
  | 'analytics'
  | 'other'

export interface RuntimeEndpointConfig {
  readonly name: string
  readonly kind: RuntimeEndpointKind
  readonly url: string
}

export interface SovereignEgressPolicy {
  readonly residencyCountryCode: string
  readonly allowLoopback: boolean
  readonly allowPrivateLan: boolean
  readonly allowedOrigins: readonly string[]
  readonly allowedHostSuffixes?: readonly string[]
  readonly denyThirdPartyTelemetry?: boolean
  readonly requireTlsForNonLoopback?: boolean
}

export type EgressViolationCode =
  | 'MALFORMED_URL'
  | 'CREDENTIALS_IN_URL'
  | 'DISALLOWED_SCHEME'
  | 'INSECURE_NON_LOOPBACK'
  | 'UNAUTHORIZED_ORIGIN'
  | 'TELEMETRY_EGRESS_BLOCKED'

export interface EgressViolation {
  readonly endpointName: string
  readonly kind: RuntimeEndpointKind
  readonly url: string
  readonly code: EgressViolationCode
  readonly reason: string
}

export interface ZeroEgressVerificationReport {
  readonly compliant: boolean
  readonly residencyCountryCode: string
  readonly checkedCount: number
  readonly allowedCount: number
  readonly violations: readonly EgressViolation[]
  readonly checkedAtMs: number
  readonly reportDigest: string
}

const ALLOWED_SCHEMES = new Set(['http:', 'https:', 'ws:', 'wss:'])
const TLS_SCHEMES = new Set(['https:', 'wss:'])
const TELEMETRY_KINDS = new Set<RuntimeEndpointKind>(['telemetry', 'analytics'])

function normalizeHostname(raw: string): string {
  return raw.replace(/^\[|\]$/g, '').toLowerCase()
}

export function isLoopbackHostname(rawHostname: string): boolean {
  const host = normalizeHostname(rawHostname)
  if (host === 'localhost' || host === '::1' || host === '0:0:0:0:0:0:0:1') return true
  if (/^127\.(?:25[0-5]|2[0-4]\d|1?\d?\d)\.(?:25[0-5]|2[0-4]\d|1?\d?\d)\.(?:25[0-5]|2[0-4]\d|1?\d?\d)$/.test(host)) {
    return true
  }
  return host.endsWith('.localhost')
}

export function isPrivateLanHostname(rawHostname: string): boolean {
  const host = normalizeHostname(rawHostname)
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)
  if (ipv4) {
    const a = Number(ipv4[1])
    const b = Number(ipv4[2])
    const c = Number(ipv4[3])
    const d = Number(ipv4[4])
    if (a > 255 || b > 255 || c > 255 || d > 255) return false
    if (a === 10) return true
    if (a === 172 && b >= 16 && b <= 31) return true
    if (a === 192 && b === 168) return true
    return false
  }
  return host.endsWith('.local') || host.endsWith('.lan') || host.endsWith('.internal')
}

function normalizeOrigin(rawUrl: string): string {
  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    throw new SyncError('INVALID_ENDPOINT', `Invalid allowed origin URL "${rawUrl}"`)
  }
  if (!ALLOWED_SCHEMES.has(parsed.protocol)) {
    throw new SyncError('INVALID_ENDPOINT', `Unsupported scheme "${parsed.protocol}" in allowedOrigins`)
  }
  return `${parsed.protocol}//${parsed.host.toLowerCase()}`
}

/**
 * Verifies every configured endpoint/adapter in a sovereign runtime resolves strictly to
 * allowed local or in-country origins. Fails closed on any unrecognized or third-party cloud URL.
 */
export function verifyZeroEgress(
  endpoints: readonly RuntimeEndpointConfig[],
  policy: SovereignEgressPolicy,
  checkedAtMs: number,
): ZeroEgressVerificationReport {
  const country = assertNonEmpty(policy.residencyCountryCode, 'policy.residencyCountryCode').toUpperCase()
  const safeCheckedAt = assertSafeNonNegativeInt(checkedAtMs, 'checkedAtMs')
  const denyThirdPartyTelemetry = policy.denyThirdPartyTelemetry ?? true
  const requireTlsForNonLoopback = policy.requireTlsForNonLoopback ?? true

  const allowedOrigins = new Set(policy.allowedOrigins.map((origin) => normalizeOrigin(origin)))
  const allowedSuffixes = (policy.allowedHostSuffixes ?? []).map((suffix) => {
    const trimmed = assertNonEmpty(suffix, 'policy.allowedHostSuffixes[]').toLowerCase()
    return trimmed.startsWith('.') ? trimmed : `.${trimmed}`
  })

  const violations: EgressViolation[] = []
  let allowedCount = 0

  const orderedEndpoints = [...endpoints].sort((a, b) =>
    a.name !== b.name ? (a.name < b.name ? -1 : 1) : a.url < b.url ? -1 : a.url > b.url ? 1 : 0,
  )

  for (const endpoint of orderedEndpoints) {
    const endpointName = assertNonEmpty(endpoint.name, 'endpoint.name', 'INVALID_ENDPOINT')
    const rawUrl = typeof endpoint.url === 'string' ? endpoint.url.trim() : ''

    let parsed: URL
    try {
      parsed = new URL(rawUrl)
    } catch {
      violations.push({
        endpointName,
        kind: endpoint.kind,
        url: rawUrl,
        code: 'MALFORMED_URL',
        reason: `Endpoint "${endpointName}" has malformed URL "${rawUrl}"`,
      })
      continue
    }

    if (!ALLOWED_SCHEMES.has(parsed.protocol)) {
      violations.push({
        endpointName,
        kind: endpoint.kind,
        url: rawUrl,
        code: 'DISALLOWED_SCHEME',
        reason: `Endpoint "${endpointName}" uses disallowed scheme "${parsed.protocol}"`,
      })
      continue
    }

    if (parsed.username || parsed.password) {
      violations.push({
        endpointName,
        kind: endpoint.kind,
        url: rawUrl,
        code: 'CREDENTIALS_IN_URL',
        reason: `Endpoint "${endpointName}" embeds credentials in URL`,
      })
      continue
    }

    const host = normalizeHostname(parsed.hostname)
    const origin = `${parsed.protocol}//${parsed.host.toLowerCase()}`
    const loopback = isLoopbackHostname(host)
    const privateLan = isPrivateLanHostname(host)
    const inExplicitOrigins = allowedOrigins.has(origin)
    const inAllowedSuffix = allowedSuffixes.some((suffix) => host.endsWith(suffix))

    if (!loopback && requireTlsForNonLoopback && !TLS_SCHEMES.has(parsed.protocol)) {
      violations.push({
        endpointName,
        kind: endpoint.kind,
        url: rawUrl,
        code: 'INSECURE_NON_LOOPBACK',
        reason: `Non-loopback endpoint "${endpointName}" (${origin}) must use TLS (https:// or wss://)`,
      })
      continue
    }

    if (denyThirdPartyTelemetry && TELEMETRY_KINDS.has(endpoint.kind)) {
      const telemetryAllowed = (policy.allowLoopback && loopback) || inExplicitOrigins
      if (!telemetryAllowed) {
        violations.push({
          endpointName,
          kind: endpoint.kind,
          url: rawUrl,
          code: 'TELEMETRY_EGRESS_BLOCKED',
          reason: `Telemetry/analytics endpoint "${endpointName}" (${origin}) is blocked under zero-egress residency policy (${country})`,
        })
        continue
      }
    }

    const permitted =
      (policy.allowLoopback && loopback) ||
      (policy.allowPrivateLan && privateLan) ||
      inExplicitOrigins ||
      inAllowedSuffix

    if (!permitted) {
      violations.push({
        endpointName,
        kind: endpoint.kind,
        url: rawUrl,
        code: 'UNAUTHORIZED_ORIGIN',
        reason: `Endpoint "${endpointName}" (${origin}) is outside allowed sovereign origins for ${country}`,
      })
      continue
    }

    allowedCount += 1
  }

  const body = {
    compliant: violations.length === 0,
    residencyCountryCode: country,
    checkedCount: orderedEndpoints.length,
    allowedCount,
    violations,
    checkedAtMs: safeCheckedAt,
  }

  return {
    ...body,
    reportDigest: sha256Canonical(body),
  }
}

export function assertZeroEgress(
  endpoints: readonly RuntimeEndpointConfig[],
  policy: SovereignEgressPolicy,
  checkedAtMs: number,
): ZeroEgressVerificationReport {
  const report = verifyZeroEgress(endpoints, policy, checkedAtMs)
  if (!report.compliant) {
    const summary = report.violations.map((v) => `${v.endpointName}[${v.code}]: ${v.reason}`).join('; ')
    throw new SyncError('UNAUTHORIZED_EGRESS', `Zero-egress sovereignty check failed: ${summary}`)
  }
  return report
}

// ---------------------------------------------------------------------------
// Local Switchback Export & Zero-Minor-Unit BigInt Verification
// ---------------------------------------------------------------------------

export interface SovereignLedgerEntry {
  readonly entryId: string
  readonly ledger: string
  readonly currency: string
  readonly accountCode: string
  readonly debitMinor: bigint
  readonly creditMinor: bigint
  readonly hlc: HlcTimestamp
  readonly referenceId: string
  readonly memo?: string
}

export interface SovereignEntityCollection {
  readonly entity: SyncEntityKind
  readonly records: readonly Readonly<Record<string, unknown>>[]
}

export interface LedgerChecksumSummary {
  readonly ledger: string
  readonly currency: string
  readonly entryCount: number
  readonly totalDebitMinor: bigint
  readonly totalCreditMinor: bigint
  readonly netBalanceMinor: bigint
  readonly digest: string
}

export interface CollectionChecksumSummary {
  readonly entity: SyncEntityKind
  readonly recordCount: number
  readonly digest: string
}

export interface SovereignSwitchbackManifest {
  readonly formatVersion: 'pdpl-switchback/1'
  readonly bundleId: string
  readonly scope: SyncScope
  readonly residencyCountryCode: string
  readonly exportedAtMs: number
  readonly egressReportDigest: string
  readonly ledgerChecksums: readonly LedgerChecksumSummary[]
  readonly collectionChecksums: readonly CollectionChecksumSummary[]
  readonly payloadDigest: string
  readonly manifestDigest: string
}

export interface SovereignSwitchbackBundle {
  readonly manifest: SovereignSwitchbackManifest
  readonly egressReport: ZeroEgressVerificationReport
  readonly ledgers: readonly SovereignLedgerEntry[]
  readonly collections: readonly SovereignEntityCollection[]
}

export interface SovereignSwitchbackInput {
  readonly bundleId: string
  readonly scope: SyncScope
  readonly residencyCountryCode: string
  readonly exportedAtMs: number
  readonly egressReport: ZeroEgressVerificationReport
  readonly ledgers: readonly SovereignLedgerEntry[]
  readonly collections: readonly SovereignEntityCollection[]
}

export interface ExpectedLedgerTotal {
  readonly ledger: string
  readonly currency: string
  readonly entryCount: number
  readonly totalDebitMinor: bigint
  readonly totalCreditMinor: bigint
  readonly netBalanceMinor: bigint
}

export interface LedgerDriftDelta {
  readonly ledger: string
  readonly currency: string
  readonly entryCountDelta: number
  readonly debitDriftMinor: bigint
  readonly creditDriftMinor: bigint
  readonly netDriftMinor: bigint
}

export interface SwitchbackVerificationResult {
  readonly valid: boolean
  readonly zeroMinorUnitDrift: boolean
  readonly manifestVerified: boolean
  readonly egressVerified: boolean
  readonly computedLedgers: readonly LedgerChecksumSummary[]
  readonly ledgerDeltas: readonly LedgerDriftDelta[]
  readonly errors: readonly string[]
}

function validateSovereignLedgerEntry(entry: SovereignLedgerEntry): SovereignLedgerEntry {
  const entryId = assertNonEmpty(entry.entryId, 'ledger.entryId')
  const ledger = assertNonEmpty(entry.ledger, 'ledger.ledger')
  const currency = assertNonEmpty(entry.currency, 'ledger.currency').toUpperCase()
  const accountCode = assertNonEmpty(entry.accountCode, 'ledger.accountCode')
  const referenceId = assertNonEmpty(entry.referenceId, 'ledger.referenceId')
  const hlc = assertValidHlc(entry.hlc)
  if (typeof entry.debitMinor !== 'bigint' || entry.debitMinor < 0n) {
    throw new SyncError('INVALID_INPUT', `Ledger entry "${entryId}" debitMinor must be a non-negative bigint`)
  }
  if (typeof entry.creditMinor !== 'bigint' || entry.creditMinor < 0n) {
    throw new SyncError('INVALID_INPUT', `Ledger entry "${entryId}" creditMinor must be a non-negative bigint`)
  }
  return {
    entryId,
    ledger,
    currency,
    accountCode,
    debitMinor: entry.debitMinor,
    creditMinor: entry.creditMinor,
    hlc,
    referenceId,
    ...(entry.memo !== undefined ? { memo: entry.memo } : {}),
  }
}

function computeLedgerChecksums(entries: readonly SovereignLedgerEntry[]): {
  readonly sortedEntries: readonly SovereignLedgerEntry[]
  readonly checksums: readonly LedgerChecksumSummary[]
} {
  const seenIds = new Set<string>()
  const normalized = entries.map((entry) => {
    const valid = validateSovereignLedgerEntry(entry)
    if (seenIds.has(valid.entryId)) {
      throw new SyncError('INVALID_BUNDLE', `Duplicate sovereign ledger entryId "${valid.entryId}"`)
    }
    seenIds.add(valid.entryId)
    return valid
  })

  normalized.sort((a, b) =>
    a.ledger !== b.ledger
      ? a.ledger < b.ledger
        ? -1
        : 1
      : a.currency !== b.currency
        ? a.currency < b.currency
          ? -1
          : 1
        : a.entryId < b.entryId
          ? -1
          : a.entryId > b.entryId
            ? 1
            : 0,
  )

  const groups = new Map<string, SovereignLedgerEntry[]>()
  for (const entry of normalized) {
    const key = `${entry.ledger}::${entry.currency}`
    let bucket = groups.get(key)
    if (!bucket) {
      bucket = []
      groups.set(key, bucket)
    }
    bucket.push(entry)
  }

  const checksums: LedgerChecksumSummary[] = []
  for (const key of [...groups.keys()].sort()) {
    const bucket = groups.get(key)!
    let totalDebitMinor = 0n
    let totalCreditMinor = 0n
    for (const entry of bucket) {
      totalDebitMinor += entry.debitMinor
      totalCreditMinor += entry.creditMinor
    }
    const first = bucket[0]!
    checksums.push({
      ledger: first.ledger,
      currency: first.currency,
      entryCount: bucket.length,
      totalDebitMinor,
      totalCreditMinor,
      netBalanceMinor: totalDebitMinor - totalCreditMinor,
      digest: sha256Canonical(bucket),
    })
  }

  return { sortedEntries: normalized, checksums }
}

function computeCollectionChecksums(collections: readonly SovereignEntityCollection[]): {
  readonly sortedCollections: readonly SovereignEntityCollection[]
  readonly checksums: readonly CollectionChecksumSummary[]
} {
  const seenEntities = new Set<SyncEntityKind>()
  const normalized: SovereignEntityCollection[] = []

  for (const collection of collections) {
    const entity = assertValidEntity(collection.entity)
    if (seenEntities.has(entity)) {
      throw new SyncError('INVALID_BUNDLE', `Duplicate entity collection "${entity}" in switchback export`)
    }
    seenEntities.add(entity)
    normalized.push({
      entity,
      records: collection.records.map((record) => cloneSyncValue(record)),
    })
  }

  normalized.sort((a, b) => (a.entity < b.entity ? -1 : a.entity > b.entity ? 1 : 0))

  const checksums: CollectionChecksumSummary[] = normalized.map((collection) => ({
    entity: collection.entity,
    recordCount: collection.records.length,
    digest: sha256Canonical(collection.records),
  }))

  return { sortedCollections: normalized, checksums }
}

function recomputeEgressReportDigest(report: ZeroEgressVerificationReport): string {
  return sha256Canonical({
    compliant: report.compliant,
    residencyCountryCode: report.residencyCountryCode,
    checkedCount: report.checkedCount,
    allowedCount: report.allowedCount,
    violations: report.violations,
    checkedAtMs: report.checkedAtMs,
  })
}

function computeManifestDigest(manifest: Omit<SovereignSwitchbackManifest, 'manifestDigest'>): string {
  return sha256Canonical(manifest)
}

/**
 * Builds a tamper-evident PDPL 2026 local switchback export bundle with exact BigInt
 * ledger totals and SHA-256 manifest proofs. Refuses to build if zero-egress failed.
 */
export function buildSwitchbackBundle(input: SovereignSwitchbackInput): SovereignSwitchbackBundle {
  const bundleId = assertNonEmpty(input.bundleId, 'bundleId', 'INVALID_BUNDLE')
  const scope = assertValidScope(input.scope)
  const country = assertNonEmpty(input.residencyCountryCode, 'residencyCountryCode', 'INVALID_BUNDLE').toUpperCase()
  const exportedAtMs = assertSafeNonNegativeInt(input.exportedAtMs, 'exportedAtMs', 'INVALID_BUNDLE')

  const egressDigest = recomputeEgressReportDigest(input.egressReport)
  if (!input.egressReport.compliant || input.egressReport.reportDigest !== egressDigest) {
    throw new SyncError(
      'UNAUTHORIZED_EGRESS',
      'Cannot build sovereign switchback bundle without a valid, compliant zero-egress verification report',
    )
  }
  if (input.egressReport.residencyCountryCode !== country) {
    throw new SyncError(
      'RESIDENCY_MISMATCH',
      `Egress report country "${input.egressReport.residencyCountryCode}" does not match export country "${country}"`,
    )
  }

  const { sortedEntries, checksums: ledgerChecksums } = computeLedgerChecksums(input.ledgers)
  const { sortedCollections, checksums: collectionChecksums } = computeCollectionChecksums(input.collections)

  const payloadDigest = sha256Canonical({
    ledgers: sortedEntries,
    collections: sortedCollections,
  })

  const manifestBody: Omit<SovereignSwitchbackManifest, 'manifestDigest'> = {
    formatVersion: 'pdpl-switchback/1',
    bundleId,
    scope,
    residencyCountryCode: country,
    exportedAtMs,
    egressReportDigest: input.egressReport.reportDigest,
    ledgerChecksums,
    collectionChecksums,
    payloadDigest,
  }

  const manifest: SovereignSwitchbackManifest = {
    ...manifestBody,
    manifestDigest: computeManifestDigest(manifestBody),
  }

  return {
    manifest,
    egressReport: cloneSyncValue(input.egressReport),
    ledgers: sortedEntries,
    collections: sortedCollections,
  }
}

export function serializeSwitchbackBundle(bundle: SovereignSwitchbackBundle): string {
  return serializeJsonWithBigInt(bundle)
}

export function parseSwitchbackBundle(rawJson: string): SovereignSwitchbackBundle {
  let parsed: unknown
  try {
    parsed = parseJsonWithBigInt(rawJson)
  } catch (err) {
    throw new SyncError(
      'INVALID_BUNDLE',
      `Failed to parse switchback bundle JSON: ${err instanceof Error ? err.message : String(err)}`,
    )
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new SyncError('INVALID_BUNDLE', 'Switchback bundle must be a JSON object')
  }
  const candidate = parsed as Partial<SovereignSwitchbackBundle>
  if (!candidate.manifest || !candidate.egressReport || !Array.isArray(candidate.ledgers) || !Array.isArray(candidate.collections)) {
    throw new SyncError('INVALID_BUNDLE', 'Switchback bundle is missing required sections (manifest, egressReport, ledgers, collections)')
  }
  return candidate as SovereignSwitchbackBundle
}

/**
 * Verifies manifest SHA-256 integrity, zero-egress compliance, and exact 0-minor-unit
 * BigInt parity against both the bundle's manifest and optional external source ledger totals.
 */
export function verifySwitchbackBundle(
  bundle: SovereignSwitchbackBundle,
  expectedTotals?: readonly ExpectedLedgerTotal[],
): SwitchbackVerificationResult {
  const errors: string[] = []
  let manifestVerified = true
  let egressVerified = true
  let zeroMinorUnitDrift = true
  const ledgerDeltas: LedgerDriftDelta[] = []

  if (bundle.manifest.formatVersion !== 'pdpl-switchback/1') {
    manifestVerified = false
    errors.push(`Unsupported switchback formatVersion "${String(bundle.manifest.formatVersion)}"`)
  }

  const recomputedEgress = recomputeEgressReportDigest(bundle.egressReport)
  if (!bundle.egressReport.compliant) {
    egressVerified = false
    errors.push('Egress report is non-compliant')
  }
  if (bundle.egressReport.reportDigest !== recomputedEgress) {
    egressVerified = false
    manifestVerified = false
    errors.push('Egress report digest mismatch')
  }
  if (bundle.manifest.egressReportDigest !== bundle.egressReport.reportDigest) {
    egressVerified = false
    manifestVerified = false
    errors.push('Manifest egressReportDigest does not match embedded egressReport')
  }

  let computedLedgers: readonly LedgerChecksumSummary[] = []
  let sortedEntries: readonly SovereignLedgerEntry[] = []
  let sortedCollections: readonly SovereignEntityCollection[] = []
  let computedCollections: readonly CollectionChecksumSummary[] = []

  try {
    const ledgerRes = computeLedgerChecksums(bundle.ledgers)
    sortedEntries = ledgerRes.sortedEntries
    computedLedgers = ledgerRes.checksums
    const colRes = computeCollectionChecksums(bundle.collections)
    sortedCollections = colRes.sortedCollections
    computedCollections = colRes.checksums
  } catch (err) {
    manifestVerified = false
    zeroMinorUnitDrift = false
    errors.push(err instanceof Error ? err.message : String(err))
  }

  // Compare computed ledger checksums against manifest ledgerChecksums
  const manifestByKey = new Map(bundle.manifest.ledgerChecksums.map((item) => [`${item.ledger}::${item.currency}`, item]))
  const computedByKey = new Map(computedLedgers.map((item) => [`${item.ledger}::${item.currency}`, item]))
  const allLedgerKeys = [...new Set([...manifestByKey.keys(), ...computedByKey.keys()])].sort()

  for (const key of allLedgerKeys) {
    const declared = manifestByKey.get(key)
    const actual = computedByKey.get(key)
    if (!declared || !actual) {
      manifestVerified = false
      zeroMinorUnitDrift = false
      const [ledger = key, currency = ''] = key.split('::')
      ledgerDeltas.push({
        ledger,
        currency,
        entryCountDelta: (actual?.entryCount ?? 0) - (declared?.entryCount ?? 0),
        debitDriftMinor: (actual?.totalDebitMinor ?? 0n) - (declared?.totalDebitMinor ?? 0n),
        creditDriftMinor: (actual?.totalCreditMinor ?? 0n) - (declared?.totalCreditMinor ?? 0n),
        netDriftMinor: (actual?.netBalanceMinor ?? 0n) - (declared?.netBalanceMinor ?? 0n),
      })
      errors.push(`Ledger "${key}" presence mismatch between manifest and payload`)
      continue
    }

    const debitDrift = actual.totalDebitMinor - declared.totalDebitMinor
    const creditDrift = actual.totalCreditMinor - declared.totalCreditMinor
    const netDrift = actual.netBalanceMinor - declared.netBalanceMinor
    const countDelta = actual.entryCount - declared.entryCount

    if (debitDrift !== 0n || creditDrift !== 0n || netDrift !== 0n || countDelta !== 0) {
      zeroMinorUnitDrift = false
      manifestVerified = false
      ledgerDeltas.push({
        ledger: actual.ledger,
        currency: actual.currency,
        entryCountDelta: countDelta,
        debitDriftMinor: debitDrift,
        creditDriftMinor: creditDrift,
        netDriftMinor: netDrift,
      })
      errors.push(
        `BigInt drift detected in ledger "${key}": debitDrift=${debitDrift}n, creditDrift=${creditDrift}n, netDrift=${netDrift}n`,
      )
    }

    if (actual.digest !== declared.digest) {
      manifestVerified = false
      errors.push(`Ledger "${key}" SHA-256 digest mismatch`)
    }
  }

  // Verify entity collection checksums
  if (sha256Canonical(computedCollections) !== sha256Canonical(bundle.manifest.collectionChecksums)) {
    manifestVerified = false
    errors.push('Entity collection checksums do not match manifest')
  }

  // Verify top-level payload digest and manifest digest
  const recomputedPayloadDigest = sha256Canonical({
    ledgers: sortedEntries,
    collections: sortedCollections,
  })
  if (bundle.manifest.payloadDigest !== recomputedPayloadDigest) {
    manifestVerified = false
    errors.push('Payload SHA-256 digest mismatch')
  }

  const { manifestDigest, ...manifestWithoutDigest } = bundle.manifest
  const recomputedManifestDigest = computeManifestDigest(manifestWithoutDigest)
  if (!SHA256_HEX_RE.test(manifestDigest) || manifestDigest !== recomputedManifestDigest) {
    manifestVerified = false
    errors.push('Manifest SHA-256 digest mismatch')
  }

  // Optional external source totals check (proving 0-minor-unit drift across switchback export/import)
  if (expectedTotals) {
    const expectedByKey = new Map(expectedTotals.map((t) => [`${t.ledger}::${t.currency.toUpperCase()}`, t]))
    const keys = [...new Set([...expectedByKey.keys(), ...computedByKey.keys()])].sort()
    for (const key of keys) {
      const exp = expectedByKey.get(key)
      const act = computedByKey.get(key)
      const debitDrift = (act?.totalDebitMinor ?? 0n) - (exp?.totalDebitMinor ?? 0n)
      const creditDrift = (act?.totalCreditMinor ?? 0n) - (exp?.totalCreditMinor ?? 0n)
      const netDrift = (act?.netBalanceMinor ?? 0n) - (exp?.netBalanceMinor ?? 0n)
      const countDelta = (act?.entryCount ?? 0) - (exp?.entryCount ?? 0)
      if (debitDrift !== 0n || creditDrift !== 0n || netDrift !== 0n || countDelta !== 0) {
        zeroMinorUnitDrift = false
        const [ledger = key, currency = ''] = key.split('::')
        ledgerDeltas.push({
          ledger,
          currency,
          entryCountDelta: countDelta,
          debitDriftMinor: debitDrift,
          creditDriftMinor: creditDrift,
          netDriftMinor: netDrift,
        })
        errors.push(
          `Switchback ledger "${key}" drifted from source totals: debitDrift=${debitDrift}n, creditDrift=${creditDrift}n, netDrift=${netDrift}n`,
        )
      }
    }
  }

  return {
    valid: manifestVerified && egressVerified && zeroMinorUnitDrift && errors.length === 0,
    zeroMinorUnitDrift,
    manifestVerified,
    egressVerified,
    computedLedgers,
    ledgerDeltas,
    errors,
  }
}

export interface SwitchbackImportOptions {
  readonly expectedResidencyCountryCode?: string
  readonly expectedTotals?: readonly ExpectedLedgerTotal[]
}

export interface SwitchbackImportResult {
  readonly bundleId: string
  readonly scope: SyncScope
  readonly residencyCountryCode: string
  readonly ledgers: readonly SovereignLedgerEntry[]
  readonly collections: readonly SovereignEntityCollection[]
  readonly ledgerChecksums: readonly LedgerChecksumSummary[]
  readonly verification: SwitchbackVerificationResult
}

/**
 * Fail-closed local switchback importer: parses (if JSON string), verifies zero-egress compliance,
 * SHA-256 manifest, residency country lock, and 0-minor-unit BigInt ledger fidelity before restoring.
 */
export function importSwitchbackBundle(
  input: string | SovereignSwitchbackBundle,
  options: SwitchbackImportOptions = {},
): SwitchbackImportResult {
  const bundle = typeof input === 'string' ? parseSwitchbackBundle(input) : cloneSyncValue(input)

  if (options.expectedResidencyCountryCode) {
    const expectedCountry = assertNonEmpty(
      options.expectedResidencyCountryCode,
      'expectedResidencyCountryCode',
    ).toUpperCase()
    if (bundle.manifest.residencyCountryCode !== expectedCountry) {
      throw new SyncError(
        'RESIDENCY_MISMATCH',
        `Refusing switchback import for residency "${bundle.manifest.residencyCountryCode}" into "${expectedCountry}" runtime`,
      )
    }
  }

  const verification = verifySwitchbackBundle(bundle, options.expectedTotals)
  if (!verification.valid) {
    const code = !verification.egressVerified
      ? 'UNAUTHORIZED_EGRESS'
      : !verification.zeroMinorUnitDrift
        ? 'LEDGER_DRIFT'
        : 'MANIFEST_MISMATCH'
    throw new SyncError(code, `Switchback import refused: ${verification.errors.join('; ')}`)
  }

  return {
    bundleId: bundle.manifest.bundleId,
    scope: cloneSyncValue(bundle.manifest.scope),
    residencyCountryCode: bundle.manifest.residencyCountryCode,
    ledgers: cloneSyncValue(bundle.ledgers),
    collections: cloneSyncValue(bundle.collections),
    ledgerChecksums: cloneSyncValue(verification.computedLedgers),
    verification,
  }
}
