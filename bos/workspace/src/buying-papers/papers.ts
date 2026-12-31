// origin: a partner's intake of supplier papers, taken over as code and set on the box. A supplier's paper is kept, each line of it is one of our things, and
// once every sum comes out it is written as a purchase: a draft, so nothing lies on a shelf and nothing is owed yet. A paper that says what another one
// said already, or that does not add up, is told and never written; and one paper is one purchase, however often somebody presses.
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import { rowName } from '../base/links.ts'
import { newId, type Buy, type BuyLine, type Invoice, type InvoiceLine, type InvoiceRead } from '../base/model.ts'
import { gtin } from '../supply/match/codes.ts'
import { pairId, standsAt, take, type Take } from '../supply/pairs.ts'
import { plainCode } from '../base/code.ts'
import { today, writeBuy } from '../buying/acts.ts'
import { sellersOf, thingOf, thingsOf, type Thing } from '../buying/find.ts'
import { readFile, readWords, type NoRead } from './invoice-read.ts'
import { ocrHere, servedOcr } from './ocr.ts'
import { lineSum } from '../buying/sums.ts'

/** A line that is no goods but goes on top of what they cost: the van. */
export const COST = 'cost'
export const MOST_FILE = 25 * 1024 * 1024
const same = (said: string | undefined) => fold(said ?? '').replace(/\s+/g, ' ').trim(), figures = (said: string) => /(\d+)\D*$/.exec(said)?.[1]?.replace(/^0+(?=\d)/, '') ?? ''
/** "1C26TAA 00000123" and "123" are one invoice: people leave the letters and the noughts out. */
export function sameNumber(a: string | undefined, z: string | undefined): boolean {
  const [one, two] = [a, z].map((said) => same(said).replace(/[^\p{L}\p{N}]/gu, '')) as [string, string]; if (!one || !two) return false
  return one === two || ((/^\d+$/.test(one) || /^\d+$/.test(two)) && figures(one) === figures(two))
}
/** What the paper says, with what somebody wrote beside it where it said nothing. */
export const saysOf = ({ read, number, day, total }: Invoice): InvoiceRead | undefined => read && { ...read, number: read.number || number || '', day: read.day || day || '', ...(read.all === undefined && total !== undefined ? { all: total } : {}) }

// ---- whose it is, and what is on it

/** `said`: by somebody, on this paper. `before`: on an earlier one, or among the supplier's codes. `code`: ours stands on the line. `name`: only the name is
 *  the same, so somebody looks at it. */
export type How = 'said' | 'before' | 'code' | 'name'
export interface Match { line: InvoiceLine; row?: string; cost?: true; how?: How }
export interface Matched { from?: { id: string; name: string; how: How }; lines: Match[] }
export interface Known { things: Thing[]; codes: Map<string, string[]>; names: Map<string, string[]>; sellers: { id: string; name: string }[] }
const put = (map: Map<string, string[]>, key: string, id: string) => { if (!key) return; const had = map.get(key); if (!had) map.set(key, [id]); else if (!had.includes(id)) had.push(id) }
/** Everything we have, by its codes and its names: read once for all the papers. */
export function known(box: Box): Known {
  const things = thingsOf(box), codes: Known['codes'] = new Map(), names: Known['names'] = new Map()
  for (const one of things) { for (const code of one.codes) put(codes, plainCode(code).toUpperCase(), one.id); put(names, same(one.name), one.id) }
  return { things, codes, names, sellers: sellersOf(box) }
}
const only = (map: Map<string, string[]>, key: string) => { const all = map.get(key); return all?.length === 1 ? all[0] : undefined }
export function matchOf(box: Box, paper: Invoice, has: Known = known(box)): Matched {
  const read = paper.read; if (!read) return { lines: [] }
  const name = (id: string) => has.sellers.find((one) => one.id === id)?.name ?? rowName(box, id), fits = has.sellers.filter((one) => same(one.name) === same(read.who)), past = box.all('invoice').filter((one) => one.id !== paper.id && one.from && one.read && box.one('row', one.from)).sort((a, z) => z.at - a.at)
  const before = past.find((one) => (read.tax && one.read!.tax === read.tax) || (read.who && same(one.read!.who) === same(read.who)))?.from, seller = paper.from ? { id: paper.from, how: 'said' as const } : read.who && fits.length === 1 ? { id: fits[0]!.id, how: 'code' as const } : before ? { id: before, how: 'before' as const } : undefined
  const earlier = seller ? past.filter((one) => one.from === seller.id && one.took) : [], there = (id: string | undefined) => (id && box.one('row', id) && !box.one('row', id)!.bin ? id : undefined)
  const lines = read.lines.map((line): Match => {
    const said = paper.took?.[line.id]; if (said === COST) return { line, cost: true, how: 'said' }
    if (there(said)) return { line, row: said!, how: 'said' }
    const stands = seller && line.code ? standsAt(box.one('pair', pairId(seller.id, line.code))) : undefined, not = (id: string | undefined) => (id && !stands?.not.has(id) ? id : undefined)
    if (there(stands?.held?.row)) return { line, row: stands!.held!.row, how: 'before' }
    for (const one of earlier) { const like = one.read!.lines.find((each) => (line.code ? each.code === line.code : !each.code && same(each.name) === same(line.name)) && one.took![each.id]), was = like && one.took![like.id]; if (was === COST) return { line, cost: true, how: 'before' }; if (there(was)) return { line, row: was!, how: 'before' } }
    const code = [line.bars, line.code].map((one) => (one ? not(only(has.codes, plainCode(gtin(one) ? one.replace(/[\s-]/g, '') : one).toUpperCase())) : undefined)).find(Boolean); if (code) return { line, row: code, how: 'code' }
    const like = not(only(has.names, same(line.name))); return like ? { line, row: like, how: 'name' } : { line }
  })
  return { ...(seller ? { from: { ...seller, name: name(seller.id) } } : {}), lines }
}

// ---- whether it can be written

/** The same invoice, said by another paper that was here first, or by a purchase that names it. */
export function twinOf(box: Box, paper: Invoice, from: string | undefined): { paper?: Invoice; buy?: Buy } | undefined {
  const read = saysOf(paper); if (!read?.number || read.kind !== 'bill') return undefined
  const one = box.all('invoice').find((each) => {
    const other = each.id !== paper.id && !each.off ? saysOf(each) : undefined; if (!other || other.kind !== 'bill' || !sameNumber(other.number, read.number)) return false
    const theirs = (from && each.from === from) || (read.tax && other.tax === read.tax) || (read.who && same(other.who) === same(read.who)); return !!theirs && (!!bought(box, each) || (!bought(box, paper) && (each.at < paper.at || (each.at === paper.at && each.id < paper.id))))
  })
  if (one) return { paper: one }
  const buy = from ? box.all('buy').find((each) => each.id !== paper.buy && each.state !== 'off' && each.from === from && sameNumber(each.bill, read.number)) : undefined; return buy && { buy }
}
/** The purchase it became, as long as that is not cancelled. */
export const bought = (box: Box, paper: Invoice): Buy | undefined => { const buy = box.one('buy', paper.buy); return buy && buy.state !== 'off' ? buy : undefined }
/** What the lines come to with what came off and on, the tax, and how far that is from what the paper says. */
export function sumsOf(read: InvoiceRead): { net: number; whole: number; apart: number | undefined } {
  const net = read.lines.reduce((n, one) => n + (one.sum ?? 0), 0), whole = net - (read.off ?? 0) + (read.extra ?? 0) + (read.vat ?? 0); return { net, whole, apart: read.all === undefined ? undefined : read.all - whole }
}
/** How many and no more: such a paper is a draft without prices. */
const bare = (read: InvoiceRead) => read.kind === 'list' && !read.priced
export type Stop = { why: 'done' | 'off' | NoRead | 'twice' | 'money' | 'number' | 'day' | 'total' | 'sums' | 'seller' | 'prices' } | { why: 'things' | 'packs'; n: number }
/** Everything that stands between a paper and its purchase, the worst first. Nothing: it can be written. */
export function stopsOf(box: Box, paper: Invoice, matched: Matched = matchOf(box, paper), seesMoney = true): Stop[] {
  if (bought(box, paper)) return [{ why: 'done' }]
  if (paper.off) return [{ why: 'off' }]
  const read = saysOf(paper); if (!read) return [{ why: paper.wrong ?? 'layout' }]
  const out: Stop[] = [], left = matched.lines.filter((one) => !one.row && !one.cost).length, odd = matched.lines.filter((one) => one.row && !linesFor(box, one)).length
  if (twinOf(box, paper, matched.from?.id)) out.push({ why: 'twice' })
  if (read.currency !== box.one('house', 'house')!.currency && !bare(read)) out.push({ why: 'money' })
  if (seesMoney && !bare(read)) { const { apart } = sumsOf(read); if (read.lines.some((one) => one.sum === undefined)) out.push({ why: 'sums' }); else if (apart === undefined) out.push({ why: 'total' }); else if (apart !== 0) out.push({ why: 'sums' }) }
  if (!matched.from) out.push({ why: 'seller' })
  if (left) out.push({ why: 'things', n: left })
  if (odd) out.push({ why: 'packs', n: odd })
  if (!read.number && read.kind === 'bill') out.push({ why: 'number' })
  if (!read.day) out.push({ why: 'day' })
  // Whoever does not see prices says what is on it; the prices are written by somebody who does.
  if (!seesMoney && !bare(read)) out.push({ why: 'prices' })
  return out
}

// ---- the purchase

const BOX = new Set('thung|hop|kien|loc|box|boxes|bx|carton|cartons|ctn|case|cases|pack|packs|karton|caisse|caja'.split('|'))
/** A line of theirs as a line of ours: a box is so many pieces, and the price of one times how many is the sum on the paper, to the cent. */
export function linesFor(box: Box, { line, row }: Match): BuyLine | undefined {
  const one = box.one('row', row), table = one && box.one('table', one.table); if (!one || !table) return undefined
  const thing = thingOf(box, table, one), unit = same(line.unit), by = thing.pack && BOX.has(unit) && unit !== same(thing.unit) && Number.isInteger(line.count) ? thing.pack : undefined, count = by ? line.count * by : line.count
  if (thing.pieces && !Number.isInteger(count)) return undefined
  if (line.sum === undefined) return { id: newId(), stock: one.id, words: thing.name, count, ...(by ? { by } : {}) }
  const price = Math.ceil(line.sum / count), off = lineSum({ price, count })! - line.sum
  return { id: newId(), stock: one.id, words: thing.name, count, price, ...(by && price && !off ? { by } : {}), ...(off ? { off } : {}) }
}
/** Writes it down. What somebody said about their codes is known the next time. `undefined`: something stands in the way, or it was written already. */
export function writePaper(box: Box, id: string, seesMoney = true): Buy | undefined {
  const paper = box.one('invoice', id); if (!paper) return undefined
  const matched = matchOf(box, paper), read = saysOf(paper)!; if (stopsOf(box, paper, matched, seesMoney).length) return undefined
  const from = matched.from!, costs = matched.lines.reduce((n, one) => n + (one.cost ? one.line.sum ?? 0 : 0), 0), vat = read.vat ?? 0, extra = (read.extra ?? 0) + costs + (paper.taxed ? vat : 0), lines = matched.lines.flatMap((one) => (one.row ? [linesFor(box, one)!] : []))
  if (!lines.length) return undefined
  return box.together(() => {
    const buy = writeBuy(box, { from: from.id, who: from.name, day: read.day || today(), lines, ...(read.number ? { bill: read.number } : {}), ...(read.off ? { off: read.off } : {}), ...(extra ? { extra } : {}), ...(vat && !paper.taxed ? { vat } : {}) })
    // Which thing each line was stays with the paper, also where nobody had to say it.
    box.patch('invoice', id, { buy: buy.id, from: from.id, took: Object.fromEntries(matched.lines.map((one) => [one.line.id, one.cost ? COST : one.row!])) })
    const codes = matched.lines.flatMap((one): Take[] => (one.row && one.line.code && one.how !== 'before' ? [{ seller: from.id, code: one.line.code, row: one.row, how: one.how === 'said' ? 'hand' : one.how === 'name' ? 'name' : 'code' }] : [])); if (codes.length) take(box, codes)
    return buy
  })
}

// ---- names in another language

/** The names on it that whoever works here may not read: Chinese ones, and Vietnamese ones where the house speaks English. */
export const foreignOn = (read: InvoiceRead | undefined, lang: string): string[] => [...new Set((read?.lines ?? []).map((one) => one.name).filter((name) => /\p{Script=Han}/u.test(name) || (lang !== 'vi' && /[ăđơưĂĐƠƯ\u1ea0-\u1ef9]/u.test(name.normalize('NFC')))))].slice(0, 60)
/** Those names in the language of the house. `undefined`: no model does that here, or it gave no answer; a name it got wrong is left out. */
export async function inOurs(box: Box, names: string[]): Promise<Map<string, string> | undefined> {
  const got = await box.source.translateNames?.(names).catch(() => undefined); if (!got?.ok) return undefined
  const said = (await got.json().catch(() => null) as { names?: unknown } | null)?.names
  return Array.isArray(said) ? new Map(names.flatMap((name, n) => (typeof said[n] === 'string' && said[n] !== name ? [[name, said[n]] as const] : []))) : undefined
}

// ---- a paper comes in

const hashOf = async (file: Blob) => { try { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))].slice(0, 16).map((one) => one.toString(16).padStart(2, '0')).join('') } catch { return newId() } }
/** The reader somebody put in place goes first, then the one of our own server. */
const readerFor = (box: Box) => ocrHere() ?? servedOcr(box.source.readPaperWords)
const answer = (read: InvoiceRead | NoRead): Pick<Invoice, 'read' | 'wrong'> => (typeof read === 'string' ? { wrong: read, read: undefined } : { read, wrong: undefined })
/** One file is one paper, also when it is put in twice or by two people. The file is kept before anything is read out of it, so nothing is lost where
 *  nobody can read it. */
export async function bringPaper(box: Box, file: Blob, name: string): Promise<{ paper: Invoice; had: boolean }> {
  const id = `paper-${await hashOf(file)}`, there = box.one('invoice', id); if (there) return { paper: there, had: true }
  const kept = !!box.source.keepFile; if (kept) await box.source.keepFile!(id, file)
  const read = await readFile(file, box.one('house', 'house')!.currency, readerFor(box)), late = box.one('invoice', id); if (late) return { paper: late, had: true }
  return { paper: box.together(() => {
    const at = Date.now(); if (kept) box.put('file', { id, name, folder: null, type: file.type, size: file.size, by: box.me, at })
    const { read: found, wrong } = answer(read); return box.put('invoice', { id, name, ...(kept ? { file: id } : {}), ...(found ? { read: found } : {}), ...(wrong ? { wrong } : {}), by: box.me, at })
  }), had: false }
}
/** Read once more, from its file or from words somebody copied out of it. Not once it is a purchase. */
export async function readAgain(box: Box, id: string, words?: string): Promise<'done' | 'gone' | NoRead | undefined> {
  const paper = box.one('invoice', id); if (!paper) return 'gone'
  if (bought(box, paper)) return 'done'
  const house = box.one('house', 'house')!.currency, file = words === undefined && paper.file ? await box.source.openFile?.(paper.file) : undefined; if (words === undefined && !file) return 'gone'
  const read = words === undefined ? await readFile(file!, house, readerFor(box)) : readWords(words, house), now = box.one('invoice', id); if (!now || bought(box, now)) return 'done'
  if (typeof read === 'string') { if (!now.read) box.patch('invoice', id, { wrong: words === undefined ? read : now.wrong ?? read }); return read }
  box.patch('invoice', id, { ...answer(read), took: undefined })
}
export const sayLine = (box: Box, paper: Invoice, line: string, row: string | undefined) => { const { [line]: _was, ...rest } = paper.took ?? {}; box.patch('invoice', paper.id, { took: row ? { ...rest, [line]: row } : rest }) }
