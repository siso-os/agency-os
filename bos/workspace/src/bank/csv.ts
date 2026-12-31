// origin: siso build. A statement as rows and columns. What each column is, is found by the word above it and by what stands in it, in the
// languages banks write in; once somebody has looked at it, it is kept (`Columns`) and the next file of that bank asks nothing.
import { minorDigits } from '@siso-blocks/bos'
import { fold, foldVi, stripDiacritics } from '../base/fold.ts'
import { daysOf, figure, pointOf, usualOrder, written, type DayOrder, type Point } from './figures.ts'
import { inOrder, whole, type Left, type Line, type Sheet, type Stand } from './sheet.ts'

export type Is = '' | 'day' | 'words' | 'who' | 'amount' | 'in' | 'out' | 'side' | 'after' | 'mark' | 'iban' | 'own' | 'state' | 'money' | 'fee' | 'gross'
/** How the files of one bank are written. */
export interface Columns { /** The words above its columns: by these it is known again. */ look: string; split: string; is: Is[]; order: DayOrder; point: Point; /** What was spent stands without a minus. */ turned?: boolean; /** The fee comes off on top of the amount. */ fee?: boolean }
/** What is not sure, and wants a look. */
export type Doubt = 'days' | 'columns'
export interface Table { split: string; rows: string[][]; /** Which row has the words above the columns; -1 when none has. */ head: number }
export interface CsvRead { sheets: Sheet[]; columns: Columns; table: Table; asks: Doubt[] }

const SPLITS = [';', '\t', '|', ',']
export function cellsOf(text: string, split: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [], cell = '', quoted = false
  for (let at = 0; at < text.length; at += 1) {
    const one = text[at]!
    if (quoted) { if (one !== '"') cell += one; else if (text[at + 1] === '"') { cell += '"'; at += 1 } else quoted = false }
    else if (one === '"' && !cell.trim()) { cell = ''; quoted = true }
    else if (one === split) { row.push(cell); cell = '' }
    else if (one === '\n' || one === '\r') { if (one === '\r' && text[at + 1] === '\n') at += 1; rows.push([...row, cell]); row = []; cell = '' }
    else cell += one
  }
  if (cell || row.length) rows.push([...row, cell])
  return rows.map((each) => each.map((one) => one.replace(/\s+/g, ' ').trim())).filter((each) => each.some(Boolean))
}
/** The mark between the cells: the one that gives most rows the same number of them. */
export function splitOf(text: string): string {
  const some = text.slice(0, 20_000), worth = (split: string) => { const sizes = new Map<number, number>(), rows = cellsOf(some, split); for (const { length } of rows) if (length > 1) sizes.set(length, (sizes.get(length) ?? 0) + 1); const [size = 0, many = 0] = [...sizes].sort((a, z) => z[1] - a[1] || z[0] - a[0])[0] ?? []; return size > 1 ? many / rows.length + Math.min(size, 12) / 100 : 0 }
  return SPLITS.map((split) => ({ split, worth: worth(split) })).sort((a, z) => z.worth - a.worth)[0]!.split
}

/** Words above a column, folded: English, Vietnamese, German, Dutch, French, Spanish, Italian, Portuguese, the Nordic languages, Polish. The first that fits is it. */
const HEADS: [Is, RegExp][] = [
  ['', /\b(local|original|foreign|instructed|exchange|kurs|time|timezone|uhrzeit|from email|to email|gio)\b/],
  ['own', /^(auftragskonto|rekening|account|account no|account number|so tai khoan|konto|iban)$/],
  ['money', /^(currency|ccy|waehrung|wahrung|munt|devise|moneda|divisa|loai tien|valuuttakoodi|waluta)$/],
  ['state', /^(state|status|info|trang thai|tinh trang|statut|estado|stato)$/],
  ['mark', /(transaction id|unique id|fitid|^id$|reference number|ref no|so tham chieu|so but toan|ma giao dich|ma gd|transaction number|transaction reference)/],
  ['side', /^(af bij|dr cr|cr dr|credit debit( indicator)?|debit credit|soll haben|s h|d c|c d)$/],
  ['after', /(balance|saldo|solde|so du|running bal|kontostand|saldo)/],
  ['fee', /^(fee|fees|gebuhr|gebuehr|phi|commission|frais|total fees amount)$/],
  ['gross', /^(gross|brutto|brut|gross amount)$/],
  ['in', /^(paid in|money in|credit( amount| euros| eur)?|credits?|deposits?|einnahmen|haben|gutschrift|abonos?|haber|entrate|avere|accrediti|(so tien )?(ghi|phat sinh) co|(so )?tien vao|wplywy|uznania|received|in|insattning|entradas?|recettes?)( vnd)?$/],
  ['out', /^(paid out|money out|debit( amount| euros| eur)?|debits?|withdrawals?|ausgaben|soll|belastung|cargos?|debe|uscite|dare|addebiti|(so tien )?(ghi|phat sinh) no|(so )?tien ra|wydatki|obciazenia|out|spent|uttag|saidas?|depenses?)( vnd)?$/],
  ['amount', /^(net|amount|value|betrag|umsatz|bedrag|belopp?|beloeb|montant|importe|importo|valor|kwota|so tien|summe|sum|transaction amount|netto)\b/],
  ['iban', /(iban|tegenrekening|kontonummer|counterparty account|tai khoan doi ung|gegenkonto)/],
  ['day', /(date|datum|\bdag\b|dag$|dato|fecha|^data|ngay|valuta|buchungstag|bokforingsdag|posted)/],
  ['who', /^(name|payee|payer|merchant( name)?|counterparty( name)?|beguenstigter.*|auftraggeber.*|.*zahlungsempfanger|.*zahlungspflichtiger|naam.*|beneficiaire|beneficiario|nguoi (gui|nhan|thu huong|chuyen).*|(ten )?doi tac|namn|sender|recipient|other party|tegenpartij|ordenante|contrepartie)$/],
  ['words', /(description|memo|narrative|particulars|verwendungszweck|vorgang|buchungstext|omschrijving|mededelingen|libelle|concepto|descripcion|descrizione|causale|mo ta|dien giai|noi dung|remarks?|rubrik|^text|tekst|notes|reference|message|opis|tytul|title|subject|details|communication|motif|historico|tekst)/],
]
const headOf = (cell: string): Is | undefined => { const text = fold(cell).replace(/[^a-z0-9]+/g, ' ').trim(); return text ? HEADS.find(([, by]) => by.test(text))?.[0] : undefined }
/** Which day of several: when it was on the books, before when it was done, before what it counts from. */
const dayWorth = (cell: string) => { const text = fold(cell); return /valuta|value|wertstell|started|hieu luc/.test(text) ? 0 : /complet|book|buch|post|hach toan|bokfor|comptab|contab/.test(text) ? 2 : 1 }
const SIDE_IN = /^(c|cr|credit|h|haben|bij|\+|ghi co|co|crdt|in)$/, SIDE_OUT = /^(d|dr|db|debit|s|soll|af|-|ghi no|no|dbit|out)$/
const sideOf = (cell: string) => { const text = fold(cell).trim(); return SIDE_IN.test(text) ? 'in' : SIDE_OUT.test(text) ? 'out' : undefined }
const NOT_THROUGH = /(revert|pending|declin|fail|cancel|vorgemerkt|storniert|attente|voided|cho xu ly|that bai|denied|expired|refused|placed)/
const BALANCE = /(opening|beginning|closing|ending|starting) bal|balance (brought|carried)|anfangssaldo|endsaldo|saldo (inicial|final|iniziale|finale)|so du (dau|cuoi)|^(sub)?total|^tong( cong)?\b|^summe|^totaal|^totaux?\b/

const share = (cells: string[], is: (cell: string) => boolean) => { const full = cells.filter(Boolean); return full.length ? full.filter(is).length / full.length : 0 }
/** The row with the words above the columns: the first in which at least two are known, one of them a day or an amount. */
function headRow(rows: string[][]): number {
  return rows.slice(0, 60).findIndex((row) => { const known = row.map(headOf).filter(Boolean) as Is[]; return known.length > 1 && known.includes('day') && !row.some((cell) => /\d{4}/.test(cell)) })
}
const bestDay = (is: Is[], names: string[], body: string[][], today: string) => {
  const days = is.flatMap((one, at) => (one === 'day' ? [{ at, worth: dayWorth(names[at] ?? '') + 4 * Math.round(share(body.map((row) => row[at] ?? ''), (cell) => !!written(cell, today)) * 10) + 0.5 * share(body.map((row) => row[at] ?? 'x'), Boolean) }] : [])).sort((a, z) => z.worth - a.worth || a.at - z.at)
  return days[0]?.at
}
/** What each column is, from the words above it and then from what stands in it. */
function columnsOf(rows: string[][], head: number, currency: string, today: string): Is[] {
  const names = head >= 0 ? rows[head]! : [], body = rows.slice(head + 1), wide = Math.max(names.length, ...body.slice(0, 40).map((row) => row.length)), digits = minorDigits(currency), column = (at: number) => body.slice(0, 200).map((row) => row[at] ?? '')
  const isMoney = (cell: string) => figure(cell, '.', digits) !== undefined || figure(cell, ',', digits) !== undefined, isDay = (cell: string) => !!written(cell, today)
  const is: Is[] = Array.from({ length: wide }, (_, at) => (head >= 0 ? headOf(names[at] ?? '') ?? '' : ''))
  if (head >= 0) {
    // The same word means the money in one country and the day it counts from in another.
    is.forEach((one, at) => { if ((one === 'day' || one === 'words') && share(column(at), (cell) => /^[A-Z]{3}$/.test(cell)) === 1) is[at] = 'money' })
    is.forEach((one, at) => { if (!one && !(names[at] ?? '').trim() && share(column(at), (cell) => !!sideOf(cell)) === 1) is[at] = 'side' })
    if (!is.includes('side')) is.forEach((one, at) => { if ((!one || one === 'words') && share(column(at), (cell) => /^(debit|credit|dr|cr|s|h)$/.test(fold(cell))) === 1) is[at] = 'side' })
    is.forEach((one, at) => { if (one === 'own' && share(column(at), (cell) => /[\d*]{4}/.test(cell)) < 1) is[at] = '' })
    is.forEach((one, at) => { if (['in', 'out', 'amount', 'after', 'fee', 'gross'].includes(one) && share(column(at), isMoney) < 0.5 && column(at).some(Boolean)) is[at] = one === 'amount' ? 'words' : '' })
  }
  if (!is.some((one) => one === 'amount' || one === 'in' || one === 'out')) {
    const money = is.map((_, at) => at).filter((at) => !['day', 'after', 'fee', 'gross'].includes(is[at]!) && share(column(at), isDay) < 0.8 && share(column(at), isMoney) > 0.8 && column(at).every(Boolean) && column(at).some((cell) => /[.,]\d{1,2}\b|^\s*[-−+]/.test(cell)))
    if (money[0] !== undefined) is[money[0]] = 'amount'
    if (money[1] !== undefined && !is.includes('after')) is[money.at(-1)!] = 'after'
  }
  if (head < 0) {
    const days = is.map((_, at) => at).filter((at) => share(column(at), isDay) > 0.8)
    if (days[0] !== undefined) is[days[0]] = 'day'
    const long = is.map((one, at) => ({ at, n: one || days.includes(at) ? 0 : column(at).reduce((n, cell) => n + (/\p{L}{2}/u.test(cell) ? cell.length : 0), 0) })).sort((a, z) => z.n - a.n)
    for (const one of long.slice(0, 2)) if (one.n > (long[0]!.n || 1) / 3) is[one.at] = 'words'
  }
  const day = bestDay(is, names, body, today); is.forEach((one, at) => { if (one === 'day' && at !== day) is[at] = '' })
  for (const one of ['amount', 'after', 'in', 'out', 'side', 'mark', 'iban', 'own', 'money', 'state', 'fee', 'gross', 'who'] as const) { const first = is.indexOf(one); is.forEach((other, at) => { if (other === one && at !== first) is[at] = one === 'who' ? 'words' : '' }) }
  // Two columns, in and out, say it already.
  if (is.includes('in') && is.includes('out')) is.forEach((one, at) => { if (one === 'amount' || one === 'side') is[at] = '' })
  if (!is.includes('words')) { const kind = names.findIndex((name) => /^(type|transaction type|kind|art)$/.test(fold(name).trim())); if (kind >= 0) is[kind] = 'words' }
  return is
}
const lookOf = (rows: string[][], head: number) => (head >= 0 ? rows[head]!.map((one) => fold(one).replace(/[^a-z0-9]+/g, ' ').trim()).join('|') : `#${Math.max(0, ...rows.slice(0, 20).map((row) => row.length))}`)

export interface CsvHow { currency: string; today: string; /** As it was the last time. */ known?: Columns[]; /** As somebody says it is. */ said?: Partial<Pick<Columns, 'is' | 'order' | 'turned'>> }
export function readCsv(text: string, { currency, today, known = [], said = {} }: CsvHow): CsvRead | undefined {
  const own = /^sep=(.)\r?\n/i.exec(text), body = own ? text.slice(own[0].length) : text, split = own?.[1] ?? splitOf(body), rows = cellsOf(body, split)
  if (rows.length < 1 || rows.every((row) => row.length < 2)) return undefined
  const head = headRow(rows), look = lookOf(rows, head), had = known.find((one) => one.look === look), is = said.is ?? had?.is ?? columnsOf(rows, head, currency, today), at = (one: Is) => is.indexOf(one), day = at('day')
  if (day < 0 || (at('amount') < 0 && at('in') < 0 && at('out') < 0)) return undefined
  const lines = rows.slice(head + 1).map((row, n) => ({ row, n: head + 1 + n })), cell = (row: string[], one: Is) => { const n = at(one); return n < 0 ? '' : row[n] ?? '' }
  const code = lines.map(({ row }) => cell(row, 'money').toUpperCase()).find((one) => /^[A-Z]{3}$/.test(one)) ?? currency, digits = minorDigits(code), money = lines.flatMap(({ row }) => (['amount', 'in', 'out', 'after', 'gross'] as const).map((one) => cell(row, one)).filter(Boolean)), point = pointOf(money, digits) ?? had?.point ?? (digits ? '.' : ',')
  // A period above the lines ("01/12/2026 to 24/12/2026") says which figure is the month, too.
  const above = rows.slice(0, Math.max(head, 0)).map((row) => row.join(' ')).join('\n'), period = above.match(/(?<!\d)\d{1,2}[-/]\d{1,2}[-/]\d{4}(?!\d)/g) ?? [], days = daysOf([...lines.map(({ row }) => cell(row, 'day')), ...period], usualOrder(code), today, said.order ?? had?.order ?? (code === 'VND' ? 'dmy' : undefined)), read = (text_: string) => figure(text_, point, digits)
  const saysMinus = lines.some(({ row }) => (read(cell(row, 'amount'))?.cents ?? 0) < 0), bySide = at('side') >= 0 && !saysMinus && at('amount') >= 0
  // In a column of its own what went out stands with a minus or without: it went out all the same. Only where most have none, one with a minus is money that came back.
  const went_ = lines.map(({ row }) => read(cell(row, 'out'))?.cents ?? 0), turnsBack = went_.filter((one) => one > 0).length > went_.filter((one) => one < 0).length
  const left: Left[] = [], got: { line: Line; fee: number; currency: string }[] = []
  let opens: Stand | undefined, closes: Stand | undefined, own_ = ''
  lines.forEach(({ row, n }, i) => {
    const text_ = row.filter(Boolean).join(' · '), on = days.days[i], amount = read(cell(row, 'amount')), came = read(cell(row, 'in')), went = read(cell(row, 'out')), stand = read(cell(row, 'after')), after = stand && (stand.side === 'out' ? -Math.abs(stand.cents) : stand.cents)
    const name = cell(row, 'who'), words = is.flatMap((one, k) => (one === 'words' && row[k] ? [row[k]!] : [])).filter((one, k, all) => all.findIndex((each) => fold(each) === fold(one)) === k).join(' '), side = bySide ? sideOf(cell(row, 'side')) : amount?.side
    const none = !amount?.cents && !came?.cents && !went?.cents
    if (none && (BALANCE.test(fold(words || text_)) || (!on && BALANCE.test(fold(text_))))) { if (after !== undefined && on) { if (/clos|end|cuoi|final/.test(fold(words))) closes = { on, cents: after }; else opens ??= { on, cents: after } } return }
    if (NOT_THROUGH.test(fold(cell(row, 'state')))) { left.push({ row: n, text: text_, why: 'state' }); return }
    if (!on) { if (BALANCE.test(fold(text_))) return; left.push({ row: n, text: text_, why: row.length < rows[Math.max(head, 0)]!.length / 2 ? 'short' : 'day' }); return }
    if (!amount && !came && !went) { left.push({ row: n, text: text_, why: 'amount' }); return }
    let cents = amount && at('amount') >= 0 ? (side ? (side === 'out' ? -1 : 1) * Math.abs(amount.cents) : amount.cents) : (came ? came.cents : 0) - (turnsBack ? (went?.cents ?? 0) : Math.abs(went?.cents ?? 0))
    if (said.turned ?? had?.turned) cents = -cents
    const gross = read(cell(row, 'gross'))?.cents
    own_ ||= cell(row, 'own')
    got.push({ fee: Math.abs(read(cell(row, 'fee'))?.cents ?? 0), currency: cell(row, 'money').toUpperCase() || code, line: { on, cents, words: words || name, ...(name ? { who: name } : {}), ...(cell(row, 'iban') ? { iban: cell(row, 'iban').replace(/\s/g, '') } : {}), ...(cell(row, 'mark') ? { mark: cell(row, 'mark') } : {}), ...(after === undefined ? {} : { after }), ...(gross !== undefined && gross !== cents ? { gross } : {}) } })
  })
  if (!got.length) return undefined
  // The balances say whether a fee comes off on top, and whether spending stands without a minus.
  const ways = [{ turned: false, fee: false }, ...(got.some((one) => one.fee) && at('gross') < 0 ? [{ turned: false, fee: true }] : []), ...(said.turned === undefined && !had && at('amount') >= 0 && !bySide ? [{ turned: true, fee: false }] : [])]
  const laid = (way: typeof ways[number]) => got.map(({ line, fee, currency: of }) => ({ of, line: { ...line, cents: (way.turned ? -line.cents : line.cents) - (way.fee ? fee : 0) } })), good = (way: typeof ways[number]) => inOrder(laid(way).map((one) => one.line)).good
  const way = had ? { turned: false, fee: !!had.fee } : ways.map((one) => ({ one, good: good(one) })).sort((a, z) => z.good - a.good)[0]!.one, all = laid(way), account = own_ || /(?:so tai khoan|account|iban|konto(?:nummer)?|rekening)\D{0,24}?([A-Z]{2}\d{2}[A-Z0-9 ]{10,30}|[*\d][\d* -]{4,})/i.exec(stripDiacritics(above))?.[1]?.trim()
  const moneys = [...new Set(all.map((one) => one.of))].sort((a, z) => Number(z === currency) - Number(a === currency)), sheets = moneys.map((of): Sheet => whole({ format: 'csv', ...(account ? { account } : {}), currency: of, lines: all.filter((one) => one.of === of).map((one) => one.line), left: of === moneys[0] ? left : [], ...(opens && moneys.length === 1 ? { opens } : {}), ...(closes && moneys.length === 1 ? { closes } : {}) }))
  const turned = (said.turned ?? had?.turned ?? false) !== way.turned
  return { sheets, table: { split, rows, head }, columns: { look, split, is, order: days.order, point, ...(turned ? { turned: true } : {}), ...(way.fee ? { fee: true } : {}) }, asks: [...(days.sure ? [] : ['days' as const]), ...(head < 0 && !had && !said.is ? ['columns' as const] : [])] }
}

// ─── Strict structured CSV/statement parsing (DD/MM/YYYY, zero-float bigint minor units) ───

export const BANK_FEED_DIRECTIONS = ['credit', 'debit'] as const
export type BankFeedDirection = (typeof BANK_FEED_DIRECTIONS)[number]

export type BankFeedErrorCode =
  | 'INVALID_INPUT'
  | 'INVALID_CSV'
  | 'INVALID_JSON'
  | 'INVALID_DATE'
  | 'INVALID_TIMESTAMP'
  | 'INVALID_AMOUNT'
  | 'AMBIGUOUS_AMOUNT'
  | 'INVALID_DIRECTION'
  | 'INVALID_CURRENCY'
  | 'INVALID_IDENTIFIER'
  | 'ENTRY_TAMPERING_CONFLICT'
  | 'BALANCE_CONSERVATION_ERROR'
  | 'INVALID_ORDER'
  | 'DUPLICATE_ORDER_ID'
  | 'DUPLICATE_ORDER_CODE'
  | 'MIXED_CURRENCY'

export class BankFeedError extends Error {
  readonly code: BankFeedErrorCode

  constructor(code: BankFeedErrorCode, message: string) {
    super(message)
    this.name = 'BankFeedError'
    this.code = code
  }
}

export interface RawBankStatementEntryInput {
  readonly accountId?: string
  readonly bankCode?: string
  readonly bookingDate: string
  readonly referenceId: string
  readonly direction?: string
  readonly amount?: bigint | number | string
  readonly credit?: bigint | number | string
  readonly debit?: bigint | number | string
  readonly currency?: string
  readonly memo?: string
  readonly counterpartyName?: string
  readonly counterpartyAccount?: string
}

export interface BankStatementEntry {
  readonly idempotencyKey: string
  readonly identityKey: string
  readonly accountId: string
  readonly bankCode?: string
  readonly bookingDate: string
  readonly referenceId: string
  readonly direction: BankFeedDirection
  readonly amountMinor: bigint
  readonly currency: string
  readonly memo: string
  readonly counterpartyName?: string
  readonly counterpartyAccount?: string
  readonly importedAtIso: string
}

export interface ParseBankFeedOptions {
  readonly importedAtIso: string
  readonly defaultAccountId?: string
  readonly defaultBankCode?: string
  readonly defaultCurrency?: string
}

export interface ResolvedStatementParseOptions {
  readonly importedAtIso: string
  readonly defaultAccountId?: string
  readonly defaultBankCode?: string
  readonly defaultCurrency: string
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})(?:[ T]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/
const VN_DMY_RE = /^(\d{2})\/(\d{2})\/(\d{4})(?:[ T]\d{2}:\d{2}(?::\d{2})?)?$/
const ISO_TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/
const CURRENCY_RE = /^[A-Z]{3}$/
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/

const PLAIN_INT_RE = /^\+?\d+$/
const COMMA_THOUSANDS_RE = /^\+?\d{1,3}(?:,\d{3})+$/
const DOT_THOUSANDS_RE = /^\+?\d{1,3}(?:\.\d{3})+$/
const MIXED_OR_DECIMAL_RE = /^[+-]?\d[\d.,]*[.,]\d[\d.,]*$/

const CREDIT_TOKENS = new Set(['credit', 'cr', 'in', 'c', '+', 'ghi co', 'ghi_co', 'co', 'crdt'])
const DEBIT_TOKENS = new Set(['debit', 'dr', 'out', 'd', '-', 'ghi no', 'ghi_no', 'no', 'dbit'])

export function assertIdentifier(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new BankFeedError('INVALID_IDENTIFIER', `${field} must be a non-empty identifier`)
  }
  const trimmed = value.trim()
  if (!ID_RE.test(trimmed)) {
    throw new BankFeedError('INVALID_IDENTIFIER', `${field} "${value}" is not a valid identifier`)
  }
  return trimmed
}

export function assertIsoCurrency(value: unknown, field = 'currency'): string {
  if (typeof value !== 'string') {
    throw new BankFeedError('INVALID_CURRENCY', `${field} must be a 3-letter ISO-4217 code`)
  }
  const normalized = value.trim().toUpperCase()
  if (!CURRENCY_RE.test(normalized)) {
    throw new BankFeedError('INVALID_CURRENCY', `${field} "${value}" must be a 3-letter ISO-4217 code`)
  }
  return normalized
}

function validateCalendarDate(year: number, month: number, day: number, raw: string, field: string): string {
  const utc = new Date(Date.UTC(year, month - 1, day))
  if (
    Number.isNaN(utc.getTime()) ||
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() + 1 !== month ||
    utc.getUTCDate() !== day
  ) {
    throw new BankFeedError('INVALID_DATE', `${field} "${raw}" is not a valid calendar date`)
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/**
 * Parses `YYYY-MM-DD` or Vietnamese `DD/MM/YYYY` (with optional time suffix) into canonical `YYYY-MM-DD`.
 * Fails closed on impossible calendar dates or unsupported date orderings.
 */
export function parseStatementDate(value: unknown, field = 'bookingDate'): string {
  if (typeof value !== 'string') {
    throw new BankFeedError('INVALID_DATE', `${field} must be a date string (YYYY-MM-DD or DD/MM/YYYY)`)
  }
  const trimmed = value.trim()
  const iso = ISO_DATE_RE.exec(trimmed)
  if (iso) {
    return validateCalendarDate(Number(iso[1]), Number(iso[2]), Number(iso[3]), value, field)
  }
  const vn = VN_DMY_RE.exec(trimmed)
  if (vn) {
    return validateCalendarDate(Number(vn[3]), Number(vn[2]), Number(vn[1]), value, field)
  }
  throw new BankFeedError('INVALID_DATE', `${field} "${value}" must match YYYY-MM-DD or DD/MM/YYYY`)
}

export function parseIsoTimestampMs(value: unknown, field = 'importedAtIso'): { iso: string; ms: number } {
  if (typeof value !== 'string') {
    throw new BankFeedError('INVALID_TIMESTAMP', `${field} must be an ISO-8601 timestamp string`)
  }
  const trimmed = value.trim()
  if (!ISO_TIMESTAMP_RE.test(trimmed)) {
    throw new BankFeedError('INVALID_TIMESTAMP', `${field} "${value}" must be a full ISO-8601 timestamp with timezone`)
  }
  parseStatementDate(trimmed.slice(0, 10), `${field}.date`)
  const ms = Date.parse(trimmed)
  if (!Number.isFinite(ms)) {
    throw new BankFeedError('INVALID_TIMESTAMP', `${field} "${value}" could not be parsed`)
  }
  return { iso: trimmed, ms }
}

/**
 * Zero-float strict integer minor-unit amount parser.
 * Accepts plain integers and unambiguous 3-digit thousand-grouped integers (`1,250,000` or `1.250.000`).
 * Fails closed on negative/zero amounts, decimals, mixed separators, NaN, Infinity, or malformed text.
 */
export function parseStrictPositiveMinorAmount(value: unknown, field = 'amount'): bigint {
  if (typeof value === 'bigint') {
    if (value <= 0n) {
      throw new BankFeedError('INVALID_AMOUNT', `${field} must be a strictly positive integer`)
    }
    return value
  }
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new BankFeedError('INVALID_AMOUNT', `${field} must be a strictly positive safe integer`)
    }
    return BigInt(value)
  }
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) {
      throw new BankFeedError('INVALID_AMOUNT', `${field} cannot be empty`)
    }
    if (trimmed.startsWith('-')) {
      throw new BankFeedError('INVALID_AMOUNT', `${field} "${value}" cannot be negative`)
    }
    let digitsOnly: string
    if (PLAIN_INT_RE.test(trimmed)) {
      digitsOnly = trimmed.replace(/^\+/, '')
    } else if (COMMA_THOUSANDS_RE.test(trimmed)) {
      digitsOnly = trimmed.replace(/^\+/, '').replaceAll(',', '')
    } else if (DOT_THOUSANDS_RE.test(trimmed)) {
      digitsOnly = trimmed.replace(/^\+/, '').replaceAll('.', '')
    } else if (MIXED_OR_DECIMAL_RE.test(trimmed)) {
      throw new BankFeedError(
        'AMBIGUOUS_AMOUNT',
        `${field} "${value}" has ambiguous or fractional separators; only unambiguous integer minor units are accepted`,
      )
    } else {
      throw new BankFeedError('INVALID_AMOUNT', `${field} "${value}" is not a valid integer amount`)
    }
    const parsed = BigInt(digitsOnly)
    if (parsed <= 0n) {
      throw new BankFeedError('INVALID_AMOUNT', `${field} "${value}" must be strictly positive`)
    }
    return parsed
  }
  throw new BankFeedError('INVALID_AMOUNT', `${field} must be a positive integer or unambiguous integer string`)
}

export function parseDirection(value: unknown, field = 'direction'): BankFeedDirection {
  if (typeof value !== 'string') {
    throw new BankFeedError('INVALID_DIRECTION', `${field} must be "credit" or "debit"`)
  }
  const normalized = foldVi(value)
  if (CREDIT_TOKENS.has(normalized)) return 'credit'
  if (DEBIT_TOKENS.has(normalized)) return 'debit'
  throw new BankFeedError('INVALID_DIRECTION', `${field} "${value}" is not a recognized credit/debit direction`)
}

export function makeEntryIdempotencyKey(parts: {
  readonly accountId: string
  readonly bookingDate: string
  readonly referenceId: string
  readonly amountMinor: bigint
  readonly direction: BankFeedDirection
}): string {
  return `${parts.accountId}|${parts.bookingDate}|${parts.referenceId}|${parts.amountMinor.toString()}|${parts.direction}`
}

export function makeEntryIdentityKey(accountId: string, referenceId: string): string {
  return `${accountId}|${referenceId}`
}

function isBlankAmount(value: unknown): boolean {
  if (value === undefined || value === null) return true
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return trimmed === '' || trimmed === '0' || trimmed === '0.00' || trimmed === '0,00'
  }
  if (typeof value === 'number') return value === 0
  if (typeof value === 'bigint') return value === 0n
  return false
}

function sanitizeText(value: unknown, field: string, maxLen: number): string {
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string') {
    throw new BankFeedError('INVALID_INPUT', `${field} must be a string`)
  }
  const trimmed = value.trim()
  if (trimmed.length > maxLen || CONTROL_CHAR_RE.test(trimmed)) {
    throw new BankFeedError('INVALID_INPUT', `${field} exceeds ${maxLen} chars or contains control characters`)
  }
  return trimmed
}

export function resolveStatementParseOptions(options: ParseBankFeedOptions): ResolvedStatementParseOptions {
  if (!options || typeof options !== 'object') {
    throw new BankFeedError('INVALID_INPUT', 'parse options with importedAtIso are required')
  }
  const { iso: importedAtIso } = parseIsoTimestampMs(options.importedAtIso, 'options.importedAtIso')
  const defaultAccountId =
    options.defaultAccountId !== undefined
      ? assertIdentifier(options.defaultAccountId, 'options.defaultAccountId')
      : undefined
  const defaultBankCode =
    options.defaultBankCode !== undefined
      ? assertIdentifier(options.defaultBankCode, 'options.defaultBankCode')
      : undefined
  const defaultCurrency =
    options.defaultCurrency !== undefined
      ? assertIsoCurrency(options.defaultCurrency, 'options.defaultCurrency')
      : 'VND'

  return Object.freeze({
    importedAtIso,
    ...(defaultAccountId !== undefined ? { defaultAccountId } : {}),
    ...(defaultBankCode !== undefined ? { defaultBankCode } : {}),
    defaultCurrency,
  })
}

export function normalizeRawStatementEntry(
  raw: RawBankStatementEntryInput,
  opts: ResolvedStatementParseOptions,
  index: number,
): BankStatementEntry {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new BankFeedError('INVALID_INPUT', `entry[${index}] must be an object`)
  }

  const accountId = assertIdentifier(raw.accountId ?? opts.defaultAccountId, `entry[${index}].accountId`)
  const bankCodeRaw = raw.bankCode ?? opts.defaultBankCode
  const bankCode = bankCodeRaw !== undefined && bankCodeRaw !== ''
    ? assertIdentifier(bankCodeRaw, `entry[${index}].bankCode`)
    : undefined
  const bookingDate = parseStatementDate(raw.bookingDate, `entry[${index}].bookingDate`)
  const referenceId = assertIdentifier(raw.referenceId, `entry[${index}].referenceId`)
  const currency = assertIsoCurrency(raw.currency ?? opts.defaultCurrency, `entry[${index}].currency`)

  const hasCredit = !isBlankAmount(raw.credit)
  const hasDebit = !isBlankAmount(raw.debit)
  const hasAmount = raw.amount !== undefined && raw.amount !== null && String(raw.amount).trim() !== ''

  let direction: BankFeedDirection
  let amountMinor: bigint

  if (hasCredit || hasDebit) {
    if (hasCredit && hasDebit) {
      throw new BankFeedError(
        'INVALID_AMOUNT',
        `entry[${index}] cannot have both credit and debit amounts populated`,
      )
    }
    direction = hasCredit ? 'credit' : 'debit'
    amountMinor = parseStrictPositiveMinorAmount(
      hasCredit ? raw.credit : raw.debit,
      `entry[${index}].${direction}`,
    )
    if (raw.direction !== undefined && raw.direction !== '') {
      const explicitDir = parseDirection(raw.direction, `entry[${index}].direction`)
      if (explicitDir !== direction) {
        throw new BankFeedError(
          'INVALID_DIRECTION',
          `entry[${index}] direction "${explicitDir}" conflicts with populated "${direction}" column`,
        )
      }
    }
  } else if (hasAmount) {
    direction = parseDirection(raw.direction, `entry[${index}].direction`)
    amountMinor = parseStrictPositiveMinorAmount(raw.amount, `entry[${index}].amount`)
  } else {
    throw new BankFeedError('INVALID_AMOUNT', `entry[${index}] is missing a positive amount`)
  }

  const memo = sanitizeText(raw.memo, `entry[${index}].memo`, 500)
  const counterpartyName = sanitizeText(raw.counterpartyName, `entry[${index}].counterpartyName`, 160) || undefined
  const counterpartyAccount =
    sanitizeText(raw.counterpartyAccount, `entry[${index}].counterpartyAccount`, 64) || undefined

  const idempotencyKey = makeEntryIdempotencyKey({
    accountId,
    bookingDate,
    referenceId,
    amountMinor,
    direction,
  })
  const identityKey = makeEntryIdentityKey(accountId, referenceId)

  return Object.freeze({
    idempotencyKey,
    identityKey,
    accountId,
    ...(bankCode !== undefined ? { bankCode } : {}),
    bookingDate,
    referenceId,
    direction,
    amountMinor,
    currency,
    memo,
    ...(counterpartyName !== undefined ? { counterpartyName } : {}),
    ...(counterpartyAccount !== undefined ? { counterpartyAccount } : {}),
    importedAtIso: opts.importedAtIso,
  })
}

function parseStrictCsvRecords(rawCsv: string): string[][] {
  if (typeof rawCsv !== 'string') {
    throw new BankFeedError('INVALID_CSV', 'CSV input must be a string')
  }
  const text = rawCsv.charCodeAt(0) === 0xfeff ? rawCsv.slice(1) : rawCsv
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i += 1
        } else {
          inQuotes = false
          const next = text[i + 1]
          if (next !== undefined && next !== ',' && next !== '\r' && next !== '\n') {
            throw new BankFeedError('INVALID_CSV', `unexpected character "${next}" after closing quote`)
          }
        }
      } else {
        field += ch
      }
    } else if (ch === '"') {
      if (field.length > 0) {
        throw new BankFeedError('INVALID_CSV', 'unexpected quote inside unquoted CSV field')
      }
      inQuotes = true
    } else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1
      row.push(field)
      if (row.some((c) => c.trim() !== '')) rows.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
  }

  if (inQuotes) {
    throw new BankFeedError('INVALID_CSV', 'unclosed quote in CSV statement')
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field)
    if (row.some((c) => c.trim() !== '')) rows.push(row)
  }
  return rows
}

type CanonicalFeedColumn =
  | 'accountId'
  | 'bankCode'
  | 'bookingDate'
  | 'referenceId'
  | 'direction'
  | 'amount'
  | 'credit'
  | 'debit'
  | 'currency'
  | 'memo'
  | 'counterpartyName'
  | 'counterpartyAccount'

const STRICT_CSV_HEADER_MAP: Readonly<Record<string, CanonicalFeedColumn>> = {
  account_id: 'accountId',
  account: 'accountId',
  account_number: 'accountId',
  so_tai_khoan: 'accountId',
  bank_code: 'bankCode',
  bank: 'bankCode',
  booking_date: 'bookingDate',
  date: 'bookingDate',
  transaction_date: 'bookingDate',
  ngay_hach_toan: 'bookingDate',
  ngay_giao_dich: 'bookingDate',
  reference_id: 'referenceId',
  reference: 'referenceId',
  ref_no: 'referenceId',
  transaction_id: 'referenceId',
  so_tham_chieu: 'referenceId',
  ma_giao_dich: 'referenceId',
  direction: 'direction',
  type: 'direction',
  dr_cr: 'direction',
  loai: 'direction',
  amount: 'amount',
  amount_minor: 'amount',
  so_tien: 'amount',
  credit: 'credit',
  credit_amount: 'credit',
  ghi_co: 'credit',
  tien_vao: 'credit',
  debit: 'debit',
  debit_amount: 'debit',
  ghi_no: 'debit',
  tien_ra: 'debit',
  currency: 'currency',
  ccy: 'currency',
  loai_tien: 'currency',
  memo: 'memo',
  description: 'memo',
  narrative: 'memo',
  noi_dung: 'memo',
  dien_giai: 'memo',
  counterparty_name: 'counterpartyName',
  counterparty: 'counterpartyName',
  ten_doi_tac: 'counterpartyName',
  counterparty_account: 'counterpartyAccount',
  tai_khoan_doi_ung: 'counterpartyAccount',
}

function normalizeStrictCsvHeader(header: string): string {
  return foldVi(header)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
}

/**
 * Pure offline strict parser for structured Vietnamese/ISO CSV bank statement exports.
 * Fails closed on unclosed quotes, ragged rows, impossible DD/MM/YYYY dates, ambiguous decimals,
 * or dual credit+debit amounts.
 */
export function parseBankFeedCsv(
  csvText: string,
  options: ParseBankFeedOptions,
): readonly BankStatementEntry[] {
  const resolved = resolveStatementParseOptions(options)
  const rows = parseStrictCsvRecords(csvText)
  if (rows.length < 1) {
    throw new BankFeedError('INVALID_CSV', 'CSV bank statement has no header row')
  }

  const headerRow = rows[0]!
  const colIndex = new Map<CanonicalFeedColumn, number>()
  for (let i = 0; i < headerRow.length; i += 1) {
    const col = STRICT_CSV_HEADER_MAP[normalizeStrictCsvHeader(headerRow[i]!)]
    if (col && !colIndex.has(col)) colIndex.set(col, i)
  }

  if (!colIndex.has('bookingDate')) {
    throw new BankFeedError('INVALID_CSV', 'CSV statement header is missing booking_date/date column')
  }
  if (!colIndex.has('referenceId')) {
    throw new BankFeedError('INVALID_CSV', 'CSV statement header is missing reference_id column')
  }
  if (!colIndex.has('amount') && !colIndex.has('credit') && !colIndex.has('debit')) {
    throw new BankFeedError('INVALID_CSV', 'CSV statement header must contain amount or credit/debit columns')
  }

  const entries: BankStatementEntry[] = []
  for (let r = 1; r < rows.length; r += 1) {
    const cells = rows[r]!
    if (cells.length !== headerRow.length) {
      throw new BankFeedError(
        'INVALID_CSV',
        `CSV row ${r + 1} has ${cells.length} columns; expected ${headerRow.length}`,
      )
    }
    const cell = (col: CanonicalFeedColumn): string | undefined => {
      const idx = colIndex.get(col)
      return idx === undefined ? undefined : cells[idx]!.trim()
    }

    const raw: RawBankStatementEntryInput = {
      ...(cell('accountId') ? { accountId: cell('accountId') } : {}),
      ...(cell('bankCode') ? { bankCode: cell('bankCode') } : {}),
      bookingDate: cell('bookingDate') ?? '',
      referenceId: cell('referenceId') ?? '',
      ...(cell('direction') ? { direction: cell('direction') } : {}),
      ...(cell('amount') !== undefined ? { amount: cell('amount') } : {}),
      ...(cell('credit') !== undefined ? { credit: cell('credit') } : {}),
      ...(cell('debit') !== undefined ? { debit: cell('debit') } : {}),
      ...(cell('currency') ? { currency: cell('currency') } : {}),
      ...(cell('memo') !== undefined ? { memo: cell('memo') } : {}),
      ...(cell('counterpartyName') ? { counterpartyName: cell('counterpartyName') } : {}),
      ...(cell('counterpartyAccount') ? { counterpartyAccount: cell('counterpartyAccount') } : {}),
    }

    entries.push(normalizeRawStatementEntry(raw, resolved, r - 1))
  }

  return Object.freeze(entries)
}
