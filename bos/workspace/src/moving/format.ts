// origin: siso build. A whole business in one file, for moving it in from another system. One JSON value a line: first what it is, then one line for each
// record, in the order of AREAS so that whatever a line names stands above it, then what all of it adds up to. Money is whole units of the smallest coin
// (a đồng, a cent), never a fraction. Ids are the old system's own; a line without the last one is a file that was cut short.
import { createHash } from 'node:crypto'
import { closeSync, openSync, readSync, writeSync } from 'node:fs'
import type { Role, TableLot } from '../base/model.ts'

export const FORMAT = 'business-records', VERSION = 1
export const AREAS = ['role', 'staff', 'supplier', 'file', 'product', 'offer', 'batch', 'customer', 'order', 'invoice', 'payment', 'debt', 'account', 'doc', 'productNote', 'gone'] as const
export type Area = (typeof AREAS)[number]

export interface Head {
  format: typeof FORMAT; version: number
  /** Which system, and which business in it: the ids here are made from it, so it must not change between two files. */ source: string
  /** When the file was written, in ms. */ made: number
  /** `whole`: everything there is. `changes`: only what is new, changed or gone since `after`, the `made` of the file before. */ kind: 'whole' | 'changes'; after?: number
  name: string; currency: string; /** Digits after the point: 0 for đồng, 2 for cents. */ digits: number
}
/** `like`: which ready-made role it is closest to here (`roles/ready.ts`). Without it the role opens nothing until an owner says what.
 *  `here`: the id of its role in this workspace. Is one there, its people get that one, and it stays as it is. Is none there, it is made under that id. One line for each.
 *  `rights`: what a role that has to be made opens, over what `like` gives. It never makes tables and never hands out roles: an owner says that by hand. */
export interface RoleLine { area: 'role'; id: string; name: string; here?: string; like?: 'accounts' | 'sales' | 'warehouse' | 'desk' | 'manager' | 'books'; rights?: Rights
  /** Whoever has it sells, and sees what they sold themselves. The house has one switch for that, so it goes on for everybody who sells (`profit/sellers.ts`), once. */ ownSales?: true }
/** As on a role (`base/model-people.ts`). `tables` goes by what a table holds, its columns by the names of a line here: `cost`, `price`. */
export interface Rights { icon?: string; opens?: string[]; /** The pages that stand first in their menu, in this order, seven at most. It opens nothing, so a role that is here without one gets it as well. */ daily?: string[]; parts?: Role['parts']; tables?: Partial<Record<'product' | 'customer' | 'supplier', TableLot>>; rest?: TableLot; cuts?: boolean; hideSuppliers?: boolean; deputy?: boolean; onOrders?: Role['onOrders']; keepsAccounts?: boolean; noSaleBuys?: boolean; /** What it does with the prices of other shops (`Role.rivals`). */ rivals?: Role['rivals'] }
export interface StaffLine { area: 'staff'; id: string; name: string; role?: string; /** Their other roles. */ also?: string[]; title?: string; email?: string; phone?: string; since?: string; /** The day they left. */ left?: string
  /** They may not know who we buy from, nor what we pay, whatever their roles show. */ noSuppliers?: true
  /** Explicitly denied viewing cost/margin (e.g. gia_von.xem = false), overrides roles. */ noCost?: true
  /** Explicitly authorized to view cost (e.g. gia_von.xem = true), ignored when noSuppliers or noCost is set. */ seesCost?: true }
export interface SupplierLine { area: 'supplier'; id: string; name: string; email?: string; phone?: string; town?: string; address?: string; note?: string; at?: number
  /** What was bought of them and paid, in words. It names prices, so only the roles that see what the goods cost read it. */ history?: string }
/** A picture or a paper, and where it lies. The bytes are not in this file. */
export interface FileLine { area: 'file'; id: string; name: string; where: string; type?: string; size?: number }
export interface ProductLine { area: 'product'; id: string; name: string; code?: string; brand?: string; group?: string; price?: number; was?: number; cost?: number; supplier?: string; about?: string; specs?: Record<string, string>; /** Ids of `file` lines. */ photos?: string[]; online?: boolean; at?: number }
/** A line of a supplier's price list. `product`: what it is here. */
export interface OfferLine { area: 'offer'; id: string; supplier: string; code: string; name: string; brand?: string; price?: number; left?: number; product?: string }
/** What lies on the shelf today of one delivery. `cost` is of one, `worth` of all of it where that does not divide evenly. */
export interface BatchLine { area: 'batch'; id: string; product: string; left: number; day: string; code?: string; supplier?: string; until?: string; cost?: number; worth?: number }
export interface Contact { id: string; name: string; does?: string; phone?: string; email?: string; main?: boolean; /** When they agreed to be kept, in ms. */ yes: number }
export interface CustomerLine { area: 'customer'; id: string; name: string; email?: string; phone?: string; town?: string; address?: string; note?: string; is?: 'person' | 'firm' | 'dealer' | 'seller' | 'project'; firm?: { name: string; tax: string; place: string }; contacts?: Contact[]; at?: number
  /** The supplier this customer is as well. Whoever may not know the suppliers sees them once they bought something. */ supplier?: string
  /** Carried-over loyalty point history before `house.points.since`. */ pointsHistory?: { id: string; why: 'order' | 'back'; points: number; at: number; number: string; of?: string }[] }
export interface SoldLine { id: string; words: string; count: number; price: number; /** Unit cost in whole minor units when known from the old system. */ cost?: number; /** Off this line, in money. */ off?: number; /** A percentage: "10". */ tax?: string; product?: string }
export interface Return { id: string; at: number; why?: string; lines: { line: string; count: number }[] }
export interface OrderRecord { area: 'order'; id: string; number: string; customer?: string; who?: string; at: number; by?: string; state: 'draft' | 'open' | 'ready' | 'done' | 'cancelled'; day?: string; lines: SoldLine[]; off?: number; /** The prices have the tax in them. */ taxIn?: boolean; returns?: Return[]; channel?: string; place?: string; note?: string
  /** What the old system says it came to, and what of that came back. */ total: number; returned?: number }
export interface InvoiceLine { area: 'invoice'; id: string; number: string; order?: string; customer?: string; who?: string; at: number; by?: string; sent: string; due: string; state: 'draft' | 'sent' | 'paid' | 'void'; paid?: string; lines: SoldLine[]; off?: number; taxIn?: boolean; total: number; payMethod?: string; reconciled?: boolean; carrier?: string; awaitedTransfer?: number }
export interface PaymentLine { area: 'payment'; id: string; order?: string; invoice?: string; at: number; by?: string; /** The day at the bank, if another. */ day?: string; dir: 'in' | 'back'; way: 'cash' | 'card' | 'transfer' | 'other'; for?: 'deposit' | 'part' | 'rest'; amount: number; /** The payment it turns back. */ turns?: string; why?: string }
/** Owed from before, and in none of the orders and invoices of this file. `theirs`: a customer owes us. `ours`: we owe a supplier. */
export interface DebtLine { area: 'debt'; id: string; side: 'theirs' | 'ours'; customer?: string; supplier?: string; number: string; day: string; /** Absent: due on `day`, unless `undated`. */ due?: string; /** Nobody ever agreed a day to pay (`theirs` only): it is owed and never late. */ undated?: true; amount: number; words?: string; holdKind?: 'customerCredit' | 'preorderDeposit' }
/** Money at the end of `day`. Cash boxes are added up to one, because there is one cash book here; each bank account stands by itself. */
export interface AccountLine { area: 'account'; id: string; kind: 'cash' | 'bank'; name: string; number?: string; day: string; amount: number }
/** A knowledge space or page carried over from an older wiki (`know_khong_gian`, `know_trang`, `know_da_doc`). */
export interface DocLine {
  area: 'doc'; id: string; parent?: string; title: string; about?: string; body: string
  state: 'space' | 'draft' | 'published' | 'archived'; handbook?: boolean; order?: number
  viewRoles?: string[]; editRoles?: string[]; by?: string; at: number; made: number
  version?: number; seen?: Record<string, number>; readsCount?: number; origin: 'space' | 'page'
}
/** A selling note per product with useful votes (`know_ghi_chu_sp`, `know_ghi_chu_sp_phieu`). */
export interface ProductNoteLine {
  area: 'productNote'; id: string; product: string
  kind: 'key_ban' | 'cau_hoi' | 'kinh_nghiem' | 'usp' | 'cong_thuc'
  text: string; by?: string; at: number; hiddenBy?: string; hiddenAt?: number; votes: Record<string, number>
}
/** It was in an earlier file and is not in the old system any more. */
export interface GoneLine { area: 'gone'; id: string; of: Exclude<Area, 'gone'> }
export type Line = RoleLine | StaffLine | SupplierLine | FileLine | ProductLine | OfferLine | BatchLine | CustomerLine | OrderRecord | InvoiceLine | PaymentLine | DebtLine | AccountLine | DocLine | ProductNoteLine | GoneLine

/** What a kind of thing adds up to: `n` of them, and its money or amounts by name. */
export type Figures = Record<string, number>
export type Sums = Partial<Record<Area, Figures>>
/** `now`: what the whole old business comes to, also when the file holds only changes. `owed`: per order with its invoices, never less than nothing. */
export interface Tail { end: true; sums: Sums; now: Sums; owed: { theirs: number; ours: number }; sha256: string }

export const plus = (a: number, b: number): number => { const n = a + b; if (!Number.isSafeInteger(n)) throw new Error('A sum is too large to be exact.'); return n }
export function addTo(sums: Sums, area: Area, figures: Figures, sign: 1 | -1 = 1): void { const all = (sums[area] ??= {}); for (const [name, n] of Object.entries(figures)) all[name] = plus(all[name] ?? 0, sign * n) }
/** So many thousandths: 1.5 kg is 1500, and no fraction is ever added up. */
export const thousandths = (n: number): number => Math.round(n * 1000)
/** What one line says, in the words of the sums. Whoever writes a file and whoever reads one count with this. */
export function saidBy(one: Line): Figures {
  switch (one.area) {
    case 'product': return { n: 1, price: one.price ?? 0, cost: one.cost ?? 0 }
    case 'offer': return { n: 1, price: one.price ?? 0 }
    case 'batch': return { n: 1, thousandths: thousandths(one.left), worth: one.worth ?? Math.round((one.cost ?? 0) * one.left) }
    case 'customer': return { n: 1, contacts: one.contacts?.length ?? 0 }
    case 'order': return { n: 1, total: one.total, returned: one.returned ?? 0 }
    case 'invoice': return { n: 1, total: one.total }
    case 'payment': return { n: 1, in: one.dir === 'in' ? one.amount : 0, back: one.dir === 'back' ? one.amount : 0 }
    case 'debt': return { n: 1, theirs: one.side === 'theirs' ? one.amount : 0, ours: one.side === 'ours' ? one.amount : 0 }
    // Cash boxes become one figure here, so only bank accounts can be counted.
    case 'account': return one.kind === 'cash' ? { n: 0, cash: one.amount, bank: 0 } : { n: 1, cash: 0, bank: one.amount }
    case 'doc': return { n: 1, spaces: one.origin === 'space' ? 1 : 0, pages: one.origin === 'page' ? 1 : 0, reads: one.readsCount ?? Object.keys(one.seen ?? {}).length }
    case 'productNote': return { n: 1, votes: Object.keys(one.votes).length }
    default: return { n: 1 }
  }
}
export const sameFigures = (a: Figures = {}, b: Figures = {}): boolean => [...new Set([...Object.keys(a), ...Object.keys(b)])].every((name) => (a[name] ?? 0) === (b[name] ?? 0))

/** Every order with its invoices and payments, and what is still owed on it. */
export class Owed {
  private pots = new Map<string, { worth: number; paid: number; said: number; counts: boolean }>(); private debts = { theirs: 0, ours: 0 }
  private pot(key: string) { let one = this.pots.get(key); if (!one) this.pots.set(key, one = { worth: 0, paid: 0, said: 0, counts: false }); return one }
  /** `worth`: what it comes to after what came back, nothing once it was called off. It is owed once it was handed over (`over`) or an invoice went out. */
  order(id: string, worth: number, over: boolean): void { const pot = this.pot(`o ${id}`); pot.worth = worth; if (over) pot.counts = true }
  /** `counts`: it is not a draft and not called off. Its order says what it is worth, when it has one. */
  invoice(id: string, order: string | undefined, total: number, { paid, counts }: { paid: boolean; counts: boolean }): void { const pot = this.pot(order ? `o ${order}` : `i ${id}`); if (counts) { pot.counts = true; if (!order) pot.worth = total } if (paid) pot.said = plus(pot.said, total) }
  payment(order: string | undefined, key: string, dir: 'in' | 'back', amount: number): void { const pot = this.pot(order ? `o ${order}` : `i ${key}`); pot.paid = plus(pot.paid, dir === 'in' ? amount : -amount) }
  debt(side: 'theirs' | 'ours', amount: number): void { this.debts[side] = plus(this.debts[side], amount) }
  all(): { theirs: number; ours: number } { let theirs = this.debts.theirs; for (const one of this.pots.values()) if (one.counts) theirs = plus(theirs, Math.max(0, one.worth - Math.max(one.paid, one.said))); return { theirs, ours: this.debts.ours } }
}

/** Writes such a file line by line, so its size never stands in memory. */
export function writer(path: string, head: Head) {
  const file = openSync(path, 'w', 0o600), hash = createHash('sha256'), sums: Sums = {}; let kept: string[] = [], size = 0, bytes = 0
  const flush = () => { if (!kept.length) return; const all = Buffer.from(kept.join('')); hash.update(all); bytes += all.length; for (let at = 0; at < all.length;) at += writeSync(file, all, at); kept = []; size = 0 }
  const put = (one: unknown) => { const line = `${JSON.stringify(one)}\n`; kept.push(line); size += line.length; if (size > 1 << 20) flush() }
  put(head)
  return {
    line(one: Line) { addTo(sums, one.area, saidBy(one)); put(one) },
    end(owed: Tail['owed'], now: Sums = sums): Tail { flush(); const tail: Tail = { end: true, sums, now, owed, sha256: hash.digest('hex') }, all = Buffer.from(`${JSON.stringify(tail)}\n`); writeSync(file, all); closeSync(file); bytes += all.length; return tail },
    size: () => bytes,
  }
}

function* linesOf(path: string): Generator<Buffer> {
  const file = openSync(path, 'r'), part = Buffer.alloc(1 << 20); let rest: Buffer = Buffer.alloc(0)
  try {
    for (let n = readSync(file, part); n; n = readSync(file, part)) {
      const all = Buffer.concat([rest, part.subarray(0, n)]); let from = 0
      for (let at = all.indexOf(10); at >= 0; at = all.indexOf(10, from)) { yield all.subarray(from, at + 1); from = at + 1 }
      rest = Buffer.from(all.subarray(from))
    }
    if (rest.length) yield rest
  } finally { closeSync(file) }
}
const thing = (one: unknown): one is Record<string, unknown> => !!one && typeof one === 'object' && !Array.isArray(one)
export class NoFile extends Error {}
export function headOf(path: string): Head {
  for (const line of linesOf(path)) {
    let one: unknown; try { one = JSON.parse(line.toString()) } catch { break }
    if (!thing(one) || one.format !== FORMAT) break
    if (one.version !== VERSION) throw new NoFile(`This file is version ${String(one.version)}, and this app reads version ${VERSION}.`)
    if (typeof one.source !== 'string' || !one.source.trim() || typeof one.currency !== 'string' || !Number.isSafeInteger(one.made) || !Number.isInteger(one.digits) || (one.kind !== 'whole' && one.kind !== 'changes')) throw new NoFile('The first line of this file does not say where it comes from, when it was made and in which money.')
    return one as unknown as Head
  }
  throw new NoFile('This is not a business file.')
}
/** Is it whole, and as it was written? Reads all of it once, before anything is done with it. */
export function checkFile(path: string): { head: Head; tail: Tail; bytes: number; lines: number } {
  const head = headOf(path), hash = createHash('sha256'); let last: Buffer | undefined, bytes = 0, lines = -1
  for (const line of linesOf(path)) { if (last) hash.update(last); last = Buffer.from(line); bytes += line.length; lines += 1 }
  let tail: unknown; try { tail = JSON.parse(last!.toString()) } catch { tail = undefined }
  if (!thing(tail) || tail.end !== true || !thing(tail.sums) || !thing(tail.now) || !thing(tail.owed)) throw new NoFile('This file was cut short: its last line is missing. Copy it again.')
  if (tail.sha256 !== hash.digest('hex')) throw new NoFile('This file is not as it was written: something in it was changed or lost on the way. Copy it again.')
  return { head, tail: tail as unknown as Tail, bytes, lines: lines - 1 }
}
/** The records, with the number of their line. A line that is no record comes as `undefined`. */
export function* recordsOf(path: string): Generator<{ at: number; one: Line | undefined }> {
  let at = 0
  for (const line of linesOf(path)) {
    at += 1; if (at === 1) continue
    let one: unknown; try { one = JSON.parse(line.toString()) } catch { one = undefined }
    if (thing(one) && one.end === true) return
    yield { at, one: thing(one) && typeof one.id === 'string' && (AREAS as readonly unknown[]).includes(one.area) ? one as unknown as Line : undefined }
  }
}
