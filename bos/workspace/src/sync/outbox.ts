// Pure, storage-adapter-agnostic workspace-wide offline mutation outbox with monotonic HLC,
// idempotency keys, SHA-256 payload digest binding, deterministic backoff, dead-letter quarantine,
// and strict FIFO per-aggregate ordering.

import {
  SHA256_HEX_RE,
  SyncError,
  aggregateKeyOf,
  assertNonEmpty,
  assertSafeNonNegativeInt,
  assertValidEntity,
  assertValidHlc,
  assertValidOperation,
  assertValidScope,
  cloneSyncValue,
  computeIdempotencyKey,
  parseJsonWithBigInt,
  receiveHlc,
  serializeJsonWithBigInt,
  sha256Canonical,
  tickHlc,
  type BrowserStorageAdapter,
  type HlcTimestamp,
  type OutboxMutation,
  type SyncAckReceipt,
  type SyncMutationInput,
  type SyncOutboxStore,
  type SyncRetryPolicy,
} from './model.ts'

export const DEFAULT_SYNC_RETRY_POLICY: SyncRetryPolicy = {
  baseDelayMs: 1_000,
  multiplier: 2,
  maxDelayMs: 60_000,
  maxRetries: 5,
}

export function validateSyncRetryPolicy(policy: SyncRetryPolicy): SyncRetryPolicy {
  const baseDelayMs = assertSafeNonNegativeInt(policy.baseDelayMs, 'retryPolicy.baseDelayMs', 'INVALID_RETRY_POLICY')
  if (baseDelayMs < 1) {
    throw new SyncError('INVALID_RETRY_POLICY', 'retryPolicy.baseDelayMs must be >= 1')
  }
  const maxDelayMs = assertSafeNonNegativeInt(policy.maxDelayMs, 'retryPolicy.maxDelayMs', 'INVALID_RETRY_POLICY')
  if (maxDelayMs < baseDelayMs) {
    throw new SyncError('INVALID_RETRY_POLICY', 'retryPolicy.maxDelayMs must be >= baseDelayMs')
  }
  if (typeof policy.multiplier !== 'number' || !Number.isFinite(policy.multiplier) || policy.multiplier < 1) {
    throw new SyncError('INVALID_RETRY_POLICY', 'retryPolicy.multiplier must be a finite number >= 1')
  }
  const maxRetries = assertSafeNonNegativeInt(policy.maxRetries, 'retryPolicy.maxRetries', 'INVALID_RETRY_POLICY')
  if (maxRetries < 1) {
    throw new SyncError('INVALID_RETRY_POLICY', 'retryPolicy.maxRetries must be >= 1')
  }
  return { baseDelayMs, multiplier: policy.multiplier, maxDelayMs, maxRetries }
}

/**
 * Deterministic, jitter-free bounded exponential backoff schedule.
 * attempt=1 -> baseDelayMs, attempt=2 -> min(maxDelayMs, floor(baseDelayMs * multiplier)), etc.
 */
export function computeOutboxBackoffMs(attempt: number, policy: SyncRetryPolicy = DEFAULT_SYNC_RETRY_POLICY): number {
  const validPolicy = validateSyncRetryPolicy(policy)
  if (!Number.isSafeInteger(attempt) || attempt < 1) {
    throw new SyncError('INVALID_RETRY_POLICY', 'attempt must be a positive safe integer')
  }
  const raw = Math.floor(validPolicy.baseDelayMs * validPolicy.multiplier ** (attempt - 1))
  if (!Number.isFinite(raw) || raw > validPolicy.maxDelayMs) {
    return validPolicy.maxDelayMs
  }
  return Math.max(validPolicy.baseDelayMs, raw)
}

export function computeMutationDigest(mutation: {
  readonly opId: string
  readonly idempotencyKey: string
  readonly scope: OutboxMutation['scope']
  readonly entity: OutboxMutation['entity']
  readonly aggregateId: string
  readonly operation: OutboxMutation['operation']
  readonly expectedVersion?: number
  readonly payload: unknown
}): string {
  return sha256Canonical({
    opId: mutation.opId,
    idempotencyKey: mutation.idempotencyKey,
    scope: mutation.scope,
    entity: mutation.entity,
    aggregateId: mutation.aggregateId,
    operation: mutation.operation,
    expectedVersion: mutation.expectedVersion ?? null,
    payload: mutation.payload,
  })
}

export function verifyMutationIntegrity(mutation: OutboxMutation): void {
  const expectedKey = computeIdempotencyKey(mutation.scope, mutation.opId)
  if (mutation.idempotencyKey !== expectedKey) {
    throw new SyncError('TAMPERED_PAYLOAD', `Idempotency key mismatch for opId "${mutation.opId}"`)
  }
  assertValidEntity(mutation.entity)
  assertValidOperation(mutation.operation)
  assertValidHlc(mutation.hlc)
  if (!SHA256_HEX_RE.test(mutation.payloadDigest)) {
    throw new SyncError('INVALID_DIGEST', `Invalid SHA-256 digest on opId "${mutation.opId}"`)
  }
  const recomputed = computeMutationDigest(mutation)
  if (recomputed !== mutation.payloadDigest) {
    throw new SyncError(
      'TAMPERED_PAYLOAD',
      `SHA-256 payload digest mismatch for opId "${mutation.opId}": expected ${mutation.payloadDigest}, computed ${recomputed}`,
    )
  }
}

export function verifyAckReceipt(mutation: OutboxMutation, receipt: SyncAckReceipt | undefined): SyncAckReceipt {
  if (!receipt || typeof receipt !== 'object') {
    throw new SyncError('INVALID_RECEIPT', `Missing ACK receipt for opId "${mutation.opId}"`)
  }
  if (
    receipt.opId !== mutation.opId ||
    receipt.idempotencyKey !== mutation.idempotencyKey ||
    receipt.payloadDigest !== mutation.payloadDigest ||
    !Number.isSafeInteger(receipt.serverSeq) ||
    receipt.serverSeq < 0 ||
    !Number.isSafeInteger(receipt.ackedAtMs) ||
    receipt.ackedAtMs < 0 ||
    !SHA256_HEX_RE.test(receipt.fingerprint)
  ) {
    throw new SyncError('INVALID_RECEIPT', `Mismatched or invalid ACK receipt for opId "${mutation.opId}"`)
  }
  return cloneSyncValue(receipt)
}

/**
 * Pure in-memory SyncOutboxStore implementation suitable for deterministic tests and headless runtimes.
 */
export class MemorySyncStore implements SyncOutboxStore {
  private readonly records = new Map<string, OutboxMutation>()
  private readonly acks = new Map<string, SyncAckReceipt>()
  private seqCounter = 0

  async nextSeq(): Promise<number> {
    this.seqCounter += 1
    return this.seqCounter
  }

  async append(mutation: OutboxMutation): Promise<{ readonly inserted: boolean; readonly existing?: OutboxMutation }> {
    const existing = this.records.get(mutation.idempotencyKey)
    if (existing) {
      return { inserted: false, existing: cloneSyncValue(existing) }
    }
    const copy = cloneSyncValue(mutation)
    this.records.set(copy.idempotencyKey, copy)
    if (copy.seq > this.seqCounter) this.seqCounter = copy.seq
    return { inserted: true }
  }

  async get(idempotencyKey: string): Promise<OutboxMutation | undefined> {
    const found = this.records.get(idempotencyKey)
    return found ? cloneSyncValue(found) : undefined
  }

  async listPending(): Promise<OutboxMutation[]> {
    return [...this.records.values()]
      .filter((item) => item.status === 'pending')
      .sort((a, b) => a.seq - b.seq)
      .map((item) => cloneSyncValue(item))
  }

  async listDeadLetters(): Promise<OutboxMutation[]> {
    return [...this.records.values()]
      .filter((item) => item.status === 'dead_letter')
      .sort((a, b) => a.seq - b.seq)
      .map((item) => cloneSyncValue(item))
  }

  async listAcked(): Promise<SyncAckReceipt[]> {
    return [...this.acks.values()]
      .sort((a, b) => a.serverSeq - b.serverSeq)
      .map((item) => cloneSyncValue(item))
  }

  async hasAck(idempotencyKey: string): Promise<SyncAckReceipt | undefined> {
    const found = this.acks.get(idempotencyKey)
    return found ? cloneSyncValue(found) : undefined
  }

  async update(mutation: OutboxMutation): Promise<void> {
    if (!this.records.has(mutation.idempotencyKey)) {
      throw new SyncError('MUTATION_NOT_FOUND', `Mutation "${mutation.idempotencyKey}" not found in store`)
    }
    this.records.set(mutation.idempotencyKey, cloneSyncValue(mutation))
  }

  async markAcked(idempotencyKey: string, receipt: SyncAckReceipt): Promise<void> {
    const existing = this.records.get(idempotencyKey)
    this.acks.set(idempotencyKey, cloneSyncValue(receipt))
    if (existing) {
      this.records.delete(idempotencyKey)
    }
  }

  /**
   * Test/diagnostic helper exposing raw mutable entry reference so tamper-detection tests
   * can simulate corrupted storage underneath the outbox without touching normal code paths.
   */
  unsafeCorruptForTest(idempotencyKey: string, mutator: (record: OutboxMutation) => OutboxMutation): void {
    const current = this.records.get(idempotencyKey)
    if (!current) {
      throw new SyncError('MUTATION_NOT_FOUND', `Mutation "${idempotencyKey}" not found`)
    }
    this.records.set(idempotencyKey, mutator(cloneSyncValue(current)))
  }
}

interface PersistedOutboxBlob {
  readonly seqCounter: number
  readonly records: readonly OutboxMutation[]
  readonly acks: readonly SyncAckReceipt[]
}

/**
 * Storage-adapter-backed SyncOutboxStore compatible with browser localStorage or an
 * async IndexedDB key-value bridge via BrowserStorageAdapter.
 */
export function createBrowserSyncStore(
  adapter: BrowserStorageAdapter,
  storageKey = 'workspace-sync-outbox:v1',
): SyncOutboxStore {
  const key = assertNonEmpty(storageKey, 'storageKey')

  async function load(): Promise<{
    seqCounter: number
    records: Map<string, OutboxMutation>
    acks: Map<string, SyncAckReceipt>
  }> {
    const raw = await adapter.getItem(key)
    if (!raw) {
      return { seqCounter: 0, records: new Map(), acks: new Map() }
    }
    const parsed = parseJsonWithBigInt<PersistedOutboxBlob>(raw)
    const records = new Map<string, OutboxMutation>()
    for (const item of parsed.records ?? []) {
      records.set(item.idempotencyKey, item)
    }
    const acks = new Map<string, SyncAckReceipt>()
    for (const receipt of parsed.acks ?? []) {
      acks.set(receipt.idempotencyKey, receipt)
    }
    return {
      seqCounter: typeof parsed.seqCounter === 'number' ? parsed.seqCounter : 0,
      records,
      acks,
    }
  }

  async function save(state: {
    seqCounter: number
    records: Map<string, OutboxMutation>
    acks: Map<string, SyncAckReceipt>
  }): Promise<void> {
    const blob: PersistedOutboxBlob = {
      seqCounter: state.seqCounter,
      records: [...state.records.values()].sort((a, b) => a.seq - b.seq),
      acks: [...state.acks.values()].sort((a, b) => a.serverSeq - b.serverSeq),
    }
    await adapter.setItem(key, serializeJsonWithBigInt(blob))
  }

  return {
    async nextSeq(): Promise<number> {
      const state = await load()
      state.seqCounter += 1
      await save(state)
      return state.seqCounter
    },

    async append(mutation: OutboxMutation): Promise<{ readonly inserted: boolean; readonly existing?: OutboxMutation }> {
      const state = await load()
      const existing = state.records.get(mutation.idempotencyKey)
      if (existing) {
        return { inserted: false, existing: cloneSyncValue(existing) }
      }
      const copy = cloneSyncValue(mutation)
      state.records.set(copy.idempotencyKey, copy)
      if (copy.seq > state.seqCounter) state.seqCounter = copy.seq
      await save(state)
      return { inserted: true }
    },

    async get(idempotencyKey: string): Promise<OutboxMutation | undefined> {
      const state = await load()
      const found = state.records.get(idempotencyKey)
      return found ? cloneSyncValue(found) : undefined
    },

    async listPending(): Promise<OutboxMutation[]> {
      const state = await load()
      return [...state.records.values()]
        .filter((item) => item.status === 'pending')
        .sort((a, b) => a.seq - b.seq)
        .map((item) => cloneSyncValue(item))
    },

    async listDeadLetters(): Promise<OutboxMutation[]> {
      const state = await load()
      return [...state.records.values()]
        .filter((item) => item.status === 'dead_letter')
        .sort((a, b) => a.seq - b.seq)
        .map((item) => cloneSyncValue(item))
    },

    async listAcked(): Promise<SyncAckReceipt[]> {
      const state = await load()
      return [...state.acks.values()]
        .sort((a, b) => a.serverSeq - b.serverSeq)
        .map((item) => cloneSyncValue(item))
    },

    async hasAck(idempotencyKey: string): Promise<SyncAckReceipt | undefined> {
      const state = await load()
      const found = state.acks.get(idempotencyKey)
      return found ? cloneSyncValue(found) : undefined
    },

    async update(mutation: OutboxMutation): Promise<void> {
      const state = await load()
      if (!state.records.has(mutation.idempotencyKey)) {
        throw new SyncError('MUTATION_NOT_FOUND', `Mutation "${mutation.idempotencyKey}" not found in browser store`)
      }
      state.records.set(mutation.idempotencyKey, cloneSyncValue(mutation))
      await save(state)
    },

    async markAcked(idempotencyKey: string, receipt: SyncAckReceipt): Promise<void> {
      const state = await load()
      state.acks.set(idempotencyKey, cloneSyncValue(receipt))
      state.records.delete(idempotencyKey)
      await save(state)
    },
  }
}

export type SyncDeliveryResult =
  | { readonly ok: true; readonly receipt: SyncAckReceipt }
  | { readonly ok: false; readonly retryable: boolean; readonly reason: string }

export type SyncDeliverFn = (mutation: OutboxMutation) => Promise<SyncDeliveryResult>

export interface EnqueueResult<TPayload = Record<string, unknown>> {
  readonly enqueued: boolean
  readonly duplicate: boolean
  readonly alreadyAcked: boolean
  readonly mutation?: OutboxMutation<TPayload>
  readonly receipt?: SyncAckReceipt
}

export interface FlushReport {
  readonly acked: readonly SyncAckReceipt[]
  readonly retried: readonly {
    readonly opId: string
    readonly idempotencyKey: string
    readonly attempts: number
    readonly nextAttemptAtMs: number
    readonly reason: string
  }[]
  readonly deadLettered: readonly {
    readonly opId: string
    readonly idempotencyKey: string
    readonly attempts: number
    readonly reason: string
  }[]
  readonly deferred: readonly {
    readonly opId: string
    readonly idempotencyKey: string
    readonly reason: 'backoff_not_elapsed' | 'aggregate_blocked'
  }[]
}

export interface WorkspaceOutboxOptions {
  readonly store: SyncOutboxStore
  readonly retryPolicy?: SyncRetryPolicy
  readonly initialHlc?: HlcTimestamp
}

export interface WorkspaceOutbox {
  enqueue<TPayload = Record<string, unknown>>(
    input: SyncMutationInput<TPayload>,
    nowMs: number,
  ): Promise<EnqueueResult<TPayload>>
  flush(deliver: SyncDeliverFn, nowMs: number): Promise<FlushReport>
  pending(): Promise<OutboxMutation[]>
  deadLetters(): Promise<OutboxMutation[]>
  acked(): Promise<SyncAckReceipt[]>
  requeueDeadLetter(idempotencyKey: string, nowMs: number): Promise<OutboxMutation>
  observeRemoteHlc(remote: HlcTimestamp, nowMs: number, deviceId: string): HlcTimestamp
  currentHlc(): HlcTimestamp | undefined
}

export function createWorkspaceOutbox(options: WorkspaceOutboxOptions): WorkspaceOutbox {
  const retryPolicy = validateSyncRetryPolicy(options.retryPolicy ?? DEFAULT_SYNC_RETRY_POLICY)
  const store = options.store
  let lastHlc: HlcTimestamp | undefined = options.initialHlc ? assertValidHlc(options.initialHlc) : undefined
  let flushing: Promise<FlushReport> | undefined

  async function enqueue<TPayload = Record<string, unknown>>(
    input: SyncMutationInput<TPayload>,
    nowMs: number,
  ): Promise<EnqueueResult<TPayload>> {
    // Validate and snapshot payload synchronously before the first await so later caller mutations
    // cannot alter the committed digest or payload.
    const safeNow = assertSafeNonNegativeInt(nowMs, 'nowMs')
    const scope = assertValidScope(input.scope)
    const opId = assertNonEmpty(input.opId, 'opId', 'INVALID_OP_ID')
    const entity = assertValidEntity(input.entity)
    const aggregateId = assertNonEmpty(input.aggregateId, 'aggregateId')
    const operation = assertValidOperation(input.operation)
    const expectedVersion =
      input.expectedVersion !== undefined
        ? assertSafeNonNegativeInt(input.expectedVersion, 'expectedVersion')
        : undefined
    const createdAtMs =
      input.createdAtMs !== undefined ? assertSafeNonNegativeInt(input.createdAtMs, 'createdAtMs') : safeNow
    const payloadCopy = cloneSyncValue(input.payload)
    const idempotencyKey = computeIdempotencyKey(scope, opId)
    const payloadDigest = computeMutationDigest({
      opId,
      idempotencyKey,
      scope,
      entity,
      aggregateId,
      operation,
      expectedVersion,
      payload: payloadCopy,
    })

    const priorAck = await store.hasAck(idempotencyKey)
    if (priorAck) {
      if (priorAck.payloadDigest !== payloadDigest) {
        throw new SyncError(
          'TAMPERED_PAYLOAD',
          `opId "${opId}" was already acknowledged with digest ${priorAck.payloadDigest}; refusing mutated payload ${payloadDigest}`,
        )
      }
      return {
        enqueued: false,
        duplicate: true,
        alreadyAcked: true,
        receipt: cloneSyncValue(priorAck),
      }
    }

    const existing = await store.get(idempotencyKey)
    if (existing) {
      if (existing.payloadDigest !== payloadDigest) {
        throw new SyncError(
          'TAMPERED_PAYLOAD',
          `opId "${opId}" is already queued with digest ${existing.payloadDigest}; refusing mutated payload ${payloadDigest}`,
        )
      }
      return {
        enqueued: false,
        duplicate: true,
        alreadyAcked: false,
        mutation: cloneSyncValue(existing) as OutboxMutation<TPayload>,
      }
    }

    const seq = await store.nextSeq()
    const hlc = tickHlc(lastHlc, safeNow, scope.deviceId)
    lastHlc = hlc

    const record: OutboxMutation<TPayload> = {
      seq,
      opId,
      idempotencyKey,
      scope,
      entity,
      aggregateId,
      operation,
      hlc,
      payload: payloadCopy,
      payloadDigest,
      ...(expectedVersion !== undefined ? { expectedVersion } : {}),
      status: 'pending',
      attempts: 0,
      nextAttemptAtMs: safeNow,
      createdAtMs,
    }

    const appended = await store.append(record as OutboxMutation)
    if (!appended.inserted && appended.existing) {
      if (appended.existing.payloadDigest !== payloadDigest) {
        throw new SyncError(
          'TAMPERED_PAYLOAD',
          `Concurrent opId "${opId}" digest mismatch: existing ${appended.existing.payloadDigest} vs ${payloadDigest}`,
        )
      }
      return {
        enqueued: false,
        duplicate: true,
        alreadyAcked: false,
        mutation: cloneSyncValue(appended.existing) as OutboxMutation<TPayload>,
      }
    }

    return {
      enqueued: true,
      duplicate: false,
      alreadyAcked: false,
      mutation: cloneSyncValue(record),
    }
  }

  async function runFlush(deliver: SyncDeliverFn, nowMs: number): Promise<FlushReport> {
    const safeNow = assertSafeNonNegativeInt(nowMs, 'nowMs')
    const acked: SyncAckReceipt[] = []
    const retried: FlushReport['retried'][number][] = []
    const deadLettered: FlushReport['deadLettered'][number][] = []
    const deferred: FlushReport['deferred'][number][] = []

    const [pendingItems, deadLetterItems] = await Promise.all([store.listPending(), store.listDeadLetters()])

    // Preserve strict FIFO per-aggregate order: any unresolved dead-letter on an aggregate
    // blocks later mutations on that same aggregate until an operator resolves it.
    const blockedAggregates = new Set<string>(
      deadLetterItems.map((item) => aggregateKeyOf(item.entity, item.aggregateId)),
    )

    for (const item of pendingItems) {
      // Fail-closed integrity check before every single delivery attempt.
      verifyMutationIntegrity(item)

      const aggKey = aggregateKeyOf(item.entity, item.aggregateId)
      if (blockedAggregates.has(aggKey)) {
        deferred.push({
          opId: item.opId,
          idempotencyKey: item.idempotencyKey,
          reason: 'aggregate_blocked',
        })
        continue
      }

      if (item.nextAttemptAtMs > safeNow) {
        blockedAggregates.add(aggKey)
        deferred.push({
          opId: item.opId,
          idempotencyKey: item.idempotencyKey,
          reason: 'backoff_not_elapsed',
        })
        continue
      }

      let outcome: SyncDeliveryResult
      try {
        outcome = await deliver(cloneSyncValue(item))
      } catch (err) {
        if (err instanceof SyncError && err.code === 'TAMPERED_PAYLOAD') {
          throw err
        }
        outcome = {
          ok: false,
          retryable: true,
          reason: err instanceof Error ? err.message : String(err),
        }
      }

      if (outcome.ok) {
        const verifiedReceipt = verifyAckReceipt(item, outcome.receipt)
        await store.markAcked(item.idempotencyKey, verifiedReceipt)
        acked.push(verifiedReceipt)
        continue
      }

      // Delivery failed: block remaining mutations on this aggregate to keep strict FIFO.
      blockedAggregates.add(aggKey)
      const attempts = item.attempts + 1
      const reason = outcome.reason || 'Delivery failed'

      if (!outcome.retryable || attempts >= retryPolicy.maxRetries) {
        const quarantined: OutboxMutation = {
          ...item,
          status: 'dead_letter',
          attempts,
          lastError: reason,
          deadLetteredAtMs: safeNow,
        }
        await store.update(quarantined)
        deadLettered.push({
          opId: item.opId,
          idempotencyKey: item.idempotencyKey,
          attempts,
          reason,
        })
      } else {
        const delayMs = computeOutboxBackoffMs(attempts, retryPolicy)
        const nextAttemptAtMs = safeNow + delayMs
        const scheduled: OutboxMutation = {
          ...item,
          status: 'pending',
          attempts,
          nextAttemptAtMs,
          lastError: reason,
        }
        await store.update(scheduled)
        retried.push({
          opId: item.opId,
          idempotencyKey: item.idempotencyKey,
          attempts,
          nextAttemptAtMs,
          reason,
        })
      }
    }

    return { acked, retried, deadLettered, deferred }
  }

  return {
    enqueue,
    flush(deliver: SyncDeliverFn, nowMs: number): Promise<FlushReport> {
      if (flushing) return flushing
      flushing = runFlush(deliver, nowMs).finally(() => {
        flushing = undefined
      })
      return flushing
    },
    async pending(): Promise<OutboxMutation[]> {
      const items = await store.listPending()
      for (const item of items) verifyMutationIntegrity(item)
      return items
    },
    deadLetters: () => store.listDeadLetters(),
    acked: () => store.listAcked(),
    async requeueDeadLetter(idempotencyKey: string, nowMs: number): Promise<OutboxMutation> {
      const safeNow = assertSafeNonNegativeInt(nowMs, 'nowMs')
      const found = await store.get(idempotencyKey)
      if (!found || found.status !== 'dead_letter') {
        throw new SyncError('MUTATION_NOT_FOUND', `No dead-letter mutation found for "${idempotencyKey}"`)
      }
      verifyMutationIntegrity(found)
      const reset: OutboxMutation = {
        ...found,
        status: 'pending',
        attempts: 0,
        nextAttemptAtMs: safeNow,
        lastError: undefined,
        deadLetteredAtMs: undefined,
      }
      await store.update(reset)
      return cloneSyncValue(reset)
    },
    observeRemoteHlc(remote: HlcTimestamp, nowMs: number, deviceId: string): HlcTimestamp {
      lastHlc = receiveHlc(lastHlc, remote, nowMs, deviceId)
      return lastHlc
    },
    currentHlc: () => (lastHlc ? { ...lastHlc } : undefined),
  }
}

export interface IdempotentSyncReceiver {
  receive(mutation: OutboxMutation, serverNowMs: number): SyncAckReceipt
  appliedMutations(): readonly OutboxMutation[]
  receiptFor(idempotencyKey: string): SyncAckReceipt | undefined
}

/**
 * Pure server-side idempotent receiver reference implementation: verifies SHA-256 digest,
 * applies each unique idempotencyKey at most once, and replays the exact original receipt
 * on dropped-ACK retries while rejecting tampered payload retries.
 */
export function createIdempotentSyncReceiver(): IdempotentSyncReceiver {
  const receipts = new Map<string, SyncAckReceipt>()
  const applied: OutboxMutation[] = []
  let serverSeq = 0

  return {
    receive(mutation: OutboxMutation, serverNowMs: number): SyncAckReceipt {
      const safeNow = assertSafeNonNegativeInt(serverNowMs, 'serverNowMs')
      verifyMutationIntegrity(mutation)

      const existing = receipts.get(mutation.idempotencyKey)
      if (existing) {
        if (existing.payloadDigest !== mutation.payloadDigest) {
          throw new SyncError(
            'TAMPERED_PAYLOAD',
            `Server already committed "${mutation.opId}" with digest ${existing.payloadDigest}; rejecting tampered retry ${mutation.payloadDigest}`,
          )
        }
        return cloneSyncValue(existing)
      }

      serverSeq += 1
      const appliedCopy = cloneSyncValue(mutation)
      applied.push(appliedCopy)

      const fingerprint = sha256Canonical({
        opId: appliedCopy.opId,
        idempotencyKey: appliedCopy.idempotencyKey,
        payloadDigest: appliedCopy.payloadDigest,
        serverSeq,
        ackedAtMs: safeNow,
      })

      const receipt: SyncAckReceipt = {
        opId: appliedCopy.opId,
        idempotencyKey: appliedCopy.idempotencyKey,
        payloadDigest: appliedCopy.payloadDigest,
        serverSeq,
        ackedAtMs: safeNow,
        fingerprint,
      }
      receipts.set(appliedCopy.idempotencyKey, receipt)
      return cloneSyncValue(receipt)
    },

    appliedMutations: () => applied.map((item) => cloneSyncValue(item)),
    receiptFor: (idempotencyKey: string) => {
      const found = receipts.get(idempotencyKey)
      return found ? cloneSyncValue(found) : undefined
    },
  }
}
