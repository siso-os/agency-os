// uihub: siso:bos-payment-progress
// How much of an invoice or a supplier bill is paid: one bar, the amount left, and the due date (overdue in the crit
// ink). Overpaid, awaiting bank transfers, discrepancy holds, conflicts and refunds are said plainly, never blurred.
import { Clock3, RotateCcw, TriangleAlert } from 'lucide-react'
import { Button, formatDong, formatVnDate } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import { bosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { isAllowedSaleMethod } from './cash-tender.tsx'
import { assertMinor, percentBps, roundHalfUpDiv, safeInt, subMinor, sumMinor } from './exact.ts'
import './money.css'

export type PaymentConflictCode = 'VERSION_CONFLICT' | 'ALREADY_PAID' | 'OVERPAYMENT' | 'IDEMPOTENCY_CONFLICT' | 'DISCREPANCY_HOLD' | 'DEPOSIT_ACTIVE'

export interface PaymentConflict {
  code: PaymentConflictCode
  message?: string
  freshPaid?: number
  freshTotal?: number
  onRefresh?: () => void
}

export interface PaymentHold {
  reason?: string
  /** Mismatch in minor units; `null` means the provider statement is missing (treated as held, never zero). */
  mismatchMinor?: number | null
}

export interface PaymentProgressProps extends BosCommon {
  /** Total to pay, integer minor units. Negative is a refund owed to the customer. */
  total: number
  /** Settled/confirmed paid so far, integer minor units. Unconfirmed transfers belong in `pending`. */
  paid: number
  /** Unconfirmed bank transfer / QR amount awaiting reconciliation; never counts as paid. */
  pending?: number
  /** Due day, yyyy-mm-dd. */
  dueDate?: string
  /** Today, yyyy-mm-dd (pass it so tests and screenshots are stable). */
  today?: string
  /** Optimistic concurrency version shown by the screen and passed back to `onPay`. */
  version?: number
  /** Callback when the user submits a payment; carries the version and paid total shown. */
  onPay?: (payload: { expectedVersion?: number; expectedPaid: number }) => void
  /** Conflict notice from a concurrent write, rendered calmly with zero raw HTTP error codes. */
  conflict?: PaymentConflict
  /** External-source discrepancy hold; blocks payment until an authorised release. */
  hold?: PaymentHold
}

const dayMs = 86_400_000
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / dayMs)
}

/** Translates settlement conflict codes into calm next-step wording with zero raw HTTP codes. */
export function paymentConflictMessage(code: PaymentConflictCode): string {
  switch (code) {
    case 'VERSION_CONFLICT': return bosT('pay.conflictVersion')
    case 'ALREADY_PAID': return bosT('pay.conflictAlreadyPaid')
    case 'OVERPAYMENT': return bosT('pay.conflictOverpayment')
    case 'IDEMPOTENCY_CONFLICT': return bosT('pay.conflictDuplicate')
    case 'DISCREPANCY_HOLD': return bosT('pay.conflictDiscrepancy')
    case 'DEPOSIT_ACTIVE': return bosT('pay.conflictDeposit')
  }
}

/**
 * Remaining payable minor units. A legacy row stamped `legacyPaidInFull` with no itemised breakdown
 * always returns `0` so further payouts are refused instead of double-paying.
 */
export function remainingPayableMinor(totalMinor: number, paidMinor: number, legacyPaidInFull = false): number {
  const total = assertMinor(totalMinor, { name: 'total' })
  const paid = assertMinor(paidMinor, { name: 'paid' })
  if (legacyPaidInFull) return 0
  return Math.max(0, subMinor(total, paid, { allowNegative: true, name: 'remaining' }))
}

/** Removes a payment strictly by stable ID and expected version (never by array index). */
export function removePaymentById<T extends { id: string; version: number }>(
  payments: readonly T[],
  id: string,
  expectedVersion: number,
): { ok: true; next: T[] } | { ok: false; code: 'NOT_FOUND' | 'VERSION_CONFLICT' } {
  const idx = payments.findIndex((p) => p.id === id)
  if (idx === -1) return { ok: false, code: 'NOT_FOUND' }
  if (payments[idx]!.version !== expectedVersion) return { ok: false, code: 'VERSION_CONFLICT' }
  return { ok: true, next: [...payments.slice(0, idx), ...payments.slice(idx + 1)] }
}

/** Attaches manual overrides strictly to live (non-voided) matching payment IDs; orphaned overrides are ignored. */
export function applyOverridesToPayments<T extends { id: string; voided?: boolean }>(
  payments: readonly T[],
  overrides: readonly { paymentId: string; confirmed: boolean }[],
): Array<T & { overrideConfirmed?: boolean }> {
  const map = new Map<string, boolean>()
  for (const ov of overrides) map.set(ov.paymentId, ov.confirmed)
  return payments.map((p) => {
    if (p.voided || !map.has(p.id)) return { ...p }
    return { ...p, overrideConfirmed: map.get(p.id) }
  })
}

export interface LedgerPaymentEntry {
  id: string
  amountMinor: number
  reason?: string
  reversesId?: string
}

/** Creates a linked offsetting refund entry without mutating or deleting the original payment. */
export function refundPaymentEntry(
  payment: { id: string; amountMinor: number },
  amountMinor: number,
  reason: string,
  refundId: string,
): { ok: true; entries: [LedgerPaymentEntry, LedgerPaymentEntry] } | { ok: false; code: 'REASON_REQUIRED' | 'OVER_REFUND' } {
  const orig = assertMinor(payment.amountMinor, { name: 'payment' })
  const refund = assertMinor(amountMinor, { name: 'refund' })
  const trimmed = reason.trim()
  if (!trimmed) return { ok: false, code: 'REASON_REQUIRED' }
  if (refund <= 0 || refund > orig) return { ok: false, code: 'OVER_REFUND' }
  const offset: LedgerPaymentEntry = { id: refundId, amountMinor: -refund, reason: trimmed, reversesId: payment.id }
  return { ok: true, entries: [{ id: payment.id, amountMinor: orig }, offset] }
}

/** Exact net balance across signed ledger payment/refund entries. */
export function netPaymentsMinor(entries: readonly { amountMinor: number }[]): number {
  return sumMinor(entries.map((e) => e.amountMinor), { allowNegative: true, name: 'entries' })
}

export interface OpenDebtInvoice {
  id: string
  remainingMinor: number
  /** ISO date yyyy-mm-dd used to order newest open debt first. */
  date: string
  isOriginal?: boolean
}

/**
 * Offsets return credit against the original invoice first, then newest open debts.
 * Emits a cash refund only for the remainder above open debt.
 */
export function allocateReturnCredit(
  returnMinor: number,
  openInvoices: readonly OpenDebtInvoice[],
): { applied: Array<{ id: string; amountMinor: number }>; cashRefundMinor: number } {
  let remaining = assertMinor(returnMinor, { name: 'returnMinor' })
  const ordered = [...openInvoices].sort((a, b) => {
    if (Boolean(a.isOriginal) !== Boolean(b.isOriginal)) return a.isOriginal ? -1 : 1
    return b.date.localeCompare(a.date) || a.id.localeCompare(b.id)
  })
  const applied: Array<{ id: string; amountMinor: number }> = []
  for (const inv of ordered) {
    if (remaining === 0) break
    const owed = assertMinor(inv.remainingMinor, { name: `invoice.${inv.id}` })
    if (owed <= 0) continue
    const take = Math.min(remaining, owed)
    applied.push({ id: inv.id, amountMinor: take })
    remaining = subMinor(remaining, take, { name: 'remaining' })
  }
  return { applied, cashRefundMinor: remaining }
}

/**
 * All-or-nothing match for multi-invoice bank transfers.
 * Settles only when every code is known, unique, open, same-customer, and sums to `transferMinor` exactly.
 */
export function matchMultiInvoiceTransfer(
  transferMinor: number,
  customerId: string,
  codes: readonly string[],
  invoices: readonly { code: string; customerId: string; remainingMinor: number }[],
): { ok: true; allocations: Array<{ code: string; amountMinor: number }> } | { ok: false; code: 'EMPTY_CODES' | 'DUPLICATE_CODE' | 'UNKNOWN_INVOICE' | 'WRONG_CUSTOMER' | 'NOT_OPEN' | 'AMOUNT_MISMATCH' } {
  const amount = assertMinor(transferMinor, { name: 'transferMinor' })
  if (!codes.length) return { ok: false, code: 'EMPTY_CODES' }
  const seen = new Set<string>()
  const byCode = new Map(invoices.map((inv) => [inv.code, inv]))
  const allocations: Array<{ code: string; amountMinor: number }> = []
  for (const code of codes) {
    if (seen.has(code)) return { ok: false, code: 'DUPLICATE_CODE' }
    seen.add(code)
    const inv = byCode.get(code)
    if (!inv) return { ok: false, code: 'UNKNOWN_INVOICE' }
    if (inv.customerId !== customerId) return { ok: false, code: 'WRONG_CUSTOMER' }
    const rem = assertMinor(inv.remainingMinor, { name: `invoice.${code}` })
    if (rem <= 0) return { ok: false, code: 'NOT_OPEN' }
    allocations.push({ code, amountMinor: rem })
  }
  const sum = sumMinor(allocations.map((a) => a.amountMinor), { name: 'allocations' })
  if (sum !== amount) return { ok: false, code: 'AMOUNT_MISMATCH' }
  return { ok: true, allocations }
}

/** Validates credit collection: exact debt allowed, debt + 1 refused, composite/fake methods refused. */
export function validateCreditCollection(
  amountMinor: number,
  openDebtMinor: number,
  method: string,
): { ok: true; remainingMinor: number } | { ok: false; code: 'INVALID_AMOUNT' | 'OVER_DEBT' | 'INVALID_METHOD' } {
  const amount = assertMinor(amountMinor, { name: 'amountMinor' })
  const debt = assertMinor(openDebtMinor, { name: 'openDebtMinor' })
  if (!isAllowedSaleMethod(method)) return { ok: false, code: 'INVALID_METHOD' }
  if (amount <= 0) return { ok: false, code: 'INVALID_AMOUNT' }
  if (amount > debt) return { ok: false, code: 'OVER_DEBT' }
  return { ok: true, remainingMinor: subMinor(debt, amount, { name: 'remaining' }) }
}

/** Validates supplier settlement offsets: same supplier, no duplicates, positive and within remaining payable. */
export function validateSupplierOffset(
  supplierId: string,
  lines: readonly { billId: string; supplierId: string; amountMinor: number; remainingMinor: number }[],
): { ok: true; totalMinor: number } | { ok: false; code: 'EMPTY_LINES' | 'CROSS_SUPPLIER' | 'DUPLICATE_BILL' | 'INVALID_AMOUNT' | 'OVER_OWED' } {
  if (!lines.length) return { ok: false, code: 'EMPTY_LINES' }
  const seen = new Set<string>()
  const amounts: number[] = []
  for (const line of lines) {
    if (line.supplierId !== supplierId) return { ok: false, code: 'CROSS_SUPPLIER' }
    if (seen.has(line.billId)) return { ok: false, code: 'DUPLICATE_BILL' }
    seen.add(line.billId)
    const amt = assertMinor(line.amountMinor, { name: `line.${line.billId}` })
    const rem = assertMinor(line.remainingMinor, { name: `remaining.${line.billId}` })
    if (amt <= 0) return { ok: false, code: 'INVALID_AMOUNT' }
    if (amt > rem) return { ok: false, code: 'OVER_OWED' }
    amounts.push(amt)
  }
  return { ok: true, totalMinor: sumMinor(amounts, { name: 'offsetTotal' }) }
}

export function PaymentProgress({ total, paid, pending = 0, dueDate, today, version, onPay, conflict, hold, status, why, onRetry, className }: PaymentProgressProps) {
  const t = useBosT()
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('pay.label')} height={52}>
      {() => {
        const validTotal = assertMinor(total, { allowNegative: true, name: 'total' })
        const validPaid = assertMinor(paid, { allowNegative: true, name: 'paid' })
        const validPending = assertMinor(pending, { name: 'pending' })
        if (validTotal < 0) return <p className={['bos bos-sub', className].filter(Boolean).join(' ')}>{t('pay.refund', { amount: formatDong(-validTotal) })}</p>
        if (validTotal === 0) return <p className={['bos bos-sub', className].filter(Boolean).join(' ')}>{t('pay.free')}</p>
        const rawBps = percentBps(validPaid, validTotal) ?? 0
        const clampedBps = Math.max(0, Math.min(10_000, rawBps))
        const pctInt = safeInt(roundHalfUpDiv(BigInt(clampedBps), 100n), 'progressPct')
        const left = subMinor(validTotal, validPaid, { allowNegative: true, name: 'left' })
        const late = dueDate && today && left > 0 ? daysBetween(dueDate, today) : 0
        const awaiting = validPending > 0 && validPaid === 0 && left > 0
        const tone = hold ? 'warn' : left <= 0 ? 'ok' : late > 0 ? 'crit' : awaiting ? 'warn' : 'action'
        const payBlocked = Boolean(hold || left <= 0)
        return (
          <div className={['bos bos-pay', className].filter(Boolean).join(' ')} data-tone={tone} data-state={hold ? 'held' : awaiting ? 'awaiting' : left <= 0 ? 'paid' : 'open'}>
            <div className="bos-head">
              <span className="bos-num">{t('pay.paid', { paid: formatDong(validPaid), total: formatDong(validTotal) })}</span>
              <span className="bos-num bos-pay-left">{left < 0 ? t('pay.over', { over: formatDong(-left) }) : left === 0 ? t('pay.done') : t('pay.left', { left: formatDong(left) })}</span>
            </div>
            <div className="bos-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pctInt} aria-label={t('pay.label')}><span style={{ inlineSize: `${clampedBps / 100}%` }} /></div>
            {validPending > 0 && left > 0 ? (
              <p className="bos-sub bos-pay-awaiting"><Clock3 size={12} aria-hidden="true" /><span>{t('pay.awaiting', { amount: formatDong(validPending) })}</span></p>
            ) : null}
            {dueDate && left > 0 ? <p className="bos-sub bos-pay-due">{late > 0 ? t('pay.overdue', { days: late }) : t('pay.due', { date: formatVnDate(dueDate) })}</p> : null}
            {hold ? (
              <div className="bos-pay-notice" data-tone="warn" role="status">
                <span className="bos-pay-notice-text">
                  <TriangleAlert size={12} aria-hidden="true" />
                  <span>{hold.reason ?? (hold.mismatchMinor === null ? t('pay.holdMissing') : t('pay.hold'))}</span>
                </span>
              </div>
            ) : null}
            {conflict ? (
              <div className="bos-pay-notice" data-tone="crit" role="alert">
                <span className="bos-pay-notice-text">
                  <TriangleAlert size={12} aria-hidden="true" />
                  <span>
                    {conflict.message ?? paymentConflictMessage(conflict.code)}
                    {conflict.freshPaid != null && conflict.freshTotal != null ? ` · ${t('pay.fresh', { paid: formatDong(conflict.freshPaid), total: formatDong(conflict.freshTotal) })}` : ''}
                  </span>
                </span>
                {conflict.onRefresh ? (
                  <Button size="sm" variant="outline" onClick={conflict.onRefresh}><RotateCcw aria-hidden="true" />{t('pay.refresh')}</Button>
                ) : null}
              </div>
            ) : null}
            {onPay ? (
              <div className="bos-pay-actions">
                <Button size="sm" disabled={payBlocked} onClick={() => onPay({ expectedVersion: version, expectedPaid: validPaid })}>{t('pay.pay')}</Button>
              </div>
            ) : null}
          </div>
        )
      }}
    </BosFrame>
  )
}
