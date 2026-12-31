// origin: siso build. A money-off code in the web shop: typed at the checkout, shown in the sum, held to its limits by who really buys, and never
// given twice to two orders placed at the same moment.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import type { PromoCode, Site } from '../workspace/src/base/model.ts'
import { sumOf } from '../workspace/src/order-rules/order.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'
import { shopHeld } from './shop-goods.ts'

const AT = 'http://shop.test', ends: (() => Promise<void>)[] = []
afterEach(async () => { for (const end of ends.splice(0)) await end() })
const hidden = (text: string, name: string) => [...text.matchAll(new RegExp(`name="${name}" value="([^"]+)"`, 'g'))].at(-1)?.[1] ?? ''
const PROMO = (id: string, code: string, more: Partial<PromoCode> = {}): PromoCode => ({ id, code, off: { percent: '10' }, by: 'me', at: 1, ...more })

async function start(promos: PromoCode[]) {
  const folder = mkdtempSync(join(tmpdir(), 'os-promo-'))
  const os = await serve({ keep: sqliteKeep(folder), first: () => { const held = shopHeld(); return { ...held, house: held.house!.map((one) => ({ ...one, promos })) } } })
  ends.push(async () => { await os.close().catch(() => {}); rmSync(folder, { recursive: true, force: true }) })
  const way = (os.box.all('site')[0] as Site).shop!.ways![0]!.id
  let from = 0
  /** Somebody new at the shop, with one mug in the basket. */
  const buyer = async (phone: string, more: Record<string, string> = {}) => {
    const jar = new Map<string, string>(), me = `10.9.0.${++from}`, who = { name: 'Pat Reed', phone, street: '1 Elm Row', city: 'Leeds', way, pay: 'delivery', ...more }
    const ask = async (path: string, body?: Record<string, string>) => {
      const got = await os.fetch(new Request(AT + path, { method: body ? 'POST' : 'GET', headers: { origin: AT, cookie: [...jar].map(([key, value]) => `${key}=${value}`).join('; '), ...(body ? { 'content-type': 'application/x-www-form-urlencoded' } : {}) }, ...(body ? { body: new URLSearchParams(body).toString() } : {}) }), me)
      for (const one of got.headers.getSetCookie()) { const [pair] = one.split(';'), cut = pair!.indexOf('='); jar.set(pair!.slice(0, cut), pair!.slice(cut + 1)) }
      return { status: got.status, text: await got.text() }
    }
    await ask('/s/cart', { add: 'mug', qty: '1' })
    const review = (extra: Record<string, string> = {}) => ask('/s/checkout', { ...who, ...extra, do: 'review' })
    const place = (said: { text: string }, extra: Record<string, string> = {}) => ask('/s/checkout', { ...who, ...extra, do: 'place', once: hidden(said.text, 'once'), seen: hidden(said.text, 'seen'), goods: hidden(said.text, 'goods') })
    return { ask, review, place }
  }
  return { os, buyer, orders: () => os.box.all('order').filter((one) => one.placed) }
}

it('is asked for only where the shop has a code that runs', async () => {
  const none = await start([]), off = await start([PROMO('p', 'TEN', { offNow: true })]), has = await start([PROMO('p', 'TEN')])
  for (const [shop, shown] of [[none, false], [off, false], [has, true]] as const) expect((await (await shop.buyer('+44 20 7946 0001')).ask('/s/checkout')).text.includes('id="co-promo"')).toBe(shown)
})
it('takes its share off the sum, says so, and stands on the order', async () => {
  const shop = await start([PROMO('p', 'TEN')]), one = await shop.buyer('+44 20 7946 0001'), said = await one.review({ promo: ' ten ' })
  expect(said.text).toContain('TEN'); expect((await one.place(said, { promo: ' ten ' })).status).toBe(303)
  const [order] = shop.orders(), plain = sumOf({ ...order!, off: undefined }).all
  expect(order!.promo?.code).toBe('TEN'); expect(order!.off).toEqual({ cents: order!.promo!.cents }); expect(order!.promo!.cents).toBeGreaterThan(0); expect(sumOf(order!).all).toBeLessThan(plain)
})
it('a code that is wrong, over or for something else says why, and no order is placed behind their back', async () => {
  const shop = await start([PROMO('p1', 'OVER', { until: '2020-01-01' }), PROMO('p2', 'BIG', { minSum: 99_000_000 }), PROMO('p3', 'ELSE', { goods: ['not-here'] })]), one = await shop.buyer('+44 20 7946 0001')
  for (const promo of ['NEVER', 'OVER', 'BIG', 'ELSE']) { const said = await one.review({ promo }); expect(said.text, promo).toContain('id="err-promo"'); await one.place(said, { promo }) }
  expect(shop.orders()).toHaveLength(0)
  expect((await one.place(await one.review())).status).toBe(303); expect(shop.orders()[0]!.promo).toBeUndefined()
})
it('counts once for a customer, however they write their number', async () => {
  const shop = await start([PROMO('p', 'FIRST', { maxEach: 1 })])
  const first = await shop.buyer('+44 20 7946 0001'); expect((await first.place(await first.review({ promo: 'FIRST' }), { promo: 'FIRST' })).status).toBe(303)
  for (const phone of ['020 7946 0001', '+44 (0)20-7946-0001', '00442079460001']) { const again = await shop.buyer(phone), said = await again.review({ promo: 'FIRST' }); expect(said.text, phone).toContain('id="err-promo"'); await again.place(said, { promo: 'FIRST' }) }
  expect(shop.orders()).toHaveLength(1)
  const other = await shop.buyer('+44 20 7946 0555'); expect((await other.place(await other.review({ promo: 'FIRST' }), { promo: 'FIRST' })).status).toBe(303)
})
it('the last use goes to one of two who press at the same moment, and the other hears it before paying', async () => {
  const shop = await start([PROMO('p', 'LAST', { maxAll: 1 })]), two = await Promise.all([shop.buyer('+44 20 7946 0001'), shop.buyer('+44 20 7946 0002')])
  const seen = await Promise.all(two.map((one) => one.review({ promo: 'LAST' }))), done = await Promise.all(two.map((one, n) => one.place(seen[n]!, { promo: 'LAST' })))
  expect(done.map((one) => one.status === 303).sort()).toEqual([false, true]); expect(shop.orders().filter((one) => one.promo)).toHaveLength(1)
  expect(done.find((one) => one.status !== 303)!.text).toContain('id="err-promo"')
})
