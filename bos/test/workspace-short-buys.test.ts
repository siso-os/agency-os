// What a shop sells beyond its stock is bought by itself as far as a draft goes: the supplier, how many and the cost stand there, and a person says yes.
// The shop's real size, made-up data, a real server, and every act sent from the person's own screen.
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { newId, type Buy, type Change, type Drawer, type Held, type Order, type Person, type Role, type Row, type Table } from '../workspace/src/base/model.ts'
import { cancel, place, receive, writeBuy } from '../workspace/src/buying/acts.ts'
import { noNight, nightsFor, yesNight } from '../workspace/src/buying/night.ts'
import { bring } from '../workspace/src/order-rules/acts.ts'
import { lineFor, goodsOf, findCode } from '../workspace/src/till/goods.ts'
import { exchange, openDrawer, sell } from '../workspace/src/till/acts.ts'
import { lotsOf } from '../workspace/src/stock/stock.ts'
import { plansOf } from '../workspace/src/stock/plan.ts'
import { buyTheirs } from '../workspace/src/supply/sells.ts'
import { pairId } from '../workspace/src/supply/pairs.ts'
import { whyNoDraft } from '../workspace/src/supply/theirs.ts'
import { came, open, shutAll, type Browser } from './workspace-ways-kit.ts'

afterEach(() => shutAll())
const COUNT = 2217, IN_STOCK = 33, LINES = 5000, T0 = Date.now() - 86_400_000 * 20, DAY0 = new Date(T0).toISOString().slice(0, 10), DAY = new Date().toISOString().slice(0, 10), COST = 612_345
const money = (id: string, name: string) => ({ id, name, type: 'money' as const, currency: 'VND' })
const GOODS: Table = { id: 'goods', name: 'Sản phẩm', one: 'Sản phẩm', icon: 'Box', order: 1, by: 'own', at: 1, views: [], sell: { price: 'price', code: 'code' }, stock: { field: 'left', cost: 'cost', from: 'from', moves: [] },
  fields: [{ id: 'name', name: 'Tên', type: 'text' }, { id: 'code', name: 'Mã', type: 'text' }, money('price', 'Giá bán'), { id: 'left', name: 'Tồn', type: 'number' }, money('cost', 'Giá vốn'), { id: 'from', name: 'Nhà cung cấp', type: 'link', to: 'makers' }] } as Table
const MAKERS: Table = { id: 'makers', name: 'Nhà cung cấp', one: 'Nhà cung cấp', icon: 'Truck', order: 2, by: 'own', at: 1, views: [], fields: [{ id: 'name', name: 'Tên', type: 'text' }] } as Table
const ALL = { sees: 'all' } as const, WORK = { sees: 'all', add: true, change: true } as const
const SELLER: Role = { id: 'r-seller', noSaleBuys: true, name: 'Bán lẻ', icon: 'Handshake', order: 1, by: 'own', at: 1, opens: ['orders', 'till', 'customers', 'goods', 'buying', 'debts', 'deliver', 'profit'], parts: { orders: WORK, customers: WORK, owed: WORK, days: WORK }, tables: { goods: { ...WORK, columns: { cost: 'hidden', from: 'hidden' } }, makers: { sees: 'none' } }, rest: { ...ALL, money: 'hidden' }, cuts: true, hideSuppliers: true } as unknown as Role
const person = (id: string, part: Partial<Person>): Person => ({ id, name: id, role: '', team: '', email: `${id}@shop.test`, access: 'member', ...part }) as Person
const base = { by: 'own', at: T0 }
/** Odd products are on the list of the one supplier, even ones on that of the other. The last ones are on nobody's. */
const NOBODYS = COUNT - 1
function held(buyShort: number | undefined, more: Partial<Held> = {}): Held {
  const one = bare({ name: 'Cửa hàng mẫu', currency: 'VND', lang: 'vi' }, { id: 'own', name: 'Chủ' })
  const row = (n: number): Row => ({ id: `p${n}`, table: 'goods', order: n, ...base, made: T0, lots: { by: 'first', at: T0, on: DAY0 }, values: { name: `Đèn mẫu ${n}`, code: `DM-${String(n).padStart(4, '0')}`, price: 1_000_000, ...(n % 2 ? { cost: 600_000 } : {}), from: n % 2 ? 'sup1' : 'sup2' } }) as unknown as Row
  const inStock = Array.from({ length: IN_STOCK }, (_, n) => `p${n}`)
  const list = (seller: string, from: number) => ({ id: `list-${seller}`, name: seller, seller, way: 'file', currency: 'VND', map: {}, read: Date.now() - 3_600_000, reads: [], changes: [], ...base, lines: Array.from({ length: LINES / 2 }, (_, n) => ({ code: `${seller}-${from + n * 2}`, name: `Dòng ${n}`, left: 9, price: COST })) })
  return { ...one, house: [{ ...one.house![0]!, lang: 'vi', currency: 'VND', sellsTheirs: true,
      sellingPolicy: { manualBuying: true, editSoldInvoice: true, allowUnknownCost: true, priceExceptionApproval: true, sellAhead: true, ...(buyShort === undefined ? {} : { buyShort }) },
      settings: { version: 1, business: { name: 'Cửa hàng mẫu', kind: 'shop', currency: 'VND' }, packs: { vietnam: true, shop: true }, roles: [], tables: [], rules: { buyToSell: ['r-seller'], caps: {}, band: 0, agreedPrices: 'countTowardCap' } },
      till: { names: ['Quầy 1'], agreedPrices: 'countTowardCap', agreedByRole: { 'r-seller': 'countTowardCap' }, selling: { caps: {}, band: 0, sellZero: true } } }],
    person: [...one.person!, person('own2', { access: 'owner' }), person('lan', { roles: ['r-seller'] })], role: [SELLER], table: [GOODS, MAKERS],
    row: [...Array.from({ length: COUNT }, (_, n) => row(n)), { id: 'sup1', table: 'makers', order: 1, ...base, made: T0, values: { name: 'Xưởng Một' } }, { id: 'sup2', table: 'makers', order: 2, ...base, made: T0, values: { name: 'Xưởng Hai' } }] as Row[],
    batch: inStock.map((id) => ({ id: `b-${id}`, row: id, code: '', came: DAY0, cents: 600_000, ...base })), trip: inStock.map((id) => ({ id: `t-${id}`, row: id, batch: `b-${id}`, do: 'in', n: 3, on: DAY0, ...base })),
    supply: [list('sup1', 1), list('sup2', 0)], pair: Array.from({ length: NOBODYS }, (_, n) => { const s = n % 2 ? 'sup1' : 'sup2'; return { id: pairId(s, `${s}-${n}`), seller: s, code: `${s}-${n}`, ...base, steps: [{ id: 's', to: 'held', row: `p${n}`, how: 'hand', by: 'own', at: 1 }] } }),
    ...more,
  } as unknown as Held
}
/** What this person's own screen holds, one act in it, and what it wrote sent the way the app sends it. */
async function as<T>(by: Browser, who: string, run: (box: Box) => T): Promise<T | string | undefined> {
  const mine = (await by.say<{ held: Held }>('GET', '/api/all')).held, out: Change[] = []
  const box = new Box({ ...memorySource(), write: async (some: Change[]) => { out.push(...some) } } as never, mine); box.me = who
  const got = run(box); await box.settled(); if (!out.length) return got
  const sent = await by.put(...out); return sent.status === 200 ? got : `${sent.status} ${sent.why}`
}
const code = (n: number) => `DM-${String(n).padStart(4, '0')}`
async function day(buyShort: number | undefined, more?: Partial<Held>) {
  const os = await open(undefined, { first: () => held(buyShort, more) }), lan = await came(os, 'lan'), own = await came(os, 'own')
  const drawer = (await as(lan, 'lan', (box) => openDrawer(box, 'Quầy 1', 0))) as Drawer
  const seller = <T,>(run: (box: Box) => T) => as(lan, 'lan', run), owner = <T,>(run: (box: Box) => T) => as(own, 'own', run)
  const ring = (id: string, ...codes: string[]) => seller((box) => {
    const goods = goodsOf(box), lines = codes.map((one) => lineFor(findCode(goods, one)!.good)), sum = lines.reduce((n, one) => n + one.price, 0), got = sell(box, { id, lines }, [{ way: 'cash', amount: sum, given: sum }], drawer)
    return typeof got === 'string' ? got : got.state
  })
  const order = (id: string, n: number, count: number) => seller((box) => { box.put('order', { id, number: `DH-${id}`, who: 'Khách mẫu', currency: 'VND', state: 'draft', steps: [], lines: [{ id: `${id}-1`, stock: `p${n}`, words: 'Đèn mẫu', count, price: 1_000_000, tax: '0' }], by: 'lan', seller: 'lan', at: Date.now() } as Order); return 'ok' })
  const go = (id: string, to: 'confirmed' | 'ready' | 'over' | 'cancelled') => seller((box) => bring(box, id, to, to === 'cancelled' ? 'Khách đổi ý' : undefined) ?? 'ok')
  const back = (id: string, count = 1) => seller((box) => { const got = exchange(box, drawer, { key: newId(), order: id, lines: [{ line: box.one('order', id)!.lines[0]!.id, count }], why: 'Đổi ý', shelf: true, way: 'cash' }); return typeof got === 'string' ? got : 'ok' })
  /** A receipt somebody types, of whatever came. */
  const typed = (n: number, count: number) => owner((box) => receive(box, writeBuy(box, { from: 'sup1', who: 'Xưởng Một', day: DAY, lines: [{ id: newId(), stock: `p${n}`, words: 'Đèn mẫu', count, price: 600_000 }] }).id) ?? 'ok')
  const shelf = (n: number) => { const one = lotsOf(os.box, os.box.one('table', 'goods')!, os.box.one('row', `p${n}`)!)!; return { level: one.level, short: one.short } }
  const drafts = (order?: string) => os.box.all('buy').filter((one) => one.sells && one.state === 'draft' && (!order || one.order === order))
  const lineOf = (buy: Buy) => buy.lines.map((one) => [one.stock, one.count, one.price])
  /** The server writes a moment after the sale. Nothing here presses it on. */
  const soon = async (is: () => boolean) => { const until = Date.now() + 8_000; while (!is() && Date.now() < until) await new Promise((done) => setTimeout(done, 25)); return is() }
  /** Long enough for it to have been written, where nothing should be. */
  const rest = async () => { const tick = os.box.all('buy').length; await new Promise((done) => setTimeout(done, 900)); return os.box.all('buy').length - tick }
  /** What the seller's own screen was sent, kind by kind, where a supplier or a cost stands in it. */
  const seen = async () => { const { held: mine } = await lan.say<{ held: Held }>('GET', '/api/all'); return { order: mine.order!.find((one) => one.id === 's1')!.supplied, knows: Object.entries(mine).flatMap(([of, all]) => (all as object[]).flatMap((one) => (/Xưởng|sup1|612345/.test(JSON.stringify(one)) ? [`${of} ${JSON.stringify(one).slice(0, 300)}`] : []))) } }
  const sale = (id: string) => os.box.one('order', id)!
  const lanSay = (path: string, body: object) => lan.say('POST', path, body)
  return { os, lanSay, seller, owner, ring, order, go, back, typed, shelf, drafts, lineOf, soon, rest, seen, sale }
}
const ON = () => Date.now() - 60_000

describe('a sale beyond the stock writes its own purchase, for a person to confirm', () => {
  it('at the counter: the sale is saved, then one draft for each supplier stands there with the cost, and nothing is bought', async () => {
    const at = await day(ON())
    expect(await at.ring('s1', code(101), code(103), code(102), code(1))).toBe('over')
    expect(await at.soon(() => at.drafts('s1').length === 2)).toBe(true)
    const both = at.drafts('s1').sort((a, z) => a.from!.localeCompare(z.from!))
    expect(both.map((one) => [one.from, one.who, one.placed, at.lineOf(one)])).toEqual([['sup1', 'Xưởng Một', undefined, [['p101', 1, COST], ['p103', 1, COST]]], ['sup2', 'Xưởng Hai', undefined, [['p102', 1, COST]]]])
    expect([at.shelf(101), at.shelf(1)]).toEqual([{ level: -1, short: 1 }, { level: 2, short: 0 }])
    // The sale is over and not on the buyer's device: the draft itself says which one it is for.
    expect(both.map((one) => one.sells!.sale)).toEqual([at.sale('s1').number, at.sale('s1').number])
    expect(at.sale('s1').supplied).toBe(undefined)
    // It is off the list of what is still to be ordered, or somebody would order it once more.
    expect(plansOf(at.os.box, DAY).find((one) => one.row.id === 'p101')!.n).toBe(0)
  })
  it('a person confirms, the goods come in and cover what was short; the seller is told, without supplier or cost', async () => {
    const at = await day(ON()); await at.ring('s1', code(101)); await at.soon(() => at.drafts('s1').length === 1)
    const id = at.drafts('s1')[0]!.id
    expect(await at.owner((box) => [nightsFor(box).map((one) => one.id), yesNight(box, id)])).toEqual([[id], undefined])
    expect(await at.soon(() => at.sale('s1').supplied === 'ordered')).toBe(true)
    expect(at.shelf(101).short).toBe(1)
    expect(await at.owner((box) => receive(box, id) ?? 'ok')).toBe('ok')
    expect(await at.soon(() => at.sale('s1').supplied === 'here')).toBe(true)
    expect([at.shelf(101), at.os.box.one('buy', id)!.state, at.drafts().length]).toEqual([{ level: 0, short: 0 }, 'in', 0])
    const told = at.os.box.all('notice').filter((one) => one.to === 'lan').map((one) => one.words)
    expect(told).toEqual([expect.stringMatching(/^Đã đặt nhà cung cấp cho đơn · .* · 1 × Đèn mẫu 101$/), expect.stringMatching(/^Đã nhận hàng cho đơn · .* · 1 × Đèn mẫu 101$/)])
    expect(await at.seen()).toEqual({ order: 'here', knows: [] })
  })
  it('the draft itself is not shown to a seller who may not know suppliers', async () => {
    const at = await day(ON()); await at.ring('s1', code(101)); await at.soon(() => at.drafts('s1').length === 1)
    expect(await at.seen()).toEqual({ order: undefined, knows: [] })
  })
  it('received in one press, without ordering first, comes in once', async () => {
    const at = await day(ON()); await at.ring('s1', code(101)); await at.soon(() => at.drafts('s1').length === 1)
    expect(await at.owner((box) => receive(box, at.drafts('s1')[0]!.id) ?? 'ok')).toBe('ok')
    await at.soon(() => at.sale('s1').supplied === 'here'); await at.rest()
    expect([at.shelf(101), at.drafts().length]).toEqual([{ level: 0, short: 0 }, 0])
  })
  it('a return makes it smaller, and the last one drops it', async () => {
    const at = await day(ON()); await at.order('o1', 101, 3); for (const to of ['confirmed', 'ready', 'over'] as const) expect(await at.go('o1', to)).toBe('ok')
    expect(await at.soon(() => at.drafts('o1')[0]?.lines[0]?.count === 3)).toBe(true); const { id } = at.drafts('o1')[0]!
    expect(await at.back('o1', 1)).toBe('ok'); expect(await at.soon(() => at.drafts('o1')[0]?.lines[0]?.count === 2)).toBe(true)
    expect(at.drafts('o1')[0]!.id).toBe(id)
    expect(await at.back('o1', 2)).toBe('ok'); expect(await at.soon(() => at.os.box.one('buy', id)!.state === 'off')).toBe(true); await at.rest()
    expect([at.sale('o1').supplied, at.drafts().length, at.shelf(101)]).toEqual([undefined, 0, { level: 0, short: 0 }])
  })
  it('an order has its draft from the yes on, keeps the one draft when it is handed over, and a cancelled one drops it', async () => {
    const at = await day(ON()); for (const [id, n] of [['o1', 101], ['o2', 103]] as const) { await at.order(id, n, 2); expect(await at.go(id, 'confirmed')).toBe('ok') }
    expect(await at.soon(() => at.drafts().length === 2)).toBe(true); const first = at.drafts('o1')[0]!.id, second = at.drafts('o2')[0]!.id
    await at.go('o1', 'ready'); await at.go('o1', 'over'); expect(await at.go('o2', 'cancelled')).toBe('ok')
    expect(await at.soon(() => at.os.box.one('buy', second)!.state === 'off')).toBe(true); await at.rest()
    expect(at.drafts().map((one) => [one.id, at.lineOf(one)])).toEqual([[first, [['p101', 2, COST]]]])
  })
  it('a receipt typed by hand settles it: all of it, or the part that came, so nothing comes in twice', async () => {
    const at = await day(ON()); await at.ring('s1', code(101)); await at.order('o1', 103, 3); await at.go('o1', 'confirmed'); await at.soon(() => at.drafts().length === 2)
    const { id } = at.drafts('s1')[0]!
    expect(await at.typed(101, 1)).toBe('ok'); expect(await at.soon(() => at.os.box.one('buy', id)!.state === 'off')).toBe(true)
    expect(await at.soon(() => at.sale('s1').supplied === 'here')).toBe(true)
    // Whoever still has the draft open gets a no, not a second delivery.
    expect(await at.owner((box) => receive(box, id) ?? 'ok')).toEqual({ why: 'state' })
    expect(at.shelf(101)).toEqual({ level: 0, short: 0 })
    expect(await at.typed(103, 2)).toBe('ok'); expect(await at.soon(() => at.drafts('o1')[0]?.lines[0]?.count === 1)).toBe(true)
  })
  it('goods somebody ordered by hand already are not asked for again, and a receipt taken back is', async () => {
    const at = await day(ON())
    await at.owner((box) => place(box, writeBuy(box, { from: 'sup1', who: 'Xưởng Một', day: DAY, lines: [{ id: newId(), stock: 'p101', words: 'Đèn mẫu', count: 1, price: 600_000 }] }).id))
    await at.ring('s1', code(101)); await at.rest(); expect(at.drafts()).toEqual([])
    await at.ring('s2', code(101)); expect(await at.soon(() => at.drafts('s2').length === 1)).toBe(true)
    const hand = at.os.box.all('buy').find((one) => !one.sells)!.id
    await at.owner((box) => cancel(box, hand)); expect(await at.soon(() => at.drafts('s1').length === 1)).toBe(true)
  })
  it('what the old app sold before it came is left alone, and a draft that came along with it is not written twice', async () => {
    const since = Date.now() - 60_000, line = (id: string, row: string) => ({ id, stock: row, words: 'Đèn mẫu', count: 1, price: 600_000 })
    const was = (id: string, row: string) => ({ id, number: `C-${id}`, who: 'Khách mẫu', currency: 'VND', state: 'over', steps: [{ id: 'a', to: 'over', by: 'lan', at: since - 5_000 }], lines: [{ id: 'a', stock: row, words: 'Đèn mẫu', count: 1, price: 1_000_000, tax: '0' }], by: 'lan', at: since - 5_000 })
    const ahead = (id: string, row: string, order: string) => ({ id: `old-ahead-${id}`, row, batch: '', do: 'out', n: 1, on: DAY, at: since - 1_000, by: 'own', order })
    const at = await day(since, { order: [was('old1', 'p101'), was('old2', 'p103')] as never, trip: [ahead('1', 'p101', 'old1'), ahead('2', 'p103', 'old2')] as never, batch: [],
      buy: [{ id: 'old-draft-1', number: 'PN-1', from: 'sup1', who: 'Xưởng Một', state: 'draft', day: DAY, currency: 'VND', lines: [line('a', 'p101'), line('b', 'p105')], steps: [{ to: 'draft', by: 'own', at: since }], by: 'own', at: since }] as never })
    // One more of each is sold here. The draft from there has the one of p101 that was sold there, and the one of p105 that is sold now.
    await at.ring('s1', code(101), code(103), code(105)); expect(await at.soon(() => at.drafts().length > 0)).toBe(true); await at.rest()
    expect(at.drafts().map((one) => [one.order, at.lineOf(one)])).toEqual([['s1', [['p101', 1, COST], ['p103', 1, COST]]]])
  })
  it('a sale whose seller bought for it ("Mua để bán") gets no second purchase, and theirs is never changed', async () => {
    const at = await day(ON()), url = '/api/modules/orders/buy-for-sale'
    const bought = async (id: string, row: string) => {
      const { offers } = (await at.lanSay(url, { action: 'options', rows: [row] })) as unknown as { offers: { id: string }[] }
      return (await at.lanSay(url, { action: 'place', orderId: id, lines: [{ choice: offers[0]!.id, line: `${id}-1`, count: 1, sellPrice: 1_000_000 }] })).status
    }
    // Nobody has p101 here and p1 lies here: both bought for their sale, because the seller said so. Of the third sale only the first thing was.
    await at.order('m1', 101, 1); await at.order('m2', 1, 1); await at.order('m3', 103, 1)
    await at.seller((box) => { const one = box.one('order', 'm3')!; box.patch('order', 'm3', { lines: [...one.lines, { ...one.lines[0]!, id: 'm3-2', stock: 'p105' }] }) })
    expect([await bought('m1', 'p101'), await bought('m2', 'p1'), await bought('m3', 'p103')]).toEqual([200, 200, 200])
    // The older way of the same thing leaves a draft that waits for a yes, as an automatic one does. It is the seller's all the same.
    await at.order('m4', 107, 1); await at.go('m4', 'confirmed')
    at.os.box.put('buy', { id: 'b4', number: 'P-4', from: 'sup1', who: 'Xưởng Một', state: 'draft', day: DAY, currency: 'VND', lines: [{ id: 'a', stock: 'p107', words: 'Đèn mẫu', count: 5 }], order: 'm4', sells: { by: 'list', of: 1 }, steps: [{ to: 'draft', by: 'lan', at: Date.now() }], by: 'lan', at: Date.now() } as Buy)
    at.os.box.all('buy').filter((one) => one.order === 'm4' && one.sells?.itself).forEach((one) => cancel(at.os.box, one.id))
    const sales = ['m1', 'm2', 'm3', 'm4'], theirs = () => at.os.box.all('buy').filter((one) => sales.includes(one.order!) && !one.sells?.itself).map((one) => JSON.stringify(one)).sort(), own = theirs(); expect(own.length).toBe(4)
    for (const id of ['m1', 'm3']) { if (at.sale(id).state === 'draft') await at.go(id, 'confirmed'); for (const to of ['ready', 'over'] as const) expect(await at.go(id, to)).toBe('ok') }
    expect([at.shelf(101).short, at.shelf(105).short]).toEqual([1, 1])
    // Another sale of the same thing at the counter is its own.
    await at.ring('s1', code(101)); expect(await at.soon(() => at.drafts('s1').length === 1)).toBe(true); await at.rest()
    expect(at.drafts().filter((one) => one.sells!.itself).map((one) => [one.order, at.lineOf(one)])).toEqual([['s1', [['p101', 1, COST]]]])
    expect(theirs()).toEqual(own)
  })
  it('picks as a buyer would: has it, has enough, the cheapest, and who brought it last', async () => {
    const at = await day(ON()), read = Date.now() - 3_600_000, line = (code: string, left: number, price?: number) => ({ code, name: 'Dòng', left, ...(price === undefined ? {} : { price }) })
    const list = (seller: string, lines: object[]) => at.os.box.put('supply', { id: `list-${seller}`, name: seller, seller, way: 'link', url: 'https://sheet.test', currency: 'VND', map: {}, read, reads: [], changes: [], ...base, lines } as never)
    const pair = (seller: string, code: string, row: string) => at.os.box.put('pair', { id: pairId(seller, code), seller, code, ...base, steps: [{ id: 's', to: 'held', row, how: 'hand', by: 'own', at: 1 }] } as never)
    const rows = { empty: 'p201', enough: 'p203', cheap: 'p205', priced: 'p207', last: 'p209' }
    list('sup1', [line('empty', 0, 1), line('enough', 1, 1), line('cheap', 5, 500_000), line('priced', 5), line('last', 5, 500_000)])
    list('sup2', [line('empty', 5, 900_000), line('enough', 5, 900_000), line('cheap', 5, 400_000), line('priced', 5, 900_000), line('last', 5, 500_000)])
    for (const [code, row] of Object.entries(rows)) for (const seller of ['sup1', 'sup2']) pair(seller, code, row)
    at.os.box.put('buy', { id: 'had', number: 'P-0', from: 'sup2', who: 'Xưởng Hai', state: 'in', day: DAY0, currency: 'VND', lines: [{ id: 'a', stock: rows.last, words: 'Đèn mẫu', count: 1, price: 1 }], steps: [{ to: 'in', by: 'own', at: T0 }], by: 'own', at: T0 } as Buy)
    for (const [id, row] of Object.entries(rows)) { await at.order(id, Number(row.slice(1)), 2); await at.go(id, 'confirmed') }
    expect(await at.soon(() => at.drafts().length === 5)).toBe(true)
    expect(Object.fromEntries(at.drafts().map((one) => [one.order, one.from]))).toEqual({ empty: 'sup2', enough: 'sup2', cheap: 'sup2', priced: 'sup2', last: 'sup2' })
  })
  it('a sheet nobody read today writes no draft and the list says so; a list somebody brought as a file still counts', async () => {
    const old = (way: 'file' | 'link') => ({ id: `list-${way}`, name: way, seller: way === 'file' ? 'sup1' : 'sup2', way, ...(way === 'link' ? { url: 'https://sheet.test' } : {}), currency: 'VND', map: {}, read: Date.now() - 3 * 86_400_000, reads: [], changes: [], ...base, lines: [{ code: way === 'file' ? 'sup1-101' : 'sup2-102', name: 'Dòng', left: 9, price: COST }] })
    const at = await day(ON(), { supply: [old('file'), old('link')] as never }); await at.ring('s1', code(101), code(102), code(104))
    expect(await at.soon(() => at.drafts('s1').length === 1)).toBe(true); await at.rest()
    expect(at.drafts().map((one) => [one.from, at.lineOf(one)])).toEqual([['sup1', [['p101', 1, COST]]]])
    const why = whyNoDraft(at.os.box, Date.now())!; expect([why('p102'), why('p104')]).toEqual(['unread', 'nobody'])
    expect(plansOf(at.os.box, DAY).filter((one) => one.level + one.coming < 0).map((one) => one.row.id).sort()).toEqual(['p102', 'p104'])
  })
  it('a no stays a no', async () => {
    const at = await day(ON()); await at.ring('s1', code(101)); await at.soon(() => at.drafts('s1').length === 1)
    await at.owner((box) => noNight(box, at.drafts('s1')[0]!.id)); await at.ring('s2', code(103)); await at.soon(() => at.drafts('s2').length === 1)
    expect(at.drafts('s1')).toEqual([])
    // Nothing was ordered, so the seller hears nothing of it.
    expect(at.os.box.all('notice').filter((one) => one.to === 'lan')).toEqual([])
  })
  it('what no supplier has stays on the list of what is to be ordered', async () => {
    const at = await day(ON()); expect(await at.ring('s1', code(NOBODYS), code(101))).toBe('over'); await at.soon(() => at.drafts('s1').length === 1)
    expect(at.drafts('s1').map(at.lineOf)).toEqual([[['p101', 1, COST]]])
    expect(plansOf(at.os.box, DAY).find((one) => one.row.id === `p${NOBODYS}`)!.n).toBeGreaterThanOrEqual(1)
  })
  it('a seller cannot write the mark, or tell a customer that goods came which did not', async () => {
    const at = await day(ON()); await at.ring('s1', code(101))
    expect(await at.seller((box) => box.patch('order', 's1', { supplied: 'here' }))).toMatch(/^40/)
  })
})

describe('a shop that did not ask for it', () => {
  it('gets no draft, whether nobody set it or an owner turned it off', async () => {
    for (const set of [undefined, 0]) { const at = await day(set); expect(await at.ring('s1', code(101))).toBe('over'); expect([await at.rest(), at.drafts().length, buyTheirs(at.os.box)]).toEqual([0, 0, 0]); await shutAll() }
  })
  it('has what it sold before it was turned on left alone', async () => {
    const at = await day(Date.now() + 3_600_000); await at.ring('s1', code(101)); await at.order('o1', 103, 1); await at.go('o1', 'confirmed')
    expect([await at.rest(), at.drafts().length]).toEqual([0, 0])
  })
})

describe('it cannot hold up a sale', () => {
  it('a purchase that cannot be written leaves the sale whole, and is written once it can', async () => {
    const at = await day(ON()), put = at.os.box.put.bind(at.os.box); let broke = 0
    at.os.box.put = ((of: 'buy', one: Buy) => { if (of === 'buy') { broke += 1; throw new Error('no') } return put(of, one as never) }) as never
    expect(await at.ring('s1', code(101))).toBe('over'); expect(await at.soon(() => broke > 0)).toBe(true)
    expect([at.sale('s1').state, at.shelf(101).short, at.drafts().length]).toEqual(['over', 1, 0])
    at.os.box.put = put as never; expect(await at.ring('s2', code(103))).toBe('over')
    expect(await at.soon(() => at.drafts().length === 2)).toBe(true)
  })
  it('with a year of sales behind it one look takes a moment', async () => {
    const sold = 6_000, since = T0, trips = Array.from({ length: sold }, (_, n) => ({ id: `w${n}`, row: `p${40 + (n % 2000)}`, batch: '', do: 'out', n: 1, on: DAY0, at: T0 + n, by: 'lan', order: `old${n}` })), came = Array.from({ length: sold - 20 }, (_, n) => ({ id: `i${n}`, row: `p${40 + (n % 2000)}`, batch: `c${n}`, do: 'in', n: 1, on: DAY0, at: T0 + sold + n, by: 'own' }))
    const os = await open(undefined, { first: () => held(since, { trip: [...trips, ...came] as never, batch: came.map((one) => ({ id: one.batch, row: one.row, code: '', came: DAY0, cents: 600_000, ...base })) as never,
      order: trips.map((one, n) => ({ id: one.order, number: `C-${n}`, who: 'Khách mẫu', currency: 'VND', state: 'over', steps: [{ id: 'a', to: 'over', by: 'lan', at: one.at }], lines: [{ id: 'a', stock: one.row, words: 'Đèn mẫu', count: 1, price: 1_000_000, tax: '0' }], by: 'lan', at: one.at })) as never }) })
    const first = performance.now(); buyTheirs(os.box); const whole = performance.now() - first; await os.box.settled()
    expect(os.box.all('buy').filter((one) => one.sells).length).toBe(20)
    os.box.put('trip', { ...trips[0]!, id: 'late', row: 'p101', order: 'old61', at: Date.now() } as never); await os.box.settled()
    const began = performance.now(); expect(buyTheirs(os.box)).toBeGreaterThan(0); const took = performance.now() - began
    if (process.env.SHORT_TIMES) (await import('node:fs')).appendFileSync(process.env.SHORT_TIMES, `first ${Math.round(whole)} ms, then ${Math.round(took)} ms\n`)
    expect(took).toBeLessThan(500)
  })
})
