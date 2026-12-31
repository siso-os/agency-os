// origin: a partner's buying, taken over as code and set on the box. How long goods take that were bought for an order: from the day it was written down
// to the day they came. The usual number is the one in the middle, so one very slow delivery does not make them all look slow.
import type { Buy } from '../base/model.ts'

export interface Took { many: number; middle: number | null; longest: number | null }
export function tookOf(days: number[]): Took {
  if (!days.length) return { many: 0, middle: null, longest: null }
  const line = [...days].sort((a, z) => a - z), half = line.length >> 1
  return { many: line.length, middle: line.length % 2 ? line[half]! : (line[half - 1]! + line[half]!) / 2, longest: line.at(-1)! }
}
export interface HeapTook extends Took { key: string; name: string; came: number; waits: number }
const cameAt = (buy: Buy) => buy.steps.find((one) => one.to === 'in')?.at
const inDays = (from: number, until: number) => Math.max(0, Math.round(((until - from) / 86_400_000) * 10) / 10)
/** By supplier: how many came, how many are awaited, and how long the ones that came took. */
export function howLong(buys: readonly Buy[], since: number): { all: Took; by: HeapTook[] } {
  const some = buys.filter((one) => one.order && one.state !== 'off' && one.at >= since), heaps = new Map<string, Buy[]>()
  for (const one of some) { const key = one.from ?? one.who; heaps.set(key, [...(heaps.get(key) ?? []), one]) }
  const took = (list: Buy[]) => tookOf(list.flatMap((one) => { const at = cameAt(one); return at === undefined ? [] : [inDays(one.at, at)] }))
  return { all: took(some), by: [...heaps].map(([key, list]) => { const one = took(list); return { ...one, key, name: list[0]!.who, came: one.many, waits: list.length - one.many } }).sort((a, z) => (z.middle ?? -1) - (a.middle ?? -1) || a.name.localeCompare(z.name)) }
}
