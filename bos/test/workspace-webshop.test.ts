// origin: siso build. An order from the web that waits: its goods lie aside until somebody says yes, and after so many days they are for sale again, while the order stays.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Order } from '../workspace/src/base/model.ts'
import { bring } from '../workspace/src/order-rules/acts.ts'
import { wrongOrder } from '../workspace/src/order-rules/order.ts'
import { keep, letGo } from '../workspace/src/order-rules/shelf.ts'
import { daysOf, endHolds, heldIn, holdFor, isWaiting } from '../workspace/src/order-rules/waits.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { goodsIn } from '../workspace/src/shop/goods.ts'
import { EN } from '../workspace/src/shop/words/en.ts'
import { standOf } from '../workspace/src/stock/stock.ts'
import { shopHeld } from './shop-goods.ts'

const DAY = 86_400_000, NOW = new Date(2026, 5, 16, 12).getTime()
const web = (more: Partial<Order> = {}): Order => ({ id: 'w1', number: 'W1', who: 'Ada Marsh', lines: [{ id: 'l1', words: 'Kettle', count: 2, price: 4900, tax: '0', stock: 'kettle-green' }], taxIn: true, currency: 'GBP', state: 'draft', steps: [], from: 'web', by: 'me', at: NOW, placed: { way: 'home', phone: '020 7946 0100', pay: 'transfer', lang: 'en', thread: '' }, ...more })
const withOrder = (more: Partial<Order> = {}) => { const box = new Box(memorySource(), shopHeld()); box.put('order', web(more)); return box }
const free = (box: Box, id = 'kettle-green') => { const row = box.one('row', id)!, one = standOf(box, box.one('table', row.table)!, row); return one.level! - one.held }

describe('an order from the web that waits', () => {
  it('has its goods kept, and nothing has left the shelf', () => {
    const box = withOrder(), before = free(box); expect(before).toBe(2)
    holdFor(box, 'w1', 14, NOW); const one = box.one('order', 'w1')!
    expect(free(box)).toBe(0); expect(heldIn(box, one)).toEqual({ n: 2, all: 2 }); expect(isWaiting(one)).toBe(true); expect(one.placed!.holds).toEqual({ until: NOW + 14 * DAY }); expect(one.state).toBe('draft')
    expect(goodsIn(box).of.get('kettle-green')!.variants.find((each) => each.id === 'kettle-green')).toMatchObject({ state: 'out', free: 0, kept: true })
  })
  it('lets go of them after so many days, once, and is still there to say yes to', () => {
    const box = withOrder(); holdFor(box, 'w1', 14, NOW)
    expect(endHolds(box, NOW + 14 * DAY - 1)).toBe(0); expect(free(box)).toBe(0)
    expect(endHolds(box, NOW + 14 * DAY)).toBe(1); expect(free(box)).toBe(2)
    expect(box.one('order', 'w1')!.state).toBe('draft'); expect(box.one('order', 'w1')!.placed!.holds!.ended).toBe(NOW + 14 * DAY)
    const trips = box.all('trip').length; expect(endHolds(box, NOW + 15 * DAY)).toBe(0); expect(box.all('trip')).toHaveLength(trips)
    bring(box, 'w1', 'confirmed'); expect(free(box)).toBe(0); expect(box.one('order', 'w1')!.state).toBe('confirmed')
  })
  it('keeps them after a yes however long it takes, and gives them back on a no', () => {
    const box = withOrder(); holdFor(box, 'w1', 1, NOW); bring(box, 'w1', 'confirmed'); expect(endHolds(box, NOW + 90 * DAY)).toBe(0); expect(free(box)).toBe(0)
    const other = withOrder(); holdFor(other, 'w1', 1, NOW); bring(other, 'w1', 'cancelled', 'No answer'); expect(free(other)).toBe(2); expect(endHolds(other, NOW + 90 * DAY)).toBe(0)
  })
  it('frees what a changed order no longer names, and keeps no more than there are', () => {
    const box = withOrder(); holdFor(box, 'w1', 14, NOW); box.patch('order', 'w1', { lines: [{ id: 'l1', words: 'Mug', count: 1, price: 900, tax: '0', stock: 'mug' }] }); keep(box, box.one('order', 'w1')!)
    expect(free(box)).toBe(2); letGo(box, box.one('order', 'w1')!)
    const many = withOrder({ lines: [{ id: 'l1', words: 'Kettle', count: 5, price: 4900, tax: '0', stock: 'kettle-green' }] }); holdFor(many, 'w1', 14, NOW); expect(heldIn(many, many.one('order', 'w1')!)).toEqual({ n: 2, all: 5 }); expect(free(many)).toBe(0)
  })
  it('is never thrown away while it waits: a yes or a no is said', () => { const one = web(), none = { money: false, billed: false }; expect(wrongOrder(one, null, none)).toBe('kept'); expect(wrongOrder({ ...one, placed: undefined }, null, none)).toBeUndefined() })
  it('takes no nonsense for the days', () => { expect([undefined, {}, { days: 0 }, { days: 2.5 }, { days: 9999 }, { days: 7 }].map(daysOf)).toEqual([14, 14, 14, 14, 14, 7]) })
})

describe('over the server', () => {
  let folder: string, os: Served
  beforeEach(async () => { folder = mkdtempSync(join(tmpdir(), 'os-hold-')); os = await serve({ keep: sqliteKeep(folder), first: shopHeld }) })
  afterEach(async () => { await os.close(); rmSync(folder, { recursive: true, force: true }) })
  const AT = 'http://os.test', CART = { cookie: 'cart=kettle-green~2' }
  const ask = async (path: string, body?: Record<string, string>, headers: Record<string, string> = {}) => { const got = await os.fetch(new Request(AT + path, body ? { method: 'POST', headers: { origin: AT, 'content-type': 'application/x-www-form-urlencoded', ...headers }, body: new URLSearchParams(body).toString() } : { headers }), '10.0.0.1'); return { to: got.headers.get('location'), text: await got.text() } }
  const place = () => ask('/s/checkout', { name: 'Ada Marsh', phone: '020 7946 0100', email: '', street: '4 Mill Lane', ward: '', city: 'Wexmoor', post: '', way: 'home', pay: 'delivery', once: 'one-order-from-one-form', seen: '10300', goods: 'kettle-green~2', do: 'place' }, CART)
  it('says yes at once where nobody asked it to wait', async () => { await place(); expect(os.box.all('order')[0]?.state).toBe('confirmed') })
  it('waits where the shop says so, tells the shopper, and the last ones are said to be kept', async () => {
    const site = os.box.all('site').find((one) => one.kind === 'shop')!; os.box.patch('site', site.id, { shop: { ...site.shop, asks: { days: 3 } } })
    const { to } = await place(), order = os.box.all('order')[0]!; expect(order.state).toBe('draft'); expect(order.placed!.holds!.until - order.at).toBe(3 * DAY); expect(heldIn(os.box, order).n).toBe(2)
    const page = await ask(new URL(to!, AT).pathname); expect(page.text).toContain(EN.stepAsk); expect(page.text).toContain(EN.onAskKept)
    expect((await ask('/s/products/brook-kettle/kettle-green')).text).toContain(EN.keptNote)
    endHolds(os.box, order.at + 3 * DAY); expect((await ask('/s/products/brook-kettle/kettle-green')).text).not.toContain(EN.keptNote); expect((await ask(new URL(to!, AT).pathname)).text).not.toContain(EN.onAskKept)
  })
})
