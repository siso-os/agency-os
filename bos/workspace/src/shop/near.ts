// origin: siso build. Which parts of a thing are seen close on its page, and on which of its photos. Nothing is drawn here.
import type { Product } from './goods.ts'
import type { Close } from './settings.ts'

/** So many parts at most: the stylesheet has a way to each. */
export const MOST_CLOSE = 5
export interface Nearby { parts: Close[]; photo: string; /** Which of its options the pictures are of, where it has more than one. */ label: string }
/** Those of the option somebody chose, or of the first that has any. One picture alone is no walk round a thing. */
export function nearOf(close: Record<string, Close[]> | undefined, product: Product, chosen?: string): Nearby | null {
  const all = product.variants.filter((one) => (close?.[one.id]?.filter((part) => part.pic).length ?? 0) > 1 && product.photos[one.photoAt]), one = all.find((each) => each.id === chosen) ?? all[0]
  return one ? { parts: close![one.id]!.filter((part) => part.pic).slice(0, MOST_CLOSE), photo: product.photos[one.photoAt]!, label: product.variants.length > 1 ? one.label : '' } : null
}
