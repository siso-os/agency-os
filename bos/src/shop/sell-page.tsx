// uihub: siso:bos-sell-page
// The till: sellable items with photos or drawn marks, search + scanner burst input, sticky basket, live totals,
// offline queue notice. Tablet-friendly tiles, keyboard shortcuts on desktop (/ to search, Enter to pay), phone bottom bar.
import { useMemo, useRef, useState } from 'react'
import { isField, useListen } from '../hooks/page.ts'
import { CloudOff, Minus, Plus, ScanBarcode, Search, ShoppingBag, Trash2, X } from 'lucide-react'
import { Button, formatMoney, formatNumber } from '@siso-blocks/ui'
import { Emblem, type GlyphName } from '../art/index.ts'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { emptyScan, feedKey, lookupCode, type ScanState } from './barcode.ts'
import {
  addCartLine, buildCatalogue, cartLineTotal, cartTotals, categoriesOf, filterCatalogue, removeCartLine, setCartQty,
  type GridProduct, type ShopCartLine,
} from './rules.ts'
import './shop.css'

export interface SellProduct extends GridProduct {
  /** Fallback glyph when no photo is supplied. */
  glyph?: GlyphName
  ageRestricted?: boolean
}

export interface SellPageProps extends BosCommon {
  products: readonly SellProduct[]
  /** Initial or controlled basket lines. */
  cart?: readonly ShopCartLine[]
  onCartChange?: (lines: ShopCartLine[]) => void
  onPay?: (lines: ShopCartLine[], totalMinor: number) => void
  /** Threshold under which a tile marks stock as Low. */
  lowAt?: number
  /** Country-neutral tax settings supplied by the host. */
  taxLabel?: string
  taxRatePct?: number
  pricesIncludeTax?: boolean
  /** Discount & delivery in integer minor units. */
  discountMinor?: number
  deliveryMinor?: number
  /** Keeps the till open and usable while warning that sales queue locally. */
  offlineBanner?: boolean
  /** Format hook when host overrides the kit region currency. */
  money?: (minor: number) => string
}

const FALLBACK_GLYPHS: readonly GlyphName[] = ['box', 'cart', 'star', 'coin', 'leaf', 'check']

export function SellPage({
  products, cart, onCartChange, onPay, lowAt = 5, taxLabel = 'Tax', taxRatePct = 0, pricesIncludeTax = true,
  discountMinor = 0, deliveryMinor = 0, offlineBanner = false, money = formatMoney,
  status, why, onRetry, readOnly, className,
}: SellPageProps) {
  const t = useBosT()
  const [innerCart, setInnerCart] = useState<ShopCartLine[]>([...(cart ?? [])])
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [basketOpen, setBasketOpen] = useState(false)
  const [scanMsg, setScanMsg] = useState<{ text: string; miss: boolean } | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const scanRef = useRef<ScanState>(emptyScan())

  const lines = cart ?? innerCart
  const updateCart = (next: ShopCartLine[]) => {
    if (!cart) setInnerCart(next)
    onCartChange?.(next)
  }

  const catalogue = useMemo(() => buildCatalogue(products, { lowAt }), [products, lowAt])
  const cats = useMemo(() => categoriesOf(catalogue.items), [catalogue.items])
  const filtered = useMemo(() => filterCatalogue(catalogue.items, { category, query }), [catalogue.items, category, query])
  const { shown, total: totalShown, step, showMore, hasMore } = useWindow(filtered, 24)
  const totals = useMemo(
    () => cartTotals(lines, { discount: discountMinor, delivery: deliveryMinor, taxRatePct, pricesIncludeTax }),
    [lines, discountMinor, deliveryMinor, taxRatePct, pricesIncludeTax],
  )
  const inCartMap = useMemo(() => new Map(lines.map((l) => [l.id, l.qty])), [lines])

  const addProduct = (p: SellProduct) => {
    if (readOnly) return
    updateCart(addCartLine(lines, { id: p.id, sku: p.sku, name: p.name, unit: p.unit, price: p.price }))
  }

  const handleScanCode = (code: string) => {
    const hit = lookupCode(catalogue.items, code)
    if (hit) {
      addProduct(hit)
      setScanMsg({ text: t('sell.scanHit', { name: hit.name }), miss: false })
    } else {
      setScanMsg({ text: t('sell.scanMiss', { code }), miss: true })
    }
  }

  useListen('keydown', (e) => {
    const typing = isField(e.target)
    if (!typing && e.key === '/') {
      e.preventDefault()
      searchRef.current?.focus()
      return
    }
    if (!typing && e.key === 'Enter' && lines.length > 0 && onPay) {
      onPay([...lines], totals.total)
      return
    }
    const res = feedKey(scanRef.current, e.key, e.timeStamp)
    scanRef.current = res.state
    if (res.code) {
      e.preventDefault()
      handleScanCode(res.code)
    }
  }, !readOnly)

  const hiddenSummary = useMemo(() => {
    if (!catalogue.hidden.length) return null
    const reasons = new Set<string>()
    for (const h of catalogue.hidden) {
      for (const r of h.why) reasons.add(r === 'hidden' ? t('sell.hiddenWhyHidden') : t('sell.hiddenWhySoldOut'))
    }
    return `${t('sell.hiddenCount', { count: formatNumber(catalogue.hidden.length) })} (${[...reasons].join(' · ')})`
  }, [catalogue.hidden, t])

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('sell.label')} height={420}>{() => (
      <div className={['bos bos-sell', className].filter(Boolean).join(' ')}>
        {offlineBanner ? (
          <div className="bos-shop-banner" role="status" data-tone="warn">
            <span className="bos-shop-banner-msg"><CloudOff aria-hidden="true" />{t('sell.offline')}</span>
          </div>
        ) : null}
        <div className="bos-sell-grid">
          <section className="bos-sell-left" aria-label={t('sell.label')}>
            <div className="bos-sell-search">
              <Search aria-hidden="true" />
              <input
                ref={searchRef}
                type="search"
                className="bos-shop-input"
                value={query}
                disabled={readOnly}
                placeholder={t('sell.search')}
                aria-label={t('sell.search')}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && query.trim()) {
                    const hit = lookupCode(catalogue.items, query.trim())
                    if (hit) { addProduct(hit); setQuery(''); setScanMsg({ text: t('sell.scanHit', { name: hit.name }), miss: false }) }
                  }
                }}
              />
            </div>
            {cats.length > 0 ? (
              <div className="bos-shop-pills" role="group" aria-label={t('sell.all')}>
                <button type="button" className="bos-shop-pill" aria-pressed={category === ''} onClick={() => setCategory('')}>{t('sell.all')}</button>
                {cats.map((c) => (
                  <button key={c} type="button" className="bos-shop-pill" aria-pressed={category === c} onClick={() => setCategory(c)}>{c}</button>
                ))}
              </div>
            ) : null}
            <div className="bos-sell-meta">
              <span>{t('sell.keyHint')}</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                {scanMsg ? (
                  <span className="bos-sell-scan-toast" data-miss={scanMsg.miss || undefined} role="status">
                    <ScanBarcode size={14} aria-hidden="true" />{scanMsg.text}
                  </span>
                ) : null}
                {hiddenSummary ? <span>{hiddenSummary}</span> : null}
              </span>
            </div>
            {shown.length === 0 ? (
              <div className="bos-sell-empty">
                <p>{t('sell.noMatches')}</p>
              </div>
            ) : (
              <div className="bos-sell-items">
                {shown.map((p, idx) => {
                  const qty = inCartMap.get(p.id) ?? 0
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className="bos-sell-tile"
                      data-in-cart={qty > 0 || undefined}
                      disabled={readOnly}
                      onClick={() => addProduct(p)}
                    >
                      <div className="bos-sell-media">
                        {p.image ? (
                          <img src={p.image} alt={p.name} loading="lazy" />
                        ) : (
                          <Emblem shape="tile" tone={p.band === 'low' ? 'warn' : 'action'} mark={p.glyph ?? FALLBACK_GLYPHS[idx % FALLBACK_GLYPHS.length]!} size={52} />
                        )}
                        {qty > 0 ? <span className="bos-sell-badge">{formatNumber(qty)}</span> : null}
                        {p.band === 'low' ? <span className="bos-sell-low">{t('sell.low')}</span> : null}
                      </div>
                      <Trunc lines={2} className="bos-sell-name">{p.name}</Trunc>
                      <div className="bos-sell-price-row">
                        <span className="bos-sell-price">{money(p.price)}</span>
                        <span className="bos-sell-unit">/{p.unit}</span>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
            {hasMore ? <MoreRow shown={shown.length} total={totalShown} step={step} onMore={showMore} /> : null}
          </section>

          <aside className="bos-sell-cart" data-open={basketOpen ? 'true' : 'false'} aria-label={t('sell.basket')}>
            <div className="bos-sell-cart-hd">
              <h2>{t('sell.basket')} <span className="bos-muted bos-num" style={{ fontSize: 13, fontWeight: 500 }}>· {t('sell.items', { count: formatNumber(totals.count) })}</span></h2>
              <div style={{ display: 'inline-flex', gap: 4 }}>
                {lines.length > 0 && !readOnly ? (
                  <Button size="sm" variant="ghost" onClick={() => updateCart([])}><Trash2 size={14} aria-hidden="true" />{t('sell.clear')}</Button>
                ) : null}
                {basketOpen ? (
                  <Button size="sm" variant="ghost" onClick={() => setBasketOpen(false)} aria-label={t('sell.closeBasket')}><X size={16} aria-hidden="true" /></Button>
                ) : null}
              </div>
            </div>
            {lines.length === 0 ? (
              <div className="bos-sell-empty">
                <ShoppingBag size={28} aria-hidden="true" />
                <p>{t('sell.emptyBasket')}</p>
              </div>
            ) : (
              <ul className="bos-sell-lines">
                {lines.map((line) => (
                  <li key={line.id} className="bos-sell-line">
                    <div className="bos-sell-line-top">
                      <Trunc className="bos-sell-name">{line.name}</Trunc>
                      <b className="bos-num">{money(cartLineTotal(line))}</b>
                    </div>
                    <div className="bos-muted bos-num" style={{ fontSize: 12 }}>{money(line.price)} / {line.unit}</div>
                    {!readOnly ? (
                      <div className="bos-sell-line-ctrl">
                        <button
                          type="button"
                          className="bos-sell-step"
                          aria-label={line.qty <= 1 ? t('sell.remove', { name: line.name }) : `${line.name} -1`}
                          onClick={() => updateCart(line.qty <= 1 ? removeCartLine(lines, line.id) : setCartQty(lines, line.id, line.qty - 1))}
                        >
                          <Minus size={14} aria-hidden="true" />
                        </button>
                        <span className="bos-num" style={{ minInlineSize: 24, textAlign: 'center', fontWeight: 600 }}>{formatNumber(line.qty)}</span>
                        <button
                          type="button"
                          className="bos-sell-step"
                          aria-label={`${line.name} +1`}
                          onClick={() => updateCart(setCartQty(lines, line.id, line.qty + 1))}
                        >
                          <Plus size={14} aria-hidden="true" />
                        </button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            <div className="bos-sell-totals">
              <div className="bos-shop-kv"><span>{t('sell.subtotal')}</span><span>{money(totals.subtotal)}</span></div>
              {totals.discount > 0 ? <div className="bos-shop-kv"><span>{t('sell.discount')}</span><span>−{money(totals.discount)}</span></div> : null}
              {totals.delivery > 0 ? <div className="bos-shop-kv"><span>{t('sell.delivery')}</span><span>{money(totals.delivery)}</span></div> : null}
              {taxRatePct > 0 ? (
                <div className="bos-shop-kv">
                  <span>{t(pricesIncludeTax ? 'sell.taxIncl' : 'sell.taxExcl', { tax: taxLabel, rate: String(taxRatePct) })}</span>
                  <span>{money(totals.tax)}</span>
                </div>
              ) : null}
              <div className="bos-sell-due">
                <span className="bos-muted">{t('sell.total')}</span>
                <b>{money(totals.total)}</b>
              </div>
            </div>
            {!readOnly ? (
              <Button size="lg" disabled={lines.length === 0} onClick={() => onPay?.([...lines], totals.total)}>
                {t('sell.pay')} · {money(totals.total)}
              </Button>
            ) : null}
          </aside>
        </div>

        <div className="bos-sell-paybar">
          <div style={{ display: 'grid', gap: 2 }}>
            <span className="bos-muted" style={{ fontSize: 11 }}>{t('sell.items', { count: formatNumber(totals.count) })}</span>
            <b>{money(totals.total)}</b>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <Button size="sm" variant="outline" onClick={() => setBasketOpen((v) => !v)}>{t('sell.openBasket')}</Button>
            {!readOnly ? <Button size="sm" disabled={lines.length === 0} onClick={() => onPay?.([...lines], totals.total)}>{t('sell.pay')}</Button> : null}
          </div>
        </div>
      </div>
    )}</BosFrame>
  )
}
