// The front of a shop as somebody meets it: what is picked for them and what it misses, what the shop answers when asked, what a machine reads, the game with its chances, and
// how a thing looks without a picture and with a smaller one.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { crc32, deflateSync } from 'node:zlib'
import { afterEach, describe, expect, it } from 'vitest'
import type { Held, Kept, Order, Row, Site } from '../workspace/src/base/model.ts'
import { headOf } from '../workspace/src/found/head.ts'
import { sheetOf } from '../workspace/src/found/ink.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { openPhotos } from '../workspace/src/server/photos.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { openThin } from '../workspace/src/server/thin.ts'
import { read } from '../workspace/src/shop/ask/read.ts'
import { find, firstAsk, offered, roundUp, weigh, type Question } from '../workspace/src/shop-brand/finder.ts'
import type { Front } from '../workspace/src/shop-brand/front.ts'
import { longest } from '../workspace/src/shop-brand/parts/buy.tsx'
import type { Good } from '../workspace/src/shop-brand/good.ts'
import { oddsOf, PLAN } from '../workspace/src/shop-brand/rewards.ts'
import { gtinOf } from '../workspace/src/shop/lib/seo.ts'
import type { Shopfront } from '../workspace/src/shop/settings.ts'
import { lettersOf, shapeOf } from '../workspace/src/shop/shapes.ts'
import { narrows, shotFrom } from '../workspace/src/shop/shots.ts'
import { shopHeld } from './shop-goods.ts'

/** The smallest PNG there is of some dots. */
function png({ width, height, data }: { width: number; height: number; data: Uint8ClampedArray }): Uint8Array<ArrayBuffer> {
  const part = (name: string, body: Buffer) => { const head = Buffer.alloc(4), sum = Buffer.alloc(4), all = Buffer.concat([Buffer.from(name), body]); head.writeUInt32BE(body.length); sum.writeUInt32BE(crc32(all)); return Buffer.concat([head, all, sum]) }, size = Buffer.alloc(13); size.writeUInt32BE(width); size.writeUInt32BE(height, 4); size[8] = 8; size[9] = 6
  const lines = Buffer.concat(Array.from({ length: height }, (_, y) => Buffer.concat([Buffer.from([0]), Buffer.from(data.subarray(y * width * 4, (y + 1) * width * 4))])))
  return new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', size), part('IDAT', deflateSync(lines)), part('IEND', Buffer.alloc(0))]))
}
const good = (id: string, name: string, price: number, more: Partial<Good> = {}): Good => ({ id, name, group: 'Tea', facts: [], price, shots: [], options: [], choices: [], ...more })
const TEAS = [good('mint', 'Mint tea', 900, { facts: [['Taste', 'Fresh']] }), good('smoke', 'Smoked tea', 2400, { facts: [['Taste', 'Deep']] }), good('steak', 'Steak rub', 700, { group: 'Kitchen' }), good('rare', 'Rare mint tea', 800, { gone: true })]
const ASK: Question[] = [{ id: 'taste', ask: 'Which taste?', answers: [{ id: 'fresh', say: 'Fresh', wants: ['mint'] }, { id: 'sweet', say: 'Sweet', wants: ['caramel'] }, { id: 'any', say: 'Any' }] }, { id: 'sum', ask: 'How much?', answers: [{ id: 'low', say: 'Up to 10', under: 1000 }, { id: 'all', say: 'All the same' }] }]

describe('pick for me', () => {
  it('says why this one, and says as plainly what it misses', () => {
    const [first, second] = find(TEAS, ASK, { taste: 'fresh', sum: 'low' }); expect(first).toMatchObject({ good: { id: 'mint' }, fits: ['Fresh', 'Up to 10'], misses: [] }); expect(second).toMatchObject({ good: { id: 'steak' }, fits: ['Up to 10'], misses: ['Fresh'] })
  })
  it('never offers what is gone, and reads a word from its start', () => { expect(find(TEAS, ASK, { taste: 'fresh' }, 9).map((one) => one.good.id)).not.toContain('rare'); expect(weigh(TEAS[2]!, { id: 'x', say: 'x', wants: ['tea'] })).toBe(0); expect(weigh(TEAS[0]!, { id: 'x', say: 'x', wants: ['tea'] })).toBeGreaterThan(0) })
  it('wants the price and the word together', () => { expect(weigh(TEAS[1]!, { id: 'x', say: 'x', wants: ['tea'], under: 1000 })).toBe(0) })
  it('asks nothing that leads nowhere', () => { const all = offered(TEAS, ASK); expect(all[0]!.answers.map((one) => one.id)).toEqual(['fresh', 'any']); expect(offered([TEAS[1]!], [ASK[0]!])).toEqual([]) })
  it('makes its first questions out of the goods, each answer with something behind it', () => {
    const made = firstAsk([...TEAS, good('black', 'Black tea', 1200, { facts: [['Taste', 'Deep']] }), good('green', 'Green tea', 1100, { facts: [['Taste', 'Fresh']] })], (cents) => `£${cents / 100}`); expect(made.length).toBeGreaterThan(1)
    for (const one of made) for (const each of one.answers) expect(each.wants || each.under || each.group || each.fact ? TEAS.concat(good('black', 'Black tea', 1200, { facts: [['Taste', 'Deep']] })).some((tea) => weigh(tea, each) > 0) : true, String(each.id)).toBe(true)
    expect([roundUp(87), roundUp(1200), roundUp(4100)]).toEqual([100, 1500, 5000])
  })
})

describe('a question, read by rules', () => {
  const GOODS = [{ id: 'kettle', name: 'Brook kettle', codes: ['BK-101'] }, { id: 'pan', name: 'Alder frying pan', codes: ['AL-20'] }, { id: 'pot', name: 'Alder stock pot with lid', codes: [] }]
  it('knows what is asked and which thing is meant, in both languages', () => {
    expect(read('How long does delivery take?', GOODS, 'en')).toMatchObject({ topics: ['bring'], things: [] }); expect(read('is the brook kettle in stock?', GOODS, 'en')).toMatchObject({ topics: ['stock'], things: ['kettle'] })
    expect(read('AL-20 price', GOODS, 'en')).toMatchObject({ topics: ['price'], things: ['pan'] }); expect(read('Phí giao hàng bao nhiêu?', GOODS, 'vi').topics).toContain('bring'); expect(read('doi tra the nao', GOODS, 'vi').topics).toContain('back')
  })
  it('asks back when a word fits more than one, and claims no thing it does not know', () => { expect(read('how big is the alder one', GOODS, 'en').things.length).toBeGreaterThan(1); expect(read('do you sell bicycles', GOODS, 'en').things).toEqual([]) })
})

describe('without a picture', () => {
  it('draws what the thing is, by its name first and its group after', () => {
    for (const [name, is, group] of [['Olive oil bottle', 'bottle'], ['Plum jam, jar', 'jar'], ['Tea towel box', 'box'], ['Wool overcoat', 'garment'], ['Áo mưa trẻ em', 'garment'], ['Cốc sứ', 'cup'], ['No. 7', 'lamp', 'Lamps']] as const) expect(shapeOf({ name, ...(group ? { group } : {}) }), name).toBe(is)
    expect(lettersOf('Brook kettle').length).toBeLessThanOrEqual(2)
  })
  it('sets a name as large as its longest word fits', () => { expect(longest('Stoneware mug')).toBe(9); expect(longest('Two-tone Cốc sứ')).toBe(4) })
  it('stands in the opening, on the card and on the page of the thing', async () => {
    await open({ brand: { on: true, front: { ...FRONT, home: [{ id: 'top', kind: 'hero', on: true, title: 'Hello' }, ...FRONT.home] } } }); const home = (await ask('/s/')).text; expect(/br-drawn.*?<\/div>/s.exec(home)?.[0].match(/<svg/g)).toHaveLength(3); expect(home.slice(home.indexOf('id="range"'))).toContain('data-shape=')
    expect((await ask('/s/products/alder-frying-pan/pan')).text).toContain('data-shape='); expect((await ask('/s/collections/all')).text).toContain('data-shape=')
  })
})

const FRONT = { look: 'loud', name: 'Alder', menu: [], foot: { columns: [] }, item: [], plan: { per: 100, tiers: [{ id: 'a', name: 'A', from: 0, times: 100 }], gifts: [{ id: 'five', name: 'Five off', points: 50, off: 500 }], game: [{ points: 5, many: 3 }, { points: 0, many: 1 }] },
  home: [{ id: 'range', kind: 'range', on: true, title: 'All' }, { id: 'card', kind: 'rewards', on: true, title: 'Card' }, { id: 'win', kind: 'play', way: 'jars', on: true, title: 'Three jars' }] } as unknown as Front
const AT = 'http://shop.test'
let os: Served, folder = '', jar = new Map<string, string>()
afterEach(async () => { if (!folder) return; await os.close(); rmSync(folder, { recursive: true, force: true }); folder = ''; jar = new Map() })
async function open(shop: Partial<Shopfront> = {}, more: (held: Held) => Held = (held) => held, photos = false) {
  folder = mkdtempSync(join(tmpdir(), 'os-front-')); const keep = sqliteKeep(folder)
  os = await serve({ keep, first: () => { const all = shopHeld(); return more({ ...all, site: (all.site as Site[]).map((one) => ({ ...one, shop: { ...one.shop, ...shop } })) }) }, ...(photos ? { photos: openPhotos()! } : {}) }); return keep
}
async function ask(path: string, body?: Record<string, string>, more: Record<string, string> = {}) {
  const got = await os.fetch(new Request(AT + path, { ...(body ? { method: 'POST', body: new URLSearchParams(body).toString() } : {}), headers: { origin: AT, cookie: [...jar].map(([name, value]) => `${name}=${value}`).join('; '), ...(body ? { 'content-type': 'application/x-www-form-urlencoded' } : {}), ...more } }), '10.0.0.1')
  for (const one of got.headers.getSetCookie()) { const [, name, value] = /^(\w+)=([^;]*)/.exec(one)!; jar.set(name!, value!) }
  const bytes = new Uint8Array(await got.arrayBuffer()); return { status: got.status, to: got.headers.get('location'), headers: got.headers, bytes, text: new TextDecoder().decode(bytes) }
}
const HOME = { set: { brand: { on: true, front: FRONT } } as Partial<Shopfront> }

describe('ask the shop, at its door', () => {
  it('is not there until the owner switches it on', async () => { await open(); expect((await ask('/s/ask?q=delivery')).status).toBe(404); expect((await ask('/s/ask', { q: 'Hello', reach: 'ana@example.com' })).status).toBe(404); expect((await ask('/s/')).text).not.toContain('/s/ask') })
  it('answers out of the shop itself, and says so when it does not know', async () => {
    await open({ ask: true }); const bring = (await ask('/s/ask?q=How+much+is+delivery')).text; expect(bring).toContain('Brought to your door'); expect(bring).toContain('£5')
    const price = (await ask('/s/ask?q=what+does+the+alder+frying+pan+cost')).text; expect(price).toContain('£38'); const none = (await ask('/s/ask?q=do+you+teach+the+violin')).text; expect(none.slice(none.indexOf('data-part="ask"'))).not.toContain('£38'); expect(none).toContain('name="reach"'); expect((await ask('/s/ask?q=x')).text).toContain('noindex')
  })
  it('hands over to a person once, in the inbox, with the thing that was meant', async () => {
    await open({ ask: true }); const turns = () => os.box.all('turn').filter((one) => one.way === 'in'), say = { q: 'Does it work on a gas hob?', of: 'pan', name: 'Ana', reach: 'ana@example.com' }
    expect((await ask('/s/ask', { ...say, reach: 'nowhere' })).to).toContain('sent=reach'); expect((await ask('/s/ask', { ...say, website: 'x' })).to).toContain('sent=yes'); expect(turns()).toHaveLength(0)
    expect(await ask('/s/ask', say)).toMatchObject({ status: 303 }); expect(turns()).toHaveLength(1); expect(turns()[0]!.words).toContain('Alder frying pan: Does it work on a gas hob?'); await ask('/s/ask', say); expect(turns()).toHaveLength(1)
    expect((await ask('/s/ask', say, { origin: 'http://elsewhere.test' })).status).toBe(403)
  })
})

describe('what a machine reads', () => {
  const photographed = (held: Held): Held => ({ ...held, row: (held.row as Row[]).map((one) => ({ ...one, values: { ...one.values, photo: `https://pictures.example/${one.id}.jpg` } })) })
  it('gives in the feed what stands on the page: the price, what it was, and whether it is there', async () => {
    await open({}, photographed); const xml = (await ask('/s/feed.xml')).text, items = [...xml.matchAll(/<item>(.*?)<\/item>/gs)].map((one) => one[1]!), tag = (item: string, name: string) => new RegExp(`<g:${name}>([^<]*)<`).exec(item)?.[1]; expect(items.length).toBeGreaterThan(12)
    for (const item of items) {
      const id = tag(item, 'id')!, link = tag(item, 'link') ?? /<link>([^<]*)</.exec(item)![1]!, page = (await ask(link.replaceAll('&amp;', '&').slice(AT.length))).text, now = Number.parseFloat(tag(item, 'sale_price') ?? tag(item, 'price')!), row = os.box.one('row', id)!
      const blocks = [...page.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((one) => JSON.parse(one[1]!) as object), offers = blocks.flatMap(function deep(one: unknown): Record<string, unknown>[] { return !one || typeof one !== 'object' ? [] : [...('price' in one ? [one as Record<string, unknown>] : []), ...Object.values(one).flatMap(deep)] })
      expect(now, id).toBe(row.values.price); if (tag(item, 'sale_price')) expect(Number.parseFloat(tag(item, 'price')!), id).toBe(row.values.was)
      const mine = offers.filter((one) => Number(one.price) === now); expect(mine.length, `${id} in what the page tells machines`).toBeGreaterThan(0); expect(page.slice(page.indexOf('id="main"')), `${id} on the page`).toContain(`£${now}`)
      expect(mine.some((one) => String(one.availability).endsWith(tag(item, 'availability') === 'out_of_stock' ? 'OutOfStock' : 'InStock')), `${id} is it there`).toBe(true)
    }
  })
  it('gives a number of the trade only when it is one', () => { expect(gtinOf('4006381333931')).toBe('4006381333931'); for (const no of ['4006381333932', 'BK-101', '2012345678900', '']) expect(gtinOf(no), no).toBeUndefined() })
})

describe('three jars', () => {
  const reach = (one: Order) => os.box.patch('order', one.id, { state: 'over', steps: [...one.steps, { id: 'over', to: 'over', at: Date.now(), by: os.box.me }] })
  async function buy(): Promise<Order> {
    const hidden = (text: string, name: string) => [...text.matchAll(new RegExp(`name="${name}" value="([^"]+)"`, 'g'))].at(-1)?.[1] ?? '', who = { name: 'Ana Reed', phone: '+44 20 7946 0000', street: '1 Elm Row', city: 'Leeds', way: 'home', pay: 'delivery' }
    await ask('/s/cart', { add: 'pan', qty: '1' }); const said = (await ask('/s/checkout', { ...who, do: 'review' })).text, got = await ask('/s/checkout', { ...who, do: 'place', once: hidden(said, 'once'), seen: hidden(said, 'seen'), goods: hidden(said, 'goods') }); expect(got.status).toBe(303); await ask(got.to!)
    return os.box.all('order').filter((one) => one.placed).at(-1)!
  }
  it('says the real chances, and only opens for somebody who has had something from us, once a day', async () => {
    await open(HOME.set); const first = (await ask('/s/')).text; expect(first).toContain('75 hold 5 points'); expect(first).toContain('25 hold nothing'); expect(first).toMatch(/disabled=""[^>]*name="pick"/); await ask('/s/play', { pick: '1' }); expect(os.box.all('order').some((one) => one.placed?.won)).toBe(false)
    const one = await buy(), won = () => os.box.one('order', one.id)!.placed!.won ?? []; await ask('/s/play', { pick: '2' }); expect(won()).toHaveLength(0)
    reach(one); expect((await ask('/s/')).text).not.toMatch(/disabled=""[^>]*name="pick"/); await ask('/s/play', { pick: '9' }); expect(won()).toHaveLength(0)
    expect(await ask('/s/play', { pick: '2', points: '9000' })).toMatchObject({ status: 303, to: '/s/#win' }); expect(won()).toHaveLength(1); expect([0, 5]).toContain(won()[0]!.points); expect(won()[0]!.pick).toBe(2)
    await ask('/s/play', { pick: '3' }); expect(won()).toHaveLength(1); const two = await buy(); reach(two); os.box.patch('order', one.id, { state: 'cancelled' }); await ask('/s/play', { pick: '3' }); expect(os.box.one('order', two.id)!.placed!.won ?? [], 'a day is over for them, also when the order it stands on was called off').toHaveLength(0); const page = (await ask('/s/')).text; expect(page).toMatch(/disabled=""[^>]*name="pick"/); expect(page).toMatch(/data-open="true"[^>]*aria-label="Jar 2"/)
  })
  it('puts what was won on the card, where it can be spent', async () => {
    await open({ brand: { on: true, front: { ...FRONT, plan: { ...FRONT.plan!, game: [{ points: 50, many: 1 }] } } } }); reach(await buy()); await ask('/s/play', { pick: '1' }); await ask('/s/cart', { add: 'mug', qty: '1' }); await ask('/s/cart', { do: 'gift', gift: 'five' }); expect((await ask('/s/cart')).text).toContain('−£5')
  })
  it('is not there for a shop that never chose it, and has no other game', async () => {
    const other = { ...FRONT, home: FRONT.home.map((one) => (one.id === 'win' ? { ...one, way: 'scratch' } : one)) }; await open({ brand: { on: true, front: other } }); expect((await ask('/s/')).text).not.toContain('id="win"'); expect((await ask('/s/play', { pick: '1' })).status).toBe(404)
    os.box.patch('site', 'shop', { shop: { ...os.box.one('site', 'shop')!.shop, brand: { on: true, front: { ...FRONT, menu: [{ say: 'Rub', to: '#rub' }, { say: 'Jars', to: '#win' }], home: [...FRONT.home, { id: 'rub', kind: 'play', way: 'scratch', on: true, title: 'Rub' }] } } } }); const { text } = await ask('/s/'); expect(text).toContain('#win"'); expect(text).not.toContain('#rub"')
  })
  it('counts the chances to a hundred', () => { const odds = oddsOf(PLAN); expect(odds.reduce((sum, one) => sum + one.of, 0)).toBeCloseTo(100); expect(odds[0]).toEqual({ points: 100, of: 5 }) })
})

describe('light on a phone', () => {
  const FILE = { id: 'big', name: 'big.jpg', folder: null, type: 'image/jpeg', size: 1, by: 'me', at: 1, wide: 1400, high: 1050, look: { ground: '#eef0f2', plain: true } } as Kept
  const pictured = (held: Held): Held => ({ ...held, file: [FILE], row: (held.row as Row[]).map((one) => (one.id === 'pan' ? { ...one, values: { ...one.values, photo: 'kept:big' } } : one)) })
  it('has smaller ones only of a picture that is a good deal larger and cannot be seen through', () => {
    expect(narrows(FILE, 1000)).toBe(true); expect(narrows({ ...FILE, wide: 700 }, 640)).toBe(false); expect(narrows({ ...FILE, type: 'image/png' }, 320)).toBe(false)
    expect(shotFrom('/a', FILE, (wide) => `/${wide}`)).toEqual({ src: '/a', w: 1400, h: 1050, ground: '#eef0f2', set: [['/320', 320], ['/640', 640], ['/1000', 1000], ['/a', 1400]] }); expect(shotFrom('/a', { ...FILE, look: { ground: '#111111' } })).toEqual({ src: '/a', w: 1400, h: 1050, scene: true })
  })
  it('makes one when it is asked for, keeps it, and gives nothing that is not shown', async () => {
    const photos = openPhotos()!, keep = await open(HOME.set, pictured, true), big = await photos.write(sheetOf(1400, 1050, [200, 120, 60])); await keep.putFile('big', { by: 'me', type: 'image/jpeg', bytes: big })
    const page = (await ask('/s/')).text, [, small] = /srcSet="(\/s\/i\/320\/[^ ]+) 320w/.exec(page)!, got = await ask(small!); expect(got.status).toBe(200); expect(headOf(got.bytes)).toMatchObject({ wide: 320, tall: 240 }); expect(got.headers.get('cache-control')).toContain('immutable'); expect(page).toContain('--br-ground:#eef0f2')
    expect((await ask(small!.replace('/320/', '/333/'))).status).toBe(404); expect((await ask(small!.replace(/[^/]+$/, 'nothing'))).status).toBe(404); expect((await ask(small!, undefined)).bytes.length).toBeLessThan(big.length)
  })
  it('leaves one alone that can be seen through', async () => {
    const photos = openPhotos()!, clear = sheetOf(900, 600, [10, 20, 30]); expect(await photos.fit!(await photos.write(clear), 320)).toBeDefined(); expect(await photos.fit!(await photos.write(clear), 900)).toBeUndefined()
    clear.data[3] = 0; expect(await photos.fit!(png(clear), 320)).toBeUndefined()
  })
  it('waits in a line that ends, and never makes the same one twice', async () => {
    const made: string[] = []; let go = () => {}; const gate = new Promise<void>((done) => { go = done }), thin = openThin(async () => ({ bytes: new Uint8Array(1) }), async (_, wide) => { made.push(String(wide)); await gate; return new Uint8Array(1) }, { at: 1, line: 1 })
    const one = thin('a', 320), again = thin('a', 320), two = thin('b', 320), three = await thin('c', 320); expect(three).toBeUndefined(); go(); expect(await one).toBe(await again); await two; expect(made).toHaveLength(2)
  })
  it('shows the first two dozen of hundreds, and the way to all of them', async () => {
    const many = (held: Held): Held => ({ ...held, row: Array.from({ length: 300 }, (_, n) => ({ id: `t${n}`, table: 'goods', order: n, by: 'me', at: 1, made: 1, values: { web: true, tax: 20, name: `Bowl ${n}`, kind: 'table', price: 9, left: 4, code: `B${n}`, words: 'A bowl.' } }) as Row) })
    await open(HOME.set, many); const page = (await ask('/s/')).text; expect(page.match(/class="br-card"/g)).toHaveLength(24); expect(page).toContain('href="/s/collections/all">See all 300'); expect(new Blob([page]).size).toBeLessThan(120_000)
  })
})
