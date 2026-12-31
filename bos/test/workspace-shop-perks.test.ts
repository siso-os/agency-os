// What a brand's shop gives beyond the thing itself, at the real door: several for less, an order that comes again, a card with points, and the question of age.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Held, Order, Site } from '../workspace/src/base/model.ts'
import { sumOf } from '../workspace/src/order-rules/order.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { comeAgain } from '../workspace/src/shop/again.ts'
import type { Front } from '../workspace/src/shop-brand/front.ts'
import { shopHeld } from './shop-goods.ts'

const AT = 'http://shop.test', DAY = 86_400_000
const FRONT = { look: 'loud', name: 'Alder', menu: [], foot: { columns: [] }, item: [{ id: 'more', kind: 'bundle', on: true, title: 'More' }],
  home: [{ id: 'set', kind: 'bundle', on: true, title: 'Several', goods: ['pan', 'mug'] }, { id: 'card', kind: 'rewards', on: true, title: 'Card' }],
  deal: { packs: [{ many: 1, off: 0 }, { many: 3, off: 15 }], again: { weeks: [4, 8], off: 5 } }, plan: { per: 100, tiers: [{ id: 'a', name: 'A', from: 0, times: 100 }], gifts: [{ id: 'five', name: 'Five off', points: 50, off: 500 }], visit: 5 } } as unknown as Front
const held = (front: Partial<Front>) => (): Held => { const all = shopHeld(); return { ...all, site: (all.site as Site[]).map((one) => ({ ...one, shop: { ...one.shop, brand: { on: true, front: { ...FRONT, ...front } } } })) } }
/** What a browser keeps between two visits. */
class Jar { all = new Map<string, string>(); take(got: Headers) { for (const one of got.getSetCookie()) { const [, name, value, age] = /^(\w+)=([^;]*);.*Max-Age=(\d+)/.exec(one)!; if (age === '0') this.all.delete(name!); else this.all.set(name!, value!) } } get said() { return [...this.all].map(([name, value]) => `${name}=${value}`).join('; ') } }

describe('what a brand gives, at the door', () => {
  let os: Served, folder = '', jar = new Jar()
  const shut = async () => { if (!folder) return; await os.close(); rmSync(folder, { recursive: true, force: true }); folder = '' }
  const open = async (front: Partial<Front> = {}) => { await shut(); jar = new Jar(); folder = mkdtempSync(join(tmpdir(), 'os-perks-')); os = await serve({ keep: sqliteKeep(folder), first: held(front) }) }
  beforeEach(() => open()); afterEach(shut)
  const ask = async (path: string, body?: string, more: Record<string, string> = {}) => { const got = await os.fetch(new Request(AT + path, { ...(body === undefined ? {} : { method: 'POST', body }), headers: { origin: AT, cookie: jar.said, ...(body === undefined ? {} : { 'content-type': 'application/x-www-form-urlencoded' }), ...more } }), '10.0.0.1'); jar.take(got.headers); return { status: got.status, to: got.headers.get('location'), text: await got.text() } }
  const orders = () => os.box.all('order').filter((one) => one.placed).sort((a, z) => a.at - z.at || a.number.localeCompare(z.number))
  const hidden = (text: string, name: string) => [...text.matchAll(new RegExp(`name="${name}" value="([^"]+)"`, 'g'))].at(-1)?.[1] ?? ''
  /** All the way to the end, as somebody does it: the page is read, then said yes to. */
  async function buy(): Promise<Order> {
    const who = { name: 'Ana Reed', phone: '+44 20 7946 0000', street: '1 Elm Row', city: 'Leeds', way: os.box.all('site')[0]!.shop!.ways![0]!.id, pay: 'delivery' }, said = await ask('/s/checkout', new URLSearchParams({ ...who, do: 'review' }).toString()); expect(said.status).toBe(200)
    const got = await ask('/s/checkout', new URLSearchParams({ ...who, do: 'place', once: hidden(said.text, 'once'), seen: hidden(said.text, 'seen'), goods: hidden(said.text, 'goods') }).toString()); expect(got.status, (/role="alert"[^]{0,400}/.exec(got.text)?.[0] ?? '') + (/id="main"[^]{0,900}/.exec(got.text)?.[0] ?? '')).toBe(303); return orders().at(-1)!
  }
  const paid = (one: Order) => os.box.together(() => { os.box.put('payment', { id: `paid-${one.id}`, dir: 'in', way: 'cash', for: 'rest', amount: sumOf(one).all, currency: one.currency, order: one.id, by: os.box.me, at: Date.now() }); os.box.patch('order', one.id, { state: 'over', steps: [...one.steps, { id: 'over', to: 'over', at: Date.now(), by: os.box.me }] }) })

  it('fills a bundle press by press, each with its address, and takes only what stands in it', async () => {
    const first = await ask('/s/'); expect(first.text).toContain('name="build.set"'); expect(first.text).toContain('value="3!0!pan~1.mug~1"')
    const next = await ask('/s/?build.set=3!4!pan~2.mug~1'); expect(next.text).toMatch(/aria-pressed="true"[^>]*value="3!4!/); expect(next.text).toContain('name="weeks" value="4"'); expect(next.text).toMatch(/name="add" value="pan"\/><input type="hidden" name="qty" value="2"/)
    expect((await ask('/s/?build.set=99!7!secret~5.pan~50')).text).not.toContain('secret'); expect((await ask('/s/products/alder-frying-pan/pan')).text).toContain('action="/s/products/alder-frying-pan/pan#more"')
  })
  it('says the same price on the page, in the basket, at the checkout and in the book', async () => {
    expect(await ask('/s/cart', 'add=pan&qty=2&add=mug&qty=1&weeks=0')).toMatchObject({ status: 303, to: '/s/cart' }); expect(jar.said).toBe('cart=pan~2.mug~1')
    const order = await buy(); expect(order.lines.slice(0, 2).map((one) => one.off)).toEqual([{ percent: '15' }, { percent: '15' }]); expect(sumOf(order).off).toBeGreaterThan(0); expect(order.placed!.again).toBeUndefined(); expect(jar.all.has('cart')).toBe(false)
    expect((await ask('/s/cart', 'add=jug&add=pan&qty=1')).status).toBe(303)
  })
  it('comes again on its day, by the price of that day, once, until they stop it', async () => {
    await ask('/s/cart', 'add=pan&qty=1&weeks=4'); expect(jar.said).toContain('again=4'); expect((await ask('/s/cart')).text).toMatch(/value="4" aria-pressed="true"|aria-pressed="true"[^>]*value="4"/)
    const one = await buy(); expect(one.placed!.again).toMatchObject({ weeks: 4 }); expect(one.lines[0]!.off).toEqual({ percent: '5' }); expect(jar.all.has('again')).toBe(false)
    expect(comeAgain(os.box, Date.now() + 27 * DAY)).toBe(0); os.box.patch('row', 'pan', { values: { ...os.box.one('row', 'pan')!.values, price: 41 } })
    expect(comeAgain(os.box, Date.now() + 29 * DAY)).toBe(1); expect(comeAgain(os.box, Date.now() + 29 * DAY)).toBe(0)
    const two = orders().find((each) => each.id !== one.id)!; expect(two.lines[0]!.price).toBe(4_100); expect(two.placed).toMatchObject({ to: one.placed!.to, phone: one.placed!.phone }); expect(two.placed!.again!.next > one.placed!.again!.next).toBe(true); expect(os.box.one('order', one.id)!.placed!.again!.then).toBe(two.id)
    const page = `/s/orders/${one.web!.key}`; expect((await ask(page)).text).toContain(two.number); const next = two.placed!.again!.next
    expect(await ask(page, 'do=skip')).toMatchObject({ status: 303, to: page }); expect(os.box.one('order', two.id)!.placed!.again!.next > next).toBe(true)
    await ask(page, 'do=stop'); expect(os.box.one('order', two.id)!.placed!.again!.off).toBe(true); expect(comeAgain(os.box, Date.now() + 200 * DAY)).toBe(0); expect((await ask(page)).text).not.toContain('value="stop"')
    expect((await ask(page, 'do=stop', { origin: 'http://elsewhere.test' })).status).toBe(403)
  })
  it('sends nothing when it is not there, says so once, and tries again', async () => {
    await ask('/s/cart', 'add=pan&qty=1&weeks=4'); const one = await buy(), had = os.box.one('row', 'pan')!.values, told = () => os.box.all('thread').length + os.box.all('message').length; os.box.patch('row', 'pan', { values: { ...had, price: '' } } as never)
    expect(comeAgain(os.box, Date.now() + 29 * DAY)).toBe(0); expect(os.box.one('order', one.id)!.placed!.again!.held).toBeTruthy(); const n = told(); expect(comeAgain(os.box, Date.now() + 30 * DAY)).toBe(0); expect(told()).toBe(n)
    os.box.patch('row', 'pan', { values: had }); expect(comeAgain(os.box, Date.now() + 31 * DAY)).toBe(1)
  })
  it('gives a card with the first order, points once it is paid, and takes them for a gift once', async () => {
    await ask('/s/cart', 'add=pan&qty=2'); const one = await buy(), key = one.placed!.card!; expect(key.length).toBeGreaterThan(15); expect(jar.all.has('card')).toBe(false); await ask(`/s/orders/${one.web!.key}`); expect(jar.all.get('card')).toBe(key)
    await ask('/s/cart', 'add=pan&qty=2'); expect((await ask('/s/cart')).text).toContain('data-section="points"'); await ask('/s/cart', 'do=gift&gift=five'); expect((await ask('/s/checkout')).text).not.toContain('Five off'); paid(one)
    const cart = (await ask('/s/cart')).text; expect(cart).toContain('−£5'); const two = await buy(); expect(two.off).toEqual({ cents: 500 }); expect(two.placed!.gift).toEqual({ id: 'five', points: 50 }); expect(two.placed!.card).toBe(key); expect(jar.all.has('gift')).toBe(false)
  })
  it('knows nobody by a name they made up', async () => { jar.all.set('card', 'a-name-that-is-long-enough'); expect((await ask('/s/')).text).not.toContain('Your card'); await ask('/s/cart', 'add=pan&qty=1'); expect((await buy()).placed!.card).not.toBe('a-name-that-is-long-enough') })
  it('asks again when the gift, the weeks or the goods changed since they read it', async () => {
    await ask('/s/cart', 'add=pan&qty=1&weeks=4'); const who = { name: 'Ana Reed', phone: '+44 20 7946 0000', street: '1 Elm Row', city: 'Leeds', pay: 'delivery' }, said = await ask('/s/checkout', new URLSearchParams({ ...who, do: 'review' }).toString()), form = new URLSearchParams({ ...who, do: 'place', once: hidden(said.text, 'once'), seen: hidden(said.text, 'seen'), goods: hidden(said.text, 'goods') }).toString()
    await ask('/s/cart', 'do=again&weeks=8'); expect((await ask('/s/checkout', form)).status).toBe(200); expect(orders()).toHaveLength(0)
  })
  it('lets nobody past the question of age, from the basket or straight to the checkout', async () => {
    await open({ gate: { age: 18 } }); jar.all.set('cart', 'pan~1'); expect(await ask('/s/checkout')).toMatchObject({ status: 303, to: '/s/' }); expect(await ask('/s/checkout', 'do=place&name=Ana')).toMatchObject({ status: 303, to: '/s/' }); expect((await ask('/s/cart', 'do=undo&id=pan&qty=2')).to).toBe('/s/')
    await ask('/s/age', 'old=yes'); expect((await ask('/s/checkout')).status).toBe(200)
  })
})
