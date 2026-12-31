// Pure BigInt-exact (microUsd = 10^-6 USD) 3-mode client AI payment rail supporting:
// 1. `byok` (client credential metered for ROI visibility, hard spend/utilization caps, ZERO platform pool failover)
// 2. `prepaid_wallet` (idempotent Stripe top-ups, reserve/settle/refund conservation, auto-top-up trigger, HTTP 402 fail-closed)
// 3. `managed_cap` (fixed monthly allowance + optional daily sub-cap, hard HTTP 402 stop at 100%)

import {
  AiBillingError,
  MAX_UTILIZATION_BPS,
  type AuthorizeReserveInput,
  type AuthorizeReserveResult,
  type AutoTopUpTrigger,
  type BillingLedgerState,
  type ByokConfig,
  type ClientAccountState,
  type ClientBillingConfig,
  type ClientUsageSnapshot,
  type LedgerEntry,
  type ManagedCapConfig,
  type PrepaidWalletConfig,
  type ReleaseReserveInput,
  type ReleaseReserveResult,
  type ReserveRecord,
  type SettleUsageInput,
  type SettleUsageResult,
  type TopUpRecord,
  type TopUpWalletInput,
  type TopUpWalletResult,
  type WalletConservationProof,
} from './model.ts'

const NON_EMPTY_ID = /^[A-Za-z0-9._:@/-]{1,128}$/

function assertId(value: string, label: string): string {
  if (typeof value !== 'string' || !NON_EMPTY_ID.test(value.trim())) {
    throw new AiBillingError('INVALID_INPUT', `${label} must be a non-empty identifier (1..128 safe chars).`)
  }
  return value.trim()
}

function assertClockMs(value: number, label: string): void {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new AiBillingError('INVALID_CLOCK', `${label} must be a non-negative safe integer epoch ms.`)
  }
}

function assertNonNegativeMicroUsd(value: bigint, label: string): void {
  if (typeof value !== 'bigint' || value < 0n) {
    throw new AiBillingError('INVALID_AMOUNT', `${label} must be a non-negative bigint in microUsd.`)
  }
}

function assertPositiveMicroUsd(value: bigint, label: string): void {
  if (typeof value !== 'bigint' || value <= 0n) {
    throw new AiBillingError('INVALID_AMOUNT', `${label} must be a positive bigint in microUsd.`)
  }
}

function utcPeriodKeys(epochMs: number): { readonly dayKey: string; readonly monthKey: string } {
  const iso = new Date(epochMs).toISOString()
  return {
    dayKey: iso.slice(0, 10),
    monthKey: iso.slice(0, 7),
  }
}

export function effectiveCap(cap: bigint | null, maxUtilizationBps: number): bigint | null {
  if (cap === null) return null
  return (cap * BigInt(maxUtilizationBps)) / BigInt(MAX_UTILIZATION_BPS)
}

function validateConfig(config: ClientBillingConfig): ClientBillingConfig {
  if (config.mode === 'byok') {
    if (config.allowPlatformPoolFailover !== false) {
      throw new AiBillingError(
        'INVALID_CAP',
        'BYOK accounts must keep allowPlatformPoolFailover strictly false (zero platform pool failover).',
      )
    }
    if (typeof config.hasClientCredential !== 'boolean') {
      throw new AiBillingError('INVALID_INPUT', 'hasClientCredential must be a boolean.')
    }
    if (config.dailyCapMicroUsd !== null) assertPositiveMicroUsd(config.dailyCapMicroUsd, 'dailyCapMicroUsd')
    if (config.monthlyCapMicroUsd !== null) assertPositiveMicroUsd(config.monthlyCapMicroUsd, 'monthlyCapMicroUsd')
    if (
      config.dailyCapMicroUsd !== null &&
      config.monthlyCapMicroUsd !== null &&
      config.dailyCapMicroUsd > config.monthlyCapMicroUsd
    ) {
      throw new AiBillingError('INVALID_CAP', 'dailyCapMicroUsd cannot exceed monthlyCapMicroUsd.')
    }
    const bps = config.maxUtilizationBps ?? MAX_UTILIZATION_BPS
    if (!Number.isSafeInteger(bps) || bps < 1 || bps > MAX_UTILIZATION_BPS) {
      throw new AiBillingError('INVALID_CAP', 'maxUtilizationBps must be an integer between 1 and 10000.')
    }
    const normalized: ByokConfig = {
      mode: 'byok',
      hasClientCredential: config.hasClientCredential,
      credentialRef: config.credentialRef ? assertId(config.credentialRef, 'credentialRef') : null,
      allowPlatformPoolFailover: false,
      dailyCapMicroUsd: config.dailyCapMicroUsd,
      monthlyCapMicroUsd: config.monthlyCapMicroUsd,
      maxUtilizationBps: bps,
    }
    return normalized
  }

  if (config.mode === 'prepaid_wallet') {
    if (config.autoTopUpThresholdMicroUsd !== null) {
      assertNonNegativeMicroUsd(config.autoTopUpThresholdMicroUsd, 'autoTopUpThresholdMicroUsd')
    }
    if (config.autoTopUpAmountMicroUsd !== null) {
      assertPositiveMicroUsd(config.autoTopUpAmountMicroUsd, 'autoTopUpAmountMicroUsd')
    }
    if (config.autoTopUpThresholdMicroUsd !== null && config.autoTopUpAmountMicroUsd === null) {
      throw new AiBillingError('INVALID_CAP', 'autoTopUpAmountMicroUsd is required when autoTopUpThresholdMicroUsd is set.')
    }
    if (config.maxSingleRequestMicroUsd !== undefined && config.maxSingleRequestMicroUsd !== null) {
      assertPositiveMicroUsd(config.maxSingleRequestMicroUsd, 'maxSingleRequestMicroUsd')
    }
    const normalized: PrepaidWalletConfig = {
      mode: 'prepaid_wallet',
      autoTopUpThresholdMicroUsd: config.autoTopUpThresholdMicroUsd,
      autoTopUpAmountMicroUsd: config.autoTopUpAmountMicroUsd,
      ...(config.maxSingleRequestMicroUsd !== undefined
        ? { maxSingleRequestMicroUsd: config.maxSingleRequestMicroUsd }
        : {}),
    }
    return normalized
  }

  if (config.mode === 'managed_cap') {
    assertPositiveMicroUsd(config.monthlyAllowanceMicroUsd, 'monthlyAllowanceMicroUsd')
    if (config.dailyCapMicroUsd !== null) {
      assertPositiveMicroUsd(config.dailyCapMicroUsd, 'dailyCapMicroUsd')
      if (config.dailyCapMicroUsd > config.monthlyAllowanceMicroUsd) {
        throw new AiBillingError('INVALID_CAP', 'dailyCapMicroUsd cannot exceed monthlyAllowanceMicroUsd.')
      }
    }
    if (config.maxSingleRequestMicroUsd !== undefined && config.maxSingleRequestMicroUsd !== null) {
      assertPositiveMicroUsd(config.maxSingleRequestMicroUsd, 'maxSingleRequestMicroUsd')
    }
    const normalized: ManagedCapConfig = {
      mode: 'managed_cap',
      monthlyAllowanceMicroUsd: config.monthlyAllowanceMicroUsd,
      dailyCapMicroUsd: config.dailyCapMicroUsd,
      ...(config.maxSingleRequestMicroUsd !== undefined
        ? { maxSingleRequestMicroUsd: config.maxSingleRequestMicroUsd }
        : {}),
    }
    return normalized
  }

  throw new AiBillingError('INVALID_INPUT', 'Unsupported client billing mode.')
}

function addBucket(
  buckets: Readonly<Record<string, bigint>>,
  key: string,
  delta: bigint,
): Readonly<Record<string, bigint>> {
  const next = (buckets[key] ?? 0n) + delta
  if (next < 0n) {
    throw new AiBillingError('CONSERVATION_INVARIANT_VIOLATION', `Period bucket ${key} went negative.`, 500)
  }
  return { ...buckets, [key]: next }
}

function requireAccount(state: BillingLedgerState, clientId: string): ClientAccountState {
  const account = state.accounts[clientId]
  if (!account) {
    throw new AiBillingError('CLIENT_NOT_FOUND', `Client account ${clientId} is not registered.`, 404)
  }
  return account
}

/** Creates an empty immutable AI billing ledger state. */
export function emptyBillingLedger(): BillingLedgerState {
  return {
    accounts: {},
    processedTopUpEvents: {},
  }
}

/** Registers a client account under one of the 3 funding modes (`byok`, `prepaid_wallet`, `managed_cap`). */
export function registerClientAccount(
  state: BillingLedgerState,
  clientIdInput: string,
  configInput: ClientBillingConfig,
): BillingLedgerState {
  const clientId = assertId(clientIdInput, 'clientId')
  if (state.accounts[clientId]) {
    throw new AiBillingError('CLIENT_ALREADY_EXISTS', `Client account ${clientId} already exists.`, 409)
  }
  const config = validateConfig(configInput)
  const account: ClientAccountState = {
    clientId,
    config,
    topUpsByEventId: {},
    reserves: {},
    totalTopUpsMicroUsd: 0n,
    totalSettledMicroUsd: 0n,
    totalActiveReservesMicroUsd: 0n,
    availableMicroUsd: 0n,
    settledByDayMicroUsd: {},
    settledByMonthMicroUsd: {},
    activeReservesByDayMicroUsd: {},
    activeReservesByMonthMicroUsd: {},
    ledger: [],
  }
  return {
    ...state,
    accounts: {
      ...state.accounts,
      [clientId]: account,
    },
  }
}

/** Evaluates whether a prepaid wallet has hit its auto-top-up threshold. */
export function evaluateAutoTopUp(account: ClientAccountState): AutoTopUpTrigger {
  if (account.config.mode !== 'prepaid_wallet') {
    return {
      triggered: false,
      clientId: account.clientId,
      availableMicroUsd: account.availableMicroUsd,
      thresholdMicroUsd: null,
      recommendedTopUpMicroUsd: null,
      reason: 'not_prepaid_wallet',
    }
  }
  const threshold = account.config.autoTopUpThresholdMicroUsd
  const refill = account.config.autoTopUpAmountMicroUsd
  if (threshold === null || refill === null) {
    return {
      triggered: false,
      clientId: account.clientId,
      availableMicroUsd: account.availableMicroUsd,
      thresholdMicroUsd: null,
      recommendedTopUpMicroUsd: null,
      reason: 'not_configured',
    }
  }
  const triggered = account.availableMicroUsd <= threshold
  return {
    triggered,
    clientId: account.clientId,
    availableMicroUsd: account.availableMicroUsd,
    thresholdMicroUsd: threshold,
    recommendedTopUpMicroUsd: triggered ? refill : null,
    reason: triggered ? 'below_or_equal_threshold' : 'above_threshold',
  }
}

/**
 * Verifies exact BigInt wallet conservation from raw records:
 * `sum(topUps) - sum(settledCharges) - sum(activeReserves) === availableMicroUsd`.
 */
export function verifyWalletConservation(account: ClientAccountState): WalletConservationProof {
  let sumTopUpsMicroUsd = 0n
  for (const record of Object.values(account.topUpsByEventId)) {
    sumTopUpsMicroUsd += record.amountMicroUsd
  }

  let sumSettledMicroUsd = 0n
  let sumActiveReservesMicroUsd = 0n
  for (const reserve of Object.values(account.reserves)) {
    if (reserve.status === 'active') {
      sumActiveReservesMicroUsd += reserve.estimatedCostMicroUsd
    } else if (reserve.status === 'settled') {
      sumSettledMicroUsd += reserve.settledCostMicroUsd ?? 0n
    }
  }

  const expectedAvailableMicroUsd =
    account.config.mode === 'prepaid_wallet'
      ? sumTopUpsMicroUsd - sumSettledMicroUsd - sumActiveReservesMicroUsd
      : 0n

  if (sumTopUpsMicroUsd !== account.totalTopUpsMicroUsd) {
    return {
      ok: false,
      clientId: account.clientId,
      sumTopUpsMicroUsd,
      sumSettledMicroUsd,
      sumActiveReservesMicroUsd,
      expectedAvailableMicroUsd,
      recordedAvailableMicroUsd: account.availableMicroUsd,
      reason: 'Recorded totalTopUpsMicroUsd diverges from topUp records.',
    }
  }
  if (sumSettledMicroUsd !== account.totalSettledMicroUsd) {
    return {
      ok: false,
      clientId: account.clientId,
      sumTopUpsMicroUsd,
      sumSettledMicroUsd,
      sumActiveReservesMicroUsd,
      expectedAvailableMicroUsd,
      recordedAvailableMicroUsd: account.availableMicroUsd,
      reason: 'Recorded totalSettledMicroUsd diverges from settled reserves.',
    }
  }
  if (sumActiveReservesMicroUsd !== account.totalActiveReservesMicroUsd) {
    return {
      ok: false,
      clientId: account.clientId,
      sumTopUpsMicroUsd,
      sumSettledMicroUsd,
      sumActiveReservesMicroUsd,
      expectedAvailableMicroUsd,
      recordedAvailableMicroUsd: account.availableMicroUsd,
      reason: 'Recorded totalActiveReservesMicroUsd diverges from active reserves.',
    }
  }
  if (expectedAvailableMicroUsd !== account.availableMicroUsd) {
    return {
      ok: false,
      clientId: account.clientId,
      sumTopUpsMicroUsd,
      sumSettledMicroUsd,
      sumActiveReservesMicroUsd,
      expectedAvailableMicroUsd,
      recordedAvailableMicroUsd: account.availableMicroUsd,
      reason: 'Wallet conservation violated: sum(topUps) - sum(settled) - sum(activeReserves) !== availableMicroUsd.',
    }
  }
  if (account.availableMicroUsd < 0n) {
    return {
      ok: false,
      clientId: account.clientId,
      sumTopUpsMicroUsd,
      sumSettledMicroUsd,
      sumActiveReservesMicroUsd,
      expectedAvailableMicroUsd,
      recordedAvailableMicroUsd: account.availableMicroUsd,
      reason: 'Wallet availableMicroUsd cannot be negative.',
    }
  }

  return {
    ok: true,
    clientId: account.clientId,
    sumTopUpsMicroUsd,
    sumSettledMicroUsd,
    sumActiveReservesMicroUsd,
    expectedAvailableMicroUsd,
    recordedAvailableMicroUsd: account.availableMicroUsd,
    reason: null,
  }
}

/** Throws `AiBillingError('CONSERVATION_INVARIANT_VIOLATION')` if BigInt ledger conservation fails. */
export function assertWalletConservation(account: ClientAccountState): WalletConservationProof {
  const proof = verifyWalletConservation(account)
  if (!proof.ok) {
    throw new AiBillingError('CONSERVATION_INVARIANT_VIOLATION', proof.reason ?? 'Wallet conservation failed.', 500)
  }
  return proof
}

/**
 * Credits a prepaid AI wallet from a payment-provider webhook event.
 * Strictly idempotent by `stripeEventId`; conflicting replay fails closed with `TOPUP_EVENT_CONFLICT`.
 */
export function topUpPrepaidWallet(state: BillingLedgerState, input: TopUpWalletInput): TopUpWalletResult {
  const clientId = assertId(input.clientId, 'clientId')
  const stripeEventId = assertId(input.stripeEventId, 'stripeEventId')
  assertPositiveMicroUsd(input.amountMicroUsd, 'amountMicroUsd')
  assertClockMs(input.creditedAtMs, 'creditedAtMs')

  const account = requireAccount(state, clientId)
  if (account.config.mode !== 'prepaid_wallet') {
    throw new AiBillingError(
      'INVALID_MODE_OPERATION',
      `Client ${clientId} is in ${account.config.mode} mode and cannot accept prepaid wallet top-ups.`,
      400,
    )
  }

  const existing = state.processedTopUpEvents[stripeEventId]
  if (existing) {
    if (existing.clientId !== clientId || existing.amountMicroUsd !== input.amountMicroUsd) {
      throw new AiBillingError(
        'TOPUP_EVENT_CONFLICT',
        `Top-up event ${stripeEventId} was already processed with different client or amount.`,
        409,
      )
    }
    return {
      state,
      account,
      record: existing,
      idempotentReplay: true,
      availableMicroUsd: account.availableMicroUsd,
      autoTopUp: evaluateAutoTopUp(account),
    }
  }

  const record: TopUpRecord = {
    stripeEventId,
    clientId,
    amountMicroUsd: input.amountMicroUsd,
    creditedAtMs: input.creditedAtMs,
    referenceId: input.referenceId ? assertId(input.referenceId, 'referenceId') : null,
  }

  const entry: LedgerEntry = {
    seq: account.ledger.length + 1,
    kind: 'top_up',
    clientId,
    mode: 'prepaid_wallet',
    amountMicroUsd: input.amountMicroUsd,
    refId: stripeEventId,
    atMs: input.creditedAtMs,
  }

  const nextAccount: ClientAccountState = {
    ...account,
    topUpsByEventId: {
      ...account.topUpsByEventId,
      [stripeEventId]: record,
    },
    totalTopUpsMicroUsd: account.totalTopUpsMicroUsd + input.amountMicroUsd,
    availableMicroUsd: account.availableMicroUsd + input.amountMicroUsd,
    ledger: [...account.ledger, entry],
  }

  assertWalletConservation(nextAccount)

  const nextState: BillingLedgerState = {
    accounts: {
      ...state.accounts,
      [clientId]: nextAccount,
    },
    processedTopUpEvents: {
      ...state.processedTopUpEvents,
      [stripeEventId]: record,
    },
  }

  return {
    state: nextState,
    account: nextAccount,
    record,
    idempotentReplay: false,
    availableMicroUsd: nextAccount.availableMicroUsd,
    autoTopUp: evaluateAutoTopUp(nextAccount),
  }
}

/**
 * Fail-closed pre-flight authorization & reserve for an AI gateway request across all 3 funding modes.
 * Returns `ok: false, httpStatus: 402` whenever funds/caps/credentials are insufficient so zero upstream calls run.
 */
export function authorizeReserve(state: BillingLedgerState, input: AuthorizeReserveInput): AuthorizeReserveResult {
  const clientId = assertId(input.clientId, 'clientId')
  const reserveId = assertId(input.reserveId, 'reserveId')
  const model = assertId(input.model, 'model')
  assertPositiveMicroUsd(input.estimatedCostMicroUsd, 'estimatedCostMicroUsd')
  assertClockMs(input.nowMs, 'nowMs')

  const account = requireAccount(state, clientId)
  if (account.reserves[reserveId]) {
    throw new AiBillingError('RESERVE_ALREADY_EXISTS', `Reserve ${reserveId} already exists for client ${clientId}.`, 409)
  }

  const { dayKey, monthKey } = utcPeriodKeys(input.nowMs)
  const dayCommitted = (account.settledByDayMicroUsd[dayKey] ?? 0n) + (account.activeReservesByDayMicroUsd[dayKey] ?? 0n)
  const monthCommitted =
    (account.settledByMonthMicroUsd[monthKey] ?? 0n) + (account.activeReservesByMonthMicroUsd[monthKey] ?? 0n)

  if (account.config.mode === 'byok') {
    const autoTopUp = evaluateAutoTopUp(account)
    if (!account.config.hasClientCredential) {
      return {
        ok: false,
        httpStatus: 402,
        code: 'PAYMENT_REQUIRED_BYOK_KEY_MISSING',
        reason: 'BYOK client credential is missing or inactive; platform pool failover is permanently disabled.',
        state,
        availableMicroUsd: 0n,
        requiredMicroUsd: input.estimatedCostMicroUsd,
        usePlatformPool: false,
        autoTopUp,
      }
    }

    const bps = account.config.maxUtilizationBps ?? MAX_UTILIZATION_BPS
    const dailyLimit = effectiveCap(account.config.dailyCapMicroUsd, bps)
    if (dailyLimit !== null && dayCommitted + input.estimatedCostMicroUsd > dailyLimit) {
      const remaining = dailyLimit > dayCommitted ? dailyLimit - dayCommitted : 0n
      return {
        ok: false,
        httpStatus: 402,
        code: 'PAYMENT_REQUIRED_BYOK_CAP_EXCEEDED',
        reason: 'BYOK daily spend/utilization cap reached; platform pool failover is permanently disabled.',
        state,
        availableMicroUsd: remaining,
        requiredMicroUsd: input.estimatedCostMicroUsd,
        usePlatformPool: false,
        autoTopUp,
      }
    }

    const monthlyLimit = effectiveCap(account.config.monthlyCapMicroUsd, bps)
    if (monthlyLimit !== null && monthCommitted + input.estimatedCostMicroUsd > monthlyLimit) {
      const remaining = monthlyLimit > monthCommitted ? monthlyLimit - monthCommitted : 0n
      return {
        ok: false,
        httpStatus: 402,
        code: 'PAYMENT_REQUIRED_BYOK_CAP_EXCEEDED',
        reason: 'BYOK monthly spend/utilization cap reached; platform pool failover is permanently disabled.',
        state,
        availableMicroUsd: remaining,
        requiredMicroUsd: input.estimatedCostMicroUsd,
        usePlatformPool: false,
        autoTopUp,
      }
    }
  } else if (account.config.mode === 'prepaid_wallet') {
    const maxSingle = account.config.maxSingleRequestMicroUsd ?? null
    if (maxSingle !== null && input.estimatedCostMicroUsd > maxSingle) {
      return {
        ok: false,
        httpStatus: 402,
        code: 'PAYMENT_REQUIRED_INSUFFICIENT_FUNDS',
        reason: 'Estimated request cost exceeds configured per-request limit.',
        state,
        availableMicroUsd: account.availableMicroUsd,
        requiredMicroUsd: input.estimatedCostMicroUsd,
        usePlatformPool: false,
        autoTopUp: evaluateAutoTopUp(account),
      }
    }
    if (account.availableMicroUsd < input.estimatedCostMicroUsd) {
      return {
        ok: false,
        httpStatus: 402,
        code: 'PAYMENT_REQUIRED_INSUFFICIENT_FUNDS',
        reason: 'Prepaid AI credit balance is below estimated request cost.',
        state,
        availableMicroUsd: account.availableMicroUsd,
        requiredMicroUsd: input.estimatedCostMicroUsd,
        usePlatformPool: false,
        autoTopUp: evaluateAutoTopUp(account),
      }
    }
  } else if (account.config.mode === 'managed_cap') {
    const autoTopUp = evaluateAutoTopUp(account)
    const maxSingle = account.config.maxSingleRequestMicroUsd ?? null
    const remainingMonth =
      account.config.monthlyAllowanceMicroUsd > monthCommitted
        ? account.config.monthlyAllowanceMicroUsd - monthCommitted
        : 0n

    if (maxSingle !== null && input.estimatedCostMicroUsd > maxSingle) {
      return {
        ok: false,
        httpStatus: 402,
        code: 'PAYMENT_REQUIRED_MANAGED_CAP_EXCEEDED',
        reason: 'Estimated request cost exceeds configured managed per-request limit.',
        state,
        availableMicroUsd: remainingMonth,
        requiredMicroUsd: input.estimatedCostMicroUsd,
        usePlatformPool: false,
        autoTopUp,
      }
    }
    if (account.config.dailyCapMicroUsd !== null && dayCommitted + input.estimatedCostMicroUsd > account.config.dailyCapMicroUsd) {
      const remainingDay =
        account.config.dailyCapMicroUsd > dayCommitted ? account.config.dailyCapMicroUsd - dayCommitted : 0n
      return {
        ok: false,
        httpStatus: 402,
        code: 'PAYMENT_REQUIRED_MANAGED_CAP_EXCEEDED',
        reason: 'Managed daily allowance cap reached (100% hard stop).',
        state,
        availableMicroUsd: remainingDay < remainingMonth ? remainingDay : remainingMonth,
        requiredMicroUsd: input.estimatedCostMicroUsd,
        usePlatformPool: false,
        autoTopUp,
      }
    }
    if (monthCommitted + input.estimatedCostMicroUsd > account.config.monthlyAllowanceMicroUsd) {
      return {
        ok: false,
        httpStatus: 402,
        code: 'PAYMENT_REQUIRED_MANAGED_CAP_EXCEEDED',
        reason: 'Managed monthly allowance cap reached (100% hard stop).',
        state,
        availableMicroUsd: remainingMonth,
        requiredMicroUsd: input.estimatedCostMicroUsd,
        usePlatformPool: false,
        autoTopUp,
      }
    }
  }

  const reserve: ReserveRecord = {
    reserveId,
    clientId,
    mode: account.config.mode,
    model,
    estimatedCostMicroUsd: input.estimatedCostMicroUsd,
    settledCostMicroUsd: null,
    refundedMicroUsd: null,
    status: 'active',
    createdAtMs: input.nowMs,
    settledAtMs: null,
    dayKey,
    monthKey,
  }

  const entry: LedgerEntry = {
    seq: account.ledger.length + 1,
    kind: 'reserve',
    clientId,
    mode: account.config.mode,
    amountMicroUsd: input.estimatedCostMicroUsd,
    refId: reserveId,
    atMs: input.nowMs,
  }

  const nextAvailable =
    account.config.mode === 'prepaid_wallet' ? account.availableMicroUsd - input.estimatedCostMicroUsd : 0n

  const nextAccount: ClientAccountState = {
    ...account,
    reserves: {
      ...account.reserves,
      [reserveId]: reserve,
    },
    totalActiveReservesMicroUsd: account.totalActiveReservesMicroUsd + input.estimatedCostMicroUsd,
    availableMicroUsd: nextAvailable,
    activeReservesByDayMicroUsd: addBucket(account.activeReservesByDayMicroUsd, dayKey, input.estimatedCostMicroUsd),
    activeReservesByMonthMicroUsd: addBucket(account.activeReservesByMonthMicroUsd, monthKey, input.estimatedCostMicroUsd),
    ledger: [...account.ledger, entry],
  }

  assertWalletConservation(nextAccount)

  const nextState: BillingLedgerState = {
    ...state,
    accounts: {
      ...state.accounts,
      [clientId]: nextAccount,
    },
  }

  const reportedAvailable =
    nextAccount.config.mode === 'prepaid_wallet'
      ? nextAccount.availableMicroUsd
      : nextAccount.config.mode === 'managed_cap'
        ? nextAccount.config.monthlyAllowanceMicroUsd - (monthCommitted + input.estimatedCostMicroUsd)
        : 0n

  return {
    ok: true,
    httpStatus: 200,
    state: nextState,
    account: nextAccount,
    reserve,
    availableMicroUsd: reportedAvailable,
    usePlatformPool: nextAccount.config.mode !== 'byok',
    autoTopUp: evaluateAutoTopUp(nextAccount),
  }
}

/**
 * Settles an active reserve with exact actual usage cost, refunding any unused reserve
 * back to the client's available balance/cap while proving BigInt conservation.
 */
export function settleUsage(state: BillingLedgerState, input: SettleUsageInput): SettleUsageResult {
  const clientId = assertId(input.clientId, 'clientId')
  const reserveId = assertId(input.reserveId, 'reserveId')
  assertNonNegativeMicroUsd(input.actualCostMicroUsd, 'actualCostMicroUsd')
  assertClockMs(input.settledAtMs, 'settledAtMs')

  const account = requireAccount(state, clientId)
  const reserve = account.reserves[reserveId]
  if (!reserve) {
    throw new AiBillingError('RESERVE_NOT_FOUND', `Reserve ${reserveId} not found for client ${clientId}.`, 404)
  }
  if (reserve.status !== 'active') {
    throw new AiBillingError('RESERVE_ALREADY_CLOSED', `Reserve ${reserveId} is already ${reserve.status}.`, 409)
  }

  const estimated = reserve.estimatedCostMicroUsd
  const actual = input.actualCostMicroUsd
  const refundedMicroUsd = actual < estimated ? estimated - actual : 0n
  const overageMicroUsd = actual > estimated ? actual - estimated : 0n

  if (account.config.mode === 'prepaid_wallet' && overageMicroUsd > account.availableMicroUsd) {
    throw new AiBillingError(
      'PAYMENT_REQUIRED_INSUFFICIENT_FUNDS',
      'Actual usage exceeds reserved amount plus remaining prepaid wallet balance.',
      402,
    )
  }

  const closedReserve: ReserveRecord = {
    ...reserve,
    settledCostMicroUsd: actual,
    refundedMicroUsd,
    status: 'settled',
    settledAtMs: input.settledAtMs,
  }

  const entries: LedgerEntry[] = [
    ...account.ledger,
    {
      seq: account.ledger.length + 1,
      kind: 'settle',
      clientId,
      mode: account.config.mode,
      amountMicroUsd: actual,
      refId: reserveId,
      atMs: input.settledAtMs,
    },
  ]

  if (refundedMicroUsd > 0n) {
    entries.push({
      seq: entries.length + 1,
      kind: 'refund',
      clientId,
      mode: account.config.mode,
      amountMicroUsd: refundedMicroUsd,
      refId: reserveId,
      atMs: input.settledAtMs,
    })
  }

  const nextAvailable =
    account.config.mode === 'prepaid_wallet'
      ? account.availableMicroUsd + refundedMicroUsd - overageMicroUsd
      : 0n

  const nextAccount: ClientAccountState = {
    ...account,
    reserves: {
      ...account.reserves,
      [reserveId]: closedReserve,
    },
    totalSettledMicroUsd: account.totalSettledMicroUsd + actual,
    totalActiveReservesMicroUsd: account.totalActiveReservesMicroUsd - estimated,
    availableMicroUsd: nextAvailable,
    settledByDayMicroUsd: addBucket(account.settledByDayMicroUsd, reserve.dayKey, actual),
    settledByMonthMicroUsd: addBucket(account.settledByMonthMicroUsd, reserve.monthKey, actual),
    activeReservesByDayMicroUsd: addBucket(account.activeReservesByDayMicroUsd, reserve.dayKey, -estimated),
    activeReservesByMonthMicroUsd: addBucket(account.activeReservesByMonthMicroUsd, reserve.monthKey, -estimated),
    ledger: entries,
  }

  assertWalletConservation(nextAccount)

  const nextState: BillingLedgerState = {
    ...state,
    accounts: {
      ...state.accounts,
      [clientId]: nextAccount,
    },
  }

  return {
    state: nextState,
    account: nextAccount,
    reserve: closedReserve,
    chargedMicroUsd: actual,
    refundedMicroUsd,
    overageMicroUsd,
    availableMicroUsd: nextAccount.availableMicroUsd,
    autoTopUp: evaluateAutoTopUp(nextAccount),
  }
}

/** Releases an active reserve completely (e.g. when an upstream call aborts before execution). */
export function releaseReserve(state: BillingLedgerState, input: ReleaseReserveInput): ReleaseReserveResult {
  const clientId = assertId(input.clientId, 'clientId')
  const reserveId = assertId(input.reserveId, 'reserveId')
  assertClockMs(input.releasedAtMs, 'releasedAtMs')

  const account = requireAccount(state, clientId)
  const reserve = account.reserves[reserveId]
  if (!reserve) {
    throw new AiBillingError('RESERVE_NOT_FOUND', `Reserve ${reserveId} not found for client ${clientId}.`, 404)
  }
  if (reserve.status !== 'active') {
    throw new AiBillingError('RESERVE_ALREADY_CLOSED', `Reserve ${reserveId} is already ${reserve.status}.`, 409)
  }

  const estimated = reserve.estimatedCostMicroUsd
  const releasedReserve: ReserveRecord = {
    ...reserve,
    settledCostMicroUsd: 0n,
    refundedMicroUsd: estimated,
    status: 'released',
    settledAtMs: input.releasedAtMs,
  }

  const entry: LedgerEntry = {
    seq: account.ledger.length + 1,
    kind: 'release',
    clientId,
    mode: account.config.mode,
    amountMicroUsd: estimated,
    refId: reserveId,
    atMs: input.releasedAtMs,
  }

  const nextAvailable =
    account.config.mode === 'prepaid_wallet' ? account.availableMicroUsd + estimated : 0n

  const nextAccount: ClientAccountState = {
    ...account,
    reserves: {
      ...account.reserves,
      [reserveId]: releasedReserve,
    },
    totalActiveReservesMicroUsd: account.totalActiveReservesMicroUsd - estimated,
    availableMicroUsd: nextAvailable,
    activeReservesByDayMicroUsd: addBucket(account.activeReservesByDayMicroUsd, reserve.dayKey, -estimated),
    activeReservesByMonthMicroUsd: addBucket(account.activeReservesByMonthMicroUsd, reserve.monthKey, -estimated),
    ledger: [...account.ledger, entry],
  }

  assertWalletConservation(nextAccount)

  const nextState: BillingLedgerState = {
    ...state,
    accounts: {
      ...state.accounts,
      [clientId]: nextAccount,
    },
  }

  return {
    state: nextState,
    account: nextAccount,
    reserve: releasedReserve,
    releasedMicroUsd: estimated,
    availableMicroUsd: nextAccount.availableMicroUsd,
    autoTopUp: evaluateAutoTopUp(nextAccount),
  }
}

/** Returns exact BigInt period usage and remaining caps for a client at `nowMs`. */
export function getClientUsageSnapshot(
  state: BillingLedgerState,
  clientIdInput: string,
  nowMs: number,
): ClientUsageSnapshot {
  const clientId = assertId(clientIdInput, 'clientId')
  assertClockMs(nowMs, 'nowMs')
  const account = requireAccount(state, clientId)
  const { dayKey, monthKey } = utcPeriodKeys(nowMs)

  const daySettled = account.settledByDayMicroUsd[dayKey] ?? 0n
  const dayActive = account.activeReservesByDayMicroUsd[dayKey] ?? 0n
  const dayCommitted = daySettled + dayActive

  const monthSettled = account.settledByMonthMicroUsd[monthKey] ?? 0n
  const monthActive = account.activeReservesByMonthMicroUsd[monthKey] ?? 0n
  const monthCommitted = monthSettled + monthActive

  let remainingDailyMicroUsd: bigint | null = null
  let remainingMonthlyMicroUsd: bigint | null = null

  if (account.config.mode === 'byok') {
    const bps = account.config.maxUtilizationBps ?? MAX_UTILIZATION_BPS
    const dCap = effectiveCap(account.config.dailyCapMicroUsd, bps)
    const mCap = effectiveCap(account.config.monthlyCapMicroUsd, bps)
    remainingDailyMicroUsd = dCap === null ? null : dCap > dayCommitted ? dCap - dayCommitted : 0n
    remainingMonthlyMicroUsd = mCap === null ? null : mCap > monthCommitted ? mCap - monthCommitted : 0n
  } else if (account.config.mode === 'managed_cap') {
    const dCap = account.config.dailyCapMicroUsd
    const mCap = account.config.monthlyAllowanceMicroUsd
    remainingDailyMicroUsd = dCap === null ? null : dCap > dayCommitted ? dCap - dayCommitted : 0n
    remainingMonthlyMicroUsd = mCap > monthCommitted ? mCap - monthCommitted : 0n
  }

  return {
    clientId,
    mode: account.config.mode,
    dayKey,
    monthKey,
    daySettledMicroUsd: daySettled,
    dayActiveReservesMicroUsd: dayActive,
    dayCommittedMicroUsd: dayCommitted,
    monthSettledMicroUsd: monthSettled,
    monthActiveReservesMicroUsd: monthActive,
    monthCommittedMicroUsd: monthCommitted,
    availableMicroUsd: account.availableMicroUsd,
    remainingDailyMicroUsd,
    remainingMonthlyMicroUsd,
  }
}
