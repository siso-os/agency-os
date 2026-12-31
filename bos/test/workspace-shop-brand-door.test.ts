// The brand's front at the shop's own door: one basket, one list of goods, one server. What the page cannot promise yet is not on it.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Held, Site } from '../workspace/src/base/model.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { shotsOf, shotsTo, type Front } from '../workspace/src/shop-brand/front.ts'
import { brandLive } from '../workspace/src/shop-brand/live.ts'
import { sampleShop } from '../workspace/src/shop-brand/sample/shops.ts'
import { WORDS } from '../workspace/src/shop-brand/words.ts'
import { shopHeld } from './shop-goods.ts'

const PNG = 'data:image/png;base64,iVBORw0KGgo=', PLAIN = sampleShop('loud', 'en').front
const FRONT: Front = { look: 'loud', name: 'Alder', menu: [{ say: 'Things', to: '#range' }, { say: 'Bundles', to: '#set' }], foot: { columns: [] }, deal: PLAIN.deal!, plan: PLAN(),
  home: [{ id: 'top', kind: 'hero', on: true, title: 'Made *once*', say: { en: 'Good things.', vi: 'Đồ tốt.' }, shot: { src: PNG } }, { id: 'range', kind: 'range', on: true, goods: ['kettle-red', 'pan', 'jug', 'mug'] }, { id: 'set', kind: 'bundle', on: true, title: 'Several' }, { id: 'card', kind: 'rewards', on: true, title: 'Card' }, { id: 'win', kind: 'play', on: true, title: 'Win' }, { id: 'news', kind: 'letter', on: true, title: 'News' },
    { id: 'find', kind: 'quiz', on: true, title: 'Find yours' }, { id: 'both', kind: 'outfit', on: true, title: 'Together', goods: ['kettle-red', 'pan', 'mug'] }],
  item: [{ id: 'more', kind: 'range', on: true, way: 'wall', goods: ['pan', 'mug'] }],
  ask: [{ id: 'who', ask: 'For whom?', answers: [{ id: 'me', say: 'Me' }, { id: 'you', say: 'You' }] }, { id: 'where', ask: 'Where?', answers: [{ id: 'in', say: 'Inside' }, { id: 'out', say: 'Outside' }] }] } as unknown as Front
function PLAN() { return PLAIN.plan! }
const heldWith = (front: Partial<Front> = {}, on = true) => (): Held => { const held = shopHeld(); return { ...held, site: (held.site as Site[]).map((one) => ({ ...one, shop: { ...one.shop, brand: { on, front: { ...FRONT, ...front } } } })) } }

describe('the brand\'s front at the door of the shop', () => {
  const AT = 'http://shop.test'; let os: Served, folder = ''
  const shut = async () => { if (!folder) return; await os.close(); rmSync(folder, { recursive: true, force: true }); folder = '' }
  const open = async (front?: Partial<Front>, on?: boolean) => { await shut(); folder = mkdtempSync(join(tmpdir(), 'os-brand-')); os = await serve({ keep: sqliteKeep(folder), first: heldWith(front, on) }) }
  beforeEach(() => open()); afterEach(shut)
  it('offers a gift quote from the brand and disables direct purchase for stock that needs confirmation', async () => {
    os.box.patch('house', 'house', { sellsTheirs: true })
    os.box.patch('site', 'shop', { shop: { ...os.box.one('site', 'shop')!.shop, giftQuotes: true, ask: true, availability: {
      reviewed: 'fixture', buffer: 1, cap: 10, available: 5, days: 2, locks: { pan: { mode: 'ask', at: 1, by: 'me' } },
    } } })
    const page = (await get('/s/products/alder-frying-pan/pan')).text
    expect(page).toContain('href="/s/quote?mau=alder-frying-pan"')
    expect(page).toContain('href="/s/quote"')
    expect(page).toMatch(/<button[^>]*type="submit"[^>]*disabled[^>]*><span aria-live="polite">Ask about this/)
  })
  const get = async (path: string, headers: Record<string, string> = {}) => { const got = await os.fetch(new Request(AT + path, { headers }), '10.0.0.1'); return { status: got.status, to: got.headers.get('location'), headers: got.headers, text: await got.text() } }
  const post = async (path: string, body: string, headers: Record<string, string> = {}) => { const got = await os.fetch(new Request(AT + path, { method: 'POST', headers: { origin: AT, 'content-type': 'application/x-www-form-urlencoded', ...headers }, body }), '10.0.0.1'); return { status: got.status, to: got.headers.get('location'), cookie: got.headers.get('set-cookie') ?? '', text: await got.text() } }
  const small = { 'x-shop': '1' }, KETTLE = '/s/products/brook-kettle/kettle-red'

  it('stands in front when the house chose it, and not before', async () => {
    const page = await get('/s/'); expect(page.status).toBe(200); expect(page.text).toContain('Made <em>once</em>'); expect(page.text).toContain('£49'); expect(page.text).toContain('Brook kettle'); expect(page.text.match(/<h1/g)).toHaveLength(1)
    expect((await get('/s/vi')).text).toContain('Đồ tốt.'); await open({}, false); expect((await get('/s/')).text).not.toContain('Made <em>once</em>')
  })
  it('reads the same price as the big shop, at that moment', async () => { os.box.patch('row', 'pan', { values: { ...os.box.one('row', 'pan')!.values, price: 41 } }); expect((await get('/s/')).text).toContain('£41') })
  it('offers what the basket keeps, and nothing it cannot: no game, no mailing list', async () => { const { text } = await get('/s/'); for (const id of ['set', 'card']) expect(text, id).toContain(`id="${id}"`); for (const id of ['win', 'news']) { expect(text, id).not.toContain(`id="${id}"`); expect(text, id).not.toContain(`href="#${id}"`) } })
  it('shows one thing with its choices, leads an old name on, and does not offer it to itself', async () => {
    const page = await get(`${KETTLE}?v=kettle-green`); expect(page.status).toBe(200); expect(page.text).toContain('name="of"'); expect(page.text).toMatch(/value="Green"[^>]*checked|checked=""[^>]*value="Green"/); expect(page.text).toContain('"@type":"ProductGroup"'); expect(page.text).toContain('href="/s/#range"')
    expect(await get('/s/products/old/pan')).toMatchObject({ status: 301, to: '/s/products/alder-frying-pan/pan' }); const more = (await get('/s/products/alder-frying-pan/pan')).text; expect(more.slice(more.indexOf('id="more"'))).not.toContain('Alder frying pan</a>'); expect((await get('/s/products/x/secret')).status).toBe(404)
  })
  it('gives its pictures and its two files, and keeps what is not shown', async () => {
    const { text, headers } = await get('/s/'), files = [...text.matchAll(/(?:href|src)="(\/s\/a\/[^"]+)"/g)].map((one) => one[1]!); expect(files).toHaveLength(2); expect(headers.get('content-security-policy')).toContain("script-src 'self'"); expect(text).not.toMatch(/ on[a-z]+=/)
    for (const file of files) expect((await get(file)).status).toBe(200); expect((await get(files[0]!)).headers.get('content-type')).toContain('text/css'); const js = (await get(files[1]!)).text; expect(() => new Function(js)).not.toThrow()
    const shot = /src="(\/s\/i\/[^"]+)"/.exec(text)![1]!; expect((await get(shot)).headers.get('content-type')).toBe('image/png'); expect(text).not.toContain('data:image/png')
  })
  it('puts it into the one basket, with a script and without', async () => {
    expect(await post('/s/cart', 'add=pan&qty=2')).toMatchObject({ status: 303, to: '/s/cart' }); const got = await post('/s/cart', 'add=pan&qty=1', { ...small, cookie: 'cart=pan~2' }); expect(got.cookie).toContain('cart=pan~3;'); expect(got.text).toContain('data-went="3"'); expect(got.text).toContain('data-part="br-count"'); expect(got.text).toContain('data-added-moment'); expect(got.text).not.toContain('<html')
  })
  it('finds the choice column by column, and says when there is none', async () => {
    const form = (colour: string, big: string) => new URLSearchParams({ of: 'kettle-red', 'choice:Colour': colour, 'choice:Size': big, qty: '1', price: '1' }).toString(), page = (await get(KETTLE)).text, names = [...new Set([...page.matchAll(/name="(choice:[^"]+)"/g)].map((one) => one[1]!))]; expect(names).toHaveLength(2)
    const right = new URLSearchParams({ of: 'kettle-red', [names[0]!]: 'Green', [names[1]!]: '1 l' }).toString(); expect((await post('/s/cart', right, small)).cookie).toContain('cart=kettle-green~1;')
    for (const wrong of [form('Blue', '1 l'), 'of=kettle-red', `of=kettle-red&${encodeURIComponent(names[0]!)}=Red&${encodeURIComponent(names[1]!)}=1.7+l`]) { const got = await post('/s/cart', wrong, small); expect(got.cookie, wrong).not.toContain('~'); expect(got.text).toMatch(/data-part="note">[^<]+</) }
  })
  it('takes a whole set with one press, leaves out what is gone, and says so', async () => {
    const got = await post('/s/cart', 'add=pan&add=jug&add=mug&add=pan', small); expect(got.cookie).toContain('cart=pan~1.mug~1;'); expect(got.text).toContain('data-went="2"'); expect(got.text).toMatch(/data-part="note">[^<]+</)
    expect((await post('/s/cart', 'add=pan', { origin: 'http://elsewhere.test' })).status).toBe(403)
  })
  it('asks the age at the door and again at the basket', async () => {
    await open({ gate: { age: 18 } }); const t = WORDS.en
    expect((await get('/s/')).text).toContain('Are you 18 or older?'); expect((await get('/s/search?q=pan')).status).toBe(303); expect((await get('/s/?old=no')).text).toContain(t.young)
    expect((await post('/s/cart', 'add=pan', small)).cookie).toBe(''); expect(await post('/s/cart', 'add=pan')).toMatchObject({ status: 303, to: '/s/', cookie: '' })
    expect(await post('/s/age', 'old=no')).toMatchObject({ to: '/s/?old=no', cookie: '' }); const yes = await post('/s/age', 'old=yes'); expect(yes).toMatchObject({ status: 303, to: '/s/' }); const cookie = yes.cookie.split(';')[0]!
    expect((await get('/s/', { cookie })).text).not.toContain('br-gate-title'); expect((await post('/s/cart', 'add=pan', { ...small, cookie })).cookie).toContain('cart=pan~1;'); expect((await get('/s/', { cookie: 'old=17' })).text).toContain('br-gate-title')
  })
  it('asks its questions as pages, and takes no answer it never offered', async () => {
    expect((await get('/s/')).text).toContain('For whom?'); expect((await get('/s/?ask.who=me')).text).toContain('Where?'); expect((await get('/s/?ask.who=me&ask.where=in')).text).toContain('br-quiz-found'); const odd = (await get('/s/?ask.who=%22%3E%3Cscript%3Ealert(1)')).text; expect(odd).toContain('For whom?'); expect(odd).not.toContain('<script>alert')
  })
  it('writes what somebody typed as words, never as a page', async () => { os.box.patch('row', 'pan', { values: { ...os.box.one('row', 'pan')!.values, name: '<img src=x onerror=alert(1)>' } }); expect((await get('/s/')).text).not.toContain('<img src=x') })
})
it('sends a script that names nothing outside itself', () => { expect(brandLive.toString()).not.toMatch(/__vite|import\(/); expect(() => new Function(`return ${brandLive.toString()}`)).not.toThrow() })
it('knows every picture of a front, wherever it stands', () => {
  const { front } = sampleShop('gallery', 'en'), all = shotsOf(front); expect(all.length).toBeGreaterThan(3); expect(shotsTo(front, (src) => src)).toEqual(front); expect(shotsOf(shotsTo(front, () => undefined))).toEqual([])
})
