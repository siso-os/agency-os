// origin: a partner's buying, taken over as code and set on the box. What a purchase comes to, the one place it is worked out: the page shows it as it
// is typed and the same figures are kept. Whole cents and hundredths of a percent from end to end; no React here.
//
//   line = how many × price − percent off − amount off          purchase = lines − off all of it + other costs + tax
//
// The percent of a line rounds half up to a whole cent, once a line and never once a piece.
import type { Buy, BuyLine, BuyTop } from '../base/model.ts'

export const MOST_OFF = 10_000
/** A percentage as typed ("5", "5,5", "12.25") in hundredths of one. Nothing is 0; below 0, over 100 or with three decimals is no percentage. */
export function hundredths(typed: string | number | null | undefined): number | null {
  if (typed === null || typed === undefined) return 0
  const text = String(typed).trim().replace(',', '.'); if (text === '') return 0
  const found = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(text); if (!found) return null
  const all = Number(found[1]) * 100 + Number((found[2] ?? '').padEnd(2, '0'))
  return all <= MOST_OFF ? all : null
}
/** How many is kept to a thousandth, so a kilo and a half counts as well as a box. */
const thousandths = (count: number) => BigInt(Math.round(count * 1000))
const half = (x: bigint, by: bigint) => Number((x + by / 2n) / by)
type Priced = Pick<BuyLine, 'count' | 'price' | 'percent' | 'off'>
/** What so many cost before anything comes off. */
export const gross = (line: Priced): number => half(thousandths(line.count) * BigInt(line.price ?? 0), 1000n)
export const percentOff = (line: Priced): number => half(BigInt(gross(line)) * BigInt(line.percent ?? 0), 10_000n)
/** What a line comes to. `null`: no price yet. More off than it costs is a mistake, and said as one. */
export function lineSum(line: Priced): number | null {
  if (line.price === undefined) return null
  const sum = gross(line) - percentOff(line) - (line.off ?? 0)
  if (sum < 0) throw new RangeError(`More is taken off (${line.off}) than the line comes to`)
  return sum
}
const safe = (line: Priced) => { try { return lineSum(line) ?? 0 } catch { return 0 } }
export interface Sum { /** How many pieces. */ many: number; goods: number; all: number }
export function sumOf(buy: Pick<Buy, 'lines' | 'off' | 'extra' | 'vat'>): Sum {
  const goods = buy.lines.reduce((n, one) => n + safe(one), 0)
  return { many: Math.round(buy.lines.reduce((n, one) => n + one.count, 0) * 1000) / 1000, goods, all: goods - (buy.off ?? 0) + (buy.extra ?? 0) + (buy.vat ?? 0) }
}
/** Shares a sum out by weights, to the last cent: each its floor, and the cents that are left go to those that lost most by it. Nothing to go by is no way to share. */
export function share(total: number, weights: readonly number[]): number[] | undefined {
  if (!total) return weights.map(() => 0)
  if (weights.some((one) => !Number.isFinite(one) || one < 0)) return undefined
  const all = weights.map((one) => BigInt(Math.round(one * 10_000))), whole = all.reduce((n, one) => n + one, 0n); if (!whole) return undefined
  const sum = BigInt(Math.abs(total)), sign = Math.sign(total), parts = all.map((one) => (sum * one) / whole), lost = all.map((one, n) => ({ n, rest: (sum * one) % whole })).sort((a, z) => (a.rest === z.rest ? a.n - z.n : a.rest > z.rest ? -1 : 1))
  let left = sum - parts.reduce((n, one) => n + one, 0n); for (const { n } of lost) { if (!left) break; parts[n]! += 1n; left -= 1n }
  return parts.map((one) => Number(one) * sign)
}
/** What each line counts for. Nothing: a line does not say what one of it weighs, and that is never guessed. */
export const weightsFor = (lines: readonly BuyLine[], by: BuyTop['by']): number[] | undefined => (by === 'weight' ? (lines.some((one) => one.kg === undefined) ? undefined : lines.map((one) => one.kg! * one.count)) : lines.map((one) => (by === 'value' ? safe(one) : one.count)))
/** The first cost there is no way to share out, and the line that is to blame. */
export function unshared({ lines, tops }: Pick<Buy, 'lines' | 'tops'>): { top: BuyTop; line?: BuyLine } | undefined {
  for (const top of tops ?? []) { if (!top.cents) continue; const weights = weightsFor(lines, top.by); if (!weights) return { top, line: lines.find((one) => one.kg === undefined)! }; if (!share(top.cents, weights)) return { top } }
  return undefined
}
type Costed = Pick<Buy, 'lines' | 'off' | 'extra' | 'tops' | 'freightRuleVersion'>
/** Hamilton uses input order for equal remainders. Only reorder eligible new charges, never the receipt itself. */
function freightOrder({ lines, freightRuleVersion }: Costed): number[] | undefined {
  if (freightRuleVersion !== 2 || lines.some(line => !line.id?.trim())) return
  const ids = lines.map(line => line.id)
  if (new Set(ids).size !== ids.length) return
  return ids.map((_, i) => i).sort((a, b) => ids[a]! < ids[b]! ? -1 : ids[a]! > ids[b]! ? 1 : 0)
}
function freightParts(top: BuyTop, lines: BuyLine[], order?: number[]): number[] {
  if (!top.cents) return lines.map(() => 0)
  const weights = weightsFor(lines, top.by)!
  if (!order || top.cents < 0 || weights.some(weight => weight <= 0)) return share(top.cents, weights)!
  const sorted = share(top.cents, order.map(i => weights[i]!))!
  const parts: number[] = []
  order.forEach((i, n) => { parts[i] = sorted[n]! })
  return parts
}

/** What came on top of each line and off it: for each cost its own shares, then the rest by what each line is worth. Goods that cost nothing share that by how many they are. */
export function sharesOf(buy: Costed): { tops: { top: BuyTop; parts: number[] }[]; rest: number[] } | undefined {
  if (unshared(buy)) return undefined
  const order = buy.tops?.length ? freightOrder(buy) : undefined
  const tops = (buy.tops ?? []).map((top) => ({ top, parts: freightParts(top, buy.lines, order) })), more = (buy.extra ?? 0) - tops.reduce((n, one) => n + one.top.cents, 0) - (buy.off ?? 0)
  const { goods } = sumOf(buy), weights = goods ? buy.lines.map(safe) : buy.lines.map((one) => Math.round(one.count * 1000)), whole = weights.reduce((n, one) => n + one, 0)
  const rest = weights.map((one) => (whole ? Math.trunc((more * one) / whole) : 0)); let left = more - rest.reduce((n, one) => n + one, 0)
  for (const at of weights.map((one, n) => [one, n] as const).sort((a, z) => z[0] - a[0]).map(([, n]) => n)) { if (!left) break; const step = Math.sign(left); rest[at]! += step; left -= step }
  return { tops, rest }
}
/** What one of each line cost in the end: what came off the whole and what came on top is shared out to the last cent. */
export function costs(buy: Costed): (number | undefined)[] {
  const shares = sharesOf(buy)
  return buy.lines.map((line, n) => (line.price === undefined || !(line.count > 0) || !shares ? undefined : Math.max(0, Math.round((safe(line) + shares.rest[n]! + shares.tops.reduce((sum, one) => sum + one.parts[n]!, 0)) / line.count))))
}
