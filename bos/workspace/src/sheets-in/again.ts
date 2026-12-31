// origin: siso build, after a move that ran for weeks with both systems in use. What a table remembers of the old system a sheet came from: which line there is
// which row here, and what each field said the last time. Only then can a second sheet follow the old system where nobody touched anything here and leave the rest. No page in here.
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import { same } from '../base/merge.ts'
import type { Field, FieldType, Haul, Row, Table } from '../base/model.ts'
import { digits } from '../base/phones.ts'
import type { Studied } from './study.ts'
import { empty } from '../fields/values.ts'

/** One number however it is written: +84 90 555 01 00, 090.555.0100 and 0905550100. */
const line = (said: unknown) => { const all = digits(String(said ?? '')); return all.length >= 8 ? all.slice(-9) : all }
export const wordOf = (type: FieldType | undefined, said: unknown): string => (type === 'phone' ? line(said) : '') || fold(String(said ?? '').trim())
/** Two values that say one thing. Nothing, no and an empty list are all nothing. */
export const agrees = (field: Pick<Field, 'type'>, a: unknown, z: unknown): boolean => (empty(a) && empty(z)) || same(a ?? null, z ?? null) || (field.type === 'phone' && !empty(a) && !empty(z) && line(a) === line(z))

/** A line that has no number of its own is known by all it says, and by which of its twins it is. */
export function printOf(words: readonly string[]): string {
  let a = 0xdeadbeef, z = 0x41c6ce57
  for (const one of words) for (const letter of `${fold(one.trim())}\u0001`) { const code = letter.codePointAt(0)!; a = Math.imul(a ^ code, 2654435761); z = Math.imul(z ^ code, 1597334677) }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(z ^ (z >>> 13), 3266489909); z = Math.imul(z ^ (z >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return `~${(4294967296 * (2097151 & z) + (a >>> 0)).toString(36)}`
}
export interface Origin { /** What each row was told by the old system the last time. */ told: Map<string, Record<string, unknown>>; /** Its number there, and the row it is here. */ rows: Map<string, string> }
/** What came in from there and was not taken back, the oldest first. A sheet from before anybody wrote down where it came from speaks only for the rows it made. */
export function originOf(box: Pick<Box, 'all'>, table: string, source?: string): Origin {
  const told: Origin['told'] = new Map(), rows: Origin['rows'] = new Map()
  for (const haul of [...box.all('haul')].filter((one) => one.table === table && !one.back).sort((a, z) => a.at - z.at)) {
    if (haul.source !== undefined && source !== undefined && haul.source !== source) continue
    for (const one of haul.lines) { if (one.binned || (haul.source === undefined && !one.made)) continue; told.set(one.row, { ...told.get(one.row), ...one.now, ...one.saw }); if (one.key) rows.set(one.key, one.row) }
  }
  return { told, rows }
}
/** Every number an old system gave to a row of this table, whichever system it was: what another sheet points at it by. */
export function numbersOf(box: Pick<Box, 'all'>, table: string): Map<string, string[]> {
  const out = new Map<string, Set<string>>()
  for (const haul of box.all('haul')) if (haul.table === table && !haul.back) for (const one of haul.lines) if (one.key && !one.key.startsWith('~')) out.set(one.key, (out.get(one.key) ?? new Set()).add(one.row))
  return new Map([...out].map(([key, some]) => [key, [...some]]))
}
/** Is the row as the old system left it? */
export const untouched = (table: Table, row: Row, told: Record<string, unknown> | undefined): boolean => !!told && table.fields.every((field) => field.id === table.stock?.field || !(field.id in told) || agrees(field, row.values[field.id], told[field.id]))

/** The name of a file without its day, its count and its kind: "Customers 2026-12-03 (2).csv" and the one of next week are one source. */
export const sourceName = (file: string): string => file.replace(/\.\w{1,5}$/, '').replace(/\(\d+\)|\d+/g, ' ').replace(/[\s_.–-]+/g, ' ').trim().toLowerCase() || 'file'
const tight = (name: string) => fold(name).replace(/[^\p{L}\p{N}]+/gu, '')
/** The last sheet of the same kind that went into this table: most of its columns had the same names. */
export function lastFrom(box: Pick<Box, 'all'>, table: string, heads: readonly string[]): Haul | undefined {
  const now = new Set(heads.map(tight))
  return [...box.all('haul')].filter((one) => one.table === table && !one.back && one.source !== undefined).sort((a, z) => z.at - a.at).find((one) => { const had = Object.keys(one.to ?? {}).map(tight); return had.length > 0 && had.filter((name) => now.has(name)).length >= Math.max(1, had.length * .5) })
}
/** The table that took the last sheet with these columns. */
export const wentTo = (box: Pick<Box, 'all'>, tables: readonly Table[], heads: readonly string[]): Table | undefined =>
  tables.flatMap((table) => { const last = lastFrom(box, table.id, heads); return last ? [{ table, at: last.at }] : [] }).sort((a, z) => z.at - a.at)[0]?.table
/** The column with their own numbers: by its name, else by the numbers in it, which most of them were here before. */
function ownAt(box: Pick<Box, 'all'>, table: Table, last: Haul, columns: Studied['columns'], lines: Studied['lines'], to: Places['to']): number {
  if (last.own === undefined) return -1
  const named = columns.findIndex((one) => tight(one.name) === tight(last.own!)); if (named >= 0) return named
  const { rows } = originOf(box, table.id, last.source), some = lines.slice(0, 400), hits = columns.map((_, n) => some.filter((cells) => cells[n]?.trim() && rows.has(wordOf(table.fields.find((one) => one.id === to[n])?.type, cells[n]))).length), best = hits.reduce((top, one, n) => (one > hits[top]! ? n : top), 0)
  return hits[best]! >= Math.max(1, some.length * .6) ? best : -1
}
export interface Renamed { /** The column now, by its place. */ n: number; was: string; field: string }
export interface Places { to: (string | undefined)[]; own?: number; source?: string; renamed: Renamed[]; /** Came the last time and is not in this file. */ missing: string[] }
/** Where each column goes, from what was settled the last time. A column with a new name is known by what stands in it: at least three in five say what the
 *  old system said the last time. It is proposed and shown as such; one that nothing settles stays behind and is named. */
export function placesOf(box: Pick<Box, 'all'>, table: Table, { columns, lines }: Pick<Studied, 'columns' | 'lines'>, guessed: readonly (string | undefined)[]): Places {
  const last = lastFrom(box, table.id, columns.map((one) => one.name)); if (!last) return { to: [...guessed], renamed: [], missing: [] }
  const had = new Map(Object.entries(last.to ?? {}).map(([name, id]) => [tight(name), id])), known = (id: string | undefined) => !!id && table.fields.some((one) => one.id === id), to: (string | undefined)[] = columns.map((one) => { const id = had.get(tight(one.name)); return known(id) ? id : undefined }), used = new Set(to.filter(Boolean))
  const own = ownAt(box, table, last, columns, lines, to), renamed: Renamed[] = [], lost = Object.entries(last.to ?? {}).filter(([, id]) => known(id) && !used.has(id))
  if (own >= 0 && lost.length) {
    const { told, rows } = originOf(box, table.id, last.source), first = lines.slice(0, 400).flatMap((cells) => { const row = rows.get(wordOf(table.fields.find((one) => one.id === to[own])?.type, cells[own])), says = row && told.get(row); return says ? [{ cells, says }] : [] })
    for (const [was, id] of lost) {
      const field = table.fields.find((one) => one.id === id)!, plain = (value: unknown) => (field.type === 'phone' ? line(value) : typeof value === 'number' ? value : field.options?.find((one) => one.id === value)?.label ?? String(value ?? ''))
      const hits = columns.map((_, n) => { if (to[n] || n === own) return 0; const some = first.filter(({ cells, says }) => cells[n]?.trim() && !empty(says[id])); return some.length < 3 ? 0 : some.filter(({ cells, says }) => { const said = plain(says[id]); return typeof said === 'number' ? Number(cells[n]!.replace(/[^\d]/g, '')) === Number(String(said).replace(/[^\d]/g, '')) || Number(cells[n]!.replace(/[^\d]/g, '')) === Math.round(said * 100) : field.type === 'phone' ? line(cells[n]) === said : fold(cells[n]!.trim()) === fold(said) }).length / some.length }), best = hits.reduce((top, one, n) => (one > hits[top]! ? n : top), 0)
      if (hits[best]! >= .6) { to[best] = id; used.add(id); renamed.push({ n: best, was, field: id }) }
    }
  }
  // What is in this file for the first time goes where its name says.
  guessed.forEach((id, n) => { if (to[n] || !id || used.has(id)) return; to[n] = id; used.add(id); const was = lost.find(([, one]) => one === id)?.[0]; if (was) renamed.push({ n, was, field: id }) })
  return { to, ...(own >= 0 ? { own } : {}), source: last.source!, renamed, missing: lost.filter(([, id]) => !used.has(id)).map(([name]) => name) }
}
