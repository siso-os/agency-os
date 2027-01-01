// origin: a partner's rules, taken over as code and set on the box.
// What a product needs before a stranger sees it. A name and a price always; the rest is for the house to say. One that would sell for less than it cost
// stays out whatever it has, for that is always a slip: a lower price for some days is given by a deal (`deals.ts`) and stands beside the usual one.
import { minorDigits } from '@siso-blocks/bos'
import { resolveFacts } from './specs.ts'
import { isFar } from '../base/far.ts'
export { validSpecs, validFactEdit, type Specs, type FactInfo } from './specs.ts'
import type { Box } from '../base/box.ts'
import type { Field, House, Row, Sells, Table } from '../base/model.ts'

/** What can be asked for. `field:<id>`: any other column of the table, as the size. */
export type Ask = 'picture' | 'words' | 'group' | 'brand' | 'code' | `field:${string}`
export type Halt = 'name' | 'price' | 'under' | Ask
const OWN = ['picture', 'words', 'group', 'brand', 'code'] as const
const fieldOf = (table: Pick<Table, 'fields'>, id: string | undefined): Field | undefined => (id ? table.fields.find((one) => one.id === id) : undefined)
const blank = (value: unknown) => value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length)
const columnOf = (sell: Sells, ask: Ask): string | undefined => (ask.startsWith('field:') ? ask.slice(6) : sell[ask as (typeof OWN)[number]])
/** Everything this table could ask for, in the order it is filled in. */
export function asksOf(table: Table): Ask[] {
  const sell = table.sell!, taken = new Set([table.fields[0]?.id, sell.price, sell.was, sell.online, sell.tax, sell.weighed, sell.family, sell.model, table.stock?.field, table.stock?.cost, table.stock?.from, ...OWN.map((one) => sell[one]), ...(sell.channels ?? []).flatMap((one) => [one.field, one.on])])
  const more = [...new Set([...(sell.options ?? []), ...(sell.facts ?? [])])].filter((id) => !taken.has(id) && fieldOf(table, id) && !['check', 'sum', 'live'].includes(fieldOf(table, id)!.type))
  return [...OWN.filter((one) => fieldOf(table, sell[one])), ...more.map((id): Ask => `field:${id}`)]
}
/** What the house asks for. Where it said nothing, a picture. */
export const needsOf = (table: Table): Ask[] => { const can = asksOf(table); return (table.sell!.needs ?? ['picture']).filter((one): one is Ask => can.includes(one as Ask)) }
/** What one says it is called by, for whoever reads the list. */
export const askField = (table: Table, ask: Halt): string | undefined => fieldOf(table, columnOf(table.sell!, ask as Ask))?.name

const inCents = (value: unknown, currency: string) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.round(value * 10 ** minorDigits(currency)) : undefined)
/** Its usual price is less than what one of it cost. Nobody knows what it cost: nothing is said. */
export function isUnder(table: Table, row: Row, house: Pick<House, 'currency'>): boolean {
  const price = fieldOf(table, table.sell!.price), cost = fieldOf(table, table.stock?.cost), own = price?.currency ?? house.currency
  if (!price || !cost || (cost.currency ?? house.currency) !== own) return false
  const asks = inCents(row.values[price.id], own), paid = inCents(row.values[cost.id], own); return asks !== undefined && !!paid && asks < paid
}
/** What keeps it out of the shop. Nothing: it is ready. */
export function haltsOf(table: Table, row: Row, house: Pick<House, 'currency'>): Halt[] {
  const sell = table.sell!, out: Halt[] = []
  if (blank(row.values[table.fields[0]?.id ?? '']) || !String(row.values[table.fields[0]!.id]).trim()) out.push('name')
  if (blank(row.values[sell.price])) out.push('price'); else if (isUnder(table, row, house)) out.push('under')
  const facts = resolveFacts(table, row)
  const needs = facts ? [...needsOf(table).filter(ask => !ask.startsWith('field:')), ...facts.filter(f => !f.hidden && f.rule.web === 'need').map((f): Ask => `field:${f.field.id}`)] : needsOf(table)
  for (const ask of needs) { if (isFar(row, columnOf(sell, ask))) continue; const value = row.values[columnOf(sell, ask) ?? '']; if (blank(value) || (typeof value === 'string' && !value.trim()) || (ask === 'picture' && [value].flat().length < (sell.photos ?? 1))) out.push(ask) }
  return out
}
/** What the shop on the web itself holds back, whatever the tick says: a slip in the price, and what the house has set down that a product needs. */
export const heldBack = (table: Table, row: Row, house: Pick<House, 'currency'>): boolean => isUnder(table, row, house) || ((!!table.sell!.needs || !!resolveFacts(table,row)) && haltsOf(table, row, house).length > 0)

type Shelf = Pick<Box, 'all' | 'one' | 'patch' | 'together'>
/** Sets down what the house asks for, and whether goods go there by themselves from now on. What is ready and not there on that day is left to a hand: somebody kept it out. */
export function setNeeds(box: Shelf, id: string, { needs, self }: { needs: Ask[]; self: boolean }): void {
  const table = box.one('table', id), house = box.one('house', 'house'); if (!table?.sell || !house) return
  const can = asksOf(table), { self: was, needs: _needs, ...rest } = table.sell, next: Table = { ...table, sell: { ...rest, needs: can.filter((one) => needs.includes(one)), ...(self && rest.online ? { self: true } : {}) } }
  box.together(() => { if (self && !was && rest.online) for (const row of box.all('row')) if (row.table === id && !row.bin && !row.stood && !haltsOf(next, row, house).length) box.patch('row', row.id, { stood: true }); box.patch('table', id, { sell: next.sell! }) })
}
/** Puts there what is ready for the first time, where the house let it go by itself. Gives how many. */
export function putReady(box: Shelf): number {
  const house = box.one('house', 'house'), tables = new Map(box.all('table').filter((one) => one.sell?.self && fieldOf(one, one.sell.online)).map((one) => [one.id, one])); if (!house || !tables.size) return 0
  const all = box.all('row').flatMap((row) => { const table = tables.get(row.table); return table && !row.bin && !row.stood ? [{ row, table, on: row.values[table.sell!.online!] === true }] : [] }), fresh = all.filter((one) => !one.on && !haltsOf(one.table, one.row, house).length)
  box.together(() => { for (const { row, on } of all) if (on) box.patch('row', row.id, { stood: true }); for (const { row, table } of fresh) box.patch('row', row.id, { values: { ...row.values, [table.sell!.online!]: true }, stood: true }) })
  return fresh.length
}
export { validOfferBatch, validReport } from './offer-guard.ts'
