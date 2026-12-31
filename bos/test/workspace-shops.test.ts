// origin: siso build. Several shops on the web from one back office: each at its own place with its own name and shelves, one store behind
// them, and at an address of its own a shop is all there is.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Route, Site } from '../workspace/src/base/model.ts'
import { pageIn } from '../workspace/src/server/due.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { answering } from '../workspace/src/server/start.ts'
import { paperOf } from '../workspace/src/print/papers.ts'
import type { Shopfront } from '../workspace/src/shop/settings.ts'
import { atHost, cameTo, hostSaid, shopAt, shopsOf, slugFor, startsWith } from '../workspace/src/shop/shops.ts'
import { outside } from '../workspace/src/hands/outside.ts'
import { another, orderedIn, shelvesIn } from '../workspace/src/shop-desk/which.ts'
import { HOME_GOODS, SHOP, shopHeld } from './shop-goods.ts'

const HOUSE = 'https://work.alder.example', LAMPS = 'https://lamps.example', TABLE = HOME_GOODS.id, WHO = { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64; rv:130.0) Gecko/20100101 Firefox/130.0' }
const lamps = (more: Partial<Shopfront> = {}, site: Partial<Site> = {}): Site => ({ ...SHOP, id: 'lamps', key: 'lampslampslampslampslamps', ...site, shop: { ...startsWith(SHOP.shop), slug: 'lamps', name: 'Lamp & Shade', seller: 'Lamp & Shade, 3 Kiln Road', only: [`${TABLE}.light`, `${TABLE}.cook`], ...more } })

describe('which shop an address is of', () => {
  const here = { all: () => [SHOP, lamps({ host: 'lamps.example', hostAt: 1 })] } as unknown as Parameters<typeof shopAt>[0]
  it('knows the main one, a further one, and what follows', () => {
    expect(shopAt(here, '/s/cart')).toMatchObject({ site: { id: 'shop' }, base: '/s', path: '/cart' }); expect(shopAt(here, '/s')).toMatchObject({ base: '/s', path: '' })
    expect(shopAt(here, '/shops/lamps/products/x')).toMatchObject({ site: { id: 'lamps' }, base: '/shops/lamps', path: '/products/x' })
    expect(shopAt(here, '/shops/none/')?.site).toBeUndefined(); for (const none of ['/shops', '/shops/', '/shop/x', '/sx', '/shops/../s/']) expect(shopAt(here, none)).toBeUndefined()
    expect(shopsOf(here).map((one) => one.id)).toEqual(['shop', 'lamps'])
  })
  it('reads an address as somebody types it, and takes none that is none', () => {
    expect(['https://www.Lamps.Example/', 'lamps.example:443', ' lamps.example/cart?x=1 ', 'đèn.vn'].map(hostSaid)).toEqual(['lamps.example', 'lamps.example', 'lamps.example', 'xn--n-7fa6j.vn'])
    for (const none of ['', 'localhost', '10.0.0.4', 'lamps', 'a b.example', 'http://', '[::1]', '-x.example.']) expect(hostSaid(none), none).toBeUndefined()
  })
  it('gives an address of its own only to a shop that was seen there, and never the one the house works at', () => {
    expect(atHost(here, 'WWW.lamps.example:443')?.id).toBe('lamps'); expect(atHost(here, 'lamps.example', 'lamps.example')).toBeUndefined(); expect(atHost(here, 'other.example')).toBeUndefined()
    expect(atHost({ all: () => [lamps({ host: 'lamps.example' })] } as unknown as typeof here, 'lamps.example')).toBeUndefined()
  })
  it('finds a name for the address that is free', () => { expect([slugFor(here, 'Lamps'), slugFor(here, 'Đèn & Chao'), slugFor(here, '!!')]).toEqual(['lamps-2', 'den-chao', 'shop']) })
})

describe('two shops from one back office', () => {
  let folder: string, os: Served, jar: Map<string, string>
  beforeEach(async () => { folder = mkdtempSync(join(tmpdir(), 'shops-')); jar = new Map(); os = await serve({ keep: sqliteKeep(folder), first: () => ({ ...shopHeld(), site: [SHOP, lamps()] }), address: HOUSE }) })
  afterEach(async () => { await os.close(); rmSync(folder, { recursive: true, force: true }) })
  const ask = async (at: string, path: string, body?: Record<string, string>, headers: Record<string, string> = {}) => {
    const cookie = [...jar].map(([key, value]) => `${key}=${value}`).join('; '), got = await answering(os, {}, async () => new Response('THE WORKSPACE', { status: 200 }), HOUSE)(new Request(at + path, { method: body ? 'POST' : 'GET', headers: { origin: at, ...(cookie ? { cookie } : {}), ...(body ? { 'content-type': 'application/x-www-form-urlencoded' } : {}), ...headers }, ...(body ? { body: new URLSearchParams(body).toString() } : {}) }), '10.0.0.1')
    return { status: got.status, to: got.headers.get('location'), sets: got.headers.getSetCookie(), type: got.headers.get('content-type') ?? '', text: await got.text() }
  }
  const set = (part: Partial<Shopfront>) => { const one = os.box.one('site', 'lamps')!; os.box.put('site', { ...one, shop: { ...one.shop, ...part } }) }
  const goods = (text: string) => ({ lamp: /cord-lamp|products\/[a-z0-9-]*lamp/i.test(text), kettle: /products\/[a-z0-9-]*kettle/.test(text), chair: /\/products\/[a-z0-9-]*(chair|stool)/.test(text) })

  it('reports whether the main shop is on, even when a second shop stays open, and which commit runs', async () => {
    vi.stubEnv('FOLLOW_VERSION', 'v1'); vi.stubGlobal('__APP_BUILD__', { commit: '0123abc', changed: false, kit: 'v1' })
    const built = { commit: '0123abc', changed: false, kit: 'v1' }
    try {
      const version = async () => JSON.parse((await ask(HOUSE, '/health?version=1')).text)
      expect(await version()).toEqual({ version: 'v1', shop: true, ...built })
      os.box.put('site', { ...SHOP, on: false })
      expect(await version()).toEqual({ version: 'v1', shop: false, ...built })
      expect((await ask(HOUSE, '/s/')).status).toBe(404)
      expect((await ask(HOUSE, '/health')).text).toBe('ok')
    } finally { vi.unstubAllEnvs(); vi.unstubAllGlobals() }
  })
  it('stand side by side: each with its own name, its own addresses and its own shelves', async () => {
    const main = await ask(HOUSE, '/s/search'), more = await ask(HOUSE, '/shops/lamps/search')
    expect([main.status, more.status]).toEqual([200, 200]); expect(main.text).toContain('Alder and Row'); expect(more.text).toContain('Lamp &amp; Shade'); expect(more.text).not.toContain('Alder and Row')
    expect(goods(main.text)).toMatchObject({ kettle: true, chair: true }); expect(goods(more.text)).toMatchObject({ kettle: true, chair: false })
    expect(more.text).toContain('href="/shops/lamps/'); expect(more.text).not.toMatch(/(?:href|src|action)="\/s\//); expect(main.text).not.toContain('/shops/lamps')
    const [css] = /\/shops\/lamps\/a\/[\w-]+\.css/.exec(more.text) ?? [], [js] = /\/shops\/lamps\/a\/[\w-]+\.js/.exec(more.text) ?? []
    expect((await ask(HOUSE, css!)).type).toContain('text/css'); expect((await ask(HOUSE, js!)).text).toContain('"/shops/lamps"')
    expect((await ask(HOUSE, '/shops/lamps')).to).toBe('/shops/lamps/'); expect((await ask(HOUSE, '/shops/none/')).status).toBe(404)
  })
  it('do not sell what is not on their shelves, not even to somebody who knows its address', async () => {
    const chair = os.box.all('row').find((one) => one.values.kind === 'sit')!
    expect((await ask(HOUSE, `/shops/lamps/products/x/${chair.id}`)).status).toBe(404)
    await ask(HOUSE, '/shops/lamps/cart', { add: chair.id }); expect(decodeURIComponent(jar.get('cart') ?? '')).not.toContain(chair.id)
  })
  const buy = async (at: string, base: string) => {
    jar.set('cart', 'kettle-green~2')
    return ask(at, `${base}/checkout`, { name: 'Ada Marsh', phone: '020 7946 0100', email: '', street: '4 Mill Lane', ward: '', city: 'Wexmoor', post: '', way: 'home', pay: 'delivery', once: 'one-order-from-one-form', seen: '10300', goods: 'kettle-green~2', do: 'place' })
  }
  it('sell from one store: an order says which shop it came through, its paper has that name, and the other one has less left', async () => {
    const placed = await buy(HOUSE, '/shops/lamps'); expect(placed.to).toMatch(/^\/shops\/lamps\/orders\/.{16,}#new$/); expect(placed.sets[0]).toContain('Path=/shops/lamps;')
    const [order] = os.box.all('order'); expect(order?.placed?.shop).toBe('lamps')
    expect(paperOf(os.box, { of: 'order', id: order!.id })).toMatchObject({ head: { name: 'Lamp & Shade' } })
    const left = await ask(HOUSE, (await ask(HOUSE, '/s/products/x/kettle-green')).to!); expect(left.text).toMatch(/Sold out|All kept|kept/i)
expect(cameTo(os.box, order!.placed!.thread)?.id).toBe('shop')
  })
  it('knows from which one somebody wrote in', async () => {
    set({ ask: true }); const sent = await ask(HOUSE, '/shops/lamps/ask', { q: 'Is the cord long enough?', reach: 'ada@example.com', name: 'Ada' })
    expect(sent.to).toContain('/shops/lamps/ask'); const thread = os.box.all('thread').at(-1); expect(cameTo(os.box, thread!.id)?.id).toBe('lamps')
  })
  it('says nothing about a shop in an order from the main one', async () => { await buy(HOUSE, '/s'); expect(os.box.all('order')[0]?.placed).not.toHaveProperty('shop') })

  describe('at an address of its own', () => {
    beforeEach(() => set({ host: 'lamps.example', hostAt: 1 }))
    it('begins at the root, and sells there', async () => {
      const front = await ask(LAMPS, '/'); expect(front.status).toBe(200); expect(front.text).toContain('Lamp &amp; Shade'); expect(front.text).not.toMatch(/(?:href|src|action)="\/(?:s|shops)\//); expect(front.text).toMatch(/href="\/products/)
      expect((await ask(LAMPS, /\/a\/[\w-]+\.css/.exec(front.text)![0])).type).toContain('text/css')
      const placed = await buy(LAMPS, ''); expect(placed.to).toMatch(/^\/orders\/.{16,}#new$/); expect(placed.sets[0]).toMatch(/Path=\/;.*Secure/); expect(os.box.all('order')[0]?.placed?.shop).toBe('lamps')
      expect((await ask(LAMPS, '/sitemap.xml')).text).toContain('<loc>https://lamps.example/products/'); expect((await ask(LAMPS, '/robots.txt')).text).toContain('Sitemap: https://lamps.example/sitemap.xml')
    })
    it('has no door to the workspace there, whatever is asked', async () => {
      for (const path of ['/index.html', '/api/me', '/api/alive', '/mcp', '/letin/authorize', '/.well-known/oauth-authorization-server', '/app/icon.png', '/assets/index.js', '/sw.js', '/in/bank/x', '/in/stripe', '/in/hook/x', '/in/telegram']) {
        const got = await ask(LAMPS, path); expect(got.status, path).toBe(404); expect(got.text, path).not.toContain('THE WORKSPACE')
      }
      expect((await ask(HOUSE, '/')).text).toBe('THE WORKSPACE')
      // Its letters lie among the built pages: they, and nothing beside them.
      expect((await ask(LAMPS, '/assets/be-vietnam-pro-latin-400-normal-PpnXBOrz.woff2')).status).toBe(200); for (const none of ['/assets/x.js', '/assets/../index.html', '/assets/a/b.woff2']) expect((await ask(LAMPS, none)).status, none).toBe(404)
    })
    it('leads the old addresses there, and keeps what is asked and what brought somebody', async () => {
      expect((await ask(HOUSE, '/shops/lamps/products?q=lamp')).to).toBe('https://lamps.example/products?q=lamp'); expect((await ask(LAMPS, '/shops/lamps/cart')).to).toBe('/cart'); expect((await ask(HOUSE, '/s/')).status).toBe(200)
      const route: Route = { id: 'r1', code: 'barn234', name: 'Poster', to: '/shops/lamps/', for: 'paper', by: 'me', at: 1 }; os.box.put('route', route)
      const went = await ask(HOUSE, '/r/barn234', undefined, WHO); expect(went.to).toMatch(/^https:\/\/lamps\.example\/\?came=/)
      const there = await ask(LAMPS, went.to!.slice(LAMPS.length), undefined, WHO); expect(there.text).toMatch(/href="\/products[^"]*came=/)
    })
    it('keeps to its own when another shop is asked for there', async () => { const got = await ask(LAMPS, '/s/'); expect(got.status).toBe(404); expect(got.text).not.toContain('Alder and Row') })
    it('is where a mail about a thing leads, for what that shop has', () => {
      const lamp = os.box.all('row').find((one) => one.values.kind === 'light')!, chair = os.box.all('row').find((one) => one.values.kind === 'sit')!
      os.box.put('site', { ...SHOP, shop: { ...SHOP.shop, only: [`${TABLE}.sit`] } })
      expect(pageIn(os.box, HOUSE)(lamp.id, 'en')).toMatch(/^https:\/\/lamps\.example\/products\//); expect(pageIn(os.box, HOUSE)(chair.id, 'en')).toMatch(/^https:\/\/work\.alder\.example\/s\/products\//)
    })
    it('shut, is shut: the workspace does not take its place', async () => { os.box.put('site', { ...os.box.one('site', 'lamps')!, on: false }); const got = await ask(LAMPS, '/'); expect(got.status).toBe(404); expect(got.text).not.toContain('THE WORKSPACE') })
  })
  it('shows that an address leads here by a drawing that only this house gives, never where somebody works', async () => {
    const got = await ask(LAMPS, '/in/shop/lamps.svg'); expect([got.status, got.type]).toEqual([200, 'image/svg+xml'])
    expect((await ask(LAMPS, '/in/shop/other.svg')).status).toBe(404); expect((await ask(HOUSE, '/in/shop/lamps.svg')).status).toBe(404)
  })
  it('is made by the owner in one step: shut, with the ways and prices of the first one, and only its orders are its own', async () => {
    const box = os.box, site = another(box, { name: 'Đèn & Chao', only: [`${TABLE}.light`] }); expect(site).toMatchObject({ on: false, shop: { slug: 'den-chao', name: 'Đèn & Chao', only: [`${TABLE}.light`], pays: SHOP.shop!.pays } })
    expect(site.key).not.toBe(SHOP.key); expect(site.shop).not.toHaveProperty('title'); expect(site.shop).not.toHaveProperty('brand'); expect((await ask(HOUSE, '/shops/den-chao/')).status).toBe(404)
    expect(another(box, { name: 'Đèn & Chao' }).shop?.slug).toBe('den-chao-2'); expect(shelvesIn(box).map((one) => one.id)).toContain(`${TABLE}.light`)
    await buy(HOUSE, '/shops/lamps'); const main = box.one('site', 'shop')!, lamp = box.one('site', 'lamps')!; expect([orderedIn(box, main).length, orderedIn(box, lamp).length]).toEqual([0, 1])
    box.drop('site', 'lamps'); expect(orderedIn(box, main).length).toBe(1)
  })
  it('is worked on by an agent like the first one, by its name', async () => {
    const box = os.box, say = (given: Record<string, unknown>) => outside(box, given)
    expect(() => say({ page: 'shop', another: 'Pots', sells: ['Nothing like it'] })).toThrow('There is no shelf'); expect(say({ page: 'shop', another: 'Pots', sells: ['Cooking'] })).toContain('/shops/pots/'); expect(() => say({ page: 'shop', another: 'pots' })).toThrow('already')
    say({ page: 'Pots', title: 'Pots for life' }); expect(box.one('site', 'shop-pots')?.shop?.title ?? box.one('site', 'shop-pots')?.next?.shop.title).toMatchObject({ en: 'Pots for life' }); expect(box.one('site', 'shop')?.next).toBeUndefined()
    expect(say({})).toContain('shop “Pots”: shut')
  })
})
