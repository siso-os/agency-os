// @vitest-environment node
// The app as somebody else has it (it only looks, and it is written down), and a page that only a few see at first. The server is the wall.
import { afterEach, describe, expect, it } from 'vitest'
import type { Held, House } from '../workspace/src/base/model.ts'
import type { Module } from '../workspace/src/modules.tsx'
import { insteadOf, present, standing, type Block } from '../workspace/src/own/block.ts'
import { closedTo, openTo } from '../workspace/src/roles/pages.ts'
import { lookableStaff } from '../workspace/src/roles/picker.tsx'
import { AS_A_ROLE } from '../workspace/src/server/looks.ts'
import { hands } from '../workspace/src/hands/mcp.ts'
import { handsOf, type OwnDoor } from '../workspace/src/server/own.ts'
import type { Served } from '../workspace/src/server/server.ts'
import { Browser, came, edit, open, shutAll, stop, team } from './workspace-ways-kit.ts'

afterEach(shutAll)
/** A block of their own that says who asks, and counts what is written. */
function library() { const wrote: string[] = [], block: OwnDoor = { open: async (request, who) => { if (request.method !== 'GET') wrote.push(who.id); return Response.json({ who: who.id, access: who.access, roles: who.roles ?? [] }) }, hands: { find: async () => 'The rye loaf book' } }; return { block, wrote } }
const role = (id: string, opens: string[]) => ({ id, name: id, icon: 'Store', order: 1, by: 'ann', at: 1, opens, parts: {}, tables: {} })
const first = (): Held => { const held = team(); return { ...held, role: [role('desk', ['library']), role('oven', [])], person: held.person!.map((one) => (one.id === 'bob' ? { ...one, roles: ['desk'] } : one.id === 'cy' ? { ...one, roles: ['oven'] } : one)) } }
const start = async () => { const lib = library(), os = await open(undefined, { first, own: { library: lib.block } }); return { os, lib } }
interface Looked { id: string; who: string; as: string; at: number; until: number }
const looks = (one: Browser) => one.say<{ looks: Looked[]; why?: string }>('GET', '/api/looks'), ask = (one: Browser, how = 'GET') => one.say<{ who?: string; why?: string }>(how, '/api/own/library/list', how === 'GET' ? undefined : { a: 1 })

describe('looking as somebody else', () => {
  it('is for owners, at people who are here, and not at oneself', async () => {
    const { os } = await start(), bob = await came(os, 'bob'), gus = await came(os, 'gus'), ann = await came(os, 'ann')
    for (const one of [bob, gus]) expect((await one.say('POST', '/api/looks', { person: 'cy' })).status).toBe(403)
    expect((await new Browser(os).say('POST', '/api/looks', { person: 'cy' })).status).toBe(401)
    for (const person of ['scout', 'nobody', 'ann', 7]) expect((await ann.say('POST', '/api/looks', { person })).status).toBe(404)
    expect((await looks(ann)).looks).toEqual([])
  })
  it('asks a block of their own as them, and writes nothing there', async () => {
    const { os, lib } = await start(), ann = await came(os, 'ann'), other = await came(os, 'ann')
    expect((await ask(ann)).who).toBe('ann'); expect((await ann.say('POST', '/api/looks', { person: 'bob' })).status).toBe(200)
    expect(await ask(ann)).toMatchObject({ status: 200, who: 'bob', access: 'member', roles: ['desk'] })
    for (const how of ['POST', 'PUT', 'DELETE', 'PATCH']) expect((await ask(ann, how)).status, how).toBe(403)
    expect(lib.wrote).toEqual([])
    // Another browser of theirs, and the one looked at, go on as they were.
    expect((await ask(other)).who).toBe('ann'); expect((await ask(await came(os, 'bob'), 'POST')).who).toBe('bob')
    expect((await ann.say('DELETE', '/api/looks')).status).toBe(200); expect((await ask(ann, 'POST')).who).toBe('ann')
  })
  it('opens what is open to them and nothing more', async () => {
    const { os } = await start(), ann = await came(os, 'ann'); await ann.say('POST', '/api/looks', { person: 'cy' }); expect((await ask(ann)).status).toBe(404)
    await ann.say('POST', '/api/looks', { person: 'gus' }); expect((await ask(ann)).status).toBe(403)
  })
  it('is written down for both, and stays written when the server is started again', async () => {
    const { os } = await start(), ann = await came(os, 'ann'), bob = await came(os, 'bob'), cy = await came(os, 'cy'), olga = await came(os, 'olga')
    await ann.say('POST', '/api/looks', { person: 'bob' })
    for (const one of [ann, bob, olga]) expect((await looks(one)).looks).toMatchObject([{ who: 'ann', as: 'bob' }])
    expect((await looks(cy)).looks).toEqual([]); expect(JSON.stringify(await looks(bob))).not.toContain('session')
    await stop(os); const again = await open(os.data, { own: { library: library().block } }), back = new Browser(again); back.jar = ann.jar
    expect((await looks(back)).looks).toHaveLength(1); expect((await ask(back)).who).toBe('bob'); expect((await ask(back, 'POST')).status).toBe(403)
  })
  it('ends with the rights of whoever looks', async () => {
    const { os } = await start(), ann = await came(os, 'ann'), olga = await came(os, 'olga'), was = os.box.one('person', 'olga')!
    await olga.say('POST', '/api/looks', { person: 'bob' }); await ann.put(edit('person', was, { ...was, access: 'member' }))
    expect((await ask(olga)).who).toBe('olga'); expect((await olga.say('POST', '/api/looks', { person: 'bob' })).status).toBe(403)
  })
  it('supports viewing as a role checked by the server, blocks all writes, and keeps private rooms private', async () => {
    const { os } = await start(), ann = await came(os, 'ann'), bob = await came(os, 'bob')
    // Non-owner cannot view as a role; unknown role or both person+role rejected.
    expect((await bob.say('POST', '/api/looks', { role: 'desk' })).status).toBe(403)
    expect((await ann.say('POST', '/api/looks', { role: 'missing' })).status).toBe(404)
    expect((await ann.say('POST', '/api/looks', { role: 'desk', person: 'bob' })).status).toBe(404)
    // Add a private direct room between bob and cy that ann cannot see.
    await bob.put(edit('room', null, { id: 'dm-bob-cy', name: 'DM', kind: 'direct', people: ['bob', 'cy'], order: 1, read: {} } as never))
    await bob.put(edit('message', null, { id: 'msg-secret', room: 'dm-bob-cy', by: 'bob', at: 10, words: 'private words', marks: {} } as never))
    // Preview as role 'desk': server returns filtered held, /api/own answers as role, /api/all matches, and writes are refused.
    const started = await ann.say<{ role?: boolean; held?: Held }>('POST', '/api/looks', { role: 'desk' })
    expect(started.status).toBe(200)
    expect(started.role).toBe(true)
    expect(started.held?.house?.[0]?.me).toBe(AS_A_ROLE)
    expect(await ask(ann)).toMatchObject({ status: 200, who: AS_A_ROLE, access: 'member', roles: ['desk'] })
    const allAsDesk = await ann.say<{ held: Held }>('GET', '/api/all')
    expect(allAsDesk.held.house?.[0]?.me).toBe(AS_A_ROLE)
    // Core writes (/api/changes, /api/files) are refused by the server while looking as a role.
    const wasHouse = os.box.one('house', 'house')!
    expect((await ann.put(edit('house', wasHouse, { ...wasHouse, name: 'Hijack' }))).status).toBe(403)
    expect((await ann.ask('PUT', '/api/files/f-test', 'hello')).status).toBe(403)
    expect(os.box.one('house', 'house')!.name).toBe(wasHouse.name)
    // Nor by any other door that writes, whichever block it belongs to: one wall in front of all of them.
    for (const [how, door] of [['POST', 'modules/buying/supplier-bank'], ['POST', 'modules/supply/files'], ['POST', 'modules/marketing/adverts'], ['POST', 'bin'], ['POST', 'word'], ['POST', 'icon'], ['POST', 'forget'], ['POST', 'invite'], ['POST', 'reports/now'], ['POST', 'a-door-nobody-made-yet']] as const) {
      const shut = await ann.say<{ why?: string }>(how, `/api/${door}`, {})
      expect([door, shut.status, shut.why]).toEqual([door, 403, expect.stringMatching(/only look here|chỉ đang xem/)])
    }
    // Switching to role 'oven' closes library immediately.
    expect((await ann.say('POST', '/api/looks', { role: 'oven' })).status).toBe(200)
    expect((await ask(ann)).status).toBe(404)
    // Viewing as bob keeps bob's private DM with cy hidden from ann, and still refuses /api/changes.
    const asBob = await ann.say<{ held?: Held }>('POST', '/api/looks', { person: 'bob' })
    expect(asBob.status).toBe(200)
    expect(asBob.held?.house?.[0]?.me).toBe('bob')
    expect((asBob.held?.message ?? []).some((m) => m.id === 'msg-secret')).toBe(false)
    expect((await ann.put(edit('house', wasHouse, { ...wasHouse, name: 'Hijack2' }))).status).toBe(403)
    // Ending the look restores full owner reads and writes.
    expect((await ann.say('DELETE', '/api/looks')).status).toBe(200)
    expect((await ann.say<{ held: Held }>('GET', '/api/all')).held.house?.[0]?.me).toBe('ann')
    expect((await ann.put(edit('house', wasHouse, { ...wasHouse, name: 'Back' }))).status).toBe(200)
  })
  it('sorts multi-role staff first and excludes self, agents, and departed staff in lookableStaff', () => {
    const people = [
      { id: 'ann', name: 'Ann', role: 'Owner', team: '', email: '', access: 'owner' as const },
      { id: 'bob', name: 'Bob', role: 'Clerk', team: '', email: '', access: 'member' as const, roles: ['desk'] },
      { id: 'zoe', name: 'Zoe', role: 'Lead', team: '', email: '', access: 'member' as const, roles: ['desk', 'oven'] },
      { id: 'old', name: 'Old', role: 'Left', team: '', email: '', access: 'member' as const, left: 100 },
      { id: 'bot', name: 'Bot', role: 'AI', team: '', email: '', access: 'member' as const, agent: true },
    ]
    expect(lookableStaff(people, 'ann').map((p) => p.id)).toEqual(['zoe', 'bob'])
  })
})

describe('a page for a few at first', () => {
  const trial = async (ann: Browser, os: Served, value: House['trial']) => { const was = os.box.one('house', 'house')!; return ann.put(edit('house', was, { ...was, trial: value })) }
  it('is refused by the server to whoever does not see it, and opens to more, then to all', async () => {
    const { os } = await start(), ann = await came(os, 'ann'), bob = await came(os, 'bob'), olga = await came(os, 'olga')
    expect((await trial(ann, os, { library: [] })).status).toBe(200)
    expect((await ask(ann)).status).toBe(200); expect((await ask(olga)).status).toBe(200); expect((await ask(bob)).status).toBe(404); expect((await ask(bob, 'POST')).status).toBe(404)
    await trial(ann, os, { library: ['bob'] }); expect((await ask(bob)).status).toBe(200)
    await trial(ann, os, { library: ['oven'] }); expect((await ask(bob)).status).toBe(404)
    await trial(ann, os, { library: ['desk'] }); expect((await ask(bob)).status).toBe(200)
    await trial(ann, os, undefined); expect((await ask(bob)).status).toBe(200)
  })
  it('is set by an owner only, and whoever is not in hears nothing of who is', async () => {
    const { os } = await start(), ann = await came(os, 'ann'), bob = await came(os, 'bob'), cy = await came(os, 'cy')
    expect((await trial(bob, os, { library: ['bob'] })).status).toBe(403); await trial(ann, os, { library: ['cy'] })
    const house = async (one: Browser) => (await one.say<{ held: { house: House[] } }>('GET', '/api/all')).held.house[0]!.trial
    expect(await house(ann)).toEqual({ library: ['cy'] }); expect(await house(bob)).toEqual({ library: [] }); expect(await house(cy)).toEqual({ library: ['cy'] })
    const line = (await bob.ask('GET', '/api/follow')).body!.pipeThrough(new TextDecoderStream()).getReader(); let text = ''; while (!text.includes('event: all')) text += (await line.read()).value; text = ''
    await trial(ann, os, { library: ['gus', 'cy'] }); while (!text.includes('data')) text += (await line.read()).value; expect(text).not.toContain('gus'); await line.cancel()
  })
  it('an agent finds nothing of it either, unless whoever it works for does', () => {
    const lib = library(), held = first(), who = (trial: House['trial'], boss?: string) => { const all = { ...held, house: [{ ...held.house![0]!, trial }], person: held.person!.map((one) => (one.id === 'scout' ? { ...one, boss } : one)) }, box = { one: (of: 'person', id: string) => (all[of] as { id: string }[]).find((one) => one.id === id), all: (of: 'person') => all[of] } as never; return handsOf({ library: lib.block }, box, 'scout', () => null).length }
    expect(who(undefined)).toBe(1); expect(who({ library: [] })).toBe(0); expect(who({ library: ['bob'] }, 'bob')).toBe(1); expect(who({ library: ['bob'] }, 'cy')).toBe(0); expect(hands).toBeTypeOf('function')
  })
  it('the others keep the page it is to stand in for', () => {
    const one = (id: string, more: Partial<Block> = {}) => ({ id, label: id, icon: null, page: () => null, ...more }) as Module, all = [one('home'), one('money'), one('till2', { instead: 'money' })], house = { places: [] as string[], trial: { till2: [] as string[] } }, here = { all: () => [], one: (of: string, id: string) => (of === 'house' ? house : { id }) } as never
    const shows = (me: object) => { const mine = openTo(null, all, closedTo(here, me as never)), there = present(mine, house, new Set(['till2'])); return standing(there, house).map((each) => each.id) }
    expect(shows({ id: 'ann', access: 'owner' })).toEqual(['home', 'till2']); expect(shows({ id: 'bob', access: 'member' })).toEqual(['home', 'money']); expect(insteadOf(all, house, 'money')?.id).toBe('till2')
  })
})
