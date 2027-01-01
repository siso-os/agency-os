// origin: siso build. How money stands, said one way everywhere: on one order (paid, or how much is still to pay), and with one customer (what they owe
// now, and what they ordered and have not paid yet). Nothing is added up here that `pay.ts` has not worked out: both facts come off the same pots, and
// what somebody owed before this book began comes off its own rows, by the same rule as "Who owes" (`debts/owed.ts`), so the two never say two sums.
// Pure: the server and a page ask the same here. The words are in `stands-say.ts`.
import type { World } from '../base/line.ts'
import { awayOf, onTheWay, openingBalance } from '../debts/way.ts'
import { dayKey } from '../fields/values.ts'
import { customerKeyOf, owedInBites, owedOf, tillOf, type OwedSummary, type Pot, type Till } from './pay.ts'

type Here = Pick<World, 'all' | 'one'>

/** What stands on one order or invoice. `off`: it was called off and nothing of it is with us. `payout`: a marketplace has the money and pays it out. */
export type Pays = 'paid' | 'due' | 'payout' | 'spare' | 'free' | 'off'
export const paysOf = ({ owes, spare, worth, order }: Pick<Pot, 'owes' | 'spare' | 'worth' | 'order'>): Pays => (spare ? 'spare' : owes ? (order?.market ? 'payout' : 'due') : worth ? 'paid' : order?.state === 'cancelled' ? 'off' : 'free')

/** Two facts about one customer, in cents of one currency, and never one sum of both. */
export interface Stand {
  /** Theirs to pay today: it was handed over, an invoice for it is out, or it is an old debt. Excludes unreconciled COD and awaited transfers on their way. */ now: number
  /** Of `now`, what is left of what they owed before this book began. A return or an overpayment never takes it down. */ old: number
  /** Of `now`, what should have been here already, and since when. */ late: number; since?: string
  /** Ordered and agreed, neither handed over nor invoiced, and not paid yet. */ ahead: number
}
export type Stands = ReadonlyMap<string, ReadonlyMap<string, Stand>>
export const NOTHING: Stand = { now: 0, old: 0, late: 0, ahead: 0 }
/** Nobody of that name owes anything: that is nought, and known. */
export const NONE: ReadonlyMap<string, Stand> = new Map()
/** An order is ahead until `owedOf` counts it: from then on it is owed now, so nothing is ever in both. */
const isAhead = ({ order, bills }: Pot) => (order?.state === 'confirmed' || order?.state === 'ready') && !bills.some((one) => one.state === 'sent' || one.state === 'paid')

/** Money currently on its way (unreconciled COD and awaited transfers), keyed by order/bill/opening id. */
export const awayNow = (world: Here, today = dayKey(Date.now()), till: Till = tillOf(world)): Map<string, number> =>
  awayOf(world, onTheWay(world, today, till))

/** What customers owe in one currency after subtracting money already on its way (unreconciled COD and awaited transfers). */
export const owedNetOf = (world: Here, currency: string, today = dayKey(Date.now()), till: Till = tillOf(world), away: ReadonlyMap<string, number> = awayNow(world, today, till)): OwedSummary =>
  owedOf(world, currency, today, { till, away })

/** Same as `owedNetOf`, yielding between bites so long scans never block saves. */
export function* owedNetInBites(world: Here, currency: string, today = dayKey(Date.now()), till: Till = tillOf(world), away: ReadonlyMap<string, number> = awayNow(world, today, till)) {
  return yield* owedInBites(world, currency, today, { till, away })
}

/** The same two facts for all orders in one currency, whoever they are for. Orders and nothing else: an invoice without one, and an old debt, stand with "Who owes". */
export function standOfOrders(world: Here, currency: string, { pieces }: Pick<OwedSummary, 'pieces'>, till: Till = tillOf(world)): Stand {
  const out = { ...NOTHING }
  for (const one of pieces) if (one.pot.order) { out.now += one.owes; if (one.late) out.late += one.owes }
  for (const one of world.all('order')) { if (one.currency !== currency || (one.state !== 'confirmed' && one.state !== 'ready')) continue; const pot = till.order(one); if (isAhead(pot)) out.ahead += pot.owes }
  return out
}

/** What is left of one debt from before this book began, with whoever has a page of their own. One that was written off or is paid is not here. */
export interface OldDebt { id: string; row: string; number: string; currency: string; on: string; due?: string; left: number }
export const oldDebtsOf = (world: Here): OldDebt[] => world.all('openingDebt').flatMap((one) => { const left = openingBalance(one), { row } = customerKeyOf(one, undefined); return left && row ? [{ id: one.id, row, number: one.number, currency: one.currency, on: one.on, ...(one.due ? { due: one.due } : {}), left }] : [] }).sort((a, z) => a.on.localeCompare(z.on))

/** Every customer at once, by the id of their row, and then by currency: euros are never added to dollars. */
export function standsOf(world: Here, today = dayKey(Date.now()), till: Till = tillOf(world)): Stands {
  const all = new Map<string, Map<string, Stand>>(), currencies = new Set<string>()
  const put = (row: string, currency: string, more: Partial<Stand>) => { const mine = all.get(row) ?? new Map<string, Stand>(); mine.set(currency, { ...NOTHING, ...mine.get(currency), ...more }); all.set(row, mine) }
  for (const one of world.all('order')) {
    currencies.add(one.currency)
    if (!one.row || (one.state !== 'confirmed' && one.state !== 'ready')) continue
    const pot = till.order(one)
    if (pot.owes && isAhead(pot)) put(one.row, pot.currency, { ahead: (all.get(one.row)?.get(pot.currency)?.ahead ?? 0) + pot.owes })
  }
  for (const one of world.all('bill')) if (one.way === 'in') currencies.add(one.currency)
  const away = awayOf(world, onTheWay(world, today, till))
  for (const currency of currencies) for (const [row, { owes, late, since }] of owedOf(world, currency, today, { till, away }).byRow) put(row, currency, { now: owes, late, ...(since ? { since } : {}) })
  // After the papers: whoever has an old debt and nothing else owes it all the same.
  for (const { id, row, currency, left: rawLeft, due } of oldDebtsOf(world)) {
    const left = Math.max(0, rawLeft - (away.get(id) ?? 0)); if (!left) continue
    const was = all.get(row)?.get(currency) ?? NOTHING, late = !!due && due < today
    put(row, currency, { now: was.now + left, old: was.old + left, ...(late ? { late: was.late + left, since: was.since && was.since < due! ? was.since : due } : {}) })
  }
  return all
}

/** What one customer owes now, paper by paper, the first due first: what is left of each once their credit is off, and their old debts. It comes to `now`. */
export interface Owing { id: string; of: 'bill' | 'order' | 'old'; number: string; currency: string; /** Absent: no day was agreed. */ due?: string; late: boolean; left: number }
export function owingOf(world: Here, row: string | undefined, today = dayKey(Date.now()), till: Till = tillOf(world)): Owing[] {
  if (!row) return []
  const away = awayOf(world, onTheWay(world, today, till))
  const currencies = new Set([...world.all('order'), ...world.all('bill')].flatMap((one) => (one.row === row ? [one.currency] : [])))
  return [
    ...[...currencies].flatMap((currency) => (owedOf(world, currency, today, { till, away }).byRow.get(row)?.pieces ?? []).map(({ id, of, number, due, late, owes }): Owing => ({ id, of, number, currency, due, late, left: owes }))),
    ...oldDebtsOf(world).flatMap((one): Owing[] => { const left = Math.max(0, one.left - (away.get(one.id) ?? 0)); return one.row === row && left ? [{ id: one.id, of: 'old', number: one.number, currency: one.currency, ...(one.due ? { due: one.due } : {}), late: !!one.due && one.due < today, left }] : [] }),
  ].sort((a, z) => (a.due ?? '9').localeCompare(z.due ?? '9'))
}
/** Sums of the same money together, and of two moneys apart. */
export const sumsBy = (all: readonly Pick<Owing, 'currency' | 'left'>[]): Map<string, number> => { const out = new Map<string, number>(); for (const one of all) out.set(one.currency, (out.get(one.currency) ?? 0) + one.left); return out }
