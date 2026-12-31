// uihub: siso:bos-margin-badge
// The margin on a price, as a small badge: percent and profit per unit on hover. Under the target it warns, below cost
// it is a loss in the crit ink. Cost and margin are CEO-only (AGENTS.md rule 2): `hidden` draws the kit's mask.
import { Money, formatDong } from '@siso-blocks/ui'
import { TrendingDown } from 'lucide-react'
import { BosFrame, formatPct } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { assertMinor, isRatioBelow, percentBps, subMinor } from './exact.ts'
import './money.css'

export interface MarginResult {
  profit: number
  /** Exact margin in integer basis points (1500 = 15.00%), half-up rounded in BigInt. */
  bps: number
  tone: 'crit' | 'warn' | 'ok'
}

/**
 * Pure margin calculation in exact integer minor units.
 * Returns `null` when cost is unknown (`null`/`undefined`), so missing cost is never reported as 100% margin.
 */
export function computeMargin(price: number, cost: number | null | undefined, target: string | number = '0.15'): MarginResult | null {
  const validPrice = assertMinor(price, { allowNegative: true, name: 'price' })
  if (cost == null) return null
  const validCost = assertMinor(cost, { allowNegative: true, name: 'cost' })
  const profit = subMinor(validPrice, validCost, { allowNegative: true, name: 'profit' })
  const absPrice = Math.abs(validPrice)
  const bps = absPrice === 0 ? (profit < 0 ? -10_000 : 0) : percentBps(profit, absPrice) ?? 0
  const belowTarget = absPrice === 0 ? isRatioBelow(bps, 10_000, target) : isRatioBelow(profit, absPrice, target)
  const tone = profit < 0 ? 'crit' : belowTarget ? 'warn' : 'ok'
  return { profit, bps, tone }
}

export interface MarginBadgeProps extends BosCommon {
  /** Selling price per unit, integer minor units. */
  price: number
  /** Cost per unit, integer minor units; null when there is no cost price yet. */
  cost: number | null
  /** Warn under this margin (0.15 = 15%). */
  target?: number
  /** The viewer may not see cost or margin: draws a mask, never a zero. */
  hidden?: boolean
  unit?: string
}

export function MarginBadge({ price, cost, target = 0.15, hidden, unit, status, why, onRetry, className }: MarginBadgeProps) {
  const t = useBosT()
  return (
    <BosFrame inline status={hidden ? 'ready' : status} why={why} onRetry={onRetry} label={t('margin.label')} width={72}>
      {() => {
        if (hidden || status === 'forbidden') return <span className={['bos-chip', className].filter(Boolean).join(' ')} data-tone="quiet"><Money value={0} hidden /></span>
        const result = computeMargin(price, cost, target)
        if (!result) return <span className={['bos-chip', className].filter(Boolean).join(' ')} data-tone="quiet">{t('margin.noCost')}</span>
        const { profit, bps, tone } = result
        const pct = bps / 10_000
        const per = unit ?? t('margin.unit')
        const title = profit < 0 ? t('margin.loss', { amount: formatDong(-profit), unit: per }) : `${t('margin.of', { pct: formatPct(pct), amount: formatDong(profit), unit: per })} · ${t('margin.target', { pct: formatPct(target, 0) })}`
        return (
          <span className={['bos-chip bos-num', className].filter(Boolean).join(' ')} data-tone={tone} title={title}>
            {profit < 0 ? <TrendingDown size={12} aria-hidden="true" /> : null}
            {formatPct(pct)}
            <span className="sr-only">{title}</span>
          </span>
        )
      }}
    </BosFrame>
  )
}
