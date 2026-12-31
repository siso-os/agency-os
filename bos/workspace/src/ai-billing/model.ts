// Pure white-label domain types, constants, and error definitions for the 3-mode
// client AI payment rail (BYOK, prepaid credit wallet, managed cap), stateless
// HMAC-SHA256 virtual-key gateway tokens, and zero-PII fleet heartbeat receiver.

export const MICRO_USD_PER_USD = 1_000_000n
export const MICRO_USD_PER_CENT = 10_000n
export const MAX_UTILIZATION_BPS = 10_000

export const VIRTUAL_KEY_PREFIX = 'vk1'
export const HEARTBEAT_SCHEMA_V2 = 'ops.client-health/2'
export const MAX_HEARTBEAT_BYTES = 1024

export type FundingMode = 'byok' | 'prepaid_wallet' | 'managed_cap'

export type AiBillingErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_CLOCK'
  | 'INVALID_SECRET'
  | 'INVALID_AMOUNT'
  | 'INVALID_CAP'
  | 'CLIENT_NOT_FOUND'
  | 'CLIENT_ALREADY_EXISTS'
  | 'RESERVE_NOT_FOUND'
  | 'RESERVE_ALREADY_EXISTS'
  | 'RESERVE_ALREADY_CLOSED'
  | 'INVALID_MODE_OPERATION'
  | 'TOPUP_EVENT_CONFLICT'
  | 'CONSERVATION_INVARIANT_VIOLATION'
  | 'PAYMENT_REQUIRED_INSUFFICIENT_FUNDS'
  | 'PAYMENT_REQUIRED_BYOK_CAP_EXCEEDED'
  | 'PAYMENT_REQUIRED_BYOK_KEY_MISSING'
  | 'PAYMENT_REQUIRED_MANAGED_CAP_EXCEEDED'
  | 'VKEY_MALFORMED'
  | 'VKEY_SIGNATURE_INVALID'
  | 'VKEY_EXPIRED'
  | 'VKEY_NOT_YET_VALID'
  | 'VKEY_REVOKED'
  | 'VKEY_VERSION_REVOKED'
  | 'VKEY_MODEL_NOT_ALLOWED'
  | 'VKEY_BUDGET_EXCEEDED'
  | 'VKEY_CLIENT_MISMATCH'
  | 'HEARTBEAT_PAYLOAD_TOO_LARGE'
  | 'HEARTBEAT_INVALID_JSON'
  | 'HEARTBEAT_INVALID_SCHEMA'
  | 'HEARTBEAT_UNEXPECTED_FIELD'
  | 'HEARTBEAT_INVALID_VALUE'
  | 'HEARTBEAT_PII_DETECTED'
  | 'HEARTBEAT_TIMESTAMP_FUTURE'

export class AiBillingError extends Error {
  readonly code: AiBillingErrorCode
  readonly httpStatus: number

  constructor(code: AiBillingErrorCode, message: string, httpStatus = 400) {
    super(message)
    this.name = 'AiBillingError'
    this.code = code
    this.httpStatus = httpStatus
  }
}

export interface ByokConfig {
  readonly mode: 'byok'
  /** Indicates whether the client's own API key or subscription seat is configured. */
  readonly hasClientCredential: boolean
  /** Opaque non-secret reference to the client's vault/seat binding (never raw key material). */
  readonly credentialRef: string | null
  /** Hard structural invariant: BYOK accounts NEVER fail over into the platform credit pool. */
  readonly allowPlatformPoolFailover: false
  /** Optional hard daily spend cap in microUsd (`10^-6 USD`). */
  readonly dailyCapMicroUsd: bigint | null
  /** Optional hard monthly spend cap in microUsd (`10^-6 USD`). */
  readonly monthlyCapMicroUsd: bigint | null
  /** Hard utilization ceiling in basis points (`1..10000`, default `10000` = 100%). */
  readonly maxUtilizationBps?: number
}

export interface PrepaidWalletConfig {
  readonly mode: 'prepaid_wallet'
  /** When available balance drops to or below this level, emit an auto-top-up trigger. */
  readonly autoTopUpThresholdMicroUsd: bigint | null
  /** Recommended refill amount in microUsd when auto-top-up triggers. */
  readonly autoTopUpAmountMicroUsd: bigint | null
  /** Optional per-request ceiling in microUsd. */
  readonly maxSingleRequestMicroUsd?: bigint | null
}

export interface ManagedCapConfig {
  readonly mode: 'managed_cap'
  /** Fixed monthly allowance in microUsd (`> 0n`); hard HTTP 402 stop at 100% cap. */
  readonly monthlyAllowanceMicroUsd: bigint
  /** Optional daily sub-cap in microUsd; hard HTTP 402 stop at 100% cap. */
  readonly dailyCapMicroUsd: bigint | null
  /** Optional per-request ceiling in microUsd. */
  readonly maxSingleRequestMicroUsd?: bigint | null
}

export type ClientBillingConfig = ByokConfig | PrepaidWalletConfig | ManagedCapConfig

export interface TopUpRecord {
  readonly stripeEventId: string
  readonly clientId: string
  readonly amountMicroUsd: bigint
  readonly creditedAtMs: number
  readonly referenceId: string | null
}

export type ReserveStatus = 'active' | 'settled' | 'released'

export interface ReserveRecord {
  readonly reserveId: string
  readonly clientId: string
  readonly mode: FundingMode
  readonly model: string
  readonly estimatedCostMicroUsd: bigint
  readonly settledCostMicroUsd: bigint | null
  readonly refundedMicroUsd: bigint | null
  readonly status: ReserveStatus
  readonly createdAtMs: number
  readonly settledAtMs: number | null
  readonly dayKey: string
  readonly monthKey: string
}

export type LedgerEntryKind = 'top_up' | 'reserve' | 'settle' | 'refund' | 'release'

export interface LedgerEntry {
  readonly seq: number
  readonly kind: LedgerEntryKind
  readonly clientId: string
  readonly mode: FundingMode
  readonly amountMicroUsd: bigint
  readonly refId: string
  readonly atMs: number
}

export interface ClientAccountState {
  readonly clientId: string
  readonly config: ClientBillingConfig
  readonly topUpsByEventId: Readonly<Record<string, TopUpRecord>>
  readonly reserves: Readonly<Record<string, ReserveRecord>>
  readonly totalTopUpsMicroUsd: bigint
  readonly totalSettledMicroUsd: bigint
  readonly totalActiveReservesMicroUsd: bigint
  /**
   * For `prepaid_wallet`: exact BigInt balance satisfying
   * `totalTopUpsMicroUsd - totalSettledMicroUsd - totalActiveReservesMicroUsd === availableMicroUsd`.
   * For `byok`: always `0n` (no platform credit balance).
   * For `managed_cap`: `0n` (period allowances are tracked per UTC month/day bucket).
   */
  readonly availableMicroUsd: bigint
  readonly settledByDayMicroUsd: Readonly<Record<string, bigint>>
  readonly settledByMonthMicroUsd: Readonly<Record<string, bigint>>
  readonly activeReservesByDayMicroUsd: Readonly<Record<string, bigint>>
  readonly activeReservesByMonthMicroUsd: Readonly<Record<string, bigint>>
  readonly ledger: readonly LedgerEntry[]
}

export interface BillingLedgerState {
  readonly accounts: Readonly<Record<string, ClientAccountState>>
  readonly processedTopUpEvents: Readonly<Record<string, TopUpRecord>>
}

export interface AutoTopUpTrigger {
  readonly triggered: boolean
  readonly clientId: string
  readonly availableMicroUsd: bigint
  readonly thresholdMicroUsd: bigint | null
  readonly recommendedTopUpMicroUsd: bigint | null
  readonly reason:
    | 'below_or_equal_threshold'
    | 'above_threshold'
    | 'not_configured'
    | 'not_prepaid_wallet'
}

export interface TopUpWalletInput {
  readonly clientId: string
  readonly stripeEventId: string
  readonly amountMicroUsd: bigint
  readonly creditedAtMs: number
  readonly referenceId?: string | null
}

export interface TopUpWalletResult {
  readonly state: BillingLedgerState
  readonly account: ClientAccountState
  readonly record: TopUpRecord
  readonly idempotentReplay: boolean
  readonly availableMicroUsd: bigint
  readonly autoTopUp: AutoTopUpTrigger
}

export interface AuthorizeReserveInput {
  readonly clientId: string
  readonly reserveId: string
  readonly model: string
  readonly estimatedCostMicroUsd: bigint
  readonly nowMs: number
}

export type PaymentRefusalCode =
  | 'PAYMENT_REQUIRED_INSUFFICIENT_FUNDS'
  | 'PAYMENT_REQUIRED_BYOK_CAP_EXCEEDED'
  | 'PAYMENT_REQUIRED_BYOK_KEY_MISSING'
  | 'PAYMENT_REQUIRED_MANAGED_CAP_EXCEEDED'

export type AuthorizeReserveResult =
  | {
      readonly ok: true
      readonly httpStatus: 200
      readonly state: BillingLedgerState
      readonly account: ClientAccountState
      readonly reserve: ReserveRecord
      readonly availableMicroUsd: bigint
      readonly usePlatformPool: boolean
      readonly autoTopUp: AutoTopUpTrigger
    }
  | {
      readonly ok: false
      readonly httpStatus: 402
      readonly code: PaymentRefusalCode
      readonly reason: string
      readonly state: BillingLedgerState
      readonly availableMicroUsd: bigint
      readonly requiredMicroUsd: bigint
      readonly usePlatformPool: false
      readonly autoTopUp: AutoTopUpTrigger
    }

export interface SettleUsageInput {
  readonly clientId: string
  readonly reserveId: string
  readonly actualCostMicroUsd: bigint
  readonly settledAtMs: number
}

export interface SettleUsageResult {
  readonly state: BillingLedgerState
  readonly account: ClientAccountState
  readonly reserve: ReserveRecord
  readonly chargedMicroUsd: bigint
  readonly refundedMicroUsd: bigint
  readonly overageMicroUsd: bigint
  readonly availableMicroUsd: bigint
  readonly autoTopUp: AutoTopUpTrigger
}

export interface ReleaseReserveInput {
  readonly clientId: string
  readonly reserveId: string
  readonly releasedAtMs: number
}

export interface ReleaseReserveResult {
  readonly state: BillingLedgerState
  readonly account: ClientAccountState
  readonly reserve: ReserveRecord
  readonly releasedMicroUsd: bigint
  readonly availableMicroUsd: bigint
  readonly autoTopUp: AutoTopUpTrigger
}

export interface WalletConservationProof {
  readonly ok: boolean
  readonly clientId: string
  readonly sumTopUpsMicroUsd: bigint
  readonly sumSettledMicroUsd: bigint
  readonly sumActiveReservesMicroUsd: bigint
  readonly expectedAvailableMicroUsd: bigint
  readonly recordedAvailableMicroUsd: bigint
  readonly reason: string | null
}

export interface ClientUsageSnapshot {
  readonly clientId: string
  readonly mode: FundingMode
  readonly dayKey: string
  readonly monthKey: string
  readonly daySettledMicroUsd: bigint
  readonly dayActiveReservesMicroUsd: bigint
  readonly dayCommittedMicroUsd: bigint
  readonly monthSettledMicroUsd: bigint
  readonly monthActiveReservesMicroUsd: bigint
  readonly monthCommittedMicroUsd: bigint
  readonly availableMicroUsd: bigint
  readonly remainingDailyMicroUsd: bigint | null
  readonly remainingMonthlyMicroUsd: bigint | null
}

export interface VirtualKeyClaims {
  readonly keyId: string
  readonly clientId: string
  readonly mode: FundingMode
  readonly keyVersion: number
  readonly issuedAt: number
  readonly expiresAt: number
  readonly allowedModels: readonly string[]
  readonly maxRequestMicroUsd: bigint
}

export interface MintVirtualKeyInput {
  readonly secret: string
  readonly keyId?: string
  readonly clientId: string
  readonly mode: FundingMode
  readonly keyVersion: number
  readonly issuedAt: number
  readonly expiresAt: number
  readonly allowedModels: readonly string[]
  readonly maxRequestMicroUsd: bigint
}

export interface MintedVirtualKey {
  readonly token: string
  readonly claims: VirtualKeyClaims
}

export interface VerifyVirtualKeyInput {
  readonly token: string
  readonly secret: string
  readonly nowMs: number
  readonly requestedModel?: string
  readonly estimatedCostMicroUsd?: bigint
  readonly expectedClientId?: string
  readonly revokedKeyIds?: ReadonlySet<string> | readonly string[]
  readonly minKeyVersion?: number
  readonly minKeyVersionByClient?: Readonly<Record<string, number>>
  readonly maxFutureSkewMs?: number
}

export type VirtualKeyRefusalCode =
  | 'VKEY_MALFORMED'
  | 'VKEY_SIGNATURE_INVALID'
  | 'VKEY_EXPIRED'
  | 'VKEY_NOT_YET_VALID'
  | 'VKEY_REVOKED'
  | 'VKEY_VERSION_REVOKED'
  | 'VKEY_MODEL_NOT_ALLOWED'
  | 'VKEY_BUDGET_EXCEEDED'
  | 'VKEY_CLIENT_MISMATCH'

export type VirtualKeyVerificationResult =
  | {
      readonly ok: true
      readonly httpStatus: 200
      readonly claims: VirtualKeyClaims
    }
  | {
      readonly ok: false
      readonly httpStatus: 401 | 402 | 403
      readonly code: VirtualKeyRefusalCode
      readonly reason: string
    }

export interface FleetHeartbeatV2 {
  readonly schema: typeof HEARTBEAT_SCHEMA_V2
  readonly clientHash: string
  readonly ts: number
  readonly appVersion: number | string
  readonly uptimeSec: number
  readonly diskFreeMb: number
  readonly ramFreeMb: number
  readonly sqliteIntegrityOk: 0 | 1
  readonly backupAgeSec: number
  readonly p95Ms: number
  readonly errorCount5m: number
  readonly pendingOutbox: number
  readonly aiSpendTodayMicroUsd: bigint
}

export type HeartbeatRefusalCode =
  | 'HEARTBEAT_PAYLOAD_TOO_LARGE'
  | 'HEARTBEAT_INVALID_JSON'
  | 'HEARTBEAT_INVALID_SCHEMA'
  | 'HEARTBEAT_UNEXPECTED_FIELD'
  | 'HEARTBEAT_INVALID_VALUE'
  | 'HEARTBEAT_PII_DETECTED'
  | 'HEARTBEAT_TIMESTAMP_FUTURE'

export type HeartbeatValidationResult =
  | {
      readonly ok: true
      readonly httpStatus: 200
      readonly byteLength: number
      readonly heartbeat: FleetHeartbeatV2
    }
  | {
      readonly ok: false
      readonly httpStatus: 413 | 422
      readonly code: HeartbeatRefusalCode
      readonly reason: string
    }

export type FleetHealthStatus = 'healthy' | 'degraded' | 'offline' | 'backup_stale' | 'disk_low'

export interface FleetSlaPolicy {
  readonly offlineAfterSec: number
  readonly maxFutureSkewSec: number
  readonly backupStaleAfterSec: number
  readonly diskLowBelowMb: number
  readonly ramLowBelowMb: number
  readonly degradedP95Ms: number
  readonly degradedErrorCount5m: number
  readonly degradedPendingOutbox: number
}

export interface FleetHeartbeatStore {
  readonly latestByClientHash: Readonly<Record<string, FleetHeartbeatV2>>
  readonly acceptedCount: number
  readonly rejectedCount: number
}

export type IngestHeartbeatResult =
  | {
      readonly ok: true
      readonly httpStatus: 200
      readonly store: FleetHeartbeatStore
      readonly heartbeat: FleetHeartbeatV2
      readonly staleIgnored: boolean
      readonly byteLength: number
    }
  | {
      readonly ok: false
      readonly httpStatus: 413 | 422
      readonly code: HeartbeatRefusalCode
      readonly reason: string
      readonly store: FleetHeartbeatStore
    }

export interface ClientFleetEvaluation {
  readonly clientHash: string
  readonly status: FleetHealthStatus
  readonly flags: readonly FleetHealthStatus[]
  readonly ageSec: number
  readonly sqliteIntegrityOk: boolean
  readonly diskFreeMb: number
  readonly ramFreeMb: number
  readonly backupAgeSec: number
  readonly p95Ms: number
  readonly errorCount5m: number
  readonly pendingOutbox: number
  readonly aiSpendTodayMicroUsd: bigint
}

export interface FleetSlaSummary {
  readonly evaluatedAtSec: number
  readonly totalClients: number
  readonly counts: Readonly<Record<FleetHealthStatus, number>>
  readonly alertCounts: {
    readonly offline: number
    readonly disk_low: number
    readonly backup_stale: number
    readonly degraded: number
    readonly sqliteIntegrityFailed: number
  }
  readonly healthyRatioBps: number
  readonly totalAiSpendTodayMicroUsd: bigint
  readonly maxP95Ms: number
  readonly worstClients: readonly ClientFleetEvaluation[]
}
