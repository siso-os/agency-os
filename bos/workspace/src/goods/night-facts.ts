// origin: a partner's nightly run over its catalogue, taken over as rules and written anew. What a product does not say yet and its supplier's list or its own web shop
// does, filled in at night: only an empty cell, only where all who say something say the same, never money, a brand, a group or a long text, and never twice. A night is
// one record with where each value came from, and one press takes it back. No model is asked and nothing is sent anywhere: this only compares words.
import { ean13Check } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import { newId, type Field, type House, type Row, type Table } from '../base/model.ts'
import { workOf } from '../supply/door.ts'
import { amounts, readFact, units } from './measure.ts'
import { week, type CellChange } from './receipt.ts'
import { factFields, missing } from './specs.ts'

/** One value and everything it went into. Many products say the same unit or colour, so a night stays small: it comes along at every opening. */
export interface FactFill { field: string; value: string | number; from: 'supplier' | 'store'; /** The supplier's row, or the name of the connector. */ ref: string; rows: string[] }
export interface FactNight {
  id: string; by: string; at: number; fills: FactFill[]
  /** Empty cells nobody can be sure of: two sources say different things, or the number on the box is of something else. They stay empty. */ unsure?: number
  /** So many more could have been filled, and wait for the next night. */ more?: number
  backs?: { by: string; at: number; rows: string[] }[]
}
/** What a web shop of ours says of the product with this code: what it calls it, and what it says. */
export interface OutsideFact { code: string; says: [label: string, value: string][] }
export interface OutsideFacts { ref: string; all: OutsideFact[] }

/** So many cells in one night, and in the very first: somebody looks at those before there are thousands. */
export const MOST_A_NIGHT = 3000, FIRST_NIGHT = 500
export const BARCODE = 'barcode'
/** The same thing by other names. What is not here is the same only when it is called exactly the same. */
const ALIKE: string[][] = [
  ['unit', 'unit of measure', 'don vi tinh', 'don vi', 'dvt'],
  ['colour', 'color', 'mau sac', 'mau'],
  ['material', 'chat lieu', 'vat lieu', 'chat lieu chinh', 'vat lieu chinh'],
  ['size', 'dimensions', 'kich thuoc', 'kich thuoc san pham'],
  ['weight', 'net weight', 'trong luong', 'khoi luong', 'can nang', 'trong luong san pham', 'khoi luong san pham'],
  ['origin', 'country of origin', 'made in', 'xuat xu', 'noi san xuat', 'nuoc san xuat'],
  ['warranty', 'bao hanh', 'thoi gian bao hanh'],
  ['model', 'model number', 'model no', 'model goc', 'ma model'],
  ['tags', 'tag'],
  [BARCODE, 'bar code', 'ma vach', 'ean', 'ean 13', 'gtin', 'upc'],
]
const SAME = new Map(ALIKE.flatMap((all) => all.map((one) => [one, all[0]!] as const)))
const plain = (name: string) => fold(name).replace(/\([^)]*\)/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
export const nameOf = (label: string) => { const name = plain(label); return SAME.get(name) ?? name }

/** A number a manufacturer prints, and not one a shop gives out itself. One in the cell, or none: two say nothing for sure. */
export function printed(said: string): string | undefined {
  const all = [...new Set(said.split(/[\s,;/]+/).filter((one) => /^(?:\d{8}|\d{12,14})$/.test(one)))], code = all[0]
  if (all.length !== 1 || !code || (code.length === 8 ? /^[02]/.test(code) : /^(?:02|04|2)/.test(code.padStart(13, '0').slice(-13)))) return
  return ean13Check(code.slice(0, -1).padStart(14, '0')) === Number(code.at(-1)) ? code : undefined
}
const NOTHING = new Set(['', '0', 'n a', 'na', 'none', 'null', 'khong', 'khong co', 'khac', 'other', 'dang cap nhat', 'updating', 'lien he', 'default title'])
/** A word about the thing. Never money, an address, a number to call, or a whole sentence. */
function wordsOf(said: string): string | undefined {
  const text = said.replace(/\s+/g, ' ').trim()
  return NOTHING.has(plain(text)) || text.length > 120 || /[$€£₫¥@]|https?:|www\.|\b(?:usd|vnd|gbp|eur)\b|(?:\+?84|\b0)[\s.-]?\d{2,3}[\s.-]?\d{3}[\s.-]?\d{3,4}/i.test(text) ? undefined : text
}
/** What goes into the cell, or nothing when it cannot be read for sure. `Weight (kg)` takes `850 g` as 0.85 and never a bare 850. */
export function cellOf(field: Field, said: string): string | number | undefined {
  const text = wordsOf(said); if (!text) return
  const named = /\(([^)]+)\)/.exec(field.name)?.[1]?.trim(), unit = field.fact?.unit ?? Object.keys(units).find((one) => one.toLowerCase() === named?.toLowerCase())
  if (!unit) return readFact(field, text) ?? undefined
  // 1.200 is twelve hundred to one and little more than one to another.
  const all = /\d[.,]\d{3}(?!\d)/.test(text) ? undefined : amounts(text, unit, true)
  if (!all?.length || all.some((one) => !(one > 0))) return
  return field.type === 'number' ? (all.length === 1 ? all[0] : undefined) : field.fact?.unit ? `${all.join('×')} ${unit}` : all.join('×')
}

interface Shop { table: Table; fields: Map<string, Field>; barcode?: Field }
/** The columns a night may fill, by what they are about. Two of one name: nobody can tell which is meant, so neither. */
function shopOf(table: Table): Shop {
  const fields = new Map<string, Field>(), twice = new Set<string>(), bars = table.sell?.barcode
  for (const one of factFields(table)) {
    if (one.type === 'long' || one.id === bars) continue
    const name = nameOf(one.name); if (fields.has(name)) twice.add(name); else fields.set(name, one)
  }
  for (const name of twice) fields.delete(name)
  const barcode = bars && bars !== table.sell?.code ? table.fields.find((one) => one.id === bars && one.type === 'text') : undefined
  return { table, fields, ...(barcode ? { barcode } : {}) }
}
const key = (row: string, field: string) => `${row} ${field}`
const spelt = (value: unknown) => fold(String(value)).replace(/\s+/g, ' ').trim()
/** Every cell a night has filled before. Whoever emptied or took back one did not want it. */
const filledBefore = (box: Box) => new Set(box.all('factNight').flatMap((night) => night.fills.flatMap((one) => one.rows.map((row) => key(row, one.field)))))

/** Fills what is empty, in one go, and gives the night. Nothing when there was nothing to fill. */
export function fillFacts(box: Box, outside: readonly OutsideFacts[] = [], now = Date.now(), most = box.all('factNight').length ? MOST_A_NIGHT : FIRST_NIGHT): FactNight | undefined {
  const shops = new Map(box.all('table').filter((one) => one.sell).map((one) => [one.id, shopOf(one)])), before = filledBefore(box)
  const rows = box.all('row').filter((one) => shops.has(one.table) && !one.bin && !one.joined), here = new Map(rows.map((one) => [one.id, one]))
  const said = new Map<string, { row: Row; field: Field; value: string | number; from: FactFill['from']; ref: string; unsure?: true }>()
  /** How the shop writes a word already, most often: `cái` of a list becomes its own `Cái`. */
  const habits = new Map<string, Map<string, string | number>>()
  const habit = (table: Table, field: Field) => {
    let had = habits.get(field.id); if (had) return had
    const many = new Map<string, Map<string | number, number>>()
    for (const one of rows) if (one.table === table.id) { const value = one.values[field.id]; if (typeof value === 'string' && value) { const word = spelt(value), all = many.get(word) ?? new Map(); all.set(value, (all.get(value) ?? 0) + 1); many.set(word, all) } }
    habits.set(field.id, had = new Map([...many].map(([word, all]) => [word, [...all].sort((a, b) => b[1] - a[1])[0]![0]])))
    return had
  }
  const hear = (row: Row, label: string, words: string, from: FactFill['from'], ref: string) => {
    const shop = shops.get(row.table)!, code = nameOf(label) === BARCODE, field = code ? shop.barcode : shop.fields.get(nameOf(label))
    if (!field || !missing(row.values[field.id]) || before.has(key(row.id, field.id))) return
    const read = code ? printed(words) : cellOf(field, words); if (read === undefined) return
    const value = code || typeof read === 'number' || field.type === 'choice' ? read : habit(shop.table, field).get(spelt(read)) ?? read
    const had = said.get(key(row.id, field.id))
    if (!had) said.set(key(row.id, field.id), { row, field, value, from, ref })
    else if (spelt(had.value) !== spelt(value)) had.unsure = true
  }
  // Somebody was offered something else for this cell and has not said yes: it is theirs to settle.
  const open = new Map<string, unknown[]>(); for (const one of box.all('factOffer')) if (!one.decision || one.decision.state === 'refused' || one.undo) open.set(key(one.row, one.field), [...(open.get(key(one.row, one.field)) ?? []), one])
  // Its own web shop first: where both say the same, that is where it came from.
  const byCode = new Map<string, Row | null>(), codeOf = (value: unknown) => (typeof value === 'string' ? value.trim().toUpperCase() : '')
  for (const row of rows) { const code = codeOf(row.values[shops.get(row.table)!.table.sell!.code ?? '']); if (code) byCode.set(code, byCode.has(code) ? null : row) }
  for (const { ref, all } of outside) {
    const many = new Map<string, number>(); for (const one of all) many.set(codeOf(one.code), (many.get(codeOf(one.code)) ?? 0) + 1)
    for (const one of all) { const row = byCode.get(codeOf(one.code)); if (row && many.get(codeOf(one.code)) === 1) for (const [label, value] of one.says) hear(row, label, value, 'store', ref) }
  }
  // Of a supplier only what a person or a number has matched. A name that looks alike says nothing, and a match in doubt waits for somebody.
  for (const one of workOf(box, now).theirs) {
    const row = one.heap === 'held' && one.held && (one.held.how !== 'name' || one.held.kept) ? here.get(one.held.row) : undefined; if (!row) continue
    const { bars, model, colour, size, unit, pack, origin, warranty } = one.line
    for (const [label, value] of [[BARCODE, bars], ['model', model], ['colour', colour], ['size', size], ['origin', origin], ['warranty', warranty],
      // A list that counts in cartons says how they sell it, and not how we do.
      ['unit', pack && pack > 1 ? undefined : unit]] as const) if (value) hear(row, label, value, 'supplier', one.seller)
  }
  // A number on a box is of one product.
  const taken = new Set(rows.flatMap((one) => { const sell = shops.get(one.table)!.table.sell!; return [sell.barcode, sell.code].flatMap((id) => (id && typeof one.values[id] === 'string' ? (one.values[id] as string).split(/[\s,;]+/) : [])) }))
  const offered = new Map<unknown, number>(); for (const { field, value, row } of said.values()) if (field.id === shops.get(row.table)!.barcode?.id) offered.set(value, (offered.get(value) ?? 0) + 1)

  let n = 0, unsure = 0, more = 0
  const fills = new Map<string, FactFill>(), changed = new Map<string, Record<string, unknown>>()
  for (const one of said.values()) {
    const { row, field, value, from, ref } = one
    if (one.unsure || (offered.get(value) ?? 0) > 1 || (field.id === shops.get(row.table)!.barcode?.id && taken.has(String(value))) || open.has(key(row.id, field.id))) { unsure += 1; continue }
    if (n >= most) { more += 1; continue }
    n += 1; changed.set(row.id, { ...changed.get(row.id), [field.id]: value })
    const at = JSON.stringify([field.id, value, from, ref]), fill = fills.get(at)
    if (fill) fill.rows.push(row.id); else fills.set(at, { field: field.id, value, from, ref, rows: [row.id] })
  }
  if (!n) return
  const night: FactNight = { id: newId(), by: 'server', at: now, fills: [...fills.values()], ...(unsure ? { unsure } : {}), ...(more ? { more } : {}) }
  box.quietly(() => {
    for (const [id, values] of changed) box.patch('row', id, { values: { ...here.get(id)!.values, ...values }, by: 'server', at: now })
    box.put('factNight', night)
  })
  return night
}

export const filledIn = (night: Pick<FactNight, 'fills'>) => night.fills.reduce((n, one) => n + one.rows.length, 0)
/** What a night did, product by product. */
export function byProduct(night: FactNight): Map<string, CellChange[]> {
  const out = new Map<string, CellChange[]>()
  for (const { field, value, rows } of night.fills) for (const row of rows) { const cells = out.get(row) ?? []; cells.push({ field, was: undefined, now: value }); out.set(row, cells) }
  return out
}
/** Takes a night back, whole or for some products: every cell that still says what the night wrote. A whole night back also stops the next one, until an owner switches it on again. */
export function emptyAgain(box: Box, id: string, picked?: ReadonlySet<string>, at = Date.now()): number {
  const night = box.one('factNight', id); if (!night || at >= night.at + week) return 0
  const back = new Set(night.backs?.flatMap((one) => one.rows)), done: string[] = []
  const left = [...byProduct(night)].flatMap(([id, cells]) => { const row = box.one('row', id), mine = row && !back.has(id) ? cells.filter((one) => row.values[one.field] === one.now) : []; return row && mine.length ? [{ row, mine }] : [] })
  const some = left.filter(({ row }) => !picked || picked.has(row.id)); if (!some.length) return 0
  box.quietly(() => {
    for (const { row, mine } of some) {
      const values = { ...row.values }; for (const one of mine) delete values[one.field]
      box.patch('row', row.id, { values, by: box.me, at }); done.push(row.id)
    }
    box.patch('factNight', night.id, { backs: [...(night.backs ?? []), { by: box.me, at, rows: done }] })
    const house = box.one('house', 'house') as House | undefined
    if (house && some.length === left.length) { const { shopJobs } = house; box.patch('house', 'house', { shopJobs: { ...shopJobs, overrides: { ...shopJobs?.overrides, product_facts: { ...shopJobs?.overrides?.product_facts, enabled: false } } } }) }
  })
  return done.length
}
/** Where a cell got what it says, when a night wrote it and nobody has changed it since. */
export function cameFrom(nights: readonly FactNight[], row: Pick<Row, 'id' | 'values'>): { field: string; value: string | number; from: FactFill['from']; ref: string; at: number }[] {
  return nights.flatMap((night) => night.fills.flatMap(({ field, value, from, ref, rows }) => (row.values[field] === value && rows.includes(row.id) ? [{ field, value, from, ref, at: night.at }] : [])))
}
