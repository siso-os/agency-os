// origin: siso build. Money that is asked for twice moves once. The id of a payment, a bill, a move is its key: it is made when the form opens, so
// asking again with it is the same request, and other figures under it are refused. Without that, the same amount for the same one within ten
// minutes is most likely the same thing: somebody is asked "Again?" and is told which one stands there. Pure.
import type { Alike, Bill, Buy, Change, Drawer, Kind, Kinds, Lang, Order, Payment, Transfer } from '../base/model.ts'
import { same } from '../base/merge.ts'
import { byHand } from '../cash/book.ts'
import { billSum, minor } from '../money/sums.ts'
import type { Box } from '../base/box.ts'
import type { World } from '../base/line.ts'
import { timeOf } from './words.ts'

type Here = Pick<World, 'all' | 'one'> & Partial<Pick<Box, 'linked' | 'between'>>
export const WITHIN = 10 * 60_000
/** One time money moved, and what makes another one look like it. */
interface Moved extends Alike { like: string; at: number; by: string; cents: number; currency: string; who: string; /** Somebody said that it is one more, or a line of the bank or an agent's own name for it says so. */ sure: boolean }

const plain = (words: string | undefined) => (words ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
const sumOf = (bill: Bill): number => { try { return billSum(bill).all } catch { return 0 } }
/** What moved in this thing. What nobody can be named for (a walk-in at the till) is like nothing else. */
const MOVES: { [K in Alike['of']]: (one: Kinds[K], here: Here) => Moved[] } = {
  payment: (one: Payment, here) => {
    const on = here.one('order', one.order) ?? here.one('bill', one.bill), whose = on && (on.row ?? plain(on.who))
    return one.turns || !whose ? [] : [{ of: 'payment', id: one.id, like: `${one.dir}|${whose}|${one.amount}|${one.currency}`, at: one.at, by: one.by, cents: one.amount, currency: one.currency, who: on.who, sure: !!(one.again || one.key) }]
  },
  bill: (one: Bill) => {
    if (one.state === 'draft' || one.state === 'void' || one.turns) return []
    const cents = sumOf(one), hand = byHand(one), whose = one.row ?? plain(one.who), as = { of: 'bill' as const, id: one.id, at: one.at, by: one.by, cents, currency: one.currency, sure: !!(one.again || one.key) }
    if (hand) return [{ ...as, like: `hand|${one.way}|${!!one.cash}|${one.heap}|${plain(one.lines[0]?.words)}|${one.paid}|${cents}`, who: one.who || one.lines[0]?.words || one.heap! }]
    return one.way === 'in' || !whose ? [] : [{ ...as, like: `out|${whose}|${cents}|${one.currency}|${one.lines.map((line) => line.buy ?? '').sort().join()}`, who: one.who }]
  },
  transfer: (one: Transfer) => (one.turns ? [] : [{ of: 'transfer', id: one.id, like: `${one.from}|${one.to}|${one.cents}|${one.currency}`, at: one.at, by: one.by, cents: one.cents, currency: one.currency, who: one.why ?? '', sure: !!(one.again || one.key) }]),
  buy: (one: Buy) => { const whose = one.from ?? plain(one.who), came = one.steps.find((step) => step.to === 'in'); return one.state !== 'in' || !one.paid?.cents || !whose ? [] : [{ of: 'buy', id: one.id, like: `${whose}|${one.paid.cents}|${one.currency}|${plain(one.bill)}`, at: came?.at ?? one.at, by: came?.by ?? one.by, cents: one.paid.cents, currency: one.currency, who: one.who, sure: !!one.again }] },
  drawer: (one: Drawer) => one.moves.map((move) => ({ of: 'drawer', id: move.id, like: `${one.id}|${move.dir}|${move.amount}|${plain(move.why)}|${move.to ?? ''}`, at: move.at, by: move.by, cents: move.amount, currency: one.currency, who: move.why, sure: !!move.again })),
}
const movesOf = (here: Here, of: Kind, one: Kinds[Kind] | null): Moved[] => (one && of in MOVES ? (MOVES[of as Alike['of']] as (one: Kinds[Kind], here: Here) => Moved[])(one, here) : [])
/** What moved in it that did not before. */
const fresh = (here: Here, { of, was, now }: Pick<Change, 'of' | 'was' | 'now'>): Moved[] => { const had = new Set(movesOf(here, of, was).map((one) => one.id)); return movesOf(here, of, now).filter((one) => !had.has(one.id)) }
/** An order and the invoice of it in the same step: whose a payment is may stand in what is written beside it. */
const beside = (here: Here, changes: readonly Pick<Change, 'of' | 'item' | 'now'>[]): Here => ({ all: ((of: Kind) => here.all(of)) as Here['all'], one: ((of: Kind, id: string) => here.one(of, id) ?? changes.find((one) => one.of === of && one.item === id)?.now ?? undefined) as Here['one'] })
function turnedIn(here: Here, of: Alike['of']): Set<string> { return new Set(of === 'payment' ? here.all('payment').flatMap((one) => one.turns ?? []) : of === 'transfer' ? here.all('transfer').flatMap((one) => one.turns ?? []) : of === 'bill' ? here.all('bill').flatMap((one) => (one.turns && one.state !== 'void' ? one.turns : [])) : []) }

const firstIn = (held: Here, one: Moved) => {
  const near = (one.of === 'payment' || one.of === 'bill') && held.linked?.(one.of, 'turns', one.id) ? held.between?.(one.of, one.at - WITHIN, one.at + WITHIN) : undefined
  const alike = (all: Kinds[Kind][], turned: (id: string) => boolean) => all.flatMap((each) => movesOf(held, one.of, each)).filter((each) => each.like === one.like && each.id !== one.id && Math.abs(each.at - one.at) <= WITHIN && !turned(each.id)).sort((a, z) => a.at - z.at || (near ? (a.id < z.id ? -1 : 1) : 0))[0]
  // Kept on the disk: only that stretch of time is read, and whether one was turned back is asked of that one.
  if (near) return alike(near, (id) => held.linked!(one.of, 'turns', id)!.some((each) => one.of !== 'bill' || (each as Bill).state !== 'void'))
  const turned = turnedIn(held, one.of)
  return alike(held.all(one.of), (id) => turned.has(id))
}
/** The first of what is there already that one of these looks like. Several parts of one step are one request, so they are not held against each other. */
export function likeOne(held: Here, changes: readonly Pick<Change, 'of' | 'item' | 'was' | 'now'>[], sure = false): Moved | undefined {
  const here = beside(held, changes)
  for (const change of changes) for (const one of fresh(here, change)) {
    if (one.sure && !sure) continue
    const first = firstIn(held, one)
    if (first) return first
  }
  return undefined
}
/** Somebody said that it is one more: the step with that written on what looked like another. */
export function oneMore(held: Here, changes: readonly Change[]): Change[] {
  const here = beside(held, changes)
  return changes.map((change) => {
    const again = new Map(fresh(here, change).flatMap((one) => { const first = one.sure ? undefined : firstIn(held, one); return first ? [[one.id, first.id] as const] : [] }))
    if (!again.size || !change.now) return change
    return { ...change, now: change.of === 'drawer' ? { ...(change.now as Drawer), moves: (change.now as Drawer).moves.map((move) => (again.has(move.id) ? { ...move, again: again.get(move.id)! } : move)) } : ({ ...change.now, again: [...again.values()][0]! } as Change['now']) }
  })
}
/** The step with the name it was asked under: a line of the bank, or what an agent calls it. */
export const named = (held: Here, changes: readonly Change[], key: string): Change[] => { const here = beside(held, changes); return changes.map((one) => (one.now && ['payment', 'bill', 'transfer'].includes(one.of) && fresh(here, one).length ? { ...one, now: { ...one.now, key } as Change['now'] } : one)) }

/** What was asked, without who and when: the same id with other figures is another request. */
const ASKED: { [K in Kind]?: (one: never) => unknown } = {
  payment: ({ dir, way, amount, currency, order, bill, turns }: Payment) => [dir, way, amount, currency, order, bill, turns],
  transfer: ({ from, to, cents, currency, day, turns }: Transfer) => [from, to, cents, currency, day, turns],
  bill: ({ state, way, lines, tax, taxIn, off, currency, heap, cash, turns }: Bill) => (state === 'draft' ? undefined : [way, lines, tax, taxIn, off, currency, heap, cash, turns]),
  order: ({ state, lines, off, taxIn, currency }: Order) => (state === 'draft' ? undefined : [lines, off, taxIn, currency]),
}
/** It is asked for as something new, stands there under that id, and says something else. */
export function another(of: Kind, there: Kinds[Kind] | null | undefined, asked: Pick<Change, 'was' | 'now'>): boolean {
  const facts = ASKED[of] as ((one: unknown) => unknown) | undefined
  if (!facts || !there || asked.was || !asked.now) return false
  const had = facts(there), wants = facts(asked.now)
  return had !== undefined && wants !== undefined && !same(had, wants)
}
export function firstSays(held: Here, first: Pick<Moved, 'at' | 'by' | 'cents' | 'currency' | 'who'>, lang: Lang): string {
  const by = held.one('person', first.by)?.name ?? '', sum = minor(first.cents, first.currency), at = timeOf(first.at, held.one('house', 'house')?.zone, lang), who = first.who ? `, ${first.who}` : ''
  return lang === 'vi' ? `Lại lần nữa? ${sum}${who} đã được ghi lúc ${at}${by ? `, bởi ${by}` : ''}. Nếu đây là một khoản khác thì hãy xác nhận.` : `Again? ${sum}${who} was written down at ${at}${by ? ` by ${by}` : ''}. If this is another one, say so.`
}
