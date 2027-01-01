// origin: siso build. What a business that sells looks at first in the morning, worked out of what is written down anyway: what was sold, what came
// in, who owes, what runs out, and what stands out of line. Only the house's own money is added up; other money is counted apart. Pure.
import type { Box } from '../base/box.ts'
import type { Bill, Deed, Order, Payment, PayWay } from '../base/model.ts'
import { hrefOf } from '../base/links.ts'
import { to } from '../base/words.ts'
import type { Ask } from '../modules.tsx'
import { awayOf, lateOld } from '../debts/owed.ts'
import { onTheWay } from '../debts/way.ts'
import { agreed, askedWith } from '../money/agree.ts'
import { dueTotal } from '../proof/known.ts'
import { billSum, inDays, isLate as lateBill, minor, open } from '../money/sums.ts'
import { bySoon, isLate, needOf, type Need } from '../order-rules/heaps.ts'
import { bringsBack, leftOf, sumOf, worthOf } from '../order-rules/api.ts'
import { owedNetOf } from '../order-rules/index.ts'
import { owedOf, viewTill, type OwedSummary, type Pot } from '../order-rules/pay.ts'
import { causes } from '../snags/cause.ts'
import { isOpen } from '../snags/snags.ts'
import { soonOver } from '../stock/goods.ts'
import { itemsOf } from '../stock/shelf.ts'
import { stockOf } from '../stock/stock.ts'
import { dayAt, dayKey } from '../fields/api.ts'
import { marked } from '../money/moved.ts'

const HOUR = 3_600_000
export const ownMoney = (box: Pick<Box, 'one'>) => box.one('house', 'house')?.currency ?? 'USD'
/** When it was sold: the moment somebody said yes to the customer, or it went over the counter. */
export const soldAt = (order: Order): number | undefined => (order.state === 'cancelled' ? undefined : order.steps.find((one) => one.to === 'confirmed' || one.to === 'over')?.at)
/** So many days before, at the same hour of the clock. */
const back = (at: number, days: number) => { const day = new Date(at); day.setDate(day.getDate() - days); return day.getTime() }
const startOf = (at: number) => { const day = new Date(at); day.setHours(0, 0, 0, 0); return day.getTime() }
const monthOf = (at: number, off = 0) => { const day = new Date(startOf(at)); day.setDate(1); day.setMonth(day.getMonth() + off); return day.getTime() }
/** This moment in the month before; its last moment, when it had fewer days. */
const monthBack = (now: number) => Math.min(monthOf(now, -1) + (now - monthOf(now)), monthOf(now) - 1)

export interface Sold { cents: number; many: number }
/** What the first page measures: this day, the last seven, or this month. */
export type Span = 'day' | 'week' | 'month'
/** The same, and the whole day before: what a morning opens on until something is sold. */
export type Shown = Span | 'last'
export const SHOWN: readonly Shown[] = ['last', 'day', 'week', 'month']
/** How far the sum had come by then. `at`: the hour of the clock ("9"), or the day ("2026-12-24"). `now` ends where the clock stands; `before` is the time before, whole. */
export interface Point { at: string; now?: number; before: number }
export interface Best { /** The row it is. */ id: string; many: number; cents: number }
export interface Takings {
  sold: Sold; /** The time before, as far as this one has come: a morning is not measured against a whole day. */ was: Sold
  course: Point[]; /** What brought in most, first. */ best: Best[]; /** Sold in other money, and in no sum here. */ others: number }
const daysFrom = (from: number, many: number) => Array.from({ length: many }, (_, n) => dayKey(back(from, -n)))
const HOURS = Array.from({ length: 24 }, (_, n) => String(n)), hourOf = (at: number) => String(new Date(at).getHours())
/** The places on the line, those of the time before under them, and when each of the two begins and how far it goes. */
function spanOf(span: Span, now: number) {
  if (span === 'day') return { from: startOf(now), was: startOf(back(now, 1)), til: back(now, 1), end: startOf(now), slots: HOURS, under: HOURS, slot: hourOf }
  if (span === 'week') return { from: startOf(back(now, 6)), was: startOf(back(now, 13)), til: back(now, 7), end: startOf(back(now, 6)), slots: daysFrom(startOf(back(now, 6)), 7), under: daysFrom(startOf(back(now, 13)), 7), slot: dayKey }
  const from = monthOf(now), was = monthOf(now, -1), long = (one: number, next: number) => Math.round((next - one) / (24 * HOUR))
  return { from, was, til: monthBack(now), end: from, slots: daysFrom(from, long(from, monthOf(now, 1))), under: daysFrom(was, long(was, from)), slot: dayKey }
}
/** The first moment any of the four looks back to at `now`: sales before it are in no figure here. */
export const sinceOf = (now: number): number => Math.min(spanOf('day', startOf(now) - 1).was, spanOf('week', now).was, spanOf('month', now).was)
/** What some sales come to in a time, beside the time before, and the way they came there. What a sale is, and when, is said by whoever hands them in. */
export function courseOf(sales: Iterable<{ at: number; currency: string; cents: number }>, currency: string, now: number, span: Span = 'day'): Omit<Takings, 'best'> {
  const { from, was, til, end, slots, under, slot } = spanOf(span, now), sold: Sold = { cents: 0, many: 0 }, had: Sold = { cents: 0, many: 0 }, mine = slots.map(() => 0), theirs = slots.map(() => 0), last = slots.length - 1
  let others = 0
  for (const { at, currency: money, cents } of sales) {
    if (!(at <= now && at >= was)) continue
    if (money !== currency) { if (at >= from) others += 1; continue }
    if (at < end) { theirs[Math.min(last, under.indexOf(slot(at)))]! += cents; if (at <= til) { had.cents += cents; had.many += 1 } }
    if (at < from) continue
    sold.cents += cents; sold.many += 1; mine[slots.indexOf(slot(at))]! += cents
  }
  const here = slots.indexOf(slot(now)); let a = 0, z = 0
  const whole = slots.map((at, n): Point => { a += mine[n]!; z += theirs[n]!; return n <= here ? { at, now: a, before: z } : { at, before: z } })
  // A day is drawn from the hour before the first sale until the shop has gone quiet, not from midnight.
  const first = whole.findIndex((one) => one.now || one.before), quiet = Math.max(here, whole.findIndex((one) => one.before === z))
  return { sold, was: had, others, course: span === 'day' && first >= 0 ? whole.slice(Math.max(0, first - 1), Math.min(last, quiet + 1) + 1) : whole }
}
/** What was ordered, on the day somebody said yes, with tax and less what came back: how the orders come in, and what goes out most. What the business sold is
 *  another sum, and one for every page (./sales.ts). */
export function takingsOf(orders: Order[], currency: string, now: number, span: Span = 'day'): Takings {
  const { from } = spanOf(span, now), best = new Map<string, Best>(), came: { at: number; currency: string; cents: number }[] = []
  for (const order of orders) {
    const at = soldAt(order)
    if (at === undefined) continue
    came.push({ at, currency: order.currency, cents: order.currency === currency ? worthOf(order) : 0 })
    if (at > now || at < from || order.currency !== currency) continue
    const sums = sumOf(order).lines
    order.lines.forEach((line, n) => { const left = leftOf(order, line); if (!line.stock || left <= 0) return; const one = best.get(line.stock) ?? { id: line.stock, many: 0, cents: 0 }; one.many += left; one.cents += Math.round((sums[n]!.all * left) / line.count); best.set(line.stock, one) })
  }
  return { ...courseOf(came, currency, now, span), best: [...best.values()].sort((one, two) => two.cents - one.cents || two.many - one.many) }
}
/** How much more or less than before, in whole percent. Nothing before: there is nothing to say. */
export const changeOf = (now: number, before: number): number | undefined => (before > 0 ? Math.round(((now - before) / before) * 100) : undefined)

export interface CameIn { /** What came, less what went back. */ cents: number; ways: { way: PayWay; cents: number }[]; many: number }
export function cameIn(payments: Payment[], currency: string, now: number, /** What no money moved for (`money/moved.ts`). */ instead: (one: Payment) => unknown = marked): CameIn {
  const from = startOf(now), ways = new Map<PayWay, number>(), mine = payments.filter((one) => one.at >= from && one.at <= now && one.currency === currency && !instead(one))
  for (const one of mine) ways.set(one.way, (ways.get(one.way) ?? 0) + (one.dir === 'in' ? one.amount : -one.amount))
  return { cents: [...ways.values()].reduce((n, one) => n + one, 0), many: mine.length, ways: [...ways].filter(([, cents]) => cents).map(([way, cents]) => ({ way, cents })).sort((a, z) => z.cents - a.cents) }
}

export interface Owed { cents: number; bills: number; who: number; /** Their names, whoever owes most first. */ by: string[] }
/** Of what customers owe, what is past its due date. */
export function lateOf(owed: OwedSummary, old: ReturnType<typeof lateOld> = []): Owed {
  const by = new Map(owed.customers.filter((one) => one.late > 0).map((one) => [one.key, { who: one.who, late: one.late }]))
  for (const one of old) by.set(one.key, { who: by.get(one.key)?.who ?? one.who, late: (by.get(one.key)?.late ?? 0) + one.owes })
  return { cents: old.reduce((n, one) => n + one.owes, owed.late), bills: owed.pieces.filter((one) => one.late).length + old.length, who: by.size, by: [...by.values()].sort((a, z) => z.late - a.late).map((one) => one.who) }
}
/** What customers owe that is past its due date, as the page "Who owes" adds it up: old debts too, less what is on its way. */
export function owedLate(box: Pick<Box, 'all' | 'one'>, currency: string, today: string, till = viewTill(box)): Owed {
  const away = awayOf(box, onTheWay(box, today, till))
  return lateOf(owedOf(box, currency, today, { till, away }), lateOld(box, currency, today, away))
}

export interface Shelf { /** How many are kept count of at all. */ kinds: number; /** Nothing left. */ none: number; /** Time to order, the empty ones too. */ order: number; table?: string; /** The one it presses with most. */ row?: string }
export function shelfOf(box: Box, today: string): Shelf { const work = shelfSteps(box, today); for (;;) { const step = work.next(); if (step.done) return step.value } }
/** The same a few things at a time, for whoever lets others go between them. The box must not change meanwhile. */
export function* shelfSteps(box: Box, today: string): Generator<void, Shelf> {
  const out: Shelf = { kinds: 0, none: 0, order: 0 }
  for (const table of box.all('table')) if (stockOf(table)) {
    const rows = box.all('row').filter((one) => one.table === table.id && !one.bin)
    for (let n = 0; n < rows.length; n += 50) {
      for (const one of itemsOf(box, table, rows.slice(n, n + 50), today)) {
        if (one.stand === 'blank') continue
        out.kinds += 1
        if (one.stand === 'none') out.none += 1
        if (one.order) { out.order += 1; out.table ??= table.id; out.row ??= one.row.id }
      }
      yield
    }
  }
  return out
}

/** Something out of line. `page`: the place it is put right in, so nobody is sent to one they do not have. */
export interface Eye { id: 'late' | 'confirm' | 'spare' | 'owe' | 'order' | 'date' | 'drawer' | 'bills' | 'wrong'; page: string; href: string; many: number; tone?: 'warn' | 'crit'; cents?: number; since?: number; name?: string }
export function eyesOf(box: Box, now: number, shelf = shelfOf(box, dayKey(now))): Eye[] {
  const today = dayKey(now), currency = ownMoney(box), till = viewTill(box), orders = box.all('order').map((order) => ({ order, pot: till.order(order) })), needs = (what: Need) => orders.filter(({ order, pot }) => needOf(order, pot) === what)
  const sum = (some: { order: Order; pot: Pot }[], what: 'owes' | 'spare') => some.reduce((n, { order, pot }) => (order.currency === currency ? n + pot[what] : n), 0), only = (some: { order: Order }[]) => (some.length === 1 ? to('orders', some[0]!.order.id) : to('orders'))
  const out: Eye[] = [], say = (one: Eye) => { if (one.many) out.push(one) }
  const late = orders.filter(({ order }) => isLate(order, today)), confirm = needs('confirm'), spare = needs('spare'), owed = owedNetOf(box, currency, today, till)
  say({ id: 'late', page: 'orders', href: only(late), many: late.length, tone: 'crit' })
  say({ id: 'confirm', page: 'orders', href: only(confirm), many: confirm.length })
  say({ id: 'spare', page: 'orders', href: only(spare), many: spare.length, tone: 'warn', cents: sum(spare, 'spare') })
  say({ id: 'owe', page: 'orders', href: owed.pieces.length === 1 && owed.pieces[0]!.of === 'order' ? to('orders', owed.pieces[0]!.id) : to('orders'), many: owed.pieces.length, cents: owed.total })
  say({ id: 'order', page: 'tables', href: to('tables', shelf.table, 'order'), many: shelf.order, tone: shelf.none ? 'warn' : undefined })
  const lots = box.all('table').filter(stockOf).flatMap((table) => soonOver(box, table, today))
  say({ id: 'date', page: 'tables', href: lots[0] ? hrefOf(box, { of: 'row', id: lots[0].row.id }) : '', many: lots.length, tone: lots.some(({ lot }) => lot.past) ? 'crit' : 'warn' })
  const drawers = box.all('drawer').filter((one) => !one.closed && dayKey(one.at) < today).sort((a, z) => a.at - z.at)
  say({ id: 'drawer', page: 'till', href: to('till', 'drawer'), many: drawers.length, tone: 'warn', since: drawers[0]?.at, name: drawers[0]?.till })
  const pays = box.all('bill').filter((one: Bill) => one.way === 'out' && open(one) && agreed(box, one) && one.due <= inDays(3, now))
  say({ id: 'bills', page: 'money', href: pays.length === 1 ? to('money', pays[0]!.id) : to('money'), many: pays.length, tone: pays.some((one) => lateBill(one, today)) ? 'crit' : undefined, cents: dueTotal(pays, currency) })
  const wrong = box.all('snag').filter(isOpen)
  say({ id: 'wrong', page: 'problems', href: to('problems'), many: wrong.filter((one) => one.how === 'said').length + causes(wrong).length })
  return out
}

/** Orders to see to by tonight, the soonest first; what already asks for a yes above is not said twice. */
export function ordersNow(box: Pick<Box, 'all' | 'one'>, today: string, said: ReadonlySet<string>): { order: Order; need: Need; pot: Pot }[] {
  const till = viewTill(box)
  return box.all('order').filter((one) => !!one.day && one.day <= today && !said.has(to('orders', one.id))).sort(bySoon).flatMap((order) => { const pot = till.order(order), need = needOf(order, pot); return need === 'make' || need === 'hand' || need === 'confirm' ? [{ order, need, pot }] : [] })
}

/** The thing a question is about: an order asks once for every step it takes ("order 1040 draft"), anything else by its own name. */
export const thingIn = (id: string) => /^order (\S+) \w+$/.exec(id)?.[1] ?? id
/** What a thing that waits for a yes comes to, when it is about money. */
export function sumIn(box: Pick<Box, 'one' | 'all'>, id: string): { cents: number; currency: string } | undefined {
  const order = box.one('order', thingIn(id)), bill = box.one('bill', id), deed = box.one('deed', id)
  if (order) return { cents: sumOf(order).all, currency: order.currency }
  if (bill) {
    const cents = dueTotal(askedWith(box, bill), bill.currency)
    return cents === undefined ? undefined : { cents, currency: bill.currency }
  }
  return deed && sumOfDeed(deed)
}
export function sumOfDeed(deed: Pick<Deed, 'changes'>): { cents: number; currency: string } | undefined {
  for (const { of, now, was } of deed.changes) {
    if (of === 'payment' && now) return { cents: (now as Payment).amount, currency: (now as Payment).currency }
    if (of === 'bill' && (now ?? was)) { const bill = (now ?? was) as Bill; return bill.amountHidden ? undefined : { cents: billSum(bill).all, currency: bill.currency } }
    if (of === 'order' && (now ?? was)) { const order = (now ?? was) as Order; return { cents: bringsBack(was as Order | null, now as Order | null)?.all ?? sumOf(order).all, currency: order.currency } }
  }
  return undefined
}
/** The words and the sum of it apart, so the sums stand under each other. */
export function apart(box: Pick<Box, 'one' | 'all'>, ask: Pick<Ask, 'id' | 'title' | 'line'>): { title: string; line?: string; sum?: string } {
  const sum = sumIn(box, ask.id)
  if (!sum || !sum.cents) return { title: ask.title, line: ask.line }
  const own = ownMoney(box), said = [minor(sum.cents, sum.currency, sum.currency === own), minor(sum.cents, sum.currency)], found = said.find((one) => ask.title.includes(one))
  const title = found ? ask.title.replace(found, '').replace(/\s*[,·:]?\s*$/, '').replace(/\s{2,}/g, ' ').trim() : ask.title
  const first = said.find((one) => ask.line?.startsWith(one)), line = first ? ask.line!.slice(first.length).replace(/^[.,\s·]+/, '') : ask.line
  return { title: title || ask.title, line, sum: said[0]! }
}
/** How long ago, in one short unit: minutes, hours, days. */
export function agoOf(at: number, now: number): { n: number; of: 'm' | 'h' | 'd' } { const gone = Math.max(0, now - at), hours = Math.floor(gone / HOUR); return hours < 1 ? { n: Math.floor(gone / 60_000), of: 'm' } : hours < 24 ? { n: hours, of: 'h' } : { n: Math.max(1, Math.round((startOf(now) - startOf(at)) / (24 * HOUR))), of: 'd' } }
/** So many days until then: below nothing is late. */
export const daysUntil = (day: string, today: string) => Math.round((dayAt(day) - dayAt(today)) / (24 * HOUR))

/** Bounded preview of the authorised shop. Product lists and customer names
 * stay on the detail pages. */
export interface Overview {
  now: number
  currency: string
  zone: string
  sales: Record<Shown, Omit<Takings, 'best'>>
  came: CameIn
  last: CameIn
  owed: Omit<Owed, 'by'>
  shelf: Shelf
  badges: Pick<Eye, 'id' | 'page' | 'many' | 'cents' | 'tone'>[]
}
