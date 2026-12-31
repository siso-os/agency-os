// uihub: siso:bos-label-sheet
// Printable shelf and item barcode label sheets: A4 decal sheets and thermal rolls with crisp Code 128 B/C and EAN-13.
import { useMemo, useState } from 'react'
import { Printer } from 'lucide-react'
import { Button, formatMoney, formatNumber } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { BarcodeSvg } from './barcode-svg.tsx'
import { expandCopies, LABEL_STOCKS, layoutLabels, sheetPageCss, stockById, type LabelStock } from './barcode.ts'
import { printWithCss } from './print.ts'
import './shop.css'

export interface LabelItem {
  id: string
  name: string
  code: string
  sku?: string
  /** Selling price in minor units. */
  price?: number
  copies?: number
}

export interface LabelSheetProps extends BosCommon {
  items: readonly LabelItem[]
  /** Host-supplied label stock presets (defaults to standard A4 sheets and 50x30 / 40x30 thermal rolls). */
  stocks?: readonly LabelStock[]
  defaultStockId?: string
  showPrice?: boolean
  showCode?: boolean
  money?: (minor: number) => string
}

export function LabelSheet({
  items, stocks = LABEL_STOCKS, defaultStockId = stocks[0]?.id ?? 'a4-3x8',
  showPrice = true, showCode = true, money = formatMoney,
  status, why, onRetry, readOnly, className,
}: LabelSheetProps) {
  const t = useBosT()
  const [stockId, setStockId] = useState(defaultStockId)
  const [skip, setSkip] = useState(0)
  const stock = useMemo(() => stockById(stockId, stocks), [stockId, stocks])
  const expanded = useMemo(() => expandCopies(items), [items])
  const pages = useMemo(() => layoutLabels(expanded, stock, skip), [expanded, stock, skip])
  const previewPages = pages.slice(0, 2)

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('lbl.label')} height={300}>{() => (
      <div className={['bos bos-labels', className].filter(Boolean).join(' ')}>
        <div className="bos-labels-bar bos-no-print">
          <label className="bos-labels-field">
            <span>{t('lbl.stock')}</span>
            <select className="bos-shop-select" value={stock.id} onChange={(e) => setStockId(e.target.value)}>
              {stocks.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </label>
          {stock.paper === 'A4' ? (
            <label className="bos-labels-field">
              <span>{t('lbl.skip')}</span>
              <input
                type="number"
                min={0}
                max={Math.max(0, stock.cols * stock.rows - 1)}
                className="bos-shop-num-input"
                value={skip}
                onChange={(e) => setSkip(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
              />
            </label>
          ) : null}
          <span className="bos-muted bos-num" style={{ fontSize: 12, marginInlineEnd: 'auto' }}>
            {t('lbl.pages', { pages: formatNumber(pages.length), count: formatNumber(expanded.length) })}
          </span>
          {!readOnly ? (
            <Button size="sm" disabled={!expanded.length} onClick={() => printWithCss(sheetPageCss(stock), stock.id)}>
              <Printer size={14} aria-hidden="true" />{t('lbl.print')}
            </Button>
          ) : null}
        </div>

        {!expanded.length ? (
          <div className="bos-shop-note-box"><span className="bos-muted">{t('lbl.empty')}</span></div>
        ) : (
          <div className="bos-labels-pages">
            {previewPages.map((slots, pi) => (
              <div key={pi} className="bos-label-page">
                <div className="bos-label-grid" style={{ ['--cols' as string]: stock.paper === 'roll' ? 1 : Math.min(stock.cols, 4) }}>
                  {slots.map((slot, si) => (
                    <div key={si} className="bos-label-tile" data-empty={!slot.item || undefined}>
                      {slot.item ? (
                        <>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6, alignItems: 'baseline' }}>
                            <span className="bos-label-name">{slot.item.name}</span>
                            {showPrice && slot.item.price !== undefined ? <span className="bos-label-price">{money(slot.item.price)}</span> : null}
                          </div>
                          <BarcodeSvg code={slot.item.code} barHeight={28} showText={showCode} />
                          {slot.item.sku ? <span className="bos-paper-sub bos-shop-mono">{t('lbl.sku')}: {slot.item.sku}</span> : null}
                        </>
                      ) : <span className="bos-paper-sub">—</span>}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    )}</BosFrame>
  )
}
