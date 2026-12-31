// origin: a partner's rules, taken over and set on the box. What may be spent on one thing in a month, and whether this month will keep to it. The pace is the
// cost's own: rent goes on the first and adverts go every day, so what is usual by today is read from its last twelve months. Pure but for the three deeds.
import type { Box } from '../base/box.ts'
import type { Budget, Lang } from '../base/model.ts'
import { isOwner, type World } from '../base/line.ts'
import { costsOf, type Costs } from './costs.ts'
import { monthOn, periodOf } from './period.ts'
import type { Piece } from './statement.ts'

// Use a full seasonal cycle. Under one quarter of observations, use calendar progress.
// Bound early extrapolation to five times the amount already recorded.
export const LOOKS = 12
export const FEWEST = LOOKS / 4
export const FLOOR = 1 / 5
export interface Spent { month: string; day: number; cents: number }
export interface Pace { share: number; by: 'months' | 'days'; months: number }
export interface Run { ends: number; allowed?: number; is: 'none' | 'fine' | 'ahead' | 'over' }

const sum = (items: readonly Spent[]) => items.reduce((total, item) => total + item.cents, 0)
const lastDay = (month: string) => Number(periodOf(month)!.until.slice(-2))
const fraction = (value: number) => Math.min(1, Math.max(value, 0))
export function paceBy(past: readonly Spent[], day: number, long: number): Pace {
  const history = new Map<string, { cutoff: number; toDate: number; total: number }>()
  for (const entry of past) {
    const month = history.get(entry.month) ?? { cutoff: Math.min(day, lastDay(entry.month)), toDate: 0, total: 0 }
    month.total += entry.cents
    if (entry.day <= month.cutoff) month.toDate += entry.cents
    history.set(entry.month, month)
  }
  let months = 0, progress = 0
  for (const { total, toDate } of history.values()) {
    if (total <= 0) continue
    progress += fraction(toDate / total)
    months++
  }
  if (months < FEWEST) return { months, by: 'days', share: fraction(day / long) }
  return { months, by: 'months', share: progress / months }
}
export function runOf(spent: number, budget: number | undefined, pace: Pace): Run {
  const elapsed = Math.max(FLOOR, pace.share), ends = Math.round(spent / elapsed)
  if (budget === undefined) return { is: 'none', ends }
  const is = spent > budget ? 'over' : budget < ends ? 'ahead' : 'fine'
  return { is, ends, allowed: Math.round(elapsed * budget) }
}

export interface Kept { /** The cost, and the large one it is in. */ cost: string; top: string; budget?: number; asks?: Budget['asks']; spent: number; /** What it usually is: the middle of its last months. */ usual: number; pace: Pace; run: Run }
const spentOf = (pieces: readonly Piece[], cost: string, from: string, until: string): Spent[] => pieces.flatMap((one) => (one.part === 'spend' && one.cost === cost && one.day.slice(0, 7) >= from && one.day.slice(0, 7) <= until ? [{ month: one.day.slice(0, 7), day: Number(one.day.slice(8)), cents: -one.cents }] : []))
const middle = (list: number[]) => { const all = [...list].sort((a, z) => a - z), n = all.length; return !n ? 0 : n % 2 ? all[(n - 1) / 2]! : Math.round((all[n / 2 - 1]! + all[n / 2]!) / 2) }
/** Every cost with a budget in that month, or that was paid for in the last months; those that need a look first. */
export function budgetsOf(world: Pick<World, 'all' | 'one'>, pieces: readonly Piece[], costs: Costs, month: string, today: string): Kept[] {
  const from = monthOn(month, -LOOKS), last = monthOn(month, -1), set = new Map(world.all('budget').flatMap((one) => (one.month === month ? [[one.cost, one] as const] : []))), long = lastDay(month), day = today.slice(0, 7) > month ? long : today.slice(0, 7) < month ? 0 : Number(today.slice(8))
  const ids = new Set([...set].flatMap(([id, one]) => (one.cents !== undefined || one.asks ? [id] : []))); for (const one of pieces) if (one.part === 'spend' && one.cost && !one.cost.startsWith('~') && one.day.slice(0, 7) >= monthOn(month, -3) && one.day.slice(0, 7) <= month) ids.add(one.cost)
  const rank = { over: 0, ahead: 1, fine: 2, none: 3 }
  return [...ids].map((cost): Kept => {
    const past = spentOf(pieces, cost, from, last), one = set.get(cost), spent = sum(spentOf(pieces, cost, month, month).filter((each) => each.day <= Math.max(day, 1) || day === long)), pace = paceBy(past, day, long), by = new Map<string, number>(); for (const each of past) by.set(each.month, (by.get(each.month) ?? 0) + each.cents)
    return { cost, top: costs.of(costs.name(cost), `${month}-01`).top, ...(one?.cents === undefined ? {} : { budget: one.cents }), ...(one?.asks ? { asks: one.asks } : {}), spent, usual: middle([...by.values()]), pace, run: runOf(spent, one?.cents, pace) }
  }).sort((a, z) => rank[a.run.is] - rank[z.run.is] || (z.budget ?? z.usual) - (a.budget ?? a.usual) || (a.cost < z.cost ? -1 : 1))
}

export const budgetId = (month: string, cost: string) => `${month} ${cost}`
/** An owner sets it. Whoever else keeps the books asks for it, and it waits; a newer amount takes the place of the one that waited. */
export function setBudget(box: Box, month: string, cost: string, cents: number, why?: string): 'amount' | Budget {
  if (!Number.isSafeInteger(cents) || cents < 0) return 'amount'
  const id = budgetId(month, cost), had = box.one('budget', id), at = Date.now(), by = box.me, base = { id, month, cost, by: had?.by ?? by, at: had?.at ?? at }
  if (had?.cents === cents && !had.asks) return had
  return box.put('budget', isOwner(box.one('person', by)) ? { ...base, cents, steps: [...(had?.steps ?? []), { cents, by, at, yes: { by, at } }] } : { ...base, ...(had?.cents === undefined ? {} : { cents: had.cents }), asks: { cents, by, at, ...(why?.trim() ? { why: why.trim() } : {}) }, steps: had?.steps ?? [] })
}
export function answerBudget(box: Box, id: string, yes: boolean, why = ''): 'gone' | 'own' | 'owner' | 'why' | Budget {
  const had = box.one('budget', id), asks = had?.asks, by = box.me, at = Date.now()
  if (!had || !asks) return 'gone'
  if (asks.by === by) return 'own'
  if (!isOwner(box.one('person', by))) return 'owner'
  if (!yes && !why.trim()) return 'why'
  const { asks: _, ...rest } = had, step = { cents: asks.cents, by: asks.by, at: asks.at }
  return box.put('budget', yes ? { ...rest, cents: asks.cents, steps: [...had.steps, { ...step, yes: { by, at } }] } : { ...rest, steps: [...had.steps, { ...step, no: { by, at, why: why.trim() } }] })
}

const SAYS: Record<Lang, Record<'ahead' | 'over', string>> = { en: { ahead: '{c}: at this rate {m} ends over its budget', over: '{c} has gone over its budget for {m}' }, vi: { ahead: '{c}: với đà này {m} sẽ vượt ngân sách', over: '{c} đã vượt ngân sách {m}' } }
/** Those of this month that will run over, or have: an owner is told of each once, before it happens where that can be seen. The name of the notice is what keeps it to once. */
export function tellBudgets(box: Box, pieces: readonly Piece[], today: string): number {
  const lang = box.one('house', 'house')?.lang ?? 'en', month = today.slice(0, 7), costs = costsOf(box), named = new Intl.DateTimeFormat(lang, { month: 'long' }).format(new Date(`${month}-15T12:00`)), owners = box.all('person').filter((one) => isOwner(one) && !one.left && !one.agent); let told = 0
  for (const one of budgetsOf(box, pieces, costs, month, today)) if (one.run.is === 'ahead' || one.run.is === 'over') for (const { id: to } of owners) {
    const { is } = one.run, id = `budget ${month} ${one.cost} ${is} ${to}`; if (box.one('notice', id)) continue
    told += 1; box.quietly(() => box.put('notice', { id, to, by: to, at: Date.now(), words: SAYS[lang][is].replace('{c}', costs.name(one.cost)).replace('{m}', named), on: { of: 'budget', id: budgetId(month, one.cost) } }))
  }
  return told
}
