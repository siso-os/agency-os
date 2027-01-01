// @vitest-environment node
// origin: siso build. A Haravan shop beside our own: its orders come in once and at what the buyer paid, whoever cannot sign gets nothing in, and what is left and
// what it costs goes out only when the owner said so. The Haravan in here is made up, and stands on this machine.
import { goodsIn } from '../workspace/src/shop/goods.ts'
import { createHmac } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as haravan from '../workspace/connect/haravan/server.ts'
import { sumOf } from '../workspace/src/base/order-sum.ts'
import { Refused, Unsure } from '../workspace/src/goods-stalls/stalls.ts'
import type { OwnDoor } from '../workspace/src/server/own.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { shopHeld } from './shop-goods.ts'

const AT = 'http://shop.test', SECRET = 'made-up-haravan-secret', SINCE = '2026-01-02T22:00:00+07:00', AFTER = '2026-01-03T09:00:00+07:00'
const { default: open, ...door } = haravan, own = { haravan: { open, ...door } as OwnDoor }
/** What a Haravan shop sends about one order, in the shape it sends it. */
const order = (more: object = {}) => ({
  id: 1001, name: '#WEB1001', order_number: 1001, created_at: AFTER, financial_status: 'pending', fulfillment_status: null, gateway: 'Thanh toán khi giao hàng (COD)', gateway_code: 'COD', total_price: 2, currency: 'VND',
  note: 'Giao buổi sáng', customer: { id: 5, email: 'khach@example.test', phone: '0900000001', first_name: 'Khách', last_name: 'Thử' },
  shipping_address: { name: 'Khách Thử', phone: '0900000001', address1: '1 Phố Thử', ward: 'Phường Thử', district: null, province: 'Tỉnh Thử' },
  line_items: [{ id: 7, sku: 'AL-20', variant_id: 70, quantity: 2, price: 1, title: 'Hàng thử' }], cancelled_at: null, cancel_reason: null, refunds: [], ...more,
})
let folder: string, os: Served, up = false, api: Server, asked: { how: string; path: string; body?: any; auth?: string }[], theirs: { stock: number; price: number; orders: object[]; say?: number; more?: boolean }
const send = async (said: object | string, { topic = 'orders/create', secret = SECRET, seal }: { topic?: string; secret?: string; seal?: string | null } = {}) => {
  const body = typeof said === 'string' ? said : JSON.stringify(said), signed = seal === undefined ? createHmac('sha256', secret).update(body).digest('base64') : seal
  const got = await os.fetch(new Request(`${AT}/s/webhooks/haravan`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-haravan-topic': topic, ...(signed === null ? {} : { 'x-haravan-hmacsha256': signed }) }, body }), '203.0.113.9')
  return [got.status, got.headers.get('content-type')?.includes('json') ? await got.json() : null] as [number, any]
}
/** The owner, signed in: what runs by itself runs now. */
const owner = async () => {
  const got = await os.fetch(new Request(`${AT}/api/door`, { method: 'POST', headers: { origin: AT, 'content-type': 'application/json' }, body: JSON.stringify({ link: (await os.link()).split('/').at(-1) }) })), cookie = got.headers.get('set-cookie')?.split(';')[0] ?? ''
  return async (path: string) => (await os.fetch(new Request(AT + path, { method: 'POST', headers: { origin: AT, cookie, 'content-type': 'application/json' }, body: '{}' }))).json()
}
const words = () => os.box.all('notice').map((one) => one.words)
const start = async ({ on = true, shut = false, ...env }: Record<string, string | boolean> = {}) => {
  const all = shopHeld(), { online, picture } = all.table![0]!.sell!, held = { ...all, row: all.row!.map((one) => ({ ...one, values: { ...one.values, [online!]: true, [picture!]: 'https://pictures.example/a.webp' } })) }, base = `http://127.0.0.1:${(api.address() as AddressInfo).port}/com`
  up = true; os = await serve({ keep: sqliteKeep(join(folder, 'os.sqlite')), first: () => ({ ...held, house: held.house!.map((one) => ({ ...one, currency: 'VND', lang: 'vi' as const, places: on ? [...(one.places ?? []), '+haravan'] : one.places })), site: held.site!.map((one) => (shut ? { ...one, on: false } : one)) }), own, address: AT,
    env: (name) => ({ HARAVAN_WEBHOOK_SECRET: SECRET, HARAVAN_SINCE: SINCE, HARAVAN_ACCESS_TOKEN: 'made-up-token', HARAVAN_LOCATION_ID: '9', HARAVAN_API: base, ...env } as Record<string, string>)[name] })
}
beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), 'haravan-')); asked = []; theirs = { stock: 40, price: 999, orders: [] }
  api = createServer(async (request, response) => {
    let text = ''; for await (const part of request) text += part
    const path = request.url!.replace(/^\/com/, ''), body = text ? JSON.parse(text) : undefined, say = (status: number, said: unknown) => { response.writeHead(status, { 'content-type': 'application/json' }); response.end(JSON.stringify(said)) }
    asked.push({ how: request.method!, path, body, auth: request.headers.authorization })
    if (theirs.say) { if (theirs.say === 429) response.setHeader('retry-after', '7'); return say(theirs.say, { errors: 'no' }) }
    const url = new URL(path, 'http://x')
    if (url.pathname === '/orders.json') return say(200, { orders: theirs.more ? Array.from({ length: 50 }, () => theirs.orders[0]) : url.searchParams.get('page') === '1' ? theirs.orders : [] })
    if (url.pathname === '/products.json') return say(200, { products: url.searchParams.get('sku') === 'AL-20' ? [{ id: 6, variants: [{ id: 71, sku: 'AL-2', inventory_quantity: 1, price: 5 }, { id: 70, sku: 'AL-20', inventory_quantity: theirs.stock, price: theirs.price }] }] : [] })
    if (url.pathname === '/variants/70.json' && request.method === 'PUT') { theirs.price = body.variant.price; return say(200, { variant: { id: 70, price: theirs.price } }) }
    if (url.pathname === '/inventories/adjustorset.json' && request.method === 'POST') { theirs.stock = body.line_items[0].quantity; return say(200, {}) }
    say(404, {})
  })
  await new Promise<void>((done) => api.listen(0, '127.0.0.1', done))
})
const down = async () => { if (up) await os.close(); up = false }
afterEach(async () => { await down(); await new Promise((done) => api.close(done)); rmSync(folder, { recursive: true, force: true }) })

describe('an order of a Haravan shop', () => {
  it('stands here once, with who bought it, however often it is sent', async () => {
    await start(); const [status, said] = await send(order()); expect([status, said]).toMatchObject([200, { status: 'applied', did: 'created' }])
    const [mine, ...more] = os.box.all('order'); expect(more).toEqual([]); expect(mine!.who).toBe('Khách Thử')
    expect(mine!.lines[0]).toMatchObject({ count: 2, price: 1 })
    expect(mine!.placed).toMatchObject({ phone: '0900000001', to: expect.stringContaining('1 Phố Thử, Phường Thử') })
    expect(JSON.stringify(os.box.all('order'))).toContain('#WEB1001'); expect(JSON.stringify(os.box.all('order'))).toContain('Giao buổi sáng')
    for (const topic of ['orders/create', 'orders/updated', 'orders/paid']) expect((await send(order(), { topic }))[1]).toMatchObject({ status: 'duplicate' })
    expect(os.box.all('order')).toHaveLength(1)
  })
  it('costs here what the buyer paid there for the goods: their price, less every discount, and the way there only told', async () => {
    await start(); const line = (more: object) => ({ sku: 'AL-20', quantity: 2, price: '30.0000', ...more })
    // A discount that goes evenly over the pieces comes off the piece; what is left of it comes off the whole.
    await send(order({ total_price: 65, total_discounts: 15, line_items: [line({ total_discount: 10 })], shipping_lines: [{ price: 20 }], discount_codes: [{ code: 'TET' }] }))
    const [mine] = os.box.all('order'); expect(mine!.lines).toHaveLength(1); expect(mine!.lines[0]).toMatchObject({ count: 2, price: 25 })
    expect(sumOf(mine!).all).toBe(45); expect(mine!.note).toMatch(/Phí giao khách trả trên Haravan: 20 VND, chưa có trong đơn này/); expect(mine!.promo).toMatchObject({ code: 'Haravan TET', cents: 5 })
    // The same code at two prices, one of them a gift.
    await send(order({ id: 1002, total_price: 30, line_items: [line({ quantity: 1 }), line({ quantity: 1, price: 0 })] })); expect(sumOf(os.box.all('order').find((one) => one.id !== mine!.id)!).all).toBe(30)
  })
  it('whose sum does not add up is for a person, and no order is made of it', async () => {
    await start(); for (const [id, more] of [[1, { total_price: 50, total_discounts: 0 }], [2, { line_items: [{ sku: 'AL-20', quantity: 1, price: '1.5' }], total_price: 1.5 }], [3, { total_price: 3 }]] as const) expect((await send(order({ id, name: `#WEB${id}`, ...more })))[1]).toMatchObject({ status: 'told', error: 'SUM_UNCLEAR' })
    expect(os.box.all('order')).toHaveLength(0); expect(words()).toHaveLength(3); expect(words()[0]).toContain('tổng tiền')
  })
  it('says once that it was paid since, on the order, and never takes older news for newer', async () => {
    await start(); const paid = order({ financial_status: 'paid', updated_at: '2026-01-03T11:00:00+07:00' }), note = () => os.box.all('order')[0]!.note!
    await send(order({ updated_at: AFTER })); expect(note()).not.toContain('đã thanh toán'); const rang = words().length
    for (let n = 0; n < 2; n += 1) await send(paid, { topic: 'orders/paid' }); await send(order({ financial_status: 'partially_paid', updated_at: '2026-01-03T10:00:00+07:00' }), { topic: 'orders/updated' })
    expect(note().match(/đã thanh toán/g)).toHaveLength(1); expect(note()).not.toContain('một phần'); expect(words(), 'paid rings nobody').toHaveLength(rang)
    // Another sum is a bill that is wrong now: somebody hears it.
    await send(order({ financial_status: 'paid', total_price: 1, updated_at: '2026-01-03T12:00:00+07:00' }), { topic: 'orders/updated' }); expect(words()).toHaveLength(rang + 1); expect(os.box.all('order')).toHaveLength(1)
  })
  it('sent twice in the same moment stands once, and the last piece is sold once', async () => {
    await start(); await Promise.all([send(order()), send(order(), { topic: 'orders/updated' })]); expect(os.box.all('order')).toHaveLength(1)
    const many = (id: number) => order({ id, name: `#WEB${id}`, total_price: 6, line_items: [{ sku: 'AL-20', quantity: 6, price: 1 }] }), got = await Promise.all([send(many(2)), send(many(3))])
    expect(got.map(([, said]) => said.status).sort()).toEqual(['applied', 'told']); expect(os.box.all('order')).toHaveLength(2)
  })
  it('of goods that do not lie here comes in when the house sells ahead of them, and our own page still says there are none', async () => {
    const one = (id: number, sku: string, quantity = 1) => order({ id, name: `#WEB${id}`, total_price: quantity, line_items: [{ sku, quantity, price: 1 }] }), of = (sku: string) => os.box.all('row').find((row) => row.values.code === sku)!
    await start(); expect((await send(one(4, 'BK-103')))[1]).toMatchObject({ status: 'told', error: 'NOT_AVAILABLE' })
    os.box.patch('house', 'house', { sellingPolicy: { sellAhead: true } })
    for (const [id, sku, many] of [[5, 'BK-103', 1], [6, 'AL-20', 11]] as const) expect((await send(one(id, sku, many)))[1]).toMatchObject({ status: 'applied', did: 'created' })
    expect((await send(one(5, 'BK-103')))[1].status).toBe('duplicate')
    expect(os.box.all('order').filter((each) => /WEB[56]/.test(JSON.stringify(each))).map((each) => [each.state, each.lines[0]!.stock, each.lines[0]!.count])).toEqual([['confirmed', of('BK-103').id, 1], ['confirmed', of('AL-20').id, 11]])
    const goods = goodsIn(os.box, {}), ours = goods.of.get(of('BK-103').id)!; expect(ours.variants.find((each) => each.id === of('BK-103').id)!.state).toBe('out')
    os.box.patch('row', of('BK-103').id, { theirs: 'never' }); expect((await send(one(7, 'BK-103')))[1]).toMatchObject({ status: 'told', error: 'NOT_AVAILABLE' })
  })
  it('is refused with a wrong seal, with none, with no secret set, and while the block is off', async () => {
    await start(); for (const how of [{ secret: 'another' }, { seal: null }, { seal: '' }, { seal: 'x'.repeat(44) }]) expect((await send(order(), how))[0], JSON.stringify(how)).toBe(401)
    expect(os.box.all('order')).toHaveLength(0); await down()
    rmSync(folder, { recursive: true, force: true }); folder = mkdtempSync(join(tmpdir(), 'haravan-')); await start({ HARAVAN_WEBHOOK_SECRET: '' }); expect((await send(order(), { secret: 'x' }))[0]).toBe(401); await down()
    rmSync(folder, { recursive: true, force: true }); folder = mkdtempSync(join(tmpdir(), 'haravan-')); await start({ on: false }); expect((await send(order()))[0]).toBe(401); expect(os.box.all('order')).toHaveLength(0)
  })
  it('comes in too while our own web shop is shut', async () => { await start({ shut: true }); expect((await send(order()))[1]).toMatchObject({ did: 'created' }); expect((await os.fetch(new Request(`${AT}/s/`), '203.0.113.9')).status).toBe(404) })
  it('is called off when it is called off there, also when the news comes twice', async () => {
    await start(); await send(order()); const gone = order({ cancelled_at: '2026-01-03T10:00:00+07:00', cancel_reason: 'customer' })
    expect((await send(gone, { topic: 'orders/cancelled' }))[1]).toMatchObject({ did: 'cancelled' }); expect(os.box.all('order')[0]!.state).toBe('cancelled'); const said = words().length
    expect((await send(gone, { topic: 'orders/updated' }))[1]).toMatchObject({ status: 'duplicate' }); expect(words()).toHaveLength(said)
  })
  it('never comes in after it was called off, whichever news is first', async () => { await start(); await send(order({ cancelled_at: AFTER }), { topic: 'orders/cancelled' }); await send(order()); expect(os.box.all('order')).toHaveLength(0) })
  it('from before the move stays with whoever has it already', async () => { await start(); expect(await send(order({ created_at: '2026-01-02T21:59:00+07:00' }))).toMatchObject([200, { status: 'ignored' }]); expect(os.box.all('order')).toHaveLength(0); expect(words()).toEqual([]) })
  it('that cannot come in is told to staff, once, and Haravan is not asked to send it for ever', async () => {
    await start(); const line = (sku: string, quantity = 1) => ({ line_items: [{ sku, quantity, price: 1 }] })
    const all = [order({ id: 1, name: '#WEB1', ...line('NO-SUCH') }), order({ id: 2, name: '#WEB2', ...line('AL-20', 5000) }), order({ id: 3, name: '#WEB3', line_items: [{ sku: null, quantity: 1, price: 1 }] })]
    for (const one of [...all, ...all]) expect((await send(one))[0]).toBe(200)
    expect(os.box.all('order')).toHaveLength(0); expect(words()).toHaveLength(3); for (const name of ['#WEB1', '#WEB2', '#WEB3', 'NO-SUCH']) expect(words().join('\n')).toContain(name)
    await send(order()); const changed = order(line('AL-20', 3)); await send(changed, { topic: 'orders/updated' }); await send(changed, { topic: 'orders/updated' })
    expect(os.box.all('order')).toHaveLength(1); expect(os.box.all('order')[0]!.lines[0]!.count).toBe(2); expect(words().filter((one) => one.includes('#WEB1001: đã đổi'))).toHaveLength(1)
  })
  it('says no money back by itself: a refund is for a person', async () => { await start(); await send(order()); expect((await send(order({ refunds: [{ id: 4, refund_line_items: [{ quantity: 1, line_item: { sku: 'AL-20' } }] }] }), { topic: 'refunds/create' }))[1]).toMatchObject({ did: 'asked' }); expect(os.box.all('order')[0]!.state).not.toBe('cancelled') })
  it('passes over news of another kind, and words that are no order', async () => { await start(); expect(await send({ id: 1 }, { topic: 'products/update' })).toMatchObject([200, { status: 'ignored' }]); expect((await send('{', {}))[0]).toBe(422); expect((await send({ id: 'x' }))[0]).toBe(422) })
  it('that was missed is fetched, and counts once with the one that was sent', async () => {
    theirs.orders = [order(), order({ id: 1002, name: '#WEB1002', total_price: 1, line_items: [{ sku: 'AL-20', quantity: 1, price: 1 }] }), order({ id: 9, created_at: '2026-01-01T09:00:00+07:00' })]; await start(); await send(order())
    const run = await owner(); expect(await run('/api/jobs/own-haravan-fetch')).toMatchObject({ did: 1 }); expect(os.box.all('order')).toHaveLength(2)
    const before = asked.length; await run('/api/jobs/own-haravan-fetch'); expect(asked.length).toBeGreaterThan(before); expect(os.box.all('order')).toHaveLength(2); expect(asked.every((one) => one.how === 'GET' && one.auth === 'Bearer made-up-token')).toBe(true)
  })
  it('that did not all fit in one look is not passed over in silence', async () => {
    theirs.orders = [order()]; theirs.more = true; await start(); const run = await owner(); await vi.waitFor(async () => expect(await run('/api/jobs/own-haravan-fetch')).toMatchObject({ why: expect.stringContaining('a thousand Haravan orders') }), 10_000); expect(os.box.all('order'), 'what was seen came in').toHaveLength(1)
    expect(asked.filter((one) => one.path.startsWith('/orders.json')).every((one) => one.path.includes('order=updated_at+asc'))).toBe(true)
  })
  it('is let in however many came before it, while a flood without our seal is held back', async () => {
    await start(); const flood = []; for (let n = 0; n < 640; n += 1) flood.push((await send('{}', { topic: 'products/update' }))[0]); expect(new Set(flood)).toEqual(new Set([200]))
    for (let n = 0; n < 601; n += 1) await send('{}', { secret: 'another' }); expect((await send('{}', { secret: 'another' }))[0]).toBe(429)
  })
})

describe('what is left and what it costs', () => {
  const offer = { id: 'r', code: 'AL-20', name: 'x', brand: '', group: '', cents: 3800, currency: 'VND', n: 4 }, signal = new AbortController().signal
  const way = (more: Record<string, string> = {}) => haravan.outways(async () => ({ secret: SECRET, since: SINCE, token: 'made-up-token', location: '9', api: `http://127.0.0.1:${(api.address() as AddressInfo).port}/com`, ...more }))[0]!
  it('goes out only for the code it is about, and is read back from there', async () => {
    await way().send(offer, signal); expect(theirs).toMatchObject({ stock: 4, price: 3800 }); expect(await way().readBack('AL-20', signal)).toEqual({ n: 4, cents: 3800 }); expect(await way().readBack('AL-9', signal)).toBeNull()
    expect(asked.find((one) => one.path.startsWith('/inventories'))!.body).toEqual({ location_id: 9, type: 'set', reason: 'correction', line_items: [{ product_variant_id: 70, quantity: 4 }] })
    asked = []; await way().sendFields!({ code: 'AL-20', currency: 'VND', n: 2, command: 'c' }, signal); expect(theirs).toMatchObject({ stock: 2, price: 3800 }); expect(asked.filter((one) => one.how !== 'GET')).toHaveLength(1)
  })
  it('is not sent for what they do not have, for other money, or uncounted; and what nobody could say is unsure', async () => {
    await expect(way().send({ ...offer, code: 'AL-9' }, signal)).rejects.toBeInstanceOf(Refused); await expect(way().send({ ...offer, currency: 'GBP' }, signal)).rejects.toBeInstanceOf(Refused)
    asked = []; await way().send({ ...offer, n: null }, signal); expect(asked.some((one) => one.path.startsWith('/inventories'))).toBe(false)
    theirs.say = 503; await expect(way().send(offer, signal)).rejects.toBeInstanceOf(Unsure); theirs.say = 429; await expect(way().send(offer, signal)).rejects.toMatchObject({ wait: 7_000 }); theirs.say = 401; await expect(way().send(offer, signal)).rejects.toBeInstanceOf(Refused)
  })
  it('never touches what their product says: whatever is emptied here, only the count and the price of that code are ever written there', async () => {
    await start(); const run = await owner(), goods = os.box.all('row').find((row) => row.values.code === 'AL-20')!, sell = os.box.one('table', goods.table)!.sell!
    os.box.put('stall', { id: 's1', name: 'Haravan', way: 'haravan.shop', key: 'k'.repeat(24), on: true, keep: 1, by: 'me', at: 1 }); await run('/api/jobs/stalls'); asked = []
    // Words, category, weight, barcode and photo gone here, and another price.
    os.box.patch('row', goods.id, { values: { [sell.code!]: 'AL-20', [sell.price]: 41, [sell.online!]: true } }); await run('/api/jobs/stalls')
    // And without any price or name: nothing is said about a price at all.
    os.box.patch('row', goods.id, { values: { [sell.code!]: 'AL-20', [sell.online!]: true } }); await send(order()); await run('/api/jobs/stalls')
    const wrote = asked.filter((one) => one.how !== 'GET'); expect(wrote.length).toBeGreaterThan(0)
    for (const { how, path, body } of wrote) {
      const price = how === 'PUT' && path === '/variants/70.json' && body
      if (price) { expect(Object.keys(price)).toEqual(['variant']); expect(Object.keys(price.variant).sort()).toEqual(['id', 'price']); expect(price.variant.price).toBeGreaterThan(0) }
      else { expect([how, path]).toEqual(['POST', '/inventories/adjustorset.json']); expect(Object.keys(body).sort()).toEqual(['line_items', 'location_id', 'reason', 'type']); expect(Object.keys(body.line_items[0]).sort()).toEqual(['product_variant_id', 'quantity']) }
    }
  })
  it('stays here until the owner turned it on', async () => {
    await start(); const run = await owner(), wrote = () => asked.filter((one) => one.how !== 'GET'); await run('/api/jobs/stalls'); expect(wrote()).toEqual([])
    const stall = { id: 's1', name: 'Haravan', way: 'haravan.shop', key: 'k'.repeat(24), on: false, keep: 1, by: 'me', at: 1 }; os.box.put('stall', stall); await run('/api/jobs/stalls'); expect(wrote()).toEqual([])
    os.box.patch('stall', 's1', { on: true }); await run('/api/jobs/stalls'); expect(wrote(), 'the first time it only looks').toEqual([])
    await send(order()); await run('/api/jobs/stalls'); expect(theirs).toMatchObject({ stock: 9, price: 38 })
    asked = []; os.box.patch('stall', 's1', { on: false }); await send(order({ id: 1003, name: '#WEB1003' })); await run('/api/jobs/stalls'); expect(wrote()).toEqual([])
  })
  it('rests as long as Haravan says, and a person hears it when five times in a row nothing got through', async () => {
    await start(); const run = await owner(); os.box.put('stall', { id: 's1', name: 'Haravan', way: 'haravan.shop', key: 'k'.repeat(24), on: true, keep: 1, by: 'me', at: 1 }); await run('/api/jobs/stalls'); await send(order())
    const clock = vi.spyOn(Date, 'now'), at = Date.now(), pass = async (after: number) => { clock.mockReturnValue(at + after); asked = []; await run('/api/jobs/stalls'); return asked.length }, rang = words().length
    try {
      theirs.say = 429; expect(await pass(0), 'it stops at the first').toBe(1); expect(await pass(6_000), 'still resting').toBe(0); for (const n of [2, 3, 4]) expect(await pass(n * 8_000)).toBe(1)
      expect(words()).toHaveLength(rang); await pass(40_000); const told = words().slice(rang); expect(told.length).toBeGreaterThan(0); expect(told[0]).toContain('Haravan'); await pass(48_000); expect(words()).toHaveLength(rang + told.length)
      theirs.say = 0; await pass(56_000); expect(theirs).toMatchObject({ stock: 9, price: 38 })
    } finally { clock.mockRestore() }
  })
})
