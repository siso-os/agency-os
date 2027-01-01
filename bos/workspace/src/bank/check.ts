// origin: a partner's rules, taken over and set on the box. Has the money of each paper really arrived? Every invoice, and every order without one, with
// what was paid for it and what shows that: a line of the bank, a drawer that was counted, or somebody who let it through with a reason. Pure.
import type { Bill, Entry, Odd, Order, Payment, PayWay } from '../base/model.ts'
import { onTheWay } from '../debts/way.ts'
import { insteadIn, type Instead } from '../money/moved.ts'
import { billSum } from '../money/sums.ts'
import { standingIn, tillOf, type Pot } from '../order-rules/pay.ts'
import type { World } from '../base/line.ts'
import { dayKey } from '../fields/values.ts'
import { isDone, linesOf, type Asked } from './books.ts'
import { daysBetween } from './figures.ts'
import type { Guess } from './match.ts'

/** What shows that it came: the day, and where. */
export type Shown = { by: 'carrier'; day: string; holder: string } | { by: 'bank'; day: string; account: string; line: string } | { by: 'till'; day: string; till: string; drawer: string } | { by: 'odd'; day: string; odd: Odd }
export interface Piece { of: 'payment' | 'bill'; id: string; cents: number; day: string; way?: PayWay; shown?: Shown; /** It lies in a drawer nobody has counted yet. */ counts?: true; /** No money moved for it: it is off the debt, and the bank has nothing to say of it. */ none?: Instead }
/** `open`: something is not there yet. `guess`: a line of the bank looks like it. `odd`: let through without a paper. `done`: all of it is there. */
export type State = 'open' | 'guess' | 'odd' | 'done'
/** Why it is open: nobody paid, a part is missing, it is on its way, it lies in a drawer that is open, the bank will have it any day, or no line of the bank says so. */
export type Because = 'unpaid' | 'part' | 'way' | 'till' | 'soon' | 'bank'
/** How many days the bank may take before anybody asks: cards and a marketplace are paid out once a week. */
export const TAKES = { cash: 0, transfer: 1, card: 8, other: 9 } as const
export interface Paper { key: string; of: 'bill' | 'order'; id: string; number: string; who: string; day: string; sold: 'till' | 'order' | 'bill'; currency: string; worth: number; owes: number; pieces: Piece[]; ways: PayWay[]
  /** Cash a carrier took and still holds, or a transfer they say they sent. */ away?: { cents: number; holder?: string; carrier?: boolean }; state: State; because?: Because
  /** The line that looks like it, and what one yes would write. */ guess?: { entry: Entry; guess: Guess }; /** What was shown to be there, and when the last of it came. */ here?: number; came?: string; place?: Shown; /** Less than nothing: so much is missing. */ diff?: number }
type Reads = Pick<World, 'all' | 'one'>

/** What a waiting line is thought to be, by the paper or the payment it would be. */
function likely(waits: readonly Asked[]): Map<string, { entry: Entry; guess: Guess }> {
  const out = new Map<string, { entry: Entry; guess: Guess }>()
  for (const { entry, guesses: [guess] } of waits) if (guess) for (const act of guess.acts) if (act.do === 'tie' || act.do === 'pay') { const key = `${act.of}/${act.id}`; if (!out.has(key)) out.set(key, { entry, guess }) }
  return out
}
export function papers(world: Reads, waits: readonly Asked[], today: string): Paper[] {
  const till = tillOf(world), instead = insteadIn(world), beside = new Map<string, Entry>(), odds = new Map<string, Odd>(), guessed = likely(waits), away = new Map<string, { cents: number; holder?: string; carrier?: boolean }>(), seen = new Set<string>(), out: Paper[] = []
  for (const line of linesOf(world as never)) if (line.did && isDone(world as never, line)) for (const act of line.did.acts) if (act.do === 'payment' || act.do === 'bill') beside.set(`${act.do}/${act.id}`, line)
  for (const one of world.all('odd')) if (!one.off && !one.alone) odds.set(`${one.on.of}/${one.on.id}`, one)
  for (const { transit, left } of onTheWay(world as never, today)) { const key = transit.order ?? transit.bill ?? '', had = away.get(key); away.set(key, { carrier: transit.how === 'carrier' && transit.collector !== 'supplier' && had?.carrier !== false, cents: (had?.cents ?? 0) + left, ...(transit.holder ?? had?.holder ? { holder: transit.holder ?? had?.holder } : {}) }) }
  const receipts = new Map<string, Shown>()
  for (const report of world.all('report')) if (report.of === 'carrier' && report.mark === 'received/' + report.id) {
    for (const line of report.lines) receipts.set(report.mark + '/' + line.row, { by: 'carrier', holder: report.from, day: report.on })
  }
  const shownFor = (of: Piece['of'], id: string, paid?: Payment): Pick<Piece, 'shown' | 'counts'> => {
    const line = beside.get(`${of}/${id}`); if (line) return { shown: { by: 'bank', day: line.on, account: line.account, line: line.id } }
    const receipt = paid?.key && receipts.get(paid.key)
    if (receipt) return { shown: receipt }
    const drawer = paid?.way === 'cash' ? world.one('drawer', paid.drawer) : undefined
    if (drawer?.closed) return { shown: { by: 'till', day: dayKey(drawer.closed.at), till: drawer.till, drawer: drawer.id } }
    const odd = odds.get(`${of}/${id}`); if (odd) return { shown: { by: 'odd', day: odd.day, odd } }
    return drawer ? { counts: true } : {}
  }
  const paper = (pot: Pot, first: Bill | Order) => {
    const key = pot.order?.id ?? first.id; if (seen.has(key)) return
    seen.add(key)
    const bill = pot.bills.find((one) => one.state === 'sent') ?? pot.bills.at(-1), at = bill ?? pot.order!, standing = standingIn(pot.entries), spread = pot.bills.filter((one) => one.state === 'paid')
    let rest = pot.unsaid
    const marked = spread.map((one) => { const cents = Math.min(rest, billSum(one).all); rest -= cents; return { one, cents } }).filter((one) => one.cents > 0)
    const pieces: Piece[] = [...standing.map((one): Piece => ({ of: 'payment', id: one.id, cents: one.dir === 'in' ? one.amount : -one.amount, day: one.on ?? dayKey(one.at), way: one.way, ...(instead(one) ? { none: instead(one) } : shownFor('payment', one.id, one)) })), ...marked.map(({ one, cents }): Piece => ({ of: 'bill', id: one.id, cents, day: one.paid ?? one.sent, ...(one.cash ? { way: 'cash' as const } : {}), ...shownFor('bill', one.id) }))]
    if (!pot.worth && !pieces.length) return
    const loose = pieces.filter((one) => !one.shown && !one.none), none = pieces.reduce((n, one) => n + (one.none ? one.cents : 0), 0), there = pieces.filter((one) => one.shown), last = there.map((one) => one.shown!).sort((a, z) => (a.day < z.day ? -1 : a.day > z.day ? 1 : 0)).at(-1), waits_ = away.get(key) ?? (bill && away.get(bill.id)) ?? (pot.order && away.get(pot.order.id))
    const guess = loose.map((one) => guessed.get(`${one.of}/${one.id}`)).find(Boolean) ?? (pot.owes ? pot.bills.map((one) => guessed.get(`bill/${one.id}`)).find(Boolean) ?? (pot.order && guessed.get(`order/${pot.order.id}`)) : undefined)
    const because: Because | undefined = loose.length ? (loose.every((one) => one.counts) ? 'till' : loose.every((one) => one.counts || (one.way && daysBetween(one.day, today) <= TAKES[one.way])) ? 'soon' : 'bank') : pot.owes ? (waits_ ? 'way' : pieces.length ? 'part' : 'unpaid') : undefined
    const state: State = guess ? 'guess' : because ? 'open' : there.some((one) => one.shown!.by === 'odd') ? 'odd' : 'done', here = there.reduce((n, one) => n + one.cents, 0)
    out.push({ key, of: bill ? 'bill' : 'order', id: at.id, number: at.number, who: at.who || pot.order?.who || '', day: 'way' in at ? at.sent : dayKey(at.at), sold: pot.order ? (pot.order.drawer ? 'till' : 'order') : 'bill', currency: pot.currency, worth: pot.worth, owes: pot.owes, pieces, ways: [...new Set(pieces.flatMap((one) => (one.none ? [] : one.way ?? [])))], ...(waits_ ? { away: waits_ } : {}), state, ...(because ? { because } : {}), ...(guess ? { guess } : {}), ...(there.length ? { here, diff: here + none - pot.worth } : {}), ...(last ? { came: last.day, place: last } : {}) })
  }
  for (const one of world.all('bill')) if (one.way === 'in' && one.state !== 'draft' && one.state !== 'void' && !one.heap) paper(till.bill(one), one)
  for (const one of world.all('order')) if (one.state !== 'draft' && one.state !== 'cancelled') paper(till.order(one), one)
  return out.sort((a, z) => (a.day > z.day ? -1 : a.day < z.day ? 1 : z.number.localeCompare(a.number, 'en', { numeric: true })))
}
/** What may be let through without a paper: money somebody wrote down that nothing shows. What nobody paid is a debt, and not an exception. */
export const looseOf = (one: Paper): Piece[] => (one.state === 'open' && one.because === 'bank' ? one.pieces.filter((each) => !each.shown && !each.counts && !each.none) : [])

/** What the bank says since about something that was let through: nothing yet, the same, or another day. */
export function since(world: Reads, odd: Odd): { says: 'nothing' | 'same' | 'day'; line?: Entry } {
  const line = odd.on.of === 'entry' ? undefined : linesOf(world as never).find((one) => one.did?.acts.some((act) => act.do === odd.on.of && act.id === odd.on.id) && isDone(world as never, one))
  return line ? { says: line.on === odd.day ? 'same' : 'day', line } : { says: 'nothing' }
}
/** The exceptions of a month, by the day the money came. The month is not done while one of them was not looked at. */
export const oddsOf = (all: readonly Odd[], month: string): Odd[] => all.filter((one) => !one.off && one.day.startsWith(month)).sort((a, z) => (a.day > z.day ? -1 : a.day < z.day ? 1 : z.at - a.at))
/** What came in, in one money: matched; and what is not: a line looks like it, it is on its way or in a till, or nothing shows it. */
export function yetToMatch(all: readonly Paper[], currency: string): { done: number; guess: number; wait: number; lost: number } {
  const out = { done: 0, guess: 0, wait: 0, lost: 0 }
  for (const one of all) if (one.currency === currency) {
    const loose = one.pieces.reduce((n, each) => n + (each.shown || each.none ? 0 : each.cents), 0)
    out.done += one.here ?? 0
    if (one.state === 'guess') out.guess += loose || one.owes
    else if (one.because === 'way') out.wait += one.away?.cents ?? 0
    else out[one.because === 'bank' ? 'lost' : 'wait'] += loose
  }
  return out
}
