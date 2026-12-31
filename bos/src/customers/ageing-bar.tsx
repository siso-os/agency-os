// uihub: siso:bos-ageing-bar
// One customer's debt by age in one stacked bar (0–30, 31–60, 61–90, over 90 days) with a legend that names every
// bucket, its amount and share, so the colour never carries meaning alone. A credit balance is said in words.
// Opt in to counts with unit; the default remains customer debt in đồng.
import { Money, formatDong, formatNumber } from '@siso-blocks/ui'
import { BosFrame, formatPct } from '../core/frame.tsx'
import { useBosT, type BosKey } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './customers.css'

export interface AgeingBarProps extends BosCommon {
  /** Integer đồng owed per age bucket, youngest first: [0–30, 31–60, 61–90, over 90]. */
  buckets: number[]
  /** Bucket names, when they are not the four standard ones. */
  names?: string[]
  /** Opt in to quantities with this unit instead of debt in đồng. */
  unit?: string
}

const NAMES: BosKey[] = ['ageing.b0', 'ageing.b1', 'ageing.b2', 'ageing.b3']

/** Promise-to-pay is fulfilled only if live (non-voided) payments cover the promised amount. */
export function isPromiseFulfilled(
  promisedAmount: number,
  payments: readonly { amount: number; voided?: boolean }[],
): boolean {
  const live = payments.reduce((sum, p) => (p.voided ? sum : sum + Math.trunc(p.amount)), 0)
  return live >= Math.trunc(promisedAmount)
}

/** Customer receivable excludes cancelled invoices and un-reconciled COD orders. */
export function customerReceivableTotal(
  invoices: readonly { openAmount: number; cancelled?: boolean; cod?: boolean; codReconciled?: boolean }[],
): number {
  return invoices.reduce((sum, inv) => {
    if (inv.cancelled) return sum
    if (inv.cod && !inv.codReconciled) return sum
    return sum + Math.trunc(inv.openAmount)
  }, 0)
}

/** Two-way customer/supplier net balance (positive = they owe us). */
export function twoWayNet(receivable: number, payable: number): number {
  return Math.trunc(receivable) - Math.trunc(payable)
}

export function AgeingBar({ buckets, names, unit, status, why, onRetry, className }: AgeingBarProps) {
  const t = useBosT()
  const count = unit !== undefined
  const amount = (value: number) => count ? `${formatNumber(value)} ${unit}` : formatDong(value)
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t(count ? 'ageing.quantityLabel' : 'ageing.label')} height={72}>
      {() => {
        const total = buckets.reduce((sum, value) => sum + value, 0)
        if (total < 0) return <p className={['bos bos-sub', className].filter(Boolean).join(' ')}>{count ? amount(total) : t('ageing.credit', { amount: formatDong(-total) })}</p>
        if (total === 0) return <p className={['bos bos-sub', className].filter(Boolean).join(' ')}>{t(count ? 'ageing.quantityEmpty' : 'ageing.clear')}</p>
        const positive = buckets.map((value) => Math.max(0, value))
        const sum = positive.reduce((a, b) => a + b, 0) || 1
        const rows = positive.map((value, i) => ({ name: names?.[i] ?? (NAMES[i] ? t(NAMES[i]!) : `#${i + 1}`), value, share: value / sum, raw: buckets[i]! }))
        const summary = rows.map((row) => t('ageing.bucket', { name: row.name, amount: amount(row.raw), pct: formatPct(row.share, 0) })).join('; ')
        return (
          <figure className={['bos bos-ageing', className].filter(Boolean).join(' ')}>
            <figcaption className="bos-head">
              <span className="bos-sub">{t(count ? 'ageing.quantityLabel' : 'ageing.caption')}</span>
              <span className="bos-num bos-ageing-total">{t(count ? 'ageing.quantityTotal' : 'ageing.total', { amount: amount(total) })}</span>
            </figcaption>
            <div className="bos-ageing-bar" role="img" aria-label={summary}>
              {rows.map((row, i) => row.value > 0 ? <span key={i} data-bucket={Math.min(i, 3)} style={{ flexGrow: row.share }} /> : null)}
            </div>
            <ul className="bos-ageing-legend">
              {rows.map((row, i) => (
                <li key={i} data-bucket={Math.min(i, 3)}>
                  <span className="bos-ageing-dot" aria-hidden="true" />
                  <span className="bos-muted">{row.name}</span>
                  {count ? <span className="bos-num">{amount(row.raw)}</span> : <Money value={row.raw} tone={row.raw < 0 ? 'auto' : 'plain'} />}
                  <span className="bos-muted bos-num">{formatPct(row.share, 0)}</span>
                </li>
              ))}
            </ul>
          </figure>
        )
      }}
    </BosFrame>
  )
}
