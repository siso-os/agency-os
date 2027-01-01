// origin: a partner's rules, taken over and set on the box. What every sale earned: its lines without tax, less what the very goods that left cost us, lot by
// lot. What comes back is taken off on the day it came back, and off whoever sold it. Nothing is kept here: it is added up from orders and trips. Pure.
import type { Bill, Order, OrderBack, OrderLine, Row, Table } from '../base/model.ts'
import { backsBy } from '../buying/back.ts'
import { billParts, billSum, lineSum } from '../money/sums.ts'
import { returned, sumOf } from '../order-rules/order.ts'
import { channelOf, type Channel } from '../order-rules/sales.ts'
import type { World } from '../base/line.ts'
import { limitsOf, noSupplierPrices } from '../roles/rights.ts'
import { isOver, round3, shelfOf, type Went } from '../stock/lots.ts'
import { goodsOf, homeOf, lotsOf, stockOf } from '../stock/stock.ts'
import { isSale } from '../today/api.ts'
import { dayKey } from '../fields/api.ts'

export type Here = Pick<World, 'all' | 'one'>
/** One line that was sold, or some of it that came back: then every sum is less than nothing. `cost` is not there when nobody can say it, or when it is not for this person. */
export interface Fact { key: string; of: 'order' | 'bill'; id: string; line: string; day: string; back?: true; words: string; row?: string; n: number; net: number; tax: number; cost?: number; /** It lies on a shelf and nobody ever said what it cost. */ blind?: true; /** Its cost came when the month of the sale was closed: that month stays as it was, and two of these say it on the day the cost came. */ late?: true; /** Work, a fee, whatever lies on no shelf: `cost` is nothing here because the pay for it is among the costs of the month, so nobody can say what stays of this one. */ work?: true; /** So much less than the price it has, without tax. */ off?: number; channel: Channel; seller: string; number: string; who: string }
/** Goods that went and were not sold: missing at a count, thrown away, used up; or a cost that was put right later. `made`: work that went into what we make, which is less than nothing: it is a cost when that is sold. */
export interface Loss { key: string; day: string; row: string; n: number; cents: number; is: 'count' | 'gone' | 'fixed' | 'made'; why: string }
/** Goods that came to lie on a shelf, at what they cost: with a purchase, by hand, or more or less because a cost was put right. `first`: they lay there before the books. */
export interface Arrival { key: string; day: string; cents: number; batch: string; first?: true }
export interface Earned { facts: Fact[]; losses: Loss[]; arrivals: Arrival[]; /** What lies on the shelves is worth this. */ stock: number; /** What was there before the first purchase, and what came since, at what it cost. */ first: number; came: number; /** Sales in other money, which are not in it. */ others: number }

/** Whether what things cost is told to this person. */
export const seesCosts = (here: World, me = ''): boolean => !noSupplierPrices(here, limitsOf(here, here.one('person', me)))

const add = <T,>(list: readonly T[], of: (one: T) => number) => list.reduce((n, one) => n + of(one), 0)
/** Its part of an amount, so that all the parts together are the amount. */
const part = (cents: number, from: number, to: number, all: number) => (all ? Math.round((cents * to) / all) - Math.round((cents * from) / all) : 0)

/** What left for an order, as it stands in the end: what was brought back because the order was not over after all is not in it. */
interface Out { n: number; cents: number; known: boolean; since?: Since }
/** When somebody first said what it cost, where that was after it had left. */
interface Since { at: number; day: string }
const later = (a: Since | undefined, z: Since | undefined): Since | undefined => (!a || (z && z.at > a.at) ? z : a)
/** A batch that came in without a price, once somebody typed it: when that was, and what of it had been sold by then cost after all. */
interface Priced { since: Since; cents: ReadonlyMap<string, number> }
interface Known { priced: ReadonlyMap<string, Priced>; came: (trip: string) => Since | undefined; /** When this month was closed. */ shut: (month: string) => number | undefined }
interface Moves { outs: Out[]; ins: { at: number; day: string; n: number; cents: number; known: boolean }[] }
function movesOf(all: Went[], backs: OrderBack[], lines: ReadonlySet<string>, { priced, came }: Known): Moves {
  const typed = (one: Went) => { const its = priced.get(one.batch.id), cents = its?.cents.get(one.id); return cents === undefined ? undefined : { cents, since: its!.since } }
  const since = (one: Went) => { const at = later(typed(one)?.since, one.coveredBy ? came(one.coveredBy) : undefined); return at ? { since: at } : {} }, went = all.map((one) => { const after = typed(one); return after ? { ...one, cents: after.cents } : one })
  const known = (one: Went) => one.batch.cents !== undefined || priced.has(one.batch.id), first = backs.find((one) => one.lines.some((each) => lines.has(each.line)))?.at ?? Infinity, undone = new Map<string, { n: number; cents: number }>()
  for (const one of went) if (one.n > 0 && one.undoes && (one.trip?.at ?? 0) < first) { const had = undone.get(one.undoes) ?? { n: 0, cents: 0 }; undone.set(one.undoes, { n: round3(had.n + one.n), cents: had.cents + one.cents }) }
  return {
    outs: went.filter((one) => one.n < 0).flatMap((one) => { const less = undone.get(one.id), n = round3(-one.n - (less?.n ?? 0)); return n > 0 ? [{ n, cents: one.cents + (less?.cents ?? 0), known: known(one), ...since(one) }] : [] }),
    ins: went.filter((one) => one.n > 0 && (one.trip?.at ?? 0) >= first).map((one) => ({ at: one.trip!.at, day: one.trip!.on, n: one.n, cents: one.cents, known: known(one) })),
  }
}
/** Takes so many out of a row of lots, the first first. Two lines of one thing each get their own. */
function draw(lots: Out[], used: { n: number }, n: number): { cents: number; whole: boolean; since?: Since } {
  let from = used.n, cents = 0, open = n, whole = true, since: Since | undefined
  const to = round3(from + n); let at = 0
  for (const lot of lots) { const start = at, end = round3(at + lot.n); at = end; const a = Math.max(from, start), z = Math.min(to, end); if (z <= a) continue; cents += part(lot.cents, a - start, z - start, lot.n); open = round3(open - (z - a)); from = z; since = later(since, lot.since); if (!lot.known) whole = false }
  used.n = to; return { cents, whole: whole && open <= 0, ...(since ? { since } : {}) }
}

const shelved = (here: Here, id: string | undefined): { row: Row; table: Table } | undefined => { const row = here.one('row', id), table = row && here.one('table', row.table); return row && table && stockOf(table) ? { row, table } : undefined }

/** What was ordered under a name that is another's by now left as that one (`goods/same.ts`), and is counted where it left. */
const asLeft = (here: Here, order: Order, wentBy: ReadonlyMap<string, Went[]>): Order => (order.lines.some((one) => one.stock && here.one('row', one.stock)?.joined && !wentBy.has(`${order.id} ${one.stock}`)) ? { ...order, lines: order.lines.map((one) => (one.stock && !wentBy.has(`${order.id} ${one.stock}`) ? { ...one, stock: homeOf(here, one.stock) } : one)) } : order)
/** What of the shelf one of a line is: itself, or for a set the parts it was sold with. */
const takesOf = (here: Here, order: Order, line: OrderLine, wentBy: ReadonlyMap<string, Went[]>): { id: string; n: number }[] => (line.parts?.length ? line.parts.map((one) => ({ id: wentBy.has(`${order.id} ${one.row}`) ? one.row : homeOf(here, one.row), n: one.n })) : line.stock ? [{ id: line.stock, n: 1 }] : [])
function orderFacts(here: Here, said: Order, wentBy: ReadonlyMap<string, Went[]>, costs: boolean, known: Known): Fact[] {
  const order = asLeft(here, said, wentBy), over = order.steps.findLast((one) => one.to === 'over'); if (order.state !== 'over') return []
  const sums = sumOf(order), day = dayKey(over?.at ?? order.at), backs = order.back ?? [], by = new Map<string, { moves: Moves; used: { n: number }; back: { n: number } }>()
  const takes = new Map(order.lines.map((one) => [one.id, takesOf(here, order, one, wentBy)])), taken = (line: string, id: string) => takes.get(line)?.find((one) => one.id === id)?.n ?? 0
  for (const id of new Set([...takes.values()].flatMap((all) => all.map((one) => one.id)))) by.set(id, { moves: movesOf(wentBy.get(`${order.id} ${id}`) ?? [], backs, new Set(order.lines.flatMap((one) => (taken(one.id, id) ? [one.id] : []))), known), used: { n: 0 }, back: { n: 0 } })
  const same = { of: 'order' as const, id: order.id, channel: channelOf(order), seller: order.whose ?? order.by, number: order.number, who: order.who }, blind = new Set<string>(), since = new Map<string, Since>()
  /** Work and not goods: a thing we sell that never lies on a shelf. A set is work when all in it is. */
  const served = (id: string) => !!here.one('row', id) && !shelved(here, id)
  const cost = (line: OrderLine, cents: number, whole: boolean) => (!costs ? {} : !line.stock || (line.parts?.length ? line.parts.every((one) => served(one.row)) : served(line.stock)) ? { cost: 0, work: true as const } : whole && !blind.has(line.id) ? { cost: cents } : (blind.add(line.id), { blind: true as const }))
  // What it would have come to at its price, so what was given off is said the way the rest is: without tax.
  const bare = order.off || order.lines.some((one) => one.off) ? { ...order, off: undefined, lines: order.lines.map(({ off: _off, ...one }) => one) } : undefined, full = bare && sumOf(bare), less = (cents: number) => (cents ? { off: cents } : {})
  const facts = order.lines.map((line, n): Fact => {
    const takesList = takes.get(line.id)!, hasTrip = takesList.some((one) => (by.get(one.id)?.moves.outs.length ?? 0) > 0)
    const got = !hasTrip && line.cost !== undefined
      ? { cents: Math.round(line.cost * line.count), whole: true }
      : takesList.reduce((all, one) => { if (line.parts?.length && !shelved(here, one.id)) return all; const at = by.get(one.id)!, some = draw(at.moves.outs, at.used, round3(one.n * line.count)), upTo = later(since.get(line.id), some.since); if (upTo) since.set(line.id, upTo); return { cents: all.cents + some.cents, whole: all.whole && some.whole } }, { cents: 0, whole: true })
    return { ...same, key: `${order.id}/${line.id}`, line: line.id, day, words: line.words, ...(line.stock ? { row: line.stock } : {}), n: line.count, net: sums.lines[n]!.net, tax: sums.lines[n]!.tax, ...less(full ? full.lines[n]!.net - sums.lines[n]!.net : 0), ...cost(line, got.cents, got.whole) }
  })
  // One return after the other, so the last cent of a line goes with the last of it.
  backs.forEach((back, k) => {
    for (const { line: id, count } of back.lines) {
      const line = order.lines.find((one) => one.id === id); if (!line) continue
      const only = (many: number, from: Order = order) => returned({ ...from, back: backs.slice(0, many).map((one) => ({ ...one, lines: one.lines.filter((each) => each.line === id) })) }), was = only(k), now = only(k + 1)
      // What was not fit for the shelf cost us all the same: only what lies there again takes its cost back.
      const anyMove = takes.get(line.id)!.some((one) => (by.get(one.id)?.moves.ins.length ?? 0) > 0)
      const cents = !anyMove && line.cost !== undefined
        ? Math.round(line.cost * count)
        : add(takes.get(line.id)!, ({ id: row, n: each }) => {
        const next = backs.find((one, n) => n > k && one.lines.some((some) => taken(some.line, row)))?.at ?? Infinity, there = by.get(row)!.moves.ins.filter((one) => one.at >= back.at && one.at < next), before = round3(add(back.lines.slice(0, back.lines.findIndex((some) => some.line === id)), (some) => some.count * taken(some.line, row))), all = add(there, (one) => one.n)
        return there.length ? draw(there.map((one) => ({ ...one, cents: -one.cents })), { n: before }, Math.min(round3(count * each), Math.max(0, round3(all - before)))).cents : 0
      })
      facts.push({ ...same, key: `${order.id}/${id}/${back.id}`, line: id, day: dayKey(back.at), back: true, words: line.words, ...(line.stock ? { row: line.stock } : {}), n: -count, net: was.net - now.net, tax: was.tax - now.tax, ...less(bare ? only(k, bare).net - only(k + 1, bare).net - (was.net - now.net) : 0), ...cost(line, -cents, true) })
    }
  })
  return costs ? facts.flatMap((one) => inItsMonth(one, since.get(one.line), known)) : facts
}
/** A closed month stays closed. What was sold in it stands there with no cost known; the day the cost came says what it was, and takes as much off what no cost was known of. */
function inItsMonth(one: Fact, since: Since | undefined, { shut }: Known): Fact[] {
  const at = shut(one.day.slice(0, 7)); if (!since || one.cost === undefined || one.work || at === undefined || at >= since.at) return [one]
  const { cost, off: _off, ...bare } = one, late = { ...bare, day: since.day, n: 0, tax: 0, late: true as const }
  return [{ ...bare, ...(one.off ? { off: one.off } : {}), blind: true }, { ...late, key: `${one.key}/cost`, cost }, { ...late, key: `${one.key}/known`, net: -one.net, blind: true }]
}
function billFacts(bill: Bill, costs: boolean): Fact[] {
  const parts = billParts(bill), sum = billSum(bill); let given = 0, net = 0
  return bill.lines.map((line, n): Fact => { const own = parts ? parts.lines[n]!.net : lineSum(line); net += own; const upTo = parts ? given + parts.lines[n]!.tax : part(sum.tax, 0, net, sum.net), tax = upTo - given; given = upTo
    return { of: 'bill', id: bill.id, key: `${bill.id}/${line.id}`, line: line.id, day: bill.sent, words: line.words, n: line.count, net: own, tax, ...(costs ? { cost: 0, work: true as const } : {}), channel: 'direct', seller: bill.by, number: bill.number, who: bill.who } })
}
/** Which bill is a sale of its own is said in one place, for this page and the first one. */
export { isSale }

export function earnedOf(here: Here, { costs = true }: { costs?: boolean } = {}): Earned {
  const currency = here.one('house', 'house')?.currency, wentBy = new Map<string, Went[]>(), losses: Loss[] = [], arrivals: Arrival[] = [], runs = new Map(here.all('make').map((one) => [one.id, one])), turned = new Map<string, number>(), sold = new Set(here.all('order').flatMap((one) => (one.state === 'over' ? [one.id] : [])))
  // Goods that were sent back to whoever sold them were never ours to lose.
  const sentBack = new Set(here.all('buy').flatMap((one) => (one.state === 'off' ? one.lines.flatMap((line) => line.batch ?? []) : []))); let stock = 0, first = 0, came = 0, others = 0; const priced = new Map<string, Priced>()
  for (const table of here.all('table')) if (stockOf(table)) for (const row of here.all('row')) {
    if (row.table !== table.id || !row.lots) continue
    const shelf = lotsOf(here as World, table, row); if (!shelf) continue
    stock += shelf.value
    for (const one of shelf.went) {
      const key = `${one.order ?? ''} ${row.id}`, trip = one.trip
      if (one.order && sold.has(one.order)) { const had = wentBy.get(key); if (had) had.push(one); else wentBy.set(key, [one]); continue }
      // Parts went into what is made of them: nothing was bought and nothing lost, only the work came on top (below).
      if (one.order && runs.has(one.order)) { turned.set(one.order, (turned.get(one.order) ?? 0) + one.cents); continue }
      // One thing became part of another: out of the one and into the other, at what it cost. Nothing was bought and nothing lost.
      if (isOver(one.order)) { came -= one.cents; arrivals.push({ key: one.id, day: trip?.on ?? one.loose!.seen, cents: -one.cents, batch: one.batch.id }); continue }
      if (one.n && !one.undoes && trip?.do === 'in') { arrivals.push({ key: one.id, day: trip.on, cents: -one.cents, batch: one.batch.id, ...(one.batch.first ? { first: true as const } : {}) }); if (one.batch.first) first -= one.cents; else came -= one.cents; continue }
      if (sentBack.has(one.batch.id)) { came -= one.cents; arrivals.push({ key: one.id, day: trip?.on ?? one.loose!.seen, cents: -one.cents, batch: one.batch.id }); continue }
      if (costs && one.cents) losses.push({ key: one.id, day: trip?.on ?? one.loose!.seen, row: row.id, n: one.n, cents: one.cents, is: trip?.do === 'count' ? 'count' : 'gone', why: trip?.why ?? '' })
    }
    // A cost that was put right later: what is gone already cost that much more, or less, from that day on.
    const fixes = shelf.went.length ? goodsOf(here as World, table, row) : undefined, order = fixes?.trips.some((one) => one.do === 'cost') ? [...fixes.trips].sort((a, z) => a.at - z.at || (a.id < z.id ? -1 : 1)) : []
    order.forEach((trip, n) => {
      if (trip.do !== 'cost' || trip.cents === undefined) return
      const shelfAt = (many: number) => shelfOf({ ...fixes!, trips: order.slice(0, many), loose: [] }), before = shelfAt(n), lotOf = (one: typeof before) => one.lots.find((each) => each.batch.id === trip.batch), was = lotOf(before), now = lotOf(shelfAt(n + 1)); if (!was || !now) return
      const gone = now.spent - was.spent, all = gone + now.value - was.value; if (was.batch.first) first += all; else came += all
      if (all) arrivals.push({ key: `${trip.id}/cost`, day: trip.on, cents: all, batch: was.batch.id, ...(was.batch.first ? { first: true as const } : {}) })
      // The first price of what came in without one: whatever was sold of it by then cost that much, and only the rest of what is gone was lost.
      const { cents } = trip; let its = 0
      if (was.batch.cents === undefined && was.batch.total === undefined && !priced.has(was.batch.id)) {
        const each = new Map(before.went.flatMap((one) => { if (one.batch.id !== trip.batch || !one.order || !sold.has(one.order)) return []; const sum = Math.round(-one.n * cents); its += sum; return [[one.id, sum] as const] })); priced.set(was.batch.id, { since: { at: trip.at, day: trip.on }, cents: each })
      }
      if (costs && gone !== its) losses.push({ key: trip.id, day: trip.on, row: row.id, n: 0, cents: gone - its, is: 'fixed', why: trip.why ?? '' })
    })
  }
  // What a run came to is more than its parts by the work in it, and by parts that are only counted and lie in no batch. Where nobody knows what a part cost, or all of it broke, its parts are gone.
  if (costs) for (const [id, cents] of turned) { const run = runs.get(id)!, at = run.steps.findLast((one) => one.to === 'done')?.at ?? run.at, work = Math.min(run.labour ?? 0, Math.max(0, -cents)), day = dayKey(at); if (cents > 0 || work) losses.push({ key: id, day, row: run.row, n: 0, cents: work ? -work : cents, is: work ? 'made' : 'gone', why: run.number }); if (cents < 0 && -cents > work) { came += -cents - work; arrivals.push({ key: `${id}/parts`, day, cents: -cents - work, batch: run.batch ?? '' }) } }
  // What they take off for goods that went back stands against what those had cost.
  if (costs) { const buys = new Map(here.all('buy').map((one) => [one.id, one])); for (const [id, backs] of backsBy(here)) if (buys.get(id)?.currency === currency) for (const [n, one] of backs.entries()) if (one.cents) losses.push({ key: `${one.slip}/${id}/${n}`, day: one.day, row: one.row, n: 0, cents: -one.cents, is: 'gone', why: one.number }) }
  const mine = <T extends { currency: string }>(one: T) => { if (!currency || one.currency === currency) return true; others += 1; return false }
  const closed = here.all('closing').flatMap((one) => { const at = one.state === 'closed' ? one.steps.findLast((each) => each.to === 'closed')?.at : undefined; return at === undefined ? [] : [{ id: one.id, at }] })
  const known: Known = { priced, came: (id) => { const trip = here.one('trip', id); return trip && { at: trip.at, day: trip.on } }, shut: (month) => closed.reduce<number | undefined>((had, one) => (one.id < month || (had !== undefined && had <= one.at) ? had : one.at), undefined) }
  const facts = [...here.all('order').filter((one) => one.state === 'over' && mine(one)).flatMap((one) => orderFacts(here, one, wentBy, costs, known)), ...here.all('bill').filter((one) => isSale(here, one) && mine(one)).flatMap((one) => billFacts(one, costs))]
  return { facts: facts.sort((a, z) => a.day.localeCompare(z.day)), losses, arrivals, stock, first, came, others }
}

/** What some of them come to. `cost`, `earned` and `share` are not there for whoever may not see them. */
export interface Sums { n: number; sold: number; back: number; net: number; tax: number; /** Of the net, what no cost is known of: it is not in `earned`. */ blind: number; /** Of the net, work: it is in `earned`, for its pay is among the costs of the month, and not in `share`. */ work: number; cost?: number; earned?: number; /** What stays of a hundred, of what has a cost to it. */ share?: number }
export function sumUp(facts: readonly Fact[], costs = true): Sums {
  const net = add(facts, (one) => one.net), back = 0 - add(facts, (one) => (one.back ? one.net : 0)), blind = costs ? add(facts, (one) => (one.blind ? one.net : 0)) : 0, work = costs ? add(facts, (one) => (one.work ? one.net : 0)) : 0, cost = add(facts, (one) => one.cost ?? 0), known = net - blind, earned = known - cost, goods = known - work
  return { n: round3(add(facts, (one) => one.n)), sold: net + back, back, net, tax: add(facts, (one) => one.tax), blind, work, ...(costs ? { cost, earned, ...(goods > 0 ? { share: Math.round(((goods - cost) / goods) * 100) } : {}) } : {}) }
}
export const within = <T extends { day: string }>(list: readonly T[], from: string, until: string): T[] => list.filter((one) => one.day >= from && one.day <= until)

export const BYS = ['thing', 'group', 'brand', 'channel', 'seller', 'source', 'sale'] as const
export type By = (typeof BYS)[number]
export interface Heap extends Sums { id: string; facts: Fact[] }
/** In heaps, what earned most first; without the cost, what sold most. `of` says which heap one is in, `''` for none. */
export function heapsBy(facts: readonly Fact[], of: (one: Fact) => string, costs = true): Heap[] {
  const by = new Map<string, Fact[]>(); for (const one of facts) { const id = of(one), had = by.get(id); if (had) had.push(one); else by.set(id, [one]) }
  return [...by].map(([id, some]) => ({ id, facts: some, ...sumUp(some, costs) })).sort((a, z) => (z.earned ?? z.net) - (a.earned ?? a.net) || z.net - a.net || (a.id < z.id ? -1 : 1))
}
