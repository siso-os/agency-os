// origin: siso build. Whatever a bank gives, read: which kind of file it is, its lines, and what is not sure about it. Pure: a page, the
// server and an agent read the same.
import { isOther, wordsOf } from './bytes.ts'
import { readCsv, type Columns, type Doubt, type Table } from './csv.ts'
import type { DayOrder } from './figures.ts'
import { readCamt, readMt940, readOfx, readQif } from './kinds.ts'
import { readLines } from './paste.ts'
import type { Sheet } from './sheet.ts'

export type { Columns, Doubt, Is } from './csv.ts'
export type { Format, Gap, Left, Line, Sheet, Stand } from './sheet.ts'
export interface ReadHow { currency: string; /** "2026-12-24". */ today: string; known?: Columns[]; said?: Partial<Pick<Columns, 'is' | 'order' | 'turned'>> }
/** `wrong`: it is a page or a workbook, there is nothing in it, or nobody can say what it is. */
export type Read = { sheets: Sheet[]; asks: Doubt[]; order?: DayOrder; columns?: Columns; table?: Table } | { wrong: 'pdf' | 'sheet' | 'empty' | 'unknown' }

export function readStatement(file: Uint8Array | string, how: ReadHow): Read {
  const other = typeof file === 'string' ? undefined : isOther(file)
  if (other) return { wrong: other }
  const text = typeof file === 'string' ? file : wordsOf(file), begins = text.slice(0, 4000)
  if (!text.trim()) return { wrong: 'empty' }
  const has = (sheets: Sheet[]): Read => (sheets.some((one) => one.lines.length) ? { sheets: sheets.filter((one) => one.lines.length), asks: [] } : { wrong: sheets.length ? 'empty' : 'unknown' })
  const kind = { currency: how.currency, today: how.today, ...(how.said?.order ? { order: how.said.order } : {}) }
  if (/<OFX>/i.test(text.slice(0, 20_000))) return has(readOfx(text, kind))
  if (/<(?:\w+:)?(?:BkToCstmr|Stmt|Rpt|Ntfctn)\b/.test(begins)) return has(readCamt(text, kind))
  if (/^(?:\{4:)?\s*:(?:20|25|28C?|60[FM]):/m.test(begins)) return has(readMt940(text, kind))
  if (/^!(type|account)/im.test(begins)) { const got = readQif(text, kind), out = has(got.sheets); return 'wrong' in out ? out : { ...out, order: got.order, asks: got.sure ? [] : ['days'] } }
  const rows = readCsv(text, how), lines = !rows || rows.table.head < 0 ? readLines(text, kind) : undefined
  // Without words above the columns a page that was copied can look like rows by chance: the way that finds more is right.
  if (rows && (!lines || rows.sheets.reduce((n, one) => n + one.lines.length, 0) >= lines.sheets[0]!.lines.length)) return { sheets: rows.sheets, asks: rows.asks, order: rows.columns.order, columns: rows.columns, table: rows.table }
  return lines ? { sheets: lines.sheets, asks: lines.sure ? [] : ['days'], order: lines.order } : { wrong: 'unknown' }
}
