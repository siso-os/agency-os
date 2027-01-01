// A request never hangs: somebody can answer it, whoever asked can take it back, and nobody is asked who would be refused. A real server, made-up people.
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { newId, type Buy, type Change, type Drawer, type Held, type Offset, type Order, type Payment, type Person, type Role, type Row, type Table } from '../workspace/src/base/model.ts'
import { bookOf } from '../workspace/src/cash/book.ts'
import { join } from '../workspace/src/customers/join.ts'
import type { OpeningDebt } from '../workspace/src/debts/kinds.ts'
import { cameThisWeek, openingBalance } from '../workspace/src/debts/owed.ts'
import { dayKey } from '../workspace/src/fields/values.ts'
import { agree, deedWaits, isShut, letGo } from '../workspace/src/hands/answer.ts'
import { comeBack } from '../workspace/src/order-rules/acts.ts'
import { closeDrawer, exchange, openDrawer } from '../workspace/src/till/acts.ts'
import { answer, answerersOf, isTakenBack, papersOf, propose, sidesOf, takeBack, undo } from '../workspace/src/trade/offset.ts'
import { shutSays, waitSays } from '../workspace/src/yes/wait-note.tsx'
import { came, open, shutAll, type Browser } from './workspace-ways-kit.ts'

afterEach(() => shutAll())
const AT = Date.now() - 86_400_000, base = { by: 'own', at: AT }, WORK = { sees: 'all', add: true, change: true } as const, FULL = { ...WORK, drop: true, money: 'free' }
const person = (id: string, access: Person['access'], more: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@shop.test`, access, ...more }) as Person
const role = (id: string, parts: object, more: Partial<Role> = {}): Role => ({ ...base, id, name: id, icon: 'User', order: 1, opens: ['orders', 'customers', 'goods', 'money', 'debts', 'yes'], parts, tables: {}, rest: WORK, ...more }) as unknown as Role
const ALL = { orders: WORK, customers: WORK, bills: WORK, owed: WORK, days: WORK }
const table = (id: string, name: string, more: object = {}): Table => ({ ...base, id, name, one: name, icon: 'Box', order: 1, views: [], fields: [{ id: 'name', name: 'Tên', type: 'text' }, { id: 'phone', name: 'Điện thoại', type: 'phone' }], ...more }) as unknown as Table
const row = (id: string, of: string, values: object, more: object = {}): Row => ({ ...base, id, table: of, order: 1, made: AT, values, ...more }) as unknown as Row
/** One owner, a deputy, a seller, and somebody whose role shows no sales. Two customers of one shop; the first also sells to us. */
function held(): Held {
  const one = bare({ name: 'Cửa hàng mẫu', currency: 'VND', lang: 'vi' }, { id: 'own', name: 'Chủ' })
  const sale = (id: string, who: string, by: string) => ({ id, number: id, who, row: who, currency: 'VND', state: 'over', by, at: AT, lines: [{ id: 'l1', stock: 'lamp', words: 'Đèn mẫu', count: 3, price: 1_000_000, tax: '0' }], steps: (['confirmed', 'ready', 'over'] as const).map((to) => ({ id: to, to, by, at: AT })) }) as unknown as Order
  return { ...one, house: [{ ...one.house![0]!, lang: 'vi', currency: 'VND' }], role: [role('r-dep', ALL, { deputy: true, rest: FULL } as never), role('r-sell', ALL), role('r-look', { ...ALL, orders: { sees: 'none' } })],
    person: [...one.person!, person('dep', 'member', { roles: ['r-dep'] }), person('sel', 'member', { roles: ['r-sell'] }), person('look', 'member', { roles: ['r-look'] })],
    table: [table('goods', 'Sản phẩm', { sell: { price: 'price' }, stock: { field: 'left', cost: 'cost', moves: [] }, fields: [{ id: 'name', name: 'Tên', type: 'text' }, { id: 'price', name: 'Giá bán', type: 'money', currency: 'VND' }, { id: 'cost', name: 'Giá vốn', type: 'money', currency: 'VND' }, { id: 'left', name: 'Tồn', type: 'number' }] }), table('people', 'Khách hàng'), table('makers', 'Nhà cung cấp')],
    row: [row('lamp', 'goods', { name: 'Đèn mẫu', price: 1_000_000 }, { lots: { by: 'first', at: AT, on: '2026-12-01' } }), row('c1', 'people', { name: 'Khách Một', phone: '0900000001' }), row('c2', 'people', { name: 'Khách Hai', phone: '0900000002' }), row('s1', 'makers', { name: 'Nhà cung cấp mẫu' })],
    buyer: [{ ...base, id: 'c1', seller: 's1' }],
    batch: [{ id: 'b1', row: 'lamp', code: '', came: '2026-12-01', cents: 600_000, by: 'own', at: AT }], trip: [{ id: 't1', row: 'lamp', batch: 'b1', do: 'in', n: 9, on: '2026-12-01', by: 'own', at: AT }, { id: 't2', row: 'lamp', batch: 'b1', do: 'out', n: 3, order: 'sale', on: '2026-12-02', by: 'sel', at: AT }, { id: 't3', row: 'lamp', batch: 'b1', do: 'out', n: 3, order: 'sale2', on: '2026-12-02', by: 'own', at: AT }],
    order: [sale('sale', 'c2', 'sel'), sale('sale2', 'c2', 'own')], payment: [{ id: 'paid', dir: 'in', way: 'transfer', for: 'rest', amount: 3_000_000, currency: 'VND', order: 'sale', by: 'sel', at: AT } as Payment],
    openingDebt: [{ ...base, id: 'old1', number: 'N-1', who: 'Khách Một', row: 'c1', cents: 500_000, currency: 'VND', on: '2026-11-01', due: '2026-12-01', words: 'Nợ cũ' }, { ...base, id: 'old2', number: 'N-2', who: 'Khách Một', row: 'c1', cents: 700_000, currency: 'VND', on: '2026-11-05', due: '2026-12-05', words: 'Nợ cũ' }] as OpeningDebt[],
    buy: [{ ...base, id: 'buy1', number: 'P-1', from: 's1', who: 'Nhà cung cấp mẫu', state: 'in', day: '2026-11-01', due: '2026-12-01', currency: 'VND', lines: [{ id: 'bl1', stock: 'lamp', words: 'Đèn mẫu', count: 1, price: 2_000_000 }], steps: [{ to: 'draft', by: 'own', at: AT }, { to: 'in', by: 'own', at: AT }] }] as unknown as Buy[],
  } as unknown as Held
}
/** What this person's own screen holds, one act in it, and what it wrote sent the way the app sends it. */
async function shop(change: (held: Held) => Held = (one) => one) {
  const os = await open(undefined, { first: () => change(held()) }), people: Record<string, Browser> = {}
  const by = async (who: string) => (people[who] ??= await came(os, who))
  const as = async <T,>(who: string, run: (box: Box) => T): Promise<{ got: T; status: number; why?: string }> => {
    const one = await by(who), mine = (await one.say<{ held: Held }>('GET', '/api/all')).held, out: Change[] = []
    const box = new Box({ ...memorySource(), write: async (some: Change[]) => { out.push(...some) } } as never, mine); box.me = who
    const got = run(box); await box.settled(); if (!out.length) return { got, status: 0 }
    const sent = await one.put(...out); return { got, status: sent.status, why: sent.why }
  }
  const asked = () => os.box.all('deed').find((one) => one.state === 'asks')
  const yes = (who: string) => as(who, (box) => { const it = box.one('deed', asked()!.id); return it ? agree(box, it) : 'moved' }), back = (who: string) => as(who, (box) => letGo(box, asked()!))
  return { os, as, by, asked, yes, back }
}
const merge = (box: Box) => join(box, box.one('table', 'people')!, box.one('row', 'c1')!, box.one('row', 'c2')!, true)
/** A deputy whose role does not show what is owed to suppliers. */
const blinded = (one: Held): Held => ({ ...one, role: one.role!.map((each) => (each.deputy ? { ...each, parts: { ...each.parts, bills: { sees: 'none' } } } : each)) as Role[] })
const only = (...ids: string[]) => (one: Held): Held => ({ ...one, person: one.person!.filter((each) => ids.includes(each.id)) })

describe('two customers put together, one of whom bought or owes', () => {
  it.each([['own', 'dep'], ['dep', 'own']])('%s asks and %s says yes, with one owner in the shop', async (asks, says) => {
    const { os, as, asked, yes } = await shop()
    expect((await as(asks, merge)).status).toBe(202); expect(deedWaits(os.box, asked()!)).toEqual([says])
    expect(await yes(says)).toMatchObject({ got: 'done', status: 200 }); expect([os.box.one('order', 'sale')!.row, asked()]).toEqual(['c1', undefined])
  })
  it('is not for a seller to agree to', async () => { const { os, as, asked, yes } = await shop(); await as('own', merge); expect(await yes('sel')).toMatchObject({ got: 'moved', status: 0 }); expect(deedWaits(os.box, asked()!)).not.toContain('sel') })
  it.each([['there is only a seller', only('own', 'sel')], ['the deputy may not put a customer away', (one: Held): Held => ({ ...one, role: one.role!.map((each) => (each.deputy ? { ...each, rest: WORK } : each)) as Role[] })]])('says so at once where %s', async (_, change) => {
    const { as, asked } = await shop(change), said = await as('own', merge)
    expect([said.status, asked()]).toEqual([403, undefined]); expect(said.why).toMatch(/một chủ hoặc phó khác duyệt/)
  })
})

describe('whoever asked takes it back', () => {
  it('while nobody has answered, and can ask again', async () => {
    const { as, asked, back } = await shop(), ask = () => as('own', merge)
    await ask(); expect((await back('sel')).status).toBe(403); expect((await back('own')).status).toBe(200); expect(asked()).toBeUndefined(); expect((await ask()).status).toBe(202)
  })
  it('reads who it waits for, and that it can be taken back', async () => {
    const { os, as, asked } = await shop(); await as('own', merge)
    expect(waitSays(os.box, deedWaits(os.box, asked()!), true, 'vi')).toBe('Đang chờ dep duyệt. Bạn có thể rút lại khi chưa ai trả lời.')
    expect(waitSays(os.box, deedWaits(os.box, asked()!), false, 'vi')).toBe('Đang chờ dep duyệt.')
  })
})

describe('what they owed before this book, set against what we owe them', () => {
  const ask = (cents: number) => (box: Box) => propose(box, { row: 'c1', seller: 's1', who: 'Khách Một', cents, why: 'Cấn trừ nợ cũ' }), TODAY = dayKey(Date.now())
  const figures = (box: Box) => ({ old: ['old1', 'old2'].map((id) => openingBalance(box.one('openingDebt', id)!)), sides: sidesOf(box, 'c1', 's1', 'VND'), cash: bookOf(box as never).rows.filter((one) => one.of === 'opening').length, week: cameThisWeek(box, 'VND', TODAY) })
  it('is set off on a yes, oldest first, without a cent in the cash book, and comes undone the same way', async () => {
    const { os, as } = await shop(), before = figures(os.box), it = () => os.box.all('offset')[0] as Offset
    expect((await as('dep', ask(800_000))).status).toBe(200)
    expect(papersOf(os.box, it(), 'own').theirs).toMatchObject([{ of: 'openingDebt', number: 'N-1', cents: 500_000 }, { of: 'openingDebt', number: 'N-2', cents: 300_000 }])
    expect(await as('own', (box) => answer(box, it().id, true))).toMatchObject({ got: undefined, status: 200 })
    expect([it().state, figures(os.box)]).toEqual(['done', { ...before, old: [0, 400_000], sides: { theirs: before.sides.theirs - 800_000, ours: before.sides.ours - 800_000 } }])
    expect(papersOf(os.box, it(), 'own').theirs.map((one) => one.cents)).toEqual([500_000, 300_000])
    expect((await as('dep', (box) => undo(box, it().id, 'Nhầm khách'))).status).toBe(200); expect((await as('own', (box) => answer(box, it().id, true))).status).toBe(200)
    expect([it().state, figures(os.box)]).toEqual(['back', before])
  })
  it('is never booked on one side alone', async () => {
    const { os, as } = await shop(), pay = (more: object) => (box: Box) => box.patch('openingDebt', 'old1', { paid: [{ id: newId(), amount: 1000, way: 'other', by: 'own', at: Date.now(), ...more }] })
    expect((await as('own', pay({ offset: 'none' }))).why).toMatch(/Hai bên phải ghi cùng lúc/); expect((await as('own', pay({}))).status).toBe(200); expect(openingBalance(os.box.one('openingDebt', 'old1')!)).toBe(499_000)
  })
  it('is taken back by whoever asked, and the next one can be asked for', async () => {
    const { os, as } = await shop(), it = () => os.box.all('offset').at(-1) as Offset
    await as('dep', ask(100_000)); expect((await as('sel', (box) => takeBack(box, it().id))).got).toEqual({ why: 'nobody' })
    expect((await as('dep', (box) => takeBack(box, it().id))).status).toBe(200); expect([it().state, isTakenBack(os.box, it())]).toEqual(['no', true])
    expect((await as('dep', ask(200_000))).status).toBe(200); await as('own', (box) => answer(box, it().id, false, 'Chưa đúng')); expect([it().state, isTakenBack(os.box, it())]).toEqual(['no', false])
  })
  it.each([['own', 'dep'], ['dep', 'own']])('%s asks and %s says yes, with one owner in the shop, and it comes undone the same way', async (asks, says) => {
    const { os, as } = await shop(), it = () => os.box.all('offset').at(-1) as Offset
    expect((await as(asks, ask(600_000))).status).toBe(200); expect(answerersOf(os.box, it())).toEqual([says])
    expect((await as(asks, (box) => answer(box, it().id, true, 'Đúng'))).got).toEqual({ why: 'self' }); expect((await as('sel', (box) => answer(box, it().id, true, 'Đúng'))).got).toEqual({ why: 'nobody' })
    expect(await as(says, (box) => answer(box, it().id, true, 'Đúng'))).toMatchObject({ got: undefined, status: 200 }); expect(it().state).toBe('done')
    expect((await as(asks, (box) => undo(box, it().id, 'Ghi nhầm'))).status).toBe(200); expect(answerersOf(os.box, it())).toEqual([says])
    await as(says, (box) => answer(box, it().id, true)); expect(it().state).toBe('back')
  })
  it('is not asked for where nobody else could ever agree', async () => {
    for (const change of [only('own', 'sel'), blinded]) { const { os, as } = await shop(change); expect((await as('own', ask(100_000))).got).toEqual({ why: 'alone' }); expect(os.box.all('offset')).toEqual([]) }
  })
})

describe('goods and money that go back', () => {
  const back = (drawer: Drawer, key = 'k1') => (box: Box) => exchange(box, box.one('drawer', drawer.id)!, { key, order: 'sale', lines: [{ line: 'l1', count: 1 }], why: 'Đổi ý', shelf: true, way: 'transfer' })
  it('at a drawer closed meanwhile: says so, writes nothing, and is asked again at the open one', async () => {
    const { os, as, by, asked, yes, back: take } = await shop(), first = (await as('sel', (box) => openDrawer(box, 'Quầy 1', 0))).got as Drawer
    expect((await as('sel', back(first))).status).toBe(202); expect(isShut(os.box, asked()!)).toBe(false)
    expect((await as('sel', (box) => closeDrawer(box, first.id, { count: 0 }))).status).toBe(200); expect(isShut(os.box, asked()!)).toBe(true)
    expect(await yes('own')).toMatchObject({ got: 'moved', status: 0 }); expect((await (await by('own')).say('POST', '/api/deeds/approve', { deed: asked()!.id, seen: true })).status).toBe(405)
    expect([os.box.one('order', 'sale')!.back, os.box.all('payment').length]).toEqual([undefined, 1]); expect(shutSays(true, 'vi')).toMatch(/đã đếm và đóng.*Hãy rút lại rồi làm lại ở két đang mở/)
    expect((await take('sel')).status).toBe(200); const next = (await as('sel', (box) => openDrawer(box, 'Quầy 1', 0))).got as Drawer; expect((await as('sel', back(next, 'k2'))).status).toBe(202); expect(isShut(os.box, asked()!)).toBe(false)
  })
  // `look` is shown no sales, `read` may not write them, `dear` is not told what goods cost and this sale says it.
  it.each(['own', 'dep', 'two', 'look', 'read', 'dear'])('asks %s only if their yes goes through', async (who) => {
    const { os, as, asked, yes } = await shop((one) => ({ ...one, role: [...one.role!, role('r-read', { ...ALL, orders: { sees: 'all' } }), role('r-dear', ALL, { rest: { ...FULL, money: 'hidden' } } as never)], person: [...one.person!, person('two', 'member', { roles: ['r-sell'] }), person('read', 'member', { roles: ['r-read'] }), person('dear', 'member', { roles: ['r-dear'] })], order: one.order!.map((sale) => ({ ...sale, lines: sale.lines.map((line) => ({ ...line, cost: 600_000 })) })) }))
    expect((await as('sel', (box) => comeBack(box, 'sale', [{ line: 'l1', count: 1 }], { why: 'Đổi ý', shelf: true }))).status).toBe(202)
    const asks = deedWaits(os.box, asked()!).includes(who), said = await yes(who)
    expect({ who, asks, through: said.status === 200 }).toEqual({ who, asks: ['own', 'dep', 'two'].includes(who), through: ['own', 'dep', 'two'].includes(who) })
  })
})
