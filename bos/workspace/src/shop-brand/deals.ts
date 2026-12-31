// origin: a brand's shop we built ("build your own bundle", "every month"), taken over. What several at once and what a standing order cost.
// Whole cents, rounded once on each line, as an order does it (`orders/order.ts`): the page, the basket and the book say the same to the cent.
import { cutOf } from '../order-rules/order.ts'

/** So many at once, and what comes off then, in percent. */
export interface Pack { many: number; off: number }
/** It comes again every so many weeks, and what comes off for it. */
export interface Again { weeks: number[]; off: number }
export interface Deal { packs: Pack[]; again?: Again }
const share = (n: unknown) => Math.min(90, Math.max(0, Math.round(typeof n === 'number' && Number.isFinite(n) ? n : 0)))
/** A deal as it may stand: from few to many, one line for each count, and more at once never costs more for each. */
export function plainDeal({ packs, again }: Deal): Deal {
  const by = new Map<number, number>()
  for (const one of packs) { const many = Math.round(one.many); if (Number.isFinite(many) && many >= 1 && many <= 999) by.set(many, share(one.off)) }
  let least = 0
  const out = [...by].sort(([a], [z]) => a - z).map(([many, off]): Pack => ({ many, off: (least = Math.max(least, off)) })), weeks = [...new Set(again?.weeks.map((n) => Math.round(n)).filter((n) => n >= 1 && n <= 52))].sort((a, z) => a - z)
  return { packs: out, ...(weeks.length ? { again: { weeks, off: share(again!.off) } } : {}) }
}
export interface Sum { many: number; full: number; total: number; off: number; /** What it saves, in percent. */ share: number }
/** What comes off each of so many, in percent. The best pack that is reached counts; a standing order comes off what is left. */
export function percentOf(deal: Deal, many: number, again = false): string {
  const pack = deal.packs.findLast((one) => one.many <= many)?.off ?? 0, more = again ? deal.again?.off ?? 0 : 0
  return String((10_000 - (100 - pack) * (100 - more)) / 100)
}
/** One line for each thing: what one costs, in cents, and how many. */
export function sumOf(deal: Deal, lines: readonly { cost: number; many: number }[], again = false): Sum {
  const many = lines.reduce((n, one) => n + one.many, 0), percent = percentOf(deal, many, again), full = lines.reduce((sum, one) => sum + one.cost * one.many, 0), off = lines.reduce((sum, one) => sum + cutOf(one.cost * one.many, { percent }), 0)
  return { many, full, total: full - off, off, share: full ? Math.round(off * 100 / full) : 0 }
}
/** How many more bring the next pack, and what it takes off. */
export const nextPack = (deal: Deal, many: number): (Pack & { more: number }) | undefined => { const next = deal.packs.find((one) => one.many > many && one.off > (deal.packs.findLast((each) => each.many <= many)?.off ?? 0)); return next && { ...next, more: next.many - many } }
