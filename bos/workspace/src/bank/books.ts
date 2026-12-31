// origin: siso build. Between the bank and what the business writes down already: what waits for money, what one yes writes, and how it is
// taken back. Nothing here is a second book: a payment goes through `orders/acts.ts`, a bill stays a bill of `money/`.
import { worked, type Bites } from '../base/bites.ts'
import { FEES, HEAPS } from './heaps.ts'
import type { Box } from '../base/box.ts'
import { newId, type Account, type Bill, type Booked, type BookedAs, type Entry, type Habit, type Payment, type Statement } from '../base/model.ts'
import { billSum } from '../money/sums.ts'
import { mayPay, mayTurn, pay, turnBack } from '../order-rules/acts.ts'
import type { Stop } from '../order-rules/api.ts'
import { onBill, tillInBites } from '../order-rules/pay.ts'
import { dayKey } from '../fields/values.ts'
import { toBank } from '../till/drawer.ts'
import type { Columns } from './csv.ts'
import { indexed, namedTransfer } from './named.ts'
import { freshOf } from './fresh.ts'
import { guessAll, sum, type Act, type Before, type Due, type Guess, type Noted, type Settled, type World } from './match.ts'
import { signOf, words } from './names.ts'
import { undoneOf } from '../money/undo.ts'
import { bookedUntil, prove, type InBooks, type Proof } from './prove.ts'
import { nextDay, type Line, type Sheet, type Stand } from './sheet.ts'
import { BOOKS, seesOf } from '../roles/sees.ts'
import { insteadIn } from '../money/moved.ts'

type Reads = Pick<Box, 'all' | 'one'>
/** Payments that were turned back, of a list that is read again and again. */
const turnedOf = new WeakMap<Payment[], Set<string>>()
function turnedIn(box: Reads) { const all = box.all('payment'); let had = turnedOf.get(all); if (!had) turnedOf.set(all, had = new Set(all.flatMap((one) => one.turns ?? []))); return had }
const worth = (one: Bill) => billSum(one).all * (one.way === 'in' ? 1 : -1)
const signed = (one: Payment) => (one.dir === 'in' ? one.amount : -one.amount)
const dayOf = (one: Payment) => one.on ?? dayKey(one.at)

/** A payment or a bill that is not here was taken away, or it is kept from whoever looks: then the line was matched, and they are not told with what. */
const isKept = (box: Reads): boolean => {
  const { me } = box as Partial<Box>, who = me ? box.one('person', me) : undefined; if (!who) return !!me
  const people = box.all('person'), roles = box.all('role'), had = KEPT.get(who); if (had?.people === people && had.roles === roles) return had.is
  const is = seesOf(box as Box, who, BOOKS) !== 'all'; KEPT.set(who, { people, roles, is }); return is
}
/** Asked for every line of the bank, and the same for all of them until the people or the roles change. */
const KEPT = new WeakMap<object, { people: unknown; roles: unknown; is: boolean }>()
/** Something is written down for it, and all of that still stands: a payment turned back on another page makes the line wait again. */
export function isDone(box: Reads, entry: Entry): boolean {
  return !!entry.did?.acts.every((act) => (act.do === 'payment' ? (box.one('payment', act.id) ? !turnedIn(box).has(act.id) : isKept(box)) : act.do === 'bill' ? (box.one('bill', act.id) ? box.one('bill', act.id)!.state === 'paid' : isKept(box)) : act.do === 'drawer' ? toBank(box).some((one) => one.move.id === act.id) : !!box.one('entry', act.id)?.did?.acts.some((one) => one.do === 'move' && one.id === entry.id)))
}
/** In the order the bank has them. */
export const linesOf = (box: Reads, account?: string) => box.all('entry').filter((one) => !account || one.account === account).sort((a, z) => (a.on < z.on ? -1 : a.on > z.on ? 1 : a.n - z.n))
/** What a line of the bank already stands beside. */
function tied(box: Reads) { const out = new Map<string, Entry>(); for (const one of box.all('entry')) if (one.did && isDone(box, one)) for (const act of one.did.acts) out.set(`${act.do}/${act.id}`, one); return out }

/** What was said of the lines before: for whom, or for what. */
function pastOf(box: Reads): Before[] {
  return box.all('entry').filter((one) => !!one.did && isDone(box, one)).sort((a, z) => a.did!.at - z.did!.at).map((one) => {
    let heap: string | undefined, whose: string | undefined
    for (const { do: how, id, how: came } of one.did!.acts) {
      if (how === 'bill') { const bill = box.one('bill', id); if (!bill) continue; if (came === 'made' && one.did!.acts.length === 1) heap = bill.heap; else if (came !== 'made') whose = bill.who }
      if (how === 'payment') { const paid = box.one('payment', id); if (paid) whose = (box.one('order', paid.order) ?? box.one('bill', paid.bill))?.who }
    }
    return { words: one.words, cents: one.cents, ...(one.who ? { who: one.who } : {}), ...(one.iban ? { iban: one.iban } : {}), ...(heap ? { heap } : {}), ...(whose ? { for: whose } : {}) }
  })
}
/** Everything a line can be: what waits for money, and what is written down without a line of the bank beside it. */
export const worldOf = (box: Reads): World => worked(box, 'bank world', () => worldInBites(box))
/** Every `yield` is a place where the server lets somebody's save in (`base/bites.ts`). */
function* worldInBites(box: Reads): Bites<World> {
  let n = 0
  const till = yield* tillInBites(box)
  yield
  const beside = tied(box), dues: Due[] = [], spent: Settled[] = [], spares: Settled[] = [], noted: Noted[] = [], pots = new Set<string>()
  const collected = new Set(box.all('transit').flatMap(one => !one.off && one.collector === 'supplier' ? [one.order ?? one.bill] : []))
  const bills = box.all('bill'), base = box.one('house', 'house')?.currency
  for (const one of [...box.all('order').filter((each) => each.state !== 'draft' && each.state !== 'cancelled'), ...bills.filter((each) => each.way === 'in' && each.state !== 'draft' && each.state !== 'void')]) {
    if (++n % 500 === 0) yield
    const pot = 'way' in one ? till.bill(one) : till.order(one), key = pot.order?.id ?? one.id
    if (pots.has(key)) continue
    pots.add(key)
    // Each invoice waits for its own. One that asks for all the order owes stands for the order as well, and an order whose invoices are all paid waits itself.
    const asked = pot.order && pot.owes > 0 ? pot.bills.filter((each) => each.state === 'sent').map((each) => ({ each, left: onBill({ bill: () => pot }, each).left })) : [], open = asked.filter(({ left }) => left > 0), alone = open.length === 1 && open[0]!.left === pot.owes
    const paper = alone ? open[0]!.each : asked.length && !open.length ? undefined : pot.bills.find((each) => each.state === 'sent') ?? pot.bills.at(-1)
    const named = (at: Bill | undefined) => { const first = at ?? pot.order!; return { of: at ? 'bill' as const : 'order' as const, id: first.id, number: first.number, who: first.who || pot.order?.who || '', currency: pot.currency } }
    const waits = (at: Bill | undefined, cents: number, whole: number, more: Pick<Due, 'also' | 'within'>) => {
      const row = at?.row ?? pot.order?.row, code = box.one('buyer', row)?.code, from = at?.sent ?? dayKey(pot.order!.at)
      dues.push({ ...named(at), ...(row ? { customer: row } : {}), ...(collected.has(key) || collected.has(at?.id) ? { supplierCollected: true } : {}), ...(code ? { code } : {}), way: 'in', cents, whole, from, due: at?.due ?? pot.order?.day ?? from, ...more })
    }
    const same = named(paper)
    if (open.length && !alone) { const more = pot.owes - open.reduce((n, { left }) => n + left, 0); for (const { each, left } of open) waits(each, left, Math.max(left, billSum(each).all), { within: { id: pot.order!.id, number: pot.order!.number, more } }) }
    else if (pot.owes > 0) waits(paper, pot.owes, pot.worth, paper && pot.order?.number ? { also: pot.order.number } : {})
    else if (pot.paid > 0 && !paper?.heap) spent.push({ ...same, cents: pot.worth })
    for (const { each, left } of asked) if (!left) spent.push({ ...named(each), cents: billSum(each).all })
    if (pot.spare > 0) spares.push({ ...same, cents: pot.spare })
    // Marked as paid by hand, and nobody said how.
    if (pot.unsaid > 0) for (const each of pot.bills) if (each.state === 'paid' && !each.heap && !each.cash && !beside.has(`bill/${each.id}`) && billSum(each).all === pot.unsaid) noted.push({ of: 'bill', id: each.id, cents: pot.unsaid, on: each.paid ?? each.sent, who: each.who, number: each.number, currency: each.currency })
  }
  const instead = insteadIn(box)
  // Written by hand and taken back by hand: the two are nothing together, and the bank never knew of them.
  const undone = new Set(bills.flatMap((one) => (one.turns && one.state === 'paid' ? [one.turns, one.id] : [])))
  for (const one of bills) if (one.way === 'out') {
    if (++n % 500 === 0) yield
    const cents = billSum(one).all
    if (one.state === 'sent') dues.push({ of: 'bill', id: one.id, way: 'out', number: one.number, who: one.who, cents, whole: cents, from: one.sent, due: one.due, currency: one.currency })
    else if (one.state === 'paid' && !instead(one) && !one.cash && !undone.has(one.id) && !beside.has(`bill/${one.id}`)) noted.push({ of: 'bill', id: one.id, cents: -cents, on: one.paid ?? one.sent, who: one.who, number: one.number, currency: one.currency })
  }
  for (const one of standing(box)) if (one.way !== 'cash' && !instead(one) && !beside.has(`payment/${one.id}`)) { const of = box.one('bill', one.bill) ?? box.one('order', one.order); noted.push({ of: 'payment', id: one.id, cents: signed(one), on: dayOf(one), who: of?.who ?? '', number: of?.number ?? '', currency: one.currency, way: one.way }) }
  for (const { move, drawer } of toBank(box)) if (!beside.has(`drawer/${move.id}`)) noted.push({ of: 'drawer', id: move.id, cents: move.amount, on: dayKey(move.at), who: drawer.till, number: '', currency: drawer.currency })
  const accounts = box.all('account'), money = new Map(accounts.map((one) => [one.id, one.currency]))
  return indexed({ currency: base ?? '', dues, noted, spent, spares, accounts, habits: box.all('habit'), past: pastOf(box), heaps: { in: heapsOf(box, 'in'), out: heapsOf(box, 'out') }, others: box.all('entry').filter((one) => !isDone(box, one)).map((one) => ({ ...one, currency: money.get(one.account) })) })
}
const standing = (box: Reads) => { const turned = turnedIn(box); return box.all('payment').filter((one) => !one.turns && !turned.has(one.id)) }

export function withReferences(entry: Entry, world: World, currency?: string): Entry {
  const result = namedTransfer({ ...entry, currency }, world)
  if (!result) return entry
  const { guess, ...references } = result
  return { ...entry, ...references, refIssue: result.refIssue, difference: result.difference }
}
export interface Asked { entry: Entry; guesses: Guess[] }
/** Money that moved stands on two lines, and one yes is said for both: the second is left out. */
export const eachOnce = (some: Asked[]) => { const said = new Set<string>(); return some.filter(({ entry, guesses: [top] }) => { if (said.has(entry.id)) return false; for (const act of top?.acts ?? []) if (act.do === 'move') said.add(act.id); return true }) }
/** The lines nobody has said yes to, each with its best guesses. All accounts are guessed together, so no invoice is sure in two of them. */
export function waiting(box: Reads, account?: string): Asked[] {
  const world = worldOf(box), said = guessAll(world.others, world), open = new Set(world.others.map((one) => one.id))
  return linesOf(box, account).filter((one) => open.has(one.id)).map((entry) => ({ entry: withReferences(entry, world, box.one('account', entry.account)?.currency), guesses: said.get(entry.id) ?? [] }))
}

/** A line of the bank is there once, however often its file comes: so is what is written down for it. */
const keyOf = (entry: Entry) => `bank/${entry.id}`
/** `done`: somebody booked the line already. `sum`: it does not come to what the bank says. `taken`: it stands beside another line. */
export type Cannot = Stop | 'done' | 'sum' | 'taken' | 'kept'
const paidWith = (act: Extract<Act, { do: 'pay' | 'back' }>, entry: Entry) => ({ key: keyOf(entry), [act.of]: act.id, way: 'transfer' as const, amount: Math.abs(act.cents), on: entry.on, ...(act.do === 'back' ? { back: true } : {}) })
/** Why this may not be written down for the line; nothing when it may. All of it is asked before any of it is written. */
export function cannot(box: Box, entry: Entry, acts: Act[]): Cannot | undefined {
  const now = box.one('entry', entry.id), money = box.one('account', entry.account)?.currency, pots = new Set<string>(), both = new Map<string, number>(), beside = tied(box)
  if (!now) return 'gone'
  if (isDone(box, now)) return 'done'
  if (!acts.length || acts.some((one) => !Number.isSafeInteger(one.cents) || !one.cents) || sum({ acts }) !== now.cents) return 'sum'
  for (const act of acts) {
    if (act.do === 'heap') { if (!act.heap.trim()) return 'gone'; continue }
    if (act.do === 'fee') continue
    // Two invoices of one order are two things to pay. The order beside one of them is the same thing twice, and so is money back for both.
    const order = 'of' in act && act.of === 'bill' && act.do !== 'tie' ? box.one('bill', act.id)?.order : undefined, one = act.do === 'pay' && !!order
    const key = act.do === 'move' ? `entry/${act.id}` : act.do === 'settle' ? `bill/${act.id}` : act.do === 'tie' ? `${act.of}/${act.id}` : one ? act.id : order ?? act.id
    if (pots.has(key) || (one ? pots.has(order) : pots.has(`in/${key}`))) return 'twice'
    pots.add(key); if (one) pots.add(`in/${order}`)
    // Together they may not be more than what may be paid on it.
    const upTo = one ? (both.get(order!) ?? 0) + act.cents : 0; if (one) both.set(order!, upTo)
    if (act.do === 'pay' || act.do === 'back') {
      if ((act.do === 'pay') !== act.cents > 0) return 'sum'
      if (box.one(act.of, act.id)?.currency !== money) return 'money'
      const stop = mayPay(box, paidWith(one ? { ...act, cents: upTo } : act, now)); if (stop) return stop
    } else if (act.do === 'settle') {
      const bill = box.one('bill', act.id)
      if (!bill || bill.way !== 'out') return 'gone'
      if (bill.state !== 'sent') return bill.state === 'paid' ? 'twice' : 'closed'
      if (bill.currency !== money) return 'money'
      if (worth(bill) !== act.cents) return 'sum'
    } else if (act.do === 'tie') {
      if (beside.has(`${act.of}/${act.id}`)) return 'taken'
      if (act.of === 'payment') { const one = standing(box).find((each) => each.id === act.id); if (!one) return 'gone'; if (one.currency !== money) return 'money'; if (signed(one) !== act.cents) return 'sum' }
      else if (act.of === 'drawer') { const one = toBank(box).find((each) => each.move.id === act.id); if (!one) return 'gone'; if (one.drawer.currency !== money) return 'money'; if (one.move.amount !== act.cents) return 'sum' }
      else { const one = box.one('bill', act.id); if (one?.state !== 'paid') return 'gone'; if (one.currency !== money) return 'money'; if (worth(one) !== act.cents) return 'sum' }
    } else {
      const other = box.one('entry', act.id)
      if (!other || other.account === now.account) return 'gone'
      if (isDone(box, other)) return 'done'
      if (box.one('account', other.account)?.currency !== money) return 'money'
      if (other.cents !== -act.cents || acts.length > 1) return 'sum'
    }
  }
  return undefined
}
export const feesOf = (box: Reads) => FEES[box.one('house', 'house')?.lang ?? 'en']
/** What stood on the line, and how it came off it again. */
const past = (one: Entry, by: string, why?: string): Entry['was'] => (one.did ? [...(one.was ?? []), { ...one.did, back: { by, at: Date.now(), ...(why?.trim() ? { why: why.trim() } : {}) } }] : one.was)
/** One yes: everything the guess says, as one step. Gives why not. */
export function book(box: Box, entry: Entry, acts: Act[], more: Pick<Booked, 'habit' | 'alone'> & { by?: 'system:bank_feed' } = {}): Cannot | undefined {
  const stop = cannot(box, entry, acts)
  if (stop) return stop
  box.quietly(() => {
    const now = box.one('entry', entry.id)!, at = Date.now(), did: BookedAs[] = [], money = box.one('account', now.account)!.currency
    const paper = (heap: string, cents: number) => { const id = newId(); box.put('bill', { id, way: cents > 0 ? 'in' : 'out', number: '', who: (now.who || now.words || heap).slice(0, 80), heap, lines: [{ id: newId(), words: now.words || heap, count: 1, price: Math.abs(cents) }], tax: '0', currency: money, sent: now.on, due: now.on, state: 'paid', paid: now.on, key: keyOf(now), by: box.me, at }); did.push({ do: 'bill', id, how: 'made' }) }
    // Another line said the same of it once, and it was undone on its own page: that yes is over.
    const mine = new Set(acts.flatMap((act) => (act.do === 'settle' ? [`bill/${act.id}`] : act.do === 'tie' ? [`${act.of}/${act.id}`] : [])))
    for (const one of box.all('entry')) if (one.id !== now.id && one.did?.acts.some((act) => mine.has(`${act.do}/${act.id}`))) box.patch('entry', one.id, { did: undefined, was: past(one, box.me) })
    for (const act of acts) {
      if (act.do === 'pay' || act.do === 'back') { const one = pay(box, paidWith(act, now)); if (typeof one !== 'string') did.push({ do: 'payment', id: one.id, how: 'made' }) }
      if (act.do === 'settle') { box.patch('bill', act.id, { state: 'paid', paid: now.on }); did.push({ do: 'bill', id: act.id, how: 'paid' }) }
      if (act.do === 'tie') did.push({ do: act.of, id: act.id })
      if (act.do === 'heap') paper(act.heap.trim(), act.cents)
      if (act.do === 'fee') paper(feesOf(box), act.cents)
      if (act.do === 'move') { const other = box.one('entry', act.id)!; did.push({ do: 'move', id: act.id }); box.patch('entry', act.id, { did: { by: box.me, at, acts: [{ do: 'move', id: now.id }] }, ...(other.did ? { was: past(other, box.me) } : {}) }) }
    }
    box.patch('entry', now.id, { did: { by: more.by ?? box.me, at, acts: did, ...(more.habit ? { habit: more.habit } : {}), ...(more.alone ? { alone: true } : {}) }, ...(now.did ? { was: past(now, box.me) } : {}) })
  })
  return undefined
}
/** A yes that was wrong: what it wrote is turned back, and both sides are as they were. What was there before stays there. */
export function takeBack(box: Box, id: string, why: string): Cannot | undefined {
  const entry = box.one('entry', id), did = entry?.did
  if (!did) return 'gone'
  // Half of it would be turned back and the other half would stay.
  if (isKept(box) && did.acts.some((act) => (act.do === 'payment' || act.do === 'bill') && !box.one(act.do, act.id))) return 'kept'
  const stands = (act: BookedAs) => !!box.one('payment', act.id) && !turnedIn(box).has(act.id)
  for (const act of did.acts) if (act.do === 'payment' && act.how === 'made' && stands(act)) { const stop = mayTurn(box, act.id, why); if (stop) return stop }
  box.quietly(() => {
    for (const act of [...did.acts].reverse()) {
      if (act.do === 'payment' && act.how === 'made' && stands(act)) turnBack(box, act.id, why)
      if (act.do === 'bill' && act.how && box.one('bill', act.id)?.state === 'paid') box.patch('bill', act.id, act.how === 'made' ? { state: 'void' } : { state: 'sent', paid: undefined, undone: undoneOf(box, box.one('bill', act.id)!, why) })
      if (act.do === 'move') { const other = box.one('entry', act.id); if (other?.did?.acts.some((one) => one.do === 'move' && one.id === id)) box.patch('entry', other.id, { did: undefined, was: past(other, box.me, why) }) }
    }
    box.patch('entry', id, { did: undefined, was: past(entry, box.me, why) })
  })
  return undefined
}
/** Yes to these sure ones, each a step of its own: one that somebody else was faster with does not hold up the rest. Gives how many. */
export function bookSure(box: Box, account?: string, alone?: boolean, some = waiting(box, account)): number {
  let many = 0
  for (const { entry, guesses: [top] } of some) if ((!alone || !entry.fed) && top?.sure && !isDone(box, box.one('entry', entry.id)!) && !book(box, entry, top.acts, { ...(top.habit ? { habit: top.habit } : {}), ...(alone ? { alone } : {}) })) many += 1
  return many
}

// ─── Bringing in ───────────────────────────────────────────────────────────
const plain = (number: string) => number.replace(/\W/g, '').toLowerCase()
/** Whose file it is: the number in it, else the only account whose files look like this. */
export function accountOf(box: Reads, sheet: Pick<Sheet, 'account' | 'currency'>, columns?: Columns): Account | undefined {
  const all = box.all('account'), said = sheet.account && plain(sheet.account)
  if (said) { const same = all.filter((one) => { const mine = one.number && plain(one.number); return !!mine && (mine === said || (Math.min(mine.length, said.length) > 5 && (mine.endsWith(said) || said.endsWith(mine)))) }); if (same.length) return same.find((one) => one.currency === sheet.currency) ?? same[0] }
  const like = columns ? all.filter((one) => one.currency === sheet.currency && one.reads?.some((each) => each.look === columns.look) && !(said && one.number)) : []
  return like.length === 1 ? like[0] : undefined
}
/** One write carries no more than this: a source refuses more at once. */
const AT_ONCE = 1000
export interface Brought { statement?: string; fresh: Entry[]; known: number }
/** Writes down what the bank says. What is there already is not counted again, so a file may come twice. */
export function bringIn(box: Box, account: Account, sheet: Sheet, name: string, columns?: Columns, /** They stand twice in the file, and somebody says they happened twice. */ twins?: Line[]): Brought {
  const format = new Map(box.all('statement').map((one) => [one.id, one.format])), there = linesOf(box, account.id), at = Date.now(), by = box.me
  const { fresh, known } = twins ? { fresh: twins, known: [] } : freshOf(sheet.lines, there.map((one) => ({ ...one, format: format.get(one.statement) ?? 'lines' })), sheet.format)
  const was = box.one('account', account.id), reads = columns ? [...(was?.reads ?? []).filter((one) => one.look !== columns.look), columns] : was?.reads
  box.quietly(() => { if (!was) box.put('account', { ...account, ...(reads ? { reads } : {}) }); else if (columns && !was.reads?.some((one) => JSON.stringify(one) === JSON.stringify(columns))) box.patch('account', was.id, { reads }) })
  // A balance is news too, even when every line was there.
  const news = fresh.length || (sheet.closes && !box.all('statement').some((one) => one.account === account.id && one.closes?.on === sheet.closes!.on && one.closes.cents === sheet.closes!.cents))
  if (!news || !sheet.lines.length) return { fresh: [], known: known.length }
  const id = newId(), first = Math.max(-1, ...there.map((one) => one.n)) + 1, days = sheet.lines.map((one) => one.on).sort(), statement: Statement = { id, account: account.id, name: name.slice(0, 120), format: sheet.format, ...(sheet.layout ? { layout: sheet.layout } : {}), from: days[0]!, until: days.at(-1)!, ...(sheet.opens ? { opens: sheet.opens } : {}), ...(sheet.closes ? { closes: sheet.closes } : {}), many: fresh.length, twice: known.length, ...(sheet.gaps.length ? { gaps: sheet.gaps } : {}), by, at }
  const world = worldOf(box)
  const made = fresh.map((line, n): Entry => withReferences({ id: newId(), account: account.id, statement: id, n: first + n, ...line, by, at }, world, account.currency))
  for (let n = 0; n === 0 || n < made.length; n += AT_ONCE) box.quietly(() => { if (!n) box.put('statement', statement); for (const one of made.slice(n, n + AT_ONCE)) box.put('entry', one) })
  return { statement: id, fresh: made, known: known.length }
}
/** A file that was the wrong one goes out again, while nothing of it was booked. */
export function takeOut(box: Box, statement: string): boolean {
  const mine = box.all('entry').filter((one) => one.statement === statement)
  if (mine.some((one) => one.did || one.was?.length)) return false
  for (let n = 0; n < mine.length; n += AT_ONCE) box.quietly(() => { for (const one of mine.slice(n, n + AT_ONCE)) box.drop('entry', one.id) })
  box.quietly(() => box.drop('statement', statement))
  return true
}

// ─── Rules ─────────────────────────────────────────────────────────────────
/** The words of a line that will be there next month as well, as the bank writes them. */
export function habitWords(entry: Pick<Entry, 'words' | 'who'>): string {
  const same = new Set(signOf(entry).split(' ')), said = (entry.who || entry.words).split(/[^\p{L}\p{N}]+/u).filter((one) => same.has(words(one).join(' ')))
  return [...new Set(said)].join(' ')
}
export const didOf = (box: Reads, habit: string) => { const all = box.all('entry').filter((one) => one.did?.habit === habit); return { many: all.length, cents: all.reduce((n, one) => n + one.cents, 0) } }
/** "Always book SPOTIFY to Software", from one press. The same words said again change what was said. */
export function always(box: Box, said: Pick<Habit, 'words' | 'way' | 'heap'> & { account?: string }): Habit {
  const key = words(said.words).join(' '), had = box.all('habit').find((one) => one.way === said.way && words(one.words).join(' ') === key && one.account === said.account)
  if (had) { box.patch('habit', had.id, { heap: said.heap, off: undefined }); return box.one('habit', had.id)! }
  return box.put('habit', { id: newId(), ...said, by: box.me, at: Date.now() })
}
/** Every heap that was used, the most used first. */
export function heapsOf(box: Reads, way: 'in' | 'out'): string[] {
  const many = new Map<string, number>()
  for (const one of box.all('bill')) if (one.heap && one.way === way && one.state !== 'void') many.set(one.heap, (many.get(one.heap) ?? 0) + 1)
  for (const one of box.all('habit')) if (one.way === way && !many.has(one.heap)) many.set(one.heap, 0)
  if (way === 'out') for (const one of box.all('cost')) if (!one.off && one.steps.at(-1)?.under && !many.has(one.name)) many.set(one.name, 0)
  return [...new Set([...[...many].sort((a, z) => z[1] - a[1] || a[0].localeCompare(z[0])).map(([heap]) => heap), ...HEAPS[box.one('house', 'house')?.lang === 'vi' ? 'vi' : 'en'][way]])]
}

// ─── Proof ─────────────────────────────────────────────────────────────────
/** What the bank printed, each at the end of its day. The file that came last knows best. */
export function standsOf(box: Reads, account: Account): Stand[] {
  const by = new Map<string, number>()
  for (const one of box.all('statement').filter((each) => each.account === account.id).sort((a, z) => a.at - z.at)) for (const each of [one.opens, one.closes]) if (each) by.set(each.on, each.cents)
  if (account.opens) by.set(account.opens.on, account.opens.cents)
  return [...by].map(([on, cents]) => ({ on, cents })).sort((a, z) => (a.on < z.on ? -1 : 1))
}
export interface Shown extends Proof { /** Nobody knows what was on it at the start: it is counted from nothing. */ blind: boolean; from: string }
export function proofOf(box: Reads, account: Account, day: string): Shown {
  const all = linesOf(box, account.id), stands = standsOf(box, account), start = stands[0] ?? (all[0] ? { on: nextDay(all[0].on, -1), cents: 0 } : { on: day, cents: 0 }), lines = all.filter((one) => one.on > start.on), books: InBooks[] = []
  for (const line of lines) if (line.did && isDone(box, line)) { const first = books.length; let kept: BookedAs | undefined; for (const act of line.did.acts) {
    if (act.do === 'move') books.push({ id: act.id, of: 'move', on: line.on, cents: line.cents, line: line.id })
    if (act.do === 'payment') { const one = box.one('payment', act.id); if (one) books.push({ id: one.id, of: 'payment', on: dayOf(one), cents: signed(one), line: line.id }); else kept ??= act }
    if (act.do === 'drawer') { const one = toBank(box).find((each) => each.move.id === act.id)!; books.push({ id: act.id, of: 'drawer', on: dayKey(one.move.at), cents: one.move.amount, line: line.id }) }
    if (act.do === 'bill') { const one = box.one('bill', act.id); if (one) books.push({ id: one.id, of: 'bill', on: one.paid ?? line.on, cents: worth(one), line: line.id }); else kept ??= act }
  }
    // What is kept from whoever looks comes to the rest of the line: it was matched to the cent.
    if (kept) books.push({ id: kept.id, of: kept.do === 'bill' ? 'bill' : 'payment', on: line.on, cents: line.cents - books.slice(first).reduce((n, one) => n + one.cents, 0), line: line.id })
  }
  // What no line stands beside is looked for in the account that was there first.
  if (box.all('account').filter((one) => one.currency === account.currency).sort((a, z) => a.at - z.at)[0]?.id === account.id) {
    // A card brings its money days later, many in one line: only a transfer has to be there by itself.
    for (const one of worldOf(box).noted) if (one.currency === account.currency && one.on > start.on && (one.of !== 'payment' || one.way === 'transfer')) books.push({ id: one.id, of: one.of, on: one.on, cents: one.cents })
  }
  return { ...prove({ opens: start.cents, stands: stands.slice(1), lines, books, day }), blind: !stands.length, from: start.on }
}
export const doneUntil = (box: Reads, account?: string) => bookedUntil(linesOf(box, account).map((one) => ({ ...one, done: isDone(box, one) })))

export { settleFeed } from './auto.ts'
