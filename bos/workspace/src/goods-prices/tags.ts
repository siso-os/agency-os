// origin: a partner's shelf tags (how a changed price puts its tag back on the pile), written anew on the box. Which price tags no longer say what a thing
// costs, which things never had one, and what was printed when. A price is always read at the moment, never carried along from the pile. Pure.
import type { Box } from '../base/box.ts'
import { newId, type House, type PriceTag, type Row, type Table, type TagLine } from '../base/model.ts'
import { MOST_OF } from '../print/picked.ts'
import { sells } from '../till/goods.ts'
import { centsIn, pricesOf, type Thing } from '../goods/list.ts'

/** So many lines stand in one record; a longer print is several, written at the same moment. */
export const LINES = 500
/** The columns a shop asks a price from. What a thing cost the shop is none of them, whatever the table calls it. */
export const askedIn = (table: Table): string[] => (table.sell ? [...new Set([table.sell.price, ...(table.sell.channels ?? []).map((one) => one.field)])].filter((id) => id !== table.stock?.cost && table.fields.some((one) => one.id === id)) : [])
/** The price that stands on their shelves: the one they last printed on labels, else the one over the counter. */
export const tagPrice = (table: Table): string | undefined => { const all = askedIn(table); return all.find((one) => one === table.labels?.price) ?? all[0] }
/** What it asks right now in that column, a price for some days included. */
export function askedNow(table: Table, row: Row, field: string, house: Pick<House, 'currency'>): number | undefined {
  if (!sells(table) || !askedIn(table).includes(field)) return undefined
  const currency = table.fields.find((one) => one.id === table.sell!.price)?.currency ?? house.currency
  return pricesOf(table, row, '', currency, centsIn(row.values[table.sell!.price], currency)).find((one) => one.field === field)?.cents
}

export interface Last extends TagLine { at: number; by: string; had?: true }
/** The tag that hangs there: the last one written down for this thing and this price. */
export function lastTags(tags: readonly PriceTag[]): Map<string, Last> {
  const out = new Map<string, Last>()
  for (const tag of [...tags].sort((a, z) => a.at - z.at)) for (const line of tag.lines) out.set(`${line.row} ${tag.price}`, { ...line, at: tag.at, by: tag.by, ...(tag.had ? { had: true } : {}) })
  return out
}
export interface Wanted { thing: Thing; price: string; /** What the tag says that hangs there. */ was: number; now: number; /** So many tags to print. */ n: number; at: number; /** The price of these days ends then, and its tag comes back. */ until?: number }
export interface Pile { wants: Wanted[]; /** Things with a price that never had a tag. */ none: Thing[]; /** Tags that say what the thing costs. */ right: number }
/** A tag is on the pile while it says another price than the thing has: one whose price went there and back is not. What has no price now has nothing to print. */
export function pileOf(things: readonly Thing[], tags: readonly PriceTag[]): Pile {
  const last = lastTags(tags), wants: Wanted[] = [], none: Thing[] = []; let right = 0
  for (const thing of things) {
    const price = tagPrice(thing.table), ask = price ? thing.prices.find((one) => one.field === price) : undefined; if (!price || ask?.cents === undefined) continue
    const had = last.get(`${thing.id} ${price}`)
    if (!had) none.push(thing)
    else if (had.cents === ask.cents) right += 1
    // Where every piece carried one, only what is left of them needs a new one.
    else wants.push({ thing, price, was: had.cents, now: ask.cents, n: Math.min(MOST_OF, Math.max(1, Math.min(had.n, Math.floor(thing.level ?? had.n)))), at: had.at, ...(ask.deal ? { until: ask.deal.until } : {}) })
  }
  return { wants: wants.sort((a, z) => a.at - z.at || a.thing.name.localeCompare(z.thing.name)), none, right }
}

/** One go at the printer, however many records it took. */
export interface Run { id: string; at: number; by: string; table: string; price: string; had?: true; lines: TagLine[]; n: number }
export function runsOf(tags: readonly PriceTag[]): Run[] {
  const out = new Map<string, Run>()
  for (const tag of tags) {
    const key = [tag.at, tag.by, tag.table, tag.price, tag.had ? 'had' : ''].join(' '), n = tag.lines.reduce((sum, one) => sum + one.n, 0), run = out.get(key)
    if (run) { run.lines.push(...tag.lines); run.n += n } else out.set(key, { id: tag.id, at: tag.at, by: tag.by, table: tag.table, price: tag.price, ...(tag.had ? { had: true } : {}), lines: [...tag.lines], n })
  }
  return [...out.values()].sort((a, z) => z.at - a.at)
}
/** What goes on paper, as the prices stand at this moment; `null` when it is no price a shop asks. Every batch of a thing counts for the thing. */
export function linesFor(box: Pick<Box, 'one'>, table: Table, price: string | undefined, many: readonly { row: string; n: number }[]): TagLine[] | null {
  if (!price || !askedIn(table).includes(price)) return null
  const house = box.one('house', 'house')!, out = new Map<string, TagLine>()
  for (const { row: id, n } of many) {
    const row = n > 0 ? box.one('row', id) : undefined, cents = row && askedNow(table, row, price, house); if (cents === undefined) continue
    const had = out.get(id); if (had) had.n += n; else out.set(id, { row: id, cents, n })
  }
  return [...out.values()]
}
/** Written down once and for good: it is no step that undo takes back, since the paper is out. */
export function writeTags(box: Box, table: Table, price: string, lines: readonly TagLine[], had = false): number {
  if (!lines.length) return 0
  const at = Date.now()
  box.quietly(() => { for (let n = 0; n < lines.length; n += LINES) box.put('tag', { id: newId(), table: table.id, price, lines: lines.slice(n, n + LINES), ...(had ? { had: true } : {}), by: box.me, at }) })
  return lines.length
}
/** The shelves carry the right tag of these already: they are written down as they stand, and only a change puts one on the pile. */
export function haveTags(box: Box, things: readonly Thing[]): number {
  let n = 0
  for (const table of new Set(things.map((one) => one.table))) {
    const price = tagPrice(table), lines = linesFor(box, table, price, things.filter((one) => one.table === table).map((one) => ({ row: one.id, n: 1 })))
    if (price && lines) n += writeTags(box, table, price, lines, true)
  }
  return n
}
