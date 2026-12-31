// @vitest-environment jsdom
// Tests for the papers lane: docs (exact integer money & tax, inclusive/exclusive docTotals, country-neutral defaults,
// line-editor, doc-timeline, version-diff), stock (ledger conservation, low-stock states, FEFO, warehouse picker,
// brand-mark allowlist), and analytics (period compare, unambiguous short money, BigInt P&L/recon, attribution).
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { shrink } from './shrink.ts'
import {
  assertSafeMoney,
  balanceOwed,
  currencyDigitsFor,
  decimalToRational,
  divHalfUp,
  formatDocMoney,
  parseAmountInput,
  percentage,
  proportionalReversal,
  splitChain,
  splitLargestRemainder,
  taxFromExclusive,
  taxFromInclusive,
} from '../src/docs/money-math.ts'
import { DocTotals, docLineTotals, docTotals } from '../src/docs/doc-totals.tsx'
import {
  LineEditor,
  addScannedLine,
  checkPriceSnapshot,
  checkReturnQty,
  reissueLines,
  setLineQty,
  validateSerialLines,
  type DocLine,
} from '../src/docs/line-editor.tsx'
import { DocTimeline, normalizeImportedHistory } from '../src/docs/doc-timeline.tsx'
import {
  VersionDiff,
  dayBucketInZone,
  diffValuesEqual,
  foldNoteSearch,
  groupByDayInZone,
} from '../src/docs/version-diff.tsx'
import {
  applyReceiptToShortfall,
  branchOnHand,
  canMergeSku,
  findDuplicateBarcodes,
  reconcileStockCount,
  recordTransfer,
  stockValuation,
  totalStock,
  transferEffect,
} from '../src/stock/stock-ledger.ts'
import { LowStockBadge, rankLowStock, stockLevel } from '../src/stock/low-stock-badge.tsx'
import { ageingBucketFromLots, lotAgeDays, mergeLotsPreserveCost, sortLotsFefo } from '../src/stock/lot-chip.tsx'
import { WarehousePicker, activeHeldQty } from '../src/stock/warehouse-picker.tsx'
import { publicCatalogueItem } from '../src/stock/brand-mark.tsx'
import { isServiceAccount, pickClickAttribution, previousPeriod, shortValue } from '../src/analytics/format.ts'
import {
  payoutBalance,
  reconcileEntries,
  reconcileTotals,
  runningBalanceStrings,
  sumBigIntLedger,
} from '../src/analytics/pnl-statement.tsx'

function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 0x100000000
  }
}

function render(node: ReturnType<typeof h>) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  act(() => root.render(node))
  return {
    host,
    cleanup: () => {
      act(() => root.unmount())
      host.remove()
    },
  }
}

beforeEach(() => setLocale('en'))
afterEach(() => setLocale('vi'))

describe('docs: exact integer money & tax math', () => {
  it('n=0: percentage uses exact integer half-up math and matches BigInt oracle across 20,000 random inputs', () => {
    expect(percentage(1500, 4.1)).toBe(62)
    const rand = seeded(42)
    for (let i = 0; i < 20_000; i++) {
      const amount = Math.floor(rand() * 100_000_000)
      const pctTenths = Math.floor(rand() * 1001)
      const pct = pctTenths / 10
      const got = percentage(amount, pct)
      const { num, den } = decimalToRational(pct)
      const oracle = Number(divHalfUp(BigInt(amount) * num, 100n * den))
      expect(got).toBe(oracle)
      expect(Number.isSafeInteger(got)).toBe(true)
    }
  })

  it('n=6 & n=20: rejects floats, NaN, Infinity, unsafe integers and negative inputs', () => {
    for (const bad of [1.5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1, '100' as unknown as number]) {
      expect(() => assertSafeMoney(bad)).toThrow(RangeError)
      expect(() => docTotals({ subtotal: bad })).toThrow(RangeError)
    }
    expect(() => percentage(-1, 0)).toThrow(RangeError)
    expect(() => percentage(-100, 10)).toThrow(RangeError)
    expect(() => splitLargestRemainder(-10, [1, 1])).toThrow(RangeError)
    expect(() => splitChain(-10, [10])).toThrow(RangeError)
  })

  it('n=442: inclusive and exclusive tax always satisfy net + tax === total as exact integers', () => {
    const rand = seeded(777)
    const rates = [0, 0.05, 0.07, 0.075, 0.08, 0.0825, 0.1, 0.2]
    for (let i = 0; i < 2_000; i++) {
      const amount = Math.floor(rand() * 10_000_000)
      const rate = rates[i % rates.length]!
      const inc = taxFromInclusive(amount, rate)
      expect(Number.isSafeInteger(inc.net)).toBe(true)
      expect(Number.isSafeInteger(inc.tax)).toBe(true)
      expect(inc.total).toBe(amount)
      expect(inc.net + inc.tax).toBe(inc.total)

      const exc = taxFromExclusive(amount, rate)
      expect(exc.net + exc.tax).toBe(exc.total)

      const docInc = docTotals({ subtotal: amount, taxRate: rate, taxMode: 'inclusive' })
      expect(docInc.net + docInc.tax).toBe(docInc.total)
    }

    // Per-line and per-document conservation with document discount
    const res = docLineTotals(
      [
        { id: 'a', amount: 1999 },
        { id: 'b', amount: 3333 },
        { id: 'c', amount: 4999 },
      ],
      { taxRate: 0.0825, taxMode: 'inclusive', discount: 1000, shipping: 500 },
    )
    for (const line of res.lines) {
      expect(line.net + line.tax).toBe(line.total)
    }
    expect(res.lines.reduce((s, l) => s + l.net, 0)).toBe(res.net)
    expect(res.lines.reduce((s, l) => s + l.tax, 0)).toBe(res.tax)
    expect(res.lines.reduce((s, l) => s + l.total, 0) + 500).toBe(res.total)
    expect(res.net + res.tax + 500).toBe(res.total)
  })

  it('n=17: balanceOwed always derives from amended billed worth after deleting payments', () => {
    expect(balanceOwed({ billed: 200, paid: 50 })).toBe(150)
    expect(balanceOwed({ billed: 200, paid: 0 })).toBe(200)
    expect(balanceOwed({ billed: 200, paid: 250 })).toBe(-50)
    expect(balanceOwed({ billed: 200, paid: 0 })).toBe(200)
  })

  it('n=256: splitLargestRemainder conserves sum strictly and earlier index wins ties across 2,000 random inputs', () => {
    expect(splitLargestRemainder(100, [1, 1, 1])).toEqual([34, 33, 33])
    expect(() => splitLargestRemainder(10, [0, 0])).toThrow(RangeError)
    expect(splitLargestRemainder(0, [0, 0])).toEqual([0, 0])
    const rand = seeded(256)
    const splitFails = (total: number, ws: readonly number[]) => {
      if (ws.length === 0) return false
      const shares = splitLargestRemainder(total, [...ws])
      if (shares.reduce((a, b) => a + b, 0) !== total) return true
      const wSum = ws.reduce((a, b) => a + b, 0)
      return ws.some((w, j) => Math.abs(shares[j]! - (total * w) / wSum) >= 1)
    }
    for (let i = 0; i < 2_000; i++) {
      const total = Math.floor(rand() * 1_000_000)
      const count = 1 + Math.floor(rand() * 10)
      const weights = Array.from({ length: count }, () => 1 + Math.floor(rand() * 1000))
      if (splitFails(total, weights)) {
        const minimal = shrink(weights, (sub) => splitFails(total, sub))
        throw new Error(`splitLargestRemainder failed for total=${total}; shrunk weights ${minimal.from} -> ${minimal.ops.length}: ${JSON.stringify(minimal.ops)}`)
      }
    }
  })

  it('n=52: splitChain conserves parts + remainder === gross across 30,000 chains', () => {
    const rand = seeded(52)
    const chainFails = (gross: number, pcts: readonly number[]) => {
      const { parts, remainder } = splitChain(gross, [...pcts])
      return remainder < 0 || !parts.every((p) => p >= 0) || parts.reduce((a, b) => a + b, 0) + remainder !== gross
    }
    for (let i = 0; i < 30_000; i++) {
      const gross = Math.floor(rand() * 5_000_000)
      const steps = 1 + Math.floor(rand() * 12)
      const percents = Array.from({ length: steps }, () => Math.floor(rand() * 1001) / 10)
      if (chainFails(gross, percents)) {
        const minimal = shrink(percents, (sub) => chainFails(gross, sub))
        throw new Error(`splitChain failed for gross=${gross}; shrunk percents ${minimal.from} -> ${minimal.ops.length}: ${JSON.stringify(minimal.ops)}`)
      }
    }
  })

  it('n=285 & n=291: refuses discount > subtotal and deducts trade-in after tax/total as payment', () => {
    expect(docTotals({ subtotal: 1000, discount: 1000 }).total).toBe(0)
    expect(() => docTotals({ subtotal: 1000, discount: 1001 })).toThrow(RangeError)
    expect(() => docTotals({ subtotal: 1000, discount: -1 })).toThrow(RangeError)

    const withTradeIn = docTotals({ subtotal: 1000, discount: 100, taxRate: 0.1, tradeIn: 300, paid: 200 })
    // Tax is on 900 (after discount), NOT reduced by trade-in
    expect(withTradeIn.net).toBe(900)
    expect(withTradeIn.tax).toBe(90)
    expect(withTradeIn.total).toBe(990)
    expect(withTradeIn.due).toBe(490)
    expect(() => docTotals({ subtotal: 1000, discount: 100, taxRate: 0.1, tradeIn: 991 })).toThrow(RangeError)
  })

  it('n=385: proportionalReversal sums strictly to zero on full return across mixed tiers', () => {
    const line = { id: 'l1', qty: 3, net: 1000, discount: 100, tax: 77, commission: 55 }
    const r1 = proportionalReversal(line, undefined, 1)
    const r2 = proportionalReversal(line, r1, 1)
    const r3 = proportionalReversal(line, { qty: r1.qty + r2.qty, net: r1.net + r2.net, discount: r1.discount + r2.discount, tax: r1.tax + r2.tax, commission: r1.commission + r2.commission }, 1)
    expect(r1.net + r2.net + r3.net).toBe(line.net)
    expect(r1.discount + r2.discount + r3.discount).toBe(line.discount)
    expect(r1.tax + r2.tax + r3.tax).toBe(line.tax)
    expect(r1.commission + r2.commission + r3.commission).toBe(line.commission)
  })

  it('country-neutral currency formatting and parseAmountInput empty -> null', () => {
    expect(currencyDigitsFor('JPY')).toBe(0)
    expect(currencyDigitsFor('GBP')).toBe(2)
    expect(formatDocMoney(12345, 'USD')).toContain('123.45')
    expect(formatDocMoney(12345, 'JPY')).toContain('12,345')
    expect(parseAmountInput('')).toBeNull()
    expect(parseAmountInput('   ')).toBeNull()
    expect(parseAmountInput('0')).toBe(0)
    expect(Number.isNaN(parseAmountInput('abc')!)).toBe(true)
  })
})

describe('docs: components', () => {
  it('n=219 & country-neutral: DocTotals renders No data for undefined subtotal, real 0 for zero, inclusive mode and host taxLabel/currency', () => {
    const missing = render(h(DocTotals, { subtotal: undefined, periodLabel: 'October' }))
    expect(missing.host.textContent).toContain('No records for October')
    expect(missing.host.textContent).not.toContain('$0')
    missing.cleanup()

    const zero = render(h(DocTotals, { subtotal: 0, taxRate: 0, currency: 'USD', taxLabel: 'Sales tax' }))
    expect(zero.host.textContent).toContain('Sales tax 0%')
    expect(zero.host.textContent).toContain('$0.00')
    zero.cleanup()

    const inc = render(h(DocTotals, { subtotal: 10750, taxRate: 0.075, taxMode: 'inclusive', taxLabel: 'GST', currency: 'USD' }))
    expect(inc.host.textContent).toContain('Includes GST 7.5%')
    expect(inc.host.textContent).toContain('$100.00')
    expect(inc.host.textContent).toContain('$7.50')
    expect(inc.host.textContent).toContain('$107.50')
    inc.cleanup()
  })

  it('n=251, n=352, n=290, n=329, n=462: line-editor helpers enforce return caps, price snapshots, serials, re-issue copy and cart merges', () => {
    expect(
      checkReturnQty(
        [{ sku: 'A', qty: 2 }, { sku: 'a', qty: 3 }],
        [{ sku: 'A', qty: 1 }],
        [{ sku: 'A', qty: 5 }],
      ).ok,
    ).toBe(false)
    expect(
      checkReturnQty(
        [{ sku: 'A', qty: 2 }, { sku: 'A', qty: 3 }],
        [{ sku: 'A', qty: 1 }],
        [{ sku: 'A', qty: 4 }],
      ).ok,
    ).toBe(true)

    expect(checkPriceSnapshot([{ id: '1', sku: 'X', price: 100 }, { id: '2', sku: 'X', price: 120 }], { X: 100 })).toEqual({
      ok: false,
      mismatchedIds: ['2'],
      duplicateSkuConflicts: ['X'],
    })

    expect(validateSerialLines([{ id: '1', serial: 'SN-1', qty: 2, discount: 0 }]).ok).toBe(false)
    expect(validateSerialLines([{ id: '1', serial: 'SN-1', qty: 1, discount: 0 }, { id: '2', serial: 'sn-1', qty: 1, discount: 0 }]).ok).toBe(false)
    expect(validateSerialLines([{ id: '1', serial: 'SN-1', qty: 1, discount: 5 }]).ok).toBe(false)

    const orig: DocLine[] = [{ id: '1', sku: 'SKU-1', name: 'Widget', qty: 2, unit: 'each', price: 500, discount: 50 }]
    const copied = reissueLines(orig)
    expect(copied[0]!.price).toBe(500)
    expect(copied).not.toBe(orig)

    const merged = addScannedLine(orig, { id: '2', sku: 'SKU-1', name: 'New Name', qty: 1, unit: 'each', price: 999, discount: 0 })
    expect(orig[0]!.qty).toBe(2) // input never mutated
    expect(merged).toHaveLength(1)
    expect(merged[0]!.qty).toBe(3)
    expect(merged[0]!.price).toBe(500)
    expect(setLineQty(merged, '1', 0)[0]!.qty).toBe(3)

    // UI shows list price variance badge without altering agreed buyer price
    const rendered = render(h(LineEditor, { lines: [{ ...orig[0]!, listPrice: 650 }], readOnly: true, currency: 'USD' }))
    expect(rendered.host.textContent).toContain('Differs from list')
    expect(rendered.host.textContent).toContain('$5.00')
    rendered.cleanup()
  })

  it('n=469 & n=45: DocTimeline isolates dropped steps, keeps aria-current=step, and preserves null actors', () => {
    const view = render(
      h(DocTimeline, {
        steps: [
          { key: 'a', label: 'Draft', state: 'done', by: null, at: '2026-11-01T10:00:00Z' },
          { key: 'b', label: 'Review', state: 'current' },
          { key: 'c', label: 'Cancelled', state: 'failed', note: 'Changed mind' },
        ],
      }),
    )
    const main = view.host.querySelector('ol.bos-tl')!
    const dropped = view.host.querySelector('ul.bos-tl-dropped')!
    expect(main.textContent).not.toContain('Cancelled')
    expect(dropped.textContent).toContain('Cancelled')
    expect(main.querySelector('[aria-current="step"]')?.textContent).toContain('Review')
    expect(main.textContent).toContain('Unknown (imported)')
    view.cleanup()

    const capped = normalizeImportedHistory(
      Array.from({ length: 510 }, (_, i) => ({
        key: `k${i}`,
        label: `S${i}`,
        state: 'done' as const,
        at: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
        by: i === 509 ? null : 'User',
      })),
    )
    expect(capped).toHaveLength(500)
    expect(capped[0]!.by).toBeNull()
  })

  it('n=452: VersionDiff treats null/undefined as equal, buckets days in named timezone/DST, and folds accents', () => {
    expect(diffValuesEqual(null, undefined)).toBe(true)
    expect(diffValuesEqual('', null)).toBe(false)
    expect(dayBucketInZone('2026-11-01T02:30:00Z', 'America/New_York')).toBe('2026-10-31')
    expect(dayBucketInZone('2026-11-01T02:30:00Z', 'Asia/Tokyo')).toBe('2026-11-01')
    const grouped = groupByDayInZone([{ at: '2026-11-01T02:30:00Z' }], 'America/New_York')
    expect(Object.keys(grouped)).toEqual(['2026-10-31'])
    expect(foldNoteSearch('dieu chinh', 'Điều chỉnh giá')).toBe(true)

    const diffView = render(h(VersionDiff, { changes: [{ field: 'x', label: 'Empty', before: null, after: undefined }] }))
    expect(diffView.host.querySelectorAll('tbody tr')).toHaveLength(0)
    diffView.cleanup()
  })
})

describe('stock: ledger, low-stock, lots, warehouse, brand-mark', () => {
  it('n=447 & n=320: paired transfers conserve totals and reject invalid moves; draft moves nothing', () => {
    const start = [{ id: 'init', sku: 'S1', branch: 'A', delta: 10 }]
    const moved = recordTransfer(start, { id: 't1', sku: 'S1', fromBranch: 'A', toBranch: 'B', qty: 4 })
    expect(branchOnHand(moved, 'A', 'S1')).toBe(6)
    expect(branchOnHand(moved, 'B', 'S1')).toBe(4)
    expect(totalStock(moved, 'S1')).toBe(10)
    expect(() => recordTransfer(moved, { id: 't1', sku: 'S1', fromBranch: 'A', toBranch: 'B', qty: 1 })).toThrow(RangeError)
    expect(() => recordTransfer(moved, { id: 't2', sku: 'S1', fromBranch: 'A', toBranch: 'A', qty: 1 })).toThrow(RangeError)
    expect(() => recordTransfer(moved, { id: 't3', sku: 'S1', fromBranch: 'A', toBranch: 'B', qty: 7 })).toThrow(RangeError)
    expect(() => recordTransfer(moved, { id: 't4', sku: 'S1', fromBranch: 'A', toBranch: 'B', qty: 0 })).toThrow(RangeError)

    expect(transferEffect('draft', 5)).toEqual({ origin: 0, inTransit: 0, destination: 0 })
    const transit = transferEffect('in-transit', 5)
    expect(transit.origin + transit.inTransit + transit.destination).toBe(0)
    const recv = transferEffect('received', 5)
    expect(recv.origin + recv.inTransit + recv.destination).toBe(0)
  })

  it('n=282, n=284, n=424: count drift, negative valuation clamp, shortfall fill, duplicate barcodes', () => {
    expect(reconcileStockCount({ snapshotAtStart: 10, liveSystemQty: 8, countedQty: 7 })).toEqual({
      variance: -1,
      hasDrift: true,
      driftDelta: -2,
      finalQty: 7,
    })
    expect(stockValuation(-3, 500)).toBe(0)
    expect(canMergeSku(-3)).toBe(false)
    expect(canMergeSku(0)).toBe(true)
    expect(applyReceiptToShortfall(-3, 5)).toEqual({ coveredShortfall: 3, addedFree: 2, finalOnHand: 2 })

    const dup = findDuplicateBarcodes([
      { variantId: 'v1', gtin: '123456' },
      { variantId: 'v2', gtin: '123456' },
      { variantId: 'v3', gtin: '789012' },
    ])
    expect(dup.clashes).toEqual([{ gtin: '123456', variantIds: ['v1', 'v2'] }])
    expect(dup.publicGtins).toEqual({ v3: '789012' })
  })

  it('n=369, n=313, n=340, n=481: low-stock states distinguish stale/unknown/never/price-list and rank urgency', () => {
    expect(stockLevel(0, 5, { feedStale: true })).toBe('stale')
    expect(stockLevel(null, 5)).toBe('unknown')
    expect(stockLevel(0, 5, { neverStocked: true })).toBe('never')
    expect(stockLevel(0, 5, { supplierSource: 'price-list' })).toBe('order')
    expect(stockLevel(2, 5, { supplierSource: 'price-list' })).toBe('low')

    const badge = render(h(LowStockBadge, { onHand: 0, reorderAt: 5, unit: 'pcs', feedStale: true, lastUpdated: '06:00' }))
    expect(badge.host.textContent).toContain('Not updated')
    expect(badge.host.textContent).not.toContain('Out of stock')
    badge.cleanup()

    const ranked = rankLowStock([
      { id: 'ok', onHand: 20, reorderAt: 5 },
      { id: 'low2', onHand: 4, reorderAt: 5 },
      { id: 'low1', onHand: 1, reorderAt: 5 },
      { id: 'out', onHand: 0, reorderAt: 5 },
    ])
    expect(ranked.map((r) => r.id)).toEqual(['out', 'low1', 'low2', 'ok'])
    expect(ranked[0]!.suggestedOrderQty).toBe(10)
    expect(ranked[3]!.suggestedOrderQty).toBe(0)
  })

  it('n=449, n=283, n=335: FEFO keeps expiry day sellable, derives age from lot receipt, and merges lots at exact cost', () => {
    const sorted = sortLotsFefo(
      [
        { lot: 'exp', qty: 5, receivedAt: '2026-01-01', expiry: '2026-11-09' },
        { lot: 'today', qty: 5, receivedAt: '2026-03-01', expiry: '2026-11-10' },
        { lot: 'same-old', qty: 5, receivedAt: '2026-02-01', expiry: '2026-11-15' },
        { lot: 'same-new', qty: 5, receivedAt: '2026-04-01', expiry: '2026-11-15' },
      ],
      '2026-11-10',
    )
    expect(sorted.map((l) => l.lot)).toEqual(['today', 'same-old', 'same-new', 'exp'])
    expect(sorted[0]!.state).toBe('soon')
    expect(sorted[3]!.state).toBe('expired')

    expect(lotAgeDays('2026-08-01', '2026-11-10')).toBe(101)
    expect(ageingBucketFromLots([{ qty: 3, receivedAt: '2026-08-01' }], '2026-11-10')).toBe('90+')

    const merged = mergeLotsPreserveCost(
      [{ lot: 'a', qty: 3, receivedAt: '2026-01-01', unitCost: 100 }],
      [{ lot: 'b', qty: 2, receivedAt: '2026-02-01', unitCost: 250 }],
    )
    expect(merged.totalQty).toBe(5)
    expect(merged.totalValue).toBe('800')
    expect(merged.merged.map((l) => l.unitCost)).toEqual([250, 100])
  })

  it('n=382, n=381, n=334: orderable warehouse stays enabled, expired holds release, share feed strips supplier info', () => {
    const picker = render(
      h(WarehousePicker, {
        warehouses: [{ id: 'sup', name: 'Dropship', onHand: 0, orderable: true, leadNote: '3 days' }],
        value: null,
        need: 2,
        unit: 'pcs',
      }),
    )
    const radio = picker.host.querySelector('input[type="radio"]') as HTMLInputElement
    expect(radio.disabled).toBe(false)
    expect(picker.host.textContent).toContain('3 days')
    picker.cleanup()

    expect(
      activeHeldQty(
        [
          { id: '1', qty: 2, state: 'waiting', reason: 'Unpaid', expiresAt: '2026-11-10T10:00:00Z' },
          { id: '2', qty: 3, state: 'waiting', reason: 'Unpaid', expiresAt: '2026-11-10T12:00:00Z' },
          { id: '3', qty: 4, state: 'cancelled', reason: 'Void', expiresAt: '2026-11-10T15:00:00Z' },
        ],
        '2026-11-10T11:00:00Z',
      ),
    ).toBe(3)

    const pub = publicCatalogueItem({
      name: 'Mixer',
      brand: 'BrandA',
      photos: ['/a.jpg'],
      onHand: 4,
      supplierName: 'Secret Supplier',
      supplierCode: 'SUP-99',
      costPrice: 123,
    })
    expect(pub).toEqual({ name: 'Mixer', brand: 'BrandA', photos: ['/a.jpg'], availability: 'in_stock' })
    expect('supplierName' in pub).toBe(false)
    expect('costPrice' in pub).toBe(false)
  })
})

describe('analytics: BigInt reconciliation, periods, short money, attribution', () => {
  it('n=28, n=51, n=64, n=75, n=271: exact BigInt sums, strict guards, payout balance, per-entry recon', () => {
    expect(sumBigIntLedger(['9007199254740993', '-9007199254740992'])).toBe('1')
    expect(runningBalanceStrings('9007199254740993', ['2', '-1'])).toEqual(['9007199254740995', '9007199254740994'])
    expect(reconcileTotals('100', '100')).toEqual({ drift: '0', ok: true })
    for (const bad of [undefined, null, 'NaN', '10.5', '']) {
      expect(() => reconcileTotals('100', bad)).toThrow(RangeError)
    }

    expect(payoutBalance({ gross: '1000', deductions: '200', adjustments: '50', paid: '500' })).toEqual({
      remaining: '350',
      owedBy: 'business',
      owedToPerson: '350',
      owedToBusiness: '0',
    })
    expect(payoutBalance({ gross: '1000', deductions: '200', paid: '900' })).toEqual({
      remaining: '-100',
      owedBy: 'person',
      owedToPerson: '0',
      owedToBusiness: '100',
    })

    const recon = reconcileEntries(
      [
        { id: 'e1', amount: '100', kind: 'payment' },
        { id: 'e2', amount: '100', kind: 'payment' },
        { id: 'r1', amount: '-50', kind: 'refund' },
      ],
      [
        { id: 'e1', amount: '110', kind: 'payment' },
        { id: 'e2', amount: '90', kind: 'payment' },
        { id: 'r1', amount: '-50', kind: 'refund' },
        { id: 'r1', amount: '-50', kind: 'refund' },
      ],
    )
    expect(recon.ok).toBe(false)
    expect(recon.mismatches).toHaveLength(2)
    expect(recon.duplicateRefundIds).toEqual(['r1'])
  })

  it('n=374, n=411, n=394, n=430: calendar-aware previousPeriod, unambiguous thousands, service account & click attribution', () => {
    expect(previousPeriod({ from: '2026-03-01', to: '2026-03-07' }, 'month')).toEqual({ from: '2026-02-01', to: '2026-02-07' })
    expect(previousPeriod({ from: '2026-03-01', to: '2026-03-31' }, 'month')).toEqual({ from: '2026-02-01', to: '2026-02-28' })
    expect(previousPeriod({ from: '2026-03-10', to: '2026-03-12' }, 'custom')).toEqual({ from: '2026-03-07', to: '2026-03-09' })

    setLocale('vi')
    expect(shortValue(950_000, true)).toBe('950 nghìn')
    expect(shortValue(950_000, true)).not.toMatch(/\sN$/)
    setLocale('en')
    expect(shortValue(950_000, true)).toBe('950K')

    expect(isServiceAccount({ email: 'probe+check@example.invalid' })).toBe(true)
    expect(isServiceAccount({ email: 'staff@shop.example', role: 'cashier' })).toBe(false)

    expect(
      pickClickAttribution([
        { source: 'landing', clickIds: { fbclid: 'fb-123', gclid: '' } },
        { source: 'referrer', clickIds: { gclid: 'g-999' } },
      ]),
    ).toEqual({ source: 'landing', clickIds: { fbclid: 'fb-123' } })
  })
})
