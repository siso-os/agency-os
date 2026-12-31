// uihub: siso:bos-product-page
// Full product view: photo or drawn emblem, price, stock by place, cross-sell pairs, barcode, and margin restricted
// strictly to viewers with canSeeMargin.
import { ArrowLeft, Printer, ShoppingBag } from 'lucide-react'
import { Button, StatusBadge, formatMoney, formatNumber } from '@siso-blocks/ui'
import { Emblem, type GlyphName } from '../art/index.ts'
import { BosFrame, Trunc, formatPct } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { BarcodeSvg } from './barcode-svg.tsx'
import { marginRatio } from './money.ts'
import { lowStockBand } from './rules.ts'
import type { PlaceStock } from './product-card.tsx'
import './shop.css'

export interface SellsWithItem { id: string; name: string; price: number }

export interface ProductPageProps extends BosCommon {
  name: string
  sku?: string
  barcode?: string
  category?: string
  unit: string
  price: number
  cost?: number | null
  canSeeMargin?: boolean
  image?: string
  glyph?: GlyphName
  places: readonly PlaceStock[]
  sellsWith?: readonly SellsWithItem[]
  lowAt?: number
  onBack?: () => void
  onAdd?: () => void
  onPrintLabel?: () => void
  onOpenPair?: (id: string) => void
  money?: (minor: number) => string
}

export function ProductPage({
  name, sku, barcode, category, unit, price, cost, canSeeMargin = false, image, glyph = 'box',
  places, sellsWith = [], lowAt = 5, onBack, onAdd, onPrintLabel, onOpenPair,
  money = formatMoney, status, why, onRetry, readOnly, className,
}: ProductPageProps) {
  const t = useBosT()
  const totalQty = places.reduce((s, p) => s + p.qty, 0)
  const band = lowStockBand(totalQty, lowAt)
  const margin = canSeeMargin ? marginRatio(price, cost) : null

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('prd.pageLabel')} height={400}>{() => (
      <div className={['bos bos-ppage', className].filter(Boolean).join(' ')}>
        {onBack ? (
          <div>
            <Button size="sm" variant="ghost" onClick={onBack}><ArrowLeft size={14} aria-hidden="true" />{t('prd.back')}</Button>
          </div>
        ) : null}

        <div className="bos-ppage-grid">
          <div style={{ display: 'grid', gap: 14 }}>
            <div className="bos-ppage-photo">
              {image ? <img src={image} alt={name} /> : <Emblem shape="tile" tone="action" mark={glyph} size={88} />}
            </div>
            {barcode ? (
              <div className="bos-paper-barcode">
                <BarcodeSvg code={barcode} barHeight={42} />
              </div>
            ) : null}
          </div>

          <div className="bos-ppage-info">
            <div style={{ display: 'grid', gap: 6 }}>
              {category ? <span className="bos-muted" style={{ fontSize: 12 }}>{category}</span> : null}
              <h1 className="bos-ppage-title">{name}</h1>
              {sku ? <span className="bos-muted bos-shop-mono" style={{ fontSize: 12 }}>{t('prd.sku')}: {sku}</span> : null}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 12 }}>
              <b className="bos-ppage-price">{money(price)}</b>
              <span className="bos-muted">/ {unit}</span>
              <StatusBadge tone={band === 'out' ? 'crit' : band === 'low' ? 'warn' : 'ok'}>
                {band === 'out' ? t('prd.out') : t('prd.inStock', { qty: formatNumber(totalQty), unit })}
              </StatusBadge>
            </div>

            {canSeeMargin ? (
              <div className="bos-shop-note-box">
                <div className="bos-shop-kv"><span>{t('prd.cost')}</span><span>{cost == null ? t('prd.noCost') : money(cost)}</span></div>
                <div className="bos-shop-kv">
                  <span>{t('prd.margin')}</span>
                  <b>{margin == null ? '—' : formatPct(margin)}</b>
                </div>
              </div>
            ) : null}

            {!readOnly ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {onAdd ? <Button size="lg" disabled={band === 'out'} onClick={onAdd}><ShoppingBag size={16} aria-hidden="true" />{t('prd.add')}</Button> : null}
                {onPrintLabel ? <Button size="lg" variant="outline" onClick={onPrintLabel}><Printer size={16} aria-hidden="true" />{t('prd.printLabel')}</Button> : null}
              </div>
            ) : null}

            <div className="bos-ppage-places">
              <div className="bos-shop-kv">
                <b style={{ color: 'var(--sys-ink)' }}>{t('prd.stockByPlace')}</b>
                <span className="bos-muted bos-num">{t('prd.totalStock')}: {formatNumber(totalQty)} {unit}</span>
              </div>
              {places.map((p) => (
                <div key={p.place} className="bos-shop-kv">
                  <span>{p.place}</span>
                  <span>{formatNumber(p.qty)} {unit}</span>
                </div>
              ))}
            </div>

            {sellsWith.length > 0 ? (
              <div style={{ display: 'grid', gap: 8 }}>
                <b style={{ fontSize: 13 }}>{t('prd.sellsWith')}</b>
                <div className="bos-ppage-with">
                  {sellsWith.map((item) => (
                    <button key={item.id} type="button" className="bos-ppage-pair" disabled={readOnly} onClick={() => onOpenPair?.(item.id)}>
                      <Trunc>{item.name}</Trunc>
                      <b className="bos-num">{money(item.price)}</b>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    )}</BosFrame>
  )
}
