// The shop as somebody finds it, asked over the server: a page of words with things in it, an old address, what buyers said, and a photo that must not say where it was taken.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { deflateSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Doc, Held, Order } from '../workspace/src/base/model.ts'
import { write } from '../workspace/src/docs/write.ts'
import { wrapped } from '../workspace/src/found/card.ts'
import { headOf } from '../workspace/src/found/head.ts'
import { inline } from '../workspace/src/found/inline.ts'
import { CODES, type Code } from '../workspace/src/found/open.ts'
import { groundOf, scaled, upright } from '../workspace/src/found/scale.ts'
import { fill, lay, sheetOf } from '../workspace/src/found/ink.ts'
import { show, reply } from '../workspace/src/found/heard.ts'
import { plain, wayUp } from '../workspace/src/found/plain.ts'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { sizeOf } from '../workspace/src/print/pictures.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { openPhotos } from '../workspace/src/server/photos.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { front } from '../workspace/src/server/front.ts'
import { shopHeld } from './shop-goods.ts'

const NOW = Date.now(), DAY = '2027-03-03', KEY = 'how-key-how-key-how-key'
const doc = (id: string, title: string, text: string): Doc => ({ id, parent: null, order: 1, title, body: write(text), by: 'me', at: NOW, made: NOW })
const HELD = (): Held => ({ ...shopHeld(),
  doc: [doc('oak', 'Looking after oak', 'Oil it twice a year, and dry the @[row:pan] <b>first</b>.\n@[row:pot], @[row:mug]\nAsk @[person:me], not @[thread:t].'), doc('oak-vi', 'Chăm đồ gỗ', 'Lau khô @[row:pan].'), doc('shut', 'What we pay', 'Low prices')],
  leaf: [{ id: 'l1', kind: 'care', slug: 'oak', docs: { en: 'oak', vi: 'oak-vi' }, sign: 'me', day: DAY, on: true, foot: true, by: 'me', at: 1 }, { id: 'l2', kind: 'guide', slug: 'shut', docs: { en: 'shut' }, day: DAY, on: false, by: 'me', at: 1 }],
  heading: [{ id: 'p:pan', title: { en: 'Oak <pan>' }, about: { en: 'Said to others' }, by: 'me', at: 1 }],
  moved: [{ id: 'm1', from: '/shop/old-pan.html', to: '/s/read/oak', by: 'me', at: 1 }, { id: 'm2', from: '/s/products/gone/gone', to: '/s/products/x/pan', by: 'me', at: 1 }] })
const PHOTOS = openPhotos()!
let folder: string, os: Served
beforeEach(async () => { folder = mkdtempSync(join(tmpdir(), 'os-found-')); os = await serve({ photos: PHOTOS, keep: sqliteKeep(folder), first: HELD }) })
afterEach(async () => { await os.close(); rmSync(folder, { recursive: true, force: true }) })
const AT = 'http://os.test'
const ask = async (path: string, more: RequestInit = {}) => { const got = await os.fetch(new Request(AT + path, { headers: { 'user-agent': 'Mozilla/5.0 Safari' }, redirect: 'manual', ...more })); return { status: got.status, to: got.headers.get('location'), type: got.headers.get('content-type'), text: await got.text() } }

describe('a page of words in the shop', () => {
  it('says what its things cost now, who wrote it and when, and nothing of ours', async () => {
    const { status, text } = await ask('/s/read/oak'); expect(status).toBe(200)
    expect(text).toMatch(/<h1[^>]*>Looking after oak<\/h1>/); expect(text).toMatch(/March 3, 2027|3 March 2027/); expect(text).toMatch(/href="\/s\/products\/[^"]+\/pan">[^<]+\(£38\)<\/a>/); expect(text).toContain('&lt;b&gt;first')
    expect(text).toContain('"@type":"Article"'); expect(text).toContain('"datePublished":"2027-03-03"'); expect(text).toContain('/s/products/alder-stock-pot-with-lid/pot'); expect(text).not.toContain('data-of="thread"')
    os.box.patch('row', 'pan', { values: { ...os.box.one('row', 'pan')!.values, price: 41.5 } }); expect((await ask('/s/read/oak')).text).toContain('(£41.50)')
  })
  it('in both languages, on the list for search engines and at the foot, and one that is off is not there', async () => {
    expect((await ask('/s/vi/read/oak')).text).toContain('Chăm đồ gỗ'); const map = (await ask('/s/sitemap.xml')).text; expect(map).toContain('/s/vi/read/oak'); expect(map).not.toContain('read/shut')
    expect((await ask('/s/')).text).toMatch(/<a href="\/s\/read\/oak"[^>]*>Looking after oak/); expect((await ask('/s/read/shut')).status).toBe(404); expect((await ask('/s/read/shut')).text).not.toContain('What we pay')
  })
  it('its clothes are one file more, only there', async () => { const read = (await ask('/s/read/oak')).text, css = [...read.matchAll(/rel="stylesheet" href="([^"]+)"/g)].map((one) => one[1]!); expect(css).toHaveLength(2); expect((await ask(css[1]!)).type).toContain('text/css'); expect((await ask('/s/')).text.match(/rel="stylesheet"/g)).toHaveLength(1) })
  it('a title of its own for search engines, written as words and never as code', async () => { const { text } = await ask('/s/products/alder-frying-pan/pan'); expect(text).toContain('<title>Oak &lt;pan&gt; | '); expect(text).toContain('name="description" content="Said to others"'); expect(text).toMatch(/<h1[^>]*>(?!Oak)/) })
})
describe('an old address', () => {
  it('leads on for good, with what counts the visitor, and is counted once somebody came', async () => {
    expect(await ask('/shop/old-pan.html?utm_source=leaflet')).toMatchObject({ status: 301 }); expect((await ask('/Shop/Old-Pan.html/')).to).toMatch(/^\/s\/read\/oak/); expect((await ask('/shop/old-pan.html?utm_source=leaflet')).to).toContain('utm_source=leaflet')
    expect((await ask('/s/products/gone/gone')).to).toMatch(/^\/s\/products\/x\/pan/); expect((await ask('/shop/other.html')).status).toBe(404); expect((await ask('/shop/old-pan.html', { method: 'POST', body: 'x' })).status).toBe(404)
    await ask('/shop/old-pan.html', { headers: { 'user-agent': 'Googlebot/2.1' } }); await os.close(); os = await serve({ photos: PHOTOS, keep: sqliteKeep(folder), first: HELD })
    expect(Object.values(os.box.one('moved', 'm1')!.uses!)).toEqual([3]); expect(Object.values(os.box.one('moved', 'm2')!.uses!)).toEqual([1])
  })
  it('is asked for where neither we nor an app behind us has the page', async () => {
    const others = (request: Request) => os.fetch(request, ''), at = (path: string, status: number) => front(new Request(AT + path), {}, { others, shown: async () => new Response('x', { status }) })
    expect((await at('/shop/old-pan.html', 404)).said.status).toBe(301); expect((await at('/shop/old-pan.html', 200)).said.status).toBe(200); const none = await at('/no', 404); expect([none.said.status, await none.said.text()]).toEqual([404, 'x'])
  })
})
describe('what buyers said', () => {
  const sold = () => os.box.put('order', { ...newOrder(os.box), id: 'o', number: 'O1', who: 'Kim Doe', by: 'ann', state: 'over', lines: [{ ...newLine(), words: 'Pan', stock: 'pan', count: 1, price: 3800 }], asked: { key: KEY, by: 'me', at: NOW - 1000 } } as Order)
  const photo = (type = 'image/jpeg') => new File([new Uint8Array(PHOTO)], 'IMG.jpg', { type })
  const send = async (values: Record<string, string>, files: File[] = []) => { const form = new FormData(); for (const [key, value] of Object.entries(values)) form.set(key, value); for (const one of files) form.append('photos', one); return ask(`/o/${KEY}/how`, { method: 'POST', headers: { origin: AT }, body: form }) }
  it('waits, is counted out loud, stands there after a yes with its photo, and says so to search engines', async () => {
    sold(); expect((await ask(`/o/${KEY}`)).text).toContain('name="may"'); expect((await send({ score: '4', words: 'Even heat <3', may: 'yes' }, [photo()])).status).toBe(303)
    const asked = os.box.one('order', 'o')!.asked!; expect(asked).toMatchObject({ score: 4, may: true }); expect(asked.photos).toHaveLength(1)
    let { text } = await ask('/s/products/alder-frying-pan/pan'); expect(text).toContain('1 more is still to be read here'); expect(text).not.toContain('Even heat'); expect(text).toContain('"ratingValue":4,"ratingCount":1')
    show(os.box, 'o', true); reply(os.box, 'o', 'Thank you, Kim.'); await os.box.settled(); text = (await ask('/s/products/alder-frying-pan/pan')).text
    expect(text).toContain('Even heat &lt;3'); expect(text).toContain('Thank you, Kim.'); expect(text).not.toContain('Doe'); expect(text).toContain('"reviewBody"')
    const src = /href="(\/s\/i\/[^"]+)" class="block size-20/.exec(text)![1]!, got = await os.fetch(new Request(AT + src)), bytes = new Uint8Array(await got.arrayBuffer()); expect(got.status).toBe(200); expect(new TextDecoder('latin1').decode(bytes)).not.toContain('GPS')
  })
  it('one of ours cannot be answered twice, and nothing is kept of a second go', async () => {
    sold(); await send({ score: '1', words: 'Bent', may: 'yes' }); const files = os.box.all('file').length; await send({ score: '5', words: 'Good' }, [photo()]); expect(os.box.one('order', 'o')!.asked).toMatchObject({ score: 1, words: 'Bent' }); expect(os.box.all('file')).toHaveLength(files)
    show(os.box, 'o', false, 'A phone number in it'); await os.box.settled(); const { text } = await ask('/s/products/alder-frying-pan/pan'); expect(text).toContain('1 was read and is not shown'); expect(text).not.toContain('Bent'); expect(text).not.toContain('A phone number')
  })
  it('no stars without a score', async () => { sold(); expect((await send({ words: 'Hm', may: 'yes' }, [photo()])).status).toBe(422); expect(os.box.all('file')).toHaveLength(0) })
})
const EXIF = [...new TextEncoder().encode('Exif'), 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, ...new TextEncoder().encode('GPS 51.5')]
const PHOTO = [0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 1, 0xff, 0xe1, 0, EXIF.length + 2, ...EXIF, 0xff, 0xda, 0, 2, 9, 9, 0xff, 0xd9, ...new TextEncoder().encode('GPS in a film')]
describe('a photo as the world may have it', () => {
  it('keeps which way up it stands and says nothing else', () => { const got = plain(new Uint8Array(PHOTO), 'image/jpeg'), said = new TextDecoder('latin1').decode(got); expect(said).not.toContain('GPS'); expect(said).toContain('Exif'); expect(wayUp(got.subarray(got.indexOf(0xe1) + 3))).toBe(6); expect([...got.slice(-8)]).toEqual([0xff, 0xda, 0, 2, 9, 9, 0xff, 0xd9]); expect([...got.slice(0, 8)]).toEqual(PHOTO.slice(0, 8)) })
  it('a second picture behind the first goes, with the place it was taken', () => {
    const MPF = [0xff, 0xe2, 0, 6, ...new TextEncoder().encode('MPF'), 0], ICC = [0xff, 0xe2, 0, 5, ...new TextEncoder().encode('ICC')]
    // Drawn in two steps with a table between them, and an ff in what is drawn: none of that is the end.
    const first = [0xff, 0xd8, ...ICC, 0xff, 0xda, 0, 2, 9, 0xff, 0, 7, 0xff, 0xd0, 8, 0xff, 0xc4, 0, 3, 1, 0xff, 0xda, 0, 2, 5, 0xff, 0xd9], file = [...first.slice(0, 2), ...MPF, ...first.slice(2), ...PHOTO, 0xff, 0xd9]
    expect([...plain(new Uint8Array(file), 'image/jpeg')]).toEqual(first)
  })
  it('a photo that was cut off keeps what there is of it', () => { const cut = [0xff, 0xd8, 0xff, 0xda, 0, 2, 9, 9, 9]; expect([...plain(new Uint8Array(cut), 'image/jpeg')]).toEqual(cut) })
  it('a broken file comes back as it was', () => { for (const [type, bytes] of [['image/jpeg', [0xff, 0xd8, 0xff, 0xe1, 200, 1, 3]], ['image/png', [1, 2, 3]], ['image/webp', [0x52]]] as const) expect([...plain(new Uint8Array(bytes), type)]).toEqual([...bytes]) })
  it('a WebP loses what the telephone wrote and says its new length', () => {
    const chunk = (name: string, body: number[]) => [...new TextEncoder().encode(name), body.length, 0, 0, 0, ...body], inside = [...chunk('VP8X', [0x0c, 0, 0, 0, 1, 0, 0, 1, 0, 0]), ...chunk('VP8 ', [1, 2]), ...chunk('EXIF', [7, 7, 7, 7])], file = new Uint8Array([...new TextEncoder().encode('RIFF'), inside.length + 4, 0, 0, 0, ...new TextEncoder().encode('WEBP'), ...inside])
    const got = plain(file, 'image/webp'); expect(got.length).toBe(file.length - 12); expect(got[4]).toBe(got.length - 8); expect(got[20]).toBe(0)
  })
})

describe('the picture that goes along when a page is shared', () => {
  const cardOf = (text: string) => /property="og:image" content="http:\/\/os\.test([^"]+)"/.exec(text)?.[1], bytes = async (path: string) => { const got = await os.fetch(new Request(AT + path)); return { status: got.status, keeps: got.headers.get('cache-control') ?? '', file: new Uint8Array(await got.arrayBuffer()) } }
  const PAN = '/s/products/alder-frying-pan/pan'
  it('is one of ours, as large as a chat wants it and light enough', async () => {
    const { text } = await ask(PAN), at = cardOf(text)!; expect(at).toMatch(/^\/s\/share\/p-pan\.en\.[\w-]+\.jpg$/); expect(text).toContain('content="summary_large_image"'); expect(text).toContain('og:image:width" content="1200"')
    const { status, keeps, file } = await bytes(at); expect(status).toBe(200); expect(keeps).toContain('immutable'); expect(sizeOf({ bytes: file, type: 'image/jpeg' })).toEqual({ wide: 1200, tall: 630 }); expect(file.length).toBeLessThan(300_000)
  })
  it('has another address as soon as the price is another, and an older address gives the one of today', async () => {
    const was = cardOf((await ask(PAN)).text)!, old = await bytes(was); os.box.patch('row', 'pan', { values: { ...os.box.one('row', 'pan')!.values, price: 41.5 } })
    const now = cardOf((await ask(PAN)).text)!, next = await bytes(now), again = await bytes(was); expect(now).not.toBe(was); expect(next.file).not.toEqual(old.file); expect(again.file).toEqual(next.file); expect(again.keeps).toContain('max-age=300')
  })
  it('each kind of page has one, in each language, and a page that is not there has none', async () => {
    const seen = await Promise.all(['/s/', '/s/read/oak', '/s/vi/read/oak'].map(async (path) => cardOf((await ask(path)).text))); expect(seen.map((one) => one?.replace(/\.[\w-]+\.jpg$/, ''))).toEqual(['/s/share/home.en', '/s/share/r-l1.en', '/s/share/r-l1.vi'])
    for (const at of seen) expect((await bytes(at!)).status).toBe(200)
    for (const name of ['r-l2.en.jpg', 'p-none.en.jpg', 'x.jpg', 'p-pan.de.jpg', 'p-..%2F..%2Fetc.en.jpg']) expect((await bytes(`/s/share/${name}`)).status, name).toBe(404)
    expect(cardOf((await ask('/s/cart')).text)).toBeUndefined(); expect(cardOf((await ask('/s/read/shut')).text)).toBeUndefined()
  })
  it('a photo that cannot be opened leaves the words standing; one kept elsewhere goes along as it is', async () => {
    const field = os.box.one('table', os.box.one('row', 'pan')!.table)!.sell!.picture!, put = (ref: string) => os.box.patch('row', 'pan', { values: { ...os.box.one('row', 'pan')!.values, [field]: [ref] } })
    put('data:image/png;base64,iVBORw0KGgoAAAA='); expect((await bytes(cardOf((await ask(PAN)).text)!)).status).toBe(200)
    put('https://pictures.example/pan.jpg'); expect((await ask(PAN)).text).toContain('property="og:image" content="https://pictures.example/pan.jpg"')
  })
  it('one kept elsewhere is fetched where the server can, once, and stands in for the card when it does not come', async () => {
    const asked: string[] = []; await os.close(); os = await serve({ photos: PHOTOS, keep: sqliteKeep(folder), first: HELD, reach: async (at) => { asked.push(at); if (at.includes('gone')) throw new Error('gone'); return { bytes: new Uint8Array(PHOTO), type: 'image/jpeg; charset=binary', at } } })
    const field = os.box.one('table', os.box.one('row', 'pan')!.table)!.sell!.picture!, put = (ref: string) => os.box.patch('row', 'pan', { values: { ...os.box.one('row', 'pan')!.values, [field]: [ref] } })
    put('https://pictures.example/pan.jpg'); const at = cardOf((await ask(PAN)).text)!; expect(at).toMatch(/^\/s\/share\/p-pan/); expect((await Promise.all([bytes(at), bytes(at)])).map((one) => one.status)).toEqual([200, 200]); expect(asked).toEqual(['https://pictures.example/pan.jpg'])
    put('https://pictures.example/gone.jpg'); expect(await ask(cardOf((await ask(PAN)).text)!)).toMatchObject({ status: 302, to: 'https://pictures.example/gone.jpg' })
  })
  it('a sound photo we cannot open goes along as it is, and so does every photo where nothing can be opened', async () => {
    const field = os.box.one('table', os.box.one('row', 'pan')!.table)!.sell!.picture!, put = (ref: string) => os.box.patch('row', 'pan', { values: { ...os.box.one('row', 'pan')!.values, [field]: [ref] } })
    put(`data:image/png;base64,${Buffer.from(pngOf(60_000, 60_000)).toString('base64')}`); const text = (await ask(PAN)).text, { status, to } = await ask(cardOf(text)!); expect(status).toBe(302); expect(to).toMatch(/^\/s\/i\//); expect((await ask(to!)).type).toBe('image/png')
    await os.close(); os = await serve({ keep: sqliteKeep(folder), first: HELD }); const plainly = (await ask(PAN)).text; expect(plainly).toMatch(/property="og:image" content="http:\/\/os\.test\/s\/i\//); expect(plainly).not.toContain('/s/share/'); expect((await ask('/s/share/p-pan.en.jpg')).status).toBe(404)
  })
})
/** Red, green over blue, both: which corner is where. */
const CORNERS = { width: 80, height: 60, data: new Uint8ClampedArray(Array.from({ length: 4800 }, (_, i) => { const left = i % 80 < 40, top = i < 2400; return [left && top ? 255 : 0, left ? 0 : 255, top ? 0 : 255, 255] }).flat()) }
const cornersOf = ({ width, height, data }: { width: number; height: number; data: Uint8ClampedArray }) => [[.2, .2], [.8, .2], [.2, .8], [.8, .8]].map(([x, y]) => { const i = (Math.floor(y! * height) * width + Math.floor(x! * width)) * 4; return [...data.subarray(i, i + 3)].map((one) => (one > 128 ? 1 : 0)).join('') })
function pngOf(wide: number, tall: number, rows = Buffer.alloc(0)): Uint8Array {
  const crc = (from: Buffer) => { let c = ~0; for (const one of from) { c ^= one; for (let k = 0; k < 8; k += 1) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1 } return ~c >>> 0 }
  const part = (name: string, body: Buffer) => { const inside = Buffer.concat([Buffer.from(name), body]), out = Buffer.alloc(inside.length + 8); out.writeUInt32BE(body.length); inside.copy(out, 4); out.writeUInt32BE(crc(inside), inside.length + 4); return out }, head = Buffer.alloc(13); head.writeUInt32BE(wide); head.writeUInt32BE(tall, 4); head.set([8, 6], 8)
  return new Uint8Array(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(rows)), part('IEND', Buffer.alloc(0))]))
}
const inTag = (way: number) => [0xff, 0xe1, 0, 34, ...new TextEncoder().encode('Exif'), 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, way, 0, 0, 0, 0, 0, 0]
describe('a photo opened on the server', () => {
  it('stands the right way up, whichever way the telephone was held', async () => {
    const file = await PHOTOS.write(CORNERS), was = cornersOf(CORNERS), [a, b, c, d] = was; expect(new Set(was).size).toBe(4)
    const ways = await Promise.all([1, 2, 3, 4, 5, 6, 7, 8].map(async (way) => cornersOf((await PHOTOS.small(new Uint8Array([0xff, 0xd8, ...inTag(way), ...file.subarray(2)]), 50, 0))!)))
    expect(ways).toEqual([[a, b, c, d], [b, a, d, c], [d, c, b, a], [c, d, a, b], [a, c, b, d], [c, a, d, b], [d, b, c, a], [b, d, a, c]])
  })
  it('PNG and WebP too, and what can be seen through stays so', async () => {
    const rows = Buffer.concat(Array.from({ length: 60 }, (_, y) => Buffer.concat([Buffer.from([0]), Buffer.from(CORNERS.data.subarray(y * 320, y * 320 + 320))]))); expect(cornersOf((await PHOTOS.small(pngOf(80, 60, rows), 50, 0))!)).toEqual(cornersOf(CORNERS))
    const webp = new Uint8Array(readFileSync(new URL('../src/pictures/person-chef.webp', import.meta.url))); expect(headOf(webp)?.kind).toBe('webp'); expect(await PHOTOS.small(webp, 90, 10)).toMatchObject({ height: expect.any(Number) })
    const clear = scaled({ width: 4, height: 4, data: new Uint8ClampedArray(64) }, 2, true); expect([...clear.data]).toEqual(Array(16).fill(0)); expect(upright(CORNERS, 6)).toMatchObject({ width: 60, height: 80 })
  })
  it('one that claims to be enormous is turned away by its head, a broken one leaves nothing behind, and one that takes too long is given up', async () => {
    const file = await PHOTOS.write(CORNERS), huge = file.slice(), at = huge.findIndex((one, i) => one === 0xff && [0xc0, 0xc1, 0xc2].includes(huge[i + 1]!)); huge.set([0xff, 0xff, 0xff, 0xff], at + 5)
    expect(headOf(huge)).toMatchObject({ wide: 65_535, tall: 65_535 }); expect(await PHOTOS.small(huge, 50, 0)).toBeUndefined(); expect(await PHOTOS.small(pngOf(60_000, 60_000), 50, 0)).toBeUndefined(); expect(await openPhotos({ most: 4_799 })!.small(file, 50, 0)).toBeUndefined()
    expect((await Promise.all([pngOf(80, 60), new Uint8Array(40), file.slice(0, 30), new Uint8Array(0)].map((one) => PHOTOS.small(one, 50, 0))))).toEqual([undefined, undefined, undefined, undefined]); expect(await openPhotos({ within: 1 })!.small(file, 50, 0)).toBeUndefined()
    const rounds = new Uint8Array([...file, ...Array.from({ length: 101 }, () => [0xff, 0xda]).flat()]); expect(headOf(file)).toBeDefined(); expect(headOf(rounds)).toBeUndefined(); expect((await PHOTOS.small(file, 50, 0))?.width).toBe(50)
  })
  it('the same without threads, for photos of the size we keep, and not at all with a file missing', async () => {
    const find = createRequire(new URL('../workspace/src/found/open.ts', import.meta.url)), codes = Object.fromEntries(await Promise.all(Object.entries(CODES).map(async ([name, at]) => [name, await WebAssembly.compile(readFileSync(find.resolve(at)))]))) as Record<Code, WebAssembly.Module>, here = inline(codes)!
    const file = await here.write(CORNERS); expect(cornersOf((await here.small(file, 50, 0))!)).toEqual(cornersOf(CORNERS)); expect(await here.small(pngOf(2_001, 2_000), 50, 0)).toBeUndefined(); expect(inline({ ...codes, 'webp_dec.wasm': undefined })).toBeUndefined(); expect(inline({})).toBeUndefined()
  })
  it('the build lays the very files beside the server that it asks for', () => { const said = readFileSync(new URL('../workspace/src/server/dev.mjs', import.meta.url), 'utf8'); for (const at of Object.values(CODES)) expect(said).toContain(`'${at}'`) })
})
describe('what stands on it', () => {
  it('a long name breaks between words and ends in dots only when it must', () => {
    expect(wrapped('Oak board', 'bold', 40, 400, 3)).toEqual({ lines: ['Oak board'], whole: true }); const long = wrapped('Kệ sách treo tường gỗ óc chó ba tầng có ngăn kéo nhỏ', 'bold', 60, 440, 2); expect(long.lines).toHaveLength(2); expect(long.lines[1]).toMatch(/…$/)
    expect(wrapped('Donaudampfschifffahrtsgesellschaft', 'bold', 80, 300, 3).lines[0]).toMatch(/^Dona.*…$/); expect(wrapped('', 'bold', 40, 400, 2).lines).toEqual([''])
  })
  it('knows a thing on one light ground from a photo that runs to its edge', () => {
    const white = sheetOf(40, 40, [250, 250, 250]); expect(groundOf(white)).toEqual([250, 250, 250]); expect(groundOf(sheetOf(40, 40, [20, 30, 40]))).toBeUndefined()
    lay(white, sheetOf(40, 20, [90, 60, 30]), 0, 20); expect(groundOf(white)).toBeUndefined(); expect(groundOf({ width: 8, height: 8, data: new Uint8ClampedArray(256) })).toEqual([255, 255, 255])
  })
  it('a filled shape covers what it covers, wherever it is cut off', () => {
    const on = sheetOf(10, 10, [0, 0, 0]), box = [{ command: 'moveTo', args: [0, 0] }, { command: 'lineTo', args: [4, 0] }, { command: 'lineTo', args: [4, 4] }, { command: 'lineTo', args: [0, 4] }, { command: 'closePath', args: [] }]
    fill(on, box, 2.5, 6, 1, [255, 255, 255]); const at = (x: number, y: number) => on.data[(y * 10 + x) * 4]; expect([at(1, 3), at(2, 3), at(3, 3), at(5, 3), at(6, 3), at(7, 3)]).toEqual([0, 128, 255, 255, 128, 0]); expect([at(3, 1), at(3, 2), at(3, 5), at(3, 6)]).toEqual([0, 255, 255, 0])
    fill(on, box, 8, 2, 1, [255, 255, 255]); fill(on, box, -2, 12, 1, [255, 255, 255]); expect(at(9, 0)).toBe(255); expect(at(0, 9)).toBe(255)
  })
})
