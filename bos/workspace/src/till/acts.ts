// origin: siso build. What is done at the counter, each as one step: open the drawer, sell, put on hold, take what was still owed, give back, move
// cash, count and close. A sale is an order that is confirmed, ready and handed over in one breath, with what was paid for it.
import type { Box } from '../base/box.ts'
import { newId, type Drawer, type DrawerEnd, type Order, type OrderBack, type OrderLine, type OrderState, type Payment } from '../base/model.ts'
import { comeBack, pay } from '../order-rules/acts.ts'
import { isFilled, mayBe, mayReturn, returned, sumOf, worthBack, type Stop } from '../order-rules/order.ts'
import { potFor, wrongPay } from '../order-rules/pay.ts'
import { partOfSum, ruleFor, priceFor } from '../trade/terms.ts'
import { keep, lineParts, shelved, stampLines } from '../order-rules/shelf.ts'
import { goOut, whereabouts } from '../stock/goods.ts'
import { round3 } from '../stock/lots.ts'
import { again, isHeld, type Basket } from './basket.ts'
import { counted, openAt, previousCount, tillsOf, wrongDrawer } from './drawer.ts'
import { numberFor } from './number.ts'
import { same } from '../base/merge.ts'
import { stopSays } from '../order-rules/say.ts'
import { onTheWay } from '../debts/way.ts'
import { inCash, wayBack, type Part } from './pay.ts'

// Synchronous operations only run in a staging Box or an in-memory workspace.
function onDraft(box: Box, run: () => void) {
  if (box.source.writeTill || box.source.installationId) throw new Error('Use checkout to stage this till operation')
  box.quietly(run)
}

const vi = (box: Box) => box.one('house', 'house')?.lang === 'vi'
function orderOf(box: Box, basket: Basket, drawer: Drawer, state: OrderState): Order {
  const was = box.one('order', basket.id), now = Date.now(), { lines, off, gift, promo, note, who = '', row, taxIn } = basket
  const by = was?.by ?? box.me
  return { id: basket.id, ...(basket.discountReason?.trim() ? { discountReason: basket.discountReason.trim() } : {}), number: was?.number ?? basket.number ?? numberFor(box, drawer.till), who, ...(row ? { row } : {}), lines, ...(off ? { off } : {}), ...(gift ? { gift } : {}), ...(promo ? { promo } : {}), ...(taxIn ? { taxIn } : {}), currency: drawer.currency, state, steps: [...(was?.steps ?? []), ...(state === 'draft' ? [] : [{ id: newId(), to: state, by: box.me, at: now }])], ...(note ? { note } : {}), drawer: drawer.id, channel: was?.channel ?? 'shop', ...(was?.subSource ? { subSource: was.subSource } : {}), seller: was?.seller ?? was?.whose ?? by, by, at: was?.at ?? now }
}
/** What it takes off the shelf. The customer holds it already, so where the count says there are too few, the count is what is wrong. */
function hand(box: Box, order: Order): void {
  const many = new Map<string, number>(), part = { order: order.id, who: order.who, why: `${vi(box) ? 'Quầy, đơn' : 'Counter, sale'} ${order.number}`, any: true, below: true }
  for (const line of order.lines) if (line.pieces?.length && shelved(box, line)) goOut(box, line.stock!, line.pieces.length, { ...part, pieces: line.pieces })
  for (const line of order.lines) if (!line.pieces?.length) for (const each of lineParts(box, line)) many.set(each.row, round3((many.get(each.row) ?? 0) + each.n))
  for (const [id, n] of many) { const done = goOut(box, id, n, part); if (!done.ok && done.why === 'few' && done.free) goOut(box, id, done.free, part) }
}
/** One of them was picked by its number and lies here no more: somebody else sold it in the meantime. */
const gone = (box: Box, lines: OrderLine[]) => lines.some((line) => { const row = line.pieces?.length ? box.one('row', line.stock) : undefined; if (!row) return false; const here = new Set(whereabouts(box, row).flatMap((one) => (one.here ? [one.piece.id] : []))); return line.pieces!.some((id) => !here.has(id)) })
/** What goes over the counter now is packed now: so much of it has to be paid now. */
export const aheadNow = (box: Box, row: string | undefined, total: number) => { const rule = ruleFor(box, row); return rule ? partOfSum(total, rule.percent) : 0 }
export interface Sale { order: Order; paid: number; change: number }
/** What else is said of a sale. `later`: it is brought to them on a day, so it stays an order and its goods are kept for it until then. */
export interface More { later?: { place: string; day?: string; time?: string }; heard?: string }
/** Sold and handed over. Pressed twice, or on two tills, it is there already and nothing happens a second time. */
export function sell(box: Box, basket: Basket, parts: Part[], drawer: Drawer, { later, heard }: More = {}): Stop | Order {
  const was = box.one('order', basket.id), stop = drawer.closed ? 'drawer' : was && was.state !== 'draft' ? 'twice' : !isFilled(basket) ? 'empty' : gone(box, basket.lines) ? 'shelf' : was ? mayBe({ ...was, lines: basket.lines }, 'confirmed') : undefined
  if (stop) return stop
  const total = sumOf(basket).all, paid = parts.reduce((n, one) => n + one.amount, 0)
  if (paid > total || parts.some((one) => one.amount <= 0 || !Number.isSafeInteger(one.amount))) return 'amount'
  if (!later && paid < aheadNow(box, basket.row, total)) return 'ahead'
  const stamped = stampLines(box, basket.lines), order: Order = { ...orderOf(box, stamped ? { ...basket, lines: stamped } : basket, drawer, 'confirmed'), ...(later ? { place: later.place, ...(later.day ? { day: later.day } : {}), ...(later.time ? { time: later.time } : {}) } : {}), ...(heard ? { heard } : {}) }
  onDraft(box, () => {
    box.put('order', order)
    if (later) keep(box, order)
    else for (const to of ['ready', 'over'] as const) { const now = box.one('order', order.id)!; box.patch('order', order.id, { state: to, steps: [...now.steps, { id: newId(), to, by: box.me, at: Date.now() }] }) }
    if (!later) hand(box, order)
    takeAll(box, order.id, parts, drawer, false, `sale/${order.id}`)
  })
  return box.one('order', order.id)!
}
function takeAll(box: Box, order: string, parts: Part[], drawer: Drawer, back = false, key?: string): void { for (const [n, { way, amount, given, round, why }] of parts.entries()) pay(box, { order, ...(key ? { key: `${key}/${n}` } : {}), way, amount, back, drawer: drawer.id, ...(why ? { why } : {}), ...(given === undefined ? {} : { given }), ...(round ? { round } : {}) }) }
/** What was still owed for it is paid now. */
export function takeRest(box: Box, id: string, parts: Part[], drawer: Drawer): Stop | undefined {
  const pot = potFor(box, { order: id })
  if (!pot) return 'gone'
  if (drawer.closed) return 'drawer'
  if (!parts.length || parts.reduce((n, one) => n + one.amount, 0) > pot.owes) return 'amount'
  onDraft(box, () => takeAll(box, id, parts, drawer))
}
/** Put aside for somebody who comes back in a moment: a draft of this till. */
export function hold(box: Box, basket: Basket, drawer: Drawer, who = basket.who): Stop | undefined {
  const was = box.one('order', basket.id)
  if (was && (was.state !== 'draft' || !basket.claim || basket.claim !== was.claim)) return 'twice'
  if (!basket.lines.length) return 'empty'
  onDraft(box, () => { box.put('order', { parked: newId(), ...orderOf(box, { ...basket, ...(who?.trim() ? { who: who.trim() } : {}) }, drawer, 'draft') }) })
}
// Stage both halves together. A missing price or a refused swap leaves both bills alone.
export function recall(box: Box, id: string, basket: Basket, drawer?: Drawer): Basket | Stop {
  const was = box.one('order', id)
  if (!was || !isHeld(was) || was.by !== box.me || was.claim) return 'twice'
  const lines: OrderLine[] = []
  for (const line of was.lines) {
    if (!line.stock) { lines.push(line); continue }
    const row = box.one('row', line.stock)
    const price = box.one('piece', line.pieces?.[0])?.own?.cents ?? priceFor(box, was.row, line.stock)
    if (!row || row.bin || price === undefined) return 'gone'
    lines.push({ ...line, price })
  }
  if (gone(box, lines)) return 'shelf'
  if (basket.lines.length) {
    if (!drawer) return 'drawer'
    const stop = hold(box, basket, drawer)
    if (stop) return stop
  }
  const next = { ...was, lines, claim: newId() }
  onDraft(box, () => box.put('order', next))
  return again(next)
}
/** It is not taken after all. A sale that was on hold leaves its trace, so nothing is thrown away unseen. */
export function letGo(box: Box, id: string): void {
  const was = box.one('order', id)
  if (was?.state === 'draft') onDraft(box, () => box.patch('order', id, { state: 'cancelled', steps: [...was.steps, { id: newId(), to: 'cancelled', by: box.me, at: Date.now() }] }))
}

export interface Backing { /** What they get back now: nothing while more than that is still owed. */ sum: number; worth: number; parts: Part[] }
/** What a return comes to, and by which way the money goes. */
export function backing(box: Box, id: string, lines: OrderBack['lines']): Backing {
  const order = box.one('order', id), pot = potFor(box, { order: id })
  if (!order || !pot || mayReturn(order, lines)) return { sum: 0, worth: 0, parts: [] }
  const worth = worthBack(order, lines), sum = Math.max(0, pot.paid - (sumOf(order).all - returned(order).all - worth)), step = box.one('house', 'house')?.till?.round
  return { sum, worth, parts: wayBack(pot.entries, sum, step) }
}
/** Goods and money go back in one step. What was sold and what was paid stay as they are: this stands beside them. */
export function giveBack(box: Box, id: string, lines: OrderBack['lines'], drawer: Drawer, { why, shelf, ticket }: { why?: string; shelf?: boolean; ticket?: Pick<OrderBack, 'id' | 'counter'> } = {}): Stop | undefined {
  const order = box.one('order', id), stop = order ? (drawer.closed ? 'drawer' : mayReturn(order, lines)) : 'gone', refund = backing(box, id, lines)
  if (!order || stop) return stop
  if (onTheWay(box).some(({ transit }) => transit.how === 'transfer' && (transit.order ?? box.one('bill', transit.bill)?.order) === id)) return 'pendingTransfer'
  const parts = refundBy(box, refund, ticket?.counter?.way)
  const wrong = parts.map((one) => wrongPay(box, { id: newId(), dir: 'back', for: 'part', currency: order.currency, order: id, drawer: drawer.id, by: box.me, at: 0, ...one } satisfies Payment)).find((one) => one)
  if (wrong) return wrong
  onDraft(box, () => { comeBack(box, id, lines, { why, shelf, ticket }); takeAll(box, id, parts, drawer, true, ticket ? 'return/' + ticket.id : undefined) })
}

// ---- the drawer

const step = (box: Box, was: Drawer | null, now: Drawer): Stop | undefined => { const stop = wrongDrawer(box, was, now); if (!stop) onDraft(box, () => { box.put('drawer', now) }); return stop }
export function openDrawer(box: Box, till: string, float: number): Stop | Drawer {
  const one: Drawer = { id: newId(), till, currency: box.one('house', 'house')!.currency, by: box.me, at: Date.now(), float, moves: [] }
  return step(box, null, one) ?? one
}
export function moveCash(box: Box, id: string, dir: 'in' | 'out', amount: number, why: string, to?: 'bank'): Stop | undefined {
  const was = box.one('drawer', id)
  return was ? (was.closed ? 'counted' : step(box, was, { ...was, moves: [...was.moves, { id: newId(), dir, amount, why: why.trim(), ...(to ? { to } : {}), by: box.me, at: Date.now() }] })) : 'gone'
}
/** Counted, and closed for good. */
export function closeDrawer(box: Box, id: string, { count, notes, why }: Pick<DrawerEnd, 'count' | 'notes' | 'why'>): Stop | undefined {
  const was = box.one('drawer', id)
  return was ? (was.closed ? 'counted' : step(box, was, counted(box, was, { ...was, closed: { by: box.me, at: Date.now(), count, expected: 0, ...(notes ? { notes } : {}), ...(why?.trim() ? { why: why.trim() } : {}) } }))) : 'gone'
}
/** The cash this till was closed with last: what is in it in the morning. */
export const lastCount = (box: Box, till: string): number | undefined => previousCount(box, till, box.one('house', 'house')!.currency)
/** Which till this browser stands at. Remembered here, because it is about this machine and nobody else's. */
export const HERE = 'ws-till-here'
export function tillHere(box: Box): string { const all = tillsOf(box.one('house', 'house')!); let said: string | null = null; try { said = localStorage.getItem(HERE) } catch { /* the first one */ } return said && all.includes(said) ? said : all[0]! }
export const drawerHere = (box: Box) => openAt(box, tillHere(box))

export function refundBy(box: Box, refund: Backing, way?: 'cash' | 'transfer'): Part[] {
  if (!way || !refund.sum) return refund.parts
  const round = way === 'cash' ? inCash(refund.sum, box.one('house', 'house')?.till?.round).round : 0
  return [{ way, amount: refund.sum, ...(round ? { round } : {}) }]
}

export interface ReturnRequest {
  key: string; order: string; lines: OrderBack['lines']; why: string; shelf: boolean
  way?: 'cash' | 'transfer'; replacement?: Basket
}
/** Only inside checkout. A failure after restocking must abort the whole staged batch. */
export function exchange(box: Box, drawer: Drawer, request: ReturnRequest): Stop | { receipt: string } {
  const { key, order, lines, why, shelf, way, replacement } = request
  if (!key || !why.trim()) return 'why'
  const counter = { drawer: drawer.id, shelf, way, replacement: replacement?.id }
  const old = box.one('order', order)?.back?.find(one => one.id === key)
  if (old) {
    const sold = box.one('order', replacement?.id)
    if (old.by !== box.me || old.why !== why.trim() || !same(old.lines, lines) || !same(counter, old.counter) ||
      (replacement && (!sold || !same(sold.lines, replacement.lines) || !same(sold.off, replacement.off) || sold.row !== replacement.row))) return 'twice'
    return { receipt: replacement?.id ?? order }
  }
  if (box.one('drawer', drawer.id)?.closed || drawer.closed) return 'drawer'
  if (replacement && (replacement.id === order || !isFilled(replacement))) return 'empty'
  const stop = giveBack(box, order, lines, drawer, { why, shelf, ticket: { id: key, counter } })
  if (stop) return stop
  if (replacement) {
    const amount = sumOf(replacement).all, { cash, round } = inCash(amount, box.one('house', 'house')?.till?.round)
    const sold = sell(box, replacement, amount ? [{ way: 'cash', amount, given: cash, ...(round ? { round } : {}) }] : [], drawer)
    if (typeof sold === 'string') throw new Error(stopSays(sold, box.one('house', 'house')!.lang))
  }
  return { receipt: replacement?.id ?? order }
}
