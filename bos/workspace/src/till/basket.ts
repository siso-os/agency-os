// origin: siso build. The sale somebody is ringing up, before it is one: lines, counts, prices and reductions. It has the id that the order will
// have, so however often "take" is pressed, and on however many tills a held sale is taken back, it is sold once.
import { newId, type Off, type Order, type OrderLine } from '../base/model.ts'
import { sumOf, type Sum } from '../order-rules/order.ts'

export interface Basket { id: string; lines: OrderLine[]; off?: Off; /** What `off` is, when their points bought it. */ gift?: Order['gift']; /** Promo code applied at the till (`goods-prices/promos.ts`). */ promo?: Order['promo']; note?: string; who?: string; row?: string; taxIn?: boolean; /** The number it will have, given out before it is sold: it stands in the code they pay with. */ number?: string; /** It was on hold. */ held?: true; claim?: string; discountReason?: string }
export const emptyBasket = (taxIn: boolean): Basket => ({ id: newId(), lines: [], ...(taxIn ? { taxIn } : {}) })
export const round3 = (n: number) => Math.round(n * 1000) / 1000
const alike = (a: OrderLine, z: OrderLine) => !a.pieces && !z.pieces && !a.off && !z.off && !a.note && !z.note && a.stock === z.stock && a.words === z.words && a.price === z.price && a.tax === z.tax && a.by === z.by
/** The same thing again is one more of it. What was weighed stands by itself: each has its own label. */
export function add(basket: Basket, line: OrderLine): Basket {
  // A piece with its own number is there once.
  if (line.pieces?.some((id) => basket.lines.some((one) => one.pieces?.includes(id)))) return basket
  const at = basket.lines.findIndex((one) => alike(one, line))
  if (!line.stock || at < 0 || !Number.isInteger(line.count) || !Number.isInteger(basket.lines[at]!.count)) return { ...basket, lines: [...basket.lines, line] }
  return { ...basket, lines: basket.lines.map((one, n) => (n === at ? { ...one, count: one.count + line.count } : one)) }
}
/** None of it, and the line is gone. */
export const change = (basket: Basket, id: string, part: Partial<Omit<OrderLine, 'id'>>): Basket => ({ ...basket, lines: basket.lines.flatMap((one) => { if (one.id !== id) return [one]; const next = tidied({ ...one, ...part }); return next.count > 0 ? [next] : [] }) })
const tidied = (one: OrderLine): OrderLine => { const { off, note, ...rest } = one; return { ...rest, ...(rest.pieces ? { count: Math.min(rest.count, rest.pieces.length) } : {}), ...(off && ('percent' in off ? Number(off.percent) > 0 : off.cents > 0) ? { off } : {}), ...(note?.trim() ? { note: note.trim() } : {}) } }
export const least = (basket: Basket, id: string): Basket => { const one = basket.lines.find((each) => each.id === id); return one ? change(basket, id, { count: one.count > (one.by ?? 1) && Number.isInteger(one.count) ? one.count - (one.by ?? 1) : 0 }) : basket }
export const totalOf = (basket: Pick<Basket, 'lines' | 'off' | 'taxIn'>): Sum => sumOf(basket)
/** "12 things": what is weighed counts as one. */
export const manyIn = (lines: OrderLine[]) => lines.reduce((n, one) => n + (Number.isInteger(one.count) ? one.count : 1), 0)
/** A sale that was on hold, back on the counter, with the number it was given then: the code they pay with says it. */
export const again = ({ id, number, claim, discountReason, lines, off, gift, promo, note, who, row, taxIn }: Order): Basket => ({ id, number, lines, held: true, ...(discountReason ? { discountReason } : {}), ...(claim ? { claim } : {}), ...(off ? { off } : {}), ...(gift ? { gift } : {}), ...(promo ? { promo } : {}), ...(note ? { note } : {}), ...(who ? { who } : {}), ...(row ? { row } : {}), ...(taxIn ? { taxIn } : {}) })
export const isHeld = (order: Order) => order.state === 'draft' && !!order.drawer
