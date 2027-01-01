// origin: siso build. The cash book: every bit of money that came in or went out, one row each, and what there was after it. Nothing is kept here: the
// rows are read from the payments, the bills, the purchases and the drawers that are there already, so a number has one place it comes from. Pure.
import type { Bill, House } from '../base/model.ts'
import { billKnown } from '../proof/known.ts'
import { tillOf } from '../order-rules/pay.ts'
import type { World } from '../base/line.ts'
import { dayKey } from '../fields/values.ts'
import { insteadIn } from '../money/moved.ts'

/** In a drawer or a safe, or on an account. */
export type Where = 'cash' | 'bank'
/** What a row was read from. `opening`: paid on a debt from before this book. `drawer`: put in or taken out by hand. `count`: a drawer that was counted held more, or less. */
export type From = 'payment' | 'opening' | 'bill' | 'buy' | 'drawer' | 'count' | 'transfer'
export interface Left { cash: number; bank: number }
export interface Row { key: string; of: From; id: string; day: string; at: number; /** Less than nothing: it went out. */ cents: number; where: Where; /** Brought from the drawer to the bank: ours before and after. */ to?: 'bank'
  who: string; number: string; words: string; heap?: string; by: string; /** Paid before the thing was theirs. */ deposit?: true; /** A bill for something bought. */ supplier?: true
  /** Written down when a line of the bank was said to be this. */ bank?: true
  /** Written by hand, with no other paper: it can be taken back here. */ hand?: true; /** It was taken back, by that row, or takes that one back. */ taken?: string; takes?: string; /** Why it takes that one back, as the house calls it. */ reason?: string
  /** What there was after it, once somebody said what there was at the start. */ left?: Left }
export interface Book { rows: Row[]; /** What there is now. */ now?: Left; opens?: NonNullable<House['book']>; /** Rows in other money, which are not in it. */ others: number }

/** Paid at once, cash or not. */
const placeOf = (way: string): Where => (way === 'cash' ? 'cash' : 'bank')
/** It says what it is for and names no paper: somebody wrote it down as money that moved. */
export const byHand = (bill: Bill) => !!bill.heap && !bill.order && !bill.lines.some((one) => one.buy) && (!!bill.cash || bill.sent === bill.paid)

/** Oldest first. In the money of the house, or in another one that is asked for: that is a book of its own, and nobody said what there was at its start. */
export function bookOf(world: Pick<World, 'all' | 'one'>, currency?: string): Book {
  const house = world.one('house', 'house'), money = currency ?? house?.currency, rows: Row[] = [], bills = world.all('bill'), till = tillOf(world), opens = money === house?.currency ? house?.book : undefined
  let others = 0
  // What no money moved for is off a debt, and in no till and no bank.
  const instead = insteadIn(world)
  const put = (currency: string, row: Row) => { if (money && currency !== money) others += 1; else if (row.cents) rows.push(row) }

  const turned = new Map(world.all('payment').flatMap((one) => (one.turns ? [[one.turns, one.id] as const] : [])))
  for (const one of world.all('payment')) {
    if (instead(one)) continue
    const paper = world.one('bill', one.bill) ?? world.one('order', one.order), sign = one.dir === 'in' ? 1 : -1, back = turned.get(one.id)
    put(one.currency, { key: `payment/${one.id}`, of: 'payment', id: one.id, day: one.on ?? dayKey(one.at), at: one.at, cents: sign * (one.amount + (one.way === 'cash' ? one.round ?? 0 : 0)), where: placeOf(one.way), who: paper?.who ?? '', number: paper?.number ?? '', words: one.why ?? '', by: one.by, ...(one.for === 'deposit' ? { deposit: true as const } : {}), ...(back ? { taken: `payment/${back}` } : {}), ...(one.turns ? { takes: `payment/${one.turns}`, ...(one.reason ? { reason: one.reason } : {}) } : {}) })
  }

  // Paid on what somebody owed from before. The money is new, the sale is not. One that was taken back stands beside the one that takes it back.
  for (const debt of world.all('openingDebt')) {
    const undone = new Map((debt.paid ?? []).flatMap((one) => (one.turns ? [[one.turns, one.id] as const] : [])))
    for (const one of debt.paid ?? []) {
      if (one.offset) continue
      const back = undone.get(one.id)
      put(debt.currency, { key: `opening/${one.id}`, of: 'opening', id: debt.id, day: one.on ?? dayKey(one.at), at: one.at, cents: one.turns ? -one.amount : one.amount, where: placeOf(one.way), who: debt.who, number: debt.number, words: one.why ?? '', by: one.by,
        ...(back ? { taken: `opening/${back}` } : {}), ...(one.turns ? { takes: `opening/${one.turns}` } : {}) })
    }
  }

  // An invoice somebody marked as paid counts for what no payment says. An order and its invoices are one pot, so it is asked once.
  const booked = new Set(world.all('entry').flatMap((one) => one.did?.acts.flatMap((act) => (act.do === 'bill' && act.how === 'made' ? [act.id] : [])) ?? []))
  const taken = new Map(bills.flatMap((one) => (one.turns ? [[one.turns, one.id] as const] : []))), pots = new Set<string>()
  const said = (bill: Bill, cents: number) => {
    const back = taken.get(bill.id), hand = byHand(bill)
    put(bill.currency, { key: `bill/${bill.id}`, of: 'bill', id: bill.id, day: bill.paid ?? bill.sent, at: bill.at, cents, where: bill.cash ? 'cash' : 'bank', who: bill.who, number: bill.number, words: bill.lines[0]?.words ?? '', ...(bill.heap ? { heap: bill.heap } : {}), by: bill.by, ...(hand ? { hand } : {}), ...(booked.has(bill.id) ? { bank: true as const } : {}), ...(bill.lines.some((one) => one.buy) ? { supplier: true as const } : {}), ...(back ? { taken: `bill/${back}` } : {}), ...(bill.turns ? { takes: `bill/${bill.turns}`, ...(bill.reason ? { reason: bill.reason } : {}) } : {}) })
  }
  // Said to be paid, and taken back since: both stand in the book, and come to nothing.
  for (const bill of bills) if (!instead(bill)) for (const one of bill.undone ?? []) {
    const cents = billKnown(bill).cents * (bill.way === 'in' ? 1 : -1), row = { of: 'bill' as const, id: bill.id, where: bill.cash ? 'cash' as const : 'bank' as const, who: bill.who, number: bill.number }, key = `undone/${one.id}`
    put(bill.currency, { ...row, key, day: one.paid, at: bill.at, cents, words: '', by: bill.by, taken: `${key}/back` })
    put(bill.currency, { ...row, key: `${key}/back`, day: dayKey(one.at), at: one.at, cents: -cents, words: one.why, by: one.by, takes: key, ...(one.reason ? { reason: one.reason } : {}) })
  }
  for (const bill of bills) if (bill.state === 'paid' && !instead(bill)) {
    if (bill.way === 'out') { said(bill, -billKnown(bill).cents); continue }
    const pot = till.bill(bill), key = pot.order?.id ?? bill.id
    if (pots.has(key)) continue
    pots.add(key)
    // The last ones first: the payments that are there covered the earlier ones.
    let rest = pot.unsaid
    for (const one of pot.bills.filter((each) => each.state === 'paid').sort((a, z) => (z.paid ?? z.sent).localeCompare(a.paid ?? a.sent) || z.at - a.at)) { const part = Math.min(rest, billKnown(one).cents); if (part > 0) said(one, part); rest -= part }
  }

  for (const buy of world.all('buy')) if (buy.state === 'in' && buy.paid?.cents) put(buy.currency, { key: `buy/${buy.id}`, of: 'buy', id: buy.id, day: buy.day, at: buy.at, cents: -buy.paid.cents, where: placeOf(buy.paid.way), who: buy.who, number: buy.number, words: '', by: buy.by })

  for (const drawer of world.all('drawer')) {
    for (const move of drawer.moves) put(drawer.currency, { key: `drawer/${move.id}`, of: 'drawer', id: drawer.id, day: dayKey(move.at), at: move.at, cents: move.dir === 'in' ? move.amount : -move.amount, where: 'cash', ...(move.to ? { to: move.to } : {}), who: drawer.till, number: '', words: move.why, by: move.by })
    const end = drawer.closed; if (end) put(drawer.currency, { key: `count/${drawer.id}`, of: 'count', id: drawer.id, day: dayKey(end.at), at: end.at, cents: end.count - end.expected, where: 'cash', who: drawer.till, number: '', words: end.why ?? '', by: end.by })
  }

  // Between cash and an account it is one row, like what a drawer brought to the bank; from one account to another nothing changes here.
  const moved = new Map(world.all('transfer').flatMap((one) => (one.turns ? [[one.turns, one.id] as const] : [])))
  for (const one of world.all('transfer')) put(one.currency, { key: `drawer/${one.id}`, of: 'transfer', id: one.id, day: one.day, at: one.at, cents: one.from === 'cash' ? -one.cents : one.to === 'cash' ? one.cents : 0, where: 'cash', to: 'bank', who: '', number: '', words: one.why ?? '', by: one.by, ...(moved.has(one.id) ? { taken: `drawer/${moved.get(one.id)}` } : {}), ...(one.turns ? { takes: `drawer/${one.turns}`, ...(one.reason ? { reason: one.reason } : {}) } : {}) })

  rows.sort((a, z) => (a.day < z.day ? -1 : a.day > z.day ? 1 : a.at - z.at || (a.key < z.key ? -1 : 1)))
  if (!opens) return { rows, others }
  const left = { cash: opens.cash, bank: opens.bank }
  for (const row of rows) if (row.day > opens.on) { left[row.where] += row.cents; if (row.to) left.bank -= row.cents; row.left = { ...left } }
  return { rows, now: left, opens, others }
}
export const both = (left: Left) => left.cash + left.bank

/** What a row does to one of the two, or to both together: cash that is brought to the bank changes nothing there. */
export const centsIn = (row: Pick<Row, 'cents' | 'where' | 'to'>, where?: Where): number => (row.to ? (where === 'cash' ? row.cents : where === 'bank' ? -row.cents : 0) : !where || row.where === where ? row.cents : 0)
export const isIn = (row: Pick<Row, 'where' | 'to'>, where?: Where) => !where || row.where === where || row.to === where
/** The rows of some days, the newest first. */
export const between = (rows: readonly Row[], from: string, until: string, where?: Where): Row[] => rows.filter((one) => one.day >= from && one.day <= until && isIn(one, where)).reverse()
/** What came in and went out. A row that was taken back, and the one that takes it back, are left out together. */
export function sumsOf(rows: readonly Row[], where?: Where): { in: number; out: number } {
  const there = new Set(rows.map((one) => one.key)), sums = { in: 0, out: 0 }
  for (const one of rows) { const pair = one.taken ?? one.takes; if (pair && there.has(pair)) continue; const cents = centsIn(one, where); if (cents > 0) sums.in += cents; else sums.out -= cents }
  return sums
}
/** What there was on the evening of a day. */
export function leftOn(book: Book, day: string): Left | undefined {
  if (!book.opens || day < book.opens.on) return undefined
  let left: Left = { cash: book.opens.cash, bank: book.opens.bank }
  for (const row of book.rows) { if (row.day > day) break; if (row.left) left = row.left }
  return left
}
