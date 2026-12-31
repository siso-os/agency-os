// uihub: siso:bos-cash-tender
// Cash at the till: what is due, what the customer gave (typed or one tap on the next note up), and the change or the
// shortfall in words. A negative due is a refund. Built on the kit's MoneyInput (whole đồng, paste-safe).
import { Clock3, TriangleAlert } from 'lucide-react'
import { Button, Money, MoneyInput, formatDong } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { assertMinor, safeInt, subMinor, sumMinor } from './exact.ts'
import './money.css'

/** Default Vietnamese banknote denominations in đồng (largest note: 500.000 ₫). */
export const VND_NOTES: readonly number[] = [10_000, 20_000, 50_000, 100_000, 200_000, 500_000]

/** Strict allow-list of real sale payment methods shared across till, chat orders and web confirms. */
export const SALE_PAYMENT_METHODS = ['cash', 'bank_transfer', 'card', 'e_wallet'] as const
export type SalePaymentMethod = (typeof SALE_PAYMENT_METHODS)[number]

/** True only for real fund methods; trade-in / offset require an explicit approved-record flag. */
export function isAllowedSaleMethod(method: string, opts?: { tradeInApproved?: boolean }): boolean {
  const normalized = method.trim().toLowerCase()
  if ((SALE_PAYMENT_METHODS as readonly string[]).includes(normalized)) return true
  if ((normalized === 'trade_in' || normalized === 'trade-in' || normalized === 'offset') && opts?.tradeInApproved === true) {
    return true
  }
  return false
}

export interface ShiftHolder {
  name: string
  since: string
}

export type PayBlockReason = 'unknown_outcome' | 'offline' | 'busy' | 'shift_unknown' | 'shift_held' | 'shift_closed' | 'waiting' | 'short'

export interface PayActionState {
  action: 'pay' | 'retry' | 'open_and_pay'
  disabled: boolean
  locked: boolean
  reason: PayBlockReason | null
  shortMinor: number
  holder?: ShiftHolder
}

export interface CashTenderProps extends BosCommon {
  /** Integer minor units to collect. Negative is a refund to the customer. */
  due: number
  /** What the customer gave, integer minor units, or null before it is typed. */
  tendered: number | null
  onTenderedChange?: (value: number | null) => void
  /** One-tap amounts; by default computed from `denominations` (next notes up, then multiples of largest note). */
  quick?: number[]
  /** Banknote denominations used when `quick` is omitted. */
  denominations?: readonly number[]
  /** Optional split-payment amounts in minor units; shows explicit "to allocate" vs "over" status. */
  splits?: readonly number[]
  /** Primary pay callback. When set, renders the primary action button with its inline reason line. */
  onPay?: () => void
  /** Retry callback when the previous order outcome is unknown. */
  onRetryLastOrder?: () => void
  /** One-button open shift and pay callback when no shift is open. */
  onOpenShiftAndPay?: () => void
  /** True when the last checkout dropped mid-flight; locks cart until retried. */
  unknownOutcome?: boolean
  /** True when the register is offline. */
  offline?: boolean
  /** True while a payment request is in flight. */
  busy?: boolean
  /** True when register shift status could not be loaded. */
  shiftUnknown?: boolean
  /** True when register shift state is known and no shift is open. */
  shiftClosed?: boolean
  /** Present when another cashier currently holds this till's open shift. */
  shiftHolder?: ShiftHolder
}

/**
 * Resolves a refund input cell: explicit `null` (cleared cell) means zero, NEVER the suggested default.
 * Only `undefined` (omitted field) falls back to `suggested`.
 */
export function resolveRefundInput(value: number | null | undefined, suggested: number): number {
  const fallback = assertMinor(suggested, { name: 'suggested' })
  if (value === undefined) return fallback
  if (value === null) return 0
  return assertMinor(value, { name: 'refund' })
}

/** Computes exact shortfall ("to_allocate") or excess ("over") for split tenders in integer minor units. */
export function splitTenderStatus(dueMinor: number, parts: readonly number[]): {
  total: number
  remaining: number
  over: number
  state: 'exact' | 'to_allocate' | 'over'
} {
  const due = assertMinor(dueMinor, { name: 'due' })
  const total = sumMinor(parts, { name: 'splits' })
  const delta = subMinor(due, total, { allowNegative: true, name: 'delta' })
  if (delta > 0) return { total, remaining: delta, over: 0, state: 'to_allocate' }
  if (delta < 0) return { total, remaining: 0, over: -delta, state: 'over' }
  return { total, remaining: 0, over: 0, state: 'exact' }
}

/** Priority-ordered pay button state and inline blocking reason. */
export function payActionState(input: {
  due: number
  tendered: number | null
  unknownOutcome?: boolean
  offline?: boolean
  busy?: boolean
  shiftUnknown?: boolean
  shiftClosed?: boolean
  shiftHolder?: ShiftHolder
}): PayActionState {
  const due = assertMinor(input.due, { allowNegative: true, name: 'due' })
  const tendered = input.tendered == null ? null : assertMinor(input.tendered, { name: 'tendered' })
  if (input.unknownOutcome) {
    return { action: 'retry', disabled: false, locked: true, reason: 'unknown_outcome', shortMinor: 0 }
  }
  if (input.offline) {
    return { action: 'pay', disabled: true, locked: false, reason: 'offline', shortMinor: 0 }
  }
  if (input.busy) {
    return { action: 'pay', disabled: true, locked: true, reason: 'busy', shortMinor: 0 }
  }
  if (input.shiftUnknown) {
    return { action: 'pay', disabled: true, locked: false, reason: 'shift_unknown', shortMinor: 0 }
  }
  if (input.shiftHolder) {
    return { action: 'pay', disabled: true, locked: true, reason: 'shift_held', shortMinor: 0, holder: input.shiftHolder }
  }
  if (due > 0 && tendered == null) {
    return { action: input.shiftClosed ? 'open_and_pay' : 'pay', disabled: true, locked: false, reason: 'waiting', shortMinor: 0 }
  }
  if (due > 0 && tendered != null && tendered < due) {
    return {
      action: input.shiftClosed ? 'open_and_pay' : 'pay',
      disabled: true,
      locked: false,
      reason: 'short',
      shortMinor: subMinor(due, tendered, { name: 'short' }),
    }
  }
  if (input.shiftClosed) {
    return { action: 'open_and_pay', disabled: false, locked: false, reason: 'shift_closed', shortMinor: 0 }
  }
  return { action: 'pay', disabled: false, locked: false, reason: null, shortMinor: 0 }
}

/**
 * The next round amounts a customer usually hands over for `due`, at most four, all strictly above `due`.
 * Uses smallest single notes covering `due`; above the largest denomination (or when fewer than 4 steps exist,
 * including exact multiples of the largest note) generates rising multiples of the largest note.
 */
export function suggestTenders(due: number, denominations: readonly number[] = VND_NOTES): number[] {
  const validDue = assertMinor(due, { allowNegative: true, name: 'due' })
  if (validDue <= 0) return []
  const notes = [...new Set(denominations.map((n) => assertMinor(n, { name: 'denomination' })).filter((n) => n > 0))].sort((a, b) => a - b)
  if (!notes.length) return []

  const bigDue = BigInt(validDue)
  const maxNote = BigInt(notes[notes.length - 1]!)
  const out = new Set<number>()

  if (bigDue >= maxNote) {
    const start = (bigDue / maxNote) + 1n
    for (let i = 0n; i < 4n; i++) out.add(safeInt((start + i) * maxNote, 'tender'))
    return [...out]
  }

  for (const note of notes) {
    const bigNote = BigInt(note)
    if (bigNote > bigDue) {
      out.add(safeInt(bigNote, 'tender'))
    } else {
      const up = ((bigDue / bigNote) + 1n) * bigNote
      if (up > bigDue) out.add(safeInt(up, 'tender'))
    }
  }

  let sorted = [...out].sort((a, b) => a - b)
  let nextMultiple = ((bigDue / maxNote) + 1n) * maxNote
  while (sorted.length < 4) {
    const candidate = safeInt(nextMultiple, 'tender')
    if (candidate > validDue && !out.has(candidate)) {
      out.add(candidate)
      sorted.push(candidate)
    }
    nextMultiple += maxNote
  }
  sorted.sort((a, b) => a - b)
  return sorted.slice(0, 4)
}

export function CashTender({
  due,
  tendered,
  onTenderedChange,
  quick,
  denominations,
  splits,
  onPay,
  onRetryLastOrder,
  onOpenShiftAndPay,
  unknownOutcome,
  offline,
  busy,
  shiftUnknown,
  shiftClosed,
  shiftHolder,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: CashTenderProps) {
  const t = useBosT()
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('tender.label')} height={164}>
      {() => {
        const refund = due < 0
        const validDue = assertMinor(due, { allowNegative: true, name: 'due' })
        const change = tendered == null ? null : subMinor(tendered, validDue, { allowNegative: true, name: 'change' })
        const chips = quick ?? suggestTenders(validDue, denominations)
        const split = splits?.length ? splitTenderStatus(Math.max(0, validDue), splits) : null
        const hasAction = Boolean(onPay || onRetryLastOrder || onOpenShiftAndPay)
        const pay = hasAction
          ? payActionState({ due: validDue, tendered, unknownOutcome, offline, busy, shiftUnknown, shiftClosed, shiftHolder })
          : null
        const inputsLocked = Boolean(pay?.locked)
        const payLabel = pay?.action === 'retry'
          ? t('tender.retryLastOrder')
          : pay?.action === 'open_and_pay'
            ? t('tender.openShiftAndPay')
            : t('tender.pay')
        const payReason = pay?.reason === 'unknown_outcome'
          ? t('tender.whyUnknown')
          : pay?.reason === 'offline'
            ? t('tender.whyOffline')
            : pay?.reason === 'busy'
              ? t('tender.whyBusy')
              : pay?.reason === 'shift_unknown'
                ? t('tender.whyShiftUnknown')
                : pay?.reason === 'shift_held' && pay.holder
                  ? t('tender.whyShiftHeld', { name: pay.holder.name, since: pay.holder.since })
                  : pay?.reason === 'shift_closed'
                    ? t('tender.whyShiftClosed')
                    : pay?.reason === 'waiting'
                      ? t('tender.whyWaiting')
                      : pay?.reason === 'short'
                        ? t('tender.whyShort', { amount: formatDong(pay.shortMinor) })
                        : null
        const handleAction = () => {
          if (!pay || pay.disabled) return
          if (pay.action === 'retry') onRetryLastOrder?.()
          else if (pay.action === 'open_and_pay') (onOpenShiftAndPay ?? onPay)?.()
          else onPay?.()
        }
        return (
          <div className={['bos bos-tender', className].filter(Boolean).join(' ')}>
            <div className="bos-tender-due">
              <span className="bos-muted">{refund ? t('tender.refund') : t('tender.due')}</span>
              <Money value={Math.abs(validDue)} className="bos-tender-big" />
            </div>
            {validDue === 0 ? <p className="bos-sub">{t('tender.nothing')}</p> : refund ? null : readOnly ? (
              <div className="bos-tender-due"><span className="bos-muted">{t('tender.given')}</span><Money value={tendered} /></div>
            ) : (
              <>
                <MoneyInput label={t('tender.given')} value={tendered} disabled={inputsLocked} onValueChange={(v) => onTenderedChange?.(v)} quickAdd={[]} />
                <div className="bos-tender-quick" role="group" aria-label={t('tender.quick')}>
                  <button type="button" className="bos-tender-chip" disabled={inputsLocked} aria-pressed={tendered === validDue} onClick={() => onTenderedChange?.(validDue)}>{t('tender.exact')}</button>
                  {chips.map((amount) => (
                    <button key={amount} type="button" className="bos-tender-chip bos-num" disabled={inputsLocked} aria-pressed={tendered === amount} onClick={() => onTenderedChange?.(amount)}>{formatDong(amount, { symbol: false })}</button>
                  ))}
                </div>
              </>
            )}
            {split ? (
              <p className="bos-tender-result" aria-live="polite" data-tone={split.state === 'exact' ? 'ok' : split.state === 'over' ? 'warn' : 'crit'}>
                <span>{split.state === 'exact' ? t('tender.splitExact') : split.state === 'over' ? t('tender.splitOver') : t('tender.splitToAllocate')}</span>
                {split.state === 'exact' ? null : <Money value={split.state === 'over' ? split.over : split.remaining} />}
              </p>
            ) : refund || validDue === 0 ? null : (
              <p className="bos-tender-result" aria-live="polite" data-tone={change == null ? 'quiet' : change >= 0 ? 'ok' : 'crit'}>
                {change == null ? <span className="bos-muted">{t('tender.waiting')}</span> : change >= 0
                  ? <><span>{t('tender.change')}</span><Money value={change} /></>
                  : <><span>{t('tender.short')}</span><Money value={-change} /></>}
              </p>
            )}
            {pay && !readOnly ? (
              <div className="bos-tender-action">
                <Button disabled={pay.disabled} onClick={handleAction}>{payLabel}</Button>
                {payReason ? (
                  <p className="bos-tender-why" role="status" data-tone={pay.reason === 'unknown_outcome' || pay.reason === 'short' || pay.reason === 'shift_held' ? 'crit' : pay.reason === 'shift_closed' ? 'warn' : undefined}>
                    {pay.reason === 'unknown_outcome' || pay.reason === 'shift_held' ? <TriangleAlert size={12} aria-hidden="true" /> : pay.reason === 'shift_unknown' ? <Clock3 size={12} aria-hidden="true" /> : null}
                    <span>{payReason}</span>
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        )
      }}
    </BosFrame>
  )
}
