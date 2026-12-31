import { mkdtempSync, rmSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readShare } from '../workspace/src/shop/lib/cart.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { shopHeld } from './shop-goods.ts'

it('reads clipped and encoded links, rejecting malformed codes and quantities', () => {
  expect(readShare('#gio=SKU1~2,SKU2~%7E3,BAD!~1,SKU1~1,SKU3')).toEqual([{ sku: 'SKU1', qty: 3 }, { sku: 'SKU3', qty: 1 }])
  expect(readShare('#gio=B.K-1%7e3,BA~0,-1~2,no~-2,qty~2.5,cost~1~100')).toEqual([{ sku: 'B.K-1', qty: 3 }])
  expect(readShare('#gio=Q~18,Q~9')[0]?.qty).toBe(20)
  expect(readShare('#gio=' + Array.from({ length: 40 }, (_, n) => 'SKU' + n).join(','))).toHaveLength(30)
  expect(readShare('#gio=' + 'x'.repeat(41))).toEqual([])
})
describe('shared cart', () => {
  const at = 'http://shop.test', url = at + '/s/cart'
  let os: Served, folder: string
  beforeEach(async () => {
    folder = mkdtempSync('/tmp/shop-share-')
    os = await serve({ keep: sqliteKeep(folder), first: shopHeld })
  })
  afterEach(async () => { await os.close(); rmSync(folder, { recursive: true, force: true }) })
  const get = async (cart: string) => (await os.fetch(new Request(url, { headers: { cookie: 'cart=' + cart } }), '10.0.0.1')).text()
  const post = (body: string, cart = 'pan~1') => os.fetch(new Request(url, { method: 'POST', body: new URLSearchParams(body),
    headers: { origin: at, cookie: 'cart=' + cart, 'x-shop': '1' } }), '10.0.0.1')
  const shared = '&previous=pan~1&sku=BK-101&qty=2&id=kettle-red'
  it('shares only SKU and count, and separately offers a current chat summary', async () => {
    const page = await get('pan~1.kettle-red~2')
    expect(page).toContain('data-share="/s/cart#gio=AL-20~1,BK-101~2"')
    expect(page).toContain('data-message="Alder frying pan × 1 £38')
    expect(page).toMatch(/Brook kettle[^"]*× 2 £98/)
    expect((await get('pan~1.unknown~1'))).not.toContain('#gio=')
  })
  it('previews current prices and stock without changing the visitor’s cookie', async () => {
    os.box.patch('row', 'kettle-red', { values: { ...os.box.one('row', 'kettle-red')!.values, price: 51 } })
    const response = await post('do=inspect&sku=BK-101&sku=JG-1&sku=hidden&price=1')
    expect(response.headers.has('set-cookie')).toBe(false)
    expect(await response.json()).toEqual([expect.objectContaining({ sku: 'BK-101', label: expect.stringContaining('£51'), ok: true }),
      expect.objectContaining({ sku: 'JG-1', ok: false })])
    expect(os.box.all('order')).toHaveLength(0)
  })
  it('merges, replaces, rejects a stale second click and offers undo', async () => {
    const merge = await post('do=merge' + shared)
    expect(merge.headers.get('set-cookie')).toContain('cart=pan~1.kettle-red~2;')
    const text = await merge.text()
    expect(text).toContain('name="restore" value="pan~1"')
    expect((await post('do=merge' + shared, 'pan~1.kettle-red~2')).headers.get('set-cookie')).toContain('cart=pan~1.kettle-red~2;')
    expect((await post('do=replace' + shared)).headers.get('set-cookie')).toContain('cart=kettle-red~2;')
    expect((await post('do=restore&previous=kettle-red~2&restore=pan~1', 'kettle-red~2')).headers.get('set-cookie')).toContain('cart=pan~1;')
  })
  it('will not replace a cart with ambiguous, missing, unavailable, tampered or overstock lines', async () => {
    for (const line of ['sku=JG-1&qty=1&id=jug', 'sku=BK-101&qty=7&id=kettle-red', 'sku=BK-101&qty=2&id=pan','sku=missing&qty=1&id=missing'])
      expect((await post('do=replace&previous=pan~1&' + line)).headers.get('set-cookie')).toContain('cart=pan~1;')
    os.box.patch('row', 'mug', { values: { ...os.box.one('row', 'mug')!.values, code: 'BK-101' } })
    expect((await post('do=replace' + shared)).headers.get('set-cookie')).toContain('cart=pan~1;')
    expect(await get('kettle-red~1')).not.toContain('#gio=')
  })
})
