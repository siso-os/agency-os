// origin: siso build. What a line of the bank most likely is, and why. A guess is what would be written down if somebody said yes: it always
// comes to the cent of the line. It is sure when the amount fits and something says whose it is; an amount alone is never sure.
import { namedTransfer } from './named.ts'
import { daysBetween } from './figures.ts'
import { nameIn, numberIn, signOf, words } from './names.ts'

/** A line as the bank has it. */
export interface Told { id: string; account: string; on: string; cents: number; words: string; who?: string; iban?: string; gross?: number; currency?: string }
/** Something not paid yet: an invoice or an order that waits for money, or a bill of our own (`out`). */
export interface Due { customer?: string; supplierCollected?: boolean; of: 'bill' | 'order'; id: string; way: 'in' | 'out'; number: string; /** Another number for the same: the order an invoice is for. */ also?: string; /** An invoice for a part of what its order owes: that order, and what it owes beside all its invoices. Its number pays them all at once. */ within?: { id: string; number: string; more: number }; who: string; /** The customer's own word on a transfer that pays many bills at once (`trade/note.ts`). */ code?: string; /** What is still missing, and what all of it comes to. */ cents: number; whole: number; from: string; due: string; currency?: string }
/** In our books already, and no line of the bank stands beside it. */
export interface Noted { of: 'payment' | 'bill' | 'drawer'; id: string; cents: number; on: string; who: string; number: string; currency?: string; /** Card and marketplace money comes days later, many in one line. */ way?: 'cash' | 'card' | 'transfer' | 'other' }
/** Paid in full (`spent`), or with too much (`spare`, so much of it goes back). */
export interface Settled { of: 'bill' | 'order'; id: string; number: string; who: string; cents: number; currency?: string }
/** Said once: always book it there. */
export interface Rule { id: string; words: string; way: 'in' | 'out'; heap: string; account?: string; off?: boolean }
/** What was said of a line before: which heap, or for whom it paid. */
export interface Before { words: string; who?: string; iban?: string; cents: number; heap?: string; for?: string }
export interface World { currency: string; dues: Due[]; noted: Noted[]; spent: Settled[]; spares: Settled[]; /** Lines of our other accounts that nobody has said yes to. */ others: Told[]; accounts: { id: string; name: string; number?: string }[]; habits: Rule[]; past: Before[]; /** What money is for in this house, by name. */ heaps?: { in: string[]; out: string[] } }

/** What one yes writes down. `cents` as the bank counts: less than nothing is money that went out. */
export type Act =
  | { do: 'pay'; of: 'bill' | 'order'; id: string; cents: number }
  | { do: 'back'; of: 'bill' | 'order'; id: string; cents: number }
  | { do: 'settle'; id: string; cents: number }
  | { do: 'tie'; of: 'payment' | 'bill' | 'drawer'; id: string; cents: number }
  | { do: 'heap'; heap: string; cents: number }
  | { do: 'fee'; cents: number }
  | { do: 'move'; id: string; account: string; cents: number }
export type Why =
  | { say: 'amount' | 'number' | 'digits' | 'name' | 'like' | 'payer' | 'order' | 'noted' | 'back' | 'twice' | 'oldest' | 'more' | 'habit' | 'before'; about: string } | { say: 'cards'; many: number }
  | { say: 'sum'; many: number } | { say: 'part'; cents: number; about: string } | { say: 'fee'; cents: number } | { say: 'move'; about: string }
export interface Guess { acts: Act[]; sure: boolean; worth: number; why: Why[]; /** The rule that says so. */ habit?: string }

const SERVICE = /\b(stripe|paypal|sumup|square|zettle|izettle|adyen|mollie|klarna|worldpay|gocardless|shopify|wise|payoneer|momo|vnpay|zalopay|visa|mastercard|amex|payout)\b/, MOVES = /\b(transfer|savings?|own account|internal|umbuchung|ubertrag|eigenubertrag|spaarrekening|virement interne|traspaso|giroconto|chuyen khoan noi bo|tiet kiem|overforing)\b/
/** Points: something that says whose it is weighs as much as the amount. */
const AMOUNT = 40, NUMBER = 40, DIGITS = 25, NAME = 30, LIKE = 12, NEAR = 10
const SUBSETS = 12, SHOWN = 6

interface Hint { points: number; /** It says whose it is, and not only that it could be. */ firm: boolean; why: Why[]; named: boolean }
export interface Reader { text: string; payers: Set<string>; last?: Before; times: number }
/** What was said before, by what stays the same in it: a year of it is looked up for every line. */
const shelves = new WeakMap<Before[], { sign: Map<string, Before[]> }>()
function shelved(past: Before[]) {
  let had = shelves.get(past)
  if (!had) { had = { sign: new Map() }; for (const one of past) { const sign = signOf(one); if (sign) had.sign.set(sign, [...(had.sign.get(sign) ?? []), one]) } shelves.set(past, had) }
  return had
}
/** What the line says of itself, worked out once for all that is asked of it. */
function readerOf(line: Told, past: Before[]): Reader {
  const sign = signOf(line), all = shelved(past), bySign = (sign && all.sign.get(sign)) || [], like = (line.iban ? past.filter((one) => one.iban === line.iban || bySign.includes(one)) : bySign).filter((one) => (one.cents < 0) === (line.cents < 0))
  return { text: `${line.who ?? ''} ${line.words}`, payers: new Set(like.flatMap((one) => (one.for ? [words(one.for).join(' ')] : []))), last: like.findLast((one) => !!one.heap), times: like.filter((one) => one.heap).length }
}
/** Their code as a word of its own, whatever case the bank made of it. */
const coded = (code: string, text: string) => text.toUpperCase().split(/[^A-Z0-9]+/).includes(code.toUpperCase())
function hint(read: Reader, one: { number: string; also?: string; who: string; code?: string }): Hint {
  const said = numberIn(one.number, read.text), also = said === 'whole' || !one.also ? undefined : numberIn(one.also, read.text), other = also === 'whole' || (!!also && !said), number = other ? also : said, name = one.code && coded(one.code, read.text) ? 'whole' : nameIn(one.who, read.text), payer = !!one.who && read.payers.has(words(one.who).join(' '))
  const why: Why[] = [...(number ? [{ say: number === 'whole' ? 'number' as const : 'digits' as const, about: other ? one.also! : one.number }] : []), ...(name === 'whole' ? [{ say: 'name' as const, about: one.who }] : payer ? [{ say: 'payer' as const, about: one.who }] : name ? [{ say: 'like' as const, about: one.who }] : [])]
  return { points: (number === 'whole' ? NUMBER : number ? DIGITS : 0) + (name === 'whole' || payer ? NAME : name ? LIKE : 0), firm: number === 'whole' || name === 'whole' || payer || (!!number && !!name), why, named: !!number }
}
const near = (a: string, z: string) => Math.max(0, 5 - Math.abs(daysBetween(a, z)) / 6)
const key = (act: Act) => ('id' in act ? `${act.do === 'move' ? 'line' : 'of' in act ? act.of : 'bill'}/${act.id}` : act.do === 'heap' ? `heap/${act.heap}` : act.do)
const keys = (one: Guess) => one.acts.map(key).filter((each) => each.includes('/') && !each.startsWith('heap/'))

/** Some of these that come to just that much: all ways, up to three, for two ways already say that it is not sure. */
function adding(some: Due[], cents: number): Due[][] {
  const out: Due[][] = [], list = [...some].sort((a, z) => z.cents - a.cents).slice(0, SUBSETS), rest = list.map((_, at) => list.slice(at).reduce((n, one) => n + one.cents, 0))
  const look = (at: number, left: number, taken: Due[]) => { if (out.length > 2) return; if (!left) { if (taken.length > 1) out.push(taken); return } if (at >= list.length || rest[at]! < left) return; if (list[at]!.cents <= left) look(at + 1, left - list[at]!.cents, [...taken, list[at]!]); look(at + 1, left, taken) }
  look(0, cents, [])
  return out
}
const inTurn = (some: Due[]) => [...some].sort((a, z) => (a.from < z.from ? -1 : a.from > z.from ? 1 : a.number.localeCompare(z.number, 'en', { numeric: true })))

/** Every guess for one line, the likeliest first. */
export function guesses(line: Told, world: World, read: Reader = readerOf(line, world.past)): Guess[] {
  const request = namedTransfer(line, world)
  if (request) return request.guess ? [request.guess] : []
  const came = line.cents > 0, much = Math.abs(line.cents), sign = came ? 1 : -1, out: Guess[] = [], money = line.currency ?? world.currency, ours = <T extends { currency?: string }>(one: T) => (one.currency ?? world.currency) === money
  const said = new Map<string, Guess>(), add = (acts: Act[], points: number, sure: boolean, why: Why[], habit?: string) => {
    // The same found in two ways (an invoice, and a part of its order) is one guess, with the better reason.
    const sign = acts.map((act) => `${act.do} ${key(act)} ${act.cents}`).sort().join('|'), twin = habit ? undefined : said.get(sign)
    if (!twin) { const one: Guess = { acts, sure, worth: points, why, ...(habit ? { habit } : {}) }; out.push(one); if (!habit) said.set(sign, one); return }
    twin.sure ||= sure; if (points > twin.worth) { twin.worth = points; twin.why = why }
  }
  const paid = (one: Due, cents: number): Act => (came ? { do: 'pay', of: one.of, id: one.id, cents } : { do: 'settle', id: one.id, cents: -cents })
  const dues = world.dues.filter((one) => !one.supplierCollected && one.way === (came ? 'in' : 'out') && ours(one) && one.cents > 0).map((one) => ({ one, hint: hint(read, one) }))
  const service = SERVICE.test(words(read.text).join(' '))
  // Each is asked for by itself, and the invoices of one order as one sum too: many a customer pays all of it at once, or a part, and names the order.
  const orders = new Map<string, Due[]>()
  for (const { one } of dues) if (one.within) orders.set(one.within.id, [...(orders.get(one.within.id) ?? []), one])
  const wholes = [...orders.values()].map((some) => { const parts = [...some].sort((a, z) => (a.due < z.due ? -1 : a.due > z.due ? 1 : 0)), [one] = parts, { number, more } = one!.within!; return { one: { ...one!, number, cents: parts.reduce((n, each) => n + each.cents, more) }, parts, hint: hint(read, { ...one!, number }) } })
  /** The one due first is paid first; what is more than they all ask for stands with the last. */
  const share = (parts: Due[], cents: number): Act[] => { let rest = cents; return parts.flatMap((each, n) => { const now = n === parts.length - 1 ? rest : Math.min(rest, each.cents); rest -= now; return now ? [paid(each, now)] : [] }) }
  for (const { one, parts, hint: say } of [...dues.map((each) => ({ ...each, parts: [each.one] })), ...wholes]) {
    if (one.cents === much) add(share(parts, much), AMOUNT + say.points + near(line.on, one.due || one.from) - 5, say.firm, [{ say: 'amount', about: one.number }, ...say.why])
    // The file itself says what it was before the fee.
    else if (came && line.gross === one.cents && line.gross > much) add([...share(parts, one.cents), { do: 'fee', cents: much - one.cents }], AMOUNT + say.points, say.firm, [{ say: 'fee', cents: one.cents - much }, ...say.why])
    else if (came && (say.named || say.firm) && much < one.cents) {
      const less = one.cents - much
      if (less * 100 <= one.cents * 6 && (service || less * 100 <= one.cents * 2)) add([...share(parts, one.cents), { do: 'fee', cents: -less }], say.points + 25, false, [{ say: 'fee', cents: less }, ...say.why])
      add(share(parts, much), say.points + (say.named ? 15 : 0), false, [{ say: 'part', cents: less, about: one.number }, ...say.why])
    } else if (came && say.named && say.firm && much > one.cents) add(share(parts, much), say.points - 5, false, [{ say: 'more', about: one.number }, ...say.why])
  }
  // Two that are owed by the same one for the same amount: the older one is paid first, as everybody does.
  const tops = out.filter((one) => one.sure && one.acts.length === 1 && !one.why.some((each) => each.say === 'number'))
  if (tops.length > 1) { const of = (one: Guess) => dues.find(({ one: due }) => key(one.acts[0]!) === `${came ? due.of : 'bill'}/${due.id}`)!.one, [oldest] = inTurn(tops.map(of)); if (tops.every((one) => words(of(one).who).join(' ') === words(oldest!.who).join(' '))) for (const one of tops) if (of(one) === oldest) { one.worth += 2 * NEAR; one.why.push({ say: 'oldest', about: oldest!.number }) } }

  const several = (some: Due[], points: number, sure: boolean, why: Why[]) => { const list = inTurn(some); add(list.map((one) => paid(one, one.cents)), points, sure, [{ say: 'sum', many: list.length }, ...why]) }
  // An invoice that is named is meant itself: the number of its order beside it says no more of the others.
  const own = dues.filter(({ hint: say }) => say.named), named = [...own.map((each) => ({ ...each, parts: [each.one] })), ...wholes.filter((each) => each.hint.named && !own.some(({ one }) => one.within?.id === each.one.within!.id))], total = (some: { one: Due }[]) => some.reduce((n, { one }) => n + one.cents, 0)
  const invoices = named.filter(({ one }) => one.of === 'bill')
  if (came && invoices.length > 1) {
    const exact = namedTransfer({ ...line, words: invoices.flatMap(({ parts }) => parts.map((one) => one.number)).join(' ') }, world)
    // An order that is named may owe more than its invoices ask for: then it is all of that which has to come to the line.
    const beside = (exact?.refIssue === 'short' || exact?.refIssue === 'over') && total(named) === much
    if (exact?.guess || !beside) return exact?.guess ? [exact.guess] : []
  }
  if (named.length > 1 && total(named) === much) add(inTurn(named.map(({ one }) => one)).flatMap((one) => share(named.find((each) => each.one === one)!.parts, one.cents)), AMOUNT + NUMBER + NAME, true, [{ say: 'sum', many: named.length }, ...named.map(({ one }): Why => ({ say: 'number', about: one.number }))])
  const whose = new Map<string, Due[]>()
  for (const { one, hint: say } of dues) if (say.why.some((each) => each.say === 'name' || each.say === 'payer')) { const who = words(one.who).join(' '); whose.set(who, [...(whose.get(who) ?? []), one]) }
  for (const some of whose.values()) {
    if (some.length < 2 || out.some((one) => one.sure && one.acts.length === some.length && some.every((each) => keys(one).includes(`${came ? each.of : 'bill'}/${each.id}`)))) continue
    const why: Why[] = [{ say: 'name', about: some[0]!.who }]
    if (total(some.map((one) => ({ one }))) === much) several(some, AMOUNT + NAME, true, why)
    else { const ways = adding(some, much); for (const way of ways) several(way, AMOUNT + NAME - NEAR * ways.length, false, why) }
  }

  for (const one of world.noted) if (ours(one) && one.cents === line.cents) {
    const say = hint(read, one), days = Math.abs(daysBetween(one.on, line.on))
    if (days <= 14) add([{ do: 'tie', of: one.of, id: one.id, cents: line.cents }], AMOUNT + 12 + say.points + near(line.on, one.on) - 5, say.firm, [{ say: 'noted', about: one.number || one.who }, ...say.why])
  }
  // What was paid by card on a day, or in a week, comes the next days in one line, what a marketplace sold in a week as well, both less what they keep. The
  // bags of cash from the tills are counted together too, and nothing is kept of those.
  if (came) for (const [way, back, long, keep] of [['card', 5, 1, 4], ['card', 2, 7, 4], ['other', 2, 7, 20], ['bag', 3, 7, 0]] as const) {
    const some = world.noted.filter((one) => (way === 'bag' ? one.of === 'drawer' : one.way === way) && ours(one) && daysBetween(one.on, line.on) > 0 && daysBetween(one.on, line.on) <= back + long), tried = new Set<string>()
    // The days are those before the line, whether anything was sold on them or not: a shop that is shut on Sunday is still paid for Monday to Sunday.
    for (let gap = 1; gap <= back; gap += 1) {
      const mine = some.filter((one) => { const days = daysBetween(one.on, line.on) - gap; return days >= 0 && days < long }), ids = mine.map((one) => one.id).join(' '), all = mine.reduce((n, one) => n + one.cents, 0), kept = all - much
      if (tried.has(ids)) continue
      tried.add(ids)
      if (mine.length > 1 && kept >= 0 && kept * 100 <= all * keep) add([...mine.map((one): Act => ({ do: 'tie', of: one.of, id: one.id, cents: one.cents })), ...(kept ? [{ do: 'fee' as const, cents: -kept }] : [])], AMOUNT + 5 - gap, false, [way === 'bag' ? { say: 'sum', many: mine.length } : { say: 'cards', many: mine.length }, ...(kept ? [{ say: 'fee' as const, cents: kept }] : [])])
    }
  }
  if (came) for (const one of world.spent) if (ours(one)) { const say = hint(read, one); if (say.named && one.cents === much) add([{ do: 'pay', of: one.of, id: one.id, cents: much }], say.points, false, [{ say: 'twice', about: one.number }, ...say.why]) }
  // A shop's receipt may bear the number of an old order of ours: without the name or the amount that says little.
  if (!came) for (const [n, one] of [...world.spares, ...world.spent].entries()) if (ours(one)) {
    const say = hint(read, one), spare = n < world.spares.length
    if (spare ? one.cents === much : say.firm && much <= one.cents) add([{ do: 'back', of: one.of, id: one.id, cents: line.cents }], spare ? AMOUNT + say.points : !say.why.some((each) => each.say === 'name' || each.say === 'payer') && one.cents !== much ? LIKE : say.points, spare && say.firm, [{ say: 'back', about: one.number }, ...say.why])
  }

  for (const one of world.others) if (one.account !== line.account && one.cents === -line.cents && ours(one) && Math.abs(daysBetween(one.on, line.on)) <= 5) {
    const name = (id: string) => world.accounts.find((each) => each.id === id), there = name(one.account), here = name(line.account), text = words(`${read.text} ${one.who ?? ''} ${one.words}`).join(' '), told = [there, here].some((each) => !!each && (nameIn(each.name, text) === 'whole' || (!!each.number && each.number.length > 3 && text.replace(/\s/g, '').includes(each.number.replace(/\W/g, '').toLowerCase())))) || MOVES.test(text)
    add([{ do: 'move', id: one.id, account: one.account, cents: line.cents }], AMOUNT + (told ? NAME : 5) + near(line.on, one.on) - 5, told, [{ say: 'move', about: there?.name ?? '' }])
  }

  const text = words(read.text).join(' '), fit = world.habits.filter((one) => !one.off && (one.way === 'in') === came && (!one.account || one.account === line.account) && !!words(one.words).length && ` ${text} `.includes(` ${words(one.words).join(' ')} `)).sort((a, z) => z.words.length - a.words.length)[0]
  if (fit) add([{ do: 'heap', heap: fit.heap, cents: line.cents }], AMOUNT + NAME - NEAR, true, [{ say: 'habit', about: fit.words }], fit.id)
  else if (read.last) add([{ do: 'heap', heap: read.last.heap!, cents: line.cents }], 20 + Math.min(read.times, 5) * 3, false, [{ say: 'before', about: read.last.heap! }])
  // Banks and shops often write it themselves: INTEREST, INSURANCE.
  else { const heap = [...(world.heaps?.[came ? 'in' : 'out'] ?? [])].sort((a, z) => z.length - a.length).find((one) => words(one).length && ` ${text} `.includes(` ${words(one).join(' ')} `)); if (heap) add([{ do: 'heap', heap, cents: line.cents }], 15, false, [{ say: 'number', about: heap }]) }

  const best = out.sort((a, z) => z.worth - a.worth), [top, next] = best
  // Two that are as likely as each other are both in doubt. A rule is for what nothing else says.
  if (top?.sure && next?.sure && !next.habit && !top.habit && top.worth - next.worth < NEAR && keys(top).join() !== keys(next).join()) { top.sure = false; next.sure = false }
  return best.slice(0, SHOWN).map((one, n) => (n ? { ...one, sure: false } : { ...one, sure: one.sure && sum(one) === sign * much }))
}
export const sum = (one: Pick<Guess, 'acts'>) => one.acts.reduce((n, act) => n + act.cents, 0)

/** All lines at once: what a sure one takes is not there for another, and where two want the same with the same right, nobody is sure. */
export function guessAll(lines: Told[], world: World): Map<string, Guess[]> {
  const read = new Map(lines.map((one) => [one.id, readerOf(one, world.past)])), first = new Map(lines.map((one) => [one.id, guesses(one, world, read.get(one.id))])), out = new Map(first), taken = new Map<string, { by: string; worth: number }>()
  const less = (): World => ({ ...world, dues: world.dues.filter((one) => !taken.has(`${one.of}/${one.id}`)), noted: world.noted.filter((one) => !taken.has(`${one.of}/${one.id}`)), spares: world.spares.filter((one) => !taken.has(`${one.of}/${one.id}`)), others: world.others.filter((one) => !taken.has(`line/${one.id}`)) })
  const sureFirst = lines.filter((one) => first.get(one.id)![0]?.sure).sort((a, z) => first.get(z.id)![0]!.worth - first.get(a.id)![0]!.worth || (a.on < z.on ? -1 : Number(a.on > z.on)))
  const doubt = (id: string) => { const [top, ...rest] = out.get(id)!; if (top) out.set(id, [{ ...top, sure: false }, ...rest]) }
  for (const line of sureFirst) {
    // The other half of a move that is taken already says the same thing.
    if (taken.has(`line/${line.id}`)) continue
    const was = first.get(line.id)![0]!, rivals = keys(was).flatMap((one) => taken.get(one) ?? [])
    const now = rivals.length ? guesses(line, less(), read.get(line.id)) : out.get(line.id)!, top = now[0]
    if (top?.sure) { out.set(line.id, now); for (const one of keys(top)) taken.set(one, { by: line.id, worth: top.worth }); continue }
    doubt(line.id)
    for (const one of rivals) if (one.worth - was.worth < NEAR) doubt(one.by)
  }
  const left = less()
  for (const line of lines) { const had = out.get(line.id)!; if (!had[0]?.sure && !taken.has(`line/${line.id}`) && had.some((one) => keys(one).some((each) => { const by = taken.get(each); return !!by && by.by !== line.id && !!out.get(by.by)![0]?.sure }))) out.set(line.id, guesses(line, left, read.get(line.id)).map((one) => ({ ...one, sure: false }))) }
  return out
}
