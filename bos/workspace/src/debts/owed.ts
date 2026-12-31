// origin: a partner's rules, checked against their own books to the last coin, taken over and set on the box. Who owes us, how much and how late.
// Nothing is kept beside the papers: each debt is an invoice, a handed-over order, or a counted opening-balance row, less what came in for it. So a
// payment takes off what it pays and nothing else. Opening debt is its own counted row, never a dated invoice. Pure.
import { openPapers, toTheEnd, worked, type Bites } from '../base/bites.ts'
import { rowName } from '../base/links.ts'
import type { Box } from '../base/box.ts'
import type { Bill, Call, Kind, Kinds, Order, Payment, Row } from '../base/model.ts'
import { readableBook } from '../order-rules/book.ts'
import { customerKeyOf, owedInBites, owedOf, tillInBites, standingIn, tillOf, type OwedPiece, type Pot } from '../order-rules/pay.ts'
import type { World } from '../base/line.ts'
import { dayAt, dayKey } from '../fields/values.ts'
import { daysOn } from '../time/hours.ts'
import { mostFor } from '../trade/terms.ts'
import type { OpeningDebt } from './kinds.ts'
import { dayOfPay, daysFrom, keeperOf, onTheWay, openingBalance, standingOpeningPays, type Way } from './way.ts'
import { insteadIn } from '../money/moved.ts'

export { openingBalance, standingOpeningPays }

type Here = Pick<World, 'all' | 'one'>
/** One paper of theirs. `owes` is what is missing, less what is on its way and less what they have too much elsewhere. */
export interface Piece { id: string; of: 'bill' | 'order' | 'opening'; number: string; on: string; /** Absent: no day was agreed. */ due?: string; owes: number; late: number; pot: Pot; /** Paid in parts: which of them this is, from one on. A paper then stands here once for each part that is still to come. */ part?: number }
export interface Word { on: string; cents: number; /** `grace`: the day has gone by, and the money may still be under way. */ is: 'waits' | 'today' | 'grace' | 'missed'; call: Call }
export interface Debtor { /** Their customer key and the currency. */ id: string; to: string; name: string; row?: Row; phone?: string; email?: string; kind?: string; whose?: string; currency: string
  owes: number; /** Of that, past its day. */ over: number; /** Days the oldest is late. */ late: number; limit?: number; pieces: Piece[]; /** On its way already. */ coming: number
  calls: Call[]; last?: Call; word?: Word; /** How each promise came out, by its call. */ kept: Map<string, Word['is'] | 'kept' | 'off'> }

/** The day after which it is late: their own days to pay, counted from when it was handed over. */
export const dueAfter = (on: string, days: number) => dayKey(daysOn(new Date(`${on}T12:00`).getTime(), days))
const handed = (order: Order) => dayKey(order.steps.findLast((one) => one.to === 'over')?.at ?? order.at)

/** Days a payment may take after the day they named: what a bank sends on that day is here a day or two later. */
export const GRACE = 2
/** The day after which a promise that is not kept is broken. */
export const graceEnds = (on: string) => dayKey(daysOn(dayAt(on), GRACE))

/** Synthetic Pot for an opening debt row so callers reading Piece.pot see accurate worth, paid, owes and entries. */
export function openingPot(one: OpeningDebt): Pot {
  const entries: Payment[] = (one.paid ?? []).map((pay) => ({
    id: pay.id, dir: pay.turns ? 'back' : 'in', way: pay.way, for: 'part', amount: pay.amount, currency: one.currency,
    ...(pay.on ? { on: pay.on } : {}), ...(pay.turns ? { turns: pay.turns } : {}), ...(pay.why ? { why: pay.why } : {}), by: pay.by, at: pay.at,
  }))
  const paid = standingOpeningPays(one.paid).reduce((n, pay) => n + pay.amount, 0)
  return { bills: [], currency: one.currency, entries, book: readableBook(entries, one.currency), worth: one.cents, paid, owes: one.off ? 0 : Math.max(0, one.cents - paid), spare: 0, unsaid: 0 }
}

/** What came after a call for papers they had by then: only that keeps what was promised in it. */
function cameSince(call: Call, pots: Pot[], openings: OpeningDebt[] = [], until = Infinity): number {
  const on = dayKey(call.at)
  const old = (pot: Pot) => (pot.bills[0]?.sent ?? (pot.order ? handed(pot.order) : '')) <= on
  const fromPots = pots.filter(old).flatMap((pot) => standingIn(pot.entries)).reduce((n, one) => (one.dir === 'in' && one.at > call.at && one.at < until ? n + one.amount : n), 0)
  const fromOpenings = openings.filter((one) => !one.off && one.on <= on).flatMap((one) => standingOpeningPays(one.paid)).reduce((n, one) => (one.at > call.at && one.at < until ? n + one.amount : n), 0)
  return fromPots + fromOpenings
}
const promises = (calls: Call[]) => calls.filter((one) => one.word && one.again)
/** What they said, as it stands today: read from what came in and never typed. Of two promises the newer one counts; a cancelled one is not active. */
export function wordOf(calls: Call[], pots: Pot[], owes: number, today: string, openings: OpeningDebt[] = []): Word | undefined {
  const call = promises(calls).at(-1); if (!call || call.off) return
  const came = cameSince(call, pots, openings), cents = call.owed?.promised ?? owes + came, on = call.again!
  if (came >= cents) return
  return { on, cents, call, is: on > today ? 'waits' : on === today ? 'today' : today <= graceEnds(on) ? 'grace' : 'missed' }
}
/** How each promise of theirs came out, by the call it was made in. One that was changed before its day was up is neither; a cancelled one is `off`. */
export function wordsKept(calls: Call[], pots: Pot[], owes: number, today: string, openings: OpeningDebt[] = []): Map<string, Word['is'] | 'kept' | 'off'> {
  const all = promises(calls), out = new Map<string, Word['is'] | 'kept' | 'off'>()
  all.forEach((call, n) => {
    if (call.off) { out.set(call.id, 'off'); return }
    const on = call.again!, ends = graceEnds(on), next = all[n + 1], cents = call.owed?.promised ?? owes + cameSince(call, pots, openings)
    if (cameSince(call, pots, openings, dayAt(dayKey(daysOn(dayAt(ends), 1)))) >= cents) out.set(call.id, 'kept')
    else if (!next || dayKey(next.at) > ends) out.set(call.id, on > today ? 'waits' : on === today ? 'today' : today <= ends ? 'grace' : 'missed')
  })
  return out
}
/** The papers of one customer in one money, paid ones too. */
export function potsOf(world: Here, row: string, currency: string, till = tillOf(world)): Pot[] {
  const heap = new Map<string, Pot>(), put = (pot: Pot) => { const id = pot.order?.id ?? pot.bills[0]?.id; if (id && pot.currency === currency) heap.set(id, pot) }
  for (const one of world.all('bill')) if (one.row === row && one.way === 'in' && (one.state === 'sent' || one.state === 'paid')) put(till.bill(one))
  for (const one of world.all('order')) if (one.row === row && (one.state === 'over' || one.state === 'cancelled')) put(till.order(one))
  return [...heap.values()]
}

export const debtors = (world: Here, today = dayKey(Date.now()), ways?: Way[]): Debtor[] => (ways ? toTheEnd(debtorsInBites(world, today, ways)) : worked(world, `debtors ${today}`, () => debtorsInBites(world, today)))
/** Every `yield` is a place where the server lets somebody's save in (`base/bites.ts`). */
function* debtorsInBites(whole: Here, today: string, given?: Way[]): Bites<Debtor[]> {
  const world = openPapers(whole) as Here
  let n = 0
  const till = yield* tillInBites(world)
  yield
  const ways = given ?? onTheWay(world, today, till)
  yield
  const tables = new Map(world.all('table').map((one) => [one.id, one])), calls = new Map<string, Call[]>()
  for (const one of [...world.all('call')].sort((a, z) => a.at - z.at)) calls.set(one.to, [...(calls.get(one.to) ?? []), one])
  const away = awayOf(world, ways)
  const currencies = new Set<string>()
  for (const bill of world.all('bill')) if (bill.way === 'in' && (bill.state === 'sent' || bill.state === 'paid')) currencies.add(bill.currency)
  for (const order of world.all('order')) if (order.state === 'over' || order.state === 'cancelled') currencies.add(order.currency)
  yield
  const openingsBy = new Map<string, { row?: string; who: string; list: OpeningDebt[] }>()
  for (const opening of world.all('openingDebt')) {
    if (opening.off) continue
    currencies.add(opening.currency)
    const { key, row } = customerKeyOf(opening, undefined)
    const bucket = `${key}|${opening.currency}`, had = openingsBy.get(bucket)
    if (had) had.list.push(opening)
    else openingsBy.set(bucket, { ...(row ? { row } : {}), who: opening.who, list: [opening] })
  }

  const out: Debtor[] = []
  for (const currency of currencies) {
    const seen = new Set<string>()
    const build = (key: string, rowId: string | undefined, who: string, pots: Pot[], basePieces: Piece[], openings: OpeningDebt[]) => {
      const row = rowId ? world.one('row', rowId) : undefined, table = row && tables.get(row.table)
      const coming = pots.reduce((n, pot) => n + (away.get(pot.order?.id ?? pot.bills[0]!.id) ?? 0), 0) + openings.reduce((n, one) => n + (away.get(one.id) ?? 0), 0)
      const openingPieces: Piece[] = openings.flatMap((opening): Piece[] => {
        const owes = Math.max(0, openingBalance(opening) - (away.get(opening.id) ?? 0))
        return owes ? [{ id: opening.id, of: 'opening', number: opening.number, on: opening.on, ...(opening.due ? { due: opening.due } : {}), owes, late: opening.due ? Math.max(0, daysFrom(opening.due, today)) : 0, pot: openingPot(opening) }] : []
      })
      const left = [...basePieces, ...openingPieces].sort((a, z) => a.on.localeCompare(z.on) || a.number.localeCompare(z.number) || (a.part ?? 0) - (z.part ?? 0))
      const owes = left.reduce((n, piece) => n + piece.owes, 0)
      if (!owes) return
      const field = (type: string) => { const found = table?.fields.find((each) => each.type === type && row!.values[each.id]); return found ? row!.values[found.id] : undefined }, kinds = table?.fields.find((each) => each.type === 'choice'), limit = mostFor(world, row?.id, currency, today)
      const to = key, id = `${to}|${currency}`, mine = calls.get(to) ?? [], word = wordOf(mine, pots, owes, today, openings)
      out.push({ id, to, name: row ? rowName(world as unknown as Box, row.id) || who : who, ...(row ? { row } : {}), phone: field('phone') as string | undefined, email: field('email') as string | undefined, kind: kinds?.options?.find((each) => each.id === row!.values[kinds.id])?.label,
        whose: keeperOf(world, row?.id, left[0]!.pot.order, left[0]!.pot.bills[0]), currency, owes, over: left.reduce((n, piece) => (piece.late ? n + piece.owes : n), 0), late: Math.max(...left.map((piece) => piece.late)), ...(limit === undefined ? {} : { limit }),
        pieces: left, coming, calls: mine, ...(mine.length ? { last: mine.at(-1) } : {}), ...(word ? { word } : {}), kept: wordsKept(mine, pots, owes, today, openings) })
    }
    for (const one of (yield* owedInBites(world, currency, today, { away, till })).customers) {
      if (++n % 50 === 0) yield
      seen.add(one.key)
      const openings = openingsBy.get(`${one.key}|${currency}`)?.list ?? []
      const basePieces: Piece[] = one.pieces.map((piece) => ({ id: piece.id, of: piece.of, number: piece.number, on: piece.on, due: piece.due, owes: piece.owes, late: Math.max(0, daysFrom(piece.due, today)), pot: piece.pot, ...(piece.part ? { part: piece.part } : {}) }))
      build(one.key, one.row, one.who, one.pots, basePieces, openings)
    }
    for (const [bucket, { row, who, list }] of openingsBy) {
      if (!bucket.endsWith(`|${currency}`)) continue
      const key = bucket.slice(0, -(currency.length + 1))
      if (seen.has(key)) continue
      yield
      build(key, row, who, row ? potsOf(world, row, currency, till) : [], [], list)
    }
  }
  return out.sort((a, z) => Number(trusted(a)) - Number(trusted(z)) || z.over - a.over || z.owes - a.owes || z.late - a.late || a.id.localeCompare(z.id))
}

/** What is on its way already, by the order, the invoice or the old debt it is for: that much is waited for, and not asked for again. */
export function awayOf(world: Pick<World, 'one'>, ways: readonly Way[]): Map<string, number> {
  const away = new Map<string, number>()
  for (const { transit, left } of ways) { const key = transit.order ?? world.one('bill', transit.bill)?.order ?? transit.bill ?? transit.opening!; away.set(key, (away.get(key) ?? 0) + left) }
  return away
}
/** The old debts past their day, less what is on its way. One without a day is owed and never late. */
export const lateOld = (world: Pick<World, 'all'>, currency: string, today: string, away: ReadonlyMap<string, number>): { key: string; who: string; owes: number }[] =>
  world.all('openingDebt').flatMap((one) => { const owes = !one.off && one.currency === currency && one.due && one.due < today ? openingBalance(one) - (away.get(one.id) ?? 0) : 0; return owes > 0 ? [{ key: customerKeyOf(one, undefined).key, who: one.who, owes }] : [] })

/** One paper of what is coming in, and the part of the sum it stands in. `sent`: that much of it is on its way already. */
export interface ComingPiece extends Omit<OwedPiece, 'of' | 'due'> { of: OwedPiece['of'] | 'opening'; due?: string; in: 'late' | 'soon' | 'later' | 'undated' | 'sent' }
/** What all customers owe in one currency, cut by when it is due: `soon` up to and with the day `week`, `undated` where no day was agreed. The parts come to
 *  `total`, and the `pieces` to the parts. What is on its way is `sent`: owed still, and not late. "Who owes" adds up the same papers customer by customer. */
export interface Coming { total: number; late: number; soon: number; later: number; undated: number; sent: number; pieces: ComingPiece[] }
export function comingOf(world: Here, currency: string, today: string, week = today, till = tillOf(world)): Coming {
  const away = awayOf(world, onTheWay(world, today, till)), old = world.all('openingDebt').filter((one) => one.currency === currency && !one.off)
  const papers = (sent?: ReadonlyMap<string, number>): Omit<ComingPiece, 'in'>[] => [
    ...owedOf(world, currency, today, { till, ...(sent ? { away: sent } : {}) }).pieces,
    ...old.flatMap((one) => { const owes = Math.max(0, openingBalance(one) - (sent?.get(one.id) ?? 0)), { key, row } = customerKeyOf(one, undefined)
      return owes ? [{ id: one.id, of: 'opening' as const, number: one.number, who: one.who, ...(row ? { row } : {}), key, on: one.on, ...(one.due ? { due: one.due } : {}), late: !!one.due && one.due < today, owes, pot: openingPot(one) }] : [] }),
  ]
  const named = (one: Omit<ComingPiece, 'in'>) => `${one.of}:${one.id}:${one.part ?? ''}`, still = papers(away), left = new Map(still.map((one) => [named(one), one.owes]))
  const pieces: ComingPiece[] = still.filter((one) => one.owes > 0).map((one) => ({ ...one, in: one.late ? 'late' : !one.due ? 'undated' : one.due <= week ? 'soon' : 'later' }))
  if (away.size) for (const one of papers()) { const sent = one.owes - (left.get(named(one)) ?? 0); if (sent > 0) pieces.push({ ...one, owes: sent, late: false, in: 'sent' }) }
  const out: Coming = { total: 0, late: 0, soon: 0, later: 0, undated: 0, sent: 0, pieces }
  for (const one of pieces) { out[one.in] += one.owes; out.total += one.owes }
  return out
}

// ---- how it stood on an evening that is over

/** The papers about money as they were when that day was over: what was written, paid, given back or sent later is not there yet. */
export function asOf(box: Here, day: string): Here {
  const by = (at: number | undefined) => at !== undefined && dayKey(at) <= day
  const cut: { [K in Kind]?: (one: Kinds[K]) => Kinds[K] | undefined } = {
    bill: (one) => (one.sent > day ? undefined : one.state === 'paid' && one.paid && one.paid > day ? { ...one, state: 'sent', paid: undefined } : one),
    payment: (one) => ((one.on ?? dayKey(one.at)) <= day ? one : undefined),
    order: (one) => {
      if (!by(one.at)) return undefined
      const over = one.state === 'over' ? one.steps.findLast((step) => step.to === 'over')?.at : undefined, back = one.back?.filter((each) => by(each.at))
      return { ...one, ...(over !== undefined && !by(over) ? { state: 'ready' as const } : {}), ...(one.back ? { back } : {}) }
    },
    openingDebt: (one) => (one.on > day ? undefined : { ...one, ...(one.paid ? { paid: one.paid.filter((pay) => (pay.on ?? dayKey(pay.at)) <= day) } : {}) }),
    transit: (one) => (one.on <= day ? one : undefined),
  }
  const lists = new Map<Kind, unknown[]>(), names = new Map<Kind, Map<string, unknown>>()
  const all = <K extends Kind>(of: K): Kinds[K][] => {
    const way = cut[of] as ((one: Kinds[K]) => Kinds[K] | undefined) | undefined; if (!way) return box.all(of)
    let had = lists.get(of) as Kinds[K][] | undefined; if (!had) lists.set(of, had = box.all(of).flatMap((one) => way(one) ?? []))
    return had
  }
  const one = <K extends Kind>(of: K, id: string | null | undefined): Kinds[K] | undefined => {
    if (!id || !cut[of]) return box.one(of, id)
    let had = names.get(of); if (!had) names.set(of, had = new Map(all(of).map((each) => [(each as { id: string }).id, each])))
    return had.get(id) as Kinds[K] | undefined
  }
  return { all, one }
}
/** The same papers without those that were square on every evening from `first` on: paid the day they were made, as at a till, or all settled by then. A shop has
 *  thousands of them for each one that is open, and on none of those evenings do they change what is owed. */
function stirring(box: Here, first: string): Here {
  const till = tillOf(box), quiet = new Set<string>(), seen = new Set<string>()
  const look = (pot: Pot) => {
    const { order, bills } = pot, id = order?.id ?? bills[0]?.id; if (!id || seen.has(id)) return
    seen.add(id); if (pot.owes || pot.spare) return
    const days = [...(order ? [order.at, ...order.steps.map((one) => one.at), ...(order.back ?? []).map((one) => one.at)].map((at) => dayKey(at)) : []), ...bills.flatMap((one) => [one.sent, ...(one.paid ? [one.paid] : [])]), ...pot.entries.map((one) => one.on ?? dayKey(one.at))].sort()
    if (days[0] === days.at(-1) || days.at(-1)! <= first) for (const one of [...(order ? [order] : []), ...bills, ...pot.entries]) quiet.add(one.id)
  }
  for (const one of box.all('order')) look(till.order(one))
  for (const one of box.all('bill')) if (one.way === 'in' && (one.state === 'sent' || one.state === 'paid')) look(till.bill(one))
  const lists = new Map<Kind, unknown[]>()
  return { one: box.one.bind(box), all: (of) => {
    if (of !== 'order' && of !== 'bill' && of !== 'payment') return box.all(of)
    let had = lists.get(of); if (!had) lists.set(of, had = (box.all(of) as { id: string }[]).filter((one) => !quiet.has(one.id)))
    return had as never
  } }
}
/** What customers owed in one currency when a day was over, paper by paper, for any day from `first` on. */
export function owedSince(box: Here, currency: string, first: string, today: string): (day: string) => ComingPiece[] {
  let left: Here | undefined
  return (day) => comingOf(day < today ? asOf(left ??= stirring(box, first), day) : box, currency, day).pieces
}

const trusted = ({ word }: Pick<Debtor, 'word'>) => !!word && ['waits', 'grace'].includes(word.is)
/** Eligibility is computed for the house's calendar day, independent of the time of the call. */
export function toCall(one: Debtor, today: string, policy?: { restDays?: number; deferPromises?: boolean }) {
  if (!(one.over > 0 || one.word)) return false
  if (one.last) {
    const last = dayKey(one.last.at)
    const days = policy?.restDays ?? 1
    if (days > 0 && last <= today && today < dueAfter(last, days)) return false
  }
  return policy?.deferPromises === false || !trusted(one)
}
export const isOver = (one: Debtor) => one.limit !== undefined && one.owes > one.limit

/** Not due yet, up to a month, two, three, and longer. */
export const AGES = ['soon', 'd30', 'd60', 'd90', 'older'] as const
export type Age = (typeof AGES)[number]
export const ageOf = (days: number): Age => (days <= 0 ? 'soon' : days <= 30 ? 'd30' : days <= 60 ? 'd60' : days <= 90 ? 'd90' : 'older')
export const byAge = (pieces: readonly { late: number; owes: number }[]): Record<Age, number> => { const out: Record<Age, number> = { soon: 0, d30: 0, d60: 0, d90: 0, older: 0 }; for (const one of pieces) out[ageOf(one.late)] += one.owes; return out }

/** The Sunday "this week" ends on, the same on every page that says so. */
export const weekEnds = (today: string): string => { const at = new Date(`${today}T12:00`); return dayKey(daysOn(at.getTime(), (7 - at.getDay()) % 7)) }
/** What is owed by when it is due: past its day, by Sunday, after that, and what nobody ever agreed a day for. */
export function dueWhen(all: readonly Debtor[], currency: string, today: string): { late: number; week: number; later: number; undated: number } {
  const sunday = weekEnds(today), out = { late: 0, week: 0, later: 0, undated: 0 }
  for (const one of all) if (one.currency === currency) for (const piece of one.pieces) out[!piece.due ? 'undated' : piece.late ? 'late' : piece.due <= sunday ? 'week' : 'later'] += piece.owes
  return out
}
/** What came in for invoices and opening balances since Monday, less what was given back. */
export function cameThisWeek(world: Here, currency: string, today: string): number {
  const at = new Date(`${today}T12:00`), monday = dayKey(daysOn(at.getTime(), -((at.getDay() + 6) % 7))), billed = new Set(world.all('bill').flatMap((one) => (one.way === 'in' && one.state !== 'draft' ? [one.id, ...(one.order ? [one.order] : [])] : [])))
  const instead = insteadIn(world), fromBills = world.all('payment').reduce((n, one) => (one.currency === currency && dayOfPay(one) >= monday && !instead(one) && ((one.bill && billed.has(one.bill)) || (one.order && billed.has(one.order))) ? n + (one.dir === 'in' ? one.amount : -one.amount) : n), 0)
  const fromOpenings = world.all('openingDebt').filter((one) => !one.off && one.currency === currency).flatMap((one) => standingOpeningPays(one.paid)).reduce((n, pay) => ((pay.on ?? dayKey(pay.at)) >= monday ? n + pay.amount : n), 0)
  return fromBills + fromOpenings
}

/** What one amount settles, the oldest paper first. More than is owed goes nowhere: `over` says how much. */
export function spread(pieces: readonly Piece[], cents: number): { on: Piece; amount: number }[] {
  let left = cents
  return pieces.flatMap((on) => { const amount = Math.min(left, on.owes); left -= amount; return amount > 0 ? [{ on, amount }] : [] })
}
/** Reference helper kept for compatibility; new opening debts are written as counted `opening` rows (`acts.ts` `writeOld`), never dated invoices. */
export const oldDebt = (said: { who: string; row?: string; cents: number; on: string; due: string; words: string }): Partial<Bill> => ({ who: said.who, ...(said.row ? { row: said.row } : {}), lines: [{ id: 'l1', words: said.words, count: 1, price: said.cents }], tax: '0', sent: said.on, due: said.due, state: 'sent' })
