// Beside a talk stands what they bought, and the order or the invoice the talk names stands first.
import { expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { hadBy } from '../workspace/src/inbox/had.ts'
import { salesOf } from '../workspace/src/order-rules/door.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'

const box = new Box(memorySource(), await shop()), sales = salesOf(box), by = new Map<string, number>()
for (const one of sales) if (one.row) by.set(one.row, (by.get(one.row) ?? 0) + 1)
const row = [...by].find(([id, n]) => n > 3 && sales.some((one) => one.row === id && one.of === 'order' && one.pot.bills.length))![0], theirs = sales.filter((one) => one.row === row), old = theirs.at(-1)!

it('lists only their own, the newest first, and marks none when none is named', () => {
  const all = hadBy(sales, row, ['Good morning.']); expect(all.map(({ one }) => one.id)).toEqual(theirs.map((one) => one.id)); expect(all.some((one) => one.asked)).toBe(false)
  expect(hadBy(sales, 'nobody', [old.number])).toEqual([])
})
it('puts the one that is named first, by its whole number and in any case', () => {
  const [first, ...rest] = hadBy(sales, row, [`Where is ${old.number.toLowerCase()}?`]); expect([first!.one.id, first!.asked]).toEqual([old.id, true]); expect(rest.every((one) => !one.asked)).toBe(true)
  expect(hadBy(sales, row, [`${old.number}99`]).some((one) => one.asked)).toBe(false)
})
it('knows an order by the number of its invoice too', () => {
  const billed = theirs.find((one) => one.of === 'order' && one.pot.bills.length)!; expect(hadBy(sales, row, [`${billed.pot.bills[0]!.number} was due on Sunday.`])[0]!.one.id).toBe(billed.id)
})
