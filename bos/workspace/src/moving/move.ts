// origin: siso build. A whole business comes in from the file of `format.ts`: one walk through it, inside one transaction, while the app is stopped. What
// is written is counted again from the store before it counts, and one đồng of difference takes all of it back. Nothing is made up on the way: a line that
// cannot be brought over says why, and it stays out only when whoever brings it in has named it (`leave`).
//
// Every id here is made from the old one, so the same line is the same thing however often it comes. Beside the workspace stands what came from where and
// how it stood then (`moving_items`): that tells what was changed here since, what was changed there, and what one press has to take back.
import { createHash } from 'node:crypto'
import { billSum } from '../base/bill-sum.ts'
import type { Box } from '../base/box.ts'
import { fold } from '../base/fold.ts'
import { slim } from '../base/merge.ts'
import type { Account, Batch, Bill, Buy, Buyer, Doc, House, Kind, Kinds, Order, Pair, Payment, Person, Role, Row, Supply, SupplyLine, Table, Transit, Trip } from '../base/model.ts'
import { sumOf } from '../base/order-sum.ts'
import type { OpeningDebt } from '../debts/kinds.ts'
import { balances } from '../order-rules/book.ts'
import { standingIn } from '../order-rules/pay.ts'
import { returned, worthOf } from '../order-rules/api.ts'
import { draftOf, knowsNoSuppliers, limitsOf, noSupplierPrices, sound, type Draft } from '../roles/api.ts'
import { writeLog, type Entry } from '../server/chain.ts'
import type { Run } from '../server/sql.ts'
import { pairId } from '../supply/pairs.ts'
import { AREAS, Owed, addTo, checkFile, recordsOf, sameFigures, saidBy, thousandths, type Area, type Figures, type Head, type Line, type SoldLine, type Sums } from './format.ts'
import { LIKE, choiceIn, factIn, historyIn, homesIn, staffAccessIn, type Homes, type Part } from './homes.ts'
import { sayWhy, type About, type Why } from './words.ts'

/** Beside the workspace, never in it: no page gets these. They hold ids and seals, no names and no money of anybody. */
export const MOVING = [
  'CREATE TABLE IF NOT EXISTS moving_items (kind TEXT NOT NULL, id TEXT NOT NULL, source TEXT NOT NULL, area TEXT NOT NULL, old TEXT NOT NULL, seal TEXT NOT NULL, run INTEGER NOT NULL, PRIMARY KEY (kind, id)) WITHOUT ROWID',
  'CREATE INDEX IF NOT EXISTS moving_old ON moving_items (source, area, old)',
  'CREATE TABLE IF NOT EXISTS moving_runs (run INTEGER PRIMARY KEY, source TEXT NOT NULL, made INTEGER NOT NULL, first INTEGER NOT NULL, since INTEGER NOT NULL, until INTEGER NOT NULL, at INTEGER NOT NULL, undone INTEGER, report TEXT NOT NULL)',
  // How a thing stood before a run changed it or took it out (`value`), and how the run left it (`now`).
  'CREATE TABLE IF NOT EXISTS moving_was (run INTEGER NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL, value TEXT NOT NULL, now TEXT, row TEXT, PRIMARY KEY (run, kind, id)) WITHOUT ROWID',
  'CREATE TABLE IF NOT EXISTS moving_left (source TEXT NOT NULL, area TEXT NOT NULL, old TEXT NOT NULL, figures TEXT NOT NULL, run INTEGER NOT NULL, PRIMARY KEY (source, area, old)) WITHOUT ROWID',
  'CREATE TABLE IF NOT EXISTS moving_files (source TEXT NOT NULL, old TEXT NOT NULL, name TEXT NOT NULL, place TEXT NOT NULL, run INTEGER NOT NULL, PRIMARY KEY (source, old)) WITHOUT ROWID',
]
/** `make` comes, `there` is here already, `change` was changed in the old system, `kept` was changed here and not there, `gone` is not in the old system any more, `out` stays out. */
export type Does = 'make' | 'there' | 'change' | 'kept' | 'gone' | 'out'
export interface Out { line: number; area?: Area; id: string; why: Why; words: string; /** Whoever brings it in said that it may stay out. */ named: boolean }
export interface Report {
  dry: boolean; run?: number; source: string; made: number; lines: number; bytes: number; ms: number
  areas: Partial<Record<Area, Record<Does, number>>>; out: Out[]; /** How many stay out: `out` lists the first of them. */ outs: number
  /** What the old system says it all comes to, what stays out of that, and what stands here. */ said: Sums; left: Sums; here: Sums; owed: { said: { theirs: number; ours: number }; here: { theirs: number; ours: number } }
  /** Staff who were here already by their email address. */ known: number; /** Files that lie elsewhere and still have to be fetched. */ fetch: number
  /** Why nothing was written. Empty: all of it is in, or would be. */ stops: string[]
}
export class Refused extends Error { report: Report; constructor(report: Report) { super(report.stops.join('\n')); this.report = report } }
export interface How { dry?: boolean; /** Lines that may stay out: "order/1041". */ leave?: readonly string[]; vi?: boolean; now?: number }
class Bad extends Error { why: Why; about: About; constructor(why: Why, about: About = {}) { super(why); this.why = why; this.about = about } }

/** The step a new product stands at (`goods-way`) is written on it by the server within a minute, with nobody there. A quote inside words is always written \", so this
 *  finds only the mark itself. */
const BY_ITSELF = /,"way":\{"is":"[a-z]+","at":\d+\}/
/** What a record was when we left it, to tell later whether somebody worked on it. What the program writes on it by itself is nobody's work. */
export const sealOf = (text: string): string => createHash('sha256').update(text.replace(BY_ITSELF, '')).digest('base64url').slice(0, 16)
export const markOf = (source: string): string => `mv-${createHash('sha256').update(source).digest('hex').slice(0, 6)}`
const SHORT: Record<Area, string> = { role: 'r', staff: 's', supplier: 'v', file: 'f', product: 'p', offer: 'l', batch: 'b', customer: 'c', order: 'o', invoice: 'i', payment: 'y', debt: 'd', account: 'a', doc: 'k', productNote: 'n', gone: 'x' }
export const newIdOf = (mark: string, area: Area, old: string): string => `${mark}-${SHORT[area]}-${/^[\w.-]{1,60}$/.test(old) ? old : `~${sealOf(old)}`}`
const DAY = /^\d{4}-\d{2}-\d{2}$/, isDay = (said: unknown): said is string => typeof said === 'string' && DAY.test(said) && !Number.isNaN(Date.parse(said)) && new Date(Date.parse(said)).toISOString().startsWith(said)
const STATE = { draft: 'draft', open: 'confirmed', ready: 'ready', done: 'over', cancelled: 'cancelled' } as const
export const MOST_TOLD = 2000
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
/** How a bank transfer names them (`trade/note.ts`): made from the id, so it stays the same each time. */
const payCode = (id: string): string => `C${[...createHash('sha256').update(id).digest().subarray(0, 6)].map((one) => LETTERS[one % LETTERS.length]).join('')}`
const zero = (): Record<Does, number> => ({ make: 0, there: 0, change: 0, kept: 0, gone: 0, out: 0 })
export const first = (run: Run, sql: string, ...given: (string | number)[]) => { for (const one of run(sql, ...given)) return one; return undefined }
export const hasMoving = (run: Run): boolean => !!first(run, "SELECT 1 AS n FROM sqlite_master WHERE type = 'table' AND name = 'moving_items'")
export const read = <K extends Kind>(run: Run, kind: K): Kinds[K][] => [...run('SELECT kind, value FROM items WHERE kind = ?', kind)].map((one) => JSON.parse(String(one.value)) as Kinds[K])

/** What something here comes to, counted by the app's own sums. The same words as `saidBy`. */
export function hereBy(area: string, kind: string, value: unknown, homes: Homes, digits: number): Figures | undefined {
  const cents = (said: unknown) => (typeof said === 'number' ? Math.round(said * 10 ** digits) : 0)
  if (kind === 'row') { if (area !== 'product') return { n: 1 }; const { values } = value as Row, at = homes.at.goods; return { n: 1, price: cents(values[at.price!]), cost: cents(values[at.cost!]) } }
  if (kind === 'buyer') return { contacts: (value as Buyer).people?.length ?? 0 }
  if (kind === 'supply') { const { lines } = value as Supply; return { n: lines.length, price: lines.reduce((sum, one) => sum + (one.price ?? 0), 0) } }
  if (kind === 'batch') return { n: 1 }
  if (kind === 'trip') { const one = value as Trip; return { thousandths: thousandths(one.n) } }
  if (kind === 'order') { const one = value as Order; return { n: 1, total: sumOf(one).all, returned: returned(one).all } }
  if (kind === 'bill') return { n: 1, total: billSum(value as Bill).all }
  if (kind === 'payment') { const one = value as Payment; return { n: 1, in: one.dir === 'in' ? one.amount : 0, back: one.dir === 'back' ? one.amount : 0 } }
  if (kind === 'openingDebt') return { n: 1, theirs: (value as OpeningDebt).cents, ours: 0 }
  if (kind === 'buy') return { n: 1, theirs: 0, ours: (value as Buy).extra ?? 0 }
  if (kind === 'house') { const { book } = value as House; return { n: 0, cash: book?.cash ?? 0, bank: book?.bank ?? 0 } }
  if (kind === 'doc') {
    const one = value as Doc
    if (area === 'productNote') return { n: 1, votes: Object.keys(one.selling?.votes ?? {}).length }
    return { n: 1, spaces: one.space ? 1 : 0, pages: one.space ? 0 : 1, reads: one.readsCount ?? Object.keys(one.seen ?? {}).length }
  }
  if (kind === 'account' || kind === 'person' || kind === 'role') return { n: 1 }
  return undefined
}
const worthIn = ({ cents, total }: Batch, left = 0): number => total ?? Math.round((cents ?? 0) * left)
/** How something was when it came, whatever became of it here since. */
function asCame(run: Run, kind: string, id: string): unknown {
  const said = first(run, 'SELECT now FROM moving_was WHERE kind = ? AND id = ? AND now IS NOT NULL ORDER BY run DESC LIMIT 1', kind, id)?.now ?? first(run, 'SELECT now FROM log WHERE kind = ? AND item = ? AND was IS NULL ORDER BY n DESC LIMIT 1', kind, id)?.now
  return typeof said === 'string' ? JSON.parse(said) : undefined
}
/** Writes things into the store and what was done into the history, some hundred at a time. */
export function pen(run: Run, { mark, number, seat, now, dry = false }: { mark: string; number: number; seat: string; now: number; dry?: boolean }) {
  let n = Number(first(run, 'SELECT MAX(n) AS n FROM log')?.n ?? 0), waits: Entry[] = []
  const flush = () => { writeLog(run, waits); waits = [] }
  const store = (kind: Kind, id: string, was: string | null, text: string | null) => {
    if (dry) return
    const before = was === null ? null : JSON.parse(was), after = text === null ? null : JSON.parse(text), part = was === null || text === null ? { was: before, now: after } : slim(before, after); n += 1
    waits.push({ n, id: `${mark}.${number}.${n}`, kind, item: id, who: seat, at: now, was: was === null ? null : text === null ? was : JSON.stringify(part.was), now: text === null ? null : was === null ? text : JSON.stringify(part.now) })
    if (text === null) run('DELETE FROM items WHERE kind = ? AND id = ?', kind, id); else run('INSERT INTO items (kind, id, value) VALUES (?, ?, ?) ON CONFLICT (kind, id) DO UPDATE SET value = excluded.value', kind, id, text)
    if (waits.length >= 500) flush()
  }
  return { store, flush, last: () => n }
}
/** The app counts again what it had put aside: these are the sums it keeps between two starts. */
export const countAgain = (run: Run): void => { if (first(run, "SELECT 1 AS n FROM sqlite_master WHERE type = 'table' AND name = 'items_index_state'")) run("DELETE FROM items_index_state WHERE key IN ('counts', 'overview_daily', 'placed_order')") }
interface Item { kind: Kind; id: string; whole: object }

/** Walks through the file and writes what it says, inside the transaction of whoever calls it. Throws `Refused` when nothing may be written. */
export function bring(run: Run, path: string, { dry = false, leave = [], vi = false, now = Date.now() }: How = {}): Report {
  const began = performance.now(), { head, tail, bytes, lines } = checkFile(path), { source, digits } = head, mark = markOf(source), named = new Set(leave)
  const report: Report = { dry, source, made: head.made, lines, bytes, ms: 0, areas: {}, out: [], outs: 0, said: tail.now, left: {}, here: {}, owed: { said: tail.owed, here: { theirs: 0, ours: 0 } }, known: 0, fetch: 0, stops: [] }
  const say = (en: string, viet: string) => (vi ? viet : en), stop = (en: string, viet: string) => { report.stops.push(say(en, viet)) }, refuse = (): never => { report.ms = Math.round(performance.now() - began); throw new Refused(report) }
  const house = read(run, 'house')[0]
  if (!house) { stop('There is no business here yet. Start the app once, then bring this in.', 'Ở đây chưa có doanh nghiệp nào. Hãy mở ứng dụng một lần rồi chuyển vào.'); return refuse() }
  if (house.currency !== head.currency) { stop(`This business counts in ${house.currency} and the file in ${head.currency}. Set the currency first.`, `Doanh nghiệp này dùng ${house.currency}, còn tệp dùng ${head.currency}. Hãy chọn đúng loại tiền trước.`); return refuse() }
  const persons = read(run, 'person'), seat = persons.find((one) => one.id === house.me)?.id ?? persons.find((one) => one.access === 'owner')!.id, tables = read(run, 'table')
  if (!dry) for (const sql of MOVING) run(sql)
  const again = hasMoving(run) && !!first(run, 'SELECT 1 AS n FROM moving_items WHERE source = ? LIMIT 1', source), had = again ? first(run, 'SELECT first, made FROM moving_runs WHERE source = ? AND undone IS NULL ORDER BY run DESC LIMIT 1', source) : undefined
  // One moment for whatever has no time of its own. It is that of the first file, or each later one would change everything.
  const since = Number(had?.first ?? head.made), on = new Date(since).toISOString().slice(0, 10)
  if (had && head.made < Number(had.made)) stop('A newer file from this system was brought in already.', 'Đã chuyển vào một tệp mới hơn từ hệ thống này.')
  if (head.kind === 'changes' && !had) stop('This file holds only changes, and nothing of this system is here yet. Bring in the whole file first.', 'Tệp này chỉ có phần thay đổi mà ở đây chưa có dữ liệu nào từ hệ thống đó. Hãy chuyển tệp đầy đủ trước.')
  else if (head.kind === 'changes' && head.after !== Number(had!.made)) stop('A file of changes is missing between the last one and this one.', 'Thiếu một tệp thay đổi giữa lần trước và lần này.')
  if (report.stops.length) return refuse()

  const number = hasMoving(run) ? Number(first(run, 'SELECT MAX(run) AS n FROM moving_runs')?.n ?? 0) + 1 : 1, start = Number(first(run, 'SELECT MAX(n) AS n FROM log')?.n ?? 0)
  const { store, flush, last } = pen(run, { mark, number, seat, now, dry })
  const keepWas = (kind: Kind, id: string, was: string, text: string | null, row: unknown) => { if (!dry) run('INSERT INTO moving_was (run, kind, id, value, now, row) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (run, kind, id) DO UPDATE SET now = excluded.now', number, kind, id, was, text, row ? JSON.stringify(row) : null) }
  const stored = (kind: string, id: string) => { const one = first(run, 'SELECT value FROM items WHERE kind = ? AND id = ?', kind, id); return one ? String(one.value) : undefined }
  const ledger = (kind: string, id: string) => (again ? first(run, 'SELECT * FROM moving_items WHERE kind = ? AND id = ?', kind, id) : undefined)
  const note = (kind: string, id: string, area: string, old: string, seal: string) => { if (!dry) run('INSERT INTO moving_items (kind, id, source, area, old, seal, run) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (kind, id) DO UPDATE SET seal = excluded.seal', kind, id, source, area, old, seal, number) }
  /** What has to be done about one thing. A thing taken out here on purpose is not brought back. */
  const weigh = (kind: Kind, id: string, text: string): { does: Does; was?: string; led?: Record<string, unknown> } => {
    if (!again) return { does: 'make' }
    const was = stored(kind, id), led = ledger(kind, id), seal = sealOf(text)
    if (!led) return was === undefined ? { does: 'make' } : { does: 'there', was }
    if (was !== undefined && was === text) return { does: 'there', was, led }
    const here = was === undefined || sealOf(was) !== led.seal
    if (led.seal === seal) return { does: here ? 'kept' : 'there', ...(was === undefined ? {} : { was }), led }
    if (here) throw new Bad('both')
    return { does: 'change', was: was!, led }
  }
  const owed = new Owed(), sums: Sums = {}, count = (area: Area, does: Does, many = 1) => { (report.areas[area] ??= zero())[does] += many }
  const comesTo = (into: Sums, area: Area, items: readonly { kind: string; whole: unknown }[], sign: 1 | -1 = 1) => {
    for (const { kind, whole } of items) {
      const figures = hereBy(area, kind, whole, homes, digits); if (figures) addTo(into, area, figures, sign)
      if (kind === 'batch') addTo(into, area, { worth: worthIn(whole as Batch, (items.find((one) => one.kind === 'trip')?.whole as Trip | undefined)?.n) }, sign)
    }
  }
  const settle = (area: Area, old: string, items: readonly Item[]): Does => {
    const all = items.map((one) => ({ ...one, text: JSON.stringify(one.whole) })).map((one) => ({ ...one, ...weigh(one.kind, one.id, one.text) }))
    // Something may have been part of it before and is not any more: a customer who is no firm now.
    if (again) for (const one of run('SELECT * FROM moving_items WHERE source = ? AND area = ? AND old = ?', source, area, old)) if (one.seal && !items.some((each) => each.kind === one.kind && each.id === one.id)) takeOut(one)
    for (const one of all) {
      if (one.does === 'make') store(one.kind, one.id, null, one.text)
      else if (one.does === 'change') { keepWas(one.kind, one.id, one.was!, one.text, one.led); store(one.kind, one.id, one.was!, one.text) }
      if (one.does === 'make' || one.does === 'change') note(one.kind, one.id, area, old, sealOf(one.text))
    }
    comesTo(sums, area, items)
    return (['change', 'make', 'kept', 'there'] as const).find((does) => all.some((one) => one.does === does)) ?? 'there'
  }
  const takeOut = (led: Record<string, unknown>) => { const kind = String(led.kind) as Kind, id = String(led.id), was = stored(kind, id); if (was !== undefined) { if (sealOf(was) !== led.seal) throw new Bad('both'); keepWas(kind, id, was, null, led); store(kind, id, was, null) } if (!dry) run('DELETE FROM moving_items WHERE kind = ? AND id = ?', kind, id) }

  const homes = homesIn(tables, mark, house.lang === 'vi', seat, since), known = new Map<Area, Set<string>>(AREAS.map((area) => [area, new Set()])), fails = new Set<string>(), staff = new Map<string, string>(), mails = new Map(persons.filter((one) => one.email && !one.agent).map((one) => [one.email.toLowerCase(), one])), pictures = new Map<string, string>()
  const codes = new Map<string, string>(), pays = new Map<string, Payment>(), turned = new Set<string>(), book = { days: new Set<string>(), cash: 0, bank: 0, boxes: 0, any: false }
  if (tables.some((one) => one.id === homes.goods.id)) for (const one of run("SELECT kind, id, value FROM items WHERE kind = 'row' AND json_extract(value, '$.table') = ?", homes.goods.id)) { const code = fold(String((JSON.parse(String(one.value)) as Row).values[homes.at.goods.code!] ?? '')).trim(); if (code) codes.set(code, String(one.id)) }
  let order = again ? Number(first(run, "SELECT COUNT(*) AS n FROM moving_items WHERE kind = 'row'")?.n ?? 0) : 0

  const idOf = (area: Area, old: string) => newIdOf(mark, area, old)
  /** As people there write it: 1,099.99 or 1.099,99, and no coins where a coin is the smallest there is. */ const coin = (n: number) => (n / 10 ** head.digits).toLocaleString(vi ? 'vi-VN' : 'en-GB', { minimumFractionDigits: head.digits, maximumFractionDigits: head.digits })
  const isKnown = (area: Area, old: string) => known.get(area)!.has(old) || (head.kind === 'changes' && !fails.has(`${area}/${old}`) && (area === 'file' ? !!first(run, 'SELECT 1 AS n FROM moving_files WHERE source = ? AND old = ?', source, old) : !!first(run, 'SELECT 1 AS n FROM moving_items WHERE source = ? AND area = ? AND old = ?', source, area, old)))
  const ref = (area: Area, old: string): string => { if (isKnown(area, old)) return idOf(area, old); throw new Bad(fails.has(`${area}/${old}`) ? 'left' : 'missing', { area, a: old }) }
  const roles = new Map<string, string>(), roleOf = (old: string): string => { const made = ref('role', old); return roles.get(old) ?? (head.kind === 'changes' && !known.get('role')!.has(old) ? String(first(run, "SELECT id FROM moving_items WHERE source = ? AND area = 'role' AND old = ? LIMIT 1", source, old)?.id ?? made) : made) }
  const by = (old: string | undefined): string => { if (!old) return seat; const id = staff.get(old) ?? (head.kind === 'changes' ? first(run, "SELECT id FROM moving_items WHERE source = ? AND area = 'staff' AND old = ? LIMIT 1", source, old)?.id : undefined); if (!id) throw new Bad(fails.has(`staff/${old}`) ? 'left' : 'missing', { area: 'staff', a: old }); return String(id) }
  const text = (said: unknown): string => (typeof said === 'string' ? said.trim() : ''), name = (said: unknown): string => { const one = text(said); if (!one) throw new Bad('name'); return one }
  const cents = (said: unknown, what: string): number => { if (!Number.isSafeInteger(said) || (said as number) < 0) throw new Bad('money', { what }); return said as number }, may = (said: unknown, what: string) => (said === undefined || said === null ? undefined : cents(said, what))
  const day = (said: unknown, what: string): string => { if (!isDay(said)) throw new Bad('day', { what }); return said }, hour = (said: unknown, what: string): number => { if (!Number.isSafeInteger(said) || (said as number) <= 0) throw new Bad('day', { what }); return said as number }
  const major = (said: number | undefined) => (said === undefined ? undefined : said / 10 ** digits)
  const rowIn = (part: Part, area: Area, old: string, at: number, said: Record<string, unknown>, more: Partial<Row> = {}): Row => {
    const id = idOf(area, old), had = again ? stored('row', id) : undefined, table = homes[part], values: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(said)) if (value !== undefined && value !== '') values[homes.at[part][key] ?? key] = value
    return { id, table: table.id, order: had ? (JSON.parse(had) as Row).order : ++order, values, by: seat, at, made: at, ...more } as Row
  }
  const sold = (all: readonly SoldLine[], tax: string): Order['lines'] => {
    if (!Array.isArray(all) || !all.length) throw new Bad('lines'); const seen = new Set<string>()
    return all.map((one) => { if (!text(one.words) || !one.id || seen.has(one.id) || typeof one.count !== 'number' || !Number.isFinite(one.count) || one.count <= 0) throw new Bad('lines'); seen.add(one.id); const off = may(one.off, 'off'), cost = may(one.cost, 'cost'); return { id: String(one.id), words: text(one.words), count: one.count, price: cents(one.price, 'price'), ...(cost === undefined ? {} : { cost }), ...(off ? { off: { cents: off } } : {}), tax: one.tax ?? tax, ...(one.product ? { stock: ref('product', one.product) } : {}) } })
  }
  const whom = (one: { customer?: string; who?: string }) => ({ who: text(one.who), ...(one.customer ? { row: ref('customer', one.customer) } : {}) })
  const offers = new Map<string, SupplyLine[]>(), offered = new Map<string, Set<string>>(), paired: { old: string; pair: Pair }[] = [], pairs = new Set<string>()
  const ordersById = new Map<string, Order>(), transitBills: { old: string; bill: Bill }[] = []
  const safePart = (old: string) => (/^[\w.-]{1,60}$/.test(old) ? old : `~${sealOf(old)}`)
  const transitEnd = () => {
    const allPays = new Map<string, Payment>()
    for (const [id, pay] of pays) allPays.set(id, pay)
    if (again && transitBills.length) for (const one of run("SELECT value FROM items WHERE kind = 'payment'")) { const pay = JSON.parse(String(one.value)) as Payment; if (!allPays.has(pay.id)) allPays.set(pay.id, pay) }
    const paysByOrder = new Map<string, Payment[]>(), paysByBill = new Map<string, Payment[]>()
    for (const pay of allPays.values()) {
      if (pay.order) { const list = paysByOrder.get(pay.order) ?? []; list.push(pay); paysByOrder.set(pay.order, list) }
      if (pay.bill) { const list = paysByBill.get(pay.bill) ?? []; list.push(pay); paysByBill.set(pay.bill, list) }
    }
    const seen = new Set<string>()
    for (const { old, bill } of transitBills) {
      if (bill.state === 'void' || bill.state === 'draft') continue
      const order = bill.order ? ordersById.get(bill.order) ?? (stored('order', bill.order) ? JSON.parse(stored('order', bill.order)!) as Order : undefined) : undefined
      const worth = order ? worthOf(order) : billSum(bill).all
      const matched = new Map<string, Payment>()
      for (const pay of paysByBill.get(bill.id) ?? []) matched.set(pay.id, pay)
      if (bill.order) for (const pay of paysByOrder.get(bill.order) ?? []) matched.set(pay.id, pay)
      const standing = standingIn([...matched.values()])
      const paid = standing.reduce((s, p) => s + (p.dir === 'in' ? p.amount : -p.amount), 0)
      const open = Math.max(0, worth - paid)
      if (!open) continue
      const before = standing.map((p) => p.id).sort(), cod = bill.payMethod === 'cod' && !bill.reconciled
      const key = `*transit:${old}`, items: Item[] = []
      if (cod) {
        const tid = `${mark}-t-cod-${safePart(old)}`
        items.push({ kind: 'transit', id: tid, whole: { id: tid, how: 'carrier', cents: open, currency: head.currency, ...(bill.order ? { order: bill.order } : {}), bill: bill.id, ...(bill.carrier ? { holder: bill.carrier } : {}), on: bill.sent, ...(before.length ? { before } : {}), by: seat, at: bill.at } satisfies Transit })
      } else if (bill.awaitedTransfer && bill.awaitedTransfer > 0) {
        const tid = `${mark}-t-ck-${safePart(old)}`
        items.push({ kind: 'transit', id: tid, whole: { id: tid, how: 'transfer', cents: Math.min(bill.awaitedTransfer, open), currency: head.currency, ...(bill.order ? { order: bill.order } : {}), bill: bill.id, on: bill.sent, ...(before.length ? { before } : {}), by: seat, at: bill.at } satisfies Transit })
      }
      if (items.length) { seen.add(key); settle('invoice', key, items) }
    }
    if (again && head.kind === 'whole') {
      for (const led of [...run("SELECT * FROM moving_items WHERE source = ? AND area = 'invoice' AND kind = 'transit' AND old LIKE '*transit:%'", source)]) {
        if (!seen.has(String(led.old))) takeOut(led)
      }
    }
  }
  const nameHere = (old: string) => String((JSON.parse(stored('row', idOf('supplier', old)) ?? '{"values":{}}') as Row).values[homes.at.makers.name!] ?? old)
  const offersEnd = () => {
    for (const [old, all] of offers) { const seller = idOf('supplier', old), id = `${mark}-l-${sealOf(old)}`, had = again ? stored('supply', id) : undefined, before = new Map(had ? (JSON.parse(had) as Supply).lines.map((one) => [one.code, JSON.stringify(one)]) : []); for (const one of all) { const was = before.get(one.code); count('offer', was === undefined ? 'make' : was === JSON.stringify(one) ? 'there' : 'change') } settle('offer', `*${old}`, [{ kind: 'supply', id, whole: { id, name: makers.get(old) ?? nameHere(old), seller, way: 'file', currency: head.currency, lines: all, read: since, reads: [], changes: [], by: seat, at: since } satisfies Supply }]) }
    for (const { old, pair } of paired) settle('offer', old, [{ kind: 'pair', id: pair.id, whole: pair }]); offers.clear(); paired.length = 0
  }
  const asHere = (tables: readonly Table[]) => { const all = (kind: Kind) => (kind === 'table' ? tables : [...run('SELECT value FROM items WHERE kind = ?', kind)].map((each) => JSON.parse(String(each.value)))); return { all, one: (kind: Kind, one: string) => all(kind).find((each) => each.id === one) } as unknown as Box }
  /** The roles here that see what the goods cost: they alone read what was paid for them. */
  const costRoles = () => { const ours = [homes.goods, homes.people, homes.makers], box = asHere([...tables.filter((each) => !ours.some((one) => one.id === each.id)), ...ours]); return box.all('role').map((one) => one.id).filter((role) => !noSupplierPrices(box, limitsOf(box, { id: `${mark}-any`, name: '', role: '', team: '', email: '', access: 'member', roles: [role] }))) }
  let ownSales = false
  const makers = new Map<string, string>(), names = new Map<string, string>()

  function take(one: Line): Does | undefined {
    const { area } = one, old = one.id, id = idOf(area, old)
    switch (one.area) {
      case 'role': {
        const there = text(one.here); if (there && !/^[\w.-]{1,60}$/.test(there)) throw new Bad('id'); if (there && [...roles.values()].includes(there)) throw new Bad('twice', { what: say('role', 'vai trò') })
        const at = there || id, led = there ? ledger('role', at) : undefined; if (there) roles.set(old, there)
        const { daily } = one.rights ?? {}; if (daily !== undefined && !(Array.isArray(daily) && daily.length <= 7 && daily.every((each) => typeof each === 'string' && !!each))) throw new Bad('rights')
        // Only the first time: what an owner puts away here afterwards does not come back.
        if (one.ownSales && !(led ?? ledger('role', at))) ownSales = true
        if (there && !led?.seal && stored('role', at) !== undefined) {
          const was = stored('role', at)!, has = JSON.parse(was) as Role; if (!led && daily?.length && !has.daily?.length) { const now = JSON.stringify({ ...has, daily }); keepWas('role', at, was, now, undefined); store('role', at, was, now) }
          if (!led) note('role', at, area, old, ''); addTo(sums, area, { n: 1 }); return 'there'
        }
        const like = one.like && LIKE.includes(one.like) ? one.like : undefined, world = { all: () => [...tables.filter((each) => ![homes.goods.id, homes.people.id, homes.makers.id].includes(each.id)), homes.goods, homes.people, homes.makers] } as unknown as Pick<Box, 'all'>
        const given = Object.fromEntries((['opens', 'icon', 'parts', 'rest', 'cuts', 'hideSuppliers', 'deputy', 'daily', 'onOrders', 'keepsAccounts', 'noSaleBuys', 'rivals'] as const).flatMap((key) => (one.rights?.[key] === undefined ? [] : [[key, one.rights[key]]]))) as Partial<Draft>, { builds, gives, ...from }: Draft = like ? draftOf(world, like, house!.lang === 'vi') : { name: '', icon: 'Users', opens: [], parts: {}, tables: {} }
        const lots = Object.entries(one.rights?.tables ?? {}).map(([of, lot]) => { const part = ({ product: 'goods', customer: 'people', supplier: 'makers' } as Record<string, Part>)[of]; if (!part) throw new Bad('rights'); return [homes[part].id, { ...lot, ...(lot.columns ? { columns: Object.fromEntries(Object.entries(lot.columns).map(([name, can]) => { const field = homes.at[part][name]; if (!field) throw new Bad('rights'); return [field, can] })) } : {}) }] as const })
        const role: Role = { ...from, ...(one.rights ? {} : { ...(builds ? { builds } : {}), ...(gives ? { gives } : {}) }), ...given, tables: { ...from.tables, ...Object.fromEntries(lots) }, name: name(one.name), id: at, order: 100 + known.get('role')!.size, by: seat, at: since }
        if (!sound(role)) throw new Bad('rights')
        return settle(area, old, [{ kind: 'role', id: at, whole: role }])
      }
      case 'staff': {
        // As the server will answer them once this is in: by the people, the roles and the tables as they stand now.
        const blindTo = (who: Person) => knowsNoSuppliers(asHere(tables), who)
        const mail = text(one.email).toLowerCase(), there = mail ? mails.get(mail) : undefined; if (mail && !/^[^@\s]+@[^@\s]+$/.test(mail)) throw new Bad('mail', { a: name(one.name) })
        // Somebody who works here already stays as they are, and nobody becomes an owner by a file.
        if (there && there.id !== id) { staff.set(old, there.id); if (!ledger('person', there.id)) note('person', there.id, area, old, ''); if ((one.noSuppliers && !blindTo(there)) || (one.noCost && !noSupplierPrices(asHere(tables), limitsOf(asHere(tables), there)))) throw new Bad('marked', { a: name(one.name) }); report.known += 1; addTo(sums, area, { n: 1 }); return 'there' }
        const role = one.role ? roleOf(one.role) : `${mark}-r-none`, also = (one.also ?? []).map(roleOf)
        if (!one.role && !known.get('role')!.has('*none')) { known.get('role')!.add('*none'); settle('role', '*none', [{ kind: 'role', id: role, whole: { id: role, name: say('No role yet', 'Chưa có vai trò'), icon: 'Users', order: 199, opens: [], parts: {}, tables: {}, by: seat, at: since } satisfies Role }]); addTo(sums, 'role', { n: -1 }) }
        const exception = staffAccessIn(homes, one)
        const person: Person = { id, name: name(one.name), role: text(one.title), team: '', email: mail, access: 'member', roles: [...new Set([role, ...also])], ...(text(one.phone) ? { phone: text(one.phone) } : {}), ...(one.since ? { since: day(one.since, 'since') } : {}), ...(one.left ? { left: Date.parse(day(one.left, 'left')) } : {}), ...(exception ? { exception } : {}) }
        const does = settle(area, old, [{ kind: 'person', id, whole: person }]); staff.set(old, id); if (mail) mails.set(mail, person); return does
      }
      case 'supplier': { makers.set(old, name(one.name)); names.set(id, name(one.name)); return settle(area, old, [{ kind: 'row', id, whole: rowIn('makers', area, old, one.at ?? since, { name: name(one.name), email: text(one.email), phone: text(one.phone), town: text(one.town), address: text(one.address), note: text(one.note), ...(text(one.history) ? { [historyIn(homes, mark, house!.lang === 'vi', costRoles)]: text(one.history) } : {}) }) }]) }
      case 'file': {
        const where = text(one.where); if (!where) throw new Bad('where'); const web = /^https:\/\//.test(where); if (web) pictures.set(old, where); else report.fetch += 1
        const had = again ? first(run, 'SELECT name, place FROM moving_files WHERE source = ? AND old = ?', source, old) : undefined, does: Does = !had ? 'make' : had.name === text(one.name) && had.place === where ? 'there' : 'change'
        if (!dry && does !== 'there') run('INSERT INTO moving_files (source, old, name, place, run) VALUES (?, ?, ?, ?, ?) ON CONFLICT (source, old) DO UPDATE SET name = excluded.name, place = excluded.place', source, old, text(one.name), where, number)
        addTo(sums, area, { n: 1 }); return does
      }
      case 'product': {
        const title = name(one.name), code = text(one.code), key = fold(code).trim(), other = key ? codes.get(key) : undefined; if (other && other !== id) throw new Bad(other.startsWith(`${mark}-`) ? 'code' : 'taken', { a: code, b: other.slice(mark.length + 3) })
        const price = may(one.price, 'price'), photos = (one.photos ?? []).flatMap((each) => { ref('file', each); const at = pictures.get(each) ?? (head.kind === 'changes' ? String(first(run, 'SELECT place FROM moving_files WHERE source = ? AND old = ?', source, each)?.place ?? '') : ''); return at.startsWith('https://') ? [at] : [] })
        const values: Record<string, unknown> = { name: title, code, brand: text(one.brand), group: text(one.group) ? choiceIn(homes, mark, text(one.group)) : undefined, price: major(price), was: major(may(one.was, 'was')), cost: major(may(one.cost, 'cost')), from: one.supplier ? ref('supplier', one.supplier) : undefined, about: text(one.about), picture: photos.length ? photos : undefined, online: one.online && price !== undefined && photos.length ? true : undefined }
        for (const [fact, said] of Object.entries(one.specs ?? {})) if (text(fact) && text(said)) values[factIn(homes, mark, text(fact))] = text(said)
        const does = settle(area, old, [{ kind: 'row', id, whole: rowIn('goods', area, old, one.at ?? since, values, { lots: { by: 'first', at: since, on } }) }]); if (key) codes.set(key, id); return does
      }
      case 'offer': {
        const seller = ref('supplier', one.supplier), code = text(one.code); if (!code) throw new Bad('name'); const seen = offered.get(one.supplier) ?? new Set<string>(); offered.set(one.supplier, seen); if (seen.has(code.toUpperCase())) throw new Bad('twice', { what: say('code', 'mã') })
        const price = may(one.price, 'price'), row = one.product ? ref('product', one.product) : undefined; if (one.left !== undefined && !(Number.isFinite(one.left) && one.left >= 0)) throw new Bad('number', { what: 'left' }); seen.add(code.toUpperCase())
        const all = offers.get(one.supplier) ?? []; offers.set(one.supplier, all); all.push({ code, name: name(one.name), ...(text(one.brand) ? { brand: text(one.brand) } : {}), ...(price === undefined ? {} : { price }), ...(one.left === undefined ? {} : { left: one.left }) })
        if (row) { const pair = pairId(seller, code); pairs.add(old); paired.push({ old, pair: { id: pair, seller, code, steps: [{ id: `${pair}-s`, to: 'held', row, by: seat, at: since, how: 'code' }], by: seat, at: since } }) }
        return undefined
      }
      case 'batch': {
        const row = ref('product', one.product), left = Math.round(one.left * 1000) / 1000; if (!Number.isFinite(left) || left < 0) throw new Bad('number', { what: 'left' })
        const cost = may(one.cost, 'cost'), worth = may(one.worth, 'worth'), code = text(one.code)
        const batch: Batch = { id, row, code, came: day(one.day, 'day'), ...(one.until ? { until: day(one.until, 'until') } : {}), ...(one.supplier ? { from: ref('supplier', one.supplier) } : {}), ...(cost === undefined ? {} : { cents: cost }), ...(worth === undefined ? {} : { total: worth }), ...(code ? {} : { first: true }), by: seat, at: since }
        return settle(area, old, [{ kind: 'batch', id, whole: batch }, ...(left ? [{ kind: 'trip' as const, id: `${id}-in`, whole: { id: `${id}-in`, row, batch: id, do: 'in', n: left, on, at: since, by: seat } satisfies Trip }] : [])])
      }
      case 'customer': {
        names.set(id, name(one.name))
        const row = rowIn('people', area, old, one.at ?? since, { name: name(one.name), email: text(one.email), phone: text(one.phone), town: text(one.town), address: text(one.address), note: text(one.note) }), items: Item[] = [{ kind: 'row', id, whole: row }]
        const seller = one.supplier ? ref('supplier', one.supplier) : undefined; const pointsHistory = one.pointsHistory?.length ? one.pointsHistory.map((p) => ({ id: String(p.id), why: p.why, points: p.points, at: hour(p.at, 'pointsHistory'), number: text(p.number) || String(p.id), ...(p.of ? { of: idOf('order', p.of) } : {}) })) : undefined; if (one.is || one.firm || one.contacts?.length || seller || pointsHistory?.length) items.push({ kind: 'buyer', id, whole: { id, code: payCode(id), ...(seller ? { seller } : {}), ...(one.is ? { is: one.is } : {}), ...(one.firm ? { firm: { name: text(one.firm.name), tax: text(one.firm.tax), place: text(one.firm.place) } } : {}), ...(one.contacts?.length ? { people: one.contacts.map((each) => { if (!Number.isSafeInteger(each.yes) || each.yes <= 0) throw new Bad('yes', { a: text(each.name) }); return { id: String(each.id), name: name(each.name), ...(text(each.does) ? { does: text(each.does) } : {}), ...(text(each.phone) ? { phone: text(each.phone) } : {}), ...(text(each.email) ? { email: text(each.email) } : {}), ...(each.main ? { main: true as const } : {}), yes: each.yes } }) } : {}), ...(pointsHistory?.length ? { pointsHistory } : {}), by: seat, at: since } satisfies Buyer })
        return settle(area, old, items)
      }
      case 'order': {
        const at = hour(one.at, 'at'), who = by(one.by), state = Object.hasOwn(STATE, one.state) ? STATE[one.state] : undefined; if (!state) throw new Bad('state', { a: String(one.state) })
        const off = may(one.off, 'off'), row = whom(one), path = state === 'over' ? ['confirmed', 'over'] as const : state === 'ready' ? ['confirmed', 'ready'] as const : state === 'draft' ? [] : [state]
        const whole: Order = { id, number: text(one.number) || old, ...row, lines: sold(one.lines, '0'), ...(off ? { off: { cents: off } } : {}), ...(one.taxIn ? { taxIn: true } : {}), currency: head.currency, state, steps: path.map((to, k) => ({ id: `${id}-s${k}`, to, by: who, at })), ...(one.day ? { day: day(one.day, 'day') } : {}), ...(text(one.note) ? { note: text(one.note) } : {}), ...(one.returns?.length ? { back: one.returns.map((each) => ({ id: `${id}-b-${each.id}`, by: who, at: hour(each.at, 'returns'), ...(text(each.why) ? { why: text(each.why) } : {}), lines: each.lines.map(({ line, count }) => ({ line, count })) })) } : {}), ...(text(one.channel) ? { channel: text(one.channel) } : {}), ...(text(one.place) ? { place: text(one.place) } : {}), by: who, at }
        const back = new Map<string, number>(); for (const each of whole.back ?? []) for (const { line, count } of each.lines) back.set(line, (back.get(line) ?? 0) + count); for (const [line, count] of back) { const of = whole.lines.find((each) => each.id === line); if (!of || !(count > 0) || count > of.count + 1e-9) throw new Bad('back') }
        const all = sumOf(whole).all, came = returned(whole).all; if (all !== cents(one.total, 'total')) throw new Bad('total', { a: coin(one.total), b: coin(all) }); if (came !== (may(one.returned, 'returned') ?? 0)) throw new Bad('returned', { a: coin(one.returned ?? 0), b: coin(came) })
        const does = settle(area, old, [{ kind: 'order', id, whole }]); ordersById.set(id, whole); if (dry) owed.order(id, worthOf(whole), state === 'over'); return does
      }
      case 'invoice': {
        const at = hour(one.at, 'at'), who = by(one.by), off = may(one.off, 'off'), of = one.order ? ref('order', one.order) : undefined; if (!['draft', 'sent', 'paid', 'void'].includes(one.state)) throw new Bad('state', { a: String(one.state) })
        const awaited = may(one.awaitedTransfer, 'awaitedTransfer')
        const whole: Bill = { id, way: 'in', number: text(one.number) || old, ...whom(one), lines: sold(one.lines, '0'), tax: '0', ...(one.taxIn ? { taxIn: true } : {}), ...(off ? { off: { cents: off } } : {}), ...(of ? { order: of } : {}), currency: head.currency, sent: day(one.sent, 'sent'), due: day(one.due, 'due'), state: one.state, ...(one.state === 'paid' ? { paid: day(one.paid ?? one.sent, 'paid') } : {}), ...(text(one.payMethod) ? { payMethod: text(one.payMethod) } : {}), ...(typeof one.reconciled === 'boolean' ? { reconciled: one.reconciled } : {}), ...(text(one.carrier) ? { carrier: text(one.carrier) } : {}), ...(awaited ? { awaitedTransfer: awaited } : {}), by: who, at }
        const all = billSum(whole).all; if (all !== cents(one.total, 'total')) throw new Bad('total', { a: coin(one.total), b: coin(all) })
        const does = settle(area, old, [{ kind: 'bill', id, whole }]); if ((whole.payMethod === 'cod' && !whole.reconciled) || (whole.awaitedTransfer && whole.awaitedTransfer > 0)) transitBills.push({ old, bill: whole }); if (dry) owed.invoice(id, of, all, { paid: one.state === 'paid', counts: one.state === 'sent' || one.state === 'paid' }); return does
      }
      case 'payment': {
        const at = hour(one.at, 'at'), who = by(one.by), of = one.order ? ref('order', one.order) : undefined, bill = one.invoice ? ref('invoice', one.invoice) : undefined, turns = one.turns ? ref('payment', one.turns) : undefined; if (!of && !bill) throw new Bad('pays')
        const whole: Payment = { id, dir: one.dir, way: one.way, for: one.for ?? 'part', amount: cents(one.amount, 'amount'), currency: head.currency, ...(of ? { order: of } : {}), ...(bill ? { bill } : {}), ...(turns ? { turns } : {}), ...(text(one.why) ? { why: text(one.why) } : {}), by: who, at, ...(one.day ? { on: day(one.day, 'day') } : {}) }
        const find = (which: string): Payment | undefined => pays.get(which) ?? (again ? (JSON.parse(stored('payment', which) ?? 'null') as Payment | null) ?? undefined : undefined)
        if (!balances(whole, find) || (turns && turned.has(turns))) throw turns ? new Bad('turns', { a: one.turns! }) : new Bad('money', { what: 'amount' })
        const does = settle(area, old, [{ kind: 'payment', id, whole }]); pays.set(id, whole); if (turns) turned.add(turns); if (dry) owed.payment(of, bill ?? '', whole.dir, whole.amount); return does
      }
      case 'debt': {
        const amount = cents(one.amount, 'amount'), at = Date.parse(day(one.day, 'day')), number = text(one.number) || old, due = one.due ? day(one.due, 'due') : one.day, dated = !!one.due || !one.undated; if (!amount) throw new Bad('money', { what: 'amount' })
        const theirs = one.side === 'theirs', party = theirs ? one.customer : one.supplier; if (!party) throw new Bad('name'); const row = ref(theirs ? 'customer' : 'supplier', party), who = names.get(row) ?? String((JSON.parse(stored('row', row) ?? '{"values":{}}') as Row).values[homes.at[theirs ? 'people' : 'makers'].name!] ?? '')
        const does = settle(area, old, [theirs ? { kind: 'openingDebt', id, whole: { id, number, who, row, cents: amount, currency: head.currency, on: one.day, ...(dated ? { due } : {}), words: text(one.words), by: seat, at } satisfies OpeningDebt } : { kind: 'buy', id, whole: { id, number, from: row, who, state: 'in', day: one.day, due, ...(text(one.words) ? { note: text(one.words) } : {}), ...(one.holdKind ? { holdKind: one.holdKind } : {}), currency: head.currency, lines: [], extra: amount, steps: [{ to: 'in', by: seat, at }], by: seat, at } satisfies Buy }])
        if (dry) owed.debt(theirs ? 'theirs' : 'ours', amount); return does
      }
      case 'account': {
        const on = day(one.day, 'day'), amount = one.amount; if (!Number.isSafeInteger(amount)) throw new Bad('money', { what: 'amount' }); book.days.add(on); if (book.days.size > 1) throw new Bad('days'); book.any = true
        if (one.kind === 'cash') { book.cash += amount; book.boxes += 1; return undefined }
        const does = settle(area, old, [{ kind: 'account', id, whole: { id, name: name(one.name), ...(text(one.number) ? { number: text(one.number) } : {}), currency: head.currency, by: seat, at: since, opens: { on, cents: amount } } satisfies Account }]); book.bank += amount; return does
      }
      case 'doc': {
        const at = hour(one.at, 'at'), made = hour(one.made, 'made')
        const knownAuthor = one.by && isKnown('staff', one.by) ? by(one.by) : undefined
        const who = knownAuthor ?? ''
        const parent = one.parent ? ref('doc', one.parent) : null
        const blocks = (text: string, prefix: string) => text.split(/\r?\n/).map((line, i) => {
          const heading = /^(#{1,3})\s+(.+)$/.exec(line)
          if (heading) return { id: `${prefix}-h-${i}`, type: 'heading', props: { level: heading[1]!.length }, content: [{ type: 'text', text: heading[2]!, styles: {} }] }
          return { id: `${prefix}-p-${i}`, type: 'paragraph', content: line ? [{ type: 'text', text: line, styles: {} }] : [] }
        })
        const ownerIds = persons.filter((person) => person.access === 'owner' && !person.agent && !person.left).map((person) => person.id)
        const mapRoles = (rawRoles: readonly string[]) => {
          const resolved: string[] = []
          for (const raw of rawRoles) {
            if (!raw || raw === '__closed__') continue
            if (raw === '__owner__') { resolved.push(...ownerIds); continue }
            const target = roles.get(raw) ?? (isKnown('role', raw) ? roleOf(raw) : undefined)
            // Unknown position stays closed: never emit a raw role name or widen access.
            if (target) resolved.push(`@${target}`)
            else if (stored('role', raw) !== undefined) resolved.push(`@${raw}`)
          }
          // Owners always read all spaces (matching old service.ts quyen); never fall back to importer `seat`.
          const out = [...new Set([...ownerIds, ...resolved])]
          return out.length ? out : ['__closed__']
        }
        const viewRoles = (one.viewRoles ?? []).filter(Boolean)
        const editRoles = (one.editRoles ?? []).filter(Boolean)
        const seen: Record<string, number> = {}
        for (const [staffOld, when] of Object.entries(one.seen ?? {})) {
          const mapped = isKnown('staff', staffOld) ? by(staffOld) : staffOld
          seen[mapped] = when
        }
        const only = one.state === 'draft' ? (knownAuthor ? [knownAuthor] : (ownerIds.length ? ownerIds : ['__closed__'])) : viewRoles.length ? mapRoles(viewRoles) : undefined
        const pen = one.state === 'draft' ? undefined : editRoles.length ? mapRoles(editRoles) : undefined
        const rawBody = [one.about, one.body].filter(Boolean).join('\n\n')
        const doc: Doc = {
          id,
          parent,
          order: one.order ?? 0,
          title: name(one.title),
          icon: one.origin === 'space' ? (one.handbook ? 'BookOpen:action' : 'Folder:action') : one.handbook ? 'BookOpen:action' : 'FileText:action',
          body: rawBody ? blocks(rawBody, id) : [],
          by: who,
          at,
          made,
          ...(one.origin === 'space' ? { space: true as const } : {}),
          ...(one.handbook ? { way: '' } : {}),
          ...(only ? { only } : {}),
          ...(pen ? { pen } : {}),
          ...(one.state === 'archived' ? { shelf: at } : {}),
          ...(one.version !== undefined ? { version: one.version } : {}),
          ...(Object.keys(seen).length ? { must: at, seen } : {}),
          ...(one.readsCount !== undefined && one.readsCount !== Object.keys(seen).length ? { readsCount: one.readsCount } : {}),
        }
        return settle(area, old, [{ kind: 'doc', id, whole: doc }])
      }
      case 'productNote': {
        const at = hour(one.at, 'at')
        const who = one.by && isKnown('staff', one.by) ? by(one.by) : ''
        const row = ref('product', one.product)
        const votes: Record<string, number> = {}
        for (const [voter, when] of Object.entries(one.votes)) {
          const mapped = isKnown('staff', voter) ? by(voter) : voter
          if ((who && mapped === who) || (one.by && voter.toLowerCase() === one.by.toLowerCase())) continue
          votes[mapped] = when
        }
        const isHidden = Boolean(one.hiddenBy || one.hiddenAt)
        const hiddenBy = isHidden ? (one.hiddenBy ? (isKnown('staff', one.hiddenBy) ? by(one.hiddenBy) : one.hiddenBy) : '__hidden__') : undefined
        const hiddenAt = isHidden ? (one.hiddenAt ?? at) : undefined
        const bodyText = name(one.text)
        const doc: Doc = {
          id,
          parent: null,
          order: 0,
          title: Array.from(bodyText.split(/\r?\n/)[0]!).slice(0, 96).join(''),
          icon: 'MessageSquare:action',
          body: [{ id: `${id}-p-0`, type: 'paragraph', content: [{ type: 'text', text: bodyText, styles: {} }] }],
          by: who,
          at,
          made: at,
          ...(hiddenAt ? { shelf: hiddenAt } : {}),
          selling: { row, kind: one.kind, votes, ...(hiddenBy ? { hiddenBy } : {}), ...(hiddenAt ? { hiddenAt } : {}) },
        }
        return settle(area, old, [{ kind: 'doc', id, whole: doc }])
      }
      case 'gone': { const all = again ? [...run('SELECT * FROM moving_items WHERE source = ? AND area = ? AND old = ?', source, one.of, old)] : []; if (!all.length) return undefined; for (const led of all) takeOut(led); known.get(one.of)!.delete(old); if (!dry) run('DELETE FROM moving_files WHERE source = ? AND old = ? AND ? = ?', source, old, one.of, 'file'); count(one.of, 'gone'); return undefined }
    }
  }
  const out = (line: number, area: Area | undefined, id: string, why: Why, about: About = {}) => { report.outs += 1; const key = `${area ?? 'line'}/${area ? id : line}`, it = !(why === 'twice' && !about.what) && named.has(key); if (area) { fails.add(`${area}/${id}`); count(area, 'out') } if (!it) unnamed += 1; if (report.out.length < MOST_TOLD) report.out.push({ line, ...(area ? { area } : {}), id, why, words: sayWhy(why, about, vi), named: it }) }
  /** What is missing here because of it. When it is here and was changed on both sides, that is what the old system changed. */
  const staysOut = (area: Area, old: string, figures: Figures, both: boolean) => {
    const less: Sums = {}; addTo(less, area, figures)
    if (both && !dry) comesTo(less, area, [...run('SELECT kind, id FROM moving_items WHERE source = ? AND area = ? AND old = ?', source, area, old)].map((one) => ({ kind: String(one.kind), whole: asCame(run, String(one.kind), String(one.id)) })).filter((one) => one.whole), -1)
    addTo(report.left, area, less[area]!)
    if (!dry) run('INSERT INTO moving_left (source, area, old, figures, run) VALUES (?, ?, ?, ?, ?) ON CONFLICT (source, area, old) DO UPDATE SET figures = excluded.figures', source, area, old, JSON.stringify(less[area]), number)
  }
  let unnamed = 0, went = 0; const read1: Sums = {}
  if (!dry) { run('PRAGMA cache_size = -262144'); if (again) run('DELETE FROM moving_left WHERE source = ? AND ? = ?', source, head.kind, 'whole') }
  for (const { at, one } of recordsOf(path)) {
    if (!one) { out(at, undefined, '', 'unread'); continue }
    const place = AREAS.indexOf(one.area); if (went <= AREAS.indexOf('offer') && place > AREAS.indexOf('offer')) offersEnd(); went = Math.max(went, place)
    try { addTo(read1, one.area, saidBy(one)) } catch { out(at, one.area, one.id, 'money', { what: 'amount' }); continue }
    if (!one.id.trim() || one.id.length > 200) { out(at, one.area, one.id, 'id'); continue }
    if (known.get(one.area)!.has(one.id) || fails.has(`${one.area}/${one.id}`)) { out(at, one.area, one.id, 'twice'); continue }
    try {
      const does = take(one); if (does) count(one.area, does); if (one.area !== 'gone') known.get(one.area)!.add(one.id)
      if (again && head.kind === 'changes' && !dry) run('DELETE FROM moving_left WHERE source = ? AND area = ? AND old = ?', source, one.area, one.id)
    } catch (error) {
      if (!(error instanceof Bad)) throw error
      out(at, one.area, one.id, error.why, error.about); staysOut(one.area, one.id, saidBy(one), error.why === 'both')
    }
  }
  offersEnd()
  transitEnd()
  if (again && head.kind === 'whole') for (const led of [...run("SELECT * FROM moving_items WHERE source = ? AND seal <> '' ORDER BY kind, id", source)]) {
    const area = String(led.area) as Area, old = String(led.old); if (!AREAS.includes(area) || (old.startsWith('*') && (area !== 'offer' || offered.has(old.slice(1)))) || fails.has(`${area}/${old}`) || (led.kind === 'pair' ? pairs.has(old) : known.get(area)!.has(old))) continue
    try { takeOut(led); if (!['buyer', 'trip', 'pair'].includes(String(led.kind))) count(area, 'gone') } catch (error) { if (!(error instanceof Bad)) throw error; out(0, area, old, error.why); staysOut(area, old, {}, true) }
  }
  /** Something of ours that the file changes and does not own: a table that was here, the house. */
  const amend = (kind: Kind, id: string, whole: object) => { const text = JSON.stringify(whole), was = stored(kind, id), own = ledger(kind, id); if (was === text) return; if (was === undefined) { store(kind, id, null, text); note(kind, id, 'setup', id, sealOf(text)) } else { keepWas(kind, id, was, text, own); store(kind, id, was, text); if (own) note(kind, id, 'setup', id, sealOf(text)) } }
  for (const one of new Map([homes.makers, homes.goods, homes.people].map((each) => [each.id, each])).values()) if (homes.touched.has(one.id)) amend('table', one.id, one satisfies Table)
  const settled = ownSales && house.sellers === undefined ? { ...house, sellers: 'own' as const } : house; if (settled !== house) amend('house', 'house', settled)
  if (book.any) {
    const next = { on: [...book.days][0]!, cash: book.cash, bank: book.bank }, ours = again ? first(run, "SELECT seal FROM moving_items WHERE kind = 'house' AND id = ?", `${mark}-book`)?.seal : undefined, held = house.book ? sealOf(JSON.stringify(house.book)) : undefined
    if (house.book && held !== sealOf(JSON.stringify(next)) && held !== ours) { report.stops.push(sayWhy('book', {}, vi)) }
    else { if (book.boxes) count('account', !ours ? 'make' : held === sealOf(JSON.stringify(next)) ? 'there' : 'change', book.boxes); amend('house', 'house', { ...settled, book: next }); if (!dry) note('house', `${mark}-book`, 'setup', '*book', sealOf(JSON.stringify(next))) }
    addTo(sums, 'account', { n: 0, cash: book.cash, bank: book.bank })
  }
  if (!dry) { flush(); run('PRAGMA cache_size = -2000') }

  // What the lines add up to has to be what the old system says they do: a file that is wrong about itself is not brought in.
  for (const area of AREAS) if (!sameFigures(read1[area], tail.sums[area])) stop(`The file says something else about its own ${area} lines than they add up to. Write it again.`, `Tổng của phần ${area} trong tệp không khớp với chính các dòng của nó. Hãy xuất lại tệp.`)
  if (unnamed) stop(`${unnamed} ${unnamed === 1 ? 'line stays' : 'lines stay'} out. Put them right in the old system, or name them as lines that may stay out.`, `${unnamed} dòng không chuyển được. Hãy sửa ở hệ thống cũ, hoặc ghi rõ những dòng được phép bỏ lại.`)
  const here = dry ? { sums, owed: owed.all() } : counted(run, source, homes, digits, again); report.here = here.sums; report.owed.here = here.owed
  if (!dry) { report.left = {}; for (const one of run('SELECT area, figures FROM moving_left WHERE source = ?', source)) addTo(report.left, String(one.area) as Area, JSON.parse(String(one.figures)) as Figures) }
  // A look beforehand at a file of changes only sees the changes. The run itself compares everything.
  const said = dry && head.kind === 'changes' ? tail.sums : tail.now, whole = !(dry && head.kind === 'changes')
  if (!report.stops.length) for (const area of AREAS) if (area !== 'gone') {
    const should: Sums = {}; addTo(should, area, said[area] ?? {}); addTo(should, area, report.left[area] ?? {}, -1)
    for (const [what, n] of Object.entries(should[area]!)) { const is = here.sums[area]?.[what] ?? 0; if (is !== n) stop(`${area}, ${what}: the old system has ${n}, and here it comes to ${is}. That is ${Math.abs(is - n)} too ${is > n ? 'many' : 'few'}.`, `${area}, ${what}: hệ thống cũ có ${n}, ở đây là ${is}. ${is > n ? 'Thừa' : 'Thiếu'} ${Math.abs(is - n)}.`) }
  }
  if (!report.stops.length && whole && !Object.keys(report.left).length) for (const side of ['theirs', 'ours'] as const) if (here.owed[side] !== tail.owed[side]) stop(side === 'theirs' ? `Customers owe ${tail.owed.theirs} in the old system and ${here.owed.theirs} here.` : `You owe suppliers ${tail.owed.ours} in the old system and ${here.owed.ours} here.`, side === 'theirs' ? `Khách nợ ${tail.owed.theirs} ở hệ thống cũ và ${here.owed.theirs} ở đây.` : `Nợ nhà cung cấp là ${tail.owed.ours} ở hệ thống cũ và ${here.owed.ours} ở đây.`)
  if (report.stops.length) return refuse()
  report.ms = Math.round(performance.now() - began)
  if (!dry) {
    report.run = number; countAgain(run)
    // The names in the lines that stay out are not kept: they are in the file.
    run('INSERT INTO moving_runs (run, source, made, first, since, until, at, report) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', number, source, head.made, since, start, last(), now, JSON.stringify({ ...report, out: report.out.map(({ words: _words, ...one }) => one) }))
  }
  return report
}

/** Everything of that system as it stands in the store now, counted from there. What was changed here since counts as it was when it came. */
export function counted(run: Run, source: string, homes: Homes, digits: number, again = true): { sums: Sums; owed: { theirs: number; ours: number } } {
  const sums: Sums = {}, owed = new Owed(), batches = new Map<string, Batch>(), left = new Map<string, number>()
  const put = (kind: string, id: string, area: string, value: unknown) => {
    const figures = id.endsWith('-r-none') ? undefined : hereBy(area, kind, value, homes, digits); if (figures) addTo(sums, area as Area, figures)
    if (kind === 'batch') batches.set(id, value as Batch)
    else if (kind === 'trip') { const trip = value as Trip; left.set(trip.batch, trip.n) }
    else if (kind === 'order') owed.order(id, worthOf(value as Order), (value as Order).state === 'over')
    else if (kind === 'bill') { const bill = value as Bill; owed.invoice(id, bill.order, billSum(bill).all, { paid: bill.state === 'paid', counts: bill.state === 'sent' || bill.state === 'paid' }) }
    else if (kind === 'payment') { const pay = value as Payment; owed.payment(pay.order, pay.bill ?? '', pay.dir, pay.amount) }
    else if (kind === 'openingDebt') owed.debt('theirs', (value as OpeningDebt).cents)
    else if (kind === 'buy') owed.debt('ours', (value as Buy).extra ?? 0)
  }
  for (const kind of ['role', 'person', 'row', 'buyer', 'supply', 'batch', 'trip', 'order', 'bill', 'payment', 'openingDebt', 'buy', 'account', 'doc']) {
    for (const one of run('SELECT kind, id, value, m.area AS area, m.seal AS seal FROM items JOIN moving_items AS m USING (kind, id) WHERE kind = ? AND m.source = ?', kind, source)) { const text = String(one.value), id = String(one.id); put(kind, id, String(one.area), again && one.seal && sealOf(text) !== one.seal ? asCame(run, kind, id) ?? JSON.parse(text) : JSON.parse(text)) }
    if (again) for (const one of run('SELECT id, area FROM moving_items AS m WHERE kind = ? AND source = ? AND NOT EXISTS (SELECT 1 FROM items WHERE items.kind = m.kind AND items.id = m.id)', kind, source)) { const was = asCame(run, kind, String(one.id)); if (was) put(kind, String(one.id), String(one.area), was) }
  }
  const book = first(run, "SELECT seal FROM moving_items WHERE kind = 'house' AND source = ?", source), house = read(run, 'house')[0]
  if (book && house) put('house', 'house', 'account', sealOf(JSON.stringify(house.book)) === book.seal ? house : asCame(run, 'house', 'house') ?? house)
  for (const [id, one] of batches) addTo(sums, 'batch', { worth: worthIn(one, left.get(id)) })
  const files = Number(first(run, 'SELECT COUNT(*) AS n FROM moving_files WHERE source = ?', source)?.n ?? 0); if (files) addTo(sums, 'file', { n: files })
  return { sums, owed: owed.all() }
}
