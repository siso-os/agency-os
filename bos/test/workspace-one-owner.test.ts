// One owner and a deputy, and no second owner anywhere: every answer that somebody else has to give can still be given. A real server, made-up people.
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { newId, type Bill, type Change, type Held, type Person, type Role } from '../workspace/src/base/model.ts'
import { stockAsks } from '../workspace/src/stock/asks.ts'
import { approve, callOff, doSlip, handIn, hereIn, sendBack } from '../workspace/src/store/slips.ts'
import { nextToClose } from '../workspace/src/profit/closing.ts'
import { piecesOf } from '../workspace/src/profit/statement.ts'
import { answerToClose, askToClose, keepers } from '../workspace/src/profit/tell.ts'
import { dayKey } from '../workspace/src/fields/values.ts'
import { draftOf } from '../workspace/src/roles/ready.ts'
import { secondYes } from './second-yes.ts'
import { came, open, shutAll, type Browser } from './workspace-ways-kit.ts'

afterEach(() => shutAll())
const today = dayKey(Date.now()), last = dayKey(Date.parse(`${today.slice(0, 7)}-01T12:00`) - 86_400_000), AT = Date.parse(`${last}T05:00:00Z`)
const person = (id: string, more: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@shop.test`, access: 'member', ...more }) as Person
/** The deputy has the whole business, but not what others are paid. */
function held(): Held {
  const one = bare({ name: 'Cửa hàng mẫu', currency: 'VND', lang: 'vi' }, { id: 'own', name: 'Chủ' })
  const draft = draftOf({ all: () => [] } as never, 'manager', true), paper = (id: string, cents: number, more: object): Bill => ({ id, number: id, way: 'out', who: 'Người nhận mẫu', currency: 'VND', lines: [{ id: 'l', words: 'Khoản mẫu', count: 1, price: cents }], tax: '0', sent: last, due: last, paid: last, state: 'paid', by: 'own', at: AT, ...more }) as unknown as Bill
  return { ...one, house: [{ ...one.house![0]!, lang: 'vi', currency: 'VND' }], role: [{ ...draft, id: 'r-dep', by: 'own', at: AT, order: 1, deputy: true } as Role],
    person: [...one.person!, person('dep', { roles: ['r-dep'] })], bill: [paper('rent', 2_000_000, {})] } as Held
}
/** A customer who owes us, a supplier we owe, and one lamp on the shelf. */
const three = (one: Held): Held => ({ ...one, table: [{ id: 'goods', name: 'Sản phẩm', one: 'Sản phẩm', icon: 'Box', order: 2, by: 'own', at: AT, views: [], sell: { price: 'price' }, stock: { field: 'left', cost: 'cost', moves: [] }, fields: [{ id: 'name', name: 'Tên', type: 'text' }, { id: 'price', name: 'Giá bán', type: 'money', currency: 'VND' }, { id: 'cost', name: 'Giá vốn', type: 'money', currency: 'VND' }, { id: 'left', name: 'Tồn', type: 'number' }] }, { id: 'people', name: 'Khách', one: 'Khách', icon: 'Box', order: 1, by: 'own', at: AT, views: [], fields: [{ id: 'name', name: 'Tên', type: 'text' }] }] as never,
    row: [['c1', 'Khách Một'], ['s1', 'Nhà cung cấp mẫu']].map(([id, name]) => ({ id, table: 'people', order: 1, by: 'own', at: AT, made: AT, values: { name } })).concat({ id: 'lamp', table: 'goods', order: 1, by: 'own', at: AT, made: AT, values: { name: 'Đèn mẫu', price: 800_000, cost: 600_000, left: 1 } } as never) as never,
    order: [{ id: 'sale', number: '1', who: 'Khách Một', row: 'c1', currency: 'VND', state: 'confirmed', by: 'own', at: AT, lines: [{ id: 'l', words: 'Đèn mẫu', count: 1, price: 800_000, tax: '0' }], steps: [{ id: 's', to: 'confirmed', by: 'own', at: AT }] }] as never,
    buy: [{ id: 'buy', number: 'P-1', from: 's1', who: 'Nhà cung cấp mẫu', currency: 'VND', state: 'in', day: last, due: last, by: 'own', at: AT, lines: [{ id: 'l', stock: 'lamp', words: 'Đèn mẫu', count: 1, price: 600_000, tax: '0' }], steps: [{ to: 'in', by: 'own', at: AT }] }] as never })
async function shop(change: (held: Held) => Held = (one) => one) {
  const os = await open(undefined, { first: () => change(held()) }), people: Record<string, Browser> = {}
  const as = async <T,>(who: string, run: (box: Box) => T): Promise<{ got: T; status: number; why?: string }> => {
    const one = (people[who] ??= await came(os, who)), mine = (await one.say<{ held: Held }>('GET', '/api/all')).held, out: Change[] = []
    const box = new Box({ ...memorySource(), write: async (some: Change[]) => { out.push(...some) } } as never, mine); box.me = who
    const got = run(box); await box.settled(); if (!out.length) return { got, status: 0 }
    const sent = await one.put(...out); return { got, status: sent.status, why: sent.why }
  }
  return { os, as }
}

describe('a month is closed with one owner', () => {
  const ask = (box: Box) => askToClose(box, piecesOf(box), nextToClose(box, today)!, today), yes = (box: Box) => answerToClose(box, piecesOf(box), last.slice(0, 7), true)
  it.each([['own', 'dep'], ['dep', 'own']])('%s asks and %s says yes', async (asks, says) => {
    const { os, as } = await shop(); expect(keepers(os.box).sort()).toEqual(['dep', 'own'])
    expect(await as(asks, ask)).toMatchObject({ status: 200 }); expect((await as(asks, yes)).got).toBe('own')
    expect(await as(says, yes)).toMatchObject({ status: 200 }); expect(os.box.one('closing', last.slice(0, 7))?.state).toBe('closed')
  })
})

describe('a set-off between three is agreed to with one owner', () => {
  const path = '/api/modules/customers/tri-offset'
  const start = async (change: (held: Held) => Held = (one) => one) => { const { os } = await shop((one) => change(three(one))), own = await came(os, 'own'), id = newId(); return { os, id, own, asks: { action: 'propose', id, customerRow: 'c1', supplierRow: 's1', cents: 500_000, currency: 'VND', why: 'Ba bên đã ký' } } }
  it.each([['own', 'dep'], ['dep', 'own']])('%s asks and %s says yes, never whoever asked', async (asks, says) => {
    const { os, id, asks: body, own } = await start(), by = { own, dep: await came(os, 'dep') } as Record<string, Browser>, yes = { action: 'decide', id, approved: true }
    expect((await by[asks]!.say('POST', path, body)).status).toBe(200); expect((await by[says]!.say<{ held: Held }>('GET', '/api/all')).held.triOffset?.map((one) => one.id)).toEqual([id])
    expect((await by[asks]!.say('POST', path, yes)).status).toBe(403); expect((await by[says]!.say('POST', path, yes)).status).toBe(200)
    // Two people agreed, and no money left: nobody is told that somebody paid this alone.
    expect(os.box.all('odd')).toEqual([])
    expect([os.box.one('triOffset', id)!.state, os.box.all('payment').map((one) => one.amount)]).toEqual(['done', [500_000]])
  })
  it('is undone by the owner with a yes of the deputy, also where the deputy said yes to it before', async () => {
    const { os, id, asks, own } = await start(), dep = await came(os, 'dep')
    expect((await own.say('POST', path, asks)).status).toBe(200); expect((await dep.say('POST', path, { action: 'decide', id, approved: true })).status).toBe(200)
    expect(await own.say('POST', path, { action: 'undo', id, why: 'Ghi nhầm' })).toMatchObject({ status: 202 }); expect(os.box.one('triOffset', id)!.state).toBe('done')
    await expect(secondYes(os, 'own'), 'not whoever asked').rejects.toThrow(); await secondYes(os, 'dep'); expect(os.box.one('triOffset', id)!.state).toBe('undone')
  })
  it.each([['there is nobody else', (one: Held): Held => ({ ...one, person: one.person!.filter((each) => each.id === 'own') })], ['the deputy may not book what suppliers are paid', (one: Held): Held => ({ ...one, role: one.role!.map((each) => ({ ...each, parts: { ...each.parts, bills: { sees: 'none' } } })) as Role[] })]])('is not asked for where %s', async (_, change) => {
    const { os, own, asks } = await start(change); expect(await own.say('POST', path, asks)).toMatchObject({ status: 409, why: 'alone' }); expect(os.box.all('triOffset')).toEqual([])
  })
})

describe('a full stock count', () => {
  const named = (alone: string[]) => (one: Held): Held => { const all = three(one); return { ...all, house: [{ ...all.house![0]!, sellingPolicy: { alone } }], person: [...all.person!, person('kho', { roles: ['r-kho'] })], role: [...all.role!, { ...all.role![0]!, id: 'r-kho', deputy: false }] as Role[] } }
  const count = (n: number) => ({ do: 'count' as const, store: '', lines: [{ row: 'lamp', words: 'Đèn mẫu', n }] }), left = (box: Box) => hereIn(box, 'lamp', ''), listed = (box: Box) => box.all('odd').map((one) => [one.by, one.on.of, one.cents, one.alone, !!one.seen])
  it('is finished by a deputy the shop names, and stands among the exceptions until the owner has looked', async () => {
    const { os, as } = await shop(named(['owner', 'r-dep'])), done = await as('dep', (box) => doSlip(box, count(4)))
    expect(done.status).toBe(200); expect([os.box.all('slip')[0]!.state, left(os.box)]).toEqual(['done', 4]); expect(listed(os.box)).toEqual([['dep', 'slip', 1_800_000, true, false]])
    expect((await as('dep', (box) => callOff(box, os.box.all('slip')[0]!.id))).status).toBe(200); expect(left(os.box)).toBe(1); expect(listed(os.box)).toHaveLength(2)
  })
  it('lists nothing where the count was right, nor for the owner', async () => {
    const { os, as } = await shop(named(['owner', 'r-dep'])); expect((await as('dep', (box) => doSlip(box, count(1)))).status).toBe(200); expect((await as('own', (box) => doSlip(box, count(3)))).status).toBe(200); expect([left(os.box), listed(os.box)]).toEqual([3, []])
  })
  it('handed in by somebody else, is answered by that deputy', async () => {
    const { os, as } = await shop(named(['r-dep'])), slip = () => os.box.all('slip')[0]!
    await as('kho', (box) => handIn(box, count(2))); expect((await as('dep', (box) => stockAsks(box, 'vi').length)).got).toBe(1); expect((await as('kho', (box) => approve(box, slip().id))).got).toEqual({ why: 'state' })
    expect((await as('dep', (box) => sendBack(box, slip().id, 'Đếm lại'))).status).toBe(200); expect(slip().handed?.back?.by).toBe('dep')
    await as('kho', (box) => handIn(box, count(2), slip().id)); expect((await as('dep', (box) => approve(box, slip().id))).status).toBe(200); expect([slip().state, left(os.box), listed(os.box)]).toEqual(['done', 2, []])
  })
  it('lists it after all where the deputy changed what was counted before saying yes', async () => {
    const { os, as } = await shop(named(['owner', 'r-dep'])); await as('kho', (box) => handIn(box, count(2)))
    const slip = os.box.all('slip')[0]!; expect((await as('dep', (box) => doSlip(box, { ...slip, lines: [{ ...slip.lines[0]!, n: 4 }] }, slip.id))).status).toBe(200); expect([left(os.box), listed(os.box).length]).toEqual([4, 1])
  })
  it('waits for the owner in a shop that names nobody, on the page and at the server', async () => {
    const { os, as } = await shop(named([])); expect((await as('dep', (box) => doSlip(box, count(4)))).got).toEqual({ why: 'state' })
    await as('dep', (box) => handIn(box, count(4))); const slip = os.box.all('slip')[0]!, at = Date.now(), { handed: _handed, ...rest } = slip
    expect((await as('dep', (box) => box.put('slip', { ...rest, state: 'done', lines: [{ ...slip.lines[0]!, was: 1 }], steps: [...slip.steps, { to: 'done', by: 'dep', at }] } as never))).status).not.toBe(200); expect(left(os.box)).toBe(1)
    expect((await as('own', (box) => approve(box, slip.id))).status).toBe(200); expect([left(os.box), listed(os.box)]).toEqual([4, []])
  })
})

describe('a list price under what it cost', () => {
  const under = (reason?: string) => (box: Box) => { const row = box.one('row', 'lamp')!; return box.patch('row', 'lamp', { values: { ...row.values, price: 500_000 }, by: box.me, at: Date.now(), priceSign: { id: newId(), field: 'price', large: true, ...(reason ? { reason } : {}) } }) }
  it('goes through for the owner with a reason, and is refused without one or for a deputy', async () => {
    const { os, as } = await shop(three), price = () => [os.box.one('row', 'lamp')!.values.price, os.box.one('row', 'lamp')!.priceSign?.reason]
    expect((await as('own', under())).status).toBe(400); expect((await as('dep', under('Hàng trưng bày'))).status).toBe(400); expect(price()).toEqual([800_000, undefined])
    // Written for the owner by an app, an import or a job: not their own press, so it stays refused, reason or not.
    const was = os.box.one('row', 'lamp')!, now = { ...was, values: { ...was.values, price: 500_000 }, priceSign: { id: newId(), field: 'price', large: true, reason: 'Hàng trưng bày' } }
    await expect(os.write('own', [{ id: newId(), of: 'row', item: 'lamp', was, now, by: 'own', at: Date.now() }])).rejects.toMatchObject({ status: 400 }); expect(price()).toEqual([800_000, undefined])
    expect((await as('own', under('Hàng trưng bày'))).status).toBe(200); expect(price()).toEqual([500_000, 'Hàng trưng bày'])
  })
})
