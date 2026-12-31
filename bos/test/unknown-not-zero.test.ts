// origin: siso build. Contract test ensuring unreadable, missing, or non-finite numbers never render as 0 or NaN across shared formatters.
import { beforeEach, describe, expect, it } from 'vitest'
import { formatCount, formatDong, formatDongShort, formatNumber, setLocale } from '@siso-blocks/ui'
import {
  assertNeverCoercedToZero,
  formatMetricValue,
  formatPercent,
  isKnownMetric,
  isUnknownMetric,
  knownMetric,
  metricDataAttributes,
  metricFromNullable,
  splitMinorBigInt,
  unknownMetric,
  type MetricValue,
  type UnknownReason,
} from '../workspace/src/base/unknown-not-zero.ts'
import { minor } from '../workspace/src/money/sums.ts'
import { money } from '../workspace/src/fields/values.ts'
import { compareDiscrepancy } from '../workspace/src/bank/statement.ts'
import { formatProfitShortSum, formatProfitSum } from '../workspace/src/profit/say.ts'

beforeEach(() => { setLocale('en') })

const ALL_REASONS: readonly UnknownReason[] = ['loading', 'unavailable', 'denied', 'stale', 'error']
const BAD = [null, undefined, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY] as const

describe('unknown is never shown as zero', () => {
  it('ui formatters render em dash for every missing or non-finite number', () => {
    for (const bad of BAD) {
      expect(formatNumber(bad)).toBe('—')
      expect(formatCount(bad)).toBe('—')
      expect(formatDong(bad)).toBe('—')
      expect(formatDongShort(bad)).toBe('—')
    }
    expect(formatNumber(0)).toBe('0')
  })

  it('workspace money and minor formatters render em dash instead of $0 or $NaN', () => {
    for (const bad of BAD) {
      expect(money(bad, 'USD')).toBe('—')
      expect(minor(bad, 'USD')).toBe('—')
      expect(minor(bad, 'VND')).toBe('—')
    }
    expect(money(0, 'USD')).toContain('0')
    expect(minor(0, 'USD')).toContain('0')
  })

  it('statement reconciliation treats missing provider credit as held, never equal to zero', () => {
    expect(compareDiscrepancy('0', { events: 1, units: '0' }, { events: 0, nullAmount: 0 })).toMatchObject({ gap: 'none' })
    expect(compareDiscrepancy('0', { events: 1, units: '0' }, { events: 1, nullAmount: 1 })).toMatchObject({ gap: 'null-amount' })
  })

  it('profit sum helpers never coerce missing or non-finite amounts to $0.00 or $0', () => {
    for (const bad of BAD) {
      expect(formatProfitSum(bad, 'USD')).toBe('—')
      expect(formatProfitShortSum(bad, 'USD', 'en-US')).toBe('—')
    }
    for (const reason of ALL_REASONS) {
      expect(formatProfitSum(unknownMetric(reason), 'USD')).not.toContain('0')
      expect(formatProfitShortSum(unknownMetric(reason), 'USD', 'en-US')).not.toContain('0')
    }
    expect(formatProfitSum(0, 'USD')).toBe('$0.00')
    expect(formatProfitSum(0n, 'USD')).toBe('$0.00')
    expect(formatProfitSum(125050, 'USD')).toBe('$1,250.50')
    expect(formatProfitShortSum(0, 'USD', 'en-US')).toBe('$0')
    expect(formatProfitShortSum(250000, 'USD', 'en-US')).toBe('$2.5K')
  })
})

describe('MetricValue constructors and guards', () => {
  it('distinguishes known zero from unknown states', () => {
    const zero = knownMetric(0)
    const missing = unknownMetric('unavailable', 'upstream timeout')

    expect(isKnownMetric(zero)).toBe(true)
    expect(isUnknownMetric(zero)).toBe(false)
    expect(isKnownMetric(missing)).toBe(false)
    expect(isUnknownMetric(missing)).toBe(true)
    expect(missing).toEqual({ kind: 'unknown', reason: 'unavailable', detail: 'upstream timeout' })
  })

  it('metricFromNullable preserves legitimate zeros and rejects missing/non-finite values', () => {
    expect(metricFromNullable(0)).toEqual({ kind: 'known', value: 0 })
    expect(metricFromNullable(0n)).toEqual({ kind: 'known', value: 0n })
    for (const bad of BAD) {
      const m = metricFromNullable(bad)
      expect(m.kind).toBe('unknown')
      if (m.kind === 'unknown') expect(m.reason).toBe('unavailable')
    }
    expect(metricFromNullable(null, 'denied', 'role lacks billing.read')).toEqual({
      kind: 'unknown',
      reason: 'denied',
      detail: 'role lacks billing.read',
    })
  })
})

describe('formatMetricValue', () => {
  it('renders every unknown reason with explicit data-metric-state="unknown" semantics', () => {
    for (const reason of ALL_REASONS) {
      const metric: MetricValue<number> = unknownMetric(reason, `detail:${reason}`)
      const compact = formatMetricValue(metric, (v) => String(v))
      expect(compact.state).toBe('unknown')
      expect(compact['data-metric-state']).toBe('unknown')
      expect(compact['data-metric-reason']).toBe(reason)
      expect(compact.reason).toBe(reason)
      expect(compact.detail).toBe(`detail:${reason}`)
      expect(compact.text).not.toMatch(/0/)
      expect(compact.title).toContain(`detail:${reason}`)
      expect(compact['aria-label']).toContain(`detail:${reason}`)

      const labeled = formatMetricValue(metric, (v) => String(v), { unknownStyle: 'label' })
      expect(labeled['data-metric-state']).toBe('unknown')
      if (reason === 'denied') expect(labeled.text).toBe('Restricted')
      if (reason === 'unavailable' || reason === 'error') expect(labeled.text).toBe('Unavailable')
      if (reason === 'stale') expect(labeled.text).toBe('Stale')
      if (reason === 'loading') expect(labeled.text).toBe('Loading')
    }
    expect(formatMetricValue(unknownMetric('denied'), (v) => String(v)).text).toBe('Restricted')
    expect(formatMetricValue(unknownMetric('unavailable'), (v) => String(v)).text).toBe('—')
  })

  it('planted faults: rejects null, undefined, NaN, ±Infinity even when wrapped as known', () => {
    for (const bad of BAD) {
      const raw = formatMetricValue(bad as number | null | undefined, (v) => String(v))
      expect(raw['data-metric-state']).toBe('unknown')
      expect(raw.text).toBe('—')
      expect(raw.text).not.toContain('0')
      expect(raw.text).not.toContain('NaN')

      const wrapped = formatMetricValue(knownMetric(bad), (v) => String(v))
      expect(wrapped['data-metric-state']).toBe('unknown')
      expect(wrapped.text).toBe('—')
    }
  })

  it('planted faults: fails closed when formatter throws, returns empty, or leaks NaN/Infinity', () => {
    const threw = formatMetricValue(knownMetric(42), () => { throw new Error('boom') })
    expect(threw).toMatchObject({ state: 'unknown', reason: 'error', detail: 'boom', 'data-metric-state': 'unknown', text: '—' })

    const empty = formatMetricValue(knownMetric(42), () => '')
    expect(empty).toMatchObject({ state: 'unknown', reason: 'unavailable', 'data-metric-state': 'unknown', text: '—' })

    for (const leaked of ['NaN', 'Infinity', '-Infinity']) {
      const out = formatMetricValue(knownMetric(42), () => leaked)
      expect(out).toMatchObject({ state: 'unknown', reason: 'error', 'data-metric-state': 'unknown', text: '—' })
    }
  })

  it('formats legitimate zero and extracts clean DOM attributes', () => {
    const formatted = formatMetricValue(knownMetric(0), (v) => `${v} orders`)
    expect(formatted).toEqual({ text: '0 orders', state: 'known', 'data-metric-state': 'known' })
    expect(metricDataAttributes(formatted)).toEqual({ 'data-metric-state': 'known' })

    const denied = formatMetricValue(unknownMetric('denied', 'no permission'), (v) => String(v))
    expect(metricDataAttributes(denied)).toEqual({
      'data-metric-state': 'unknown',
      'data-metric-reason': 'denied',
      title: 'Restricted: no permission',
      'aria-label': 'Restricted: no permission',
    })
  })
})

describe('splitMinorBigInt and minor() pure BigInt formatting', () => {
  it('splits 0, 2, and 3 decimal ISO 4217 currencies without float math', () => {
    expect(splitMinorBigInt(150000n, 'VND')).toMatchObject({ code: 'VND', digits: 0, whole: 150000n, fraction: '', isNegative: false, isZero: false })
    expect(splitMinorBigInt(-5n, 'USD')).toMatchObject({ code: 'USD', digits: 2, whole: 0n, fraction: '05', isNegative: true, isSubUnitNonZero: true })
    expect(splitMinorBigInt(1000n, 'USD', false)).toMatchObject({ code: 'USD', digits: 0, whole: 10n, fraction: '' })
    expect(splitMinorBigInt(12345n, 'KWD')).toMatchObject({ code: 'KWD', digits: 3, whole: 12n, fraction: '345' })
    expect(() => splitMinorBigInt(10n, 'INVALID')).toThrow(RangeError)
  })

  it('formats USD, GBP, VND, JPY, and KWD with pure BigInt precision', () => {
    expect(minor(0n, 'USD', true, true)).toBe('$0.00')
    expect(minor(123456n, 'USD', true, true)).toBe('$1,234.56')
    expect(minor(-123456n, 'USD', true, true)).toBe('-$1,234.56')
    expect(minor(5n, 'USD', true, true)).toBe('$0.05')
    expect(minor(-5n, 'USD', true, true)).toBe('-$0.05')
    expect(minor(125000, 'USD', true)).toBe('$1,250')
    expect(minor(125050, 'USD', true)).toBe('$1,250.50')

    expect(minor(987654n, 'GBP', true, true)).toBe('£9,876.54')
    expect(minor(-99n, 'GBP', true, true)).toBe('-£0.99')

    setLocale('vi')
    expect(minor(150000n, 'VND', true, true).replace(/\s+/g, ' ')).toBe('150.000 ₫')
    expect(minor(-50000n, 'VND', true, true).replace(/\s+/g, ' ')).toBe('-50.000 ₫')
    expect(minor(0n, 'VND', true, true).replace(/\s+/g, ' ')).toBe('0 ₫')

    setLocale('en')
    expect(minor(123456n, 'JPY', true, true)).toMatch(/^[¥￥]123,456$/)
    expect(minor(-500n, 'JPY', true, true)).toMatch(/^-[¥￥]500$/)
    expect(minor(12345n, 'KWD', true, true).replace(/\s+/g, ' ')).toBe('KWD 12.345')
    expect(minor(-5n, 'KWD', true, true).replace(/\s+/g, ' ')).toBe('-KWD 0.005')
  })

  it('preserves exact digits for BigInts far beyond Number.MAX_SAFE_INTEGER', () => {
    const huge = 12345678901234567890123456789n
    expect(minor(huge, 'USD', true, true)).toBe('$123,456,789,012,345,678,901,234,567.89')
    expect(minor(-huge, 'USD', true, true)).toBe('-$123,456,789,012,345,678,901,234,567.89')

    const hugeVnd = 98765432109876543210987654321n
    expect(minor(hugeVnd, 'VND', true, true)).toBe('₫98,765,432,109,876,543,210,987,654,321')
  })
})

describe('formatPercent', () => {
  it('formats ratios, percent scale, signs, and true zero cleanly', () => {
    expect(formatPercent(0)).toMatchObject({ text: '0.0%', state: 'known', 'data-metric-state': 'known' })
    expect(formatPercent(-0)).toMatchObject({ text: '0.0%', state: 'known' })
    expect(formatPercent(0.125)).toMatchObject({ text: '12.5%', state: 'known' })
    expect(formatPercent(-0.042, { decimals: 2 })).toMatchObject({ text: '-4.20%', state: 'known' })
    expect(formatPercent(0.05, { signDisplay: 'always', decimals: 0 })).toMatchObject({ text: '+5%', state: 'known' })
    expect(formatPercent(12.5, { inputScale: 'percent', decimals: 1 })).toMatchObject({ text: '12.5%', state: 'known' })
  })

  it('planted faults: never renders 0% or NaN% for missing, non-finite, or unknown states', () => {
    for (const bad of BAD) {
      const res = formatPercent(bad)
      expect(res.state).toBe('unknown')
      expect(res['data-metric-state']).toBe('unknown')
      expect(res.text).toBe('—')
      expect(res.text).not.toContain('0%')
      expect(res.text).not.toContain('NaN')
    }
    for (const reason of ALL_REASONS) {
      const res = formatPercent(unknownMetric(reason))
      expect(res.state).toBe('unknown')
      expect(res['data-metric-state']).toBe('unknown')
      expect(res['data-metric-reason']).toBe(reason)
      expect(res.text).not.toContain('0%')
    }
    expect(formatPercent(0.1, { decimals: -1 })).toMatchObject({ state: 'unknown', reason: 'error' })
  })
})

describe('assertNeverCoercedToZero', () => {
  it('allows legitimate zeros and known values', () => {
    expect(assertNeverCoercedToZero(0)).toBe(0)
    expect(assertNeverCoercedToZero(0n)).toBe(0n)
    expect(assertNeverCoercedToZero(42)).toBe(42)
    expect(assertNeverCoercedToZero(knownMetric(0))).toEqual({ kind: 'known', value: 0 })
    expect(assertNeverCoercedToZero(knownMetric(0n))).toEqual({ kind: 'known', value: 0n })
  })

  it('throws TypeError on null, undefined, NaN, ±Infinity, unknown MetricValue, and bad known payloads', () => {
    for (const bad of BAD) {
      expect(() => assertNeverCoercedToZero(bad, 'revenue')).toThrow(TypeError)
      expect(() => assertNeverCoercedToZero(knownMetric(bad), 'revenue')).toThrow(TypeError)
    }
    for (const reason of ALL_REASONS) {
      expect(() => assertNeverCoercedToZero(unknownMetric(reason, 'missing feed'), 'margin')).toThrow(TypeError)
    }
  })
})
