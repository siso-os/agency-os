// origin: siso build. By which way an order came in, and who sold it. It knows nothing but the order, so the rights may ask without loading the order rules.
import type { Order, OrderFrom } from './model.ts'

export type Channel = 'shop' | OrderFrom | 'direct'
export const CHANNELS: Channel[] = ['shop', 'chat', 'web', 'market', 'trade', 'direct']
export const KNOWN_CHANNELS = new Set<string>(CHANNELS)
export const channelOf = (one: Pick<Order, 'drawer' | 'from' | 'placed' | 'channel'>): Channel => {
  const explicit = one.channel?.trim()
  if (explicit && KNOWN_CHANNELS.has(explicit)) return explicit as Channel
  return one.from ?? (one.placed ? 'web' : one.drawer ? 'shop' : 'direct')
}
/** Full sales channel string (preserves custom channels like wholesale/phone as well as built-in Channel values). */
export const salesChannelOf = (one: Pick<Order, 'drawer' | 'from' | 'placed' | 'channel'>): string => one.channel?.trim() || channelOf(one)
/** Seller attributed to an order (`seller ?? whose ?? by`). */
export const sellerOf = (one: Pick<Order, 'seller' | 'whose' | 'by'>): string => one.seller?.trim() || one.whose || one.by
