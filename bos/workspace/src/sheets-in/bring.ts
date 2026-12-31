// origin: siso build. A sheet of anything into a table: reads CSV or what was copied from a spreadsheet, guesses each column's kind
// from what is in it, and makes the rows. And a table back out as CSV.
import { safeCsvCell } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { iconFor } from '../base/icon-for.ts'
import { newId, type Row, type Table } from '../base/model.ts'
import { makeFrom, study } from './study.ts'
import { read, say } from '../fields/values.ts'

export { guess } from './study.ts'

const MARKS = ['\t', ';', ',', '|']
/** The mark most used in the first line. Where that is only a title it holds none, or a comma of its own, and another one stands equally often in more of the
 *  lines under it. A comma between two digits may be part of an amount, so there it speaks for nothing. */
function markOf(text: string): string {
  const lines = text.split('\n').filter((line) => line.trim()).slice(0, 30).map((line) => line.replace(/"[^"]*"/g, '')), often = (mark: string, line: string) => (mark === ',' ? line.replace(/(\d),(?=\d)/g, '$1') : line).split(mark).length - 1
  const all = MARKS.map((mark) => { const many = new Map<number, number>(); for (const line of lines) { const n = often(mark, line); if (n) many.set(n, (many.get(n) ?? 0) + 1) } return { mark, first: (lines[0] ?? '').split(mark).length, same: Math.max(0, ...many.values()), some: [...many.values()].reduce((sum, one) => sum + one, 0) } })
  const first = [...all].sort((a, z) => z.first - a.first)[0]!, other = [...all].sort((a, z) => z.same - a.same)[0]!
  return (other.same > (first.first > 1 ? first.some : 0) ? other : first).mark
}
/** Cells of a pasted or opened sheet. The mark between them is the one most used outside quotes in the first line; a quote that is
 *  never closed is a word like any other, so one stray inch mark does not swallow the rest of the file. */
export function cellsOf(file: string, /** Known already, where the first line is only a title. */ known?: string): string[][] {
  const text = file.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'), mark = known ?? markOf(text), out: string[][] = [[]]
  const shuts = (n: number) => { for (let at = text.indexOf('"', n); at >= 0; at = text.indexOf('"', at + 2)) if (text[at + 1] !== '"') return text[at + 1] === undefined || text[at + 1] === mark || text[at + 1] === '\n'; return false }
  let word = '', quoted = false
  const end = () => { out.at(-1)!.push(word.trim()); word = '' }
  for (let n = 0; n < text.length; n += 1) { const at = text[n]!; if (quoted) { if (at !== '"') word += at; else if (text[n + 1] === '"') { word += '"'; n += 1 } else quoted = false } else if (at === '"' && !word && shuts(n + 1)) quoted = true; else if (at === mark) end(); else if (at === '\n') { end(); out.push([]) } else word += at }
  end()
  return out.filter((row) => row.some(Boolean))
}
/** Words of a sheet straight into a table, without being asked about it. */
export function bring(box: Box, name: string, text: string): Table | null {
  const found = study(box, { name, cells: cellsOf(text) })
  return found && makeFrom(box, { ...found, name, lines: found.lines.filter((_, n) => !found.sums.includes(n)), aside: '…' })
}
const told = (value: unknown) => (typeof value === 'number' ? String(Math.round(value * 1e8) / 1e8) : String(value ?? ''))
export function takeOut(box: Box, table: Table, rows: Row[]): string {
  return [table.fields.map((field) => safeCsvCell(field.name)), ...rows.map((row) => table.fields.map((field) => safeCsvCell(['number', 'money', 'percent', 'sum', 'date', 'live'].includes(field.type) ? told(read(box, table, row, field)) : say(box, table, row, field))))].map((line) => line.join(',')).join('\r\n')
}
/** A new, empty table with a name, a state, a person and a date: enough to start on anything. */
export function makeTable(box: Box, name: string, one: string, words: { name: string; state: string; who: string; due: string; states: [string, string, string]; all: string; board: string }): Table {
  const states = newId(), last = Math.max(0, ...box.all('table').map((other) => other.order))
  return box.put('table', { id: newId(), name, icon: iconFor(name), one, order: last + 1, by: box.me, at: Date.now(), fields: [{ id: newId(), name: words.name, type: 'text' }, { id: states, name: words.state, type: 'choice', options: words.states.map((label, n) => ({ id: newId(), label, tone: (['neutral', 'info', 'ok'] as const)[n]! })) }, { id: newId(), name: words.who, type: 'person' }, { id: newId(), name: words.due, type: 'date' }], views: [{ id: newId(), name: words.all, kind: 'grid', tests: [], sort: [], hidden: [] }, { id: newId(), name: words.board, kind: 'board', tests: [], sort: [], hidden: [], group: states }] })
}
