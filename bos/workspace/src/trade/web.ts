// origin: siso build. The web shop as a customer who buys all year sees it once they are in on their own page: the same goods, at what they pay. Pure.
import type { Goods, Product, Variant } from '../shop/goods.ts'
import { canBuy } from '../shop/goods.ts'
import { priceFor, type Here } from './price.ts'

const kept = new WeakMap<Goods, Map<string, Goods>>()
/** Worked out once for each of them, until the store changes and there are other goods. */
export function theirGoods(here: Here, row: string, goods: Goods): Goods {
  const all = kept.get(goods) ?? new Map<string, Goods>(), had = all.get(row); if (had) return had
  const made = atPrices(goods, (id) => priceFor(here, row, id))
  all.set(row, made); kept.set(goods, all); return made
}
/** The same goods at other prices. Where none is said, the usual one stays. */
export function atPrices(goods: Goods, priceOf: (id: string) => number | undefined): Goods {
  const variant = (one: Variant): Variant => { const price = one.price === null ? undefined : priceOf(one.id); return price === undefined || price === one.price ? one : { ...one, price, was: one.price! > price ? Math.max(one.was ?? 0, one.price!) : null } }
  const products = goods.products.map((one): Product => { const variants = one.variants.map(variant), best = variants.filter(canBuy).sort((a, z) => a.price! - z.price!)[0] ?? variants[0]; return { ...one, variants, price: best?.price ?? null, was: best?.was ?? null } })
  return { ...goods, products, byId: new Map(products.map((one) => [one.id, one])), of: new Map(products.flatMap((one) => one.variants.map((each) => [each.id, one] as const))) }
}
