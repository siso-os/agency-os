// origin: a partner's supplier page, taken over as code and set on the box. Who a list is from. A supplier is a row of a table, the one the shelves already buy
// from. Where a business has no such table yet, its first list makes one, and the shelves then know where to look.
import type { Box } from '../base/box.ts'
import { newId, type Row, type Supply, type Table } from '../base/model.ts'
import { sellersOf, shelves } from '../buying/find.ts'
import { rowName } from '../base/links.ts'
import { stockOf } from '../stock/stock.ts'
import { iconFor } from '../base/icon-for.ts'
import { makeRow } from '../fields/values.ts'
import type { List } from './read.ts'

/** Those things are bought from, and those a list is from already. */
export function whoSells(box: Box): { id: string; name: string }[] {
  const all = new Map(sellersOf(box).map((one) => [one.id, one.name])); for (const { seller } of box.all('supply')) { const name = rowName(box, seller); if (name) all.set(seller, name) }
  return [...all].map(([id, name]) => ({ id, name })).sort((a, z) => a.name.localeCompare(z.name))
}
export function sellerTable(box: Box): Table | undefined {
  for (const table of shelves(box)) { const from = stockOf(table)?.from, field = table.fields.find((one) => one.id === from), to = field?.type === 'link' && field.to ? box.one('table', field.to) : undefined; if (to) return to }
  const row = box.all('supply').map((one) => box.one('row', one.seller)).find(Boolean); return row && box.one('table', row.table)
}
export interface Words { table: string; one: string; name: string; phone: string; from: string; all: string }
/** One more supplier, by its name. The same name is the same supplier. */
export function addSeller(box: Box, name: string, words: Words): Row {
  const said = name.trim(), had = whoSells(box).find((one) => one.name.toLowerCase() === said.toLowerCase()); if (had) return box.one('row', had.id)!
  return box.together(() => {
    let table = sellerTable(box)
    if (!table) {
      const at = Date.now(), last = Math.max(0, ...box.all('table').map((one) => one.order))
      table = box.put('table', { id: newId(), name: words.table, one: words.one, icon: iconFor(words.table), order: last + 1, by: box.me, at, fields: [{ id: 'name', name: words.name, type: 'text' }, { id: 'phone', name: words.phone, type: 'phone' }], views: [{ id: newId(), name: words.all, kind: 'grid', tests: [], sort: [], hidden: [] }] })
      for (const shelf of shelves(box)) { const stock = shelf.stock; if (stock && !stock.from) { const field = { id: newId(), name: words.from, type: 'link' as const, to: table.id }; box.put('table', { ...shelf, fields: [...shelf.fields, field], stock: { ...stock, from: field.id } }) } }
    }
    return makeRow(box, table, { [table.fields[0]!.id]: said })
  })
}
/** A list at an address: the server reads it in a moment, and every morning after once somebody switched that on. */
export const addLink = (box: Box, made: Pick<Supply, 'name' | 'seller' | 'url' | 'currency'> & Pick<Supply, 'daily'>): Supply => { const at = Date.now(); return box.put('supply', { id: newId(), way: 'link', lines: [], reads: [], changes: [], daily: false, ask: at, by: box.me, at, ...made }) }
/** What a list is called when nobody says: its file, without the end and the dashes. */
export const calledBy = (file: string): string => file.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').trim()
/** How many lines say how many there are, or whether. */
export const withStock = (list: Pick<List, 'lines'>): number => list.lines.filter((one) => one.left !== undefined || one.has !== undefined).length
