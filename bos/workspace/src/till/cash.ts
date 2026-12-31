// origin: siso build. Cash: what it is rounded to, which notes somebody is likely to hand over, and what a drawer full of them comes to. Whole
// cents, like every other amount here.
import { minorDigits } from '@siso-blocks/bos'

/** What notes and coins are worth, in the money itself, the largest first; `from`: the smallest that is a note. */
const MONEY: Record<string, { from: number; each: number[] }> = {
  EUR: { from: 5, each: [200, 100, 50, 20, 10, 5, 2, 1, .5, .2, .1, .05, .02, .01] }, GBP: { from: 5, each: [50, 20, 10, 5, 2, 1, .5, .2, .1, .05, .02, .01] }, USD: { from: 1, each: [100, 50, 20, 10, 5, 1, .25, .1, .05, .01] },
  AUD: { from: 5, each: [100, 50, 20, 10, 5, 2, 1, .5, .2, .1, .05] }, NZD: { from: 5, each: [100, 50, 20, 10, 5, 2, 1, .5, .2, .1] }, CAD: { from: 5, each: [100, 50, 20, 10, 5, 2, 1, .25, .1, .05] }, CHF: { from: 10, each: [1000, 200, 100, 50, 20, 10, 5, 2, 1, .5, .2, .1, .05] },
  VND: { from: 1000, each: [500_000, 200_000, 100_000, 50_000, 20_000, 10_000, 5000, 2000, 1000] }, JPY: { from: 1000, each: [10_000, 5000, 1000, 500, 100, 50, 10, 5, 1] }, INR: { from: 10, each: [500, 200, 100, 50, 20, 10, 5, 2, 1] }, THB: { from: 20, each: [1000, 500, 100, 50, 20, 10, 5, 2, 1] }, SGD: { from: 2, each: [100, 50, 10, 5, 2, 1, .5, .2, .1, .05] },
  SEK: { from: 20, each: [1000, 500, 200, 100, 50, 20, 10, 5, 2, 1] }, NOK: { from: 50, each: [1000, 500, 200, 100, 50, 20, 10, 5, 1] }, DKK: { from: 50, each: [1000, 500, 200, 100, 50, 20, 10, 5, 2, 1, .5] }, IDR: { from: 1000, each: [100_000, 50_000, 20_000, 10_000, 5000, 2000, 1000, 500, 200, 100] }, KRW: { from: 1000, each: [50_000, 10_000, 5000, 1000, 500, 100, 50, 10] },
}
/** Money we have no list of is counted in ones, twos and fives. */
const ANY = { from: 5, each: [500, 200, 100, 50, 20, 10, 5, 2, 1, .5, .2, .1, .05, .02, .01] }
const inCents = (currency: string) => { const size = 10 ** minorDigits(currency), { from, each } = MONEY[currency] ?? ANY; return { from: from * size, each: each.map((one) => Math.round(one * size)).filter((one) => one > 0) } }
/** Every note and coin, the largest first, in cents. Coins below the step a house rounds to are not in its drawer. */
export function notesOf(currency: string, step = 1): { cents: number; note: boolean }[] { const { from, each } = inCents(currency); return each.filter((one) => one >= step).map((cents) => ({ cents, note: cents >= from })) }

/** To the nearest coin there is. Half of one goes up. Uses BigInt so large safe integers never lose precision in `2 * amount`. */
export const roundTo = (amount: number, step = 1): number => {
  if (!(step > 1 && Number.isSafeInteger(step) && Number.isSafeInteger(amount))) return amount
  const a = BigInt(amount), s = BigInt(step), twoS = 2n * s, num = 2n * a + s
  const q = num >= 0n ? num / twoS : -((-num + twoS - 1n) / twoS)
  return Number(q * s)
}
/** What somebody is likely to hold out for it: the sum itself, then what the notes in a pocket come to. */
export function quickNotes(due: number, currency: string, most = 6): number[] {
  if (due <= 0) return []
  const { from, each } = inCents(currency), out = new Set<number>()
  // A note much smaller than the sum helps nobody: 46 is not paid in ones.
  for (const one of each) if (one >= from && one * 10 >= due) out.add(Math.ceil(due / one) * one)
  return [due, ...[...out].filter((one) => one > due).sort((a, z) => a - z)].slice(0, most)
}
/** So many of each, by what one is worth in cents. */
export const countNotes = (notes: Record<string, number>): number => Object.entries(notes).reduce((sum, [cents, n]) => sum + Number(cents) * (Number.isSafeInteger(n) && n > 0 ? n : 0), 0)
