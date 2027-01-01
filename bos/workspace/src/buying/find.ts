// origin: a partner's buying, taken over as code and set on the box. The things that can be bought: the rows of every table that lies on a shelf or is
// for sale. The till, the shop and the shelves read the same rows; there is no second list of products here.
import type { Row, Table } from '../base/model.ts'
import type { Box } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import { lotsOf, stockOf } from '../stock/stock.ts'
import { costNow } from '../stock/goods.ts'
import { itemOf } from '../stock/shelf.ts'
import { plainCode } from '../base/code.ts'

export interface Thing { id: string; name: string; /** What it is known by, the first one shown. */ codes: string[]; brand: string; level?: number; unit: string; /** So many come in a box. */ pack?: number; /** Each piece has a number of its own. */ pieces: boolean; /** The row it is usually bought from, or that name. */ from?: string; /** Empty is a thing without one. */ picture: string }
const text = (value: unknown) => (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '')
/** The first of its pictures. */
const faceOf = (table: Table, row: Row): string => { const shown = table.sell?.picture ? [row.values[table.sell.picture]].flat()[0] : ''; return typeof shown === 'string' ? shown : '' }
export const pictureOf = (box: Box, id: string): string => { const row = box.one('row', id), table = row && box.one('table', row.table); return row && table ? faceOf(table, row) : '' }
/** Tables that have shelves, or that sell something. */
export const shelves = (box: Pick<Box, 'all'>): Table[] => box.all('table').filter((one) => !!stockOf(one) || !!one.sell)
export function thingOf(box: Box, table: Table, row: Row): Thing {
  const stock = stockOf(table), field = (id: string | undefined) => (id ? table.fields.find((one) => one.id === id) : undefined), brand = field(table.sell?.brand), item = stock ? itemOf(box, table, row) : undefined, seller = field(stock?.from), to = seller ? [row.values[seller.id]].flat()[0] : undefined
  return { id: row.id, name: rowName(box, row.id), codes: `${text(row.values[table.sell?.code ?? ''])} ${text(row.values[table.sell?.barcode ?? ''])}`.split(/[,;\s]+/).map(plainCode).filter(Boolean), brand: brand ? brand.options?.find((one) => one.id === row.values[brand.id])?.label ?? text(row.values[brand.id]) : '', unit: item?.unit ?? '', pieces: !!row.lots?.pieces, picture: faceOf(table, row),
    ...(item?.pack ? { pack: item.pack } : {}), ...(item?.level === undefined ? {} : { level: item.level }), ...(typeof to === 'string' && to ? { from: to } : {}) }
}
/** What one cost the last time: what the table says, else the newest batch that has a price. */
export const lastCost = (box: Box, table: Table, row: Row): number | undefined => costNow(box, table, row) ?? [...(lotsOf(box, table, row)?.lots ?? [])].sort((a, z) => z.batch.at - a.batch.at).find((one) => one.cents !== undefined)?.cents
/** The code a line is told by, beside its name. */
export function codeOf(box: Box, id: string): string { const row = box.one('row', id), table = row && box.one('table', row.table); return row && table?.sell?.code ? text(row.values[table.sell.code]).split(/[,;\s]+/)[0] ?? '' : '' }
export function thingsOf(box: Box): Thing[] {
  const tables = new Map(shelves(box).map((one) => [one.id, one]))
  return tables.size ? box.all('row').flatMap((row) => { const table = tables.get(row.table); if (!table || row.bin) return []; const one = thingOf(box, table, row); return one.name ? [one] : [] }) : []
}
export interface Seller { id: string; name: string; code: string }
/** Everybody things are bought from: the rows of the tables a shelf points at for that. */
export function sellersOf(box: Box): Seller[] {
  const tables = new Set(box.all('table').flatMap((one) => { const field = one.fields.find((each) => each.id === stockOf(one)?.from); return field?.type === 'link' && field.to ? [field.to] : [] }))
  return tables.size ? box.all('row').filter((one) => tables.has(one.table) && !one.bin).map((one) => ({ id: one.id, name: rowName(box, one.id), code: '' })).filter((one) => one.name).sort((a, z) => a.name.localeCompare(z.name)) : []
}
