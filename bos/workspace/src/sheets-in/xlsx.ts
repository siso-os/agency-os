// origin: siso build. An Excel file read here in the page: it is a zip of a few pages of XML. Only values are taken, never a formula,
// a macro or a link; what is in it is read as letters and never put on a page.
import type { Sheet } from './study.ts'

/** A file as it lies there, all that may come out of it, and the cells of all its sheets. More than that would stop the page of whoever opens it. */
export const LIMITS = { file: 200_000_000, open: 120_000_000, cells: 10_000_000 }
/** A file that is too big, or says it is, or lies about it: refused before a sheet in it is opened. */
export class TooBig extends Error { override name = 'TooBig' }
const /** Pictures in a sheet are parts of it too, so there may be many. */ PARTS = 20_000, /** A sheet of ordinary cells opens to some twenty times its size, never to this. */ RATIO = 400, SMALL = 5_000_000, ROWS = 200_000, COLUMNS = 400, MERGED = 20_000
/** What a sheet is read for: a supplier's list also reads joined headings; `numbers` keeps long numbers whole, as the file has them. */
export type Reading = { supplier?: boolean; numbers?: boolean }
/** A file somebody opened: Excel's own, or words with commas or tabs in whichever alphabet they were kept in. */
export async function openSheets(file: File, cellsOf: (text: string) => string[][], how: Reading = {}): Promise<Sheet[]> {
  if (file.size > LIMITS.file) throw new TooBig()
  const bytes = new Uint8Array(await file.arrayBuffer()), name = file.name.replace(/\.\w+$/, '')
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    // Some tools hand out a bundle of plain lists instead of a workbook: each of them is a sheet.
    const part = await unzip(bytes), lists = part.names.some((one) => one.startsWith('xl/')) ? [] : part.names.filter((one) => /\.(csv|tsv|txt)$/i.test(one)).slice(0, 12)
    if (lists.length) return Promise.all(lists.map(async (one) => ({ name: one.replace(/^.*\//, '').replace(/\.\w+$/, ''), cells: cellsOf((await part(one)).replace(/^\ufeff/, '')) })))
  }
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return (await readXlsx(bytes, how)).map((one, _, all) => ({ ...one, name: all.length > 1 ? one.name : name }))
  return [{ name, cells: cellsOf(wordsOf(bytes)) }]
}
export function wordsOf(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes)
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes)
  // Older Excel writes in the alphabet of its Windows; that is told by its not being UTF-8.
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch { return new TextDecoder('windows-1252').decode(bytes) }
}
async function unzip(bytes: Uint8Array): Promise<((path: string) => Promise<string>) & { names: string[] }> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), parts = new Map<string, { how: number; packed: number; size: number; at: number }>()
  let end = bytes.length - 22
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) throw new Error('not a zip')
  let at = view.getUint32(end + 16, true)
  // Everything the file claims is looked at before anything in it is opened. Its pictures are never opened, and do not count.
  let claimed = 0; if (view.getUint16(end + 10, true) > PARTS) throw new TooBig('too many parts')
  for (let n = view.getUint16(end + 10, true); n > 0 && view.getUint32(at, true) === 0x02014b50; n--) {
    const long = view.getUint16(at + 28, true)
    const packed = view.getUint32(at + 20, true), size = view.getUint32(at + 24, true), name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + long))
    if (/\.(xml|rels|csv|tsv|txt)$/i.test(name)) { claimed += size; if (claimed > LIMITS.open || (size > SMALL && size > packed * RATIO)) throw new TooBig('too big when opened') }
    parts.set(name, { how: view.getUint16(at + 10, true), packed, size, at: view.getUint32(at + 42, true) })
    at += 46 + long + view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
  }
  // What came out is counted over the whole file: many parts that are each just small enough are one that is not.
  let came = 0
  const more = (size: number) => { came += size; if (came > LIMITS.open) throw new TooBig() }
  return Object.assign(async (path: string) => {
    const part = parts.get(path)
    if (!part) return ''
    if (part.size > LIMITS.open) throw new TooBig()
    const from = part.at + 30 + view.getUint16(part.at + 26, true) + view.getUint16(part.at + 28, true), body = bytes.slice(from, from + part.packed)
    if (part.how === 0) { more(body.length); return new TextDecoder().decode(body) }
    // The size a file says it has may not be true, so what comes out is counted.
    const reader = new Blob([body]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), read = new TextDecoder(), out: string[] = []
    for (;;) { const { done, value } = await reader.read(); if (done) break; try { more(value.length) } catch (error) { void reader.cancel(); throw error } out.push(read.decode(value, { stream: true })) }
    return out.join('') + read.decode()
  }, { names: [...parts.keys()] })
}
const SIGNS: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
/** The letters behind `&amp;` and the like. */
export const plain = (xml: string) => xml.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, one: string) => (one[0] === '#' ? String.fromCodePoint(Math.min(0x10ffff, /^#x/i.test(one) ? parseInt(one.slice(2), 16) : Number(one.slice(1))) || 32) : SIGNS[one] ?? all)).replace(/_x000D_/g, '')
/** All the words in a piece, without how they are read aloud (Japanese keeps that beside them). */
const said = (xml: string) => [...xml.replace(/<rPh[\s>][\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((one) => plain(one[1]!)).join('')
const get = (tag: string, name: string) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag)?.[1]
type Kind = 'day' | 'part' | { money: string } | undefined
const kindOf = (code: string): Kind => { const bare = code.replace(/"[^"]*"|\\./g, ''), money = /\[\$([^\]-]+)/.exec(code)?.[1] ?? /"?([$€£₫¥₹₩])"?/.exec(code)?.[1]; return money ? { money: money.trim() } : bare.includes('%') ? 'part' : /[ymdh]/i.test(bare.replace(/\[[^\]]*\]|General/gi, '')) ? 'day' : undefined }
/** Days since the end of 1899, as Excel counts them. */
const dayOf = (n: number) => new Date(Math.round((n - 25569) * 86_400) * 1000).toISOString().slice(0, 10)

const placeOf = (cell: string): [number, number] | undefined => { const found = /^([A-Z]{1,3})(\d{1,7})$/.exec(cell); return found ? [Number(found[2]) - 1, [...found[1]!].reduce((n, one) => n * 26 + one.charCodeAt(0) - 64, 0) - 1] : undefined }
/** Cells joined from top to bottom say one word for all their lines, and only the first of them holds it. A figure is never said twice: it would be added up twice.
 */
function spread(cells: string[][], xml: string, supplier: boolean): number {
  let filled = 0, visits = 0
  const rows = [...xml.matchAll(/<row\s([^>]*)>/g)].map((one) => Number(get(one[1]!, 'r') ?? 0) - 1), at = new Map(rows.map((row, n) => [row, n]))
  for (const [, ref] of [...xml.matchAll(/<mergeCell\s[^>]*?ref="([^"]+)"/g)].slice(0, MERGED)) {
    const [from, to] = ref!.split(':').map(placeOf); if (!from || !to || from[1] > COLUMNS || to[1] > COLUMNS) continue
    const top = cells[at.get(from[0]) ?? -1]?.[from[1]]
    if (!top || (!supplier && (!/\p{L}/u.test(top) || /^[^\d]{0,4}[\d.,]+$/.test(top)))) continue
    const across = supplier && from[0] < 12 && from[0] === to[0]
    if (!across && from[1] !== to[1]) continue
    for (let n = 1; n <= (across ? to[1] - from[1] : to[0] - from[0]); n++) {
      if (++visits > LIMITS.cells) throw new TooBig()
      const line = cells[at.get(from[0] + (across ? 0 : n)) ?? -1], col = from[1] + (across ? n : 0)
      if (!line || line[col]) continue
      while (line.length <= col) line.push('')
      line[col] = top
      filled++
    }
  }
  return filled
}
export async function readXlsx(bytes: Uint8Array, { supplier = false, numbers = false }: Reading = {}): Promise<Sheet[]> {
  const part = await unzip(bytes), [book, links, words, looks] = await Promise.all(['xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/sharedStrings.xml', 'xl/styles.xml'].map(part)) as [string, string, string, string]
  const shared = [...words.matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map((one) => said(one[1] ?? '')), codes = new Map([...looks.matchAll(/<numFmt\s([^>]*)\/?>/g)].map((one) => [Number(get(one[1]!, 'numFmtId')), plain(get(one[1]!, 'formatCode') ?? '')])), since = /date1904="(1|true)"/.test(book) ? 1462 : 0
  const styles = [...(/<cellXfs[\s\S]*?<\/cellXfs>/.exec(looks)?.[0] ?? '').matchAll(/<xf\s([^>]*)>/g)].map((one): Kind => { const id = Number(get(one[1]!, 'numFmtId')); return (id >= 14 && id <= 17) || id === 22 ? 'day' : id === 9 || id === 10 ? 'part' : codes.has(id) ? kindOf(codes.get(id)!) : undefined })
  const where = new Map([...links.matchAll(/<Relationship\s([^>]*)\/?>/g)].map((one) => [get(one[1]!, 'Id'), get(one[1]!, 'Target') ?? ''])), out: Sheet[] = []; let many = 0
  for (const [, tag] of [...book.matchAll(/<sheet\s([^>]*)\/?>/g)].filter((one) => !/state="(hidden|veryHidden)"/.test(one[1]!)).slice(0, 12)) {
    const path = where.get(get(tag!, 'r:id')) ?? '', xml = await part(path.startsWith('/') ? path.slice(1) : `xl/${path}`), cells: string[][] = []
    for (const [, body] of xml.matchAll(/<row[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const line: string[] = []
      for (const [, head, inside = ''] of (body ?? '').matchAll(/<c(?=[\s\/>])([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const letters = /^[A-Z]+/.exec(get(head!, 'r') ?? '')?.[0], at = letters ? [...letters].reduce((n, one) => n * 26 + one.charCodeAt(0) - 64, 0) - 1 : line.length, type = get(head!, 't'), value = plain(/<v[^>]*>([\s\S]*?)<\/v>/.exec(inside)?.[1] ?? ''), look = styles[Number(get(head!, 's') ?? -1)], n = Number(value)
        if (at > COLUMNS) continue
        while (line.length < at) line.push('')
        line[at] = type === 's' ? shared[n] ?? '' : type === 'inlineStr' ? said(inside) : type === 'b' ? (value === '1' ? 'yes' : 'no') : type === 'e' || !value ? '' : type === 'str' ? value : !Number.isFinite(n) ? value : look === 'day' ? dayOf(n + since) : numbers ? (Number.isSafeInteger(n) ? String(n) : (Math.abs(n) > Number.MAX_SAFE_INTEGER ? n.toExponential() : value)) : look === 'part' ? `${Math.round(n * 1e8) / 1e6}%` : look ? `${look.money} ${Math.round(n * 1e6) / 1e6}` : String(Math.round(n * 1e10) / 1e10)
      }
      // One cell far to the right makes a whole line of empty ones, so a small file can hold a great many.
      many += line.length + 1; if (many > LIMITS.cells) throw new TooBig()
      cells.push(line); if (cells.length > ROWS) throw new TooBig('too many rows')
    }
    const merged = spread(cells, xml, supplier)
    if (cells.some((line) => line.some(Boolean))) out.push({ name: plain(get(tag!, 'name') ?? ''), cells, exact: true, ...(supplier && merged ? { merged } : {}) })
  }
  return out
}
