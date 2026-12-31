// origin: siso build. The old one as it is typed, at the till and on an order: which of the list, its state and what it is worth, and how it is asked of the book.
import { askDoor, type DoorSaid } from '../base/ask-door.ts'
import type { Box } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import type { Order } from '../base/model.ts'
import type { TradeIn, TradeInKind } from './kinds.ts'
import { isTaken, mayUndo, owesNow, remainingOrderBalance, tradeInCatalogOf } from './trade-in.ts'

/** What came over the counter: one of the list, or for an owner anything at all. */
export interface OldOne { kind: string; what: string; worth: number }
export const NOTHING: OldOne = { kind: '', what: '', worth: 0 }
export const OTHER = 'other'
export const kindOfOld = (one: OldOne, list: readonly TradeInKind[]) => list.find((each) => each.id === one.kind)
/** What it stands as in the book: the name on the list with its state, or what was typed. */
export const oldWords = (one: OldOne, list: readonly TradeInKind[]): string => [kindOfOld(one, list)?.name, one.what.trim()].filter(Boolean).join(', ')
/** Something is chosen or typed, and it is not yet all there. */
export const oldLacks = (one: OldOne, list: readonly TradeInKind[]): boolean => (!!one.kind || !!one.what.trim() || one.worth > 0) && (!oldWords(one, list) || !one.worth)
/** What may be picked: the sums on the list are in the money of the house, so on an order in another there is nothing to pick. */
export const oldList = (box: Box, currency: string): TradeInKind[] => (currency === box.one('house', 'house')?.currency ? tradeInCatalogOf(box).filter((one) => one.active) : [])
/** Something more can be taken in for this order, by whoever looks at it. */
export const mayTakeIn = (box: Box, order: Order): boolean => order.state !== 'cancelled' && !order.market && order.lines.length > 0 && remainingOrderBalance(box, order) > 0 && (isOwner(box.one('person', box.me)) || oldList(box, order.currency).length > 0)
/** What is owed now and once this one is in, what is promised already, and whether there is still room for it. */
export function oldLeaves(box: Box, order: Order, worth: number): { now: number; after: number; coming: number; over: boolean } {
  const now = owesNow(box, order), room = remainingOrderBalance(box, order)
  return { now, after: Math.max(0, now - worth), coming: now - room, over: worth > room }
}
/** What can be done with one that was taken in: it came, it goes back because the sale is off, or it comes off because it was wrong. */
export function oldDoes(box: Box, one: TradeIn, order: Order): { here: boolean; back: boolean; off: boolean } {
  const me = box.one('person', box.me), called = order.state === 'cancelled', back = one.state === 'received' && called
  return { here: one.state === 'waiting' && !called, back, off: isTaken(one) && !back && !!me && mayUndo(box, me, one) }
}
export function sayOld(box: Box, body: Record<string, unknown>): Promise<DoorSaid> {
  const door = box.source.tradeIn
  return askDoor(box, { path: '/modules/till/trade-in', body, ...(door ? { door: () => door(body) } : {}), rules: async () => (await import('./requests.ts')).requests })
}
