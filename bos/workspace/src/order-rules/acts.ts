// origin: siso build. What people and agents do with an order, each as one step: bring it one further, take what goes off the shelf, write
// its invoice, take money or give it back. `say.ts` says no before anything is written.
import type { Box } from '../base/box.ts'
import { newId, type Bill, type Change, type Deed, type House, type Order, type OrderBack, type OrderState, type PayWay, type Payment } from '../base/model.ts'
import { same } from '../base/merge.ts'
import { inDays, newBill } from '../money/sums.ts'
import { answers, isDeputyOrOwner, samePerson, works, type World } from '../base/line.ts'
import { approveReversal, DutyRefusal, type ReversalKind } from '../shop-rules/index.ts'
import { aheadOf, heldAhead, isPassed, onPaper, termFor } from '../trade/terms.ts'
import { reasoned, type Because } from '../proof/reasons.ts'
import { mayBe, mayReturn, returned, worthBack, type Stop } from './order.ts'
import { billsAfter, kindOf, potFor, potNow, wrongPay, type Pot } from './pay.ts'
import { salesChannelOf, sellerOf } from './sales.ts'
import { invoiceLines } from './sold.ts'
import { stockStop } from './selling.ts'
import { keep, leave, letGo, putBack, short, stampLines } from './shelf.ts'

/** The part that is paid ahead is not here yet, and nobody let it through. */
export const isShort = (box: Pick<Box, 'all' | 'one'>, order: Order): boolean => { const asked = order.state === 'confirmed' || order.state === 'ready' ? aheadOf(box, order) : undefined; return !!asked?.left && !isPassed(order, asked.need) }
/** Brings an order to another state. What it names on a shelf goes with it (`shelf.ts`). Gives why not. */
export function bring(box: Box, id: string, to: OrderState, why?: string, creditOverride?: Order['creditOverride']): Stop | undefined {
  const order = box.one('order', id), stop = order ? mayBe(order, to) ?? (to === 'draft' && potNow(box, order).bills.length ? 'billed' : (to === 'ready' || to === 'over') && isShort(box, order) ? 'ahead' : to === 'over' ? short(box, order) : to === 'confirmed' ? stockStop(box, [{ of: 'order', item: id, was: order, now: { ...order, state: to }, by: box.me }]) : undefined) : 'gone'
  if (!order || stop) return stop
  box.together(() => {
    const stamped = to === 'confirmed' && order.state === 'draft' ? stampLines(box, order.lines) : undefined
    const { ahead } = to === 'confirmed' ? heldAhead(box, order, { ...order, state: to }) : order
    box.patch('order', id, { ...(creditOverride ? { creditOverride } : {}), ...(stamped ? { lines: stamped } : {}), ...(ahead === order.ahead ? {} : { ahead }), state: to, steps: [...order.steps, { id: newId(), to, by: box.me, at: Date.now(), ...(why?.trim() ? { why: why.trim() } : {}) }] })
    const now = box.one('order', id) ?? order
    if (to === 'over') leave(box, now); else if (to === 'confirmed') { if (stamped && order.placed?.holds) letGo(box, order); keep(box, now) } else if (to !== 'ready') letGo(box, now)
    // An invoice nobody has seen yet goes with it. One that went out is cancelled on its own page.
    if (to === 'cancelled') for (const bill of potNow(box, order).bills) if (bill.state === 'draft') box.drop('bill', bill.id)
  })
}
/** Some of it, or all of it, came back. `shelf`: it goes back where it was. */
export function comeBack(box: Box, id: string, lines: OrderBack['lines'], { why, shelf, credit, ticket }: { ticket?: Pick<OrderBack, 'id' | 'counter'>; why?: string; shelf?: boolean; /** So much of it stays with us for their next order. */ credit?: number } = {}): Stop | undefined {
  const order = box.one('order', id), stop = order ? mayReturn(order, lines) : 'gone'
  if (!order || stop) return stop
  // What lies on the shelf again is told by when it came: this return begins after the last thing the one before it laid there.
  const at = order.back?.length ? box.all('trip').reduce((last, one) => (one.order === id ? Math.max(last, one.at + 1) : last), Date.now()) : Date.now()
  box.quietly(() => {
    box.patch('order', id, { back: [...(order.back ?? []), { id: ticket?.id ?? newId(), ...(ticket?.counter ? { counter: ticket.counter } : {}), by: box.me, at, lines, ...(why?.trim() ? { why: why.trim() } : {}), ...(credit ? { credit } : {}) }] })
    if (shelf) putBack(box, order, lines, at)
  })
}

/** An invoice can be written: the order stands, has none yet, and nothing of it came back. */
export const mayBill = (pot: Pot) => !!pot.order && ['confirmed', 'ready', 'over'].includes(pot.order.state) && !pot.bills.length && !returned(pot.order).all
/** The same lines, discounts and tax, so it comes to the same cent. What was paid for the order is paid for it. */
export function billFor(box: Box, order: Order): Bill {
  const row = box.one('row', order.row), mail = row && box.one('table', row.table)?.fields.find((field) => field.type === 'email')
  const term = termFor(box, order.row), last = order.parts?.at(-1)?.on
  return newBill(box.begins?.('bill') ?? box.all('bill'), 'in', order.currency, box.me, {
    ...(last && last > inDays(0) ? { due: last } : term.says ? { due: inDays(term.days) } : {}),
    who: order.who, order: order.id, ...(order.row ? { row: order.row } : {}), ...(mail && row.values[mail.id] ? { email: String(row.values[mail.id]) } : {}), ...onPaper(box, order.row), ...(order.off ? { off: order.off } : {}), ...(order.promo ? { promo: { code: order.promo.code, cents: order.promo.cents } } : {}), ...(order.taxIn ? { taxIn: true } : {}), ...invoiceLines(order),
    channel: salesChannelOf(order), ...(order.subSource?.trim() ? { subSource: order.subSource.trim() } : {}), seller: sellerOf(order),
  })
}

export interface Paid { /** The key of this one: the page makes it when it opens, so asking twice is asking once. */ id?: string; /** What else it goes by: a line of the bank, a sale. */ key?: string; order?: string; bill?: string; way: PayWay; amount: number; back?: boolean; why?: string; /** The day the bank says. */ on?: string; /** At the counter: which drawer, what was handed over, and what rounding made of it. */ drawer?: string; given?: number; round?: number }
/** Writes one payment, and what it means for the invoice. It is not a step that undo takes back: a wrong one is turned back. */
export function pay(box: Box, paid: Paid): Stop | Payment {
  const pot = potFor(box, paid), there = box.one('payment', paid.id)
  if (!pot) return 'gone'
  const one = drafted(box, pot, paid)
  return there ? (ASKED.every((key) => same(there[key], one[key])) ? there : 'entry') : write(box, pot, one)
}
/** What a payment asks for: the same key with one of these changed is another request. */
const ASKED = ['dir', 'way', 'amount', 'currency', 'order', 'bill'] as const
/** Why it could not be written, before anything is. */
export const mayPay = (box: Box, paid: Paid): Stop | undefined => { const pot = potFor(box, paid); return pot ? wrongPay(box, drafted(box, pot, paid)) : 'gone' }
function drafted(box: Pick<Box, 'me'>, pot: Pot, { id, key, bill, way, amount, back, why, on: day, drawer, given, round }: Paid): Payment {
  const on = pot.order?.id, paper = bill ?? pot.bills.at(-1)?.id
  return { id: id ?? newId(), ...(key ? { key } : {}), ...(!back && amount > pot.owes ? { over: true as const } : {}), dir: back ? 'back' : 'in', way, for: back ? (amount >= pot.paid ? 'rest' : 'part') : kindOf(pot, amount), amount, currency: pot.currency, ...(on ? { order: on } : {}), ...(paper ? { bill: paper } : {}), ...(why?.trim() ? { why: why.trim() } : {}), ...(day ? { on: day } : {}), ...(drawer ? { drawer } : {}), ...(given === undefined ? {} : { given }), ...(round ? { round } : {}), by: box.me, at: Date.now() }
}
/** Several payments for one thing, each as it stands after the ones before it. The first that is wrong is named, and nothing is written yet. */
export function draftParts(box: Box, { order, bill, parts, drawer }: { order?: string; bill?: string; parts: readonly { id: string; way: PayWay; amount: number; on: string }[]; drawer?: string }): { at: number; stop: Stop } | Payment[] {
  const made: Payment[] = [], here = { all: ((of) => (of === 'payment' ? [...box.all('payment'), ...made] : box.all(of))) as Box['all'], one: ((of, id) => (of === 'payment' ? made.find((one) => one.id === id) ?? box.one('payment', id) : box.one(of, id))) as Box['one'],
    linked: ((of, field, value) => { const some = box.linked?.(of, field, value); return some && of === 'payment' ? [...some, ...made.filter((one) => one[field as 'order' | 'bill'] === value)] : some }) as Box['linked'] }
  if (!parts.length) return { at: 0, stop: 'amount' }
  for (const [at, { id, way, amount, on }] of parts.entries()) {
    const pot = potFor(here, { order, bill }); if (!pot) return { at, stop: 'gone' }
    const { over: _over, ...one } = drafted(box, pot, { id, order, bill, way, amount, on, ...(way === 'cash' && drawer && on === inDays(0) ? { drawer } : {}) }), stop = wrongPay(here, one)
    if (stop) return { at, stop }
    made.push(one)
  }
  return made
}
/** All of them, and what they mean for the invoice, as one step. */
export function writeParts(box: Box, on: { order?: string; bill?: string }, made: readonly Payment[]): void {
  const before = potFor(box, on)!, last = made.map((one) => one.on ?? inDays(0)).sort().at(-1)!
  box.quietly(() => { for (const one of made) box.put('payment', one); settle(box, before, last) })
}
const settle = (box: Box, before: Pot, day: string) => { for (const { bill, state } of billsAfter(before, potFor(box, { order: before.order?.id, bill: before.bills[0]?.id ?? before.entries[0]?.bill })!)) box.patch('bill', bill.id, { state, paid: state === 'paid' ? day : undefined }) }
/** A wrong one: another that takes it back, with the reason. */
export function turnBack(box: Box, id: string, why: string | Because): Stop | Payment { const was = box.one('payment', id), pot = was && potFor(box, was); return pot ? write(box, pot, turned(box, was, why)) : 'gone' }
export const mayTurn = (box: Box, id: string, why: string | Because): Stop | undefined => { const was = box.one('payment', id); return was && potFor(box, was) ? wrongPay(box, turned(box, was, why)) : 'gone' }
/** The cash goes back into the drawer it came from while that one is open. */
function turned(box: Box, { why: _why, given: _given, papers: _papers, key: _key, again: _again, over: _over, reason: _reason, drawer, ...was }: Payment, why: string | Because): Payment {
  const stands = !!drawer && !box.one('drawer', drawer)?.closed
  return { ...was, ...(stands ? { drawer } : {}), id: newId(), dir: was.dir === 'in' ? 'back' : 'in', turns: was.id, ...(reasoned(box.one('house', 'house'), why) ?? { why: '' }), by: box.me, at: Date.now() }
}
/** One that is written out already, as part of something bigger that somebody agreed to. */
export function bookPays(box: Box, one: Payment): Stop | Payment { const pot = potFor(box, one); return pot ? write(box, pot, one) : 'gone' }
function write(box: Box, pot: Pot, one: Payment): Stop | Payment {
  const stop = wrongPay(box, one)
  if (stop) return stop
  box.quietly(() => { box.put('payment', one); settle(box, pot, one.on ?? inDays(0)) })
  return one
}

/** Whose it is to see to: whoever looks after it, and for an agent whoever answers for that agent. */
export function keepersOf(box: Box, order: Order): string[] { const id = order.whose ?? order.by, one = box.one('person', id); return one && !one.agent && !one.left ? [id] : answers(box, id, 'deed') }
/** It is in the book, or on its way there. What a rule holds until somebody says yes is not, and the shell says so by itself. */
export const isKept = async (box: Box) => (await box.settled()).state !== 'refused'

// ---- what goes back needs a second person
type Edited = Pick<Change, 'of' | 'item' | 'was' | 'now'> & Partial<Pick<Change, 'by'>>
/** Goods or money of one sale that go back. `hands`: who wrote the sale and who took money for it. */
export interface Reversal { kind: ReversalKind; key: string; sale: string; amount: number; currency: string; why: string; hands: string[]; /** Given back over a counter. Whoever sold it often gives it back too, so there anybody but whoever asks may say yes. */ till?: boolean; /** A set-off between three that is undone: no money goes back, and two people agreed to it. Another owner or a deputy than whoever asks says yes, also the one who booked it. */ owner?: true }
/** Whoever wrote the sale and whoever took its money. What came in over the web, from a marketplace or from a buyer's own page was written by nobody here. An agent's hands are those of whom it works for. */
export function handsOn(here: Pick<World, 'all' | 'one'>, order: Order | undefined, bill?: Bill): string[] {
  const all = new Set<string>(), add = (id: string | undefined) => { const one = here.one('person', id); if (!id) return; all.add(id); if (one?.agent && one.boss) all.add(one.boss) }
  if (order && !order.placed && !order.market && !order.saw) add(order.by)
  if (!order) add(bill?.by)
  for (const one of (order || bill ? potFor(here, order ? { order: order.id } : { bill: bill!.id }) : undefined)?.entries ?? []) if (one.dir === 'in' && !one.turns) add(one.by)
  return [...all]
}
/** The payments that set-offs wrote which these edits undo as a whole. One that says money moved (`way`) is not among them. */
const setOffBack = (here: Pick<World, 'one'>, changes: readonly Edited[]): Set<string> => new Set(changes.flatMap(({ of, item, now }) =>
  of === 'triOffset' && (now as { state?: string } | null)?.state === 'undone' ? here.one('triOffset', item)?.settled?.payments ?? [] : []))
/** What of these edits gives goods or money back: a return, a payment out or turned round, and an order that is called off after somebody paid for it. */
export function reversalsIn(here: Pick<World, 'all' | 'one'>, changes: readonly Edited[]): Reversal[] {
  const sale = (id: string) => here.one('order', id) ?? changes.findLast((one) => one.of === 'order' && one.item === id)?.now as Order | undefined
  const setOff = setOffBack(here, changes)
  return changes.flatMap(({ of, item, was, now }): Reversal[] => {
    if (of === 'order' && was && now) {
      const had = was as Order, next = now as Order, at = { sale: had.id, currency: had.currency, hands: handsOn(here, had) }, paid = next.state === 'cancelled' && had.state !== 'cancelled' ? potFor(here, { order: had.id })?.paid ?? 0 : 0
      return [...(next.back ?? []).slice(had.back?.length ?? 0).map((back, n): Reversal => ({ ...at, kind: 'return', key: back.id, amount: worthBack({ ...had, back: next.back!.slice(0, (had.back?.length ?? 0) + n) }, back.lines), why: back.why ?? '', ...(back.counter ? { till: true, hands: [] } : {}) })),
        ...(paid > 0 ? [{ ...at, kind: 'void', key: `void/${had.id}`, amount: paid, why: next.steps.at(-1)?.why ?? '' } satisfies Reversal] : [])]
    }
    if (of !== 'payment' || was || (now as Payment | null)?.dir !== 'back') return []
    const one = now as Payment, bill = here.one('bill', one.bill), order = one.order ?? bill?.order
    return [{ kind: 'refund', key: item, sale: order ?? one.bill ?? item, amount: one.amount, currency: one.currency, why: one.why ?? '', hands: handsOn(here, order ? sale(order) : undefined, bill), ...(one.drawer ? { till: true, hands: [] } : one.way === 'other' && one.turns && setOff.has(one.turns) ? { owner: true, hands: [] } : {}) }]
  })
}
/** So much cash goes back over the counter on one person's word. The shop sets it; until then it is about forty dollars. */
const USUAL_BACK: Record<string, number> = { VND: 1_000_000, JPY: 5_000, KRW: 50_000 }
export const cashBackOf = (house: Pick<House, 'till' | 'currency'> | undefined): number => house?.till?.backOver ?? USUAL_BACK[house?.currency ?? ''] ?? 4_000
/** An old thing that comes off the sale, or goes back when the sale is off: what it stood for is turned round, and no money leaves the drawer (`till/trade-in.ts`). */
const isThing = (here: Pick<World, 'one'>, changes: readonly Edited[], one: Payment): boolean => one.way === 'other' && !!one.turns
  && changes.some(({ of, item, now }) => { const was = of === 'tradeIn' && ['undone', 'returned'].includes((now as { state?: string } | null)?.state ?? '') ? here.one('tradeIn', item) : undefined; return !!was && was.payment === one.turns && one.amount <= was.cents })
/** What goes back over the counter and is more than one person decides: every bank transfer, and cash above what the shop set, counted over one receipt so that it is not split. What an exchange pays in again at once never left. */
export function overCounter(here: Pick<World, 'all' | 'one'>, changes: readonly Edited[]): Payment[] {
  const house = here.one('house', 'house'), fresh = changes.flatMap(({ of, was, now }) => (of === 'payment' && !was && now ? [now as Payment] : [])), backs = fresh.filter((one) => one.dir === 'back' && !!one.drawer && !isThing(here, changes, one))
  if (!backs.length) return []
  const saleOf = (one: Payment) => one.order ?? here.one('bill', one.bill)?.order ?? one.bill
  const cash = (one: Payment) => one.way !== 'transfer', again = fresh.filter((one) => one.dir === 'in' && !!one.drawer && cash(one)).reduce((n, one) => n + one.amount, 0)
  const paidBack = (sale: string | undefined) => here.all('payment').filter((one) => one.dir === 'back' && !!one.drawer && cash(one) && !!sale && saleOf(one) === sale && !fresh.some((each) => each.id === one.id)).reduce((n, one) => n + one.amount, 0)
  return backs.filter((one) => !cash(one) || one.currency !== house?.currency
    || backs.filter((each) => cash(each) && saleOf(each) === saleOf(one)).reduce((n, each) => n + each.amount, 0) - again + paidBack(saleOf(one)) > cashBackOf(house))
}
/** Our ids as the shop rules write them. Two that would be written alike count as one person, so a doubt never lets anything through. */
const tag = (id: string) => `id/${encodeURIComponent(id).replace(/[^A-Za-z0-9._:/-]/g, '.').slice(0, 120)}`
/** May this one say yes to it? Somebody who works here, who did not ask for it, did not write the sale and took no money for it. Being an owner changes nothing. */
export function maySecond(here: Pick<World, 'one'>, one: Omit<Reversal, 'till'>, approver: string, requester: string, at = Date.now()): boolean {
  const who = here.one('person', approver)
  if (!who || !works(who) || (one.owner && !isDeputyOrOwner(here, who))) return false
  // A hand that is the approver's own other login is their own hand.
  const by = (id: string) => tag(samePerson(who, here.one('person', id)) ? approver : id)
  const access = { actor: tag(approver), grants: ['orders-pos.read', 'orders-pos.write', 'orders-pos.credit.issue', 'orders-pos.void'], verified: one.kind === 'void' ? 'orders-pos.void' : 'orders-pos.credit.issue' }, why = one.why.trim()
  try {
    for (const hand of one.hands.length ? one.hands : [requester]) approveReversal([], { key: tag(one.key), kind: one.kind, sale: tag(one.sale), amountMinor: BigInt(one.amount), currency: one.currency, requesterId: by(requester), cashierId: by(hand),
      // A reason is asked for where it is written down (`why` in the words of an order). This only says who.
      reason: why.length < 3 ? `${one.kind}: ${why}` : why.slice(0, 500), at: new Date(at).toISOString() }, access)
    return true
  } catch (error) {
    if (error instanceof DutyRefusal) return false
    throw error
  }
}
/** A yes to a held step that gives something back: one of those who said it has to be a second person. The step itself is held by the sentences in `yes/gate.ts`. */
export function secondStop(here: World, changes: readonly Edited[]): 'second' | undefined {
  for (const { of, was, now, by } of changes) {
    const asked = of === 'deed' ? was as Deed | null : null
    if (!asked?.gates || asked.state !== 'asks' || (now as Deed | null)?.state !== 'done') continue
    const said = [...(by ? [by] : []), ...(asked.yes ?? []).map((one) => one.by)]
    if (reversalsIn(here, changes).some((one) => !said.some((who) => maySecond(here, one, who, asked.by)))) return 'second'
  }
}
