// uihub: siso:bos-price-tiers
// One product's prices by tier (lẻ, sỉ, đại lý) or by quantity break, with how far each is below retail, the tier that
// applies now, and a warning on any tier under cost (cost is CEO-only: pass it only when the server sent it).
import { Money, formatDong, formatNumber } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, formatPct, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { assertMinor, isRatioBelow, mulRate, parseDecimal, percentBps, roundHalfUpDiv } from './exact.ts'
import './money.css'

export interface PriceTier {
  id: string
  /** Tier name: Giá lẻ, Giá sỉ, Đại lý cấp 1. */
  name: string
  /** Integer minor units per unit; 0 or null displays as "Contact for price". */
  price: number | null
  /** Quantity break: the tier starts at this many units. */
  minQty?: number
  /** True only for tiers safe to show on public pages/posts (never internal wholesale/VIP tiers). */
  public?: boolean
}

export interface PriceTiersProps extends BosCommon {
  tiers: PriceTier[]
  /** The retail price every tier is compared with; defaults to the first priced tier. */
  base?: number
  /** Unit word: cái, thùng, kg. */
  unit?: string
  /** The tier that applies to the current order. */
  currentId?: string
  /** Cost per unit, only when the viewer may see it. A tier below it is flagged. */
  cost?: number
}

/** Formats a catalog/storefront tier price: 0 and null always read as "Contact for price", never zero money. */
export function formatTierPrice(price: number | null | undefined, contactLabel = 'Contact for price'): string {
  if (price == null || price === 0) return contactLabel
  return formatDong(assertMinor(price, { allowNegative: true, name: 'price' }))
}

/** Shared below-cost guard across till, chat orders, pre-orders, edits and undos. */
export function checkBelowCost(
  priceMinor: number,
  costMinor: number | null | undefined,
  opts?: { ownerApproved?: boolean },
): { ok: true } | { ok: false; code: 'BELOW_COST'; lossMinor: number } {
  const price = assertMinor(priceMinor, { name: 'price' })
  if (costMinor == null) return { ok: true }
  const cost = assertMinor(costMinor, { name: 'cost' })
  if (price >= cost || opts?.ownerApproved) return { ok: true }
  return { ok: false, code: 'BELOW_COST', lossMinor: cost - price }
}

/** Validates a bulk price-floor multiplier strictly inside (1, 10]. */
export function validateFloorFactor(factor: string | number): { ok: true; factor: string } | { ok: false; code: 'INVALID_FLOOR_FACTOR' } {
  try {
    const parsed = parseDecimal(factor, { allowNegative: false, maxDecimals: 6, name: 'factor' })
    if (parsed.value <= parsed.scale || parsed.value > 10n * parsed.scale) {
      return { ok: false, code: 'INVALID_FLOOR_FACTOR' }
    }
    const digits = parsed.value.toString().padStart(parsed.decimals + 1, '0')
    const whole = parsed.decimals ? digits.slice(0, -parsed.decimals) : digits
    const frac = parsed.decimals ? digits.slice(-parsed.decimals).replace(/0+$/, '') : ''
    return { ok: true, factor: frac ? `${whole}.${frac}` : whole }
  } catch {
    return { ok: false, code: 'INVALID_FLOOR_FACTOR' }
  }
}

/** Computes a static integer price floor from cost × factor (factor strictly in (1, 10]). */
export function computeFloorPrice(costMinor: number, factor: string | number): number {
  const check = validateFloorFactor(factor)
  if (!check.ok) throw new RangeError(`factor: must be strictly within (1, 10], got ${String(factor)}`)
  return mulRate(costMinor, check.factor, { allowNegative: false, name: 'floorPrice' })
}

/** Keeps only tiers explicitly tagged `public: true` (never falls back to internal/wholesale lists). */
export function publicPriceTiers(tiers: readonly PriceTier[]): PriceTier[] {
  return tiers.filter((tier) => tier.public === true)
}

/** Returns the first public tier, or null when only non-public tiers exist. */
export function pickPublicTier(tiers: readonly PriceTier[]): PriceTier | null {
  return publicPriceTiers(tiers)[0] ?? null
}

/**
 * Shared guard for BOTH price edits and price history undos.
 * Blocks below-cost prices (unless owner-approved) and optional excessive jumps vs `previousPriceMinor`.
 */
export function checkPriceEdit(
  newPriceMinor: number,
  costMinor: number | null | undefined,
  opts?: { previousPriceMinor?: number; maxDeltaRatio?: string | number; ownerApproved?: boolean },
): { ok: true } | { ok: false; code: 'BELOW_COST' | 'SPIKE_EXCEEDED'; lossMinor?: number } {
  const below = checkBelowCost(newPriceMinor, costMinor, { ownerApproved: opts?.ownerApproved })
  if (!below.ok) return below
  if (opts?.previousPriceMinor != null && opts.maxDeltaRatio != null && !opts.ownerApproved) {
    const prev = assertMinor(opts.previousPriceMinor, { name: 'previousPrice' })
    if (prev > 0) {
      const diff = Math.abs(newPriceMinor - prev)
      if (!isRatioBelow(diff, prev, opts.maxDeltaRatio)) {
        const ratio = parseDecimal(opts.maxDeltaRatio, { allowNegative: false, name: 'maxDeltaRatio' })
        if (BigInt(diff) * ratio.scale > ratio.value * BigInt(prev)) {
          return { ok: false, code: 'SPIKE_EXCEEDED' }
        }
      }
    }
  }
  return { ok: true }
}

/**
 * Separates statistical outlier rival prices using the Modified Z-score (MAD around the median, threshold 3.5)
 * in pure BigInt so a single typo or accessory listing never masks itself or distorts average/floor prices.
 * Needs at least 4 prices; otherwise keeps all.
 */
export function splitPriceOutliers(prices: readonly number[]): { kept: number[]; outliers: number[] } {
  const valid = prices.map((p) => assertMinor(p, { name: 'price' }))
  if (valid.length < 4) return { kept: valid, outliers: [] }
  const medianOf = (arr: readonly bigint[]): bigint => {
    const mid = Math.floor(arr.length / 2)
    if (arr.length % 2 === 1) return arr[mid]!
    return roundHalfUpDiv(arr[mid - 1]! + arr[mid]!, 2n)
  }
  const sorted = valid.map((p) => BigInt(p)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  const median = medianOf(sorted)
  const deviations = sorted.map((p) => (p >= median ? p - median : median - p)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  const mad = medianOf(deviations)
  const kept: number[] = []
  const outliers: number[] = []
  for (const p of valid) {
    const bp = BigInt(p)
    const dev = bp >= median ? bp - median : median - bp
    // Modified Z-score: 0.6745 * dev / mad > 3.5  <=>  dev * 6745 > mad * 35000 (exact BigInt).
    const isOutlier = mad === 0n ? dev > 0n : dev * 6_745n > mad * 35_000n
    if (isOutlier) outliers.push(p)
    else kept.push(p)
  }
  return { kept, outliers }
}

export function PriceTiers({ tiers, base, unit: unitProp, currentId, cost, status, why, onRetry, className }: PriceTiersProps) {
  const t = useBosT()
  const unit = unitProp ?? t('core.unit')
  const win = useWindow(tiers, 50)
  const effective = status === 'ready' || status == null ? (tiers.length ? status : 'empty') : status
  return (
    <BosFrame status={effective} why={why} onRetry={onRetry} label={t('tiers.label')} height={44 * Math.min(4, Math.max(tiers.length, 3)) + 32}>
      {() => {
        const retail = base ?? tiers.find((tier) => tier.price != null && tier.price !== 0)?.price ?? 0
        return (
          <div className={['bos bos-tiers', className].filter(Boolean).join(' ')}>
            <table className="bos-table">
              <caption className="sr-only">{t('tiers.caption')}</caption>
              <thead><tr><th scope="col">{t('tiers.tier')}</th><th scope="col">{t('tiers.from')}</th><th scope="col" data-num="">{t('tiers.price')}</th><th scope="col" data-num="">{t('tiers.off')}</th></tr></thead>
              <tbody>
                {win.shown.map((tier) => {
                  const unpriced = tier.price == null || tier.price === 0
                  const bps = !unpriced && retail ? percentBps(tier.price! - retail, Math.abs(retail)) : null
                  const below = cost != null && !unpriced && tier.price! > 0 && tier.price! < cost
                  return (
                    <tr key={tier.id} data-current={tier.id === currentId || undefined}>
                      <th scope="row"><span className="bos-tier-name"><Trunc>{tier.name}</Trunc>
                        {tier.id === currentId ? <span className="bos-chip" data-tone="info">{t('tiers.current')}</span> : null}
                        {below ? <span className="bos-chip" data-tone="crit">{t('tiers.belowCost')}</span> : null}</span></th>
                      <td className="bos-num">{tier.minQty ? t('tiers.fromQty', { qty: formatNumber(tier.minQty), unit }) : '—'}</td>
                      <td data-num="">{unpriced ? <span className="bos-muted">{t('tiers.contact')}</span> : <Money value={tier.price!} tone={tier.price! < 0 ? 'auto' : 'plain'} />}</td>
                      <td data-num="" className="bos-num bos-muted">{bps == null || bps === 0 ? '—' : formatPct(bps / 10_000, 1, true)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {win.hasMore ? <MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} /> : null}
          </div>
        )
      }}
    </BosFrame>
  )
}
