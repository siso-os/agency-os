// @vitest-environment jsdom
// Tests for bos/src/money: exact integer minor-unit arithmetic and every edge-case rule fixed/verified in kit2-money.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { configureRegion, setLocale } from '@siso-blocks/ui'
import {
  CashTender,
  FxAmount,
  MarginBadge,
  PaymentProgress,
  PriceTiers,
  addMinor,
  allocateMinor,
  allocateReturnCredit,
  applyOverridesToPayments,
  assertMinor,
  checkBelowCost,
  checkFxRate,
  checkPriceEdit,
  computeFloorPrice,
  computeMargin,
  convertCurrency,
  formatRate,
  formatTierPrice,
  fxConvert,
  isAllowedSaleMethod,
  isFxRemittanceSettled,
  isRatioBelow,
  matchMultiInvoiceTransfer,
  minorDigits,
  mulRate,
  netPaymentsMinor,
  parseDecimal,
  parseMajorToMinor,
  payActionState,
  paymentConflictMessage,
  percentBps,
  percentInt,
  pickPublicTier,
  publicPriceTiers,
  refundPaymentEntry,
  remainingPayableMinor,
  removePaymentById,
  resolveRefundInput,
  roundHalfUpDiv,
  safeInt,
  splitMinor,
  splitPriceOutliers,
  splitTenderStatus,
  subMinor,
  suggestTenders,
  sumMinor,
  taxMinor,
  validateCreditCollection,
  validateFloorFactor,
  validateSupplierOffset,
} from '../src/money/index.ts'

beforeAll(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })))
  vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  configureRegion({ currency: 'VND', locale: 'en', timeZone: 'UTC' })
  setLocale('en')
})
afterAll(() => {
  configureRegion({ currency: 'VND', locale: 'en', timeZone: 'UTC' })
  setLocale('vi')
})

function render(node: ReturnType<typeof h>): HTMLElement {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  act(() => root.render(node))
  const copy = host.cloneNode(true) as HTMLElement
  act(() => root.unmount())
  host.remove()
  return copy
}

function renderWithClick(node: ReturnType<typeof h>, selector: string): HTMLElement {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  act(() => root.render(node))
  const el = host.querySelector<HTMLButtonElement>(selector)
  if (!el) throw new Error(`Missing selector: ${selector}`)
  act(() => el.click())
  const copy = host.cloneNode(true) as HTMLElement
  act(() => root.unmount())
  host.remove()
  return copy
}

describe('exact integer minor-unit arithmetic (exact.ts)', () => {
  it('assertMinor rejects NaN, Infinity, floats, unsafe integers, and negatives when disallowed', () => {
    expect(assertMinor(0)).toBe(0)
    expect(assertMinor(150_000)).toBe(150_000)
    expect(assertMinor(-100, { allowNegative: true })).toBe(-100)
    expect(() => assertMinor(Number.NaN)).toThrow(RangeError)
    expect(() => assertMinor(Number.POSITIVE_INFINITY)).toThrow(RangeError)
    expect(() => assertMinor(Number.NEGATIVE_INFINITY)).toThrow(RangeError)
    expect(() => assertMinor(10.5)).toThrow(RangeError)
    expect(() => assertMinor(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError)
    expect(() => assertMinor(-1)).toThrow(RangeError)
  })

  it('safeInt throws on bigint overflow instead of rounding', () => {
    expect(safeInt(BigInt(Number.MAX_SAFE_INTEGER))).toBe(Number.MAX_SAFE_INTEGER)
    expect(() => safeInt(BigInt(Number.MAX_SAFE_INTEGER) + 1n)).toThrow(RangeError)
    expect(() => safeInt(BigInt(Number.MIN_SAFE_INTEGER) - 1n)).toThrow(RangeError)
  })

  it('roundHalfUpDiv rounds half away from zero and refuses zero divisor', () => {
    expect(roundHalfUpDiv(1n, 2n)).toBe(1n)
    expect(roundHalfUpDiv(3n, 2n)).toBe(2n)
    expect(roundHalfUpDiv(-1n, 2n)).toBe(-1n)
    expect(roundHalfUpDiv(-3n, 2n)).toBe(-2n)
    expect(roundHalfUpDiv(2n, 5n)).toBe(0n)
    expect(() => roundHalfUpDiv(1n, 0n)).toThrow(RangeError)
  })

  it('parseDecimal and formatRate preserve up to 10 fraction digits without scientific notation', () => {
    expect(parseDecimal('0.785000000000')).toEqual({ value: 785n, scale: 1000n, decimals: 3 })
    expect(formatRate('0.785000000000')).toBe('0.785')
    expect(formatRate(1e-7)).toBe('0.0000001')
    expect(formatRate('25410.00')).toBe('25410')
    expect(() => parseDecimal('1e-5')).toThrow(RangeError)
    expect(() => parseDecimal('0.12345678901')).toThrow(RangeError)
    expect(() => parseDecimal('-0.1')).toThrow(RangeError)
    expect(() => parseDecimal('NaN')).toThrow(RangeError)
  })

  it('sumMinor, addMinor, subMinor detect overflow and negative violations', () => {
    expect(sumMinor([100, 200, 300])).toBe(600)
    expect(addMinor(10, 20)).toBe(30)
    expect(subMinor(100, 40)).toBe(60)
    expect(subMinor(40, 100, { allowNegative: true })).toBe(-60)
    expect(() => subMinor(40, 100)).toThrow(RangeError)
    expect(() => sumMinor([Number.MAX_SAFE_INTEGER, 1])).toThrow(RangeError)
  })

  it('mulRate and taxMinor avoid classic floating-point errors', () => {
    expect(mulRate(100, '1.005')).toBe(101)
    expect(mulRate(100, 1.005)).toBe(101)
    expect(mulRate(100, 0.29)).toBe(29)
    expect(taxMinor(35, '0.1')).toBe(4)
    expect(taxMinor(1999, '0.08')).toBe(160)
    expect(() => mulRate(100, '-0.1')).toThrow(RangeError)
    expect(() => mulRate(-100, '0.1')).toThrow(RangeError)
  })

  it('convertCurrency handles 0-, 2-, and 3-decimal currencies against bigint oracle and throws on overflow', () => {
    expect(minorDigits('VND')).toBe(0)
    expect(minorDigits('JPY')).toBe(0)
    expect(minorDigits('USD')).toBe(2)
    expect(minorDigits('GBP')).toBe(2)
    expect(minorDigits('KWD')).toBe(3)
    expect(parseMajorToMinor('12.50', 'USD')).toBe(1250)
    expect(parseMajorToMinor('1.250', 'KWD')).toBe(1250)
    expect(() => parseMajorToMinor('1.234', 'USD')).toThrow(RangeError)
    expect(convertCurrency(1248050, 'USD', 'VND', '25410')).toBe(317_129_505)
    expect(convertCurrency(100, 'USD', 'KWD', '0.3075')).toBe(308)
    expect(convertCurrency(1000, 'KWD', 'JPY', '500.5')).toBe(501)
    expect(convertCurrency(5000, 'VND', 'VND', '99999')).toBe(5000)
    expect(() => convertCurrency(Number.MAX_SAFE_INTEGER, 'USD', 'VND', '25410')).toThrow(RangeError)
    expect(() => convertCurrency(100, 'USD', 'VND', '0')).toThrow(RangeError)
  })

  it('splitMinor and allocateMinor conserve total minor units exactly', () => {
    expect(splitMinor(100, 3)).toEqual([34, 33, 33])
    expect(sumMinor(splitMinor(100, 3))).toBe(100)
    expect(splitMinor(-100, 3, { allowNegative: true })).toEqual([-34, -33, -33])
    expect(() => splitMinor(100, 0)).toThrow(RangeError)
    const alloc = allocateMinor(100, [1, 1, 1])
    expect(sumMinor(alloc)).toBe(100)
    expect(alloc).toEqual([34, 33, 33])
    expect(() => allocateMinor(100, [0, 0])).toThrow(RangeError)
  })

  it('percentBps, percentInt, and isRatioBelow avoid float division drift', () => {
    expect(percentBps(15, 100)).toBe(1500)
    expect(percentBps(1, 3)).toBe(3333)
    expect(percentBps(10, 0)).toBeNull()
    expect(percentInt(1, 2)).toBe(50)
    expect(isRatioBelow(15, 100, '0.15')).toBe(false)
    expect(isRatioBelow(1499, 10000, '0.15')).toBe(true)
  })
})

describe('fx-amount (rows 1, 2, 63, 287)', () => {
  it('row 1 & 287: refuses missing or stale rate; domestic needs no rate', () => {
    expect(checkFxRate({ currency: 'USD', baseCurrency: 'VND', rate: null, rateDate: '2026-11-09', today: '2026-11-09' })).toEqual({ ok: false, code: 'RATE_REQUIRED' })
    expect(checkFxRate({ currency: 'USD', baseCurrency: 'VND', rate: '25410', today: '2026-11-09' })).toEqual({ ok: false, code: 'RATE_REQUIRED' })
    expect(checkFxRate({ currency: 'USD', baseCurrency: 'VND', rate: '25410', rateDate: '2026-11-05', today: '2026-11-09', maxAgeDays: 3 })).toEqual({ ok: false, code: 'RATE_STALE', ageDays: 4 })
    expect(checkFxRate({ currency: 'VND', baseCurrency: 'VND', rate: null })).toEqual({ ok: true, domestic: true, rateText: null })
    expect(fxConvert({ amountMinor: 100, currency: 'USD', baseCurrency: 'VND', rate: '25410', rateDate: '2026-11-05', today: '2026-11-09', maxAgeDays: 3 })).toEqual({ ok: false, code: 'RATE_STALE', ageDays: 4 })
  })

  it('row 2: FxAmount converts 1.005 * 100 to 101 (not 100) and renders stale warning when old', () => {
    const ok = render(h(FxAmount, { amount: 1.005, currency: 'USD', rate: 100, rateDate: '2026-11-09', today: '2026-11-09' }))
    expect(ok.textContent).toContain('101')

    const stale = render(h(FxAmount, { amount: 100, currency: 'USD', rate: '25410', rateDate: '2026-11-01', today: '2026-11-09', maxAgeDays: 3 }))
    expect(stale.textContent).toContain('days old')
    expect(stale.textContent).not.toContain('2,541,000')
  })

  it('row 63: preserves exact trimmed rate text and checks exact zero remaining across currencies', () => {
    const el = render(h(FxAmount, { amount: 100, currency: 'GBP', rate: '0.785000000000', rateDate: '2026-11-09', today: '2026-11-09' }))
    expect(el.textContent).toContain('0.785')
    expect(isFxRemittanceSettled(1250, 1250)).toBe(true)
    expect(isFxRemittanceSettled(1250, 1249)).toBe(false)
  })

  it('formats converted amount in baseCurrency instead of VND dong when baseCurrency differs from region', () => {
    const el = render(h(FxAmount, { amount: 100, currency: 'USD', baseCurrency: 'EUR', rate: '0.92', rateDate: '2026-11-09', today: '2026-11-09' }))
    expect(el.textContent).not.toContain('₫')
    expect(el.textContent).toContain('92')
    expect(el.textContent).toMatch(/€|EUR/)
  })
})

describe('margin-badge (row 286)', () => {
  it('row 286: null cost returns null / renders no-cost indicator, never 100%', () => {
    expect(computeMargin(450_000, null)).toBeNull()
    const el = render(h(MarginBadge, { price: 450_000, cost: null }))
    expect(el.textContent).toContain('No cost price yet')
    expect(el.textContent).not.toContain('100%')
  })

  it('computes exact basis-point margin and threshold tones without float drift', () => {
    expect(computeMargin(100_000, 85_000, '0.15')).toEqual({ profit: 15_000, bps: 1500, tone: 'ok' })
    expect(computeMargin(100_000, 85_001, '0.15')).toEqual({ profit: 14_999, bps: 1500, tone: 'warn' })
    expect(computeMargin(100_000, 120_000, '0.15')).toEqual({ profit: -20_000, bps: -2000, tone: 'crit' })
  })
})

describe('cash-tender (rows 252, 262, 263, 264, 269, 307, 359, 379, 410, 470)', () => {
  it('row 470: suggestTenders generates rising multiples above largest note and rejects NaN/Infinity', () => {
    expect(suggestTenders(12_000_000)).toEqual([12_500_000, 13_000_000, 13_500_000, 14_000_000])
    expect(suggestTenders(1_285_000)).toEqual([1_500_000, 2_000_000, 2_500_000, 3_000_000])
    expect(suggestTenders(350, [100, 500, 1000, 2000, 5000])).toEqual([400, 500, 1000, 2000])
    expect(suggestTenders(12_000, [100, 500, 1000, 2000, 5000])).toEqual([15_000, 20_000, 25_000, 30_000])
    expect(() => suggestTenders(Number.NaN)).toThrow(RangeError)
    expect(() => suggestTenders(Number.POSITIVE_INFINITY)).toThrow(RangeError)
    const short = render(h(CashTender, { due: 500_000, tendered: 400_000 }))
    expect(short.textContent).toContain('Still short')
    expect(short.textContent).toContain('100,000')
  })

  it('row 252: explicit null refund input resolves to zero, never suggested default', () => {
    expect(resolveRefundInput(null, 250_000)).toBe(0)
    expect(resolveRefundInput(undefined, 250_000)).toBe(250_000)
    expect(resolveRefundInput(100_000, 250_000)).toBe(100_000)
  })

  it('row 262, 263, 264, 307, 379, 410: payActionState priority, open shift and pay, holder context, and inline reason', () => {
    expect(payActionState({ due: 100_000, tendered: 100_000, unknownOutcome: true, offline: true, busy: true }).reason).toBe('unknown_outcome')
    expect(payActionState({ due: 100_000, tendered: 100_000, offline: true, busy: true }).reason).toBe('offline')
    expect(payActionState({ due: 100_000, tendered: 100_000, busy: true, shiftUnknown: true }).reason).toBe('busy')
    expect(payActionState({ due: 100_000, tendered: 100_000, shiftUnknown: true }).reason).toBe('shift_unknown')
    expect(payActionState({ due: 100_000, tendered: 100_000, shiftClosed: true }).action).toBe('open_and_pay')

    const retry = vi.fn()
    const locked = renderWithClick(h(CashTender, { due: 100_000, tendered: 100_000, unknownOutcome: true, onPay: vi.fn(), onRetryLastOrder: retry }), 'button:not(.bos-tender-chip)')
    expect(locked.textContent).toContain('Retry last order')
    expect(retry).toHaveBeenCalledTimes(1)

    const held = render(h(CashTender, { due: 100_000, tendered: 100_000, shiftHolder: { name: 'Minh', since: '08:00' }, onPay: vi.fn() }))
    expect(held.textContent).toContain('Minh')
    expect(held.textContent).toContain('08:00')

    const openAndPay = vi.fn()
    const closed = renderWithClick(h(CashTender, { due: 100_000, tendered: 100_000, shiftClosed: true, onOpenShiftAndPay: openAndPay }), 'button:not(.bos-tender-chip)')
    expect(closed.textContent).toContain('Open shift and pay')
    expect(openAndPay).toHaveBeenCalledTimes(1)

    const short = render(h(CashTender, { due: 200_000, tendered: 150_000, onPay: vi.fn() }))
    expect(short.textContent).toContain('Short by')
    expect(short.textContent).toContain('50,000')
  })

  it('row 269: split tender switches explicitly between To allocate and Over', () => {
    expect(splitTenderStatus(100_000, [40_000, 30_000])).toEqual({ total: 70_000, remaining: 30_000, over: 0, state: 'to_allocate' })
    expect(splitTenderStatus(100_000, [60_000, 50_000])).toEqual({ total: 110_000, remaining: 0, over: 10_000, state: 'over' })
    const underEl = render(h(CashTender, { due: 100_000, tendered: null, splits: [40_000, 30_000] }))
    expect(underEl.textContent).toContain('To allocate')
    const overEl = render(h(CashTender, { due: 100_000, tendered: null, splits: [60_000, 50_000] }))
    expect(overEl.textContent).toContain('Over')
  })

  it('row 359: sale payment method allow-list blocks unapproved trade-in/offset and fake methods', () => {
    expect(isAllowedSaleMethod('cash')).toBe(true)
    expect(isAllowedSaleMethod('bank_transfer')).toBe(true)
    expect(isAllowedSaleMethod('card')).toBe(true)
    expect(isAllowedSaleMethod('e_wallet')).toBe(true)
    expect(isAllowedSaleMethod('mixed')).toBe(false)
    expect(isAllowedSaleMethod('cod')).toBe(false)
    expect(isAllowedSaleMethod('trade-in')).toBe(false)
    expect(isAllowedSaleMethod('trade-in', { tradeInApproved: true })).toBe(true)
  })
})

describe('price-tiers (rows 289, 311, 351, 393, 418, 433)', () => {
  it('row 311: price 0 and null display Contact for price, never 0 ₫', () => {
    expect(formatTierPrice(0)).toBe('Contact for price')
    expect(formatTierPrice(null)).toBe('Contact for price')
    const el = render(h(PriceTiers, { tiers: [{ id: 'a', name: 'Sample', price: 0 }, { id: 'b', name: 'Custom', price: null }] }))
    expect(el.textContent).toContain('Contact for price')
    expect(el.textContent).not.toContain('0 ₫')
  })

  it('row 289: bulk floor factor strictly bounded in (1, 10]', () => {
    expect(validateFloorFactor('0.9')).toEqual({ ok: false, code: 'INVALID_FLOOR_FACTOR' })
    expect(validateFloorFactor('1')).toEqual({ ok: false, code: 'INVALID_FLOOR_FACTOR' })
    expect(validateFloorFactor('10.5')).toEqual({ ok: false, code: 'INVALID_FLOOR_FACTOR' })
    expect(validateFloorFactor('1.25')).toEqual({ ok: true, factor: '1.25' })
    expect(computeFloorPrice(100_000, '1.25')).toBe(125_000)
    expect(() => computeFloorPrice(100_000, '0.9')).toThrow(RangeError)
  })

  it('row 351 & 418: below-cost and spike guards apply equally to edits and undos', () => {
    expect(checkBelowCost(90_000, 100_000)).toEqual({ ok: false, code: 'BELOW_COST', lossMinor: 10_000 })
    expect(checkBelowCost(90_000, 100_000, { ownerApproved: true })).toEqual({ ok: true })
    expect(checkPriceEdit(90_000, 100_000)).toEqual({ ok: false, code: 'BELOW_COST', lossMinor: 10_000 })
    expect(checkPriceEdit(200_000, 100_000, { previousPriceMinor: 100_000, maxDeltaRatio: '0.5' })).toEqual({ ok: false, code: 'SPIKE_EXCEEDED' })
  })

  it('row 393: public tier helpers never fall back to internal wholesale tiers', () => {
    const tiers = [{ id: 'vip', name: 'Wholesale', price: 300_000 }, { id: 'dealer', name: 'Dealer', price: 280_000 }]
    expect(publicPriceTiers(tiers)).toEqual([])
    expect(pickPublicTier(tiers)).toBeNull()
    expect(pickPublicTier([...tiers, { id: 'web', name: 'Retail', price: 450_000, public: true }])?.id).toBe('web')
  })

  it('row 433: splitPriceOutliers excludes extreme rival price from summary range', () => {
    expect(splitPriceOutliers([100_000, 102_000, 99_000, 101_000, 10_000])).toEqual({
      kept: [100_000, 102_000, 99_000, 101_000],
      outliers: [10_000],
    })
  })
})

describe('payment-progress (rows 3, 4, 8, 16, 30, 31, 80, 237, 245, 272, 336, 356)', () => {
  it('row 3 & 80: passes version/paid to onPay and shows calm conflict guidance with zero raw HTTP codes', () => {
    const onPay = vi.fn()
    renderWithClick(h(PaymentProgress, { total: 1_000_000, paid: 200_000, version: 7, onPay }), 'button')
    expect(onPay).toHaveBeenCalledWith({ expectedVersion: 7, expectedPaid: 200_000 })

    for (const code of ['VERSION_CONFLICT', 'ALREADY_PAID', 'IDEMPOTENCY_CONFLICT'] as const) {
      const msg = paymentConflictMessage(code)
      expect(msg).not.toMatch(/409|CONFLICT/)
    }
    const el = render(h(PaymentProgress, {
      total: 1_000_000,
      paid: 200_000,
      conflict: { code: 'VERSION_CONFLICT', freshPaid: 600_000, freshTotal: 1_000_000, onRefresh: vi.fn() },
    }))
    expect(el.textContent).toContain('changed since you opened it')
    expect(el.textContent).toContain('600,000')
    expect(el.textContent).not.toContain('409')
  })

  it('row 4: discrepancy hold (including null provider statement) blocks payment button', () => {
    const missing = render(h(PaymentProgress, { total: 1_000_000, paid: 0, hold: { mismatchMinor: null }, onPay: vi.fn() }))
    expect(missing.textContent).toContain('provider statement')
    expect(missing.querySelector('button')?.disabled).toBe(true)
  })

  it('row 356: awaiting bank transfer never counts as paid or clears balance', () => {
    const el = render(h(PaymentProgress, { total: 1_000_000, paid: 0, pending: 1_000_000 }))
    expect(el.querySelector('.bos-pay')?.getAttribute('data-state')).toBe('awaiting')
    expect(el.textContent).toContain('Awaiting bank transfer')
    expect(el.textContent).toContain('1,000,000')
    expect(el.textContent).not.toContain('Paid in full')
    expect(el.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('0')
  })

  it('row 8: legacy paid-in-full invoice reports zero remaining payable', () => {
    expect(remainingPayableMinor(500_000, 0, true)).toBe(0)
    expect(remainingPayableMinor(500_000, 200_000, false)).toBe(300_000)
  })

  it('row 16 & 30: deletes strictly by stable ID and never leaks deleted overrides to live rows', () => {
    const list = [{ id: 'pay-a', version: 1 }, { id: 'pay-b', version: 1 }]
    const first = removePaymentById(list, 'pay-a', 1)
    expect(first.ok).toBe(true)
    if (first.ok) {
      expect(first.next).toEqual([{ id: 'pay-b', version: 1 }])
      expect(removePaymentById(first.next, 'pay-a', 1)).toEqual({ ok: false, code: 'NOT_FOUND' })
    }
    const decorated = applyOverridesToPayments([{ id: 'new-at-0' }], [{ paymentId: 'deleted-0', confirmed: true }])
    expect(decorated[0]?.overrideConfirmed).toBeUndefined()
  })

  it('row 31: refund creates linked offsetting entry and keeps original intact', () => {
    const res = refundPaymentEntry({ id: 'p1', amountMinor: 500_000 }, 200_000, 'Damaged box', 'r1')
    expect(res.ok).toBe(true)
    if (res.ok) {
      expect(res.entries[0]).toEqual({ id: 'p1', amountMinor: 500_000 })
      expect(res.entries[1]).toEqual({ id: 'r1', amountMinor: -200_000, reason: 'Damaged box', reversesId: 'p1' })
      expect(netPaymentsMinor(res.entries)).toBe(300_000)
    }
    expect(refundPaymentEntry({ id: 'p1', amountMinor: 500_000 }, 200_000, '', 'r1')).toEqual({ ok: false, code: 'REASON_REQUIRED' })
  })

  it('row 237: return credit offsets original then newest debt before cash refund', () => {
    const out = allocateReturnCredit(1_000_000, [
      { id: 'old', remainingMinor: 300_000, date: '2026-10-01' },
      { id: 'orig', remainingMinor: 400_000, date: '2026-09-01', isOriginal: true },
      { id: 'new', remainingMinor: 200_000, date: '2026-11-01' },
    ])
    expect(out).toEqual({
      applied: [
        { id: 'orig', amountMinor: 400_000 },
        { id: 'new', amountMinor: 200_000 },
        { id: 'old', amountMinor: 300_000 },
      ],
      cashRefundMinor: 100_000,
    })
  })

  it('row 245: multi-invoice transfer settles all-or-nothing on exact match', () => {
    const invs = [
      { code: 'INV1', customerId: 'c1', remainingMinor: 300_000 },
      { code: 'INV2', customerId: 'c1', remainingMinor: 200_000 },
      { code: 'INV3', customerId: 'c2', remainingMinor: 100_000 },
    ]
    expect(matchMultiInvoiceTransfer(499_999, 'c1', ['INV1', 'INV2'], invs)).toEqual({ ok: false, code: 'AMOUNT_MISMATCH' })
    expect(matchMultiInvoiceTransfer(400_000, 'c1', ['INV1', 'INV3'], invs)).toEqual({ ok: false, code: 'WRONG_CUSTOMER' })
    expect(matchMultiInvoiceTransfer(500_000, 'c1', ['INV1', 'INV2'], invs)).toEqual({
      ok: true,
      allocations: [{ code: 'INV1', amountMinor: 300_000 }, { code: 'INV2', amountMinor: 200_000 }],
    })
  })

  it('row 272: credit collection rejects over-debt and fake methods', () => {
    expect(validateCreditCollection(500_000, 500_000, 'bank_transfer')).toEqual({ ok: true, remainingMinor: 0 })
    expect(validateCreditCollection(500_001, 500_000, 'cash')).toEqual({ ok: false, code: 'OVER_DEBT' })
    expect(validateCreditCollection(100_000, 500_000, 'mixed')).toEqual({ ok: false, code: 'INVALID_METHOD' })
  })

  it('row 336: supplier settlement refuses cross-supplier, duplicate, and over-owed lines', () => {
    expect(validateSupplierOffset('s1', [{ billId: 'b1', supplierId: 's2', amountMinor: 100, remainingMinor: 100 }])).toEqual({ ok: false, code: 'CROSS_SUPPLIER' })
    expect(validateSupplierOffset('s1', [
      { billId: 'b1', supplierId: 's1', amountMinor: 50, remainingMinor: 100 },
      { billId: 'b1', supplierId: 's1', amountMinor: 50, remainingMinor: 100 },
    ])).toEqual({ ok: false, code: 'DUPLICATE_BILL' })
    expect(validateSupplierOffset('s1', [{ billId: 'b1', supplierId: 's1', amountMinor: 101, remainingMinor: 100 }])).toEqual({ ok: false, code: 'OVER_OWED' })
    expect(validateSupplierOffset('s1', [{ billId: 'b1', supplierId: 's1', amountMinor: 100, remainingMinor: 100 }])).toEqual({ ok: true, totalMinor: 100 })
  })
})
