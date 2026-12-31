// Public domain entry for the white-label 3-mode client AI payment rail (BYOK,
// prepaid credit wallet, managed cap), stateless HMAC-SHA256 virtual-key gateway
// tokens, and zero-PII 100-client fleet heartbeat receiver.

import type {
  AuthorizeReserveResult,
  BillingLedgerState,
  VirtualKeyClaims,
  VirtualKeyRefusalCode,
} from './model.ts'
import { authorizeReserve } from './wallet.ts'
import { verifyVirtualKey } from './virtual-key.ts'

export {
  AiBillingError,
  HEARTBEAT_SCHEMA_V2,
  MAX_HEARTBEAT_BYTES,
  MAX_UTILIZATION_BPS,
  MICRO_USD_PER_CENT,
  MICRO_USD_PER_USD,
  VIRTUAL_KEY_PREFIX,
  type AiBillingErrorCode,
  type AuthorizeReserveInput,
  type AuthorizeReserveResult,
  type AutoTopUpTrigger,
  type BillingLedgerState,
  type ByokConfig,
  type ClientAccountState,
  type ClientBillingConfig,
  type ClientFleetEvaluation,
  type ClientUsageSnapshot,
  type FleetHealthStatus,
  type FleetHeartbeatStore,
  type FleetHeartbeatV2,
  type FleetSlaPolicy,
  type FleetSlaSummary,
  type FundingMode,
  type HeartbeatRefusalCode,
  type HeartbeatValidationResult,
  type IngestHeartbeatResult,
  type LedgerEntry,
  type LedgerEntryKind,
  type ManagedCapConfig,
  type MintVirtualKeyInput,
  type MintedVirtualKey,
  type PaymentRefusalCode,
  type PrepaidWalletConfig,
  type ReleaseReserveInput,
  type ReleaseReserveResult,
  type ReserveRecord,
  type ReserveStatus,
  type SettleUsageInput,
  type SettleUsageResult,
  type TopUpRecord,
  type TopUpWalletInput,
  type TopUpWalletResult,
  type VerifyVirtualKeyInput,
  type VirtualKeyClaims,
  type VirtualKeyRefusalCode,
  type VirtualKeyVerificationResult,
  type WalletConservationProof,
} from './model.ts'

export {
  assertWalletConservation,
  authorizeReserve,
  emptyBillingLedger,
  evaluateAutoTopUp,
  getClientUsageSnapshot,
  registerClientAccount,
  releaseReserve,
  settleUsage,
  topUpPrepaidWallet,
  verifyWalletConservation,
} from './wallet.ts'

export {
  DEFAULT_NEAR_BPS,
  projectAccountFunding,
  projectFunding,
  projectReceipt,
  type FundingPeriod,
  type FundingProjection,
  type ProjectFundingInput,
  type ReceiptInput,
  type ReceiptProjection,
} from './api.ts'

export {
  assertValidVirtualKey,
  mintVirtualKey,
  verifyVirtualKey,
} from './virtual-key.ts'

export {
  DEFAULT_FLEET_SLA_POLICY,
  deriveClientHash,
  emptyFleetHeartbeatStore,
  evaluateClientHealth,
  ingestHeartbeat,
  parseAndValidateHeartbeat,
  summarizeFleetSla,
} from './heartbeat.ts'

export interface PreflightGatewayCallInput {
  readonly state: BillingLedgerState
  readonly token: string
  readonly secret: string
  readonly reserveId: string
  readonly requestedModel: string
  readonly estimatedCostMicroUsd: bigint
  readonly nowMs: number
  readonly revokedKeyIds?: ReadonlySet<string> | readonly string[]
  readonly minKeyVersion?: number
  readonly minKeyVersionByClient?: Readonly<Record<string, number>>
  readonly maxFutureSkewMs?: number
}

export type PreflightGatewayCallResult =
  | (Extract<AuthorizeReserveResult, { readonly ok: true }> & {
      readonly claims: VirtualKeyClaims
    })
  | {
      readonly ok: false
      readonly stage: 'virtual_key'
      readonly httpStatus: 401 | 402 | 403
      readonly code: VirtualKeyRefusalCode
      readonly reason: string
      readonly state: BillingLedgerState
      readonly usePlatformPool: false
    }
  | (Extract<AuthorizeReserveResult, { readonly ok: false }> & {
      readonly stage: 'billing_rail'
      readonly claims: VirtualKeyClaims
    })

/**
 * Combined fail-closed gateway preflight:
 * 1. Verifies the stateless HMAC-SHA256 virtual key (signature, expiry, revocation, model, per-request cap).
 * 2. Authorizes and reserves the estimated cost against the client's 3-mode billing rail.
 * If either gate refuses, state is unchanged and zero upstream model calls may proceed.
 */
export function preflightGatewayCall(input: PreflightGatewayCallInput): PreflightGatewayCallResult {
  const verified = verifyVirtualKey({
    token: input.token,
    secret: input.secret,
    nowMs: input.nowMs,
    requestedModel: input.requestedModel,
    estimatedCostMicroUsd: input.estimatedCostMicroUsd,
    revokedKeyIds: input.revokedKeyIds,
    minKeyVersion: input.minKeyVersion,
    minKeyVersionByClient: input.minKeyVersionByClient,
    maxFutureSkewMs: input.maxFutureSkewMs,
  })
  if (!verified.ok) {
    return {
      ok: false,
      stage: 'virtual_key',
      httpStatus: verified.httpStatus,
      code: verified.code,
      reason: verified.reason,
      state: input.state,
      usePlatformPool: false,
    }
  }

  const account = input.state.accounts[verified.claims.clientId]
  if (!account || account.config.mode !== verified.claims.mode) {
    return {
      ok: false,
      stage: 'virtual_key',
      httpStatus: 403,
      code: 'VKEY_CLIENT_MISMATCH',
      reason: 'Virtual-key clientId or funding mode does not match registered billing account.',
      state: input.state,
      usePlatformPool: false,
    }
  }

  const reserved = authorizeReserve(input.state, {
    clientId: verified.claims.clientId,
    reserveId: input.reserveId,
    model: input.requestedModel,
    estimatedCostMicroUsd: input.estimatedCostMicroUsd,
    nowMs: input.nowMs,
  })

  if (!reserved.ok) {
    return {
      ...reserved,
      stage: 'billing_rail',
      claims: verified.claims,
    }
  }

  return {
    ...reserved,
    claims: verified.claims,
  }
}
