// origin: siso build. Every cent has a paper: the receipt, the photo or the mail that shows it stands on the payment, the bill or the purchase itself.
// A line of the bank, a drawer that was counted and an exception somebody gave a reason for show it as well. What is left is asked for. Pure but for `keepPaper`.
import type { Box } from '../base/box.ts'
import { newId, type Bill, type Buy, type Kept, type PaperAt } from '../base/model.ts'
import { FEES } from '../bank/heaps.ts'
import { isDone, linesOf } from '../bank/books.ts'
import { TAKES } from '../bank/check.ts'
import { daysBetween } from '../bank/figures.ts'
import type { Row } from '../cash/book.ts'
import { standingIn, tillOf } from '../order-rules/pay.ts'
import type { World } from '../base/line.ts'
import { dayKey } from '../fields/values.ts'
import { BOOKS, seesOf } from '../roles/sees.ts'
import { billKnown } from './known.ts'
import { insteadIn } from '../money/moved.ts'

type Here = Pick<World, 'all' | 'one'> & { me?: string }
export type Holds = 'bill' | 'payment' | 'buy'
export interface On { of: Holds; id: string }
/** What shows it. `pair`: it was turned back, so there is nothing to show. `own`: it is money that never left us, or no money at all. `soon`: the bank will say so any day, or it lies in a drawer nobody has counted yet.
 *  `unread`: whoever looks is not given everything that could show it, so they are not told that nothing does. */
export type Shown = 'file' | 'bank' | 'till' | 'let' | 'pair' | 'own' | 'soon' | 'missing' | 'unread'
/** A photo of a receipt weighs less than this. */
export const MOST = 20_000_000
/** How long somebody may take a wrong picture off again. */
export const OOPS = 60 * 60_000

export const papersOf = (here: Here, on: On): PaperAt[] => (here.one(on.of, on.id) as { papers?: PaperAt[] } | undefined)?.papers ?? []
/** From when papers are asked for: the month the first one was put in. Nobody is sent after ten years of receipts. */
export function askedFrom(here: Here, today: string): string {
  const first = Math.min(...(['bill', 'payment', 'buy'] as const).flatMap((of) => here.all(of).flatMap((one) => (one.papers ?? []).map((each) => each.at))))
  return `${(Number.isFinite(first) ? dayKey(first) : today).slice(0, 7)}-01`
}
/** What shows a payment, a bill or a purchase; built once for a page, and asked for each row. */
export function shownIn(here: Here, today = dayKey(Date.now())): (of: Holds, id: string) => Shown {
  const instead = insteadIn(here), beside = new Set<string>(), odds = new Set(here.all('odd').flatMap((one) => (one.off || one.alone ? [] : [`${one.on.of}/${one.on.id}`]))), turned = new Set([...here.all('payment'), ...here.all('bill').filter((one) => one.state === 'paid')].flatMap((one) => (one.turns ? [one.turns, one.id] : [])))
  for (const line of linesOf(here)) if (line.did && isDone(here, line)) for (const act of line.did.acts) beside.add(`${act.do}/${act.id}`)
  const none: Shown = here.me && seesOf(here as World, here.one('person', here.me), [...BOOKS, 'buy', 'entry']) !== 'all' ? 'unread' : 'missing'
  return (of, id) => {
    if (turned.has(id)) return 'pair'
    if (papersOf(here, { of, id }).length) return 'file'
    if (odds.has(`${of}/${id}`)) return 'let'
    const line = beside.has(`${of}/${id}`)
    if (of !== 'buy') { const one = here.one(of, id); if (one && instead(one)) return 'own' }
    if (of === 'payment') { const one = here.one('payment', id)!, drawer = one.way === 'cash' ? here.one('drawer', one.drawer) : undefined; return line ? 'bank' : drawer ? (drawer.closed ? 'till' : 'soon') : one.way !== 'cash' && here.all('account').length && daysBetween(one.on ?? dayKey(one.at), today) <= TAKES[one.way] ? 'soon' : none }
    if (of === 'buy') return none
    const bill = here.one('bill', id)!, buys = bill.lines.flatMap((one) => one.buy ?? [])
    if (bill.way === 'in') return line ? 'bank' : none
    // The bank says what it takes for itself on the line; for everything else that went out somebody holds a receipt.
    if (line && Object.values(FEES).includes(bill.heap as never)) return 'bank'
    return buys.length && buys.every((one) => papersOf(here, { of: 'buy', id: one }).length) ? 'file' : none
  }
}
/** The same for a row of the cash book. */
export const rowShown = (shown: ReturnType<typeof shownIn>) => (row: Pick<Row, 'of' | 'id' | 'taken' | 'takes'>): Shown => (row.of === 'payment' || row.of === 'bill' || row.of === 'buy' ? (row.taken || row.takes ? 'pair' : shown(row.of, row.id)) : 'own')

export interface Settled { paid: boolean; /** Parts nothing shows, and what they come to. */ missing: number; cents: number }
/** Settled is paid in full, and every part of it has its paper. */
export function settledOf(here: Here, bill: Bill, shown = shownIn(here), till = tillOf(here)): Settled {
  const paid = bill.state === 'paid'
  if (bill.way === 'out') { const gone = paid && shown('bill', bill.id) === 'missing'; return { paid, missing: gone ? 1 : 0, cents: gone ? billKnown(bill).cents : 0 } }
  const pot = till.bill(bill), lost = standingIn(pot.entries).filter((one) => shown('payment', one.id) === 'missing'), unsaid = pot.unsaid > 0 && paid && shown('bill', bill.id) === 'missing' ? pot.unsaid : 0
  return { paid, missing: lost.length + (unsaid ? 1 : 0), cents: lost.reduce((n, one) => n + one.amount, unsaid) }
}
export const isSettled = (one: Settled) => one.paid && !one.missing

/** The papers of a thing changed, and nothing else of it. */
export const onlyPapers = (was: object, now: object): boolean => { const rest = (one: object) => JSON.stringify(Object.entries(one).filter(([key, value]) => key !== 'papers' && value !== undefined).sort(([a], [z]) => (a < z ? -1 : 1))); return rest(was) === rest(now) }
/** Whoever puts one in puts their own name to it, and only they take it off again, while it is fresh. */
export function wrongPapers(was: readonly PaperAt[] | undefined, now: readonly PaperAt[] | undefined, by: string, at: number): boolean {
  const had = new Map((was ?? []).map((one) => [one.id, one])), there = new Set((now ?? []).map((one) => one.id))
  return (now ?? []).some((one) => { const old = had.get(one.id); return old ? old.by !== one.by || old.at !== one.at : one.by !== by }) || [...had.values()].some((one) => !there.has(one.id) && (one.by !== by || at - one.at > OOPS))
}
const howOf = (file: File, photo: boolean): PaperAt['how'] => (/rfc822|^message\//.test(file.type) || /\.(eml|msg)$/i.test(file.name) ? 'mail' : photo ? 'photo' : 'file')
/** Keeps the file and puts it on the thing it belongs to, in one step. */
export async function keepPaper(box: Box, on: On, file: File, photo = false): Promise<Kept | undefined> {
  if (!box.source.keepFile || !box.one(on.of, on.id)) return undefined
  const id = newId(), at = Date.now(), kept: Kept = { id, name: file.name || `${dayKey(at)}.jpg`, folder: null, type: file.type || 'application/octet-stream', size: file.size, by: box.me, at, of: `${on.of}/${on.id}` }
  await box.source.keepFile(id, file)
  box.quietly(() => { box.put('file', kept); box.patch(on.of, on.id, { papers: [...papersOf(box, on), { id, how: howOf(file, photo), by: box.me, at }] } as Partial<Bill & Buy>) })
  return kept
}
export const dropPaper = (box: Box, on: On, id: string) => box.quietly(() => { box.patch(on.of, on.id, { papers: papersOf(box, on).filter((one) => one.id !== id) } as Partial<Bill & Buy>); box.drop('file', id) })
