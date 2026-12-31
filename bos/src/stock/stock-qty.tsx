// uihub: siso:bos-stock-qty
// A quantity in the units staff count in: 40 cái with a box of 12 reads "3 thùng 4 cái (40 cái)". Oversold stock (below
// zero) is said in the crit ink with why, never hidden as zero.
import { formatNumber } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './stock.css'

export interface StockUnit {
  /** Unit word: thùng, lốc, cái. */
  name: string
  /** How many base units it holds (the base unit is 1). */
  per: number
}

export interface StockQtyProps extends BosCommon {
  /** Quantity in the base unit. */
  qty: number
  /** Units from the product's conversions; the one with per = 1 is the base. */
  units: StockUnit[]
}

/** 40 with [thùng 12, cái 1] -> [{3 thùng}, {4 cái}]; parts that are zero are left out. */
export function splitUnits(qty: number, units: StockUnit[]): { name: string; count: number }[] {
  const sorted = [...units].filter((unit) => unit.per > 0).sort((a, b) => b.per - a.per)
  let left = Math.abs(qty)
  const parts: { name: string; count: number }[] = []
  for (const unit of sorted) {
    const count = Math.floor(left / unit.per)
    if (count) parts.push({ name: unit.name, count })
    left -= count * unit.per
  }
  return parts
}

export function StockQty({ qty, units, status, why, onRetry, className }: StockQtyProps) {
  const t = useBosT()
  return (
    <BosFrame inline status={status} why={why} onRetry={onRetry} label={t('qty.label')} width={120}>
      {() => {
        const base = units.find((unit) => unit.per === 1)?.name ?? units[units.length - 1]?.name ?? ''
        const parts = splitUnits(qty, units)
        const text = parts.length ? parts.map((part) => `${formatNumber(part.count)} ${part.name}`).join(' ') : `0 ${base}`
        const big = parts.length > 1 || (parts[0] && parts[0].name !== base)
        if (qty < 0) {
          return (
            <span className={['bos bos-qty', className].filter(Boolean).join(' ')} data-tone="crit" title={t('qty.oversoldWhy')}>
              <span className="bos-num">{t('qty.oversold', { qty: text })}</span>
              {big ? <span className="bos-sub bos-num">{t('qty.base', { qty: formatNumber(qty), unit: base })}</span> : null}
              <span className="sr-only">{t('qty.oversoldWhy')}</span>
            </span>
          )
        }
        return (
          <span className={['bos bos-qty', className].filter(Boolean).join(' ')} data-tone={qty === 0 ? 'quiet' : undefined}>
            <span className="bos-num" dir="auto">{text}</span>
            {big ? <span className="bos-sub bos-num">{t('qty.base', { qty: formatNumber(qty), unit: base })}</span> : null}
          </span>
        )
      }}
    </BosFrame>
  )
}
