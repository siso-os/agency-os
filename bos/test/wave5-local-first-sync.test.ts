// Comprehensive unit & planted-fault proof suite for the workspace-wide local-first
// offline sync engine (outbox, deterministic conflict resolution, and PDPL 2026 zero-egress
// local switchback export with 0-minor-unit BigInt verification).

import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_ENTITY_CONFLICT_POLICIES,
  MemorySyncStore,
  SYNC_ENTITY_KINDS,
  SyncError,
  applyAppendOnlyLedgerEntry,
  applyFieldLwwWrite,
  assertZeroEgress,
  buildSwitchbackBundle,
  compareHlc,
  computeOutboxBackoffMs,
  createBrowserSyncStore,
  createHlc,
  createIdempotentSyncReceiver,
  createWorkspaceOutbox,
  defaultConflictPolicyFor,
  emptyAppendOnlyLedgerState,
  emptyFieldLwwState,
  fieldWriteToState,
  formatHlc,
  importSwitchbackBundle,
  materializeFieldLwwValues,
  mergeAppendOnlyLedgers,
  mergeFieldLwwStates,
  mergeServerAuthoritativeStates,
  parseHlc,
  parseSwitchbackBundle,
  receiveHlc,
  resolveServerAuthoritative,
  serializeSwitchbackBundle,
  sha256Canonical,
  sha256Hex,
  tickHlc,
  verifySemilatticeConvergence,
  verifySwitchbackBundle,
  verifyZeroEgress,
  type BrowserStorageAdapter,
  type ExpectedLedgerTotal,
  type AppendOnlyLedgerState,
  type LedgerEntryRecord,
  type RuntimeEndpointConfig,
  type ServerAuthoritativeState,
  type SovereignEgressPolicy,
  type SovereignLedgerEntry,
  type SyncScope,
} from '../workspace/src/sync/index.ts'

const SCOPE_A: SyncScope = {
  installationId: 'inst-vn-north-01',
  houseId: 'shop-hanoi-01',
  principalId: 'operator-linh',
  deviceId: 'pos-01',
}

const SCOPE_B: SyncScope = {
  installationId: 'inst-vn-north-01',
  houseId: 'shop-hanoi-01',
  principalId: 'operator-minh',
  deviceId: 'pos-02',
}

function makeMemoryBrowserAdapter(): BrowserStorageAdapter & { readonly snapshot: () => Record<string, string> } {
  const map = new Map<string, string>()
  return {
    async getItem(key: string) {
      return map.get(key) ?? null
    },
    async setItem(key: string, value: string) {
      map.set(key, value)
    },
    async removeItem(key: string) {
      map.delete(key)
    },
    snapshot: () => Object.fromEntries(map.entries()),
  }
}

describe('sync primitives: pure SHA-256 and monotonic HLC', () => {
  it('matches Node crypto FIPS 180-4 SHA-256 bit-for-bit across empty, ASCII, multi-block, and UTF-8 Vietnamese inputs', () => {
    const vectors = [
      '',
      'abc',
      'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq',
      'Hóa đơn bán lẻ số 001234 — Cửa hàng mẫu miền Bắc — 1.250.000₫',
      'x'.repeat(1024),
    ]
    for (const input of vectors) {
      const expected = createHash('sha256').update(input, 'utf8').digest('hex')
      expect(sha256Hex(input)).toBe(expected)
    }
  })

  it('maintains strict HLC monotonicity under backward wall-clock skew and roundtrips formatting', () => {
    const t1 = tickHlc(undefined, 1_798_556_400_000, 'pos-01')
    expect(t1).toEqual({ physicalMs: 1_798_556_400_000, counter: 0, deviceId: 'pos-01' })

    // Wall clock jumps backward by 30 seconds: physicalMs stays pinned, counter advances.
    const t2 = tickHlc(t1, 1_798_556_370_000, 'pos-01')
    expect(t2).toEqual({ physicalMs: 1_798_556_400_000, counter: 1, deviceId: 'pos-01' })
    expect(compareHlc(t1, t2)).toBe(-1)

    // Remote HLC ahead of local clock advances local past remote.
    const remote = createHlc(1_798_556_500_000, 'pos-02', 4)
    const t3 = receiveHlc(t2, remote, 1_798_556_410_000, 'pos-01')
    expect(t3).toEqual({ physicalMs: 1_798_556_500_000, counter: 5, deviceId: 'pos-01' })
    expect(compareHlc(remote, t3)).toBe(-1)

    const formatted = formatHlc(t3)
    expect(parseHlc(formatted)).toEqual(t3)
  })
})

describe('workspace-wide offline mutation outbox', () => {
  it('queues all 7 workspace entities offline across BrowserStorageAdapter reload and flushes cleanly on reconnect', async () => {
    const adapter = makeMemoryBrowserAdapter()
    const store1 = createBrowserSyncStore(adapter, 'test-outbox:v1')
    const outbox1 = createWorkspaceOutbox({ store: store1 })

    const baseMs = 1_798_556_400_000
    for (let i = 0; i < SYNC_ENTITY_KINDS.length; i += 1) {
      const entity = SYNC_ENTITY_KINDS[i]!
      const res = await outbox1.enqueue(
        {
          opId: `op-${entity}-001`,
          scope: SCOPE_A,
          entity,
          aggregateId: `${entity}-agg-1`,
          operation: entity === 'payment' || entity === 'stock_move' ? 'append' : 'create',
          payload: {
            entity,
            amountMinor: BigInt((i + 1) * 100_000),
            label: `offline ${entity}`,
          },
        },
        baseMs + i * 10,
      )
      expect(res.enqueued).toBe(true)
      expect(res.duplicate).toBe(false)
    }

    // Simulate full browser reload with a brand-new store instance pointing at the same adapter.
    const store2 = createBrowserSyncStore(adapter, 'test-outbox:v1')
    const outbox2 = createWorkspaceOutbox({ store: store2 })
    const restoredPending = await outbox2.pending()
    expect(restoredPending).toHaveLength(7)
    expect(restoredPending.map((m) => m.entity)).toEqual([...SYNC_ENTITY_KINDS])
    // Verify BigInt fidelity survived browser storage serialization.
    expect((restoredPending[0]!.payload as { amountMinor: bigint }).amountMinor).toBe(100_000n)

    const receiver = createIdempotentSyncReceiver()
    const report = await outbox2.flush(async (mutation) => ({
      ok: true,
      receipt: receiver.receive(mutation, baseMs + 5_000),
    }), baseMs + 5_000)

    expect(report.acked).toHaveLength(7)
    expect(report.retried).toHaveLength(0)
    expect(report.deadLettered).toHaveLength(0)
    expect(await outbox2.pending()).toHaveLength(0)
    expect(await outbox2.acked()).toHaveLength(7)
    expect(receiver.appliedMutations()).toHaveLength(7)
  })

  it('guarantees idempotent replay on dropped ACK with zero duplicate server writes', async () => {
    const store = new MemorySyncStore()
    const outbox = createWorkspaceOutbox({
      store,
      retryPolicy: { baseDelayMs: 500, multiplier: 2, maxDelayMs: 4_000, maxRetries: 4 },
    })
    const receiver = createIdempotentSyncReceiver()
    const t0 = 1_798_556_400_000

    await outbox.enqueue(
      {
        opId: 'op-pay-9001',
        scope: SCOPE_A,
        entity: 'payment',
        aggregateId: 'pay-9001',
        operation: 'append',
        payload: { amountMinor: 450_000n, currency: 'VND', method: 'cash' },
      },
      t0,
    )

    // Attempt 1: server applies mutation once, then network drops the ACK before client receives it.
    let dropAck = true
    const firstFlush = await outbox.flush(async (mutation) => {
      const receipt = receiver.receive(mutation, t0 + 100)
      if (dropAck) {
        dropAck = false
        return { ok: false, retryable: true, reason: 'connection reset before ACK arrived' }
      }
      return { ok: true, receipt }
    }, t0 + 100)

    expect(firstFlush.acked).toHaveLength(0)
    expect(firstFlush.retried).toHaveLength(1)
    expect(firstFlush.retried[0]!.nextAttemptAtMs).toBe(t0 + 600)
    expect(receiver.appliedMutations()).toHaveLength(1)

    // Attempt 2 before backoff elapses: deferred cleanly.
    const tooEarly = await outbox.flush(async (mutation) => ({
      ok: true,
      receipt: receiver.receive(mutation, t0 + 400),
    }), t0 + 400)
    expect(tooEarly.deferred).toHaveLength(1)
    expect(tooEarly.deferred[0]!.reason).toBe('backoff_not_elapsed')

    // Attempt 3 once backoff elapses: retries exact same opId + payloadDigest;
    // server returns original cached receipt WITHOUT applying a duplicate write.
    const secondFlush = await outbox.flush(async (mutation) => ({
      ok: true,
      receipt: receiver.receive(mutation, t0 + 700),
    }), t0 + 700)

    expect(secondFlush.acked).toHaveLength(1)
    expect(secondFlush.acked[0]!.serverSeq).toBe(1)
    expect(secondFlush.acked[0]!.ackedAtMs).toBe(t0 + 100) // Original receipt timestamp preserved
    expect(receiver.appliedMutations()).toHaveLength(1) // ZERO duplicate writes!
    expect(await outbox.pending()).toHaveLength(0)

    // Re-enqueuing the same opId with identical payload after ACK is a safe no-op.
    const dup = await outbox.enqueue(
      {
        opId: 'op-pay-9001',
        scope: SCOPE_A,
        entity: 'payment',
        aggregateId: 'pay-9001',
        operation: 'append',
        payload: { amountMinor: 450_000n, currency: 'VND', method: 'cash' },
      },
      t0 + 800,
    )
    expect(dup.enqueued).toBe(false)
    expect(dup.duplicate).toBe(true)
    expect(dup.alreadyAcked).toBe(true)
  })

  it('refuses tampered payload digests on re-enqueue, storage corruption, and server retry', async () => {
    const store = new MemorySyncStore()
    const outbox = createWorkspaceOutbox({ store })
    const receiver = createIdempotentSyncReceiver()
    const t0 = 1_798_556_400_000

    const mutablePayload = { amountMinor: 500_000n, note: 'original' }
    const enq = await outbox.enqueue(
      {
        opId: 'op-inv-01',
        scope: SCOPE_A,
        entity: 'invoice',
        aggregateId: 'inv-01',
        operation: 'create',
        payload: mutablePayload,
      },
      t0,
    )
    // Mutating caller object after enqueue must not affect captured immutable payload.
    mutablePayload.amountMinor = 1n

    // Re-enqueuing same opId with tampered payload must fail closed.
    await expect(
      outbox.enqueue(
        {
          opId: 'op-inv-01',
          scope: SCOPE_A,
          entity: 'invoice',
          aggregateId: 'inv-01',
          operation: 'create',
          payload: { amountMinor: 999_999n, note: 'tampered' },
        },
        t0 + 5,
      ),
    ).rejects.toMatchObject({ name: 'SyncError', code: 'TAMPERED_PAYLOAD' })

    // Corrupting the stored record underneath the outbox must be detected BEFORE delivery.
    store.unsafeCorruptForTest(enq.mutation!.idempotencyKey, (record) => ({
      ...record,
      payload: { amountMinor: 1n, note: 'silent-storage-tamper' },
    }))

    let deliveredCount = 0
    await expect(
      outbox.flush(async (mutation) => {
        deliveredCount += 1
        return { ok: true, receipt: receiver.receive(mutation, t0 + 50) }
      }, t0 + 50),
    ).rejects.toMatchObject({ name: 'SyncError', code: 'TAMPERED_PAYLOAD' })
    expect(deliveredCount).toBe(0)

    // Verify server receiver also refuses invalid/tampered payload directly.
    const tampered = { ...enq.mutation!, payload: { amountMinor: 2n, note: 'forged' } }
    expect(() => receiver.receive(tampered, t0 + 60)).toThrow(SyncError)
  })

  it('enforces exact FIFO per-aggregate ordering while allowing independent aggregates to flush, plus bounded backoff and dead-letter quarantine', async () => {
    const policy = { baseDelayMs: 1_000, multiplier: 2, maxDelayMs: 3_000, maxRetries: 3 }
    expect(computeOutboxBackoffMs(1, policy)).toBe(1_000)
    expect(computeOutboxBackoffMs(2, policy)).toBe(2_000)
    expect(computeOutboxBackoffMs(3, policy)).toBe(3_000) // capped at maxDelayMs
    expect(computeOutboxBackoffMs(10, policy)).toBe(3_000)

    const store = new MemorySyncStore()
    const outbox = createWorkspaceOutbox({ store, retryPolicy: policy })
    const receiver = createIdempotentSyncReceiver()
    const t0 = 1_798_556_400_000

    const ord1 = await outbox.enqueue(
      {
        opId: 'op-ord-1a',
        scope: SCOPE_A,
        entity: 'order',
        aggregateId: 'ord-1',
        operation: 'create',
        payload: { step: 1 },
      },
      t0,
    )
    await outbox.enqueue(
      {
        opId: 'op-ord-1b',
        scope: SCOPE_A,
        entity: 'order',
        aggregateId: 'ord-1',
        operation: 'update',
        payload: { step: 2 },
      },
      t0 + 1,
    )
    await outbox.enqueue(
      {
        opId: 'op-cust-9',
        scope: SCOPE_A,
        entity: 'customer',
        aggregateId: 'cust-9',
        operation: 'update',
        payload: { name: 'Lan Nguyen' },
      },
      t0 + 2,
    )

    // Fail op-ord-1a 3 times -> op-ord-1b MUST stay deferred (aggregate_blocked),
    // while independent customer:cust-9 flushes immediately on attempt 1!
    const failOrder1a = async (mutation: { opId: string }, nowMs: number) => {
      if (mutation.opId === 'op-ord-1a') {
        return { ok: false as const, retryable: true, reason: 'upstream timeout' }
      }
      return { ok: true as const, receipt: receiver.receive(mutation as never, nowMs) }
    }

    const r1 = await outbox.flush((m) => failOrder1a(m, t0 + 10), t0 + 10)
    expect(r1.acked.map((a) => a.opId)).toEqual(['op-cust-9'])
    expect(r1.retried.map((r) => [r.opId, r.attempts, r.nextAttemptAtMs])).toEqual([
      ['op-ord-1a', 1, t0 + 1_010],
    ])
    expect(r1.deferred).toEqual([
      { opId: 'op-ord-1b', idempotencyKey: expect.any(String), reason: 'aggregate_blocked' },
    ])

    const r2 = await outbox.flush((m) => failOrder1a(m, t0 + 1_010), t0 + 1_010)
    expect(r2.retried.map((r) => [r.opId, r.attempts, r.nextAttemptAtMs])).toEqual([
      ['op-ord-1a', 2, t0 + 3_010],
    ])
    expect(r2.deferred[0]!.opId).toBe('op-ord-1b')

    // 3rd failure hits maxRetries=3 -> quarantined to dead_letter; op-ord-1b still blocked.
    const r3 = await outbox.flush((m) => failOrder1a(m, t0 + 3_010), t0 + 3_010)
    expect(r3.deadLettered).toHaveLength(1)
    expect(r3.deadLettered[0]!.opId).toBe('op-ord-1a')
    expect((await outbox.deadLetters()).map((d) => d.opId)).toEqual(['op-ord-1a'])
    expect(r3.deferred[0]!.opId).toBe('op-ord-1b')

    // Even when op-ord-1a is in dead_letter, op-ord-1b MUST NOT overtake it!
    const rBlocked = await outbox.flush(
      async (m) => ({ ok: true, receipt: receiver.receive(m, t0 + 5_000) }),
      t0 + 5_000,
    )
    expect(rBlocked.acked).toHaveLength(0)
    expect(rBlocked.deferred.map((d) => d.opId)).toEqual(['op-ord-1b'])

    // Requeue dead-lettered op-ord-1a -> both flush in strict FIFO order [op-ord-1a, op-ord-1b].
    await outbox.requeueDeadLetter(ord1.mutation!.idempotencyKey, t0 + 6_000)
    const rRecovered = await outbox.flush(
      async (m) => ({ ok: true, receipt: receiver.receive(m, t0 + 6_000) }),
      t0 + 6_000,
    )
    expect(rRecovered.acked.map((a) => a.opId)).toEqual(['op-ord-1a', 'op-ord-1b'])
    expect(receiver.appliedMutations().map((m) => m.opId)).toEqual([
      'op-cust-9',
      'op-ord-1a',
      'op-ord-1b',
    ])
  })
})

describe('deterministic conflict resolution', () => {
  it('maps default entity policies sensibly across workspace domains', () => {
    expect(defaultConflictPolicyFor('payment')).toBe('append_only_ledger')
    expect(defaultConflictPolicyFor('stock_move')).toBe('append_only_ledger')
    expect(defaultConflictPolicyFor('customer')).toBe('field_lww_hlc')
    expect(defaultConflictPolicyFor('note')).toBe('field_lww_hlc')
    expect(DEFAULT_ENTITY_CONFLICT_POLICIES.invoice).toBe('append_only_ledger')
  })

  it('append_only_ledger never drops or overwrites entries and flags REQUIRES_HUMAN_REVIEW or compensates deterministically', () => {
    const payA: LedgerEntryRecord = {
      entryId: 'pay-001',
      aggregateId: 'ord-500',
      amountMinor: 300_000n,
      currency: 'VND',
      hlc: createHlc(1_798_556_400_000, 'pos-01', 0),
      opId: 'op-a1',
      kind: 'payment',
    }
    const payB: LedgerEntryRecord = {
      entryId: 'pay-002',
      aggregateId: 'ord-500',
      amountMinor: 200_000n,
      currency: 'VND',
      hlc: createHlc(1_798_556_400_000, 'pos-02', 0),
      opId: 'op-b1',
      kind: 'payment',
    }
    // Divergent mutation attempting to reuse immutable entryId pay-001 with different amount.
    const conflictingPayA: LedgerEntryRecord = {
      entryId: 'pay-001',
      aggregateId: 'ord-500',
      amountMinor: 350_000n,
      currency: 'VND',
      hlc: createHlc(1_798_556_400_500, 'pos-02', 1),
      opId: 'op-b2',
      kind: 'payment',
    }

    const stateA = applyAppendOnlyLedgerEntry(emptyAppendOnlyLedgerState(), payA)
    const stateB = applyAppendOnlyLedgerEntry(emptyAppendOnlyLedgerState(), payB)
    const stateC = applyAppendOnlyLedgerEntry(emptyAppendOnlyLedgerState(), conflictingPayA)

    // Flag-for-human-review mode: preserves EVERY variant (zero loss) and flags conflict.
    const mergedFlag = mergeAppendOnlyLedgers(mergeAppendOnlyLedgers(stateA, stateB), stateC)
    expect(mergedFlag.entries).toHaveLength(3)
    expect(mergedFlag.reviewFlags).toHaveLength(1)
    expect(mergedFlag.reviewFlags[0]!.status).toBe('REQUIRES_HUMAN_REVIEW')
    expect(mergedFlag.reviewFlags[0]!.entryId).toBe('pay-001')
    expect(mergedFlag.reviewFlags[0]!.variants.map((v) => v.amountMinor)).toEqual([300_000n, 350_000n])

    // Verify commutativity & associativity of append_only_ledger merge!
    const flagConv = verifySemilatticeConvergence(
      (x, y) => mergeAppendOnlyLedgers(x, y, { onDuplicateEntryConflict: 'flag_human_review' }),
      stateA,
      stateB,
      stateC,
    )
    expect(flagConv.commutative).toBe(true)
    expect(flagConv.associative).toBe(true)

    // Compensating-entry mode: preserves baseline + emits +50_000n compensating adjustment.
    const mergedComp = mergeAppendOnlyLedgers(stateA, stateC, { onDuplicateEntryConflict: 'compensating_entry' })
    expect(mergedComp.reviewFlags).toHaveLength(0)
    expect(mergedComp.entries).toHaveLength(2)
    expect(mergedComp.entries[0]!.amountMinor).toBe(300_000n)
    expect(mergedComp.entries[1]!.kind).toBe('compensating')
    expect(mergedComp.entries[1]!.compensatesEntryId).toBe('pay-001')
    expect(mergedComp.entries[1]!.amountMinor).toBe(50_000n)
    const total = mergedComp.entries.reduce((sum, e) => sum + e.amountMinor, 0n)
    expect(total).toBe(350_000n)

    const compConv = verifySemilatticeConvergence(
      (x, y) => mergeAppendOnlyLedgers(x, y, { onDuplicateEntryConflict: 'compensating_entry' }),
      stateA,
      stateB,
      stateC,
    )
    expect(compConv.commutative).toBe(true)
    expect(compConv.associative).toBe(true)
  })

  describe('compensating_entry with three or more variants of one entryId', () => {
    const comp = { onDuplicateEntryConflict: 'compensating_entry' } as const
    const merge = (x: AppendOnlyLedgerState, y: AppendOnlyLedgerState) => mergeAppendOnlyLedgers(x, y, comp)
    const variant = (amountMinor: bigint, at: number, more: Partial<LedgerEntryRecord> = {}): LedgerEntryRecord => ({
      entryId: 'pay-001',
      aggregateId: 'ord-500',
      amountMinor,
      currency: 'VND',
      hlc: createHlc(1_798_556_400_000 + at, `pos-${at}`, 0),
      opId: `op-${at}`,
      kind: 'payment',
      ...more,
    })
    const alone = (entry: LedgerEntryRecord) => applyAppendOnlyLedgerEntry(emptyAppendOnlyLedgerState(), entry, comp)
    const net = (state: AppendOnlyLedgerState) => state.entries.reduce((sum, e) => sum + e.amountMinor, 0n)
    const orders = <T,>(all: readonly T[]): T[][] =>
      all.length < 2 ? [[...all]] : all.flatMap((one, i) => orders(all.filter((_, n) => n !== i)).map((rest) => [one, ...rest]))
    /** Every way to put the brackets: ((A+B)+C)+D, (A+B)+(C+D), A+(B+(C+D)), ... */
    const groupings = (all: readonly AppendOnlyLedgerState[]): AppendOnlyLedgerState[] =>
      all.length === 1
        ? [all[0]!]
        : all.slice(1).flatMap((_, cut) =>
            groupings(all.slice(0, cut + 1)).flatMap((l) => groupings(all.slice(cut + 1)).map((r) => merge(l, r))),
          )

    it('is associative: (A+B)+C is A+(B+C), whichever of them is the earliest', () => {
      const states = [variant(300_000n, 0), variant(350_000n, 1), variant(320_000n, 2)].map(alone)
      for (const [a, b, c] of orders(states)) {
        const proof = verifySemilatticeConvergence(merge, a!, b!, c!)
        expect(proof.details).toContain('Commutative & associative convergence verified')
        expect(net(merge(merge(a!, b!), c!))).toBe(320_000n)
      }
    })

    it('gives one ledger and one net over every order and every bracketing of four variants, and merging again changes nothing', () => {
      const states = [
        variant(300_000n, 0),
        variant(350_000n, 1, { metadata: { till: 'front', split: [1n, 2n] } }),
        variant(-20_000n, 2, { kind: 'journal' }),
        // The same payload as the first, delivered later under another op: a duplicate, not a variant.
        variant(300_000n, 3),
        variant(410_000n, 4),
      ].map(alone)
      const results = orders(states).flatMap(groupings)
      expect(results).toHaveLength(120 * 14)
      expect(new Set(results.map((one) => sha256Canonical(one))).size).toBe(1)
      const settled = results[0]!
      expect(settled.entries.map((e) => e.amountMinor)).toEqual([300_000n, 50_000n, -370_000n, 430_000n])
      expect(net(settled)).toBe(410_000n)
      expect(merge(settled, settled)).toEqual(settled)
      for (const one of states) expect(merge(settled, one)).toEqual(settled)
    })

    it('keeps every variant whole, so a settled ledger can still go to a person', () => {
      const all = [variant(300_000n, 0), variant(350_000n, 1, { metadata: { till: 'front' } }), variant(320_000n, 2)]
      const settled = all.map(alone).reduce(merge)
      const flagged = mergeAppendOnlyLedgers(settled, emptyAppendOnlyLedgerState())
      expect(flagged.reviewFlags[0]!.variants).toEqual(all)
    })

    it('keeps a compensation that was written without its variant, until that variant arrives', () => {
      const first = variant(300_000n, 0), rival = variant(350_000n, 1), settled = merge(alone(first), alone(rival))
      const { variant: _variant, ...metadata } = settled.entries[1]!.metadata!
      const bare: AppendOnlyLedgerState = { entries: [settled.entries[0]!, { ...settled.entries[1]!, metadata }], reviewFlags: [] }
      const other = alone(variant(10_000n, 5, { entryId: 'pay-002' }))
      expect(net(merge(bare, other))).toBe(360_000n)
      expect(merge(bare, alone(rival))).toEqual(settled)
      expect(verifySemilatticeConvergence(merge, bare, other, alone(rival)).associative).toBe(true)
    })
  })

  it('field_lww_hlc merges per-field by HLC + deviceId tie-breaker with commutative & associative convergence', () => {
    const base = emptyFieldLwwState('cust-42')
    const writeA = fieldWriteToState({
      aggregateId: 'cust-42',
      opId: 'op-a',
      hlc: createHlc(1_798_556_400_000, 'device-alpha', 0),
      patch: { phone: '0901-111-222', tier: 'silver', city: 'Hanoi' },
    })
    // Same physicalMs and counter as writeA -> deviceId tie-breaker ('device-beta' > 'device-alpha') wins on `tier`.
    const writeB = fieldWriteToState({
      aggregateId: 'cust-42',
      opId: 'op-b',
      hlc: createHlc(1_798_556_400_000, 'device-beta', 0),
      patch: { tier: 'gold', note: 'VIP wholesale buyer' },
    })
    const writeC = fieldWriteToState({
      aggregateId: 'cust-42',
      opId: 'op-c',
      hlc: createHlc(1_798_556_401_000, 'device-alpha', 0),
      patch: { phone: '0909-888-999' },
    })

    const convergence = verifySemilatticeConvergence(
      (x, y) => mergeFieldLwwStates(x, y).state,
      writeA,
      writeB,
      writeC,
    )
    expect(convergence.commutative).toBe(true)
    expect(convergence.associative).toBe(true)

    const ab = applyFieldLwwWrite(base, {
      aggregateId: 'cust-42',
      opId: 'op-a',
      hlc: createHlc(1_798_556_400_000, 'device-alpha', 0),
      patch: { phone: '0901-111-222', tier: 'silver', city: 'Hanoi' },
    })
    const abc = mergeFieldLwwStates(mergeFieldLwwStates(ab.state, writeB).state, writeC)
    expect(materializeFieldLwwValues(abc.state)).toEqual({
      city: 'Hanoi',
      note: 'VIP wholesale buyer',
      phone: '0909-888-999',
      tier: 'gold',
    })
  })

  it('server_authoritative rejects stale price/tax/permission writes with a sorted diff preview and converges snapshots', () => {
    const serverState: ServerAuthoritativeState = {
      aggregateId: 'pricing-sku-01',
      version: 5,
      hlc: createHlc(1_798_556_450_000, 'server-vn-01', 0),
      values: { unitPriceMinor: 120_000n, vatRatePct: 8, allowManualDiscount: false },
    }

    const staleAttempt = resolveServerAuthoritative(serverState, {
      aggregateId: 'pricing-sku-01',
      opId: 'op-stale-price',
      baseVersion: 3,
      hlc: createHlc(1_798_556_460_000, 'pos-01', 0),
      proposedValues: { unitPriceMinor: 100_000n, vatRatePct: 10, allowManualDiscount: false },
    })

    expect(staleAttempt.accepted).toBe(false)
    expect(staleAttempt.outcome).toBe('REJECTED_SERVER_AUTHORITATIVE')
    expect(staleAttempt.resolvedState).toEqual(serverState)
    expect(staleAttempt.diffPreview).toEqual([
      {
        field: 'unitPriceMinor',
        serverValue: 120_000n,
        clientProposedValue: 100_000n,
        reason: 'stale_version',
      },
      {
        field: 'vatRatePct',
        serverValue: 8,
        clientProposedValue: 10,
        reason: 'stale_version',
      },
    ])

    // Snapshot merge commutativity & associativity
    const s3: ServerAuthoritativeState = { ...serverState, version: 3, values: { unitPriceMinor: 90_000n } }
    const s5: ServerAuthoritativeState = serverState
    const s7: ServerAuthoritativeState = { ...serverState, version: 7, values: { unitPriceMinor: 135_000n } }
    const snapConv = verifySemilatticeConvergence(mergeServerAuthoritativeStates, s3, s5, s7)
    expect(snapConv.commutative).toBe(true)
    expect(snapConv.associative).toBe(true)
  })
})

describe('PDPL 2026 zero-egress sovereignty and local switchback verification', () => {
  const vnPolicy: SovereignEgressPolicy = {
    residencyCountryCode: 'VN',
    allowLoopback: true,
    allowPrivateLan: true,
    allowedOrigins: ['https://sync.merchant-north.vn', 'wss://realtime.merchant-north.vn'],
    allowedHostSuffixes: ['.merchant-north.vn'],
    denyThirdPartyTelemetry: true,
    requireTlsForNonLoopback: true,
  }

  it('passes compliant local/in-country runtime endpoints and refuses unauthorized cloud SaaS/telemetry egress fail-closed', () => {
    const compliantEndpoints: RuntimeEndpointConfig[] = [
      { name: 'local-api', kind: 'sync', url: 'http://127.0.0.1:4310/api/sync' },
      { name: 'local-ui', kind: 'storage', url: 'http://localhost:5173' },
      { name: 'lan-backup', kind: 'backup', url: 'https://192.168.10.20:8443/backup' },
      { name: 'vn-hub', kind: 'sync', url: 'https://sync.merchant-north.vn/v1/push' },
      { name: 'vn-ws', kind: 'sync', url: 'wss://realtime.merchant-north.vn/ws' },
    ]
    const okReport = assertZeroEgress(compliantEndpoints, vnPolicy, 1_798_556_400_000)
    expect(okReport.compliant).toBe(true)
    expect(okReport.checkedCount).toBe(5)
    expect(okReport.allowedCount).toBe(5)
    expect(okReport.violations).toEqual([])

    const leakyEndpoints: RuntimeEndpointConfig[] = [
      ...compliantEndpoints,
      { name: 'cloud-telemetry', kind: 'telemetry', url: 'https://api.segment.io/v1/track' },
      { name: 'error-tracker', kind: 'analytics', url: 'https://o12345.ingest.sentry.io/api/1/envelope/' },
      { name: 'foreign-cloud-db', kind: 'storage', url: 'https://db.us-east-cloud.example.com/rest' },
      { name: 'plaintext-lan', kind: 'backup', url: 'http://192.168.10.20/backup' },
      { name: 'cred-leak', kind: 'sync', url: 'https://user:secret@sync.merchant-north.vn/v1' },
      { name: 'bad-scheme', kind: 'other', url: 'file:///etc/passwd' },
    ]

    const report = verifyZeroEgress(leakyEndpoints, vnPolicy, 1_798_556_400_000)
    expect(report.compliant).toBe(false)
    expect(report.violations.map((v) => [v.endpointName, v.code])).toEqual([
      ['bad-scheme', 'DISALLOWED_SCHEME'],
      ['cloud-telemetry', 'TELEMETRY_EGRESS_BLOCKED'],
      ['cred-leak', 'CREDENTIALS_IN_URL'],
      ['error-tracker', 'TELEMETRY_EGRESS_BLOCKED'],
      ['foreign-cloud-db', 'UNAUTHORIZED_ORIGIN'],
      ['plaintext-lan', 'INSECURE_NON_LOOPBACK'],
    ])

    expect(() => assertZeroEgress(leakyEndpoints, vnPolicy, 1_798_556_400_000)).toThrow(SyncError)
  })

  it('builds, serializes, verifies, and imports a full local switchback bundle with 0-minor-unit BigInt drift', () => {
    const t0 = 1_798_556_400_000
    const egressReport = assertZeroEgress(
      [{ name: 'local-sync', kind: 'sync', url: 'http://127.0.0.1:4310/sync' }],
      vnPolicy,
      t0,
    )

    // Include values well beyond Number.MAX_SAFE_INTEGER (9_007_199_254_740_991) to prove exact BigInt math.
    const ledgers: SovereignLedgerEntry[] = [
      {
        entryId: 'le-001',
        ledger: 'sales',
        currency: 'VND',
        accountCode: '5111',
        debitMinor: 0n,
        creditMinor: 12_500_000_000_000_003n,
        hlc: createHlc(t0, 'pos-01', 0),
        referenceId: 'ord-1001',
      },
      {
        entryId: 'le-002',
        ledger: 'sales',
        currency: 'VND',
        accountCode: '5111',
        debitMinor: 125_000n,
        creditMinor: 0n,
        hlc: createHlc(t0 + 10, 'pos-01', 1),
        referenceId: 'ret-1001',
        memo: 'partial return',
      },
      {
        entryId: 'le-003',
        ledger: 'payments',
        currency: 'VND',
        accountCode: '1111',
        debitMinor: 12_499_999_999_875_003n,
        creditMinor: 0n,
        hlc: createHlc(t0 + 20, 'pos-02', 0),
        referenceId: 'pay-1001',
      },
      {
        entryId: 'le-004',
        ledger: 'tax_vat',
        currency: 'VND',
        accountCode: '3331',
        debitMinor: 0n,
        creditMinor: 999_999_999_990_000n,
        hlc: createHlc(t0 + 30, 'pos-02', 1),
        referenceId: 'vat-1001',
      },
    ]

    const expectedTotals: ExpectedLedgerTotal[] = [
      {
        ledger: 'payments',
        currency: 'VND',
        entryCount: 1,
        totalDebitMinor: 12_499_999_999_875_003n,
        totalCreditMinor: 0n,
        netBalanceMinor: 12_499_999_999_875_003n,
      },
      {
        ledger: 'sales',
        currency: 'VND',
        entryCount: 2,
        totalDebitMinor: 125_000n,
        totalCreditMinor: 12_500_000_000_000_003n,
        netBalanceMinor: -12_499_999_999_875_003n,
      },
      {
        ledger: 'tax_vat',
        currency: 'VND',
        entryCount: 1,
        totalDebitMinor: 0n,
        totalCreditMinor: 999_999_999_990_000n,
        netBalanceMinor: -999_999_999_990_000n,
      },
    ]

    const bundle = buildSwitchbackBundle({
      bundleId: 'switchback-vn-2026-12-29',
      scope: SCOPE_B,
      residencyCountryCode: 'VN',
      exportedAtMs: t0 + 100,
      egressReport,
      ledgers,
      collections: [
        { entity: 'customer', records: [{ id: 'cust-1', name: 'Lan', creditLimitMinor: 50_000_000n }] },
        { entity: 'order', records: [{ id: 'ord-1001', totalMinor: 12_500_000_000_000_003n }] },
      ],
    })

    // Full JSON serialization -> parse -> fail-closed import roundtrip
    const wire = serializeSwitchbackBundle(bundle)
    const imported = importSwitchbackBundle(wire, {
      expectedResidencyCountryCode: 'VN',
      expectedTotals,
    })

    expect(imported.verification.valid).toBe(true)
    expect(imported.verification.zeroMinorUnitDrift).toBe(true)
    expect(imported.verification.manifestVerified).toBe(true)
    expect(imported.verification.egressVerified).toBe(true)
    expect(imported.verification.ledgerDeltas).toEqual([])
    expect(imported.ledgers).toHaveLength(4)
    expect(imported.ledgers.find((e) => e.entryId === 'le-001')!.creditMinor).toBe(12_500_000_000_000_003n)
    expect((imported.collections[0]!.records[0] as { creditLimitMinor: bigint }).creditLimitMinor).toBe(50_000_000n)

    // Planted fault 1: 1-minor-unit BigInt drift (1n) MUST fail closed!
    const parsed = parseSwitchbackBundle(wire)
    const drifted = {
      ...parsed,
      ledgers: parsed.ledgers.map((entry) =>
        entry.entryId === 'le-003' ? { ...entry, debitMinor: entry.debitMinor + 1n } : entry,
      ),
    }
    const driftedCheck = verifySwitchbackBundle(drifted, expectedTotals)
    expect(driftedCheck.valid).toBe(false)
    expect(driftedCheck.zeroMinorUnitDrift).toBe(false)
    expect(driftedCheck.ledgerDeltas[0]!.debitDriftMinor).toBe(1n)
    expect(() => importSwitchbackBundle(drifted, { expectedTotals })).toThrow(SyncError)

    // Planted fault 2: cross-border import residency mismatch MUST fail closed!
    expect(() =>
      importSwitchbackBundle(wire, { expectedResidencyCountryCode: 'SG' }),
    ).toThrow(expect.objectContaining({ code: 'RESIDENCY_MISMATCH' }))

    // Planted fault 3: building a switchback bundle with a failed egress report MUST fail closed!
    const failedEgress = verifyZeroEgress(
      [{ name: 'bad-telemetry', kind: 'telemetry', url: 'https://api.segment.io/v1/t' }],
      vnPolicy,
      t0,
    )
    expect(() =>
      buildSwitchbackBundle({
        bundleId: 'switchback-blocked',
        scope: SCOPE_A,
        residencyCountryCode: 'VN',
        exportedAtMs: t0,
        egressReport: failedEgress,
        ledgers,
        collections: [],
      }),
    ).toThrow(expect.objectContaining({ code: 'UNAUTHORIZED_EGRESS' }))
  })
})
