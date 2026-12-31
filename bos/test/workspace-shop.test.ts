// The shop on the web: what stands in it, what it costs, what may go into a basket, and its door from the outside.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { makeSheet, SHEET } from '../bin/shop-sheet.mjs'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { goodsIn, mostOf } from '../workspace/src/shop/goods.ts'
import { bandsOf, found, readAsk, sift, sorted, turned, writeAsk } from '../workspace/src/shop/list.ts'
import { nextEmpty, readStand, roomOf, standing, withOn, writeStand } from '../workspace/src/shop/room.ts'
import { HOME, type Scene } from '../workspace/src/shop/settings.ts'
import { putIn, readCart, writeCart } from '../workspace/src/shop/lib/cart.ts'
import { EN } from '../workspace/src/shop/words/en.ts'
import { VI } from '../workspace/src/shop/words/vi.ts'
import { live } from '../workspace/src/shop/live.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { shopHeld } from './shop-goods.ts'

const boxOf = () => new Box(memorySource(), shopHeld())
describe('its stylesheet', () => {
  it('is made of the newest pages: node bos/bin/shop-sheet.mjs makes it again', async () => { expect(readFileSync(SHEET, 'utf8')).toBe(await makeSheet()) }, 60_000)
})
describe('what stands in the shop', () => {
  it('is every thing that is ticked for the web and has a price, or can be asked for', () => {
    const { products } = goodsIn(boxOf()), ids = products.map((one) => one.id)
    expect(ids).not.toContain('secret'); expect(ids).toContain('asked'); expect(products.find((one) => one.id === 'asked')!.price).toBeNull()
  })
  it('puts one family on one page, and each colour is an option of it', () => {
    const { byId, of } = goodsIn(boxOf()), kettle = byId.get('kettle-red')!
    expect(kettle.name).toBe('Brook kettle'); expect(kettle.variants.map((one) => one.label)).toEqual(['Red · 1 l', 'Green · 1 l', 'Green · 1.7 l'])
    expect(of.get('kettle-big')).toBe(kettle); expect(kettle.variants.map((one) => one.state)).toEqual(['in', 'in', 'out']); expect([kettle.price, kettle.was]).toEqual([4900, 6500])
  })
  it('changes with the table: a new price, a thing thrown away, the last one sold', () => {
    const box = boxOf(); box.patch('row', 'pan', { values: { ...box.one('row', 'pan')!.values, price: 41, left: 0 } }); box.patch('row', 'mug', { bin: 1 })
    const { byId } = goodsIn(box); expect(byId.get('pan')).toMatchObject({ price: 4100, was: 4500, state: 'out' }); expect(byId.has('mug')).toBe(false)
  })
  it('sorts them into its categories, and leaves out one with nothing in it', () => {
    const { groups } = goodsIn(boxOf()); expect(groups.map((one) => one.name)).toEqual(['Cooking', 'On the table', 'Lamps', 'Chairs and stools', 'Baskets and boxes'])
    const box = boxOf(); for (const id of ['lamp', 'globe']) box.patch('row', id, { bin: 1 }); expect(goodsIn(box).groups.map((one) => one.name)).not.toContain('Lamps')
  })
})
describe('the basket', () => {
  const find = (id: string) => goodsIn(boxOf()).of.get(id)?.variants.find((one) => one.id === id)
  it('takes no more than there are, says so, and takes nothing that is gone', () => {
    expect(mostOf(find('kettle-green')!)).toBe(2)
    expect(putIn([], find('kettle-green'), 'kettle-green', 5)).toEqual({ cart: [{ id: 'kettle-green', qty: 2 }], why: 'max', most: 2 })
    expect(putIn([], find('jug'), 'jug', 1)).toEqual({ cart: [], why: 'gone' }); expect(putIn([], find('secret'), 'secret', 1).why).toBe('gone')
  })
  it('reads back what it wrote, and nothing else', () => {
    expect(readCart(writeCart([{ id: 'a-1', qty: 2 }, { id: 'b', qty: 1 }]))).toEqual([{ id: 'a-1', qty: 2 }, { id: 'b', qty: 1 }])
    expect(readCart('a~-1.b~x.c~1.c~4.<i>~1.d~999')).toEqual([{ id: 'c', qty: 1 }, { id: 'd', qty: 20 }])
  })
})
describe('a list, narrowed down', () => {
  const goods = goodsIn(boxOf()), ids = (from: string) => sorted(sift(goods.products, readAsk(new URLSearchParams(from)), (one) => one.group), readAsk(new URLSearchParams(from)).sort).map((one) => one.id)
  it('keeps to every choice at once', () => {
    expect(ids('brand=Tide')).toEqual(['mug', 'bowl', 'plates', 'jug']); expect(ids('brand=Tide&stock=1&price=-2000')).toEqual(['mug', 'bowl']); expect(ids('sale=1&brand=Tide&brand=Fenn')).toEqual(['bowl', 'globe'])
    expect(ids('group=goods.light')).toEqual(['lamp', 'globe'])
  })
  it('sorts, and what is gone stands last', () => { expect(ids('group=goods.table&sort=up')).toEqual(['mug', 'bowl', 'plates', 'asked', 'jug']); expect(ids('sort=down')[0]).toBe('chair'); expect(ids('sort=save')[0]).toBe('kettle-red') })
  it('is the same after it went through an address, and forgets what makes no sense', () => {
    const ask = readAsk(new URLSearchParams('brand=A%26B&brand=C&price=2000-5000&sort=up&stock=1')); expect(readAsk(new URLSearchParams(writeAsk(ask)))).toEqual(ask)
    expect(writeAsk(readAsk(new URLSearchParams('price=abc&sort=x&n=-4&stock=yes&brand=')))).toBe(''); expect(turned(turned(ask, 'brand', 'Z'), 'brand', 'Z')).toEqual(ask)
  })
  it('offers spans of price that hold every thing once, in small money and in large', () => {
    for (const scale of [1, 25_000]) { const all = goodsIn(new Box(memorySource(), shopHeld(scale > 1 ? { currency: 'VND' } : {}, scale))).products, bands = bandsOf(all); expect(bands.length).toBeGreaterThan(2); expect(bands.reduce((n, one) => n + one.n, 0)).toBe(all.filter((one) => one.price !== null).length) }
    expect(bandsOf(goods.products.slice(0, 2))).toEqual([])
  })
  it('finds by name, maker, code and colour, without marks and with a letter wrong', () => {
    const first = (q: string) => found(goods, q)[0]?.id
    expect(first('lamp')).toBeDefined(); expect(first('KETTLE red')).toBe('kettle-red'); expect(first('ketle')).toBe('kettle-red'); expect(first('CH-1')).toBe('chair'); expect(found(goods, 'tide').map((one) => one.id)).toContain('mug'); expect(first('zebra')).toBeUndefined(); expect(first('   ')).toBeUndefined()
  })
})
it('says the same things in both languages', () => { expect(Object.keys(VI).sort()).toEqual(Object.keys(EN).sort()); for (const key of Object.keys(EN) as (keyof typeof EN)[]) expect([...new Set([...VI[key].matchAll(/\{\w+\}/g)].map(String))].sort(), key).toEqual([...new Set([...EN[key].matchAll(/\{\w+\}/g)].map(String))].sort()) })
it('sends a script that names nothing outside itself', () => { expect(live.toString()).not.toMatch(/__vite|import\(/); expect(() => new Function(`return ${live.toString()}`)).not.toThrow() })

const ROOM: Scene = {
  id: 'cosy', title: { en: 'A corner', vi: 'Một góc' }, across: 300,
  spots: [{ id: 'light', name: { en: 'Lamp' }, x: 20, hangs: true, glows: true, things: [{ row: 'lamp', wide: 40 }, { row: 'globe', wide: 30 }] }, { id: 'pot', name: { en: 'Kettle' }, x: 50, y: 10, things: [{ row: 'kettle-green', wide: 22, cut: [10, 20, 80, 50] }, { row: 'jug', wide: 12 }, { row: 'secret', wide: 9 }] }, { id: 'none', name: { en: 'Nothing' }, x: 80, things: [{ row: 'jug', wide: 12 }] }],
  sets: [{ id: 'one', name: { en: 'With a lamp' }, with: { light: 'lamp' } }, { id: 'two', name: { en: 'With both' }, with: { light: 'globe', pot: 'kettle-green' } }],
}
/** Only what has a photo can stand in a drawn room. */
const photographed = (box: Pick<Box, 'one' | 'patch'>) => { for (const id of ['lamp', 'globe', 'kettle-green']) box.patch('row', id, { values: { ...box.one('row', id)!.values, photo: `https://pictures.example/${id}.jpg` } }) }
describe('a room whose things can be bought', () => {
  const box = boxOf(); photographed(box)
  const goods = goodsIn(box, {}), shown = (stand?: string, at?: string) => roomOf(goods, ROOM, { stand, at })!
  it('offers only what can be had, and no place where nothing can stand', () => {
    expect(shown().spots.map((one) => [one.spot.id, one.could.map((each) => each.variant.id)])).toEqual([['light', ['lamp', 'globe']], ['pot', ['kettle-green']]])
    expect(roomOf(goods, { ...ROOM, spots: ROOM.spots.slice(2) })).toBeNull(); expect(roomOf(goodsIn(boxOf()), ROOM), 'nothing has a photo').toBeNull()
  })
  it('starts with the first ready-made set, and says what is still empty', () => { const room = shown(); expect(standing(room)).toEqual({ light: 'lamp' }); expect(room.set).toBe('one'); expect(room.at.spot.id).toBe('pot'); expect(room.n).toBe(1) })
  it('puts the next of its kind where a thing of a ready-made set is sold out, and leaves empty what the set leaves empty', () => {
    const room = roomOf(goods, { ...ROOM, sets: [{ id: 'one', name: { en: 'With a kettle' }, with: { pot: 'jug' } }, ROOM.sets![1]!] })!
    expect(standing(room)).toEqual({ pot: 'kettle-green' }); expect(room.set).toBe('one'); expect(room.sets.map((one) => one.with)).toEqual([{ pot: 'kettle-green' }, { light: 'globe', pot: 'kettle-green' }])
  })
  it('reads the room out of an address and writes it back', () => {
    const room = shown('light~globe.pot~kettle-green'); expect(room.set).toBe('two'); expect(room.total).toBe(goods.of.get('globe')!.variants[0]!.price! + 4900); expect(readStand(writeStand(standing(room)))).toEqual(standing(room)); expect(nextEmpty(room)).toBeUndefined()
    expect(writeStand(withOn(room, 'pot', null))).toBe('light~globe'); expect(standing(shown(writeStand({})))).toEqual({}); expect(nextEmpty(shown('none', 'light'))!.spot.id).toBe('pot')
  })
  it('lets nothing stand that was only written into the address', () => { for (const said of ['pot~jug', 'pot~secret', 'light~kettle-green', '__proto__~lamp', 'light~<b>', '~.~']) expect(standing(shown(said)), said).toEqual({}) })
})

describe('its door', () => {
  const AT = 'http://shop.test'; let os: Served, folder: string
  beforeEach(async () => { folder = mkdtempSync(join(tmpdir(), 'os-shop-')); os = await serve({ keep: sqliteKeep(folder), first: shopHeld }) })
  afterEach(async () => { await os.close(); rmSync(folder, { recursive: true, force: true }) })
  const get = async (path: string, headers: Record<string, string> = {}) => { const got = await os.fetch(new Request(AT + path, { headers }), '10.0.0.1'); return { status: got.status, to: got.headers.get('location'), headers: got.headers, text: await got.text() } }
  const post = async (path: string, body: Record<string, string>, headers: Record<string, string> = {}) => { const got = await os.fetch(new Request(AT + path, { method: 'POST', headers: { origin: AT, 'content-type': 'application/x-www-form-urlencoded', ...headers }, body: new URLSearchParams(body).toString() }), '10.0.0.1'); return { status: got.status, to: got.headers.get('location'), cookie: got.headers.get('set-cookie') ?? '', headers: got.headers, text: await got.text() } }
  const KETTLE = '/s/products/brook-kettle/kettle-red'

  it('draws one product, with what the store says at that moment', async () => {
    const one = await get(KETTLE); expect(one.status).toBe(200); expect(one.text).toContain('Brook kettle'); expect(one.text).toContain('£49'); expect(one.text).toContain('£65')
    os.box.patch('row', 'kettle-red', { values: { ...os.box.one('row', 'kettle-red')!.values, price: 51 } }); expect((await get(KETTLE)).text).toContain('£51')
  })
  it('has a first page: what is on sale, its shelves, and nothing that is hidden', async () => {
    const one = await get('/s/'); expect(one.status).toBe(200); expect(one.text).toContain('data-section="top"'); expect(one.text).toContain('data-section="deals"'); expect(one.text).toContain('Brook kettle'); expect(one.text).toContain('"@type":"WebSite"'); expect(one.text).not.toMatch(/noindex/); expect(one.text.match(/<h1/g)).toHaveLength(1)
    const other = await get('/s/vi/'); expect(other.text).toContain(VI.todayDeals); expect(other.text).not.toContain(EN.todayDeals)
    expect((await get('/s/', { cookie: 'seen=pan' })).text).toContain(EN.goOn); expect(one.text).not.toContain(EN.goOn)
  })
  it('shows of its first page what its settings say, in their order', async () => {
    const site = os.box.all('site').find((one) => one.kind === 'shop')!, parts = (text: string) => [...text.matchAll(/data-section="(\w+)"/g)].map((one) => one[1]!).filter((one, i, all) => (HOME as readonly string[]).includes(one) && all.indexOf(one) === i)
    os.box.patch('site', site.id, { shop: { ...site.shop, home: [{ id: 'deals' }, { id: 'top', off: true }, { id: 'banner', off: true }, { id: 'groups', off: true }, { id: 'brands', off: true }, { id: 'tiles' }] } })
    const one = await get('/s/'); expect(parts(one.text)).toEqual(['deals', 'tiles']); expect(one.text.match(/<h1/g)).toHaveLength(1)
  })
  it('shows a room, answers with the room alone when only that changes, and puts all of it into the basket', async () => {
    const site = os.box.all('site').find((one) => one.kind === 'shop')!; photographed(os.box); os.box.patch('site', site.id, { shop: { ...site.shop, scenes: [ROOM] } })
    const one = await get('/s/'); expect(one.text).toContain('A corner'); expect(one.text).toContain('data-stands="light~lamp"'); expect(one.text).not.toContain('pot~jug')
    const small = await get('/s/?room=cosy&stand=light~globe.pot~kettle-green&at=pot', { 'x-shop': '1' }); expect(small.text).toContain('data-stands="light~globe"'); expect(small.text).not.toContain('data-section='); expect(small.headers.get('vary')).toContain('x-shop')
    os.box.patch('row', 'globe', { bin: 1 }); expect((await get('/s/?room=cosy&stand=light~globe')).text).not.toContain('light~globe"')
    const put = await os.fetch(new Request(`${AT}/s/cart`, { method: 'POST', headers: { origin: AT, 'content-type': 'application/x-www-form-urlencoded', 'x-shop': '1', cookie: 'cart=pan~1' }, body: 'add=lamp&add=kettle-green&add=jug&add=lamp' }), '10.0.0.1'), said = await put.text()
    expect(put.headers.get('set-cookie')).toContain('cart=pan~1.lamp~1.kettle-green~1;'); expect(said).toContain('2 things added to your cart'); expect(said).toContain(EN.noteGone)
  })
  it('speaks the other language at an address of its own', async () => { const one = await get('/s/vi/products/brook-kettle/kettle-red'); expect(one.status).toBe(200); expect(one.text).toContain('<html lang="vi"'); expect(one.text).toContain(VI.addToCart); expect(one.text).not.toContain(EN.addToCart) })
  it('leads an old name to the right one, and says plainly that a page is not there', async () => {
    expect(await get('/s/products/old-name/kettle-red')).toMatchObject({ status: 301, to: KETTLE }); expect((await get('/s/products/old-name/kettle-green')).to).toBe(`${KETTLE}?v=kettle-green`)
    for (const path of ['/s/products/x/nothing', '/s/products/not-for-the-web/secret', '/s/nowhere', '/s/%E0%A4%A']) expect((await get(path)).status, path).toBe(404)
  })
  it('puts something into the basket without a script, and in place with one', async () => {
    const plain = await post('/s/cart', { add: 'pan', qty: '2' }); expect(plain).toMatchObject({ status: 303, to: '/s/cart' }); expect(plain.cookie).toContain('cart=pan~2;')
    const small = await post('/s/cart', { add: 'pan', qty: '1' }, { 'x-shop': '1', cookie: 'cart=pan~2' }); expect(small.status).toBe(200); expect(small.cookie).toContain('cart=pan~3;'); expect(small.text).toContain('data-went="3"'); expect(small.text).toContain('data-added-moment'); expect(small.text).not.toContain('<html')
    expect((await post('/s/cart', { add: 'pan', go: 'checkout' }, { 'x-shop': '1' })).headers.get('x-to')).toBe('/s/checkout')
  })
  it('changes the basket line by line, and gives back what was taken out', async () => {
    const had = { cookie: 'cart=pan~2.mug~1', 'x-shop': '1' }, more = await post('/s/cart', { id: 'pan', do: 'more' }, had); expect(more.cookie).toContain('cart=pan~3.mug~1;'); expect(more.text).toContain('data-part="cart"'); expect(more.text).toContain('£123<')
    expect((await post('/s/cart', { id: 'pan', do: 'less' }, had)).cookie).toContain('cart=pan~1.mug~1;')
    const gone = await post('/s/cart', { id: 'mug', do: 'less' }, had); expect(gone.cookie).toContain('cart=pan~2;'); expect(gone.text).toContain('value="undo"')
    expect((await post('/s/cart', { id: 'mug', do: 'undo', qty: '1' }, { ...had, cookie: 'cart=pan~2' })).cookie).toContain('cart=pan~2.mug~1;')
    const later = await post('/s/cart', { id: 'pan', do: 'later' }, had); expect(later.cookie).toContain('cart=mug~1;'); expect(later.cookie).toContain('later=pan~2;'); expect(later.text).toContain('Saved for later (1)')
    expect((await post('/s/cart', { id: 'pan', do: 'back' }, { ...had, cookie: 'cart=mug~1; later=pan~2' })).cookie).toMatch(/cart=mug~1\.pan~2;.*later=;.*Max-Age=0/)
    expect(await post('/s/cart', { id: 'pan', do: 'more' }, { cookie: 'cart=pan~2' })).toMatchObject({ status: 303, to: '/s/cart' })
  })
  it('keeps to itself how many there are, unless the shop says it, and never names what is not for the web', async () => {
    const pages = async () => (await Promise.all(['/s/collections/all', KETTLE, `${KETTLE}?v=kettle-green`, '/s/products/globe-lamp/globe', '/s/search?q=web', '/s/sitemap.xml', '/s/feed.xml'].map((one) => get(one)))).map((one) => one.text).join('\n'), said = await pages()
    expect(said).not.toMatch(/>[^<]*\d+ left\b/); expect(said).toContain('max="20"'); expect(said).not.toMatch(/max="(?!20")/); expect(said).not.toContain('Not for the web'); expect((await get('/s/products/not-for-the-web/secret')).status).toBe(404)
    os.box.patch('site', 'shop', { shop: { ...os.box.one('site', 'shop')!.shop, counts: true } }); expect(await pages()).toContain('3 left')
  })
  it('says in the basket what is gone, how many are left, and lets nobody go on with it', async () => {
    os.box.patch('row', 'pan', { values: { ...os.box.one('row', 'pan')!.values, left: 1 } }); const one = await get('/s/cart', { cookie: 'cart=pan~5.nothing~1' })
    expect(one.text).toContain('1 left'); expect(one.text).toContain(EN.lineGone); expect(one.text).not.toContain('data-to-checkout'); expect((await post('/s/cart', { id: 'pan', do: 'most' }, { cookie: 'cart=pan~5' })).cookie).toContain('cart=pan~1;')
    expect((await get('/s/cart', { cookie: 'cart=pan~1' })).text).toContain('data-to-checkout'); expect((await get('/s/cart')).text).toContain('data-empty')
  })
  it('remembers in their own browser what they looked at, the last one first', async () => { const one = await get(KETTLE, { cookie: 'seen=pan.kettle-red' }); expect(one.headers.get('set-cookie')).toContain('seen=kettle-red.pan;'); expect((await get(KETTLE, { cookie: 'seen=kettle-red' })).headers.get('set-cookie')).toBeNull() })
  it('says no to a form from another page, and to a price somebody wrote in', async () => {
    expect((await post('/s/cart', { add: 'pan' }, { origin: 'http://elsewhere.test' })).status).toBe(403)
    const one = await post('/s/cart', { add: 'pan', qty: '1', price: '1' }, { 'x-shop': '1' }); expect(one.text).toContain('£38'); expect(one.text).not.toContain('£1<')
    expect((await post('/s/cart', { add: 'jug' }, { 'x-shop': '1' })).text).toContain(EN.noteGone)
  })
  it('writes what somebody typed as words, never as a page', async () => {
    os.box.patch('row', 'pan', { values: { ...os.box.one('row', 'pan')!.values, name: '<img src=x onerror=alert(1)>', words: '</script><script>alert(1)</script>' } })
    const at = await get('/s/products/x/pan'), one = await get(at.to!); expect(one.status).toBe(200); expect(one.text).not.toContain('<img src=x'); expect(one.text).not.toContain('<script>alert')
  })
  it('gives its two files a name of their own and lets nothing else run', async () => {
    const page = await get(KETTLE), js = /src="(\/s\/a\/[^"]+\.js)"/.exec(page.text)![1]!; expect(page.headers.get('content-security-policy')).toContain("script-src 'self'"); expect(page.headers.get('cache-control')).toContain('private')
    const file = await get(js); expect(file.status).toBe(200); expect(file.headers.get('cache-control')).toContain('immutable'); expect(() => new Function(file.text)).not.toThrow()
  })
  it('explains a corrected search on the page and in quick suggestions', async () => {
    for (const path of ['/s/search', '/s/vi/search']) {
      const message = path.includes('/vi/') ? 'Không có kết quả chính xác' : 'No exact match'
      for (const suffix of ['', '&soon=1']) {
        const page = await get(path + '?q=brookkettle' + suffix, suffix ? { 'x-shop': '1' } : {})
        expect(page.text).toContain(message)
        expect(page.text).toContain('Brook kettle')
      }
      expect((await get(path + '?q=kettle')).text).not.toContain(message)
    }
  })

  it('tells search engines of every page and every price', async () => {
    const page = await get(KETTLE), ld = [...page.text.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((one) => JSON.parse(one[1]!) as { '@type': string; hasVariant?: { offers: { price: string; priceCurrency: string } }[] })
    expect(ld.map((one) => one['@type'])).toEqual(['OnlineStore', 'ProductGroup', 'BreadcrumbList']); expect(ld[1]!.hasVariant![0]!.offers).toMatchObject({ price: '49.00', priceCurrency: 'GBP' })
    const map = await get('/s/sitemap.xml'); expect(map.text).toContain(`${AT}${KETTLE}`); expect(map.text).toContain('/s/vi/products/'); expect(map.text).not.toContain('secret'); expect((await get('/s/feed.xml')).status).toBe(200)
  })
  it('lists a category, narrows it down by its address and hands only the parts to the script', async () => {
    const COOK = '/s/collections/cooking/goods.cook', all = await get(COOK); expect(all.status).toBe(200); expect(all.text).toContain('Alder stock pot'); expect(all.text).not.toContain('Reading lamp</span>')
    const some = await get(`${COOK}?brand=Brook`); expect(some.text).toContain('data-part="title-count">1 product<'); const small = await get(`${COOK}?brand=Brook`, { 'x-shop': '1' }); expect(small.text).not.toContain('<html'); expect(small.text).toContain('data-part="list"')
    expect((await get('/s/collections/old/goods.cook?sale=1')).to).toBe(`${COOK}?sale=1`); expect((await get('/s/collections/x/none')).status).toBe(404); expect((await get('/s/collections/all?price=1-0')).text).toContain(EN.noMatch)
  })
  it('looks for something, on its page and while it is typed', async () => {
    const page = await get('/s/search?q=kettle'); expect(page.text).toMatch(/\d+ results? for “kettle”/); expect(page.text).toContain('content="noindex"')
    expect((await get('/s/search?q=%3Cscript%3Ealert(1)%3C%2Fscript%3E')).text).not.toContain('<script>alert'); const soon = await get('/s/search?soon=1&q=ket', { 'x-shop': '1' }); expect(soon.text).toContain('data-part="suggest"'); expect(soon.text).toContain('kettle-red'); expect(soon.text.length).toBeLessThan(9000)
  })
  it('is nowhere while it is switched off', async () => { os.box.patch('site', 'shop', { on: false }); for (const path of ['/s/', KETTLE, '/s/feed.xml']) expect((await get(path)).status).toBe(404) })

  const WHO = { name: 'Mira Holt', phone: '020 7946 0100', way: 'home', street: '3 Elm Row', city: 'Wexmoor', post: 'WX1 2AB', pay: 'delivery', once: 'one-order-from-one-form' }, CART = { cookie: 'cart=kettle-red~2.mug~1' }
  const order = (more: Record<string, string> = {}, headers: Record<string, string> = CART) => post('/s/checkout', { ...WHO, seen: '10700', goods: 'kettle-red~2.mug~1', do: 'place', ...more }, headers), placed = () => os.box.all('order')
  it('asks for what is missing, and keeps what was typed', async () => {
    expect(await get('/s/checkout')).toMatchObject({ status: 303, to: '/s/cart' }); const form = await get('/s/checkout', CART); expect(form.text).toContain(EN.formTitle); expect(form.text).toContain('noindex')
    const back = await post('/s/checkout', { ...WHO, name: '7', phone: 'none', email: 'x@', street: '', do: 'review' }, CART); for (const one of [EN.errName, EN.errPhone, EN.errEmail, EN.errStreet]) expect(back.text).toContain(one)
    expect(back.text).not.toContain(EN.errCity); expect(back.text).toContain('value="Wexmoor"'); expect(back.text).not.toContain('value="place"')
    const look = await post('/s/checkout', { ...WHO, do: 'review' }, CART); expect(look.text).toContain('value="place"'); expect(look.text).toContain('£107'); expect(placed()).toEqual([])
  })
  it('writes an order into the book, keeps its goods for it, and tells the inbox', async () => {
    const done = await order({ note: 'Ring twice' }), one = placed()[0]!; expect(done.status).toBe(303); expect(done.to).toBe(`/s/orders/${one.web!.key}#new`); expect(done.cookie).toContain('cart=;')
    expect(one).toMatchObject({ who: 'Mira Holt', state: 'confirmed', taxIn: true, currency: 'GBP', placed: { way: 'home', phone: WHO.phone, pay: 'delivery', lang: 'en' } }); expect(one.lines.map((each) => [each.stock, each.count, each.price])).toEqual([['kettle-red', 2, 4900], ['mug', 1, 900]])
    expect(goodsIn(os.box).of.get('kettle-red')!.variants[0]!.free).toBe(4); const thread = os.box.all('thread').find((each) => each.id === one.placed!.thread)!, said = os.box.all('turn').filter((each) => each.thread === thread.id).map((each) => each.words).join('\n')
    expect(thread).toMatchObject({ who: { name: 'Mira Holt' }, state: 'open' }); expect(said).toContain(one.number); expect(said).toContain('Ring twice'); expect(os.box.all('notice').length).toBe(1)
    const page = await get(done.to!.replace('#new', '')); expect(page.status).toBe(200); expect(page.text).toContain(EN.thanks); expect(page.text).toContain(one.number); expect(page.text).toContain('noindex'); expect(page.headers.get('referrer-policy')).toBe('no-referrer')
    expect((await get(`/s/orders/${one.id}`)).status).toBe(404)
  })
  it('counts everything again: another price, too many of them, or another basket is asked about once more', async () => {
    expect((await order({ seen: '100' })).text).toContain(EN.changed); expect((await order({ goods: 'mug~1' })).text).toContain(EN.changed)
    os.box.patch('row', 'kettle-red', { values: { ...os.box.one('row', 'kettle-red')!.values, price: 60 } }); const dearer = await order(); expect(dearer.text).toContain(EN.changed); expect(dearer.text).toContain('£129')
    os.box.patch('row', 'kettle-red', { values: { ...os.box.one('row', 'kettle-red')!.values, left: 1 } }); expect(await order({ seen: '12900' })).toMatchObject({ status: 303, to: '/s/cart' }); expect(placed()).toEqual([])
  })
  it('takes one order for one form, however often it is sent', async () => {
    const all = await Promise.all([order(), order(), order({}, { cookie: '' })]); expect(new Set(all.map((one) => one.to)).size).toBe(1); expect(placed().length).toBe(1)
    expect((await order({ street: '4 Elm Row' })).text).toContain(EN.already); expect(placed().length).toBe(1)
  })
  it('brings it for what the way costs, or lets them fetch it', async () => {
    const small = { cookie: 'cart=mug~1' }, near = await order({ goods: 'mug~1', seen: '1400' }, small); expect(near.status).toBe(303); expect(placed()[0]!.lines.map((one) => one.price)).toEqual([900, 500])
    const fetched = await order({ goods: 'mug~1', seen: '900', way: 'fetch:mill', street: '', city: '', once: 'another-order-of-theirs' }, small); expect(fetched.status).toBe(303); expect(placed().find((one) => one.placed!.pickup)!.placed!.to).toBe('Mill Lane, 4 Mill Lane')
  })
  it('offers no card, for nothing here takes one yet, and shows where to send the money', async () => {
    expect((await get('/s/checkout', CART)).text).not.toContain('value="card"'); expect((await order({ pay: 'card' })).text).toContain(EN.errPay)
    const page = await get((await order({ pay: 'transfer' })).to!.replace('#new', '')); expect(page.text).toContain('Harbour Bank'); expect(page.text).toContain(EN.onPay)
  })
  it('stops a flood of orders', async () => { const said: number[] = []; for (let i = 0; i < 31; i++) said.push((await order({ goods: 'mug~1', seen: '1400', once: `order-number-${String(i).padStart(4, '0')}` }, { cookie: 'cart=mug~1' })).status); expect(said.slice(0, 30).every((one) => one === 303)).toBe(true); expect(said[30]).toBe(200); expect(placed().length).toBe(30) })
  it('forgets who they were, when they ask, and keeps the books', async () => {
    await order({ email: 'mira@example.com', note: 'Ring Mira twice' }); const one = placed()[0]!, json = { origin: AT, 'content-type': 'application/json' }, all = () => JSON.stringify(['order', 'thread', 'turn', 'notice'].map((of) => os.box.all(of as 'order')))
    const door = await os.fetch(new Request(`${AT}/api/door`, { method: 'POST', headers: json, body: JSON.stringify({ link: (await os.link('me')).split('/').at(-1) }) }), '10.0.0.1'), cookie = door.headers.get('set-cookie')!.split(';')[0]!
    expect(all()).toContain('3 Elm Row'); const { is } = await (await os.fetch(new Request(`${AT}/api/forget?of=thread&id=${one.placed!.thread}`, { headers: { cookie } }), '10.0.0.1')).json() as { is: string }, said = await os.fetch(new Request(`${AT}/api/forget`, { method: 'POST', headers: { ...json, cookie }, body: JSON.stringify({ of: 'thread', id: one.placed!.thread, is }) }), '10.0.0.1'); expect(said.status).toBe(200)
    for (const word of ['Mira', '7946 0100', 'mira@example.com', 'Elm Row']) expect(all()).not.toContain(word); expect(placed()[0]!.lines.length).toBe(2)
  })
})
