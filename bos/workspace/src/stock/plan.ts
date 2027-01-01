// origin: a partner's reorder list, taken over as code and set on the box. What to order today: for every thing on a shelf how fast it sells, how long its
// supplier takes, when it runs out and how many to ask for. It reads the shelf, the sales and the purchases; only an order writes anything.
import type { Box } from '../base/box.ts'
import { loadOf, untilNext, wishOf } from './load.ts'
import { rowName } from '../base/links.ts'
import { newId, type Buy, type Row, type Stock, type Table } from '../base/model.ts'
import { tookOf } from '../buying/took.ts'
import { dayKey } from '../fields/values.ts'
import { STILL, WINDOW, needOf, whole, type Need } from './need.ts'
import { dayOn, daysFrom, itemOf, pathOf, soldBy, type Item } from './shelf.ts'
import { flowsOf, stockOf, tidy } from './stock.ts'

/** Nobody said how long they take, and nothing of theirs shows it: what the house says for everybody, else two weeks. */
export const USUALLY = 14
export const usualIn = (stock: Pick<Stock, 'usually'> | undefined): number => (stock?.usually && stock.usually > 0 ? stock.usually : USUALLY)
/** `said`: somebody set it. `took`: read off so many of their last deliveries. */
export interface Lead { days: number; by: 'said' | 'took' | 'usual'; of?: number }
/** `order`: it is time. `slow`: no more of it. `early`: too little is known. `fine`: enough for now. */
export type Stage = 'order' | 'slow' | 'early' | 'fine'
export interface Plan extends Need {
  row: Row; table: Table; item: Item; /** Whom it is ordered from: who brought it the last time, else who is written on it. */ from?: string; who: string
  /** Here. What is on its way counts what is in a draft, and `have` is all of it less what is promised. */
  level: number; held: number; coming: number; have: number
  lead: Lead; stage: Stage
  /** So many days until the last one goes, and that day. `late`: before new goods could be here. */
  lasts?: number; out?: string; late: boolean
  /** The last days one by one, as far back as it is known: how many went, and how many were here at the end of it. */
  path: { day: string; sold: number; left: number }[]
  /** Days it was here to be sold, days with a sale, and days since the last one. */
  days: number; sales: number; idle?: number
}

/** How long goods of each supplier take: from the day a purchase was written down to the day it came, the middle one of the last five. What was written down only once it was here says nothing. */
export function leadsOf(buys: readonly Buy[]): Map<string, Lead> {
  const by = new Map<string, number[]>()
  for (const one of [...buys].sort((a, z) => z.day.localeCompare(a.day))) if (one.state === 'in' && one.from && one.steps[0]) { const n = daysFrom(dayKey(one.steps[0].at), one.day), had = by.get(one.from) ?? []; if (n >= 1 && had.length < 5) by.set(one.from, [...had, n]) }
  return new Map([...by].flatMap(([id, days]): [string, Lead][] => (days.length < 2 ? [] : [[id, { days: Math.ceil(tookOf(days).middle!), by: 'took', of: days.length }]])))
}
interface Bought { from: Map<string, string>; drafts: Map<string, number>; leads: Map<string, Lead> }
const boughtOf = (box: Box): Bought => {
  const buys = box.all('buy'), from = new Map<string, string>(), drafts = new Map<string, number>()
  for (const one of [...buys].sort((a, z) => z.day.localeCompare(a.day) || z.at - a.at)) for (const line of one.lines) { if (one.state === 'in' && one.from && !from.has(line.stock) && box.one('row', one.from)) from.set(line.stock, one.from); if (one.state === 'draft') drafts.set(line.stock, tidy((drafts.get(line.stock) ?? 0) + line.count)) }
  return { from, drafts, leads: leadsOf(buys) }
}
export function planOf(box: Box, table: Table, row: Row, today = dayKey(Date.now()), bought = boughtOf(box)): Plan | undefined {
  const stock = stockOf(table), item = stock && itemOf(box, table, row, today); if (!stock || item?.level === undefined) return undefined
  const level = item.level, written = [row.values[stock.from ?? '']].flat()[0], from = bought.from.get(row.id) ?? (typeof written === 'string' && box.one('row', written) ? written : undefined)
  const { gone } = flowsOf(box, table, row, today), sold = soldBy(gone), path = (pathOf(box, table, row, today, WINDOW - 1, { level, gone })?.path ?? []).map(({ day, n }) => ({ day, left: n, sold: sold.get(day) ?? 0 })), each = path.map((one) => one.sold).filter((n) => n > 0), days = path.filter((one) => one.left > 0 || one.sold > 0).length
  // The goods of a draft are the ones the shelf waits for, when it waits for as many.
  const draft = bought.drafts.get(row.id) ?? 0, coming = tidy(item.coming + Math.max(0, draft - (row.coming?.n ?? 0))), have = tidy(level - item.held + coming)
  const set = stock.comes?.[from ?? ''], lead: Lead = set && set > 0 ? { days: set, by: 'said' } : bought.leads.get(from ?? '') ?? { days: usualIn(stock), by: 'usual' }
  const need = needOf({ sold: each, days, lead: lead.days, have, owed: Math.max(0, tidy(-level - coming)), low: item.low, full: item.full, pack: item.pack, least: item.least })
  const last = [...sold.keys()].sort().at(-1), oldest = item.lots?.lots.filter((one) => one.left > 0).map((one) => one.batch.came).sort()[0], since = last ?? oldest, idle = since ? daysFrom(since, today) : undefined, slow = level > 0 && idle !== undefined && idle >= STILL, lasts = need.rate ? Math.max(0, level / need.rate) : undefined
  const plan: Plan = {
    ...need, ...(slow ? { due: false, n: 0 } : {}), row, table, item, ...(from ? { from } : {}), who: from ? rowName(box, from) : item.from, level, held: item.held, coming, have, lead,
    stage: slow ? 'slow' : need.due ? 'order' : need.rate === undefined && need.line === undefined ? 'early' : 'fine',
    ...(lasts === undefined ? {} : { lasts, out: dayOn(today, Math.ceil(lasts)) }), late: lasts !== undefined && lasts <= lead.days, path, days, sales: each.length, ...(idle === undefined ? {} : { idle }),
  }
  // Who sends a container every so often: there is no other chance until the next one, so it is filled up for all of that time.
  const load = loadOf(plan), upTo = load && untilNext(plan, load.every); return load && upTo !== undefined ? { ...plan, upTo, n: plan.stage === 'order' ? wishOf(plan, load.every) : 0 } : plan
}
/** Every thing somebody counted, the one that runs out first on top; what nobody can say a day for comes after. */
export function plansOf(box: Box, today = dayKey(Date.now())): Plan[] {
  const bought = boughtOf(box), tables = new Map(box.all('table').filter((one) => stockOf(one)).map((one) => [one.id, one]))
  return tables.size ? box.all('row').flatMap((row) => { const table = tables.get(row.table), plan = table && !row.bin && planOf(box, table, row, today, bought); return plan ? [plan] : [] }).sort((a, z) => (a.lasts ?? (a.level > 0 ? 1e6 : 0)) - (z.lasts ?? (z.level > 0 ? 1e6 : 0)) || a.item.name.localeCompare(z.item.name)) : []
}
/** So many of it as its supplier sells them. */
export const asSold = (one: Pick<Plan, 'item'>, n: number) => whole(n, one.item.pack, one.item.least)

/** How long this supplier takes, as somebody says it. Nothing said: it is read off their deliveries again. */
export function sayLead(box: Box, table: Table, from: string, days: number | undefined): void {
  const stock = stockOf(table); if (!stock) return
  const comes = { ...stock.comes }; if (days && days > 0) comes[from] = Math.round(days); else delete comes[from]
  box.patch('table', table.id, { stock: { ...stock, comes } })
}
/** How many are in a box, or the fewest they sell. A table without a column for it gets one. */
export function sayTerm(box: Box, plan: Pick<Plan, 'row' | 'table'>, term: 'pack' | 'least' | 'm3' | 'kg', name: string, n: number | undefined): void {
  box.together(() => {
    const table = box.one('table', plan.table.id), row = box.one('row', plan.row.id), stock = stockOf(table); if (!table || !row || !stock) return
    // A column of words ("220 × 95 × 85 cm") stays as it was written: the number gets a column of its own.
    let field = table.fields.find((one) => one.id === stock[term] && one.type === 'number')?.id
    if (!field) { field = newId(); box.patch('table', table.id, { fields: [...table.fields, { id: field, name, type: 'number' }], stock: { ...stock, [term]: field } }) }
    box.patch('row', row.id, { values: { ...row.values, [field]: n && n > 0 ? n : null }, at: Date.now(), by: box.me })
  })
}
