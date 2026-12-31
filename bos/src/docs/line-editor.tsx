// uihub: siso:bos-line-editor
// The lines of an invoice, quote or purchase order: product, quantity, unit price, discount per unit and the line
// total, with add and remove. Country-neutral: unit words, currency and new-line names come from the host. Long
// documents draw a page at a time; at 600 px and under each line stacks (container query, so it works in a drawer).
import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button, Money, MoneyInput, QuantityStepper, StateNotice, formatNumber } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { formatDocMoney } from './money-math.ts'
import './docs.css'

export interface DocLine {
  id: string
  sku: string
  name: string
  /** Quantity in `unit`. */
  qty: number
  /** Unit word supplied by the host (e.g. "each", "hr", "kg", "box"). */
  unit: string
  /** Unit price in whole minor units of the host currency (agreed buyer price). */
  price: number
  /** Discount per unit in whole minor units of the host currency. */
  discount: number
  /** Optional internal list price to flag storefront/promo variance without altering the agreed price. */
  listPrice?: number
  /** Optional unique serial identifier: locks qty to 1 and disallows discounts/price overrides. */
  serial?: string
}

export interface LineEditorProps extends BosCommon {
  lines: DocLine[]
  /** Every edit hands back the whole list. */
  onChange?: (lines: DocLine[]) => void
  /** Add a line your way (open a product search); by default a blank line is appended. */
  onAdd?: () => void
  /** Host-supplied unit word for newly added blank lines (no country default assumed). */
  defaultUnit?: string
  /** Host-supplied ISO 4217 currency code for displayed amounts. Falls back to the kit region currency. */
  currency?: string
  /** Host-supplied name for a newly added blank line. */
  newLineName?: string
  /** Optional SKU -> expected unit price snapshot (including null) to flag mid-sale repricing drift. */
  expectedPrices?: Record<string, number | null>
  /** The footer's goods total. false when a DocTotals below says it (say it once); a read-only editor
   *  then has no footer. Default true. */
  sum?: boolean
}

/** A line's total: qty × (price − discount), never below zero. */
export const lineTotal = (line: DocLine) => line.qty * Math.max(0, line.price - line.discount)

/** Sums sold minus already-returned quantities across split lines of the same SKU, rejecting over-returns. */
export function checkReturnQty(
  soldLines: readonly Pick<DocLine, 'sku' | 'qty'>[],
  alreadyReturned: readonly Pick<DocLine, 'sku' | 'qty'>[],
  requested: readonly Pick<DocLine, 'sku' | 'qty'>[],
): { ok: boolean; errors: { sku: string; remaining: number; requested: number }[] } {
  const remaining = new Map<string, number>()
  for (const line of soldLines) {
    const key = line.sku.trim().toLowerCase()
    remaining.set(key, (remaining.get(key) ?? 0) + Math.max(0, line.qty))
  }
  for (const line of alreadyReturned) {
    const key = line.sku.trim().toLowerCase()
    remaining.set(key, (remaining.get(key) ?? 0) - Math.max(0, line.qty))
  }
  const reqBySku = new Map<string, { raw: string; qty: number }>()
  for (const line of requested) {
    const key = line.sku.trim().toLowerCase()
    const prev = reqBySku.get(key)
    reqBySku.set(key, { raw: prev?.raw ?? line.sku, qty: (prev?.qty ?? 0) + line.qty })
  }
  const errors: { sku: string; remaining: number; requested: number }[] = []
  for (const [key, { raw, qty }] of reqBySku) {
    const left = Math.max(0, remaining.get(key) ?? 0)
    if (qty > left) errors.push({ sku: raw, remaining: left, requested: qty })
  }
  return { ok: errors.length === 0, errors }
}

/** Detects mid-sale repricing mismatches against a snapshot and inconsistent prices across duplicate SKU lines. */
export function checkPriceSnapshot(
  lines: readonly Pick<DocLine, 'id' | 'sku' | 'price'>[],
  snapshot?: Record<string, number | null>,
): { ok: boolean; mismatchedIds: string[]; duplicateSkuConflicts: string[] } {
  const mismatchedIds: string[] = []
  const seenBySku = new Map<string, number>()
  const duplicateSkuConflicts = new Set<string>()
  for (const line of lines) {
    const key = line.sku.trim()
    if (key) {
      if (snapshot && Object.prototype.hasOwnProperty.call(snapshot, key) && snapshot[key] !== line.price) {
        mismatchedIds.push(line.id)
      }
      const prev = seenBySku.get(key)
      if (prev === undefined) seenBySku.set(key, line.price)
      else if (prev !== line.price) duplicateSkuConflicts.add(key)
    }
  }
  return { ok: mismatchedIds.length === 0 && duplicateSkuConflicts.size === 0, mismatchedIds, duplicateSkuConflicts: [...duplicateSkuConflicts] }
}

/** Validates serialised unique items: qty must be 1, discount must be 0, serials unique case-insensitively. */
export function validateSerialLines(lines: readonly Pick<DocLine, 'id' | 'serial' | 'qty' | 'discount'>[]): { ok: boolean; errors: string[] } {
  const seen = new Set<string>()
  const errors: string[] = []
  for (const line of lines) {
    if (!line.serial) continue
    const norm = line.serial.trim().toLowerCase()
    if (line.qty !== 1) errors.push(`${line.id}: qty must be 1 for serial ${line.serial}`)
    if (line.discount !== 0) errors.push(`${line.id}: discount not allowed for serial ${line.serial}`)
    if (seen.has(norm)) errors.push(`${line.id}: duplicate serial ${line.serial}`)
    seen.add(norm)
  }
  return { ok: errors.length === 0, errors }
}

/** Copies lines for a manual re-issue preserving original agreed prices and stripping nothing else. */
export function reissueLines(lines: readonly DocLine[]): DocLine[] {
  return lines.map((line) => ({ ...line }))
}

/** Pure scan-first reducer: duplicate SKU/id increments qty while keeping original name and price; never mutates input. */
export function addScannedLine(lines: readonly DocLine[], item: DocLine): DocLine[] {
  const idx = lines.findIndex((line) => (item.sku && line.sku === item.sku) || line.id === item.id)
  if (idx < 0) return [...lines, { ...item }]
  const existing = lines[idx]!
  const next = [...lines]
  next[idx] = { ...existing, qty: existing.qty + Math.max(1, item.qty) }
  return next
}

/** Pure qty setter that ignores values below `floor` (default 1) and non-finite numbers so lines are never silently deleted. */
export function setLineQty(lines: readonly DocLine[], id: string, qty: number, floor = 1): DocLine[] {
  if (!Number.isFinite(qty) || qty < floor) return [...lines]
  return lines.map((line) => (line.id === id ? { ...line, qty } : line))
}

function LineMoney({ value, currency, tone = 'plain' }: { value: number; currency?: string; tone?: 'auto' | 'plain' | 'muted' }) {
  if (currency) {
    const polarity = value === 0 ? 'zero' : value < 0 ? 'neg' : 'pos'
    return <span className="kit-money" data-tone={tone} data-polarity={polarity}>{formatDocMoney(value, currency)}</span>
  }
  return <Money value={value} tone={tone} />
}

export function LineEditor({
  lines,
  onChange,
  onAdd,
  defaultUnit = '',
  currency,
  newLineName,
  expectedPrices,
  sum = true,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: LineEditorProps) {
  const t = useBosT()
  const win = useWindow(lines, 50)
  // Tracks fields explicitly cleared by typing/backspace so empty stays visually required instead of silently becoming 0.
  const [cleared, setCleared] = useState<Record<string, true>>({})
  const effective = (status == null || status === 'ready') && !lines.length && readOnly ? 'empty' : status
  const set = (id: string, patch: Partial<DocLine>) => onChange?.(lines.map((line) => (line.id === id ? { ...line, ...patch } : line)))
  const markCleared = (key: string, empty: boolean) => {
    setCleared((prev) => {
      if (empty && !prev[key]) return { ...prev, [key]: true }
      if (!empty && prev[key]) {
        const next = { ...prev }
        delete next[key]
        return next
      }
      return prev
    })
  }
  const add = () => (onAdd ? onAdd() : onChange?.([...lines, { id: `new-${lines.length + 1}`, sku: '', name: newLineName ?? t('lines.newName'), qty: 1, unit: lines[0]?.unit ?? defaultUnit, price: 0, discount: 0 }]))
  const snapshotCheck = expectedPrices ? checkPriceSnapshot(lines, expectedPrices) : null
  const serialSeen = new Map<string, number>()
  for (const l of lines) if (l.serial) { const k = l.serial.trim().toLowerCase(); serialSeen.set(k, (serialSeen.get(k) ?? 0) + 1) }

  return (
    <BosFrame status={effective} why={effective === 'empty' ? why ?? t('lines.noneWhy') : why} onRetry={onRetry} label={t('lines.label')} height={56 * Math.min(Math.max(lines.length, 3), 6) + 48}>
      {() => {
        const subtotal = lines.reduce((acc, line) => acc + lineTotal(line), 0)
        return (
          <div className={['bos bos-lines', className].filter(Boolean).join(' ')} data-readonly={readOnly || undefined}>
            {!lines.length ? (
              <StateNotice kind="empty" title={t('lines.none')} why={t('lines.noneWhy')} action={readOnly ? undefined : <Button size="sm" variant="outline" onClick={add}><Plus aria-hidden="true" />{t('lines.add')}</Button>} />
            ) : (
              <>
                <div className="bos-lines-head" aria-hidden="true">
                  <span>{t('lines.product')}</span><span data-num="">{t('lines.qty')}</span><span data-num="">{t('lines.price')}</span>
                  <span data-num="">{t('lines.discount')}</span><span data-num="">{t('lines.total')}</span><span />
                </div>
                <ul className="bos-list" aria-label={t('lines.caption')}>
                  {win.shown.map((line) => {
                    const name = line.name || line.sku
                    const bad = line.discount > line.price
                    const priceKey = `${line.id}:price`
                    const discKey = `${line.id}:discount`
                    const priceCleared = Boolean(cleared[priceKey])
                    const discCleared = Boolean(cleared[discKey])
                    const serialLocked = Boolean(line.serial)
                    const dupSerial = line.serial ? (serialSeen.get(line.serial.trim().toLowerCase()) ?? 0) > 1 : false
                    const priceDrift = line.listPrice != null && line.listPrice !== line.price
                    const snapshotMismatch = snapshotCheck?.mismatchedIds.includes(line.id) ?? false
                    const expectedPrice = line.sku && expectedPrices && Object.prototype.hasOwnProperty.call(expectedPrices, line.sku.trim()) ? expectedPrices[line.sku.trim()] : undefined
                    const formattedList = priceDrift ? (currency ? formatDocMoney(line.listPrice!, currency) : formatNumber(line.listPrice!)) : ''
                    const formattedExpected = snapshotMismatch && expectedPrice != null ? (currency ? formatDocMoney(expectedPrice, currency) : formatNumber(expectedPrice)) : '—'
                    const lineReadOnly = readOnly || serialLocked
                    return (
                      <li key={line.id} className="bos-line" data-serial={serialLocked || undefined} data-variance={priceDrift || undefined}>
                        <div className="bos-line-name">
                          <Trunc lines={2}>{line.name}</Trunc>
                          <span className="bos-sub bos-num" dir="ltr">{line.sku}{line.serial ? ` · ${line.serial}` : ''}</span>
                          {priceDrift ? <span className="bos-chip" data-tone="warn">{t('lines.priceDiff', { list: formattedList })}</span> : null}
                          {dupSerial ? <span className="bos-chip" data-tone="crit">{t('lines.dupSerial', { serial: line.serial! })}</span> : null}
                          {snapshotMismatch ? <span className="bos-chip" data-tone="crit">{t('lines.priceMismatch', { expected: formattedExpected })}</span> : null}
                        </div>
                        {readOnly ? (
                          <>
                            <span className="bos-line-cell bos-num" data-num="" data-label={t('lines.qty')}>{formatNumber(line.qty)}{line.unit ? ` ${line.unit}` : ''}</span>
                            <span className="bos-line-cell" data-num="" data-label={t('lines.price')}><LineMoney value={line.price} currency={currency} tone={line.price < 0 ? 'auto' : 'plain'} /></span>
                            <span className="bos-line-cell" data-num="" data-label={t('lines.discount')}><LineMoney value={line.discount} currency={currency} tone="muted" /></span>
                          </>
                        ) : (
                          <>
                            <div className="bos-line-cell" data-label={t('lines.qty')}>
                              {serialLocked ? (
                                <span className="bos-sub bos-num" title={t('lines.serialLocked')}>{formatNumber(1)}{line.unit ? ` ${line.unit}` : ''}</span>
                              ) : (
                                <QuantityStepper hideLabel label={t('lines.qtyOf', { name })} value={line.qty} onValueChange={(qty) => set(line.id, { qty })} suffix={line.unit ? ` ${line.unit}` : ''} />
                              )}
                            </div>
                            <div className="bos-line-cell" data-label={t('lines.price')}>
                              <MoneyInput
                                hideLabel
                                label={t('lines.priceOf', { name })}
                                value={priceCleared ? null : line.price}
                                disabled={lineReadOnly}
                                onValueChange={(price) => {
                                  if (price == null) { markCleared(priceKey, true); return }
                                  markCleared(priceKey, false)
                                  set(line.id, { price })
                                }}
                                quickAdd={[]}
                                error={priceCleared ? t('lines.required') : snapshotMismatch ? t('lines.priceMismatch', { expected: formattedExpected }) : undefined}
                              />
                            </div>
                            <div className="bos-line-cell" data-label={t('lines.discount')}>
                              <MoneyInput
                                hideLabel
                                label={t('lines.discountOf', { name })}
                                value={discCleared ? null : line.discount}
                                disabled={lineReadOnly}
                                onValueChange={(discount) => {
                                  if (discount == null) { markCleared(discKey, true); return }
                                  markCleared(discKey, false)
                                  set(line.id, { discount })
                                }}
                                quickAdd={[]}
                                error={discCleared ? t('lines.required') : bad ? t('lines.belowZero') : undefined}
                              />
                            </div>
                          </>
                        )}
                        <span className="bos-line-cell bos-line-total" data-num="" data-label={t('lines.total')}><LineMoney value={lineTotal(line)} currency={currency} /></span>
                        {readOnly ? <span /> : (
                          <button type="button" className="bos-line-remove" aria-label={t('lines.remove', { name })} title={t('lines.remove', { name })} onClick={() => onChange?.(lines.filter((other) => other.id !== line.id))}>
                            <Trash2 size={16} aria-hidden="true" />
                          </button>
                        )}
                      </li>
                    )
                  })}
                </ul>
                {win.hasMore ? <MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} /> : null}
                {readOnly && !sum ? null : (
                  <div className="bos-lines-foot">
                    {readOnly ? <span className="bos-sub">{t('lines.count', { count: lines.length })}</span> : <Button size="sm" variant="outline" onClick={add}><Plus aria-hidden="true" />{t('lines.add')}</Button>}
                    {sum ? <span className="bos-lines-sum"><span className="bos-muted">{t('lines.subtotal')}</span> <LineMoney value={subtotal} currency={currency} /></span> : null}
                  </div>
                )}
              </>
            )}
          </div>
        )
      }}
    </BosFrame>
  )
}
