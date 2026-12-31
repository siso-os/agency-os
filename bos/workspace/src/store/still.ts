// origin: a partner's report, taken over as rules and set on the box. Money that lies still: what the stock is worth by how long it has lain, which things
// hold most of the old part, and what to do about each. The worth is the one of `lying.ts` and nothing is added up a second time.
import type { Deal, Store } from '../base/model.ts'
import { dealOn } from '../goods-prices/deals.ts'
import { round3 } from '../stock/lots.ts'
import { sumOf, type Lying } from './lying.ts'
import type { Draft } from './slips.ts'
import { openStores } from './stores.ts'

/** Up to 30 days, up to 60, up to 90, and more: the places in `Lying.ages` and `Lying.money`. */
export const AGES = [0, 1, 2, 3] as const
export type Age = (typeof AGES)[number]
/** From here on it lies: over 60 days. */
const LAIN: readonly Age[] = [2, 3]
export type Step = 'sale' | 'move' | 'back'
export interface Still { one: Lying; /** What of it is that old, in pieces, and in cents where we know them. */ n: number; cents?: number; /** It costs less for some days already. */ deal?: Deal
  /** What to do first, and all that can be done. */ step?: Step; can: Step[]; /** The store that has none of it. */ to?: Store; /** Whom the old part came from. */ who?: string }

/** The whole stock, age by age. `cents` together are the stock's value. */
export function agesOf(all: Lying[]): { n: number; cents: number }[] { return AGES.map((age) => ({ n: round3(all.reduce((n, one) => n + ((one.level ?? 0) > 0 ? one.ages[age] : 0), 0)), cents: all.reduce((n, one) => n + (one.money?.[age] ?? 0), 0) })) }

export function shelfSummary(all: Lying[], prices: boolean) {
  const here = all.filter(one => (one.level ?? 0) > 0)
  const total = sumOf(here), ages = agesOf(here)
  const money = prices && total.value !== undefined && here.every(one => one.money && !one.unpriced)
  return { here, total, ages, money }
}

export function choicesFor(each: Still, sell: boolean, move: boolean) {
  const can = each.can.filter(step => step === 'sale' ? sell : move)
  const first = each.step && can.includes(each.step) ? each.step : each.deal ? undefined : can[0]
  return { first, others: can.filter(step => step !== first) }
}

/** The supplier of the oldest batch that still lies here, when it came from somebody. */
const sellerOf = (one: Lying) => [...(one.thing.item?.lots?.lots ?? [])].filter((lot) => lot.left > 0).sort((a, z) => a.batch.came.localeCompare(z.batch.came))[0]?.batch.from?.trim() || undefined
/** Where it lies most: that store sends it on. */
export const mostIn = (one: Lying) => [...one.at].filter(([, n]) => n > 0).sort((a, z) => z[1] - a[1])[0]
/** What can be done, and the first of it by one rule: another store that has none of it tries first, as long as it sells at all; what nobody has bought for
 *  a month goes back to whoever it came from; everything else gets a price for some days. What has such a price already is left to it. */
function stepsOf(one: Lying, stores: Store[], deal: Deal | undefined): Pick<Still, 'step' | 'can' | 'to' | 'who'> {
  const from = mostIn(one), to = from && openStores(stores).find((store) => store.id !== from[0] && !(one.at.get(store.id) ?? 0)), who = sellerOf(one), can: Step[] = [...(one.thing.price !== undefined && !deal ? ['sale' as const] : []), ...(to ? ['move' as const] : []), ...(who && from ? ['back' as const] : [])]
  const step = deal ? undefined : to && one.thing.item?.movedRecently ? 'move' : who && from && !one.month ? 'back' : can[0]
  return { can, ...(step ? { step } : {}), ...(to ? { to } : {}), ...(who ? { who } : {}) }
}
/** What has lain so long, or all that lies: what holds the most money first, then what nobody knows the cost of. */
export function stillIn(all: Lying[], stores: Store[], age?: Age): Still[] {
  const ages: readonly Age[] = age === undefined ? LAIN : [age]
  return all.flatMap((one): Still[] => {
    const n = (one.level ?? 0) > 0 ? round3(ages.reduce<number>((sum, at) => sum + one.ages[at], 0)) : 0; if (n <= 0) return []
    const field = one.thing.table.sell?.price, deal = field ? dealOn(one.thing.row, field) : undefined, cents = one.money ? ages.reduce<number>((sum, at) => sum + one.money![at], 0) : undefined
    return [{ one, n, ...(cents === undefined ? {} : { cents }), ...(deal ? { deal } : {}), ...stepsOf(one, stores, deal) }]
  }).sort((a, z) => (z.cents ?? -1) - (a.cents ?? -1) || z.n - a.n || a.one.name.localeCompare(z.one.name))
}
/** The slip of that step, as a draft: it moves nothing before somebody finishes it. All that lies in the store where most of it is. */
export function slipFor({ one, to, who }: Still, step: 'move' | 'back', note: string, free: (store: string) => number): Draft | undefined {
  const from = mostIn(one)?.[0]; if (from === undefined) return
  const n = free(from), lines = [{ row: one.id, words: one.name, n }]; if (!(n > 0)) return
  return step === 'move' ? to && { do: 'carry', store: from, to: to.id, note, lines } : who ? { do: 'out', why: 'back', who, store: from, note, lines } : undefined
}
