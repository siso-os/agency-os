// origin: a partner's rules, taken over. The cells of a carrier's or a marketplace's file: a heading found by its words and never by its place, money and days
// read by the whole column, a number that lost its last figures refused. A cell that is not what it should be is nothing, never a guess.
import { minorDigits } from '@siso-blocks/bos'
import { fold } from '../base/fold.ts'
import { daysOf, figure, pointOf, usualOrder } from '../bank/figures.ts'
import { cellsOf, splitOf } from '../bank/csv.ts'
import { openSheets } from '../sheets-in/xlsx.ts'
import type { Sheet } from '../sheets-in/study.ts'

/** "orderNumber", "Order Number" and "ORDER_NUMBER" are one name, and "Mã vận đơn" is "ma van don". */
export const plain = (text: unknown): string => fold(String(text ?? '').replace(/([a-z])([A-Z])/g, '$1 $2')).replace(/[^a-z0-9]+/g, ' ').trim()
export const LARGEST = 5_000_000, MOST_ROWS = 5000
export const readSheets = (file: File): Promise<Sheet[]> => openSheets(file, (text) => { const said = /^sep=(.)\r?\n/i.exec(text), body = said ? text.slice(said[0].length) : text; return cellsOf(body, said?.[1] ?? splitOf(body)) })
/** The same file again has the same mark, whatever it is called now. */
export async function markOf(file: Blob): Promise<string> { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))].map((one) => one.toString(16).padStart(2, '0')).join('') }

/** Text of a cell. The "-" a seller centre writes for nothing is nothing. */
export const said = (cell: string | undefined): string => { const text = (cell ?? '').replace(/^'/, '').trim(); return text === '-' ? '' : text }
/** A number that names something. What a spreadsheet kept as a long figure has lost its end: it would name another. */
export const nameIn = (cell: string | undefined): string | 'broken' => { const text = said(cell); return /^\d(\.\d+)?e\+?\d+$/i.test(text) || /^\d{16,}$/.test(text) && Number(text) > Number.MAX_SAFE_INTEGER && /0{3}$/.test(text) ? 'broken' : text.length <= 60 ? text : '' }
export const wholeIn = (cell: string | undefined): number | undefined => { const text = said(cell).replace(/[\s,](?=\d{3}(\D|$))/g, '').replace(/\.0+$/, ''); return /^\d{1,7}$/.test(text) ? Number(text) : undefined }
/** One column of money, in whole cents. Excel's own figures have a dot for the point, whatever the language. */
export function moneyIn(cells: string[], currency: string, exact = false): (number | undefined)[] {
  const digits = minorDigits(currency), point = exact ? '.' : pointOf(cells, digits) ?? (digits ? '.' : ',')
  return cells.map((one) => { const cell = said(one); if (!cell) return undefined; if (exact && /^-?\d+(\.\d+)?$/.test(cell)) return Math.round(Number(cell) * 10 ** digits); return figure(cell, digits ? point : pointOf([cell], digits) ?? point, digits)?.cents })
}
export function daysIn(cells: string[], currency: string, today: string): (string | undefined)[] {
  const plainDays = cells.map((one) => { const n = Number(said(one)); return n > 36_526 && n < 73_051 ? new Date(Math.round((n - 25_569) * 86_400) * 1000).toISOString().slice(0, 10) : said(one) })
  return daysOf(plainDays, usualOrder(currency), today, currency === 'VND' ? 'dmy' : undefined).days
}
export interface Heads<K extends string> { sheet: Sheet; row: number; at: Partial<Record<K, number>> }
/** The first row, among the first fifteen of a sheet, in which the headings stand that are needed. One heading is one column. */
export function headsIn<K extends string>(sheets: readonly Sheet[], names: Record<K, readonly string[]>, needs: (at: Partial<Record<K, number>>) => boolean, chosen: Partial<Record<K, string>> = {}, limit = 15): Heads<K> | undefined {
  for (const sheet of sheets) for (let row = 0; row < Math.min(sheet.cells.length, limit); row += 1) {
    const heads = sheet.cells[row]!.map(plain), at: Partial<Record<K, number>> = {}
    for (const key of Object.keys(names) as K[]) for (const name of chosen[key] ? [chosen[key]] : names[key]) { const n = heads.indexOf(plain(name)); if (n >= 0 && !Object.values(at).includes(n)) { at[key] = n; break } }
    if (needs(at)) return { sheet, row, at }
  }
}
/** What stands above the columns of a file nobody could read: for whoever says which is which. */
export const headingsOf = (sheets: readonly Sheet[]): string[] => [...(sheets[0]?.cells.slice(0, 15) ?? [])].sort((a, z) => z.filter(Boolean).length - a.filter(Boolean).length)[0]?.filter(Boolean) ?? []
