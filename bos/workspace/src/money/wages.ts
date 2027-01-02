// origin: siso build. Single shared rule for wage-bill privacy across server sight, server writes, and the cash-book entry form.
import { fold } from '../base/fold.ts'
import { isOwner, type World } from '../base/line.ts'
import type { Bill, Cost, Person } from '../base/model.ts'
import { limitsOf, raises } from '../roles/api.ts'

const WAGE_WORDS = new Set([
  'wages',
  'wages and insurance',
  'salaries',
  'tien luong',
  'luong',
  'chi luong thuong bao hiem',
])

/** True when a person may view or enter payroll and wage bills (owner or full `wages` role, never an AI agent). */
export const maySeeWages = (here: Pick<World, 'all' | 'one'>, me: Person | undefined): boolean =>
  isOwner(me) || (!!me && raises(limitsOf(here, me), me, 'payrun'))

function isWageCost(byId: ReadonlyMap<string, Cost>, start: Cost): boolean {
  const seen = new Set<string>()
  let cur: Cost | undefined = start
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id)
    if (cur.id === 'wages') return true
    if ([cur.name, ...(cur.was ?? [])].some((word) => WAGE_WORDS.has(fold(word.trim())))) return true
    const under: string | undefined = [...cur.steps].sort((a, z) => (a.from < z.from ? -1 : 1)).at(-1)?.under
    if (under === 'wages') return true
    cur = under ? byId.get(under) : undefined
  }
  return false
}

/** True when a category name refers to wages / payroll (including house-defined children of `wages`). */
export function isWageHeap(here: Pick<World, 'all'>, heap: string | undefined): boolean {
  const key = fold((heap ?? '').trim())
  if (!key) return false
  if (WAGE_WORDS.has(key)) return true
  const costs = here.all('cost')
  const byId = new Map(costs.map((one) => [one.id, one]))
  return costs.some((one) => [one.name, ...(one.was ?? [])].some((word) => fold(word.trim()) === key) && isWageCost(byId, one))
}

/** True when a bill (or the bill it reverses via `turns`) carries wages. */
export function isWageBill(here: Pick<World, 'all' | 'one'>, bill: Pick<Bill, 'heap' | 'turns'>): boolean {
  if (isWageHeap(here, bill.heap)) return true
  if (!bill.turns) return false
  const target = here.one('bill', bill.turns)
  return !!target && isWageHeap(here, target.heap)
}
