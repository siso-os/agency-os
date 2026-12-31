// origin: a partner's rules, taken over and set on the box. Closing a month: one asks, another agrees, and from then on nothing of it changes. What both of them
// saw is kept as a print of its rows: if anything moved in between, the yes is to something else and does not count.
import type { Box } from '../base/box.ts'
import type { Closing } from '../base/model.ts'
import { isOwner, type World } from '../base/line.ts'
import { isDone, proofOf } from '../bank/books.ts'
import { lastClosed } from './closed.ts'
import { monthOn, periodOf } from './period.ts'
import { totalsOf, type Pieces } from './statement.ts'

/** Two numbers made of all that was read, as one word: the same rows make the same one, whichever order they come in. */
export function markOf(rows: string[]): string {
  let a = 0xdeadbeef, b = 0x41c6ce57
  for (const letter of rows.sort().join('\n')) { const n = letter.codePointAt(0)!; a = Math.imul(a ^ n, 2654435761); b = Math.imul(b ^ n, 1597334677) }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return `${rows.length}-${(b >>> 0).toString(36)}${(a >>> 0).toString(36)}`
}
/** What stands in a month, and in all open ones before the first that is closed. */
export function printOf(all: Pick<Pieces, 'pieces' | 'asides'>, month: string, after?: string): { print: string; sums: Closing['sums'] } {
  const { from, until } = periodOf(month)!, first = after === undefined ? '' : from, here = <T extends { day: string }>(list: readonly T[]) => list.filter((one) => one.day <= until && one.day >= first), pieces = here(all.pieces), only = totalsOf(pieces.filter((one) => one.day >= from))
  return { print: markOf([...pieces.map((one) => `${one.key}|${one.part}|${one.cents}|${one.top ?? ''}`), ...here(all.asides).map((one) => `${one.key}|${one.as}|${one.cents}`)]), sums: { ...only } }
}
/** The month whose turn it is: the one after the last that is closed, or the last that is over; nothing while that one still runs. */
export function nextToClose(world: Pick<World, 'all'>, today: string): string | undefined { const last = lastClosed(world), next = last ? monthOn(last, 1) : monthOn(today.slice(0, 7), -1); return next < today.slice(0, 7) ? next : undefined }
export type BankStop = 'odds' | 'lines' | 'balance'
export function bankBlock(world: World, month: string): { stop: BankStop; detail: string } | undefined {
  const until = periodOf(month)?.until
  if (!until) return
  const odds = world.all('odd').filter(one => !one.off && !one.seen && one.day.startsWith(month))
  if (odds.length) return { stop: 'odds', detail: String(odds.length) }
  const open = world.all('entry').filter(line => line.on <= until && !isDone(world, line))
  if (open.length) return { stop: 'lines', detail: String(open.length) }
  for (const account of world.all('account')) {
    if (account.opens && account.opens.on > until) continue
    const proof = proofOf(world, account, until)
    if (proof.diff || proof.because.filter(item => item.why === 'hole').reduce((total, item) => total + item.cents, 0)) return { stop: 'balance', detail: account.name }
  }
}
export const bankStop = (world: World, month: string) => bankBlock(world, month)?.stop
export type Stop = BankStop | 'turn' | 'print' | 'own' | 'gone' | 'owner' | 'why' | 'last'

export function askClose(box: Box, all: Pieces, month: string, today: string): Stop | Closing {
  if (nextToClose(box, today) !== month || box.one('closing', month)?.state === 'asked') return 'turn'
  const stop = bankStop(box, month)
  if (stop) return stop
  const had = box.one('closing', month), { print, sums } = printOf(all, month, lastClosed(box)), by = box.me, at = Date.now()
  return box.put('closing', { id: month, state: 'asked', print, sums, by, at, steps: [...(had?.steps ?? []), { to: 'asked', by, at, print }] })
}
/** `yes`, or it goes back to whoever asked, with why. */
export function answerClose(box: Box, all: Pieces, month: string, yes: boolean, why = ''): Stop | Closing {
  const had = box.one('closing', month), by = box.me, at = Date.now(); if (had?.state !== 'asked') return 'gone'
  if (yes && had.by === by) return 'own'
  if (!yes && !why.trim() && had.by !== by) return 'why'
  const stop = yes && bankStop(box, month)
  if (stop) return stop
  if (yes && printOf(all, month, lastClosed(box)).print !== had.print) return 'print'
  return box.put('closing', { ...had, state: yes ? 'closed' : 'open', steps: [...had.steps, { to: yes ? 'closed' : 'back', by, at, print: had.print, ...(why.trim() ? { why: why.trim() } : {}) }] })
}
/** An owner opens the last closed month again, and says why. */
export function reopen(box: Box, month: string, why: string): Stop | Closing {
  const had = box.one('closing', month), by = box.me; if (had?.state !== 'closed') return 'gone'
  if (!isOwner(box.one('person', by))) return 'owner'
  if (!why.trim()) return 'why'
  if (lastClosed(box) !== month) return 'last'
  return box.put('closing', { ...had, state: 'open', steps: [...had.steps, { to: 'open', by, at: Date.now(), why: why.trim(), print: had.print }] })
}
