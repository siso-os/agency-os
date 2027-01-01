// origin: siso build. SQLite-backed /api/boot, overview summaries and startup job guards so
// opening a workspace and serving /api/boot never loads orders, bills, payments or rows into RAM.
import { Box } from '../base/box.ts'
import { KINDS, PAGED, type Bill, type Drawer, type Held, type Kind, type Kinds, type Order, type Payment, type PayWay, type Person, type Row, type Snag, type Table, type Transit } from '../base/model.ts'
import { dayKey } from '../fields/api.ts'
import { agreed } from '../money/agree.ts'
import { dueTotal } from '../proof/known.ts'
import { insteadIn } from '../money/moved.ts'
import { inDays, isLate as lateBill } from '../money/sums.ts'
import { WAYS } from '../order-rules/book.ts'
import { sumOf, worthOf } from '../order-rules/api.ts'
import { customerKeyOf, orderThread, owedOf, tillOf } from '../order-rules/pay.ts'
import { billKnown } from '../proof/known.ts'
import { closedTo, roleSees } from '../roles/sees.ts'
import { causes } from '../snags/cause.ts'
import { isOpen } from '../snags/snags.ts'
import { soonOver } from '../stock/goods.ts'
import { itemOf } from '../stock/shelf.ts'
import { stockOf } from '../stock/stock.ts'
import { awayOf, lateOld } from '../debts/owed.ts'
import { onTheWay } from '../debts/way.ts'
import { lateOf, ownMoney, shelfSteps, type CameIn, type Overview, type Point, type Shelf, type Sold, type Span } from '../today/board.ts'
import { doneAt, saleOfBill } from '../today/api.ts'
import { bigVisibility, inBites, latestOf, makeReady, seenList, someoneWaits } from './big-query.ts'
import { BIG_KINDS, type BigKind, type BigTables } from './big-tables.ts'
import { ERASED } from './chain.ts'
import { AS_A_ROLE } from './looks.ts'
import { asSeen, sees, type Here } from './sight.ts'
import { keepsSmall, SMALL_KINDS, smallInBites, smallNow, smallTurn, type Small as SmallKinds } from './small-kept.ts'
import { veiled } from './veil.ts'

const HOUR = 3_600_000
const DAY = 24 * HOUR
const HOURS = Array.from({ length: 24 }, (_, n) => String(n))
const WAY_SET = new Set<string>(WAYS)
const MAX_CACHE = 16

const back = (at: number, days: number) => { const d = new Date(at); d.setDate(d.getDate() - days); return d.getTime() }
const startOf = (at: number) => { const d = new Date(at); d.setHours(0, 0, 0, 0); return d.getTime() }
const monthOf = (at: number, off = 0) => { const d = new Date(startOf(at)); d.setDate(1); d.setMonth(d.getMonth() + off); return d.getTime() }
const monthBack = (now: number) => Math.min(monthOf(now, -1) + (now - monthOf(now)), monthOf(now) - 1)
const nextHour = (now: number) => { const d = new Date(now); d.setMinutes(0, 0, 0); d.setHours(d.getHours() + 1); return d.getTime() }
const daysFrom = (from: number, many: number) => Array.from({ length: many }, (_, n) => dayKey(back(from, -n)))

/** Exact fast path for `worthOf(order)` when an order has no returns, discounts, tax or fractional counts. */
function fastWorth(order: Order): number {
  if (order.state === 'cancelled') return 0
  if (order.off || order.back?.length) return worthOf(order)
  let total = 0
  for (const line of order.lines) {
    if (line.off || (line.tax && line.tax !== '0')) return worthOf(order)
    if (!Number.isInteger(line.count) || line.count < 0 || !Number.isInteger(line.price) || line.price < 0) return worthOf(order)
    total += line.price * line.count
    if (!Number.isSafeInteger(total)) return worthOf(order)
  }
  return total
}

/** What an order was sold for, without tax and before anything came back: `sumOf(order).net`, without its sums where a line is only a price and a count. */
function fastNet(order: Order): number {
  if (order.off) return sumOf(order).net
  let total = 0
  for (const line of order.lines) {
    if (line.off || (line.tax && line.tax !== '0') || !Number.isInteger(line.count) || line.count < 0 || !Number.isInteger(line.price) || line.price < 0) return sumOf(order).net
    total += line.price * line.count
    if (!Number.isSafeInteger(total)) return sumOf(order).net
  }
  return total
}

function dayBoundaries(from: number, count: number): number[] {
  const out = new Array<number>(count + 1)
  const d = new Date(from)
  for (let i = 0; i <= count; i++) {
    out[i] = d.getTime()
    d.setDate(d.getDate() + 1)
  }
  return out
}

function findDaySlot(ts: number, bounds: number[]): number {
  const last = bounds.length - 2
  let idx = Math.floor((ts - bounds[0]!) / DAY)
  if (idx < 0) idx = 0
  else if (idx > last) idx = last
  while (idx > 0 && ts < bounds[idx]!) idx -= 1
  while (idx < last && ts >= bounds[idx + 1]!) idx += 1
  return idx
}

interface SpanAccum {
  span: Span
  now: number
  from: number
  was: number
  til: number
  end: number
  slots: string[]
  here: number
  mine: number[]
  theirs: number[]
  sold: Sold
  had: Sold
  others: number
  nextDayStart: number
  mineBounds?: number[]
  theirsBounds?: number[]
  delta: number
}

function makeSpanAccum(span: Span, now: number): SpanAccum {
  if (span === 'day') {
    const from = startOf(now), was = startOf(back(now, 1)), til = back(now, 1), end = from
    const nextDayStart = startOf(back(now, -1))
    const here = new Date(now).getHours()
    return {
      span, now, from, was, til, end, slots: HOURS, here,
      mine: new Array<number>(24).fill(0), theirs: new Array<number>(24).fill(0),
      sold: { cents: 0, many: 0 }, had: { cents: 0, many: 0 }, others: 0,
      nextDayStart, delta: now - til,
    }
  }
  if (span === 'week') {
    const from = startOf(back(now, 6)), was = startOf(back(now, 13)), til = back(now, 7), end = from
    const slots = daysFrom(from, 7)
    const mineBounds = dayBoundaries(from, 7), theirsBounds = dayBoundaries(was, 7)
    return {
      span, now, from, was, til, end, slots, here: 6,
      mine: new Array<number>(7).fill(0), theirs: new Array<number>(7).fill(0),
      sold: { cents: 0, many: 0 }, had: { cents: 0, many: 0 }, others: 0,
      nextDayStart: mineBounds[7]!, mineBounds, theirsBounds, delta: now - til,
    }
  }
  const from = monthOf(now), was = monthOf(now, -1), end = from, til = monthBack(now)
  const long = (a: number, b: number) => Math.round((b - a) / DAY)
  const nMine = long(from, monthOf(now, 1)), nTheirs = long(was, from)
  const slots = daysFrom(from, nMine)
  const mineBounds = dayBoundaries(from, nMine), theirsBounds = dayBoundaries(was, nTheirs)
  const here = findDaySlot(now, mineBounds)
  return {
    span, now, from, was, til, end, slots, here,
    mine: new Array<number>(nMine).fill(0), theirs: new Array<number>(nMine).fill(0),
    sold: { cents: 0, many: 0 }, had: { cents: 0, many: 0 }, others: 0,
    nextDayStart: mineBounds[nMine]!, mineBounds, theirsBounds, delta: now - til,
  }
}

function addOrderToSpan(acc: SpanAccum, at: number, orderCurrency: string, currency: string, worth: number) {
  if (at > acc.now || at < acc.was) return
  if (orderCurrency !== currency) {
    if (at >= acc.from) acc.others += 1
    return
  }
  const last = acc.slots.length - 1
  if (at < acc.end) {
    let slotIdx: number
    if (acc.span === 'day') {
      slotIdx = (acc.end - acc.was === DAY) ? Math.floor((at - acc.was) / HOUR) : new Date(at).getHours()
    } else {
      slotIdx = Math.min(last, findDaySlot(at, acc.theirsBounds!))
    }
    acc.theirs[slotIdx]! += worth
    if (at <= acc.til) { acc.had.cents += worth; acc.had.many += 1 }
    return
  }
  if (at < acc.from) return
  acc.sold.cents += worth
  acc.sold.many += 1
  const slotIdx = acc.span === 'day'
    ? ((acc.nextDayStart - acc.from === DAY) ? Math.floor((at - acc.from) / HOUR) : new Date(at).getHours())
    : findDaySlot(at, acc.mineBounds!)
  acc.mine[slotIdx]! += worth
}

function finishSpan(acc: SpanAccum) {
  const last = acc.slots.length - 1
  let a = 0, z = 0
  const whole = acc.slots.map((at, n): Point => {
    a += acc.mine[n]!
    z += acc.theirs[n]!
    return n <= acc.here ? { at, now: a, before: z } : { at, before: z }
  })
  const first = whole.findIndex((one) => one.now || one.before)
  const quiet = Math.max(acc.here, whole.findIndex((one) => one.before === z))
  const course = acc.span === 'day' && first >= 0
    ? whole.slice(Math.max(0, first - 1), Math.min(last, quiet + 1) + 1)
    : whole
  return { sold: acc.sold, was: acc.had, course, others: acc.others }
}

interface SalesStream {
  currency: string
  now: number
  yesterday: number
  minStart: number
  last: SpanAccum
  day: SpanAccum
  week: SpanAccum
  month: SpanAccum
  /** Something was sold in the time it looks back over. */
  any: boolean
  nextAt: number
}

function makeSalesStream(currency: string, now: number, yesterday: number): SalesStream {
  const last = makeSpanAccum('day', yesterday)
  const day = makeSpanAccum('day', now)
  const week = makeSpanAccum('week', now)
  const month = makeSpanAccum('month', now)
  const minStart = Math.min(last.was, day.was, week.was, month.was)
  return { currency, now, yesterday, minStart, last, day, week, month, any: false, nextAt: nextHour(now) }
}

function feedSale(s: SalesStream, at: number, currency: string, amount: number | (() => number)) {
  if (at > s.now) {
    if (at < s.nextAt) s.nextAt = at
    return
  }
  if (at < s.minStart) return
  s.any = true
  // Track exact future cutoff when `til` crosses this past order.
  if (at > s.day.til && at < s.day.end) { const t = at + s.day.delta; if (t > s.now && t < s.nextAt) s.nextAt = t }
  if (at > s.week.til && at < s.week.end) { const t = at + s.week.delta; if (t > s.now && t < s.nextAt) s.nextAt = t }
  if (at > s.month.til && at < s.month.end) { const t = at + s.month.delta; if (t > s.now && t < s.nextAt) s.nextAt = t }
  const worth = currency !== s.currency ? 0 : typeof amount === 'number' ? amount : amount()
  addOrderToSpan(s.last, at, currency, s.currency, worth)
  addOrderToSpan(s.day, at, currency, s.currency, worth)
  addOrderToSpan(s.week, at, currency, s.currency, worth)
  addOrderToSpan(s.month, at, currency, s.currency, worth)
}

interface CameStream {
  currency: string
  now: number
  nowFrom: number
  yesterday: number
  yestFrom: number
  nowWays: Map<PayWay, number>
  nowMany: number
  yestWays: Map<PayWay, number>
  yestMany: number
  nextAt: number
}

function makeCameStream(currency: string, now: number, yesterday: number): CameStream {
  return {
    currency, now, nowFrom: startOf(now), yesterday, yestFrom: startOf(yesterday),
    nowWays: new Map(), nowMany: 0, yestWays: new Map(), yestMany: 0, nextAt: Infinity,
  }
}

function feedCameStream(c: CameStream, p: Payment) {
  if (p.at > c.now) {
    if (p.at < c.nextAt) c.nextAt = p.at
    return
  }
  if (p.at < c.yestFrom || p.currency !== c.currency) return
  const signed = p.dir === 'in' ? p.amount : -p.amount
  if (p.at >= c.nowFrom) {
    c.nowMany += 1
    c.nowWays.set(p.way, (c.nowWays.get(p.way) ?? 0) + signed)
  } else if (p.at <= c.yesterday) {
    c.yestMany += 1
    c.yestWays.set(p.way, (c.yestWays.get(p.way) ?? 0) + signed)
  }
}

function finishCame(ways: Map<PayWay, number>, many: number): CameIn {
  let cents = 0
  const list: { way: PayWay; cents: number }[] = []
  for (const [way, v] of ways) {
    cents += v
    if (v) list.push({ way, cents: v })
  }
  list.sort((a, z) => z.cents - a.cents)
  return { cents, many, ways: list }
}

type Badge = Overview['badges'][number]
type DailyOverview = Pick<Overview, 'owed' | 'shelf' | 'badges'>

interface CachedOverview {
  now: number
  nextAt: number
  daily: DailyOverview
  overview: Overview
}

export interface BigOverviewReader {
  clear(): void
  /** Build the shared book away from the queue of people opening pages. */
  build(box: Box, settled: () => boolean): Promise<void>
  /** Brings what is kept for the figures up to date, a bit at a time, so the opening that follows finds it done. */
  prepare(args: { box: Box; here: Here; me: Person; as: Person | undefined; now: number; smallHeld: Held; /** Where the log was before `smallHeld` was read. */ from: number; /** Also when everything has to be gone through for it. Without it whoever opens is told `soon` instead of waiting. */ whole?: boolean }): Generator<void, void>
  /** The papers of the whole business something is still to happen with, as `order/…` and `bill/…`, for somebody who may see all three lists. A few too many. */
  open(viewer: { box: Box; here: Here; me: Person }, now: number): Generator<void, string[] | undefined>
  read(args: {
    box: Box
    here: Here
    me: Person
    as: Person | undefined
    shut: boolean
    at: number
    now: number
    smallHeld: Held
    orderCount: number
  }): Overview | 'soon' | undefined
}

// ---- the owner's figures, kept
//
// Every save of an order, bill or payment used to throw the figures of the first page away, and the next one to open the app had all three kinds
// read again. Now the papers that are still open are kept, each with what it comes to, and the log says which to look at again. What is owed is still
// worked out by `owedOf` alone, for one customer at a time: nothing in it goes from one customer to another.

const MOST_BEHIND = 5_000
/** After so many changes the names of the open papers are written down again, so a start has little to catch up with. */
const SAVE_AFTER = 500
const PAPERS = 'open_papers', PAPERS_AS = 3 // Recount balances kept before conversations had their own key.
const NOBODYS: readonly string[] = [], MAX_THEIRS = 4

type Small = Map<Kind, Set<string> | 'all'>
/** The same world, that notes which small kinds are looked at, and asks `big` what a large one may be looked at for. */
function noted(world: Here, small: Small, big: (of: BigKind, id: string | undefined) => void): Here {
  return {
    one: ((of: Kind, id: string | null | undefined) => {
      if (id) {
        if (BIG_KINDS.has(of)) big(of as BigKind, id)
        else { const had = small.get(of); if (!had) small.set(of, new Set([id])); else if (had !== 'all') had.add(id) }
      }
      return world.one(of, id)
    }) as Here['one'],
    all: ((of: Kind) => { if (BIG_KINDS.has(of)) big(of as BigKind, undefined); else small.set(of, 'all'); return world.all(of) }) as Here['all'],
  }
}
const looked = (small: Small, of: Kind, id: string) => { const had = small.get(of); return had === 'all' || !!had?.has(id) }

/** One order with its invoices and payments, or an invoice that stands by itself. */
interface Paper { key: string; /** Waits to be handed over, by this day. */ by?: string; waits?: true; confirm?: true; /** Too much was paid. */ spare?: number; /** Something is missing or too much, in another money. */ other?: true; /** In our own money. */ ours: boolean
  /** Something is missing on it, or there is too much: then it counts in what its customer owes. */ open?: { order?: Order; bills: Bill[]; pays: Payment[] } }
interface Owes { papers: Set<string>; says?: { total: number; pieces: number; late: number; latePieces: number } }
/** One sale of the last weeks, by the paper it is (`order/<id>`, `bill/<id>`). */
interface Sale { sold: number; currency: string; worth: number }
interface Book {
  pos: number; saved: number; today: string; currency: string
  papers: Map<string, Paper>; owes: Map<string, Owes>; out: Map<string, Bill>; sales: Map<string, Sale>; salesFrom: number; small: Small
  /** `owedOf` looked at a large record no change of which would be noticed. Then the old way is the only sure one. */ lost: boolean
  /** For somebody who may not see every bill: the ones they may. Nothing else is in their book, not even in a sum. */ mine?: Mine
}
interface Mine { bill: readonly string[]; payment: readonly string[] }
const holds = (ids: readonly string[], id: string) => { let a = 0, z = ids.length; while (a < z) { const m = (a + z) >> 1; if (ids[m]! < id) a = m + 1; else z = m } return ids[a] === id }
const inBook = (book: Book, of: 'bill' | 'payment', id: string) => !book.mine || holds(book.mine[of], id)
/** In one of the two and not in the other. */
function apart(a: readonly string[], z: readonly string[]): string[] {
  const out: string[] = []
  for (let n = 0, m = 0; n < a.length || m < z.length;) { if (a[n] === z[m]) { n += 1; m += 1 } else if (m >= z.length || a[n]! < z[m]!) out.push(a[n++]!); else out.push(z[m++]!) }
  return out
}
type World = Pick<Box, 'all' | 'one'>

/** What `today/sales.ts` says was sold, kept by the paper it was. */
function keepSale(book: Book, box: World, of: 'order' | 'bill', id: string, one: Order | Bill | undefined) {
  let sale: Sale | undefined
  if (one && of === 'order') { const order = one as Order, sold = doneAt(order); if (sold !== undefined && Number.isFinite(sold)) sale = { sold, currency: order.currency, worth: fastNet(order) } }
  else if (one && inBook(book, 'bill', id)) { const said = saleOfBill(box, one as Bill); if (said) sale = { sold: said.at, currency: said.currency, worth: said.cents } }
  if (sale && sale.sold >= book.salesFrom) book.sales.set(`${of}/${id}`, sale); else book.sales.delete(`${of}/${id}`)
}

function setPaper(book: Book, id: string, paper: Paper | undefined) {
  const had = book.papers.get(id)
  if (had) { const group = book.owes.get(had.key); if (group && had.open) { group.papers.delete(id); group.says = undefined; if (!group.papers.size) book.owes.delete(had.key) } }
  if (!paper) { book.papers.delete(id); return }
  book.papers.set(id, paper)
  if (!paper.open) return
  const group = book.owes.get(paper.key)
  if (group) { group.papers.add(id); group.says = undefined } else book.owes.set(paper.key, { papers: new Set([id]) })
}
const aloneWorld = (box: World, order: Order | undefined, bills: Bill[], pays: Payment[]): World => {
  const lists: { [K in Kind]?: unknown[] } = { order: order ? [order] : [], bill: bills, payment: pays }
  return { all: ((of: Kind) => lists[of] ?? box.all(of)) as World['all'], one: ((of: Kind, id: string) => (of === 'order' ? (order?.id === id ? order : undefined) : box.one(of, id))) as World['one'] }
}
interface Papers {
  orders: Map<string, Order>
  bills: Map<string, Bill[]>
  payments: { order: Map<string, Payment[]>; bill: Map<string, Payment[]> }
}
/** Looks at one paper again. */
function weighPaper(book: Book, big: BigTables, box: World, id: string, batch?: Papers) {
  const paysBy = (field: 'order' | 'bill', key: string) => (batch ? batch.payments[field].get(key) ?? [] : big.allBy('payment', field, key)).filter(one => inBook(book, 'payment', one.id))
  const [of, item] = [id.slice(0, id.indexOf('/')), id.slice(id.indexOf('/') + 1)], ours = (one: { currency: string }) => one.currency === book.currency
  if (of === 'bill') {
    const bill = inBook(book, 'bill', item) ? box.one('bill', item) : undefined
    if (bill?.order && box.one('order', bill.order)) { setPaper(book, id, undefined); return weighPaper(book, big, box, `order/${bill.order}`) }
    if (!bill || bill.way !== 'in' || (bill.state !== 'sent' && bill.state !== 'paid') || (bill.heap && !bill.order)) return setPaper(book, id, undefined)
    const pays = paysBy('bill', item), pot = tillOf(aloneWorld(box, undefined, [bill], pays)).bill(bill)
    if (!ours(bill)) return setPaper(book, id, pot.owes > 0 || pot.spare > 0 ? { key: '', ours: false, other: true } : undefined)
    return setPaper(book, id, pot.owes > 0 || pot.spare > 0 ? { key: customerKeyOf(bill, undefined).key, ours: true, open: { bills: [bill], pays } } : undefined)
  }
  const order = batch ? batch.orders.get(item) : box.one('order', item)
  const bills = (batch ? batch.bills.get(item) ?? [] : big.allBy('bill', 'order', item)).filter((one) => one.way === 'in' && inBook(book, 'bill', one.id))
  if (!order) {
    setPaper(book, id, undefined)
    for (const one of bills) weighPaper(book, big, box, `bill/${one.id}`)
    return
  }
  for (const one of bills) if (book.papers.has(`bill/${one.id}`)) setPaper(book, `bill/${one.id}`, undefined)
  const pays = [...new Map([...paysBy('order', item), ...bills.flatMap((one) => paysBy('bill', one.id))].map((one) => [one.id, one])).values()]
  const waits = order.state === 'confirmed' || order.state === 'ready', confirm = order.state === 'draft' && !order.drawer && !order.quote, over = !waits && order.state !== 'draft'
  const billed = bills.some((one) => one.state === 'sent' || one.state === 'paid'), pot = over || billed ? tillOf(aloneWorld(box, order, bills, pays)).order(order) : undefined
  const some = !!pot && (pot.owes > 0 || pot.spare > 0), open = some && ours(order), spare = over && pot ? pot.spare : 0
  setPaper(book, id, waits || confirm || some || spare > 0 ? {
    key: open ? customerKeyOf(order, orderThread(order)).key : '', ours: ours(order),
    ...(waits ? { waits, ...(order.day ? { by: order.day } : {}) } : {}), ...(confirm ? { confirm } : {}), ...(spare > 0 ? { spare } : {}), ...(some && !open ? { other: true as const } : {}), ...(open ? { open: { order, bills, pays } } : {}),
  } : undefined)
}
/** The money on its way for orders and invoices, by the paper it stands under in the book. */
function comingBy(book: Book, box: World): Map<string, Transit[]> {
  book.small.set('transit', 'all')
  const out = new Map<string, Transit[]>()
  for (const one of box.all('transit')) { if (one.off || (!one.order && !one.bill)) continue; const order = one.order ?? box.one('bill', one.bill)?.order, key = order ? `order/${order}` : `bill/${one.bill}`; out.set(key, [...(out.get(key) ?? []), one]) }
  return out
}
/** What one customer owes, by the one rule for it. */
function weighOwes(book: Book, box: World, key: string, group: Owes, coming: ReadonlyMap<string, Transit[]>) {
  const open = [...group.papers].map((id) => book.papers.get(id)!.open!), orders = new Map(open.flatMap((one) => (one.order ? [[one.order.id, one.order] as const] : [])))
  const lists: { [K in Kind]?: unknown[] } = { order: [...orders.values()], bill: open.flatMap((one) => one.bills), payment: open.flatMap((one) => one.pays) }
  const seen = noted(box as Here, book.small, (of, id) => { if (of !== 'row' || id !== key) book.lost = true })
  const world: World = { all: ((of: Kind) => lists[of] ?? seen.all(of)) as World['all'], one: ((of: Kind, id: string) => (of === 'order' ? orders.get(id) : seen.one(of, id))) as World['one'] }
  const till = tillOf(world), owed = owedOf(world, book.currency, book.today, { till })
  // What is on its way is not late, though it is still owed: it comes off for that one figure.
  const mine = coming.size ? [...group.papers].flatMap((id) => coming.get(id) ?? []) : [], bills = new Map((lists.bill as Bill[]).map((one) => [one.id, one]))
  const withWays: World = { all: ((of: Kind) => (of === 'transit' ? mine : world.all(of))) as World['all'], one: ((of: Kind, id: string) => (of === 'bill' ? bills.get(id) : world.one(of, id))) as World['one'] }
  const afterAway = mine.length ? owedOf(world, book.currency, book.today, { till, away: awayOf(withWays, onTheWay(withWays, book.today, till)) }) : owed
  const late = lateOf(afterAway)
  group.says = { total: afterAway.total, pieces: afterAway.pieces.length, late: late.cents, latePieces: late.bills }
}

/** The book, as it is on the disk now. Goes a bit at a time for whoever wants that. */
function* keepBook(big: BigTables, box: Box, had: Book | undefined, currency: string, today: string, salesFrom: number, whose?: () => Mine, from?: number): Generator<void, Book> {
  let book = had?.currency === currency && had.salesFrom <= salesFrom ? had : undefined
  for (;;) {
    const mine = whose?.()
    // The small records in hand are older than some change, though another reader may have brought the book past it. Nothing is worked out with them:
    // whoever reads the book next has the new ones.
    if (book && from !== undefined && (big.changes(from, MOST_BEHIND)?.some(({ of }) => !BIG_KINDS.has(of as Kind)) ?? true)) return book
    if (book) {
      const since = big.changes(book.pos, MOST_BEHIND), again = new Set<string>()
      if (since && !since.some((one) => one.of === ERASED)) {
        let all = book.today !== today
        if (mine && book.mine) {
          // What they may see can change without the bill itself being written.
          const had = book.mine
          book.mine = mine
          if (had.bill !== mine.bill) for (const id of apart(had.bill, mine.bill)) {
            const bill = box.one('bill', id)
            if (bill?.way === 'out' && bill.state === 'sent' && holds(mine.bill, id)) book.out.set(id, bill); else book.out.delete(id)
            keepSale(book, box, 'bill', id, bill)
            again.add(`bill/${id}`); if (bill?.order) again.add(`order/${bill.order}`)
          }
          if (had.payment !== mine.payment) for (const id of apart(had.payment, mine.payment)) { const pay = box.one('payment', id); if (pay?.order) again.add(`order/${pay.order}`); if (pay?.bill) again.add(`bill/${pay.bill}`) }
        }
        for (const { of: kind, item, was } of since) {
          const of = kind as Kind, wasAt = (field: string) => (typeof was?.[field] === 'string' ? (was[field] as string) : undefined)
          if (of === 'order') {
            again.add(`order/${item}`)
            keepSale(book, box, 'order', item, box.one('order', item))
            // An invoice is a sale of its own only while no order stands behind it.
            for (const bill of big.allBy('bill', 'order', item)) keepSale(book, box, 'bill', bill.id, bill)
          } else if (of === 'bill') {
            const bill = box.one('bill', item)
            keepSale(book, box, 'bill', item, bill)
            if (bill?.way === 'out' && bill.state === 'sent' && inBook(book, 'bill', item)) book.out.set(item, bill); else book.out.delete(item)
            for (const order of [bill?.order, wasAt('order')]) if (order) again.add(`order/${order}`)
            again.add(`bill/${item}`)
          } else if (of === 'payment') {
            const pay = box.one('payment', item)
            for (const order of [pay?.order, wasAt('order')]) if (order) again.add(`order/${order}`)
            for (const bill of [pay?.bill, wasAt('bill')]) if (bill) again.add(`bill/${bill}`)
          } else if (mine && of !== 'row') all = true
          else if (of === 'row' || (of === 'buyer' && book.small.get('buyer') !== 'all')) { const group = book.owes.get(item); if (group) group.says = undefined }
          else if (looked(book.small, of, item)) all = true
        }
        book.today = today
        for (const id of again) weighPaper(book, big, box, id)
        if (all) for (const group of book.owes.values()) group.says = undefined
        if (since.length) book.pos = since.at(-1)!.n
        let n = 0
        let coming: ReturnType<typeof comingBy> | undefined
        for (const [key, group] of book.owes) if (!group.says) { weighOwes(book, box, key, group, coming ??= comingBy(book, box)); if (++n % 50 === 0) yield }
        // While it paused somebody may have written: then once more round.
        if (n >= 50 && big.logN() !== book.pos) continue
        if (!mine && book.pos - book.saved >= SAVE_AFTER) savePapers(big, book)
        return book
      }
    }
    book = yield* ((mine ? undefined : readPapers(big, box, currency, today, salesFrom)) ?? findPapers(big, box, currency, today, salesFrom, mine))
  }
}
function savePapers(big: BigTables, book: Book) {
  book.saved = book.pos
  big.writeMeta(PAPERS, JSON.stringify({ as: PAPERS_AS, pos: book.pos, currency: book.currency, papers: [...book.papers.keys()], out: [...book.out.keys()] }))
}
const newBook = (pos: number, currency: string, today: string, salesFrom: number): Book => ({ pos, saved: pos, today, currency, papers: new Map(), owes: new Map(), out: new Map(), sales: new Map(), salesFrom, small: new Map(), lost: false })
/** So many records are read before somebody else may go: with their bills and payments a few milliseconds. */
const AT_ONCE = 100
function* fillBook(big: BigTables, box: Box, book: Book, papers: readonly string[], out: readonly string[]): Generator<void, Book> {
  for (let n = 0; n < out.length; n += AT_ONCE) { for (const one of big.many('bill', out.slice(n, n + AT_ONCE)).values()) if (one.way === 'out' && one.state === 'sent') book.out.set(one.id, one); yield }
  // A single change still uses the point lookups in weighPaper. For a
  // cold book, read the same links once per batch in primary-key order.
  for (let n = 0; n < papers.length; n += AT_ONCE) {
    const some = papers.slice(n, n + AT_ONCE)
    const ids = some.filter(key => key.startsWith('order/')).map(key => key.slice(6))
    const orders = big.many('order', ids), bills = big.grouped('bill', 'order', ids)
    const invoiceIds = some.filter(key => key.startsWith('bill/')).map(key => key.slice(5))
    for (const list of bills.values()) for (const bill of list) invoiceIds.push(bill.id)
    const payments = { order: big.grouped('payment', 'order', ids), bill: big.grouped('payment', 'bill', invoiceIds) }
    const batch = { orders, bills, payments }
    for (const id of some) weighPaper(book, big, box, id, batch)
    yield
  }
  // When it was sold is not when it was written: an order of last spring can be done today. The last step, or the day on the invoice, says which to read.
  yield* fillSales(big, box, book, 'order', "json_extract(value, '$.state') = 'over' AND MAX(COALESCE(json_extract(value, '$.steps[#-1].at'), 0), COALESCE(json_extract(value, '$.at'), 0)) >= ?", book.salesFrom)
  yield* fillSales(big, box, book, 'bill', "json_extract(value, '$.way') = 'in' AND json_extract(value, '$.sent') >= ?", dayKey(book.salesFrom))
  return book
}
/** Looked through this many at a time: only the few that are read whole cost anything. */
const LOOKED = 500
function* fillSales(big: BigTables, box: Box, book: Book, of: 'order' | 'bill', where: string, from: string | number): Generator<void, void> {
  for (let after = ''; ;) {
    let many = 0
    for (const row of [...big.stream(`SELECT id, CASE WHEN ${where} THEN value END AS value FROM items WHERE kind = '${of}' AND id > ? ORDER BY id LIMIT ${LOOKED}`, from, after)]) {
      many += 1; after = String(row.id)
      if (row.value) keepSale(book, box, of, after, JSON.parse(String(row.value)) as Order | Bill)
    }
    if (many < LOOKED) return
    yield
  }
}
/** From the names that were written down last time. */
function readPapers(big: BigTables, box: Box, currency: string, today: string, salesFrom: number): Generator<void, Book> | undefined {
  try {
    const said = JSON.parse(big.readMeta(PAPERS) ?? 'null') as { as: number; pos: number; currency: string; papers: string[]; out: string[] } | null
    if (said?.as !== PAPERS_AS || said.currency !== currency || said.pos > big.logN()) return undefined
    const since = big.changes(said.pos, MOST_BEHIND)
    return !since || since.some((one) => one.of === ERASED) ? undefined : fillBook(big, box, newBook(said.pos, currency, today, salesFrom), said.papers, said.out)
  } catch { return undefined }
}
/** Goes through all of them once. Only what is plainly settled is left out here: anything else is weighed by itself afterwards. */
function* findPapers(big: BigTables, box: Box, currency: string, today: string, salesFrom: number, mine?: Mine): Generator<void, Book> {
  const book: Book = { ...newBook(big.logN(), currency, today, salesFrom), ...(mine ? { mine } : {}) }, papers = new Set<string>(), out: string[] = []
  const said = new Map<string, number>(), billed = new Set<string>(), orderOf = new Map<string, string>(), came = new Map<string, { currency: string; net: number; in: number } | null>()
  const each = function* <K extends BigKind>(kind: K, look: (one: Kinds[K]) => void): Generator<void, void> {
    for (let after = ''; ;) { const some = big.page(kind, after, AT_ONCE); for (const one of some) look(one); if (some.length < AT_ONCE) return; after = some.at(-1)!.id; yield }
  }
  yield* each('bill', (bill) => {
    if (!inBook(book, 'bill', bill.id)) return
    if (bill.way === 'out') { if (bill.state === 'sent') out.push(bill.id); return }
    if (!bill.order) { if (bill.state === 'sent' && !bill.heap) papers.add(`bill/${bill.id}`); return }
    orderOf.set(bill.id, bill.order)
    if (bill.state === 'sent' || bill.state === 'paid') billed.add(bill.order)
    if (bill.state === 'paid') said.set(bill.order, (said.get(bill.order) ?? 0) + billKnown(bill).cents)
  })
  yield* each('payment', (pay) => {
    if (!inBook(book, 'payment', pay.id)) return
    const of = pay.bill ? orderOf.get(pay.bill) : undefined
    if (pay.bill && !of) papers.add(`bill/${pay.bill}`)
    const plain = Number.isSafeInteger(pay.amount) && pay.amount > 0 && (pay.dir === 'in' || pay.dir === 'back') && WAY_SET.has(pay.way) && !pay.turns && !pay.round
    for (const id of new Set([pay.order, of])) {
      if (!id) continue
      const had = came.get(id), amount = pay.dir === 'in' ? pay.amount : -pay.amount
      if (had === null || !plain || (had && had.currency !== pay.currency)) came.set(id, null)
      else if (had) { had.net += amount; if (pay.dir === 'in') had.in += pay.amount } else came.set(id, { currency: pay.currency, net: amount, in: pay.dir === 'in' ? pay.amount : 0 })
    }
  })
  yield* each('order', (order) => {
    const isBilled = billed.delete(order.id)
    if (order.state === 'confirmed' || order.state === 'ready' || (order.state === 'draft' && (isBilled || (!order.drawer && !order.quote)))) { papers.add(`order/${order.id}`); return }
    if (order.state === 'draft') return
    const pay = came.get(order.id), worth = fastWorth(order)
    if (pay === null || (pay && pay.currency !== order.currency) || Math.max(0, (said.get(order.id) ?? 0) - (pay?.in ?? 0)) + (pay?.net ?? 0) !== worth) papers.add(`order/${order.id}`)
  })
  // Bills whose order is not there.
  for (const id of billed) papers.add(`order/${id}`)
  yield* fillBook(big, box, book, [...papers], out)
  if (!mine) savePapers(big, book)
  return book
}

/** One thing on a shelf, as far as the first page speaks of it. */
interface Kept { table: string; none?: true; order?: true; lots: number; past?: true }
interface Shelves {
  pos: number; today: string; tables: string; rows: Map<string, Kept>; small: Small
  /** One thing hangs on others, so nothing less than all of them can be looked at again. */ knit: boolean
  says?: { shelf: Shelf; dateBadge?: Badge }
  /** Still to be counted again. In the book, because somebody else may read it while this pauses. */ todo: Set<string>
}
/** What is written down of one thing says itself which one. */
const OF_ROW = new Set<Kind>(['trip', 'batch', 'piece'])
/** `from`: how far the log was when `smallHeld` was made, for who does not do it all in one go. */
interface Viewer { box: Box; here: Here; me: Person; as: Person | undefined; smallHeld: Held; from?: number }

const stockTablesOf = (held: Held) => ((held.table ?? []) as Table[]).filter((one) => !!stockOf(one))
const tablesNamed = (held: Held) => JSON.stringify(stockTablesOf(held))
/** The shelves this person sees, as they are now: only things something happened to are counted again. */
function* keepShelves(big: BigTables, viewer: Viewer, had: Shelves | undefined, today: string, whole: (watch: (world: Here) => Here) => Generator<void, { shelf: Shelf; dateBadge?: Badge }>): Generator<void, Shelves> {
  const { me, as, smallHeld } = viewer, who = (as ?? me).id
  const tables = stockTablesOf(smallHeld), named = tablesNamed(smallHeld)
  let book = had, made = false, knit = tables.some((one) => (one.stock?.moves.length ?? 0) > 0)
  for (;;) {
    let again: string[] | undefined
    if (book && book.today === today && book.tables === named) {
      const since = big.changes(book.pos, MOST_BEHIND)
      if (since && !since.some((one) => one.of === ERASED)) {
        // The small records in hand are older than this change: whoever reads it next has the new ones, and starts from the same place in the log.
        if (viewer.from !== undefined && (big.changes(viewer.from, MOST_BEHIND)?.some(({ of, item }) => !BIG_KINDS.has(of as Kind) && (OF_ROW.has(of as Kind) || looked(book!.small, of as Kind, item))) ?? true)) return book
        again = []
        for (const { of: kind, item, was } of since) {
          const of = kind as Kind
          if (of === 'row') { if (book.knit) { again = undefined; break } again.push(item) }
          else if (BIG_KINDS.has(of)) continue
          else if (OF_ROW.has(of) && !book.knit) { for (const row of [(viewer.box.one(of, item) as { row?: string } | undefined)?.row, was?.row]) if (typeof row === 'string') again.push(row) }
          else if (looked(book.small, of, item)) { again = undefined; break }
        }
        if (again && since.length) book.pos = since.at(-1)!.n
      }
    }
    if (!again || !book) {
      // It was made just now and is too far behind already. The next one to read it makes it anew.
      if (made && book) return book
      made = true
      const fresh: Shelves = { pos: viewer.from ?? big.logN(), today, tables: named, rows: new Map(), small: new Map(), knit, todo: new Set() }
      book = fresh
      // In steps: nobody has this one yet. It keeps the place in the log it began at, so what is written meanwhile makes whoever reads it work it out anew.
      if (fresh.knit) { fresh.says = yield* whole((world) => noted(world, fresh.small, () => {})); return fresh }
      again = tables.flatMap((one) => big.idsBy('row', 'table', one.id))
    }
    for (const id of again) book.todo.add(id)
    if (!book.todo.size && (!book.knit || book.says)) return book
    // Most openings have no changed stock rows. Avoid rebuilding the whole
    // small workspace (including messages) just to return the existing shelf.
    const mini = new Box({ read: async () => smallHeld, write: async () => { throw new Error('Read only') } }, { ...smallHeld, row: [] })
    const now = book, many = now.todo.size, eyes = { box: noted(viewer.box, now.small, () => { now.knit = true }), here: noted(viewer.here, now.small, () => { now.knit = true }) }
    now.says = undefined
    while (now.todo.size) {
      const some: string[] = []
      for (const id of now.todo) { some.push(id); now.todo.delete(id); if (some.length === 200) break }
      const ones = big.many('row', some), rows: Row[] = []
      for (const id of some) {
        now.rows.delete(id)
        const one = ones.get(id)
        if (one && !one.bin && tables.some((table) => table.id === one.table) && (!as || sees(eyes.box, me.id, 'row', one)) && sees(eyes.here, who, 'row', one)) rows.push(asSeen(eyes.here, who, 'row', one))
      }
      // Only a thing on a shelf can change what is said of another one. Where it comes from, a row of another list, says nothing of how many there are.
      if (rows.length) shelve(now, mini, tables, rows, today, (id) => { const other = viewer.box.one('row', id); return !!other && tables.some((table) => table.id === other.table) })
      if (now.todo.size) yield
    }
    if (now.knit) {
      // Others may be reading this one: a new one is made beside it, in steps.
      if (!made) { knit = true; book = undefined; continue }
      now.rows.clear(); now.todo.clear()
      now.says = yield* whole((world) => noted(world, now.small, () => {}))
      return now
    }
    if (many <= 200 || big.logN() === now.pos) return now
  }
}
function shelve(book: Shelves, mini: Box, tables: Table[], rows: Row[], today: string, isRow: (id: string) => boolean) {
  const by = new Map(rows.map((one) => [one.id, one]))
  let on = ''
  const eyes = noted(mini, book.small, () => {}), world = Object.create(mini, {
    all: { value: (of: Kind) => (of === 'row' ? rows : eyes.all(of)) },
    // A thing that looks at another one: then it does not stand by itself.
    one: { value: (of: Kind, id: string | undefined) => { if (of !== 'row') return eyes.one(of, id); if (id && id !== on && isRow(id)) book.knit = true; return id ? by.get(id) : undefined } },
  }) as Box
  for (const table of tables) {
    for (const row of rows) {
      if (row.table !== table.id) continue
      on = row.id
      const item = itemOf(world, table, row, today)
      if (item.stand !== 'blank' || row.lots) book.rows.set(row.id, { table: item.stand === 'blank' ? '' : table.id, lots: 0, ...(item.stand === 'none' ? { none: true } : {}), ...(item.order ? { order: true } : {}) })
    }
    on = ''
    for (const { row, lot } of soonOver(world, table, today)) { const one = book.rows.get(row.id); if (one) { one.lots += 1; if (lot.past) one.past = true } }
  }
}
function saidOfShelves(book: Shelves, tables: Table[]): { shelf: Shelf; dateBadge?: Badge } {
  if (book.says) return book.says
  const shelf: Shelf = { kinds: 0, none: 0, order: 0 }, first = new Map<string, string>()
  let lots = 0, past = false
  for (const [id, one] of book.rows) {
    lots += one.lots; past ||= !!one.past
    if (!one.table) continue
    shelf.kinds += 1
    if (one.none) shelf.none += 1
    if (one.order) { shelf.order += 1; const had = first.get(one.table); if (had === undefined || id < had) first.set(one.table, id) }
  }
  const table = tables.find((one) => first.has(one.id))
  if (table) { shelf.table = table.id; shelf.row = first.get(table.id)! }
  return (book.says = { shelf, ...(lots ? { dateBadge: { id: 'date', page: 'tables', many: lots, tone: past ? 'crit' : 'warn' } as Badge } : {}) })
}

/** `watch`: only from what is on the disk, and in steps: whoever asks looks afterwards whether something was written meanwhile. */
function* computeStockDaily(
  big: BigTables,
  box: Box,
  here: Here,
  me: Person,
  as: Person | undefined,
  smallHeld: Held,
  today: string,
  watch: (world: Here) => Here,
): Generator<void, { shelf: Shelf; dateBadge?: Badge }> {
  const visibleTables = (smallHeld.table ?? []) as Table[]
  const stockTables = visibleTables.filter((t) => !!stockOf(t))
  if (!stockTables.length) {
    return { shelf: { kinds: 0, none: 0, order: 0 } }
  }

  const visibleTableIds = new Set(visibleTables.map((t) => t.id))
  const needTableIds = new Set<string>()
  for (const t of stockTables) {
    needTableIds.add(t.id)
    for (const move of t.stock?.moves ?? []) {
      if (visibleTableIds.has(move.table)) needTableIds.add(move.table)
    }
  }
  const targetId = (as ?? me).id
  const rows: Row[] = []
  const rawRows: Row[] = []
  for (const table of needTableIds) {
    const ids = big.idsBy('row', 'table', table)
    for (let n = 0; n < ids.length; n += AT_ONCE) { for (const one of big.many('row', ids.slice(n, n + AT_ONCE)).values()) if (!one.bin) rawRows.push(one); yield }
  }
  const eyeBox = watch(box), eyeHere = watch(here)
  let weighed = 0
  for (const r of rawRows) {
    if (++weighed % AT_ONCE === 0) yield
    if ((!as || sees(eyeBox, me.id, 'row', r)) && sees(eyeHere, targetId, 'row', r)) {
      rows.push(asSeen(eyeHere, targetId, 'row', r))
    }
  }

  watch(box).all('table')
  // Fast exact path for simple counted stock tables (no moves, no trips/batches, no slips/lots/Count objects):
  // avoids calling full `itemOf()` (which computes 42-day pace paths and unused display fields).
  const hasTrips = ((smallHeld.trip ?? []) as unknown[]).length > 0
  const hasBatches = ((smallHeld.batch ?? []) as unknown[]).length > 0
  const allSimpleTables = !hasTrips && !hasBatches && stockTables.every((t) => {
    const st = stockOf(t)!
    if (st.moves.length > 0) return false
    if (st.low) {
      const lf = t.fields.find((f) => f.id === st.low)
      if (!lf || lf.type !== 'number') return false
    }
    return true
  })
  if (allSimpleTables && rows.every((r) => !r.lots && !r.slips?.length && !r.coming && (r.values[stockTables.find((t) => t.id === r.table)?.stock?.field ?? ''] === undefined || typeof r.values[stockTables.find((t) => t.id === r.table)?.stock?.field ?? ''] === 'number'))) {
    const out: Shelf = { kinds: 0, none: 0, order: 0 }
    for (const table of stockTables) {
      const st = stockOf(table)!
      for (const row of rows) {
        if (row.table !== table.id) continue
        const level = row.values[st.field]
        if (typeof level !== 'number' || !Number.isFinite(level)) continue
        out.kinds += 1
        if (level <= 0) out.none += 1
        const low = st.low ? row.values[st.low] : undefined
        // Without a line to order at, it is time when there is nothing left (`standOf`).
        if (typeof low === 'number' && Number.isFinite(low) ? level <= low : level <= 0) {
          out.order += 1
          out.table ??= table.id
          out.row ??= row.id
        }
      }
    }
    return { shelf: out }
  }

  const miniHeld: Held = { ...smallHeld, row: rows }
  const miniBox = new Box({ read: async () => miniHeld, write: async () => { throw new Error('Read only') } }, miniHeld)
  const eyes = watch(miniBox), seen = Object.create(miniBox, { all: { value: eyes.all }, one: { value: eyes.one } }) as Box
  const shelf = yield* shelfSteps(seen, today)
  const lots = stockTables.flatMap((t) => soonOver(seen, t, today))
  const dateBadge: Badge | undefined = lots.length
    ? { id: 'date', page: 'tables', many: lots.length, tone: lots.some(({ lot }) => lot.past) ? 'crit' : 'warn' }
    : undefined
  return { shelf, dateBadge }
}

/** What the first page says of the book. */
function saidOfBook(book: Book, in3: string, small: Held) {
  const out = { owed: { cents: 0, bills: 0, who: 0 }, lateCount: 0, confirmCount: 0, spareCount: 0, spareCents: 0, oweCount: 0, oweCents: 0, outDueBills: [] as Bill[] }
  for (const one of book.papers.values()) {
    if (one.waits && one.by && one.by < book.today) out.lateCount += 1
    if (one.confirm) out.confirmCount += 1
    if (one.spare) { out.spareCount += 1; if (one.ours) out.spareCents += one.spare }
  }
  for (const { says } of book.owes.values()) {
    out.oweCount += says!.pieces; out.oweCents += says!.total
    out.owed.cents += says!.late; out.owed.bills += says!.latePieces
    if (says!.late > 0) out.owed.who += 1
  }
  // Old debts stand beside the papers, a few in all: they are added up from the small records as they are now.
  const list = <T,>(of: Kind) => ((small as Partial<Record<Kind, unknown[]>>)[of] ?? []) as T[], ways = list<Transit>('transit').filter((one) => one.opening)
  const world: World = { all: ((of: Kind) => (of === 'transit' ? ways : list(of))) as World['all'], one: ((of: Kind, id: string) => list<{ id: string }>(of).find((one) => one.id === id)) as World['one'] }
  const old = lateOld(world, book.currency, book.today, ways.length ? awayOf(world, onTheWay(world, book.today)) : new Map())
  for (const one of old) { out.owed.cents += one.owes; out.owed.bills += 1 }
  for (const key of new Set(old.map((one) => one.key))) if (!((book.owes.get(key)?.says?.late ?? 0) > 0)) out.owed.who += 1
  for (const bill of book.out.values()) if (bill.due <= in3) out.outDueBills.push(bill)
  return out
}

/** `little`: so little is in the business that all of it is gone through while somebody waits. */
export function createBigOverview(big: BigTables, little: () => boolean = () => true): BigOverviewReader {
  const cache = new Map<string, CachedOverview>()
  let papers: Book | undefined
  const shelves = new Map<string, Shelves>()
  const called = (me: Person, as: Person | undefined) => `${me.id}\0${!as ? '' : as.id === AS_A_ROLE ? JSON.stringify(as) : as.id}`
  const salesFrom = (now: number) => makeSalesStream('', now, new Date(now).setHours(0, 0, 0, 0) - 1).minStart
  const usable = (box: Box) => big.linksReady() && !(['order', 'bill', 'payment', 'row'] as const).some((of) => box.hasStaged(of))
  /** Books of those who may not see every bill. */
  const theirBooks = new Map<string, Book>()
  const seesAllMoney = ({ box, here, me, as }: Viewer) => bigVisibility(box, here, me, as, 'bill') === 'all' && bigVisibility(box, here, me, as, 'payment') === 'all'
  function* bookNow(viewer: Viewer, now: number): Generator<void, Book | undefined> {
    const { box } = viewer
    if (!usable(box) || papers?.lost) return undefined
    if (!seesAllMoney(viewer)) {
      const { here, me, as, smallHeld } = viewer, who = (as ?? me).id, idsOf = (kind: 'bill' | 'payment') => (bigVisibility(box, here, me, as, kind) === 'none' ? NOBODYS : seenList(big, { box, here, me, as }, kind)?.ids)
      if (!idsOf('bill') || !idsOf('payment')) return undefined
      // Their world: the small kinds as they get them, and a customer only when they see that one.
      const world = {
        all: (of: Kind) => (BIG_KINDS.has(of) ? box.all(of) : (smallHeld[of] ?? [])),
        one: (of: Kind, id: string | undefined) => {
          if (of === 'row') { const row = box.one('row', id); return row && (!as || sees(box, me.id, 'row', row)) && sees(here, who, 'row', row) ? asSeen(here, who, 'row', row) : undefined }
          return BIG_KINDS.has(of) ? box.one(of, id) : (smallHeld[of] as { id: string }[] | undefined)?.find((one) => one.id === id)
        },
      } as unknown as Box
      const key = called(me, as), book = yield* keepBook(big, world, theirBooks.get(key), ownMoney(here), dayKey(now), salesFrom(now), () => ({ bill: idsOf('bill') ?? NOBODYS, payment: idsOf('payment') ?? NOBODYS }), viewer.from)
      theirBooks.delete(key); theirBooks.set(key, book)
      if (theirBooks.size > MAX_THEIRS) theirBooks.delete(theirBooks.keys().next().value!)
      return book.lost ? undefined : book
    }
    papers = yield* keepBook(big, box, papers, ownMoney(box), dayKey(now), salesFrom(now))
    return papers.lost ? undefined : papers
  }
  function* shelvesNow(viewer: Viewer, now: number): Generator<void, Shelves | undefined> {
    const { box } = viewer
    if (!usable(box)) return undefined
    const key = called(viewer.me, viewer.as), today = dayKey(now)
    const book = yield* keepShelves(big, viewer, shelves.get(key), today, (watch) => computeStockDaily(big, box, viewer.here, viewer.me, viewer.as, viewer.smallHeld, today, watch))
    shelves.delete(key); shelves.set(key, book)
    if (shelves.size > MAX_CACHE) shelves.delete(shelves.keys().next().value!)
    return book
  }
  /** What is kept can be brought up to date from the few last writes. */
  const near = (one: { pos: number } | undefined) => { const since = one && big.changes(one.pos, MOST_BEHIND); return !!since && !since.some(({ of }) => of === ERASED) }
  /** Something changed that all of the shelf hangs on: it has to be gone through again, and that takes too long while somebody waits. */
  const madeAnew = (one: Shelves) => !!big.changes(one.pos, MOST_BEHIND)?.some(({ of: kind, item }) => { const of = kind as Kind; return of === 'row' || OF_ROW.has(of) ? one.knit : !BIG_KINDS.has(of) && looked(one.small, of, item) })
  /** The figures are kept for this person, or nearly. If not, all of the business has to be gone through first. */
  function atHand(viewer: Viewer, now: number): boolean {
    const { box, here, me, as, smallHeld } = viewer
    if (!usable(box) || !big.datesReady()) return false
    const all = seesAllMoney(viewer), book = all ? papers : theirBooks.get(called(me, as)), shelf = shelves.get(called(me, as))
    return !!book && (book.lost || (near(book) && book.currency === ownMoney(all ? box : here)))
      && !!shelf && near(shelf) && !madeAnew(shelf) && shelf.today === dayKey(now) && shelf.tables === tablesNamed(smallHeld)
  }
  const drain = <T>(work: Generator<void, T>): T => { for (;;) { const step = work.next(); if (step.done) return step.value } }

  function overview({ box, here, me, as, shut, at, now, smallHeld, orderCount }: Parameters<BigOverviewReader['read']>[0]): Overview | 'soon' | undefined {
    if (shut) return undefined
    const target = as ?? me
    if (!target || target.access === 'guest' || target.agent || target.talent) return undefined
    if (roleSees(here, target, ['order', 'payment', 'bill']) !== 'all') return undefined
    if (bigVisibility(box, here, me, as, 'order') !== 'all'
      || bigVisibility(box, here, me, as, 'payment') === 'none') return undefined
    const viewer = { box, here, me, as, smallHeld }, all = seesAllMoney(viewer)
    // While something is still being written, or the links are made, nothing can be read from the book. That is over in a moment.
    const waits = !usable(box) || (!little() && !atHand(viewer, now))
    // Nothing of a bill that is kept from them goes into a figure.
    const theirs = all ? undefined : (one: Payment) => (!as || sees(box, me.id, 'payment', one)) && sees(here, target.id, 'payment', one)
    const hasOrder = orderCount > 0 || (orderCount < 0 && (box.hasStaged('order') ? box.all('order').length > 0 : big.existsWhere('order', '1=1')))
    const hasMoney = hasOrder
      || (box.hasStaged('bill') ? box.all('bill').length > 0 : big.existsWhere('bill', '1=1'))
      || (box.hasStaged('payment') ? box.all('payment').length > 0 : big.existsWhere('payment', '1=1'))
    if (!hasMoney) return undefined
    const rowVis = bigVisibility(box, here, me, as, 'row')
    const hasActivity = hasOrder
      || ((smallHeld.drawer?.length ?? 0) > 0)
      || ((smallHeld.table?.length ?? 0) > 1)
      || (rowVis !== 'none' && (box.hasStaged('row') ? box.all('row').length > 0 : big.existsWhere('row', '1=1')))
    if (!hasActivity) return undefined
    if (waits) return 'soon'

    const today = dayKey(now)
    const asKey = as ? (as.id === AS_A_ROLE ? `role:${as.roles?.[0] ?? ''}` : as.id) : ''
    const key = `${me.id}\0${asKey}\0${at}\0${today}`
    const hit = cache.get(key)
    if (hit && now >= hit.now && now < hit.nextAt) {
      return { ...hit.overview, now }
    }

    const currency = ownMoney(here)
    const yesterday = new Date(now).setHours(0, 0, 0, 0) - 1
    const salesStream = makeSalesStream(currency, now, yesterday)
    const cameStream = makeCameStream(currency, now, yesterday)
    let daily: DailyOverview
    let book: Book | undefined

    if (hit) {
      daily = hit.daily
    } else {
      const in3 = inDays(3, now)
      book = drain(bookNow(viewer, now))
      const seen = book && drain(shelvesNow(viewer, now))
      // It cannot be told from the book: their page counts what it has.
      if (!book || !seen) return undefined
      const money = saidOfBook(book, in3, smallHeld), stock = saidOfShelves(seen, ((smallHeld.table ?? []) as Table[]).filter((one) => !!stockOf(one)))
      const { shelf, dateBadge } = stock
      const badges: Badge[] = []
      const say = (one: Badge) => { if (one.many) badges.push(one) }
      say({ id: 'late', page: 'orders', many: money.lateCount, tone: 'crit', cents: undefined })
      say({ id: 'confirm', page: 'orders', many: money.confirmCount, tone: undefined, cents: undefined })
      say({ id: 'spare', page: 'orders', many: money.spareCount, tone: 'warn', cents: money.spareCents })
      say({ id: 'owe', page: 'orders', many: money.oweCount, tone: undefined, cents: money.oweCents })
      say({ id: 'order', page: 'tables', many: shelf.order, tone: shelf.none ? 'warn' : undefined, cents: undefined })
      if (dateBadge) say({ ...dateBadge, cents: undefined })
      const drawers = ((smallHeld.drawer ?? []) as Drawer[]).filter((one) => !one.closed && dayKey(one.at) < today)
      say({ id: 'drawer', page: 'till', many: drawers.length, tone: 'warn', cents: undefined })
      const pays = money.outDueBills.filter((one) => (!as || sees(box, me.id, 'bill', one)) && sees(here, target.id, 'bill', one) && agreed(here, one))
      say({
        id: 'bills',
        page: 'money',
        many: pays.length,
        tone: pays.some((one) => lateBill(one, today)) ? 'crit' : undefined,
        cents: dueTotal(pays.map(one => asSeen(here, target.id, 'bill', as ? asSeen(box, me.id, 'bill', one) : one)), currency),
      })
      const wrong = ((smallHeld.snag ?? []) as Snag[]).filter(isOpen)
      say({
        id: 'wrong',
        page: 'problems',
        many: wrong.filter((one) => one.how === 'said').length + causes(wrong).length,
        tone: undefined,
        cents: undefined,
      })
      daily = { owed: money.owed, shelf, badges }
    }

    // Recent payments, by the day. What no money moved for did not come in (`money/moved.ts`).
    const instead = insteadIn(here)
    for (const row of big.stream("SELECT value FROM items WHERE kind = 'payment' AND COALESCE(json_extract(value, '$.at'), 0) >= ?", cameStream.yestFrom)) {
      const pay = JSON.parse(String(row.value)) as Payment
      if ((!theirs || theirs(pay)) && !instead(pay)) feedCameStream(cameStream, pay)
    }
    book ??= drain(bookNow(viewer, now))
    if (!book) return undefined
    // Orders and invoices in one sum, for whoever may read both whole.
    if (!closedTo(here, target.id, ['order', 'bill'], 'money')) for (const one of book.sales.values()) feedSale(salesStream, one.sold, one.currency, one.worth)

    const zeroSale = () => ({ sold: { cents: 0, many: 0 }, was: { cents: 0, many: 0 }, course: [], others: 0 })
    const sales: Overview['sales'] = !hasOrder && !salesStream.any
      ? { last: zeroSale(), day: zeroSale(), week: zeroSale(), month: zeroSale() }
      : {
          last: finishSpan(salesStream.last),
          day: finishSpan(salesStream.day),
          week: finishSpan(salesStream.week),
          month: finishSpan(salesStream.month),
        }

    const result: Overview = {
      now,
      currency,
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      sales,
      came: finishCame(cameStream.nowWays, cameStream.nowMany),
      last: finishCame(cameStream.yestWays, cameStream.yestMany),
      owed: daily.owed,
      shelf: daily.shelf,
      badges: daily.badges,
    }

    const nextAt = Math.min(salesStream.nextAt, cameStream.nextAt)
    if (cache.size >= MAX_CACHE && !cache.has(key)) cache.delete(cache.keys().next().value!)
    cache.set(key, { now, nextAt, daily, overview: result })
    return result
  }
  return {
    clear() { cache.clear() },
    async build(box, settled) {
      const now = Date.now()
      // A helper asking for open papers during startup must share this rebuild.
      await wholeTurn(big, async () => {
        papers = await inBites(() => settled() && !someoneWaits(big), () => keepBook(big, box, papers, ownMoney(box), dayKey(now), salesFrom(now)))
      })
    },
    *prepare(viewer) {
      const { box, here, me, as, now } = viewer, target = as ?? me
      if (target.access === 'guest' || target.agent || target.talent || roleSees(here, target, ['order', 'payment', 'bill']) !== 'all') return
      if (bigVisibility(box, here, me, as, 'order') !== 'all' || bigVisibility(box, here, me, as, 'payment') === 'none') return
      if (!little() && !viewer.whole && !atHand(viewer, now)) return
      yield* bookNow(viewer, now)
      yield* shelvesNow(viewer, now)
    },
    *open({ box, here, me }, now) {
      const viewer = { box, here, me, as: undefined, smallHeld: {} }
      if (!seesAllMoney(viewer) || bigVisibility(box, here, me, undefined, 'order') !== 'all') return undefined
      const book = yield* bookNow(viewer, now)
      return book && [...book.papers.keys()]
    },
    read: overview,
  }
}
/** The same, in the queue of the figures: it is the same book. */
export async function openNow(big: BigTables, summaries: BigOverviewReader, lookNow: () => { box: Box; me: Person } | undefined, settled: () => boolean): Promise<string[] | undefined> {
  return await wholeTurn(big, () => inBites(() => settled() && !someoneWaits(big), () => { const look = lookNow(); return look && summaries.open({ ...look, here: look.box }, Date.now()) })) as string[] | undefined
}

/** The small kinds as this person gets them. */
/** The small kinds for one person, everything weighed anew. What is kept of them (`small-kept.ts`) has to say the same. */
export function smallFor(box: Here, here: Here, me: Person, as: Person | undefined, shut: boolean): SmallKinds {
  const who = (as ?? me).id
  const smallHeld: Record<string, unknown[]> = {}
  const counts: Partial<Record<Kind, number>> = {}
  const recent: { kind: Kind; at: number }[] = []

  // Project small kinds from in-memory box (skip empty kinds with zero allocations).
  for (const kind of SMALL_KINDS) {
    const raw = here.all(kind)
    if (!raw.length) continue
    const items: Kinds[Kind][] = []
    let latest = 0
    for (let i = 0; i < raw.length; i++) {
      const one = raw[i]!
      if (as && one.id !== AS_A_ROLE && !sees(box, me.id, kind, one)) continue
      if (!sees(here, who, kind, one)) continue
      const seen = asSeen(here, who, kind, one)
      const final = shut ? veiled(kind, seen, seen) : seen
      if (!final) continue
      items.push(final)
      if ('at' in final && typeof final.at === 'number' && final.at > latest) latest = final.at
    }
    if (!items.length) continue
    smallHeld[kind] = items
    counts[kind] = items.length
    if (latest) recent.push({ kind, at: latest })
  }
  return { smallHeld, counts, recent }
}

/** Everything an opening or a first page needs, made ready before it is asked for and without keeping anybody waiting (`makeReady`). */
const wholes = new WeakMap<BigTables, Promise<unknown>>()
/** One after another: two at once would read the same things twice. */
function wholeTurn(big: BigTables, work: () => Promise<unknown>): Promise<unknown> { const mine = (wholes.get(big) ?? Promise.resolve()).then(work); wholes.set(big, mine.catch(() => {})); return mine }
export async function bigReady({ big, lookNow, settled, summaries, whole }: {
  big: BigTables
  lookNow: () => { box: Box; here: Here; me: Person; as: Person | undefined } | undefined
  settled: () => boolean
  summaries: BigOverviewReader
  /** The figures too when they have to be worked out from everything. Nobody waits for that with a page. */
  whole?: boolean
}): Promise<void> {
  await makeReady(big, lookNow, settled)
  // What has to be gone through from the beginning has a queue of its own, or every opening would wait behind the figures of somebody else.
  if (whole) for (;;) {
    let found: Parameters<BigOverviewReader['prepare']>[0] | undefined
    await smallTurn(big, () => inBites(settled, function* () { found = undefined; const look = lookNow(), from = big.logN(); if (look) found = { ...look, now: Date.now(), from, smallHeld: (yield* smallOf(look)) as Held, whole } }))
    const viewer = found
    if (!viewer) return
    await wholeTurn(big, () => inBites(() => settled() && !someoneWaits(big), () => summaries.prepare(viewer)))
    if (viewer.from === big.logN()) return
  }
  await smallTurn(big, () => inBites(settled, function* () {
    for (;;) {
      const look = lookNow(), at = big.logN()
      if (!look) return
      yield* summaries.prepare({ ...look, now: Date.now(), from: at, smallHeld: (yield* smallOf(look)) as Held })
      if (at === big.logN()) return
    }
  }))
  function* smallOf(look: { box: Box; here: Here; me: Person; as: Person | undefined }) { return (keepsSmall(look) ? yield* smallInBites(big, look) : smallFor(look.box, look.here, look.me, look.as, false)).smallHeld }
}

interface Asked { big: BigTables; box: Box; here: Here; me: Person; as: Person | undefined; shut: boolean; at: number }
const smallAt = ({ big, box, here, me, as, shut, at }: Asked) => {
  const look = { box, here, me, as }, still = !shut && keepsSmall(look) && at === big.logN() && !KINDS.some((of) => box.hasStaged(of))
  return still ? smallNow(big, look) : smallFor(box, here, me, as, shut)
}
/** The figures, or that they are on their way (`soon`: in which time zone they are counted). */
function figuresAt({ held, summaries, ...of }: Asked & { held: Held; summaries: BigOverviewReader }): { overview?: Overview; soon?: string } {
  if (of.shut) return {}
  const said = summaries.read({ ...of, now: Date.now(), smallHeld: held, orderCount: of.big.hasStats() ? of.big.stats().order.n : -1 })
  return said === 'soon' ? { soon: Intl.DateTimeFormat().resolvedOptions().timeZone } : said ? { overview: said } : {}
}
/** Only the figures, for a page that is open already. */
export const bigFigures = (of: Asked & { summaries: BigOverviewReader }) => figuresAt({ ...of, held: smallAt(of).smallHeld as Held })

export function bigBoot({
  big,
  box,
  me,
  as,
  shut,
  at,
  installationId,
  lookHere,
  wantParts,
  wantPreview,
  remember,
  summaries,
}: {
  big: BigTables
  box: Box
  me: Person
  as: Person | undefined
  shut: boolean
  at: number
  installationId: string
  lookHere: (target: Person) => Here
  wantParts: boolean
  wantPreview: boolean
  remember: (held: Held) => string
  summaries: BigOverviewReader
}) {
  // Count and find latest timestamp for the four big kinds through SQLite without loading them into RAM.
  // When stats are not yet cached (cold first boot) and the viewer has full overview visibility,
  // compute overview first so Pass 1-3 capture order/bill/payment counts without scanning 100k rows twice!
  const here = as ? lookHere(as) : box
  const who = (as ?? me).id
  const { smallHeld, counts, recent } = smallAt({ big, box, here, me, as, shut, at })

  const held = smallHeld as Held
  const figures = figuresAt({ big, box, here, me, as, shut, at, held, summaries })
  const stats = big.stats()
  const visibleTables = ((smallHeld.table ?? []) as Table[]).map((t) => t.id)
  for (const kind of PAGED) {
    const vis = bigVisibility(box, here, me, as, kind)
    if (vis === 'none') continue
    if (vis === 'all' && !box.hasStaged(kind)) {
      const st = stats[kind as BigKind]
      if (st.n > 0) {
        counts[kind] = st.n
        if (st.latest) recent.push({ kind, at: st.latest })
      }
      continue
    }
    const kept = vis === 'some' && !box.hasStaged(kind) ? seenList(big, { box, here, me, as }, kind) : undefined
    if (kept) {
      if (kept.ids.length) {
        counts[kind] = kept.ids.length
        const newest = latestOf(big, kept)
        if (newest) recent.push({ kind, at: newest })
      }
      continue
    }
    let n = 0
    let latest = 0
    if (kind === 'row' && !box.hasStaged('row')) {
      if (visibleTables.length) {
        for (let i = 0; i < visibleTables.length; i += 200) {
          const slice = visibleTables.slice(i, i + 200)
          const ph = slice.map(() => '?').join(', ')
          for (const row of big.stream(`SELECT value FROM items WHERE kind = 'row' AND json_extract(value, '$.table') IN (${ph})`, ...slice)) {
            const one = JSON.parse(String(row.value)) as Row
            if ((!as || sees(box, me.id, 'row', one)) && sees(here, who, 'row', one)) {
              n += 1
              if (typeof one.at === 'number' && one.at > latest) latest = one.at
            }
          }
        }
      }
    } else {
      const iter: Iterable<Kinds[BigKind]> = box.hasStaged(kind) ? box.all(kind) : big.iterate(kind as BigKind)
      for (const one of iter) {
        if ((!as || sees(box, me.id, kind, one)) && sees(here, who, kind, one)) {
          n += 1
          if ('at' in one && typeof one.at === 'number' && one.at > latest) latest = one.at
        }
      }
    }
    if (n > 0) {
      counts[kind] = n
      if (latest) recent.push({ kind, at: latest })
    }
  }

  const shell = { name: box.one('house', 'house')?.name.slice(0, 128), who }
  const parts = wantParts ? remember(held) : undefined
  const preview = parts && wantPreview
    ? { house: held.house, person: held.person?.filter((one) => one.id === who), role: held.role }
    : undefined
  return {
    at,
    installationId,
    parts,
    preview,
    pageSize: parts ? 2000 : undefined,
    shell,
    ...figures,
    permissions: { access: (as ?? me).access, shut },
    counts,
    recent: recent.sort((a, b) => b.at - a.at).slice(0, 5),
  }
}

/** Fast SQLite pre-checks for startup jobs so idle jobs never materialize big kinds. */
export function bigJobGuards(box: Box, big: BigTables) {
  return {
    canAgain: () => box.hasStaged('order') || big.hasPlacedOrder(),
    canTheirs: () => {
      if (box.all('buy').some((b) => !!b.sells && b.state === 'draft' && !b.placed)) return true
      return box.all('supply').some((s) => !s.off)
    },
    canEvening: () => box.all('evening').length > 0,
    canHolds: () => box.hasStaged('order') || big.hasPlacedOrder(),
    canWay: () => box.all('table').some((t) => !!t.sell),
    canShelf: () => box.all('table').some((t) => !!t.sell?.self && t.fields.some((f) => f.id === t.sell?.online)),
  }
}
