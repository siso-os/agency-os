// origin: siso build. The one thing to do next with an order, read off what is there: the money, the papers, the goods. Nobody sets it. A step whose turn it
// is not says what is missing; whoever knows better still finds the plain step under the dots. Pure: the page and the list ask the same here.
import type { Box } from '../base/box.ts'
import type { Order, OrderState } from '../base/model.ts'
import { isAlive } from '../deliver/parcel.ts'
import { isOver } from '../doors/keys.ts'
import { keptFor } from '../stock/goods.ts'
import { standOf } from '../stock/stock.ts'
import { aheadOf } from '../trade/terms.ts'
import { depositLeft, nextPart } from '../trade/parts.ts'
import { termFor } from '../trade/terms.ts'
import { isShort, mayBill } from './acts.ts'
import { isFilled, nextOf } from './order.ts'
import type { Pot } from './pay.ts'
import { shelved, short } from './shelf.ts'

/** A state of the order, or something that has to come before it. `way`: it is with whoever brings it. `buy`: what is missing is not on its way either. */
export type Does = Exclude<OrderState, 'draft' | 'cancelled'> | 'give' | 'pay' | 'bill' | 'send' | 'buy' | 'way'
export interface Lack { id: string; words: string; n: number }
export type Missing = { is: 'lines' } | { is: 'money'; cents: number } | { is: 'name' } | { is: 'shelf' } | { is: 'goods'; things: Lack[]; /** The purchase that brings them. */ buy?: string; /** More of it is on its way. */ comes?: boolean }
export interface Next { does: Does; missing?: Missing; /** It cannot be done yet. */ shut?: true; /** The paper, the parcel or the thing it is about. */ at?: string }

/** What is wanted for it and neither lies there for it nor is free. Where nobody counts, nobody knows, and nothing is said to be missing. */
export function lacks(box: Box, order: Order): Lack[] {
  const wanted = new Map<string, Lack>()
  for (const line of order.lines) if (line.stock && line.count > 0 && shelved(box, line)) wanted.set(line.stock, { id: line.stock, words: line.words, n: (wanted.get(line.stock)?.n ?? 0) + line.count })
  return [...wanted.values()].flatMap((one) => {
    const row = box.one('row', one.id)!, { level, held } = standOf(box, box.one('table', row.table)!, row)
    if (level === undefined) return []
    const n = Math.round((one.n - Math.max(0, level - held + keptFor(box, one.id, order.id))) * 1000) / 1000
    return n > 0 ? [{ ...one, n }] : []
  })
}
/** Money that has to be here before the goods are touched: what was agreed for the start, or all of it where they said they would send it. Whoever has days to pay is trusted. */
function first(box: Box, order: Order, pot: Pick<Pot, 'owes' | 'paid'>, today: string): number {
  if (!pot.owes || order.market) return 0
  const start = depositLeft(order, pot.paid), part = order.parts?.length ? nextPart(order.parts, pot.owes) : undefined
  if (start) return Math.min(start, pot.owes)
  if (order.parts?.length) return part && part.on <= today ? part.left : 0
  return (order.placed?.pay === 'transfer' || order.placed?.pay === 'card' || !!order.evening) && !termFor(box, order.row).days ? pot.owes : 0
}
export function nextFor(box: Box, order: Order, pot: Pot, today: string): Next | undefined {
  const step = nextOf(order.state) as 'confirmed' | 'ready' | 'over' | undefined
  if (step === 'confirmed') return isFilled(order) ? { does: step } : { does: step, missing: { is: 'lines' }, shut: true }
  if (step === 'ready') {
    if (box.all('letter').some((one) => one.on.of === 'order' && one.on.id === order.id && one.sign && !one.signed && !one.off && !isOver(one, today))) return { does: step, missing: { is: 'name' }, shut: true }
    const cents = Math.max(first(box, order, pot, today), isShort(box, order) ? aheadOf(box, order)!.left : 0); if (cents) return { does: 'pay', missing: { is: 'money', cents } }
    const things = lacks(box, order); if (!things.length) return { does: step }
    const buy = box.all('buy').find((one) => one.order === order.id && one.state === 'draft')?.id, comes = things.every((one) => (box.one('row', one.id)?.coming?.n ?? 0) > 0), missing: Missing = { is: 'goods', things, ...(buy ? { buy } : {}), ...(comes ? { comes } : {}) }
    return buy || comes ? { does: step, missing, shut: true } : { does: 'buy', missing, at: things[0]!.id }
  }
  if (step === 'over') {
    const parcel = box.all('parcel').find((one) => one.order === order.id && isAlive(one) && one.state !== 'over'); if (parcel) return { does: 'way', at: parcel.id }
    if (order.placed?.pickup && pot.owes && !termFor(box, order.row).days) return { does: 'pay', missing: { is: 'money', cents: pot.owes } }
    return short(box, order) === 'shelf' ? { does: step, missing: { is: 'shelf' }, shut: true } : { does: step }
  }
  if (order.state === 'cancelled') return pot.spare && !order.back?.some((one) => one.credit) ? { does: 'give' } : undefined
  if (pot.spare) return order.back?.some((one) => one.credit) ? undefined : { does: 'give' }
  if (!pot.owes || order.market) return undefined
  const bill = pot.bills[0]
  return bill?.state === 'draft' ? { does: 'send', at: bill.id } : !bill && order.row && termFor(box, order.row).days && mayBill(pot) ? { does: 'bill' } : { does: 'pay' }
}
