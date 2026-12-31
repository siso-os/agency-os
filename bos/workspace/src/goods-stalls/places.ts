// origin: a partner's rules, taken over as code and set on our own tables.
// Where each product stands: the shop online and every other place it is sold at, a cell for each. A cell says whether it is there, and what it still
// lacks to be there well. It is read off the product, never typed twice. No page in here.
import { newId, type Table } from '../base/model.ts'
import type { Box } from '../base/box.ts'
import { costIn } from '../goods-prices/reprice.ts'
import type { Thing } from '../goods/list.ts'

/** What it lacks. Without a name, a price or enough pictures nobody can put it there; without words, or with none left, it stands there badly. */
export type Lack = 'name' | 'price' | 'photos' | 'words' | 'stock'
export type Cost = 'under' | 'ok' | 'unknown'
const MUST = new Set<Lack>(['name', 'price', 'photos'])
export interface Place { id: string; name: string; /** The tick that says it stands there; nothing: nobody keeps that yet. */ on?: string; /** The price it has there. */ price: string; /** So many pictures at least. */ photos: number }
export interface Cell { place: Place; on: boolean; lacks: Lack[]; /** Pictures that are missing. */ short: number; /** Nothing that has to be there is missing. */ can: boolean; /** Whether the price at this place sits below cost, at/above cost, or has no cost to compare. */ cost: Cost }
/** Our own shop online. No other place can have this id. */
export const OWN = '@own'
const LEAST = 1, TOP = 20

export function placesOf(table: Table, web: string): Place[] {
  const sell = table.sell!, has = (id: string | undefined) => (id && table.fields.some((one) => one.id === id && one.type === 'check') ? { on: id } : {}), least = (n: number | undefined) => (Number.isInteger(n) && n! >= 1 && n! <= TOP ? n! : LEAST)
  return [...(sell.online ? [{ id: OWN, name: web, ...has(sell.online), price: 'price', photos: least(sell.photos) }] : []), ...(sell.channels ?? []).map((one) => ({ id: one.id, name: one.name, ...has(one.on), price: one.id, photos: least(one.photos) }))]
}
export function cellAt(one: Thing, place: Place): Cell {
  const cents = one.prices.find((each) => each.id === place.price)?.cents, buy = costIn(one), cost: Cost = cents === undefined || buy === undefined ? 'unknown' : cents < buy ? 'under' : 'ok'
  const short = Math.max(0, place.photos - one.pictures.length), lacks: Lack[] = [...(one.name.trim() ? [] : ['name' as const]), ...(cents === undefined ? ['price' as const] : []), ...(short ? ['photos' as const] : []), ...(one.table.sell!.words && !one.words ? ['words' as const] : []), ...(one.state === 'out' ? ['stock' as const] : [])]
  // What has no name or no price is sold nowhere, whatever a tick says.
  return { place, on: !!place.on && one.row.values[place.on] === true && !lacks.includes('name') && !lacks.includes('price'), lacks, short, can: !!place.on && !lacks.some((each) => MUST.has(each)), cost }
}
export type Show = 'all' | /** there, and not well */ 'care' | /** it could be there today */ 'ready' | /** something has to be done first */ 'lacks'
/** `at`: only this place counts. */
export const shows = (cells: Cell[], show: Show, at = ''): boolean => { const some = cells.filter((one) => one.place.on && (!at || one.place.id === at)); return show === 'all' || some.some((one) => (show === 'care' ? one.on && one.lacks.length > 0 : show === 'ready' ? !one.on && one.can : !one.on && !one.can)) }
/** Put there, or taken off, as one step. What cannot stand there is left alone, and a second time changes nothing. */
export function stand(box: Box, some: Thing[], place: Place, on: boolean, may: (one: Thing, field: string) => boolean = () => true, ask?: (one: Thing, cell: Cell) => boolean): number {
  return box.together(() => {
    let n = 0; for (const one of some) { const row = box.one('row', one.id), cell = cellAt(one, place); if (!row || row.bin || !place.on || !may(one, place.on) || (on && !cell.can) || (row.values[place.on] === true) === on || (on && cell.cost === 'under' && ask && !ask(one, cell))) continue; box.patch('row', row.id, { values: { ...row.values, [place.on]: on || undefined }, at: Date.now(), by: box.me }); n += 1 }
    return n
  })
}
/** From now on it is kept whether a product stands there: a tick in a column of its own. */
export function keepPlace(box: Box, table: Table, id: string, name: string): void {
  const now = box.one('table', table.id) ?? table, field = { id: newId(), name, type: 'check' as const }; if (now.sell!.channels?.find((one) => one.id === id)?.on) return
  box.patch('table', table.id, { fields: [...now.fields, field], sell: { ...now.sell!, channels: now.sell!.channels!.map((one) => (one.id === id ? { ...one, on: field.id } : one)) } })
}
/** How many pictures a place asks for. Anything but a whole number from 1 to 20 changes nothing. */
export function askPhotos(box: Box, table: Table, id: string, n: number): boolean {
  const now = box.one('table', table.id) ?? table, sell = now.sell!; if (!Number.isInteger(n) || n < 1 || n > TOP) return false
  box.patch('table', table.id, { sell: id === OWN ? { ...sell, photos: n } : { ...sell, channels: sell.channels!.map((one) => (one.id === id ? { ...one, photos: n } : one)) } }); return true
}
