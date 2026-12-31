// origin: a partner's report, set on the box. What you have and where the money went, as the same lines for the page, for paper and for a sheet of numbers.
import type { House } from '../base/model.ts'
import type { Block, Cell as Printed, Sheet as Paper } from '../print/sheet.ts'
import { headOf, inkOf } from '../print/papers.ts'
import { minorDigits } from '@siso-blocks/bos'
import type { Flow, Sheet, SheetLine, Side } from './sheet.ts'
import type { B } from './say.ts'
import { xlsxOf } from './xlsx.ts'

/** `no`: the account it opens to; `path`: another page it opens to. */
export interface Told { id: string; name: string; all: (number | undefined)[]; no?: string; path?: string[]; sum?: true }
export interface Part { id: string; title?: string; rows: Told[] }
/** `null`: there were no books then. */
export function haveOf(b: B, sheets: (Sheet | null)[]): Part[] {
  const cents = (of: (one: Sheet) => number) => sheets.map((one) => (one ? of(one) : undefined)), some = (one: Told) => one.all.some(Boolean), part = (side: Side): Told[] => {
    const by = new Map<string, SheetLine>(); for (const one of sheets) for (const line of one?.lines ?? []) if (line.side === side && !by.has(line.id)) by.set(line.id, line)
    return [...by.values()].sort((a, z) => ((a.no ?? '') < (z.no ?? '') ? -1 : 1)).map((line) => ({ id: line.id, name: line.id === 'owed' ? b.owed : line.id === 'ahead' ? b.ahead : line.name!, ...(line.no ? { no: line.no } : {}), all: cents((one) => one.lines.find((each) => each.id === line.id && each.side === side)?.cents ?? 0) })).filter(some)
  }
  const now = sheets.find(Boolean), mine: Told[] = [...part('own'), { id: 'earlier', name: b.earlier, all: cents((one) => one.earlier) }, { id: 'year', name: (now?.year ?? 0) < 0 ? b.overdrawn : b.year, all: cents((one) => one.year), path: ['profit', 'profit'] }, { id: 'blind', name: b.blind, all: cents((one) => one.blind), path: ['profit', 'profit', 'blind'] }].filter(some)
  return [{ id: 'has', title: b.sort_has, rows: [...part('has'), { id: 'has', name: b.all, all: cents((one) => one.has), sum: true }] }, { id: 'owes', title: b.owes, rows: [...part('owes'), { id: 'owes', name: b.all, all: cents((one) => one.owes), sum: true }] }, { id: 'own', title: b.yours, rows: [...mine, { id: 'own', name: b.all, all: cents((one) => one.own), sum: true }] }]
}
export function flowParts(b: B, flows: (Flow | null)[]): Part[] {
  const cents = (of: (one: Flow) => number) => flows.map((one) => (one ? of(one) : undefined)), by = new Map<string, { no: string; name: string; cents: number }>(); for (const one of flows) for (const line of one?.lines ?? []) if (!by.has(line.id)) by.set(line.id, line)
  const rows = [...by.values()].map((line): Told & { is: number } => ({ id: line.no, no: line.no, name: line.name, is: line.cents, all: cents((one) => one.lines.find((each) => each.id === line.no)?.cents ?? 0) })), now = flows[0], turn = now ? now.last - now.first : 0
  const why: Told[] = (now?.why ?? []).map((one) => (one.id === 'profit' ? { id: 'profit', name: b.profit, all: [one.cents], path: ['profit', 'profit'] } : one.id === 'blind' ? { id: 'blind', name: b.blind, all: [one.cents], path: ['profit', 'profit', 'blind'] } : { id: `w ${one.id}`, name: one.name, no: one.id, all: [one.cents] }))
  return [{ id: 'flow', rows: [{ id: 'first', name: b.first, all: cents((one) => one.first) }, ...rows.filter((one) => one.is > 0), ...rows.filter((one) => one.is < 0).sort((a, z) => a.is - z.is), ...rows.filter((one) => !one.is), { id: 'last', name: b.moneyEnd, all: cents((one) => one.last), sum: true }] }, { id: 'why', title: b.why, rows: [...why, { id: 'turn', name: turn < 0 ? b.movedLess : b.moved, all: [turn], sum: true }] }]
}

export interface Page { title: string; /** Under the title: of which day or days. */ says: string; heads: string[]; parts: Part[]; note?: string }
/** A time without books is no column of a file. */
const full = (page: Page): Page => { const on = page.heads.map((_, n) => page.parts.some((part) => part.rows.some((one) => one.all[n] !== undefined))), keep = <T,>(all: T[]) => all.filter((_, n) => on[n]); return { ...page, heads: keep(page.heads), parts: page.parts.map((part) => ({ ...part, rows: part.rows.map((one) => ({ ...one, all: keep(one.all) })) })) } }
export function asPaper(house: House, page: Page, sum: (cents: number) => string): Paper {
  const { title, says, heads, parts, note } = full(page)
  const words = (text: string, as: 'small' | 3): Block => ({ is: 'words', bits: [{ text }], as }), wide = (part: Part) => Math.max(...part.rows.map((one) => one.all.length))
  const table = (part: Part): Block[] => [...(part.title ? [words(part.title, 3)] : []), { is: 'rows', cols: [{ name: '', grow: true }, ...heads.slice(0, wide(part)).map((name) => ({ name, end: true }))], rows: part.rows.map((one) => [{ text: one.name, ...(one.sum ? { bold: true } : {}) }, ...one.all.map((cents): Printed => ({ text: cents === undefined ? '–' : sum(cents), ...(one.sum ? { bold: true } : {}) }))]) }]
  return { kind: 'table', lang: house.lang, size: house.paper?.size ?? 'A4', title, ink: inkOf(house), head: headOf(house), ...(house.paper?.foot ? { foot: house.paper.foot } : {}), blocks: [words(says, 'small'), ...(note ? [words(note, 'small')] : []), ...parts.flatMap(table)] }
}
export function asNumbers(house: House, page: Page, at: number): Uint8Array<ArrayBuffer> {
  const { title, heads, parts } = full(page), per = 10 ** minorDigits(house.currency)
  return xlsxOf(title, [title, ...heads], parts.flatMap((part) => [...(part.title ? [[part.title]] : []), ...part.rows.map((one) => [one.name, ...one.all.map((cents) => (cents === undefined ? undefined : cents / per))]), []]), at)
}
