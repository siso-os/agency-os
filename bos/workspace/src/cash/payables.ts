// origin: a partner's rules, taken over and set on the box. What we owe, paper by paper: the purchases that are not paid, and the bills we were sent.
// A request to pay a purchase is a bill too (`buying/owed.ts`); it is one debt, so only the purchase stands here and says that it was asked for.
import type { Bill, Buy } from '../base/model.ts'
import { agreed } from '../money/agree.ts'
import { billSum, daysLate } from '../money/sums.ts'
import type { World } from '../base/line.ts'
import { dayKey } from '../fields/values.ts'
import { backsBy } from '../buying/back.ts'
import { asksBy, canAsk, owedOn, type Owed } from '../buying/owed.ts'
import { unevenBuys, type Uneven } from '../buying/api.ts'

export interface Payable { id: string; of: 'buy' | 'bill'; who: string; /** The row they are. */ from?: string; number: string; day: string; due?: string; late: number; owes: number; /** Remaining amount on a purchase not already requested. */ freeAmount?: number; currency: string
  /** Somebody asked for the money, or it was agreed to: the bill that says so. */ asked?: { bill: string; agreed: boolean }; /** It can be ticked and asked for. */ free: boolean; /** What was entered against it does not come to this: `owes` is not to be relied on, and nothing is asked for. */ uneven?: Uneven; bill?: Bill; buy?: Buy }

export function payables(world: World, today: string): Payable[] {
  const bills = world.all('bill').filter((one) => one.way === 'out' && !one.amountHidden), asks = asksBy(bills), backs = backsBy(world), buys = world.all('buy'), all = new Map<string, Owed>(buys.map((buy) => [buy.id, owedOn(buy, asks.get(buy.id), today, backs.get(buy.id))])), odd = unevenBuys(world, buys, { asks, backs, owed: all })
  return [
    ...buys.flatMap((buy): Payable[] => {
      if (buy.holdKind) return []
      const owed = all.get(buy.id)!, uneven = odd.get(buy.id); if (!owed.owes && !uneven) return []
      const ask = owed.asks.find((one) => one.state !== 'paid')
      return [{ id: buy.id, of: 'buy', who: buy.who, ...(buy.from ? { from: buy.from } : {}), number: buy.number, day: buy.day, ...(buy.due ? { due: buy.due } : {}), late: owed.late, owes: owed.owes, freeAmount: Math.max(0, owed.owes - owed.waits), currency: buy.currency, ...(ask ? { asked: { bill: ask.bill, agreed: ask.state === 'agreed' } } : {}), free: canAsk(owed) && !uneven, ...(uneven ? { uneven } : {}), buy }]
    }),
    ...bills.flatMap((bill): Payable[] => (bill.state !== 'sent' || bill.lines.some((one) => one.buy) ? [] : [{ id: bill.id, of: 'bill', who: bill.who ?? '', ...(bill.row ? { from: bill.row } : {}), number: bill.number, day: bill.sent, due: bill.due, late: Math.max(0, daysLate(bill, today)), owes: billSum(bill).all, currency: bill.currency, asked: { bill: bill.id, agreed: agreed(world, bill) }, free: false, bill }])),
  ].filter((one) => one.owes > 0 || one.uneven).sort((a, z) => (a.due ?? '9').localeCompare(z.due ?? '9') || a.who.localeCompare(z.who) || a.id.localeCompare(z.id))
}
/** What is owed by when it is to be paid: past its day, by Sunday, and after that or with no day. */
export function whenDue(all: readonly Payable[], today: string): { late: number; week: number; later: number } {
  const at = new Date(`${today}T12:00`); at.setDate(at.getDate() + ((7 - at.getDay()) % 7))
  const sunday = dayKey(at.getTime()), out = { late: 0, week: 0, later: 0 }
  for (const one of all) out[one.late ? 'late' : one.due && one.due <= sunday ? 'week' : 'later'] += one.owes
  return out
}
