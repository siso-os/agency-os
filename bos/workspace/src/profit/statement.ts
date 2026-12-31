// origin: a partner's rules, taken over and set on the box. Profit and loss of some days: what was sold less what it cost, less what was spent, each line
// with the very rows that add up to it. Sales are without tax. Costs are as they were paid, on the day they were paid. Nothing is kept here: the sales come
// from `earned.ts`, the money from the cash book. Pure.
import type { Asset, Bill } from '../base/model.ts'
import { allocationsOf, beforePrepaid, prepaidsIn, remainingOf } from '../books/prepaid.ts'
import { before, chargesOf } from '../books/things.ts'
import { bookOf, centsIn, type Book } from '../cash/book.ts'
import { billSum, lineSum } from '../money/sums.ts'
import { backsBy } from '../buying/back.ts'
import { owedOn, asksBy } from '../buying/owed.ts'
import { sumOf as buySum } from '../buying/sums.ts'
import { tillOf } from '../order-rules/pay.ts'
import { dayKey } from '../fields/values.ts'
import { costsOf, type Costs } from './costs.ts'
import { earnedOf, isSale, type Earned, type Here } from './earned.ts'
import { isIn, type Span } from './period.ts'

/** `blind`: sold, but nobody knows what it cost, so it is set aside. `more`: came in with no sale behind it. `till`: a drawer that was counted, and cash that was rounded. `worn`: a month's part of a thing we own. `parted`: what came
 *  in for one that was sold, less what it was still worth. */
export type Part = 'sold' | 'back' | 'blind' | 'cost' | 'lost' | 'spend' | 'worn' | 'more' | 'parted' | 'till'
/** One row under a line. `cents`: more than nothing is good for the profit. */
export interface Piece { key: string; part: Part; /** For what was spent: what it was, and the large one that was in then. */ cost?: string; top?: string; day: string; cents: number; of: 'order' | 'bill' | 'row' | 'drawer' | 'payment' | 'asset' | 'prepaid'; id: string; name: string; words: string }
/** Money that moved and is neither earned nor spent. */
export interface Aside { key: string; day: string; cents: number; as: 'bought' | 'thing' | 'prepaid' | 'aside' | 'drawer'; of: 'bill' | 'buy' | 'drawer'; id: string; name: string }
export interface Pieces { pieces: Piece[]; asides: Aside[]; earned: Earned; book: Book; costs: Costs }

const add = <T,>(list: readonly T[], of: (one: T) => number) => list.reduce((n, one) => n + of(one), 0)
/** Of a bill we were sent, what pays for purchases. Those are goods, and goods are a cost on the day they are sold. */
const forGoods = (bill: Bill) => add(bill.lines, (one) => (one.buy ? lineSum(one) : 0))

/** What a bill paid for that we own now, and which papers are the money of one that was sold. */
export function thingsIn(here: Here) { const all = here.all('asset'), bought = new Map<string, number>(), sold = new Set(all.flatMap((one) => one.gone?.bill ?? [])); for (const one of all) if (one.bill) bought.set(one.bill, (bought.get(one.bill) ?? 0) + one.cents); return { all, bought, sold } }
export function piecesOf(here: Here, earned = earnedOf(here), book = bookOf(here), costs = costsOf(here), today = dayKey(Date.now())): Pieces {
  const pieces: Piece[] = [], asides: Aside[] = [], things = thingsIn(here), prepaids = prepaidsIn(here)
  for (const one of earned.facts) {
    const same = { day: one.day, of: one.of, id: one.id, name: one.who || one.number, words: one.words }
    if (one.net) pieces.push({ ...same, key: `${one.key}/net`, part: one.back ? 'back' : 'sold', cents: one.net })
    if (one.blind) { if (one.net) pieces.push({ ...same, key: `${one.key}/blind`, part: 'blind', cents: -one.net }) } else if (one.cost) pieces.push({ ...same, key: `${one.key}/cost`, part: 'cost', cents: -one.cost })
  }
  for (const one of earned.losses) if (one.cents) pieces.push({ key: `lost/${one.key}`, part: one.is === 'made' ? 'cost' : 'lost', day: one.day, cents: -one.cents, of: 'row', id: one.row, name: '', words: one.why })
  for (const row of book.rows) {
    const same = { key: row.key, day: row.day, name: row.who || row.words }
    if (row.of === 'payment') { const one = here.one('payment', row.id)!, round = one.way === 'cash' ? (one.round ?? 0) * (one.dir === 'in' ? 1 : -1) : 0; if (round) pieces.push({ ...same, part: 'till', cents: round, of: 'payment', id: row.id, words: '' }) }
    else if (row.of === 'count') pieces.push({ ...same, part: 'till', cents: row.cents, of: 'drawer', id: row.id, words: row.words })
    else if (row.of === 'buy') asides.push({ ...same, as: 'bought', cents: row.cents, of: 'buy', id: row.id })
    // It was sold before this book began.
    else if (row.of === 'transfer' || row.of === 'opening') continue
    else if (row.of === 'drawer') { if (row.to) continue; if (row.cents < 0) { const place = costs.of(row.words, row.day); pieces.push({ ...same, part: 'spend', cost: place.id, top: place.top, cents: row.cents, of: 'drawer', id: row.id, words: row.words }) } else asides.push({ ...same, as: 'drawer', cents: row.cents, of: 'drawer', id: row.id }) }
    else {
      // One that takes another back stands on its own day, in the place of the one it takes back.
      const bill = here.one('bill', row.id)!, first = (bill.turns ? here.one('bill', bill.turns) : undefined) ?? bill, day = first.paid ?? first.sent, cents = Math.abs(row.cents), turn = row.cents < 0 ? -1 : 1, goods = first.way === 'out' ? Math.min(cents, Math.max(0, forGoods(first))) : 0
      if (first.way === 'in' && !first.heap) continue
      if (goods) asides.push({ ...same, as: 'bought', cents: goods * turn, of: 'bill', id: row.id })
      const kept = first.way === 'out' ? Math.min(Math.max(0, cents - goods), things.bought.get(first.id) ?? 0) : 0, prepaidAmt = first.way === 'out' ? Math.min(Math.max(0, cents - goods - kept), prepaids.bought.get(first.id) ?? 0) : 0
      if (kept) asides.push({ ...same, key: `${row.key}/thing`, as: 'thing', cents: kept * turn, of: 'bill', id: row.id })
      if (prepaidAmt) asides.push({ ...same, key: `${row.key}/prepaid`, as: 'prepaid', cents: prepaidAmt * turn, of: 'bill', id: row.id })
      const rest = row.cents - (goods + kept + prepaidAmt) * turn; if (!rest) continue
      if (things.sold.has(first.id)) { pieces.push({ ...same, part: 'parted', cents: rest, of: 'bill', id: row.id, words: bill.lines[0]?.words ?? '' }); continue }
      const place = costs.of(first.heap, day), words = bill.lines[0]?.words ?? ''
      if (place.aside) asides.push({ ...same, as: 'aside', cents: rest, of: 'bill', id: row.id })
      else pieces.push({ ...same, part: first.way === 'out' ? 'spend' : 'more', cost: place.id, ...(first.way === 'out' ? { top: place.top } : {}), cents: rest, of: 'bill', id: row.id, words: words === same.name ? '' : words })
    }
  }
  for (const one of things.all) {
    const same = { of: 'asset' as const, id: one.id, name: one.name, words: '' }, charges = chargesOf(one, today, here.one('house', 'house')?.book)
    for (const each of charges) pieces.push({ ...same, key: `worn/${one.id}/${each.month}`, part: 'worn', day: each.day, cents: -each.cents })
    if (one.gone && one.gone.day <= today) { const left = valueOf(here, one, today, true); if (left) pieces.push({ ...same, key: `gone/${one.id}`, part: 'parted', day: one.gone.day, cents: -left }) }
  }
  const openBook = here.one('house', 'house')?.book
  for (const one of prepaids.all) {
    const place = costs.of(costs.name(one.cost), one.day), same = { of: 'prepaid' as const, id: one.id, name: one.name, words: place.name }
    for (const each of allocationsOf(one, today, openBook)) pieces.push({ ...same, key: `spread/${one.id}/${each.month}`, part: 'spend', cost: place.id, top: place.top, day: each.day, cents: -each.cents })
    if (one.writtenOff && one.writtenOff.day <= today && one.writtenOff.borneBy === 'company') {
      pieces.push({ ...same, key: `writeoff/${one.id}`, part: 'spend', cost: place.id, top: place.top, day: one.writtenOff.day, cents: -one.writtenOff.remaining })
    }
  }
  return { pieces, asides, earned, book, costs }
}
/** What it stands in the books for: its cost less the months that are over. `last`: at the moment it left. */
export function valueOf(here: Here, one: Asset, today: string, last = false): number { const { book } = here.one('house', 'house') ?? {}; return !last && one.gone && one.gone.day <= today ? 0 : one.cents - before(one, book) - add(chargesOf(one, today, book), (each) => each.cents) }

export interface Line { /** What the page of its rows is called by: `sold`, `spend`, `spend rent`. */ id: string; part: Part; cost?: string; cents: number; was: number; ago: number; has: Line[] }
export interface Totals { net: number; gross: number; spent: number; profit: number }
export interface Statement { lines: Record<'sold' | 'back' | 'blind' | 'cost' | 'lost' | 'worn' | 'more' | 'parted' | 'till', Line>; /** The large ones, the most first, each with what is in it. */ spend: Line[]; now: Totals; was: Totals; ago: Totals; /** Whether there are rows at all, in these days and in the other two. */ any: [boolean, boolean, boolean] }

export const totalsOf = (pieces: readonly Piece[]): Totals => {
  const by = (...parts: Part[]) => add(pieces, (one) => (parts.includes(one.part) ? one.cents : 0)), net = by('sold', 'back'), gross = net + by('blind', 'cost', 'lost'), spent = by('spend')
  return { net, gross, spent, profit: gross + spent + by('worn', 'more', 'parted', 'till') }
}
export const during = (pieces: readonly Piece[], span: Span) => pieces.filter((one) => isIn(span, one.day))
export function statementOf(pieces: readonly Piece[], now: Span, was: Span, ago: Span): Statement {
  const times = [now, was, ago].map((span) => during(pieces, span)) as [Piece[], Piece[], Piece[]]
  const line = (id: string, part: Part, test: (one: Piece) => boolean, more: Partial<Line> = {}): Line => { const [cents, before, year] = times.map((list) => add(list, (one) => (test(one) ? one.cents : 0))) as [number, number, number]; return { id, part, cents, was: before, ago: year, has: [], ...more } }
  const plain = (part: Part) => line(part, part, (one) => one.part === part), spent = times.flat().filter((one) => one.part === 'spend'), most = (a: Line, z: Line) => a.cents - z.cents || a.was - z.was || (a.id < z.id ? -1 : 1)
  const spend = [...new Set(spent.map((one) => one.top!))].map((top) => line(`spend ${top}`, 'spend', (one) => one.part === 'spend' && one.top === top, { cost: top, has: [...new Set(spent.flatMap((one) => (one.top === top ? [one.cost!] : [])))].map((cost) => line(`spend ${top} ${cost}`, 'spend', (one) => one.part === 'spend' && one.top === top && one.cost === cost, { cost })).sort(most) })).sort(most)
  return { lines: { sold: plain('sold'), back: plain('back'), blind: plain('blind'), cost: plain('cost'), lost: plain('lost'), worn: plain('worn'), more: plain('more'), parted: plain('parted'), till: plain('till') }, spend, now: totalsOf(times[0]), was: totalsOf(times[1]), ago: totalsOf(times[2]), any: times.map((list) => list.length > 0) as [boolean, boolean, boolean] }
}
/** The rows a line is made of, the newest first. */
export function rowsOf(pieces: readonly Piece[], span: Span, id: string): Piece[] {
  const [part, top, ...cost] = id.split(' '), leaf = cost.join(' ')
  return during(pieces, span).filter((one) => one.part === part && (!top || one.top === top) && (!leaf || one.cost === leaf)).sort((a, z) => (a.day > z.day ? -1 : a.day < z.day ? 1 : a.key < z.key ? -1 : 1))
}

/** Why the profit since the books began is not the money that came in since: every step from the one to the other, each read from its own book. They add up, or something is wrong. */
export interface Bridge { money: number; /** Customers owe it; what they paid before it was theirs, or too much, is taken off. */ owed: number; /** We owe it to suppliers. */ owing: number; stock: number; /** Tax in what was sold: it is not ours. */ tax: number; /** The owner, a loan, tax. */ aside: number; /** Bought, and never laid on a shelf; and the cents lost when a sum is shared out among pieces. */ shared: number; blind: number; /** Things we own are worth it, less what is still owed on them and what the owner brought in. */ things: number; profit: number; off: number }
export function bridgeOf(here: Here, { pieces, asides, earned, book }: Pieces, today: string): Bridge | undefined {
  if (!book.now || !book.opens) return undefined
  // Somebody said on one day what there was; what the book knows of the days before it is in the profit as well.
  const { on } = book.opens, money = book.now.cash + book.now.bank - book.opens.cash - book.opens.bank + add(book.rows, (one) => (one.day <= on ? centsIn(one) : 0)), till = tillOf(here), { currency } = here.one('house', 'house')!
  const owed = add(here.all('order'), (one) => { if (one.currency !== currency || one.state === 'draft') return 0; const pot = till.order(one); return one.state === 'over' ? pot.owes - pot.spare : -pot.paid }) + add(here.all('bill'), (one) => { if (one.currency !== currency || !isSale(here, one)) return 0; const pot = till.bill(one); return pot.owes - pot.spare })
  const asks = asksBy(here.all('bill')), backs = backsBy(here), buys = here.all('buy').filter((one) => one.state === 'in' && one.currency === currency), owing = add(buys, (one) => { const { all, paid } = owedOn(one, asks.get(one.id), today, backs.get(one.id)); return all - paid })
  const tax = add(earned.facts, (one) => one.tax), aside = add(asides, (one) => (one.as === 'bought' || one.as === 'thing' || one.as === 'prepaid' ? 0 : one.cents)), shared = add(buys, (one) => buySum(one).all) - earned.came, blind = -add(pieces, (one) => (one.part === 'blind' ? one.cents : 0)), { profit } = totalsOf(pieces), stock = earned.stock - earned.first
  const prepaidsDelta = add(here.all('prepaid'), (one) => remainingOf(one, today, book.opens) + (one.writtenOff && one.writtenOff.day <= today && one.writtenOff.borneBy === 'reimbursement' ? one.writtenOff.remaining : 0) - (one.bill ? 0 : one.cents - beforePrepaid(one, book.opens)))
  const things = add(here.all('asset'), (one) => valueOf(here, one, today) - (one.cents - before(one, book.opens))) - add(asides, (one) => (one.as === 'thing' ? one.cents : 0)) + prepaidsDelta + 0
  return { money, owed, owing, stock, tax, aside, shared, blind, things, profit, off: money + owed - owing + stock - tax - aside + shared - blind + things - profit }
}
