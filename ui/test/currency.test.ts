// The kit in a currency that is not đồng: a host names it once (configureRegion) and every amount follows. Amounts stay whole
// minor units, so £12.50 is 1250 everywhere. With no currency named, nothing changes: the last test holds that.
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import { formatDong, formatMoney, formatMoneyShort, KpiTile, Money, MoneyInput, setLocale } from '../src/index.ts'
import { configureRegion, currencyDigits } from '../src/region/region.ts'

afterEach(() => { configureRegion({ timeZone: 'Asia/Ho_Chi_Minh', locale: 'vi', currency: 'VND' }); setLocale('vi') })
const pounds = () => { configureRegion({ currency: 'GBP', locale: 'en' }); setLocale('en') }

describe("the region's currency", () => {
  it('writes pounds from pence, whole, short, signed and without the sign', () => {
    pounds()
    expect(currencyDigits()).toBe(2)
    expect(formatMoney(125050)).toBe('£1,250.50')
    expect(formatMoney(-125050)).toBe('−£1,250.50')
    expect(formatMoney(5, { sign: true })).toBe('+£0.05')
    expect(formatMoney(125050, { symbol: false })).toBe('1,250.50')
    expect(formatMoneyShort(125000000)).toBe('£1.3m')
    expect(formatMoney(null)).toBe('—')
  })
  it('draws the money parts in it, and the field gives pence back', () => {
    pounds()
    expect(renderToStaticMarkup(h(Money, { value: 1999 }))).toContain('£19.99')
    const field = renderToStaticMarkup(h(MoneyInput, { label: 'Price', value: 1250 } as Parameters<typeof MoneyInput>[0]))
    expect(field).toContain('£'); expect(field).toContain('value="12.50"'); expect(field).not.toContain('₫')
    const tile = renderToStaticMarkup(h(KpiTile, { label: 'Sales', value: 4825000, money: true, context: 'this week' }))
    expect(tile).toContain('£48,250.00'); expect(tile).not.toContain('₫')
  })
  it('a currency with no minor unit is read as whole units', () => {
    configureRegion({ currency: 'JPY', locale: 'en' }); setLocale('en')
    expect(currencyDigits()).toBe(0)
    expect(formatMoney(1250)).toBe('¥1,250')
  })
  it('refuses a code that is not one', () => { expect(() => configureRegion({ currency: 'POUNDS' })).toThrow(RangeError) })
  it('is đồng until a host names another', () => { expect(formatDong(7500000)).toBe('7.500.000 ₫') })
})
