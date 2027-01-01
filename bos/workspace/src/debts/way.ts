// origin: a partner's rules, checked against their own books, taken over and set on the box. Money that is on its way: a transfer they say they made,
// and what a carrier holds for us. It is neither owed any more nor in the books yet. Nobody ends the wait by hand: a payment for the same thing does.
import type { Bill, Order, Payment, Transit } from '../base/model.ts'
import type { World } from '../base/line.ts'
import { potFor, standingIn, tillOf, type Till } from '../order-rules/pay.ts'
import { dayAt, dayKey, list } from '../fields/values.ts'
import type { OpeningDebt, OpeningPay } from './kinds.ts'

// Preserve the reminder schedules of books created before transferWaitDays was available.
export const PATIENCE = { carrier: 14, transfer: 3 } as const
export interface Way { transit: Transit; /** What of it is still to come. */ left: number; /** Days it has been on its way. */ days: number; late: boolean; who: string; number: string; row?: string; whose?: string }
export const daysFrom = (from: string, to: string) => Math.round((dayAt(to) - dayAt(from)) / 86_400_000)

// The settings editor stores whole days. Ignore malformed persisted values rather than moving a due date.
export function transferWaitOf(world: Pick<World, 'one'>): number {
  const days = world.one('house', 'house')?.transferWaitDays ?? PATIENCE.transfer
  return Number.isInteger(days) && days > 0 && days <= 60 ? days : PATIENCE.transfer
}

/** Payments on an opening balance that still stand (neither reversals nor reversed). */
export function standingOpeningPays(paid: readonly OpeningPay[] | undefined): OpeningPay[] {
  if (!paid?.length) return []
  const turned = new Set(paid.flatMap((one) => (one.turns ? [one.turns] : [])))
  return paid.filter((one) => !one.turns && !turned.has(one.id))
}

/** Remaining balance on an opening debt row, or 0 if voided. */
export function openingBalance(one: OpeningDebt): number {
  if (one.off) return 0
  return Math.max(0, one.cents - standingOpeningPays(one.paid).reduce((n, pay) => n + pay.amount, 0))
}

/** The payments that stand on what a transfer is for. */
export function paysOn(world: Pick<World, 'all' | 'one'>, one: Pick<Transit, 'order' | 'bill' | 'opening'>): { id: string; at: number }[] {
  if (one.opening) return standingOpeningPays(world.one('openingDebt', one.opening)?.paid)
  const pot = potFor(world, one)
  return pot ? standingIn(pot.entries) : []
}
/** A payment can only be this money arriving if it was not there yet when the money set out. */
const cameAfter = (pay: { id: string; at: number }, transit: Transit) => pay.at >= transit.at && !transit.before?.includes(pay.id)

/** Who looks after the customer: who is written on them, else on the order, else who made the paper. Nobody who left, and no agent. */
export function keeperOf(world: Pick<World, 'one'>, row?: string, order?: Order, paper?: Bill): string | undefined {
  const kept = world.one('row', row), field = kept && world.one('table', kept.table)?.fields.find((one) => one.type === 'person'), works = (who: string | undefined) => { const one = world.one('person', who); return one && !one.left && !one.agent ? who : undefined }
  return works(field && list(kept!.values[field.id])[0]) ?? works(order?.whose) ?? works(paper?.by ?? order?.by)
}

export function onTheWay(world: Pick<World, 'all' | 'one'>, today = dayKey(Date.now()), till: Till = tillOf(world)): Way[] {
  const heaps = new Map<string, Transit[]>(), waitTransfer = transferWaitOf(world)
  for (const one of world.all('transit')) { const key = one.order ?? one.bill ?? one.opening ?? one.id; heaps.set(key, [...(heaps.get(key) ?? []), one]) }
  const isLate = (transit: Transit, days: number) => {
    const again = transit.chased?.at(-1)?.again
    if (again) return again <= today
    if (transit.expected) return transit.expected < today
    return days > (transit.how === 'transfer' ? waitTransfer : PATIENCE.carrier)
  }
  return [...heaps.values()].flatMap((all) => {
    const [first] = all
    if (first?.opening) {
      const opening = world.one('openingDebt', first.opening)
      if (!opening || opening.off) return []
      const used = new Set<string>(), standing = standingOpeningPays(opening.paid)
      let missing = openingBalance(opening)
      return all.sort((a, z) => a.at - z.at).flatMap((transit): Way[] => {
        if (transit.off || transit.currency !== opening.currency) return []
        let left = transit.cents
        for (const one of standing) if (left > 0 && cameAfter(one, transit) && !used.has(one.id)) { left -= one.amount; used.add(one.id) }
        left = Math.min(Math.max(0, left), missing); missing -= left
        const days = Math.max(0, daysFrom(transit.on, today))
        return left ? [{ transit, left, days, late: isLate(transit, days), who: opening.who, number: opening.number, row: opening.row, whose: keeperOf(world, opening.row) }] : []
      })
    }
    const order = world.one('order', first?.order), bill = world.one('bill', first?.bill), pot = order ? till.order(order) : bill ? till.bill(bill) : undefined
    if (!pot) return []
    // What came after it set out is it, the oldest first; and nothing more is awaited than is missing.
    const used = new Set<string>(), codBills = (bill ? [bill] : pot.bills).filter((one) => one.payMethod === 'cod'); let missing = pot.owes
    return all.sort((a, z) => a.at - z.at).flatMap((transit): Way[] => {
      if (transit.off || transit.currency !== pot.currency) return []
      // Once a COD invoice is reconciled, the carrier no longer holds it as in-transit.
      if (transit.how === 'carrier' && codBills.length > 0 && codBills.every((one) => one.reconciled)) return []
      let left = transit.cents
      for (const one of standingIn(pot.entries)) if (left > 0 && one.dir === 'in' && cameAfter(one, transit) && !used.has(one.id)) { left -= one.amount; used.add(one.id) }
      left = Math.min(Math.max(0, left), missing); missing -= left
      const paper = bill ?? pot.bills[0], days = Math.max(0, daysFrom(transit.on, today))
      return left ? [{ transit, left, days, late: isLate(transit, days), who: order?.who || paper?.who || '', number: paper?.number || order?.number || '', row: order?.row ?? paper?.row, whose: keeperOf(world, order?.row ?? paper?.row, order, paper) }] : []
    })
  }).sort((a, z) => z.days - a.days || z.left - a.left)
}
/** What is on its way already, by the order, the invoice or the old debt it is for: that much is waited for, and not asked for again. */
export function awayOf(world: Pick<World, 'one'>, ways: readonly Way[]): Map<string, number> {
  const away = new Map<string, number>()
  for (const { transit, left } of ways) { const key = transit.order ?? world.one('bill', transit.bill)?.order ?? transit.bill ?? transit.opening!; away.set(key, (away.get(key) ?? 0) + left) }
  return away
}
/** What came in, by the day of the bank where there is one. */
export const dayOfPay = (one: Pick<Payment, 'on' | 'at'>) => one.on ?? dayKey(one.at)
