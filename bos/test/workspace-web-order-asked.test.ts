// origin: siso build. A web order that waits is asked of everybody who serves customers, also of the one it is written under, and is gone for all once one of them answers.
import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Order, Person, Role } from '../workspace/src/base/model.ts'
import { ordersAsks } from '../workspace/src/orders/asks.ts'
import { newOrder } from '../workspace/src/order-rules/door.ts'
import { shopHeld } from './shop-goods.ts'

const WORK = { sees: 'all', add: true, change: true } as const, READ = { sees: 'all' } as const
const role = (id: string, parts: Role['parts']): Role => ({ id, name: id, icon: 'User', order: 1, opens: ['orders'], parts, tables: {}, by: 'me', at: 1 })
const person = (id: string, more: Partial<Person>): Person => ({ id, name: id, mail: `${id}@example.com`, tone: 'neutral', at: 1, ...more }) as Person
function boxOf() {
  const all = shopHeld(), box = new Box(memorySource(), { ...all,
    role: [role('seller', { orders: WORK, customers: WORK }), role('store', { orders: { sees: 'all', change: true }, customers: READ }), role('own', { orders: { sees: 'own', add: true, change: true }, customers: WORK })],
    person: [...all.person!, person('sel', { roles: ['seller'] }), person('two', { roles: ['seller'] }), person('wh', { roles: ['store'] }), person('few', { roles: ['own'] }), person('gone', { roles: ['seller'], left: 2 } as never), person('bot', { roles: ['seller'], agent: true, boss: 'me' } as never)] })
  const order = { ...newOrder(box, { who: 'Ada Marsh', from: 'web', by: 'me', lines: [{ id: 'l', words: 'Kettle', count: 1, price: 4900 }] as never }), placed: { way: 'home', phone: '020 7946 0100', pay: 'delivery', lang: 'en', thread: 't' } } as Order
  box.put('order', order)
  return { box, id: order.id, asked: (me: string) => { const was = box.me; (box as { me: string }).me = me; const got = ordersAsks(box, 'en').filter((one) => one.id === `order ${order.id} draft`); (box as { me: string }).me = was; return got } }
}

describe('a web order that waits', () => {
  it('is asked of the owner it is written under and of everybody who serves customers, and of nobody else', () => {
    const { asked } = boxOf()
    expect(Object.fromEntries(['me', 'sel', 'two', 'wh', 'few', 'gone', 'bot'].map((me) => [me, asked(me).length]))).toEqual({ me: 1, sel: 1, two: 1, wh: 0, few: 0, gone: 0, bot: 0 })
    expect(asked('sel')[0]).toMatchObject({ title: expect.stringMatching(/^Confirm Ada Marsh, 49/), need: 'answer', yes: { label: 'Confirm' } }); expect(asked('sel')[0]!.by).toBeUndefined()
  })
  it('is gone for all of them once somebody answers', () => { const { box, id, asked } = boxOf(); box.patch('order', id, { state: 'confirmed' }); expect(['me', 'sel', 'two'].flatMap(asked)).toEqual([]) })
  it('is only theirs once somebody has it', () => { const { box, id, asked } = boxOf(); box.patch('order', id, { whose: 'two' }); expect([asked('me').length, asked('sel').length, asked('two').length]).toEqual([0, 0, 1]) })
  it('leaves a draft somebody wrote by hand as it was: nobody is asked about their own', () => { const { box, id, asked } = boxOf(); box.patch('order', id, { placed: undefined }); expect(['me', 'sel'].flatMap(asked)).toEqual([]) })
})
