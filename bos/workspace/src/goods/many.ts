// origin: a partner's screen, taken over as code and set on the box.
// Filling in many products at once: which columns can be filled, what a block of cells out of a spreadsheet would write and where, and what stays as
// it is because something stands there already. Nothing is ever written over without somebody saying so.
import { record } from './receipt.ts'
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import type { Field, Row, Table } from '../base/model.ts'
import { readAs } from './box.tsx'
import { textIn, type Need, type Thing } from './list.ts'
import type { Guess } from './suggest.ts'

const TYPED: Field['type'][] = ['text', 'long', 'number', 'money', 'percent', 'choice', 'url']
/** The columns of a table that a product needs, whose it is first, then what customers ask, then the words. */
export function fillFields(table: Table): Field[] {
  const sell = table.sell!, ids = [sell.brand, sell.group, sell.code, sell.price, ...(sell.facts ?? []), sell.tax, sell.words]
  return [...new Set(ids)].flatMap((id) => { const field = table.fields.find((one) => one.id === id); return field && TYPED.includes(field.type) ? [field] : [] })
}
export const emptyIn = (row: Row, field: string) => { const value = row.values[field]; return value === undefined || value === null || value === '' }
/** What somebody typed or pasted, as the cell keeps it: `null` when it cannot be that. A choice is named by its words. */
export function cellOf(field: Field, typed: string, currency: string): unknown {
  const text = typed.trim(); if (!text) return undefined
  return field.type === 'choice' ? field.options?.find((one) => fold(one.label) === fold(text))?.id ?? null : readAs(field, text, currency)
}
/** A block of cells as a spreadsheet copies it. A cell with a line end in it stands in quotes there. */
export function cellsOf(text: string): string[][] {
  const out: string[][] = [[]]; let cell = '', quoted = false, start = true
  for (let n = 0; n < text.length; n += 1) {
    const sign = text[n]!
    if (quoted) { if (sign === '"') { if (text[n + 1] === '"') { cell += '"'; n += 1 } else quoted = false } else cell += sign; continue }
    if (sign === '"' && start) { quoted = true; start = false; continue }
    if (sign === '\t' || sign === '\n') { out.at(-1)!.push(cell.replace(/\r$/, '').trim()); cell = ''; start = true; if (sign === '\n') out.push([]); continue }
    cell += sign; start = false
  }
  out.at(-1)!.push(cell.replace(/\r$/, '').trim())
  while (out.length && out.at(-1)!.every((one) => !one)) out.pop()
  return out
}
export interface Edit { id: string; field: string; typed: string }
/** The first cell goes where somebody stands, the rest to the right of it and below. `lost` hung over the edge. An empty cell writes nothing. */
export function layOn(cells: string[][], ids: string[], fields: string[], row: number, column: number): { edits: Edit[]; lost: number; rows: number } {
  const edits: Edit[] = []; let lost = 0
  cells.forEach((line, y) => line.forEach((typed, x) => { if (!typed) return; const id = ids[row + y], field = fields[column + x]; if (id === undefined || field === undefined) lost += 1; else edits.push({ id, field, typed }) }))
  return { edits, lost, rows: new Set(edits.map((one) => one.id)).size }
}
export interface Kept extends Edit { why: 'there' | 'wrong' | 'gone'; now?: string }
export interface Filled { cells: number; rows: number; kept: Kept[] }
/** Writes what can be written as one step, and says what it left alone. `over`: somebody ticked that it may replace what stands there. */
export function fillIn(box: Box, edits: Edit[], currency: string, over = false, may: (table: Table, row: Row, field: string) => boolean = () => true): Filled {
  const kept: Kept[] = [], rows = new Set<string>(); let cells = 0
  record(box, 'fill', edits.map(e=>e.id), () => { for (const edit of edits) {
    const row = box.one('row', edit.id), table = row && box.one('table', row.table), field = table?.fields.find((one) => one.id === edit.field)
    if (!row || row.bin || !field || !may(table!, row, field.id)) { kept.push({ ...edit, why: 'gone' }); continue }
    const next = cellOf(field, edit.typed, currency)
    if (next === null) { kept.push({ ...edit, why: 'wrong' }); continue }
    if (next === undefined || next === row.values[field.id]) continue
    if (!over && !emptyIn(row, field.id)) { kept.push({ ...edit, why: 'there', now: textIn(table!, row, field.id) }); continue }
    box.patch('row', row.id, { values: { ...row.values, [field.id]: next }, at: Date.now(), by: box.me }); cells += 1; rows.add(row.id)
  } })
  return { cells, rows: rows.size, kept }
}
/** Takes suggestions as they are, all as one step. A cell that somebody filled meanwhile keeps what it has. */
export function takeAll(box: Box, some: { id: string; guess: Guess }[]): Filled {
  const rows = new Set<string>(); let cells = 0
  record(box, 'fill', some.map(e=>e.id), () => { for (const { id, guess } of some) { const row = box.one('row', id); if (!row || row.bin || !emptyIn(row, guess.field)) continue; box.patch('row', id, { values: { ...row.values, [guess.field]: guess.value }, at: Date.now(), by: box.me }); cells += 1; rows.add(id) } })
  return { cells, rows: rows.size, kept: [] }
}
export const keyOf = (id: string, guess: Pick<Guess, 'field' | 'says'>) => `${id} ${guess.field} ${guess.says}`

const ASKED: Need[] = ['price', 'picture', 'group', 'brand', 'code', 'words']
/** How far the whole list is: of all that its tables ask of a product, how much is there. */
export function fullness(all: Thing[]): number {
  let asked = 0, there = 0
  for (const one of all) { const sell = one.table.sell!, needs = ASKED.filter((need) => need === 'price' || !!sell[need as 'group']); asked += needs.length; there += needs.length - one.missing.filter((need) => need !== 'name').length }
  return asked ? Math.floor(there / asked * 100) : 100
}
