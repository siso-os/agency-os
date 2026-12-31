// A team has its customers, whoever leads it sees theirs and nobody else's, and what is not theirs is not there. On the real server, by the doors people use.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { newId, type Change, type Doc, type Held, type Kind, type Kinds, type Order, type Person, type Role, type Row, type Table } from '../workspace/src/base/model.ts'
import { teamKeeps } from '../workspace/src/customers/who.ts'
import { makeDoc } from '../workspace/src/docs/pages.ts'
import { levelOf, setLevel } from '../workspace/src/docs/share.ts'
import { roleSays } from '../workspace/src/roles/say.ts'
import { FULL, OWNLY } from '../workspace/src/roles/things.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { sees } from '../workspace/src/server/sight.ts'

const AT = 'http://team.test', folders: string[] = [], opened: Served[] = []
afterEach(async () => { for (const os of opened.splice(0)) await os.close().catch(() => {}); for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true }) })
const person = (id: string, team: string, more: Partial<Person> = {}): Person => ({ id, name: id[0]!.toUpperCase() + id.slice(1), role: '', team, email: `${id}@team.test`, access: 'member', roles: ['sales'], ...more })
const SALES: Role = { id: 'sales', name: 'Sales', icon: 'Handshake', order: 1, opens: ['customers', 'orders', 'docs'], parts: { customers: OWNLY, orders: OWNLY, docs: { sees: 'own', add: true, change: true } }, tables: { clients: OWNLY, tasks: OWNLY }, by: 'ann', at: 1 }
const table = (id: string, more: Table['fields'] = []): Table => ({ id, name: id, one: id, icon: 'Users', order: 1, by: 'ann', at: 0, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'who', name: 'Looked after by', type: 'person' }, ...more] })
const row = (id: string, who: string, on = 'clients'): Row => ({ id, table: on, order: 1, values: { name: id, who: [who] }, by: 'ann', at: 1, made: 1 })
const order = (id: string, whose: string): Order => ({ id, number: id, who: 'x', whose, lines: [], currency: 'GBP', state: 'draft', steps: [], by: 'ann', at: 1 })
const doc = (id: string, more: Partial<Doc> = {}): Doc => ({ id, parent: null, order: 1, title: id, body: [], by: 'ann', at: 1, made: 1, ...more })
// Hal leads the north, where Nia is; Sol is in the south. Each of them has one customer, one task and one order.
const first = (more: Partial<Held> = {}): Held => { const held = bare({ name: 'Team' }, { id: 'ann', name: 'Ann' }); return { ...held,
  house: [{ ...held.house![0]!, teams: [{ id: 'n', name: 'North', tone: 'info', lead: 'hal' }, { id: 's', name: 'South', tone: 'ok', lead: 'sue' }] }], role: [SALES],
  person: [...held.person!, person('hal', 'North'), person('nia', 'North'), person('sol', 'South'), person('sue', 'South')], table: [table('clients', [{ id: 'mail', name: 'Email', type: 'email' }]), table('tasks')],
  row: ['hal', 'nia', 'sol'].flatMap((id) => [row(`c-${id}`, id), row(`t-${id}`, id, 'tasks')]), order: ['hal', 'nia', 'sol'].map((id) => order(`o-${id}`, id)), ...more } }
async function open(more?: Partial<Held>) { const data = mkdtempSync(join(tmpdir(), 'os-heads-')); folders.push(data); const os = await serve({ keep: sqliteKeep(data), first: () => first(more) }); opened.push(os); return os }
const edit = <K extends Kind>(of: K, was: Kinds[K] | null, now: Kinds[K] | null): Change => ({ id: newId(), of, item: (now ?? was)!.id, was, now, by: 'x', at: 1 })
const seen = (os: Served, who: string, of: Kind) => os.box.all(of).filter((one) => sees(os.box, who, of, one as never)).map((one) => one.id).sort()
async function enter(os: Served, who: string) {
  let cookie = ''; const ask = async (method: string, path: string, body?: unknown) => { const answer = await os.fetch(new Request(AT + path, { method, headers: { ...(method === 'GET' ? {} : { origin: AT, 'content-type': 'application/json' }), ...(cookie ? { cookie } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), 'test'); const set = answer.headers.get('set-cookie'); if (set) cookie = set.split(';')[0]!; return answer }
  expect((await ask('POST', '/api/door', { link: (await os.link(who)).split('/').at(-1) })).status).toBe(200); return ask
}

describe('whoever leads a team', () => {
  it('sees the customers, tasks and orders of its people and nobody else’s; the others see their own', async () => {
    const os = await open()
    expect([seen(os, 'hal', 'row'), seen(os, 'hal', 'order')]).toEqual([['c-hal', 'c-nia', 't-hal', 't-nia'], ['o-hal', 'o-nia']])
    expect([seen(os, 'nia', 'row'), seen(os, 'nia', 'order')]).toEqual([['c-nia', 't-nia'], ['o-nia']]); expect(seen(os, 'sue', 'row')).toEqual(['c-sol', 't-sol'])
    expect([...teamKeeps(os.box)]).toEqual([['n', 2], ['s', 1]])
    // Leading a team opens nothing their role does not show at all.
    const role = os.box.one('role', 'sales')!; await os.write('ann', [edit('role', role, { ...role, parts: { customers: OWNLY }, tables: { clients: OWNLY } })]); expect([seen(os, 'hal', 'row'), seen(os, 'hal', 'order')]).toEqual([['c-hal', 'c-nia'], []])
  })
  it('looks after them: what somebody in it has may be changed, and it is told the moment the team changes', async () => {
    const os = await open(), ask = await enter(os, 'hal'), was = os.box.one('row', 'c-nia')!
    await os.write('hal', [edit('row', was, { ...was, values: { ...was.values, name: 'Better' } })]); expect(os.box.one('row', 'c-nia')!.values.name).toBe('Better')
    const all = async () => (((await (await ask('GET', '/api/all')).json()) as { held: Held }).held.row ?? []).map((one) => one.id).sort()
    expect(await all()).not.toContain('c-sol'); const sol = os.box.one('person', 'sol')!; await os.write('ann', [edit('person', sol, { ...sol, team: 'North' })]); expect(await all()).toContain('c-sol')
    const house = os.box.one('house', 'house')!; await os.write('ann', [edit('house', house, { ...house, teams: house.teams!.map((one) => (one.id === 'n' ? { ...one, lead: 'nia' } : one)) })]); expect(await all()).toEqual(['c-hal', 't-hal'])
    // Nobody puts people into a team of theirs, or makes themselves its head.
    const nia = os.box.one('person', 'nia')!; await expect(os.write('hal', [edit('person', nia, { ...nia, team: 'South' })])).rejects.toThrow(); await expect(os.write('hal', [edit('house', os.box.one('house', 'house')!, house)])).rejects.toThrow()
  })
})
describe('what is not theirs is not there', () => {
  it('answers for somebody else’s task what it answers for one that never was: never “not allowed”', async () => {
    const os = await open(), ask = await enter(os, 'nia'), says = async (item: string, now: boolean) => { const answer = await ask('POST', '/api/changes', { changes: [{ id: newId(), of: 'row', item, was: { values: { name: 'a' } }, now: now ? { values: { name: 'b' } } : null }] }); return [answer.status, (await answer.text()).replaceAll(item, '')] }
    for (const now of [true, false]) { const [hidden, never] = [await says('t-sol', now), await says('t-none', now)]; expect(hidden[0]).toBe(404); expect(hidden).toEqual(never) }
    // One of several was just thrown away by somebody else: the rest is done.
    const some = await ask('POST', '/api/changes', { changes: ['t-nia', 't-none'].map((item) => ({ id: newId(), of: 'row', item, was: { values: { name: item } }, now: { values: { name: 'both' } } })) }); expect([some.status, os.box.one('row', 't-nia')!.values.name]).toEqual([200, 'both'])
    expect(os.box.one('row', 't-sol')!.values.name).toBe('t-sol'); for (const path of ['/api/steps/', '/api/past/']) { const [hidden, never] = [await ask('GET', `${path}t-sol`), await ask('GET', `${path}t-none`)]; expect([hidden.status, await hidden.text()]).toEqual([never.status, await never.text()]) }
  })
})
describe('pages of writing, for a role that shows only what is shared', () => {
  const DOCS = [doc('open'), doc('named', { only: ['ann', 'nia'] }), doc('role', { only: ['ann', '@sales'] }), doc('inside', { parent: 'named' }), doc('must', { must: 1 }), doc('north', { way: 'North' }), doc('south', { way: 'South' }), doc('kept', { keeper: 'nia' })]
  it('has those shared by name or role, what stands in them, what they are asked to read, and their own', async () => {
    const os = await open({ doc: DOCS }); expect(seen(os, 'nia', 'doc')).toEqual(['inside', 'kept', 'must', 'named', 'north', 'role']); expect(seen(os, 'sol', 'doc')).toEqual(['must', 'role', 'south'])
    const mine = doc('mine', { by: 'nia' }); await os.write('nia', [edit('doc', null, mine)]); expect(seen(os, 'nia', 'doc')).toContain('mine'); expect(seen(os, 'sol', 'doc')).not.toContain('mine')
  })
  it('is shared with one of them without taking it from anybody, and taken back again', () => {
    const box = new Box(memorySource(), first({ doc: DOCS })), at = (who: string) => levelOf(box, box.one('doc', 'open')!, box.one('person', who)!)
    expect([at('nia'), at('ann')]).toEqual(['none', 'write']); setLevel(box, box.one('doc', 'open')!, 'nia', 'write'); expect([at('nia'), at('sol'), at('ann')]).toEqual(['write', 'none', 'write']); expect(sees(box, 'nia', 'doc', box.one('doc', 'open')!)).toBe(true); expect(box.one('doc', 'open')!.only).toBeUndefined()
    setLevel(box, box.one('doc', 'open')!, 'nia', 'none'); expect([at('nia'), at('ann'), sees(box, 'nia', 'doc', box.one('doc', 'open')!)]).toEqual(['none', 'write', false])
    expect(makeDoc(box, {}).with).toBeUndefined()
  })
  it('is said in the sentences of the role', () => {
    const box = new Box(memorySource(), first()); expect(roleSays(box, SALES, 'en')).toContain('Of the docs it sees only those shared with it.'); expect(roleSays(box, { ...SALES, parts: { docs: FULL } }, 'en').join(' ')).not.toContain('shared with it')
  })
})
