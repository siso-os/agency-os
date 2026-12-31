// origin: a partner's rules, taken over and set on the box. A count that was filled in on a sheet, read back by the code of each product. The heading
// is the row with the word for the code in it, and the column that was counted is found by its name. A line is counted or it says why not: nothing is
// guessed, and what is not on this count is shown and left out. No page in here.
import { headsIn, nameIn, plain, said, LARGEST, readSheets } from '../deliver/cells.ts'
import type { Sheet } from '../sheets-in/study.ts'

/** Something with a code on it. */
export interface Coded { id: string; name: string; codes: string[] }
/** `half`: not a whole piece, `minus`: less than none, `number`: no number at all, `nobody`: no product has this code, `many`: more than one has it, `nocode`: a number without a code. */
export type Why = 'half' | 'minus' | 'number' | 'nobody' | 'many' | 'nocode'
/** `line` counts the lines of the sheet that have something on them. */
export interface CountRead {
  hits: { line: number; id: string; name: string; n: number }[]
  /** Good lines of products that are not on this count. */ off: { line: number; id: string; name: string; n: number }[]
  wrong: { line: number; code: string; why: Why }[]; /** Counted on more than one line: none of them is taken. */ twice: { code: string; lines: number[] }[]
  /** Lines nobody wrote a number on: they stay as they are. */ blank: number }
const HEADS = {
  code: ['sku', 'code', 'item code', 'product code', 'article', 'barcode', 'ma', 'ma hang', 'ma sp', 'ma san pham', 'ma vach'],
  n: ['counted', 'count', 'counted qty', 'counted quantity', 'physical count', 'actual', 'actual stock', 'so dem', 'so luong dem', 'sl dem', 'ton thuc te', 'thuc te', 'da dem'],
}
const MOST = 2_147_483_647
/** A count as somebody wrote it. A dot or a comma before three figures parts the thousands: nobody counts a thousandth of a piece. */
export function countIn(cell: string | undefined, /** Excel's own figures: a dot is the point. */ exact = false): number | Extract<Why, 'half' | 'minus' | 'number'> | undefined {
  const text = said(cell).replace(/\s/g, ''); if (!text) return undefined
  const minus = /^[-−(]/.test(text), bare = text.replace(/^[-−(+]|\)$/g, ''), one = !(exact && /^\d+\.\d+$/.test(bare)) && /^\d{1,3}([.,]\d{3})+$/.test(bare) ? bare.replace(/[.,]/g, '') : bare.replace(/[.,]0+$/, '')
  if (/^\d+$/.test(one)) return Number(one) > MOST ? 'number' : minus && Number(one) ? 'minus' : Number(one)
  return /^\d*[.,]\d+$/.test(one) ? (minus ? 'minus' : 'half') : 'number'
}
/** `on`: the products of this count. Without a heading for the code and one for the count nothing is read. */
export function readCount(sheets: readonly Sheet[], things: readonly Coded[], on: ReadonlySet<string>): CountRead | undefined {
  const heads = headsIn(sheets, HEADS, (at) => at.code !== undefined && at.n !== undefined, {}, 30); if (!heads) return
  const codes = new Map<string, Set<string>>(), byId = new Map(things.map((one) => [one.id, one])), out: CountRead = { hits: [], off: [], wrong: [], twice: [], blank: 0 }, seen = new Map<string, { code: string; line: number; n?: number }[]>()
  for (const one of things) for (const code of one.codes) codes.set(code.trim().toLowerCase(), new Set([...(codes.get(code.trim().toLowerCase()) ?? []), one.id]))
  heads.sheet.cells.slice(heads.row + 1).forEach((cells, at) => {
    const line = heads.row + at + 2, code = nameIn(cells[heads.at.code!]), n = countIn(cells[heads.at.n!], heads.sheet.exact), no = (why: Why) => { out.wrong.push({ line, code: code === 'broken' ? said(cells[heads.at.code!]) : code, why }) }
    if (plain(cells[heads.at.code!]) === plain(heads.sheet.cells[heads.row]![heads.at.code!]) && HEADS.n.includes(plain(cells[heads.at.n!]))) return
    if (n === undefined) { if (code) out.blank += 1; return }
    if (!code) return no('nocode')
    const has = code === 'broken' ? undefined : codes.get(code.toLowerCase())
    if (!has) return no('nobody')
    if (has.size > 1) return no('many')
    const [id] = has, all = seen.get(id!) ?? []
    all.push({ code, line, ...(typeof n === 'number' ? { n } : {}) })
    seen.set(id!, all)
    if (typeof n === 'string') no(n)
  })
  for (const [id, all] of seen) {
    if (all.length > 1) out.twice.push({ code: all[0]!.code, lines: all.map((one) => one.line) })
    else if (all[0]!.n !== undefined) (on.has(id) ? out.hits : out.off).push({ line: all[0]!.line, id, name: byId.get(id)!.name, n: all[0]!.n })
  }
  return out
}

/** BIFF files use the existing spreadsheet package. Never expand an unchecked worksheet range. */
export async function countSheets(file: File): Promise<Sheet[]> {
  if (file.size > LARGEST) throw new Error('big')
  if (!/\.xls$/i.test(file.name)) return readSheets(file)
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (bytes[0] !== 0xd0 || bytes[1] !== 0xcf) throw new Error('expected a binary workbook')
  const { read, utils } = await import('xlsx')
  const book = read(bytes, { type: 'array', sheets: 0, cellFormula: false, cellHTML: false, sheetRows: 50_001 })
  const name = book.SheetNames[0], sheet = name && book.Sheets[name]
  if (!name || !sheet || !sheet['!ref']) return []
  const { e } = utils.decode_range(sheet['!fullref'] ?? sheet['!ref'])
  if (e.r >= 50_000 || e.c >= 200 || (e.r + 1) * (e.c + 1) > 1_000_000) throw new Error('big')
  const cells = utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: true, defval: '', range: 0 })
  return [{ name, exact: true, cells: cells.map(row => row.map(String)) }]
}

/** Merge by product id, including alternate codes. Existing blanks and untouched lines retain their original snapshot. */
export function applyCounts<T extends { row: string }>(lines: T[], hits: CountRead['hits'], put: (hit: CountRead['hits'][number], previous?: T) => T) {
  const by = new Map(lines.map(line => [line.row, line]))
  for (const hit of hits) if (!lines.length || by.has(hit.id)) by.set(hit.id, put(hit, by.get(hit.id)))
  return [...by.values()]
}
