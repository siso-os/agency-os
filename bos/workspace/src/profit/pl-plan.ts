// origin: a partner's rules, taken over and set on the box. Full P&L plan against actual for a month, quarter or year:
// revenue (company or sum of channels) + planned COGS % + approved expense budgets, prorated to-date for a running month,
// exact additive variance parts on every line, and an append-only gap reason log. Unknown-cost sales stay unknown and named. Pure except writes.
import type { Box } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import type { PlanReason, SalesPlan } from '../base/model.ts'
import { CHANNELS, type Channel } from '../order-rules/sales.ts'
import type { Here } from './earned.ts'
import { isIn, monthOn, monthsIn, periodOf, type Period } from './period.ts'
import { during, totalsOf, type Piece, type Pieces } from './statement.ts'

/** `cents × num ÷ den` in whole minor units, half away from zero. */
export function part(cents: number, num: number, den: number): number {
  const a = BigInt(cents) * BigInt(num)
  const c = BigInt(den)
  if (!c) return 0
  const less = (a < 0n) !== (c < 0n)
  const x = a < 0n ? -a : a
  const y = c < 0n ? -c : c
  const n = Number((2n * x + y) / (2n * y))
  return less ? 0 - n : n
}

const add = <T,>(list: readonly T[], of: (one: T) => number) => list.reduce((n, one) => n + of(one), 0)
const OTHER_PARTS = new Set(['worn', 'parted', 'more', 'till'])
export const plPlanId = (periodId: string, channel?: string) => `${periodId} ${channel ?? ''}`

export interface PlPlanPart {
  key: string
  /** Optional channel id, cost id, or statement line id for label lookup. */
  ref?: string
  kind: 'channel' | 'cogs_rev' | 'cogs_rate' | 'cost' | 'line'
  plan: number | null
  actual: number
  /** Exact additive contribution to the parent line's `diff`. */
  delta: number
  /** For `cogs_rate`: period planned and actual COGS basis points (recomputed across multi-month periods, never summed). */
  bps?: { plan: number; actual: number }
}

export interface PlPlanLine {
  id: string
  /** Top cost id for `spend:<top>` rows. */
  top?: string
  isTotal?: boolean
  /** True for cost/return lines where actual <= plan is favourable. */
  lessIsGood: boolean
  /** Full period plan (sum of planned months, or null if no month has a plan for this line). */
  plan: number | null
  /** To-date prorated plan over compared months (past whole, running by days gone, future excluded). */
  planToDate: number | null
  /** Full period actual (positive magnitude for cost lines, signed for profit lines). */
  actual: number
  /** Actual over the compared months that have a plan for this line. */
  actualCompared: number
  /** `actualCompared - planToDate`, or null when no compared month has a plan. */
  diff: number | null
  /** Percentage of `planToDate` reached (1 decimal), or null when `planToDate` is null or 0. */
  pct: number | null
  /** Whether `diff` is favourable (`lessIsGood ? diff <= 0 : diff >= 0`). */
  good: boolean | null
  /** Exact additive parts whose `delta` values sum to `diff` to the minor unit. */
  why: PlPlanPart[]
  /** Latest non-empty written reason for this line's gap, if any. */
  reason?: PlanReason
  /** Full append-only reason history for this line, oldest first. */
  reasonHistory: PlanReason[]
}

export interface PlPendingAsk {
  id: string
  month: string
  channel?: Channel
  cents?: number
  cogsBps?: number
  by: string
  at: number
  why?: string
}

export interface PlPlan {
  period: Period
  lines: PlPlanLine[]
  /** Months in the period that have a pending revenue or COGS% proposal awaiting owner approval. */
  pending: PlPendingAsk[]
  /** Unknown-cost sales in the period — kept out of gross profit and named explicitly. */
  unknown: { cents: number; count: number; items: { key: string; words: string; cents: number }[] }
  /** True if at least one line in the period has a plan. */
  hasPlan: boolean
  /** Exact check: every line with a non-null `diff` and non-empty `why` satisfies `sum(why.delta) === diff`. */
  exact: boolean
}

interface MonthData {
  month: string
  status: 'past' | 'runs' | 'ahead'
  gone: number
  days: number
  /** Full-month values (unprorated). */
  revPlan: number | null
  channelPlans: Map<Channel, number> | null
  cogsBps: number | null
  /** Approved budgets grouped by top category -> leaf cost id -> cents. */
  budgets: Map<string, Map<string, number>>
  /** Actuals for this month. */
  actualSold: number
  actualBack: number
  actualBlind: number
  actualKnownNet: number
  actualCost: number
  actualGross: number
  actualSpendByTop: Map<string, Map<string, number>>
  actualSpendTotal: number
  actualOther: number
  actualProfit: number
  actualByChannel: Map<Channel, number>
}

function readMonth(here: Here, pieces: Pieces, month: string, today: string): MonthData {
  const span = periodOf(month)!
  const days = Number(span.until.slice(8, 10))
  const todayMonth = today.slice(0, 7)
  const status: MonthData['status'] = month < todayMonth ? 'past' : month > todayMonth ? 'ahead' : 'runs'
  const gone = status === 'past' ? days : status === 'ahead' ? 0 : Math.min(days, Number(today.slice(8, 10)))

  const company = here.one('plan', plPlanId(month, undefined))
  const channelMap = new Map<Channel, number>()
  for (const ch of CHANNELS) {
    const row = here.one('plan', plPlanId(month, ch))
    if (row && row.cents > 0) channelMap.set(ch, row.cents)
  }
  const hasCompanyRev = company && company.cents > 0
  const revPlan = hasCompanyRev ? company.cents : channelMap.size ? add([...channelMap.values()], (v) => v) : null
  const channelPlans = !hasCompanyRev && channelMap.size ? channelMap : null
  const cogsBps = company?.cogsBps !== undefined ? company.cogsBps : null

  const budgets = new Map<string, Map<string, number>>()
  for (const b of here.all('budget')) {
    if (b.month !== month || b.cents === undefined || b.cents <= 0) continue
    const place = pieces.costs.of(pieces.costs.name(b.cost), `${month}-01`)
    if (place.aside) continue
    const topMap = budgets.get(place.top) ?? new Map<string, number>()
    topMap.set(b.cost, (topMap.get(b.cost) ?? 0) + b.cents)
    budgets.set(place.top, topMap)
  }

  const mPieces = during(pieces.pieces, span)
  const totals = totalsOf(mPieces)
  const byPart = (p: Piece['part']) => add(mPieces, (one) => (one.part === p ? one.cents : 0))
  const actualSold = byPart('sold')
  const actualBack = -byPart('back')
  const actualBlind = -byPart('blind')
  const actualKnownNet = actualSold - actualBack - actualBlind
  const actualCost = -(byPart('cost') + byPart('lost'))
  const actualGross = totals.gross // === actualKnownNet - actualCost
  const actualSpendTotal = -totals.spent
  const actualOther = -add(mPieces, (one) => (OTHER_PARTS.has(one.part) ? one.cents : 0))
  const actualProfit = totals.profit // === actualGross - actualSpendTotal - actualOther

  const actualSpendByTop = new Map<string, Map<string, number>>()
  for (const one of mPieces) {
    if (one.part !== 'spend') continue
    const top = one.top ?? 'loose'
    const costId = one.cost ?? top
    const topMap = actualSpendByTop.get(top) ?? new Map<string, number>()
    topMap.set(costId, (topMap.get(costId) ?? 0) + -one.cents)
    actualSpendByTop.set(top, topMap)
  }

  const actualByChannel = new Map<Channel, number>()
  for (const f of pieces.earned.facts) {
    if (!isIn(span, f.day) || f.back) continue
    actualByChannel.set(f.channel, (actualByChannel.get(f.channel) ?? 0) + f.net)
  }

  return {
    month, status, gone, days, revPlan, channelPlans, cogsBps, budgets,
    actualSold, actualBack, actualBlind, actualKnownNet, actualCost, actualGross,
    actualSpendByTop, actualSpendTotal, actualOther, actualProfit, actualByChannel,
  }
}

interface ComputedMonth {
  plan: Record<string, number | null>
  actual: Record<string, number>
  why: Record<string, PlPlanPart[]>
  knownNet: number
}

function computeMonth(m: MonthData, tops: readonly string[], prorate: boolean): ComputedMonth {
  const scale = (cents: number) => (prorate && m.status === 'runs' ? part(cents, m.gone, m.days) : cents)

  let channelPlans: Map<Channel, number> | null = null
  let revPlan: number | null = null
  if (m.channelPlans) {
    channelPlans = new Map()
    let sum = 0
    for (const [ch, cents] of m.channelPlans) {
      const s = scale(cents)
      channelPlans.set(ch, s)
      sum += s
    }
    revPlan = sum
  } else if (m.revPlan !== null) {
    revPlan = scale(m.revPlan)
  }

  const plan: Record<string, number | null> = {}
  const actual: Record<string, number> = {}
  const why: Record<string, PlPlanPart[]> = {}

  plan.sold = revPlan
  plan.back = null
  plan.net = revPlan
  plan.cost = revPlan !== null && m.cogsBps !== null ? part(revPlan, m.cogsBps, 10_000) : null
  plan.gross = plan.net !== null && plan.cost !== null ? plan.net - plan.cost : null

  const scaledBudgets = new Map<string, Map<string, number>>()
  let anySpendPlan = false
  let spendPlanSum = 0
  for (const top of tops) {
    const raw = m.budgets.get(top)
    if (raw && raw.size) {
      const scaled = new Map<string, number>()
      let topSum = 0
      for (const [cId, cents] of raw) {
        const s = scale(cents)
        scaled.set(cId, s)
        topSum += s
      }
      scaledBudgets.set(top, scaled)
      plan[`spend:${top}`] = topSum
      spendPlanSum += topSum
      anySpendPlan = true
    } else {
      plan[`spend:${top}`] = null
    }
  }
  plan.spend = anySpendPlan ? spendPlanSum : null
  plan.other = null
  plan.profit = plan.gross !== null ? plan.gross - (plan.spend ?? 0) : null

  actual.sold = m.actualSold
  actual.back = m.actualBack
  actual.net = m.actualSold - m.actualBack
  actual.cost = m.actualCost
  actual.gross = m.actualGross
  for (const top of tops) {
    const tMap = m.actualSpendByTop.get(top)
    actual[`spend:${top}`] = tMap ? add([...tMap.values()], (v) => v) : 0
  }
  actual.spend = m.actualSpendTotal
  actual.other = m.actualOther
  actual.profit = m.actualProfit

  // Exact additive `why` parts for each planned line
  if (plan.sold !== null && channelPlans) {
    const parts: PlPlanPart[] = []
    for (const [ch, p] of channelPlans) {
      const a = m.actualByChannel.get(ch) ?? 0
      parts.push({ key: `channel:${ch}`, ref: ch, kind: 'channel', plan: p, actual: a, delta: a - p })
    }
    for (const [ch, a] of m.actualByChannel) {
      if (!channelPlans.has(ch) && a !== 0) {
        parts.push({ key: `channel:${ch}`, ref: ch, kind: 'channel', plan: null, actual: a, delta: a })
      }
    }
    why.sold = parts
  }

  if (plan.cost !== null && plan.net !== null && m.cogsBps !== null) {
    const revEffect = part(m.actualKnownNet - plan.net, m.cogsBps, 10_000)
    const rateEffect = (actual.cost - plan.cost) - revEffect
    const actualBps = m.actualKnownNet ? part(actual.cost, 10_000, m.actualKnownNet) : 0
    why.cost = [
      { key: 'cogs:rev', kind: 'cogs_rev', plan: plan.net, actual: m.actualKnownNet, delta: revEffect },
      { key: 'cogs:rate', kind: 'cogs_rate', plan: m.cogsBps, actual: actualBps, delta: rateEffect, bps: { plan: m.cogsBps, actual: actualBps } },
    ]
  }

  const allSpendParts: PlPlanPart[] = []
  for (const top of tops) {
    const bMap = scaledBudgets.get(top) ?? new Map<string, number>()
    const aMap = m.actualSpendByTop.get(top) ?? new Map<string, number>()
    const keys = new Set([...bMap.keys(), ...aMap.keys()])
    const parts: PlPlanPart[] = []
    for (const cId of keys) {
      const p = bMap.has(cId) ? bMap.get(cId)! : null
      const a = aMap.get(cId) ?? 0
      parts.push({ key: `cost:${cId}`, ref: cId, kind: 'cost', plan: p, actual: a, delta: a - (p ?? 0) })
    }
    if (plan[`spend:${top}`] !== null) why[`spend:${top}`] = parts
    allSpendParts.push(...parts)
  }
  if (plan.spend !== null) why.spend = allSpendParts

  if (plan.gross !== null) {
    const grossParts: PlPlanPart[] = [
      { key: 'line:sold', ref: 'sold', kind: 'line', plan: plan.sold, actual: actual.sold, delta: actual.sold - (plan.sold ?? 0) },
      { key: 'line:back', ref: 'back', kind: 'line', plan: null, actual: actual.back, delta: -actual.back },
      ...(m.actualBlind ? [{ key: 'line:blind', ref: 'blind', kind: 'line' as const, plan: null, actual: m.actualBlind, delta: -m.actualBlind }] : []),
      { key: 'line:cost', ref: 'cost', kind: 'line', plan: plan.cost, actual: actual.cost, delta: -(actual.cost - (plan.cost ?? 0)) },
    ]
    why.gross = grossParts
  }

  if (plan.profit !== null) {
    const profitParts: PlPlanPart[] = [
      { key: 'line:sold', ref: 'sold', kind: 'line', plan: plan.sold, actual: actual.sold, delta: actual.sold - (plan.sold ?? 0) },
      { key: 'line:back', ref: 'back', kind: 'line', plan: null, actual: actual.back, delta: -actual.back },
      ...(m.actualBlind ? [{ key: 'line:blind', ref: 'blind', kind: 'line' as const, plan: null, actual: m.actualBlind, delta: -m.actualBlind }] : []),
      { key: 'line:cost', ref: 'cost', kind: 'line', plan: plan.cost, actual: actual.cost, delta: -(actual.cost - (plan.cost ?? 0)) },
      ...tops.map((top): PlPlanPart => {
        const p = plan[`spend:${top}`] ?? null
        const a = actual[`spend:${top}`] ?? 0
        return { key: `line:spend:${top}`, ref: `spend:${top}`, kind: 'line', plan: p, actual: a, delta: -(a - (p ?? 0)) }
      }),
      { key: 'line:other', ref: 'other', kind: 'line', plan: null, actual: actual.other, delta: -actual.other },
    ]
    why.profit = profitParts
  }

  return { plan, actual, why, knownNet: m.actualKnownNet }
}

/**
 * Full P&L plan against actual for a month, quarter, or year, with to-date proration,
 * exact additive variance parts, pending proposals, unknown-cost isolation, and written gap reasons.
 */
export function plPlanOf(here: Here, pieces: Pieces, period: Period, today: string): PlPlan {
  const months = monthsIn(period).map((p) => readMonth(here, pieces, p.id, today))
  const topSet = new Set<string>()
  for (const m of months) {
    for (const top of m.budgets.keys()) topSet.add(top)
    for (const top of m.actualSpendByTop.keys()) topSet.add(top)
  }
  const tops = [...topSet].sort()

  const fullMonths = months.map((m) => computeMonth(m, tops, false))
  const toDateMonths = months.map((m) => (m.status === 'ahead' ? null : computeMonth(m, tops, true)))

  const reasonRecord = here.one('plan', plPlanId(period.id, undefined))
  const reasonsOf = (lineId: string): { reason?: PlanReason; history: PlanReason[] } => {
    const history = reasonRecord?.reasons?.[lineId] ?? []
    const last = history.at(-1)
    return { ...(last && last.body.trim() ? { reason: last } : {}), history }
  }

  const lineSpecs: { id: string; top?: string; isTotal?: boolean; lessIsGood: boolean }[] = [
    { id: 'sold', lessIsGood: false },
    { id: 'back', lessIsGood: true },
    { id: 'net', isTotal: true, lessIsGood: false },
    { id: 'cost', lessIsGood: true },
    { id: 'gross', isTotal: true, lessIsGood: false },
    ...tops.map((top) => ({ id: `spend:${top}`, top, lessIsGood: true })),
    { id: 'spend', isTotal: true, lessIsGood: true },
    ...(months.some((m) => m.actualOther !== 0) ? [{ id: 'other', lessIsGood: true }] : []),
    { id: 'profit', isTotal: true, lessIsGood: false },
  ]

  let exact = true
  const lines: PlPlanLine[] = lineSpecs.map((spec) => {
    const id = spec.id
    const hasFullPlan = fullMonths.some((m) => m.plan[id] !== null)
    const plan = hasFullPlan ? add(fullMonths, (m) => m.plan[id] ?? 0) : null

    const compared = toDateMonths.filter((m): m is ComputedMonth => m !== null && m.plan[id] !== null)
    const planToDate = compared.length ? add(compared, (m) => m.plan[id]!) : null
    const actual = add(fullMonths, (m) => m.actual[id] ?? 0)
    const actualCompared = add(compared, (m) => m.actual[id] ?? 0)
    const diff = planToDate === null ? null : actualCompared - planToDate
    const pct = planToDate ? Math.round((actualCompared / planToDate) * 1000) / 10 : null
    const good = diff === null ? null : spec.lessIsGood ? diff <= 0 : diff >= 0

    // Merge additive `why` parts across compared months
    const merged = new Map<string, PlPlanPart>()
    for (const m of compared) {
      for (const p of m.why[id] ?? []) {
        const had = merged.get(p.key)
        if (!had) {
          merged.set(p.key, { ...p })
        } else {
          if (p.plan !== null) had.plan = (had.plan ?? 0) + p.plan
          had.actual += p.actual
          had.delta += p.delta
        }
      }
    }
    // Recompute period-level COGS bps across multi-month periods (never sum basis points!)
    const ratePart = merged.get('cogs:rate')
    const revPart = merged.get('cogs:rev')
    if (ratePart && revPart && planToDate !== null) {
      const planBps = revPart.plan ? part(planToDate, 10_000, revPart.plan) : 0
      const actualBps = revPart.actual ? part(actualCompared, 10_000, revPart.actual) : 0
      ratePart.plan = planBps
      ratePart.actual = actualBps
      ratePart.bps = { plan: planBps, actual: actualBps }
    }
    const why = [...merged.values()]
      .filter((p) => p.delta !== 0)
      .sort((a, z) => Math.abs(z.delta) - Math.abs(a.delta) || a.key.localeCompare(z.key))

    if (diff !== null && merged.size > 0 && add(why, (p) => p.delta) !== diff) exact = false
    const { reason, history } = reasonsOf(id)

    return {
      ...spec,
      plan,
      planToDate,
      actual,
      actualCompared,
      diff,
      pct,
      good,
      why,
      ...(reason ? { reason } : {}),
      reasonHistory: history,
    }
  })

  // Pending proposals in any month of the period
  const pending: PlPendingAsk[] = []
  for (const m of months) {
    const company = here.one('plan', plPlanId(m.month, undefined))
    if (company?.asks) pending.push({ id: company.id, month: m.month, ...company.asks })
    for (const ch of CHANNELS) {
      const row = here.one('plan', plPlanId(m.month, ch))
      if (row?.asks) pending.push({ id: row.id, month: m.month, channel: ch, ...row.asks })
    }
  }

  // Unknown-cost sales in the period
  const blindFacts = pieces.earned.facts.filter((f) => isIn(period, f.day) && f.blind)
  const unknown = {
    cents: add(blindFacts, (f) => f.net),
    count: blindFacts.length,
    items: blindFacts.map((f) => ({ key: f.key, words: f.words, cents: f.net })),
  }

  return {
    period,
    lines,
    pending,
    unknown,
    hasPlan: lines.some((l) => l.plan !== null),
    exact,
  }
}

export type PlPlanError = 'amount' | 'bps' | 'gone' | 'own' | 'owner' | 'why'

/** Set or propose a month's revenue plan and/or planned COGS basis points (0..20000). Owners apply immediately; bookkeepers propose. */
export function setPlPlan(
  box: Box,
  month: string,
  said: { cents?: number; cogsBps?: number; channel?: Channel; why?: string },
): PlPlanError | SalesPlan {
  if (said.cents !== undefined && (!Number.isSafeInteger(said.cents) || said.cents < 0)) return 'amount'
  if (said.cogsBps !== undefined && (said.channel || !Number.isSafeInteger(said.cogsBps) || said.cogsBps < 0 || said.cogsBps > 20_000)) return 'bps'
  const id = plPlanId(month, said.channel)
  const had = box.one('plan', id)
  const at = Date.now()
  const by = box.me
  const owner = isOwner(box.one('person', by))
  const base: SalesPlan = had
    ? { ...had }
    : { id, month, ...(said.channel ? { channel: said.channel } : {}), cents: 0, by, at }

  if (owner) {
    const nextCents = said.cents !== undefined ? said.cents : base.cents
    const nextBps = said.cogsBps !== undefined ? said.cogsBps : base.cogsBps
    const { asks: _dropAsk, ...clean } = base
    const step = {
      ...(said.cents !== undefined ? { cents: said.cents } : {}),
      ...(said.cogsBps !== undefined ? { cogsBps: said.cogsBps } : {}),
      by, at, yes: { by, at },
    }
    return box.put('plan', {
      ...clean,
      cents: nextCents,
      ...(nextBps !== undefined ? { cogsBps: nextBps } : {}),
      steps: [...(base.steps ?? []), step],
      by: base.by,
      at: base.at,
    })
  }

  return box.put('plan', {
    ...base,
    asks: {
      ...(said.cents !== undefined ? { cents: said.cents } : {}),
      ...(said.cogsBps !== undefined ? { cogsBps: said.cogsBps } : {}),
      by, at,
      ...(said.why?.trim() ? { why: said.why.trim() } : {}),
    },
    steps: base.steps ?? [],
  })
}

/** Owner approves or rejects (with mandatory reason) a pending plan proposal. Never self-approves. */
export function answerPlPlan(box: Box, id: string, yes: boolean, why = ''): PlPlanError | SalesPlan {
  const had = box.one('plan', id)
  const asks = had?.asks
  const by = box.me
  const at = Date.now()
  if (!had || !asks) return 'gone'
  if (asks.by === by) return 'own'
  if (!isOwner(box.one('person', by))) return 'owner'
  if (!yes && !why.trim()) return 'why'

  const { asks: _dropAsk, ...rest } = had
  const stepBase = {
    ...(asks.cents !== undefined ? { cents: asks.cents } : {}),
    ...(asks.cogsBps !== undefined ? { cogsBps: asks.cogsBps } : {}),
    by: asks.by,
    at: asks.at,
  }
  if (!yes) {
    return box.put('plan', { ...rest, steps: [...(had.steps ?? []), { ...stepBase, no: { by, at, why: why.trim() } }] })
  }
  const nextCents = asks.cents !== undefined ? asks.cents : rest.cents
  const nextBps = asks.cogsBps !== undefined ? asks.cogsBps : rest.cogsBps
  return box.put('plan', {
    ...rest,
    cents: nextCents,
    ...(nextBps !== undefined ? { cogsBps: nextBps } : {}),
    steps: [...(had.steps ?? []), { ...stepBase, yes: { by, at } }],
  })
}

/** Append a written reason explaining a gap on any P&L or cash-flow line. Append-only; works on closed periods. */
export function writePlanReason(box: Box, periodId: string, lineId: string, body: string): SalesPlan {
  const id = plPlanId(periodId, undefined)
  const had = box.one('plan', id)
  const at = Date.now()
  const by = box.me
  const prev = had?.reasons?.[lineId] ?? []
  const next: PlanReason = { body: body.trim(), by, at }
  return box.put('plan', {
    ...(had ?? { id, month: periodId, cents: 0, by, at }),
    reasons: { ...(had?.reasons ?? {}), [lineId]: [...prev, next] },
  })
}

/** Draft pending proposals for unplanned months in a period using the same months one year earlier. Skips already-planned months. */
export function draftPlFromPriorYear(box: Box, pieces: Pieces, period: Period, factorBps = 10_000): number {
  let drafted = 0
  const at = Date.now()
  const by = box.me
  box.together(() => {
    for (const p of monthsIn(period)) {
      const id = plPlanId(p.id, undefined)
      const had = box.one('plan', id)
      const hasChannel = CHANNELS.some((ch) => (box.one('plan', plPlanId(p.id, ch))?.cents ?? 0) > 0)
      if ((had && (had.cents > 0 || had.asks)) || hasChannel) continue

      const priorSpan = periodOf(monthOn(p.id, -12))!
      const priorPieces = during(pieces.pieces, priorSpan)
      const sold = add(priorPieces, (one) => (one.part === 'sold' ? one.cents : 0))
      if (sold <= 0) continue
      const back = -add(priorPieces, (one) => (one.part === 'back' ? one.cents : 0))
      const blind = -add(priorPieces, (one) => (one.part === 'blind' ? one.cents : 0))
      const knownNet = sold - back - blind
      const cost = -add(priorPieces, (one) => (one.part === 'cost' || one.part === 'lost' ? one.cents : 0))
      const cents = part(sold, factorBps, 10_000)
      const cogsBps = knownNet > 0 ? Math.min(20_000, Math.max(0, part(cost, 10_000, knownNet))) : undefined

      box.put('plan', {
        ...(had ?? { id, month: p.id, cents: 0, by, at }),
        asks: { cents, ...(cogsBps !== undefined ? { cogsBps } : {}), by, at, why: `prior:${priorSpan.id}` },
        steps: had?.steps ?? [],
      })
      drafted += 1
    }
  })
  return drafted
}
