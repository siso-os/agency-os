import { mkdtempSync, rmSync } from 'node:fs'
import { expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { goodsIn } from '../workspace/src/shop/goods.ts'
import { moveShop, exportMoves, oldUrls, oldHoldings, oldPath } from '../workspace/src/shop/move.ts'
import { serve } from '../workspace/src/server/server.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { shopHeld } from './shop-goods.ts'

const goods = () => goodsIn(new Box(memorySource(), shopHeld()))
const cook = '/collections/cooking/goods.cook', kettle = '/products/brook-kettle/kettle-red'
it('keeps live addresses, maps product, shelf, brand and policy slugs and exports both spellings', () => {
  const rows = moveShop(goods(), [{ slug: 'refund-policy' }], oldUrls(['https://old.test/products/brook-kettle/', kettle, '/collections/cooking',
    '/collections/brands', '/collections/brook', '/collections/all/', '/pages/refund-policy', '/policies/refund-policy', '/read/refund-policy']))
  expect(rows.map(row => row.to)).toEqual([kettle, cook, '/brands', '/collections/all?brand=Brook', '/read/refund-policy', '/read/refund-policy'])
  for (const row of rows) {
    expect(rows.some(other => other.from === row.to.split('?')[0])).toBe(false)
    expect(row.to).not.toBe('/')
    expect(exportMoves(rows, false)).toContain(row.from + '/ ' + row.to + ' 301')
    expect(exportMoves(rows, true)).toContain('redir ' + row.from + ' ' + row.to + ' 301')
  }
})
it('prefers the longest matching brand, with no empty category filters', () => {
  const store = goods()
  store.byId.get('pan')!.brand = 'Brook Pro'
  store.byId.get('mug')!.brand = 'Pro'
  const rows = moveShop(store, [], oldUrls({ collections: ['cooking-brook-pro', 'cooking-pro'] }))
  expect(rows[0]!.to).toBe(cook + '?brand=Brook%20Pro')
  expect(rows[1]!.to).not.toContain('brand=Pro')
})
it('uses actual holdings and includes the exact 80 and 50 percent boundaries', () => {
  const rows = moveShop(goods(), [], oldUrls({ products: ['old-pot', 'old-mug'], collections: ['summer', 'mixed', 'cutoff', 'half', 'mostly-one', 'lamps-sale'] }), oldHoldings({
    products: { 'old-pot': { type: 'Cooking', vendor: 'Tide' }, 'old-mug': { vendor: 'Tide' } },
    collections: {
      summer: { count: 10, types: { Cooking: 9, Lamps: 1 } },
      mixed: { count: 10, types: { Cooking: 4, Lamps: 4, Other: 2 } },
      cutoff: { count: 10, types: { Cooking: 8 } },
      half: { count: 10, types: { Cooking: 5 } },
      'mostly-one': { count: 10, vendors: { Brook: 8 } },
    },
  }))
  expect(rows.map(r => r.rule)).toEqual(['type', 'vendor', 'type', 'all', 'type', 'group', 'vendor', 'near'])
  expect(rows[2]!.to).toBe(cook)
  expect(rows[3]!.to).toBe('/collections/all')
})
it('refuses unsupported addresses and malformed counts', () => {
  for (const path of ['//outside.test', '/bad\nline', '/**', '/bad/%0A', '/a/%2f', '/a/../b', '/a/%7Bhello%7D']) expect(oldPath(path)).toBeUndefined()
  expect(() => oldHoldings({ collections: { one: { count: 3, types: { books: 4 } } } })).toThrow()
  expect(() => oldUrls({ products: [{}] })).toThrow()
})
it('only serves reviewed single-hop destinations that still exist in this shop, preserving language', async () => {
  const folder = mkdtempSync('/tmp/shop-move-'), os = await serve({ keep: sqliteKeep(folder), first: shopHeld })
  const get = (path: string) => os.fetch(new Request('http://shop.test/s/' + path), '10.0.0.1')
  try {
    os.box.patch('site', 'shop', { shop: { ...os.box.one('site', 'shop')!.shop, redirects: {
      '/products/old': kettle, '/pages/loop': '/pages/other', '/pages/other': '/brands', '/pages/bad': '//other.test', '/pages/home': '/', '/pages/stale': '/products/bad/kettle-red',
    } } })
    const res = await get('vi/products/old/')
    expect(res.status).toBe(301)
    expect(res.headers.get('location')).toBe('/s/vi' + kettle)
    expect((await get('vi' + kettle)).status).toBe(200)
    expect((await get('brands')).status).toBe(200)
    for (const path of ['loop','bad','home','stale']) expect((await get('pages/' + path)).status).toBe(404)
    os.box.patch('site', 'shop', { shop: { ...os.box.one('site', 'shop')!.shop, only: ['goods.light'] } })
    expect((await get('products/old')).status).toBe(404)
  } finally { await os.close(); rmSync(folder, { recursive: true, force: true }) }
})
