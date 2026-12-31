// origin: a partner's rules, taken over and set on the box. A carrier's own file: the list of parcels or the money it pays out. It says parcel by parcel how
// far each is, what was taken at the door and what they keep. Reading writes nothing: it gives back line by line what saving would do, and by name what
// belongs to no parcel of ours. A figure that differs from ours moves no money; somebody else than the reader closes it.
import type { House, Parcel, ParcelState, ReportLine } from '../base/model.ts'
import type { World } from '../base/line.ts'
import { tillOf } from '../order-rules/pay.ts'
import type { Sheet } from '../sheets-in/study.ts'
import { daysIn, headingsOf, headsIn, moneyIn, nameIn, plain, said } from './cells.ts'
import { heldBy } from './held.ts'
import { bornOn, mayMove } from './parcel.ts'

export type Column = 'code' | 'number' | 'state' | 'on' | 'cod' | 'fee' | 'net' | 'bill' | 'paid'
/** What a heading is called, the surest first: no carrier says it, these are the names their files and the tools that read them use. */
const NAMES: Record<Column, string[]> = {
  code: ['ma van don', 'so van don', 'ma vd', 'ma van don hang', 'ma bill', 'so bill', 'ma buu gui', 'so hieu buu gui', 'ma don ghtk', 'ma ghtk', 'ma jt', 'tracking number', 'tracking code', 'tracking no', 'tracking id', 'tracking', 'waybill', 'waybill no', 'waybill number', 'awb', 'awb number', 'consignment number', 'consignment'],
  number: ['shop order code', 'ma don kh', 'ma don khach hang', 'ma don rieng', 'ma don hang rieng', 'ma don cua shop', 'ma don shop', 'ma tham chieu', 'ma don noi bo', 'ma doi tac', 'client order code', 'customer reference', 'your reference', 'shipper reference', 'reference', 'order number', 'order no', 'ma don hang', 'order code', 'ma don'],
  state: ['trang thai', 'trang thai don', 'trang thai don hang', 'trang thai van don', 'tinh trang', 'tinh trang don', 'status', 'delivery status', 'shipment status'],
  on: ['ngay giao thanh cong', 'ngay phat thanh cong', 'thoi gian giao thanh cong', 'ngay ky nhan', 'thoi gian ky nhan', 'ngay giao', 'thoi gian giao', 'ngay phat', 'ngay hoan', 'ngay cap nhat', 'thoi gian cap nhat', 'ngay trang thai', 'delivered on', 'delivery date', 'date delivered', 'delivered at', 'status date', 'date'],
  cod: ['tien thu ho', 'tien cod', 'thu ho cod', 'tien thu ho cod', 'so tien thu ho', 'cod', 'thu ho', 'gia tri thu ho', 'tien cod thu duoc', 'cod amount', 'cod collected', 'amount collected', 'cash on delivery', 'collected'],
  fee: ['tong phi', 'phi tong phi', 'tong cuoc', 'tong cuoc phi', 'tong phi dich vu', 'total fee', 'total fees', 'total charges'],
  net: ['tien thuc nhan', 'thuc nhan', 'so tien thuc nhan', 'thuc thanh toan', 'tien chuyen khoan', 'so tien thanh toan', 'con lai', 'net', 'net amount', 'net payout', 'amount paid', 'payout'],
  bill: ['ma phien', 'ma phien cod', 'ma phien doi soat', 'ma doi soat', 'ma bang ke', 'so bang ke', 'ma thanh toan', 'statement number', 'statement no', 'statement', 'remittance number', 'invoice number'],
  paid: ['ngay doi soat', 'ngay thanh toan', 'ngay chuyen tien', 'ngay tra tien', 'ngay tien ve', 'ngay tra cod', 'paid on', 'payment date', 'remittance date', 'payout date'],
}
const BARE = ['order code', 'ma don hang', 'ma don'], isFee = (name: string) => (/^(phi|cuoc)( |$)/.test(name) && !/nguoi tra|tra phi|phi tra boi/.test(name)) || /( |^)(fee|charge|surcharge)$/.test(name)

/** Their word in ours. A word that is not known moves nothing, and nor does "cancelled": calling off is done here. */
export function stateIn(cell: string | undefined): ParcelState | undefined {
  const words = plain(cell)
  if (!words || /\bhuy\b|cancel/.test(words)) return undefined
  if (/chuyen hoan|dang hoan|da hoan|cho hoan|hoan hang|hoan ve|hoan thanh cong|tra hang|tra lai|return/.test(words)) return 'back'
  if (/that bai|khong thanh cong|fail|attempt/.test(words)) return 'out'
  if (/giao thanh cong|giao hang thanh cong|da giao|phat thanh cong|da phat|ky nhan|hoan thanh|delivered|completed/.test(words) && !/not delivered|undelivered/.test(words)) return 'over'
  if (/dang giao|dang phat|out for delivery|delivering|with driver/.test(words)) return 'out'
  if (/van chuyen|trung chuyen|luu kho|da lay|lay hang thanh cong|da nhan hang|da tiep nhan|picked up|collected|in transit|depot|sorting/.test(words)) return 'taken'
  return undefined
}
export interface FileRow { row: number; code: string; number: string; broken?: boolean; word: string; to?: ParcelState; on?: string; cod?: number; fee?: number; net?: number; /** A figure or a day stands there that nobody can read. */ odd?: 'money' | 'day' }
export interface Read { rows: FileRow[]; /** Which heading was taken for what. */ used: Partial<Record<Column, string>>; bill?: string; paid?: string; /** It says what was paid out, and not only how far each one is. */ pays: boolean }
export function readFile(sheets: readonly Sheet[], currency: string, today: string, chosen: Partial<Record<Column, string>> = {}): Read | { headings: string[] } {
  const found = headsIn(sheets, NAMES, (at) => at.code !== undefined || at.number !== undefined, chosen); if (!found) return { headings: headingsOf(sheets) }
  const { sheet, row, at } = found, head = sheet.cells[row]!, names = head.map(plain), body = sheet.cells.slice(row + 1), bare = BARE.map((one) => names.indexOf(one)).find((n) => n >= 0)
  // One of them writes its own number under "Mã đơn hàng", beside the shop's in a column of its own.
  if (at.code === undefined && !chosen.code && bare !== undefined && at.number !== undefined && at.number !== bare) at.code = bare
  const cells = (n: number | undefined) => body.map((line) => (n === undefined ? '' : line[n] ?? '')), figures = (n: number | undefined) => moneyIn(cells(n), currency, sheet.exact), days = (n: number | undefined) => daysIn(cells(n), currency, today)
  const fees = at.fee !== undefined ? [at.fee] : names.flatMap((name, n) => (isFee(name) && !Object.values(at).includes(n) ? [n] : [])), each = fees.map(figures), cod = figures(at.cod), net = figures(at.net), on = days(at.on), paid = days(at.paid), text = { cod: cells(at.cod), on: cells(at.on) }
  const rows = body.flatMap((line, n): FileRow[] => {
    const code = nameIn(line[at.code ?? -1]), number = nameIn(line[at.number ?? -1]), fee = each.map((one) => one[n]).filter((one) => one !== undefined); if (!code && !number) return []
    const to = stateIn(line[at.state ?? -1]), odd = (said(text.cod[n]) && (cod[n] === undefined || cod[n]! < 0)) || fees.some((col, i) => said(line[col]) && each[i]![n] === undefined) ? 'money' as const : said(text.on[n]) && !on[n] ? 'day' as const : undefined
    return [{ row: row + n + 2, code: code === 'broken' ? '' : code, number: number === 'broken' ? '' : number, ...(code === 'broken' || (number === 'broken' && !code) ? { broken: true } : {}), word: said(line[at.state ?? -1]).slice(0, 120), ...(to ? { to } : {}), ...(on[n] ? { on: on[n] } : {}), ...(cod[n] === undefined ? {} : { cod: Math.abs(cod[n]!) }), ...(fee.length ? { fee: fee.reduce((a, b) => a + Math.abs(b), 0) } : {}), ...(net[n] === undefined ? {} : { net: net[n] }), ...(odd ? { odd } : {}) }]
  })
  const bill = cells(at.bill).map(said).find(Boolean), last = paid.filter((one) => one !== undefined).sort().at(-1)
  return { rows, used: Object.fromEntries([...Object.entries(at).map(([key, n]) => [key, head[n as number]!]), ...(fees.length ? [['fee', fees.map((n) => head[n]).join(' + ')]] : [])]), ...(bill ? { bill: bill.slice(0, 60) } : {}), ...(last ? { paid: last } : {}), pays: at.cod !== undefined && (at.net !== undefined || at.bill !== undefined || at.paid !== undefined || at.state === undefined) }
}

/** What saving does with one line: how far the parcel goes, the day of it, what was paid for it. */
export interface Step { line: ReportLine; to?: ParcelState; on?: string; cents?: number; code?: string }
const RANK: Record<ParcelState, number> = { off: -1, made: 0, taken: 1, out: 2, over: 3, back: 4 }
const key = (text: string | undefined) => (text ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
type Here = Pick<World, 'all' | 'one'>
/** `pays`: the money of these lines is here. Without it a file only says how far each one is. */
export function study(here: Here, carrier: string, { rows, paid }: Pick<Read, 'rows' | 'paid'>, today: string, pays: boolean): Step[] {
  const house = here.one('house', 'house') as House | undefined, currency = house?.currency ?? 'GBP', ours = here.all('parcel').filter((one) => one.carrier === carrier && one.state !== 'off'), held = new Map(heldBy(here, today).map((one) => [one.parcel.id, one.left])), till = tillOf(here as World)
  const by = (list: [string, Parcel][]) => { const map = new Map<string, Parcel[]>(); for (const [name, one] of list) if (name) map.set(name, [...(map.get(name) ?? []), one]); return map }
  const codes = by(ours.map((one) => [key(one.code), one])), numbers = by(ours.map((one) => [key(one.number), one])), orders = by(ours.map((one) => [key(here.one('order', one.order)?.number), one]))
  // Their number first, then ours. An order that went out twice has two parcels: then only the last one can be meant, and only when the other is done with.
  const find = ({ code, number }: FileRow): Parcel | undefined => codes.get(key(code))?.[0] ?? numbers.get(key(number))?.[0] ?? numbers.get(key(code))?.[0] ?? (() => { const all = orders.get(key(number)) ?? [], going = all.filter((one) => !one.got && !(one.state === 'over' && !held.get(one.id))); return all.length === 1 ? all[0] : going.length === 1 ? going[0] : undefined })()
  const matched = rows.map((row) => ({ row, parcel: row.broken ? undefined : find(row) })), furthest = new Map<string, FileRow>(), money = new Set<string>()
  for (const { row, parcel } of matched) { if (!parcel || !row.to) continue; const had = furthest.get(parcel.id); if (!had || RANK[row.to] > RANK[had.to!]) furthest.set(parcel.id, row) }
  return matched.map(({ row, parcel }): Step => {
    const order = parcel && here.one('order', parcel.order), base = { row: row.row, name: row.code || row.number || '?', ...(parcel ? { parcel: parcel.id, order: parcel.order, buyerFee: parcel.buyerFee ?? 0 } : {}), ...(row.fee ? { fee: row.fee } : {}) }, no = (why: string): Step => ({ line: { ...base, is: 'refused', why } })
    if (row.broken) return no('broken')
    if (!parcel || !order) return { line: { ...base, is: 'unknown', ...(row.cod === undefined ? {} : { cents: row.cod }) } }
    if (parcel.currency !== currency) return no('currency')
    if (row.odd) return no(row.odd)
    const on = row.on ?? paid ?? today, first = furthest.get(parcel.id), says = first === row ? row.to : undefined
    if (on < bornOn(parcel)) return no('before')
    if (on > today) return no('ahead')
    const code = row.code && !parcel.code && !codes.has(key(row.code)) ? { code: row.code } : {}, cents = pays ? row.cod : undefined
    // Money is only paid for what was handed over: the file says so without the word.
    const wants = says ?? (cents && !first ? 'over' : undefined), to = wants && wants !== parcel.state && mayMove(parcel.state, wants) ? wants : undefined, ends = to ?? parcel.state, moves = { ...(to ? { to, on: row.on ?? (cents && to === 'over' ? on : today) } : {}), ...code }
    if (cents === undefined || (!cents && (!parcel.cod || ends === 'back'))) return { line: { ...base, is: to || code.code ? 'moved' : 'known', ...(row.word && !row.to ? { why: 'word' } : {}) }, ...moves }
    if (money.has(parcel.id)) return no('twice')
    money.add(parcel.id)
    const owes = till.order(order).owes, should = ends !== 'over' ? 0 : to ? parcel.cod : held.get(parcel.id) ?? 0
    if (!owes && !should && ends === 'over' && parcel.cod === cents) return { line: { ...base, cents, should: 0, is: 'known', why: 'paid' }, ...moves }
    const goodsNet = cents - (parcel.buyerFee ?? 0) - (row.fee ?? 0)
    const right = cents === should && cents === parcel.cod && cents === owes && Number.isSafeInteger(goodsNet) && goodsNet > 0 && (row.net === undefined || row.net === cents - (row.fee ?? 0))
    return { line: { ...base, cents, should, is: right ? 'right' : 'differs', ...(right ? { goodsNet } : {}) }, ...moves, ...(right ? { cents } : {}) }
  })
}
