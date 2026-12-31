// What a page may show of an account's AI funding: mode, used, left, and whether the next call is
// refused with HTTP 402. Pure and browser-safe: unlike `index.ts` it never reaches `node:crypto`, so
// it is the door for pages. Amounts stay BigInt microUsd (`10^-6 USD`) end to end.

import { CLIENT, noon, standOf, type BillingBook } from './book.ts'
import {
  MAX_UTILIZATION_BPS,
  type BillingLedgerState,
  type ClientBillingConfig,
  type FundingMode,
  type PaymentRefusalCode,
} from './model.ts'
import { effectiveCap, evaluateAutoTopUp, getClientUsageSnapshot } from './wallet.ts'

export { EMPTY_BOOK, mayReplace, mayStart, meterBook, payBy, readBook, standOf, topUpBook, type BillingBook, type BookStand, type BookTopUp, type BookUse, type MonthUse, type ReadBook, type WayToPay } from './book.ts'

/** Share of a limit from which a page warns, in basis points. */
export const DEFAULT_NEAR_BPS = 8_000

export interface FundingProjection {
  readonly mode: FundingMode
  readonly httpStatus: 200 | 402
  readonly refusal: PaymentRefusalCode | null
  readonly near: boolean
  readonly usedMicroUsd: bigint
  readonly keptMicroUsd: bigint
  readonly capMicroUsd: bigint | null
  readonly remainingMicroUsd: bigint | null
  readonly usedBps: number | null
  readonly topUpMicroUsd: bigint | null
  readonly credential: 'connected' | 'missing' | 'unknown' | null
  readonly costUnknown: boolean
}

/** One period of an account: what was settled in it, what active calls hold, and its limit. */
export interface FundingPeriod {
  readonly settledMicroUsd: bigint
  readonly keptMicroUsd: bigint
  /** `null`: no limit. `0n`: a real limit that allows no spend. */
  readonly capMicroUsd: bigint | null
}

export interface ProjectFundingInput {
  readonly mode: FundingMode
  /** The limit that is closest to its end is the one shown. At least one period. */
  readonly periods: readonly [FundingPeriod, ...FundingPeriod[]]
  readonly credential?: FundingProjection['credential']
  readonly topUpMicroUsd?: bigint | null
  readonly nearBps?: number
  readonly costUnknown?: boolean
}

const REFUSED: Readonly<Record<FundingMode, PaymentRefusalCode>> = {
  byok: 'PAYMENT_REQUIRED_BYOK_CAP_EXCEEDED',
  prepaid_wallet: 'PAYMENT_REQUIRED_INSUFFICIENT_FUNDS',
  managed_cap: 'PAYMENT_REQUIRED_MANAGED_CAP_EXCEEDED',
}

const leftOf = (period: FundingPeriod): bigint | null => {
  if (period.capMicroUsd === null) return null
  const left = period.capMicroUsd - period.settledMicroUsd - period.keptMicroUsd
  return left > 0n ? left : 0n
}

/** Projects metered figures, wherever they are kept, onto what a billing page shows. */
export function projectFunding(input: ProjectFundingInput): FundingProjection {
  const shown = input.periods.reduce((best, next) => {
    const a = leftOf(best)
    const b = leftOf(next)
    return b !== null && (a === null || b < a) ? next : best
  })
  const usedMicroUsd = shown.settledMicroUsd + shown.keptMicroUsd
  const remainingMicroUsd = leftOf(shown)
  const cap = shown.capMicroUsd
  const usedBps =
    cap === null
      ? null
      : cap <= 0n || usedMicroUsd >= cap
        ? MAX_UTILIZATION_BPS
        : Number((usedMicroUsd * BigInt(MAX_UTILIZATION_BPS)) / cap)

  const credential = input.mode === 'byok' ? (input.credential ?? 'unknown') : null
  const refusal =
    credential === 'missing'
      ? 'PAYMENT_REQUIRED_BYOK_KEY_MISSING'
      : remainingMicroUsd === 0n
        ? REFUSED[input.mode]
        : null

  return {
    mode: input.mode,
    httpStatus: refusal === null ? 200 : 402,
    refusal,
    near: refusal === null && usedBps !== null && usedBps >= (input.nearBps ?? DEFAULT_NEAR_BPS),
    usedMicroUsd,
    keptMicroUsd: shown.keptMicroUsd,
    capMicroUsd: cap,
    remainingMicroUsd,
    usedBps,
    topUpMicroUsd: input.topUpMicroUsd ?? null,
    credential,
    costUnknown: input.costUnknown ?? false,
  }
}

function capsOf(config: ClientBillingConfig): { readonly day: bigint | null; readonly month: bigint | null } {
  if (config.mode === 'byok') {
    const bps = config.maxUtilizationBps ?? MAX_UTILIZATION_BPS
    return { day: effectiveCap(config.dailyCapMicroUsd, bps), month: effectiveCap(config.monthlyCapMicroUsd, bps) }
  }
  if (config.mode === 'managed_cap') return { day: config.dailyCapMicroUsd, month: config.monthlyAllowanceMicroUsd }
  return { day: null, month: null }
}

/** Projects one account of the billing ledger, in the UTC day and month of `nowMs`. */
export function projectAccountFunding(
  state: BillingLedgerState,
  clientId: string,
  nowMs: number,
  nearBps?: number,
): FundingProjection {
  const usage = getClientUsageSnapshot(state, clientId, nowMs)
  const account = state.accounts[usage.clientId]!
  const caps = capsOf(account.config)
  const month: FundingPeriod = {
    settledMicroUsd: usage.monthSettledMicroUsd,
    keptMicroUsd: usage.monthActiveReservesMicroUsd,
    // A wallet has no limit of its own: this month's room is what it used plus the credit still there.
    capMicroUsd:
      usage.mode === 'prepaid_wallet' ? usage.monthCommittedMicroUsd + usage.availableMicroUsd : caps.month,
  }
  const day: FundingPeriod = {
    settledMicroUsd: usage.daySettledMicroUsd,
    keptMicroUsd: usage.dayActiveReservesMicroUsd,
    capMicroUsd: caps.day,
  }
  return projectFunding({
    mode: usage.mode,
    periods: [month, day],
    credential:
      account.config.mode === 'byok' ? (account.config.hasClientCredential ? 'connected' : 'missing') : null,
    topUpMicroUsd: evaluateAutoTopUp(account).recommendedTopUpMicroUsd,
    ...(nearBps === undefined ? {} : { nearBps }),
  })
}

export interface ReceiptInput {
  readonly costMicroUsd: bigint
  /** `null`: nobody said how long the work takes by hand, or what an hour costs. */
  readonly hours: number | null
  readonly worthMicroUsd: bigint | null
  readonly foundMicroUsd: bigint
}

export interface ReceiptProjection extends ReceiptInput {
  /** What it brought less what it cost; `null` while the worth is not known. */
  readonly netMicroUsd: bigint | null
}

export function projectReceipt(input: ReceiptInput): ReceiptProjection {
  return {
    ...input,
    netMicroUsd:
      input.worthMicroUsd === null ? null : input.worthMicroUsd + input.foundMicroUsd - input.costMicroUsd,
  }
}

// ---- the book of a workspace (`book.ts`)

/** What the billing page shows of it. */
export const fundingOf = (book: BillingBook, day: string, kept = 0n, nearBps?: number): FundingProjection => projectAccountFunding(standOf(book, day, kept).state, CLIENT, noon(day), nearBps)
/** What a book that cannot be read shows: nothing left, and the next call refused. */
export const refusedFunding = (kept: unknown): FundingProjection => {
  const mode = (kept as { mode?: unknown } | null | undefined)?.mode === 'managed_cap' ? 'managed_cap' : 'prepaid_wallet'
  return { mode, httpStatus: 402, refusal: mode === 'managed_cap' ? 'PAYMENT_REQUIRED_MANAGED_CAP_EXCEEDED' : 'PAYMENT_REQUIRED_INSUFFICIENT_FUNDS', near: false, usedMicroUsd: 0n, keptMicroUsd: 0n, capMicroUsd: 0n, remainingMicroUsd: 0n, usedBps: 10_000, topUpMicroUsd: null, credential: null, costUnknown: false }
}

/** What may still be used today, before what is put aside. `null`: this way of paying sets no limit of its own. */
export function roomOf(book: BillingBook, day: string): bigint | null {
  if (book.mode === 'byok') return null
  return fundingOf(book, day).remainingMicroUsd ?? 0n
}
