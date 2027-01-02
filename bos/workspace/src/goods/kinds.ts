// origin: a partner's rules, taken over as code and set on our own tables.
// Sizes and colours: one product in several kinds. Each kind is a product of its own, with its own code, stock and price; the word of the family holds
// them together, and what they differ in stands in up to three columns. Made in one go, one for each combination there is not yet. No page in here.
import { newId, type Field, type Table } from '../base/model.ts'
import { record } from './receipt.ts'
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import { makeRows } from '../fields/values.ts'
import { nameOfAll } from './left.ts'
export {
  colourAvailabilityOf,
  colourPhotoOf,
  familyColourSummary,
  familyLeadPhoto,
  type ColourAvailability,
  type ColourPhotoView,
  type ColourStockSignal,
  type FamilyColourSummary,
} from './left.ts'
import { textIn, thingsOf, type Thing } from './list.ts'
export { codesTaken, kindCode } from './codes.ts'

/** So many kinds of one product, and so many things they can differ in. */
export const MOST = 50, AXES = 3
const tidy = (word: string) => word.trim().replace(/\s+/g, ' '), key = (words: string[]) => words.map((one) => fold(tidy(one))).join('\u0000')
export const axesOf = (table: Table): Field[] => (table.fields.some((one) => one.id === table.sell?.family) ? table.sell?.options ?? [] : []).flatMap((id) => table.fields.find((one) => one.id === id && (one.type === 'text' || one.type === 'choice')) ?? []).slice(0, AXES)
export const kindsOf = (all: Thing[], one: Thing): Thing[] => (one.family ? all.filter((each) => each.table.id === one.table.id && each.family === one.family) : [])
export const valuesOf = (one: Thing, axes = axesOf(one.table)): string[] => axes.map((field) => textIn(one.table, one.row, field.id))
/** What it has besides the others, said short: "Marine, 90 cm". */
export function kindSays(one: Thing, all?: Thing[]): string {
  const axes = axesOf(one.table)
  if (Array.isArray(all) && axes.length > 1) {
    const family = kindsOf(all, one)
    if (family.length > 1) {
      const varying = axes.filter((f) => new Set(family.map((each) => textIn(each.table, each.row, f.id)).filter(Boolean)).size > 1)
      if (varying.length) return valuesOf(one, varying).filter(Boolean).join(', ') || one.name
    }
  }
  return valuesOf(one, axes).filter(Boolean).join(', ') || one.name
}

export type Stop = /** nothing it could differ in */ 'axes' | /** this one does not say its own */ 'own' | 'none' | 'many' | /** a value nobody may add to the choices */ 'choice'
export interface Plan { fresh: string[][]; /** So many of them are there already. */ there: number; stop?: Stop; at?: Field }
/** What would be made. An axis nothing was said for keeps the value of the one it starts from. */
export function planKinds(all: Thing[], one: Thing, said: Record<string, string[]>, own: Record<string, string> = {}, shape = true): Plan {
  const axes = axesOf(one.table), mine = valuesOf(one, axes).map((value, n) => value || tidy(own[axes[n]!.id] ?? '')), none = { fresh: [], there: 0 }; if (!axes.length) return { ...none, stop: 'axes' }
  const picked = axes.map((field, n) => { const some = [...new Map((said[field.id] ?? []).map(tidy).filter(Boolean).map((value) => [fold(value), value])).values()]; return some.length ? some : mine[n] ? [mine[n]!] : [] })
  if (!axes.some((field) => said[field.id]?.some((value) => tidy(value)))) return { ...none, stop: 'none' }
  const blank = axes.findIndex((_, n) => !mine[n]); if (blank >= 0) return { ...none, stop: 'own', at: axes[blank]! }
  if (!shape) { const at = axes.find((field, n) => field.type === 'choice' && picked[n]!.some((value) => !field.options?.some((each) => fold(each.label) === fold(value)))); if (at) return { ...none, stop: 'choice', at } }
  const family = kindsOf(all, one), had = new Set([key(mine), ...family.filter((each) => each.id !== one.id).map((each) => key(valuesOf(each, axes)))]), every = picked.reduce<string[][]>((some, values) => some.flatMap((each) => values.map((value) => [...each, value])), [[]])
  const fresh = every.filter((values) => !had.has(key(values))); if (!fresh.length) return { fresh, there: every.length, stop: 'none' }
  return Math.max(1, family.length) + fresh.length > MOST ? { fresh, there: every.length - fresh.length, stop: 'many' } : { fresh, there: every.length - fresh.length }
}
/** The name before what sets a kind apart. */
export function headOf(all: Thing[], one: Thing): string {
  const family = kindsOf(all, one); if (family.length > 1) return nameOfAll(family)
  let head = one.name; for (const value of [...valuesOf(one)].reverse()) if (value && fold(head).endsWith(fold(value))) head = head.slice(0, -value.length).replace(/[\s,;:·(/-]+$/, '')
  return head || one.name
}
export const namedAs = (head: string, like: Thing, values: string[]) => { const small = valuesOf(like).some((value) => value && value !== value.toLowerCase() && like.name.includes(value.toLowerCase())); return `${head}, ${values.map((value) => (small ? value.toLowerCase() : value)).join(', ')}` }

const labelled = (field: Field, value: string) => field.options?.find((one) => fold(one.label) === fold(value))?.id
/** Choices that are not there yet are added to the column first; then every value as its cell keeps it. */
export function chosen(box: Box, table: Table, axes: Field[], all: string[][]): (values: string[]) => Record<string, unknown> {
  const now = box.one('table', table.id) ?? table, added = new Map<string, NonNullable<Field['options']>>()
  axes.forEach((field, n) => { if (field.type !== 'choice') return; const fresh = [...new Map(all.map((values) => tidy(values[n]!)).filter((value) => value && !labelled(field, value)).map((value) => [fold(value), value])).values()]; if (fresh.length) added.set(field.id, [...(field.options ?? []), ...fresh.map((label) => ({ id: newId(), label, tone: 'neutral' as const }))]) })
  if (added.size) box.patch('table', table.id, { fields: now.fields.map((one) => (added.has(one.id) ? { ...one, options: added.get(one.id)! } : one)) })
  return (values) => Object.fromEntries(axes.map((field, n) => [field.id, field.type === 'choice' ? labelled({ ...field, options: added.get(field.id) ?? field.options ?? [] }, values[n]!) : tidy(values[n]!)]))
}
/** A word for the family that no other family of the table has. */
export function wordFor(all: Thing[], one: Thing): string { const head = headOf(all, one), had = new Set(all.filter((each) => each.table.id === one.table.id).map((each) => each.family)); let word = head; for (let n = 2; had.has(word); n += 1) word = `${head} ${n}`; return word }
/** Makes them, in one step that one undo takes back. They begin as this one does, without its code, its pictures and its stock. */
export function makeKinds(box: Box, all: Thing[], one: Thing, fresh: string[][], own: Record<string, string> = {}): string[] {
  const { table, row } = one, sell = table.sell!, axes = axesOf(table), head = headOf(all, one), word = one.family || wordFor(all, one), mine = valuesOf(one, axes).map((value, n) => value || tidy(own[axes[n]!.id] ?? ''))
  return record(box, 'kinds', [row.id], () => {
    const cells = chosen(box, table, axes, [mine, ...fresh]), leave = new Set([sell.code, sell.picture, sell.model, sell.was, sell.online, table.stock?.field, ...axes.map((field) => field.id)]), like = Object.fromEntries(Object.entries(row.values).filter(([id, value]) => !leave.has(id) && value !== undefined))
    box.patch('row', row.id, { values: { ...row.values, [sell.family!]: word, ...cells(mine) }, at: Date.now(), by: box.me })
    return makeRows(box, table, fresh.map((values) => ({ ...like, [table.fields[0]!.id]: namedAs(head, one, values), [sell.family!]: word, ...cells(values) }))).map((made) => made.id)
  }, ids => ids)
}

export type Bar = 'few' | 'tables' | 'axes' | 'family' | 'blank' | 'same'
/** Products that are there already, made one family by one thing they differ in. Nothing else of them changes. */
export function gatherStops(some: Thing[], field: Field | undefined, values: Record<string, string>, all?: Thing[]): { stop: Bar; one?: Thing } | undefined {
  if (some.length < 2) return { stop: 'few' }
  if (new Set(some.map((one) => one.table.id)).size > 1) return { stop: 'tables' }
  if (!field || some.length > MOST) return { stop: 'axes' }
  const held = some.find((one) => one.family && (!all || kindsOf(all,one).length>1)), blank = some.find((one) => !tidy(values[one.id] ?? '')), had = new Set<string>(), same = some.find((one) => { const word = fold(tidy(values[one.id] ?? '')); return had.has(word) || !had.add(word) })
  return held ? { stop: 'family', one: held } : blank ? { stop: 'blank', one: blank } : same ? { stop: 'same', one: same } : undefined
}
export function gather(box: Box, all: Thing[], some: Thing[], field: Field, values: Record<string, string>): void {
  if (gatherStops(some,field,values,all)) return
  const table = some[0]!.table, name = nameOfAll(some), word = wordFor(all, { ...some[0]!, name }), said = some.map((one) => [values[one.id]!])
  record(box, 'group', some.map(o=>o.id), () => { const cells = chosen(box, table, [field], said); some.forEach((one, n) => box.patch('row', one.id, { values: { ...one.row.values, [table.sell!.family!]: word, ...cells(said[n]!) }, at: Date.now(), by: box.me })) })
}
/** A table that keeps no families yet gets the columns for them: by name, one that is there already is used. */
export function giveAxes(box: Box, table: Table, names: string[], family: string): void {
  const now = box.one('table', table.id) ?? table, sell = now.sell!, fields = [...now.fields], taken = new Set([fields[0]!.id, sell.price, sell.group, sell.picture, sell.code, sell.brand, sell.words, sell.online])
  const at = (name: string) => { const had = fields.find((one) => fold(one.name) === fold(tidy(name)) && !taken.has(one.id) && (one.type === 'text' || one.type === 'choice')); if (had) return had.id; const made: Field = { id: newId(), name: tidy(name), type: 'text' }; fields.push(made); return made.id }
  const word = fields.some((one) => one.id === sell.family) ? sell.family! : at(family), options = [...new Set([...axesOf(now).map((one) => one.id), ...names.filter((name) => tidy(name)).map(at)])].slice(0, AXES)
  box.patch('table', table.id, { fields, sell: { ...sell, family: word, options } })
}

/** A colour or size is still a fact about the product when it leaves its group. */
export function removeVariant(box:Box,id:string) {
  const all=thingsOf(box), one=all.find(o=>o.id===id), field=one?.table.sell?.family
  if(!one || !field || kindsOf(all,one).length<2) return false
  const values={...one.row.values}
  delete values[field]
  record(box,'ungroup',[id],()=>box.patch('row',id,{values,by:box.me,at:Date.now()}))
  return true
}
