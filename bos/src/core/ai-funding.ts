// origin: siso build. How the AI of a business is paid for, as a page shows it: whose key or credit it runs on, what is used, what is left, and whether
// the next call would be refused. Only shapes and one writer of amounts: whoever keeps the figures works them out and hands them over.
import { getLocale, intlLocale, numberFormat } from '@siso-blocks/ui'

/** Their own key, credit bought beforehand, or a fixed amount a month. */
export type AiFundingMode = 'byok' | 'prepaid_wallet' | 'managed_cap'
/** Why the next call would be answered with HTTP 402. */
export type AiRefusal = 'PAYMENT_REQUIRED_INSUFFICIENT_FUNDS' | 'PAYMENT_REQUIRED_BYOK_CAP_EXCEEDED' | 'PAYMENT_REQUIRED_BYOK_KEY_MISSING' | 'PAYMENT_REQUIRED_MANAGED_CAP_EXCEEDED'

/** Every amount is in millionths of a US dollar, whole. */
export interface AiFundingView {
  mode: AiFundingMode
  httpStatus: 200 | 402
  refusal: AiRefusal | null
  /** Most of it is gone, and calls still go through. */
  near: boolean
  /** Paid out plus put aside for calls that still run. */
  usedMicroUsd: bigint
  keptMicroUsd: bigint
  /** Null: nobody set a limit. */
  capMicroUsd: bigint | null
  remainingMicroUsd: bigint | null
  /** Of ten thousand, never above it. Null without a limit. */
  usedBps: number | null
  /** The credit to buy now, once the wallet is at its threshold. */
  topUpMicroUsd: bigint | null
  /** Only with their own key. `unknown`: it could not be asked. */
  credential: 'connected' | 'missing' | 'unknown' | null
  /** Some calls had no price, so the real sum is higher. */
  costUnknown: boolean
}

/** A month of AI against what it brought. What nobody told us is null, never nought. */
export interface AiReceiptView {
  costMicroUsd: bigint
  hours: number | null
  worthMicroUsd: bigint | null
  foundMicroUsd: bigint
  netMicroUsd: bigint | null
}

const CENT = 10_000n, MILLION = 1_000_000n
/** Whole cents, rounded half away from zero. Less than a cent keeps its six places, so a small call never reads as free. */
export function formatMicroUsd(value: bigint, locale: string = intlLocale(getLocale())): string {
  const size = value < 0n ? -value : value, small = size > 0n && size < CENT, shown = small ? size : ((size + CENT / 2n) / CENT) * CENT
  const text = `${value < 0n ? '-' : ''}${shown / MILLION}.${String(shown % MILLION).padStart(6, '0')}`
  // As text and not as a number: a sum above 2^53 keeps every digit.
  return numberFormat(locale, { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: small ? 6 : 2 }).format(text as `${number}`)
}
