// origin: siso build. The words read off a printed invoice, Vietnamese or English, into lines and sums. A reader of pictures takes an 8 for a 3 and says nothing
// of it, so no figure counts by itself: how many times the price has to be the sum of the line, the lines have to come to what stands under them, and with the
// tax to the total. All of it is reckoned in whole cents, never in fractions. A line that does not come out keeps its words and loses its sum, a total that is
// contradicted is left out, and either stops the paper before it is a purchase.
import { minorDigits } from '@siso-blocks/bos'
import { fold } from '../base/fold.ts'
import { currencyOf, pointOf } from '../base/number.ts'
import type { InvoiceLine, InvoiceRead } from '../base/model.ts'
import { gtin, headingOf, readDay } from './borrowed.ts'

/** What did not come out: a line, the sum of the lines, the total; or there is no total to hold it against. */
export type Doubt = 'line' | 'net' | 'all' | 'none'
export interface PaperText {
  raw: Partial<Omit<InvoiceRead, 'lines'>> & { lines: Partial<InvoiceLine>[] }
  /** In whole cents. `whole` is what the lines, what came off and on, and the tax come to; `all` is what the paper says. */
  cents: { net: bigint; off: bigint; extra: bigint; vat: bigint; whole: bigint; all?: bigint }; doubts: Doubt[]
}

// ---- figures

/** `n` over ten to the `deep`: "2,5" is 25 and 1. */
interface Figure { n: bigint; deep: number }
const ten = (deep: number) => 10n ** BigInt(deep), MIXED: Record<string, string> = { O: '0', o: '0', Q: '0', D: '0', l: '1', I: '1', '|': '1', S: '5', B: '8' }
const SIGN = /^(?:[$€£¥₫]|đ|vnđ|vnd|usd|eur|gbp|sgd|aud|đồng)$/i
/** A figure without its money. Letters a reader takes for figures are read as figures: the sums say whether that was right. */
function bodyOf(token: string): string | undefined {
  const text = token.replace(/^(?:US\$|[$€£¥₫]|VND|USD|EUR|GBP)/i, '').replace(/(?:[₫đ€£$]|VNĐ|VND|USD|EUR|GBP)$/i, ''), figures = text.replace(/[^\d]/g, '').length
  if (!figures || !/^[\dOoQDlI|SB.,'’]+$/.test(text) || figures * 2 < text.replace(/[.,'’]/g, '').length) return undefined
  const plain = text.replace(/[OoQDlI|SB]/g, (one) => MIXED[one]!); return /^\d+(?:[.,'’]\d+)*$/.test(plain) ? plain : undefined
}
/** Every way it can be meant, the likelier first: "1.500" is fifteen hundred, or one and a half. */
function figuresOf(body: string, point?: '.' | ','): Figure[] {
  const marks = body.match(/[.,]/g) ?? [], last = Math.max(body.lastIndexOf('.'), body.lastIndexOf(',')), digits = body.replace(/\D/g, ''), whole: Figure = { n: BigInt(digits), deep: 0 }, parts: Figure = { n: BigInt(digits), deep: body.length - last - 1 }
  if (!marks.length) return [whole]
  const groups = (text: string) => /^\d{1,3}(?:[.,'’]\d{3})*$/.test(text) || /^\d+$/.test(text)
  if (new Set(marks).size > 1) return groups(body.slice(0, last)) ? [parts] : []
  if (marks.length > 1) return groups(body) ? [whole] : []
  if (!/^[1-9]\d{0,2}[.,]\d{3}$/.test(body)) return [parts]
  return point === body[last] ? [parts, whole] : point ? [whole] : [whole, parts]
}
/** In whole cents, or nothing when there is a part of one. */
const centsIn = ({ n, deep }: Figure, digits: number): bigint | undefined => { const all = n * ten(digits); return all % ten(deep) ? undefined : all / ten(deep) }
/** How many times the price is the sum. Half a cent is rounding; a price written finer than a cent was rounded itself, once for each of them. */
function comesOut(count: Figure, price: Figure, sum: bigint, digits: number, off?: Figure): boolean {
  const less = off ? { n: 100n * ten(off.deep) - off.n, deep: off.deep + 2 } : { n: 1n, deep: 0 }; if (less.n < 0n) return false
  const deep = count.deep + price.deep + less.deep, apart = count.n * price.n * less.n * ten(digits) - sum * ten(deep), fine = price.deep > digits ? count.n * ten(digits + less.deep) : 0n
  return (apart < 0n ? -apart : apart) * 2n <= ten(deep) + fine
}

// ---- what its words say

const COLUMNS = { name: /\b(?:ten hang(?: hoa)?|hang hoa|mat hang|ten san pham|san pham|dien giai|noi dung|item|items|description|product|goods|article)\b/, count: /\b(?:so luong|sl|s luong|qty|quantity|count|units)\b/, price: /\b(?:don gia|gia|unit price|price|rate|unit cost)\b/, sum: /\b(?:thanh tien|so tien|amount|line total|total)\b/, code: /\b(?:ma hang|ma sp|ma so|ma|code|sku|item no|part no|ref)\b/ }
const UNITS = new Set('cai|chiec|hop|thung|kg|g|gram|goi|chai|bo|doi|m|m2|met|lit|l|ml|tui|bao|cay|quyen|cuon|tam|lon|vi|tuyp|hu|ly|kien|loc|pcs|pc|piece|pieces|box|boxes|ea|each|carton|ctn|case|set|sets|bag|bags|bottle|bottles|pack|packs|roll|rolls|pair|pairs|sheet|sheets|unit|units|hour|hours|lb|lbs|oz|dozen'.split('|'))
/** The rows under the lines, the longer before the shorter that begins alike. */
const ENDS: ['skip' | 'net' | 'vats' | 'vat' | 'off' | 'extra' | 'all', RegExp][] = [
  ['skip', /^(?:ma so thue|mst|(?:tax|vat) (?:code|id|no|number|reg)|so tien (?:viet )?bang chu|bang chu|in words|amount in words|da thanh toan|paid|deposit|dat coc|con lai|trang|page)\b/],
  ['net', /^(?:cong tien hang|tong tien hang|tien hang|tong (?:cong )?(?:tien )?(?:chua|truoc) (?:co )?(?:thue|vat)|thanh tien (?:chua|truoc) thue|sub ?total|net (?:total|amount)|total (?:excl|before|net)|cong)\b(?! tien thanh toan)/], ['vats', /^(?:tong (?:cong )?(?:tien )?thue|total (?:vat|tax))\b/], ['vat', /^(?:tien thue|thue|vat|gtgt|tax|sales tax|gst)\b/],
  ['off', /^(?:chiet khau|giam gia|discount|less)\b/], ['extra', /^(?:phi van chuyen|phi giao hang|van chuyen|cuoc van chuyen|shipping|freight|delivery|transport)\b/], ['all', /^(?:tong|grand total|total|amount due|balance due|amount payable|so tien thanh toan)\b/],
]
const BUYER = /^(?:ho (?:va )?ten nguoi mua|ten nguoi mua|nguoi mua|don vi mua|ben mua|khach hang|ten don vi|buyer|bill(?:ed)? to|customer|ship(?:ped)? to|sold to|invoice to)\b/, SELLER = /^(?:ten )?(?:don vi ban(?: hang)?|nguoi ban(?: hang)?|nha cung cap|ncc|ben ban|seller|supplier|vendor|from|sold by|bill from)\s*[::]\s*(?=\S)/
const COMPANY = /^(?:cong ty|xuong|cua hang|doanh nghiep|hop tac xa|ho kinh doanh)\b|\b(?:ltd|llc|inc|gmbh|limited|co)\.?$/
const TAX = /(?:^|\s)(?:ma so thue|mst|tax code|tax id|tax no|vat reg(?:istration)?(?: no)?|vat no|vat id|vat number)\.?\s*[::#]?\s*([a-z]{0,3}\d(?:[ .-]?\d)*)/, NUMBER = /(?:^|\s)(?:so hoa don|hoa don so|so hd|invoice (?:no|number|nr)|invoice(?= ?#)|so|no)\.?\s*[::#]\s*#?([a-z\d][a-z\d/.-]*)/, SERIAL = /(?:^|\s)(?:ky hieu(?: hoa don)?|serial(?: no)?)\.?\s*[::]\s*([a-z\d][a-z\d/-]*)/
const LONG_DAY = /(?:^|\s)ngay\s*(\d{1,2})\s*thang\s*(\d{1,2})\s*nam\s*(\d{4})/, DAY = /(?:^|\s)(?:ngay(?: lap| hoa don| xuat)?|(?:invoice |issue )?date)\s*[::]\s*(?=\S)/

/** The last figure of a Vietnamese tax number is reckoned from the nine before it, so one that was misread is known. */
export function isTaxNumber(said: string): boolean {
  const digits = said.replace(/\D/g, ''); if (digits.length === 12) return true // a person's own number, which has no such figure
  if (digits.length !== 10 && digits.length !== 13) return false
  const sum = [31, 29, 23, 19, 17, 13, 7, 5, 3].reduce((all, by, n) => all + by * Number(digits[n]), 0); return (10 - sum % 11) === Number(digits[9])
}
/** `fold` keeps every letter in its place, so what is found in the plain words is cut out of the written ones. */
const cut = (line: string, found: RegExpExecArray, part = 1) => { const from = found.index + found[0].lastIndexOf(found[part]!); return line.slice(from, from + found[part]!.length).trim() }
function headOf(lines: readonly string[], currency: string) {
  const out = { who: '', tax: '', number: '', day: '' }; let serial = '', first = '', theirs = true
  for (const line of lines) {
    const plain = fold(line); if (plain.length !== line.length) continue
    const seller = SELLER.exec(plain); if (seller) theirs = true; else if (BUYER.test(headingOf(line))) theirs = false
    if (seller) out.who ||= line.slice(seller[0].length).split(/\s{2,}|\t/)[0]!.trim()
    if (theirs && !first && COMPANY.test(plain.trim())) first = line.trim()
    const tax = theirs && !out.tax ? TAX.exec(plain) : null; if (tax) { const said = cut(line, tax).replace(/[\s.]/g, ''); if (/^[a-z]/i.test(said) || (currency !== 'VND' && !/ma so|mst/.test(tax[0])) || isTaxNumber(said)) out.tax = said }
    const number = out.number ? null : NUMBER.exec(plain); if (number && /\d/.test(number[1]!)) out.number = cut(line, number).replace(/[.-]+$/, '')
    const mark = serial ? null : SERIAL.exec(plain); if (mark) serial = cut(line, mark)
    if (out.day) continue
    const long = LONG_DAY.exec(plain), short = long ? null : DAY.exec(plain); if (long) out.day = readDay(`${long[1]}/${long[2]}/${long[3]}`, 'dmy') ?? ''
    else if (short && !/\b(?:due|han)\s*$/.test(plain.slice(0, short.index))) { const said = line.slice(short.index + short[0].length).trim(), parts = /^(\d{1,2})[./-](\d{1,2})[./-]/.exec(said); out.day = readDay(said, parts && (Number(parts[2]) > 12 || (Number(parts[1]) < 13 && currency === 'USD')) ? 'mdy' : 'dmy') ?? '' }
  }
  return { ...out, who: out.who || first, number: [serial, out.number].filter(Boolean).join(' ') }
}

// ---- a line

interface Row { words: string[]; unit: string; figures: { body: string; rate: boolean; /** Below nothing: a discount, or a paper that gives money back. */ less: boolean }[] }
/** The words, and the figures that end the line. A unit may stand before how many, or right behind it. */
function rowOf(line: string): Row {
  const tokens = line.split(/\s+/).filter((one) => one && !SIGN.test(one)), figures: Row['figures'] = []; let unit = '', at = tokens.length
  while (at > 0) {
    const token = tokens[at - 1]!, rate = /^\d{1,3}(?:[.,]\d+)?%$/.test(token), less = /^[-−(].*\d/.test(token), body = rate ? token.slice(0, -1) : bodyOf(less ? token.replace(/^[-−(]+|\)$/g, '') : token)
    if (body) figures.unshift({ body, rate, less })
    else if (!unit && figures.length && UNITS.has(headingOf(token)) && at > 1 && bodyOf(tokens[at - 2]!)) unit = token
    else break
    at--
  }
  const words = tokens.slice(0, at); if (!unit && words.length > 1 && UNITS.has(headingOf(words.at(-1)!))) unit = words.pop()!
  if (words.length > 1 && /^\d{1,3}[.)]?$/.test(words[0]!)) words.shift()
  return { words, unit, figures }
}
/** The one reading of a line in which it comes out. None, or two that differ, is no reading. */
function comes({ figures }: Row, digits: number, point?: '.' | ','): { count: Figure; sum: bigint } | undefined {
  const found = new Map<string, { count: Figure; sum: bigint }>()
  for (let n = 0; n + 2 < figures.length; n++) {
    const [one, two, three, four] = figures.slice(n, n + 4), off = three!.rate ? three! : undefined, last = off ? four : three; if (!last || one!.rate || two!.rate || last.rate || [one, two, last].some((each) => each!.less)) continue
    for (const count of figuresOf(one!.body)) for (const price of figuresOf(two!.body, point).slice(0, 1)) for (const said of figuresOf(last.body, point).slice(0, 1)) {
      const sum = centsIn(said, digits), less = off && figuresOf(off.body)[0]
      if (count.n > 0n && sum !== undefined && comesOut(count, price, sum, digits, less)) found.set(`${count.n * ten(6 - Math.min(6, count.deep))} ${sum}`, { count, sum })
    }
  }
  return found.size === 1 ? [...found.values()][0] : undefined
}
const plainNumber = ({ n, deep }: Figure) => Number(n) / 10 ** deep, safe = (n: bigint) => (n <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(n) : undefined)

/** The words of one paper. `undefined`: there is no heading with a name, how many and a price or a sum under which anything stands. */
export function readPaper(text: string, house: string): PaperText | undefined {
  const lines = text.normalize('NFC').split(/\r?\n|\f/).map((one) => one.replace(/\s*\((?=[^()]*[\p{L}%])[^()]{1,40}\)/gu, '').replace(/\u00a0/g, ' ').trim()).filter(Boolean)
  const heads = (said: string) => { const plain = headingOf(said); return COLUMNS.name.test(plain) && COLUMNS.count.test(plain) && (COLUMNS.price.test(plain) || COLUMNS.sum.test(plain)) }
  let head = lines.findIndex(heads), broad = 1; if (head < 0) { head = lines.findIndex((one, n) => n + 1 < lines.length && heads(`${one} ${lines[n + 1]}`)); broad = 2 }
  if (head < 0) return undefined
  const titles = headingOf(lines.slice(head, head + broad).join(' ')), body = lines.slice(head + broad).map((one) => one.replace(/[::](?=\S)/g, ': ')), rows = body.map(rowOf), priced = COLUMNS.price.test(titles), coded = COLUMNS.code.test(titles)
  const told = /(?:tien te|don vi tien|currency)\s*[::]\s*([a-z]{3})\b/.exec(fold(lines.join('\n')))?.[1]?.toUpperCase(), signed = body.flatMap((one) => one.split(/\s+/)).map(currencyOf).find(Boolean), currency = told ?? signed ?? house, digits = minorDigits(currency), point = pointOf(rows.flatMap((one) => one.figures.filter((each) => !each.rate).map((each) => each.body)))
  const goods: Partial<InvoiceLine>[] = [], doubts = new Set<Doubt>(), ends: Partial<Record<(typeof ENDS)[number][0], bigint[]>> = {}; let net = 0n, under = false
  for (const [n, row] of rows.entries()) {
    const words = row.words.join(' '), says = headingOf(words), end = ENDS.find(([, is]) => is.test(says))?.[0], figures = row.figures.filter((one) => !one.rate)
    if (end && (under || !comes(row, digits, point))) { under = true; const last = figures.at(-1), sum = last && (!last.less || end === 'off') && centsIn(figuresOf(last.body, point)[0] ?? { n: 1n, deep: 99 }, digits); if (typeof sum === 'bigint' && end !== 'skip') (ends[end] ??= []).push(sum); continue }
    if (under || !words) continue
    // Words alone are the rest of a long name.
    if (!figures.length) { const last = goods.at(-1); if (last && words.length < 60) last.name = `${last.name} ${words}`; continue }
    const good = comes(row, digits, point), only = !good && !priced && figures.length === 2 && !figures.some((one) => one.less) ? { count: figuresOf(figures[0]!.body)[0], sum: figuresOf(figures[1]!.body, point)[0] } : undefined, sum = good?.sum ?? (only?.sum && centsIn(only.sum, digits)), many = good?.count ?? only?.count ?? figuresOf(figures[0]!.body)[0]
    if (figures.length < 2 && !good) { doubts.add('line'); continue }
    const names = [...row.words], bars = names.length > 1 && gtin(names[0]!) ? names.shift()! : '', code = coded && names.length > 1 && /^(?=.*\d)[A-Z\d][A-Z\d._/-]+$/.test(names[0]!) ? names.shift()! : '', whole = sum === undefined ? undefined : safe(sum)
    if (whole === undefined) doubts.add('line')
    net += sum ?? 0n
    goods.push({ name: names.join(' '), count: many && many.n > 0n ? plainNumber(many) : 1, ...(code ? { code } : {}), ...(bars ? { bars } : {}), ...(row.unit ? { unit: row.unit } : {}), ...(whole === undefined ? {} : { sum: whole }) })
  }
  if (!goods.length) return undefined
  const add = (all: bigint[] = []) => all.reduce((sum, one) => sum + one, 0n), off = add(ends.off), extra = add(ends.extra), vat = ends.vats?.at(-1) ?? add(ends.vat), whole = net - off + extra + vat
  // "Total" may stand there twice, before the tax and after. One of them has to be what it comes to.
  const all = ends.all?.find((one) => one === whole) ?? ends.all?.at(-1), saysNet = ends.net?.at(-1)
  if (all === undefined) doubts.add('none'); else if (all !== whole) doubts.add('all')
  if (saysNet !== undefined && saysNet !== net && saysNet !== net - off) doubts.add('net')
  // The total comes out and the sum above it does not: one of the two was misread, so the total is asked of a person.
  const top = headOf(lines.slice(0, head), currency), kept = doubts.has('net') && !doubts.has('all') ? undefined : all, sums = { off: safe(off < 0n ? 0n : off), extra: safe(extra), vat: safe(vat), all: kept === undefined ? undefined : safe(kept) }
  return { raw: { kind: 'bill', ...top, currency, lines: goods, ...(sums.off ? { off: sums.off } : {}), ...(sums.extra ? { extra: sums.extra } : {}), ...(ends.vat || ends.vats ? { vat: sums.vat } : {}), ...(sums.all === undefined ? {} : { all: sums.all }) }, cents: { net, off, extra, vat, whole, ...(all === undefined ? {} : { all }) }, doubts: [...doubts] }
}
