// origin: siso build. Pure order-line sum maths, without order lifecycle or return rules.
import { parseDecimal, safeInt, splitLargestRemainder } from '@siso-blocks/bos'
import type { Off, OrderLine } from './model.ts'

/** Half a cent goes up. */
export const half = (num: bigint, den: bigint) => (num * 2n + den) / (den * 2n)
/** An amount times a figure as it was typed ("2.5"), `per` 100 for a percentage. */
const times = (amount: number, by: string, per = 1n) => { const { value, scale } = parseDecimal(by); return safeInt(half(BigInt(amount) * value, scale * per)) }
/** "20", "20.0" and " 20 %" are one rate. What is no figure, or less than nothing, is 0. */
export function rateOf(said: string | undefined): string {
  const text = (said ?? '').replace(/[%\s]/g, '').replace(',', '.')
  return /^\d{1,7}(\.\d{1,6})?$/.test(text) ? text.replace(/^0+(?=\d)/, '').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '') : '0'
}
const countOf = (n: number) => (Number.isFinite(n) && n > 0 ? String(Number(n.toFixed(6))) : '0'), whole = (n: number) => (Number.isFinite(n) && n > 0 ? Math.round(n) : 0)
/** What is taken off an amount: never more than all of it. */
export const cutOf = (amount: number, off: Off | undefined): number => (!off ? 0 : Math.min(amount, 'percent' in off ? times(amount, rateOf(off.percent), 100n) : whole(off.cents)))
/** Gives an amount out by weight. With nothing to weigh there is nothing to give out. */
const spread = (amount: number, weights: number[]) => (amount && weights.some((one) => one > 0) ? splitLargestRemainder(amount, weights) : weights.map(() => 0))

export interface LineSum { id: string; /** How many times the price. */ full: number; /** Its own discount, and its part of the one on everything. */ cut: number; share: number; net: number; tax: number; all: number }
export interface Sum { lines: LineSum[]; full: number; off: number; net: number; tax: number; all: number; /** One entry for each tax rate, the highest first. */ rates: { rate: string; net: number; tax: number }[] }
type Priced = Pick<OrderLine, 'id' | 'count' | 'price' | 'off' | 'tax'>
export function sumOf({ lines, off, taxIn }: { lines: Priced[]; off?: Off; taxIn?: boolean }): Sum {
  const own = lines.map((one) => { const full = times(whole(one.price), countOf(one.count)); return { id: one.id, rate: rateOf(one.tax), full, cut: cutOf(full, one.off) } })
  const worth = own.map((one) => one.full - one.cut), shares = spread(cutOf(add(worth), off), worth), left = worth.map((one, n) => one - shares[n]!), tax = lines.map(() => 0)
  const rates = [...new Set(own.map((one) => one.rate))].sort((a, z) => Number(z) - Number(a)).map((rate) => {
    const at = own.flatMap((one, n) => (one.rate === rate ? [n] : [])), base = add(at.map((n) => left[n]!)), { value, scale } = parseDecimal(rate), all = safeInt(half(BigInt(base) * value, taxIn ? 100n * scale + value : 100n * scale))
    spread(all, at.map((n) => left[n]!)).forEach((part, k) => { tax[at[k]!] = part })
    return { rate, net: taxIn ? base - all : base, tax: all }
  })
  const sums = own.map(({ id, full, cut }, n): LineSum => ({ id, full, cut, share: shares[n]!, net: left[n]! - (taxIn ? tax[n]! : 0), tax: tax[n]!, all: left[n]! + (taxIn ? 0 : tax[n]!) }))
  return { lines: sums, full: add(own.map((one) => one.full)), off: add(sums.map((one) => one.cut + one.share)), net: add(sums.map((one) => one.net)), tax: add(tax), all: add(sums.map((one) => one.all)), rates }
}
export const add = (list: number[]) => safeInt(list.reduce((n, one) => n + BigInt(one), 0n))
