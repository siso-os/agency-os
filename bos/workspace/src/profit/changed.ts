// origin: a partner's rules, taken over and set on the box. Why profit moved between two periods — across this period, the one before, and a year earlier —
// split into six parts (price, number sold, cost, mix, returns, spending) that add up to the exact minor unit, plus the top channel × brand drivers.
// An unknown cost stays unknown and is named; it is never counted as zero profit or full profit. Pure.
import type { Channel } from '../order-rules/sales.ts'
import { round3 } from '../stock/lots.ts'
import type { Fact } from './earned.ts'
import { isIn, type Span } from './period.ts'
import { during, totalsOf, type Piece, type Pieces } from './statement.ts'

/** `cents × num ÷ den` in whole minor units, half away from zero. Quantities are scaled to thousandths. */
function part(cents: number, num: number, den: number): number {
  const a = BigInt(cents) * BigInt(Math.round(num * 1000))
  const c = BigInt(Math.round(den * 1000))
  if (!c) return 0
  const less = (a < 0n) !== (c < 0n)
  const x = a < 0n ? -a : a
  const y = c < 0n ? -c : c
  const n = Number((2n * x + y) / (2n * y))
  return less ? 0 - n : n
}

const add = <T,>(list: readonly T[], of: (one: T) => number) => list.reduce((n, one) => n + of(one), 0)

export interface UnknownItem { key: string; words: string; channel: Channel; cents: number; back?: true }
export interface UnknownPeriod { cents: number; count: number; items: UnknownItem[] }

export interface SpendDriver {
  id: string
  part: 'spend' | 'worn' | 'more' | 'parted' | 'till'
  cost?: string
  now: number
  was: number
  delta: number
}

export interface CellDriver {
  channel: Channel
  brand: string
  now: number
  was: number
  delta: number
  pct: number | null
  top?: { key: string; name: string; delta: number; share: number; mostly: boolean }
}

export interface Drivers {
  totalNow: number
  totalWas: number
  totalDelta: number
  items: CellDriver[]
  restDelta: number
  restCount: number
  /** `sum(items.delta) + restDelta === totalDelta`. */
  exact: boolean
}

export interface ProfitParts {
  price: number
  number: number
  cost: number
  mix: number
  returns: number
  spending: number
}

export interface ProfitBridge {
  now: number
  was: number
  delta: number
  parts: ProfitParts
  costDetail: { unitCost: number; stockLoss: number }
  returnsDetail: { revenue: number; cost: number }
  spendingDetail: SpendDriver[]
  /** Top non-overlapping channel × brand cells driving known-cost gross profit change. */
  salesDrivers: Drivers
  /** Top non-overlapping channel × brand cells driving net revenue change (known + unknown). */
  revenueDrivers: Drivers
  /** Proof that all six parts add up to `delta` to the exact minor unit. */
  exact: boolean
  qty: { now: number; was: number }
  knownSales: { nowNet: number; wasNet: number; nowGross: number; wasGross: number }
}

export interface Changed {
  profit: { now: number; before: number; ago: number }
  net: { now: number; before: number; ago: number }
  gross: { now: number; before: number; ago: number }
  spending: { now: number; before: number; ago: number }
  vsBefore: ProfitBridge
  vsAgo: ProfitBridge
  unknown: { now: UnknownPeriod; before: UnknownPeriod; ago: UnknownPeriod }
  any: [boolean, boolean, boolean]
}

export interface ChangedOptions {
  brandOf?: (fact: Fact) => string
  nameOf?: (fact: Fact) => string
  topCells?: number
}

const DEFAULT_TOP = 5

const itemKeyOf = (fact: Fact) => fact.row ?? `~${fact.words.trim()}`

function unknownIn(facts: readonly Fact[]): UnknownPeriod {
  const blind = facts.filter((one) => one.blind)
  const items: UnknownItem[] = blind.map((one) => ({
    key: one.key,
    words: one.words,
    channel: one.channel,
    cents: one.net,
    ...(one.back ? { back: true as const } : {}),
  }))
  return { cents: add(blind, (one) => one.net), count: blind.length, items }
}

function pctChange(now: number, was: number): number | null {
  if (!was) return null
  return Math.round(((now - was) / Math.abs(was)) * 1000) / 10
}

function cellDriversOf(
  nowFacts: readonly Fact[],
  wasFacts: readonly Fact[],
  valueOfFact: (fact: Fact) => number,
  brandOf: (fact: Fact) => string,
  nameOf: (fact: Fact) => string,
  topN: number,
): Drivers {
  type Prod = { key: string; name: string; now: number; was: number }
  type Cell = { channel: Channel; brand: string; now: number; was: number; prods: Map<string, Prod> }
  const cells = new Map<string, Cell>()
  const feed = (facts: readonly Fact[], side: 'now' | 'was') => {
    for (const one of facts) {
      const val = valueOfFact(one)
      if (!val) continue
      const brand = brandOf(one)
      const ck = `${one.channel}|${brand}`
      let cell = cells.get(ck)
      if (!cell) {
        cell = { channel: one.channel, brand, now: 0, was: 0, prods: new Map() }
        cells.set(ck, cell)
      }
      cell[side] += val
      const pk = itemKeyOf(one)
      let prod = cell.prods.get(pk)
      if (!prod) {
        prod = { key: pk, name: nameOf(one) || one.words, now: 0, was: 0 }
        cell.prods.set(pk, prod)
      }
      prod[side] += val
    }
  }
  feed(nowFacts, 'now')
  feed(wasFacts, 'was')

  const totalNow = add([...cells.values()], (one) => one.now)
  const totalWas = add([...cells.values()], (one) => one.was)
  const totalDelta = totalNow - totalWas

  const moved = [...cells.values()]
    .map((cell) => ({ cell, delta: cell.now - cell.was }))
    .filter((one) => one.delta !== 0)
    .sort((a, z) => Math.abs(z.delta) - Math.abs(a.delta) || `${a.cell.channel}|${a.cell.brand}`.localeCompare(`${z.cell.channel}|${z.cell.brand}`))

  const top = moved.slice(0, topN)
  const items: CellDriver[] = top.map(({ cell, delta }) => {
    const sameSign = [...cell.prods.values()]
      .map((p) => ({ ...p, delta: p.now - p.was }))
      .filter((p) => Math.sign(p.delta) === Math.sign(delta))
      .sort((a, z) => Math.abs(z.delta) - Math.abs(a.delta) || a.key.localeCompare(z.key))
    const best = sameSign[0]
    const share = best ? Math.round((best.delta / delta) * 1000) / 1000 : 0
    return {
      channel: cell.channel,
      brand: cell.brand,
      now: cell.now,
      was: cell.was,
      delta,
      pct: pctChange(cell.now, cell.was),
      ...(best ? { top: { key: best.key, name: best.name, delta: best.delta, share, mostly: share >= 0.5 } } : {}),
    }
  })

  const restDelta = add(moved.slice(topN), (one) => one.delta)
  const exact = add(items, (one) => one.delta) + restDelta === totalDelta
  return { totalNow, totalWas, totalDelta, items, restDelta, restCount: moved.length - top.length, exact }
}

const OTHER_PARTS = ['worn', 'more', 'parted', 'till'] as const

function spendingDriversOf(nowPieces: readonly Piece[], wasPieces: readonly Piece[]): SpendDriver[] {
  const by = new Map<string, SpendDriver>()
  const feed = (list: readonly Piece[], side: 'now' | 'was') => {
    for (const one of list) {
      if (one.part === 'spend') {
        const key = `spend:${one.top ?? 'loose'}`
        const had = by.get(key) ?? { id: key, part: 'spend' as const, cost: one.top ?? 'loose', now: 0, was: 0, delta: 0 }
        had[side] += one.cents
        by.set(key, had)
      } else if ((OTHER_PARTS as readonly string[]).includes(one.part)) {
        const partName = one.part as SpendDriver['part']
        const had = by.get(partName) ?? { id: partName, part: partName, now: 0, was: 0, delta: 0 }
        had[side] += one.cents
        by.set(partName, had)
      }
    }
  }
  feed(nowPieces, 'now')
  feed(wasPieces, 'was')
  return [...by.values()]
    .map((one) => ({ ...one, delta: one.now - one.was }))
    .filter((one) => one.delta !== 0)
    .sort((a, z) => Math.abs(z.delta) - Math.abs(a.delta) || a.id.localeCompare(z.id))
}

/**
 * Exact additive profit bridge between two periods:
 *   profit_now - profit_was === price + number + cost + mix + returns + spending
 *
 * Unknown-cost sales (`fact.blind`) are excluded from all six parts (never counted as zero profit or full profit).
 */
export function bridgePeriods(
  nowPieces: readonly Piece[],
  wasPieces: readonly Piece[],
  nowFacts: readonly Fact[],
  wasFacts: readonly Fact[],
  options: ChangedOptions = {},
): ProfitBridge {
  const brandOf = options.brandOf ?? (() => '')
  const nameOf = options.nameOf ?? ((fact: Fact) => fact.words)
  const topN = options.topCells ?? DEFAULT_TOP

  const nowTotal = totalsOf(nowPieces).profit
  const wasTotal = totalsOf(wasPieces).profit
  const delta = nowTotal - wasTotal

  // 1. Known-cost sales (non-return, cost known) bucketed by channel × item
  type Bucket = { q0: number; r0: number; c0: number; q1: number; r1: number; c1: number }
  const buckets = new Map<string, Bucket>()
  const feedSale = (facts: readonly Fact[], side: 0 | 1) => {
    for (const one of facts) {
      if (one.back || one.blind) continue
      const key = `${one.channel}\0${itemKeyOf(one)}`
      let b = buckets.get(key)
      if (!b) {
        b = { q0: 0, r0: 0, c0: 0, q1: 0, r1: 0, c1: 0 }
        buckets.set(key, b)
      }
      if (side === 0) {
        b.q0 = round3(b.q0 + one.n)
        b.r0 += one.net
        b.c0 += one.cost ?? 0
      } else {
        b.q1 = round3(b.q1 + one.n)
        b.r1 += one.net
        b.c1 += one.cost ?? 0
      }
    }
  }
  feedSale(wasFacts, 0)
  feedSale(nowFacts, 1)

  let q0 = 0, r0 = 0, c0 = 0, q1 = 0, r1 = 0, c1 = 0
  for (const b of buckets.values()) {
    q0 = round3(q0 + b.q0); r0 += b.r0; c0 += b.c0
    q1 = round3(q1 + b.q1); r1 += b.r1; c1 += b.c1
  }
  const g0 = r0 - c0
  const g1 = r1 - c1

  let numberPart = 0
  let mixPart = 0
  let pricePart = 0
  let unitCostPart = 0

  if (q0 > 0) {
    const gEven = part(g0, q1, q0)
    numberPart = gEven - g0
    let sumRHat = 0
    let sumCHat = 0
    for (const b of buckets.values()) {
      if (b.q1 <= 0) continue
      if (b.q0 > 0) {
        sumRHat += part(b.r0, b.q1, b.q0)
        sumCHat += part(b.c0, b.q1, b.q0)
      } else {
        // New item/channel in this period: no prior price/cost to compare, enters cleanly as mix.
        sumRHat += b.r1
        sumCHat += b.c1
      }
    }
    const gMix = sumRHat - sumCHat
    mixPart = gMix - gEven
    pricePart = r1 - sumRHat
    unitCostPart = sumCHat - c1
  } else {
    // No known-cost sales in the baseline period: all known-cost sales gross profit comes from new volume.
    numberPart = g1 - g0
  }

  // 2. Returns (known-cost only; blind returns stay in unknown)
  const retOf = (facts: readonly Fact[]) => {
    let rev = 0, cost = 0
    for (const one of facts) {
      if (!one.back || one.blind) continue
      rev += one.net
      cost -= one.cost ?? 0
    }
    return { rev, cost, total: rev + cost }
  }
  const retNow = retOf(nowFacts)
  const retWas = retOf(wasFacts)
  const returnsDetail = { revenue: retNow.rev - retWas.rev, cost: retNow.cost - retWas.cost }
  const returnsPart = returnsDetail.revenue + returnsDetail.cost

  // 3. Stock losses, count differences, cost fixes and made-work adjustments (all non-fact gross pieces)
  const stockAdjOf = (list: readonly Piece[]) =>
    add(list, (one) => (one.key.startsWith('lost/') ? one.cents : 0))
  const stockLoss = stockAdjOf(nowPieces) - stockAdjOf(wasPieces)
  const costPart = unitCostPart + stockLoss

  // 4. Spending and other non-sales profit items (expenses, asset wear, disposals, other income, till)
  const spendingDetail = spendingDriversOf(nowPieces, wasPieces)
  const spendingPart = add(spendingDetail, (one) => one.delta)

  const parts: ProfitParts = {
    price: pricePart,
    number: numberPart,
    cost: costPart,
    mix: mixPart,
    returns: returnsPart,
    spending: spendingPart,
  }
  const exact = parts.price + parts.number + parts.cost + parts.mix + parts.returns + parts.spending === delta

  const knownNow = nowFacts.filter((one) => !one.blind)
  const knownWas = wasFacts.filter((one) => !one.blind)
  const salesDrivers = cellDriversOf(knownNow, knownWas, (one) => one.net - (one.cost ?? 0), brandOf, nameOf, topN)
  const revenueDrivers = cellDriversOf(nowFacts, wasFacts, (one) => one.net, brandOf, nameOf, topN)

  return {
    now: nowTotal,
    was: wasTotal,
    delta,
    parts,
    costDetail: { unitCost: unitCostPart, stockLoss },
    returnsDetail,
    spendingDetail,
    salesDrivers,
    revenueDrivers,
    exact,
    qty: { now: q1, was: q0 },
    knownSales: { nowNet: r1, wasNet: r0, nowGross: g1, wasGross: g0 },
  }
}

/**
 * Full three-period "What changed" analysis: this period vs the period before and vs the same period a year earlier.
 */
export function changedOf(
  { pieces, earned }: Pick<Pieces, 'pieces' | 'earned'>,
  spans: { now: Span; before: Span; ago: Span },
  options: ChangedOptions = {},
): Changed {
  const nowP = during(pieces, spans.now)
  const wasP = during(pieces, spans.before)
  const agoP = during(pieces, spans.ago)

  const inSpan = (span: Span) => earned.facts.filter((one) => isIn(span, one.day))
  const nowF = inSpan(spans.now)
  const wasF = inSpan(spans.before)
  const agoF = inSpan(spans.ago)

  const tNow = totalsOf(nowP)
  const tWas = totalsOf(wasP)
  const tAgo = totalsOf(agoP)

  const nonGoods = (list: readonly Piece[]) =>
    add(list, (one) => (one.part === 'spend' || (OTHER_PARTS as readonly string[]).includes(one.part) ? one.cents : 0))

  return {
    profit: { now: tNow.profit, before: tWas.profit, ago: tAgo.profit },
    net: { now: tNow.net, before: tWas.net, ago: tAgo.net },
    gross: { now: tNow.gross, before: tWas.gross, ago: tAgo.gross },
    spending: { now: nonGoods(nowP), before: nonGoods(wasP), ago: nonGoods(agoP) },
    vsBefore: bridgePeriods(nowP, wasP, nowF, wasF, options),
    vsAgo: bridgePeriods(nowP, agoP, nowF, agoF, options),
    unknown: { now: unknownIn(nowF), before: unknownIn(wasF), ago: unknownIn(agoF) },
    any: [nowP.length > 0, wasP.length > 0, agoP.length > 0],
  }
}
