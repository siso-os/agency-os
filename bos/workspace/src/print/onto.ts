// origin: siso build. What a table has to put on labels: its rows, or batch by batch what is on the shelf, with the code each goes by. Pure.
import type { Box } from '../base/box.ts'
import type { Field, Lang, Row, Table } from '../base/model.ts'
import { lotsOf, levelOf, piecesOf, stockOf, tripsOf } from '../stock/stock.ts'
import { whereAll } from '../stock/pieces.ts'
import { minorDigits } from '@siso-blocks/bos'
import { dayKey, read, say } from '../fields/values.ts'
import { rowName } from '../base/links.ts'
import { cashOn, paperDay } from './papers.ts'
import type { Look } from './codes.ts'
import type { Label, Own } from './labels.ts'
import { askedIn, askedNow } from '../goods-prices/tags.ts'

/** One thing that can have a label: a row, or one batch of it. */
export interface Thing { id: string; row: Row; name: string; batch?: string; until?: string; /** So many are there. */ here?: number; /** Each piece of it has a number of its own. */ pieces?: string[] }
/** What stands on each. The name always does. */
export interface Onto { price?: string; lines: string[]; batch: boolean; until: boolean; /** A field, the batch, the number of each piece, or the way to its page, which also stands in for a batch or a number it does not have. */ code?: string }
export const BATCH = 'batch', PIECE = 'piece', PAGE = 'page'

/** `also`: rows somebody asked for by name. They have a label with nothing on the shelf too: its price hangs there all the same. */
export function thingsIn(box: Box, table: Table, today = dayKey(Date.now()), also: readonly string[] = []): Thing[] {
  const stock = stockOf(table)
  return box.all('row').filter((row) => row.table === table.id && !row.bin).sort((a, z) => a.order - z.order).flatMap((row): Thing[] => {
    const name = rowName(box, row.id), shelf = stock ? lotsOf(box, table, row, today) : undefined
    if (!shelf) { const level = stock ? levelOf(box, table, row) : undefined, until = stock?.until ? row.values[stock.until] : undefined; return [{ id: row.id, row, name, ...(level === undefined ? {} : { here: Math.max(0, Math.floor(level)) }), ...(typeof until === 'string' && until ? { until: until.slice(0, 10) } : {}) }] }
    const where = row.lots?.pieces ? whereAll(piecesOf(box, row), tripsOf(box, row)) : []
    const here = shelf.lots.filter((lot) => lot.left > 0); if (!here.length && also.includes(row.id)) return [{ id: row.id, row, name, here: 0 }]
    return here.map(({ batch, left }) => ({ id: `${row.id} ${batch.id}`, row, name, ...(batch.code ? { batch: batch.code } : {}), ...(batch.until ? { until: batch.until } : {}), here: Math.floor(left), ...(where.length ? { pieces: where.filter((one) => one.here && one.piece.batch === batch.id).map((one) => one.piece.code) } : {}) }))
  })
}
const PRICE = /price|giá|preis|prix|prezzo|precio|cena/i
const CODE = /\b(ean|gtin|upc|barcode|bar code|sku|code|article|item no|part no|mã|mã vạch|kod|artikel\w*|réf\w*)\b/i
export const codeFields = (table: Table): Field[] => table.fields.slice(1).filter((one) => ['text', 'number', 'url'].includes(one.type))
/** What a thing cost the shop is no price: a label hangs where everybody reads it. */
export const priceFields = (table: Table): Field[] => table.fields.filter((one) => one.id !== table.stock?.cost && (one.type === 'money' || (one.type === 'sum' && !!one.currency)))
export const lineFields = (table: Table): Field[] => table.fields.slice(1).filter((one) => !['money', 'long', 'picture', 'file', 'check', 'live'].includes(one.type) && one.id !== table.stock?.field)
/** What somebody would most likely want, by what the fields are called. */
export function firstOnto(table: Table, things: Thing[]): Onto {
  const code = codeFields(table).find((one) => CODE.test(one.name)), prices = priceFields(table), price = prices.find((one) => PRICE.test(one.name)) ?? (table.stock ? prices[0] : undefined)
  return { lines: [], batch: things.some((one) => one.batch), until: things.some((one) => one.until), ...(price ? { price: price.id } : {}), code: things.some((one) => one.pieces?.length) ? PIECE : code?.id ?? (things.some((one) => one.batch) ? BATCH : PAGE) }
}
/** What a business chose for the labels of a table. It is kept when they are printed, so it holds for everybody and on every machine. */
export interface Chosen extends Onto { on: string; /** The size, when it is one of their own. */ own?: Own; look: Look; at: number; /** The sheets they were printed on, the last one first. */ used: string[] }
/** The sheets the business printed on last: those of this table, then of the others. */
export function lastUsed(box: Pick<Box, 'all'>, table: Table): string[] {
  const others = box.all('table').flatMap((one) => (one.id !== table.id && one.labels ? [one.labels] : [])).sort((a, z) => z.at - a.at)
  return [...new Set([...(table.labels?.used ?? []), ...others.flatMap((one) => one.used)])].slice(0, 4)
}
/** What they chose, without the fields that are gone since; else what somebody would most likely want. */
export function chosenFor(box: Pick<Box, 'all'>, table: Table, things: Thing[], sheet: string): Omit<Chosen, 'at' | 'used'> {
  const first = firstOnto(table, things), had = table.labels, own = had?.own ?? box.all('table').flatMap((one) => (one.labels?.own ? [one.labels] : [])).sort((a, z) => z.at - a.at)[0]?.own, is = (fields: Field[], id: string | undefined) => fields.some((one) => one.id === id)
  if (!had) return { ...first, on: lastUsed(box, table)[0] ?? sheet, look: 'auto', ...(own ? { own } : {}) }
  const { price, code, lines, batch, until, look, on } = had, stands = code === undefined || [BATCH, PIECE, PAGE].includes(code) || is(codeFields(table), code)
  return { on, look, batch, until, lines: lines.filter((id) => is(lineFields(table), id)), ...(own ? { own } : {}), ...(is(priceFields(table), price) ? { price } : {}), ...(stands ? (code ? { code } : {}) : first.code ? { code: first.code } : {}) }
}
const SAY = { en: { batch: 'Batch', until: 'Best before' }, vi: { batch: 'Lô', until: 'Dùng trước' } }
/** So many labels of each thing, in the order of the list. `page` is the address of a row. */
export function labelsOf(box: Box, table: Table, things: Thing[], many: Record<string, number>, onto: Onto, lang: Lang, page: (row: string) => string): Label[] {
  const field = (id: string | undefined) => table.fields.find((one) => one.id === id), price = priceFields(table).find((one) => one.id === onto.price), house = box.one('house', 'house'), money = price?.currency ?? house?.currency ?? 'USD', part = 10 ** minorDigits(money)
  // A price a shop asks is the one the till asks at this moment, on the days it is less too.
  const asked = !!price && !!house && askedIn(table).includes(price.id), costs = (one: Thing): number | undefined => { if (asked) return askedNow(table, one.row, price.id, house); const n = price && read(box, table, one.row, price); return typeof n === 'number' ? Math.round(n * part) : undefined }, cash = cashOn({ lang, currency: house?.currency ?? money }, money, things.flatMap((one) => costs(one) ?? []))
  return things.flatMap((one) => {
    const cents = costs(one), by = onto.code, way = page(one.row.id), own = by === BATCH ? one.batch || way : by === PAGE ? way : by && by !== PIECE && field(by) ? say(box, table, one.row, field(by)!) : undefined
    const lines = [...onto.lines.flatMap((id) => { const at = field(id), text = at && say(box, table, one.row, at); return text ? [at.type === 'date' && !at.hour ? paperDay(String(one.row.values[id]), lang, true) : text] : [] }), ...(onto.batch && one.batch ? [`${SAY[lang].batch} ${one.batch}`] : []), ...(onto.until && one.until ? [`${SAY[lang].until} ${paperDay(one.until, lang, true)}`] : [])]
    return Array.from({ length: Math.max(0, Math.floor(many[one.id] ?? 0)) }, (_, k): Label => { const code = by === PIECE ? one.pieces?.[k] || one.batch || way : own; return { name: one.name, lines, ...(cents === undefined ? {} : { price: cash(cents) }), ...(code ? { code } : {}) } })
  })
}
