// origin: siso build. Where asking for a lower price stands on one order, for its page: whether it may be asked, waits, was agreed to, refused or overtaken.
import type { Box, Saving } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import type { Order } from '../base/model.ts'
import { askDoor, type DoorSaid } from '../base/ask-door.ts'
import { priceMessage, priceStop, type PriceStop } from '../order-rules/api.ts'
import type { PriceException } from './kinds.ts'
import { askedOf, covers, lastAsked, lowYes, priceExceptionEnabled, stillAsked } from './price-exception.ts'

/** What an owner may let through. Too few on the shelf, or a cost nobody wrote down, is not a matter of the price. */
const PRICE: PriceStop[] = ['price', 'limit', 'loss', 'unknown', 'floor']
export type LowState = { is: 'none' } | { is: 'used'; by: string; why: string } | { is: 'waits' | 'yes' | 'no' | 'changed'; one: PriceException } | { is: 'stopped' | 'quiet' }
/** Whoever may not see costs learns only from the book that a price is too low, once they press. */
export const saidLow = (box: Box, saving: Saving): boolean => saving.state === 'refused' && PRICE.some((why) => priceMessage(box, why) === saving.why)
export function lowState(box: Box, order: Order, refused: boolean): LowState {
  if (order.state !== 'draft') { const yes = lowYes(box, order); return yes ? { is: 'used', ...yes } : { is: 'none' } }
  // A quote that went out has its own yes, on its own page.
  if (!priceExceptionEnabled(box) || order.quote?.versions?.length || !order.lines.some((line) => line.stock)) return { is: 'none' }
  const one = lastAsked(box, order.id)
  if (one && stillAsked(box, one)) return { is: 'waits', one }
  // An owner sells at any price they like, so there is nobody for them to ask.
  if (isOwner(box.one('person', box.me))) return { is: 'none' }
  if (one) return { is: !covers(one, order) || one.state === 'pending' ? 'changed' : one.state === 'refused' ? 'no' : 'yes', one }
  const stop = priceStop(box, order, box.me, 'preview')
  return { is: refused || (stop && PRICE.includes(stop)) ? 'stopped' : 'quiet' }
}
/** The prices as an owner will see them: each line, and all of them together. */
export const lowPrices = (order: Order) => { const lines = askedOf(order); return { lines, all: lines.reduce((n, one) => n + one.price, 0) } }
export function askLow(box: Box, id: string, order: string, reason: string): Promise<DoorSaid> {
  const body = { action: 'request', id, order, reason }, door = box.source.orderLowPrice
  return askDoor(box, { path: '/modules/orders/price-exception', body, ...(door ? { door: () => door(body) } : {}), rules: async () => (await import('./requests.ts')).requests })
}
