// origin: siso build. What stands on each paper of the business, read out of what the business already keeps. Every figure comes from the one
// place that adds it up (money/sums.ts, orders/order.ts, orders/pay.ts); here nothing is added but the running line of a statement. Pure.
import { dueOn, lineColour, returned, sumOf, wayWords } from '../order-rules/api.ts'
import { spanWords } from '../repeats/span.ts'
import { actOf, colourOf, contrast, hexFrom, lchOf, minorDigits, vietQrPayload, vnBankBin, vnBankName } from '@siso-blocks/bos'
import { finishInBites, throughAll, toTheEnd, worked, type Bites } from '../base/bites.ts'
import type { Box } from '../base/box.ts'
import { fold, stripDiacritics } from '../base/fold.ts'
import { rowName } from '../base/links.ts'
import { normalizeLocaleTag, resolveLang, type LocaleCode } from '../base/kind.ts'
import type { Bill, Buy, Field, House, Lang, Order, OrderLine, Payment, Row, Table } from '../base/model.ts'
import type { Block as Written } from '../docs/door.ts'
import { billParts, billSum, lineSum } from '../money/sums.ts'
import { lineSum as costOf } from '../buying/sums.ts'
import { emailOf } from '../buying/mail.ts'
import { standsAt } from '../supply/pairs.ts'
import { homeOf, sharesOf } from '../supply/api.ts'
import { onBill, standingIn, tillInBites, type Pot, type Till } from '../order-rules/pay.ts'
import { wentFor } from '../stock/goods.ts'
import { faceOf, shopOf } from '../shop/shops.ts'
import { coloursOf } from '../shop-brand/looks.ts'
import { dayKey, fieldsIn, read, rowsInBites, say, timeIn } from '../fields/values.ts'
import { payslip } from '../pay/slip.ts'
import { writing } from './writing.ts'
import { oursOf, type Block, type Cell, type Head, type Line, type PaperKind, type Sheet, type Size } from './sheet.ts'

export type PaperOf = 'bill' | 'order' | 'buy' | 'doc' | 'table' | 'payrun' | 'week'
/** What is for one reader alone or changes by the hour: it is printed, and never sent as a link. */
export const ONLY_PRINTS: ReadonlySet<PaperOf> = new Set<PaperOf>(['table', 'payrun', 'week'])
export interface Wish { of: PaperOf; id: string; kind?: PaperKind; /** A quote or an offer holds until this day. */ until?: string; /** Of a table: which view. Of a month's pay: whose. */ view?: string; now?: number; /** Optional paper size override (A4, A5, 80mm, Letter). */ size?: Size }
type World = Pick<Box, 'one' | 'all'>

const SAY = {
  en: { invoice: 'Invoice', bill: 'Bill', quote: 'Quote', order: 'Order', delivery: 'Delivery note', purchase: 'Purchase order', pieces: '{n} piece|{n} pieces', boxes: '{n} box of {k}|{n} boxes of {k}', theirCode: 'yours {code}', receipt: 'Receipt', statement: 'Statement', doc: 'Page', table: 'Table', payslip: 'Payslip', draft: 'Draft', for: 'Customer', from: 'From', date: 'Date', orderNo: 'Order', span: 'Period', wanted: 'Wanted for', due: 'Due', code: 'Code', what: 'Product', many: 'Qty', each: 'Unit price', tax: 'Tax', amount: 'Amount', off: 'Discount', net: 'Before tax', toPay: 'To pay', total: 'Total', paid: 'Paid', still: 'Still to pay', phone: 'Phone', address: 'Address', company: 'Company', taxCode: 'Tax code', bank: 'Bank transfer', transferNote: 'Transfer note', by: 'to pay by {day}', was: 'was to be paid by {day}', paidOn: 'paid on {day}', void: 'Cancelled', holds: 'this price holds until {day}', on: 'for {day}', nothing: 'nothing left to pay', how: 'How', got: 'Received by', gone: 'Handed over by', batch: 'Batch {code}', best: 'best before {day}', came: 'Came back', taxIn: 'The prices include tax.', owed: 'to pay', back: 'Given back', old: 'Handed in', before: 'Before {day}', left: 'Balance', soonest: 'the first of it by {day}', late: '{sum} of it is late', spare: 'too much was paid, to give back', yes: 'Yes', rest: 'still to pay' },
  vi: { invoice: 'Hoá đơn', bill: 'Khoản phải trả', quote: 'Báo giá', order: 'Đơn hàng', delivery: 'Phiếu giao hàng', purchase: 'Đơn đặt hàng', pieces: '{n} cái', boxes: '{n} thùng {k}', theirCode: 'mã bên bạn {code}', receipt: 'Biên nhận', statement: 'Sao kê công nợ', doc: 'Trang', table: 'Bảng', payslip: 'Phiếu lương', draft: 'Nháp', for: 'Khách hàng', from: 'Từ', date: 'Ngày', orderNo: 'Đơn hàng', span: 'Kỳ', wanted: 'Cần cho ngày', due: 'Hạn', code: 'Mã', what: 'Sản phẩm', many: 'Số lượng', each: 'Đơn giá', tax: 'Thuế', amount: 'Thành tiền', off: 'Giảm giá', net: 'Trước thuế', toPay: 'Phải trả', total: 'Tổng cộng', paid: 'Đã trả', still: 'Còn phải trả', phone: 'Điện thoại', address: 'Địa chỉ', company: 'Công ty', taxCode: 'MST', bank: 'Chuyển khoản', transferNote: 'Nội dung chuyển khoản', by: 'trả trước ngày {day}', was: 'đã đến hạn ngày {day}', paidOn: 'đã trả ngày {day}', void: 'Đã huỷ', holds: 'giá này giữ đến ngày {day}', on: 'cho ngày {day}', nothing: 'đã trả đủ', how: 'Cách trả', got: 'Người nhận', gone: 'Người giao', batch: 'Lô {code}', best: 'dùng trước {day}', came: 'Trả lại hàng', taxIn: 'Giá đã gồm thuế.', owed: 'phải trả', back: 'Hoàn tiền', old: 'Thu đồ cũ', before: 'Trước ngày {day}', left: 'Còn lại', soonest: 'khoản đầu tiên trước ngày {day}', late: 'quá hạn {sum}', spare: 'đã trả thừa, cần hoàn lại', yes: 'Có', rest: 'còn phải trả' },
} as const
export const kindSays = (kind: PaperKind, lang: LocaleCode) => SAY[resolveLang(lang)][kind]
/** `one|more` when there are two ways to say it: which of them goes by {n}. */
const put = (words: string, parts: Record<string, string>) => { const [one, more] = words.split('|'); return (more && parts.n !== '1' ? more : one!).replace(/\{(\w+)\}/g, (_, name: string) => parts[name] ?? '') }
/** A day on paper always has its year: whoever finds it later has to know which. */
export const paperDay = (day: string | number, lang: LocaleCode, short = false): string => { const at = Date.parse(typeof day === 'number' ? dayKey(day) : day.slice(0, 10)); return Number.isNaN(at) ? '' : new Intl.DateTimeFormat(normalizeLocaleTag(lang), { day: 'numeric', month: short ? 'short' : 'long', year: 'numeric', timeZone: 'UTC' }).format(at) }
/** Money as one paper writes it: all of it the same way, so 45 stands as 45.00 above 38.90. Our own "$" says enough at home. */
export function cashOn(house: Pick<House, 'lang' | 'currency'>, currency: string, all: number[]): (n: number) => string {
  const digits = minorDigits(currency), one = 10 ** digits, as = (how: 'symbol' | 'narrowSymbol') => new Intl.NumberFormat(normalizeLocaleTag(house.lang), { style: 'currency', currency, currencyDisplay: how, ...(digits === 0 || !all.some((n) => n % one) ? { maximumFractionDigits: 0 } : { minimumFractionDigits: digits, maximumFractionDigits: digits }) })
  const near = as('narrowSymbol'), form = currency === house.currency && !/\p{L}/u.test(near.formatToParts(0).find((part) => part.type === 'currency')?.value ?? '') ? near : as('symbol')
  return (n) => form.format(n / one)
}
export const count = (n: number, lang: LocaleCode) => new Intl.NumberFormat(normalizeLocaleTag(lang), { maximumFractionDigits: 3 }).format(n)

/** The colour of the business, as dark as white paper asks for. */
export function inkOf(house: Pick<House, 'look' | 'paper'>): string {
  const own = house.paper?.ink
  let ink = lchOf(own ?? colourOf(house.look)); if (!own) { const { fill } = actOf(house.look); if (fill.l < ink.l) ink = fill }
  const white = { l: 1, c: 0, h: 0 }; for (let n = 0; n < 60 && contrast(ink, white) < 4.6; n += 1) ink = { ...ink, l: ink.l - 0.012 }
  return hexFrom(ink)
}
export function headOf(house: House, ours = oursOf(house)): Head {
  const url = house.logo?.day ?? house.logo?.url
  return { name: house.name, ...(house.logo && url ? { logo: { url, wide: house.logo.wide } } : {}), lines: ours.split('\n').map((one) => one.trim()).filter(Boolean) }
}
const worn = (house: House, kind: PaperKind, title: string, blocks: Block[], ours?: string, size?: Size): Sheet => ({ kind, lang: house.lang, size: size ?? house.paper?.size ?? 'A4', title, ink: inkOf(house), head: headOf(house, ours), ...(house.paper?.foot ? { foot: house.paper.foot } : {}), blocks })
/** An order from a shop on the web has papers with the name of that shop, in the colour of its front unless the house chose one for its papers. */
function asBought(box: World, house: House, order: Order): House {
  const shop = order.from === 'web' ? shopOf(box, order.placed?.shop)?.shop : undefined, front = house.paper?.ink ? undefined : shop?.brand, as = faceOf(house, shop)
  return front?.on ? { ...as, paper: { ...as.paper, ink: coloursOf(front.front.look, front.front.mode, front.front.accent).accent } } : as
}
const words = (text: string, as?: 'small'): Block => ({ is: 'words', bits: [{ text }], ...(as ? { as } : {}) })

/** Which papers there are of it, the usual one first. */
export function kindsOf(here: World, of: PaperOf, id: string): PaperKind[] {
  if (of === 'doc' || of === 'table') return [of]
  if (of === 'payrun' || of === 'week') return here.one(of, id) ? ['payslip'] : []
  if (of === 'order') { const order = here.one('order', id); if (!order) return []; const paid = standingIn(tillNear(here, { order }).order(order).entries).length > 0; return [...(order.state === 'draft' ? ['quote' as const] : order.state === 'confirmed' ? ['order' as const, 'delivery' as const, 'quote' as const] : ['delivery' as const, 'order' as const]), ...(paid ? ['receipt' as const] : [])] }
  if (of === 'buy') return here.one('buy', id)?.state === 'draft' ? ['purchase'] : []
  const bill = here.one('bill', id); if (!bill) return []
  if (bill.way === 'out') return ['bill']
  return ['invoice', ...(bill.state === 'paid' || standingIn(tillNear(here, { bills: [bill] }).bill(bill).entries).length ? ['receipt' as const] : []), ...(bill.state !== 'draft' && bill.who.trim() ? ['statement' as const] : [])]
}
/** A page somebody wrote, on the letterhead. */
export const pageAs = (box: Box, title: string, body: unknown[]): Sheet => { const house = box.one('house', 'house')!; return worn(house, 'doc', title || SAY[house.lang].doc, writing(box, body as Written[])) }
export function paperOf(box: Box, wish: Wish): Sheet | undefined {
  // A single order or invoice already takes only indexed lookups. Long papers can pause under patiently().
  return wish.of === 'table' || wish.kind === 'statement'
    ? worked(box, `paper ${JSON.stringify(wish)}`, () => paperSteps(box, wish))
    : toTheEnd(paperSteps(box, wish))
}
export const paperOfBites = (box: Box, wish: Wish) => finishInBites(paperSteps(box, wish))
function* paperSteps(box: Box, { of, id, kind, until, view, now = Date.now(), size }: Wish): Bites<Sheet | undefined> {
  const house = box.one('house', 'house')!, which = kind ?? kindsOf(box, of, id)[0]
  if (of === 'payrun' || of === 'week') { const slip = payslip(box, of, id, view, { cash: (all) => cashOn(house, house.currency, all), other: (one) => cashOn(house, one.currency, [one.cents])(one.cents), day: (day, short) => paperDay(day, house.lang, short), place: normalizeLocaleTag(house.lang) }); return slip && worn(house, 'payslip', `${SAY[resolveLang(house.lang)].payslip} ${slip.title}`, slip.blocks, undefined, size) }
  if (of === 'bill') { const bill = box.one('bill', id); return bill && (which === 'receipt' ? receiptOf(box, house, { bill }, now, size) : which === 'statement' ? yield* statementOf(box, house, bill, now, size) : invoiceOf(box, house, bill, now, size)) }
  if (of === 'order') { const order = box.one('order', id), ours = order && asBought(box, house, order); return order && ours && (which === 'receipt' ? receiptOf(box, ours, { order }, now, size) : which === 'delivery' ? deliveryOf(box, ours, order, size) : orderOf(box, ours, order, which === 'quote' ? 'quote' : 'order', until, size)) }
  if (of === 'buy') { const buy = box.one('buy', id); return buy && purchaseOf(box, house, buy, size) }
  if (of === 'doc') { const doc = box.one('doc', id); return doc && !doc.bin ? pageAs(box, doc.title, doc.body) : undefined }
  const table = box.one('table', id), shown = table?.views.find((one) => one.id === view) ?? table?.views[0]
  if (!table || !shown) return undefined
  const fields = fieldsIn(table, shown).filter((one) => one.type !== 'picture')
  const rows = yield* rowsInBites(box, table, shown), cells: Cell[][] = []
  for (const [index, row] of rows.entries()) {
    if (index % 16 === 0) yield
    cells.push(fields.map((field, n): Cell => ({ text: written(box, table, row, field), ...(n === 0 ? { bold: true } : {}) })))
  }
  return { ...worn(house, 'table', table.name, [words([shown.name === table.name ? '' : shown.name, paperDay(now, house.lang)].filter(Boolean).join(', '), 'small'), { is: 'rows', cols: fields.map((one) => ({ name: one.name, ...(['number', 'money', 'percent', 'sum', 'live', 'rating'].includes(one.type) ? { end: true } : {}) })), rows: cells }], undefined, size), ...(fields.length > 6 ? { wide: true } : {}) }
}

/** What a field says, on paper: a day with its year, a tick as a word, stars as a figure. */
function written(box: Box, table: Table, row: Row, field: Field): string {
  const value = read(box, table, row, field), { lang } = box.one('house', 'house')!
  if (field.type === 'check' || value === true) return value === true ? SAY[lang].yes : ''
  if (field.type === 'rating') return value ? String(value) : ''
  return field.type === 'date' && value ? [paperDay(String(value), lang, true), timeIn(value)].filter(Boolean).join(', ') : say(box, table, row, field)
}
interface Priced { colour?: string; id: string; words: string; sku?: string; stock?: string; count: number; price: number; off?: Bill['off']; tax?: string }
/** Read a product's SKU code from its table's configured `sell.code` field. Never reads buying price or cost. */
function skuOfLine(box: World, line: Pick<Priced, 'sku' | 'stock'>, orderLine?: OrderLine): string | undefined {
  const direct = line.sku?.trim(); if (direct) return direct
  const stockId = line.stock ?? orderLine?.stock; if (!stockId) return undefined
  const row = box.one('row', stockId), table = row && box.one('table', row.table), field = table?.sell?.code
  if (!row || !field) return undefined
  const val = row.values[field]
  return typeof val === 'string' && val.trim() ? val.trim() : typeof val === 'number' ? String(val) : undefined
}
/** Every figure a list of lines puts on a paper. */
const figures = (lines: Priced[], sum: { net: number; tax: number; all: number }, parts?: ReturnType<typeof sumOf>) => [sum.net, sum.tax, sum.all, ...lines.flatMap((one, n) => [one.price, lineSum(one) - (parts?.lines[n]?.cut ?? 0)]), ...(parts?.rates ?? []).map((one) => one.tax)]
/** The lines, and what they come to: shown as the page shows them. Selling prices only — never buying price or cost. */
function priced(lines: Priced[], show: (n: number) => string, lang: Lang, parts: ReturnType<typeof sumOf> | undefined, sum: { net: number; tax: number; all: number }, rate: string, how: { taxIn?: boolean; off?: Bill['off']; all: string; pot?: Pick<Pot, 'paid' | 'owes'>; size?: Size }): Block {
  const t = SAY[lang], rates = (parts?.rates.length ?? 0) > 1, less = parts && how.off ? parts.lines.reduce((n, one) => n + one.share, 0) : 0, taxed = parts ? parts.rates.some((one) => Number(one.rate) > 0) : Number(rate) > 0
  const hasSku = lines.some((one) => !!one.sku?.trim()), roll = how.size === '80mm'
  const sums = [...(less ? [{ name: t.off, value: `−${show(less)}` }] : []), ...(taxed ? [{ name: t.net, value: show(sum.net) }, ...(parts ? parts.rates.map((one): Line => ({ name: `${t.tax} ${one.rate}%`, value: show(one.tax) })) : [{ name: `${t.tax} ${rate}%`, value: show(sum.tax) }])] : []), { name: how.all, value: show(sum.all), strong: true }, ...(how.pot?.paid ? [{ name: t.paid, value: `−${show(how.pot.paid)}` }, { name: t.still, value: show(how.pot.owes), strong: true }] : [])]
  if (roll) {
    return { is: 'rows', cols: [{ name: t.what, grow: true }, { name: t.amount, end: true }],
      rows: lines.map((one, n): Cell[] => {
        const cut = parts?.lines[n]?.cut ?? 0, name = [one.sku, one.words, one.colour].filter(Boolean).join(' · ')
        const meta = [`${count(one.count, lang)} × ${show(one.price)}`, ...(one.off ? ['percent' in one.off ? `−${one.off.percent}%` : `−${show(cut)}`] : []), ...(rates ? [`${t.tax} ${one.tax ?? rate}%`] : [])].join(' · ')
        return [{ text: name, small: meta }, { text: show(lineSum(one) - cut) }]
      }), sums }
  }
  return { is: 'rows', cols: [...(hasSku ? [{ name: t.code }] : []), { name: t.what, grow: true }, { name: t.many, end: true }, { name: t.each, end: true }, ...(rates ? [{ name: t.tax, end: true }] : []), { name: t.amount, end: true }],
    rows: lines.map((one, n): Cell[] => { const cut = parts?.lines[n]?.cut ?? 0; return [...(hasSku ? [{ text: one.sku?.trim() || '—' }] : []), { text: [one.words, one.colour].filter(Boolean).join(' · ') }, { text: count(one.count, lang) }, { text: show(one.price) }, ...(rates ? [{ text: `${one.tax ?? rate}%` }] : []), { text: show(lineSum(one) - cut), ...(one.off ? { small: 'percent' in one.off ? `−${one.off.percent}%` : `−${show(cut)}` } : {}) }] }),
    sums }
}
const facts = (list: { name: string; lines: string[] }[]): Block => ({ is: 'facts', list: list.filter((one) => one.lines.length) })
const TAX_FIELD = /\b(tax|vat|mst|ma so thue)\b/
const ADDRESS_FIELD = /\b(address|dia chi)\b/
const rowValue = (box: World, rowId: string | undefined, match: (field: Field) => boolean): string | undefined => {
  if (!rowId) return undefined
  const row = box.one('row', rowId), table = row && box.one('table', row.table), field = table?.fields.find(match)
  const val = row && field ? row.values[field.id] : undefined
  return typeof val === 'string' && val.trim() ? val.trim() : typeof val === 'number' ? String(val) : undefined
}
interface BuyerDetails { who?: string; phone?: string; address?: string; company?: string; taxCode?: string; email?: string }
/** Whom a paper is for. A sale over the counter has no name, and empty fields are omitted. */
const whoLines = (one: BuyerDetails, lang?: Lang): string[] => {
  const t = lang ? SAY[lang] : undefined, addr = (one.address ?? '').split('\n').map((line) => line.trim()).filter(Boolean), tax = one.taxCode?.trim()
  const hasTax = !!tax && addr.some((line) => line.toLowerCase().includes(tax.toLowerCase()))
  const company = one.company?.trim() && one.company.trim().toLowerCase() !== (one.who ?? '').trim().toLowerCase() ? one.company.trim() : undefined
  return [
    ...(one.who?.trim() ? [one.who.trim()] : []),
    ...(one.phone?.trim() ? [t ? `${t.phone}: ${one.phone.trim()}` : one.phone.trim()] : []),
    ...(addr.length && t ? [`${t.address}: ${addr[0]}`, ...addr.slice(1)] : addr),
    ...(company ? [t ? `${t.company}: ${company}` : company] : []),
    ...(tax && !hasTax ? [t ? `${t.taxCode}: ${tax}` : tax] : []),
    ...(one.email?.trim() ? [one.email.trim()] : []),
  ]
}
const billBuyer = (box: World, bill: Bill, order?: Order): BuyerDetails => {
  const rowId = bill.row ?? order?.row, firm = rowId ? box.one('buyer', rowId)?.firm : undefined
  return {
    who: bill.who || order?.who,
    phone: bill.phone ?? order?.to?.phone ?? order?.placed?.phone ?? rowValue(box, rowId, (f) => f.type === 'phone'),
    address: bill.address ?? order?.place ?? firm?.place ?? rowValue(box, rowId, (f) => (f.type === 'text' || f.type === 'long') && ADDRESS_FIELD.test(fold(f.name))),
    company: bill.company ?? firm?.name,
    taxCode: bill.taxCode ?? firm?.tax ?? rowValue(box, rowId, (f) => (f.type === 'text' || f.type === 'number') && TAX_FIELD.test(fold(f.name))),
    email: bill.email ?? order?.placed?.email ?? rowValue(box, rowId, (f) => f.type === 'email'),
  }
}
interface BankTarget { bin: string; account: string; holder: string; label: string }
/** Resolve bank transfer target for VietQR from house.payto or shop.scan. Explicit 'cash' disables QR. */
function bankOf(box: World, house: House, shopId?: string): BankTarget | undefined {
  const payto = house.payto
  if (payto === 'cash') return undefined
  if (payto) {
    const bin = vnBankBin(payto.bank), account = payto.number.replace(/\D/g, '')
    if (bin && /^\d{1,19}$/.test(account)) {
      return { bin, account, holder: payto.holder?.trim() || house.name, label: vnBankName(bin) ?? bin }
    }
  }
  const scan = shopOf(box, shopId)?.shop?.scan
  if (scan?.bin && scan?.account) {
    const bin = vnBankBin(scan.bin), account = scan.account.replace(/\D/g, '')
    if (bin && /^\d{1,19}$/.test(account)) {
      return { bin, account, holder: scan.name?.trim() || house.name, label: vnBankName(bin) ?? scan.name?.trim() ?? bin }
    }
  }
  return undefined
}
/** VietQR block for the exact remaining amount still to pay, or nothing when paid/zero/non-VND/no bank configured. */
function transferQrBlock(box: World, house: House, what: { code: string; amount: number; currency: string; shopId?: string; show: (n: number) => string }): Block | undefined {
  if (what.currency !== 'VND' || what.amount <= 0 || !Number.isInteger(what.amount)) return undefined
  const bank = bankOf(box, house, what.shopId); if (!bank) return undefined
  const note = stripDiacritics(what.code).replace(/[^A-Za-z0-9 ]+/g, ' ').trim().slice(0, 50)
  const payload = vietQrPayload({ bankBin: bank.bin, account: bank.account, amount: what.amount, purpose: note })
  if (!payload) return undefined
  const t = SAY[house.lang]
  return {
    is: 'qr',
    payload,
    title: `${t.bank} · ${what.code}`,
    lines: [bank.holder, `${bank.label} · ${bank.account}`, what.show(what.amount), ...(note ? [`${t.transferNote}: ${note}`] : [])],
  }
}
function invoiceOf(box: World, house: House, bill: Bill, now: number, size?: Size): Sheet {
  const { lang } = house, t = SAY[lang], sum = billSum(bill), out = bill.way === 'out', on = out ? undefined : onBill(tillNear(box, { bills: [bill] }), bill), dated = bill.state === 'paid', paid = dated || (bill.state === 'sent' && !!on?.paid), part = !paid && !!on?.had && on.left > 0, parts = billParts(bill), show = cashOn(house, bill.currency, [...figures(bill.lines, sum, parts), on?.had ?? 0]), order = box.one('order', bill.order)
  const effectiveSize = size ?? house.paper?.size ?? 'A4', owed = out || bill.state === 'void' || bill.state === 'draft' || paid ? 0 : (part ? on!.left : sum.all)
  const by = bill.state === 'void' ? t.void : dated ? put(t.paidOn, { day: paperDay(bill.paid ?? bill.sent, lang) }) : paid ? t.paid : put(bill.due < dayKey(now) && bill.state === 'sent' ? t.was : t.by, { day: paperDay(bill.due, lang) })
  const lines = out ? bill.lines : bill.lines.map((one, n) => { const ol = order?.lines.find((each) => each.id === one.id) ?? order?.lines[n]; const sku = skuOfLine(box, one, ol); return sku ? { ...one, sku } : one })
  const qr = !out && owed > 0 ? transferQrBlock(box, house, { code: bill.number, amount: owed, currency: bill.currency, shopId: order?.placed?.shop, show }) : undefined
  const blocks: Block[] = [{ is: 'big', value: show(part ? on!.left : sum.all), by },
    facts([{ name: out ? t.from : t.for, lines: whoLines(out ? bill : billBuyer(box, bill, order), out ? undefined : lang) }, { name: t.date, lines: [paperDay(bill.sent, lang)] }, ...(bill.span ? [{ name: t.span, lines: [spanWords(bill.span, lang)] }] : []), ...(order ? [{ name: t.orderNo, lines: [order.number] }] : [])]),
    priced(lines, show, lang, parts, sum, bill.tax, { ...(bill.off ? { off: bill.off } : {}), all: paid || part ? t.total : t.toPay, ...(part ? { pot: { paid: on!.had, owes: on!.left } } : {}), size: effectiveSize }),
    ...(bill.taxIn ? [words(t.taxIn, 'small')] : []), ...(bill.note?.trim() ? [words(bill.note.trim())] : []), ...(qr ? [qr] : [])]
  const sheet = worn(house, out ? 'bill' : 'invoice', [out ? t.bill : t.invoice, bill.number].filter(Boolean).join(' '), blocks, bill.state === 'draft' ? undefined : bill.ours, size)
  // What somebody sent us is not on our paper.
  if (out) { delete sheet.head; delete sheet.foot }
  return sheet
}
const onDay = (order: Order, lang: Lang) => (order.day ? `${paperDay(order.day, lang)}${order.time ? `, ${order.time}` : ''}` : '')
/** What these bills and this order come to, reckoned from what hangs on them alone wherever that can be looked up. The sums are those of `tillOf`. */
type Papers = { order?: Order; bills?: readonly Bill[] }
const tillNear = (box: World, on: Papers) => toTheEnd(nearSteps(box, on))
function* nearSteps(box: World, on: Papers): Bites<Till> {
  const link = <K extends 'bill' | 'payment'>(of: K, field: string, value: string) => (box as Partial<Pick<Box, 'linked'>>).linked?.(of, field, value)
  const bills = new Map((on.bills ?? []).map((one) => [one.id, one])), paid = new Map<string, Payment>(), orders = new Set([...(on.order ? [on.order.id] : []), ...(on.bills ?? []).flatMap((one) => one.order ?? [])])
  const add = <T extends { id: string }>(to: Map<string, T>, some: readonly T[] | undefined) => { for (const one of some ?? []) to.set(one.id, one); return !!some }
  let n = 0
  for (const id of orders) {
    if (++n % 32 === 0) yield
    if (!add(bills, link('bill', 'order', id)) || !add(paid, link('payment', 'order', id))) return yield* tillInBites(box)
  }
  for (const id of bills.keys()) {
    if (++n % 32 === 0) yield
    if (!add(paid, link('payment', 'bill', id))) return yield* tillInBites(box)
  }
  // In the order the whole lists have.
  const inOrder = <T extends { id: string }>(some: Map<string, T>) => [...some.values()].sort((a, z) => (a.id < z.id ? -1 : 1)), near = { bill: inOrder(bills), payment: inOrder(paid) }
  return yield* tillInBites({ one: ((of, id) => box.one(of, id)) as Box['one'], all: ((of: 'bill' | 'payment') => near[of] ?? box.all(of)) as Box['all'] })
}
const billsOf = (box: World, order: Order) => (box as Partial<Pick<Box, 'linked'>>).linked?.('bill', 'order', order.id) ?? box.all('bill')
const buyer = (box: World, order: Order): BuyerDetails => {
  const bill = billsOf(box, order).find((one) => one.order === order.id && one.state !== 'void'), firm = order.row ? box.one('buyer', order.row)?.firm : undefined
  return {
    who: order.who,
    phone: bill?.phone ?? order.to?.phone ?? order.placed?.phone ?? rowValue(box, order.row, (f) => f.type === 'phone'),
    address: bill?.address ?? order.place ?? firm?.place ?? rowValue(box, order.row, (f) => (f.type === 'text' || f.type === 'long') && ADDRESS_FIELD.test(fold(f.name))),
    company: bill?.company ?? firm?.name,
    taxCode: bill?.taxCode ?? firm?.tax ?? rowValue(box, order.row, (f) => (f.type === 'text' || f.type === 'number') && TAX_FIELD.test(fold(f.name))),
    email: bill?.email ?? order.placed?.email ?? rowValue(box, order.row, (f) => f.type === 'email'),
  }
}
function orderOf(box: World, house: House, order: Order, kind: 'quote' | 'order', until?: string, size?: Size): Sheet {
  const { lang } = house, t = SAY[lang], sum = sumOf(order), pot = tillNear(box, { order }).order(order), quote = kind === 'quote', part = pot.paid > 0, day = onDay(order, lang), show = cashOn(house, order.currency, [...figures(order.lines, sum, sum), pot.paid])
  const effectiveSize = size ?? house.paper?.size ?? 'A4', owed = order.state === 'cancelled' ? 0 : (quote ? Math.max(0, sum.all - pot.paid) : pot.owes)
  const by = order.state === 'cancelled' ? t.void : quote && until ? put(t.holds, { day: paperDay(until, lang) }) : [part ? (owed > 0 ? t.rest : t.nothing) : '', day ? put(t.on, { day }) : ''].filter(Boolean).join(', ')
  const lines = order.lines.map((line) => { const sku = skuOfLine(box, line, line); return { ...line, colour: lineColour(order, line), ...(sku ? { sku } : {}) } })
  const qr = owed > 0 ? transferQrBlock(box, house, { code: order.number, amount: owed, currency: order.currency, shopId: order.placed?.shop, show }) : undefined
  return worn(house, kind, `${t[kind]} ${order.number}`, [{ is: 'big', value: show(part && owed > 0 ? owed : sum.all), ...(by ? { by } : {}) },
    facts([{ name: t.for, lines: whoLines(buyer(box, order), lang) }, { name: t.date, lines: [paperDay(order.at, lang)] }, ...(quote && until && day ? [{ name: t.wanted, lines: [day] }] : [])]),
    priced(lines, show, lang, sum, sum, '0', { ...(order.off ? { off: order.off } : {}), all: t.total, ...(part ? { pot: { paid: pot.paid, owes: owed } } : {}), size: effectiveSize }),
    ...(order.taxIn ? [words(t.taxIn, 'small')] : []), ...(order.note?.trim() ? [words(order.note.trim())] : []), ...(qr ? [qr] : [])], undefined, size)
}
/** Their code for each of our things: a colour without one is asked for by the line it was parted from. */
function codesAt(box: World, seller: string | undefined): ReadonlyMap<string, string> {
  const own = new Map(box.all('pair').flatMap((one) => { const held = one.seller === seller ? standsAt(one).held : undefined; return held ? [[held.row, one.code] as const] : [] })), out = new Map(own), shares = sharesOf(box, new Set([...own.keys()].map((id) => homeOf(box, id))))
  const lines = new Map(box.all('supply').flatMap((list) => (list.seller === seller && !list.off ? list.lines.map((line) => [line.code, line] as const) : [])))
  for (const [row, code] of own) { const line = lines.get(code); if (line) for (const each of shares(homeOf(box, row), line).others) out.set(each, code) }
  return out
}
/** What we ask a supplier for, by their own code where one is known. A price stands on it only when each line has one; what the goods are for, and what we
 *  noted for ourselves, is nobody's business there. */
function purchaseOf(box: World, house: House, buy: Buy, size?: Size): Sheet {
  const { lang } = house, t = SAY[lang], sums = buy.lines.map((one) => { try { return costOf(one) } catch { return null } }), whole = sums.every((one) => one !== null) ? sums.reduce<number>((n, one) => n + one!, 0) - (buy.off ?? 0) : undefined, show = cashOn(house, buy.currency, [whole ?? 0, ...sums.map((one) => one ?? 0), ...buy.lines.map((one) => one.price ?? 0)])
  const theirs = codesAt(box, buy.from), email = emailOf(box, buy.from), day = buy.placed?.for, pieces = put(t.pieces, { n: count(buy.lines.reduce((n, one) => n + one.count, 0), lang) })
  return worn(house, 'purchase', `${t.purchase} ${buy.number}`, [{ is: 'big', value: whole === undefined ? pieces : show(whole), ...(day ? { by: put(t.on, { day: paperDay(day, lang) }) } : whole === undefined ? {} : { by: pieces }) },
    facts([{ name: t.for, lines: whoLines({ who: buy.who, ...(email ? { email } : {}) }) }, { name: t.date, lines: [paperDay(buy.placed?.at ?? buy.at, lang)] }]),
    { is: 'rows', cols: [{ name: t.what, grow: true }, { name: t.many, end: true }, ...(whole === undefined ? [] : [{ name: t.each, end: true }, { name: t.amount, end: true }])], rows: buy.lines.map((one, n): Cell[] => {
      const code = one.supplierCode ?? theirs.get(one.stock), under = [one.colour, code ? put(t.theirCode, { code }) : '', one.by ? put(t.boxes, { n: count(one.count / one.by, lang), k: count(one.by, lang) }) : ''].filter(Boolean).join(', ')
      return [{ text: one.words, ...(under ? { small: under } : {}) }, { text: count(one.count, lang), bold: true }, ...(whole === undefined ? [] : [{ text: show(one.price!) }, { text: show(sums[n]!) }])]
    }), ...(whole === undefined ? {} : { sums: [...(buy.off ? [{ name: t.off, value: `−${show(buy.off)}` }] : []), { name: t.total, value: show(whole), strong: true }] }) }], undefined, size)
}
/** What went along, without a price on it: whoever carries it need not know. The batches stand under it, so a recall finds them. */
function deliveryOf(box: Box, house: House, order: Order, size?: Size): Sheet {
  const { lang } = house, t = SAY[lang], went = new Map(wentFor(box, order.id).map(({ row, went }) => [row.id, went.filter((one) => one.n > 0 && one.batch.code)])), day = onDay(order, lang), when = order.steps.find((one) => one.to === 'over')?.at
  const small = (stock: string | undefined) => [...new Map((went.get(stock ?? '') ?? []).map((one) => [one.batch.id, one.batch])).values()].map((one) => [put(t.batch, { code: one.code }), one.until ? put(t.best, { day: paperDay(one.until, lang, true) }) : ''].filter(Boolean).join(', ')).join('; ')
  return worn(house, 'delivery', `${t.delivery} ${order.number}`, [{ is: 'big', value: order.who.trim() || put(t.pieces, { n: count(order.lines.reduce((n, one) => n + one.count, 0), lang) }), ...(day ? { by: put(t.on, { day }) } : {}) },
    facts([{ name: t.for, lines: whoLines(buyer(box, order), lang) }, { name: t.date, lines: [paperDay(when ?? order.day ?? order.at, lang)] }]),
    { is: 'rows', cols: [{ name: t.what, grow: true }, { name: t.many, end: true }], rows: order.lines.map((one) => { const under = [skuOfLine(box, one, one), lineColour(order, one), small(one.stock)].filter(Boolean).join(' · '); return [{ text: one.words, ...(under ? { small: under } : {}) }, { text: count(one.count, lang), bold: true }] }) },
    ...(order.note?.trim() ? [words(order.note.trim())] : []), { is: 'sign', who: [t.gone, t.got] }], undefined, size)
}
function receiptOf(box: World, house: House, on: { bill: Bill } | { order: Order }, now: number, size?: Size): Sheet {
  const { lang } = house, t = SAY[lang], till = tillNear(box, 'bill' in on ? { bills: [on.bill] } : { order: on.order }), pot = 'bill' in on ? till.bill(on.bill) : till.order(on.order), show = cashOn(house, pot.currency, [pot.paid, pot.worth, pot.owes, pot.unsaid, ...pot.entries.map((one) => one.amount)]), ways = wayWords(lang), number = 'bill' in on ? on.bill.number : on.order.number, came = standingIn(pot.entries), bill = 'bill' in on ? on.bill : pot.bills[0]
  // An old thing taken as payment is named: nobody reads "another way" on their receipt and knows it was their chair.
  const old = came.some((one) => one.way === 'other') ? box.all('tradeIn') : [], how = (one: Payment): Cell => { const gave = old.find((each) => each.payment === one.id); return one.dir === 'back' ? { text: `${t.back}, ${ways[one.way].toLowerCase()}` } : gave ? { text: t.old, small: gave.description } : { text: ways[one.way] } }
  const rows: Cell[][] = came.map((one) => [{ text: paperDay(one.at, lang) }, how(one), { text: `${one.dir === 'back' ? '−' : ''}${show(one.amount)}` }]), said = pot.unsaid > 0 ? [[{ text: paperDay(bill?.paid ?? now, lang) }, { text: t.paid }, { text: show(pot.unsaid) }]] : [], last = came.at(-1)
  return worn(house, 'receipt', `${t.receipt} ${number}`, [{ is: 'big', value: show(pot.paid), by: put(t.paidOn, { day: paperDay(last?.at ?? bill?.paid ?? now, lang) }) },
    facts([{ name: t.from, lines: whoLines('bill' in on ? billBuyer(box, on.bill, box.one('order', on.bill.order)) : buyer(box, on.order), lang) }, { name: 'bill' in on ? t.invoice : t.orderNo, lines: [number] }]),
    { is: 'rows', cols: [{ name: t.date }, { name: t.how, grow: true }, { name: t.amount, end: true }], rows: [...rows, ...said], sums: [{ name: t.paid, value: show(pot.paid), strong: true }, ...(pot.worth === pot.paid ? [] : [{ name: t.total, value: show(pot.worth) }]), ...(pot.owes ? [{ name: t.still, value: show(pot.owes) }] : [])] }], bill?.ours, size)
}
export interface Entry { day: string; at: number; words: string; plus: number; less: number; due?: string }
/** Everything between us and one customer, in the order it happened: what they were sent an invoice for, what they paid, what came back. */
export function accountOf(box: World, bill: Bill, lang: Lang): Entry[] {
  return toTheEnd(accountSteps(box, bill, lang)).all
}
function* accountSteps(box: World, bill: Bill, lang: Lang, today = dayKey(Date.now())) {
  const t = SAY[lang], ways = wayWords(lang), theirs: Bill[] = [], pots = new Map<string, Pot>()
  const linked = bill.row ? (box as Partial<Box>).linked?.('bill', 'row', bill.row) : undefined
  const take = (one: Bill) => {
    if (one.way === 'in' && one.currency === bill.currency && (one.state === 'sent' || one.state === 'paid') && (bill.row ? one.row === bill.row : one.who.trim() === bill.who.trim())) theirs.push(one)
  }
  if (!linked && 'pages' in box) yield* throughAll(box as Box, 'bill', { state: ['sent', 'paid'] }, take)
  else for (const [n, one] of (linked ?? box.all('bill')).entries()) { if (n % 100 === 0) yield; take(one) }
  const till = yield* nearSteps(box, { bills: theirs }), all: Entry[] = [], open: { due: string; owes: number }[] = []
  for (const [n, one] of theirs.entries()) {
    if (n % 32 === 0) yield
    const pot = till.bill(one), plus = billSum(one).all
    pots.set(pot.order?.id ?? one.id, pot)
    all.push({ day: one.sent, at: Date.parse(one.sent), words: `${t.invoice} ${one.number}`, plus, less: 0, due: one.due })
    // Its own, not what another invoice of the same order still asks for; money on its way or unreconciled COD is not overdue.
    const { left } = onBill(till, one), net = one.state === 'sent' && plus > 0 && left > 0 ? dueOn(box, one, today, till).all : 0; if (net > 0) open.push({ due: one.due, owes: Math.min(plus, net) })
  }
  const paid = (one: Payment): Entry => ({ day: dayKey(one.at), at: one.at, words: one.dir === 'back' ? `${t.back}, ${ways[one.way].toLowerCase()}` : `${t.paid}, ${ways[one.way].toLowerCase()}`, plus: one.dir === 'back' ? one.amount : 0, less: one.dir === 'in' ? one.amount : 0 })
  for (const pot of pots.values()) {
    yield
    for (const one of standingIn(pot.entries)) all.push(paid(one))
    if (pot.unsaid > 0) {
      const day = pot.bills.findLast(one => one.paid)?.paid ?? bill.sent
      all.push({ day, at: Date.parse(day) + 1, words: t.paid, plus: 0, less: pot.unsaid })
    }
    if (pot.order?.back?.length) {
      const at = pot.order.back.at(-1)!.at
      all.push({ day: dayKey(at), at, words: `${t.came}, ${t.orderNo.toLowerCase()} ${pot.order.number}`, plus: 0, less: returned(pot.order).all })
    }
  }
  all.sort((a, z) => (a.day === z.day ? z.plus - a.plus || a.at - z.at : a.day < z.day ? -1 : 1))
  open.sort((a, z) => (a.due < z.due ? -1 : 1))
  return { all, open }
}
function* statementOf(box: Box, house: House, bill: Bill, now: number, size?: Size): Bites<Sheet> {
  const { lang } = house, t = SAY[lang], today = dayKey(now), { all, open } = yield* accountSteps(box, bill, lang, today), show = cashOn(house, bill.currency, all.flatMap((one) => [one.plus, one.less])), from = dayKey(new Date(now).setFullYear(new Date(now).getFullYear() - 1)), old = all.filter((one) => one.day < from), left = all.reduce((n, one) => n + one.plus - one.less, 0)
  const late = open.filter((one) => one.due < today).reduce((n, one) => n + one.owes, 0)
  let run = old.reduce((n, one) => n + one.plus - one.less, 0)
  const rows: Cell[][] = old.length ? [[{ text: '' }, { text: put(t.before, { day: paperDay(from, lang) }) }, { text: '' }, { text: '' }, { text: show(run) }]] : []
  for (let n = old.length; n < all.length; n++) {
    if (n % 16 === 0) yield
    const one = all[n]!
    run += one.plus - one.less
    rows.push([{ text: paperDay(one.day, lang, true) }, { text: one.words, ...(one.due ? { small: put(t.by, { day: paperDay(one.due, lang) }) } : {}) }, { text: one.plus ? show(one.plus) : '' }, { text: one.less ? show(one.less) : '' }, { text: show(run) }])
  }
  return worn(house, 'statement', `${t.statement}, ${paperDay(now, lang)}`, [{ is: 'big', value: show(Math.abs(left)), by: left < 0 ? t.spare : !left ? t.nothing : late ? put(t.late, { sum: show(late) }) : open[0] ? put(t.soonest, { day: paperDay(open[0].due, lang) }) : t.owed },
    facts([{ name: t.for, lines: whoLines({ ...billBuyer(box, bill), who: bill.row ? rowName(box as Box, bill.row) || bill.who : bill.who }, lang) }, { name: t.date, lines: [paperDay(now, lang)] }]),
    { is: 'rows', cols: [{ name: t.date }, { name: t.what, grow: true }, { name: t.amount, end: true }, { name: t.paid, end: true }, { name: t.left, end: true }], rows, sums: [{ name: t.still, value: show(Math.max(0, left)), strong: true }] }], undefined, size)
}
