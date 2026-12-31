import type { Box } from '../base/box.ts'
import { billSum } from '../base/bill-sum.ts'
import type { World } from '../base/line.ts'
import { dayAt, dayKey } from '../fields/values.ts'
import { returned, sumOf } from '../order-rules/order.ts'
import { salesOf } from '../order-rules/sales.ts'
import type { TierPlan, MemberTier } from './kinds.ts'
import { monthsOn } from './points.ts'
import { peopleTables } from './who.ts'

export function validPlan(plan: TierPlan) {
  const range = (n: number, max: number) => Number.isSafeInteger(n) && n >= 1 && n <= max
  return plan.id === 'tiers' && range(plan.months, 120) && range(plan.reviewMonth, 12) && range(plan.days, 28) &&
    (plan.policy === 'annual' || plan.policy === 'immediate') && Array.isArray(plan.levels) &&
    plan.levels.length >= 2 && plan.levels.length <= 20 &&
    plan.levels.every((row, i) => row && typeof row.id === 'string' && row.id && typeof row.name === 'string' && row.name.trim() &&
      Number.isSafeInteger(row.min) && (i ? row.min > plan.levels[i - 1]!.min : row.min === 0)) &&
    new Set(plan.levels.map(row => row.id)).size === plan.levels.length &&
    new Set(plan.levels.map(row => row.name.trim().toLowerCase())).size === plan.levels.length
}

// An order and its invoice count once. Date each return independently, including returns against older sales.
export function netSpend(world: World, plan: TierPlan, today: string) {
  const from = dayKey(monthsOn(dayAt(today), -plan.months)), totals = new Map<string, number>()
  for (const { row, at, pot } of salesOf(world)) {
    if (!row || pot.currency !== plan.currency) continue
    const order = pot.order
    const add = (stamp: number, cents: number) => {
      const date = dayKey(stamp)
      if (date > from && date <= today) totals.set(row, (totals.get(row) ?? 0) + cents)
    }
    if (!order) {
      if (!pot.owes && pot.bills[0]?.state === 'paid') add(at, billSum(pot.bills[0]).net)
      continue
    }
    if (order.state !== 'over') continue
    if (!pot.owes) add(order.steps.findLast(step => step.to === 'over')?.at ?? at, Math.max(0, sumOf(order).net))
    let before = 0
    const back: NonNullable<typeof order.back> = []
    for (const slip of order.back ?? []) {
      back.push(slip)
      const through = returned({ ...order, back }).net
      add(slip.at, before - through)
      before = through
    }
  }
  return totals
}

export function standing(plan: TierPlan, id: string, spend: number, today: string, was?: MemberTier): MemberTier {
  const levels = plan.levels, old = levels.findIndex(level => level.id === was?.level)
  const rank = Math.max(0, levels.findLastIndex(level => level.min <= spend))
  const review = plan.policy === 'immediate' || (Number(today.slice(5, 7)) === plan.reviewMonth && Number(today.slice(8)) <= plan.days)
  const level = levels[review ? rank : Math.max(rank, old)]!
  if (level.id === was?.level) return { ...was, checked: today, spend }
  const direction = !was ? 'first' : rank < old ? 'down' : 'up'
  return { id, level: level.id, spend, since: today, checked: today, history: [...(was?.history ?? []),
    { from: was?.level, level: level.id, name: level.name, direction, day: today, spend }] }
}

const checked = new WeakMap<Box, unknown[]>()
export function reviewTiers(box: Box, now = Date.now()): number {
  const plan = box.one('tierPlan', 'tiers')
  if (!plan || !validPlan(plan) || plan.currency !== box.one('house', 'house')?.currency) return 0
  const today = dayKey(now), sources = [today, plan, box.all('row'), box.all('table'), box.all('order'), box.all('bill'), box.all('payment')]
  const last = checked.get(box)
  if (last && sources.every((source, i) => last[i] === source)) return 0
  const amounts = netSpend(box, plan, today), tables = new Set(peopleTables(box).map(t => t.id))
  let count = 0
  box.together(() => {
    for (const row of box.all('row')) {
      if (row.bin || !tables.has(row.table)) continue
      const was = box.one('memberTier', row.id), next = standing(plan, row.id, amounts.get(row.id) ?? 0, today, was)
      if (was?.checked === today && was.spend === next.spend && was.level === next.level) continue
      box.put('memberTier', next)
      count++
    }
  })
  checked.set(box, sources)
  return count
}
