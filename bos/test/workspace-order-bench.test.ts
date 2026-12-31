// @vitest-environment jsdom
// The last check after the operator's eight seconds to change their mind.
import { expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { finishOrder } from '../workspace/src/orders/bench.tsx'
import { bring, pay } from '../workspace/src/order-rules/acts.ts'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { potNow } from '../workspace/src/order-rules/pay.ts'

function ready() {
  const box = new Box(memorySource(), bare({ name: 'Shop', currency: 'EUR' }))
  const { id } = box.put('order', newOrder(box, { who: 'Ada', lines: [newLine({ words: 'Chair', price: 1000 })] }))
  expect(bring(box, id, 'confirmed')).toBeUndefined()
  expect(bring(box, id, 'ready')).toBeUndefined()
  return { box, order: box.one('order', id)! }
}
it('hands over on Later without recording money', () => {
  const { box, order } = ready()
  expect(finishOrder(box, order, 1000)).toBeUndefined()
  expect(box.one('order', order.id)?.state).toBe('over')
  expect(box.all('payment')).toHaveLength(0)
})
it('records the chosen payment method once', () => {
  const { box, order } = ready()
  expect(finishOrder(box, order, 1000, 'card')).toBeUndefined()
  expect(finishOrder(box, order, 1000, 'card')).toBe('changed')
  expect(box.all('payment')).toMatchObject([{ amount: 1000, way: 'card' }])
  expect(potNow(box, box.one('order', order.id)!).owes).toBe(0)
})
it('stops if another person took money during the wait', () => {
  const { box, order } = ready()
  pay(box, { order: order.id, amount: 200, way: 'card' })
  expect(finishOrder(box, order, 1000, 'cash')).toBe('changed')
  expect(box.one('order', order.id)?.state).toBe('ready')
  expect(box.all('payment')).toHaveLength(1)
})
it('leaves an edited order alone', () => {
  const { box, order } = ready()
  box.patch('order', order.id, { who: 'Lee' })
  expect(finishOrder(box, order, 1000)).toBe('changed')
  expect(box.one('order', order.id)?.state).toBe('ready')
})
