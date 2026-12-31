// A careless module goes through the same fetch handler and SQLite store as a real one.
import { afterEach, expect, it, vi } from 'vitest'
import type { Change } from '../workspace/src/base/model.ts'
import type { ModuleRequest } from '../workspace/src/base/server-kind.ts'
import { serverSource } from '../workspace/src/base/server.ts'
import * as packs from '../workspace/src/server-kinds.ts'
import { recordsFor, requestsOf } from '../workspace/src/server/requests.ts'
import { MOST_BYTES, MOST_CHANGES } from '../workspace/src/server/server.ts'
import { AT, edit, open, shutAll, team } from './workspace-ways-kit.ts'

afterEach(async () => { vi.restoreAllMocks(); vi.unstubAllGlobals(); await shutAll() })

async function testModule(...requests: ModuleRequest[]) {
  const real = packs.gatheredRequests()
  vi.spyOn(packs, 'gatheredRequests').mockReturnValue([...real, ...requests])
  const os = await open(undefined, { who: req => req.headers.get('user') })
  const ask = (who: string, path: string, body?: unknown, origin = AT) => os.fetch(new Request(AT + '/api' + path, {
    method: body === undefined ? 'GET' : 'POST', headers: { user: who, origin }, body: JSON.stringify(body),
  }))
  return { ask, os }
}

it('does not invoke a handler that omitted or misspelled its caller policy, even for an owner', async () => {
  const run = vi.fn(() => ({ value: 'must not run' }))
  const { ask } = await testModule(
    // @ts-expect-error Simulate a module loaded without checking its types.
    { method: 'GET', path: '/modules/test/missing', run },
    { method: 'GET', path: '/modules/test/typo', who: 'anyone', run } as unknown as ModuleRequest,
  )
  for (const path of ['missing', 'typo']) {
    expect((await ask('', '/modules/test/' + path)).status).toBe(401)
    for (const who of ['ann', 'bob', 'gus', 'scout']) expect((await ask(who, '/modules/test/' + path)).status).toBe(404)
  }
  expect(run).not.toHaveBeenCalled()
})

it('requires an explicit class of caller and refuses duplicate routes', async () => {
  const agent: ModuleRequest = { method: 'GET', path: '/modules/test/agent', who: 'agent', run: ({ who }) => ({ value: who }) }
  expect(() => requestsOf([agent, agent])).toThrow('Duplicate')
  const { ask } = await testModule(agent)
  expect(await (await ask('scout', agent.path)).json()).toEqual('scout')
  expect((await ask('ann', agent.path)).status).toBe(404)
  expect((await ask('scout', '/modules/marketing/today')).status).toBe(404)
  expect((await ask('gus', '/modules/marketing/today')).status).toBe(404)
  expect((await ask('bob', '/modules/buying/night')).status).toBe(404)
  expect((await ask('ann', '/trade/link', { row: 'one' })).status).toBe(404)
})

it('supplies detached visible records only, then subjects proposed edits to ordinary server checks', async () => {
  const path = '/modules/test/write'
  const { os, ask } = await testModule({
    method: 'POST', path, who: 'person',
    run({ here, body }) {
      expect(Object.keys(here).sort()).toEqual(['all', 'one'])
      here.one('house', 'house')!.name = 'not a save'
      expect(here.one('notice', 'private')).toBeUndefined()
      return { changes: body.changes as Change[] }
    },
  })
  os.box.put('notice', { id: 'private', to: 'ann', by: 'ann', at: 1, words: 'private' })
  await os.box.settled()
  const house = os.box.one('house', 'house')!, person = os.box.one('person', 'bob')!
  expect((await ask('bob', path, {}, 'https://elsewhere.test')).status).toBe(403)
  expect((await ask('bob', path, { data: 'x'.repeat(MOST_BYTES) })).status).toBe(413)
  expect((await ask('bob', path, { changes: [{}] })).status).toBe(400)
  expect((await ask('bob', path, { changes: [edit('house', house, { ...house, name: 'invalid' })] })).status).toBe(403)
  expect(os.box.one('house', 'house')!.name).toBe(house.name)
  const change = edit('person', person, { ...person, name: 'After' })
  expect((await ask('bob', path, { changes: [change] })).status).toBe(200)
  expect(os.box.one('person', 'bob')!.name).toBe('After')
})

it('rejects writes on reads and oversized batches produced from a tiny input', async () => {
  const person = team().person![0]!, one = edit('person', person, { ...person, name: 'Never' })
  const { ask } = await testModule(
    { method: 'GET', path: '/modules/test/get', who: 'owner', run: () => ({ changes: [one] }) },
    { method: 'POST', path: '/modules/test/many', who: 'owner', run: () => ({ changes: Array(MOST_CHANGES + 1).fill(one) }) },
    { method: 'POST', path: '/modules/test/large', who: 'owner', run: () => ({ changes: [{ ...one, id: 'x'.repeat(MOST_BYTES) }] }) },
  )
  expect((await ask('ann', '/modules/test/get')).status).toBe(404)
  for (const op of ['many', 'large']) expect((await ask('ann', '/modules/test/' + op, {})).status).toBe(413)
})

it('connects the module-owned client methods to the real handler and respects host sign-in', async () => {
  const { ask } = await testModule()
  vi.stubGlobal('fetch', (url: string) => ask('ann', url.slice(4)))
  const source = serverSource('/api', { doors: false })
  expect(source.trade).toBeUndefined()
  expect(await source.nightOrders!()).toEqual({ due: false, lines: 0 })
  expect(await source.supplierShortage!()).toEqual([])
  expect(await source.advertWork!()).toMatchObject({ things: [] })
  expect(serverSource('/api', { doors: true }).trade).toBeDefined()
  // Migrated module-owned endpoints enforce caller policy and stay reachable through module source methods.
  expect((await ask('scout', '/modules/buying/supplier-bank', { seller: 'x', revision: '' })).status).toBe(404)
  expect((await ask('scout', '/modules/supply/files', { action: 'start', size: 1, name: 'a.csv', type: 'text/csv' })).status).toBe(404)
  expect((await ask('scout', '/modules/marketing/adverts?health=1', {})).status).toBe(404)
  expect((await ask('ann', '/modules/marketing/adverts?health=1', {})).status).toBe(200)
  expect((await ask('ann', '/modules/supply/files', { action: 'start', size: 10, name: 'a.csv', type: 'text/csv' })).status).toBe(200)
  expect(typeof source.supplierBank).toBe('function')
  expect(typeof source.supplierFiles).toBe('function')
  expect(typeof source.advertRequest).toBe('function')
})

it('reads the shop once while it works, and anew after it has waited', async () => {
  const os = await open(), looked: string[] = [], live = { one: os.box.one.bind(os.box), all: ((of: 'notice') => { looked.push(of); return os.box.all(of) }) as typeof os.box.all }
  const say = (id: string, to: string, words: string) => os.box.put('notice', { id, to, by: 'ann', at: 1, words })
  say('n1', 'bob', 'first'); say('n2', 'ann', 'not for Bob')
  const here = recordsFor(live, 'bob', false), words = () => here.all('notice').map((one) => one.words)
  // A sheet weighed against five hundred products asked for every movement of stock anew for each of them.
  for (let n = 0; n < 500; n++) expect(words()).toEqual(['first'])
  expect(looked.filter((of) => of === 'notice')).toHaveLength(1); expect(here.one('notice', 'n1')).toBe(here.all('notice')[0]); expect(here.one('notice', 'n1')).not.toBe(os.box.one('notice', 'n1')); expect(here.one('notice', 'n2')).toBeUndefined()
  await Promise.resolve()
  say('n1', 'bob', 'changed'); say('n3', 'bob', 'new'); expect(words()).toEqual(['changed', 'new'])
  await Promise.resolve()
  say('n1', 'ann', 'no longer for Bob'); expect(words()).toEqual(['new']); expect(here.one('notice', 'n1')).toBeUndefined()
})
