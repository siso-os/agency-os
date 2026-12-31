// Wave 5 W5-PR07 verification suite: white-label 3-mode client AI payment rail
// (BYOK, prepaid credit wallet, managed cap), stateless HMAC-SHA256 virtual-key
// gateway tokens, and zero-PII 100-client fleet heartbeat receiver.
import { performance } from 'node:perf_hooks'
import { describe, expect, it } from 'vitest'
import {
  AiBillingError,
  HEARTBEAT_SCHEMA_V2,
  MAX_HEARTBEAT_BYTES,
  MICRO_USD_PER_CENT,
  MICRO_USD_PER_USD,
  assertValidVirtualKey,
  assertWalletConservation,
  authorizeReserve,
  deriveClientHash,
  emptyBillingLedger,
  emptyFleetHeartbeatStore,
  getClientUsageSnapshot,
  ingestHeartbeat,
  mintVirtualKey,
  parseAndValidateHeartbeat,
  preflightGatewayCall,
  registerClientAccount,
  releaseReserve,
  settleUsage,
  summarizeFleetSla,
  topUpPrepaidWallet,
  verifyVirtualKey,
  verifyWalletConservation,
} from '../workspace/src/ai-billing/index.ts'

const BASE_MS = Date.UTC(2026, 6, 15, 12, 0, 0)
const BASE_SEC = Math.floor(BASE_MS / 1000)
const TEST_SECRET = ['gateway', 'hmac', 'signing', '2026', 'v1'].join('-')
const HASH_SALT = 'fleet-telemetry-salt-v1'

function makeHeartbeatJson(
  overrides: Record<string, unknown> = {},
  seed = 'client-000',
): string {
  return JSON.stringify({
    schema: HEARTBEAT_SCHEMA_V2,
    clientHash: deriveClientHash(seed, HASH_SALT),
    ts: BASE_SEC - 15,
    appVersion: 20260715,
    uptimeSec: 172_800,
    diskFreeMb: 18_432,
    ramFreeMb: 4_096,
    sqliteIntegrityOk: 1,
    backupAgeSec: 900,
    p95Ms: 74,
    errorCount5m: 0,
    pendingOutbox: 2,
    aiSpendTodayMicroUsd: 250_000,
    ...overrides,
  })
}

describe('3-mode client AI payment rail (BigInt microUsd)', () => {
  it('processes idempotent prepaid wallet top-ups and refuses conflicting event replays', () => {
    let state = registerClientAccount(emptyBillingLedger(), 'tenant-prepaid-01', {
      mode: 'prepaid_wallet',
      autoTopUpThresholdMicroUsd: 2n * MICRO_USD_PER_USD,
      autoTopUpAmountMicroUsd: 25n * MICRO_USD_PER_USD,
    })

    const first = topUpPrepaidWallet(state, {
      clientId: 'tenant-prepaid-01',
      stripeEventId: 'pay_evt_0001',
      amountMicroUsd: 10n * MICRO_USD_PER_USD,
      creditedAtMs: BASE_MS,
      referenceId: 'chk_ref_001',
    })
    expect(first.idempotentReplay).toBe(false)
    expect(first.availableMicroUsd).toBe(10_000_000n)
    expect(first.autoTopUp.triggered).toBe(false)
    state = first.state

    // Exact replay is a safe no-op and never double-credits.
    const replay = topUpPrepaidWallet(state, {
      clientId: 'tenant-prepaid-01',
      stripeEventId: 'pay_evt_0001',
      amountMicroUsd: 10n * MICRO_USD_PER_USD,
      creditedAtMs: BASE_MS + 5_000,
    })
    expect(replay.idempotentReplay).toBe(true)
    expect(replay.availableMicroUsd).toBe(10_000_000n)
    expect(replay.account.totalTopUpsMicroUsd).toBe(10_000_000n)

    // Replaying the same event ID with a different amount fails closed.
    expect(() =>
      topUpPrepaidWallet(state, {
        clientId: 'tenant-prepaid-01',
        stripeEventId: 'pay_evt_0001',
        amountMicroUsd: 11n * MICRO_USD_PER_USD,
        creditedAtMs: BASE_MS + 6_000,
      }),
    ).toThrowError(AiBillingError)

    try {
      topUpPrepaidWallet(state, {
        clientId: 'tenant-prepaid-01',
        stripeEventId: 'pay_evt_0001',
        amountMicroUsd: 11n * MICRO_USD_PER_USD,
        creditedAtMs: BASE_MS + 6_000,
      })
    } catch (err) {
      expect(err).toBeInstanceOf(AiBillingError)
      expect((err as AiBillingError).code).toBe('TOPUP_EVENT_CONFLICT')
      expect((err as AiBillingError).httpStatus).toBe(409)
    }

    // Replaying the same event ID against another tenant also fails closed.
    const twoTenants = registerClientAccount(state, 'tenant-prepaid-02', {
      mode: 'prepaid_wallet',
      autoTopUpThresholdMicroUsd: null,
      autoTopUpAmountMicroUsd: null,
    })
    expect(() =>
      topUpPrepaidWallet(twoTenants, {
        clientId: 'tenant-prepaid-02',
        stripeEventId: 'pay_evt_0001',
        amountMicroUsd: 10n * MICRO_USD_PER_USD,
        creditedAtMs: BASE_MS + 7_000,
      }),
    ).toThrow(/already processed/)
  })

  it('proves exact BigInt reserve, settle, refund, release conservation and triggers auto-top-up', () => {
    let state = registerClientAccount(emptyBillingLedger(), 'tenant-wallet-02', {
      mode: 'prepaid_wallet',
      autoTopUpThresholdMicroUsd: 1_500_000n,
      autoTopUpAmountMicroUsd: 10_000_000n,
    })

    state = topUpPrepaidWallet(state, {
      clientId: 'tenant-wallet-02',
      stripeEventId: 'pay_evt_a',
      amountMicroUsd: 3_000_001n,
      creditedAtMs: BASE_MS,
    }).state

    // Two concurrent reserves with sub-cent microUsd precision (impossible without drift in float).
    const r1 = authorizeReserve(state, {
      clientId: 'tenant-wallet-02',
      reserveId: 'res-1',
      model: 'fast-model-v1',
      estimatedCostMicroUsd: 1_200_333n,
      nowMs: BASE_MS + 1_000,
    })
    expect(r1.ok).toBe(true)
    if (!r1.ok) throw new Error('expected ok')
    expect(r1.usePlatformPool).toBe(true)
    expect(r1.availableMicroUsd).toBe(1_799_668n)
    expect(r1.autoTopUp.triggered).toBe(false)
    state = r1.state

    const r2 = authorizeReserve(state, {
      clientId: 'tenant-wallet-02',
      reserveId: 'res-2',
      model: 'fast-model-v1',
      estimatedCostMicroUsd: 700_001n,
      nowMs: BASE_MS + 2_000,
    })
    expect(r2.ok).toBe(true)
    if (!r2.ok) throw new Error('expected ok')
    expect(r2.availableMicroUsd).toBe(1_099_667n)
    expect(r2.autoTopUp.triggered).toBe(true)
    expect(r2.autoTopUp.recommendedTopUpMicroUsd).toBe(10_000_000n)
    state = r2.state

    // Settle r1 for less than estimated -> unused reserve refunded exactly.
    const s1 = settleUsage(state, {
      clientId: 'tenant-wallet-02',
      reserveId: 'res-1',
      actualCostMicroUsd: 400_111n,
      settledAtMs: BASE_MS + 3_000,
    })
    expect(s1.chargedMicroUsd).toBe(400_111n)
    expect(s1.refundedMicroUsd).toBe(800_222n)
    expect(s1.overageMicroUsd).toBe(0n)
    expect(s1.availableMicroUsd).toBe(1_899_889n)
    expect(s1.autoTopUp.triggered).toBe(false)
    state = s1.state

    // Release r2 completely (aborted upstream call -> 100% reserve returned).
    const rel2 = releaseReserve(state, {
      clientId: 'tenant-wallet-02',
      reserveId: 'res-2',
      releasedAtMs: BASE_MS + 4_000,
    })
    expect(rel2.releasedMicroUsd).toBe(700_001n)
    expect(rel2.availableMicroUsd).toBe(2_599_890n)
    state = rel2.state

    const account = state.accounts['tenant-wallet-02']!
    const proof = assertWalletConservation(account)
    expect(proof.ok).toBe(true)
    expect(proof.sumTopUpsMicroUsd).toBe(3_000_001n)
    expect(proof.sumSettledMicroUsd).toBe(400_111n)
    expect(proof.sumActiveReservesMicroUsd).toBe(0n)
    expect(proof.expectedAvailableMicroUsd).toBe(2_599_890n)
    expect(proof.sumTopUpsMicroUsd - proof.sumSettledMicroUsd - proof.sumActiveReservesMicroUsd).toBe(
      account.availableMicroUsd,
    )

    // Verify conservation detector catches any planted balance corruption.
    const corrupted = { ...account, availableMicroUsd: account.availableMicroUsd + 1n }
    expect(verifyWalletConservation(corrupted).ok).toBe(false)
    expect(() => assertWalletConservation(corrupted)).toThrow(/conservation/i)
  })

  it('refuses prepaid wallet calls fail-closed with HTTP 402 and invokes zero upstream calls when balance is insufficient', () => {
    let state = registerClientAccount(emptyBillingLedger(), 'tenant-low-03', {
      mode: 'prepaid_wallet',
      autoTopUpThresholdMicroUsd: 500_000n,
      autoTopUpAmountMicroUsd: 5_000_000n,
    })
    state = topUpPrepaidWallet(state, {
      clientId: 'tenant-low-03',
      stripeEventId: 'pay_evt_low',
      amountMicroUsd: 499_999n,
      creditedAtMs: BASE_MS,
    }).state

    let upstreamCalls = 0
    const callUpstreamIfAuthorized = (estimatedCostMicroUsd: bigint) => {
      const decision = authorizeReserve(state, {
        clientId: 'tenant-low-03',
        reserveId: 'res-over',
        model: 'reason-pro-v1',
        estimatedCostMicroUsd,
        nowMs: BASE_MS + 1_000,
      })
      if (!decision.ok) return decision
      upstreamCalls += 1
      return decision
    }

    const denied = callUpstreamIfAuthorized(500_000n)
    expect(denied.ok).toBe(false)
    if (denied.ok) throw new Error('expected 402 refusal')
    expect(denied.httpStatus).toBe(402)
    expect(denied.code).toBe('PAYMENT_REQUIRED_INSUFFICIENT_FUNDS')
    expect(denied.usePlatformPool).toBe(false)
    expect(denied.availableMicroUsd).toBe(499_999n)
    expect(denied.requiredMicroUsd).toBe(500_000n)
    expect(denied.autoTopUp.triggered).toBe(true)
    expect(upstreamCalls).toBe(0)
  })

  it('enforces BYOK ROI metering, hard utilization/spend caps, and ZERO platform pool failover', () => {
    let state = registerClientAccount(emptyBillingLedger(), 'tenant-byok-01', {
      mode: 'byok',
      hasClientCredential: true,
      credentialRef: 'vault:byok-key-01',
      allowPlatformPoolFailover: false,
      dailyCapMicroUsd: 1_000_000n,
      monthlyCapMicroUsd: 10_000_000n,
      maxUtilizationBps: 8_000, // hard stop at 80% = 800_000n/day
    })

    // Cannot credit a BYOK account as a prepaid wallet.
    expect(() =>
      topUpPrepaidWallet(state, {
        clientId: 'tenant-byok-01',
        stripeEventId: 'pay_evt_byok_nope',
        amountMicroUsd: 1_000_000n,
        creditedAtMs: BASE_MS,
      }),
    ).toThrow(/byok mode/)

    let upstreamCalls = 0
    const first = authorizeReserve(state, {
      clientId: 'tenant-byok-01',
      reserveId: 'byok-res-1',
      model: 'reason-pro-v1',
      estimatedCostMicroUsd: 600_000n,
      nowMs: BASE_MS,
    })
    expect(first.ok).toBe(true)
    if (!first.ok) throw new Error('expected ok')
    expect(first.usePlatformPool).toBe(false)
    upstreamCalls += 1
    state = settleUsage(first.state, {
      clientId: 'tenant-byok-01',
      reserveId: 'byok-res-1',
      actualCostMicroUsd: 550_000n,
      settledAtMs: BASE_MS + 1_000,
    }).state

    // 550_000n used + 300_000n requested = 850_000n > 800_000n (80% cap) -> HTTP 402, ZERO failover!
    const capped = authorizeReserve(state, {
      clientId: 'tenant-byok-01',
      reserveId: 'byok-res-2',
      model: 'reason-pro-v1',
      estimatedCostMicroUsd: 300_000n,
      nowMs: BASE_MS + 2_000,
    })
    expect(capped.ok).toBe(false)
    if (capped.ok) throw new Error('expected 402')
    expect(capped.httpStatus).toBe(402)
    expect(capped.code).toBe('PAYMENT_REQUIRED_BYOK_CAP_EXCEEDED')
    expect(capped.usePlatformPool).toBe(false)
    expect(upstreamCalls).toBe(1)

    const snapshot = getClientUsageSnapshot(state, 'tenant-byok-01', BASE_MS + 2_000)
    expect(snapshot.daySettledMicroUsd).toBe(550_000n)
    expect(snapshot.remainingDailyMicroUsd).toBe(250_000n)

    // Missing BYOK key refuses immediately with HTTP 402 and ZERO platform pool failover.
    const noKeyState = registerClientAccount(state, 'tenant-byok-missing', {
      mode: 'byok',
      hasClientCredential: false,
      credentialRef: null,
      allowPlatformPoolFailover: false,
      dailyCapMicroUsd: 5_000_000n,
      monthlyCapMicroUsd: null,
    })
    const missingRes = authorizeReserve(noKeyState, {
      clientId: 'tenant-byok-missing',
      reserveId: 'byok-miss-1',
      model: 'fast-model-v1',
      estimatedCostMicroUsd: 10_000n,
      nowMs: BASE_MS,
    })
    expect(missingRes.ok).toBe(false)
    if (missingRes.ok) throw new Error('expected 402')
    expect(missingRes.httpStatus).toBe(402)
    expect(missingRes.code).toBe('PAYMENT_REQUIRED_BYOK_KEY_MISSING')
    expect(missingRes.usePlatformPool).toBe(false)
  })

  it('enforces managed_cap hard daily and monthly stops at 100% cap with HTTP 402', () => {
    let state = registerClientAccount(emptyBillingLedger(), 'tenant-managed-01', {
      mode: 'managed_cap',
      dailyCapMicroUsd: 2n * MICRO_USD_PER_USD,
      monthlyAllowanceMicroUsd: 3n * MICRO_USD_PER_USD,
    })

    // Consume 100% of daily cap on Day 1.
    const d1 = authorizeReserve(state, {
      clientId: 'tenant-managed-01',
      reserveId: 'm-1',
      model: 'fast-model-v1',
      estimatedCostMicroUsd: 2n * MICRO_USD_PER_USD,
      nowMs: BASE_MS,
    })
    expect(d1.ok).toBe(true)
    if (!d1.ok) throw new Error('expected ok')
    state = settleUsage(d1.state, {
      clientId: 'tenant-managed-01',
      reserveId: 'm-1',
      actualCostMicroUsd: 2n * MICRO_USD_PER_USD,
      settledAtMs: BASE_MS + 1_000,
    }).state

    // Even 1 microUsd over daily cap triggers HTTP 402.
    const d1Over = authorizeReserve(state, {
      clientId: 'tenant-managed-01',
      reserveId: 'm-2',
      model: 'fast-model-v1',
      estimatedCostMicroUsd: 1n,
      nowMs: BASE_MS + 2_000,
    })
    expect(d1Over.ok).toBe(false)
    if (d1Over.ok) throw new Error('expected 402')
    expect(d1Over.httpStatus).toBe(402)
    expect(d1Over.code).toBe('PAYMENT_REQUIRED_MANAGED_CAP_EXCEEDED')

    // Next UTC day resets daily bucket, leaving 1 USD remaining in the monthly allowance.
    const nextDayMs = BASE_MS + 86_400_000
    const d2OverMonth = authorizeReserve(state, {
      clientId: 'tenant-managed-01',
      reserveId: 'm-3',
      model: 'fast-model-v1',
      estimatedCostMicroUsd: 1n * MICRO_USD_PER_USD + 1n,
      nowMs: nextDayMs,
    })
    expect(d2OverMonth.ok).toBe(false)
    if (d2OverMonth.ok) throw new Error('expected 402')
    expect(d2OverMonth.httpStatus).toBe(402)
    expect(d2OverMonth.code).toBe('PAYMENT_REQUIRED_MANAGED_CAP_EXCEEDED')

    // Exactly 1 USD fits within 100% of monthly cap.
    const d2Exact = authorizeReserve(state, {
      clientId: 'tenant-managed-01',
      reserveId: 'm-4',
      model: 'fast-model-v1',
      estimatedCostMicroUsd: 1n * MICRO_USD_PER_USD,
      nowMs: nextDayMs,
    })
    expect(d2Exact.ok).toBe(true)
    if (!d2Exact.ok) throw new Error('expected ok')
    expect(d2Exact.availableMicroUsd).toBe(0n)
  })
})

describe('stateless HMAC-SHA256 virtual-key gateway token', () => {
  it('mints and verifies tokens in constant time and fails closed on tamper, expiry, revocation, model, and budget', () => {
    const minted = mintVirtualKey({
      secret: TEST_SECRET,
      clientId: 'tenant-vkey-01',
      mode: 'prepaid_wallet',
      keyVersion: 2,
      issuedAt: BASE_MS,
      expiresAt: BASE_MS + 3_600_000,
      allowedModels: ['fast-model-v1', 'summary-model-v2'],
      maxRequestMicroUsd: 250_000n,
    })

    expect(minted.token.startsWith('vk1.')).toBe(true)
    expect(minted.claims.allowedModels).toEqual(['fast-model-v1', 'summary-model-v2'])

    const ok = verifyVirtualKey({
      token: minted.token,
      secret: TEST_SECRET,
      nowMs: BASE_MS + 60_000,
      requestedModel: 'fast-model-v1',
      estimatedCostMicroUsd: 250_000n,
      expectedClientId: 'tenant-vkey-01',
      minKeyVersionByClient: { 'tenant-vkey-01': 2 },
    })
    expect(ok.ok).toBe(true)
    if (!ok.ok) throw new Error('expected valid virtual key')
    expect(ok.claims).toEqual(minted.claims)

    // Tampered payload character fails closed.
    const [prefix, payload, mac] = minted.token.split('.')
    const flippedPayload = (payload![0] === 'A' ? 'B' : 'A') + payload!.slice(1)
    const tamperedPayload = verifyVirtualKey({
      token: `${prefix}.${flippedPayload}.${mac}`,
      secret: TEST_SECRET,
      nowMs: BASE_MS + 60_000,
    })
    expect(tamperedPayload.ok).toBe(false)
    if (!tamperedPayload.ok) {
      expect(tamperedPayload.code).toBe('VKEY_SIGNATURE_INVALID')
      expect(tamperedPayload.httpStatus).toBe(401)
    }

    // Tampered MAC fails closed.
    const flippedMac = (mac![0] === 'A' ? 'B' : 'A') + mac!.slice(1)
    const tamperedMac = verifyVirtualKey({
      token: `${prefix}.${payload}.${flippedMac}`,
      secret: TEST_SECRET,
      nowMs: BASE_MS + 60_000,
    })
    expect(tamperedMac.ok).toBe(false)
    if (!tamperedMac.ok) expect(tamperedMac.code).toBe('VKEY_SIGNATURE_INVALID')

    // Wrong signing secret fails closed.
    const wrongSecret = verifyVirtualKey({
      token: minted.token,
      secret: ['different', 'gateway', 'signing', 'v2'].join('-'),
      nowMs: BASE_MS + 60_000,
    })
    expect(wrongSecret.ok).toBe(false)
    if (!wrongSecret.ok) expect(wrongSecret.code).toBe('VKEY_SIGNATURE_INVALID')

    // Expired token fails closed (at exact expiresAt boundary and after).
    const expired = verifyVirtualKey({
      token: minted.token,
      secret: TEST_SECRET,
      nowMs: BASE_MS + 3_600_000,
    })
    expect(expired.ok).toBe(false)
    if (!expired.ok) expect(expired.code).toBe('VKEY_EXPIRED')

    // Not-yet-valid token fails closed.
    const early = verifyVirtualKey({
      token: minted.token,
      secret: TEST_SECRET,
      nowMs: BASE_MS - 1,
    })
    expect(early.ok).toBe(false)
    if (!early.ok) expect(early.code).toBe('VKEY_NOT_YET_VALID')

    // Instant keyId revocation fails closed.
    const revokedById = verifyVirtualKey({
      token: minted.token,
      secret: TEST_SECRET,
      nowMs: BASE_MS + 60_000,
      revokedKeyIds: new Set([minted.claims.keyId]),
    })
    expect(revokedById.ok).toBe(false)
    if (!revokedById.ok) expect(revokedById.code).toBe('VKEY_REVOKED')

    // Instant minKeyVersion rotation revokes older versions immediately.
    const revokedByVersion = verifyVirtualKey({
      token: minted.token,
      secret: TEST_SECRET,
      nowMs: BASE_MS + 60_000,
      minKeyVersionByClient: { 'tenant-vkey-01': 3 },
    })
    expect(revokedByVersion.ok).toBe(false)
    if (!revokedByVersion.ok) expect(revokedByVersion.code).toBe('VKEY_VERSION_REVOKED')

    // Disallowed model fails closed with HTTP 403.
    const wrongModel = verifyVirtualKey({
      token: minted.token,
      secret: TEST_SECRET,
      nowMs: BASE_MS + 60_000,
      requestedModel: 'expensive-frontier-v9',
    })
    expect(wrongModel.ok).toBe(false)
    if (!wrongModel.ok) {
      expect(wrongModel.code).toBe('VKEY_MODEL_NOT_ALLOWED')
      expect(wrongModel.httpStatus).toBe(403)
    }

    // Over-budget request fails closed with HTTP 402.
    const overBudget = verifyVirtualKey({
      token: minted.token,
      secret: TEST_SECRET,
      nowMs: BASE_MS + 60_000,
      requestedModel: 'fast-model-v1',
      estimatedCostMicroUsd: 250_001n,
    })
    expect(overBudget.ok).toBe(false)
    if (!overBudget.ok) {
      expect(overBudget.code).toBe('VKEY_BUDGET_EXCEEDED')
      expect(overBudget.httpStatus).toBe(402)
    }

    expect(() =>
      assertValidVirtualKey({
        token: minted.token,
        secret: TEST_SECRET,
        nowMs: BASE_MS + 60_000,
        requestedModel: 'expensive-frontier-v9',
      }),
    ).toThrowError(AiBillingError)
  })

  it('combines virtual-key verification and prepaid wallet reserve in preflightGatewayCall with 0 upstream calls on refusal', () => {
    let state = registerClientAccount(emptyBillingLedger(), 'tenant-combo-01', {
      mode: 'prepaid_wallet',
      autoTopUpThresholdMicroUsd: 100_000n,
      autoTopUpAmountMicroUsd: 5_000_000n,
    })
    state = topUpPrepaidWallet(state, {
      clientId: 'tenant-combo-01',
      stripeEventId: 'pay_evt_combo',
      amountMicroUsd: 300_000n,
      creditedAtMs: BASE_MS,
    }).state

    const { token } = mintVirtualKey({
      secret: TEST_SECRET,
      clientId: 'tenant-combo-01',
      mode: 'prepaid_wallet',
      keyVersion: 1,
      issuedAt: BASE_MS,
      expiresAt: BASE_MS + 3_600_000,
      allowedModels: ['fast-model-v1'],
      maxRequestMicroUsd: 400_000n,
    })

    let upstreamCalls = 0
    const execute = (reserveId: string, model: string, est: bigint) => {
      const gate = preflightGatewayCall({
        state,
        token,
        secret: TEST_SECRET,
        reserveId,
        requestedModel: model,
        estimatedCostMicroUsd: est,
        nowMs: BASE_MS + 10_000,
      })
      if (!gate.ok) return gate
      upstreamCalls += 1
      state = gate.state
      return gate
    }

    // Wrong model blocked at virtual_key stage (0 upstream calls).
    const badModel = execute('g-1', 'forbidden-model', 100_000n)
    expect(badModel.ok).toBe(false)
    if (!badModel.ok) expect(badModel.stage).toBe('virtual_key')
    expect(upstreamCalls).toBe(0)

    // Balance 300k < requested 350k blocked at billing_rail stage with HTTP 402 (0 upstream calls).
    const insufficient = execute('g-2', 'fast-model-v1', 350_000n)
    expect(insufficient.ok).toBe(false)
    if (!insufficient.ok) {
      expect(insufficient.stage).toBe('billing_rail')
      expect(insufficient.httpStatus).toBe(402)
      expect(insufficient.code).toBe('PAYMENT_REQUIRED_INSUFFICIENT_FUNDS')
    }
    expect(upstreamCalls).toBe(0)

    // Valid call passes both layers and settles cleanly.
    const allowed = execute('g-3', 'fast-model-v1', 250_000n)
    expect(allowed.ok).toBe(true)
    expect(upstreamCalls).toBe(1)

    const settled = settleUsage(state, {
      clientId: 'tenant-combo-01',
      reserveId: 'g-3',
      actualCostMicroUsd: 120_000n,
      settledAtMs: BASE_MS + 12_000,
    })
    expect(settled.refundedMicroUsd).toBe(130_000n)
    expect(settled.availableMicroUsd).toBe(180_000n)
    expect(assertWalletConservation(settled.account).ok).toBe(true)
  })
})

describe('zero-PII 100-client fleet heartbeat receiver (ops.client-health/2)', () => {
  it('accepts valid integers-only heartbeats and hard-refuses > 1024 byte payloads and planted PII', () => {
    const valid = parseAndValidateHeartbeat(makeHeartbeatJson({ appVersion: '2.4.1' }))
    expect(valid.ok).toBe(true)
    if (valid.ok) {
      expect(valid.byteLength).toBeLessThanOrEqual(MAX_HEARTBEAT_BYTES)
      expect(valid.heartbeat.aiSpendTodayMicroUsd).toBe(250_000n)
      expect(valid.heartbeat.appVersion).toBe('2.4.1')
    }

    // Hard-refuses > 1024 byte payload even when syntactically valid JSON.
    const padded = ' '.repeat(1025 - makeHeartbeatJson().length) + makeHeartbeatJson()
    expect(new TextEncoder().encode(padded).byteLength).toBe(1025)
    const oversized = parseAndValidateHeartbeat(padded)
    expect(oversized.ok).toBe(false)
    if (!oversized.ok) {
      expect(oversized.httpStatus).toBe(413)
      expect(oversized.code).toBe('HEARTBEAT_PAYLOAD_TOO_LARGE')
    }

    // Planted PII cases must all be hard-refused and NEVER echoed back in error messages.
    const piiPayloads: Array<[string, Record<string, unknown>, string]> = [
      ['extra email field', { email: 'owner@merchant.example' }, 'owner@merchant.example'],
      ['extra customer name', { customerName: 'Jane Merchant' }, 'Jane Merchant'],
      ['extra file path', { dbPath: '/var/lib/shop/data.sqlite' }, '/var/lib/shop/data.sqlite'],
      ['extra SQL query', { lastSql: 'SELECT * FROM invoices WHERE id = 1' }, 'SELECT * FROM invoices'],
      ['extra prompt text', { prompt: 'Summarize Q3 payroll' }, 'Summarize Q3 payroll'],
      ['PII smuggled in clientHash', { clientHash: 'owner@merchant.example' }, 'owner@merchant.example'],
      ['PII smuggled in appVersion', { appVersion: '2.4.0-merchant-private' }, 'merchant-private'],
      ['SQL smuggled in integer metric', { p95Ms: 'SELECT 1' }, 'SELECT 1'],
    ]

    for (const [label, override, secretMarker] of piiPayloads) {
      const res = parseAndValidateHeartbeat(makeHeartbeatJson(override))
      expect(res.ok, label).toBe(false)
      if (!res.ok) {
        expect(res.httpStatus, label).toBe(422)
        expect(res.code, label).toBe('HEARTBEAT_PII_DETECTED')
        expect(res.reason, `${label} must not echo PII`).not.toContain(secretMarker)
      }
    }

    // Unexpected purely numeric field is also hard-refused by strict allowlist.
    const extraNumeric = parseAndValidateHeartbeat(makeHeartbeatJson({ extraMetric: 42 }))
    expect(extraNumeric.ok).toBe(false)
    if (!extraNumeric.ok) {
      expect(extraNumeric.httpStatus).toBe(422)
      expect(extraNumeric.code).toBe('HEARTBEAT_UNEXPECTED_FIELD')
    }

    // Non-integer float, negative metric, and non-binary sqliteIntegrityOk fail closed.
    for (const bad of [
      { p95Ms: 12.5 },
      { diskFreeMb: -1 },
      { sqliteIntegrityOk: 2 },
    ]) {
      const res = parseAndValidateHeartbeat(makeHeartbeatJson(bad))
      expect(res.ok).toBe(false)
      if (!res.ok) expect(res.code).toBe('HEARTBEAT_INVALID_VALUE')
    }
  })

  it('ignores stale out-of-order packets and rejects future-skewed timestamps', () => {
    let store = emptyFleetHeartbeatStore()
    const fresh = ingestHeartbeat(store, makeHeartbeatJson({ ts: BASE_SEC - 10, p95Ms: 50 }, 'node-a'), BASE_SEC)
    expect(fresh.ok).toBe(true)
    if (!fresh.ok) throw new Error('expected ok')
    store = fresh.store

    const stale = ingestHeartbeat(store, makeHeartbeatJson({ ts: BASE_SEC - 60, p95Ms: 9_999 }, 'node-a'), BASE_SEC)
    expect(stale.ok).toBe(true)
    if (stale.ok) {
      expect(stale.staleIgnored).toBe(true)
      expect(stale.heartbeat.p95Ms).toBe(50)
    }

    const future = ingestHeartbeat(store, makeHeartbeatJson({ ts: BASE_SEC + 120 }, 'node-b'), BASE_SEC)
    expect(future.ok).toBe(false)
    if (!future.ok) expect(future.code).toBe('HEARTBEAT_TIMESTAMP_FUTURE')
  })

  it('aggregates 120-client fleet SLA summary (healthy/degraded/offline/backup_stale/disk_low) in < 5ms', () => {
    let store = emptyFleetHeartbeatStore()
    const total = 120
    let expectedTotalSpend = 0n

    for (let i = 0; i < total; i += 1) {
      const spend = (i + 1) * Number(MICRO_USD_PER_CENT) // exact integer microUsd
      expectedTotalSpend += BigInt(spend)

      let overrides: Record<string, unknown> = { aiSpendTodayMicroUsd: spend }
      if (i < 5) {
        // 5 offline clients (> 300s old)
        overrides = { ...overrides, ts: BASE_SEC - 600 }
      } else if (i < 11) {
        // 6 disk_low clients (< 2048 MB)
        overrides = { ...overrides, diskFreeMb: 1_024 }
      } else if (i < 18) {
        // 7 backup_stale clients (> 86400s)
        overrides = { ...overrides, backupAgeSec: 120_000 }
      } else if (i < 26) {
        // 8 degraded clients (mix of sqlite integrity failure, latency, errors, outbox)
        overrides =
          i === 18
            ? { ...overrides, sqliteIntegrityOk: 0 }
            : i < 21
              ? { ...overrides, p95Ms: 1_850 }
              : i < 24
                ? { ...overrides, errorCount5m: 25 }
                : { ...overrides, pendingOutbox: 250 }
      }

      const res = ingestHeartbeat(store, makeHeartbeatJson(overrides, `fleet-node-${i}`), BASE_SEC)
      expect(res.ok).toBe(true)
      if (!res.ok) throw new Error('expected valid heartbeat')
      store = res.store
    }

    // Warm up JIT once, then time the 120-client SLA summary strictly under 5ms.
    summarizeFleetSla(store, BASE_SEC)
    const startMs = performance.now()
    const summary = summarizeFleetSla(store, BASE_SEC)
    const elapsedMs = performance.now() - startMs

    expect(summary.totalClients).toBe(120)
    expect(summary.counts).toEqual({
      offline: 5,
      disk_low: 6,
      backup_stale: 7,
      degraded: 8,
      healthy: 94,
    })
    expect(summary.alertCounts).toEqual({
      offline: 5,
      disk_low: 6,
      backup_stale: 7,
      degraded: 8,
      sqliteIntegrityFailed: 1,
    })
    expect(summary.healthyRatioBps).toBe(Math.floor((94 * 10_000) / 120))
    expect(summary.totalAiSpendTodayMicroUsd).toBe(expectedTotalSpend)
    expect(summary.maxP95Ms).toBe(1_850)
    expect(summary.worstClients).toHaveLength(26)
    expect(summary.worstClients[0]!.status).toBe('offline')
    expect(elapsedMs).toBeLessThan(5)
  })
})
