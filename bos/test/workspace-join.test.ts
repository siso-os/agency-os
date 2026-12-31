// No customer twice: a number that is somebody's already, two pages that become one, the yes it needs when money goes with it, and split again.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join as at } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { newId, type Call, type Change, type Deed, type Held, type Order, type Person, type Row, type Table } from '../workspace/src/base/model.ts'
import { everyDue } from '../workspace/src/calls/who.ts'
import { fillsOf, join, joinedTo, movesOf, pagesOf, split, twinOf } from '../workspace/src/customers/join.ts'
import { whoHas } from '../workspace/src/customers/who.ts'
import { knownOf } from '../workspace/src/customers/book.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { needsYes } from '../workspace/src/yes/gate.ts'

const folders: string[] = [], opened: Served[] = []
afterEach(async () => { for (const os of opened.splice(0)) await os.close().catch(() => {}); for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true }) })
const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id[0]!.toUpperCase() + id.slice(1), role: '', team: '', email: `${id}@team.test`, access: 'member', ...part })
const base = { by: 'ann', at: 1 }, text = (id: string, type = 'text') => ({ id, name: id, type }) as Table['fields'][number]
const PEOPLE: Table = { ...base, id: 'people', name: 'Customers', one: 'customer', icon: 'Users', order: 1, views: [], fields: [text('name'), text('phone', 'phone'), text('email', 'email'), text('note', 'long')] }
const STAFF: Table = { ...base, id: 'staff', name: 'Their people', one: 'person', icon: 'Users', order: 2, views: [], fields: [text('name'), text('phone', 'phone'), { ...text('of', 'link'), to: 'people' }] }
const row = (id: string, table: string, values: Row['values']): Row => ({ ...base, id, table, order: 1, made: 1, values })
const CALL: Call = { id: 'rang', to: 'lan2', name: 'Lan', why: 'quiet', how: 'spoke', by: 'mia', at: 5, words: 'Rings back.' }
const held = (more: Partial<Held> = {}): Held => { const one = bare({ name: 'Shop', currency: 'VND' }, { id: 'ann', name: 'Ann' }); return { ...one, person: [...one.person!, PERSON('mia'), ...(more.person ?? [])], table: [PEOPLE, STAFF], call: [CALL],
  row: [row('lan', 'people', { name: 'Lan', phone: '0944 000 201' }), row('lan2', 'people', { name: 'Lan N', phone: '+84 987 000 201', email: 'lan@home.test' }), row('minh', 'people', { name: 'Minh', phone: '0911000111' }), row('tu', 'staff', { name: 'Tu', phone: '0911 000 111', of: ['lan2'] })] } }
const sold = (box: Box, who: string): Order => box.put('order', newOrder(box, { id: `o-${who}`, who, row: who, at: 10, state: 'over', lines: [newLine({ id: 'l', words: 'Chair', count: 1, price: 90_000 })] }) as Order)
const page = (me: string, more?: Partial<Held>) => { const box = new Box({ read: async () => ({}), write: async () => {} }, held(more)); box.me = me; return box }
const rowOf = (box: Pick<Box, 'one'>, id: string) => box.one('row', id)!

describe('a number that is somebody’s already', () => {
  it('names whose it is, however it was written, and lets a firm and its people share one', () => {
    const box = page('ann'); expect(whoHas(box, '84944000201')?.id).toBe('lan'); expect(whoHas(box, '0999 / 0987.000.201')?.id).toBe('lan2'); expect(whoHas(box, '0944 000 201', { but: 'lan' })).toBeUndefined(); expect(whoHas(box, '')).toBeUndefined()
    expect(whoHas(box, '0911000111', { table: 'people' })?.id).toBe('minh'); expect(whoHas(box, '0911000111', { table: 'staff' })?.id).toBe('tu'); expect(twinOf(box, PEOPLE, rowOf(box, 'minh'))).toBeUndefined()
  })
  it('is refused to an agent, who is told whom to change instead', () => {
    const box = page('scout', { person: [PERSON('scout', { agent: true, may: { rows: 'alone' } })] }), put = (given: object) => act(box, 'scout', 'put_rows', { table: 'people', rows: [given] }).text
    expect(put({ values: { name: 'Lan Nguyen', phone: '0944000201' } })).toContain('Lan (row/lan) has this phone number already'); expect(put({ row: 'minh', values: { phone: '0944 000201' } })).toContain('row/lan'); expect(box.all('row')).toHaveLength(4)
    expect(put({ row: 'lan', values: { phone: '+84944000201' } })).toContain('Changed')
  })
})
describe('two pages for one customer', () => {
  it('become one with everything of both, and two again with what was theirs', () => {
    const box = page('ann'), before = structuredClone([rowOf(box, 'lan').values, rowOf(box, 'lan2').values, rowOf(box, 'tu').values]); sold(box, 'lan'); sold(box, 'lan2')
    expect(movesOf(box, 'lan2')).toEqual({ orders: 1, bills: 0, talks: 0 }); expect(fillsOf(box, PEOPLE, rowOf(box, 'lan'), rowOf(box, 'lan2'))).toEqual({ phone: '0944 000 201 / +84 987 000 201', email: 'lan@home.test' })
    expect(join(box, PEOPLE, rowOf(box, 'lan'), rowOf(box, 'lan2'))).toBe(true)
    expect(knownOf(box).get('lan')).toMatchObject({ times: 2 }); expect(knownOf(box).has('lan2')).toBe(false); expect(rowOf(box, 'tu').values.of).toEqual(['lan']); expect(rowOf(box, 'lan2').bin).toBeTruthy(); expect(whoHas(box, '0987000201')?.id).toBe('lan')
    expect(joinedTo(box, 'lan').map((one) => one.id)).toEqual(['lan2']); expect([...pagesOf(box, 'lan')]).toEqual(['lan', 'lan2'])
    expect(join(box, PEOPLE, rowOf(box, 'lan'), rowOf(box, 'lan2'))).toBe(false); expect(join(box, PEOPLE, rowOf(box, 'lan'), rowOf(box, 'lan'))).toBe(false)
    box.put('order', { ...sold(box, 'lan'), id: 'later' })
    expect(split(box, rowOf(box, 'lan2'))).toBe(false)
    const clean = page('ann')
    expect(join(clean, PEOPLE, rowOf(clean, 'lan'), rowOf(clean, 'lan2'))).toBe(true)
    expect(split(clean, rowOf(clean, 'lan2'))).toBe(true)
    expect([rowOf(clean, 'lan').values, rowOf(clean, 'lan2').values, rowOf(clean, 'tu').values]).toEqual(before)
    expect(box.one('order', 'o-lan2')?.row).toBe('lan'); expect(box.one('order', 'later')?.row).toBe('lan'); expect(rowOf(clean, 'lan2').bin).toBeUndefined(); expect(split(clean, rowOf(clean, 'lan2'))).toBe(false)
  })
  it('leaves what was changed since as it was changed', () => { const box = page('ann'); join(box, PEOPLE, rowOf(box, 'lan'), rowOf(box, 'lan2')); box.patch('row', 'lan', { values: { ...rowOf(box, 'lan').values, email: 'new@home.test' } }); split(box, rowOf(box, 'lan2')); expect(rowOf(box, 'lan').values).toEqual({ name: 'Lan', phone: '0944 000 201', email: 'new@home.test' }) })
  it('counts what was said to either as said to them', () => { const box = page('ann'); box.put('call', { ...CALL, id: 'again', at: Date.now() - 90_000_000, again: '2026-01-01' }); join(box, PEOPLE, rowOf(box, 'lan'), rowOf(box, 'lan2')); expect(everyDue(box).filter((one) => one.why === 'again').map((one) => one.id)).toEqual(['lan']) })
})
describe('money goes with it', () => {
  const step = (box: Box): Change[] => { const from = box.changes.length; join(box, PEOPLE, rowOf(box, 'lan'), rowOf(box, 'lan2')); return box.changes.slice(from) }
  it('so somebody else says yes, and whoever asked never does; even a lone owner waits', () => {
    const money = page('ann'); sold(money, 'lan2'); const some = step(money); expect(needsYes(page('ann'), 'mia', some)).toEqual({ gates: ['joins'], needs: 1 }); expect(needsYes(page('ann'), 'ann', some)).toEqual({ gates: ['joins'], needs: 1 })
    const two = page('ann', { person: [PERSON('olga', { access: 'owner' })] }); expect(needsYes(two, 'ann', some)).toEqual({ gates: ['joins'], needs: 1 }); expect(needsYes(two, 'ann', some, ['olga'])).toBeNull(); expect(needsYes(two, 'ann', step(page('ann')))).toBeNull()
  })
  it('holds on the real server until then, and is made once', async () => {
    const data = mkdtempSync(at(tmpdir(), 'os-join-')); folders.push(data)
    const mine = page('ann'); const order = sold(mine, 'lan2'), os = await serve({ keep: sqliteKeep(data), first: () => ({ ...held(), order: [order] }) }); opened.push(os)
    const mia = new Box({ read: async () => ({}), write: async () => {} }, { ...held(), order: [order] }); mia.me = 'mia'; const asked = await os.write('mia', step(mia))
    expect(asked?.deed).toBeTruthy(); expect(os.box.one('order', order.id)?.row).toBe('lan2'); const deed = os.box.one('deed', asked!.deed) as Deed; expect(deed).toMatchObject({ state: 'asks', gates: ['joins'], by: 'mia' })
    const yes = (who: string) => os.write(who, [...deed.changes.map((one) => { const here = os.box.one(one.of, one.item) ?? null; return { ...one, id: newId(), was: one.was && here, now: { ...here, ...one.now } as never } }), { id: newId(), of: 'deed', item: deed.id, was: deed, now: { ...deed, state: 'done', said: { by: who, at: 5 } }, by: who, at: 5 }])
    await expect(yes('mia')).rejects.toThrow(); expect(os.box.one('order', order.id)?.row).toBe('lan2')
    await yes('ann'); expect(os.box.one('order', order.id)?.row).toBe('lan'); expect(os.box.one('row', 'lan2')?.joined?.to).toBe('lan')
  })
})
