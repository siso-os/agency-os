// @vitest-environment node
// A room rule speaks from the server, when what it waits for is written by anybody: nobody has to have the app open. Once each, and the cap an hour holds.
import { afterEach, expect, it } from 'vitest'
import type { Held, Kinds, Person } from '../workspace/src/base/model.ts'
import { came, edit, open, shutAll, team } from './workspace-ways-kit.ts'

afterEach(shutAll)
const base = { by: 'ann', at: 1 }
const agency = (): Held => {
  const held = team(), table = { ...base, id: 'clients', name: 'Clients', one: 'client', icon: 'Table2', order: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'mail', name: 'Email', type: 'email' }] }
  return { ...held, person: held.person as Person[], table: [table] as never, row: [{ id: 'birch', table: 'clients', order: 1, made: 1, by: 'ann', at: 1, values: { name: 'Birch', mail: 'a@birch.test' } }] as never }
}
/** Ann's room for Birch, with one rule that says each new file, at most `most` an hour. */
const ready = async (most: number) => {
  const os = await open(undefined, { first: agency }), ann = await came(os, 'ann'), at = Date.now()
  const rule: Kinds['roomrule'] = { id: 'r1', client: 'birch', room: 'birch-room', name: 'New files', when: 'file.new', words: 'New for you: {name}', on: true, most, changed: at, by: 'ann', at }
  const done = await ann.put(edit('room', null, { id: 'birch-room', name: 'Birch', kind: 'room', people: ['ann', 'bob'], order: 1, closed: true, read: {} }), edit('clientroom', null, { id: 'birch-room', client: 'birch', name: 'Birch', status: 'active', changed: at, by: 'ann', at }), edit('roomrule', null, rule))
  expect(done.status).toBe(200)
  const drop = async (who: string, id: string) => {
    const when = Date.now(), browser = await came(os, who)
    return browser.put(edit('file', null, { id, name: `${id}.jpg`, folder: null, type: 'image/jpeg', size: 3, by: who, at: when, of: 'row/birch' }), edit('driveitem', null, { id, client: 'birch', path: `${id}.jpg`, type: 'image/jpeg', size: 3, sha: id.padEnd(64, '0').replace(/[^0-9a-f]/g, 'a'), state: 'new', changed: when, seen: [], by: who, at: when }))
  }
  const said = () => os.box.all('roomrun').map((run) => [run.event, os.box.one('message', run.message)?.words, os.box.one('message', run.message)?.by])
  return { os, drop, said }
}

it('says a new file in the room although no page asked for it, once', async () => {
  const { os, drop, said } = await ready(5)
  expect((await drop('bob', 'd1')).status).toBe(200)
  expect(said()).toEqual([['d1', 'New for you: d1.jpg', 'bob']])
  expect(os.box.all('message')).toHaveLength(1)
})

it('keeps the cap an hour that was set', async () => {
  const { drop, said } = await ready(1)
  await drop('ann', 'd1'); await drop('ann', 'd2')
  expect(said().map((one) => one[0])).toEqual(['d1'])
})

it('says a post that went out once somebody else has looked at it', async () => {
  const { os, said } = await ready(5), ann = await came(os, 'ann'), bob = await came(os, 'bob'), on = Date.now() - 1000
  const post: Kinds['clientpost'] = { id: 'p1', client: 'birch', account: 'acc', form: 'post', words: 'Spring', state: 'published', post: 'p1', link: 'https://posts.example/p1', on, by: 'ann', at: on }
  const rule = os.box.one('roomrule', 'r1')!
  expect((await ann.put(edit('viewaccount', null, { id: 'acc', client: 'birch', platform: 'instagram', handle: '@birch', status: 'connected', since: on, changed: on, by: 'ann', at: on }), edit('clientpost', null, post), edit('roomrule', null, { ...rule, id: 'r2', when: 'post.out', words: 'Out: {name} {link}' }))).status).toBe(200)
  expect(said()).toEqual([])
  expect((await bob.put(edit('clientpost', post, { ...post, checked: { by: 'bob', at: Date.now() } }))).status).toBe(200)
  expect(said()).toEqual([['p1', 'Out: Spring https://posts.example/p1', 'bob']])
})

it('does not speak in the name of someone who lost access to the client', async () => {
  const { os, drop, said } = await ready(5), ann = await came(os, 'ann'), at = Date.now()
  const rule = os.box.one('roomrule', 'r1')!
  // Switch rule owner to Bob, give Bob a role without customers access, and remove Ann from the room so only Bob remains in it.
  const noClients: Kinds['role'] = { id: 'no-clients', name: 'No clients', icon: 'IdCard', order: 1, opens: [], parts: {}, tables: {}, by: 'ann', at }
  const room = os.box.one('room', 'birch-room')!
  const bob = os.box.one('person', 'bob')!
  expect((await ann.put(
    edit('role', null, noClients),
    edit('roomrule', rule, null),
  )).status).toBe(200)
  const bobBrowser = await came(os, 'bob')
  expect((await bobBrowser.put(edit('roomrule', null, { ...rule, id: 'r-bob', by: 'bob', at: at + 1, changed: at + 1 }))).status).toBe(200)
  expect((await ann.put(
    edit('person', bob, { ...bob, roles: ['no-clients'] }),
    edit('room', room, { ...room, people: ['bob'] }),
  )).status).toBe(200)
  // Ann uploads a file for Birch; Ann is not in the room and Bob (rule.by) can no longer see Birch's clients, so nothing is posted.
  expect((await drop('ann', 'd-blocked')).status).toBe(200)
  expect(said()).toEqual([])
})
