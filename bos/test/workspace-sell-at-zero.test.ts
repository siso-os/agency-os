// A shop whose suppliers hold the goods sells what it has none of, at the counter too: an ordinary seller, the shop's real size, made-up data, a real server.
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { newId, type Change, type Drawer, type Held, type Order, type Person, type Role, type Row, type Table } from '../workspace/src/base/model.ts'
import { receive, shortFor, writeBuy } from '../workspace/src/buying/acts.ts'
import { bring, pay } from '../workspace/src/order-rules/acts.ts'
import { lineFor, goodsOf, findCode } from '../workspace/src/till/goods.ts'
import { exchange, openDrawer, sell } from '../workspace/src/till/acts.ts'
import { earnedOf, sumUp } from '../workspace/src/profit/earned.ts'
import { lotsOf } from '../workspace/src/stock/stock.ts'
import { waitsOf } from '../workspace/src/stock/waits.ts'
import { plansOf } from '../workspace/src/stock/plan.ts'
import { pairId } from '../workspace/src/supply/pairs.ts'
import { convert, conversionKey, step } from '../workspace/src/order-rules/quotes.ts'
import { make, move, pack } from '../workspace/src/deliver/acts.ts'
import { doSlip } from '../workspace/src/store/slips.ts'
import { mainOf, storesOf } from '../workspace/src/store/stores.ts'
import { came, open, shutAll, type Browser } from './workspace-ways-kit.ts'

afterEach(() => shutAll())
const COUNT = 2217, IN_STOCK = 33, LINES = 5000, T0 = Date.now() - 86_400_000 * 20, DAY0 = new Date(T0).toISOString().slice(0, 10)
const money = (id: string, name: string) => ({ id, name, type: 'money' as const, currency: 'VND' })
const GOODS: Table = { id: 'goods', name: 'Sản phẩm', one: 'Sản phẩm', icon: 'Box', order: 1, by: 'own', at: 1, views: [], sell: { price: 'price', code: 'code' }, stock: { field: 'left', cost: 'cost', from: 'from', moves: [] },
  fields: [{ id: 'name', name: 'Tên', type: 'text' }, { id: 'code', name: 'Mã', type: 'text' }, money('price', 'Giá bán'), { id: 'left', name: 'Tồn', type: 'number' }, money('cost', 'Giá vốn'), { id: 'from', name: 'Nhà cung cấp', type: 'link', to: 'makers' }] } as Table
const MAKERS: Table = { id: 'makers', name: 'Nhà cung cấp', one: 'Nhà cung cấp', icon: 'Truck', order: 2, by: 'own', at: 1, views: [], fields: [{ id: 'name', name: 'Tên', type: 'text' }] } as Table
const ALL = { sees: 'all' } as const, WORK = { sees: 'all', add: true, change: true } as const
const SELLER: Role = { id: 'r-seller', name: 'Bán lẻ', icon: 'Handshake', order: 1, by: 'own', at: 1, opens: ['orders', 'till', 'customers', 'goods', 'buying', 'debts', 'deliver', 'profit'], parts: { orders: WORK, customers: WORK, owed: WORK, days: WORK }, tables: { goods: { ...WORK, columns: { cost: 'hidden' } }, makers: { sees: 'none' } }, rest: { ...ALL, money: 'hidden' }, cuts: true, hideSuppliers: true } as unknown as Role
const person = (id: string, part: Partial<Person>): Person => ({ id, name: id, role: '', team: '', email: `${id}@shop.test`, access: 'member', ...part }) as Person
const base = { by: 'own', at: T0 }
function held(sellsTheirs: boolean, sellAhead: boolean): Held {
  const one = bare({ name: 'Cửa hàng mẫu', currency: 'VND', lang: 'vi' }, { id: 'own', name: 'Chủ' })
  const row = (n: number): Row => ({ id: `p${n}`, table: 'goods', order: n, ...base, made: T0, lots: { by: 'first', at: T0, on: DAY0 }, values: { name: `Đèn mẫu ${n}`, code: `DM-${String(n).padStart(4, '0')}`, price: 1_000_000, ...(n % 2 ? { cost: 600_000 } : {}), from: n % 2 ? 'sup1' : 'sup2' } }) as unknown as Row
  const inStock = Array.from({ length: IN_STOCK }, (_, n) => `p${n}`)
  const list = (seller: string, from: number) => ({ id: `list-${seller}`, name: seller, seller, way: 'file', currency: 'VND', map: {}, read: Date.now() - 3_600_000, reads: [], changes: [], ...base, lines: Array.from({ length: LINES / 2 }, (_, n) => ({ code: `${seller}-${from + n * 2}`, name: `Dòng ${n}`, left: 9, price: 600_000 })) })
  return { ...one, house: [{ ...one.house![0]!, lang: 'vi', currency: 'VND', ...(sellsTheirs ? { sellsTheirs: true } : {}),
      sellingPolicy: { manualBuying: true, editSoldInvoice: true, allowUnknownCost: true, priceExceptionApproval: true, sellAhead },
      settings: { version: 1, business: { name: 'Cửa hàng mẫu', kind: 'shop', currency: 'VND' }, packs: { vietnam: true, shop: true }, roles: [], tables: [], rules: { buyToSell: ['r-seller'], caps: {}, band: 0, agreedPrices: 'countTowardCap' } },
      till: { names: ['Quầy 1'], agreedPrices: 'countTowardCap', agreedByRole: { 'r-seller': 'countTowardCap' }, selling: { caps: {}, band: 0, sellZero: true } } }],
    person: [...one.person!, person('own2', { access: 'owner' }), person('lan', { roles: ['r-seller'] })], role: [SELLER], table: [GOODS, MAKERS],
    row: [...Array.from({ length: COUNT }, (_, n) => row(n)), { id: 'sup1', table: 'makers', order: 1, ...base, made: T0, values: { name: 'Xưởng 1' } }, { id: 'sup2', table: 'makers', order: 2, ...base, made: T0, values: { name: 'Xưởng 2' } }] as Row[],
    batch: inStock.map((id) => ({ id: `b-${id}`, row: id, code: '', came: DAY0, cents: 600_000, ...base })), trip: inStock.map((id) => ({ id: `t-${id}`, row: id, batch: `b-${id}`, do: 'in', n: 3, on: DAY0, ...base })),
    supply: [list('sup1', 1), list('sup2', 0)], pair: Array.from({ length: COUNT }, (_, n) => { const s = n % 2 ? 'sup1' : 'sup2'; return { id: pairId(s, `${s}-${n}`), seller: s, code: `${s}-${n}`, ...base, steps: [{ id: 's', to: 'held', row: `p${n}`, how: 'hand', by: 'own', at: 1 }] } }),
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
const shelf = (os: Os, id: string) => { const row = os.box.one('row', id)!, one = lotsOf(os.box, os.box.one('table', 'goods')!, row)!; return { level: one.level, short: one.short, value: one.value } }
/** The shop's day: the till is open, and both the seller and the owner are signed in. */
async function day(sellsTheirs: boolean, sellAhead: boolean) {
  const os = await open(undefined, { first: () => held(sellsTheirs, sellAhead) }), lan = await came(os, 'lan'), own = await came(os, 'own')
  const drawer = (await as(lan, 'lan', (box) => openDrawer(box, 'Quầy 1', 0))).got as Drawer
  const seller = <T,>(run: (box: Box) => T) => as(lan, 'lan', run), owner = <T,>(run: (box: Box) => T) => as(own, 'own', run)
  const ring = (id: string, ...codes: string[]) => seller((box) => {
    const goods = goodsOf(box), lines = codes.map((code) => lineFor(findCode(goods, code)!.good)), sum = lines.reduce((n, one) => n + one.price, 0), got = sell(box, { id, lines }, [{ way: 'cash', amount: sum, given: sum }], drawer)
    return typeof got === 'string' ? got : got.state
  })
  const order = async (id: string, row: string, more: Partial<Order> = {}) => seller((box) => { box.put('order', { id, number: `DH-${id}`, who: 'Khách mẫu', currency: 'VND', state: 'draft', steps: [], lines: [{ id: `${id}-1`, stock: row, words: 'Đèn mẫu', count: 1, price: 1_000_000, tax: '0' }], by: 'lan', seller: 'lan', at: Date.now(), ...more } as Order) })
  const go = async (id: string, ...steps: ('confirmed' | 'ready' | 'over' | 'cancelled')[]) => { const said = []; for (const to of steps) { const sent = await seller((box) => bring(box, id, to, to === 'cancelled' ? 'Khách đổi ý' : undefined) ?? 'ok'); said.push(sent.got === 'ok' && sent.status !== 200 ? sent.why : sent.got) } return said }
  const buy = (row: string, count: number, price: number) => owner((box) => receive(box, writeBuy(box, { from: 'sup1', who: 'Xưởng 1', day: new Date().toISOString().slice(0, 10), lines: [{ id: newId(), stock: row, words: 'Đèn mẫu', count, price }] }).id) ?? 'ok')
  const back = (key: string, id: string) => seller((box) => exchange(box, drawer, { key, order: id, lines: [{ line: box.one('order', id)!.lines[0]!.id, count: 1 }], why: 'Đổi ý', shelf: true, way: 'cash' }))
  const slip = (row: string, n: number, more: object) => owner((box) => { const got = doSlip(box, { store: mainOf(storesOf(box)).id, lines: [{ row, words: 'Đèn mẫu', n }], ...more } as never); return 'why' in got ? got.why : got.slip.state })
  const toBuy = () => plansOf(os.box).filter((one) => one.stage === 'order').map((one) => [one.row.id, one.n]).sort()
  return { os, lan, ring, order, go, buy, back, slip, toBuy, seller }
}
const SETTINGS = [[false, false], [false, true], [true, true]] as const
describe('a seller sells what the shop has none of', () => {
  it.each(SETTINGS)('at the counter, alone and beside one that is here, paid (suppliers\' goods %s, ahead %s), and it stands on the list to buy', async (theirs, ahead) => {
    const { os, ring, toBuy } = await day(theirs, ahead)
    expect(toBuy()).toEqual([])
    expect(await ring('s1', 'DM-0101')).toMatchObject({ got: 'over', status: 200 }); expect(shelf(os, 'p101')).toMatchObject({ level: -1, short: 1 })
    expect(await ring('s2', 'DM-0002', 'DM-0103')).toMatchObject({ got: 'over', status: 200 }); expect([shelf(os, 'p2').level, shelf(os, 'p103').level]).toEqual([2, -1])
    expect(os.box.all('payment').reduce((n, one) => n + one.amount, 0)).toBe(3_000_000)
    expect(waitsOf(os.box).map((one) => [one.row, one.n, one.is])).toEqual(expect.arrayContaining([['p101', 1, 'goods'], ['p103', 1, 'goods']]))
    expect(toBuy()).toEqual([['p101', 1], ['p103', 1]])
  }, 60_000)
  it('by an order, a quote and cash on delivery: handed over only where the shop sells ahead', async () => {
    for (const ahead of [false, true]) {
      const { os, order, go, seller, toBuy } = await day(true, ahead), last = ahead ? 'ok' : 'shelf', level = ahead ? -1 : 0
      await order('o1', 'p107'); expect(await go('o1', 'confirmed', 'ready', 'over')).toEqual(['ok', 'ok', last])
      await order('q1', 'p113', { quote: { step: 'new' } } as never)
      await seller((box) => step(box, 'q1', 'sent')); expect((await seller((box) => { const got = convert(box, 'q1', conversionKey(box.one('order', 'q1')!)); return typeof got === 'string' ? got : got.order.state })).got).toBe('confirmed')
      expect(await go('q1', 'ready', 'over')).toEqual(['ok', last])
      await order('c1', 'p111', { place: 'Nhà khách' }); await go('c1', 'confirmed')
      const parcel = (await seller((box) => { const got = make(box, 'c1', { carrier: 'own', cod: 1_000_000 }); return typeof got === 'string' ? got : got.id })).got
      expect((await seller((box) => pack(box, parcel) ?? 'ok'))).toMatchObject({ got: 'ok', status: 200 })
      expect((await seller((box) => move(box, parcel, 'taken') ?? 'ok')).got).toBe(last)
      expect(['p107', 'p113', 'p111'].map((id) => shelf(os, id).level)).toEqual([level, level, level])
      expect(os.box.all('transit').map((one) => one.cents)).toEqual(ahead ? [1_000_000] : [])
      expect(toBuy()).toEqual(ahead ? [['p107', 1], ['p111', 1], ['p113', 1]] : [])
      if (ahead) { expect((await seller((box) => { const got = pay(box, { order: 'o1', way: 'cash', amount: 1_000_000 }); return typeof got === 'string' ? got : 'paid' }))).toMatchObject({ got: 'paid', status: 200 }) }
    }
  }, 60_000)
  it('by buying for the sale: the purchase is written with it, so it is not ordered twice', async () => {
    const { os, lan, go, toBuy } = await day(true, true)
    const url = '/api/modules/orders/buy-for-sale', { offers } = await lan.say<{ offers: { id: string }[] }>('POST', url, { action: 'options', rows: ['p127'] })
    expect((await lan.say('POST', url, { action: 'place', who: 'Khách mẫu', lines: [{ choice: offers[0]!.id, name: 'Đèn mẫu 127', count: 1, sellPrice: 1_000_000 }] }))).toMatchObject({ status: 200 })
    const sale = os.box.all('order').find((one) => one.lines.some((line) => line.stock === 'p127'))!
    expect(os.box.all('buy').filter((one) => one.order === sale.id).map((one) => one.state)).toEqual(['draft'])
    const left = (['confirmed', 'ready', 'over'] as const).slice(['draft', 'confirmed', 'ready'].indexOf(sale.state))
    expect(await go(sale.id, ...left)).toEqual(left.map(() => 'ok')); expect(shelf(os, 'p127').level).toBe(-1); expect(toBuy()).toEqual([])
  }, 60_000)
})
describe('what was sold from none', () => {
  it('comes right when the goods come: none left, their cost on the sale, and off the list', async () => {
    const { os, ring, buy, toBuy } = await day(true, true), facts = () => sumUp(earnedOf(os.box).facts)
    await ring('s1', 'DM-0101'); await ring('s2', 'DM-0123'); const before = facts()
    expect((await buy('p101', 1, 650_000)).got).toBe('ok'); expect(shelf(os, 'p101')).toEqual({ level: 0, short: 0, value: 0 })
    const after = facts(); expect([after.cost! - before.cost!, before.blind - after.blind, after.earned! - before.earned!]).toEqual([650_000, 1_000_000, 350_000])
    expect((await buy('p123', 2, 610_000)).got).toBe('ok'); expect(shelf(os, 'p123')).toEqual({ level: 1, short: 0, value: 610_000 }); expect(toBuy()).toEqual([])
  }, 60_000)
  it('is taken back before the goods came and after, and a confirmed order is cancelled', async () => {
    const { os, ring, buy, back, order, go, toBuy } = await day(true, true)
    await ring('s1', 'DM-0101'); await ring('s2', 'DM-0103'); await buy('p101', 1, 650_000)
    expect((await back('r1', 's2')).status).toBe(200); expect(shelf(os, 'p103').level).toBe(0)
    expect((await back('r2', 's1')).status).toBe(200); expect(shelf(os, 'p101')).toEqual({ level: 1, short: 0, value: 650_000 })
    await order('x1', 'p115'); expect(await go('x1', 'confirmed', 'cancelled')).toEqual(['ok', 'ok']); expect(shelf(os, 'p115').level).toBe(0); expect(toBuy()).toEqual([])
  }, 60_000)
  it('cannot be written off, sent back, carried or counted until the goods are in', async () => {
    const { os, ring, buy, slip } = await day(true, true); await ring('s1', 'DM-0121')
    expect((await slip('p121', 1, { do: 'out', why: 'broken' })).got).toBe('few'); expect((await slip('p121', 1, { do: 'out', why: 'back', who: 'Xưởng 1' })).got).toBe('few'); expect((await slip('p133', 1, { do: 'carry', to: 'other' })).got).toBe('few')
    expect((await slip('p121', 0, { do: 'count' })).got).toBe('owed'); await buy('p121', 1, 600_000); expect((await slip('p121', 0, { do: 'count' })).got).toBe('done'); expect(shelf(os, 'p121').level).toBe(0)
  }, 60_000)
  it('is on the waiting list of its order while it is only confirmed, and on the list to buy once it left', async () => {
    const { os, order, go, toBuy } = await day(true, true); await order('w1', 'p125'); await go('w1', 'confirmed')
    expect(shortFor(os.box, os.box.one('order', 'w1')!).flatMap((one) => one.lines.map((line) => [line.stock, line.count]))).toEqual([['p125', 1]]); expect(toBuy()).toEqual([])
    await go('w1', 'ready', 'over'); expect(shortFor(os.box, os.box.one('order', 'w1')!)).toEqual([]); expect(toBuy()).toEqual([['p125', 1]])
  }, 60_000)
})
