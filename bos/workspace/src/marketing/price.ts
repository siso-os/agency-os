// origin: siso build. The price in a post is read twice: when somebody says yes to it, and once more when it goes out. If it is another one by then the
// post is held until somebody says yes to the new one. Pure: the server asks the same.
import type { House, Pitch } from '../base/model.ts'
import type { World } from '../base/line.ts'
import { goodAt } from '../till/goods.ts'
import { hasPrice, typedPrice } from './post.ts'

export type Price = NonNullable<Pitch['price']>
const houseOf = (here: World): House => here.one('house', 'house')!
/** What stands in place of the tag today. Nothing where no price is named, or the product is gone or has none. */
export function priceNow(here: World, one: Pick<Pitch, 'words' | 'good'>): Price | undefined { const cents = hasPrice(one.words) && one.good ? goodAt(here, one.good)?.price : undefined; return cents === undefined ? undefined : { cents, currency: houseOf(here).currency } }
const same = (a: Price | undefined, z: Price | undefined) => a?.cents === z?.cents && a?.currency === z?.currency
/** Why it does not go out as it is: what was agreed to, and what it costs now. */
export function heldBy(here: World, one: Pitch): { was: Price; now?: Price } | undefined {
  if (one.state !== 'yes' || !one.price || one.to.every((each) => each.state === 'out')) return undefined
  const now = priceNow(here, one); return same(one.price, now) ? undefined : { was: one.price, ...(now ? { now } : {}) }
}
/** A price somebody typed instead of the tag: nothing reads it again. Refused, unless the house only wants to be warned. */
export const typedIn = (here: World, words: string) => typedPrice(words, houseOf(here).currency)
/** True when a post carries a locked price, a `{price}` tag, or a hand-typed price amount (keeps price approval strict). */
export const hasMoneyInPitch = (here: World, one: Pick<Pitch, 'words' | 'price'>): boolean => Boolean(one.price || hasPrice(one.words) || typedIn(here, one.words))
export const refusesTyped = (here: World) => houseOf(here).posts?.typed !== 'warn'
/** What a yes has to carry: the price of this minute, no other. */
export const wrongYes = (here: World, one: Pitch): 'price' | 'typed' | undefined => (hasPrice(one.words) && (!one.price || !same(one.price, priceNow(here, one))) ? 'price' : refusesTyped(here) && typedIn(here, one.words) ? 'typed' : undefined)
