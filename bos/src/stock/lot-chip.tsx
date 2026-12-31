// uihub: siso:bos-lot-chip
// One stock lot: its code, quantity, expiry with days left (warn at 30, crit once expired; expiry day itself is still
// sellable) and its place in the FIFO/FEFO pick order. Includes pure FEFO sorting, lot-date ageing, and cost-conserving
// lot merges.
import { CalendarClock } from 'lucide-react'
import { formatNumber, formatVnDate } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { daysBetween } from '../money/payment-progress.tsx'
import './stock.css'

export interface LotChipProps extends BosCommon {
  /** Lot code as printed: L2611-03. */
  lot: string
  qty: number
  unit: string
  /** Expiry day, yyyy-mm-dd; leave out for goods that do not expire. */
  expiry?: string
  /** 1 = ships first under FIFO/FEFO. */
  fifoRank?: number
  /** Today, yyyy-mm-dd (pass it so tests and screenshots are stable). */
  today?: string
  /** Warn this many days before expiry (default 30). */
  warnDays?: number
}

export interface FefoLot {
  lot: string
  qty: number
  /** Originating receipt day (yyyy-mm-dd). Used for tie-breaks and ageing, never updated_at. */
  receivedAt: string
  /** Expiry day (yyyy-mm-dd), omitted for non-expiring goods. */
  expiry?: string
  /** Integer minor-unit cost per unit. */
  unitCost?: number
}

export type LotExpiryState = 'sellable' | 'soon' | 'expired' | 'empty'

export function lotExpiryState(lot: Pick<FefoLot, 'qty' | 'expiry'>, today: string, warnDays = 30): LotExpiryState {
  if (lot.qty <= 0) return 'empty'
  if (!lot.expiry) return 'sellable'
  const days = daysBetween(today, lot.expiry)
  // Expiry day itself (days === 0) is still sellable ('soon'); expired starts the day after (days < 0).
  if (days < 0) return 'expired'
  if (days <= warnDays) return 'soon'
  return 'sellable'
}

/**
 * FEFO sorter: sellable lots (earliest expiry, then oldest receipt; non-expiring after dated) come first;
 * expired or empty/negative lots sit last. Never mutates input.
 */
export function sortLotsFefo<T extends FefoLot>(lots: readonly T[], today: string, warnDays = 30): (T & { state: LotExpiryState })[] {
  const rank = (state: LotExpiryState) => (state === 'expired' || state === 'empty' ? 1 : 0)
  return lots
    .map((lot) => ({ ...lot, state: lotExpiryState(lot, today, warnDays) }))
    .sort((a, b) => {
      const rDiff = rank(a.state) - rank(b.state)
      if (rDiff !== 0) return rDiff
      if (a.expiry && b.expiry && a.expiry !== b.expiry) return a.expiry < b.expiry ? -1 : 1
      if (a.expiry && !b.expiry) return -1
      if (!a.expiry && b.expiry) return 1
      if (a.receivedAt !== b.receivedAt) return a.receivedAt < b.receivedAt ? -1 : 1
      return a.lot.localeCompare(b.lot)
    })
}

/** Age in days derived strictly from the originating lot receipt date (never a balance row's updatedAt). */
export function lotAgeDays(receivedAt: string, today: string): number {
  return Math.max(0, daysBetween(receivedAt, today))
}

/** Ageing bucket from the oldest open lot receipt date (never reset by stock counts). */
export function ageingBucketFromLots(lots: readonly Pick<FefoLot, 'qty' | 'receivedAt'>[], today: string): '0-30' | '31-60' | '61-90' | '90+' | 'none' {
  const open = lots.filter((l) => l.qty > 0)
  if (!open.length) return 'none'
  const oldest = Math.max(...open.map((l) => lotAgeDays(l.receivedAt, today)))
  if (oldest <= 30) return '0-30'
  if (oldest <= 60) return '31-60'
  if (oldest <= 90) return '61-90'
  return '90+'
}

/**
 * Merges open lots from a source SKU into a target SKU preserving every lot's exact qty and unitCost (never averaging).
 * Conserves total qty and BigInt total value strictly; returns zero-balance source ledger record.
 */
export function mergeLotsPreserveCost<T extends FefoLot & { unitCost: number }>(
  sourceLots: readonly T[],
  targetLots: readonly T[],
): { merged: T[]; sourceRemaining: []; totalQty: number; totalValue: string } {
  const openSource = sourceLots.filter((lot) => lot.qty > 0).map((lot) => ({ ...lot }))
  const openTarget = targetLots.filter((lot) => lot.qty > 0).map((lot) => ({ ...lot }))
  const merged = [...openTarget, ...openSource]
  let totalQty = 0
  let totalValue = 0n
  for (const lot of merged) {
    totalQty += lot.qty
    totalValue += BigInt(lot.qty) * BigInt(lot.unitCost)
  }
  return { merged, sourceRemaining: [], totalQty, totalValue: totalValue.toString() }
}

export function LotChip({ lot, qty, unit, expiry, fifoRank, today, warnDays = 30, status, why, onRetry, className }: LotChipProps) {
  const t = useBosT()
  return (
    <BosFrame inline status={status} why={why} onRetry={onRetry} label={t('lot.label')} width={160}>
      {() => {
        const days = expiry && today ? daysBetween(today, expiry) : null
        const tone = qty < 0 || (days != null && days < 0) ? 'crit' : days != null && days <= warnDays ? 'warn' : undefined
        const expiryText = days == null ? (expiry ? t('lot.expiry', { date: formatVnDate(expiry) }) : null)
          : days < 0 ? t('lot.expired', { days: -days }) : days === 0 ? t('lot.expiresToday') : t('lot.expiresIn', { days })
        const title = [t('lot.lot', { code: lot }), t('lot.qty', { qty: formatNumber(qty), unit }), expiry ? t('lot.expiry', { date: formatVnDate(expiry) }) : '', fifoRank ? t('lot.rank', { rank: fifoRank }) : ''].filter(Boolean).join(' · ')
        return (
          <span className={['bos-chip bos-lot', className].filter(Boolean).join(' ')} data-tone={tone} title={title}>
            <span className="bos-lot-code" dir="ltr">{lot}</span>
            <span className="bos-num">{t('lot.qty', { qty: formatNumber(qty), unit })}</span>
            {expiryText ? <span className="bos-lot-exp"><CalendarClock size={12} aria-hidden="true" />{expiryText}</span> : null}
            {fifoRank === 1 ? <span className="bos-lot-first">{t('lot.first')}</span> : null}
            <span className="sr-only">{title}</span>
          </span>
        )
      }}
    </BosFrame>
  )
}
