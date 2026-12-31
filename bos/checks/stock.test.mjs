// Stock, on this app's own src/: goods that come in and go out add up after every move, nothing goes out that is not there, what is kept for an
// order is not sold to somebody else, and what went out goes out at what it cost. The kit's, laid down by new-os and brought newer by update.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { app } from './hooks.mjs'

const { bare } = await import(app('src/bare.ts'))
const { Box } = await import(app('src/base/box.ts'))
const { memorySource } = await import(app('src/base/browser.ts'))
const { byBatch, goOut, goBack, keepFor, release, takeIn } = await import(app('src/stock/goods.ts'))
const { levelOf, lotsOf } = await import(app('src/stock/stock.ts'))

const table = (id, name, fields, more = {}) => ({ id, name, one: name, icon: 'Table2', order: 1, by: 'me', at: 0, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, ...fields], ...more })
const THINGS = table('things', 'Things', [{ id: 'here', name: 'In stock', type: 'number' }, { id: 'cost', name: 'Cost', type: 'money', currency: 'GBP' }], { stock: { field: 'here', cost: 'cost', moves: [] } })
const open = () => {
  const made = Date.now() - 30 * 86_400_000
  const box = new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'GBP' }), table: [THINGS], row: [{ id: 'oil', table: 'things', order: 1, values: { name: 'Oil', here: 0, cost: 3.2 }, by: 'me', at: made, made }] })
  byBatch(box, 'oil')
  return box
}
const level = (box) => levelOf(box, THINGS, box.one('row', 'oil'))
const free = (box) => lotsOf(box, THINGS, box.one('row', 'oil'))?.free

test('stock: what comes in and goes out adds up after every move (src/stock/goods.ts)', () => {
  const box = open()
  assert.equal(takeIn(box, 'oil', { n: 12, cents: 250, code: 'A' }).ok, true, 'src/stock/goods.ts takeIn refused 12 that came in')
  assert.equal(takeIn(box, 'oil', { n: 8, cents: 300, code: 'B' }).ok, true)
  assert.equal(level(box), 20, `src/stock/goods.ts: 12 and 8 came in and ${level(box)} stand`)
  const out = goOut(box, 'oil', 15, { order: 'o1' })
  assert.equal(out.ok, true, `src/stock/goods.ts goOut refused 15 of 20: ${out.why}`)
  assert.equal(level(box), 5, `src/stock/goods.ts: 20 in, 15 out and ${level(box)} stand`)
  assert.equal(out.parts.reduce((n, one) => n + one.n, 0), 15, 'src/stock/goods.ts goOut: the parts that went are not 15')
  assert.equal(out.cents, 12 * 250 + 3 * 300, `src/stock/goods.ts goOut: 15 went out at ${out.cents}, first in first out is ${12 * 250 + 3 * 300}`)
  const back = goBack(box, 'o1')
  assert.equal(back.n, 15, `src/stock/goods.ts goBack brought ${back.n} of 15 back`)
  assert.equal(back.cents, out.cents, `src/stock/goods.ts goBack: back at ${back.cents}, it went at ${out.cents}`)
  assert.equal(level(box), 20, `src/stock/goods.ts: after the return ${level(box)} stand, not 20`)
})

test('stock: nothing goes out that is not there, and a refusal changes nothing (src/stock/goods.ts)', () => {
  const box = open()
  takeIn(box, 'oil', { n: 3, cents: 100 })
  const out = goOut(box, 'oil', 4, { order: 'o2' })
  assert.equal(out.ok, false, 'src/stock/goods.ts goOut let 4 go out of 3')
  assert.equal(out.why, 'few')
  assert.equal(level(box), 3, `src/stock/goods.ts: a refused sale left ${level(box)} of 3`)
  assert.equal(goOut(box, 'oil', 0).ok, false, 'src/stock/goods.ts goOut let nothing go out as a sale')
  assert.equal(goOut(box, 'oil', -2).ok, false, 'src/stock/goods.ts goOut took a negative sale')
})

test('stock: what is kept for an order is not sold to somebody else, and comes free when it is let go (src/stock/goods.ts)', () => {
  const box = open()
  takeIn(box, 'oil', { n: 5, cents: 100 })
  assert.equal(keepFor(box, 'oil', 4, 'kept').ok, true, 'src/stock/goods.ts keepFor refused 4 of 5')
  assert.equal(free(box), 1, `src/stock/goods.ts: 4 of 5 kept and ${free(box)} free`)
  assert.equal(goOut(box, 'oil', 2, { order: 'other' }).ok, false, 'src/stock/goods.ts goOut sold what was kept for another order')
  assert.equal(goOut(box, 'oil', 4, { order: 'kept' }).ok, true, 'src/stock/goods.ts goOut refused the order its own kept goods')
  assert.equal(level(box), 1)
  takeIn(box, 'oil', { n: 2, cents: 100 })
  keepFor(box, 'oil', 2, 'later'); release(box, 'oil', 'later')
  assert.equal(free(box), 3, `src/stock/goods.ts: let go and ${free(box)} free, not 3`)
})
