// origin: a partner's rules, taken over as code and set on the box. Only recommend available products with a reason the viewer can verify.
import { toTheEnd, type Bites } from '../base/bites.ts'
import type { Order, Row, Table } from '../base/model.ts'
import type { Box } from '../base/box.ts'
import { leftOf } from '../order-rules/api.ts'
import { costNow } from '../stock/goods.ts'
import { levelOf, stockOf } from '../stock/stock.ts'
import { dayKey } from '../fields/values.ts'
import type { Good } from '../till/goods.ts'
import { addDays } from './post.ts'

export const SINCE = 90, SEASON = 60, YEARS = 3, SHOWN = 12
export type Sits = 'slow' | 'stuck'
export interface Cand { id: string; name: string; group?: string; /** In the last 90 days. */ sold: number; /** In the coming weeks, over the years before that have sales. */ season: number; years: number; /** Of what comes in, the part that stays: 0 to 1. */ margin?: number; /** Nothing: nobody counts it. */ level?: number; sits?: Sits; /** It has a picture; nothing: nowhere to put one. */ pictured?: boolean }
export type Why = { is: 'season'; n: number; years: number } | { is: 'selling'; n: number } | { is: 'sits'; how: Sits; n: number } | { is: 'margin'; percent: number }
export type Angle = 'season' | 'selling' | 'clear'
export interface Push extends Cand { score: number; why: Why[]; angle: Angle }
type Factors = Record<'sold' | 'season' | 'margin' | 'sits', number>
interface Promotion { with: Factors; without: Factors; minimum: { sold: number; season: number } }
declare module '../base/kind.ts' {
  interface HouseFields { promotion?: Promotion }
}
export const WEIGHTS = {
  with: { margin: 0.2, sits: 0.15, season: 0.3, sold: 0.35 },
  without: { margin: 0, sits: 0.2, season: 0.35, sold: 0.45 },
} as const
export const LEAST = { sold: 3, season: 1 } as const
const existing: Promotion = { ...WEIGHTS, minimum: LEAST }
const demo: Promotion = {
  with: { sold: 1/4, season: 1/4, sits: 1/4, margin: 1/4 },
  without: { sold: 1/3, season: 1/3, sits: 1/3, margin: 0 },
  minimum: { sold: 1, season: 1 },
}

export function placesOf(all: readonly number[]): number[] {
  const sorted = [...all].sort((a, b) => a - b), rank = new Map<number, number>()
  for (let start = 0; start < sorted.length;) {
    const value = sorted[start]!
    let end = start + 1
    while (end < sorted.length && sorted[end] === value) end++
    rank.set(value, value > 0 ? (start + end) / (2 * all.length) : 0)
    start = end
  }
  return all.map(value => rank.get(value)!)
}

export function ranked(all: readonly Cand[], costs: boolean, most = 20, policy: Promotion = existing): Push[] {
  const items = all.filter(item => item.level === undefined || item.level > 0)
  const annual = items.map(item => item.years ? item.season / item.years : 0)
  const demand = placesOf(items.map(item => item.sold)), timing = placesOf(annual)
  const returns = placesOf(items.map(item => costs && item.margin && item.margin > 0 ? item.margin : 0))
  const weights = costs ? policy.with : policy.without, result: Push[] = []
  items.forEach((item, i) => {
    const why: Why[] = [], { margin, ...publicFields } = item
    if (timing[i]! >= 0.5 && annual[i]! >= policy.minimum.season) why.push({ is: 'season', years: item.years, n: Math.round(annual[i]!) })
    if (item.sold >= policy.minimum.sold && demand[i]! >= 0.5) why.push({ is: 'selling', n: item.sold })
    if (item.sits && item.level !== undefined) why.push({ is: 'sits', n: item.level, how: item.sits })
    const first = why[0]
    if (!first) return
    if (costs && margin !== undefined && returns[i]! >= 0.6) why.push({ is: 'margin', percent: Math.round(100 * margin) })
    const stock = item.sits === 'stuck' ? 1 : item.sits === 'slow' ? 0.7 : 0.2
    const score = Math.round((demand[i]! * weights.sold + timing[i]! * weights.season + returns[i]! * weights.margin + stock * weights.sits) * 100)
    const angle = first.is === 'sits' ? 'clear' : first.is === 'season' ? 'season' : 'selling'
    result.push({ ...(costs ? item : publicFields), why, angle, score })
  })
  return result.sort((a, b) => b.score - a.score || b.sold - a.sold || (a.id > b.id ? 1 : -1)).slice(0, most)
}
/** Stock that sits: at the pace of the last 90 days there is more than half a year of it, or more than a year. What came in less than 90 days ago has had no time to sell. */
export function sitsOf(level: number | undefined, sold: number, days: number): Sits | undefined {
  if (level === undefined || level <= 0 || days < SINCE) return undefined
  const lasts = sold > 0 ? level / (sold / SINCE) : Infinity
  return lasts > 365 ? 'stuck' : lasts > 182 ? 'slow' : undefined
}

export interface Sold { units: number; /** Before tax, and what those cost, over the lines whose cost is known. */ net: number; cost: number }
/** What went to customers, by product: lately, and in the coming weeks of each year before. */
type SoldLately = { late: Map<string, Sold>; season: Map<string, number>; years: number }
export const soldBy = (...of: Parameters<typeof soldInBites>): SoldLately => toTheEnd(soldInBites(...of))
/** Every `yield` is a place where the server lets somebody's save in (`base/bites.ts`). */
function* soldInBites(orders: readonly Order[], today: string, cost: (id: string) => number | undefined, currency: string): Bites<SoldLately> {
  let n = 0
  const from = addDays(today, -SINCE), late = new Map<string, Sold>(), season = new Map<string, number>(), windows = Array.from({ length: YEARS }, (_, n) => { const back = `${Number(today.slice(0, 4)) - n - 1}${today.slice(4)}`.replace('-02-29', '-02-28'); return { from: back, until: addDays(back, SEASON) } }), had = new Set<number>(), costs = new Map<string, number | undefined>()
  for (const order of orders) {
    if (++n % 1000 === 0) yield
    if (order.state === 'draft' || order.state === 'cancelled') continue
    const day = dayKey(order.at), near = day > from && day <= today, year = near ? -1 : windows.findIndex((one) => day >= one.from && day < one.until)
    if (!near && year < 0) continue
    for (const line of order.lines) {
      if (!line.stock) continue
      const units = leftOf(order, line); if (units <= 0) continue
      if (!near) { had.add(year); season.set(line.stock, (season.get(line.stock) ?? 0) + units); continue }
      const was = late.get(line.stock) ?? { units: 0, net: 0, cost: 0 }; if (!costs.has(line.stock)) costs.set(line.stock, cost(line.stock)); const each = costs.get(line.stock), known = each !== undefined && order.currency === currency && line.count > 0
      late.set(line.stock, { units: was.units + units, net: was.net + (known ? units * line.price / (order.taxIn ? 1 + (Number(line.tax) || 0) / 100 : 1) : 0), cost: was.cost + (known ? units * each : 0) })
    }
  }
  return { late, season, years: had.size }
}
type Here = Pick<Box, 'one' | 'all' | 'me'> & Partial<Pick<Box, 'demo'>>
export interface Pushes { list: Push[]; /** So many were set against each other. */ of: number; years: number; costs: boolean }
/** Read off the orders and the shelves. A cost somebody's role hides never reached this browser, so it takes no part. */
export const pushes = (...of: Parameters<typeof pushesInBites>): Pushes => toTheEnd(pushesInBites(...of))
/** The same for whoever works in bites themselves. */
export function* pushesInBites(box: Here, goods: readonly Good[], today: string): Bites<Pushes> {
  const rows = new Map<string, { row: Row; table: Table }>(), currency = box.one('house', 'house')!.currency
  for (const good of goods) { const row = box.one('row', good.id), table = row && box.one('table', row.table); if (row && table) rows.set(good.id, { row, table }) }
  const cost = (id: string) => { const at = rows.get(id); return at && costNow(box as Box, at.table, at.row) }, { late, season, years } = yield* soldInBites(box.all('order'), today, cost, currency)
  yield
  const all = goods.flatMap((good): Cand[] => {
    const at = rows.get(good.id); if (!at) return []
    const sold = late.get(good.id), level = stockOf(at.table) ? levelOf(box as Box, at.table, at.row) : undefined, units = Math.round((sold?.units ?? 0) * 100) / 100, sits = sitsOf(level, units, Math.round((Date.parse(today) - at.row.made) / 86_400_000))
    return [{ id: good.id, name: good.name, group: good.group, sold: units, season: season.get(good.id) ?? 0, years, ...(level === undefined ? {} : { level }), ...(sits ? { sits } : {}), ...(sold && sold.net > 0 && sold.cost > 0 ? { margin: (sold.net - sold.cost) / sold.net } : {}), ...(at.table.sell?.picture ? { pictured: !!good.picture } : {}) }]
  })
  const costs = all.some((one) => one.margin !== undefined)
  const policy = box.one('house', 'house')?.promotion ?? (box.demo ? demo : existing)
  return { list: ranked(all, costs, 20, policy), of: all.filter(item => item.level === undefined || item.level > 0).length, years, costs }
}
