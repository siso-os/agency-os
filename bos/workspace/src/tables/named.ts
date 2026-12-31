// origin: siso build. Tables for code of your own, by the words that stand on the page: a value is kept by the id of its column, and
// a page that reads `row.values.name` of a table somebody else made shows nothing.
//   for (const pet of rowsIn(box, 'Pets')) wordsIn(box, pet, 'Owner')          "Ann Lee"
//   linkedTo(box, pet, 'Owner')?.values                                        the owner's own row
//   putIn(box, visit, 'State', 'With the vet')
import { minorDigits, parseMajorToMinor } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import type { Field, Person, Row, Table } from '../base/model.ts'
import { list, read, say, setValue } from '../fields/api.ts'

const among = <T>(all: T[], name: (one: T) => string, said: string, what: string): T => {
  const found = all.find((one) => fold(name(one)) === fold(said))
  if (!found) throw new Error(`There is no ${what} "${said}". There is: ${all.map(name).join(', ')}`)
  return found
}
/** The table that is called this, in capitals or not. */
export const tableNamed = (box: Box, name: string): Table => among(box.all('table'), (one) => one.name, name, 'table')
export const fieldNamed = (table: Table, name: string): Field => among(table.fields, (one) => one.name, name, `column in ${table.name}`)
/** Its rows in their order, without those that were thrown away. */
export function rowsIn(box: Box, name: string): Row[] { const { id } = tableNamed(box, name); return box.all('row').filter((one) => one.table === id && !one.bin).sort((a, z) => a.order - z.order) }
const at = (box: Box, row: Row, name: string) => { const table = box.one('table', row.table)!; return [table, fieldNamed(table, name)] as const }
/** What is kept there: a number, a day as "2026-12-23", ids of people, rows and choices. A sum is worked out. */
export const valueIn = (box: Box, row: Row, name: string): unknown => { const [table, field] = at(box, row, name); return read(box, table, row, field) }
/** The same as it stands on the page: "€12.50", "Done", "Ann Lee". */
export const wordsIn = (box: Box, row: Row, name: string): string => { const [table, field] = at(box, row, name); return say(box, table, row, field) }
/** The rows a link leads to. */
export const linksIn = (box: Box, row: Row, name: string): Row[] => list(valueIn(box, row, name)).flatMap((id) => { const one = box.one('row', id); return one && !one.bin ? [one] : [] })
export const linkedTo = (box: Box, row: Row, name: string): Row | undefined => linksIn(box, row, name)[0]
export const peopleIn = (box: Box, row: Row, name: string): Person[] => list(valueIn(box, row, name)).flatMap((id) => box.one('person', id) ?? [])
/** Money in a table is whole euros, an invoice counts cents: this is the price of a line of one. */
export function priceIn(box: Box, row: Row, name: string): { price: number; currency: string } {
  const [table, field] = at(box, row, name), currency = field.currency ?? box.one('house', 'house')!.currency, n = Number(read(box, table, row, field)); return { price: Number.isFinite(n) ? parseMajorToMinor(n.toFixed(minorDigits(currency)), currency) : 0, currency }
}
/** A choice by its label. */
export function putIn(box: Box, row: Row, name: string, value: unknown): void {
  const [, field] = at(box, row, name), one = (said: unknown) => (typeof said === 'string' && field.options ? (field.options.find((each) => each.id === said) ?? among(field.options, (each) => each.label, said, `choice in ${field.name}`)).id : said)
  setValue(box, row, field.id, Array.isArray(value) ? value.map(one) : one(value))
}
