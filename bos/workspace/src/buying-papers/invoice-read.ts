// origin: a partner's intake of supplier papers, taken over as code. One paper into lines: the invoice file the law asks for (Vietnam's, and UBL as Europe
// sends it), a sheet, or words copied from a mail. What comes out of any reader goes through `sound`, so a reader of pictures has one place to hand its
// answer in. When unsure, nothing: a paper nobody can read is kept and told, never guessed. Only words come in and only words go out.
import { minorDigits } from '@siso-blocks/bos'
import type { InvoiceLine, InvoiceRead, SupplyPart } from '../base/model.ts'
import { currencyOf, pointOf } from '../base/number.ts'
import { byHeadings, centsOf, countOf, gtin, headingOf, readDay } from './borrowed.ts'
import { cellsOf } from '../sheets-in/bring.ts'
import type { Sheet } from '../sheets-in/study.ts'
import { openSheets, plain, wordsOf } from '../sheets-in/xlsx.ts'
import { readPaper } from './invoice-text.ts'
import { ocrHere, wordsOn, type LocalOcr } from './ocr.ts'

export const MOST_LINES = 500
const ROWS_LOOKED_AT = 40, DEEP = 40, thousandths = (n: number) => Math.round(n * 1000) / 1000
export type NoRead = 'unread' | 'layout'
type Raw = Partial<Omit<InvoiceRead, 'lines'>> & { lines?: (Partial<InvoiceLine> | undefined)[] }

/** What any reader says, looked at before it counts: one line that is none, or a sum that is no sum, and the whole paper is left for a person. */
export function sound(raw: Raw): InvoiceRead | undefined {
  const text = (said: unknown, most: number) => (typeof said === 'string' ? said.replace(/\s+/g, ' ').trim().slice(0, most) : ''), sum = (n: unknown): n is number | undefined => n === undefined || (Number.isSafeInteger(n) && (n as number) >= 0), { lines = [] } = raw
  if (!lines.length || lines.length > MOST_LINES || ![raw.off, raw.extra, raw.vat, raw.all].every(sum) || !/^[A-Z]{3}$/.test(raw.currency ?? '')) return undefined
  const clean = lines.map((one, n): InvoiceLine | undefined => {
    const code = text(one?.code, 100), name = text(one?.name, 300) || code, unit = text(one?.unit, 40), bars = one?.bars && gtin(one.bars) ? one.bars.replace(/[\s-]/g, '') : '', count = thousandths(Number(one?.count))
    return name && count > 0 && count < 1e9 && sum(one?.sum) ? { id: String(n + 1), name, count, ...(code ? { code } : {}), ...(bars ? { bars } : {}), ...(unit ? { unit } : {}), ...(one?.sum === undefined ? {} : { sum: one.sum }) } : undefined
  })
  if (clean.some((one) => !one)) return undefined
  const good = clean as InvoiceLine[], tax = text(raw.tax, 40), priced = good.some((one) => one.sum !== undefined) || raw.all !== undefined
  return { kind: raw.kind === 'list' ? 'list' : 'bill', who: text(raw.who, 200), number: text(raw.number, 100), day: readDay(text(raw.day, 40), 'dmy') ?? '', currency: raw.currency!, lines: good, ...(tax ? { tax } : {}), ...(raw.off ? { off: raw.off } : {}), ...(raw.extra ? { extra: raw.extra } : {}), ...(raw.vat === undefined ? {} : { vat: raw.vat }), ...(raw.all === undefined ? {} : { all: raw.all }), ...(priced ? { priced } : {}) }
}

// ---- the file of an electronic invoice

interface Node { tag: string; kids: Node[]; text: string }
/** The parts of an XML file, by their names without what stands before the colon. One that brings its own words along (a doctype) is not opened. */
export function treeOf(xml: string): Node | undefined {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) return undefined
  const top: Node = { tag: '', kids: [], text: '' }, open = [top]
  for (const [all, words, close, name, own] of xml.matchAll(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<(\/?)([\w:.-]+)(?:\s[^<>]*?)?(\/?)>|[^<]+/g)) {
    const here = open.at(-1)!
    if (words !== undefined) here.text += words
    else if (!name) { if (all[0] !== '<') here.text += plain(all) }
    else if (close) { if (open.length > 1 && open.at(-1)!.tag === name.replace(/^.*:/, '')) open.pop(); else return undefined }
    else { const one: Node = { tag: name.replace(/^.*:/, ''), kids: [], text: '' }; here.kids.push(one); if (!own) open.push(one); if (open.length > DEEP) return undefined }
  }
  return open.length === 1 ? top : undefined
}
/** The first one down this way; a name that starts with `*` is looked for anywhere below. */
function at(node: Node | undefined, path: string): Node | undefined {
  return path.split('/').reduce<Node | undefined>((here, name) => {
    if (!name.startsWith('*')) return here?.kids.find((one) => one.tag === name)
    const queue = here ? [here] : []; for (const one of queue) { if (one.tag === name.slice(1)) return one; queue.push(...one.kids) }
    return undefined
  }, node)
}
const said = (node: Node | undefined, ...paths: string[]) => { for (const path of paths) { const text = at(node, path)?.text.trim(); if (text) return text } return '' }, all = (node: Node | undefined, tag: string) => node?.kids.filter((one) => one.tag === tag) ?? []
/** In these files a figure has a dot before its cents and nothing between the thousands. */
const plainCents = (text: string, currency: string) => (/^-?\d+(\.\d+)?$/.test(text) ? Math.round(Number(text) * 10 ** minorDigits(currency)) : undefined), add = (sums: (number | undefined)[]) => sums.reduce<number>((n, one) => n + (one ?? 0), 0)

function vietnam(top: Node): Raw | undefined {
  const bill = at(top, '*DLHDon'), head = at(bill, 'TTChung'), body = at(bill, 'NDHDon'); if (!head || !body) return undefined
  const currency = said(head, 'DVTTe').toUpperCase() || 'VND', cents = (node: Node | undefined, path: string) => plainCents(said(node, path), currency), ends = at(body, 'TToan'), rows = all(at(body, 'DSHHDVu'), 'HHDVu'), is = (one: Node) => said(one, 'TChat') || '1'
  // 1 goods, 2 a gift, 3 a discount on a line of its own, 4 only words.
  const goods = rows.filter((one) => ['1', '2'].includes(is(one))), lines = goods.map((one) => ({ code: said(one, 'MHHDVu'), name: said(one, 'THHDVu'), unit: said(one, 'DVTinh'), count: Number(said(one, 'SLuong') || 1), sum: cents(one, 'ThTien') ?? (is(one) === '2' ? 0 : undefined) }))
  // What came off stands on lines, or in the sums only. It counts where it makes the sums come out.
  const net = cents(ends, 'TgTCThue'), whole = add(lines.map((one) => one.sum)), offs = [add(rows.filter((one) => is(one) === '3').map((one) => Math.abs(cents(one, 'ThTien') ?? 0))), cents(ends, 'TTCKTMai') ?? 0], off = net === undefined ? offs[0] : offs.find((one) => whole - one === net) ?? 0
  return { kind: 'bill', who: said(body, 'NBan/Ten'), tax: said(body, 'NBan/MST'), number: [said(head, 'KHHDon'), said(head, 'SHDon')].filter(Boolean).join(' '), day: said(head, 'NLap').slice(0, 10), currency, lines, off, extra: add(all(at(ends, 'DSLPhi'), 'LPhi').map((one) => cents(one, 'TPhi'))), vat: cents(ends, 'TgTThue') ?? 0, all: cents(ends, 'TgTTTBSo') }
}
function europe(top: Node, house: string): Raw | undefined {
  const bill = at(top, 'Invoice'), sent = bill ? undefined : at(top, 'DespatchAdvice'), on = bill ?? sent; if (!on) return undefined
  const currency = said(on, 'DocumentCurrencyCode').toUpperCase() || house, cents = (node: Node | undefined, path: string) => plainCents(said(node, path), currency), seller = at(on, bill ? 'AccountingSupplierParty/Party' : 'DespatchSupplierParty/Party'), ends = at(on, 'LegalMonetaryTotal')
  return { kind: bill ? 'bill' : 'list', who: said(seller, 'PartyName/Name', 'PartyLegalEntity/RegistrationName'), tax: said(seller, 'PartyTaxScheme/CompanyID'), number: said(on, 'ID'), day: said(on, 'IssueDate'), currency,
    lines: all(on, bill ? 'InvoiceLine' : 'DespatchLine').map((one) => ({ code: said(one, 'Item/SellersItemIdentification/ID'), bars: said(one, 'Item/StandardItemIdentification/ID'), name: said(one, 'Item/Name', 'Item/Description'), count: Number(said(one, bill ? 'InvoicedQuantity' : 'DeliveredQuantity')), sum: cents(one, 'LineExtensionAmount') })),
    ...(bill ? { off: cents(ends, 'AllowanceTotalAmount'), extra: cents(ends, 'ChargeTotalAmount'), vat: cents(on, 'TaxTotal/TaxAmount') ?? 0, all: cents(ends, 'TaxInclusiveAmount') ?? cents(ends, 'PayableAmount') } : {}) }
}

// ---- a sheet, or words

const set = (said: string) => new Set(said.split('|'))
/** What stands before a value above the lines. */
const LABELS = {
  who: set('nguoi ban|ten nguoi ban|nguoi ban hang|don vi ban|don vi ban hang|ten don vi|nha cung cap|ncc|ben ban|seller|supplier|vendor|from|sold by|shipper|exporter|lieferant|fournisseur|proveedor'),
  number: set('so hoa don|hoa don so|so hd|so phieu|phieu so|so|invoice no|invoice number|invoice nr|invoice|packing list no|delivery note no|no|number|rechnungsnummer|rechnung nr|facture no|factura no'),
  day: set('ngay|ngay lap|ngay hoa don|ngay xuat|ngay giao|date|invoice date|issue date|delivery date|datum|rechnungsdatum|fecha'),
  tax: set('ma so thue|mst|tax code|tax id|tax no|vat no|vat id|vat number|ust idnr'), currency: set('tien te|loai tien|don vi tien|currency|wahrung|devise|moneda'),
}
const SUM = set('thanh tien|tien hang|tong tien|tong|amount|line total|line amount|total|total price|ext price|extended price|net amount|betrag|gesamt|gesamtpreis|montant|importe|金额|金額|금액')
/** What the rows under the lines say, the longer before the shorter that begins alike. */
const ENDS: [keyof Pick<InvoiceRead, 'off' | 'extra' | 'vat' | 'all'> | 'net', RegExp][] = [
  ['net', /^(cong tien hang|tong tien hang|tien hang|tong chua thue|sub ?total|net total|net amount|total excl|total before|zwischensumme|netto)/], ['vat', /^(tien thue|thue|vat|gtgt|tax|sales tax|mwst|ust|tva|iva)( |$)/], ['off', /^(chiet khau|giam gia|discount|rabatt|remise|descuento)( |$)/], ['extra', /^(phi van chuyen|phi giao hang|van chuyen|cuoc van chuyen|shipping|freight|delivery( fee| cost| charge)?|transport|versand)( |$)/],
  ['all', /^(tong|grand total|total|amount due|balance due|gesamt|gesamtbetrag|montant total|importe total)( |$)/],
]
const LIST = /\b(packing list|packing slip|delivery note|phieu giao hang|phieu xuat kho|phieu dong goi|lieferschein|bon de livraison)\b/
type Found = Partial<Record<keyof typeof LABELS, string>>
function above(rows: readonly (readonly string[])[]): Found {
  const out: Found = {}, put = (label: string, value: string) => { const plainly = headingOf(label); for (const part of Object.keys(LABELS) as (keyof Found)[]) if (!out[part] && value.trim() && LABELS[part].has(plainly)) out[part] = value.trim() }
  for (const row of rows) for (const [n, cell] of row.entries()) { const [, label, value] = /^([^::]{1,40})[::]\s*(\S.*)$/.exec(cell) ?? []; if (label && value) put(label, value); else if (cell.trim()) put(cell, row.slice(n + 1).find((one) => one.trim()) ?? '') }
  return out
}
function fromSheet({ cells, exact }: Pick<Sheet, 'cells' | 'exact'>, house: string): Raw | undefined {
  let head = -1, map = {} as ReturnType<typeof byHeadings>, sumAt = -1, most = 0
  for (const [n, row] of cells.slice(0, ROWS_LOOKED_AT).entries()) { const total = row.findIndex((one) => SUM.has(headingOf(one))), found = byHeadings(row.map((one, at) => (at === total ? '' : one))), many = (found.name || found.code || found.bars) && found.left ? Object.keys(found).length + Number(total >= 0) : 0; if (many > most) { head = n; map = found; sumAt = total; most = many } }
  if (head < 0) return undefined
  const top = above(cells.slice(0, head)), where = (part: SupplyPart) => (map[part] ? cells[head]!.indexOf(map[part]!) : -1), get = (row: readonly string[], at: number) => (at < 0 ? '' : (row[at] ?? '').trim()), at = { code: where('code'), bars: where('bars'), name: where('name'), unit: where('unit'), count: where('left'), price: where('price') }
  const body = cells.slice(head + 1), figures = body.flatMap((row) => [get(row, at.price), get(row, sumAt)]).filter(Boolean), JUST = /^-?\d+(\.\d+)?$/, written = figures.filter((one) => !exact || !JUST.test(one)), point = pointOf(written), mark = (text: string) => (exact && JUST.test(text) ? '.' : point)
  const named = [...figures.map(currencyOf), top.currency?.toUpperCase()].find((one) => one && /^[A-Z]{3}$/.test(one)), currency = named ?? house, cents = (text: string) => (text ? centsOf(text, currency, mark(text)) : undefined), lines: Raw['lines'] = [], ends: Partial<Record<(typeof ENDS)[number][0], number>> = {}
  for (const row of body) {
    const name = get(row, at.name), code = get(row, at.code) || get(row, at.bars), count = get(row, at.count), words = row.find((one) => one.trim() && !/^[\d.,\s%-]+$/.test(one)) ?? '', end = ENDS.find(([, says]) => says.test(headingOf(words)))
    // Under the lines a row that says "total" has no count, and its figure is the last one on it.
    if (end && !(count && (get(row, at.price) || code))) { const last = [...row].reverse().map((one) => (one.includes('%') ? undefined : cents(one.trim().replace(/^[-−]/, '')))).find((one) => typeof one === 'number') ?? cents(/:\s*(\S.*)$/.exec(words)?.[1] ?? ''); if (typeof last === 'number') ends[end[0]] = last; continue }
    if (!name && !code) continue
    const price = cents(get(row, at.price)), sum = cents(get(row, sumAt)), many = count ? countOf(count, mark(count))?.left : undefined
    if (price === null || sum === null || (count && many === undefined)) return undefined // a figure nobody can read
    if (many === undefined && price === undefined && sum === undefined) continue // a heading between the lines, or a word under them
    const n = many ?? 1, comes = sum ?? (price === undefined ? undefined : Math.round(price * n)); if (n) lines.push({ code: get(row, at.code), bars: get(row, at.bars), name, unit: get(row, at.unit), count: n, ...(comes === undefined ? {} : { sum: comes }) })
  }
  const priced = lines.some((one) => one?.sum !== undefined), { net: _net, ...rest } = ends, parts = /^\D{0,20}(\d{1,2})[./-](\d{1,2})[./-]/.exec(top.day ?? ''), days = parts && (Number(parts[2]) > 12 || (Number(parts[1]) < 13 && currency === 'USD')) ? 'mdy' : 'dmy', title = headingOf(cells.slice(0, head).flat().join(' '))
  return { kind: LIST.test(title) || !priced ? 'list' : 'bill', who: top.who ?? '', tax: top.tax ?? '', number: top.number ?? '', day: readDay(top.day ?? '', days) ?? '', currency, lines, ...rest }
}

/** What stands between the cells: a title and an address come before the lines, so every line is asked, and a comma last, for words have it too. */
const markOf = (text: string) => { const lines = text.split(/\r?\n/).slice(0, 200).map((one) => one.replace(/"[^"]*"/g, '')); return ['\t', ';', '|', ','].find((mark) => lines.filter((one) => one.split(mark).length > 2).length > 1) }
/** Words somebody copied: an XML file, cells, or a page where the columns stand apart by blanks. */
export function readWords(text: string, house: string): InvoiceRead | NoRead {
  if (/^\s*(\uFEFF)?\s*</.test(text)) { const top = treeOf(text.replace(/^\uFEFF/, '')), raw = top && (vietnam(top) ?? europe(top, house)); return (raw && sound(raw)) || 'layout' }
  const apart = text.includes('\t') || !/\S {2,}\S/.test(text) ? text : text.replace(/ {2,}/g, '\t'), raw = fromSheet({ cells: cellsOf(apart, markOf(apart)) }, house); return (raw && sound(raw)) || 'layout'
}
export function readSheets(sheets: readonly Sheet[], house: string): InvoiceRead | NoRead { for (const one of sheets) { const raw = fromSheet(one, house), good = raw && sound(raw); if (good) return good } return 'layout' }
/** The words a reader found on a picture. Its lines have to come out; a list of how many and no price has nothing to come out and is read as a sheet is. */
export function readSeen(text: string, house: string): InvoiceRead | NoRead {
  const paper = readPaper(text, house), read = paper && sound(paper.raw); if (read) return read
  const list = paper ? 'layout' : readWords(text, house); return typeof list === 'object' && list.kind === 'list' ? list : 'layout'
}
/** A file somebody put in. A picture and a PDF go to the reader on this machine; without one they wait for somebody who can read them. */
export async function readFile(file: Blob, house: string, ocr: LocalOcr | undefined = ocrHere()): Promise<InvoiceRead | NoRead> {
  const bytes = new Uint8Array(await file.arrayBuffer()), starts = String.fromCharCode(...bytes.slice(0, 5)); if (!bytes.length) return 'layout'
  if (/^(audio|video)\//.test(file.type)) return 'unread'
  if (starts === '%PDF-' || file.type.startsWith('image/')) { const seen = await wordsOn(bytes, starts === '%PDF-' ? 'application/pdf' : file.type, ocr); return seen === undefined ? 'unread' : readSeen(seen, house) }
  if (starts.startsWith('PK')) { try { return readSheets(await openSheets(new File([file], 'sheet.xlsx'), cellsOf), house) } catch { return 'layout' } }
  const wide = (bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff); return !wide && bytes.slice(0, 2000).includes(0) ? 'layout' : readWords(wordsOf(bytes), house)
}
