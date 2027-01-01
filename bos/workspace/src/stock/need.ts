// origin: a partner's reorder sums, taken over as code and set on the box. When to order a thing and how many, from how fast it sells and how long the
// goods take to come. Pure: numbers in, numbers out. Below enough days of selling it says how much is known so far, and never guesses.

/** The last so many days are looked at. */
export const WINDOW = 30
/** Fewer days on the shelf, or fewer days with a sale, say nothing about how fast it goes. */
export const ENOUGH = { days: 14, sold: 3 }
/** So sure that it does not run out while the goods are on their way. */
export const SURE = 0.95
/** One order lasts so many days beyond the line. */
export const LASTS = 30
/** Nothing sold for so long, and some still here: no more of it. */
export const STILL = 60

/** How many spreads above the usual hold a share `p` of all days (Acklam's approximation of the normal curve, off by less than 1.2e-9). */
export function zOf(p: number): number {
  if (!(p > 0 && p < 1)) throw new RangeError('A share is between 0 and 1')
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239], b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1, 1]
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783], d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416, 1], edge = 0.02425
  const along = (of: number[], x: number) => of.reduce((n, one) => n * x + one, 0)
  if (p > 1 - edge) return -zOf(1 - p)
  if (p < edge) { const q = Math.sqrt(-2 * Math.log(p)); return along(c, q) / along(d, q) }
  const q = p - 0.5; return (along(a, q * q) * q) / along(b, q * q)
}
/** How far a day is from the usual one. `sold`: the days with a sale. Every other day it lay here counts as none; one day alone has no spread. */
export function spreadOf(sold: readonly number[], days: number): number {
  const n = Math.max(days, sold.length); if (n < 2) return 0
  const usual = sold.reduce((sum, one) => sum + one, 0) / n
  return Math.sqrt((sold.reduce((sum, one) => sum + (one - usual) ** 2, 0) + (n - sold.length) * usual * usual) / (n - 1))
}
/** What is kept back for a busy week while the goods are on their way. */
export const cushionOf = (spread: number, lead: number, sure = SURE) => Math.max(0, zOf(sure) * spread * Math.sqrt(lead))
/** What the supplier sells: at least their smallest order, then whole boxes. */
export function whole(need: number, pack?: number, least?: number): number {
  if (!(need > 0)) return 0
  const n = Math.max(Math.ceil(need - 1e-9), least ?? 0)
  return pack && pack > 1 ? Math.ceil(n / pack - 1e-9) * pack : n
}

export interface Known {
  /** How many went on each day with a sale, and on how many days it was here to be sold. */
  sold: readonly number[]; days: number
  /** Days from the order to the goods. */
  lead: number
  /** Here and on its way, less what is promised. */
  have: number
  /** Sold and handed over before any came, and not on its way: the customer has paid for it, so it is ordered however little is known. */
  owed?: number
  /** What somebody set: order at, a full shelf, how many in a box, the fewest they sell. */
  low?: number; full?: number; pack?: number; least?: number
}
export interface Need {
  /** How many go in a day, when enough is known. */
  rate?: number; cushion?: number
  /** At so many it is time, and the order fills up to so many. */
  line?: number; upTo?: number
  /** It is time. */
  due: boolean; /** How many to order, as they sell it. Nothing before it is time. */ n: number
}
export function needOf({ sold, days, lead, have, owed = 0, low, full, pack, least }: Known): Need {
  if (days < ENOUGH.days || sold.length < ENOUGH.sold) {
    // Too early to say. What somebody set as the line still holds: that is their word, no guess.
    if (low === undefined) return { due: owed > 0, n: owed > 0 ? whole(owed, pack, least) : 0 }
    const upTo = full ?? Math.max(low * 2, 1), due = have <= low
    return { line: low, upTo, due, n: due ? whole(upTo - have, pack, least) : 0 }
  }
  const rate = sold.reduce((sum, one) => sum + one, 0) / days, cushion = cushionOf(spreadOf(sold, days), lead), line = Math.max(rate * lead + cushion, low ?? 0), upTo = Math.max(full ?? line + rate * LASTS, line), due = have <= line
  return { rate, cushion, line, upTo, due, n: due ? whole(upTo - have, pack, least) : 0 }
}
