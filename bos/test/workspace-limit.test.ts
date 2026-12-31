// How much a customer may owe: inside it a sale goes ahead, over it the whole sale waits for a yes, on the page and on the server alike.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Accord, Change, Held, Order, Person, Row, Table } from '../workspace/src/base/model.ts'
import { creditOf, overLimit } from '../workspace/src/debts/limit.ts'
import { creditSays } from '../workspace/src/debts/limit-say.ts'
import { agree } from '../workspace/src/hands/answer.ts'
import { deedSays } from '../workspace/src/hands/told.ts'
import { bring, pay } from '../workspace/src/order-rules/acts.ts'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { change, CREDIT, heldAs, isFresh, needsYes, putTo } from '../workspace/src/yes/gate.ts'

const base = { by: 'ann', at: 1 }, person = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id[0]!.toUpperCase() + id.slice(1), role: '', team: '', email: `${id}@team.test`, access: 'member', ...part })
const PEOPLE: Table = { ...base, id: 'people', name: 'Customers', one: 'customer', icon: 'Users', order: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'phone', name: 'Phone', type: 'phone' }, { id: 'most', name: 'Credit limit', type: 'money' }] }
const row = (id: string, most?: number): Row => ({ ...base, id, table: 'people', order: 1, made: 1, values: { name: id, ...(most === undefined ? {} : { most }) } })
const held = (): Held => { const one = bare({ name: 'Shop', currency: 'EUR' }, { id: 'ann', name: 'Ann' }); return { ...one, person: [...one.person!, person('bob'), person('cy')], table: [PEOPLE], row: [row('kay', 100), row('free'), row('cash', 0)] } }
const box = (me = 'ann', source = memorySource(held())) => { const one = held(); return new Box(source, { ...one, house: [{ ...one.house![0]!, me }] }) }
const draft = (here: Box, id: string, who: string, cents: number): Order => here.put('order', newOrder(here, { id, who, row: who, currency: 'EUR', lines: [newLine({ id: `${id}-1`, words: 'Cloth', count: 1, price: cents })] }))
const moves = (here: Box, order: Order, state: Order['state'] = 'confirmed') => [{ of: 'order' as const, item: order.id, was: order, now: { ...order, state } }]

describe('what somebody may owe', () => {
  it('counts what stands and is not paid, and nobody without a limit is asked about', () => {
    const here = box(), one = draft(here, 'a', 'kay', 6000); expect(creditOf(here, 'kay', 'EUR')).toEqual({ limit: 10_000, owes: 0 }); expect(overLimit(here, moves(here, one))).toBeUndefined()
    bring(here, 'a', 'confirmed'); expect(creditOf(here, 'kay', 'EUR')).toEqual({ limit: 10_000, owes: 6000 }); expect(creditOf(here, 'free', 'EUR')).toBeUndefined(); expect(overLimit(here, moves(here, draft(here, 'z', 'free', 9_000_000)))).toBeUndefined()
  })
  it('is met by the sum of all orders, not by one, and money that came in makes room', () => {
    const here = box(); draft(here, 'a', 'kay', 6000); bring(here, 'a', 'confirmed'); const two = draft(here, 'b', 'kay', 4001)
    expect(overLimit(here, moves(here, two))).toEqual({ row: 'kay', currency: 'EUR', limit: 10_000, was: 6000, owes: 10_001 }); pay(here, { order: 'a', way: 'cash', amount: 1 }); expect(overLimit(here, moves(here, two))).toBeUndefined()
  })
  it('does not stop what makes nobody owe more: a payment, a note, handing over, or a sale paid at once', () => {
    const here = box(), one = draft(here, 'a', 'cash', 500), paid = { ...base, id: 'p', dir: 'in' as const, way: 'cash' as const, for: 'rest' as const, amount: 500, currency: 'EUR', order: 'a' }
    expect(overLimit(here, moves(here, one))?.limit).toBe(0); expect(overLimit(here, [...moves(here, one, 'over'), { of: 'payment', item: 'p', was: null, now: paid }])).toBeUndefined()
    const sure = here.put('order', { ...one, state: 'confirmed' }); expect(overLimit(here, moves(here, sure, 'over'))).toBeUndefined(); expect(overLimit(here, [{ of: 'order', item: 'a', was: sure, now: { ...sure, note: 'Ring first' } }])).toBeUndefined()
  })
  it('is held for an owner, who needs nobody, and so is a higher limit or none', () => {
    const here = box(), step = moves(here, draft(here, 'a', 'kay', 20_000)); expect(needsYes(here, 'bob', step)).toEqual({ gates: [CREDIT], needs: 1 }); expect(needsYes(here, 'ann', step)).toBeNull()
    const kay = here.one('row', 'kay')!, limit = (most?: number) => [{ of: 'row' as const, item: 'kay', was: kay, now: { ...kay, values: { ...kay.values, most } } as Row }]
    expect(needsYes(here, 'bob', limit(900))).not.toBeNull(); expect(needsYes(here, 'bob', limit())).not.toBeNull(); expect(needsYes(here, 'bob', limit(50))).toBeNull(); expect(needsYes(here, 'ann', limit(900))).toBeNull()
    for (const lang of ['en', 'vi'] as const) for (const all of [step, limit(900), limit()]) { const words = creditSays(here, all as Change[], lang); expect(words).toContain('kay'); expect(words).not.toMatch(/undefined|NaN|\{/) }
  })
  it('waits in a browser of one person too: the order stays a draft and somebody is asked', async () => {
    const source = memorySource(held()), here = box('bob', source); draft(here, 'a', 'kay', 20_000); await here.settled(); bring(here, 'a', 'confirmed'); const said = await here.settled()
    expect(said.state).toBe('refused'); expect(here.one('order', 'a')?.state).toBe('draft'); const [deed] = (await source.read()).deed ?? []; expect(deed).toMatchObject({ by: 'bob', state: 'asks', gates: [CREDIT] }); expect(putTo(here, deed!)).toEqual(['ann'])
  })
})
it('a sale that is written down, made ready and handed over in one step waits as one thing, and can still be agreed to', () => {
  const here = box(), one = { ...draft(here, 'a', 'kay', 20_000), state: 'confirmed' as const }; here.drop('order', 'a')
  const step = [change('order', null, one, 'bob', 1), change('order', one, { ...one, state: 'ready' }, 'bob', 2), change('order', { ...one, state: 'ready' }, { ...one, state: 'over' }, 'bob', 3)], said = heldAs(here, 'bob', step, 4)!.deed
  expect(isFresh(here, said)).toBe(true); expect(deedSays(here, said, 'en')).toBe('Write down an order for kay'); here.put('deed', said); expect(agree(here, said)).toBe('done')
  expect(here.one('order', 'a')).toMatchObject({ state: 'over' }); expect(isFresh(here, said)).toBe(false)
})
describe('on the server', () => {
  const made: string[] = [], opened: Served[] = []
  afterEach(async () => { for (const one of opened.splice(0)) await one.close().catch(() => {}); for (const one of made.splice(0)) rmSync(one, { recursive: true, force: true }) })
  it('a page that asks nobody is held all the same', async () => {
    const data = mkdtempSync(join(tmpdir(), 'os-limit-')); made.push(data); const os = await serve({ keep: sqliteKeep(data), first: held }); opened.push(os)
    const order: Order = { ...base, id: 'a', number: '1', who: 'kay', row: 'kay', currency: 'EUR', state: 'confirmed', steps: [], by: 'bob', lines: [newLine({ id: 'l', words: 'Cloth', count: 1, price: 20_000 })] }, edit = (now: Order): Change => ({ id: `c-${now.id}`, of: 'order', item: now.id, was: null, now, by: 'bob', at: 1 })
    expect((await os.write('bob', [edit(order)]))?.message).toBe('This waits for a yes from Ann.'); expect(os.box.one('order', 'a')).toBeUndefined()
    expect(await os.write('bob', [edit({ ...order, id: 'b', number: '2', lines: [{ ...order.lines[0]!, price: 10_000 }] })])).toBeNull(); expect(os.box.one('order', 'b')?.state).toBe('confirmed')
  })
  it('enforces a signed accord credit limit in non-EUR houses via POST /api/changes', async () => {
    for (const [currency, limit, over, inside] of [['USD', 10_000, 20_000, 10_000], ['VND', 500_000, 600_000, 500_000]] as const) {
      const data = mkdtempSync(join(tmpdir(), `os-limit-${currency}-`)); made.push(data)
      const accord: Accord = { ...base, id: 'ac', number: 'A0001', row: 'free', who: 'free', currency, limit, from: '2000-01-01', until: '2099-12-31', state: 'signed', signed: { name: 'Free', at: 1, from: '127.0.0.1', on: 'test', seal: 's' } }
      const first = (): Held => { const one = bare({ name: 'Shop', currency }, { id: 'ann', name: 'Ann' }); return { ...one, person: [...one.person!, person('bob')], table: [PEOPLE], row: [row('free')], accord: [accord] } }
      const os = await serve({ keep: sqliteKeep(data), first }); opened.push(os)
      const sign = async (who: string) => {
        const link = (await os.link(who)).split('/').at(-1)
        const got = await os.fetch(new Request('http://team.test/api/door', { method: 'POST', headers: { origin: 'http://team.test', 'content-type': 'application/json' }, body: JSON.stringify({ link }) }), '10.0.0.1')
        expect(got.status).toBe(200)
        return got.headers.get('set-cookie')!.split(';')[0]!
      }
      const post = (cookie: string, changes: Change[]) => os.fetch(new Request('http://team.test/api/changes', { method: 'POST', headers: { origin: 'http://team.test', cookie, 'content-type': 'application/json' }, body: JSON.stringify({ changes }) }), '10.0.0.1')
      const bob = await sign('bob'), ann = await sign('ann')
      const mkOrder = (id: string, price: number, by: string): Change => ({ id: `c-${id}`, of: 'order', item: id, was: null, now: { ...base, id, number: id, who: 'free', row: 'free', currency, state: 'confirmed', steps: [], by, lines: [newLine({ id: `l-${id}`, words: 'Cloth', count: 1, price })] }, by, at: 1 })
      // Over the signed credit limit: held for approval (202), order not written.
      const heldRes = await post(bob, [mkOrder('o-over', over, 'bob')])
      expect(heldRes.status).toBe(202)
      expect((await heldRes.json() as { asked?: { words: string } }).asked?.words).toBe('This waits for a yes from Ann.')
      expect(os.box.one('order', 'o-over')).toBeUndefined()
      // Within the signed credit limit: allowed for staff.
      const okRes = await post(bob, [mkOrder('o-ok', inside, 'bob')])
      expect(okRes.status).toBe(200)
      expect(os.box.one('order', 'o-ok')?.state).toBe('confirmed')
      // Owner can still confirm over the limit.
      const ownRes = await post(ann, [mkOrder('o-own', over, 'ann')])
      expect(ownRes.status).toBe(200)
      expect(os.box.one('order', 'o-own')?.state).toBe('confirmed')
    }
  })
})
