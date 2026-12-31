// @vitest-environment node
// Twenty-one ways somebody got round a rule about dealers, each tried again, most of them against a server that runs: the page kept the rule and the server
// did not. Below them the two tables that keep it now, walked line by line, and a house that has none of this.
import { readFileSync } from 'node:fs'
import { join as path } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { serverSource } from '../workspace/src/base/server.ts'
import { KINDS, Taken, type Bill, type Buyer, type Change, type Deed, type Drawer, type Held, type House, type Kind, type Order, type OrderLine, type Payment, type Person, type Role, type Row, type Table } from '../workspace/src/base/model.ts'
import { join, split } from '../workspace/src/customers/join.ts'
import { sayMorning } from '../workspace/src/daily/morning.ts'
import { pack, make, move } from '../workspace/src/deliver/acts.ts'
import { nextNumber } from '../workspace/src/money/sums.ts'
import { bring, comeBack, turnBack } from '../workspace/src/order-rules/acts.ts'
import { worthOf } from '../workspace/src/order-rules/order.ts'
import { refused } from '../workspace/src/people/refused.ts'
import { moves, STANDS } from '../workspace/src/people/stands.ts'
import { nextFree } from '../workspace/src/proof/numbers.ts'
import { sendMorning } from '../workspace/src/server/due.ts'
import { carries } from '../workspace/src/server/sight.ts'
import type { Basket } from '../workspace/src/till/basket.ts'
import { sell } from '../workspace/src/till/acts.ts'
import { doSlip } from '../workspace/src/store/slips.ts'
import { mainOf, storesOf } from '../workspace/src/store/stores.ts'
import { sayYes } from '../workspace/src/trade/acts.ts'
import { hushed, WALL } from '../workspace/src/trade/hush.ts'
import { answer, propose, sidesOf } from '../workspace/src/trade/offset.ts'
import { accountOf, withSender } from '../workspace/src/trade/sent.ts'
import { wallsOf } from '../workspace/src/trade/walls.ts'
import { shopHeld } from './shop-goods.ts'
import { AT, Browser, came, edit, open, shutAll, team, type Os } from './workspace-ways-kit.ts'
import { secondYes } from './second-yes.ts'

afterEach(shutAll)
const base = { by: 'ann', at: 1 }, made = { ...base, made: 1, order: 1 }, DAY = 86_400_000, NOW = Date.now(), today = new Date(NOW).toISOString().slice(0, 10)
const FIRMS = { ...base, id: 'firms', name: 'Firms', one: 'firm', icon: 'Table2', order: 1, use: 'customers', views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'mail', name: 'Email', type: 'email' }, { id: 'phone', name: 'Phone', type: 'phone' }, { id: 'papers', name: 'Papers', type: 'file' }, { id: 'region', name: 'Region', type: 'text' }] } as unknown as Table
const GOODS = { ...base, id: 'goods', name: 'Goods', one: 'thing', icon: 'Table2', order: 2, views: [], sell: { price: 'price', online: 'web' }, stock: { field: 'left', cost: 'cost', moves: [] }, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'cost', name: 'Cost', type: 'money' }, { id: 'left', name: 'Left', type: 'number' }, { id: 'web', name: 'On the web', type: 'check' }] } as unknown as Table
const JOBS = { ...base, id: 'jobs', name: 'Jobs', one: 'job', icon: 'Table2', order: 3, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'who', name: 'Who', type: 'link', to: 'firms' }] } as unknown as Table
const line = (id: string, price: number, more: Partial<OrderLine> = {}): OrderLine => ({ id, words: 'Oak chair', count: 1, price, tax: '0', ...more })
const order = (id: string, row: string | undefined, price: number, state = 'over', more: Partial<Order> = {}) => ({ id, number: `N-${id}`, who: row ?? 'Somebody', ...(row ? { row } : {}), state, currency: 'GBP', lines: [line(`${id}1`, price)], steps: state === 'draft' ? [] : [{ id: `${id}s`, to: state, by: 'ann', at: NOW - 2 * DAY }], by: 'ann', at: NOW - 2 * DAY, ...more }) as Order
const bill = (id: string, row: string | undefined, price: number, more: Partial<Bill> = {}) => ({ id, way: 'in', number: `B-${id}`, who: row ?? 'Somebody', ...(row ? { row } : {}), lines: [{ id: `${id}l`, words: 'x', count: 1, price }], tax: '0', currency: 'GBP', sent: '2026-11-01', due: '2026-11-15', state: 'sent', by: 'ann', at: NOW - 2 * DAY, ...more }) as Bill
const paid = (id: string, on: string, amount: number, more: Partial<Payment> = {}) => ({ id, dir: 'in', for: 'rest', order: on, way: 'transfer', amount, currency: 'GBP', by: 'ann', at: NOW - DAY, ...more }) as Payment
const BUY = { id: 'b1', number: 'P-b1', from: 'sup', who: 'Supplier', state: 'in', day: '2026-12-01', currency: 'GBP', lines: [{ id: 'b1l', stock: 'chair', words: 'x', count: 1, price: 8_000 }], steps: [{ to: 'in', by: 'ann', at: 1 }], ...base } as never
const ROLE = (id: string, more: Partial<Role> = {}) => ({ id, name: id, icon: 'Boxes', order: 1, opens: ['tables', 'money', 'files'], parts: { bills: { sees: 'all', change: true, add: true }, files: { sees: 'all' }, orders: { sees: 'all', change: true, add: true }, customers: { sees: 'all', change: true, add: true } }, tables: {}, rest: { sees: 'all' }, by: 'ann', at: 1, ...more }) as unknown as Role
const first = (more: Held = {}, house: Partial<House> = {}) => (): Held => { const held = team(); return { ...held, person: held.person!.map((one) => (one.id === 'cy' ? { ...one, roles: ['accounts'] } : one)) as Person[], role: [ROLE('accounts'), ROLE('inside', { hush: undefined } as never)],
  house: [{ ...(held.house![0] as House), currency: 'GBP', payto: { holder: 'H', bank: 'B', number: '12345678' }, partners: { bps: 500 }, groups: [{ id: 'g', name: 'Dealers', less: '10', is: 'dealer', hush: ['inside'] }, { id: 'h', name: 'Friends', less: '5', hush: [] }], ...house } as House], table: [FIRMS, GOODS, JOBS],
  row: ([['alder', 'Alderwall'], ['birch', 'Birch'], ['cedar', 'Cedarname'], ['sup', 'Supplier']].map(([id, name]) => ({ ...made, id, table: 'firms', values: { name, mail: `${id}@x.test`, phone: '', ...(id === 'alder' ? { papers: ['f1'] } : {}) } })) as unknown as Row[]).concat([{ ...made, id: 'chair', table: 'goods', values: { name: 'Oak chair', price: 100, cost: 40, left: 50, web: true } }] as unknown as Row[]),
  buyer: [{ id: 'alder', code: 'CALDER', group: 'g', page: true, seller: 'sup', people: [{ id: 'pat', name: 'Pat Quillfeather', email: 'pat@x.test', main: true, yes: 1 }], firm: { name: 'Alder Ltd', tax: '0312345678', place: '1 High Street' }, ...base }, { id: 'birch', code: 'CBIRCH', page: true, partner: { bps: 500 }, ...base }, { id: 'cedar', code: 'CCEDAR', is: 'dealer', page: true, seller: 'sup', firm: { name: 'Cedar Ltd', tax: '0311111111', place: '2 Low Street' }, sent: [{ id: 's', row: 'birch', ...base }], ...base }] as never,
  ...more } }
class Street {
  jar = new Map<string, string>(); readonly os: Os; readonly from: string
  constructor(os: Os, from = '203.0.113.1') { this.os = os; this.from = from }
  async go(method: string, to: string, form?: Record<string, string>) {
    const said = await this.os.fetch(new Request(AT + to, { method, headers: { ...(method === 'GET' ? {} : { origin: AT, 'content-type': 'application/x-www-form-urlencoded' }), ...(this.jar.size ? { cookie: [...this.jar].map(([name, one]) => `${name}=${one}`).join('; ') } : {}) }, body: form ? new URLSearchParams(form).toString() : undefined }), this.from)
    for (const one of said.headers.getSetCookie()) { const [, name, value] = /^([^=]+)=([^;]*)/.exec(one)!; if (value) this.jar.set(name!, value); else this.jar.delete(name!) }
    return { status: said.status, text: await said.text(), to: said.headers.get('location') }
  }
}
async function start(more: Held = {}, house: Partial<House> = {}) {
  const os = await open(undefined, { first: first(more, house), address: AT }), ann = await came(os, 'ann'), bob = await came(os, 'bob')
  const link = async (row: string) => new URL((await ann.say<{ link: string }>('POST', '/api/trade/link', { row })).link).pathname
  const enter = async (row: string) => { const one = new Street(os); await one.go('POST', await link(row), {}); return one }
  return { os, ann, bob, link, enter, order: (id: string) => os.box.one('order', id)!, bill: (id: string) => os.box.one('bill', id)!, buyer: (id: string) => os.box.one('buyer', id)! }
}
const LOOKED: Kind[] = ['order', 'bill', 'payment', 'offset', 'buyer', 'row', 'parcel', 'buy', 'slip', 'trip', 'transit']
/** A press of the page's own code: read what they see, act, send what changed. */
async function act(who: Browser, name: string, run: (box: Box) => unknown) {
  const { held } = await who.say<{ held: Held }>('GET', '/api/all'), box = new Box(memorySource(), { ...held, house: [{ ...held.house![0]!, me: name }] } as Held), was = new Map(LOOKED.flatMap((of) => box.all(of).map((one) => [`${of}/${one.id}`, structuredClone(one)] as const)))
  const said = run(box), changes: Change[] = LOOKED.flatMap((of) => box.all(of).flatMap((one) => { const a = was.get(`${of}/${one.id}`) ?? null; return JSON.stringify(a) === JSON.stringify(one) ? [] : [edit(of, a as never, structuredClone(one) as never)] }))
  const sent = changes.length ? await who.put(...changes) : undefined; return { said, status: sent?.status, why: sent?.why }
}
const put = async (who: Browser, ...changes: Change[]) => (await who.put(...changes)).status
const seen = async (who: Browser) => (await who.say<{ held: Held }>('GET', '/api/all')).held
const step = (was: Order, to: string, by = 'bob') => ({ ...was, state: to, steps: [...was.steps, { id: `n${to}${was.steps.length}`, to, by, at: Date.now() }] }) as Order
const AHEAD = { ahead: [{ id: 'r', is: 'dealer', percent: '30' }] } as Partial<House>
const UNDONE = (by: string) => ({ undone: [{ id: 'u1', paid: today, why: 'x', reason: 'other', by, at: Date.now() }], no: { by, at: Date.now(), why: 'x' } }) as unknown as Partial<Bill>
async function setoff(row = 'cedar') { const it = await start({ order: [order('in1', row, 5_000)], buy: [BUY] }), olga = await came(it.os, 'olga'); await act(it.ann, 'ann', (box) => propose(box, { row, seller: 'sup', who: row, cents: 5_000, why: 'Alder both ways' })); const id = it.os.box.all('offset')[0]!.id; expect((await act(olga, 'olga', (box) => answer(box, id, true))).status).toBe(200); return { ...it, olga, id, paper: it.os.box.all('bill').find((one) => one.offset)!, sides: () => sidesOf(it.os.box, row, 'sup', 'GBP') } }
const box = (more: Held = {}, house: Partial<House> = {}, me = 'ann') => { const held = first(more, house)(); return new Box(memorySource(), { ...held, house: [{ ...held.house![0]!, me }] } as Held) }

describe('money that was agreed', () => {
  it('1: the bill of a set-off is not let go of it', async () => {
    for (const who of ['cy', 'ann']) { const { os, paper, sides, id } = await setoff(), one = await came(os, who); expect(sides()).toEqual({ theirs: 0, ours: 3_000 })
      expect(await put(one, edit('bill', paper, { ...paper, offset: undefined, state: 'void', paid: undefined, ...UNDONE(who) }))).toBe(403); expect(await put(one, edit('bill', paper, { ...paper, offset: undefined }))).toBe(403); expect(await put(one, edit('bill', paper, null))).toBe(403)
      expect([sides(), os.box.one('offset', id)!.state, os.box.one('bill', paper.id)!.state]).toEqual([{ theirs: 0, ours: 3_000 }, 'done', 'paid']) }
  })
  it('2: the part ahead is not talked away', async () => {
    for (const more of [{ market: { at: 'x', id: '1', state: 'wait', said: '', bought: '' } }, { row: undefined }, { ahead: '1' }] as Partial<Order>[]) { const it = await start({ order: [order('c', 'cedar', 10_000, 'confirmed')] }, AHEAD); expect(await put(it.bob, edit('order', it.order('c'), { ...step(it.order('c'), 'ready'), ...more }))).toBe(403); expect(it.order('c').state).toBe('confirmed') }
    // The kind, the region, and back to a draft and on again.
    const it = await start({ order: [order('c', 'cedar', 10_000, 'draft')] }, { ahead: [{ id: 'r', is: 'dealer', percent: '30' }, { id: 'n', region: 'North', percent: '50' }, { id: 's', region: 'South', percent: '5' }] } as never), { bob, ann } = it, cedar = () => it.os.box.one('row', 'cedar')!
    expect(await put(bob, edit('order', it.order('c'), step(it.order('c'), 'confirmed')))).toBe(200); expect(it.order('c').ahead).toBe('30')
    expect(await put(bob, edit('buyer', it.buyer('cedar'), { ...it.buyer('cedar'), is: 'person' } as Buyer))).toBe(403)
    expect(await put(bob, edit('row', cedar(), { ...cedar(), by: 'bob', values: { ...cedar().values, region: 'North' } }))).toBe(200); expect(await put(bob, edit('row', cedar(), { ...cedar(), by: 'bob', values: { ...cedar().values, region: 'South' } }))).toBe(403)
    expect(await put(ann, edit('buyer', it.buyer('cedar'), { ...it.buyer('cedar'), is: 'person' } as Buyer))).toBe(200); expect(await put(ann, edit('row', cedar(), { ...cedar(), by: 'ann', values: { ...cedar().values, region: 'South' } }))).toBe(200)
    const stood = it.order('c'), loose = step(stood, 'draft'); expect(await put(bob, edit('order', stood, loose), edit('order', loose, step(loose, 'confirmed')))).toBe(200); expect(it.order('c').ahead).toBe('30')
    expect(await put(bob, edit('order', it.order('c'), step(it.order('c'), 'ready')))).toBe(403)
    expect(await put(bob, edit('payment', null, paid('p', 'c', 3_000, { by: 'bob', for: 'deposit' })), edit('order', it.order('c'), step(it.order('c'), 'ready')))).toBe(200)
  })
  it('3: it is asked again when the goods leave, also in a parcel', async () => {
    const it = await start({ order: [order('c', 'cedar', 10_000, 'confirmed')] }, AHEAD); await put(it.bob, edit('payment', null, paid('p', 'c', 3_000, { by: 'bob', for: 'deposit' })))
    expect((await act(it.bob, 'bob', (box) => bring(box, 'c', 'ready'))).status).toBe(200); expect((await act(it.bob, 'bob', (box) => turnBack(box, 'p', 'wrong'))).status).toBe(202); await secondYes(it.os, 'olga')
    expect((await act(it.bob, 'bob', (box) => bring(box, 'c', 'over'))).said).toBe('ahead'); expect(await put(it.bob, edit('order', it.order('c'), step(it.order('c'), 'over')))).toBe(403); expect(it.order('c').state).toBe('ready')
    // Back to where nothing was packed is no step on.
    const back = it.order('c'); expect(await put(it.bob, edit('order', back, { ...back, state: 'confirmed', steps: back.steps.slice(0, -1) }))).toBe(200)
    const two = await start({ order: [order('c', 'cedar', 10_000, 'confirmed', { place: '2 Low Street', to: { name: 'Cedar' } })] }, AHEAD); await put(two.bob, edit('payment', null, paid('p', 'c', 3_000, { by: 'bob', for: 'deposit' }))); await act(two.bob, 'bob', (box) => make(box, 'c', { carrier: 'own', driver: 'bob' }))
    const parcel = two.os.box.all('parcel')[0]!; expect((await act(two.bob, 'bob', (box) => pack(box, parcel.id))).status).toBe(200); await act(two.bob, 'bob', (box) => turnBack(box, 'p', 'wrong')); await secondYes(two.os, 'olga')
    expect((await act(two.bob, 'bob', (box) => move(box, parcel.id, 'out'))).said).toBe('unpaid'); const now = two.os.box.one('parcel', parcel.id)!
    expect(await put(two.bob, edit('parcel', now, { ...now, state: 'out', steps: [...now.steps, { id: 'x', to: 'out', on: today, from: 'hand', by: 'bob', at: Date.now() }] }))).toBe(403)
  })
  it('4: a share that was paid stays with whoever got it', async () => {
    const held = { order: [order('c', 'cedar', 10_000)], payment: [paid('pc', 'c', 10_000)], bill: [bill('q', 'birch', 500, { way: 'out', shares: true, state: 'paid', paid: '2026-12-20' })] }
    for (const who of ['cy', 'olga']) { const it = await start(held), one = await came(it.os, who), q = it.bill('q'); for (const now of [{ ...q, row: 'sup' }, { ...q, shares: undefined }, { ...q, state: 'draft', paid: undefined }, null] as (Bill | null)[]) expect(await put(one, edit('bill', q, now))).toBe(403)
      expect(accountOf(it.os.box, 'birch').owes).toBe(0); expect(await put(one, edit('bill', null, bill('qq', 'birch', 500, { way: 'out', shares: true, by: who, at: Date.now() })))).toBe(403) }
  })
  it('5: when somebody sent them, and when it was sold, is the server’s to say', async () => {
    const held = { order: [order('c', 'cedar', 10_000), order('d', 'sup', 40_000)], payment: [paid('pc', 'c', 10_000), paid('pd', 'd', 40_000)] }, it = await start(held), was = it.buyer('cedar')
    expect(accountOf(it.os.box, 'birch').owes).toBe(500); expect(await put(it.bob, edit('buyer', was, { ...was, sent: [{ ...was.sent![0]!, until: 11 }] }))).toBe(200); expect(it.buyer('cedar').sent![0]!.until).toBeGreaterThan(NOW - 1); expect(accountOf(it.os.box, 'birch').owes).toBe(500)
    expect(await put(it.bob, edit('buyer', null, { id: 'sup', code: 'CSUP', sent: [{ id: 'x', row: 'birch', by: 'bob', at: 0 }], by: 'bob', at: Date.now() }))).toBe(200); expect(it.buyer('sup').sent![0]!.at).toBeGreaterThan(NOW - 1); expect(accountOf(it.os.box, 'birch').owes).toBe(500)
    expect(await put(it.bob, edit('order', it.order('c'), { ...it.order('c'), at: 5 }))).toBe(403)
    // The page itself: one closes, the next begins.
    expect((await act(it.bob, 'bob', (box) => box.patch('buyer', 'sup', { sent: withSender(box.one('buyer', 'sup')!.sent, { id: 'y', row: 'cedar', by: 'bob', at: Date.now() }, Date.now()) }))).status).toBe(200); expect(it.buyer('sup').sent!.map((one) => [one.row, one.until === undefined])).toEqual([['birch', false], ['cedar', true]])
  })
  it('8: goods went back only when they left the shelf', async () => {
    const it = await start({ buy: [BUY] }), ours = () => sidesOf(it.os.box, 'cedar', 'sup', 'GBP').ours, slip = { id: 'sl', number: 'OUT-1', do: 'out', state: 'done', why: 'back', who: 'Supplier', store: 'main', lines: [{ row: 'chair', words: 'x', n: 1 }], steps: [{ to: 'draft', by: 'bob', at: 5 }, { to: 'done', by: 'bob', at: Date.now() }], by: 'bob', at: Date.now() }
    expect(await put(it.bob, edit('slip', null, slip as never))).toBe(403); expect(ours()).toBe(8_000)
    const draft = { ...slip, state: 'draft', steps: slip.steps.slice(0, 1) }; expect(await put(it.bob, edit('slip', null, draft as never))).toBe(200); expect(await put(it.bob, edit('slip', draft as never, slip as never))).toBe(403)
    expect((await act(it.bob, 'bob', (box) => { const done = doSlip(box, { do: 'out', store: mainOf(storesOf(box)).id, why: 'back', who: 'Supplier', lines: [{ row: 'chair', words: 'Oak chair', n: 1 }] } as never); return 'slip' in done })).status).toBe(200); expect(ours()).toBe(0)
  })
  it('16: a set-off is between a customer and the supplier they are', async () => {
    const it = await start({ order: [order('in1', 'cedar', 5_000)], buy: [BUY] }); await it.os.box.patch('buyer', 'cedar', { seller: undefined }); await it.os.box.settled()
    expect(await act(it.ann, 'ann', (box) => typeof propose(box, { row: 'cedar', seller: 'sup', who: 'Cedarname', cents: 5_000, why: 'both' }))).toMatchObject({ status: 403 })
  })
  it('17: a purchase that was set off is not called off', async () => {
    const { os, ann, sides } = await setoff(), buy = os.box.one('buy', 'b1')!; expect(await put(ann, edit('buy', buy, { ...buy, state: 'off', steps: [...buy.steps, { to: 'off', by: 'ann', at: Date.now(), why: 'x' }] } as never))).toBe(403); expect(sides()).toEqual({ theirs: 0, ours: 3_000 })
  })
})

describe('an order they sent in', () => {
  const sentIn = async (house: Partial<House> = {}) => { const it = await start({}, house), one = await it.enter('cedar'), page = (await one.go('GET', '/t/prices')).text, price = /name="s-chair" value="(\d+)"/.exec(page)![1]!; await one.go('POST', '/t/prices', { 'n-chair': '3', 's-chair': price, once: 'k' }); return { ...it, page: one, asked: () => it.os.box.all('order').find((each) => each.from === 'trade')! } }
  it('14: one yes makes the order and its invoice', async () => {
    const it = await sentIn(), was = it.asked(); expect(await put(it.bob, edit('order', was, step(was, 'confirmed')))).toBe(403)
    expect(await put(it.bob, edit('order', was, step(was, 'confirmed')), edit('bill', null, bill('z', 'cedar', 1, { order: was.id, by: 'bob', at: Date.now(), state: 'draft' })))).toBe(403)
    expect(await put(it.bob, edit('order', was, { ...step(was, 'confirmed'), quote: { step: 'new', at: 1 } } as Order))).toBe(403)
    expect((await act(it.bob, 'bob', (box) => sayYes(box, was.id))).status).toBe(200); expect([it.asked().state, it.os.box.all('bill').map((one) => one.lines[0]!.price * one.lines[0]!.count)]).toEqual(['confirmed', [worthOf(it.asked())]])
  })
  it('15: it can get less and never more', async () => {
    const it = await sentIn(), was = () => it.asked(), set = (more: Partial<Order>) => put(it.bob, edit('order', was(), { ...was(), ...more })), one = was().lines[0]!
    for (const more of [{ lines: [{ ...one, count: 9 }] }, { lines: [{ ...one, tax: '20' }] }, { lines: [{ ...one, id: 'new', price: one.price * 2 }] }, { lines: [one, line('new', 100)] }, { lines: [{ ...one, words: 'Less of a chair' }] }, { lines: [{ ...one, price: 1 }] }, { row: 'sup' }, { from: undefined }, { taxIn: !was().taxIn }, { currency: 'EUR' }, { saw: undefined }] as Partial<Order>[]) expect(await set(more), JSON.stringify(more)).toBe(403)
    expect(await set({ lines: [{ ...one, count: 1 }] })).toBe(200); expect(await set({ lines: [{ ...was().lines[0]!, count: 3 }] })).toBe(200); expect(await set({ lines: [{ ...was().lines[0]!, count: 4 }] })).toBe(403)
    // Nobody but the server makes one of these.
    expect(await put(it.bob, edit('order', null, { ...was(), id: 'mine', number: 'N-mine', by: 'bob' }))).toBe(403)
  })
})

describe('behind the wall', () => {
  const HELD = { file: [{ id: 'f1', name: 'Alderwall passport.pdf', folder: null, type: 'application/pdf', size: 5, by: 'ann', at: 1 }, { id: 'f2', name: 'Alderwall voice.ogg', folder: null, type: 'audio/ogg', size: 5, by: 'ann', at: 1 }, { id: 'f3', name: 'price list.pdf', folder: null, type: 'application/pdf', size: 5, by: 'ann', at: 1 }, { id: 'f4', name: 'Alderwall old.pdf', folder: null, type: 'application/pdf', size: 5, by: 'ann', at: 1, cell: ['firms/papers'] }],
    route: [{ id: 'r', code: 'abc', name: 'Alderwall', to: 'chat', for: 'person', partner: 'alder', ...base }], room: [{ id: 'all', name: 'All', kind: 'room', people: [], order: 1, read: {} }], message: [{ id: 'm', room: 'all', by: 'ann', at: 1, words: 'Alderwall is late', marks: {}, took: { from: ['firms/alder/name'], words: 'Alderwall is late' } }],
    thread: [{ id: 't1', wire: 'whatsapp', who: { name: 'Alderwall' }, row: 'alder', at: 1, made: 1 }], turn: [{ id: 'u1', thread: 't1', way: 'out', by: 'ann', at: 1, words: 'Alderwall', files: ['f2'], state: 'sent' }], order: [order('a1', 'alder', 9_000, 'over', { who: 'Alderwall' })], bill: [bill('ib', 'alder', 70_000, { number: 'INV-0007', who: 'Alderwall' })],
    account: [{ id: 'acc', name: 'Bank', currency: 'GBP', ...base }], statement: [{ id: 'st', account: 'acc', name: 'x', format: 'csv', from: today, until: today, many: 2, twice: 0, ...base }], entry: [{ id: 'e1', account: 'acc', statement: 'st', n: 1, on: today, cents: 100, words: 'ALDER-LTD transfer', ...base }, { id: 'e2', account: 'acc', statement: 'st', n: 2, on: today, cents: 100, words: 'rent', did: { by: 'ann', at: 1, acts: [{ do: 'bill', id: 'ib' }] }, ...base }, { id: 'e3', account: 'acc', statement: 'st', n: 3, on: today, cents: 5, words: 'Birch paid', ...base }],
    journal: [{ id: 'jo', upto: today, entries: [{ paper: 'bill/ib', day: today, lines: [['1', 70_000]] }, { paper: 'bill/other', day: today, lines: [['1', 5]] }], ...base }], report: [{ id: 'rep', of: 'carrier', from: 'x', file: 'x', mark: 'x', on: today, currency: 'GBP', lines: [{ row: 1, name: 'N-a1 Alderwall', order: 'a1', is: 'right' }, { row: 2, name: 'N-2', is: 'unknown' }], ...base }],
    evening: [{ id: 'ev', name: 'Live', state: 'over', shows: [], said: [{ id: 'w1', who: 'Alderwall', words: 'one', at: 1, is: 'claim', got: [{ show: 's', n: 1, order: 'a1' }] }, { id: 'w2', who: 'Zed', words: 'one', at: 1, is: 'claim' }], minutes: 5, most: 5, ...base }] } as never as Held
  it('6: nothing that hangs on them or says their name goes out', async () => {
    const it = await start(HELD), olga = await came(it.os, 'olga'); expect((await it.ann.ask('PUT', '/api/files/f1', 'hello')).status).toBeLessThan(300)
    for (const who of ['bob', 'cy']) { const one = await came(it.os, who), held = await seen(one), told = Object.entries(held).flatMap(([of, all]) => (all as unknown[]).filter((each) => /alder/i.test(JSON.stringify(each).replaceAll('firms/alder', ''))).map(() => of)); expect(told, who).toEqual([]); expect((await one.ask('GET', '/api/files/f1')).status, who).toBe(404); expect(held.file!.map((each) => each.id)).toEqual(['f3']); expect(held.message!.map((each) => each.words)).not.toContain('Alderwall is late'); expect(held.evening?.[0]?.said.map((each) => each.id) ?? ['w2']).toEqual(['w2']) }
    const all = await seen(olga); expect(all.file).toHaveLength(4); expect(all.message![0]!.words).toBe('Alderwall is late'); expect(all.entry).toHaveLength(3)
    // Whoever keeps the books and is not in the wall sees the other lines of them.
    const books = await start({ ...HELD, role: [ROLE('accounts', { sees: undefined, parts: { bank: { sees: 'all' }, bills: { sees: 'all' }, orders: { sees: 'all' }, customers: { sees: 'all' }, files: { sees: 'all' } } } as never)] } as never), held = await seen(await came(books.os, 'cy')); if (held.entry) expect(held.entry.map((one) => one.id)).toEqual(['e3'])
    for (const [of, key] of [['journal', 'entries'], ['report', 'lines']] as const) { const some = (held as unknown as Record<string, Record<string, unknown[]>[] | undefined>)[of]?.[0]; if (some) expect(some[key]).toHaveLength(1) }
  })
  it('6: a file hung on them later is taken away from whoever is outside', async () => {
    const it = await start(HELD), alder = it.os.box.one('row', 'alder')!; expect((await seen(it.bob)).file!.map((one) => one.id)).toContain('f3')
    expect(await put(it.ann, edit('row', alder, { ...alder, by: 'ann', values: { ...alder.values, papers: ['f1', 'f3'] } }))).toBe(200); expect((await seen(it.bob)).file ?? []).toEqual([])
    const cedar = it.os.box.one('row', 'cedar')!; expect(await put(it.ann, edit('row', cedar, { ...cedar, by: 'ann', values: { ...cedar.values, papers: ['f3'] } }))).toBe(200); expect((await seen(it.bob)).file!.map((one) => one.id)).toEqual(['f3'])
  })
  it('6: every kind there is was decided about', () => {
    expect(Object.keys(WALL).sort()).toEqual([...KINDS].sort()); for (const of of KINDS) expect(WALL[of] === 'open' || typeof WALL[of] === 'function', of).toBe(true)
  })
  it('9: two pages that become one have one wall, and it is asked before', async () => {
    const here = box({ order: [order('a1', 'alder', 9_000)] }), row = (id: string) => here.one('row', id)!
    expect(wallsOf(here, 'cedar', 'alder')).toEqual({ group: 'g', hides: 'keep' }); expect(join(here, FIRMS, row('cedar'), row('alder'))).toBe(false); expect(row('alder').bin).toBeUndefined()
    expect(join(here, FIRMS, row('cedar'), row('alder'), true)).toBe(true); expect([here.one('buyer', 'cedar')!.group, here.one('order', 'a1')!.row]).toEqual(['g', 'cedar']); expect(split(here, row('alder'))).toBe(false)
    const clean = box({ order: [] })
    expect(join(clean, FIRMS, clean.one('row', 'cedar')!, clean.one('row', 'alder')!, true)).toBe(true)
    expect(split(clean, clean.one('row', 'alder')!)).toBe(true)
    expect(clean.one('buyer', 'cedar')!.group).toBeUndefined()
    // A share comes along; two shares, or two walls of which neither holds the other, do not become one.
    expect(join(here, FIRMS, row('sup'), row('birch'), true)).toBe(true); expect(here.one('buyer', 'sup')!.partner).toEqual({ bps: 500 }); const other = box(); other.patch('buyer', 'cedar', { group: 'h' }); expect(wallsOf(other, 'alder', 'cedar')).toMatchObject({ group: 'h' }); other.patch('house', 'house', { groups: other.one('house', 'house')!.groups!.map((one) => (one.id === 'h' ? { ...one, hush: ['accounts'] } : one)) }); expect(wallsOf(other, 'alder', 'cedar')).toEqual({ stop: 'walls' }); other.patch('buyer', 'cedar', { partner: { bps: 900 } }); expect(wallsOf(other, 'birch', 'cedar')).toEqual({ stop: 'partners' }); expect(wallsOf(box(), 'cedar', 'alder', 'bob')).toEqual({ stop: 'owner' })
  })
  it('9: nor is it done past the page', async () => {
    const it = await start({ order: [order('a1', 'alder', 9_000)] }), gone = it.os.box.one('row', 'alder')!, at = Date.now()
    expect(await put(it.ann, edit('order', it.order('a1'), { ...it.order('a1'), row: 'cedar' }), edit('row', gone, { ...gone, bin: at, by: 'ann', joined: { to: 'cedar', by: 'ann', at, moved: ['order/a1'] } }))).toBe(403)
    expect(JSON.stringify(await seen(it.bob))).not.toMatch(/N-a1|Alderwall/)
  })
  it('10: nobody hears that a hidden firm exists', async () => {
    const it = await start(), inv = (id: string, more: Partial<Bill>) => bill(id, undefined, 100, { by: 'bob', at: Date.now(), sent: today, due: today, ...more })
    const say = async (one: Bill) => { const { status, why } = await it.bob.put(edit('bill', null, one)); return `${status} ${why ?? ''}` }, none = await say(inv('e1', { who: 'Nobody Ltd' })); for (const [n, more] of ([{ who: 'Alder Ltd' }, { who: 'Alderwall' }, { who: 'Alder Ltd', address: 'Tax no. 0399999999' }] as Partial<Bill>[]).entries()) expect(await say(inv(`f${n}`, more))).toBe(none)
    expect(await say(inv('g1', { who: 'Cedar Ltd' }))).toMatch(/^403/); expect((await it.ann.put(edit('bill', null, { ...inv('g2', { who: 'Alder Ltd' }), by: 'ann' }))).status).toBe(403)
  })
  it('11: the bill of a set-off with them is not there either', async () => { const { os } = await setoff('alder'); for (const who of ['bob', 'cy']) { const held = await seen(await came(os, who)); expect(held.bill ?? []).toEqual([]); expect(JSON.stringify(held)).not.toMatch(/Alder/) } })
  it('12: a room hears a sum that everybody in it could add up', async () => {
    const more = { room: [{ id: 'all', name: 'All', kind: 'room', people: [], order: 1, read: {} }, { id: 'own', name: 'Owners', kind: 'room', closed: true, people: ['ann', 'olga'], order: 2, read: {} }], bill: [bill('ib', 'alder', 70_000), bill('c', 'sup', 5_000)] } as never as Held, says = (room: string | undefined, house: Partial<House> = {}) => { const here = box(more, { morning: { on: true, at: 450, by: 'ann', ...(room ? { room } : {}) } as never, ...house }), said = sayMorning(here, today, NOW)!; return { room: here.all('message')[0]?.words ?? '', words: said.words, own: said.own } }
    expect(says('all').room).toMatch(/50\.00|50/); expect(says('all').room).not.toMatch(/750|700/); expect(says('own').room).toMatch(/750/); expect(says(undefined).words).not.toMatch(/750/); expect(says(undefined).own).toMatch(/750/); expect(says('all', { groups: [] }).room).toMatch(/750/)
    const here = box(more), out: { way?: string; to?: string; words: string }[] = [], send = { add: async (one: never) => { out.push(one); return { id: 'x' } } } as never
    for (const email of ['ann@team.test', 'desk@else.test']) { if (email.startsWith('ann')) here.patch('person', 'ann', { email }); await sendMorning(here, send, { words: 'less', own: 'all of it', set: { on: true, at: 1, by: 'ann', email } as never, by: 'ann', day: today }) } expect(out.map((one) => one.words)).toEqual(['all of it', 'less'])
  })
  it('13: a number is one paper’s, and the page takes the free one by itself', async () => {
    const it = await start({ bill: [bill('ib', 'alder', 100, { number: 'INV-0007' }), bill('old', 'sup', 100, { number: 'INV-0002' }), bill('old2', 'sup', 100, { number: 'INV-0002' })], order: [order('a1', 'alder', 100, 'over', { number: '1001' })] }), held = await seen(await came(it.os, 'cy')); expect(nextNumber(held.bill!)).toBe('INV-0003')
    const mine = (id: string, number: string) => bill(id, 'sup', 100, { number, by: 'bob', at: Date.now(), state: 'draft' }), said = await it.bob.say<{ status: number; why: string; taken: unknown }>('POST', '/api/changes', { changes: [edit('bill', null, mine('n1', 'INV-0007'))] }); expect(said.status).toBe(409); expect(said.why).toContain('INV-0008')
    expect(await put(it.bob, edit('bill', null, mine('n2', 'INV-0003')))).toBe(200); const n2 = it.bill('n2'), typed = await it.bob.put(edit('bill', n2, { ...n2, number: 'INV-0007' })); expect([typed.status, typed.why?.includes('INV-0008')]).toEqual([403, true]); expect(await put(await came(it.os, 'cy'), edit('bill', it.bill('old'), { ...it.bill('old'), state: 'paid', paid: today }))).toBe(200)
    // Two in one step do not get the same free one; what the page wrote after it goes along.
    let tries = 0; const stored: Change[][] = [], here = new Box({ read: async () => null, write: async (step: Change[]) => { tries += 1; if (tries === 1) throw new Taken('taken', [{ of: 'order', item: 'o9', number: '1002' }]); stored.push(structuredClone(step)) } } as never, first()())
    here.together(() => { here.put('order', order('o9', 'sup', 100, 'draft', { number: '1001' })); here.put('trip', { id: 'tr', row: 'chair', batch: '', do: 'out', n: 1, on: today, at: 1, by: 'ann', why: 'Order 1001', order: 'o9' }) }); here.patch('order', 'o9', { note: 'later' })
    expect((await here.settled()).state).toBe('saved'); expect([here.one('order', 'o9')!.number, here.one('trip', 'tr')!.why, here.one('order', 'o9')!.note]).toEqual(['1002', 'Order 1002', 'later']); expect(stored.flat().filter((one) => one.of === 'order').map((one) => (one.now as Order).number)).toEqual(['1002', '1002']); expect(nextFree('INV-2026-009', new Set(['INV-2026-009', 'INV-2026-010', 'INV-9999']))).toBe('INV-2026-011')
  })
  it('13: what an agent asked for gets the free number with the yes, and no other', () => {
    const here = box({ bill: [bill('had', 'sup', 100, { number: 'INV-0007' })] }), asked = bill('new', 'sup', 100, { number: 'INV-0007', by: 'scout' }), deed = { id: 'd', by: 'scout', changes: [edit('bill', null, asked)] } as unknown as Deed, may = (more: Partial<Bill>) => carries({ deed, back: false }, 'ann', 'bill', 'new', null, { ...asked, ...more }, here)
    expect([may({}), may({ number: 'INV-0008' }), may({ number: 'INV-0009' }), may({ number: 'INV-0008', who: 'Else' })]).toEqual([true, true, false, false]); here.patch('bill', 'had', { number: 'INV-0001' }); expect(may({ number: 'INV-0008' })).toBe(false)
  })
  it('18: a list leaves them out, and gets them back when somebody writes on it', async () => {
    const it = await start({ ...({} as Held) }); it.os.box.put('row', { ...made, id: 'j1', table: 'jobs', values: { name: 'Both', who: ['alder', 'cedar'] } } as never); it.os.box.patch('buyer', 'cedar', { sent: [{ id: 's', row: 'alder', by: 'ann', at: 1 }], seller: 'alder' }); await it.os.box.settled()
    const held = await seen(it.bob), j = held.row!.find((one) => one.id === 'j1')!; expect(j.values.who).toEqual(['cedar']); expect(JSON.stringify(held)).not.toMatch(/alder/i)
    expect(await put(it.bob, edit('row', j, { ...j, by: 'bob', values: { ...j.values, who: ['cedar', 'birch'] } }))).toBe(200); expect(it.os.box.one('row', 'j1')!.values.who).toEqual(['alder', 'cedar', 'birch']); expect((await seen(it.bob)).row!.find((one) => one.id === 'j1')!.values.who).toEqual(['cedar', 'birch'])
    const c = held.buyer!.find((one) => one.id === 'cedar')!; expect(await put(it.bob, edit('buyer', c, { ...c, places: [{ id: 'p1', kind: 'shop', name: 'x', place: 'y' }] }))).toBe(200); expect([it.buyer('cedar').sent![0]!.row, it.buyer('cedar').seller]).toEqual(['alder', 'alder']); expect(await put(it.bob, edit('buyer', c, { ...c, seller: 'sup' }))).toBe(404)
  })
  it('19: an agent sees what both it and its boss may see', () => {
    const here = box(), who = (id: string, more: Partial<Person>) => { here.put('person', { id, name: id, role: '', team: '', email: '', access: 'member', ...more } as Person); return [...(hushed(here, here.one('person', id)) ?? [])] }
    expect(who('in', { roles: ['inside'] })).toEqual(['h']); expect(who('out', {})).toEqual(['g', 'h']); expect(who('a1', { agent: true, boss: 'out', roles: ['inside'] })).toEqual(['g', 'h']); expect(who('a2', { agent: true, boss: 'in', roles: ['accounts'] })).toEqual(['g', 'h'])
    expect(who('a3', { agent: true, boss: 'in', roles: ['inside'] })).toEqual(['h']); expect(who('a4', { agent: true, boss: 'in' })).toEqual(['h']); expect(who('a5', { agent: true, boss: 'ann' })).toEqual([]); expect(who('a6', { agent: true })).toEqual(['g', 'h'])
  })
})

describe('the door of their page', () => {
  const inside = async (one: Street) => /C(ALDER|EDAR)|Oak chair|\/t\/orders/.test((await one.go('GET', '/t')).text)
  it('7: what is taken away ends every way in', async () => {
    const ways: [string, (it: Awaited<ReturnType<typeof start>>) => Change[]][] = [['page off', (it) => [edit('buyer', it.buyer('alder'), { ...it.buyer('alder'), page: undefined })]], ['another address', (it) => { const row = it.os.box.one('row', 'alder')!; return [edit('row', row, { ...row, by: 'ann', values: { ...row.values, mail: 'new@x.test' } })] }], ['somebody taken off', (it) => [edit('buyer', it.buyer('alder'), { ...it.buyer('alder'), people: undefined })]], ['nothing of that', (it) => [edit('buyer', it.buyer('alder'), { ...it.buyer('alder'), places: [{ id: 'p', kind: 'shop', name: 'x', place: 'y' }] })]]]
    for (const [name, change] of ways) { const it = await start({ order: [order('a1', 'alder', 9_000)] }), one = await it.enter('alder'), other = await it.enter('cedar'), spare = await it.link('alder'); expect(await inside(one), name).toBe(true); expect(await put(it.ann, ...change(it)), name).toBe(200); const stays = name === 'nothing of that'
      if (name === 'page off') expect(await put(it.ann, edit('buyer', it.buyer('alder'), { ...it.buyer('alder'), page: true }))).toBe(200)
      expect(await inside(one), name).toBe(stays); const late = new Street(it.os); await late.go('POST', spare, {}); expect(await inside(late), name).toBe(stays); expect(await inside(other), name).toBe(true) }
  })
  it('20: whoever asks for codes over and over uses up their own', async () => {
    const sent: string[] = [], post = (async (to: RequestInfo | URL, init?: RequestInit) => { if (String(to instanceof Request ? to.url : to).endsWith('/emails')) { sent.push(String(init?.body ?? (to instanceof Request ? await to.text() : ''))); return Response.json({ id: 'r1' }) } return Response.json({ data: [] }) }) as typeof fetch
    const os = await open(undefined, { first: first(), fetch: post, address: AT }), ann = await came(os, 'ann'), until = async (many: number) => { for (let n = 0; n < 80 && sent.length < many; n += 1) await new Promise((then) => { setTimeout(then, 25) }); return sent.length }
    await ann.say('POST', '/api/services/email', { fields: { key: 're_madeupkey_long_enough', from: 'hello@hearth.test' } }); await ann.say('POST', '/api/send', { rules: { on: { email: true }, quiet: { from: '00:00', until: '00:00' }, day: {} } })
    for (let n = 0; n < 6; n += 1) await new Street(os, '203.0.113.21').go('POST', '/t/ask', { who: 'cedar@x.test' }); expect(await until(3)).toBe(3)
    await new Street(os, '203.0.113.22').go('POST', '/t/ask', { who: 'cedar@x.test' }); expect(await until(4)).toBe(4)
    // And one post box gets only so many of them in an hour, from however many.
    for (let n = 3; n < 20; n += 1) await new Street(os, `90.0.0.${n}`).go('POST', '/t/ask', { who: 'cedar@x.test' }); expect(await until(9)).toBe(8)
  })
  it('21: no page, no door', async () => { const os = await open(undefined, { address: AT }); for (const at of ['/t', '/t/prices', `/t/in/${'a'.repeat(43)}`]) expect((await new Street(os).go('GET', at)).status).toBe(404); const it = await start(); expect((await new Street(it.os).go('GET', '/t')).status).toBe(200) })
})

describe('what nobody had looked at', () => {
  it('a file brought in and undo do not lower the part ahead', async () => {
    const it = await start({ order: [order('c', 'cedar', 10_000, 'confirmed')] }, { ahead: [{ id: 'n', region: 'North', percent: '50' }] } as never), cedar = () => it.os.box.one('row', 'cedar')!; expect(await put(it.ann, edit('row', cedar(), { ...cedar(), by: 'ann', values: { ...cedar().values, region: 'North' } }))).toBe(200)
    const next = { ...cedar(), by: 'bob', values: { ...cedar().values, region: 'East' } }; expect(await put(it.bob, edit('row', cedar(), next), edit('haul', null, { id: 'ha', file: 'x.csv', table: 'firms', lines: [{ row: 'cedar', was: { region: 'North' }, now: { region: 'East' } }], by: 'bob', at: Date.now() }))).toBe(403)
    // Undo sends the step backwards, as any edit; what was packed then is asked again on the way on.
    await put(it.bob, edit('payment', null, paid('p', 'c', 5_000, { by: 'bob', for: 'deposit' }))); const was = it.order('c'), ready = step(was, 'ready'); expect(await put(it.bob, edit('order', was, ready))).toBe(200); expect(await put(it.bob, edit('order', it.order('c'), was))).toBe(200); await act(it.bob, 'bob', (box) => turnBack(box, 'p', 'wrong')); await secondYes(it.os, 'olga'); expect(await put(it.bob, edit('order', it.order('c'), { ...ready, id: 'c' }))).toBe(403)
  })
  it('a dealer who says at the checkout where their firm is does not say away what they pay ahead', async () => {
    const goods = shopHeld(), firms = { ...FIRMS, id: 'cust' } as Table, lily = { ...base, id: 'lily', table: 'cust', made: 1, order: 1, values: { name: 'Lily House', phone: '+44 20 7946 0001' } } as unknown as Row
    const all = (): Held => ({ ...goods, house: [{ ...goods.house![0]!, ahead: [{ id: 'd', is: 'dealer', percent: '50' }, { id: 'n', region: 'Northtown', percent: '1' }] } as House], person: [...(goods.person ?? []), { id: 'ann', name: 'Ann', role: '', team: '', email: '', access: 'owner' } satisfies Person], table: [...goods.table!, firms], row: [...goods.row!, lily], buyer: [{ id: 'lily', code: 'CLILY', page: true, is: 'dealer', ...base }] as Buyer[] })
    const os = await open(undefined, { first: all, address: AT }), ann = await came(os, 'ann'), one = new Street(os), { link } = await ann.say<{ link: string }>('POST', '/api/trade/link', { row: 'lily' }); await one.go('POST', new URL(link).pathname, {}); await one.go('POST', '/s/cart', { add: 'pan', qty: '1' })
    const who = { name: 'Pat Reed', phone: '+44 20 7946 0001', street: '1 Elm Row', city: 'Leeds', way: os.box.all('site')[0]!.shop!.ways![0]!.id, pay: 'delivery', firm: 'Lily House Ltd', tax: 'GB 123 4567 89', firmAt: '3 Quay, Northtown' }, said = (await one.go('POST', '/s/checkout', { ...who, do: 'review' })).text, hidden = (name: string) => [...said.matchAll(new RegExp(`name="${name}" value="([^"]+)"`, 'g'))].at(-1)?.[1] ?? ''
    expect((await one.go('POST', '/s/checkout', { ...who, do: 'place', once: hidden('once'), seen: hidden('seen'), goods: hidden('goods') })).status).toBe(303); const order = os.box.all('order').find((each) => each.placed)!; expect(os.box.one('buyer', 'lily')!.firm!.place).toBe('3 Quay, Northtown'); expect([order.row, order.ahead]).toEqual(['lily', '50'])
    const was = order.state === 'draft' ? step(order, 'confirmed', 'ann') : order; if (was !== order) expect(await put(ann, edit('order', order, was))).toBe(200); expect(await put(ann, edit('order', was, step(was, 'ready', 'ann')))).toBe(403); expect(os.box.one('order', order.id)!.ahead).toBe('50')
  })
  it('over the counter nothing leaves before its part is there', async () => {
    const drawer = { id: 'd', till: 'Till 1', at: NOW - DAY, by: 'bob', currency: 'GBP', float: 0, moves: [] } as Drawer, it = await start({ drawer: [drawer] }, AHEAD), basket = (id: string) => ({ id, lines: [line(`${id}1`, 10_000)], who: 'Cedarname', row: 'cedar' }) as Basket
    // A page that does not know the rule sells all the same, and sends what the till writes, step by step: the server says no.
    const press = async (id: string, cents: number) => {
      const held = await seen(it.bob), sent: Change[] = [], page = new Box({ read: async () => null, write: async (step: Change[]) => { sent.push(...structuredClone(step)) } } as never, { ...held, house: [{ ...held.house![0]!, me: 'bob', ahead: undefined }] } as Held)
      const said = typeof sell(page, basket(id), [{ way: 'cash', amount: cents }], drawer); await page.settled(); return { said, ...(await it.bob.put(...sent)) }
    }
    expect(await press('t1', 2_999)).toMatchObject({ said: 'object', status: 403 }); expect(it.os.box.one('order', 't1')).toBeUndefined()
    const good = await press('t2', 3_000); expect(good.why).toBeUndefined(); expect([good.status, it.os.box.one('order', 't2')!.state]).toEqual([200, 'over'])
  })
  it('a partner’s share goes back with the goods, to the cent', () => {
    const three = (count: number, price: number) => ({ lines: [line('c1', price, { count })] }), here = box({ order: [order('c', 'cedar', 0, 'over', three(3, 3_333))], payment: [paid('pc', 'c', 9_999)] }); expect(accountOf(here, 'birch').earned).toBe(499)
    comeBack(here, 'c', [{ line: 'c1', count: 1 }]); expect(accountOf(here, 'birch').earned).toBe(333); here.put('bill', bill('q', 'birch', 333, { way: 'out', shares: true, state: 'paid', paid: today })); comeBack(here, 'c', [{ line: 'c1', count: 2 }]); expect(accountOf(here, 'birch')).toMatchObject({ earned: 0, had: 333, owes: -333 })
    expect(refused(here, [{ ...edit('bill', null, bill('q2', 'birch', 1, { way: 'out', shares: true, at: Date.now() })), by: 'ann' }])).toMatch(/more than/)
  })
  it('a backup made after somebody was taken off does not hold them', async () => {
    const it = await start(), file = path(it.os.data, 'after.db'); expect(await put(it.ann, edit('buyer', it.buyer('alder'), { ...it.buyer('alder'), people: undefined }))).toBe(200); await it.os.keep.backup(file); expect(readFileSync(file).includes('Quillfeather')).toBe(false); expect(readFileSync(file).includes('Alderwall')).toBe(true)
  })
})

describe('what stays as it is once it has got so far', () => {
  it('the table, line by line', () => {
    const OTHER: Record<string, unknown> = { off: { cents: 1 }, taxIn: true, order: 'zz', ours: { name: 'x' }, way: 'out', number: 'ZZ', who: 'zz', address: 'zz', email: 'zz', lines: [], tax: '9', currency: 'EUR', sent: '2020-01-01', due: '2020-01-01', note: 'zz', run: 'zz', offset: 'zz', shares: true, row: 'zz', at: 5, market: { at: 'zz', id: 'zz' }, from: 'zz' }
    for (const one of STANDS) for (const key of one.keys) {
      const was = { ...(one.of === 'bill' ? bill('x', 'cedar', 100) : order('x', 'cedar', 100, 'confirmed')), saw: { at: 1, prices: {} }, ...(one.stays ? { state: 'paid', shares: true } : {}) } as never as Bill & Order; expect(one.from(was), `${one.of} ${key}`).toBe(true)
      const now = one.stays ? null : { ...was, [key]: OTHER[key] }, no = moves(box(), [edit(one.of, was as never, now as never)]); expect(no, `${one.of} ${key}`).toMatchObject({ of: one.of, key: one.stays ? 'state' : key }); expect(moves(box(), [edit(one.of, was as never, { ...was } as never)])).toBeUndefined()
      // And over the check every source asks.
      expect(typeof refused(box(), [{ ...edit(one.of, was as never, now as never), by: 'ann' }])).toBe('string')
    }
    // A draft is anybody's to change, but for where and when it was made; an empty place is filled once; a joined page takes its papers along.
    const draft = bill('d', 'cedar', 100, { state: 'draft' }), stood = order('o', undefined, 100, 'confirmed'); expect(moves(box(), [edit('bill', draft, { ...draft, row: 'sup', number: 'Z', lines: [] })])).toBeUndefined(); expect(moves(box(), [edit('order', stood, { ...stood, row: 'cedar' })])).toBeUndefined()
    const mine = order('o', 'alder', 100, 'confirmed'), row = box().one('row', 'alder')!; expect(moves(box(), [edit('order', mine, { ...mine, row: 'cedar' })])).toMatchObject({ key: 'row' }); expect(moves(box(), [edit('order', mine, { ...mine, row: 'cedar' }), edit('row', row, { ...row, bin: 1, joined: { to: 'cedar', by: 'ann', at: 1, moved: ['order/o'] } })])).toBeUndefined()
  })
  it('an old house has none of this and is as it was', async () => {
    const os = await open(undefined, { address: AT }), ann = await came(os, 'ann'), held = await seen(ann); expect(['ahead', 'partners', 'groups'].filter((key) => key in held.house![0]!)).toEqual([])
    const one = order('o', undefined, 100, 'draft', { currency: held.house![0]!.currency, by: 'ann' }); expect(await put(ann, edit('order', null, one))).toBe(200); for (const to of ['confirmed', 'ready', 'over']) { const was = os.box.one('order', 'o')!; expect(await put(ann, edit('order', was, step(was, to, 'ann')))).toBe(200) } expect(os.box.one('order', 'o')).not.toHaveProperty('ahead')
    const house = os.box.one('house', 'house')!; expect(await put(ann, edit('house', house, { ...house, payto: { holder: 'H', bank: 'B', number: '12345678' } }))).toBe(200)
    const was = bill('b', undefined, 100, { currency: held.house![0]!.currency, state: 'draft', by: 'ann' }); expect(await put(ann, edit('bill', null, was))).toBe(200); expect(await put(ann, edit('bill', os.box.one('bill', 'b')!, { ...os.box.one('bill', 'b')!, state: 'sent', sent: today }))).toBe(200)
  })
})
