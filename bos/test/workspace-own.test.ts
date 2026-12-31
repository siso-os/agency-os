// A business's own blocks: found where they stand, on and off with one switch, and a server each that nobody gets past the workspace to.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { modulesFor } from '../workspace/src/all.tsx'
import { bare } from '../workspace/src/bare.ts'
import type { Module } from '../workspace/src/modules.tsx'
import { among, block, insteadOf, made, present, standing, turned, type Block, type MakeBlock } from '../workspace/src/own/block.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { hands } from '../workspace/src/hands/mcp.ts'
import { pagesOf } from '../workspace/src/roles/pages.ts'
import { answers, door, handsOf, pageFor, plainly, through, type Door, type OwnDoor, type OwnHands } from '../workspace/src/server/own.ts'
import { inside } from '../vite.mjs'
import { passFor, passOf } from '../workspace/src/server/pass.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { sees } from '../workspace/src/server/sight.ts'

const page = () => null, file = (id: string, more: Partial<Block> = {}, called = id): [string, { default: MakeBlock }] => [`../../own/${id}/block.tsx`, { default: block((t) => ({ id: called, label: t(`${id} in English`, `${id} tiếng Việt`), icon: null, page, ...more })) }]
const files = (...all: [string, { default: MakeBlock }][]) => Object.fromEntries(all), names = (all: Module[]) => all.map((one) => one.id)
const all = (...own: [string, { default: MakeBlock }][]) => among(modulesFor('en'), made(files(...own), 'en'))

describe('own blocks among the places of the workspace', () => {
  it('are found by their folder and speak both languages', () => {
    expect(made(files(file('stall'), file('debts')), 'vi').map((one) => [one.id, one.label])).toEqual([['debts', 'debts tiếng Việt'], ['stall', 'stall tiếng Việt']])
    expect(() => made(files(file('stall', {}, 'shop')), 'en')).toThrow('own/stall/block.tsx calls itself "shop"')
  })
  it('stand after the day, and say what is wrong before anybody opens the page', () => {
    const shown = names(all(file('debts'), file('stall'))); expect(shown.slice(0, 4)).toEqual(['home', 'day', 'debts', 'stall'])
    // The Library is no place of one business alone: it stands beside Docs, or last where there are none.
    const kept = names(all(file('debts'), file('library'))); expect(kept.slice(0, 3)).toEqual(['home', 'day', 'debts']); expect(kept[kept.indexOf('docs') + 1]).toBe('library'); expect(names(among([], made(files(file('library'), file('stall')), 'en')))).toEqual(['stall', 'library'])
    expect(() => all(file('debts', { instead: 'nothing' }))).toThrow('no place "nothing"'); expect(() => all(file('stall', { needs: ['debts'] }))).toThrow('own/stall needs own/debts')
  })
  it('keep their name when a newer workspace has a place that is called the same', () => { const found = all(file('money')).filter((one) => one.id === 'money'); expect(found.map((one) => one.label)).toEqual(['money in English']) })
  it('take the place of one of ours while they are on, and give it back', () => {
    const places = all(file('debts', { instead: 'money' })), whole = { places: [] as string[] }
    expect(names(standing(places, whole))).toContain('debts'); expect(names(standing(places, whole))).not.toContain('money'); expect(insteadOf(places, whole, 'money')?.id).toBe('debts')
    const off = { places: turned(places, whole, 'debts', false) }; expect(names(standing(places, off))).toContain('money'); expect(names(standing(places, off))).not.toContain('debts'); expect(names(standing(places, off))).toHaveLength(names(standing(places, whole)).length)
    expect(off.places).toEqual(['-debts']); expect(turned(places, off, 'debts', true)).toEqual([])
  })
  it('go on with what they need, and off with what needs them', () => {
    const places = all(file('stall', { needs: ['goods'] }), file('goods', { needs: ['prices'] }), file('prices')), none = { places: ['home'] }
    expect(turned(places, none, 'stall', true)).toEqual(['home', 'goods', 'prices', 'stall']); expect(turned(places, { places: turned(places, none, 'stall', true) }, 'prices', false)).toEqual(['home'])
  })
  it('take part nowhere while they are off, and stay in the list that puts them on again', () => {
    const places = all(file('debts')), own = new Set(['debts']), off = { places: turned(places, { places: [] }, 'debts', false) }
    expect(names(present(places, off, own))).not.toContain('debts'); expect(names(present(places, { places: turned(places, off, 'debts', true) }, own))).toContain('debts')
    // One of ours goes the same way, but for what the others stand on: that is only out of the menu, and what is kept in it is still found.
    const less = { places: turned(places, { places: turned(places, { places: [] }, 'money', false) }, 'people', false) }, there = names(present(places, less, own)), menu = names(standing(places, less))
    expect(there).not.toContain('money'); expect(there).toContain('people'); expect(there).toContain('settings'); expect(menu).not.toContain('money'); expect(menu).not.toContain('people')
  })
  it('the kit itself has none', () => { expect(names(modulesFor('en'))).toEqual(names(among(modulesFor('en'), []))) })
})

const AT = 'http://team.test', KEY = 'a key both have', folders: string[] = [], opened: Served[] = []
afterEach(async () => { vi.unstubAllGlobals(); for (const os of opened.splice(0)) await os.close(); for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true }) })
async function open(doors: Record<string, Door | OwnDoor>) {
  const own = Object.fromEntries(Object.entries(doors).map(([name, one]) => [name, typeof one === 'function' ? { open: one } : one]))
  const data = mkdtempSync(join(tmpdir(), 'os-own-')), held = bare({ name: 'Team' }, { id: 'ann', name: 'Ann' }); folders.push(data)
  const os = await serve({ keep: sqliteKeep(data), first: () => ({ ...held, person: [...held.person!, { ...held.person![0]!, id: 'gus', name: 'Gus', access: 'guest' }] }), own }); opened.push(os)
  const enter = async (who: string) => { const said = await os.fetch(new Request(`${AT}/api/door`, { method: 'POST', headers: { origin: AT }, body: JSON.stringify({ link: (await os.link(who)).split('/').at(-1) }) })), cookie = said.headers.get('set-cookie')!.split(';')[0]!; return (path: string, how: RequestInit = {}) => os.fetch(new Request(AT + path, { ...how, headers: { origin: AT, cookie, ...(how.headers as Record<string, string>) } })) }
  return { os, enter, ann: await enter('ann'), gus: await enter('gus') }
}
describe('what a block has for agents', () => {
  const PAPER = 'papers/abc', papers: OwnHands = { find: async (words, who) => `\n\nIn the papers, for ${who.name}:\n- ${PAPER} ${words}`, open: async (at) => (at.startsWith('papers/') ? `The paper ${at}` : null) }
  async function team(blocks: Record<string, OwnHands>) {
    const { os } = await open({}), ann = os.box.one('person', 'ann')!, own = Object.fromEntries(Object.entries(blocks).map(([name, hands]) => [name, { open: () => new Response(), hands }]))
    const put = (of: 'person' | 'house', item: string, now: object) => os.write('ann', [{ id: `${item}-${Math.random()}`, of, item, was: os.box.one(of, item) ?? null, now: now as never, by: 'ann', at: 1 }]); await put('person', 'scout', { ...ann, id: 'scout', name: 'Scout', access: 'member', agent: true, boss: 'ann' })
    const call = async (name: string, given: object) => { const said = await hands(new Request(`${AT}/mcp`, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: given } }) }), 'scout', os.box, sees, handsOf(own, os.box, 'scout', (one) => pagesOf(os.box, one))), { result } = await said.json() as { result: { isError?: boolean; content: { text: string }[] } }; return { wrong: !!result.isError, text: result.content[0]!.text } }
    return { os, put, call }
  }
  it('is found and opened with the tools they know, beside what the workspace has', async () => {
    const { call } = await team({ papers }); expect(await call('find', { words: 'mooring' })).toEqual({ wrong: false, text: 'Nothing has “mooring” in it.\n\nIn the papers, for Scout:\n- papers/abc mooring' })
    expect(await call('open', { what: PAPER })).toEqual({ wrong: false, text: 'The paper papers/abc' }); expect((await call('open', { what: 'person/ann' })).text).toContain('Ann'); expect((await call('open', { what: 'nowhere/abc' })).wrong).toBe(true)
  })
  it('stays shut while the block is off, the agent is off or everybody was told to stand still', async () => {
    const { os, put, call } = await team({ papers }), house = os.box.one('house', 'house')!, scout = os.box.one('person', 'scout')!
    const shut = async () => { const found = await call('find', { words: 'mooring' }), opened = await call('open', { what: PAPER }); expect(found.text).not.toContain('In the papers'); expect(opened.text).not.toContain('The paper'); expect(opened.wrong).toBe(true) }
    await put('house', 'house', { ...house, places: ['home', 'docs'] }); await shut(); await put('house', 'house', { ...house, still: true }); await shut(); await put('house', 'house', house); await put('person', 'scout', { ...scout, off: true }); await shut()
  })
  it('takes nothing away when it does not answer', async () => {
    const { call } = await team({ papers, broken: { find: async () => { throw new Error('nobody home') }, open: async () => { throw new Error('nobody home') } } })
    expect((await call('find', { words: 'mooring' })).text).toContain(PAPER); expect((await call('open', { what: PAPER })).text).toBe('The paper papers/abc')
  })
})
describe('the server of a block', () => {
  it('is asked only by who works here, is told who that is, and is silent when it is switched off', async () => {
    const { os, ann, gus } = await open({ debts: door(async (request, who, box) => Response.json({ who, path: new URL(request.url).pathname + new URL(request.url).search, body: await request.text(), people: box.all('person').length })) })
    expect(await (await ann('/api/own/debts/list?late=1', { method: 'POST', body: 'hello' })).json()).toEqual({ who: { id: 'ann', name: 'Ann', access: 'owner' }, path: '/list?late=1', body: 'hello', people: 2 })
    expect((await os.fetch(new Request(`${AT}/api/own/debts/list`))).status).toBe(401); expect((await gus('/api/own/debts/list')).status).toBe(403); expect((await ann('/api/own/stall/list')).status).toBe(404)
    expect((await ann('/api/own/debts/paid', { method: 'POST', headers: { origin: 'https://elsewhere.test' } })).status).toBe(403)
    const house = os.box.one('house', 'house')!; await os.write('ann', [{ id: 'off', of: 'house', item: 'house', was: house, now: { ...house, places: ['home', 'docs'] }, by: 'ann', at: 1 }]); expect((await ann('/api/own/debts/list')).status).toBe(404)
  })
  it('may stand behind several blocks at once: what belongs to one that is off is shut, whatever way it is written', async () => {
    const { os, ann } = await open({ shop: { open: () => new Response('ok'), parts: { debts: ['/api/debt'], stall: ['/api/pos', '/api/receipt'] } } }), at = async (path: string) => (await ann(`/api/own/shop${path}`)).status
    expect([await at('/api/debt/list'), await at('/api/pos'), await at('/api/session')]).toEqual([200, 200, 200])
    const house = os.box.one('house', 'house')!, set = (places: string[], n: string) => os.write('ann', [{ id: n, of: 'house', item: 'house', was: os.box.one('house', 'house')!, now: { ...house, places }, by: 'ann', at: 1 }])
    await set(['home', 'debts'], 'one'); expect([await at('/api/debt/list'), await at('/api/pos'), await at('/api/receipt/9'), await at('/api/session')]).toEqual([200, 404, 404, 200])
    expect([await at('/api//pos'), await at('/api/%70os/x'), await at('/API/POS'), await at('/api/x/..%2fpos'), await at('/api/debt/%2e%2e/pos'), await at('/api/debt%2f..%2fpos'), await at('/api/pos%00'), await at('/api/pos;x=1')]).toEqual(Array(8).fill(404))
    await set(['home'], 'none'); expect([await at('/api/debt/list'), await at('/api/session')]).toEqual([404, 404])
    expect(answers({ places: [] }, 'shop', { open: () => new Response(), parts: { debts: ['/api/debt'] } }, '/%')).toBe(false)
  })
  it('is shut to somebody whose role does not open that block, and open to who has none', async () => {
    const { os, ann, enter } = await open({ shop: { open: () => new Response('ok'), parts: { debts: ['/api/debt'], stall: ['/api/pos'] } }, notes: () => new Response('ok') }), role = { id: 'desk', name: 'Desk', icon: 'IdCard', order: 1, by: 'ann', at: 1, opens: ['stall'], parts: {}, tables: {} }
    const bob = { ...os.box.one('person', 'ann')!, id: 'bob', name: 'Bob', access: 'member' as const }; await os.write('ann', [{ id: 'one', of: 'person', item: 'bob', was: null, now: bob, by: 'ann', at: 1 }])
    const get = await enter('bob'), at = async (ask: typeof get) => [await ask('/api/own/shop/api/debt/list'), await ask('/api/own/shop/api/pos'), await ask('/api/own/notes/')].map((one) => one.status)
    expect(await at(get)).toEqual([200, 200, 200])
    await os.write('ann', [{ id: 'two', of: 'role', item: 'desk', was: null, now: role, by: 'ann', at: 1 }, { id: 'three', of: 'person', item: 'bob', was: bob, now: { ...bob, roles: ['desk'] }, by: 'ann', at: 1 }])
    expect(await at(get)).toEqual([404, 200, 404]); expect(await at(ann)).toEqual([200, 200, 200])
  })
  it('cannot run a page of its own under this address', async () => {
    const { ann } = await open({ debts: () => new Response('<script>alert(1)</script>', { headers: { 'content-type': 'text/html' } }), plain: () => new Response('x', { headers: { 'content-type': 'text/plain' } }) })
    expect((await ann('/api/own/debts/')).headers.get('content-security-policy')).toBe('sandbox'); expect((await ann('/api/own/plain/')).headers.get('content-security-policy')).toBeNull()
  })
  it('may be an app that runs already: it is told who asks, never how they came in', async () => {
    const heard: Request[] = []; vi.stubGlobal('fetch', async (to: URL, how: RequestInit) => { heard.push(new Request(to, how)); return new Response('{"ok":1}', { status: 201, headers: { 'content-type': 'application/json', 'set-cookie': 'theirs=1', 'x-page': '2' } }) })
    const { ann } = await open({ debts: through({ at: 'http://127.0.0.1:5100', key: KEY, under: '/api/debt' }) }), said = await ann('/api/own/debts/list?q=a', { method: 'POST', body: '{"a":1}', headers: { authorization: 'mine', 'accept-language': 'vi' } })
    expect([said.status, await said.json(), said.headers.get('set-cookie'), said.headers.get('x-page')]).toEqual([201, { ok: 1 }, null, '2'])
    const [asked] = heard; expect(asked!.url).toBe('http://127.0.0.1:5100/api/debt/list?q=a'); expect(await asked!.text()).toBe('{"a":1}'); expect(asked!.headers.get('cookie')).toBeNull(); expect(asked!.headers.get('authorization')).toBeNull(); expect(asked!.headers.get('accept-language')).toBe('vi')
    expect(await passOf(asked!.headers.get('x-pass'), KEY)).toEqual({ id: 'ann', name: 'Ann', access: 'owner' })
  })
  it('is never led to another address, and says so when nobody is home', async () => {
    const heard: string[] = []; vi.stubGlobal('fetch', async (to: URL) => { heard.push(to.href); throw new Error('nobody') })
    const { ann } = await open({ debts: through({ at: 'http://127.0.0.1:5100', key: KEY }), keyless: through({ at: 'http://127.0.0.1:5100', key: undefined }) })
    expect((await ann('/api/own/debts//evil.test/x')).status).toBe(400); expect(heard).toEqual([]); expect((await ann('/api/own/debts/x')).status).toBe(502); expect((await ann('/api/own/keyless/x')).status).toBe(503); expect(heard).toEqual(['http://127.0.0.1:5100/x'])
  })
  it('answers its plain addresses too, where this workspace has nothing of that name, and only while its block is on', async () => {
    const shop: OwnDoor = { open: door(async (request) => Response.json(new URL(request.url).pathname)), parts: { debts: ['/api/debt'], stall: ['/api/pos'] }, plain: ['/api/session'] }
    const { os, ann, gus } = await open({ shop, quiet: { open: door(async () => Response.json('never')), parts: { quiet: ['/api/quiet'] } } })
    expect(await (await ann('/api/debt/list.csv')).json()).toBe('/api/debt/list.csv'); expect(await (await ann('/api/session')).json()).toBe('/api/session')
    // Ours win, one that did not ask for it stays shut, and so does everything for whoever is not in.
    expect(await (await ann('/api/all')).text()).not.toBe('"/api/all"'); expect((await ann('/api/quiet')).status).toBe(404); expect((await ann('/api/debtors')).status).toBe(404); expect((await gus('/api/debt')).status).toBe(403); expect((await os.fetch(new Request(`${AT}/api/debt`))).status).toBe(401)
    const house = os.box.one('house', 'house')!; await os.write('ann', [{ id: 'one', of: 'house', item: 'house', was: house, now: { ...house, places: ['home', 'stall'] }, by: 'ann', at: 1 }]); expect((await ann('/api/debt/list.csv')).status).toBe(404); expect((await ann('/api/pos')).status).toBe(200); expect((await ann('/api/debt/..%2fpos')).status).toBe(404)
    expect(plainly({ shop }, '/api/pos/7')).toBe('shop'); expect(plainly({ shop }, '/api/position')).toBeUndefined()
  })
  it('has the links its app sent somebody opened at the page they are now', () => {
    const doors: Record<string, OwnDoor> = { shop: { open: door(async () => new Response()), parts: { debts: ['/api/debt'] }, links: '/m/' } }, to = (link: string) => pageFor(doors, new URL(link, AT))
    expect(to('/m/debts?tab=late')).toBe('/?tab=late#/debts'); expect(to('/m/debts/7')).toBe('/#/debts/7'); expect(to('/m/stall')).toBeNull(); expect(to('/m/')).toBeNull(); expect(to('/debts')).toBeNull()
    expect(to('/m/debts//evil.test')).toBeNull(); expect(to('/m/debts/%2e%2e')).toBeNull(); expect(pageFor({ shop: { ...doors.shop!, links: undefined } }, new URL('/m/debts', AT))).toBeNull()
  })
  it('tells the app who asks by more than our own number for them: the address they write from, and what their roles are called', async () => {
    const pass = await passFor({ id: 'ann', name: 'Ann', access: 'member', email: 'ann@team.test', roles: ['Till'] }, KEY, 1_000)
    expect(await passOf(pass, KEY, 2_000)).toEqual({ id: 'ann', name: 'Ann', access: 'member', email: 'ann@team.test', roles: ['Till'] })
  })
  it('knows a pass that was changed, is old, or was sealed by somebody else', async () => {
    const who = { id: 'ann', name: 'Ánh', access: 'member' }, pass = await passFor(who, KEY, 1_000), [words, mark] = pass.split('.') as [string, string]
    expect(await passOf(pass, KEY, 60_999)).toEqual(who); expect(await passOf(pass, KEY, 61_000)).toBeNull(); expect(await passOf(pass, 'another', 2_000)).toBeNull(); expect(await passOf(null, KEY)).toBeNull(); expect(await passOf('nonsense', KEY)).toBeNull()
    expect(await passOf(`${btoa(JSON.stringify({ id: 'olga', name: 'O', access: 'owner', until: 9e15 })).replace(/=+$/, '')}.${mark}`, KEY, 2_000)).toBeNull(); expect(await passOf(`${words}.`, KEY, 2_000)).toBeNull()
  })
})

describe('a screen from another app', () => {
  it('keeps what its stylesheet says of the whole page on its own page, and has night when the house has', () => {
    expect(inside(':root { --c: red }\nhtml, body { margin: 0 }')).toBe('[data-own-page] { --c: red }\n[data-own-page], [data-own-page] { margin: 0 }')
    expect(inside('@media (prefers-color-scheme: dark) {\n  :root { --c: blue }\n}')).toContain("@media all { :root[data-mode='dark'] [data-own-page] { --c: blue }")
    expect(inside('.body { color: red } .a :root-ish { }')).toBe('.body { color: red } .a :root-ish { }')
  })
})
