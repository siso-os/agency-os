// origin: siso build. Whether what a bill asks for is here, in a few quiet words beside it. A purchase keeps only the pieces that came and is owed for those
// alone; what did not come waits as a purchase of its own that names this one. So those pieces are never part of the sum. That they will come nobody knows:
// it says they are not here yet, and once somebody has closed that rest it says nothing about pieces.
import { formatNumber } from '@siso-blocks/ui'
import type { Lang } from '../base/kind.ts'
import type { Buy } from './kinds.ts'
import { isAwaited } from './awaited.ts'

/** What became of the pieces that did not come, however many deliveries it has taken: so many still awaited, or some that nobody waits for any more. */
export function restOf(all: readonly Buy[], buy: Buy): { n: number; short: boolean } {
  const seen = new Set<string>(); let from = [buy], n = 0, short = false
  while (from.length) {
    from.forEach((one) => seen.add(one.id))
    const next = all.filter((one) => one.rest && !seen.has(one.id) && from.some((each) => each.id === one.rest))
    // It names a rest that is not among these: what became of it cannot be said.
    if (from.some((one) => one.remainingBuy && !all.some((each) => each.id === one.remainingBuy))) short = true
    if (next.some((one) => one.state === 'off')) short = true
    n += next.filter((one) => one.state === 'draft').reduce((sum, one) => sum + one.lines.reduce((m, line) => m + line.count, 0), 0)
    from = next
  }
  return { n, short }
}
const SAYS = {
  off: ['Cancelled', 'Đã huỷ'], partOff: ['Part of it is cancelled', 'Có phiếu đã huỷ'], none: ['Not here yet', 'Hàng chưa về'], part: ['Some of it is not here yet', 'Một phần chưa về'],
  came: ['Arrived', 'Đã về'], full: ['Arrived in full', 'Đã về đủ'], one: ['Arrived, 1 piece not here yet', 'Đã về, 1 món chưa về'], many: ['Arrived, {n} pieces not here yet', 'Đã về, {n} món chưa về'],
} as const satisfies Record<string, readonly [en: string, vi: string]>
export function cameSays(all: readonly Buy[], buys: readonly Buy[], lang: Lang): string {
  const t = (key: keyof typeof SAYS) => SAYS[key][lang === 'vi' ? 1 : 0], every = (state: Buy['state']) => buys.every((one) => one.state === state), some = (state: Buy['state']) => buys.some((one) => one.state === state)
  if (!buys.length) return ''
  if (some('off')) return t(every('off') ? 'off' : 'partOff')
  if (some('draft')) return t(every('draft') ? 'none' : 'part')
  const rests = buys.map((one) => restOf(all, one)), n = rests.reduce((sum, one) => sum + one.n, 0)
  if (rests.some((one) => one.short)) return t('came')
  if (n) return Number.isInteger(n) ? t(n === 1 ? 'one' : 'many').replace('{n}', formatNumber(n)) : t('part')
  // Only an order they were held to can be here in full: of any other a rest is dropped without a trace.
  return t(buys.every((one) => isAwaited({ ...one, state: 'draft' })) ? 'full' : 'came')
}
