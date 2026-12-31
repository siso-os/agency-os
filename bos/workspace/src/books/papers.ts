// origin: a partner's posting rules, taken over and set on the box. What each paper does to the accounts: a sale, what its goods cost, what came back, money in
// or out, a purchase, a month's pay, a thing we own. One paper is one entry, and together its lines are nothing. It reads the same sales, cash book and costs as
// the profit does (`profit/`), so the two cannot say different things. More than nothing is a debit. Pure.
import type { Bill } from '../base/model.ts'
import { sumOf as buySum } from '../buying/sums.ts'
import { bookOf, centsIn } from '../cash/book.ts'
import { billSum, lineSum } from '../money/sums.ts'
import { costsOf } from '../profit/costs.ts'
import { earnedOf, type Fact, type Here } from '../profit/earned.ts'
import { valueOf, thingsIn } from '../profit/statement.ts'
import { dayKey } from '../fields/values.ts'
import { costKey } from './accounts.ts'
import { allocationsOf, beforePrepaid, prepaidsIn } from './prepaid.ts'
import { before, chargesOf, lastDay } from './things.ts'
import { insteadIn } from '../money/moved.ts'

export type Line = [account: string, cents: number]
/** `key` is `${what}/${id}`, and says where to go for it. */
export interface Paper { key: string; day: string; lines: Line[] }
export const WHATS = ['open', 'first', 'sale', 'cost', 'sold', 'back', 'costback', 'payment', 'bill', 'undone', 'buy', 'drawer', 'count', 'bought', 'came', 'lost', 'made', 'pay', 'thing', 'worn', 'gone', 'prepaid', 'spread', 'writeoff'] as const
export type What = (typeof WHATS)[number]
export const whatOf = (key: string) => key.slice(0, key.indexOf('/')) as What
/** The thing it is of; for a return the order, for wear the thing we own, for spread the paid-ahead cost. */
export const idOf = (key: string) => { const what = whatOf(key), id = key.slice(what.length + 1), end = id.lastIndexOf('/'); return ['back', 'costback', 'worn', 'spread', 'undone'].includes(what) && end > 0 ? id.slice(0, end) : id }

/** Lines of one account as one, those that come to nothing left out. */
export function together(lines: readonly Line[]): Line[] { const by = new Map<string, number>(); for (const [to, cents] of lines) by.set(to, (by.get(to) ?? 0) + cents); return [...by].filter(([, cents]) => cents) }
const add = <T,>(list: readonly T[], of: (one: T) => number) => list.reduce((n, one) => n + of(one), 0)
/** Pay that was marked as paid is looked for so many days around that day. */
const NEAR = 5
const apart = (a: string, z: string) => Math.abs(Date.parse(a) - Date.parse(z)) / 86_400_000

/** Every paper of the house, in its own money, the oldest first. `pay`: whoever asks may see what everybody is paid. */
export function papersOf(here: Here, today = dayKey(Date.now()), { pay = true }: { pay?: boolean } = {}): Paper[] {
  const house = here.one('house', 'house'), money = house?.currency, back = !house?.ledger?.noTaxBack, earned = earnedOf(here), book = bookOf(here), costs = costsOf(here), things = thingsIn(here), prepaids = prepaidsIn(here), out: Paper[] = []
  const put = (key: string, day: string, lines: Line[]) => { const all = together(lines); if (all.length) out.push({ key, day, lines: all }) }

  // What there was at the start. The cash book was opened on some evening; what it knows of the days before that belongs to what came of it.
  if (book.opens) { const { on, cash, bank } = book.opens, had = book.rows.filter((one) => one.day <= on), was = { cash: cash - add(had, (one) => centsIn(one, 'cash')), bank: bank - add(had, (one) => centsIn(one, 'bank')) }; put('open/money', had[0] && had[0].day < on ? had[0].day : on, [['cash', was.cash], ['bank', was.bank], ['capital', -was.cash - was.bank]]) }
  const first = new Map<string, number>(); for (const one of earned.arrivals) if (one.first) first.set(one.day, (first.get(one.day) ?? 0) + one.cents)
  for (const [day, cents] of first) put(`first/${day}`, day, [['stock', cents], ['capital', -cents]])

  // What customers owed already when the book began: theirs to pay, and no sale of ours.
  for (const one of here.all('openingDebt')) if (!one.off && (!money || one.currency === money)) put(`owed/${one.id}`, book.opens && one.on < book.opens.on ? book.opens.on : one.on, [['customers', one.cents], ['capital', -one.cents]])

  // Sales, and what came back, on the day each happened.
  const by = new Map<string, Fact[]>(); for (const one of earned.facts) { const key = one.of === 'bill' ? `sold/${one.id}` : one.back ? `back/${one.id}/${one.key.slice(one.id.length + one.line.length + 2)}` : `sale/${one.id}`, had = by.get(key); if (had) had.push(one); else by.set(key, [one]) }
  for (const [key, facts] of by) {
    const net = add(facts, (one) => one.net), tax = add(facts, (one) => one.tax), cost = add(facts, (one) => one.cost ?? 0), day = facts[0]!.day, came = key.startsWith('back/')
    put(key, day, [['customers', net + tax], [came ? 'back' : 'sales', -net], ['tax', -tax]])
    if (cost) put(came ? `cost${key}` : `cost/${facts[0]!.id}`, day, [['goods', cost], ['stock', -cost]])
  }
  // Work that went into what we make lies on the shelf with it, and is a cost when that is sold: until then it is not one of the wages.
  for (const one of earned.losses) put(`${one.is === 'made' ? 'made' : 'lost'}/${one.key}`, one.day, [[one.is === 'made' ? costKey('wages') : 'lost', one.cents], ['stock', -one.cents]])

  // What was bought is owed from the day it came. Goods that came with it lie on the shelf at what they cost; what differs waits in an account of its own.
  const buys = here.all('buy').filter((one) => one.state === 'in' && one.currency === money), of = new Map(buys.flatMap((one) => one.lines.flatMap((line) => (line.batch ? [[line.batch, one] as const] : [])))), came = new Map<string, number>()
  for (const one of earned.arrivals) { if (one.first) continue; const buy = of.get(one.batch); if (buy?.day === one.day) came.set(buy.id, (came.get(buy.id) ?? 0) + one.cents); else put(`came/${one.key}`, one.day, [['stock', one.cents], ['unshelved', -one.cents]]) }
  for (const one of buys) { const all = buySum(one).all, vat = back ? one.vat ?? 0 : 0, goods = came.get(one.id) ?? 0; put(`bought/${one.id}`, one.day, [['stock', goods], ['taxIn', vat], ['unshelved', all - vat - goods], ['suppliers', -all]]) }

  // A month's pay is a cost of that month, and owed until it is paid: the money that left for it settles it (first within a few days, then the nearest still open).
  const runs = pay ? here.all('payrun').filter((one) => one.state === 'yes').sort((a, z) => (a.id < z.id ? -1 : 1)) : [], settles = new Map<string, number>(), wageRows = book.rows.filter((row) => row.of === 'bill' && row.cents < 0 && !row.taken && !!row.heap && costs.of(row.heap, row.day).id === 'wages'), openRuns: { sum: number; on: string; from: string }[] = []
  // A week that was paid by itself is a part of its month: a cost of it all the same, and the money that left for it settles that part.
  const byWeek = (one: (typeof runs)[number]) => add(one.lines, (line) => (line.weeks ?? 0) - (runs.findLast((had) => had.month === one.month && had.n < one.n)?.lines.find((had) => had.who === line.who)?.weeks ?? 0)), months = new Set(runs.map((one) => one.month))
  const take = (sum: number, on: string, max: number, from = '') => {
    let open = sum
    for (const row of wageRows.filter((each) => (!from || each.day >= from) && apart(each.day, on) <= max).sort((a, z) => apart(a.day, on) - apart(z.day, on))) {
      if (open <= 0) break
      const some = Math.min(open, -row.cents - (settles.get(row.id) ?? 0)); if (some > 0) { settles.set(row.id, (settles.get(row.id) ?? 0) + some); open -= some }
    }
    return open
  }
  const settle = (sum: number, on: string, from: string) => { const open = take(sum, on, NEAR); if (open > 0) openRuns.push({ sum: open, on, from }) }
  for (const one of runs) { const due = add(one.lines, (line) => line.due), cost = due + byWeek(one), agreed = one.said ? dayKey(one.said.at) : lastDay(one.month), ends = lastDay(one.month); put(`pay/${one.id}`, agreed < ends ? agreed : ends, [['c:wages', cost], ['payOwed', -cost]]); if (one.paid) settle(due, one.paid.on, `${one.month}-01`) }
  if (pay) for (const week of here.all('week')) if (week.paid) settle(Object.entries(week.paid.of).reduce((n, [month, cents]) => n + (months.has(month) ? cents : 0), 0), week.paid.on, week.monday)
  for (const one of openRuns) take(one.sum, one.on, 62, one.from)

  // The cash book, row by row.
  for (const row of book.rows) {
    const where: Line[] = row.to ? [['cash', row.cents], ['bank', -row.cents]] : [[row.where, row.cents]]
    if (row.to) put(row.key, row.day, where)
    else if (row.of === 'payment') { const one = here.one('payment', row.id)!, round = one.way === 'cash' ? (one.round ?? 0) * (one.dir === 'in' ? 1 : -1) : 0; put(row.key, row.day, [...where, ['customers', round - row.cents], ['till', -round]]) }
    else if (row.of === 'opening') put(row.key, row.day, [...where, ['customers', -row.cents]])
    else if (row.of === 'count') put(row.key, row.day, [...where, ['till', -row.cents]])
    else if (row.of === 'buy') put(row.key, row.day, [...where, ['suppliers', -row.cents]])
    else if (row.of === 'drawer') put(row.key, row.day, [...where, [row.cents < 0 ? costKey(costs.of(row.words, row.day).id) : 'suspense', -row.cents]])
    else { const bill = here.one('bill', row.id)!, first = (bill.turns ? here.one('bill', bill.turns) : undefined) ?? bill; put(row.key, row.day, [...where, ...paidFor(first, row.cents)]) }
  }
  // No money moved, so the cash book has no row of these. Set against what we owe: both are smaller by it. An old thing they handed in is ours now, and on no shelf yet.
  const instead = insteadIn(here)
  for (const one of here.all('payment')) { const how = !money || one.currency === money ? instead(one) : undefined; if (!how) continue; const cents = one.dir === 'in' ? one.amount : -one.amount; put(`payment/${one.id}`, one.on ?? dayKey(one.at), [[how === 'thing' ? 'unshelved' : 'suppliers', cents], ['customers', -cents]]) }
  /** What money of a bill was for. One that takes another back is that one, the other way round. */
  function paidFor(bill: Bill, moved: number): Line[] {
    const cents = Math.abs(moved), turn = moved < 0 ? 1 : -1, place = costs.of(bill.heap, bill.paid ?? bill.sent), out = (list: Line[]): Line[] => list.map(([to, some]) => [to, some * turn])
    if (bill.way === 'in' && !bill.heap) return out([['customers', cents]])
    const goods = bill.way === 'out' ? Math.min(cents, add(bill.lines, (one) => (one.buy ? lineSum(one) : 0))) : 0, thing = bill.way === 'out' ? Math.min(cents - goods, things.bought.get(bill.id) ?? 0) : 0, prepaidAmt = bill.way === 'out' ? Math.min(cents - goods - thing, prepaids.bought.get(bill.id) ?? 0) : 0, owed: Line[] = [['suppliers', goods + thing + prepaidAmt]]
    if (things.sold.has(bill.id)) return out([...owed, ['parted', cents - goods - thing - prepaidAmt]])
    if (place.aside) return out([...owed, [{ owner: 'owner', loan: 'loan', tax: 'tax', stock: 'unshelved' }[place.id] ?? 'suspense', cents - goods - thing - prepaidAmt]])
    if (bill.way === 'in') return out([['more', cents]])
    const tax = back ? Math.min(cents - goods - thing - prepaidAmt, billSum(bill).tax) : 0, wages = settles.get(bill.id) ?? 0, rest = cents - goods - thing - prepaidAmt - tax
    return out([...owed, ['payOwed', Math.min(rest, wages)], [costKey(place.id), rest - Math.min(rest, wages)], ['taxIn', tax]])
  }

  for (const one of things.all) {
    const had = before(one, house?.book), day = had ? house!.book!.on : one.day; if (day > today) continue
    put(`thing/${one.id}`, day, one.bill ? [['things', one.cents], ['suppliers', -one.cents]] : [['things', one.cents], ['worn', -had], ['capital', had - one.cents]])
    for (const each of chargesOf(one, today, house?.book)) put(`worn/${one.id}/${each.month}`, each.day, [['wear', each.cents], ['worn', -each.cents]])
    if (one.gone && one.gone.day <= today) { const left = valueOf(here, one, today, true); put(`gone/${one.id}`, one.gone.day, [['things', -one.cents], ['worn', one.cents - left], ['parted', left]]) }
  }
  for (const one of prepaids.all) {
    const had = beforePrepaid(one, house?.book), day = !one.bill && house?.book && one.day <= house.book.on ? house.book.on : one.day; if (day > today) continue
    put(`prepaid/${one.id}`, day, one.bill ? [['prepaid', one.cents], ['suppliers', -one.cents]] : [['prepaid', one.cents - had], ['capital', had - one.cents]])
    for (const each of allocationsOf(one, today, house?.book)) put(`spread/${one.id}/${each.month}`, each.day, [[costKey(one.cost), each.cents], ['prepaid', -each.cents]])
    if (one.writtenOff && one.writtenOff.day <= today) put(`writeoff/${one.id}`, one.writtenOff.day, [[one.writtenOff.borneBy === 'reimbursement' ? 'receivable' : costKey(one.cost), one.writtenOff.remaining], ['prepaid', -one.writtenOff.remaining]])
  }
  return out.sort((a, z) => (a.day < z.day ? -1 : a.day > z.day ? 1 : a.key < z.key ? -1 : 1))
}
