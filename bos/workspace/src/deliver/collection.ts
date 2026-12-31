// Checkout already added delivery to the order. Deposits reduce the goods still due first.
import type { World } from '../base/line.ts'
import type { Order } from '../base/model.ts'
import { sumOf, worthOf } from '../order-rules/order.ts'
import { tillOf } from '../order-rules/pay.ts'
import { codDue } from '../shop-rules/index.ts'
import type { FreeShip, FreeShipReason } from './kinds.ts'
import { mayAsk, type No } from './parcel.ts'

export function collection(order: Order, owes: number, asked?: number): { cod: number; buyerFee: number; stop?: No } {
  const web = order.placed
  if (!web) {
    const cod = asked ?? 0, stop = mayAsk(cod, owes)
    return { cod, buyerFee: 0, ...(stop ? { stop } : {}) }
  }
  const door = web.pay === 'delivery', buyerFee = door && web.buyerFee !== undefined ? web.buyerFee : 0
  const cod = door ? owes : 0
  if (!Number.isSafeInteger(buyerFee) || buyerFee < 0 || !Number.isSafeInteger(owes) || owes < 0 || (door && owes <= buyerFee) || (asked !== undefined && asked !== cod))
    return { cod, buyerFee, stop: 'shipping' }
  if (door) {
    const worth = worthOf(order), goods = worth - buyerFee, deposit = worth - owes
    try {
      if (codDue(BigInt(goods), BigInt(deposit), BigInt(buyerFee)) !== BigInt(cod)) return { cod, buyerFee, stop: 'shipping' }
    } catch { return { cod, buyerFee, stop: 'shipping' } }
  }
  return { cod, buyerFee }
}

export interface DeliverySuggestion { free: boolean; reason: FreeShipReason; threshold?: number; goodsTotal: number }

/** Suggest free delivery based on house settings: web order paid online in full, or goods total at/above configured threshold. */
export function deliverySuggestion(world: Pick<World, 'all' | 'one'>, order: Order): DeliverySuggestion {
  const policy = world.one('house', 'house')?.deliveryFree
  const goodsTotal = Math.max(0, sumOf(order).all - (order.placed?.buyerFee ?? 0))
  const owes = tillOf(world).order(order).owes
  if (policy?.webPaidOnline && order.placed && order.placed.pay !== 'delivery' && owes === 0) {
    return { free: true, reason: 'web_paid_online', goodsTotal }
  }
  if (policy?.over !== undefined && Number.isSafeInteger(policy.over) && policy.over > 0 && goodsTotal >= policy.over) {
    return { free: true, reason: 'over_amount', threshold: policy.over, goodsTotal }
  }
  return { free: false, reason: 'none', ...(policy?.over ? { threshold: policy.over } : {}), goodsTotal }
}

/** Validate recorded `freeShip` on parcel creation: suggestion must match server truth, and any override must carry actor & reason. */
export function wrongFreeShip(world: Pick<World, 'all' | 'one'>, order: Order, freeShip: FreeShip | undefined, me: string): 'fixed' | 'name' | 'unfilled' | undefined {
  if (!freeShip) return undefined
  const expected = deliverySuggestion(world, order)
  if (freeShip.suggested !== expected.free || freeShip.reason !== expected.reason) return 'fixed'
  if (freeShip.free !== freeShip.suggested) {
    if (!freeShip.override) return 'unfilled'
    if (freeShip.override.by !== me) return 'name'
    if (typeof freeShip.override.why !== 'string' || !freeShip.override.why.trim() || typeof freeShip.override.at !== 'number') return 'unfilled'
  } else if (freeShip.override) {
    return 'fixed'
  }
  return undefined
}
