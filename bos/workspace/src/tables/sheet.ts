// origin: siso build. Cells on their way to and from Excel, Google Sheets and Numbers. Out go two ways of writing them, words with
// tabs and a table in HTML; in comes whichever the other side wrote best. A line break or a quote inside a cell stays inside it.
import type { Field } from '../base/model.ts'

/** Our own cells, whole: links stay links. Only our pages read it. */
export const OURS = 'application/x-ws-cells'
export interface Cells { table: string; fields: Field[]; rows: unknown[][]; words: string[][] }

export const toWords = (cells: string[][]): string => (cells.length === 1 && cells[0]!.length === 1 ? cells[0]![0]! : cells.map((line) => line.map((one) => (/[\t\n\r"]/.test(one) ? `"${one.replaceAll('"', '""')}"` : one)).join('\t')).join('\n'))
const safe = (words: string) => words.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
/** `figures`: which columns are figures; the others are written so that Excel leaves "007" and "=1+1" as the words they are. */
export const toTable = (cells: string[][], figures: boolean[]): string => `<meta charset="utf-8"><style>br{mso-data-placement:same-cell}</style><table>${cells.map((line) => `<tr>${line.map((one, n) => `<td${figures[n] ? '' : ` style="mso-number-format:'\\@'"`}>${safe(one).replace(/\r?\n/g, '<br>').replace(/ {2,}/g, (gap) => `<span style="mso-spacerun:yes">${'&nbsp;'.repeat(gap.length)}</span>`)}</td>`).join('')}</tr>`).join('')}</table>`

/** Words with tabs. A cell in quotes may hold tabs, line breaks and quotes written twice; an inch mark is only an inch mark. */
export function fromWords(words: string): string[][] {
  const text = words.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\n$/, ''), out: string[][] = [[]]
  for (let at = 0; ;) {
    let cell: string, next = -1
    if (text[at] === '"') for (let n = text.indexOf('"', at + 1); n >= 0; n = text.indexOf('"', n + 1)) { if (text[n + 1] === '"') n++; else { if (n + 1 >= text.length || /[\t\n]/.test(text[n + 1]!)) next = n + 1; break } }
    if (next >= 0) cell = text.slice(at + 1, next - 1).replaceAll('""', '"')
    else { const tab = text.indexOf('\t', at), line = text.indexOf('\n', at); next = Math.min(tab < 0 ? text.length : tab, line < 0 ? text.length : line); cell = text.slice(at, next) }
    out.at(-1)!.push(cell)
    if (next >= text.length) return out
    if (text[next] === '\n') out.push([])
    at = next + 1
  }
}
const SIGNS: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
const unsafe = (words: string) => words.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, one: string) => { if (one[0] !== '#') return SIGNS[one.toLowerCase()] ?? all; const n = /^#x/i.test(one) ? parseInt(one.slice(2), 16) : Number(one.slice(1)); return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '' })
/** The cells of the first table in some HTML, read as letters and never put on a page. Nothing when there is no table. */
export function fromTable(html: string): string[][] | null {
  const from = html.search(/<table[\s>]/i)
  if (from < 0) return null
  const end = html.toLowerCase().lastIndexOf('</table'), body = html.slice(from, end < from ? undefined : end).replace(/<!--[\s\S]*?-->/g, '').replace(/<(style|script|colgroup)[\s>][\s\S]*?<\/\1\s*>/gi, ''), out: string[][] = [], down = new Map<number, number>()
  let cell: string | null = null, wide = 1, tall = 1
  const shut = () => {
    if (cell === null) return
    const row = out.at(-1) ?? out[out.push([]) - 1]!, words = unsafe(cell.replace(/[\n\r\t ]+/g, ' ').replace(/ ?\u0001 ?/g, '\n')).replace(/^[\n ]+|[\n ]+$/g, '')
    for (let left = down.get(row.length) ?? 0; left > 0; left = down.get(row.length) ?? 0) { down.set(row.length, left - 1); row.push('') }
    for (let n = 0; n < wide; n++) { if (tall > 1) down.set(row.length, tall - 1); row.push(n ? '' : words) }
    cell = null
  }
  for (const [, tag, close, name, rest, words] of body.matchAll(/(<(\/?)([a-z][\w:]*)([^>]*)>)|([^<]+|<)/gi)) {
    if (!tag) { if (cell !== null) cell += words; continue }
    const is = name!.toLowerCase()
    if (is === 'tr') { shut(); if (!close) out.push([]) }
    else if (is === 'td' || is === 'th') { shut(); if (!close) { cell = ''; wide = Math.min(200, Number(/colspan\s*=\s*["']?(\d+)/i.exec(rest!)?.[1] ?? 1) || 1); tall = Math.min(5000, Number(/rowspan\s*=\s*["']?(\d+)/i.exec(rest!)?.[1] ?? 1) || 1) } }
    else if (cell && (is === 'br' || (close && (is === 'p' || is === 'div')))) cell += '\u0001'
  }
  shut()
  const cells = out.filter((row) => row.length)
  return cells.length ? cells : null
}
/** What was pasted. Our own cells are asked for first; then whichever of the two holds more: Numbers writes line breaks only in the
 *  table, some programs put a picture of the page there and the cells only in words. */
export function pasted(get: (type: string) => string): { cells: string[][]; ours?: Cells } {
  const mine = get(OURS), words = fromWords(get('text/plain')), table = fromTable(get('text/html'))
  if (mine) try { const ours = JSON.parse(mine) as Cells; if (Array.isArray(ours.rows) && Array.isArray(ours.fields) && Array.isArray(ours.words)) return { cells: ours.words, ours } } catch { /* Somebody else's cells under our name: read the words. */ }
  const size = (cells: string[][]) => cells.reduce((most, line) => Math.max(most, line.length), 0)
  return { cells: table && (words.length !== table.length || size(words) < size(table)) ? table : words }
}
