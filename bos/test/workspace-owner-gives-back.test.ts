// What the shop lets an owner and a deputy do without a second person: money and goods back, a supplier paid, goods taken in at a cost that jumped. And everybody who still waits. A real server, and a real AI app at its door.
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Buy, Change, Drawer, Held, House, Order, Payment, Person, Role, Row, Table } from '../workspace/src/base/model.ts'
import { lookedAt } from '../workspace/src/bank/odd.ts'
import { askFor, receive, writeBuy } from '../workspace/src/buying/acts.ts'
import { bookOf } from '../workspace/src/cash/book.ts'
import { jumpsIn } from '../workspace/src/buying/jump.ts'
import { runsOf, sayPaid } from '../workspace/src/cash/runs.ts'
import { agree, deedWaits } from '../workspace/src/hands/answer.ts'
import { agreeBill, agreed } from '../workspace/src/money/agree.ts'
import { bring, pay, turnBack } from '../workspace/src/order-rules/acts.ts'
import { takeBack } from '../workspace/src/order-rules/door.ts'
import { lotsOf } from '../workspace/src/stock/stock.ts'
import { shownIn } from '../workspace/src/proof/papers.ts'
import { exchange, openDrawer } from '../workspace/src/till/acts.ts'
import { change, COST, needsYes, REVERSAL, type Whole } from '../workspace/src/yes/gate.ts'
import { connected, ON, shop } from './workspace-apps-kit.ts'
import { came, edit, shutAll, type Browser } from './workspace-ways-kit.ts'

afterEach(() => shutAll())
const at = Date.now() - 86_400_000, WHY = { reason: 'other', why: 'Ghi nhầm' } as never
const GOODS = { id: 'goods', name: 'Sản phẩm', one: 'Sản phẩm', icon: 'Box', order: 1, by: 'own', at: 1, views: [], sell: { price: 'price' }, stock: { field: 'left', moves: [] }, fields: [{ id: 'name', name: 'Tên', type: 'text' }, { id: 'price', name: 'Giá bán', type: 'money', currency: 'VND' }, { id: 'left', name: 'Tồn', type: 'number' }] } as unknown as Table
const person = (id: string, more: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@shop.test`, access: 'member', ...more }) as Person
const WORK = { sees: 'all', add: true, change: true } as const
const role = (id: string, more: Partial<Role> = {}): Role => ({ id, name: id, icon: 'User', at, by: 'own', order: 1, opens: ['till', 'orders', 'cash', 'money', 'goods', 'yes', 'buying', 'supply'], parts: { orders: WORK, bills: WORK, owed: WORK, customers: WORK, days: WORK }, tables: {}, rest: WORK, cuts: true, ...more }) as Role
const line = { id: 'l1', stock: 'lamp', words: 'Đèn mẫu', count: 3, price: 1_000_000, tax: '0' }
const PEOPLE = [person('deputy', { roles: ['deputy'] }), person('lan', { roles: ['seller'] }), person('si', { roles: ['wholesale'] }), person('kho', { roles: ['stock'] }), person('ketoan', { roles: ['books'] }), person('scout', { agent: true, boss: 'own' })]
/** A sale that is handed over and one that is not yet. Lan wrote both and took the money. */
function held(alone: string[] | undefined, people = PEOPLE): Partial<Held> {
  const one = bare({ name: 'Cửa hàng mẫu', currency: 'VND', lang: 'vi' }, { id: 'own', name: 'Chủ' }), step = (to: 'confirmed' | 'ready' | 'over') => ({ id: to, to, by: 'lan', at }), bought = { who: 'Xưởng mẫu', day: '2026-12-01', currency: 'VND', by: 'own', at, steps: [] }, sale = { who: 'Khách mẫu', currency: 'VND', by: 'lan', at, lines: [line] }
  return { house: [{ ...one.house![0]!, lang: 'vi', currency: 'VND', apps: ON, sellingPolicy: alone ? { alone } : {} }], person: [...one.person!, ...people], role: [role('deputy', { deputy: true }), role('seller'), role('wholesale'), role('stock'), role('books')], table: [GOODS],
    row: [{ id: 'lamp', table: 'goods', order: 1, by: 'own', at, made: at, lots: { by: 'first', at, on: '2026-12-01' }, values: { name: 'Đèn mẫu', price: 1_000_000 } }] as unknown as Row[],
    batch: [{ id: 'b1', row: 'lamp', code: '', came: '2026-12-01', cents: 600_000, by: 'own', at }], trip: [{ id: 't1', row: 'lamp', batch: 'b1', do: 'in', n: 8, on: '2026-12-01', by: 'own', at }, { id: 't2', row: 'lamp', batch: 'b1', do: 'out', n: 3, order: 'sale', on: '2026-12-02', by: 'lan', at }],
    order: [{ ...sale, id: 'sale', number: '1041', state: 'over', steps: [step('confirmed'), step('ready'), step('over')] }, { ...sale, id: 'next', number: '1042', who: 'Khách khác', state: 'confirmed', steps: [step('confirmed')] }] as Order[],
    buy: [{ ...bought, id: 'owed', number: 'P000001', state: 'in', lines: [{ id: 'b', stock: 'lamp', words: 'Đèn mẫu', count: 5, price: 1_000_000, batch: 'b1' }] }, { ...bought, id: 'coming', number: 'P000002', state: 'draft', lines: [{ id: 'b', stock: 'lamp', words: 'Đèn mẫu', count: 2, price: 620_000 }] }] as unknown as Buy[],
    payment: ['sale', 'next'].map((order) => ({ id: `paid-${order}`, dir: 'in', way: 'transfer', for: 'part', amount: 3_000_000, currency: 'VND', order, by: 'lan', at }) as Payment) }
}
const ALONE = ['owner', 'deputy']
/** What this person's own screen writes, sent the way the app sends it. */
async function wrote<T>(by: Browser, who: string, run: (box: Box) => T): Promise<{ got: T; out: Change[] }> {
  const mine = (await by.say<{ held: Held }>('GET', '/api/all')).held, out: Change[] = [], box = new Box({ ...memorySource(), write: async (some: Change[]) => { out.push(...some) } } as never, mine); box.me = who
  const got = run(box); await box.settled(); return { got, out }
}
/** `null`: a shop that names nobody. */
async function store(alone: string[] | null = ALONE, people = PEOPLE) {
  const os = await shop(ON, held(alone ?? undefined, people)), all: Record<string, Browser> = {}
  for (const one of ['own', ...people.filter((each) => !each.agent).map((each) => each.id)]) all[one] = await came(os, one)
  const act = async <T,>(who: string, run: (box: Box) => T) => { const { got, out } = await wrote(all[who]!, who, run), sent = out.length ? await all[who]!.put(...out) : { status: 0, why: undefined }; return { got, status: sent.status, why: sent.why } }
  const drawer = (await act('lan', (box) => openDrawer(box, 'Quầy 1', 0))).got as Drawer
  const ACTS: Record<string, (box: Box) => unknown> = {
    'a return from the order, in cash': (box: Box) => takeBack(box, 'sale', [{ line: 'l1', count: 3 }], { why: 'Đổi ý', way: 'cash', shelf: true }),
    'a return from the order, by transfer': (box: Box) => takeBack(box, 'sale', [{ line: 'l1', count: 3 }], { why: 'Đổi ý', way: 'transfer', shelf: true }),
    'a return at the till, in cash': (box: Box) => exchange(box, drawer, { key: 'k1', order: 'sale', lines: [{ line: 'l1', count: 3 }], why: 'Đổi ý', shelf: true, way: 'cash' }),
    'a return at the till, by transfer': (box: Box) => exchange(box, drawer, { key: 'k1', order: 'sale', lines: [{ line: 'l1', count: 3 }], why: 'Đổi ý', shelf: true, way: 'transfer' }),
    'money back': (box: Box) => pay(box, { order: 'sale', way: 'transfer', amount: 3_000_000, back: true, why: 'Giảm giá' } as never),
    'a payment written down wrong': (box: Box) => turnBack(box, 'paid-sale', WHY),
    'a paid sale called off': (box: Box) => bring(box, 'next', 'cancelled', 'Khách không lấy'),
    'a supplier paid': (box: Box) => askFor(box, [{ id: 'owed', amount: 5_000_000 }]),
    'goods taken in at a cost that jumped': (box: Box) => receive(box, writeBuy(box, { who: 'Xưởng mẫu', day: '2026-12-20', lines: [{ id: 'b', stock: 'lamp', words: 'Đèn mẫu', count: 2, price: 6_000_000 }] }).id),
  }
  const stands = () => ({ pays: os.box.all('bill').filter((one) => one.way === 'out' && agreed(os.box, one)).length, back: os.box.one('order', 'sale')!.back?.length ?? 0, next: os.box.one('order', 'next')!.state, out: os.box.all('payment').filter((one) => one.dir === 'back').map((one) => one.amount), left: lotsOf(os.box, os.box.one('table', 'goods')!, os.box.one('row', 'lamp')!)!.level })
  return { os, all, act, ACTS, stands, drawer, asked: () => os.box.all('deed').find((one) => one.state === 'asks'), odd: () => os.box.all('odd').map((one) => [one.by, one.cents, one.on.of]), yes: (who: string) => act(who, (box) => agree(box, box.one('deed', os.box.all('deed').find((one) => one.state === 'asks')!.id)!)) }
}
const PAY = 'a supplier paid', COMES = 'goods taken in at a cost that jumped', OFF = 'a paid sale called off', BACKS = ['a return from the order, in cash', 'a return from the order, by transfer', 'a return at the till, in cash', 'a return at the till, by transfer', 'money back', 'a payment written down wrong'], NAMES = [...BACKS, OFF, PAY, COMES], STILL = { pays: 0, back: 0, next: 'confirmed', out: [], left: 5 }
type Shop = Awaited<ReturnType<typeof store>>
/** Nothing has moved, and somebody else is asked. A bill to a supplier asks by itself; everything else is a deed. */
function waits({ os, stands, asked, odd }: Shop, name: string, who: string) {
  expect(stands()).toEqual(STILL); expect(odd()).toEqual([])
  if (name === PAY) expect(runsOf(os.box).map((one) => [one.state, one.bill.by])).toEqual([['waits', who]]); else expect(asked()!.by).toBe(who)
}

describe('an owner and a deputy need nobody else, where the shop names them', () => {
  it.each(NAMES)('%s: done at once, with their name and the sum among the exceptions', async (name) => {
    for (const who of ['own', 'deputy']) {
      const { act, ACTS, stands, asked, odd, os } = await store(), did = await act(who, ACTS[name]!)
      expect([who, did.status, did.why, asked()]).toEqual([who, 200, undefined, undefined]); expect(stands()).not.toEqual(STILL)
      expect(odd()).toEqual([name === PAY ? [who, 5_000_000, 'bill'] : name === COMES ? [who, 6_000_000, 'row'] : [who, 3_000_000, name === OFF ? 'order' : 'payment']])
      if (BACKS.includes(name)) expect(bookOf(os.box).rows.at(-1)).toMatchObject({ cents: -3_000_000, where: name.includes('cash') ? 'cash' : 'bank' })
      if (name === PAY) expect(runsOf(os.box).map((one) => one.state)).toEqual(['agreed'])
      if (name === COMES) { expect(stands().left).toBe(7); expect(os.box.all('odd')[0]!.why).toMatch(/Giá vốn của Đèn mẫu đổi từ 600\.000.* thành 6\.000\.000/) }
      await shutAll()
    }
  }, 60_000)
  it('one payment for many purchases is one line, and whoever made it says at once that the money went', async () => {
    for (const who of ['own', 'deputy']) {
      const { act, os, odd, asked, all } = await store(), more = Array.from({ length: 30 }, (_, n) => ({ ...os.box.one('buy', 'owed')!, id: `owed${n}`, number: `P0001${n}` }))
      for (const one of more) os.box.put('buy', one); await os.box.settled(); all[who] = await came(os, who)
      const paid = await act(who, (box) => askFor(box, ['owed', ...more.map((one) => one.id)].map((id) => ({ id, amount: 5_000_000 })))); expect([who, paid.status, paid.got.length]).toEqual([who, 200, 1])
      expect(os.box.all('bill')[0]!.lines).toHaveLength(31); expect(odd()).toEqual([[who, 155_000_000, 'bill']])
      const went = await act(who, (box) => sayPaid(box, runsOf(box)[0]!.id)); expect([who, went.got, went.status, went.why, asked()]).toEqual([who, true, 200, undefined, undefined])
      expect(runsOf(os.box).map((one) => one.state)).toEqual(['paid']); expect(odd()).toHaveLength(1); await shutAll()
    }
  }, 60_000)
  it('the owner marks all of them as looked at in one go, a deputy does not', async () => {
    const { act, ACTS, os } = await store(), seen = () => os.box.all('odd').map((one) => one.seen?.by); for (const name of [PAY, 'money back', OFF]) expect((await act('deputy', ACTS[name]!)).status).toBe(200)
    const all = os.box.all('odd').map((one) => one.id); await act('deputy', (box) => lookedAt(box, all, '')); expect(seen()).toEqual([undefined, undefined, undefined])
    expect((await act('own', (box) => lookedAt(box, all, ''))).status).toBe(200); expect(seen()).toEqual(['own', 'own', 'own'])
  }, 30_000)
  it('the page says that a cost jumps before anybody presses, and is silent on one that does not', async () => {
    const { os } = await store(), buy = os.box.one('buy', 'coming')!, at = (price: number) => jumpsIn(os.box, 'own', { ...buy, lines: buy.lines.map((one) => ({ ...one, price })) })
    expect(at(620_000)).toEqual([]); expect(at(6_000_000)).toEqual([{ row: 'lamp', was: 600_000, now: 6_000_000 }])
  }, 30_000)
  it('the line says nothing about a paper: what the bank has not shown is still missing', async () => {
    const { act, ACTS, os } = await store(); await act('own', ACTS[PAY]!); await act('own', ACTS['money back']!)
    const shown = shownIn(os.box as never, '2027-06-01'), one = os.box.all('odd').map((each) => each.on); expect(one.map(({ of }) => of).sort()).toEqual(['bill', 'payment'])
    for (const { of, id } of one) expect(shown(of as 'bill', id)).not.toBe('let')
  }, 30_000)
  it('also with nobody else there, and never on a small sum twice', async () => {
    const { act, ACTS, odd } = await store(ALONE, [person('lan', { roles: ['seller'] })])
    expect((await act('own', ACTS['a return from the order, in cash']!)).status).toBe(200); expect(odd()).toHaveLength(1)
  }, 30_000)
  it('writes nothing among the exceptions for what anybody may do alone', async () => {
    const { act, odd, drawer, os } = await store()
    expect((await act('deputy', (box) => exchange(box, drawer, { key: 'k1', order: 'sale', lines: [{ line: 'l1', count: 1 }], why: 'Đổi ý', shelf: true, way: 'cash' }))).status).toBe(200)
    expect((await act('deputy', (box) => receive(box, 'coming'))).status).toBe(200); expect(os.box.one('buy', 'coming')!.state).toBe('in'); expect(odd()).toEqual([])
  }, 30_000)
  it('only the one named: a deputy waits where the shop says owners only, and nobody by a role that is not there', async () => {
    for (const alone of [['owner'], ['owner', 'gone']]) { const one = await store(alone); await one.act('deputy', one.ACTS['money back']!); waits(one, 'money back', 'deputy'); await shutAll() }
  }, 30_000)
})
describe('everybody else still waits for a second person', () => {
  it.each(NAMES)('%s: a retail seller, wholesale, warehouse and accountant, and owner and deputy of a shop that names nobody', async (name) => {
    for (const [who, alone] of [['lan', ALONE], ['si', ALONE], ['kho', ALONE], ['ketoan', ALONE], ['deputy', null], ['deputy', []], ['own', null], ['own', []]] as const) {
      const one = await store(alone as string[] | null), did = await one.act(who, one.ACTS[name]!)
      // An owner paid without asking before, and does so still where nobody is named.
      if (name === PAY && who === 'own') { expect(one.stands().pays).toBe(1); expect(one.odd()).toEqual([]) }
      else { expect([who, did.status]).toEqual([who, name === PAY ? 200 : 202]); waits(one, name, who) }
      await shutAll()
    }
  }, 90_000)
  it.each(NAMES)('%s: whatever writes in their name without their own press, and the AI that works for the owner', async (name) => {
    for (const who of ['own', 'deputy', 'scout']) {
      const one = await store(), { os, all, ACTS, stands } = one, { out } = await wrote(all[who === 'scout' ? 'own' : who]!, who === 'scout' ? 'own' : who, ACTS[name]!)
      const send = (some: Change[]) => os.write(who, some.map((each) => ({ ...each, by: who, now: each.now && 'by' in each.now && each.was === null ? { ...each.now, by: who } : each.now }) as Change)).then(() => 'went', () => 'refused')
      const went = await send(out)
      // A yes of their own on the bill is refused; without it the bill waits like anybody's.
      if (name === PAY) { expect(went).toBe('refused'); expect(stands()).toEqual(STILL); await send(out.map((each) => { const { yes: _yes, ...bill } = each.now as { yes?: unknown }; return { ...each, now: bill } as Change })) }
      if (who === 'scout') { expect(stands()).toEqual(STILL); expect(one.odd()).toEqual([]) } else waits(one, name, who)
      await shutAll()
    }
  }, 90_000)
  it('an AI app with the owner\'s own sign-in waits, and the owner cannot say yes to it as somebody else', async () => {
    const { os, all, stands, asked, yes } = await store(), app = await connected(os, all.own!)
    const did = await app.tool('order', { order: '1041', pay: { amount: 1_000_000, way: 'transfer', back: true }, why: 'Giảm giá' })
    expect(did.text).toMatch(/Việc này chờ/); expect(stands()).toEqual(STILL); expect(asked()!.by).toBe('own'); expect(deedWaits(os.box, asked()!)).toEqual(['deputy'])
    expect((await yes('own')).status).not.toBe(200); expect(stands()).toEqual(STILL)
    await app.tool('order', { order: '1042', state: 'cancelled', why: 'Khách không lấy' }); expect(stands()).toEqual(STILL)
    expect((await yes('deputy')).status).toBe(200); expect(stands()).toMatchObject({ out: [1_000_000], next: 'confirmed' })
  }, 30_000)
  it('a bill an AI app writes down waits: the owner lets it through on their own screen and it is written down, a deputy does not', async () => {
    const made = { way: 'we_were_sent', who: 'Xưởng mẫu', lines: [{ words: 'Đèn mẫu', count: 1, price: 5_000_000 }], why: 'Đến hạn' }
    const { os, all, yes, stands, odd } = await store(), app = await connected(os, all.own!)
    expect((await app.tool('bill', { ...made, state: 'paid' })).wrong).toBe(true); await app.tool('bill', { ...made, state: 'sent' }); expect(os.box.all('bill')).toEqual([])
    const asks = os.box.all('deed')[0]!, bill = asks.changes[0]!
    os.box.put('deed', { ...asks, id: 'theirs', by: 'deputy', changes: [{ ...bill, id: 'c2', item: 'b2', by: 'deputy', now: { ...bill.now, id: 'b2', who: 'Xưởng khác', by: 'deputy' } }] } as never); await os.box.settled()
    expect((await yes('own')).status).toBe(200); expect(stands().pays).toBe(1); expect(odd()).toEqual([['own', 5_000_000, 'bill']])
    const said = await yes('deputy'); expect([said.status, said.why]).toEqual([403, 'Khoản chi này phải do người khác duyệt.']); expect(stands().pays).toBe(1)
  }, 30_000)
  it('an app does not mark a bill as paid that no person said yes to', async () => {
    const { os, all, act } = await store(), { out } = await wrote(all.own!, 'own', (box) => askFor(box, [{ id: 'owed', amount: 5_000_000 }])), { yes: _yes, ...bill } = out[0]!.now as { yes?: unknown }
    await os.write('own', [{ ...out[0]!, now: bill } as Change]); const id = os.box.all('bill')[0]!.id, app = await connected(os, all.own!), paid = () => app.tool('bill', { bill: `bill/${id}`, state: 'paid', why: 'Đã trả' })
    expect((await paid()).wrong).toBe(true); expect((await act('own', (box) => agreeBill(box, box.one('bill', id)!, ''))).status).toBe(200); expect((await paid()).wrong).toBe(false)
  }, 30_000)
  it('a deputy says yes to no bill of their own that was already asked for, and the owner does', async () => {
    const { os, act, all, stands } = await store(), { out } = await wrote(all.deputy!, 'deputy', (box) => askFor(box, [{ id: 'owed', amount: 5_000_000 }])), { yes: _yes, ...bill } = out[0]!.now as { yes?: unknown }
    await os.write('deputy', [{ ...out[0]!, now: bill } as Change]); const own = (who: string) => act(who, (box) => agreeBill(box, box.all('bill')[0]!, ''))
    expect((await own('deputy')).status).not.toBe(200); expect(stands().pays).toBe(0); expect((await own('own')).status).toBe(200); expect(stands().pays).toBe(1)
  }, 30_000)
  it('an owner who undoes a set-off, of two or of three, or turns round what one wrote', async () => {
    const { os } = await store()
    for (const who of ['own', 'deputy']) {
      const paid = os.box.one('payment', 'paid-sale')!, turned = { ...paid, id: 'turned', dir: 'back', turns: paid.id, by: who } as Payment
      const held = (...more: Whole[]) => needsYes(os.box, who, [change('payment', null, { ...turned, way: more.length ? 'transfer' : 'other' }, who, at), ...more], [], undefined, true)
      for (const of of ['offset', 'triOffset'] as const) expect(held({ id: 'c', of, item: 'o', was: { id: 'o' }, now: { id: 'o' }, by: who, at } as Whole)).toEqual({ gates: [REVERSAL], needs: 1 })
      expect(held()).toEqual({ gates: [REVERSAL], needs: 1 }); expect(needsYes(os.box, who, [change('payment', null, turned, who, at)], [], undefined, true)).toBeNull()
    }
  }, 30_000)
  it('a second person is asked about the cost, by its own name', async () => {
    const { act, ACTS, asked } = await store(); await act('lan', ACTS[COMES]!); expect(asked()!.gates).toEqual([COST])
  }, 30_000)
  it('cannot be switched on by anybody but an owner', async () => {
    const { os, all } = await store(null), was = os.box.one('house', 'house')!, put = (who: string, alone: unknown) => all[who]!.put(edit('house', was, { ...was, sellingPolicy: { alone } as House['sellingPolicy'] }))
    for (const who of ['lan', 'si', 'deputy']) expect((await put(who, ALONE)).status).not.toBe(200)
    for (const wrong of ['owner', [1]]) expect((await put('own', wrong)).status).not.toBe(200)
    expect((await put('own', ALONE)).status).toBe(200); expect(os.box.one('house', 'house')!.sellingPolicy).toEqual({ alone: ALONE })
  }, 30_000)
})
describe('who says yes to money back', () => {
  it.each(NAMES.filter((name) => name.includes('from the order') || name === 'money back'))('%s: nothing moves before the yes, and then the money stands in the cash book', async (name) => {
    const { act, ACTS, os, yes } = await store(null), book = () => bookOf(os.box).rows.map((one) => [one.where, one.cents]), was = book(); expect((await act('lan', ACTS[name]!)).status).toBe(202); expect(book()).toEqual(was)
    expect((await yes('own')).status).toBe(200); expect(book()).toEqual([...was, [name.includes('cash') ? 'cash' : 'bank', -3_000_000]])
  }, 30_000)
  it.each(['a return from the order, in cash', 'a return at the till, by transfer'] as const)('%s: an owner or a role the shop named, nobody else', async (name) => {
    const { act, ACTS, asked, os, yes, stands } = await store(); expect((await act('lan', ACTS[name]!)).status).toBe(202)
    expect(deedWaits(os.box, asked()!).sort()).toEqual(['deputy', 'own']); await yes('kho').catch(() => undefined); expect(stands()).toEqual(STILL)
    expect((await yes('deputy')).status).toBe(200); expect(stands()).toMatchObject({ back: 1, out: [3_000_000], left: 8 })
  }, 30_000)
  it('everybody who works there, where the shop named no role', async () => {
    const { act, ACTS, yes, stands } = await store(null); expect((await act('lan', ACTS['a return at the till, by transfer']!)).status).toBe(202); expect((await yes('kho')).status).toBe(200); expect(stands().back).toBe(1)
  }, 30_000)
})
