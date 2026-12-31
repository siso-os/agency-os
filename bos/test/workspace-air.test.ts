// Who is here, over the real server: a person in the browser and an agent with a key are seen by those who may, where they are.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Held, Person, Spot } from '../workspace/src/base/model.ts'
import { bare } from '../workspace/src/bare.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'
import { WITH } from '../workspace/src/server/with.ts'

const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: '', access: 'member', ...part })
const team = (): Held => { const held = bare({ name: 'Team' }, { id: 'ann', name: 'Ann' }); return { ...held, person: [...held.person!, PERSON('bob'), PERSON('cy'), PERSON('gus', { access: 'guest' }), PERSON('scout', { agent: true, boss: 'ann' })], room: [{ id: 'pair', name: '', kind: 'direct', people: ['bob', 'cy'], order: 1, read: {} }, { id: 'hall', name: 'Hall', kind: 'room', people: ['ann', 'bob', 'gus'], order: 2, read: {} }], table: [{ id: 'jobs', name: 'Jobs', one: 'Job', icon: 'Table2', order: 1, by: 'ann', at: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'state', name: 'State', type: 'text' }] }], row: [{ id: 'roof', table: 'jobs', order: 1, values: { name: 'Roof' }, by: 'ann', at: 1, made: 1 }] } }
const call = (name: string, given: Record<string, unknown>) => ({ method: 'tools/call', params: { name, arguments: given } })

describe('the server', () => {
  it('people on the server see it there, at once, and a guest only what is theirs', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'os-live-')), os = await serve({ keep: sqliteKeep(folder), first: team, ...WITH })
    try {
      const AT = 'http://team.test', enter = async (person: string) => { const link = (await os.link(person)).split('/').at(-1), answer = await os.fetch(new Request(`${AT}/api/door`, { method: 'POST', headers: { origin: AT, 'content-type': 'application/json' }, body: JSON.stringify({ link }) }), '10.0.0.1'); return answer.headers.get('set-cookie')!.split(';')[0]! }
      const send = (cookie: string, path: string, body: unknown) => os.fetch(new Request(AT + path, { method: 'POST', headers: { origin: AT, cookie, 'content-type': 'application/json' }, body: JSON.stringify(body) }), '10.0.0.1')
      const line = async (cookie: string, tab: string) => { const reader = (await os.fetch(new Request(`${AT}/api/follow?tab=${tab}`, { headers: { cookie } }), '10.0.0.1')).body!.pipeThrough(new TextDecoderStream()).getReader(); let heard = ''; return { spots: async (enough: (all: Spot[]) => boolean) => { for (;;) { const last = [...heard.matchAll(/event: here\ndata: (.*)\n\n/g)].at(-1), all = last ? (JSON.parse(last[1]!) as Spot[]) : []; if (last && enough(all)) return all; const { done, value } = await reader.read(); if (done) throw new Error('shut'); heard += value } }, end: () => void reader.cancel() } }
      const ann = await enter('ann'), bob = await enter('bob'), gus = await enter('gus'), hers = await line(ann, 'a'), his = await line(bob, 'b'), theirs = await line(gus, 'g')
      expect((await send(bob, '/api/here', { tab: 'b', path: 'tables/jobs', of: 'table', item: 'jobs', on: 'roof/state', who: 'cy' })).status).toBe(204)
      expect(await hers.spots((all) => all.length === 1)).toMatchObject([{ who: 'bob', on: 'roof/state' }])
      const { key } = (await (await send(ann, '/api/keys', { agent: 'scout', name: 'Desk' })).json()) as { key: string }
      const did = await os.fetch(new Request(`${AT}/mcp`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, ...call('put_rows', { table: 'Jobs', rows: [{ values: { Name: 'Gutter', State: 'new' } }] }) }) }), '10.0.0.2')
      expect(did.status).toBe(200)
      const [seen] = (await hers.spots((all) => all.some((one) => one.who === 'scout'))).filter((one) => one.who === 'scout'); expect(seen).toMatchObject({ path: 'tables/jobs', does: 'writes' })
      expect((await send(bob, '/api/here', { tab: 'b', path: 'talk/pair', of: 'room', item: 'pair', on: 'write', does: 'writes' })).status).toBe(204)
      // A talk between two others: that Bob is in, and no word of where.
      for (const one of [hers, theirs]) expect((await one.spots((all) => all.some((spot) => spot.who === 'bob' && spot.path === ''))).find((spot) => spot.who === 'bob')).toEqual({ who: 'bob', tab: 'b', at: expect.any(Number), path: '' })
      hers.end(); his.end(); theirs.end()
    } finally { await os.close(); rmSync(folder, { recursive: true, force: true }) }
  })
})
