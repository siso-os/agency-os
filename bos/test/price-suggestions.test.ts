// Pure unit tests for the unified price-suggestion engine (cost/margin floor + rival quotes).
import { describe, expect, it } from 'vitest'
import {
  buildPriceSuggestionQueue,
  computeGapBps,
  computeGrossMarginBps,
  computeMarginFloor,
  suggestPrice,
  summarizeRivals,
  type SuggestionInput,
} from '../workspace/src/prices/suggest.ts'

const NOW = Date.UTC(2026, 11, 1, 9, 0, 0)

const baseInput = (over: Partial<SuggestionInput> = {}): SuggestionInput => ({
  row: 'sku-1',
  table: 'goods',
  name: 'Ceramic Kettle 1.5L',
  code: 'KT-150',
  currency: 'VND',
  currentPrice: 500_000,
  cost: 350_000,
  floorBps: 2000, // 20% markup over cost -> floor = 420_000
  floorSource: 'category',
  staticFloor: null,
  rivals: [],
  ...over,
})

describe('price-suggestion integer math helpers', () => {
  it('computes exact ceiling margin floors without floating-point drift', () => {
    // 100_001 * 1.15 = 115_001.15 -> ceiling = 115_002
    expect(computeMarginFloor(100_001, 1500)).toBe(115_002)
    // Exact boundary: 100_000 * 1.15 = 115_000 (no over-rounding)
    expect(computeMarginFloor(100_000, 1500)).toBe(115_000)
    // Large VND amount: 99_999_999 * (10000 + 3333) / 10000 = 133_329_998.6667 -> ceil = 133_329_999
    expect(computeMarginFloor(99_999_999, 3333)).toBe(133_329_999)
    // 0% floor returns cost unchanged
    expect(computeMarginFloor(250_000, 0)).toBe(250_000)
  })

  it('computes exact gross margin bps and rival gap bps', () => {
    // (500_000 - 350_000) / 500_000 = 30% = 3000 bps
    expect(computeGrossMarginBps(500_000, 350_000)).toBe(3000)
    // Below cost: (300_000 - 350_000) / 300_000 = -16.67% -> -1667 bps
    expect(computeGrossMarginBps(300_000, 350_000)).toBe(-1667)
    expect(computeGrossMarginBps(500_000, null)).toBeNull()
    expect(computeGapBps(550_000, 500_000)).toBe(1000)
    expect(computeGapBps(450_000, 500_000)).toBe(-1000)
  })

  it('deduplicates rival shops by newest timestamp, rejects outliers, and computes exact integer median', () => {
    const summary = summarizeRivals([
      { shop: 'www.Alpha.example', cents: 490_000, currency: 'VND', at: NOW - 1000 },
      { shop: 'alpha.example', cents: 480_000, currency: 'VND', at: NOW }, // newer replaces 490_000
      { shop: 'beta.example', cents: 500_000, currency: 'VND', at: NOW - 500 },
      { shop: 'gamma.example', cents: 520_000, currency: 'VND', at: NOW - 200 },
      { shop: 'spam.example', cents: 90_000, currency: 'VND', at: NOW }, // outlier (>= 50% below median)
      { shop: 'foreign.example', cents: 20, currency: 'USD', at: NOW }, // wrong currency ignored
    ], 'VND')
    expect(summary).toEqual({
      count: 3,
      min: 480_000,
      minShop: 'alpha.example',
      median: 500_000,
      max: 520_000,
      latestAt: NOW,
    })

    // Even count median uses exact integer half-up: (101 + 102) / 2 -> 102
    const even = summarizeRivals([
      { shop: 'a.example', cents: 101, currency: 'EUR', at: NOW },
      { shop: 'b.example', cents: 102, currency: 'EUR', at: NOW },
    ], 'EUR')
    expect(even.median).toBe(102)
  })
})

describe('suggestPrice signals and invariants', () => {
  it('flags below_margin_floor and recommends raising to exact ceiling floor', () => {
    const s = suggestPrice(baseInput({
      cost: 100_001,
      floorBps: 1500, // floor = 115_002
      currentPrice: 112_000,
    }))
    expect(s).not.toBeNull()
    expect(s!.reason).toBe('below_margin_floor')
    expect(s!.action).toBe('raise_to_floor')
    expect(s!.marginFloor).toBe(115_002)
    expect(s!.floorPrice).toBe(115_002)
    expect(s!.suggestedPrice).toBe(115_002)
    expect(s!.deltaMinor).toBe(3_002)
    expect(Number.isSafeInteger(s!.suggestedPrice)).toBe(true)
  })

  it('respects higher staticFloor over marginFloor', () => {
    const s = suggestPrice(baseInput({
      cost: 100_000,
      floorBps: 1500, // marginFloor = 115_000
      staticFloor: 130_000,
      currentPrice: 125_000,
    }))
    expect(s).toMatchObject({
      reason: 'below_margin_floor',
      marginFloor: 115_000,
      floorPrice: 130_000,
      suggestedPrice: 130_000,
      deltaMinor: 5_000,
    })
  })

  it('flags overpriced_vs_rival when exceeding lowest rival by > 5% and clamps undercut to >= floor', () => {
    // cost=350_000, floor=420_000, rivalMin=421_000, current=500_000 (+18.76% vs rival)
    const exactMatch = suggestPrice(baseInput({
      currentPrice: 500_000,
      rivals: [
        { shop: 'r1.example', cents: 421_000, currency: 'VND', at: NOW },
        { shop: 'r2.example', cents: 460_000, currency: 'VND', at: NOW },
      ],
    }))
    expect(exactMatch).toMatchObject({
      reason: 'overpriced_vs_rival',
      action: 'match_rival',
      floorPrice: 420_000,
      rivalMin: 421_000,
      rivalCount: 2,
      suggestedPrice: 421_000,
      deltaMinor: -79_000,
    })

    // With undercutMinor=5_000: 421_000 - 5_000 = 416_000 -> MUST clamp up to floorPrice 420_000!
    const clamped = suggestPrice(baseInput({
      currentPrice: 500_000,
      rivals: [{ shop: 'r1.example', cents: 421_000, currency: 'VND', at: NOW }],
    }), { undercutMinor: 5_000 })
    expect(clamped).toMatchObject({
      reason: 'overpriced_vs_rival',
      suggestedPrice: 420_000,
      floorPrice: 420_000,
    })
    expect(clamped!.suggestedPrice!).toBeGreaterThanOrEqual(clamped!.floorPrice!)
  })

  it('flags rival_below_floor (hold_floor) and NEVER recommends selling below floor', () => {
    // cost=350_000, floor=420_000, rivalMin=390_000 (< floor!), current=450_000
    const s = suggestPrice(baseInput({
      currentPrice: 450_000,
      rivals: [{ shop: 'discounter.example', cents: 390_000, currency: 'VND', at: NOW }],
    }))
    expect(s).toMatchObject({
      reason: 'rival_below_floor',
      action: 'hold_floor',
      rivalBelowFloor: true,
      floorPrice: 420_000,
      rivalMin: 390_000,
      suggestedPrice: 420_000,
    })
    expect(s!.suggestedPrice!).toBeGreaterThanOrEqual(s!.floorPrice!)
    expect(s!.suggestedPrice!).not.toBe(390_000)
  })

  it('flags missing_cost when cost is null without ever fabricating 0 cost', () => {
    const withPrice = suggestPrice(baseInput({
      cost: null,
      currentPrice: 500_000,
      rivals: [{ shop: 'r1.example', cents: 480_000, currency: 'VND', at: NOW }],
    }))
    expect(withPrice).toMatchObject({
      reason: 'missing_cost',
      action: 'review_cost',
      cost: null,
      marginFloor: null,
      currentMarginBps: null,
      suggestedPrice: null,
      deltaMinor: null,
      rivalMin: 480_000,
    })

    // Missing cost with only rival quote and no sell price still flags missing_cost
    const rivalOnly = suggestPrice(baseInput({
      cost: null,
      currentPrice: null,
      rivals: [{ shop: 'r1.example', cents: 480_000, currency: 'VND', at: NOW }],
    }))
    expect(rivalOnly?.reason).toBe('missing_cost')
    expect(rivalOnly?.cost).toBeNull()

    // No cost, no price, no rivals -> ignored
    expect(suggestPrice(baseInput({ cost: null, currentPrice: null, rivals: [] }))).toBeNull()
  })

  it('flags underpriced_vs_rival when well below all rivals with healthy margin', () => {
    // cost=350_000, floor=420_000, current=430_000, rivalMin=550_000 (we are 21.8% below rivalMin > 10%)
    const s = suggestPrice(baseInput({
      currentPrice: 430_000,
      rivals: [
        { shop: 'r1.example', cents: 550_000, currency: 'VND', at: NOW },
        { shop: 'r2.example', cents: 580_000, currency: 'VND', at: NOW },
      ],
    }))
    expect(s).toMatchObject({
      reason: 'underpriced_vs_rival',
      action: 'raise_toward_rival',
      suggestedPrice: 550_000,
      deltaMinor: 120_000,
    })
  })

  it('supports custom floorBpsOverride and omits healthy aligned SKUs', () => {
    // At default 20% floor (420_000), price=450_000 vs rival=440_000 (+2.27% <= 5%) is healthy -> null
    const aligned = baseInput({
      currentPrice: 450_000,
      rivals: [{ shop: 'r1.example', cents: 440_000, currency: 'VND', at: NOW }],
    })
    expect(suggestPrice(aligned)).toBeNull()

    // With custom floorBpsOverride=3500 (35% -> floor=472_500), same SKU becomes below_margin_floor!
    const custom = suggestPrice(aligned, { floorBpsOverride: 3500 })
    expect(custom).toMatchObject({
      reason: 'below_margin_floor',
      floorSource: 'custom',
      floorBps: 3500,
      floorPrice: 472_500,
      suggestedPrice: 472_500,
    })
  })

  it('sorts queue deterministically by priority then absolute delta and aggregates reason counts', () => {
    const queue = buildPriceSuggestionQueue([
      baseInput({ row: 'u1', name: 'Underpriced', currentPrice: 430_000, rivals: [{ shop: 'a.example', cents: 550_000, currency: 'VND', at: NOW }] }),
      baseInput({ row: 'm1', name: 'No Cost', cost: null, currentPrice: 400_000 }),
      baseInput({ row: 'o1', name: 'Overpriced', currentPrice: 520_000, rivals: [{ shop: 'a.example', cents: 450_000, currency: 'VND', at: NOW }] }),
      baseInput({ row: 'r1', name: 'Rival Under Floor', currentPrice: 460_000, rivals: [{ shop: 'a.example', cents: 380_000, currency: 'VND', at: NOW }] }),
      baseInput({ row: 'b1', name: 'Below Floor', currentPrice: 390_000 }),
      baseInput({ row: 'ok', name: 'Aligned', currentPrice: 445_000, rivals: [{ shop: 'a.example', cents: 440_000, currency: 'VND', at: NOW }] }),
    ])
    expect(queue.items.map((i) => i.reason)).toEqual([
      'below_margin_floor',
      'rival_below_floor',
      'overpriced_vs_rival',
      'missing_cost',
      'underpriced_vs_rival',
    ])
    expect(queue.summary).toEqual({
      total: 5,
      byReason: {
        below_margin_floor: 1,
        rival_below_floor: 1,
        overpriced_vs_rival: 1,
        missing_cost: 1,
        underpriced_vs_rival: 1,
      },
    })
  })
})
