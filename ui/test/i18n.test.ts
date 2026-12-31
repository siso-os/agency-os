// The page's language (ui/src/i18n): Vietnamese by default, English per user; t() fills {placeholders} and
// picks plural forms; money stays đồng in both, dates are dd/MM/yyyy in Vietnamese and d MMM yyyy in English.
import { afterEach, describe, expect, it } from 'vitest'
import { defineCatalog, formatMessage, getLocale, makeT, placeholders, setLocale, type Message } from '../src/i18n/i18n.ts'
import { CHART_MESSAGES, kitT as chartT } from '../src/i18n/charts.ts'
import { KIT_MESSAGES, kitT } from '../src/i18n/kit.ts'
import { formatDong, formatDongShort, formatNumber, formatVnDate, formatVnDateTime } from '../src/format/format.ts'
import { registerStateMachines, stateWord } from '../src/state-chip/state-chip.tsx'

afterEach(() => setLocale('vi'))

describe('locale', () => {
  it('starts Vietnamese and switches to English', () => {
    expect(getLocale()).toBe('vi')
    setLocale('en')
    expect(getLocale()).toBe('en')
  })
  it('ignores a value that is not a language', () => {
    setLocale('fr' as never)
    expect(getLocale()).toBe('vi')
  })
})

describe('t()', () => {
  const catalog = defineCatalog(
    { hello: 'Xin chào {name}', rows: { one: '{count} dòng', other: '{count} dòng' } },
    { hello: 'Hello {name}', rows: { one: '{count} row', other: '{count} rows' } },
  )
  it('fills placeholders per language', () => {
    expect(makeT(catalog, 'vi')('hello', { name: 'Tuấn' })).toBe('Xin chào Tuấn')
    expect(makeT(catalog, 'en')('hello', { name: 'Tuấn' })).toBe('Hello Tuấn')
  })
  it('picks the English plural by count; Vietnamese has one form', () => {
    expect(makeT(catalog, 'en')('rows', { count: 1 })).toBe('1 row')
    expect(makeT(catalog, 'en')('rows', { count: 3 })).toBe('3 rows')
    expect(makeT(catalog, 'vi')('rows', { count: 3 })).toBe('3 dòng')
  })
  it('leaves an unfilled placeholder visible rather than printing "undefined"', () => {
    expect(formatMessage('en', 'Hello {name}')).toBe('Hello {name}')
  })
  it('lists placeholders for the catalog check', () => {
    expect(placeholders({ one: '{count} {x}', other: '{count}' })).toEqual(['count', 'x'])
  })
})

describe('the kit speaks both', () => {
  it('every Vietnamese kit word has an English one with the same placeholders', () => {
    for (const { vi, en } of [KIT_MESSAGES, CHART_MESSAGES] as { vi: Record<string, Message>; en: Record<string, Message> }[]) for (const key of Object.keys(vi)) {
      expect(en[key], key).toBeTruthy()
      expect(placeholders(en[key]!), key).toEqual(placeholders(vi[key]!))
    }
  })
  it('a chart has words of its own and the kit\'s, also where an app gave the kit another one', () => {
    expect(chartT('chart.unavailable', undefined, 'en')).toBe('Unavailable'); expect(chartT('table.retry', undefined, 'en')).toBe('Try again')
    const words = KIT_MESSAGES.en as Record<string, unknown>, had = words['table.retry']; words['table.retry'] = 'Once more'
    try { expect(chartT('table.retry', undefined, 'en')).toBe('Once more') } finally { words['table.retry'] = had }
  })
  it('kitT follows the page language', () => {
    expect(kitT('table.retry')).toBe('Thử lại')
    setLocale('en')
    expect(kitT('table.retry')).toBe('Try again')
  })
  it('state chips read a host\'s machine in the page language; an unknown machine or code shows the raw code, quiet', () => {
    registerStateMachines({ order: { cancelled: { get label() { return kitT('state.cancelled') }, tone: 'crit', means: 'Left out of every total' } } })
    expect(stateWord('order', 'cancelled').label).toBe('Đã huỷ')
    setLocale('en')
    expect(stateWord('order', 'cancelled').label).toBe('Cancelled')
    expect(stateWord('order', 'on_hold')).toMatchObject({ label: 'on hold', tone: 'quiet', means: 'Unknown state code' })
    expect(stateWord('no_such_machine', 'cancelled')).toMatchObject({ label: 'cancelled', tone: 'quiet' })
  })
})

describe('numbers, money and dates per language', () => {
  it('Vietnamese stays as it was', () => {
    expect(formatNumber(1250000)).toBe('1.250.000')
    expect(formatDong(7500000)).toBe('7.500.000 ₫')
    expect(formatVnDate('2026-11-07')).toBe('07/11/2026')
  })
  it('English groups with commas and keeps đồng (never converted)', () => {
    setLocale('en')
    expect(formatNumber(1250000)).toBe('1,250,000')
    expect(formatDong(7500000)).toBe('7,500,000 ₫')
    expect(formatDong(-20000)).toBe('−20,000 ₫')
    expect(formatDongShort(1250000)).toBe('1.25M')
    expect(formatDongShort(3400000000)).toBe('3.4B')
  })
  it('English dates are d MMM yyyy, still the Vietnam calendar day', () => {
    setLocale('en')
    expect(formatVnDate('2026-11-07')).toBe('7 Nov 2026')
    expect(formatVnDate('2026-11-06T18:30:00Z')).toBe('7 Nov 2026') // 01:30 on the 7th in Vietnam
    expect(formatVnDateTime('2026-11-07T01:30:00Z')).toBe('7 Nov 2026 08:30')
  })
})
