// origin: siso build. An AI app of our own signs in at a real server the way the Model Context Protocol says, from the 401 to the first tool,
// and then everything somebody could try at that door. No real app and no account anywhere.
import { randomBytes } from 'node:crypto'
import { afterEach, describe, expect, it } from 'vitest'
import type { Linked } from '../workspace/src/apps/names.ts'
import type { Held, Person, Role } from '../workspace/src/base/model.ts'
import { hands } from '../workspace/src/hands/mcp.ts'
import { sees } from '../workspace/src/server/sight.ts'
import { backHost, sameBack } from '../workspace/src/server/apps.ts'
import { askIn, AT, b64, BACK, Client, connected, deedsOf, DOC, doc, letIn, ON, shop, yesTo } from './workspace-apps-kit.ts'
import { Browser, came, edit, named, open, shutAll, team, WORD, type Os } from './workspace-ways-kit.ts'

afterEach(shutAll)
const over = async (client: Client) => { expect((await client.rpc('tools/list')).status).toBe(401); expect((await client.renew()).error).toBe('invalid_grant') }
describe('signing in from an AI app', () => {
  it('goes from "no" to the first tool, and what it writes is the person\'s, through the app', async () => {
    const os = await shop(), bob = await came(os, 'bob'), client = new Client(os), { closed, resource, server } = await client.found()
    expect(closed.status).toBe(401); expect(resource.resource).toBe(`${AT}/mcp`); expect(server).toMatchObject({ issuer: AT, code_challenge_methods_supported: ['S256'], authorization_response_iss_parameter_supported: true, client_id_metadata_document_supported: true })
    const { what, back, code } = await letIn(client, bob)
    expect(what).toMatchObject({ name: 'Claude', host: 'claude.ai', writes: true, known: true, computer: false })
    expect(`${back.origin}${back.pathname}`).toBe(BACK); expect(back.searchParams.get('state')).toBe(client.state); expect(back.searchParams.get('iss')).toBe(AT)
    const got = await client.take(code); expect(got.status).toBe(200); expect(got.headers.get('cache-control')).toBe('no-store'); expect(got.scope).toBe('read write')
    const look = await client.tool('look'); expect(look.wrong).toBe(false); expect(look.text).toMatch(/You work as .+, who let Claude in/)
    expect((await client.tool('put_rows', { table: 'Goods', rows: [{ values: { Name: 'Coffee' } }] })).wrong).toBe(false)
    expect(os.box.all('row').find((one) => one.values.name === 'Coffee')?.by).toBe('bob')
    expect(deedsOf(os, 'bob').at(-1)).toMatchObject({ by: 'bob', state: 'done', app: { name: 'Claude' } })
    const { all } = await bob.say<{ all: Linked[] }>('GET', '/api/apps'); expect(all).toHaveLength(1); expect(all[0]!.used).toBeGreaterThan(0); expect(JSON.stringify(all)).not.toMatch(/bos[ank]_|client|back/)
    // Nothing that opens a door is kept as it is.
    expect(JSON.stringify([await os.keep.secrets.list('app/'), await os.keep.secrets.list('apptoken/')])).not.toMatch(/bos[ank]_/)
  })
  it('is off until an owner switches it on, and lets in only who the owner named', async () => {
    const shut = await shop(null), one = new Client(shut); expect((await one.rpc('tools/list')).headers.get('www-authenticate')).toBe('Bearer'); expect((await one.begin()).status).toBe(404); expect((await one.get(`${AT}/.well-known/oauth-protected-resource/mcp`)).status).toBe(404)
    const os = await shop({ ...ON, from: ['chatgpt'] }), two = new Client(os), answer = await two.begin(); expect(answer.status).toBe(403); expect(answer.headers.get('location')).toBeNull()
  })
  it('takes an app that announces itself, and one on the same computer at whichever port is free', async () => {
    const os = await shop(), bob = await came(os, 'bob'), say = (body: object) => os.fetch(new Request(`${AT}/letin/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), '10.7.7.7')
    const made = (await (await say({ client_name: 'Tool\u202e on a desk', redirect_uris: ['http://127.0.0.1:1234/callback'] })).json()) as { client_id: string; client_name: string }; expect(made.client_name).toBe('Tool on a desk')
    const client = new Client(os, { id: made.client_id, back: 'http://127.0.0.1:50123/callback' }), { what, code } = await letIn(client, bob); expect(what).toMatchObject({ computer: true, known: false, name: 'Tool on a desk' })
    expect((await client.take(code)).status).toBe(200)
    expect((await say({ redirect_uris: ['https://evil.test/back'] })).status).toBe(400); expect((await say({ redirect_uris: [] })).status).toBe(400)
    for (let n = 0; n < 10; n++) await say({ redirect_uris: [BACK] })
    expect((await say({ redirect_uris: [BACK] })).status).toBe(429)
  })
  it('reads only when that was chosen, and says how to ask for more', async () => {
    const os = await shop(), client = await connected(os, await came(os, 'bob'), true)
    const { result } = (await (await client.rpc('tools/list')).json()) as { result: { tools: { name: string }[] } }; expect(result.tools.map((one) => one.name)).toContain('look'); expect(result.tools.map((one) => one.name)).not.toContain('put_rows')
    const no = await client.rpc('tools/call', { name: 'put_rows', arguments: { table: 'Goods', rows: [{ values: { Name: 'X' } }] } }); expect(no.status).toBe(403); expect(no.headers.get('www-authenticate')).toMatch(/insufficient_scope/)
    expect((await client.renew(client.next, { scope: 'write' })).error).toBe('invalid_scope'); expect(os.box.all('row')).toHaveLength(1)
    const asked = new Client(os, { from: '10.9.9.8' }), { what, code } = await letIn(asked, await came(os, 'cy'), false, { scope: 'read' }); expect(what.writes).toBe(false); expect((await asked.take(code)).scope).toBe('read')
  })
})

describe('what somebody could try', () => {
  it('sends nobody to an address that is not the app\'s own, letter by letter', async () => {
    const os = await shop(), client = new Client(os)
    for (const back of [`${BACK}/`, `${BACK}?a=1`, BACK.replace('claude.ai', 'claude.ai.evil.test'), BACK.replace('claude.ai', 'CLAUDE.ai'), BACK.replace('https', 'http'), `${BACK}#x`, 'https://claude.ai@evil.test/api/mcp/auth_callback', 'javascript:alert(1)', 'http://localhost:80/other', '']) { const answer = await client.begin({ redirect_uri: back }); expect([back, answer.status, answer.headers.get('location')]).toEqual([back, 400, null]); expect(answer.headers.get('x-frame-options')).toBe('DENY') }
    for (const id of ['http://claude.ai/oauth/doc', 'https://claude.ai/', 'https://claude.ai/a/../oauth/doc', 'https://user:pass@claude.ai/oauth/doc', `${DOC}#x`, 'nobody', '']) expect((await client.begin({ client_id: id })).status).toBe(400)
    expect(sameBack('http://localhost/callback', 'http://localhost:9/callback')).toBe(true); expect(sameBack('http://localhost/callback', 'http://127.0.0.1:9/callback')).toBe(false); expect(sameBack('http://localhost/callback', 'http://localhost:9@evil.test/callback')).toBe(false); expect(sameBack(BACK, BACK.replace('claude.ai', 'claude.ai:444'))).toBe(false)
    expect(backHost('http://127.0.0.1.evil.test/')).toBeNull(); expect(backHost('https://a.test/\u0430')).toBeNull()
  })
  it('does not believe a document that speaks for somebody else', async () => {
    const evil = 'https://evil.test/doc', os = await shop({ ...ON, from: [...ON.from, 'evil.test'] }, {}, {}, { [evil]: doc({ client_id: evil }), 'https://evil.test/two': doc(), 'https://evil.test/key': doc({ client_id: 'https://evil.test/key', redirect_uris: ['https://evil.test/back'], token_endpoint_auth_method: 'private_key_jwt' }) })
    for (const id of [evil, 'https://evil.test/two', 'https://evil.test/key']) expect((await new Client(os, { id }).begin({ ...(id.endsWith('key') ? { redirect_uri: 'https://evil.test/back' } : {}) })).status).toBe(400)
  })
  it('asks for a proof, for this address, and each thing once', async () => {
    const os = await shop(), client = new Client(os), error = async (more: Record<string, string | null>) => { const to = new URL((await client.begin(more)).headers.get('location')!); expect(to.origin).toBe('https://claude.ai'); expect(to.searchParams.get('iss')).toBe(AT); return to.searchParams.get('error') }
    expect(await error({ code_challenge: null })).toBe('invalid_request'); expect(await error({ code_challenge_method: 'plain' })).toBe('invalid_request'); expect(await error({ response_type: 'token' })).toBe('unsupported_response_type'); expect(await error({ resource: 'https://other.test/mcp' })).toBe('invalid_target')
  })
  it('gives nothing for a code used twice, late, or without its proof, and a second use ends what the first one gave', async () => {
    let ahead = 0; const real = Date.now; Date.now = () => real() + ahead
    try {
      const os = await shop(), bob = await came(os, 'bob'), client = new Client(os), { code } = await letIn(client, bob)
      expect((await client.take(code, { code_verifier: b64(randomBytes(32)) })).error).toBe('invalid_grant'); expect((await client.take(code, { redirect_uri: 'http://localhost/callback' })).error).toBe('invalid_grant'); expect((await client.take(code, { client_id: 'other' })).error).toBe('invalid_grant'); expect((await client.take(code, { resource: 'https://other.test/mcp' })).error).toBe('invalid_target')
      expect((await client.take(code)).status).toBe(200); expect((await client.rpc('tools/list')).status).toBe(200)
      // Somebody with the code and without the proof ends nothing.
      expect((await client.take(code, { code_verifier: b64(randomBytes(32)) })).error).toBe('invalid_grant'); expect((await client.rpc('tools/list')).status).toBe(200)
      expect((await client.take(code)).error).toBe('invalid_grant'); await over(client)
      const late = new Client(os), { code: old } = await letIn(late, bob); ahead += 61_000; expect((await late.take(old)).error).toBe('invalid_grant')
      const both = new Client(os), { code: once } = await letIn(both, bob), two = await Promise.all([both.take(once), both.take(once)]); expect(two.map((one) => one.status).sort()).toEqual([200, 400])
    } finally { Date.now = real }
  })
  it('ends the whole connection when a key to go on with comes twice, and tells the person', async () => {
    const os = await shop(), bob = await came(os, 'bob'), client = await connected(os, bob), first = client.next
    expect((await client.renew()).status).toBe(200); expect(client.next).not.toBe(first); expect((await client.rpc('tools/list')).status).toBe(200)
    expect((await client.renew(first)).error).toBe('invalid_grant'); await over(client); expect((await bob.say<{ all: Linked[] }>('GET', '/api/apps')).all).toEqual([])
    await expect.poll(() => os.box.all('notice').filter((one) => one.to === 'bob').map((one) => one.words).join(' ')).toMatch(/used twice/)
  })
  it('takes a key only at the address it is for, only in its line, and only for its own work', async () => {
    const os = await shop(), bob = await came(os, 'bob'), client = await connected(os, bob)
    expect((await client.rpc('tools/list', {}, client.next)).status).toBe(401); expect((await client.renew(client.key)).error).toBe('invalid_grant')
    expect((await os.fetch(new Request(`${AT}/mcp?access_token=${client.key}`, { method: 'POST', body: '{}' }), '10.1.1.1')).status).toBe(401)
    expect((await os.fetch(new Request(`${AT}/api/all`, { headers: { authorization: `Bearer ${client.key}` } }), '10.1.1.1')).status).toBe(401)
    // The same business at another address: what was given for the first opens nothing there.
    const { data } = os; await os.close(); const moved = await open(data, { hands: (request, who, box) => hands(request, who, box, sees), address: 'https://new.team.test' }), there = new Client(moved, { at: 'https://new.team.test' }); expect((await there.rpc('tools/list', {}, client.key)).status).toBe(401); expect((await there.renew(client.next)).error).toBe('invalid_grant')
  })
  it('keeps the page of the question to one person, and a yes from another site or none at all is no yes', async () => {
    const os = await shop(), bob = await came(os, 'bob'), cy = await came(os, 'cy'), client = new Client(os), id = askIn(await client.begin()), path = `/api/apps/ask/${id}`
    expect((await new Browser(os).say('GET', path)).status).toBe(401); expect((await bob.say('GET', path)).status).toBe(200); expect((await cy.say('GET', path)).status).toBe(410); expect((await cy.say('POST', path, { yes: true })).status).toBe(410)
    for (const lines of [{ origin: 'https://evil.test' }, { origin: 'null' }, { origin: '' }, { origin: 'http://team.test.evil.test' }] as Record<string, string>[]) expect((await bob.ask('POST', path, { yes: true }, lines)).status).toBe(403)
    const no = await bob.say<{ to: string }>('POST', path, { yes: false }); expect(new URL(no.to).searchParams.get('error')).toBe('access_denied'); expect((await bob.say('POST', path, { yes: true })).status).toBe(410)
  })
  it('makes a guess cost time', async () => {
    const os = await shop(), client = new Client(os); let slow = 0
    for (let n = 0; n < 25; n++) if ((await client.take(b64(randomBytes(32)))).status === 429) slow++
    expect(slow).toBeGreaterThan(3)
  })
})

describe('never more than the person', () => {
  const ROLE: Role = { id: 'desk', name: 'Desk', icon: 'box', order: 1, opens: ['tables'], parts: {}, tables: {}, apps: true, by: 'ann', at: 1 }
  const withRole = (role = ROLE): Partial<Held> => ({ role: [role], person: team().person!.map((one) => (one.id === 'bob' ? { ...one, roles: ['desk'] } : one)) })
  const alter = (os: Os, id: string, part: Partial<Person>) => { const was = os.box.one('person', id)!; return os.write('ann', [edit('person', was, { ...was, ...part })]) }
  it('ends at once when the person leaves, chooses a new password, loses the role or the owner switches it off', async () => {
    const os = await shop({ ...ON, plain: false }, withRole()), ann = await came(os, 'ann')
    const bob = await named(os, 'bob'), left = await connected(os, bob); expect((await bob.say('POST', '/api/way/word', { name: 'bob', word: 'four cold loaves here', was: WORD })).status).toBe(200); await over(left)
    const role = await connected(os, await came(os, 'bob'), false, { from: '10.9.9.1' }), had = os.box.one('role', 'desk')!; await os.write('ann', [edit('role', had, { ...had, apps: false })]); await over(role)
    const cy = new Client(os, { from: '10.9.9.2' }), id = askIn(await cy.begin()); expect((await (await came(os, 'cy')).say('GET', `/api/apps/ask/${id}`)).status).toBe(403)
    const now = os.box.one('role', 'desk')!; await os.write('ann', [edit('role', now, { ...now, apps: true })])
    const gone = await connected(os, await came(os, 'bob'), false, { from: '10.9.9.3' }); await alter(os, 'bob', { left: Date.now() }); await over(gone)
    const mine = await connected(os, ann, false, { from: '10.9.9.4' }), house = os.box.one('house', 'house')!; await os.write('ann', [edit('house', house, { ...house, apps: { ...house.apps!, on: false } })]); expect((await mine.rpc('tools/list')).status).toBe(401)
    expect(await os.keep.secrets.list('apptoken/')).toEqual([])
  })
  it('a guest and an agent have none, and nobody ends another\'s but an owner', async () => {
    const os = await shop(), bob = await came(os, 'bob'), client = await connected(os, bob), { all } = await bob.say<{ all: Linked[] }>('GET', '/api/apps'), one = all[0]!.id
    expect((await (await came(os, 'gus')).say('GET', '/api/apps')).status).toBeGreaterThan(399)
    const cy = await came(os, 'cy'); expect((await cy.say<{ all: Linked[] }>('GET', '/api/apps')).all).toEqual([]); expect((await cy.say('DELETE', `/api/apps/${one}`)).status).toBeGreaterThan(399); expect((await cy.say('DELETE', '/api/apps?of=all')).status).toBe(403)
    const ann = await came(os, 'ann'); expect((await ann.say<{ all: Linked[] }>('GET', '/api/apps')).all).toHaveLength(1); expect((await ann.say('DELETE', `/api/apps/${one}`)).status).toBe(200); await over(client)
  })
  it('ending everyone else’s apps (?of=others) leaves the owner’s own apps connected', async () => {
    const os = await shop(), ann = await came(os, 'ann'), bob = await came(os, 'bob'), cy = await came(os, 'cy')
    const mine = await connected(os, ann, false, { from: '10.9.8.1' })
    const bobs = await connected(os, bob, false, { from: '10.9.8.2' })
    const cys = await connected(os, cy, false, { from: '10.9.8.3' })
    expect((await ann.say<{ all: Linked[] }>('GET', '/api/apps')).all).toHaveLength(3)
    expect((await bob.say('DELETE', '/api/apps?of=others')).status).toBe(403)
    expect((await ann.say('DELETE', '/api/apps?of=others')).status).toBe(200)
    expect((await ann.say<{ all: Linked[] }>('GET', '/api/apps')).all.map((each) => each.person)).toEqual(['ann'])
    expect((await mine.rpc('tools/list')).status).toBe(200)
    await over(bobs)
    await over(cys)
  })
  it('sees no pay, and may not touch who may do what', async () => {
    const os = await shop(ON, { terms: [{ id: 'pay', who: 'bob', kind: 'month', pay: 4_321, from: '2026-01-01', by: 'ann', at: 1 }] as never }), ann = await came(os, 'ann'), client = await connected(os, ann)
    expect(os.box.all('terms')).toHaveLength(1)
    for (const [name, given] of [['look', {}], ['find', { words: 'pay' }], ['open', { what: 'person/bob' }]] as const) expect((await client.tool(name, given)).text).not.toMatch(/4[,.]?321/)
    const plain = await connected(os, await came(os, 'bob'), false, { from: '10.9.9.1' }); expect((await plain.tool('automate', { name: 'x', when: 'x' })).wrong).toBe(true)
  })
  it('waits for its own person where it has to, and an app never says yes', async () => {
    const os = await shop(), bob = await came(os, 'bob'), client = await connected(os, bob), asked = await client.tool('remove', { what: ['row/tea'] })
    expect(asked.wrong).toBe(false); expect(os.box.one('row', 'tea')?.bin).toBeFalsy()
    const deed = deedsOf(os, 'bob').at(-1)!; expect(deed.state).toBe('asks')
    // Not another member, and not the app itself, whatever it writes.
    await expect(yesTo(os, 'cy', deed)).rejects.toThrow(); expect(os.box.one('deed', deed.id)?.state).toBe('asks')
    await yesTo(os, 'bob', deed); expect(os.box.one('deed', deed.id)?.state).toBe('done')
  })
  it('a rule of the business still wants somebody else, though the person says yes to their own app', async () => {
    const gate = { id: 'g', on: 'row', table: 'goods', does: 'change', fields: ['name'], who: 'owner', by: 'olga', at: 1 }
    const os = await shop(ON, { gate: [gate] as never }), client = await connected(os, await came(os, 'bob')); await client.tool('put_rows', { table: 'Goods', rows: [{ row: 'row/tea', values: { Name: 'Green tea' } }] })
    const deed = deedsOf(os, 'bob').at(-1)!; expect(deed).toMatchObject({ state: 'asks', gates: ['g'], app: { name: 'Claude' } }); expect(os.box.one('row', 'tea')?.values.name).toBe('Tea')
    await expect(yesTo(os, 'bob', deed)).rejects.toThrow(); expect(os.box.one('row', 'tea')?.values.name).toBe('Tea')
    await yesTo(os, 'ann', deed); expect(os.box.one('row', 'tea')?.values.name).toBe('Green tea')
  })
})
