// origin: siso build. What the counter sells: the rows of every table that says so (`Table.sell`), and which of them a code means. There is no
// second list of products: a price changed in the table is the price at the next sale.
import { ean13Check } from '@siso-blocks/bos'
import { plainCode, whatIs } from '../base/code.ts'
import type { Field, House, Lang, OrderLine, OwnIs, Row, Table, Tone } from '../base/model.ts'
import { newLine } from '../order-rules/new.ts'
import { rateOf } from '../order-rules/order.ts'
import type { World } from '../base/line.ts'
import { lotsOf, standOf, stockOf } from '../stock/stock.ts'
import { ownForSale, type OwnOne } from '../stock/own.ts'
import { sameCode } from '../stock/pieces.ts'
import { whereabouts } from '../stock/goods.ts'
import { shelfWord, type ShelfWord } from '../stock/word.ts'
import { setFree } from '../making/recipe.ts'
import { listed } from './cuts.ts'

export interface Good { variantFamily?: { key: string; name: string }; options?: Good[]; id: string; name: string; /** Of one, or of a kilo. Nothing: it is asked. */ price?: number; tax: string; group: string; tone?: Tone; picture?: string; codes: string[]; weighed: boolean; /** So many can still be sold; nothing: nobody counts them. */ left?: number; /** In another money than the counter takes. */ foreign?: true; /** The one word that is said of how many there are. */ word?: ShelfWord; /** One piece that is sold only as itself, or one whose number was read: which, and what it is of. */ piece?: string; stock?: string; /** What is the matter with it. */ fault?: string }
export interface Group { name: string; tone?: Tone; many: number }
const NONE: readonly string[] = []
const choiceOf = (field: Field | undefined, value: unknown) => (field?.type === 'choice' ? field.options?.find((one) => one.id === value) : undefined)
const textOf = (field: Field | undefined, value: unknown): string => (value === null || value === undefined || typeof value === 'object' ? '' : choiceOf(field, value)?.label ?? String(value))
export const sells = (table: Table): boolean => !!table.sell && table.fields.some((one) => one.id === table.sell!.price)
/** Which columns the counter most likely reads, by what they are and what they are called. Nothing: no price stands in this table. */
export function guessSells({ fields }: Pick<Table, 'fields'>): Table['sell'] {
  const called = (what: RegExp, ...types: Field['type'][]) => fields.find((one) => types.includes(one.type) && what.test(one.name)), money = fields.filter((one) => one.type === 'money')
  const price = money.find((one) => /price|sell|giá bán|bán/i.test(one.name)) ?? money.find((one) => !/cost|bought|paid|vốn|nhập/i.test(one.name))
  if (!price) return
  const found = { group: called(/group|kind|type|category|nhóm|loại/i, 'choice') ?? fields.find((one) => one.type === 'choice'), picture: fields.find((one) => one.type === 'picture'), code: called(/code|sku|ean|mã/i, 'text', 'number'), tax: called(/tax|vat|thuế/i, 'percent', 'number', 'choice', 'text'), weighed: called(/weigh|kilo|cân|ký/i, 'check'), model: called(/3d|model|mô hình/i, 'url') }
  return { price: price.id, ...Object.fromEntries(Object.entries(found).flatMap(([key, one]) => (one ? [[key, one.id]] : []))) }
}
/** Where the solid model of what this row sells is, when its table has a column for one and an address stands in it. */
export function modelAt(table: Table, values: Row['values']): string | undefined { const said = table.sell?.model && values[table.sell.model]; return typeof said === 'string' && /^(https?:\/\/|\/)\S+\.glb(\?\S*)?$/i.test(said) ? said : undefined }
/** Codes as they are typed into a cell: one, or several with a comma between them. */
const codesOf = (said: string) => (said ? said.split(/[,;\s]+/).map(plainCode).filter(Boolean) : NONE)

export function goodsOf(here: World): Good[] {
  const house = here.one('house', 'house')!, tables = new Map(here.all('table').filter(sells).map((one) => [one.id, one]))
  if (!tables.size) return []
  const first = [...tables.values()].sort((a, z) => a.order - z.order).map((one) => one.id)
  return here.all('row').filter((one) => !one.bin && tables.has(one.table)).sort((a, z) => first.indexOf(a.table) - first.indexOf(z.table) || a.order - z.order).flatMap((row) => { const good = goodOf(here, house, tables.get(row.table)!, row); return good ? [good] : [] })
}
/** One of them, without reading the others. */
export function goodAt(here: World, id: string): Good | undefined { const row = here.one('row', id), table = row && here.one('table', row.table); return row && table && !row.bin && sells(table) ? goodOf(here, here.one('house', 'house')!, table, row) : undefined }
/** What may still be sold: what lies there, less what is kept for somebody. */
function leftOf(here: World, table: Table, row: Row): number | undefined { if (row.make?.as === 'set') return setFree(here, row); const shelf = lotsOf(here, table, row); if (shelf) return shelf.free; const { level, held } = standOf(here, table, row); return level === undefined ? undefined : level - held }
export function goodOf(here: World, house: House, table: Table, row: Row): Good | undefined {
  const { price, group, picture, code, barcode, tax, weighed } = table.sell!, field = (id: string | undefined) => (id ? table.fields.find((one) => one.id === id) : undefined), name = String(row.values[table.fields[0]!.id] ?? '').trim()
  if (!name) return
  const heap = choiceOf(field(group), row.values[group!]), pictures = picture ? row.values[picture] : undefined, face = Array.isArray(pictures) ? pictures[0] : pictures, cents = listed(here, row.id), money = field(price)?.currency, rate = field(tax), left = stockOf(table) || row.make?.as === 'set' ? leftOf(here, table, row) : undefined, word = left === undefined ? undefined : shelfWord(here, table, row)
  const family = table.sell?.family, title = family && textOf(field(family), row.values[family]).trim()
  return { id: row.id, name, ...(title ? { variantFamily: { name: title, key: JSON.stringify([table.id, title]) } } : {}), ...(cents === undefined ? {} : { price: cents }), tax: rate && row.values[tax!] !== undefined && row.values[tax!] !== null && row.values[tax!] !== '' ? rateOf(textOf(rate, row.values[tax!])) : rateOf(house.till?.tax), group: heap?.label ?? (textOf(field(group), group && row.values[group]) || (table.sell!.group ? '' : table.name)), ...(heap ? { tone: heap.tone } : {}), ...(face ? { picture: String(face) } : {}), codes: [...codesOf(textOf(field(code), code && row.values[code])), ...codesOf(textOf(field(barcode), barcode && row.values[barcode]))], weighed: !!weighed && !!row.values[weighed], ...(word ? { word } : {}), ...(left === undefined ? {} : { left: Math.max(0, left) }), ...(money && money !== house.currency ? { foreign: true } : {}) }
}
/** Filter first, so a search matching a single variant goes straight into the basket. */
export function tilesOf(goods: Good[]): Good[] {
  const groups = new Map<string, Good[]>()
  for (const one of goods) if (one.variantFamily && !one.piece) {
    const key = one.variantFamily.key, group = groups.get(key) ?? []
    group.push(one)
    groups.set(key, group)
  }
  return goods.flatMap(one => {
    const options = one.variantFamily && !one.piece && groups.get(one.variantFamily.key)
    if (!options || options.length < 2) return [one]
    if (options[0] !== one) return []
    const prices = options.flatMap(option => option.price ?? [])
    const left = options.every(option => option.left === undefined) ? undefined : options.reduce((sum, option) => sum + Math.max(0, option.left ?? 0), 0)
    // A family key may be an internal code. Prefer the shared product name before a colour or size.
    const label = one.name.split(',')[0]!.trim()
    const name = label && options.every(option => option.name.startsWith(label + ',')) ? label : one.variantFamily!.name
    return [{ ...one, name, word: undefined, price: prices.length ? Math.min(...prices) : undefined, left, options }]
  })
}
/** The highest count somebody may type at the counter. A shop that sells past what its book says (`sellZero`, the usual) is not held to the book:
 *  the thing is in the customer's hand, and the button beside the box goes on as well. */
export const mostOf = (left: number | undefined, step: number, pastEmpty: boolean): number => Math.max(1, pastEmpty || left === undefined ? 9999 : Math.min(9999, Math.floor(left / step)))
export function commitCount(text: string, was: number, max: number) {
  if (!text.trim() || !Number.isFinite(Number(text))) return was
  return Math.max(1, Math.min(max, Math.floor(Number(text))))
}

/** In the order in which their first thing stands in the table. */
export function groupsOf(goods: Good[]): Group[] {
  const out = new Map<string, Group>()
  for (const { group, tone } of goods) if (group) { const had = out.get(group); if (had) had.many += 1; else out.set(group, { name: group, ...(tone ? { tone } : {}), many: 1 }) }
  return [...out.values()]
}

export interface Found { good: Good; /** By weight, or worth so much: what a scale printed on it. */ count?: number }
/** A code from a scanner. A scale prints its own, which begin with 2: five digits for the thing, five for its grams or for what it costs. */
export function findCode(goods: Good[], said: string, scale: 'weight' | 'price' = 'weight'): Found | undefined {
  const code = plainCode(said), exact = whatIs(goods, said)
  if ('one' in exact) return { good: exact.one }
  if ('many' in exact) return
  const full = /^\d{12}$/.test(code) ? `0${code}` : code
  if (!/^(2\d|02)\d{11}$/.test(full) || ean13Check(full.slice(0, 12)) !== Number(full[12])) return
  const item = full.slice(2, 7), value = Number(full.slice(7, 12)), bare = (one: string) => one.replace(/^0+/, ''), good = goods.find((one) => one.codes.some((each) => bare(each) === bare(item) || each === full.slice(0, 7) || each === bare(full.slice(0, 7))))
  if (!good || !value) return
  if (scale === 'weight') return { good, count: value / 1000 }
  return good.price ? { good, count: Number((value / good.price).toFixed(6)) } : undefined
}
export const lineFor = (good: Good, count = 1, price = good.price ?? 0): OrderLine => newLine({ words: good.name, count: good.piece ? 1 : count, price, stock: good.stock ?? good.id, ...(good.piece ? { pieces: [good.piece] } : {}), ...(good.fault ? { note: good.fault } : {}) }, good.tax)

const SHOWN: Record<OwnIs, [en: string, vi: string]> = { shown: ['on display', 'hàng trưng bày'], opened: ['opened', 'đã mở hộp'], used: ['used', 'đã qua sử dụng'] }
/** "Kettle, used". */
export const ownName = (name: string, is: OwnIs, lang: Lang) => `${name}, ${SHOWN[is][lang === 'vi' ? 1 : 0]}`
export const ONE_ONLY = (lang: Lang) => (lang === 'vi' ? 'Một chiếc duy nhất' : 'One only')
function ownGood(here: World, { piece, own, row }: OwnOne): Good | undefined {
  const good = goodAt(here, row.id), { lang } = here.one('house', 'house')!; if (!good || good.weighed || own.cents === undefined) return
  const { picture: _picture, tone: _tone, price: _price, word: _word, ...rest } = good, shot = own.photos?.find((one) => !one.startsWith('kept:')) ?? good.picture
  return { ...rest, id: piece.id, piece: piece.id, stock: row.id, name: ownName(good.name, own.is, lang), group: ONE_ONLY(lang), price: own.cents, codes: [piece.code], left: 1, ...(shot ? { picture: shot } : {}), ...(own.fault ? { fault: own.fault } : {}) }
}
/** What is shown, opened or used and has its price: each of them is one thing for sale. */
export const ownGoods = (here: World): Good[] => ownForSale(here).flatMap((one) => ownGood(here, one) ?? [])
/** The number of one piece was read: it is that one that goes. Only what lies here, and of what is sold as it is only what has a price and is not kept. */
export function goodOfPiece(here: World, said: string): Good | undefined {
  const code = sameCode(said), some = here.all('piece').filter((one) => sameCode(one.code) === code).flatMap((piece): Good[] => {
    const row = here.one('row', piece.row); if (!row || row.bin) return []
    if (piece.own) return ownForSale(here).filter((one) => one.piece.id === piece.id).flatMap((one) => ownGood(here, one) ?? [])
    const good = whereabouts(here, row).some((one) => one.piece.id === piece.id && one.here) ? goodAt(here, row.id) : undefined; return good && !good.weighed && !good.foreign ? [{ ...good, piece: piece.id, stock: row.id }] : []
  })
  return some.length === 1 ? some[0] : undefined
}
