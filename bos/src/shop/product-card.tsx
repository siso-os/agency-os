// uihub: siso:bos-product-card
// Compact product card: photo or drawn emblem, price, stock by place, margin shown strictly when canSeeMargin is true.
import { StatusBadge, formatMoney, formatNumber } from '@siso-blocks/ui'
import { Emblem, type GlyphName } from '../art/index.ts'
import { BosFrame, Trunc, formatPct } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { marginRatio } from './money.ts'
import { lowStockBand } from './rules.ts'
import './shop.css'

export interface PlaceStock { place: string; qty: number }

export interface ProductCardProps extends BosCommon {
  name: string
  sku?: string
  unit: string
  price: number
  /** Cost in minor units; omitted or ignored unless canSeeMargin is true. */
  cost?: number | null
  canSeeMargin?: boolean
  image?: string
  glyph?: GlyphName
  places: readonly PlaceStock[]
  lowAt?: number
  onOpen?: () => void
  money?: (minor: number) => string
}

export function ProductCard({
  name, sku, unit, price, cost, canSeeMargin = false, image, glyph = 'box', places, lowAt = 5,
  onOpen, money = formatMoney, status, why, onRetry, readOnly, className,
}: ProductCardProps) {
  const t = useBosT()
  const totalQty = places.reduce((s, p) => s + p.qty, 0)
  const band = lowStockBand(totalQty, lowAt)
  const margin = canSeeMargin ? marginRatio(price, cost) : null

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('prd.label')} height={260}>{() => (
      <article className={['bos bos-pcard', className].filter(Boolean).join(' ')} onClick={!readOnly ? onOpen : undefined} style={{ cursor: onOpen && !readOnly ? 'pointer' : undefined }}>
        <div className="bos-pcard-media">
          {image ? <img src={image} alt={name} loading="lazy" /> : <Emblem shape="tile" tone="action" mark={glyph} size={56} />}
          {band !== 'ok' ? (
            <span className="bos-sell-low" style={band === 'out' ? { background: 'var(--sys-crit-tint)', borderColor: 'var(--sys-crit-line)', color: 'var(--sys-crit-ink)' } : undefined}>
              {band === 'out' ? t('prd.out') : t('prd.low')}
            </span>
          ) : null}
        </div>
        <div style={{ display: 'grid', gap: 2 }}>
          <Trunc lines={2} className="bos-sell-name">{name}</Trunc>
          {sku ? <span className="bos-muted bos-shop-mono" style={{ fontSize: 11 }}>{sku}</span> : null}
        </div>
        <div className="bos-shop-kv">
          <span className="bos-pcard-price" style={{ color: 'var(--sys-ink)' }}>{money(price)}<span className="bos-muted" style={{ fontSize: 12, fontWeight: 500 }}> /{unit}</span></span>
          {canSeeMargin ? (
            <StatusBadge tone={margin == null ? 'quiet' : margin < 0 ? 'crit' : margin < 0.15 ? 'warn' : 'ok'}>
              {margin == null ? t('prd.noCost') : `${t('prd.margin')} ${formatPct(margin)}`}
            </StatusBadge>
          ) : null}
        </div>
        <div className="bos-pcard-places">
          {places.map((p) => (
            <div key={p.place} className="bos-shop-kv">
              <span>{p.place}</span>
              <span>{formatNumber(p.qty)} {unit}</span>
            </div>
          ))}
        </div>
      </article>
    )}</BosFrame>
  )
}
