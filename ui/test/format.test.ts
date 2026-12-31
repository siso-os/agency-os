// The money and date rules every screen shares (ui/src/format/format.ts): paste-safe đồng, vi-VN grouping,
// dd/mm/yyyy in Asia/Ho_Chi_Minh, search without accent marks.
import { describe, expect, it } from 'vitest'
import { fold, formatDong, formatDongShort, formatVnDate, formatVnDateTime, matches, parseDong, parseNumber, parseVnDate, toDateKey, vnTodayKey } from '../src/format/format.ts'

describe('parseNumber: a figure from anyone’s sheet', () => {
  it.each([
    ['1.000', 1000], ['1,000', 1000], ['2.500.000', 2500000], ['1,234.5', 1234.5], ['1.234,5', 1234.5], ['12,5', 12.5], ['12.50', 12.5], ['0.125', 0.125], ['0,5', 0.5],
    ['1234', 1234], ['12.345', 12345], ['-500', -500], ['−500', -500], ['(500)', -500], ['1 250 000 ₫', 1250000], ['$1,250.75', 1250.75], ['1,00,000', 100000], ['-0.001', -0.001], [',5', 0.5], ['1234.567', 1234.567],
  ])('%s -> %d', (text, expected) => expect(parseNumber(text)).toBe(expected))
  it.each(['', 'abc', '1.2.3', '20.12.2026', '1.000.00', '12a', '(500', '--5', '.', '1,2.3,4', '10%', '1e5', 'Infinity'])('%s is not a number', (text) => expect(parseNumber(text)).toBeNull())
})

describe('parseDong: paste-safe đồng', () => {
  it.each([
    ['150.000', 150000],
    ['150,000', 150000],
    ['1.250.000 ₫', 1250000],
    ['150000đ', 150000],
    ['150.000,00', 150000],
    ['-20.000', -20000],
    ['  7 500 000 VND ', 7500000],
  ])('%s -> %d', (text, expected) => expect(parseDong(text)).toBe(expected))
  it('no digit is null', () => expect(parseDong('abc')).toBeNull())
})

describe('formatDong', () => {
  it('groups with dots and puts ₫ after', () => expect(formatDong(7500000)).toBe('7.500.000 ₫'))
  it('rounds to whole đồng', () => expect(formatDong(1999.6)).toBe('2.000 ₫'))
  it('null is a dash, never 0', () => expect(formatDong(null)).toBe('—'))
  it('negative uses a minus sign', () => expect(formatDong(-20000)).toBe('−20.000 ₫'))
  it('short form for glance numbers', () => {
    expect(formatDongShort(1250000)).toBe('1,25 tr')
    expect(formatDongShort(3400000000)).toBe('3,4 tỷ')
  })
})

describe('dates in Vietnam', () => {
  it('a UTC timestamp late in the evening is the next day in Hà Nội', () => {
    expect(formatVnDate('2026-11-06T18:30:00Z')).toBe('07/11/2026')
    expect(formatVnDateTime('2026-11-06T18:30:00Z')).toBe('07/11/2026 01:30')
  })
  it('a date key stays its day', () => expect(formatVnDate('2026-11-07')).toBe('07/11/2026'))
  it('parses dd/mm/yyyy and rejects 31/02', () => {
    expect(toDateKey(parseVnDate('7/11/26')!)).toBe('2026-11-07')
    expect(parseVnDate('31/02/2026')).toBeNull()
  })
  it("today's key is Vietnam's day", () => expect(vnTodayKey(new Date('2026-11-06T17:00:00Z'))).toBe('2026-11-07'))
})

describe('search without accent marks', () => {
  it('folds Vietnamese', () => expect(fold('Áo khoác Hà Nội')).toBe('ao khoac ha noi'))
  it('every word must match', () => {
    expect(matches('ao ha', 'Áo khoác Hà Nội', 'SKU-001')).toBe(true)
    expect(matches('ao quan', 'Áo khoác Hà Nội')).toBe(false)
  })
})
