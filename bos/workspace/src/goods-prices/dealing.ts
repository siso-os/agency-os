// origin: a partner's rules, taken over as code and set on our own tables.
// Setting a price for some days, for one product or for many: what stands against it is said before anything is written, and it is one step of undo.
import { minorDigits } from '@siso-blocks/bos'
import { newId, type Deal } from '../base/model.ts'
import type { Box } from '../base/box.ts'
import { inTheWay, isOver } from './deals.ts'
import { lessBy, type Price, type Thing } from '../goods/list.ts'
import { costIn } from './reprice.ts'

/** Days as somebody picks them: the first one and the last one, both of them whole. */
export interface Days { from: string; until: string }
export type Against = /** no price before it */ 'blank' | /** no number, or the price it has */ 'same' | 'way' | /** not theirs to change */ 'may'
export type Loud = /** under what it cost */ 'cost' | /** a third up or down */ 'far'
export interface Set { one: Thing; price: Price; cents: number; loud?: Loud }
export interface Dealing { days?: { from: number; until: number }; take: Set[]; held: { one: Thing; why: Against; by?: Deal }[]; stop?: 'until' | 'days' | 'past' | 'number' | 'why' }

const midnight = (day: string, on = 0) => { const [y, m, d] = day.split('-').map(Number); return y && m && d ? new Date(y, m - 1, d + on).getTime() : NaN }
/** What it costs there when no price for some days holds. */
export const usualAt = (price: Price) => price.usual ?? price.cents
/** Today begins now: what was sold this morning was sold at the price it had. */
export function planDeals(some: Thing[], place: string, said: { cents?: number; percent?: number }, { from, until }: Days, why: string, may: (one: Thing, field: string) => boolean = () => true, now = Date.now()): Dealing {
  const start = Math.max(midnight(from), now), end = midnight(until, 1), out: Dealing = { take: [], held: [] }
  if (!until) return { ...out, stop: 'until' }
  if (!Number.isFinite(start) || !Number.isFinite(end) || midnight(until) < midnight(from)) return { ...out, stop: 'days' }
  if (end <= now) return { ...out, stop: 'past' }
  if (said.percent === undefined ? said.cents === undefined || said.cents < 0 : !(said.percent > 0 && said.percent < 100)) return { ...out, stop: 'number' }
  out.days = { from: start, until: end }
  for (const one of some) {
    const price = one.prices.find((each) => each.id === place), usual = price && usualAt(price); if (!price?.field || usual === undefined) { out.held.push({ one, why: 'blank' }); continue }
    const cents = said.percent === undefined ? said.cents! : lessBy(usual, said.percent, one.currency), way = inTheWay(one.row, price.field, start, end), cost = costIn(one)
    if (!may(one, price.field)) out.held.push({ one, why: 'may' })
    else if (way) out.held.push({ one, why: 'way', by: way })
    else if (cents === usual) out.held.push({ one, why: 'same' })
    else out.take.push({ one, price, cents, ...(cost !== undefined && cents < cost ? { loud: 'cost' as const } : usual && Math.abs(cents / usual - 1) > 0.34 ? { loud: 'far' as const } : {}) })
  }
  return why.trim() ? out : { ...out, stop: 'why' }
}
export function putDeals(box: Box, { take, days }: Dealing, why: string): number {
  return box.together(() => {
    let n = 0; const at = Date.now()
    for (const { one, price, cents } of take) {
      const row = box.one('row', one.id); if (!row || row.bin || inTheWay(row, price.field!, days!.from, days!.until)) continue
      box.patch('row', row.id, { deals: [...(row.deals ?? []), { id: newId(), field: price.field!, cents, from: days!.from, until: days!.until, why: why.trim(), by: box.me, at }], at, by: box.me }); n += 1
    }
    return n
  })
}
/** Over before its last day, or not to begin at all. Nothing when it is over already, or nobody says why. */
export function endDeal(box: Box, id: string, deal: string, why: string): boolean {
  const row = box.one('row', id), at = Date.now(), one = row?.deals?.find((each) => each.id === deal); if (!row || !one || one.off || isOver(one, at) || !why.trim()) return false
  box.patch('row', id, { deals: row.deals!.map((each) => (each.id === deal ? { ...each, off: { at, by: box.me, why: why.trim() } } : each)), at, by: box.me }); return true
}
export const amountOf = (cents: number, currency: string) => cents / 10 ** minorDigits(currency)
