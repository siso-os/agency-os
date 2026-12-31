// origin: siso build. What is yours to do, out of every table that has a deadline and a person.
import type { Row, Table } from '../base/model.ts'
import { dayAt, doneOf, empty, isDone, list } from '../fields/api.ts'

/** Rows with this person on them and a date, not finished, nearest first: whatever tables there are. */
export function dueFor(tables: Table[], rows: Row[], me: string) {
  return tables.flatMap((table) => { const who = table.fields.filter((one) => one.type === 'person'), date = table.fields.find((one) => one.type === 'date' && one.due), done = doneOf(table); return who.length && date && done ? rows.filter((row) => row.table === table.id && !row.bin && !isDone(table, row) && !empty(row.values[date.id]) && who.some((field) => list(row.values[field.id]).includes(me))).map((row) => ({ table, row, done, at: dayAt(row.values[date.id]) })) : [] }).sort((a, z) => a.at - z.at)
}
