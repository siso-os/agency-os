// origin: siso build. Exact decimal-to-minor-unit deposit parsing and preset splits (no binary float drift).
import { describe, expect, it } from 'vitest'
import { depositParts, parseCostMinor } from '../workspace/src/outside/wants.tsx'

describe('outside/wants deposit money math', () => {
  it('converts decimal inputs to exact integer minor units without float64 drift', () => {
    expect(parseCostMinor('19.99', 2, 'en-GB')).toBe(1999)
    expect(parseCostMinor('1.005', 2, 'en-GB')).toBe(101)
    expect(parseCostMinor('35.855', 2, 'en-GB')).toBe(3586)
    expect(parseCostMinor('1.250', 3, 'en-GB')).toBe(1250)
    expect(parseCostMinor('50000', 0, 'en-GB')).toBe(50000)
    expect(parseCostMinor('50.000', 0, 'vi-VN')).toBe(50000)
    expect(parseCostMinor('1,005', 2, 'vi-VN')).toBe(101)
    expect(parseCostMinor('35,855', 2, 'vi-VN')).toBe(3586)
    expect(parseCostMinor('', 2, 'en-GB')).toBeUndefined()
    expect(parseCostMinor('0', 2, 'en-GB')).toBeUndefined()
    expect(parseCostMinor('-5', 2, 'en-GB')).toBeUndefined()
    expect(parseCostMinor('0.004', 2, 'en-GB')).toBeUndefined()
    expect(parseCostMinor('abc', 2, 'en-GB')).toBeUndefined()
  })

  it('computes 20%, 50%, and 100% deposit presets in exact integer minor units', () => {
    expect(depositParts(1000)).toEqual([200, 500, 1000])
    expect(depositParts(1005)).toEqual([201, 503, 1005])
    expect(depositParts(1999)).toEqual([400, 1000, 1999])
  })
})
