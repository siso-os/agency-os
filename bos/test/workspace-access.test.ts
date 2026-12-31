// @vitest-environment node
// What somebody may do changes while they are in: what they have open follows at once, and nothing they began before it is finished with the old rights.
import { afterEach, describe, expect, it } from 'vitest'
import type { Held, Person, Role } from '../workspace/src/base/model.ts'
import type { OwnDoor } from '../workspace/src/server/own.ts'
import type { Served } from '../workspace/src/server/server.ts'
import { AT, Browser, came, edit, linkOf, open, shutAll, team } from './workspace-ways-kit.ts'

afterEach(shutAll)
const person = (os: Served, id: string) => os.box.one('person', id)!
const make = (os: Served, id: string, part: Partial<Person>) => edit('person', person(os, id), { ...person(os, id), ...part })
/** A page that listens: what it was sent, word for word, and whether it was shut. */
async function listens(one: Browser) {
  const reader = (await one.ask('GET', '/api/follow')).body!.pipeThrough(new TextDecoderStream()).getReader(), heard = { text: '', shut: false }
  void (async () => { for (;;) { const { done, value } = await reader.read(); if (done) { heard.shut = true; return } heard.text += value } })().catch(() => { heard.shut = true })
  await until(() => heard.text.includes('event: all')); heard.text = ''
  return heard
}
const until = async (so: () => boolean) => { for (let i = 0; i < 200 && !so(); i++) await new Promise((done) => { setTimeout(done, 5) }); expect(so()).toBe(true) }
/** A request whose body has begun and not ended: what a page on a bad line sends, and what somebody sends who knows what is coming. */
function slow(one: Browser, method: string, path: string, body: string) {
  let to!: ReadableStreamDefaultController<Uint8Array>
  const words = new TextEncoder().encode(body), stream = new ReadableStream<Uint8Array>({ start(controller) { to = controller; to.enqueue(words.slice(0, 3)) } })
  const answer = one.os.fetch(new Request(AT + path, { method, headers: { origin: AT, cookie: [...one.jar].map(([name, value]) => `${name}=${value}`).join('; ') }, body: stream, duplex: 'half' } as RequestInit), one.from)
  return { answer, end: () => { to.enqueue(words.slice(3)); to.close() } }
}
const soon = () => new Promise((done) => { setTimeout(done, 20) })

describe('an owner who is one no longer', () => {
  it('hears it on the page that is open, and stays signed in with what is left', async () => {
    const os = await open(), ann = await came(os, 'ann'), olga = await came(os, 'olga'), page = await listens(olga)
    expect((await olga.ask('GET', '/api/keys')).status).toBe(200)
    expect((await ann.put(make(os, 'olga', { access: 'member' }))).status).toBe(200)
    await until(() => page.text.includes('event: all'))
    expect(page.shut).toBe(false); expect(await olga.who()).toBe('olga')
    expect((await olga.ask('GET', '/api/keys')).status).toBe(403)
  })
  it('finishes nothing that was begun before', async () => {
    const os = await open(), ann = await came(os, 'ann'), olga = await came(os, 'olga')
    const key = slow(olga, 'POST', '/api/keys', JSON.stringify({ agent: 'scout', name: 'mine' })), link = slow(olga, 'POST', '/api/invite', JSON.stringify({ person: 'ann' })); await soon()
    await ann.put(make(os, 'olga', { access: 'member' })); key.end(); link.end()
    for (const { answer } of [key, link]) { const { status } = await answer; expect(status).toBe(409) }
    expect(await (await ann.ask('GET', '/api/keys')).json()).toEqual([])
  })
  it('has no use of a link they made for somebody else', async () => {
    const os = await open(), ann = await came(os, 'ann'), olga = await came(os, 'olga')
    const { link } = await olga.say<{ link: string }>('POST', '/api/invite', { person: 'ann' }), token = link.split('/').at(-1)!
    await ann.put(make(os, 'olga', { access: 'member' }))
    const thief = new Browser(os, '10.0.0.9'); expect((await thief.ask('POST', '/api/door', { link: token })).status).toBe(410); expect(await thief.who()).toBeNull()
  })
  it('has no use of the keys they made, and the owners hear of it', async () => {
    const os = await open(), ann = await came(os, 'ann'), olga = await came(os, 'olga')
    await olga.ask('POST', '/api/keys', { agent: 'scout', name: 'hers' }); await ann.ask('POST', '/api/keys', { agent: 'scout', name: 'anns' })
    await ann.put(make(os, 'olga', { access: 'member' }))
    const left = (await (await ann.ask('GET', '/api/keys')).json()) as { name: string }[]; expect(left.map((one) => one.name)).toEqual(['anns'])
    await until(() => os.box.all('notice').some((one) => one.to === 'ann' && /key/.test(one.words)))
  })
  it('comes in anew as what they are now', async () => {
    const os = await open(), ann = await came(os, 'ann'); await ann.put(make(os, 'olga', { access: 'member' }))
    const olga = new Browser(os); expect((await olga.ask('POST', '/api/door', { link: await linkOf(os, 'olga') })).status).toBe(200)
    expect(await olga.who()).toBe('olga'); expect((await olga.ask('GET', '/api/keys')).status).toBe(403)
  })
})
describe('a member who is a guest now, or has another role', () => {
  const ROLE: Role = { id: 'desk', name: 'Desk', icon: 'Store', order: 1, by: 'ann', at: 1, opens: ['library'], parts: {}, tables: {} }
  const first = (): Held => { const held = team(); return { ...held, role: [ROLE], person: held.person!.map((one) => (one.id === 'bob' ? { ...one, roles: ['desk'] } : one)) } }
  /** A block of their own whose answer goes on and on, and which is told who asks when the body is there. */
  function library() {
    const asked: string[] = []; let going = 0
    const block: OwnDoor = { open: async (request, who) => { asked.push(who.access); if (request.method === 'POST') { await request.text(); return new Response('ok') } let tick: ReturnType<typeof setInterval>; return new Response(new ReadableStream({ start(to) { going += 1; tick = setInterval(() => { to.enqueue(new TextEncoder().encode('price ')) }, 5) }, cancel() { going -= 1; clearInterval(tick) } }), { headers: { 'content-type': 'text/plain' } }) } }
    return { block, asked, going: () => going }
  }
  it('a stream of a block of their own ends with the rights it was opened with', async () => {
    const lib = library(), os = await open(undefined, { first, own: { library: lib.block } }), ann = await came(os, 'ann'), bob = await came(os, 'bob')
    const answer = await bob.ask('GET', '/api/own/library/prices'), reader = answer.body!.getReader(); await reader.read(); expect(lib.going()).toBe(1)
    await ann.put(edit('role', os.box.one('role', 'desk')!, { ...os.box.one('role', 'desk')!, opens: [] }))
    await until(() => lib.going() === 0)
    expect((await bob.ask('GET', '/api/own/library/prices')).status).toBe(404)
  })
  it('a body that comes slowly is not handed on as the one they were', async () => {
    const lib = library(), os = await open(undefined, { first, own: { library: lib.block } }), ann = await came(os, 'ann'), bob = await came(os, 'bob'), sent = slow(bob, 'POST', '/api/own/library/prices', '{"price":1}'); await soon()
    await ann.put(make(os, 'bob', { access: 'guest' })); sent.end()
    expect((await sent.answer).status).toBe(409); expect(lib.asked).toEqual([])
  })
  it('nor a file; a change is judged by what they may do now', async () => {
    const os = await open(), ann = await came(os, 'ann'), bob = await came(os, 'bob'), file = slow(bob, 'PUT', '/api/files/f-late', 'words of bob'), change = slow(bob, 'POST', '/api/changes', JSON.stringify({ changes: [edit('doc', null, { id: 'late', title: 'Late', by: 'bob' } as never)] })); await soon()
    await ann.put(make(os, 'bob', { access: 'guest' })); file.end(); change.end()
    expect((await file.answer).status).toBe(409); expect((await change.answer).status).toBe(403); expect(await os.keep.file('f-late')).toBeFalsy()
  })
  it('somebody else keeps what they are doing', async () => {
    const os = await open(), ann = await came(os, 'ann'), cy = await came(os, 'cy'), file = slow(cy, 'PUT', '/api/files/f-cy', 'words of cy'), page = await listens(cy); await soon()
    await ann.put(make(os, 'bob', { access: 'guest' })); file.end()
    expect((await file.answer).status).toBe(200); expect(page.shut).toBe(false); expect(page.text).not.toContain('event: all')
  })
})
it('signed out while a body is on its way, it is not taken', async () => {
  const os = await open(), bob = await came(os, 'bob'), other = await came(os, 'bob'), file = slow(bob, 'PUT', '/api/files/f-out', 'words'); await soon()
  const sessions = (await (await other.ask('GET', '/api/sessions')).json()) as { id: string; here?: boolean }[]; await other.ask('DELETE', `/api/sessions/${sessions.find((one) => !one.here)!.id}`); file.end()
  expect((await file.answer).status).toBe(401); expect(await os.keep.file('f-out')).toBeFalsy()
})
it('a change of name or photo moves nothing', async () => {
  const os = await open(), bob = await came(os, 'bob'), file = slow(bob, 'PUT', '/api/files/f-same', 'words'); await soon()
  await bob.put(make(os, 'bob', { about: 'Bakes' })); file.end(); expect((await file.answer).status).toBe(200)
})
