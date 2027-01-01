// origin: siso build. What somebody who writes has bought from us. An order or an invoice named in the last words of the
// talk, theirs or ours, stands first: that is the one it is about.
import { useMemo } from 'react'
import { useAll, useBox } from '../base/box.ts'
import type { Thread } from '../base/model.ts'
import { salesOf, type Sale } from '../order-rules/door.ts'
import { turnsOf } from './threads.ts'

export interface Had { one: Sale; asked: boolean }
/** Their sales, the newest first, with those the talk names before them. */
export function hadBy(sales: Sale[], row: string, said: string[]): Had[] {
  const named = new Set(said.flatMap((text) => text.toUpperCase().split(/[^\p{L}\p{N}-]+/u)))
  const all = sales.filter((one) => one.row === row).map((one) => ({ one, asked: [one.number, ...one.pot.bills.map((bill) => bill.number)].some((number) => !!number && named.has(number.toUpperCase())) }))
  return [...all.filter((each) => each.asked), ...all.filter((each) => !each.asked)]
}
export function useHad(thread: Thread): Had[] {
  const box = useBox(), turns = useAll('turn'), orders = useAll('order'), bills = useAll('bill'), payments = useAll('payment'), row = thread.row
  return useMemo(() => (row ? hadBy(salesOf(box), row, turnsOf(turns, thread.id).filter((one) => one.way !== 'note').slice(-4).map((one) => one.words)) : []), [box, row, thread.id, turns, orders, bills, payments])
}
