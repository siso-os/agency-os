// uihub: siso:bos-low-stock-badge
// On hand against the reorder point, as one badge: enough (ok), running low (warn), out or below zero (crit),
// plus honest non-sellable states: unknown/stale feed (never collapsed into "out of stock"), never stocked, and
// price-list-only supplier stock (contact/order). Numbers stay in the words, never colour alone.
import { formatNumber } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './stock.css'

export interface LowStockBadgeProps extends BosCommon {
  /** On hand count; null when stock feed is unavailable (renders 'unknown', never 'out of stock'). */
  onHand: number | null
  /** Reorder at or below this many. */
  reorderAt: number
  unit: string
  /** True when the external supplier feed has passed its freshness window (never displays 'out of stock'). */
  feedStale?: boolean
  /** Human-readable timestamp of the last successful feed refresh. */
  lastUpdated?: string
  /** True when the SKU has never been received into stock (distinguished from 'out of stock'). */
  neverStocked?: boolean
  /** Static 'price-list' supplier rows never mark a zero-stock SKU as live sellable. */
  supplierSource?: 'live' | 'price-list'
}

export type StockLevel = 'ok' | 'low' | 'out' | 'negative' | 'unknown' | 'stale' | 'never' | 'order'

export interface StockLevelOptions {
  feedStale?: boolean
  neverStocked?: boolean
  supplierSource?: 'live' | 'price-list'
  outAt?: number
}

export function stockLevel(onHand: number | null | undefined, reorderAt: number, opts: StockLevelOptions = {}): StockLevel {
  if (onHand == null || !Number.isFinite(onHand)) return 'unknown'
  if (opts.feedStale) return 'stale'
  const outAt = opts.outAt ?? 0
  if (onHand < 0) return 'negative'
  if (onHand <= outAt) {
    if (opts.neverStocked) return 'never'
    if (opts.supplierSource === 'price-list') return 'order'
    return 'out'
  }
  return onHand <= reorderAt ? 'low' : 'ok'
}

export interface LowStockItem {
  id: string
  onHand: number
  reorderAt: number
  usualOrderQty?: number
}

export interface RankedLowStockItem extends LowStockItem {
  level: StockLevel
  suggestedOrderQty: number
}

/** Sorts out/negative -> low (least cover first) -> ok, with suggested top-up qty (usualOrderQty or 2× reorderAt). */
export function rankLowStock(items: readonly LowStockItem[], opts: { outAt?: number } = {}): RankedLowStockItem[] {
  const rank = (level: StockLevel) => (level === 'negative' ? 0 : level === 'out' ? 1 : level === 'low' ? 2 : 3)
  return items
    .map((item) => {
      const level = stockLevel(item.onHand, item.reorderAt, { outAt: opts.outAt })
      const target = item.usualOrderQty != null && item.usualOrderQty > 0 ? item.usualOrderQty : Math.max(0, item.reorderAt * 2 - Math.max(0, item.onHand))
      return { ...item, level, suggestedOrderQty: level === 'ok' ? 0 : target }
    })
    .sort((a, b) => {
      const diff = rank(a.level) - rank(b.level)
      if (diff !== 0) return diff
      const coverA = a.reorderAt > 0 ? a.onHand / a.reorderAt : a.onHand
      const coverB = b.reorderAt > 0 ? b.onHand / b.reorderAt : b.onHand
      return coverA - coverB
    })
}

export function LowStockBadge({
  onHand,
  reorderAt,
  unit,
  feedStale,
  lastUpdated,
  neverStocked,
  supplierSource,
  status,
  why,
  onRetry,
  className,
}: LowStockBadgeProps) {
  const t = useBosT()
  return (
    <BosFrame inline status={status} why={why} onRetry={onRetry} label={t('low.label')} width={110}>
      {() => {
        const level = stockLevel(onHand, reorderAt, { feedStale, neverStocked, supplierSource })
        const qty = onHand != null ? formatNumber(Math.abs(onHand)) : '—'
        const text =
          level === 'unknown' ? t('low.unknown')
            : level === 'stale' ? (lastUpdated ? t('low.staleAt', { at: lastUpdated }) : t('low.stale'))
              : level === 'never' ? t('low.never')
                : level === 'order' ? t('low.order')
                  : level === 'ok' ? t('low.ok', { qty, unit })
                    : level === 'low' ? t('low.warn', { qty, unit })
                      : level === 'out' ? t('low.out')
                        : t('low.negative', { qty, unit })
        const tone =
          level === 'ok' ? 'ok'
            : level === 'low' || level === 'stale' ? 'warn'
              : level === 'unknown' || level === 'never' || level === 'order' ? 'info'
                : 'crit'
        const title = level === 'unknown'
          ? t('low.unknown')
          : level === 'stale' && lastUpdated
            ? t('low.staleTitle', { at: lastUpdated })
            : t('low.title', { qty: formatNumber(onHand ?? 0), unit, reorder: formatNumber(reorderAt) })
        return (
          <span className={['bos-chip bos-num bos-low', className].filter(Boolean).join(' ')} data-tone={tone} data-level={level} title={title}>
            <span className="bos-trunc" dir="auto">{text}</span>
          </span>
        )
      }}
    </BosFrame>
  )
}
