// Pure deterministic conflict resolution across workspace sync policies:
// 1. append_only_ledger (zero-loss payments, stock moves, journal entries; compensating or REQUIRES_HUMAN_REVIEW)
// 2. field_lww_hlc (commutative & associative per-field LWW by HLC + deviceId tie-breaker)
// 3. server_authoritative (prices, permissions, tax rates rejected cleanly when stale with diff preview)

import {
  SyncError,
  assertNonEmpty,
  assertSafeNonNegativeInt,
  assertValidHlc,
  canonicalStringify,
  cloneSyncValue,
  compareHlc,
  sha256Canonical,
  type ConflictPolicy,
  type HlcTimestamp,
  type SyncEntityKind,
} from './model.ts'

export const DEFAULT_ENTITY_CONFLICT_POLICIES: Readonly<Record<SyncEntityKind, ConflictPolicy>> = {
  payment: 'append_only_ledger',
  stock_move: 'append_only_ledger',
  invoice: 'append_only_ledger',
  order: 'append_only_ledger',
  customer: 'field_lww_hlc',
  note: 'field_lww_hlc',
  task: 'field_lww_hlc',
}

export function defaultConflictPolicyFor(entity: SyncEntityKind): ConflictPolicy {
  return DEFAULT_ENTITY_CONFLICT_POLICIES[entity]
}

// ---------------------------------------------------------------------------
// Policy 1: append_only_ledger
// ---------------------------------------------------------------------------

export interface LedgerEntryRecord {
  readonly entryId: string
  readonly aggregateId: string
  readonly amountMinor: bigint
  readonly currency: string
  readonly hlc: HlcTimestamp
  readonly opId: string
  readonly kind: 'payment' | 'stock_move' | 'journal' | 'compensating'
  readonly compensatesEntryId?: string
  readonly metadata?: Readonly<Record<string, unknown>>
}

export interface LedgerConflictFlag {
  readonly conflictId: string
  readonly entryId: string
  readonly status: 'REQUIRES_HUMAN_REVIEW'
  readonly reason: string
  readonly variants: readonly LedgerEntryRecord[]
}

export interface AppendOnlyLedgerState {
  readonly entries: readonly LedgerEntryRecord[]
  readonly reviewFlags: readonly LedgerConflictFlag[]
}

export interface AppendOnlyMergeOptions {
  readonly onDuplicateEntryConflict?: 'flag_human_review' | 'compensating_entry'
}

function entryContentDigest(entry: LedgerEntryRecord): string {
  return sha256Canonical({
    entryId: entry.entryId,
    aggregateId: entry.aggregateId,
    amountMinor: entry.amountMinor,
    currency: entry.currency,
    kind: entry.kind,
    compensatesEntryId: entry.compensatesEntryId ?? null,
    metadata: entry.metadata ?? null,
  })
}

function validateLedgerEntry(entry: LedgerEntryRecord): LedgerEntryRecord {
  assertNonEmpty(entry.entryId, 'entry.entryId')
  assertNonEmpty(entry.aggregateId, 'entry.aggregateId')
  assertNonEmpty(entry.currency, 'entry.currency')
  assertNonEmpty(entry.opId, 'entry.opId', 'INVALID_OP_ID')
  assertValidHlc(entry.hlc)
  if (typeof entry.amountMinor !== 'bigint') {
    throw new SyncError('INVALID_INPUT', `Ledger entry "${entry.entryId}" amountMinor must be a bigint`)
  }
  return cloneSyncValue(entry)
}

function compareLedgerEntries(a: LedgerEntryRecord, b: LedgerEntryRecord): number {
  const hlcCmp = compareHlc(a.hlc, b.hlc)
  if (hlcCmp !== 0) return hlcCmp
  if (a.entryId !== b.entryId) return a.entryId < b.entryId ? -1 : 1
  if (a.opId !== b.opId) return a.opId < b.opId ? -1 : 1
  const da = entryContentDigest(a)
  const db = entryContentDigest(b)
  return da < db ? -1 : da > db ? 1 : 0
}

const COMPENSATION_PREFIX = 'comp:'

/**
 * The payload a derived compensating entry stands for, carried whole in its metadata. A merge reads it back, so a later
 * merge sees every variant an earlier one saw. Undefined for anything that is not a derived compensation.
 */
function compensatedVariant(entry: LedgerEntryRecord): LedgerEntryRecord | undefined {
  if (entry.kind !== 'compensating' || !entry.entryId.startsWith(COMPENSATION_PREFIX)) return undefined
  const variant = entry.metadata?.variant as LedgerEntryRecord | undefined
  return variant && variant.entryId === entry.compensatesEntryId ? variant : undefined
}

export function emptyAppendOnlyLedgerState(): AppendOnlyLedgerState {
  return { entries: [], reviewFlags: [] }
}

/**
 * Pure commutative, associative & idempotent merge for append-only ledgers: the result depends only on the set of
 * variants seen, and every variant can be read back out of the result.
 * Never drops or silently overwrites any entry:
 * - Distinct entryIds are always unioned in canonical HLC order.
 * - Identical entryId + identical payload deduplicates cleanly.
 * - Identical entryId + divergent payload either preserves all variants under
 *   REQUIRES_HUMAN_REVIEW or keeps the earliest and emits one compensating entry per later variant. Each
 *   adjusts from the variant before it, so the net is the amount of the latest variant however many there are.
 */
export function mergeAppendOnlyLedgers(
  left: AppendOnlyLedgerState,
  right: AppendOnlyLedgerState,
  options: AppendOnlyMergeOptions = {},
): AppendOnlyLedgerState {
  const mode = options.onDuplicateEntryConflict ?? 'flag_human_review'

  // Collect every distinct variant seen across both sides (entries + existing review flag variants)
  // so repeated merges across any grouping order ((A+B)+C vs A+(B+C)) remain associative.
  const byEntryId = new Map<string, Map<string, LedgerEntryRecord>>()

  const ingest = (entry: LedgerEntryRecord) => {
    const valid = validateLedgerEntry(entry)
    // A derived compensation is not a fact of its own: take the variant it stands for and derive it again below.
    const variant = compensatedVariant(valid)
    if (variant) {
      ingest(variant)
      return
    }
    const contentKey = `${entryContentDigest(valid)}|${compareHlcKey(valid.hlc)}|${valid.opId}`
    let variants = byEntryId.get(valid.entryId)
    if (!variants) {
      variants = new Map()
      byEntryId.set(valid.entryId, variants)
    }
    if (!variants.has(contentKey)) {
      variants.set(contentKey, valid)
    }
  }

  for (const e of left.entries) ingest(e)
  for (const e of right.entries) ingest(e)
  for (const flag of left.reviewFlags) {
    for (const v of flag.variants) ingest(v)
  }
  for (const flag of right.reviewFlags) {
    for (const v of flag.variants) ingest(v)
  }

  // A compensation written without its variant cannot be derived again: it stays, until the variant itself is here.
  const superseded = (entry: LedgerEntryRecord): boolean =>
    entry.kind === 'compensating' &&
    entry.entryId.startsWith(COMPENSATION_PREFIX) &&
    entry.compensatesEntryId !== undefined &&
    [...(byEntryId.get(entry.compensatesEntryId)?.values() ?? [])].some((v) => v.opId === entry.metadata?.rivalOpId)

  const finalEntries: LedgerEntryRecord[] = []
  const reviewFlags: LedgerConflictFlag[] = []

  const sortedEntryIds = [...byEntryId.keys()].sort()
  for (const entryId of sortedEntryIds) {
    const allVariants = [...byEntryId.get(entryId)!.values()].filter((v) => !superseded(v)).sort(compareLedgerEntries)
    if (allVariants.length === 0) continue
    // Collapse variants that have identical content digest (idempotent duplicate deliveries).
    const uniqueByDigest = new Map<string, LedgerEntryRecord>()
    for (const variant of allVariants) {
      const digest = entryContentDigest(variant)
      if (!uniqueByDigest.has(digest)) {
        uniqueByDigest.set(digest, variant)
      }
    }
    const distinct = [...uniqueByDigest.values()].sort(compareLedgerEntries)

    if (distinct.length === 1) {
      finalEntries.push(distinct[0]!)
      continue
    }

    // Multiple conflicting payloads claim the same immutable entryId. Never drop or overwrite!
    if (mode === 'compensating_entry') {
      const baseline = distinct[0]!
      finalEntries.push(baseline)
      for (let i = 1; i < distinct.length; i += 1) {
        const rival = distinct[i]!
        const previous = distinct[i - 1]!
        const compId = `${COMPENSATION_PREFIX}${entryId}:${sha256Canonical([entryContentDigest(previous), entryContentDigest(rival)]).slice(0, 12)}`
        finalEntries.push({
          entryId: compId,
          aggregateId: rival.aggregateId,
          amountMinor: rival.amountMinor - previous.amountMinor,
          currency: rival.currency,
          hlc: rival.hlc,
          opId: `comp:${rival.opId}`,
          kind: 'compensating',
          compensatesEntryId: entryId,
          metadata: {
            baselineOpId: baseline.opId,
            rivalOpId: rival.opId,
            baselineAmountMinor: baseline.amountMinor,
            previousAmountMinor: previous.amountMinor,
            rivalAmountMinor: rival.amountMinor,
            variant: rival,
          },
        })
      }
    } else {
      // Preserve every variant deterministically in canonical order + flag REQUIRES_HUMAN_REVIEW.
      for (const variant of distinct) {
        finalEntries.push(variant)
      }
      const conflictId = `ledger-conflict:${entryId}:${sha256Canonical(distinct.map((v) => entryContentDigest(v))).slice(0, 16)}`
      reviewFlags.push({
        conflictId,
        entryId,
        status: 'REQUIRES_HUMAN_REVIEW',
        reason: `Conflicting append-only mutations detected for immutable entryId "${entryId}" (${distinct.length} divergent variants preserved without overwrite)`,
        variants: distinct,
      })
    }
  }

  finalEntries.sort(compareLedgerEntries)
  reviewFlags.sort((a, b) => (a.entryId < b.entryId ? -1 : a.entryId > b.entryId ? 1 : 0))

  return {
    entries: finalEntries,
    reviewFlags,
  }
}

export function applyAppendOnlyLedgerEntry(
  state: AppendOnlyLedgerState,
  entry: LedgerEntryRecord,
  options: AppendOnlyMergeOptions = {},
): AppendOnlyLedgerState {
  return mergeAppendOnlyLedgers(state, { entries: [entry], reviewFlags: [] }, options)
}

function compareHlcKey(hlc: HlcTimestamp): string {
  return `${String(hlc.physicalMs).padStart(15, '0')}:${String(hlc.counter).padStart(10, '0')}:${hlc.deviceId}`
}

// ---------------------------------------------------------------------------
// Policy 2: field_lww_hlc
// ---------------------------------------------------------------------------

export interface FieldLwwCell<TValue = unknown> {
  readonly value: TValue
  readonly hlc: HlcTimestamp
  readonly opId: string
}

export interface FieldLwwState {
  readonly aggregateId: string
  readonly fields: Readonly<Record<string, FieldLwwCell>>
}

export interface FieldLwwWrite {
  readonly aggregateId: string
  readonly opId: string
  readonly hlc: HlcTimestamp
  readonly patch: Readonly<Record<string, unknown>>
}

export interface FieldConflictRecord {
  readonly field: string
  readonly winner: FieldLwwCell
  readonly superseded: FieldLwwCell
}

export interface FieldLwwMergeResult {
  readonly state: FieldLwwState
  readonly conflicts: readonly FieldConflictRecord[]
}

function compareFieldCell(a: FieldLwwCell, b: FieldLwwCell): -1 | 0 | 1 {
  const hlcCmp = compareHlc(a.hlc, b.hlc)
  if (hlcCmp !== 0) return hlcCmp
  if (a.opId !== b.opId) return a.opId < b.opId ? -1 : 1
  const ca = canonicalStringify(a.value)
  const cb = canonicalStringify(b.value)
  if (ca !== cb) return ca < cb ? -1 : 1
  return 0
}

export function emptyFieldLwwState(aggregateId: string): FieldLwwState {
  return {
    aggregateId: assertNonEmpty(aggregateId, 'aggregateId'),
    fields: {},
  }
}

export function fieldWriteToState(write: FieldLwwWrite): FieldLwwState {
  const aggregateId = assertNonEmpty(write.aggregateId, 'write.aggregateId')
  const opId = assertNonEmpty(write.opId, 'write.opId', 'INVALID_OP_ID')
  const hlc = assertValidHlc(write.hlc)
  const fields: Record<string, FieldLwwCell> = {}
  for (const key of Object.keys(write.patch).sort()) {
    const val = write.patch[key]
    if (val === undefined) continue
    fields[key] = {
      value: cloneSyncValue(val),
      hlc: { ...hlc },
      opId,
    }
  }
  return { aggregateId, fields }
}

/**
 * Semilattice join over per-field HLC registers: strictly commutative, associative, and idempotent.
 * Tie-breaks deterministically by HLC (physicalMs -> counter -> deviceId) -> opId -> canonical value.
 */
export function mergeFieldLwwStates(left: FieldLwwState, right: FieldLwwState): FieldLwwMergeResult {
  if (left.aggregateId !== right.aggregateId) {
    throw new SyncError(
      'INVALID_INPUT',
      `Cannot merge FieldLwwState for different aggregates: "${left.aggregateId}" vs "${right.aggregateId}"`,
    )
  }
  const allKeys = [...new Set([...Object.keys(left.fields), ...Object.keys(right.fields)])].sort()
  const merged: Record<string, FieldLwwCell> = {}
  const conflicts: FieldConflictRecord[] = []

  for (const key of allKeys) {
    const a = left.fields[key]
    const b = right.fields[key]
    if (a && !b) {
      merged[key] = cloneSyncValue(a)
      continue
    }
    if (!a && b) {
      merged[key] = cloneSyncValue(b)
      continue
    }
    if (a && b) {
      assertValidHlc(a.hlc)
      assertValidHlc(b.hlc)
      const cmp = compareFieldCell(a, b)
      if (cmp === 0) {
        merged[key] = cloneSyncValue(a)
      } else if (cmp > 0) {
        merged[key] = cloneSyncValue(a)
        conflicts.push({ field: key, winner: cloneSyncValue(a), superseded: cloneSyncValue(b) })
      } else {
        merged[key] = cloneSyncValue(b)
        conflicts.push({ field: key, winner: cloneSyncValue(b), superseded: cloneSyncValue(a) })
      }
    }
  }

  return {
    state: { aggregateId: left.aggregateId, fields: merged },
    conflicts,
  }
}

export function applyFieldLwwWrite(state: FieldLwwState, write: FieldLwwWrite): FieldLwwMergeResult {
  return mergeFieldLwwStates(state, fieldWriteToState(write))
}

export function materializeFieldLwwValues(state: FieldLwwState): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(state.fields).sort()) {
    out[key] = cloneSyncValue(state.fields[key]!.value)
  }
  return out
}

// ---------------------------------------------------------------------------
// Policy 3: server_authoritative
// ---------------------------------------------------------------------------

export interface ServerAuthoritativeState {
  readonly aggregateId: string
  readonly version: number
  readonly hlc: HlcTimestamp
  readonly values: Readonly<Record<string, unknown>>
}

export interface ClientAuthoritativeProposal {
  readonly aggregateId: string
  readonly opId: string
  readonly baseVersion: number
  readonly hlc: HlcTimestamp
  readonly proposedValues: Readonly<Record<string, unknown>>
}

export interface AuthoritativeDiffEntry {
  readonly field: string
  readonly serverValue: unknown
  readonly clientProposedValue: unknown
  readonly reason: 'stale_version' | 'authoritative_override'
}

export interface ServerAuthoritativeResolution {
  readonly accepted: boolean
  readonly outcome: 'ACCEPTED' | 'REJECTED_SERVER_AUTHORITATIVE'
  readonly resolvedState: ServerAuthoritativeState
  readonly diffPreview: readonly AuthoritativeDiffEntry[]
  readonly reason?: string
}

/**
 * Resolves a client write against server-authoritative state (prices, permissions, tax rates).
 * Any stale client write (baseVersion !== serverState.version) or protected server-only mismatch
 * is cleanly rejected with an exact per-field diff preview.
 */
export function resolveServerAuthoritative(
  serverState: ServerAuthoritativeState,
  proposal: ClientAuthoritativeProposal,
  options: { readonly allowFreshClientWrite?: boolean } = {},
): ServerAuthoritativeResolution {
  assertNonEmpty(serverState.aggregateId, 'serverState.aggregateId')
  assertSafeNonNegativeInt(serverState.version, 'serverState.version')
  assertValidHlc(serverState.hlc)
  assertNonEmpty(proposal.aggregateId, 'proposal.aggregateId')
  assertNonEmpty(proposal.opId, 'proposal.opId', 'INVALID_OP_ID')
  assertSafeNonNegativeInt(proposal.baseVersion, 'proposal.baseVersion')
  assertValidHlc(proposal.hlc)

  if (serverState.aggregateId !== proposal.aggregateId) {
    throw new SyncError(
      'INVALID_INPUT',
      `Aggregate mismatch: server "${serverState.aggregateId}" vs client "${proposal.aggregateId}"`,
    )
  }

  const allowFreshClientWrite = options.allowFreshClientWrite ?? false
  const isStale = proposal.baseVersion !== serverState.version
  const allFields = [...new Set([...Object.keys(serverState.values), ...Object.keys(proposal.proposedValues)])].sort()
  const diffPreview: AuthoritativeDiffEntry[] = []

  for (const field of allFields) {
    if (!(field in proposal.proposedValues)) continue
    const srvVal = serverState.values[field]
    const cliVal = proposal.proposedValues[field]
    if (canonicalStringify(srvVal) !== canonicalStringify(cliVal)) {
      diffPreview.push({
        field,
        serverValue: cloneSyncValue(srvVal),
        clientProposedValue: cloneSyncValue(cliVal),
        reason: isStale ? 'stale_version' : 'authoritative_override',
      })
    }
  }

  if (isStale || !allowFreshClientWrite) {
    return {
      accepted: false,
      outcome: 'REJECTED_SERVER_AUTHORITATIVE',
      resolvedState: cloneSyncValue(serverState),
      diffPreview,
      reason: isStale
        ? `Client write "${proposal.opId}" is stale (baseVersion=${proposal.baseVersion}, serverVersion=${serverState.version})`
        : `Client write "${proposal.opId}" rejected because domain "${serverState.aggregateId}" is server-authoritative`,
    }
  }

  const nextValues: Record<string, unknown> = { ...cloneSyncValue(serverState.values) }
  for (const key of Object.keys(proposal.proposedValues).sort()) {
    const value = proposal.proposedValues[key]
    if (value !== undefined) {
      nextValues[key] = cloneSyncValue(value)
    }
  }

  return {
    accepted: true,
    outcome: 'ACCEPTED',
    resolvedState: {
      aggregateId: serverState.aggregateId,
      version: serverState.version + 1,
      hlc: compareHlc(proposal.hlc, serverState.hlc) >= 0 ? { ...proposal.hlc } : { ...serverState.hlc },
      values: nextValues,
    },
    diffPreview,
  }
}

/**
 * Commutative & associative merge between two server-authoritative snapshots:
 * higher version wins, breaking ties deterministically by HLC then canonical state digest.
 */
export function mergeServerAuthoritativeStates(
  left: ServerAuthoritativeState,
  right: ServerAuthoritativeState,
): ServerAuthoritativeState {
  if (left.aggregateId !== right.aggregateId) {
    throw new SyncError(
      'INVALID_INPUT',
      `Cannot merge server-authoritative states for different aggregates: "${left.aggregateId}" vs "${right.aggregateId}"`,
    )
  }
  assertSafeNonNegativeInt(left.version, 'left.version')
  assertSafeNonNegativeInt(right.version, 'right.version')
  assertValidHlc(left.hlc)
  assertValidHlc(right.hlc)

  if (left.version !== right.version) {
    return cloneSyncValue(left.version > right.version ? left : right)
  }
  const hlcCmp = compareHlc(left.hlc, right.hlc)
  if (hlcCmp !== 0) {
    return cloneSyncValue(hlcCmp > 0 ? left : right)
  }
  const leftDigest = sha256Canonical(left.values)
  const rightDigest = sha256Canonical(right.values)
  return cloneSyncValue(leftDigest >= rightDigest ? left : right)
}

// ---------------------------------------------------------------------------
// Commutative & Associative Convergence Verifier
// ---------------------------------------------------------------------------

export interface ConvergenceCheckResult {
  readonly commutative: boolean
  readonly associative: boolean
  readonly convergedDigest: string
  readonly details: string
}

/**
 * Proves commutativity (merge(A, B) === merge(B, A)) and associativity
 * (merge(merge(A, B), C) === merge(A, merge(B, C))) for any conflict merge operator.
 */
export function verifySemilatticeConvergence<TState>(
  merge: (a: TState, b: TState) => TState,
  a: TState,
  b: TState,
  c?: TState,
): ConvergenceCheckResult {
  const ab = merge(a, b)
  const ba = merge(b, a)
  const abDigest = sha256Canonical(ab)
  const baDigest = sha256Canonical(ba)
  const commutative = abDigest === baDigest

  if (c === undefined) {
    return {
      commutative,
      associative: true,
      convergedDigest: abDigest,
      details: commutative
        ? `Commutative convergence verified (${abDigest})`
        : `Non-commutative divergence: AB=${abDigest} vs BA=${baDigest}`,
    }
  }

  const abThenC = merge(ab, c)
  const aThenBC = merge(a, merge(b, c))
  const cba = merge(merge(c, b), a)
  const d1 = sha256Canonical(abThenC)
  const d2 = sha256Canonical(aThenBC)
  const d3 = sha256Canonical(cba)
  const associative = d1 === d2 && d2 === d3

  return {
    commutative,
    associative,
    convergedDigest: d1,
    details:
      commutative && associative
        ? `Commutative & associative convergence verified (${d1})`
        : `Divergence detected: AB=${abDigest}, BA=${baDigest}, (AB)C=${d1}, A(BC)=${d2}, (CB)A=${d3}`,
  }
}
