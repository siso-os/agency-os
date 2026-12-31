// origin: a partner's rules, taken over and set on the box. Monthly cash-flow plan against actual, learning how fast customers really pay
// from the last three full months, splitting cash-in variance into revenue vs timing to the exact minor unit, chaining monthly closing cash,
// and warning the owner before projected cash falls under their minimum cash floor. Pure except settings save.
import type { Box } from '../base/box.ts'
import { isOwner, type World } from '../base/line.ts'
import type { Bill, House, PlanReason } from '../base/model.ts'
import { both, centsIn, leftOn } from '../cash/book.ts'
import { dayBefore } from '../books/things.ts'
import { dayKey } from '../fields/values.ts'
import { billSum, lineSum } from '../money/sums.ts'
import { sumOf } from '../order-rules/order.ts'
import { standingIn, tillOf } from '../order-rules/pay.ts'
import { CHANNELS } from '../order-rules/sales.ts'
import { isSale, type Here } from './earned.ts'
import { isIn, monthOn, monthsIn, periodOf, type Period } from './period.ts'
import { part, plPlanId } from './pl-plan.ts'
import { thingsIn, type Pieces } from './statement.ts'
import { habitsOf } from './weeks.ts'
import { insteadIn } from '../money/moved.ts'

const add = <T,>(list: readonly T[], of: (one: T) => number) => list.reduce((n, one) => n + of(one), 0)
const forGoods = (bill: Bill) => add(bill.lines, (one) => (one.buy ? lineSum(one) : 0))

/** Compute `round((a * bpsA + b * bpsB) / 10_000)` in whole minor units via BigInt, half away from zero. */
function blendBps(a: number, bpsA: number, b: number, bpsB: number): number {
  const num = BigInt(a) * BigInt(bpsA) + BigInt(b) * BigInt(bpsB)
  const den = 10_000n
  const less = num < 0n
  const x = less ? -num : num
  const n = Number((2n * x + den) / (2n * den))
  return less ? 0 - n : n
}

export interface CollectShare {
  /** In-month collection share in basis points (0..10000). */
  bps: number
  /** In-month collection share as 0..1. */
  share: number
  source: 'setting' | 'learned' | 'default'
  monthsUsed: number
  saleCount: number
  sumGross: number
  sumInMonth: number
  /** Median days from invoice to payment across customers (from `habitsOf`), when known. */
  medianDays?: number
}

/**
 * Learn how much of a month's sales are paid inside that same month from the last 3 full calendar months.
 * Each sale's same-month payments are capped at its gross total so overpayments never push share above 100%.
 * If the owner explicitly configured `house.cashPlan.collectPct`, uses that setting instead.
 */
export function learnedCollectShare(here: Pick<World, 'all' | 'one'>, today: string): CollectShare {
  const house = here.one('house', 'house')
  const currency = house?.currency
  const habits = habitsOf(here, today)
  const configured = house?.cashPlan?.collectPct
  if (configured !== undefined && Number.isSafeInteger(configured) && configured >= 0 && configured <= 100) {
    return {
      bps: configured * 100,
      share: configured / 100,
      source: 'setting',
      monthsUsed: 0,
      saleCount: 0,
      sumGross: 0,
      sumInMonth: 0,
      ...(habits.house !== undefined ? { medianDays: habits.house } : {}),
    }
  }

  const todayMonth = today.slice(0, 7)
  const lookMonths = new Set([monthOn(todayMonth, -3), monthOn(todayMonth, -2), monthOn(todayMonth, -1)])
  const instead = insteadIn(here), payments = standingIn(here.all('payment')).filter((p) => !instead(p) && p.dir === 'in' && (!currency || p.currency === currency))
  const till = tillOf(here)
  const billsByOrder = new Map<string, Bill[]>()
  for (const b of here.all('bill')) {
    if (b.order && b.way === 'in' && b.state !== 'void') {
      billsByOrder.set(b.order, [...(billsByOrder.get(b.order) ?? []), b])
    }
  }

  let sumGross = 0
  let sumInMonth = 0
  let saleCount = 0
  const activeMonths = new Set<string>()

  for (const order of here.all('order')) {
    if (order.state !== 'over' || (currency && order.currency !== currency)) continue
    const over = order.steps.findLast((s) => s.to === 'over')
    const m = dayKey(over?.at ?? order.at).slice(0, 7)
    if (!lookMonths.has(m)) continue
    const gross = sumOf(order).all
    if (gross <= 0) continue

    const linkedBills = new Set((billsByOrder.get(order.id) ?? []).map((b) => b.id))
    let paidInMonth = add(payments, (p) => {
      if (p.order !== order.id && (!p.bill || !linkedBills.has(p.bill))) return 0
      return (p.on ?? dayKey(p.at)).slice(0, 7) === m ? p.amount : 0
    })
    // Include paid invoices without explicit payment rows if paid in the same month
    const pot = till.order(order)
    if (pot.unsaid > 0 && pot.bills.some((b) => b.state === 'paid' && (b.paid ?? b.sent).slice(0, 7) === m)) {
      paidInMonth += pot.unsaid
    }

    sumGross += gross
    sumInMonth += Math.min(gross, Math.max(0, paidInMonth))
    saleCount += 1
    activeMonths.add(m)
  }

  for (const bill of here.all('bill')) {
    if (!isSale(here, bill) || (currency && bill.currency !== currency)) continue
    const m = bill.sent.slice(0, 7)
    if (!lookMonths.has(m)) continue
    const gross = billSum(bill).all
    if (gross <= 0) continue

    let paidInMonth = add(payments, (p) => (p.bill === bill.id && (p.on ?? dayKey(p.at)).slice(0, 7) === m ? p.amount : 0))
    const pot = till.bill(bill)
    if (pot.unsaid > 0 && bill.state === 'paid' && (bill.paid ?? bill.sent).slice(0, 7) === m) {
      paidInMonth += pot.unsaid
    }

    sumGross += gross
    sumInMonth += Math.min(gross, Math.max(0, paidInMonth))
    saleCount += 1
    activeMonths.add(m)
  }

  const bps = sumGross > 0 ? Math.min(10_000, Math.max(0, part(sumInMonth, 10_000, sumGross))) : 10_000
  return {
    bps,
    share: bps / 10_000,
    source: sumGross > 0 ? 'learned' : 'default',
    monthsUsed: activeMonths.size,
    saleCount,
    sumGross,
    sumInMonth,
    ...(habits.house !== undefined ? { medianDays: habits.house } : {}),
  }
}

export interface CashPlanPart {
  key: string
  kind: 'revenue' | 'timing' | 'cost' | 'line'
  ref?: string
  plan: number | null
  actual: number
  /** Exact additive contribution to the parent line's `diff`. */
  delta: number
}

export interface CashPlanLine {
  id: 'cf:in' | 'cf:goods' | 'cf:spend' | 'cf:other' | 'cf:net'
  isTotal?: boolean
  plan: number | null
  planToDate: number | null
  actual: number
  actualCompared: number
  diff: number | null
  /** More cash in (or less cash out) is always good: `diff >= 0`. */
  good: boolean | null
  why: CashPlanPart[]
  reason?: PlanReason
  reasonHistory: PlanReason[]
}

export interface ProjectedMonth {
  month: string
  kind: 'actual' | 'running' | 'projected'
  open: number
  planNet: number | null
  close: number
  belowFloor: boolean
  /** `close - floor` when a floor is set (negative means below floor). */
  floorGap: number | null
}

export interface CashPlan {
  period: Period
  collect: CollectShare
  paySupplierBps: number
  floor: number | null
  lines: CashPlanLine[]
  /** Month-by-month closing cash balances covering the period and upcoming horizon. */
  projection: ProjectedMonth[]
  /** Lowest projected closing cash from this month onward (null if all months in projection are past). */
  lowest: ProjectedMonth | null
  /** Earliest non-past month projected to fall below the owner's cash floor, if any. */
  firstBelowFloor: ProjectedMonth | null
  /** True when projected cash is expected to fall under the owner's floor. */
  warning: boolean
  hasPlan: boolean
  /** Proof that every planned line's `why` parts add up to `diff` to the exact minor unit. */
  exact: boolean
  /** Current total cash + bank balance, or null if opening balance has not been set. */
  cashNow: number | null
}

function plannedRevAndCogs(here: Here, month: string): { rev: number | null; cogsBps: number | null } {
  const company = here.one('plan', plPlanId(month, undefined))
  const hasCompany = company && company.cents > 0
  let rev: number | null = hasCompany ? company.cents : null
  if (rev === null) {
    let chSum = 0, any = false
    for (const ch of CHANNELS) {
      const r = here.one('plan', plPlanId(month, ch))
      if (r && r.cents > 0) { chSum += r.cents; any = true }
    }
    if (any) rev = chSum
  }
  return { rev, cogsBps: company?.cogsBps ?? null }
}

function actualRevForMonth(pieces: Pieces, month: string): number {
  const span = periodOf(month)!
  return add(pieces.earned.facts, (f) => (isIn(span, f.day) && !f.back ? f.net : 0))
}

interface MonthCashActual {
  in: number
  goods: number
  spend: number
  spendByCost: Map<string, number>
  other: number
  net: number
}

function actualCashForMonth(here: Here, pieces: Pieces, month: string): MonthCashActual {
  const span = periodOf(month)!
  const things = thingsIn(here)
  let inSum = 0, goodsSum = 0, spendSum = 0, otherSum = 0
  const spendByCost = new Map<string, number>()

  for (const row of pieces.book.rows) {
    if (!isIn(span, row.day) || row.to || row.of === 'transfer') continue
    const c = centsIn(row)
    if (!c) continue

    if (row.of === 'payment' || row.of === 'opening') {
      inSum += c
    } else if (row.of === 'buy') {
      goodsSum += c
    } else if (row.of === 'count') {
      otherSum += c
    } else if (row.of === 'drawer') {
      if (c < 0) {
        const place = pieces.costs.of(row.words, row.day)
        spendSum += c
        spendByCost.set(place.id, (spendByCost.get(place.id) ?? 0) + c)
      } else {
        otherSum += c
      }
    } else {
      const bill = here.one('bill', row.id)
      if (!bill) { otherSum += c; continue }
      const first = (bill.turns ? here.one('bill', bill.turns) : undefined) ?? bill
      if (first.way === 'in' && !first.heap) {
        inSum += c
        continue
      }
      const turn = c < 0 ? -1 : 1
      const goods = first.way === 'out' ? Math.min(Math.abs(c), forGoods(first)) : 0
      if (goods) goodsSum += goods * turn
      const kept = first.way === 'out' ? Math.min(Math.abs(c) - goods, things.bought.get(first.id) ?? 0) : 0
      if (kept) otherSum += kept * turn
      const rest = c - (goods + kept) * turn
      if (!rest) continue
      if (things.sold.has(first.id)) { otherSum += rest; continue }
      const place = pieces.costs.of(first.heap, first.paid ?? first.sent)
      if (place.aside) {
        if (place.id === 'stock') goodsSum += rest
        else otherSum += rest
      } else if (first.way === 'out') {
        spendSum += rest
        spendByCost.set(place.id, (spendByCost.get(place.id) ?? 0) + rest)
      } else {
        otherSum += rest
      }
    }
  }

  return { in: inSum, goods: goodsSum, spend: spendSum, spendByCost, other: otherSum, net: inSum + goodsSum + spendSum + otherSum }
}

function budgetsForMonth(here: Here, pieces: Pieces, month: string): Map<string, number> {
  const out = new Map<string, number>()
  for (const b of here.all('budget')) {
    if (b.month !== month || b.cents === undefined || b.cents <= 0) continue
    const place = pieces.costs.of(pieces.costs.name(b.cost), `${month}-01`)
    if (place.aside) continue
    out.set(b.cost, (out.get(b.cost) ?? 0) + b.cents)
  }
  return out
}

interface MonthCashPlan {
  month: string
  status: 'past' | 'runs' | 'ahead'
  plan: Record<CashPlanLine['id'], number | null>
  actual: Record<CashPlanLine['id'], number>
  why: Record<CashPlanLine['id'], CashPlanPart[]>
}

function computeCashMonth(
  here: Here,
  pieces: Pieces,
  month: string,
  today: string,
  collectBps: number,
  paySupplierBps: number,
  prorate: boolean,
): MonthCashPlan {
  const span = periodOf(month)!
  const days = Number(span.until.slice(8, 10))
  const todayMonth = today.slice(0, 7)
  const status: MonthCashPlan['status'] = month < todayMonth ? 'past' : month > todayMonth ? 'ahead' : 'runs'
  const gone = status === 'past' ? days : status === 'ahead' ? 0 : Math.min(days, Number(today.slice(8, 10)))
  const scale = (v: number) => (prorate && status === 'runs' ? part(v, gone, days) : v)

  const prevMonth = monthOn(month, -1)
  const curP = plannedRevAndCogs(here, month)
  const prevP = plannedRevAndCogs(here, prevMonth)

  const revCur = curP.rev !== null ? scale(curP.rev) : null
  const revPrev = prevP.rev !== null ? scale(prevP.rev) : null
  const planIn = revCur !== null || revPrev !== null ? blendBps(revCur ?? 0, collectBps, revPrev ?? 0, 10_000 - collectBps) : null

  const boughtCur = revCur !== null && curP.cogsBps !== null ? part(revCur, curP.cogsBps, 10_000) : null
  const boughtPrev = revPrev !== null && prevP.cogsBps !== null ? part(revPrev, prevP.cogsBps, 10_000) : null
  const planGoods = boughtCur !== null || boughtPrev !== null ? -blendBps(boughtCur ?? 0, paySupplierBps, boughtPrev ?? 0, 10_000 - paySupplierBps) : null

  const rawBudgets = budgetsForMonth(here, pieces, month)
  const scaledBudgets = new Map<string, number>()
  let spendPlanSum = 0
  for (const [cId, cents] of rawBudgets) {
    const s = scale(cents)
    scaledBudgets.set(cId, s)
    spendPlanSum += s
  }
  const planSpend = rawBudgets.size ? -spendPlanSum : null
  const anyPlan = planIn !== null || planGoods !== null || planSpend !== null
  const planNet = anyPlan ? (planIn ?? 0) + (planGoods ?? 0) + (planSpend ?? 0) : null

  const act = actualCashForMonth(here, pieces, month)
  const plan: Record<CashPlanLine['id'], number | null> = {
    'cf:in': planIn,
    'cf:goods': planGoods,
    'cf:spend': planSpend,
    'cf:other': null,
    'cf:net': planNet,
  }
  const actual: Record<CashPlanLine['id'], number> = {
    'cf:in': act.in,
    'cf:goods': act.goods,
    'cf:spend': act.spend,
    'cf:other': act.other,
    'cf:net': act.net,
  }

  const why: Record<CashPlanLine['id'], CashPlanPart[]> = {
    'cf:in': [],
    'cf:goods': [],
    'cf:spend': [],
    'cf:other': [],
    'cf:net': [],
  }

  if (planIn !== null) {
    const actRevCur = actualRevForMonth(pieces, month)
    const actRevPrev = scale(actualRevForMonth(pieces, prevMonth))
    const expectedOnActual = blendBps(actRevCur, collectBps, actRevPrev, 10_000 - collectBps)
    why['cf:in'] = [
      { key: 'cf:in:rev', kind: 'revenue', plan: planIn, actual: expectedOnActual, delta: expectedOnActual - planIn },
      { key: 'cf:in:timing', kind: 'timing', plan: expectedOnActual, actual: act.in, delta: act.in - expectedOnActual },
    ]
  }

  if (planSpend !== null) {
    const costKeys = new Set([...scaledBudgets.keys(), ...act.spendByCost.keys()])
    const parts: CashPlanPart[] = []
    for (const cId of costKeys) {
      const p = scaledBudgets.has(cId) ? -scaledBudgets.get(cId)! : null
      const a = act.spendByCost.get(cId) ?? 0
      parts.push({ key: `cost:${cId}`, kind: 'cost', ref: cId, plan: p, actual: a, delta: a - (p ?? 0) })
    }
    why['cf:spend'] = parts
  }

  if (planNet !== null) {
    why['cf:net'] = (['cf:in', 'cf:goods', 'cf:spend', 'cf:other'] as const).map((id) => ({
      key: `line:${id}`,
      kind: 'line',
      ref: id,
      plan: plan[id],
      actual: actual[id],
      delta: actual[id] - (plan[id] ?? 0),
    }))
  }

  return { month, status, plan, actual, why }
}

/**
 * Monthly cash-flow plan against actual, using learned customer payment speed,
 * splitting sales cash-in variance into revenue vs timing, and warning before cash falls below the owner's floor.
 */
export function cashPlanOf(here: World, pieces: Pieces, period: Period, today: string, horizonMonths = 6): CashPlan {
  const house = here.one('house', 'house')
  const collect = learnedCollectShare(here, today)
  const paySupplierBps = (house?.cashPlan?.paySupplierPct ?? 100) * 100
  const floor = house?.cashPlan?.floor ?? null

  const pMonths = monthsIn(period).map((p) => p.id)
  const fullMonths = pMonths.map((m) => computeCashMonth(here, pieces, m, today, collect.bps, paySupplierBps, false))
  const toDateMonths = pMonths.map((m) =>
    m > today.slice(0, 7) ? null : computeCashMonth(here, pieces, m, today, collect.bps, paySupplierBps, true),
  )

  const reasonRecord = here.one('plan', plPlanId(period.id, undefined))
  const reasonsOf = (lineId: string): { reason?: PlanReason; history: PlanReason[] } => {
    const history = reasonRecord?.reasons?.[lineId] ?? []
    const last = history.at(-1)
    return { ...(last && last.body.trim() ? { reason: last } : {}), history }
  }

  const lineIds: { id: CashPlanLine['id']; isTotal?: boolean }[] = [
    { id: 'cf:in' },
    { id: 'cf:goods' },
    { id: 'cf:spend' },
    { id: 'cf:other' },
    { id: 'cf:net', isTotal: true },
  ]

  let exact = true
  const lines: CashPlanLine[] = lineIds.map(({ id, isTotal }) => {
    const hasFullPlan = fullMonths.some((m) => m.plan[id] !== null)
    const plan = hasFullPlan ? add(fullMonths, (m) => m.plan[id] ?? 0) : null
    const compared = toDateMonths.filter((m): m is MonthCashPlan => m !== null && m.plan[id] !== null)
    const planToDate = compared.length ? add(compared, (m) => m.plan[id]!) : null
    const actual = add(fullMonths, (m) => m.actual[id])
    const actualCompared = add(compared, (m) => m.actual[id])
    const diff = planToDate === null ? null : actualCompared - planToDate
    const good = diff === null ? null : diff >= 0

    const merged = new Map<string, CashPlanPart>()
    for (const m of compared) {
      for (const p of m.why[id]) {
        const had = merged.get(p.key)
        if (!had) merged.set(p.key, { ...p })
        else {
          if (p.plan !== null) had.plan = (had.plan ?? 0) + p.plan
          had.actual += p.actual
          had.delta += p.delta
        }
      }
    }
    const why = [...merged.values()]
      .filter((p) => p.delta !== 0)
      .sort((a, z) => Math.abs(z.delta) - Math.abs(a.delta) || a.key.localeCompare(z.key))
    if (diff !== null && merged.size > 0 && add(why, (p) => p.delta) !== diff) exact = false

    const { reason, history } = reasonsOf(id)
    return {
      id,
      ...(isTotal ? { isTotal: true } : {}),
      plan,
      planToDate,
      actual,
      actualCompared,
      diff,
      good,
      why,
      ...(reason ? { reason } : {}),
      reasonHistory: history,
    }
  })

  // Projection month list: union of period's months and [todayMonth .. todayMonth + horizonMonths - 1]
  const todayMonth = today.slice(0, 7)
  const dayToday = Number(today.slice(8, 10))
  const projMonthSet = new Set<string>(pMonths)
  for (let i = 0; i < horizonMonths; i += 1) projMonthSet.add(monthOn(todayMonth, i))
  const projMonths = [...projMonthSet].sort()

  const cashNow = pieces.book.now ? both(pieces.book.now) : null
  const cashOnDay = (day: string): number => {
    const l = leftOn(pieces.book, day)
    if (l) return both(l)
    return cashNow ?? 0
  }

  const projection: ProjectedMonth[] = []
  for (const m of projMonths) {
    const span = periodOf(m)!
    const days = Number(span.until.slice(8, 10))
    const computed = fullMonths.find((x) => x.month === m) ?? computeCashMonth(here, pieces, m, today, collect.bps, paySupplierBps, false)
    const planNet = computed.plan['cf:net']

    let kind: ProjectedMonth['kind']
    let open: number
    let close: number

    if (m < todayMonth) {
      kind = 'actual'
      open = cashOnDay(dayBefore(span.from))
      close = cashOnDay(span.until)
    } else if (m === todayMonth) {
      kind = 'running'
      open = cashOnDay(dayBefore(span.from))
      const todayBal = cashOnDay(today)
      const remainingPlan = planNet !== null ? part(planNet, Math.max(0, days - dayToday), days) : 0
      close = todayBal + remainingPlan
    } else {
      kind = 'projected'
      open = projection.length ? projection[projection.length - 1]!.close : cashNow ?? 0
      close = open + (planNet ?? 0)
    }

    const belowFloor = kind !== 'actual' && floor !== null && close < floor
    const floorGap = floor !== null ? close - floor : null
    projection.push({ month: m, kind, open, planNet, close, belowFloor, floorGap })
  }

  const upcoming = projection.filter((m) => m.kind !== 'actual')
  const lowest = upcoming.reduce<ProjectedMonth | null>((low, m) => (!low || m.close < low.close ? m : low), null)
  const firstBelowFloor = upcoming.find((m) => m.belowFloor) ?? null

  return {
    period,
    collect,
    paySupplierBps,
    floor,
    lines,
    projection,
    lowest,
    firstBelowFloor,
    warning: firstBelowFloor !== null,
    hasPlan: lines.some((l) => l.plan !== null),
    exact,
    cashNow,
  }
}

export type CashPlanSettingError = 'owner' | 'pct' | 'floor'

/** Owner-only update for monthly cash-plan settings (collection %, supplier-payment %, and minimum cash floor). */
export function setCashPlanSettings(
  box: Box,
  next: { collectPct?: number | null; paySupplierPct?: number | null; floor?: number | null },
): CashPlanSettingError | NonNullable<House['cashPlan']> {
  if (!isOwner(box.one('person', box.me))) return 'owner'
  const house = box.one('house', 'house')!
  const prev = house.cashPlan ?? {}
  const updated: NonNullable<House['cashPlan']> = { ...prev }

  if (next.collectPct !== undefined) {
    if (next.collectPct === null) delete updated.collectPct
    else if (!Number.isSafeInteger(next.collectPct) || next.collectPct < 0 || next.collectPct > 100) return 'pct'
    else updated.collectPct = next.collectPct
  }
  if (next.paySupplierPct !== undefined) {
    if (next.paySupplierPct === null) delete updated.paySupplierPct
    else if (!Number.isSafeInteger(next.paySupplierPct) || next.paySupplierPct < 0 || next.paySupplierPct > 100) return 'pct'
    else updated.paySupplierPct = next.paySupplierPct
  }
  if (next.floor !== undefined) {
    if (next.floor === null) delete updated.floor
    else if (!Number.isSafeInteger(next.floor) || next.floor < 0) return 'floor'
    else updated.floor = next.floor
  }

  box.patch('house', 'house', { cashPlan: updated })
  return updated
}
