// What goes back over the till and needs a second person: once they say yes it is done, whoever of the two owns the business. A real server.
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { type Change, type Drawer, type Held, type Order, type Payment, type Person, type Row, type Table } from '../workspace/src/base/model.ts'
import { agree, deedWaits } from '../workspace/src/hands/answer.ts'
import { lotsOf } from '../workspace/src/stock/stock.ts'
import { exchange, openDrawer } from '../workspace/src/till/acts.ts'
import { came, open, shutAll, type Browser } from './workspace-ways-kit.ts'

afterEach(() => shutAll())
const GOODS = { id: 'goods', name: 'Sản phẩm', one: 'Sản phẩm', icon: 'Box', order: 1, by: 'own', at: 1, views: [], sell: { price: 'price' }, stock: { field: 'left', moves: [] }, fields: [{ id: 'name', name: 'Tên', type: 'text' }, { id: 'price', name: 'Giá bán', type: 'money', currency: 'VND' }, { id: 'left', name: 'Tồn', type: 'number' }] } as unknown as Table
const person = (id: string, access: Person['access']): Person => ({ id, name: id, role: '', team: '', email: `${id}@shop.test`, access }) as Person
/** A sale of three that Lan wrote, handed over and took the money for. */
function held(): Held {
  const one = bare({ name: 'Cửa hàng mẫu', currency: 'VND', lang: 'vi' }, { id: 'own', name: 'Chủ' }), at = Date.now() - 86_400_000
  return { ...one, house: [{ ...one.house![0]!, lang: 'vi', currency: 'VND' }], person: [...one.person!, person('lan', 'member'), person('minh', 'member')], table: [GOODS],
    row: [{ id: 'lamp', table: 'goods', order: 1, by: 'own', at, made: at, lots: { by: 'first', at, on: '2026-12-01' }, values: { name: 'Đèn mẫu', price: 1_000_000 } }] as unknown as Row[],
    batch: [{ id: 'b1', row: 'lamp', code: '', came: '2026-12-01', cents: 600_000, by: 'own', at }], trip: [{ id: 't1', row: 'lamp', batch: 'b1', do: 'in', n: 8, on: '2026-12-01', by: 'own', at }, { id: 't2', row: 'lamp', batch: 'b1', do: 'out', n: 3, order: 'sale', on: '2026-12-02', by: 'lan', at }],
    order: [{ id: 'sale', number: '1041', who: 'Khách mẫu', currency: 'VND', state: 'over', by: 'lan', at, lines: [{ id: 'l1', stock: 'lamp', words: 'Đèn mẫu', count: 3, price: 1_000_000, tax: '0' }], steps: (['confirmed', 'ready', 'over'] as const).map((to) => ({ id: to, to, by: 'lan', at })) } as Order],
    payment: [{ id: 'paid', dir: 'in', way: 'transfer', for: 'part', amount: 3_000_000, currency: 'VND', order: 'sale', by: 'lan', at } as Payment],
  } as unknown as Held
}
type Os = Awaited<ReturnType<typeof open>>
/** What this person's own screen holds, one act in it, and what it wrote sent the way the app sends it. */
async function as<T>(by: Browser, who: string, run: (box: Box) => T): Promise<{ got: T; status: number; why?: string; n: number }> {
  const mine = (await by.say<{ held: Held }>('GET', '/api/all')).held, out: Change[] = []
  const box = new Box({ ...memorySource(), write: async (some: Change[]) => { out.push(...some) } } as never, mine); box.me = who
  const got = run(box); await box.settled(); if (!out.length) return { got, status: 0, n: 0 }
  const sent = await by.put(...out); return { got, status: sent.status, why: sent.why, n: out.length }
}
async function till() {
  const os = await open(undefined, { first: held }), all: Record<string, Browser> = { own: await came(os, 'own'), lan: await came(os, 'lan'), minh: await came(os, 'minh') }
  const drawer = (await as(all.lan!, 'lan', (box) => openDrawer(box, 'Quầy 1', 0))).got as Drawer
  const back = (who: string, count: number, way: 'cash' | 'transfer') => as(all[who]!, who, (box) => exchange(box, drawer, { key: 'k1', order: 'sale', lines: [{ line: 'l1', count }], why: 'Đổi ý', shelf: true, way }))
  const asked = () => os.box.all('deed').find((one) => one.state === 'asks')
  const yes = (who: string) => as(all[who]!, who, (box) => agree(box, box.one('deed', asked()!.id)!))
  const stands = () => ({ back: os.box.one('order', 'sale')!.back?.flatMap((one) => one.lines.map((line) => line.count)) ?? [], money: os.box.all('payment').filter((one) => one.dir === 'back').map((one) => [one.way, one.amount, one.by]), left: lotsOf(os.box, os.box.one('table', 'goods')!, os.box.one('row', 'lamp')!)!.level })
  return { os, all, drawer, back, asked, yes, stands }
}
describe('a return at the till that needs a second person', () => {
  it.each([['a seller asks, the owner says yes', 'lan', 'own'], ['the owner asks, a colleague says yes', 'own', 'minh']])('is done once they say it: %s', async (_, asks, says) => {
    for (const [way, count] of [['transfer', 1], ['cash', 3]] as const) {
      const { os, back, asked, yes, stands } = await till()
      expect((await back(asks, count, way)).status).toBe(202); expect(stands()).toEqual({ back: [], money: [], left: 5 }); expect(deedWaits(os.box, asked()!)).toContain(says)
      expect(await yes(says)).toMatchObject({ got: 'done', status: 200 })
      // The money stays in the name of whoever gave it back, so the count of their drawer does too.
      expect(stands()).toEqual({ back: [count], money: [[way, count * 1_000_000, asks]], left: 5 + count }); expect(asked()).toBeUndefined()
      await shutAll()
    }
  }, 60_000)
  it('is refused when the money is written in somebody else\'s name and nobody asked for it', async () => {
    const { all, drawer, stands } = await till(), mine = (await all.lan!.say<{ held: Held }>('GET', '/api/all')).held, out: Change[] = []
    const box = new Box({ ...memorySource(), write: async (some: Change[]) => { out.push(...some) } } as never, mine); box.me = 'lan'
    exchange(box, drawer, { key: 'k1', order: 'sale', lines: [{ line: 'l1', count: 1 }], why: 'Đổi ý', shelf: true, way: 'cash' }); await box.settled()
    expect((await all.lan!.put(...out.map((one) => (one.of === 'payment' ? { ...one, now: { ...(one.now as Payment), by: 'minh' } } as Change : one)))).status).toBe(403); expect(stands()).toEqual({ back: [], money: [], left: 5 })
  }, 60_000)
})
