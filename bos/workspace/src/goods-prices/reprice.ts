// origin: a partner's screen, taken over as code and set on the box.
// Many prices at once: a pasted list or "5% less for all of these" becomes a plan, line by line, before anything is written. A line that looks wrong
// (no such product, a third up or down, under what it cost) is held back and says why.
import { record } from '../goods/door.ts'
import type { Box } from '../base/box.ts'
import { readNumber } from '../base/number.ts'
import type { Row, Table } from '../base/model.ts'
import { minorDigits } from '@siso-blocks/bos'
import { centsIn, lessBy, type Price, type Thing } from '../goods/list.ts'

export type Held = 'unknown' | 'twice' | 'big' | 'cost' | 'none' | 'may'
export interface Line { key: string; one?: Thing; code: string; /** Before, in cents. */ was?: number; cents?: number; why?: Held }
export interface Plan { take: Line[]; /** It costs that already. */ same: Line[]; held: Line[] }
export interface Asked { code: string; one?: Thing; cents?: number }

/** One product a line: its code, then its price, with a tab or a semicolon between them, or a space. What has no code or no figure comes back by the number of its line. */
export function readPaste(text: string, currency: string): { asked: Asked[]; unread: { at: number; says: string }[] } {
  const asked: Asked[] = [], unread: { at: number; says: string }[] = []
  text.split(/\r?\n/).forEach((raw, n) => {
    const line = raw.trim(); if (!line) return
    const parts = line.split(/\t|;/).map((one) => one.trim()).filter(Boolean), [code = '', price = ''] = parts.length > 1 ? [parts[0], parts.at(-1)] : [line.split(/\s+/)[0], line.replace(/^\S+\s*/, '')], cents = /\d/.test(price) ? centsIn(readNumber(price), currency) : undefined
    if (cents === undefined || !code) unread.push({ at: n + 1, says: line }); else asked.push({ code, cents })
  })
  return { asked, unread }
}
/** The same change for all of them, off what each costs there now. An `amount` is in cents. */
export const askEach = (some: Thing[], place: string, { percent, amount }: { percent?: number; amount?: number }): Asked[] => some.map((one) => { const price = priceAt(one, place), now = price && (price.usual ?? price.cents); return { code: one.code, one, ...(now === undefined ? {} : { cents: percent === undefined ? now + (amount ?? 0) : lessBy(now, -percent, one.currency) }) } })

export const priceAt = (one: Thing, place: string): Price | undefined => one.prices.find((each) => each.id === place)
/** What one of it cost to buy, for who may see that column. */
export const costIn = (one: Pick<Thing, 'table' | 'row' | 'currency'>): number | undefined => { const field = one.table.fields.find((each) => each.id === one.table.stock?.cost); return field ? centsIn(one.row.values[field.id], one.currency) : undefined }
const bare = (code: string) => code.trim().toLowerCase().replace(/[-.\s]/g, '')

export function planOf(all: Thing[], place: string, asked: Asked[], { free = false, may = () => true }: { /** Let through what stands out. */ free?: boolean; may?: (table: Table, row: Row, field: string) => boolean } = {}): Plan {
  const by = new Map<string, Thing | null>(), done = new Set<string>(), out: Plan = { take: [], same: [], held: [] }
  // Two products with one code: nobody can say which was meant.
  for (const one of all) for (const code of new Set(one.codes.map(bare))) by.set(code, by.has(code) ? null : one)
  asked.forEach((each, n) => {
    const one = each.one ?? by.get(bare(each.code)) ?? undefined, price = one && priceAt(one, place), was = price && (price.usual ?? price.cents), line: Line = { key: `${n}`, code: each.code, ...(one ? { one } : {}), ...(was === undefined ? {} : { was }), ...(each.cents === undefined ? {} : { cents: each.cents }) }, hold = (why: Held) => { out.held.push({ ...line, why }) }
    if (!one || !price?.field) return hold('unknown')
    if (done.has(one.id)) return hold('twice')
    done.add(one.id)
    if (each.cents === undefined || each.cents < 0) return hold('none')
    if (!may(one.table, one.row, price.field)) return hold('may')
    if (was === each.cents) { out.same.push(line); return }
    const cost = costIn(one)
    if (!free && cost !== undefined && each.cents < cost) return hold('cost')
    if (!free && was && Math.abs(each.cents / was - 1) > 0.3) return hold('big')
    out.take.push(line)
  })
  return out
}
/** All of them as one step, so one undo takes the whole list back. */
export function putPrices(box: Box, place: string, lines: Line[]): number {
  let n = 0
  record(box, 'prices', lines.flatMap(l=>l.one ? [l.one.id] : []), () => { for (const line of lines) {
    const row = line.one && box.one('row', line.one.id), field = line.one && priceAt(line.one, place)?.field; if (!row || row.bin || !field || line.cents === undefined) continue
    box.patch('row', row.id, { values: { ...row.values, [field]: line.cents / 10 ** minorDigits(line.one!.currency) }, at: Date.now(), by: box.me }); n += 1
  } })
  return n
}

// ---- what each place leaves

export interface Left { one: Thing; cost?: number; at: { id: string; name: string; cents?: number; /** Percent of the price that is left. */ keeps?: number }[]; /** Over all places that have a price. */ mean?: number; under: boolean; unset: boolean }
export function leftOf(one: Thing): Left {
  const cost = costIn(one), at = one.prices.map((each) => ({ id: each.id, name: each.name, ...(each.cents === undefined ? {} : { cents: each.cents, ...(cost === undefined || !each.cents ? {} : { keeps: (each.cents - cost) / each.cents * 100 }) }) })), known = at.flatMap((each) => (each.keeps === undefined ? [] : [each.keeps]))
  return { one, ...(cost === undefined ? {} : { cost }), at, ...(known.length ? { mean: known.reduce((n, each) => n + each, 0) / known.length } : {}), under: known.some((each) => each < 0), unset: at.some((each) => each.cents === undefined) }
}
