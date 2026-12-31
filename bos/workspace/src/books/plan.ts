// origin: a partner's rules, taken over and set on the box. What we meant to sell beside what we sold, month by month and way by way; and of the difference, how
// much is that more or fewer were sold, how much that they went another way, and how much that each brought more or less. The three are the difference, to the cent. Pure.
import type { Box } from '../base/box.ts'
import type { SalesPlan } from '../base/model.ts'
import { CHANNELS, type Channel } from '../order-rules/sales.ts'
import { sumUp, within, type Fact, type Here } from '../profit/earned.ts'
import { monthOn, periodOf } from '../profit/period.ts'

export const planId = (month: string, channel?: string) => `${month} ${channel ?? ''}`
export interface Split { /** More or fewer were sold. */ number: number; /** They went where one brings more, or less. */ mix: number; /** Each brought more, or less. */ price: number }
export interface PlanRow { channel?: Channel; plan?: number; n?: number; cents: number; many: number; /** Where it would be today, when it runs evenly. */ due?: number; diff?: number; kept?: SalesPlan; /** Nobody set it: it is the ways of selling together. */ added?: true }
export interface PlanMonth { month: string; rows: PlanRow[]; all: PlanRow; split?: Split; is: 'past' | 'runs' | 'ahead' }

/** `a × b ÷ c` in whole cents, half away from nothing. A count may have a part: it is taken in thousandths. */
function part(cents: number, many: number, of: number): number { const a = BigInt(cents) * BigInt(Math.round(many * 1000)), c = BigInt(Math.round(of * 1000)); if (!c) return 0; const less = a < 0n !== c < 0n, x = a < 0n ? -a : a, y = c < 0n ? -c : c, n = Number((2n * x + y) / (2n * y)); return less ? 0 - n : n }
/** Ways nobody planned are taken at what one was to bring on the whole. */
export function splitOf(rows: readonly Pick<PlanRow, 'plan' | 'n' | 'cents' | 'many'>[]): Split | undefined {
  const plans = rows.filter((one) => one.plan !== undefined); if (!plans.length || plans.some((one) => !one.n)) return undefined
  const sum = (of: (one: (typeof rows)[number]) => number) => rows.reduce((n, one) => n + of(one), 0), meant = sum((one) => one.plan ?? 0), count = sum((one) => one.n ?? 0), came = sum((one) => one.cents), many = sum((one) => one.many)
  const even = part(meant, many, count), so = sum((one) => (one.plan !== undefined ? part(one.plan, one.many, one.n!) : part(meant, one.many, count)))
  return { number: even - meant, mix: so - even, price: came - so }
}
export function planOf(here: Here, facts: readonly Fact[], month: string, today: string): PlanMonth {
  const span = periodOf(month)!, inIt = within(facts, span.from, span.until), is = today > span.until ? 'past' : today < span.from ? 'ahead' : 'runs', days = Number(span.until.slice(8)), gone = is === 'past' ? days : is === 'ahead' ? 0 : Number(today.slice(8))
  const row = (channel: Channel | undefined): PlanRow => { const kept = here.one('plan', planId(month, channel)), { net, n } = sumUp(channel ? inIt.filter((one) => one.channel === channel) : inIt, false); return { ...(channel ? { channel } : {}), ...(kept ? { kept, plan: kept.cents, ...(kept.n ? { n: kept.n } : {}) } : {}), cents: net, many: n } }
  const rows = CHANNELS.map(row).filter((one) => one.plan !== undefined || one.cents || one.many), plans = rows.filter((one) => one.plan !== undefined); let all = row(undefined)
  if (all.plan === undefined && plans.length) all = { ...all, plan: plans.reduce((n, one) => n + one.plan!, 0), ...(plans.every((one) => one.n) ? { n: plans.reduce((n, one) => n + one.n!, 0) } : {}), added: true }
  const against = (one: PlanRow): PlanRow => { if (one.plan === undefined || is === 'ahead') return one; const due = part(one.plan, gone, days); return { ...one, due, diff: one.cents - due } }
  // A month that runs has sold for some days only: which part of the difference is what, is said when it is over.
  const split = is !== 'past' ? undefined : all.added || (plans.length && plans.reduce((n, one) => n + one.plan!, 0) === all.plan) ? splitOf(rows) : splitOf([all])
  return { month, rows: rows.map(against), all: against(all), ...(split ? { split } : {}), is }
}
/** What to begin with: the same month a year ago, else the last one. */
export function planLike(facts: readonly Fact[], month: string): { channel: Channel; cents: number; n: number }[] {
  for (const back of [-12, -1, -2]) { const span = periodOf(monthOn(month, back))!, inIt = within(facts, span.from, span.until), all = CHANNELS.flatMap((channel) => { const { net, n } = sumUp(inIt.filter((one) => one.channel === channel), false); return net > 0 && n > 0 ? [{ channel, cents: net, n: Math.max(1, Math.round(n)) }] : [] }); if (all.length) return all }
  return []
}
export function setPlan(box: Box, month: string, channel: Channel | undefined, said: { cents?: number; n?: number; why?: string }): void {
  const id = planId(month, channel), had = box.one('plan', id), next: SalesPlan = { ...(had ?? { id, month, ...(channel ? { channel } : {}), cents: 0 }), ...said, by: box.me, at: Date.now() }
  if (!next.cents && next.cogsBps === undefined && !next.asks && !next.steps?.length && !Object.keys(next.reasons ?? {}).length) { if (had) box.drop('plan', id); return }
  if (!next.n) delete next.n; if (!next.why?.trim()) delete next.why
  box.put('plan', next)
}
