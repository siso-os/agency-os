// origin: a partner's live selling, its rules for claims, set on the box: who wrote first is served first, one open order for each buyer, its goods kept
// for so many minutes, and what nobody paid goes back. An order is an ordinary one; only its evening says until when it waits.
import type { Box } from '../base/box.ts'
import { newId, type Evening, type LiveWord, type Order, type OrderLine, type Shown } from '../base/model.ts'
import { samePhone } from '../base/phones.ts'
import { whoHas } from '../customers/who.ts'
import { bring } from '../order-rules/acts.ts'
import { newOrder } from '../order-rules/new.ts'
import { sumOf } from '../order-rules/order.ts'
import { tillOf, type Pot, type Till } from '../order-rules/pay.ts'
import { newKey } from '../doors/keys.ts'
import { goodAt, lineFor } from '../till/goods.ts'
import { byHand, isSettled } from './look.ts'
import { phoneIn, readWord, type Come } from './read.ts'

export { isByHand, isSettled, toLook } from './look.ts'

// An evening snapshots both limits when created. Existing reservations do not follow later changes.
export const MINUTES = 30
export const MOST = 10
declare module '../base/kind.ts' { interface HouseFields { liveSale?: { minutes?: number; most?: number } } }
const called = (who: string) => who.normalize('NFKC').trim().toLowerCase()
/** It waits for its money: nothing of it was paid, and it still stands. */
export const isOpen = (order: Order, pot: Pick<Pot, 'paid'>): boolean => order.state === 'confirmed' && pot.paid <= 0
export const ordersOf = (all: readonly Order[], evening: string): Order[] => all.filter((one) => one.evening?.id === evening)

/** So many of one thing at that evening's price: what is less than the table says stands as taken off, so that everybody sees it was. */
export function linePriced(line: OrderLine, show: Pick<Shown, 'price'>, count: number): OrderLine { const { off: _off, ...rest } = line, less = show.price === undefined ? 0 : line.price - show.price; return { ...rest, count, ...(less > 0 ? { off: { cents: Math.round(less * count) } } : {}) } }
/** What is claimed of each thing and stands, by the id it is shown under. */
export function claimed(all: readonly Order[], evening: string): Map<string, number> { const out = new Map<string, number>(); for (const order of ordersOf(all, evening)) if (order.state !== 'cancelled') for (const line of order.lines) out.set(line.id, (out.get(line.id) ?? 0) + line.count); return out }

export interface Taken { /** Comments that were not there yet. */ fresh: number; again: number; claims: number; missed: number; cancels: number; asks: number }
/** Reads the comments in the order they were written, and does what each says. One that was read before changes nothing. */
export function take(box: Box, id: string, comes: readonly Come[], now = Date.now()): Taken {
  const out: Taken = { fresh: 0, again: 0, claims: 0, missed: 0, cancels: 0, asks: 0 }, evening = box.one('evening', id)
  if (!evening || evening.state !== 'on') return out
  const had = new Set(evening.said.map((one) => one.id)), codes = evening.shows.map((one) => one.code), till = tillOf(box), said: LiveWord[] = []
  const open = new Map(ordersOf(box.all('order'), id).filter((one) => isOpen(one, till.order(one))).map((one) => [called(one.who), one.id])), phones = new Map(evening.said.flatMap((one) => { const { phone } = phoneIn(one.words); return phone ? [[called(one.who), phone] as const] : [] })), stands = claimed(box.all('order'), id)
  box.together(() => {
    for (const come of comes) {
      const who = come.who.trim(), name = come.id ?? newId(); if (!who || !come.words.trim()) continue
      if (had.has(name)) { out.again += 1; continue }
      had.add(name); out.fresh += 1
      const { is, parts, phone } = readWord(come.words, codes, evening), key = called(who), got: NonNullable<LiveWord['got']> = []
      if (phone) phones.set(key, phone)
      if (is === 'claim') for (const { code, n } of parts) {
        const show = evening.shows.find((one) => one.code === code)!, good = goodAt(box, show.good)
        if (!good || (good.price === undefined && show.price === undefined)) { got.push({ show: show.id, n, no: 'price' }); out.missed += 1; continue }
        const there = Math.max(0, good.left ?? Infinity), may = Math.max(0, show.most === undefined ? Infinity : show.most - (stands.get(show.id) ?? 0)), served = Math.min(n, Math.floor(there), may)
        if (served) { const order = add(box, evening, open.get(key), who, show, served, now); open.set(key, order); stands.set(show.id, (stands.get(show.id) ?? 0) + served); got.push({ show: show.id, n: served, order }); out.claims += 1 }
        if (served < n) { got.push({ show: show.id, n: n - served, no: may < there ? 'most' : 'gone' }); out.missed += 1 }
      }
      else if (is === 'cancel') for (const { code } of parts) {
        const show = evening.shows.find((one) => one.code === code)!, order = open.get(key), n = order ? drop(box, order, show.id) : 0
        if (order && n) { got.push({ show: show.id, n: -n, order }); stands.set(show.id, Math.max(0, (stands.get(show.id) ?? 0) - n)); out.cancels += 1; if (box.one('order', order)?.state === 'cancelled') open.delete(key) }
      }
      if (is === 'asks' || is === 'much' || (is === 'cancel' && !got.length)) out.asks += 1
      const theirs = open.get(key), number = phones.get(key); if (theirs && number) reach(box, theirs, number)
      said.push({ id: name, who, words: come.words.trim(), at: come.at ?? now, is, ...(got.length ? { got } : {}) })
    }
    if (said.length) box.patch('evening', id, { said: [...evening.said, ...said] })
  })
  return out
}
function add(box: Box, evening: Evening, open: string | undefined, who: string, show: Shown, n: number, now: number): string {
  const good = goodAt(box, show.good)!, had = box.one('order', open), until = evening.minutes ? { until: now + evening.minutes * 60_000 } : {}, line = had?.lines.find((one) => one.id === show.id), fresh = { ...lineFor(good, n, good.price ?? show.price), id: show.id }
  if (!had) {
    const order = newOrder(box, { who, lines: [linePriced(fresh, show, n)], taxIn: box.one('house', 'house')!.till?.taxIn !== false, currency: box.one('house', 'house')!.currency, from: 'chat', web: { key: newKey(), by: box.me, at: now }, evening: { id: evening.id, ...until }, at: now })
    box.put('order', order); bring(box, order.id, 'confirmed'); return order.id
  }
  relined(box, had.id, line ? had.lines.map((one) => (one.id === show.id ? linePriced(one, show, one.count + n) : one)) : [...had.lines, linePriced(fresh, show, n)], { id: evening.id, ...until })
  return had.id
}
/** What stands is fixed, so it is a draft for a moment, and its goods are kept anew. */
function relined(box: Box, id: string, lines: OrderLine[], evening: NonNullable<Order['evening']>): void { bring(box, id, 'draft'); box.patch('order', id, { lines, evening }); bring(box, id, 'confirmed') }
/** They do not want it after all. Without its last thing the order is off. Gives how many went back. */
function drop(box: Box, id: string, show: string): number {
  const order = box.one('order', id), line = order?.lines.find((one) => one.id === show); if (!order || !line) return 0
  if (order.lines.length === 1) { bring(box, id, 'cancelled'); return line.count }
  const { told: _told, ...evening } = order.evening!; relined(box, id, order.lines.filter((one) => one !== line), evening)
  return line.count
}
/** Their number stands on the order for whoever brings it, and leads to their page where we know it. */
function reach(box: Box, id: string, phone: string): void {
  const order = box.one('order', id)!, row = order.row ? undefined : whoHas(box, phone)?.id
  if ((order.note ?? '').split('\n').some((one) => samePhone(one, phone)) && !row) return
  box.patch('order', id, { ...(row ? { row } : {}), note: [...(order.note ? [order.note] : []), ...((order.note ?? '').split('\n').some((one) => samePhone(one, phone)) ? [] : [phone])].join('\n') })
}

/** What a person made of a comment that was left to them: so many of a thing for whoever wrote it, past the most for one comment, or nothing more to do. */
export function settle(box: Box, id: string, word: string, give?: { show: string; n: number }, now = Date.now()): NonNullable<LiveWord['got']> {
  const evening = box.one('evening', id), was = evening?.said.find((one) => one.id === word), show = evening?.shows.find((one) => one.id === give?.show); if (!evening || !was || isSettled(evening, word)) return []
  const got: NonNullable<LiveWord['got']> = []
  box.together(() => {
    if (give && show && give.n > 0) {
      const good = goodAt(box, show.good), till = tillOf(box), mine = ordersOf(box.all('order'), id).find((one) => called(one.who) === called(was.who) && isOpen(one, till.order(one))), priced = !!good && (good.price ?? show.price) !== undefined, n = priced ? Math.min(give.n, Math.floor(Math.max(0, good!.left ?? Infinity))) : 0
      if (n) got.push({ show: show.id, n, order: add(box, evening, mine?.id, was.who, show, n, now) })
      if (n < give.n) got.push({ show: show.id, n: give.n - n, no: priced ? 'gone' : 'price' })
      if (!n) return
    }
    box.patch('evening', id, { said: [...evening.said, { id: byHand(word), who: was.who, words: was.words, at: now, is: got.length ? 'claim' : 'other', ...(got.length ? { got } : {}) }] })
  })
  return got
}
/** What waited too long goes back on the shelf. Gives how many orders that were. Something paid in part is for a person to look at. */
export function lapse(box: Box, now = Date.now(), evening?: string): number {
  const due = box.all('order').filter((one) => one.evening?.until !== undefined && one.evening.until <= now && one.state === 'confirmed' && (!evening || one.evening.id === evening)); if (!due.length) return 0
  const till = tillOf(box), vi = box.one('house', 'house')?.lang === 'vi'
  return due.filter((one) => isOpen(one, till.order(one)) && !bring(box, one.id, 'cancelled', vi ? 'Chưa thanh toán đúng hẹn' : 'Not paid in time')).length
}
/** So many more minutes, from now or from when it would be over, whichever is later. */
export function longer(box: Box, id: string, minutes: number, now = Date.now()): void { const order = box.one('order', id); if (order?.evening && order.state === 'confirmed') box.patch('order', id, { evening: { ...order.evening, until: Math.max(now, order.evening.until ?? now) + minutes * 60_000 } }) }

export type BuyerIs = 'paid' | 'part' | 'waits' | 'late' | 'back'
export interface BuyerRow { order: Order; is: BuyerIs; all: number; owes: number }
export function buyersOf(all: readonly Order[], till: Pick<Till, 'order'>, evening: string, now: number): BuyerRow[] {
  const rank: Record<BuyerIs, number> = { late: 0, part: 1, waits: 1, paid: 2, back: 3 }
  return ordersOf(all, evening).map((order): BuyerRow => { const pot = till.order(order), worth = sumOf(order).all; return { order, all: worth, owes: pot.owes, is: order.state === 'cancelled' ? 'back' : pot.owes <= 0 ? 'paid' : pot.paid > 0 ? 'part' : order.state === 'confirmed' && (order.evening?.until ?? Infinity) <= now ? 'late' : 'waits' } })
    .sort((a, z) => rank[a.is] - rank[z.is] || (a.order.evening?.until ?? 0) - (z.order.evening?.until ?? 0) || a.order.at - z.order.at)
}
/** Can this evening begin? Something is shown, each has its own code and is still there. */
export type NotYet = 'empty' | 'twice' | 'gone'
export function wrongEvening(box: Box, { shows }: Pick<Evening, 'shows'>): NotYet | undefined { return !shows.length ? 'empty' : new Set(shows.map((one) => one.code)).size !== shows.length ? 'twice' : shows.some((one) => !box.one('row', one.good) || box.one('row', one.good)!.bin) ? 'gone' : undefined }
