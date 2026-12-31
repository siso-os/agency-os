// Money, on this app's own src/: a bill paid over cash, card, transfer and on account comes to the bill to the penny, and cash rounded to the
// coins there are is never more than half a coin off. The kit's, laid down by new-os and brought newer by update: tests of your own go in tests/.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { app } from './hooks.mjs'

const { partsOf, wrongSplit } = await import(app('src/till/split.ts'))
const { paidBy, takeCash } = await import(app('src/till/pay.ts'))
const { roundTo, countNotes } = await import(app('src/till/cash.ts'))

/** The same numbers on every machine, every time. */
function numbers(seed = 20261227) { let s = seed >>> 0; return (most) => { s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0; return s % most } }

test('money: a bill split over cash, card, transfer and on account comes to the bill, to the penny (src/till/split.ts)', () => {
  const next = numbers()
  for (let n = 0; n < 3000; n++) {
    const due = 1 + next(5_000_000), card = next(due + 1), transfer = next(due - card + 1), debt = next(due - card - transfer + 1), cash = due - card - transfer - debt
    const split = { cash, card, transfer, debt }
    assert.equal(wrongSplit(due, split, { who: debt ? 'a customer' : undefined, coins: cash }), undefined, `src/till/split.ts wrongSplit refuses a split that adds up: ${JSON.stringify({ due, ...split })}`)
    const paid = paidBy(partsOf(split))
    assert.equal(paid + debt, due, `src/till/split.ts partsOf: ${paid} paid and ${debt} owed for a bill of ${due}, ${due - paid - debt} lost`)
  }
})

test('money: a split that does not add up is refused, never written (src/till/split.ts)', () => {
  assert.equal(wrongSplit(1000, { cash: 0, card: 999, transfer: 0, debt: 0 }, { coins: 0 }), 'rest')
  assert.equal(wrongSplit(1000, { cash: 0, card: 1001, transfer: 0, debt: 0 }, { coins: 0 }), 'over')
  assert.equal(wrongSplit(1000, { cash: 0, card: 0, transfer: 0, debt: 1000 }, { coins: 0 }), 'who')
})

test('money: cash rounded to the coins there are is at most half a coin off, and the change is exact (src/till/pay.ts, src/till/cash.ts)', () => {
  const next = numbers(7)
  for (const step of [1, 5, 10, 50, 100, 500, 1000]) for (let n = 0; n < 400; n++) {
    const rest = 1 + next(2_000_000), cash = roundTo(rest, step), given = cash + next(10_000)
    assert.ok(Math.abs(cash - rest) * 2 <= step, `src/till/cash.ts roundTo(${rest}, ${step}) = ${cash}, more than half a coin off`)
    const taken = takeCash(rest, given, step)
    assert.ok(taken, `src/till/pay.ts takeCash(${rest}, ${given}, ${step}) took nothing`)
    assert.equal(taken.part.amount, rest, `src/till/pay.ts takeCash: the cash counts for ${taken.part.amount} of a bill of ${rest}`)
    assert.equal(taken.change, given - cash, `src/till/pay.ts takeCash: change ${taken.change} for ${given} handed over on ${cash}`)
  }
})

test('money: the notes counted in a drawer add up, and a count that is no count is nothing (src/till/cash.ts)', () => {
  assert.equal(countNotes({ 1000: 3, 500: 1, 1: 7 }), 3507)
  assert.equal(countNotes({ 1000: -2, 500: 1.5, 200: 1 }), 200)
})
