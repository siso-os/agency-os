// origin: siso build. The way to labels with things picked already, for a page that knows which and how many: what came in, what is for sale.
import { to } from '../base/words.ts'
import type { Thing } from './onto.ts'

export const MOST_OF = 999
/** The page of the labels with these picked already: ids of rows, each with how many. `#/print/labels/goods/tea:12,rye:3` */
export const labelsAt = (table: string, picked: Record<string, number> = {}, price?: string): string => to('print', 'labels', table, [...(price ? [`${ASKS}${price}`] : []), ...Object.entries(picked).flatMap(([id, n]) => (n > 0 ? [`${id}:${Math.floor(n)}`] : []))].join(','))
/** The price an address asks to have on them, whatever stood on the last ones: tags are asked for because of it. */
const ASKS = 'price='
/** Which rows it names. */
export const askedFor = (asked: string): string[] => asked.split(',').filter((one) => one && !one.startsWith(ASKS)).map((one) => one.replace(/:\d{1,6}$/, ''))
export const pricedIn = (asked: string): string | undefined => asked.split(',').find((one) => one.startsWith(ASKS))?.slice(ASKS.length)
/** What an address asks for. A row without a number has one label for each thing of it; with one, its batches share them, as many as are there of each. */
export function pickedIn(asked: string, things: Thing[]): Record<string, number> {
  const out: Record<string, number> = {}, add = (one: Thing | undefined, n: number) => { if (one && n > 0) out[one.id] = Math.min(MOST_OF, (out[one.id] ?? 0) + n) }
  for (const each of asked.split(',').filter((one) => one && !one.startsWith(ASKS))) {
    const [, id = each, count] = /^(.*):(\d{1,6})$/.exec(each) ?? [], all = things.filter((one) => one.id === id || one.row.id === id)
    if (count === undefined) { for (const one of all) add(one, 1); continue }
    let left = Number(count)
    for (const [n, one] of all.entries()) { const some = n === all.length - 1 ? left : Math.min(left, one.here ?? 0); add(one, some); left -= some }
  }
  return out
}
