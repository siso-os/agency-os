// What the invoices of an order ask for, held against made-up orders instead of cases somebody thought of: deposit, invoices and payments in any order, with
// or without the name of an invoice, and some given back. The rule is `onBill` in `order-rules/pay.ts`; the cases with names are in `workspace-figures-reminders.test.ts`.
import { expect, it } from 'vitest'
import type { World } from '../workspace/src/base/line.ts'
import type { Bill, Order, Payment } from '../workspace/src/base/model.ts'
import { onBill, tillOf } from '../workspace/src/order-rules/pay.ts'

/** The same numbers every time, so a failure can be looked into. */
let seed = 11
const dice = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n) }
const day = (n: number) => new Date(Date.UTC(2026, 9, 1) + n * 86_400_000).toISOString().slice(0, 10), by = { by: 'ann', at: 1, currency: 'USD', who: 'River Co' }
const line = (price: number) => [{ id: 'l', words: 'Table', count: 1, price }]
function asked(order: Order, bill: Bill[], payment: Payment[]) {
  const kinds: Record<string, { id: string }[]> = { order: [order], bill, payment }, all = (of: string) => kinds[of] ?? []
  const till = tillOf({ all, one: (of: string, id: string) => all(of).find((one) => one.id === id) } as unknown as Pick<World, 'all' | 'one'>)
  return { owes: till.order(order).owes, on: new Map(bill.map((one) => [one.id, onBill(till, one)])) }
}

it('together they ask for exactly what is owed once all of the order is on invoices, never for more, and one that is paid is not opened by the next', () => {
  let whole = 0, next = 0
  for (let n = 0; n < 4_000; n++) {
    const prices = Array.from({ length: 1 + dice(3) }, () => (1 + dice(10)) * 1000), billed = prices.reduce((sum, one) => sum + one, 0), worth = dice(3) ? billed : (1 + dice(25)) * 1000
    const order: Order = { ...by, id: 'o', number: 'S-1', lines: line(worth).map((one) => ({ ...one, tax: '0' })), state: 'over', steps: [] }
    const bills = prices.map((price, at): Bill => ({ ...by, id: `b${at}`, way: 'in', number: `b${at}`, order: 'o', lines: line(price), tax: '0', sent: day(dice(40)), due: day(40 + dice(20)), state: 'sent' }))
    const pays = Array.from({ length: dice(5) }, (_, at): Payment => { const on = day(dice(45)); return { id: `p${at}`, dir: dice(8) ? 'in' : 'back', way: 'transfer', for: 'part', amount: (1 + dice(8)) * 1000, currency: 'USD', order: 'o', ...(dice(3) ? {} : { bill: `b${dice(prices.length)}` }), on, by: 'ann', at: Date.parse(on) } })
    const { owes, on } = asked(order, bills, pays), sum = [...on.values()].reduce((all, one) => all + one.left, 0), says = JSON.stringify({ worth, bills: bills.map((one, at) => [prices[at], one.sent, one.due]), pays: pays.map((one) => [one.dir, one.amount, one.on, one.bill]), owes, on: [...on] })
    if (sum > owes) expect.fail(`Asks for more than is owed: ${says}`)
    if (billed >= worth) { whole++; if (sum !== Math.min(owes, billed)) expect.fail(`Asks for too little: ${says}`) }
    const last = [...bills].sort((a, z) => a.sent.localeCompare(z.sent)).at(-1)!, before = bills.filter((one) => one !== last)
    if (!before.length || pays.some((one) => one.on! >= last.sent || one.dir === 'back' || one.bill === last.id)) continue
    next++; const then = asked(order, before, pays).on; for (const one of before) if (then.get(one.id)!.paid && on.get(one.id)!.left > 0) expect.fail(`${one.id} was paid, and is asked for again: ${says}`)
  }
  expect([whole > 2_000, next > 500], 'enough of both were made').toEqual([true, true])
})
