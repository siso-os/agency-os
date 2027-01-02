// @vitest-environment node
// origin: siso build. Extensions in a whole server: their routes, pages, tools and jobs, who may reach them, and that one that breaks breaks nothing else.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { createRegistry, defineBatch, defineExtension, type Caller, type RouteContext } from '../../packages/sdk/index.ts'
import vietnam from '../../packages/vietnam/extension.ts'
import { bare } from '../bare.ts'
import type { Held, House, Person } from '../base/model.ts'
import { sqliteKeep } from './keep.ts'
import { serve, type Serving } from './server.ts'
import { WITH } from './with.ts'

const undo: (() => unknown)[] = [], AT = 'http://workspace.test'
afterEach(async () => { vi.restoreAllMocks(); for (const one of undo.splice(0).reverse()) await one() })
const person = (id: string, more: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', ...more })
const held = (house: Partial<House> = {}): Held => { const all = bare({ name: 'Harbour', ...house }, { id: 'ann', name: 'Ann' }); return { ...all, person: [...all.person!, person('bob'), person('gus', { access: 'guest' }), person('scout', { agent: true })] } }
async function open(more: Partial<Serving> = {}, house: Partial<House> = {}) {
  const at = mkdtempSync(join(tmpdir(), 'extensions-')), os = await serve({ keep: sqliteKeep(at), first: () => held(house), who: (request) => request.headers.get('x-who') ?? 'ann', ...WITH, ...more })
  undo.push(() => rmSync(at, { recursive: true, force: true }), () => os.close())
  const ask = (method: string, path: string, { who = 'ann', body, lines = {} }: { who?: string; body?: unknown; lines?: Record<string, string> } = {}) => os.fetch(new Request(AT + path, { method, headers: { 'x-who': who, ...(method === 'GET' ? {} : { origin: AT, 'content-type': 'application/json' }), ...lines }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }))
  const key = ((await (await ask('POST', '/api/keys', { body: { agent: 'scout', name: 'x' } })).json()) as { key: string }).key
  const mcp = async (method: string, params: object = {}) => (await (await os.fetch(new Request(`${AT}/mcp`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }), '198.51.100.21')).json()) as { result: { tools: { name: string }[]; content: { text: string }[]; isError?: boolean } }
  return { os, ask, mcp }
}
const atlantis = (seen: string[] = []) => createRegistry().add(defineExtension({
  contract: 1, id: 'atlantis', version: '1.0.0', name: { en: 'Atlantis' }, env: ['TIDE_KEY'],
  routes: [
    { method: 'GET', path: '/people/:id', handle: (request, { params, records, caller, house }) => Response.json({ name: records.one('person', params.id!)?.name ?? null, by: caller.id, currency: house.currency, cookie: request.headers.get('cookie'), key: request.headers.get('authorization') }, { headers: { 'set-cookie': 'a=b', 'x-more': '1' } }) },
    { method: 'GET', path: '/books', who: 'owner', handle: () => Response.json({ ok: true }) },
    { method: 'GET', path: '/broken', handle: () => { throw new Error('secret water level 9000') } },
    { method: 'GET', path: '/away', handle: () => Response.redirect('https://example.test/') },
    { method: 'GET', path: '/peeks', handle: (_request, { env }) => Response.json(env('PATH') ?? null) },
    { method: 'GET', path: '/drawn', handle: () => new Response('<script>1</script>', { headers: { 'content-type': 'text/html' } }) },
    { method: 'POST', path: '/spoil', handle: (_request, { records }) => { for (const one of records.list('person')) (one as unknown as { name: string }).name = 'gone'; return Response.json({ n: records.count('person') }) } },
  ],
  pages: [{ id: 'map', label: { en: 'Map', vi: 'Bản đồ' }, icon: 'Layers', render: ({ caller }) => `<h1>Hello ${caller.id}</h1>` }, { id: 'vault', label: { en: 'Vault' }, who: 'owner', render: () => 'gold' }],
  tools: [{ name: 'tide', about: 'Says how high the water is on a day.', input: { properties: { day: { type: 'integer' } }, required: ['day'] }, run: ({ day }, { caller }) => ({ day: day!, by: caller.id, records: 'none' }) }],
  jobs: [{ id: 'count', everyMinutes: 60, batch: defineBatch<number>({ start: 0, budget: { items: 2 }, chunk: ({ cursor, once }, { records }) => { seen.push(`${once} ${records.count('person')}`); return { cursor: cursor + 1, did: 1, done: cursor === 2 } } }) }],
}))

it('the Vietnam pack answers through what it declared, the same as through the door of the core, and the core names it nowhere', async () => {
  const { ask, mcp } = await open({}, { currency: 'VND' }), body = { line: '12 Lê Lợi', ward: 'Bến Nghé', district: 'Quận 1', province: 'TP Hồ Chí Minh' }
  const [theirs, ours] = await Promise.all([ask('POST', '/api/ext/vietnam/address/tidy', { body }), ask('POST', '/api/pack/address/tidy', { body })])
  expect([theirs.status, ours.status]).toEqual([200, 200]); const tidy = await theirs.json(); expect(tidy).toEqual(await ours.json())
  expect((await mcp('tools/list')).result.tools.map((one) => one.name)).toContain('vietnam_address_tidy')
  // An agent is told no address of a person: what the house hides from a model is hidden in an extension's answer too.
  const told = (await mcp('tools/call', { name: 'vietnam_address_tidy', arguments: body })).result.content[0]!.text
  expect(JSON.parse(told)).toMatchObject({ province: { code: '79' }, needsReview: true }); expect(told).not.toContain('Lê Lợi')
})
it('tidies no address for somebody who is not signed in, or for a guest: not at the door of the server, and not in the route itself', async () => {
  const body = { line: '12 Lê Lợi', ward: 'Bến Nghé', district: 'Quận 1', province: 'TP Hồ Chí Minh' }, { ask } = await open({ who: () => null }, { currency: 'VND' }), { ask: known } = await open({}, { currency: 'VND' })
  const stranger = await ask('POST', '/api/ext/vietnam/address/tidy', { body }); expect(stranger.status).toBe(401); expect(await stranger.text()).not.toContain('79')
  expect((await known('POST', '/api/ext/vietnam/address/tidy', { who: 'gus', body })).status).toBe(403)
  expect((await known('POST', '/api/ext/vietnam/address/tidy', { who: 'bob', body })).status).toBe(200)
  // Without the server before it: whoever mounts the route otherwise gets the same answer.
  const route = vietnam.routes![0]!, told = async (caller?: Partial<Caller>) => (await route.handle(new Request(`${AT}/address/tidy`, { method: 'POST', body: JSON.stringify(body) }), { caller } as unknown as RouteContext)).status
  expect([await told(), await told({}), await told({ id: 'gus', access: 'guest' }), await told({ id: 'bob', access: 'member' })]).toEqual([401, 401, 403, 200])
})
it('in a house with other money it is not there at all', async () => {
  const { ask, mcp } = await open({}, { currency: 'EUR' })
  expect((await ask('POST', '/api/ext/vietnam/address/tidy', { body: {} })).status).toBe(404)
  const names = (await mcp('tools/list')).result.tools.map((one) => one.name); expect(names).toContain('look'); expect(names).not.toContain('vietnam_address_tidy')
  expect((await ask('GET', '/api/hello').then((one) => one.json()) as { extensions?: unknown }).extensions).toBeUndefined()
})
it('hands a route who asks and what they may see, and lets no cookie, key or header of its own through', async () => {
  const { ask, os } = await open({ extensions: atlantis(), countryPack: undefined })
  const said = await ask('GET', '/api/ext/atlantis/people/bob', { who: 'bob', lines: { cookie: 'seat=ann', authorization: 'Bearer x' } })
  expect(await said.json()).toEqual({ name: 'bob', by: 'bob', currency: os.box.one('house', 'house')!.currency, cookie: null, key: null })
  expect(said.headers.get('set-cookie')).toBeNull(); expect(said.headers.get('x-more')).toBeNull()
  expect((await ask('GET', '/api/ext/atlantis/drawn')).headers.get('content-security-policy')).toBe('sandbox')
  expect((await ask('POST', '/api/ext/atlantis/spoil', { body: {} })).status).toBe(200); expect(os.box.one('person', 'bob')!.name).toBe('bob')
})
it('opens to nobody it is not meant for', async () => {
  const { ask } = await open({ extensions: atlantis() }), status = async (...args: Parameters<typeof ask>) => (await ask(...args)).status
  expect(await status('GET', '/api/ext/atlantis/people/bob', { who: 'gus' })).toBe(403); expect(await status('GET', '/api/ext', { who: 'gus' })).toBe(403)
  expect(await status('GET', '/api/ext/atlantis/books', { who: 'bob' })).toBe(403); expect(await status('GET', '/api/ext/atlantis/books')).toBe(200)
  expect(await status('GET', '/api/ext/atlantis/pages/vault', { who: 'bob' })).toBe(403)
  expect(await status('POST', '/api/ext/atlantis/books', { body: {} })).toBe(405); expect(await status('GET', '/api/ext/mu/books')).toBe(404); expect(await status('GET', '/api/ext/atlantis/none')).toBe(404)
  expect(await status('POST', '/api/ext/atlantis/spoil', { body: {}, lines: { origin: 'https://elsewhere.test' } })).toBe(403)
})
it('one that breaks says so, keeps its reasons to itself, and the workspace goes on', async () => {
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {}), { ask } = await open({ extensions: atlantis() })
  for (const path of ['broken', 'away', 'peeks']) { const said = await ask('GET', `/api/ext/atlantis/${path}`); expect(said.status, path).toBe(502); expect(await said.text()).not.toMatch(/9000|PATH/) }
  expect(quiet).toHaveBeenCalled(); expect((await ask('GET', '/api/hello')).status).toBe(200)
})
it('puts its pages in the menu of whoever may open them, and draws them', async () => {
  const { ask } = await open({ extensions: atlantis() }), pages = async (who: string) => ((await (await ask('GET', '/api/hello', { who })).json()) as { extensions?: { key: string }[] }).extensions?.map((one) => one.key)
  expect(await pages('ann')).toEqual(['ext-atlantis-map', 'ext-atlantis-vault']); expect(await pages('bob')).toEqual(['ext-atlantis-map']); expect(await pages('gus')).toBeUndefined()
  expect(await (await ask('GET', '/api/ext/atlantis/pages/map', { who: 'bob' })).json()).toEqual({ html: '<h1>Hello bob</h1>' })
})
it('a tool gets only what fits it', async () => {
  const { mcp } = await open({ extensions: atlantis() }), call = async (args: object) => { const { result } = await mcp('tools/call', { name: 'atlantis_tide', arguments: args }); return [result.isError ?? false, result.content[0]!.text] }
  expect(await call({ day: 3 })).toEqual([false, '{"day":3,"by":"scout","records":"none"}'])
  expect(await call({})).toEqual([true, 'day is missing.']); expect(await call({ day: 'monday' })).toEqual([true, 'day has to be: integer.']); expect((await call({ day: 1, sea: 'x' }))[0]).toBe(true)
})
it('its long job works in bites with the jobs of the house', async () => {
  const seen: string[] = [], { ask } = await open({ extensions: atlantis(seen) }), go = async () => (await ask('POST', '/api/jobs/ext-atlantis-count', { body: {} })).status
  expect(await go()).toBe(200)
  await vi.waitFor(async () => { await go(); expect(seen.length).toBeGreaterThanOrEqual(3) }, { timeout: 20_000, interval: 200 })
  expect(seen.slice(0, 3)).toEqual(['ext-atlantis-count:1:0:0 4', 'ext-atlantis-count:1:0:1 4', 'ext-atlantis-count:1:0:2 4'])
})
it('an owner hears what is used, and by whom only as a person or an agent', async () => {
  const { ask, mcp } = await open({ extensions: atlantis() })
  await ask('GET', '/api/ext/atlantis/people/bob', { who: 'bob' }); await mcp('tools/call', { name: 'atlantis_tide', arguments: { day: 1 } })
  expect((await ask('GET', '/api/adoption', { who: 'bob' })).status).toBe(403)
  const said = await (await ask('GET', '/api/adoption')).json() as { features: { feature: string }[] }
  expect(said.features.find((one) => one.feature === 'ext-atlantis')).toMatchObject({ stage: 'used', people: 1, agents: 1, agentShare: 0.5 })
  expect(JSON.stringify(said)).not.toMatch(/bob|scout|ann"|team\.test|Harbour/)
})
