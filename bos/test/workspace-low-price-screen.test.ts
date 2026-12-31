// Selling below the lowest price, from the screens: the seller asks on the order, an owner answers it in the approvals, and the order goes through at that
// price and no other. Over the real server, whose rules are the judge.
import './in-a-page.ts'
import { createElement } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { ordersAsks } from '../workspace/src/orders/asks.ts'
import { PriceAsk } from '../workspace/src/orders/price-exception-view.tsx'
import { takeLowYes } from '../workspace/src/orders/price-exception.ts'
import { linesIn, mayTogether, queueOf } from '../workspace/src/yes/queue.ts'
import { deskOf, draw, shop } from './money-screens-kit.ts'
import { edit, shutAll } from './workspace-ways-kit.ts'

const DOOR = '/api/modules/orders/price-exception'
let shut: (() => void)[] = []
afterEach(async () => { for (const one of shut) one(); shut = []; await shutAll() })
const screen = async (made: Awaited<ReturnType<typeof shop>>, who: 'ann' | 'olga' | 'bob', id: string, slow = 0) => {
  const desk = await deskOf(made.os, made[who], slow), page = await draw(desk.box, () => createElement(PriceAsk, { order: desk.box.one('order', id)!, closeLabel: 'Close' })); shut.push(page.shut, desk.shut)
  return { ...desk, page }
}
const confirmed = (made: Awaited<ReturnType<typeof shop>>, id: string) => { const was = made.os.box.one('order', id)!; return edit('order', was, { ...was, state: 'confirmed', steps: [...was.steps, { id: made.newId(), to: 'confirmed', by: 'bob', at: Date.now() }] }) }

describe('asking for a price below the lowest one', () => {
  it('goes from the seller to an owner and back, and sells at that price once', async () => {
    const made = await shop({ priceExceptionApproval: true }); await made.lay(made.order('a', 6000))
    expect((await made.bob.put(confirmed(made, 'a'))).status, 'below cost, nobody asked').not.toBe(200)
    const seller = await screen(made, 'bob', 'a')
    await seller.page.press('Ask an owner for this price'); await seller.page.fill('Why this price', 'Last one, scratched')
    // Two presses on the same tick are one question.
    await seller.page.press('Ask for a yes', 2); await seller.page.until(() => made.os.box.all('priceException').length, 'the question')
    expect(seller.asked.filter((one) => one.path === DOOR && one.method === 'POST')).toHaveLength(1)
    const one = made.os.box.all('priceException')[0]!
    expect(one).toMatchObject({ state: 'pending', forOrder: 'a', by: 'bob', reason: 'Last one, scratched', asked: [{ line: 'a-1', stock: 'item1', count: 1, price: 6000 }] })
    // The same form sent again, as after a lost connection, is the same question.
    const body = seller.asked.find((each) => each.path === DOOR && each.method === 'POST')!.body
    expect((await made.bob.say('POST', DOOR, body)).status).toBe(200); expect(made.os.box.all('priceException')).toHaveLength(1)
    seller.page.shut(); seller.shut(); shut = []

    // Bob is no owner, so nothing of it stands among what waits for him, and nor does it for whoever asked.
    const bobs = await deskOf(made.os, made.bob); expect(ordersAsks(bobs.box, 'en').filter((ask) => ask.id.startsWith('price '))).toEqual([]); bobs.shut()
    const owner = await deskOf(made.os, made.ann), ask = ordersAsks(owner.box, 'en').find((each) => each.id === `price ${one.id}`)!
    expect(ask.title).toContain('Mai Tran'); expect(ask.facts!.map(([name]) => name)).toEqual(['Why', 'Under the lowest price', 'Cost', 'Lost on it'])
    const item = queueOf(owner.box, [{ ...ask, of: 'orders' }], 'en', Date.now()).mine[0]!
    expect(mayTogether(item), 'money is never said yes to in a heap').toBe(false)
    expect(linesIn(owner.box, ask.id)!.lines.lines[0]!.note).toMatch(/List .*100.* · lowest .*70.* · cost .*70/)
    ask.yes!.run(); expect((await owner.box.settled()).state).toBe('saved'); owner.shut()
    expect(made.os.box.one('priceException', one.id)).toMatchObject({ state: 'approved', decidedBy: 'ann' })
    expect(made.os.box.all('notice').some((each) => each.to === 'bob' && each.on?.id === 'a')).toBe(true)

    // The seller sees the yes and confirms; the book lets it by, with the owner and their reason on it.
    const again = await screen(made, 'bob', 'a'); expect(again.page.text()).toMatch(/said yes to these prices/)
    takeLowYes(again.box, again.box.one('order', 'a')!); const was = again.box.one('order', 'a')!
    again.box.put('order', { ...was, state: 'confirmed', steps: [...was.steps, { id: made.newId(), to: 'confirmed', by: 'bob', at: Date.now() }] })
    expect(await again.box.settled()).toMatchObject({ state: 'saved' })
    expect(made.os.box.one('order', 'a')).toMatchObject({ state: 'confirmed', priceException: one.id }); expect(made.os.box.one('priceException', one.id)).toMatchObject({ state: 'used' })
  }, 90_000)

  it('is a yes to those prices only: a lower one, or more pieces, is stopped again', async () => {
    const made = await shop({ priceExceptionApproval: true }); await made.lay(made.order('b', 6000))
    expect((await made.bob.say('POST', DOOR, { action: 'request', id: 'x1', order: 'b', reason: 'Old stock' })).status).toBe(200)
    expect((await made.ann.say('POST', DOOR, { action: 'decide', id: 'x1', approved: true })).status).toBe(200)
    expect((await made.bob.say('POST', DOOR, { action: 'consume', id: 'x1', order: 'b' })).status).toBe(200)
    const kept = made.os.box.one('order', 'b')!, line = kept.lines[0]!
    for (const lines of [[{ ...line, price: 5000 }], [{ ...line, count: 2 }]]) {
      expect((await made.bob.put(edit('order', kept, { ...kept, lines, state: 'confirmed', steps: [{ id: made.newId(), to: 'confirmed', by: 'bob', at: Date.now() }] }))).status, JSON.stringify(lines)).not.toBe(200)
      expect(made.os.box.one('order', 'b')!.state).toBe('draft')
    }
    expect((await made.bob.put(confirmed(made, 'b'))).status).toBe(200)
  }, 90_000)

  it('is not said yes to when the order has changed since, and says so', async () => {
    const made = await shop({ priceExceptionApproval: true }); await made.lay(made.order('c', 6000))
    await made.bob.say('POST', DOOR, { action: 'request', id: 'x2', order: 'c', reason: 'Old stock' })
    const was = made.os.box.one('order', 'c')!; expect((await made.bob.put(edit('order', was, { ...was, lines: [{ ...was.lines[0]!, price: 4000 }] }))).status).toBe(200)
    expect(await made.ann.say('POST', DOOR, { action: 'decide', id: 'x2', approved: true })).toMatchObject({ status: 409, why: 'moved' })
    const owner = await deskOf(made.os, made.ann); expect(ordersAsks(owner.box, 'en').filter((ask) => ask.id.startsWith('price '))).toEqual([]); owner.shut()
    const seller = await screen(made, 'bob', 'c'); expect(seller.page.text()).toContain('The order has changed since it was asked, so ask again.')
  }, 90_000)

  it('tells the seller of a no with its reason, and nobody but another owner decides', async () => {
    const made = await shop({ priceExceptionApproval: true }); await made.lay(made.order('d', 6000), made.order('own', 6000, { by: 'ann' }))
    await made.bob.say('POST', DOOR, { action: 'request', id: 'x3', order: 'd', reason: 'Old stock' })
    expect((await made.bob.say('POST', DOOR, { action: 'decide', id: 'x3', approved: true })).status).toBe(403)
    expect((await made.gus.say('POST', DOOR, { action: 'decide', id: 'x3', approved: true })).status).toBe(404)
    const owner = await deskOf(made.os, made.olga), ask = ordersAsks(owner.box, 'en').find((each) => each.id === 'price x3')!
    ask.refuse!('Not under cost'); expect((await owner.box.settled()).state).toBe('saved'); owner.shut()
    const seller = await screen(made, 'bob', 'd'); expect(seller.page.text()).toMatch(/said no/); expect(seller.page.text()).toContain('Not under cost'); expect(seller.page.button('Ask again')).toBeTruthy()
  }, 90_000)

  it('says what to do when the book refuses, and stays off until an owner turns it on', async () => {
    const made = await shop({ priceExceptionApproval: true }); await made.lay(made.order('e', 6000))
    const seller = await screen(made, 'bob', 'e'); await seller.page.press('Ask an owner for this price'); await seller.page.fill('Why this price', 'Old stock')
    // Switched off while they were writing.
    const house = made.os.box.one('house', 'house')!; made.os.box.put('house', { ...house, sellingPolicy: { ...house.sellingPolicy, priceExceptionApproval: false } }); await made.os.box.settled()
    await seller.page.press('Ask for a yes'); await seller.page.until(() => seller.page.text().includes('Asking for a lower price is switched off.'), 'the refusal')
    expect(made.os.box.all('priceException')).toEqual([]); expect(seller.page.text()).not.toContain('Asked. An owner sees it now.')
    seller.page.shut(); seller.shut(); shut = []
    const off = await screen(made, 'bob', 'e'); expect(off.page.text()).not.toContain('Ask an owner')
  }, 90_000)
})
