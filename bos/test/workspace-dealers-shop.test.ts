// @vitest-environment node
// A firm buys in the web shop: it is asked for what its invoices need, once. Somebody who is no firm never hears of it.
import { afterEach, expect, it } from 'vitest'
import type { Held, Person, Site, Table } from '../workspace/src/base/model.ts'
import { shopHeld } from './shop-goods.ts'
import { AT, came, open, shutAll } from './workspace-ways-kit.ts'

afterEach(shutAll)
const base = { by: 'me', at: 1 }, CUST = { ...base, id: 'cust', name: 'Customers', one: 'customer', icon: 'Table2', order: 9, use: 'customers', views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'phone', name: 'Phone', type: 'phone' }] } as unknown as Table
const first = (is: 'firm' | 'person') => (): Held => { const all = shopHeld(); return { ...all, person: [...(all.person ?? []), { id: 'ann', name: 'Ann', role: '', team: '', email: '', access: 'owner' } satisfies Person], table: [...all.table!, CUST], row: [...all.row!, { ...base, id: 'alder', table: 'cust', made: 1, order: 1, values: { name: 'Alder House', phone: '+44 20 7946 0001' } }], buyer: [{ id: 'alder', code: 'CALDER', page: true, is, ...base }] } }
async function start(is: 'firm' | 'person') {
  const os = await open(undefined, { first: first(is), address: AT }), ann = await came(os, 'ann'), jar = new Map<string, string>(), { link } = await ann.say<{ link: string }>('POST', '/api/trade/link', { row: 'alder' })
  const ask = async (path: string, form?: Record<string, string>) => { const got = await os.fetch(new Request(AT + path, { method: form ? 'POST' : 'GET', headers: { origin: AT, cookie: [...jar].map(([name, one]) => `${name}=${one}`).join('; '), ...(form ? { 'content-type': 'application/x-www-form-urlencoded' } : {}) }, ...(form ? { body: new URLSearchParams(form).toString() } : {}) }), '10.0.0.9'); for (const one of got.headers.getSetCookie()) { const [, name, value] = /^([^=]+)=([^;]*)/.exec(one)!; if (value) jar.set(name!, value); else jar.delete(name!) } return { status: got.status, to: got.headers.get('location'), text: await got.text() } }
  expect((await ask(new URL(link).pathname, {})).status).toBe(303); await ask('/s/cart', { add: 'pan', qty: '1' })
  const who = { name: 'Pat Reed', phone: '+44 20 7946 0001', street: '1 Elm Row', city: 'Leeds', way: (os.box.all('site')[0] as Site).shop!.ways![0]!.id, pay: 'delivery' }, hidden = (text: string, name: string) => [...text.matchAll(new RegExp(`name="${name}" value="([^"]+)"`, 'g'))].at(-1)?.[1] ?? ''
  const place = async (more: Record<string, string> = {}) => { const said = await ask('/s/checkout', { ...who, ...more, do: 'review' }); return ask('/s/checkout', { ...who, ...more, do: 'place', once: hidden(said.text, 'once'), seen: hidden(said.text, 'seen'), goods: hidden(said.text, 'goods') }) }
  return { os, ask, place, orders: () => os.box.all('order').filter((one) => one.placed) }
}
const FIRM = { firm: 'Alder House Ltd', tax: 'GB 123 4567 89', firmAt: '3 Harbour Walk' }

it('a firm without them is asked at the checkout, and there is no order until they are there', async () => {
  const { os, ask, place, orders } = await start('firm'); expect((await ask('/s/checkout')).text).toMatch(/autocomplete="organization"/i); for (const bad of [{}, { ...FIRM, tax: 'none' }, { ...FIRM, firmAt: ' ' }]) expect((await place(bad)).status).toBe(200); expect(orders()).toHaveLength(0)
  expect((await place(FIRM)).status).toBe(303); expect(orders()).toHaveLength(1); expect(os.box.one('buyer', 'alder')!.firm).toMatchObject({ name: 'Alder House Ltd', place: '3 Harbour Walk' })
  await ask('/s/cart', { add: 'mug', qty: '1' }); expect((await ask('/s/checkout')).text).not.toMatch(/autocomplete="organization"/i); expect((await place({ firm: 'Somebody Else Ltd', tax: 'GB 999 9999 99', firmAt: 'x' })).status).toBe(303); expect(os.box.one('buyer', 'alder')!.firm!.name).toBe('Alder House Ltd')
})
it('a person who buys as ever is asked for nothing', async () => { const { os, ask, place, orders } = await start('person'); expect((await ask('/s/checkout')).text).not.toMatch(/autocomplete="organization"/i); expect((await place(FIRM)).status).toBe(303); expect(orders()).toHaveLength(1); expect(os.box.one('buyer', 'alder')!.firm).toBeUndefined() })
