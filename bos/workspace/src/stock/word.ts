// origin: a partner's rules, taken over as code and set on the box. The one word that is said of a product wherever it is sold: sold out, only so many
// left, on its way, new, or here. Nobody types it. What is kept for somebody, and what is sold only as itself, is not there to be sold.
import type { Box } from '../base/box.ts'
import type { House, Row, Table } from '../base/model.ts'
import { dayKey } from '../fields/values.ts'
import { setFree } from '../making/recipe.ts'
import { lotsOf, piecesOf, standOf, stockOf, tripsOf } from './stock.ts'

export type ShelfIs = 'out' | 'coming' | 'few' | 'new' | 'here'
/** `n`: how many are left, when they are few. `day`: when more comes, where a purchase says so. `more`: some is on its way, whatever the word is. */
export interface ShelfWord { is: ShelfIs; n?: number; day?: string; more?: true }
export interface ShelfRule { few: number; fresh: number }
export const RULE: ShelfRule = { few: 3, fresh: 14 }
const within = (value: unknown, least: number, most: number, usual: number) => (typeof value === 'number' && Number.isInteger(value) && value >= least && value <= most ? value : usual)
/** What the house says, and what is usual where it says nothing that can be meant. */
export const shelfRule = (house: Pick<House, 'shelf'> | undefined): ShelfRule => ({ few: within(house?.shelf?.few, 0, 20, RULE.few), fresh: within(house?.shelf?.fresh, 0, 90, RULE.fresh) })
/** The first that fits. `since`: so many days ago the last of it came in. */
export function wordFor({ free, coming, day, since }: { free: number; coming: number; day?: string; since?: number }, { few, fresh }: ShelfRule): ShelfWord {
  const left = Math.max(0, Math.floor(free)), more = coming > 0 ? { more: true as const, ...(day ? { day } : {}) } : {}
  if (left < 1) return coming > 0 ? { is: 'coming', ...more } : { is: 'out' }
  if (left <= few) return { is: 'few', n: left, ...more }
  return { is: since !== undefined && since >= 0 && since < fresh ? 'new' : 'here', ...more }
}
const DAY = 86_400_000, days = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / DAY)
type Here = Pick<Box, 'one' | 'all'>
/** The day the next of it is said to be here: when it was sent for, and the days their goods take where somebody said so. */
function dueOf(table: Table, row: Row): string | undefined {
  const from = table.stock?.from && row.values[table.stock.from], who = Array.isArray(from) ? from[0] : from, days = typeof who === 'string' ? table.stock?.comes?.[who] : undefined
  return row.coming && days ? dayKey(row.coming.at + days * DAY) : undefined
}
/** How many can be sold as new, and since when they are here. Nothing, when nobody counts it. */
export function sellable(here: Here, table: Table, row: Row): number | undefined { if (row.make?.as === 'set') return setFree(here, row); const shelf = lotsOf(here, table, row); if (shelf) return shelf.free; const { level, held } = standOf(here as Box, table, row); return level === undefined ? undefined : Math.max(0, level - held) }
export function shelfWord(here: Here, table: Table, row: Row, rule = shelfRule(here.one('house', 'house')), today = dayKey(Date.now())): ShelfWord | undefined {
  const free = stockOf(table) || row.make?.as === 'set' ? sellable(here, table, row) : undefined; if (free === undefined) return
  if (row.make?.as === 'set') return wordFor({ free, coming: 0 }, rule)
  // One that was only laid apart from the others did not come today.
  const own = new Set(row.lots ? piecesOf(here, row).flatMap((one) => (one.own ? [one.batch] : [])) : []), came = [...tripsOf(here, row).flatMap((one) => { const batch = one.do === 'in' && !one.undoes && one.n > 0 && !own.has(one.batch) ? here.one('batch', one.batch) : undefined; return batch && !batch.first ? [batch.came] : [] }), ...(row.slips ?? []).flatMap((one) => (one.n > 0 && !one.order && !one.count ? [dayKey(one.at)] : []))].sort().at(-1), due = dueOf(table, row)
  // A day that is over says nothing any more.
  return wordFor({ free, coming: row.coming?.n ?? 0, ...(due && due >= today ? { day: due } : {}), ...(came ? { since: days(came, today) } : {}) }, rule)
}
/** In words of the counter and of the shop. */
export function sayShelf({ is, n, day }: ShelfWord, vi: boolean, said: (day: string) => string = (one) => one): string {
  if (is === 'few') return vi ? `Chỉ còn ${n}` : `Only ${n} left`
  if (is === 'coming') return day ? (vi ? `Đang về, ${said(day)}` : `On the way, ${said(day)}`) : vi ? 'Đang về' : 'On the way'
  return is === 'out' ? (vi ? 'Hết hàng' : 'Sold out') : is === 'new' ? (vi ? 'Mới về' : 'New in') : vi ? 'Còn hàng' : 'In stock'
}
