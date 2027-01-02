// The server of a workspace, from the outside: the real handler on a real SQLite file. People who should be refused try it here.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { onto, slim } from '../workspace/src/base/merge.ts'
import { KINDS, newId, type Bill, type Change, type Held, type Job, type Kind, type Kinds, type Letter, type Message, type Person, type Room, type Row, type Rule, type Stretch, type Table } from '../workspace/src/base/model.ts'
import { findServer, reachServer, serverSource } from '../workspace/src/base/server.ts'
import { checkCopy, sqliteKeep } from '../workspace/src/server/keep.ts'
import { MOST_CHANGES, serve, type Served, type Serving } from '../workspace/src/server/server.ts'
import { NotThere } from '../workspace/src/server/reach.ts'
import { judge, mayWrite, sees, told as shownTo } from '../workspace/src/server/sight.ts'
import { sample } from '../workspace/src/sample.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'
import { pages } from '../workspace/src/server/start.ts'
import { WITH } from '../workspace/src/server/with.ts'
import { agree, takeBack } from '../workspace/src/hands/answer.ts'
import { bare } from '../workspace/src/bare.ts'
import { dayKey, setValue } from '../workspace/src/fields/values.ts'

const AT = 'http://team.test', folders: string[] = [], opened: Served[] = [], unfollow: Array<() => void> = []
afterEach(async () => {
  for (const stop of unfollow.splice(0)) stop()
  vi.unstubAllGlobals(); vi.restoreAllMocks(); for (const os of opened.splice(0)) await os.close().catch(() => {}); for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true })
})
const folder = () => { const made = mkdtempSync(join(tmpdir(), 'os-server-')); folders.push(made); return made }
const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', ...part })
const field = (id: string, type: Table['fields'][number]['type']) => ({ id, name: id, type })
const TABLE = (id: string, ...more: Table['fields']): Table => ({ id, name: id, one: id, icon: 'Table2', order: 9, by: 'ann', at: 0, views: [], fields: [field('name', 'text'), ...more] })
const ROW = (id: string, table: string, values: Record<string, unknown> = {}, by = 'ann'): Row => ({ id, table, order: 1, values: { name: id, ...values }, by, at: 1, made: 1 })
const ROOM = (id: string, kind: Room['kind'], people: string[]): Room => ({ id, name: id, kind, people, order: 1, read: {} })
const SAID = (id: string, room: string, by: string, words = id): Message => ({ id, room, by, at: 5, words, marks: {} })
const BILL = (id: string, by: string): Bill => ({ id, way: 'in', number: id, who: 'Quay', lines: [], tax: '0', currency: 'GBP', sent: '2026-01-01', due: '2026-01-02', state: 'draft', by, at: 1 })
/** Ann owns it, Olga too; Bob and Cy work here; Gus is a guest, with whom the first page is shared; Scout is an agent. */
const first = (): Held => { const held = bare({ name: 'Team' }, { id: 'ann', name: 'Ann' }); return { ...held, house: held.house!.map((one) => ({ ...one, payto: 'cash' as const })), doc: held.doc!.map((one) => ({ ...one, with: ['gus'] })), person: [...held.person!, PERSON('olga', { access: 'owner' }), PERSON('bob'), PERSON('cy'), PERSON('gus', { access: 'guest' }), PERSON('scout', { agent: true })],
  table: [...held.table!, TABLE('jobs', field('state', 'text'), field('price', 'number')), TABLE('sales', field('price', 'money'))], row: [ROW('roof', 'jobs', { state: 'new' }), ROW('deal', 'sales', { price: 900 })],
  room: [ROOM('hall', 'room', ['ann']), ROOM('desk', 'room', ['ann', 'gus']), ROOM('pair', 'direct', ['bob', 'cy'])], message: [SAID('m-hall', 'hall', 'ann'), SAID('m-desk', 'desk', 'ann'), SAID('m-pair', 'pair', 'bob', 'secret between two')],
  bill: [BILL('b-ann', 'ann'), BILL('b-bob', 'bob')], notice: [{ id: 'n-bob', to: 'bob', by: 'ann', at: 1, words: 'psst' }], leave: [{ id: 'l-bob', who: 'bob', from: '2026-01-05', until: '2026-01-06', kind: 'sick', state: 'asked', at: 1 }, { id: 'l-ann', who: 'ann', from: '2026-01-05', until: '2026-01-06', kind: 'holiday', state: 'asked', at: 1 }],
  shift: [{ id: 's-bob', who: 'bob', start: 1, end: 2 }], week: [{ id: 'bob 2026-01-05', who: 'bob', monday: '2026-01-05', state: 'sent', minutes: 0, at: 1 }], file: [{ id: 'f-ann', name: 'plan.pdf', folder: null, type: 'application/pdf', size: 1, by: 'ann', at: 1 }] } }
async function open(data = folder(), more: Partial<Serving> = {}) { const os = await serve({ keep: sqliteKeep(data), first, ...more }); opened.push(os); return Object.assign(os, { data }) }

/** One browser: its cookie, and what it is told. */
class Browser {
  cookie = ''; readonly os: Served; readonly from: string
  constructor(os: Served, from = '10.0.0.1') { this.os = os; this.from = from }
  async ask(method: string, path: string, body?: unknown, lines: Record<string, string> = {}): Promise<Response> {
    const raw = body instanceof Blob, answer = await this.os.fetch(new Request(AT + path, { method, headers: { ...(method === 'GET' ? {} : { origin: AT }), ...(this.cookie ? { cookie: this.cookie } : {}), ...(raw ? { 'content-type': body.type } : {}), ...lines }, body: body === undefined ? undefined : raw ? body : JSON.stringify(body) }), this.from)
    const set = answer.headers.get('set-cookie'); if (set) this.cookie = set.split(';')[0]!
    return answer
  }
  async all() { const answer = await this.ask('GET', '/api/all'); return (await answer.json()) as { held: Held; at: number } }
  async put(...changes: Change[]) { const answer = await this.ask('POST', '/api/changes', { changes }); return { status: answer.status, ...((await answer.json()) as { why?: string; at?: number }) } }
  /** What comes down the line until `enough`, then hangs up. */
  async hear(from: number | string, enough: (heard: string) => boolean, lines: Record<string, string> = {}, meanwhile?: () => Promise<unknown>) {
    const reader = (await this.ask('GET', `/api/follow?from=${from}`, undefined, lines)).body!.pipeThrough(new TextDecoderStream()).getReader(); let heard = ''
    await meanwhile?.()
    const late = setTimeout(() => void reader.cancel(), 3_000)
    while (!enough(heard)) { const { done, value } = await reader.read(); if (done) break; heard += value }
    clearTimeout(late); void reader.cancel(); return heard
  }
}
async function enter(os: Served, person: string, from?: string) { const one = new Browser(os, from), link = (await os.link(person)).split('/').at(-1); expect((await one.ask('POST', '/api/door', { link })).status).toBe(200); return one }
const edit = <K extends Kind>(of: K, was: Kinds[K] | null, now: Kinds[K] | null, id = newId()): Change => ({ id, of, item: (now ?? was)!.id, was, now, by: 'whoever', at: 1 })
const told = (heard: string) => heard.split('\n\n').filter((one) => one.includes('id: ')).map((one) => ({ all: one.startsWith('event: all'), n: Number(/^id: (\d+)$/m.exec(one)![1]), data: JSON.parse(/^data: (.*)$/m.exec(one)![1]!) }))
const names = (held: Held, of: Kind) => (held[of] ?? []).map((one) => one.id).sort()

/** The page's own source on this server: `fetch` and `EventSource` lead to the handler instead of a wire. */
function page(os: Served, browser: Browser) {
  const lines = new Set<{ drop(): void }>()
  class Stream {
    readyState = 0; onopen?: () => void; onmessage?: (event: object) => void; onerror?: () => void
    private own = new Map<string, (event: object) => void>(); private last = ''; private reader?: ReadableStreamDefaultReader<string>; private readonly url: string
    constructor(url: string) { this.url = url; lines.add(this); void this.go() }
    addEventListener(name: string, hear: (event: object) => void) { this.own.set(name, hear) }
    async go() {
      const answer = await browser.ask('GET', this.url, undefined, this.last ? { 'last-event-id': this.last } : {})
      if (!answer.ok) { this.readyState = 2; return this.onerror?.() }
      this.readyState = 1; this.onopen?.(); this.reader = answer.body!.pipeThrough(new TextDecoderStream()).getReader(); let text = ''
      for (;;) { const { done, value } = await this.reader.read().catch(() => ({ done: true, value: '' })); if (done) break; text += value; for (let end; (end = text.indexOf('\n\n')) >= 0;) { const one = text.slice(0, end); text = text.slice(end + 2); const id = /^id: (.*)$/m.exec(one)?.[1], data = /^data: (.*)$/m.exec(one)?.[1], name = /^event: (.*)$/m.exec(one)?.[1]; if (id) this.last = id; if (data === undefined) continue; const event = { data, lastEventId: this.last }; if (name) this.own.get(name)?.(event); else this.onmessage?.(event) } }
      if (this.readyState !== 2) { this.readyState = 0; this.onerror?.() }
    }
    drop() { void this.reader?.cancel() }
    back() { return this.go() }
    close() { this.readyState = 2; void this.reader?.cancel(); lines.delete(this) }
  }
  vi.stubGlobal('location', { protocol: 'http:', hash: '#/home', origin: AT, pathname: '/' })
  vi.stubGlobal('EventSource', Stream); vi.stubGlobal('fetch', (path: string, how: RequestInit = {}) => browser.ask(how.method ?? 'GET', path, typeof how.body === 'string' ? JSON.parse(how.body) : (how.body ?? undefined)))
  return { lines: lines as Set<Stream> }
}
const soon = async (is: () => boolean) => { for (let n = 0; n < 300 && !is(); n++) await new Promise((done) => { setTimeout(done, 5) }); expect(is()).toBe(true) }

describe('keeping it', () => {
  it('lays two people’s edits of one row together, tells a third who comes late, and loses nothing in a restart', async () => {
    const os = await open(), bob = await enter(os, 'bob'), cy = await enter(os, 'cy'), roof = os.box.one('row', 'roof')!
    const both = await Promise.all([bob.put(edit('row', roof, { ...roof, values: { ...roof.values, state: 'done' }, by: 'bob' })), cy.put(edit('row', roof, { ...roof, values: { ...roof.values, price: 7 }, by: 'cy' }))])
    expect(both.map((one) => one.status)).toEqual([200, 200])
    const want = { name: 'roof', state: 'done', price: 7 }, late = await (await enter(os, 'olga')).all(); expect(late.held.row!.find((one) => one.id === 'roof')!.values).toEqual(want)
    await os.close()
    const again = await open(os.data); expect(again.box.one('row', 'roof')!.values).toEqual(want)
    const { held, at } = await Object.assign(new Browser(again), { cookie: bob.cookie }).all(); expect(at).toBe(late.at); expect(names(held, 'row')).toContain('roof')
  })
  it('writes a change that is sent twice once, and says who and when', async () => {
    const os = await open(), bob = await enter(os, 'bob'), change = edit('row', null, ROW('wall', 'jobs', {}, 'bob')), one = await bob.put(change, change), before = Date.now()
    expect((await bob.put(change)).at).toBe(one.at); expect((await bob.all()).at).toBe(one.at); expect(os.box.all('row').filter((row) => row.id === 'wall')).toHaveLength(1)
    await os.close(); const keep = sqliteKeep(os.data), log = await keep.since(one.at! - 1, 9); expect(log).toMatchObject([{ n: one.at, id: change.id, by: 'bob', of: 'row', item: 'wall' }]); expect(Math.abs(log[0]!.at - before)).toBeLessThan(5_000); await keep.close()
  })
  it('takes a step whole or not at all, and not more than it can carry', async () => {
    const os = await open(), bob = await enter(os, 'bob'), { at } = await bob.all()
    expect(await bob.put(edit('row', null, ROW('a', 'jobs', {}, 'bob')), edit('rule', null, { id: 'r', on: true, when: { is: 'off' }, tests: [], then: [], by: 'bob', at: 1, since: 1 }))).toMatchObject({ status: 403, why: 'Only an owner can change that.' })
    expect(os.box.one('row', 'a')).toBeUndefined(); expect((await bob.all()).at).toBe(at)
    expect((await bob.put(...Array.from({ length: MOST_CHANGES + 1 }, (_, n) => edit('row', null, ROW(`x${n}`, 'jobs', {}, 'bob'))))).status).toBe(413)
    expect((await bob.put(edit('row', null, ROW('big', 'jobs', { name: 'x'.repeat(2_100_000) }, 'bob')))).status).toBe(413)
    for (const bad of [{ changes: [{ id: 'x' }] }, { changes: 'x' }, { changes: [{ ...edit('row', null, ROW('a', 'jobs')), of: '__proto__' }] }, []]) expect((await bob.ask('POST', '/api/changes', bad)).status).toBe(400)
    expect((await bob.put({ ...edit('row', null, ROW('other', 'jobs', {}, 'bob')), item: 'mine' })).status).toBe(400)
  })
  it('keeps what somebody wrote in a round that another had begun already', async () => {
    const os = await open(), bob = await enter(os, 'bob'), cy = await enter(os, 'cy'), round = { id: 'open.2026-01-05', list: 'open', day: '2026-01-05', steps: [], answers: {}, at: 1 }, said = (by: string) => ({ value: true, by, at: 1 })
    await bob.put(edit('round', null, round), edit('round', round, { ...round, answers: { a: said('bob') } })); await cy.put(edit('round', null, round), edit('round', round, { ...round, answers: { b: said('cy') } }))
    expect(Object.keys(os.box.one('round', round.id)!.answers).sort()).toEqual(['a', 'b'])
  })
  it('puts back what somebody threw away, and nobody else’s in their name', async () => {
    const os = await open(), bob = await enter(os, 'bob'), roof = os.box.one('row', 'roof')!; expect(roof.by).toBe('ann')
    await bob.put(edit('row', roof, null)); expect((await bob.put(edit('row', null, { ...roof, values: { name: 'forged' } }))).status).toBe(403)
    expect((await bob.put(edit('row', null, roof))).status).toBe(200); expect(os.box.one('row', 'roof')).toEqual(roof)
  })
  it('copies all of it into one file while it runs', async () => {
    const os = await open(), to = folder(), keep = sqliteKeep(os.data); await keep.backup(join(to, 'business.db')); await expect(keep.backup(join(to, 'business.db'))).rejects.toThrow('already there')
    for (const at of [os.data, to]) for (const one of readdirSync(at)) expect([one, statSync(join(at, one)).mode & 0o077]).toEqual([one, 0])
    await keep.close(); const file = join(to, 'business.db'); expect(checkCopy(file)).toMatchObject({ things: expect.any(Number) as number, people: os.box.all('person').length, files: 0 })
    const half = join(folder(), 'half.db'), bytes = readFileSync(file); writeFileSync(half, bytes.subarray(0, bytes.length - 9000)); expect(() => checkCopy(half)).toThrow('is no whole copy'); writeFileSync(half, 'not one at all, only some words'); expect(() => checkCopy(half)).toThrow('is no whole copy'); expect(() => checkCopy(join(to, 'none.db'))).toThrow('There is no')
    const copy = await open(to); expect(copy.box.one('message', 'm-pair')?.words).toBe('secret between two')
  })
  it('sends only what an edit changed, and laid over the item that is the same edit', () => {
    const was = { id: 'x', photo: 'p'.repeat(99), values: { a: 1, b: [1], c: 3 }, bin: 4 }, now = { id: 'x', photo: was.photo, values: { a: 2, b: [1], d: 5 } }, less = slim<object>(was, now)
    expect(less).toEqual({ was: { values: { a: 1, c: 3 }, bin: 4 }, now: { values: { a: 2, d: 5 } } }); const here = { ...was, title: 'other' }; expect(onto<object>(less.was, less.now, here)).toEqual(onto<object>(was, now, here))
  })
})

describe('following it', () => {
  it('hears of others as it happens, and catches up after a lost line', async () => {
    const os = await open(), bob = await enter(os, 'bob'), cy = await enter(os, 'cy'), { at } = await cy.all(), roof = os.box.one('row', 'roof')!, wall = edit('row', null, ROW('wall', 'jobs', {}, 'bob'))
    const live = told(await cy.hear(at, (heard) => heard.includes('wall'), {}, () => bob.put(wall))); expect(live.at(-1)).toMatchObject({ all: false, n: at + 1, data: [{ item: 'wall', by: 'bob' }] })
    await bob.put(edit('row', roof, { ...roof, order: 5 })); await bob.put(edit('row', wall.now as Row, null))
    const missed = told(await cy.hear(0, (heard) => heard.includes('roof'), { 'last-event-id': String(at + 1) })); expect(missed).toHaveLength(1)
    expect(missed[0]!.n).toBe(at + 3); expect(missed[0]!.data.map((one: Change) => [one.item, one.now && (one.now as Row).order])).toEqual([['roof', 5], ['wall', null]])
    expect(told(await cy.hear(999_999, (heard) => heard.includes('event: all')))[0]!.all).toBe(true)
  })
  it('says something every twenty seconds, and hangs up when the session is over', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    try {
      const os = await open(), bob = await enter(os, 'bob'), { at } = await bob.all(), reader = (await bob.ask('GET', `/api/follow?from=${at}`)).body!.pipeThrough(new TextDecoderStream()).getReader(); await reader.read()
      vi.advanceTimersByTime(20_000); let heard = ''; while (!heard.includes('beat')) heard += (await reader.read()).value; const gone = { ...bob, cookie: bob.cookie }; await bob.ask('POST', '/api/door/leave', {})
      for (;;) if ((await reader.read()).done) break
      expect((await os.fetch(new Request(`${AT}/api/all`, { headers: { cookie: gone.cookie } }))).status).toBe(401)
    } finally { vi.useRealTimers() }
  })
  it('two pages end up the same, neither shows its own edit twice, and a line that was lost is made good', async () => {
    const os = await open(), one = await enter(os, 'bob'), two = await enter(os, 'cy'), sit = async (browser: Browser, who: string) => {
      const { lines } = page(os, browser), source = serverSource('/api', { who }), box = await Box.open(source, () => { throw new Error('the server has it already') }), heard: Change[] = []
      unfollow.push(source.follow!((changes) => { heard.push(...changes); box.hear(changes) }, (held) => box.again(held)))
      await soon(() => [...lines].some((line) => line.readyState === 1)); const go = globalThis.fetch; return { box, heard, lines, on: () => vi.stubGlobal('fetch', go) }
    }
    const bob = await sit(one, 'bob'), cy = await sit(two, 'cy'); expect(bob.box.me).toBe('bob'); expect(cy.box.me).toBe('cy')
    bob.on(); setValue(bob.box, bob.box.one('row', 'roof')!, 'state', 'mine'); await bob.box.settled(); cy.on(); setValue(cy.box, cy.box.one('row', 'roof')!, 'price', 3); await cy.box.settled()
    await soon(() => bob.box.one('row', 'roof')!.values.price === 3 && cy.box.one('row', 'roof')!.values.state === 'mine'); expect(bob.heard).toHaveLength(1); expect(cy.heard).toHaveLength(1)
    const [line] = [...cy.lines]; line!.drop(); await soon(() => line!.readyState === 0); bob.on(); setValue(bob.box, bob.box.one('row', 'roof')!, 'state', 'later'); await bob.box.settled(); expect(cy.box.one('row', 'roof')!.values.state).toBe('mine')
    void line!.back(); await soon(() => cy.box.one('row', 'roof')!.values.state === 'later'); expect(cy.box.one('row', 'roof')).toEqual(bob.box.one('row', 'roof')); expect(os.box.one('row', 'roof')).toEqual(bob.box.one('row', 'roof'))
    // Refused: it comes back out of the page, with a plain sentence.
    bob.box.patch('person', 'cy', { access: 'owner' }); expect(await bob.box.settled()).toEqual({ state: 'refused', why: 'Only an owner can change that.' }); expect(bob.box.one('person', 'cy')!.access).toBe('member')
  })
  it('tells a page alone from a page with a server, and one that does not answer from one that is not there', async () => {
    const os = await open(); page(os, new Browser(os)); expect(await findServer()).toMatchObject({ who: null, doors: true, house: { name: 'Team' } })
    for (const [answer, is] of [[new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } }), null], [new Response('', { status: 404 }), null]] as const) { vi.stubGlobal('fetch', async () => answer); expect(await findServer()).toBe(is) }
    vi.stubGlobal('fetch', async () => new Response('', { status: 502 })); await expect(findServer()).rejects.toThrow('does not answer')
  })
})

describe('production workspace discovery', () => {
  const access = { ask: false, doors: true, who: 'ann' }
  const hello = { workspace: 1, ...access, house: first().house![0] }
  const snapshot = { at: 0, installationId: 'team', held: first() }
  function production() {
    vi.stubEnv('PROD', true)
    vi.stubGlobal('location', { protocol: 'https:', hash: '#/home' })
    const saved = new Map([['ws-alone', '1']])
    vi.stubGlobal('localStorage', { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value) })
  }
  afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers() })

  it('refuses absent, misdirected and malformed APIs even after a local-only choice', async () => {
    production()
    for (const answer of [new Response('', { status: 404 }), new Response('<html>'), Response.json({}), new Response('{', { headers: { 'content-type': 'application/json' } })]) {
      vi.stubGlobal('fetch', async () => answer)
      await expect(findServer()).rejects.toMatchObject({ code: 'WORKSPACE_HELLO_INVALID' })
    }
    vi.stubGlobal('fetch', async () => new Response('', { status: 401 }))
    await expect(findServer()).rejects.toMatchObject({ code: 'WORKSPACE_AUTH_INVALID' })
    vi.stubGlobal('fetch', async () => { throw new TypeError('network') })
    await expect(findServer()).rejects.toMatchObject({ code: 'WORKSPACE_UNAVAILABLE' })
    await expect(findServer('//elsewhere/api')).rejects.toMatchObject({ code: 'WORKSPACE_CONFIG_INVALID' })
    vi.stubGlobal('location', { protocol: 'file:' })
    await expect(findServer()).rejects.toMatchObject({ code: 'WORKSPACE_CONFIG_INVALID' })
  })

  it('stays offline until the API returns and accepts an explicit signed-out session', async () => {
    production()
    vi.useFakeTimers()
    const signedOut = { ...hello, who: null }, waiting = vi.fn()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response('<html>')).mockResolvedValueOnce(Response.json(signedOut)))
    const connected = reachServer(waiting)
    await vi.advanceTimersByTimeAsync(0)
    expect(waiting).toHaveBeenCalledWith(expect.stringContaining('WORKSPACE_HELLO_INVALID'))
    await vi.advanceTimersByTimeAsync(3000)
    expect(await connected).toEqual(signedOut)
  })

  it('only asks for a second sign-in when the workspace manages sessions', () => {
    expect(serverSource('/api', { ...access, doors: false, seats: true }).sure).toBeUndefined()
    expect(serverSource('/api', { ...access, doors: false }).sure).toBeUndefined()
    expect(serverSource('/api', { ...access, doors: true }).sure).toBeDefined()
  })

  it('requires explicit sign-in wiring and workspace settings', async () => {
    production()
    for (const missing of [{ who: undefined }, { who: ' ' }, { doors: undefined }, { ask: 'yes' }, { step: true }, { who: null, doors: false }]) {
      vi.stubGlobal('fetch', async () => Response.json({ ...hello, ...missing }))
      await expect(findServer()).rejects.toMatchObject({ code: 'WORKSPACE_AUTH_INVALID' })
    }
    vi.stubGlobal('fetch', async () => Response.json({ ...hello, house: {} }))
    await expect(findServer()).rejects.toMatchObject({ code: 'WORKSPACE_CONFIG_INVALID' })
    expect(() => serverSource()).toThrow('WORKSPACE_AUTH_INVALID')
  })

  it('never seeds starter data or writes against an unverified store', async () => {
    production()
    const seed = vi.fn(first)
    for (const invalid of [null, {}, { ...snapshot, held: {} }, { ...snapshot, installationId: ' ' }, { ...snapshot, at: -1 }]) {
      const fetch = vi.fn(async () => Response.json(invalid))
      vi.stubGlobal('fetch', fetch)
      const source = serverSource('/api', access)
      await expect(Box.open(source, seed)).rejects.toMatchObject({ code: 'WORKSPACE_STORE_INVALID' })
      await expect(source.write([])).rejects.toMatchObject({ code: 'WORKSPACE_STORE_INVALID' })
      expect(fetch).toHaveBeenCalledOnce()
      expect(source.installationId).toBeUndefined()
    }
    for (const status of [401, 404, 503]) {
      vi.stubGlobal('fetch', async () => new Response('', { status }))
      await expect(Box.open(serverSource('/api', access), seed)).rejects.toMatchObject({
        code: status === 401 ? 'WORKSPACE_AUTH_REQUIRED' : 'WORKSPACE_STORE_UNAVAILABLE',
      })
    }
    expect(seed).not.toHaveBeenCalled()
  })

  it('pins the authenticated installation across reloads and refuses operator changes and unavailable storage', async () => {
    production()
    const os = await open()
    page(os, await enter(os, 'ann'))
    const actual = (await findServer())!
    const source = serverSource('/api', actual)
    expect((await source.read()).house?.[0]?.me).toBe('ann')
    expect(source.installationId).toBeTruthy()
    vi.stubGlobal('fetch', async () => Response.json(snapshot))
    await expect(serverSource('/api', { ...access, who: 'bob' }).read()).rejects.toMatchObject({ code: 'WORKSPACE_AUTH_INVALID' })
    await expect(serverSource('/api', actual).read()).rejects.toMatchObject({ code: 'WORKSPACE_INSTALLATION_MISMATCH' })
    await expect(source.read()).rejects.toMatchObject({ code: 'WORKSPACE_INSTALLATION_MISMATCH' })
    expect(source.installationId).toBeUndefined()
    await expect(source.write([])).rejects.toMatchObject({ code: 'WORKSPACE_STORE_INVALID' })
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('quota') } })
    await expect(serverSource('/api', access).read()).rejects.toMatchObject({ code: 'WORKSPACE_STORAGE_UNAVAILABLE' })
  })
})

describe('who sees what', () => {
  it('a direct message is nowhere for anybody else: not in all of it, not on the line, not in what was missed', async () => {
    const os = await open(), ann = await enter(os, 'ann'), bob = await enter(os, 'bob'), cy = await enter(os, 'cy'), { at, held } = await ann.all()
    expect(JSON.stringify(held)).not.toContain('secret between'); expect(names(held, 'room')).toEqual(['desk', 'hall']); expect(names((await cy.all()).held, 'message')).toContain('m-pair')
    const live = await ann.hear(at, (heard) => heard.includes('open words'), {}, async () => { await bob.put(edit('message', null, SAID('m2', 'pair', 'bob', 'also secret'))); await bob.put(edit('message', null, SAID('m3', 'hall', 'bob', 'open words'))) }); expect(live).not.toContain('secret'); expect(live).not.toContain('pair')
    const missed = await ann.hear(at, (heard) => heard.includes('open words')); expect(missed).not.toContain('secret'); expect(missed).not.toContain('"m2"')
    await bob.put(edit('message', os.box.one('message', 'm2')!, null)); await bob.put(edit('message', null, SAID('m4', 'hall', 'bob', 'the end'))); expect(await ann.hear(at + 2, (heard) => heard.includes('the end'))).not.toContain('"m2"')
    // Nor by asking for it: a room made a second time gives nothing away, and a guess is not told right from wrong.
    for (const change of [edit('room', null, ROOM('pair', 'direct', ['ann', 'bob'])), edit('message', { ...SAID('m-pair', 'pair', 'bob'), words: 'a' }, { ...SAID('m-pair', 'pair', 'bob'), words: 'secret between two' }), edit('message', null, SAID('m9', 'pair', 'ann'))]) expect(await ann.put(change)).toEqual({ status: 404, why: 'That is not here, or it is not for you.' })
  })
  it('everybody gets what is theirs', async () => {
    const os = await open(), of = async (who: string) => (await (await enter(os, who)).all()).held, bob = await of('bob'), ann = await of('ann'), gus = await of('gus')
    expect(names(bob, 'bill')).toEqual(['b-bob']); expect(names(ann, 'bill')).toEqual(['b-ann', 'b-bob']); expect(names(bob, 'leave')).toEqual(['l-bob']); expect(names(ann, 'leave')).toEqual(['l-ann', 'l-bob']); expect(names(await of('cy'), 'shift')).toEqual([]); expect(names(await of('cy'), 'week')).toEqual([]); expect(names(ann, 'shift')).toEqual(['s-bob'])
    expect(names(bob, 'notice')).toEqual(['n-bob']); expect(names(ann, 'notice')).toEqual([]); expect(bob.house![0]!.me).toBe('bob'); expect(ann.house![0]!.me).toBe('ann')
    expect(names(gus, 'room')).toEqual(['desk']); expect(names(gus, 'message')).toEqual(['m-desk']); expect(names(gus, 'doc')).toEqual(['welcome']); for (const kind of ['table', 'row', 'card', 'goal', 'bill', 'file', 'shift', 'leave', 'week', 'rule', 'ran', 'job', 'notice'] as const) expect(gus[kind]).toEqual([])
  })
  it('what somebody may see no more is taken off their page, and what they may see comes', async () => {
    const os = await open(), ann = await enter(os, 'ann'), gus = await enter(os, 'gus'), { at } = await gus.all(), hall = os.box.one('room', 'hall')!, desk = os.box.one('room', 'desk')!, held = (heard: string) => told(heard).filter((one) => one.all).at(-1)!.data as Held
    const live = held(await gus.hear(at, (heard) => heard.includes('event: all'), {}, () => ann.put(edit('room', hall, { ...hall, people: ['ann', 'gus'] })))); expect(names(live, 'message')).toEqual(['m-desk', 'm-hall'])
    await ann.put(edit('room', desk, { ...desk, people: ['ann'] })); expect(names(held(await gus.hear(at + 1, (heard) => heard.includes('event: all'))), 'message')).toEqual(['m-hall'])
    const jobs = os.box.one('table', 'jobs')!, now = (await gus.all()).at, less = held(await gus.hear(now, (heard) => heard.includes('event: all'), {}, () => ann.put(edit('table', jobs, { ...jobs, fields: [...jobs.fields, field('cost', 'money')] })))); expect(names(less, 'row')).toEqual([])
    const bob = await enter(os, 'bob'), person = os.box.one('person', 'bob')!, more = held(await bob.hear((await bob.all()).at, (heard) => heard.includes('event: all'), {}, () => ann.put(edit('person', person, { ...person, access: 'owner' })))); expect(names(more, 'bill')).toEqual(['b-ann', 'b-bob'])
  })
  it('a guest gets what was shared with them and nothing else', async () => {
    const os = await open(), ann = await enter(os, 'ann'), gus = await enter(os, 'gus'), page = os.box.one('doc', 'welcome')!, had = async () => { const { held } = await gus.all(); return Object.fromEntries(KINDS.filter((kind) => held[kind]?.length).map((kind) => [kind, names(held, kind)])) }
    await ann.put(edit('doc', null, { ...page, id: 'plan', title: 'Plan', with: undefined, must: 1 }), edit('doc', null, { ...page, id: 'under', title: 'Under it', parent: 'welcome', with: undefined }))
    // How the house looks is theirs to see too, every part of it.
    await ann.put(edit('house', os.box.one('house', 'house')!, { ...os.box.one('house', 'house')!, glow: 'lit', corners: 'round' } as never)); expect((await gus.all()).held.house![0]).toMatchObject({ glow: 'lit', corners: 'round' })
    // Those they know: whoever stands in a room with them, or wrote or keeps the page they were given.
    expect(await had()).toEqual({ house: ['house'], person: ['ann', 'gus'], doc: ['under', 'welcome'], room: ['desk'], message: ['m-desk'] })
    await ann.put(edit('doc', page, { ...page, with: undefined }), edit('room', os.box.one('room', 'desk')!, null)); expect(await had()).toEqual({ house: ['house'], person: ['gus'] })
  })
  it('a table thrown away with its rows leaves everybody’s page, and a guest never hears its name', async () => {
    const os = await open(), ann = await enter(os, 'ann'), bob = await enter(os, 'bob'), gus = await enter(os, 'gus'), { at } = await bob.all(), step = [edit('row', os.box.one('row', 'roof')!, null), edit('table', os.box.one('table', 'jobs')!, null)], gone = (heard: string) => told(heard).at(-1)!.data.map((one: Change) => one.item).sort()
    expect(gone(await bob.hear(at, (heard) => heard.includes('jobs'), {}, () => ann.put(...step)))).toEqual(['jobs', 'roof']); expect(gone(await bob.hear(at, (heard) => heard.includes('jobs')))).toEqual(['jobs', 'roof'])
    await ann.put(edit('message', null, SAID('m-last', 'desk', 'ann', 'the end'))); expect(await gus.hear(at, (heard) => heard.includes('the end'))).not.toMatch(/jobs|roof/)
  })
  it('no kind is forgotten: a stranger sees nothing at all', () => { const here = { one: () => undefined, all: () => [] }; for (const kind of KINDS) expect(sees(here, 'nobody', kind, {} as never)).toBe(false) })
})

describe('who may change what', () => {
  type Try = [says: string, who: string, change: (box: Box) => Change, why: string]
  const patch = <K extends Kind>(of: K, id: string, part: Partial<Kinds[K]>) => (box: Box) => edit(of, box.one(of, id)!, { ...box.one(of, id)!, ...part }), drop = (of: Kind, id: string) => (box: Box) => edit(of, box.one(of, id)!, null), make = <K extends Kind>(of: K, item: Kinds[K]) => () => edit(of, null, item)
  const OWNER = 'Only an owner can change that.', NAME = 'Nobody can write in somebody else’s name.', THEIRS = 'Only the person who wrote it can change it.', GONE = 'That is not here, or it is not for you.', OWN = 'Somebody else has to answer that, not you.', GUEST = 'A guest can read here and join the talk. Changing things is for the people who work here.', FIXED = 'That part stays as it was made.', AGENT = 'An agent cannot give itself a yes, or be an owner.', SERVER = 'The server keeps that by itself.'
  const JOB: Job = { id: 'j', agent: 'scout', title: 'Look', by: 'ann', at: 1, state: 'waiting', steps: [], lines: [{ id: 'l1', by: 'ann', at: 1, words: 'Look' }], cost: 0 }, RULE: Rule = { id: 'r', on: true, when: { is: 'off' }, tests: [], then: [], by: 'ann', at: 1, since: 1 }
  it.each<Try>([
    ['makes themselves an owner', 'bob', patch('person', 'bob', { access: 'owner' }), OWNER], ['gives themselves days off', 'bob', patch('person', 'bob', { daysOff: 99 }), OWNER], ['changes somebody else', 'bob', patch('person', 'cy', { name: 'X' }), OWNER], ['adds a person', 'bob', make('person', PERSON('new')), OWNER], ['throws somebody out', 'bob', drop('person', 'cy'), OWNER],
    ['makes an agent an owner', 'ann', patch('person', 'scout', { access: 'owner' }), AGENT], ['makes a person an agent, to get a key for them', 'ann', patch('person', 'bob', { agent: true }), FIXED],
    ['renames the house', 'bob', patch('house', 'house', { name: 'Mine' }), OWNER], ['throws the house away', 'ann', drop('house', 'house'), FIXED], ['makes a rule', 'bob', make('rule', { ...RULE, by: 'bob' }), OWNER], ['makes a rule in the other owner’s name', 'ann', make('rule', { ...RULE, by: 'olga' }), NAME], ['makes a rule that talks in a room that is not theirs', 'ann', make('rule', { ...RULE, then: [{ id: 'a', do: 'say', room: 'pair', words: 'hello' }] }), GONE], ['writes what a rule did', 'ann', make('ran', { id: 'x', rule: 'r', at: 1, did: [] }), SERVER],
    ['changes somebody’s words', 'cy', patch('message', 'm-hall', { words: 'no' }), THEIRS], ['throws somebody’s message away', 'ann', drop('message', 'm-pair'), GONE], ['throws a message away that is not theirs', 'bob', drop('message', 'm-hall'), THEIRS], ['speaks as somebody else', 'bob', make('message', SAID('x', 'hall', 'ann')), NAME], ['speaks as a rule', 'bob', make('message', { ...SAID('x', 'hall', 'bob'), via: 'r' }), SERVER], ['likes in somebody’s name', 'bob', patch('message', 'm-hall', { marks: { up: ['cy'] } }), NAME], ['moves a message to another room', 'ann', patch('message', 'm-hall', { room: 'desk' }), FIXED],
    ['reads in somebody’s place', 'bob', patch('room', 'hall', { read: { cy: 9 } }), NAME], ['lets a third into a room for two', 'bob', patch('room', 'pair', { people: ['bob', 'cy', 'ann'] }), FIXED], ['makes a room for two others', 'bob', make('room', ROOM('x', 'direct', ['ann', 'cy'])), GONE], ['throws a room with others’ words away', 'bob', drop('room', 'hall'), THEIRS],
    ['agrees to their own days off', 'bob', patch('leave', 'l-bob', { state: 'yes', by: 'bob' }), OWN], ['agrees to days off without being an owner', 'bob', patch('leave', 'l-bob', { state: 'yes', by: 'ann' }), OWN], ['asks for days off that are agreed already', 'cy', make('leave', { id: 'x', who: 'cy', from: '', until: '', kind: 'sick', state: 'yes', at: 1 }), OWN], ['asks for somebody else', 'cy', make('leave', { id: 'x', who: 'bob', from: '', until: '', kind: 'sick', state: 'asked', at: 1 }), NAME], ['answers in the other owner’s name', 'ann', patch('leave', 'l-bob', { state: 'yes', by: 'olga' }), NAME],
    ['agrees to their own week', 'bob', patch('week', 'bob 2026-01-05', { state: 'yes', by: 'ann' }), OWN], ['works for somebody else', 'cy', make('shift', { id: 'x', who: 'bob', start: 1 }), NAME], ['looks at somebody’s hours', 'cy', patch('shift', 's-bob', { end: 9 }), GONE], ['changes a bill they cannot see', 'bob', patch('bill', 'b-ann', { number: '1' }), GONE], ['takes a bill over', 'ann', patch('bill', 'b-bob', { by: 'ann' }), FIXED],
    ['reads somebody’s news away', 'cy', patch('notice', 'n-bob', { read: true }), GONE], ['tells as somebody else', 'cy', make('notice', { id: 'x', to: 'bob', by: 'ann', at: 1, words: 'x' }), NAME], ['changes what they were told', 'bob', patch('notice', 'n-bob', { words: 'better' }), FIXED],
    ['writes a row in somebody’s name', 'bob', make('row', ROW('x', 'jobs')), NAME], ['says somebody has read a page', 'bob', patch('doc', 'welcome', { seen: { cy: 9 } }), NAME],
    ['is a guest and changes a page', 'gus', patch('doc', 'welcome', { title: 'x' }), GUEST], ['is a guest and changes a row', 'gus', patch('row', 'roof', { order: 9 }), GONE], ['is a guest and touches money', 'gus', patch('row', 'deal', { order: 9 }), GONE], ['is a guest and lets themselves into a room', 'gus', patch('room', 'hall', { people: ['gus'] }), GONE], ['is a guest and lets others in', 'gus', patch('room', 'desk', { people: ['ann', 'gus', 'cy'] }), GUEST],
    ['is a guest and begins a talk with somebody they do not know', 'gus', make('room', ROOM('x', 'direct', ['gus', 'bob'])), GONE], ['is a guest and takes strangers into a talk of their own to read who they are', 'gus', make('room', ROOM('x', 'direct', ['gus', 'ann', 'bob', 'cy'])), GONE], ['is a guest and throws a room away', 'gus', drop('room', 'desk'), GUEST],
    ['is a guest and changes an owner’s record', 'gus', patch('person', 'ann', { presence: 'off' }), GUEST], ['is a guest and makes an owner answer to them', 'gus', patch('person', 'ann', { boss: 'gus' }), GUEST], ['is a guest and puts an owner out', 'gus', patch('person', 'ann', { left: 9 }), GUEST],
    ['is a guest and pins what somebody who works here said', 'gus', patch('message', 'm-desk', { pinned: true }), THEIRS], ['is a guest and hangs a record of the business on somebody’s words', 'gus', patch('message', 'm-desk', { carries: { of: 'row', id: 'deal' } }), THEIRS], ['is a guest and hangs a record they do not see on their own words', 'gus', make('message', { ...SAID('x', 'desk', 'gus'), carries: { of: 'row', id: 'deal' } }), GONE],
    ['is a guest and tells somebody they do not know', 'gus', make('notice', { id: 'x', to: 'bob', by: 'gus', at: 1, words: 'x' }), GONE], ['is a guest and rings an owner’s phone at any hour', 'gus', make('notice', { id: 'x', to: 'ann', by: 'gus', at: 1, words: 'x', alarm: 'now' as never }), SERVER],
    ['gives a person an agent’s job', 'bob', make('job', { ...JOB, by: 'bob', agent: 'cy', lines: [] }), GONE], ['puts words in a job in somebody’s name', 'bob', make('job', { ...JOB, by: 'bob' }), NAME],
  ])('nobody %s', async (_, who, change, why) => { const os = await open(), one = await enter(os, who), before = JSON.stringify(KINDS.map((kind) => os.box.all(kind))); expect(await one.put(change(os.box))).toEqual({ status: why.startsWith('That is not here') ? 404 : 403, why }); expect(JSON.stringify(KINDS.map((kind) => os.box.all(kind)))).toBe(before) })
  it('people can do what the pages let them do', async () => {
    const os = await open(), at = { ann: await enter(os, 'ann'), bob: await enter(os, 'bob'), gus: await enter(os, 'gus') }, can = async (who: keyof typeof at, ...changes: ((box: Box) => Change)[]) => { for (const change of changes) { const one = change(os.box); expect(await at[who].put(one), JSON.stringify(one).slice(0, 200)).toMatchObject({ status: 200 }) } }
    await can('bob', patch('person', 'bob', { about: 'hello' }), patch('message', 'm-hall', { marks: { up: ['bob'] } }), patch('message', 'm-hall', { pinned: true }), patch('room', 'hall', { read: { bob: 5 } }), patch('leave', 'l-bob', { note: 'flu' }), drop('week', 'bob 2026-01-05'), make('week', { id: 'bob 2026-01-05', who: 'bob', monday: '2026-01-05', state: 'sent', minutes: 5, at: 2 }), patch('notice', 'n-bob', { read: true }), make('room', ROOM('two', 'direct', ['bob', 'ann'])), make('message', SAID('x', 'two', 'bob')), patch('message', 'x', { words: 'better', edited: 9 }), make('notice', { id: 'n2', to: 'ann', by: 'bob', at: 1, words: 'hi' }), patch('bill', 'b-bob', { state: 'sent' }))
    await can('ann', patch('leave', 'l-bob', { state: 'yes', by: 'ann' }), patch('leave', 'l-bob', { state: 'asked', by: undefined }), patch('week', 'bob 2026-01-05', { state: 'back', why: 'Tuesday', by: 'ann', at: 3 }), patch('house', 'house', { name: 'New' }), make('person', PERSON('new')), make('job', JOB))
    await can('gus', make('message', SAID('g', 'desk', 'gus')), make('remark', { id: 'rm', on: { of: 'doc', id: 'welcome' }, by: 'gus', at: 1, words: 'nice' }), patch('person', 'gus', { name: 'Gus' })); expect(os.box.one('house', 'house')!.me).toBe('ann')
  })
  it('there is always an owner, and whoever is taken off the list is out at once', async () => {
    const os = await open(), ann = await enter(os, 'ann'), olga = await enter(os, 'olga'), line = (await olga.ask('GET', '/api/follow?from=0')).body!.getReader(); expect((await ann.put(drop('person', 'olga')(os.box))).status).toBe(200)
    for (;;) if ((await line.read()).done) break
    expect((await olga.ask('GET', '/api/all')).status).toBe(401); for (const last of [drop('person', 'ann'), patch('person', 'ann', { access: 'member' })]) expect(await ann.put(last(os.box))).toEqual({ status: 403, why: 'There has to be an owner. Make somebody else one first.' })
  })
  it('an agent cannot say yes to itself, nor write in a job of another', () => {
    const asks: Job = { ...JOB, state: 'asks', ask: { words: 'Send it?' } }, here = new Box({ read: async () => ({}), write: async () => {} }, { ...first(), job: [asks] }), may = (who: string, now: Job, was = asks) => mayWrite(here, who, { of: 'job', was, now })
    expect(may('scout', { ...asks, state: 'running', ask: undefined })).toBe(AGENT); expect(may('scout', { ...asks, ask: { words: 'Tea?' } })).toBe(AGENT); expect(may('bob', { ...asks, state: 'waiting', ask: undefined, lines: [...asks.lines, { id: 'l2', by: 'bob', at: 2, words: 'Yes' }] })).toBe(true)
    expect(may('bob', { ...asks, cost: 5 })).toBe(FIXED); expect(may('scout', { ...JOB, cost: 5, state: 'running', lines: [...JOB.lines, { id: 'l3', by: 'scout', at: 3, words: 'On it' }] }, JOB)).toBe(true); expect(may('bob', { ...JOB, lines: [{ ...JOB.lines[0]!, words: 'Rob a bank' }] }, JOB)).toBe(THEIRS)
  })
  it('says no in the house’s language', async () => { const os = await open(), ann = await enter(os, 'ann'), bob = await enter(os, 'bob'); await ann.put(patch('house', 'house', { lang: 'vi' })(os.box)); expect((await bob.put(patch('house', 'house', { name: 'x' })(os.box))).why).toBe('Chỉ chủ mới được đổi mục này.') })
})

/** Two guests, each a client of their own: Gus, and Pia whose things are planted here. Nothing of Pia’s, and nothing of the house’s own, is Gus’s. */
describe('a guest and what is not theirs', () => {
  const HERS = { id: 'bait', by: 'pia', who: 'pia', to: 'pia', one: 'pia', from: 'pia', keeper: 'pia', people: ['pia'], only: ['pia'], with: ['pia'], called: ['pia'], crew: [], on: [] as never, at: 1, room: 'hers', doc: 'hers', row: 'deal', table: 'sales', price: 'price', order: 'gone', bill: 'gone', login: 'gone', screen: 'gone', opening: 'gone', values: {}, lines: [], changes: [], facts: {}, shares: [], words: 'planted', name: 'planted', state: 'yes', scope: 'all', kind: 'direct' }
  const planted = (kind: Kind) => (kind === 'remark' ? { ...HERS, on: { of: 'doc', id: 'hers' } } : HERS) as never
  const here = () => { const held = first(), page = held.doc![0]!; return new Box({ read: async () => ({}), write: async () => {} }, { ...held, person: [...held.person!, PERSON('pia', { access: 'guest' })], doc: [...held.doc!, { ...page, id: 'hers', title: 'Pia only', with: ['pia'] }], room: [...held.room!, ROOM('hers', 'direct', ['ann', 'pia'])] }) }

  it('reads none of it, of any kind', () => {
    const box = here()
    expect(KINDS.filter((kind) => sees(box, 'gus', kind, planted(kind)))).toEqual(['house'])
  })
  it('changes, throws away and makes none of it, of any kind', () => {
    const box = here(), done = KINDS.flatMap((of) => { const was = planted(of), now = { ...(was as object), planted: true } as never; return ([['change', was, now], ['drop', was, null], ['make', null, now]] as const).filter(([, a, z]) => judge(box, 'gus', { of, was: a, now: z }) === true).map(([how]) => `${how} ${of}`) })
    expect(done).toEqual([])
  })
  it('is shown no kind that was not opened to guests, even one that is made out to them', () => {
    const box = here(), his = JSON.parse(JSON.stringify(HERS).replaceAll('pia', 'gus')) as never
    expect(KINDS.filter((kind) => !['house', 'person', 'doc', 'remark', 'room', 'message', 'notice', 'snag', 'role', 'login', 'file', 'feed'].includes(kind) && sees(box, 'gus', kind, his))).toEqual([])
  })
  it.each([['an agency', sample], ['a shop', shop]] as const)('finds nothing in %s full of records where nothing was shared with them', async (_, start) => {
    const held = (await start()) as Held, box = new Box({ read: async () => ({}), write: async () => {} }, { ...held, person: [...held.person!, PERSON('zz-gus', { access: 'guest' })] })
    expect(Object.fromEntries(KINDS.map((kind) => [kind, box.all(kind).filter((one) => sees(box, 'zz-gus', kind, one as never)).map((one) => one.id)]).filter(([, ids]) => ids!.length))).toEqual({ house: ['house'], person: ['zz-gus'] })
  })
  it('is sent the role they hold, so their page knows it, and no other', () => {
    const held = first(), role = (id: string) => ({ id, name: id, icon: 'Table2', order: 1, opens: [], parts: {}, tables: {}, gives: true, by: 'ann', at: 1 })
    const box = new Box({ read: async () => ({}), write: async () => {} }, { ...held, role: [role('client'), role('staff')], person: held.person!.map((one) => (one.id === 'gus' ? { ...one, roles: ['client'] } : one)) })
    expect(box.all('role').filter((one) => sees(box, 'gus', 'role', one)).map((one) => one.id)).toEqual(['client'])
  })
  it('is told how the house looks and who somebody is, and nothing of how it is run', () => {
    const box = here(), house = { ...box.one('house', 'house')!, upTo: 5, head: 'x', goes: { off: ['ann'] }, book: { on: '2026-01-01', cash: 1, bank: 2 }, groups: [], rates: [] } as Kinds['house'], ann = { ...box.one('person', 'ann')!, boss: 'olga', daysOff: 3, budget: 9, roles: ['r'], gaps: [] }
    const said = Object.keys(shownTo(box, 'gus', 'house', house, house)), card = Object.keys(shownTo(box, 'gus', 'person', ann, ann))
    for (const part of ['upTo', 'head', 'goes', 'book', 'groups', 'rates', 'payto']) expect(said).not.toContain(part)
    expect(said).toEqual(expect.arrayContaining(['name', 'look', 'lang', 'places'])); expect(['boss', 'daysOff', 'budget', 'roles', 'gaps'].filter((part) => card.includes(part))).toEqual([])
  })
})

describe('the ways in', () => {
  it('a link works once, a new one ends the one before, and nothing of them is in the store', async () => {
    const os = await open(), ann = await enter(os, 'ann'), ask = async () => ((await (await ann.ask('POST', '/api/invite', { person: 'bob' })).json()) as { link: string }).link.split('/').at(-1)!, old = await ask(), link = await ask(), look = new Browser(os)
    expect((await look.ask('POST', '/api/door/look', { link: old })).status).toBe(410); expect(await (await look.ask('POST', '/api/door/look', { link })).json()).toMatchObject({ id: 'bob', by: { name: 'Ann' } })
    const [a, b] = await Promise.all([look.ask('POST', '/api/door', { link }), new Browser(os).ask('POST', '/api/door', { link })]); expect([a.status, b.status].sort()).toEqual([200, 410])
    expect((a.ok ? a : b).headers.getSetCookie()[0]).toMatch(/^bos=[\w-]{43}; Path=\/; HttpOnly; SameSite=Lax; Max-Age=2592000$/)
    const store = readFileSync(join(os.data, 'business.db')).toString('latin1') + readFileSync(join(os.data, 'business.db-wal')).toString('latin1'); for (const secret of [link, ann.cookie.split('=')[1]!]) expect(store).not.toContain(secret)
    expect(JSON.stringify((await ann.all()).held)).not.toContain('session')
  })
  it('the door asks an owner without a name for one, once, and never renames anybody else', async () => {
    const os = await open(folder(), { first: () => bare() }), look = new Browser(os), way = async (who?: string) => (await os.link(who)).split('/').at(-1)!, link = await way()
    expect(await (await look.ask('POST', '/api/door/look', { link })).json()).toMatchObject({ name: 'You', nameless: true })
    expect((await look.ask('POST', '/api/door', { link, name: '  Mara Quill ' })).status).toBe(200)
    expect(os.box.all('person').map((one) => one.name)).toEqual(['Mara Quill'])
    const again = await way(), other = new Browser(os); expect(await (await other.ask('POST', '/api/door/look', { link: again })).json()).not.toHaveProperty('nameless')
    await other.ask('POST', '/api/door', { link: again, name: 'Somebody Else' }); expect(os.box.all('person')[0]!.name).toBe('Mara Quill')
  })
  it('a link and a session end by themselves, and thirty days begin again for whoever comes back', async () => {
    const os = await open(), link = (await os.link('bob')).split('/').at(-1), cy = await enter(os, 'cy'), now = Date.now(), DAY = 86_400_000, clock = vi.spyOn(Date, 'now')
    clock.mockReturnValue(now + 8 * DAY); expect((await new Browser(os).ask('POST', '/api/door', { link })).status).toBe(410)
    clock.mockReturnValue(now + 29 * DAY); expect((await cy.ask('GET', '/api/all')).headers.get('set-cookie')).toContain('Max-Age=2592000'); clock.mockReturnValue(now + 58 * DAY); expect((await cy.ask('GET', '/api/all')).status).toBe(200); clock.mockReturnValue(now + 89 * DAY); expect((await cy.ask('GET', '/api/all')).status).toBe(401)
  })
  it('is secure on https, shows where you are signed in, and ends one from another', async () => {
    const os = await open(folder(), { address: 'https://team.test' }), link = (await os.link('bob')).split('/').at(-1), answer = await os.fetch(new Request('https://team.test/api/door', { method: 'POST', headers: { origin: 'https://team.test', 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) Firefox/140.0' }, body: JSON.stringify({ link }) })); expect(answer.headers.get('set-cookie')).toMatch(/; Secure$/)
    const one = await enter(os, 'bob'), list = async (who: Browser) => (await (await who.ask('GET', '/api/sessions')).json()) as { id: string; where: string; here?: boolean }[], both = await list(one); expect(both).toHaveLength(2); expect(both.filter((it) => it.here)).toHaveLength(1); const other = both.find((it) => !it.here)!; expect(other.where).toBe('Firefox, Linux')
    const cy = await enter(os, 'cy'); await cy.ask('DELETE', `/api/sessions/${other.id}`); expect(await list(one)).toHaveLength(2); await one.ask('DELETE', `/api/sessions/${other.id}`); expect(await list(one)).toHaveLength(1)
  })
  it('reads a website for an owner only, and hands it over as plain bytes that no browser opens as a page of ours', async () => {
    const asked: string[] = [], os = await open(folder(), { reach: async (address) => { asked.push(address); if (address.startsWith('10.')) throw new NotThere('inside'); return { bytes: new TextEncoder().encode('<script>x</script>'), type: 'text/html', at: 'https://quay.example/' } } }), ann = await enter(os, 'ann'), bob = await enter(os, 'bob')
    expect((await new Browser(os).ask('GET', '/api/reach?at=quay.example')).status).toBe(401); expect((await bob.ask('GET', '/api/reach?at=quay.example')).status).toBe(403); expect(asked).toEqual([])
    const got = await ann.ask('GET', '/api/reach?at=quay.example'); expect(await got.text()).toBe('<script>x</script>')
    expect([got.headers.get('content-type'), got.headers.get('content-disposition'), got.headers.get('x-content-type-options'), got.headers.get('x-said-type'), got.headers.get('x-said-at')]).toEqual(['application/octet-stream', 'attachment', 'nosniff', 'text/html', 'https://quay.example/'])
    const no = await ann.ask('GET', '/api/reach?at=10.0.0.1'); expect(no.status).toBe(422); expect(((await no.json()) as { why: string }).why).toBe('That address leads into your own network, so it is not read.')
    // A server that brings nothing says so, and so many a while is enough for anybody.
    expect((await (await enter(await open(), 'ann')).ask('GET', '/api/reach?at=quay.example')).status).toBe(404)
    const all = await Promise.all(Array.from({ length: 600 }, () => ann.ask('GET', '/api/reach?at=quay.example').then((one) => one.status))); expect(all.filter((one) => one === 429)).toHaveLength(2)
  })
  it('shows anybody signed in the card of a link, with only the pictures its page names', async () => {
    const asked: string[] = [], web: Record<string, [string, string]> = { 'https://quay.example/roast': ['text/html', '<title>How we roast</title><meta property="og:image" content="/p.png"><link rel="icon" href="/page.html">'], 'https://quay.example/p.png': ['image/png', 'png'], 'https://quay.example/page.html': ['text/html', '<script>x</script>'] }
    const os = await open(folder(), { reach: async (address) => { asked.push(address); const got = web[address]; if (!got) throw new NotThere('gone'); return { bytes: new TextEncoder().encode(got[1]), type: got[0], at: address } } }), bob = await enter(os, 'bob'), at = encodeURIComponent('https://quay.example/roast')
    expect((await new Browser(os).ask('GET', `/api/look?at=${at}`)).status).toBe(401); expect(asked).toEqual([])
    expect(await (await bob.ask('GET', `/api/look?at=${at}`)).json()).toMatchObject({ title: 'How we roast', site: 'quay.example', picture: `/look/picture?at=${at}` }); const got = await bob.ask('GET', `/api/look/picture?at=${at}`)
    expect([got.status, got.headers.get('content-type'), got.headers.get('x-content-type-options')]).toEqual([200, 'image/png', 'nosniff']); expect(got.headers.get('content-security-policy')).toContain('sandbox'); expect(asked).toEqual(['https://quay.example/roast', 'https://quay.example/p.png'])
    // What calls itself a mark and is a page is not handed on, and neither is anything that is no address.
    expect((await bob.ask('GET', `/api/look/icon?at=${at}`)).status).toBe(404); expect((await bob.ask('GET', '/api/look?at=file:///etc/passwd')).status).toBe(404); expect((await bob.ask('GET', `/api/look?at=${encodeURIComponent('https://gone.example/')}`)).status).toBe(422)
  })
  it('hands a phone what it needs before anybody signed in, and lets only an owner draw the icon', async () => {
    const os = await open(), stranger = new Browser(os), ann = await enter(os, 'ann'), bob = await enter(os, 'bob'), png = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2])], { type: 'image/png' })
    const script = await stranger.ask('GET', '/app/sw.js'); expect([script.status, script.headers.get('service-worker-allowed')]).toEqual([200, '/'])
    expect(((await (await stranger.ask('GET', '/app/manifest.webmanifest')).json()) as { name: string; icons: unknown[] })).toMatchObject({ name: 'Team', icons: [] }); expect((await stranger.ask('GET', '/app/icon/192.png')).status).toBe(404)
    expect((await bob.ask('POST', '/api/icon?size=192&stamp=x1', png)).status).toBe(403); expect((await ann.ask('POST', '/api/icon?size=192&stamp=x1', new Blob(['<svg onload=x>'], { type: 'image/png' }))).status).toBe(400)
    for (const size of ['180', '192', '512', 'badge']) expect((await ann.ask('POST', `/api/icon?size=${size}&stamp=x1`, png)).status).toBe(200)
    const icon = await stranger.ask('GET', '/app/icon/192.png'); expect([icon.status, icon.headers.get('content-type')]).toEqual([200, 'image/png']); expect(((await (await stranger.ask('GET', '/app/manifest.webmanifest')).json()) as { icons: unknown[] }).icons).toHaveLength(4)
  })
  it('keeps your phones to yourself', async () => {
    const os = await open(), stranger = new Browser(os), ann = await enter(os, 'ann'), bob = await enter(os, 'bob'), line = { endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys: { p256dh: Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString('base64url'), auth: Buffer.alloc(16, 7).toString('base64url') } }
    for (const [how, path] of [['GET', '/api/phone'], ['GET', '/api/phone/key'], ['POST', '/api/phone'], ['POST', '/api/phone/try'], ['POST', '/api/phone/answer']] as const) expect((await stranger.ask(how, path, how === 'POST' ? {} : undefined)).status).toBe(401)
    expect((await ann.ask('POST', '/api/phone', { line: { ...line, endpoint: 'https://10.0.0.5/x' } })).status).toBe(400)
    const { id } = (await (await ann.ask('POST', '/api/phone', { line })).json()) as { id: string }, list = async (one: Browser) => ((await (await one.ask('GET', '/api/phone')).json()) as { id: string }[]).map((each) => each.id)
    expect([await list(ann), await list(bob)]).toEqual([[id], []]); await bob.ask('DELETE', `/api/phone/${id}`); expect(await list(ann)).toEqual([id])
    const more = await enter(os, 'ann'), sessions = (await (await more.ask('GET', '/api/sessions')).json()) as { id: string; here?: boolean }[]; for (const one of sessions) if (!one.here) await more.ask('DELETE', `/api/sessions/${one.id}`)
    expect(await list(more)).toEqual([])
  })
  it('only owners invite others, and wrong tries have to wait', async () => {
    const os = await open(), bob = await enter(os, 'bob'); expect((await bob.ask('POST', '/api/invite', { person: 'cy' })).status).toBe(403); expect((await bob.ask('POST', '/api/invite', { person: 'bob' })).status).toBe(200); expect((await (await enter(os, 'ann')).ask('POST', '/api/invite', { person: 'scout' })).status).toBe(404)
    const thief = new Browser(os, '192.0.2.6'), tries: number[] = []; for (let n = 0; n < 12; n++) tries.push((await thief.ask('POST', '/api/door', { link: `guess${n}` })).status); expect(tries.slice(0, 10)).toEqual(Array(10).fill(410)); expect(tries.slice(10)).toEqual([429, 429]); expect((await new Browser(os, '192.0.2.7').ask('POST', '/api/door', { link: 'x' })).status).toBe(410)
  })
  it('a page of another site cannot write, and nobody comes in without a session', async () => {
    const os = await open(), bob = await enter(os, 'bob'), change = { changes: [edit('row', null, ROW('x', 'jobs', {}, 'bob'))] }
    for (const origin of ['http://evil.test', 'null', 'http://team.test.evil.test', '']) expect((await bob.ask('POST', '/api/changes', change, { origin })).status, origin).toBe(403)
    expect(os.box.one('row', 'x')).toBeUndefined(); expect((await bob.ask('GET', '/api/all')).headers.get('access-control-allow-origin')).toBeNull()
    const stranger = new Browser(os); for (const [how, path] of [['GET', '/api/all'], ['POST', '/api/changes'], ['GET', '/api/follow?from=0'], ['GET', '/api/files/f-ann'], ['PUT', '/api/files/x'], ['GET', '/api/sessions'], ['GET', '/api/keys'], ['POST', '/api/invite'], ['POST', '/api/ask'], ['GET', '/api/nothing']] as const) expect((await stranger.ask(how, path, how === 'GET' ? undefined : {})).status, path).toBe(401)
    const hello = await (await stranger.ask('GET', '/api/hello')).text(); expect(hello).toContain('"who":null'); expect(hello).not.toContain('Ann')
  })
  it('a host with its own sign-in says who it is, and there are no links', async () => {
    const os = await open(folder(), { who: (request) => request.headers.get('x-user') }), as = (user: string, path: string) => os.fetch(new Request(AT + path, { headers: { 'x-user': user } })); expect(((await (await as('cy', '/api/all')).json()) as { held: Held }).held.house![0]!.me).toBe('cy'); expect((await as('nobody', '/api/all')).status).toBe(401); expect((await as('ann', '/api/sessions')).status).toBe(404); expect(await (await as('ann', '/api/hello')).json()).toMatchObject({ doors: false, who: 'ann' })
  })
})

describe('agents', () => {
  const asked: string[] = [], hands: Serving['hands'] = async (_, agent, box) => { asked.push(agent); const row = box.one('row', 'roof')!; box.put('row', { ...row, values: { ...row.values, state: 'seen' }, by: agent }); box.patch('person', 'bob', { access: 'owner' }); const saving = await box.settled(); return Response.json({ sees: box.all('message').map((one) => one.id), bills: box.all('bill').length, saving }) }
  const call = (os: Served, key?: string, how: RequestInit = {}) => os.fetch(new Request(`${AT}/mcp`, { method: 'POST', body: how.method ? undefined : '{}', ...how, headers: { ...(key ? { authorization: `Bearer ${key}` } : {}), ...(how.headers as Record<string, string>) } }), '192.0.2.9')
  it('come in with a key, as themselves and with their own rights', async () => {
    const os = await open(folder(), { hands }), ann = await enter(os, 'ann'), bob = await enter(os, 'bob'), made = (await (await ann.ask('POST', '/api/keys', { agent: 'scout', name: 'Laptop' })).json()) as { id: string; key: string; end: string }; expect(made.key).toMatch(/^bos_[\w-]{43}$/); expect(made.key.endsWith(made.end)).toBe(true)
    const { at } = await bob.all(), answer = (await (await call(os, made.key)).json()) as object; expect(answer).toEqual({ sees: ['m-hall', 'm-desk'], bills: 2, saving: { state: 'refused', why: 'Only an owner can change that.' } })
    expect(os.box.one('row', 'roof')).toMatchObject({ by: 'scout', values: { state: 'seen' } }); expect(os.box.one('person', 'bob')!.access).toBe('member'); expect(await bob.hear(at, (heard) => heard.includes('seen'))).toContain('"by":"scout"')
    const list = await (await ann.ask('GET', '/api/keys')).json() as { used?: number }[]; expect(list[0]!.used).toBeGreaterThan(0); expect(JSON.stringify(list)).not.toContain(made.key)
    // What people do after that is there the next time it looks.
    await bob.put(edit('message', null, SAID('m5', 'hall', 'bob'))); expect(((await (await call(os, made.key)).json()) as { sees: string[] }).sees).toContain('m5')
  })
  it('a wrong key, an ended one and none at all get the same answer', async () => {
    const os = await open(folder(), { hands }), ann = await enter(os, 'ann'), { key, id } = (await (await ann.ask('POST', '/api/keys', { agent: 'scout' })).json()) as { key: string; id: string }; expect((await call(os, key)).status).toBe(200); await ann.ask('DELETE', `/api/keys/${id}`)
    const said = async (answer: Response) => [answer.status, [...answer.headers], await answer.text()]; asked.length = 0; const [ended, wrong, none, cookie] = [await said(await call(os, key)), await said(await call(os, `bos_${'x'.repeat(43)}`)), await said(await call(os)), await said(await call(os, undefined, { headers: { cookie: ann.cookie } }))]
    expect(ended[0]).toBe(401); expect(wrong).toEqual(ended); expect(none).toEqual(ended); expect(cookie).toEqual(ended); expect(asked).toEqual([])
  })
  it('no key for a person, none made by who is no owner, and only POST from here', async () => {
    const os = await open(folder(), { hands }), ann = await enter(os, 'ann'), bob = await enter(os, 'bob'); expect((await ann.ask('POST', '/api/keys', { agent: 'bob' })).status).toBe(400); for (const [how, path] of [['POST', '/api/keys'], ['GET', '/api/keys'], ['DELETE', '/api/keys/x']] as const) expect((await bob.ask(how, path, how === 'POST' ? { agent: 'scout' } : undefined)).status).toBe(403)
    const { key } = (await (await ann.ask('POST', '/api/keys', { agent: 'scout' })).json()) as { key: string }; for (const method of ['GET', 'DELETE']) { const answer = await call(os, key, { method }); expect(answer.status).toBe(405); expect(answer.headers.get('allow')).toBe('POST') }
    expect((await call(os, key, { headers: { origin: 'http://evil.test' } })).status).toBe(403); expect((await call(os, key, { headers: { origin: AT } })).status).toBe(200); expect((await os.fetch(new Request(`${AT}/api/all`, { headers: { authorization: `Bearer ${key}` } }))).status).toBe(401)
    expect((await (await open()).fetch(new Request(`${AT}/mcp`, { method: 'POST' }))).status).toBe(404)
    await ann.put(edit('person', os.box.one('person', 'scout')!, null)); expect((await call(os, key)).status).toBe(401)
  })
})

describe('what an agent did', () => {
  /** Scout with the real tools, over the wire. */
  async function scout(more: Partial<Person> = {}) {
    const os = await open(folder(), WITH), ann = await enter(os, 'ann'), bob = await enter(os, 'bob'), { key } = (await (await ann.ask('POST', '/api/keys', { agent: 'scout' })).json()) as { key: string }; if (Object.keys(more).length) await ann.put(edit('person', os.box.one('person', 'scout')!, { ...os.box.one('person', 'scout')!, ...more }))
    const use = async (name: string, given: Record<string, unknown> = {}) => { const answer = await os.fetch(new Request(`${AT}/mcp`, { method: 'POST', headers: { authorization: `Bearer ${key}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: given } }) })), { result } = (await answer.json()) as { result: { isError?: boolean; content: { text: string }[] } }; return { wrong: !!result.isError, text: result.content[0]!.text } }
    return { os, ann, bob, cy: await enter(os, 'cy'), use, deeds: () => os.box.all('deed') }
  }
  /** A box in a browser: what the buttons on the page do. */
  const at = async (os: Served, browser: Browser) => { page(os, browser); const box = await Box.open(serverSource(), () => ({})); return box }
  it('is written down with before and after, seen by whoever sees the thing, and taken back in one go', async () => {
    const { os, ann, bob, use, deeds } = await scout(), said = await use('put_rows', { table: 'jobs', rows: [{ row: 'roof', values: { state: 'done' } }] }); expect(said).toMatchObject({ wrong: false }); expect(os.box.one('row', 'roof')).toMatchObject({ by: 'scout', values: { state: 'done' } })
    expect(deeds()).toMatchObject([{ by: 'scout', state: 'done', changes: [{ of: 'row', item: 'roof' }] }]); expect((await bob.all()).held.deed).toHaveLength(1)
    const box = await at(os, ann); expect(takeBack(box, box.all('deed')[0]!)).toBe('back'); expect(await box.settled()).toEqual({ state: 'saved' }); expect(os.box.one('row', 'roof')).toMatchObject({ values: { state: 'new' } }); expect(deeds()[0]).toMatchObject({ state: 'back', said: { by: 'ann' } })
    expect((await use('put_rows', { table: 'jobs', rows: [{ row: 'roof', values: { state: 'later' } }] })).wrong).toBe(false); expect((await use('undo', { since: '00:00' })).text).toContain('taken back'); expect(os.box.one('row', 'roof')!.values.state).toBe('new')
  })
  it('that costs money waits for an owner, and a yes does it in the agent\'s name', async () => {
    const { os, ann, bob, use, deeds } = await scout(), said = await use('bill', { way: 'we_send', who: 'Harbour', lines: [{ words: 'Roof', price: 90 }] }); expect(said.text).toContain('waits for somebody to say yes'); expect(os.box.all('bill')).toHaveLength(2); const [deed] = deeds(); expect(deed!.state).toBe('asks')
    // Bob sees no bills of others, so not this either; and his yes counts for nothing.
    expect((await bob.all()).held.deed).toHaveLength(0); expect((await bob.put(edit('deed', deed!, { ...deed!, state: 'done', said: { by: 'bob', at: 1 } }))).status).toBe(404)
    const box = await at(os, ann); expect(agree(box, box.one('deed', deed!.id)!)).toBe('done'); expect(await box.settled()).toEqual({ state: 'saved' })
    expect(os.box.all('bill').filter((one) => one.by === 'scout')).toHaveLength(1); expect(deeds()[0]).toMatchObject({ state: 'done', said: { by: 'ann' } })
  })
  it('that sends a paper waits as well: with a yes the link opens, and is taken back with it', async () => {
    const { os, ann, use, deeds } = await scout({ may: { customers: 'alone', money: 'alone', pages: 'alone' } }), made = await use('write_page', { title: 'House rules', words: 'No smoking.' }), what = /page\/[\w-]+/.exec(made.text)![0], said = await use('send_paper', { what, to: 'Harbour', until: '2999-01-01' }); expect(said).toMatchObject({ wrong: false }); expect(said.text).toContain('waits for somebody to say yes'); expect(os.box.all('letter')).toHaveLength(0)
    const asked = deeds().at(-1)!, drawn = asked.changes[0]!.now as Letter, there = async () => (await os.fetch(new Request(`${AT}/o/${drawn.key}`))).status; expect(await there()).toBe(404)
    const box = await at(os, ann); expect(agree(box, box.one('deed', asked.id)!)).toBe('done'); expect(await box.settled()).toEqual({ state: 'saved' }); expect(os.box.all('letter')).toMatchObject([{ who: 'Harbour', by: 'scout', sign: true, made: drawn.at }]); expect(await there()).toBe(200); expect((await use('open', { what })).text).toContain(`/o/${drawn.key}`)
    expect(takeBack(box, box.one('deed', asked.id)!)).toBe('back'); expect(await box.settled()).toEqual({ state: 'saved' }); expect(await there()).toBe(404)
  })
  it('and a rule of the house does the same to a person: the page takes the edit back, and shows what waits', async () => {
    const os = await open(), bob = await enter(os, 'bob'); await os.write('ann', [edit('gate', null, { id: 'g', on: 'row', table: 'jobs', does: 'change', fields: ['state'], who: 'owner', by: 'ann', at: 1 })])
    const box = await at(os, bob); setValue(box, box.one('row', 'roof')!, 'state', 'done'); const saving = await box.settled(); expect(saving).toMatchObject({ state: 'refused', why: 'This waits for a yes from Ann or olga.' })
    expect(box.one('row', 'roof')!.values.state).toBe('new'); expect(os.box.one('row', 'roof')!.values.state).toBe('new'); expect(os.box.one('deed', (saving as { deed: string }).deed)).toMatchObject({ by: 'bob', state: 'asks', gates: ['g'] })
  })
  it('cannot be used to slip something else in under a yes', async () => {
    const { os, ann, use, deeds } = await scout(); await use('bill', { way: 'we_send', who: 'Harbour', lines: [{ words: 'Roof', price: 90 }] }); const [deed] = deeds(), [asked] = deed!.changes, bill = asked!.now as Bill
    const yes = (now: Bill) => ann.put(edit('bill', null, now), edit('deed', deed!, { ...deed!, state: 'done', said: { by: 'ann', at: 1 } })); expect(await yes({ ...bill, number: '9999' })).toMatchObject({ status: 403 }); expect(os.box.all('bill')).toHaveLength(2); expect(deeds()[0]!.state).toBe('asks')
    expect((await yes(bill)).status).toBe(200); expect(os.box.one('bill', bill.id)).toMatchObject({ by: 'scout' }); expect((await yes(bill)).status).toBe(200); expect(os.box.all('bill')).toHaveLength(3)
  })
  it('is never answered by an agent, made up by a person, or lost from the list', async () => {
    const { os, bob, ann, use, deeds } = await scout(); await use('put_rows', { table: 'jobs', rows: [{ row: 'roof', values: { state: 'done' } }] }); const [deed] = deeds()
    expect((await ann.put(edit('deed', null, { ...deed!, id: 'made-up' }))).status).toBe(403); expect((await bob.put(edit('deed', deed!, null))).status).toBe(403); expect((await bob.put(edit('deed', deed!, { ...deed!, state: 'back', said: { by: 'bob', at: 1 } }))).status).toBe(403)
    const asks = { ...deed!, state: 'asks' as const }, box = { one: (of: Kind, id: string) => (of === 'deed' ? asks : os.box.one(of, id)), all: os.box.all.bind(os.box) } as unknown as Box; expect(mayWrite(box, 'scout', { of: 'deed', was: asks, now: { ...asks, state: 'done', said: { by: 'scout', at: 1 } } })).not.toBe(true)
  })
  it('stays out of two people\'s talk, and a refusal by the server is not told as done', async () => {
    const { os, use, deeds } = await scout({ may: { money: 'never', setup: 'alone' } }); expect((await use('find', { words: 'secret' })).text).not.toContain('between two'); expect((await use('open', { what: 'bill/b-ann' })).wrong).toBe(true)
    // It may set things up by its own limits, but an automation is an owner's here: nothing of it stays, not even the note that it did.
    const said = await use('automate', { name: 'Hello', when: { is: 'joins' }, then: [{ do: 'say', room: 'hall', words: 'Hi' }] }); expect(said).toEqual({ wrong: true, text: 'Nothing was done. Only an owner can change that.' }); expect(os.box.all('rule')).toHaveLength(0); expect(deeds()).toHaveLength(0)
  })
  it('goes on building what waits for a yes, tells about it, and all of it is there with the yes', async () => {
    const { os, ann, bob, use, deeds } = await scout({ may: { setup: 'asks' } }), first = await use('set_up', { like: 'bikes', called: 'Bright Bikes', bare: true }); expect(first.text).toContain('waits for somebody to say yes'); const [deed] = deeds(), many = deed!.changes.length
    const wall = await use('screen', { says: 'Workshop TV: open repairs as tickets, how many open repairs' }), address = /screen\/[\w-]+/.exec(wall.text)![0]; expect(wall).toMatchObject({ wrong: false }); expect(wall.text).not.toContain('in the bar'); expect(deeds()[0]!.changes.length).toBeGreaterThan(many)
    // Its own work is there for the next thing it does, by the address it was given.
    expect((await use('screen', { screen: address, says: 'Workshop TV: open repairs as tickets', top: true })).text).toContain('Changed'); expect((await use('open', { what: address })).text).toContain('Workshop TV: open repairs'); expect(deeds()).toHaveLength(1)
    // Whoever has to say yes is told where they talk already, with all of it under the words.
    const said = await use('say', { to: ['Ann'], words: `The workshop has ${address}. Look and say yes?` }); expect(said).toMatchObject({ wrong: false }); const message = os.box.all('message').find((one) => one.by === 'scout')!; expect(message).toMatchObject({ carries: { of: 'deed', id: deed!.id } }); expect(message.words).toBe('The workshop has Workshop TV. Look and say yes?')
    // Nobody else puts anything in it, and it does not answer itself.
    const now = deeds().find((one) => one.id === deed!.id)!; expect((await bob.put(edit('deed', now, { ...now, told: 'x' }))).status).toBe(404); expect((await ann.put(edit('deed', now, { ...now, changes: [] }))).status).toBe(403)
    const box = await at(os, ann); expect(agree(box, box.one('deed', deed!.id)!)).toBe('done'); expect(await box.settled()).toEqual({ state: 'saved' }); expect(os.box.one('screen', address.slice(7))).toMatchObject({ name: 'Workshop TV', top: true, by: 'scout' })
  })
  it('stops with the switch', async () => { const { ann, os, use } = await scout(), house = os.box.one('house', 'house')!; await ann.put(edit('house', house, { ...house, still: true })); expect(await use('look')).toMatchObject({ wrong: true }) })
})

describe('who answers to whom', () => {
  /** Bob answers to Cy, Cy to Ann, and so does Scout to Cy. Dee is beside them. */
  const line = (): Held => { const held = first(), boss: Record<string, string> = { bob: 'cy', cy: 'ann', scout: 'cy', dee: 'ann' }; return { ...held, person: [...held.person!, PERSON('dee')].map((one) => ({ ...one, ...(boss[one.id] ? { boss: boss[one.id]! } : {}) })), house: held.house!.map((one) => ({ ...one, currency: 'GBP', upTo: 50_000 })), leave: held.leave!.map((one) => ({ ...one, note: 'flu' })),
    bill: [...held.bill!, { ...BILL('b-paint', 'bob'), way: 'out', state: 'sent', lines: [{ id: 'l', words: 'Paint', count: 1, price: 4_000 }] }, { ...BILL('b-van', 'bob'), way: 'out', state: 'sent', lines: [{ id: 'l', words: 'Van', count: 1, price: 900_000 }] }] } }
  const start = async (more: Partial<Serving> = {}) => { const os = await open(folder(), { first: line, ...more }); return { os, ann: await enter(os, 'ann'), bob: await enter(os, 'bob'), cy: await enter(os, 'cy'), dee: await enter(os, 'dee') } }
  const change = <K extends Kind>(os: Served, of: K, id: string, part: Partial<Kinds[K]>) => { const was = os.box.one(of, id)!; return edit(of, was, { ...was, ...part }) }
  it('brings everybody their own morning paper, and nobody reads in it what they may not see', async () => {
    const clock = new Date(), time = `${String(clock.getHours()).padStart(2, '0')}:${String(clock.getMinutes()).padStart(2, '0')}`, days = (n: number) => dayKey(Date.now() - n * 86_400_000)
    const { os } = await start({ first: () => { const held = line(); return { ...held, house: held.house!.map((one) => ({ ...one, work: { from: 0, until: 24, days: [1, 2, 3, 4, 5, 6, 7] } })), person: held.person!.map((one) => (['ann', 'bob', 'cy'].includes(one.id) ? { ...one, paper: time } : one)), bill: [{ ...BILL('b-in', 'ann'), currency: 'GBP', way: 'in', who: 'Kay & Co', state: 'paid', paid: days(1), due: days(1), lines: [{ id: 'l', words: 'Work', count: 1, price: 90_000 }] }] } } })
    await soon(() => os.box.all('notice').filter((one) => one.via === 'paper').length >= 3); const papers = new Map(os.box.all('notice').filter((one) => one.via === 'paper').map((one) => [one.to, one]))
    expect([...papers.keys()].sort()).toEqual(['ann', 'bob', 'cy']); expect(papers.get('ann')!.words).toContain('Kay & Co paid £900'); expect(papers.get('bob')!.words).not.toContain('Kay'); expect(papers.get('bob')).toMatchObject({ on: { of: 'paper' }, by: 'bob' })
  })
  it('whoever is above sees what waits for them, and their yes counts', async () => {
    const { os, bob, cy, dee } = await start(), mine = (await cy.all()).held, beside = (await dee.all()).held
    expect(names(mine, 'leave')).toEqual(['l-bob']); expect(names(mine, 'week')).toEqual(['bob 2026-01-05']); expect(names(mine, 'shift')).toEqual(['s-bob']); expect(names(mine, 'bill')).toEqual(['b-bob', 'b-paint', 'b-van']); for (const of of ['leave', 'week', 'shift', 'bill'] as const) expect(names(beside, of)).toEqual([])
    expect(await dee.put(change(os, 'leave', 'l-bob', { state: 'yes', by: 'dee' }))).toMatchObject({ status: 404 }); expect((await cy.put(change(os, 'leave', 'l-bob', { state: 'yes', by: 'cy' }), change(os, 'week', 'bob 2026-01-05', { state: 'yes', by: 'cy', at: 5, saw: { minutes: 0 } }))).status).toBe(200)
    // That Bob is away is for everybody now. Why is not.
    const off = (await dee.all()).held.leave!; expect(off).toMatchObject([{ id: 'l-bob', state: 'yes', kind: 'other' }]); expect(JSON.stringify(off)).not.toContain('flu'); expect((await bob.all()).held.leave).toMatchObject([{ note: 'flu', kind: 'sick' }])
  })
  it('a manager agrees to a bill up to what the house says, never to their own or a larger one', async () => {
    const { os, ann, bob, cy } = await start(), yes = (who: string) => ({ yes: { by: who, at: 1 } })
    expect((await bob.put(change(os, 'bill', 'b-paint', yes('bob')))).why).toBe('That is not yours to say yes to.'); expect((await cy.put(change(os, 'bill', 'b-paint', yes('ann')))).status).toBe(403); expect((await cy.put(change(os, 'bill', 'b-van', yes('cy')))).status).toBe(403)
    expect((await cy.put(change(os, 'bill', 'b-paint', yes('cy')))).status).toBe(200); expect((await ann.put(change(os, 'bill', 'b-van', yes('ann')))).status).toBe(200)
    // What was agreed to is what was read: no line of it changes afterwards, whoever tries.
    for (const who of [bob, cy, ann]) expect((await who.put(change(os, 'bill', 'b-paint', { lines: [{ id: 'l', words: 'Paint', count: 1, price: 40_000 }] }))).why).toMatch(/stays as it was sent/)
  })
  it('nobody lifts themselves, and no two answer to each other', async () => {
    const { os, ann, bob, cy, dee } = await start()
    for (const [who, of, part] of [[bob, 'bob', { boss: undefined }], [bob, 'dee', { boss: 'bob' }], [cy, 'cy', { boss: 'bob' }], [cy, 'bob', { access: 'owner' }], [cy, 'bob', { name: 'X' }], [dee, 'bob', { left: 5 }], [cy, 'scout', { may: { money: 'alone' } }]] as [Browser, string, Partial<Person>][]) expect((await who.put(change(os, 'person', of, part))).status).toBe(403)
    expect((await ann.put(change(os, 'person', 'cy', { boss: 'bob' }))).why).toBe('They would answer to each other in a circle.'); expect((await cy.put(change(os, 'person', 'scout', { off: true }), change(os, 'person', 'bob', { away: { until: '2026-02-01', cover: 'dee' } }))).status).toBe(200)
  })
  it('a page for two is nowhere for anybody else, with all that hangs on it', async () => {
    const { os, ann, bob, cy } = await start(), doc = os.box.all('doc')[0]!, mine = { ...doc, id: 'talk', title: 'Bob and Ann', parent: null, by: 'ann', only: ['ann', 'bob'] }
    expect((await ann.put(edit('doc', null, mine), edit('doc', null, { ...doc, id: 'under', parent: 'talk', by: 'ann' }), edit('remark', null, { id: 're', on: { of: 'doc', id: 'talk' }, by: 'ann', at: 1, words: 'a rise' }))).status).toBe(200)
    const his = (await cy.all()).held; expect(names(his, 'doc')).not.toContain('talk'); expect(names(his, 'doc')).not.toContain('under'); expect(names(his, 'remark')).toEqual([]); expect(names((await bob.all()).held, 'doc')).toEqual(expect.arrayContaining(['talk', 'under']))
    expect((await cy.put(edit('doc', mine, { ...mine, title: 'X' }))).why).toBe('That is not here, or it is not for you.')
    // Let in, he is sent it, and all that stands in it.
    const { at } = await cy.all(), heard = told(await cy.hear(at, (text) => text.includes('Bob and Ann'), {}, () => ann.put(change(os, 'doc', 'talk', { only: ['ann', 'bob', 'cy'] })))); expect(heard.at(-1)!.all).toBe(true); expect(names(heard.at(-1)!.data, 'doc')).toEqual(expect.arrayContaining(['talk', 'under'])); expect(names(heard.at(-1)!.data, 'remark')).toEqual(['re'])
  })
  it('whoever leaves is out at once, by whoever is above them, and what they did stays', async () => {
    const { os, cy, bob, dee } = await start(); expect((await dee.put(change(os, 'person', 'cy', { left: 5 }))).status).toBe(403); expect((await cy.put(change(os, 'person', 'bob', { left: 5, presence: 'away' }))).status).toBe(200)
    expect((await bob.ask('GET', '/api/all')).status).toBe(401); expect(os.box.one('bill', 'b-bob')).toMatchObject({ by: 'bob' }); const link = (await os.link('bob')).split('/').at(-1); expect((await new Browser(os).ask('POST', '/api/door', { link })).status).not.toBe(200)
  })
  it('what an agent asks waits for whoever it works for, and a yes to it is a yes to the bill in it', async () => {
    const { os, ann, cy } = await start(WITH), { key } = (await (await ann.ask('POST', '/api/keys', { agent: 'scout' })).json()) as { key: string }
    await os.fetch(new Request(`${AT}/mcp`, { method: 'POST', headers: { authorization: `Bearer ${key}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'bill', arguments: { way: 'we_were_sent', who: 'Paint shop', state: 'sent', lines: [{ words: 'Paint', price: 40 }] } } }) }))
    const [deed] = os.box.all('deed'); expect(deed).toMatchObject({ state: 'asks' }); expect((await cy.all()).held.deed).toHaveLength(1); page(os, cy); const box = await Box.open(serverSource(), () => ({})); expect(agree(box, box.one('deed', deed!.id)!)).toBe('done'); expect(await box.settled()).toEqual({ state: 'saved' })
    expect(os.box.all('bill').find((one) => one.by === 'scout')).toMatchObject({ who: 'Paint shop', yes: { by: 'cy' } })
  })
})
describe('a closed room', () => {
  it('is for the people in it, who may leave it, and everybody may quieten it for themselves only', async () => {
    const os = await open(), ann = await enter(os, 'ann'), bob = await enter(os, 'bob'), room = { ...ROOM('pay', 'room', ['ann', 'olga']), closed: true }; expect((await ann.put(edit('room', null, room), edit('message', null, SAID('m-pay', 'pay', 'ann')))).status).toBe(200)
    expect(names((await bob.all()).held, 'room')).not.toContain('pay'); expect(names((await bob.all()).held, 'message')).not.toContain('m-pay'); expect((await bob.put(edit('message', null, SAID('x', 'pay', 'bob')))).status).toBe(404)
    // Opened, it is read by everybody at once; closed again, by those in it.
    const heard = await bob.hear((await bob.all()).at, (text) => text.includes('m-pay'), {}, () => ann.put(edit('room', room, { ...room, closed: undefined }))); expect(heard).toContain('m-pay')
    const now = os.box.one('room', 'pay')!; expect((await bob.put(edit('room', now, { ...now, hush: { ann: true } }))).status).toBe(403); expect((await bob.put(edit('room', now, { ...now, hush: { bob: true } }))).status).toBe(200)
    await ann.put(edit('room', os.box.one('room', 'pay')!, { ...os.box.one('room', 'pay')!, closed: true })); const mine = os.box.one('room', 'pay')!; expect((await ann.put(edit('room', mine, { ...mine, people: ['olga'] }))).status).toBe(200); expect(names((await ann.all()).held, 'room')).not.toContain('pay')
  })
})

describe('files', () => {
  it('shows the built pages wherever they stand, also under a hidden folder, and nothing hidden among them', async () => {
    const top = mkdtempSync(join(tmpdir(), 'os-pages-')), built = join(top, '.cache/team/dist'); mkdirSync(join(built, '.git'), { recursive: true })
    writeFileSync(join(built, 'index.html'), 'the page'); writeFileSync(join(built, '.git/config'), 'theirs'); writeFileSync(join(top, '.cache/team/secret'), 'theirs')
    const show = pages(built), at = async (path: string) => { const said = await show(new Request(`http://team.test${path}`), ''); return said.status === 200 ? said.text() : said.status }
    try { expect([await at('/'), await at('/?mode=light'), await at('/.git/config'), await at('/%2e%2e/secret'), await at('/..%2fsecret')]).toEqual(['the page', 'the page', 404, 404, 404]) } finally { rmSync(top, { recursive: true, force: true }) }
  })
  it('a file with a script in it is saved, not run, and only whoever may see it gets it', async () => {
    const os = await open(), bob = await enter(os, 'bob'), cy = await enter(os, 'cy'), gus = await enter(os, 'gus'), put = async (id: string, type: string, start = '') => { expect((await bob.ask('PUT', `/api/files/${id}`, new Blob([Uint8Array.from(start, (one) => one.charCodeAt(0)), '<script>alert(1)</script>'], { type }))).status).toBe(200); return bob.ask('GET', `/api/files/${id}`) }
    for (const type of ['text/html', 'image/svg+xml', 'text/javascript', 'application/xhtml+xml', 'text/xml', '', 'image/png\r\nx: y']) { const { headers } = await put(newId(), type); expect([headers.get('content-type'), headers.get('content-disposition'), headers.get('x-content-type-options'), headers.get('content-security-policy')], type).toEqual(['application/octet-stream', 'attachment', 'nosniff', 'sandbox']) }
    // It calls itself a picture, a paper, a film: its bytes say no. With the bytes of one it is shown, and still runs nothing.
    for (const type of ['image/png', 'application/pdf', 'video/mp4', 'audio/mpeg']) { const { headers } = await put(newId(), type); expect([headers.get('content-type'), headers.get('content-disposition')], type).toEqual(['application/octet-stream', 'attachment']) }
    for (const [type, start] of [['image/png', '\x89PNG\r\n\x1a\n'], ['application/pdf', '%PDF-1.7'], ['video/mp4', '\0\0\0 ftypisom'], ['audio/mpeg', 'ID3']] as const) { const { headers } = await put(newId(), type, start); expect([headers.get('content-type'), headers.get('content-disposition'), headers.get('content-security-policy')]).toEqual([type, 'inline', 'sandbox']) }
    await put('pic', 'image/png'); expect((await cy.ask('GET', '/api/files/pic')).status).toBe(404); expect((await cy.ask('PUT', '/api/files/pic', new Blob(['x']))).status).toBe(403)
    await bob.put(edit('file', null, { id: 'pic', name: 'a.png', folder: null, type: 'image/png', size: 9, by: 'bob', at: 1 })); expect(await (await cy.ask('GET', '/api/files/pic')).text()).toContain('alert'); expect((await gus.ask('GET', '/api/files/pic')).status).toBe(404)
    const doc = os.box.one('doc', 'welcome')!; await bob.put(edit('doc', doc, { ...doc, body: [{ id: 'z', type: 'image', props: { url: 'kept:pic' } }], by: 'bob' })); expect((await gus.ask('GET', '/api/files/pic')).status).toBe(200); expect((await gus.ask('PUT', '/api/files/mine', new Blob(['x']))).status).toBe(403)
    expect((await bob.ask('PUT', '/api/files/huge', new Blob([new Uint8Array(25 * 1024 * 1024 + 1)]))).status).toBe(413); expect((await bob.ask('GET', '/api/files/..%2f..%2fbusiness.db')).status).toBe(404)
  })
  it('a list gets a small picture, by the same right, and what it has already is not sent again', async () => {
    const made: number[] = [], webp = (wide: number) => { const at = new Uint8Array(40); at.set([82, 73, 70, 70, 32, 0, 0, 0, 87, 69, 66, 80, 86, 80, 56, 88, 10]); const n = wide - 1; at.set([n & 255, n >> 8, 0, n & 255, n >> 8, 0], 24); return at }
    const fit = async (_: Uint8Array, wide: number) => { made.push(wide); return new Uint8Array([255, 216, 255, 1]) }, os = await open(folder(), { photos: { fit } as never }), bob = await enter(os, 'bob'), cy = await enter(os, 'cy')
    const big = new Blob([webp(1000)], { type: 'image/webp' }), slim = new Blob([webp(300)], { type: 'image/webp' }); await bob.ask('PUT', '/api/files/big', big); await bob.ask('PUT', '/api/files/slim', slim)
    expect((await cy.ask('GET', '/api/files/big?wide=320')).status).toBe(404); expect(made).toEqual([])
    const small = await bob.ask('GET', '/api/files/big?wide=320'); expect([small.status, small.headers.get('content-type'), small.headers.get('cache-control'), (await small.arrayBuffer()).byteLength]).toEqual([200, 'image/jpeg', 'private, no-cache', 4])
    const mark = small.headers.get('etag')!, again = await bob.ask('GET', '/api/files/big?wide=320', undefined, { 'if-none-match': mark }); expect([again.status, (await again.arrayBuffer()).byteLength]).toEqual([304, 0])
    expect((await cy.ask('GET', '/api/files/big?wide=320', undefined, { 'if-none-match': mark })).status).toBe(404); expect(made).toEqual([320])
    for (const path of ['/api/files/big', '/api/files/big?wide=321', '/api/files/slim?wide=320']) { const whole = await bob.ask('GET', path, undefined, { 'if-none-match': mark }); expect([whole.status, whole.headers.get('content-type'), (await whole.arrayBuffer()).byteLength], path).toEqual([200, 'image/webp', 40]) }
    // Sent once more under the same name it is another picture, and so is its small one.
    await bob.ask('PUT', '/api/files/big', new Blob([webp(1200)], { type: 'image/webp' })); expect((await bob.ask('GET', '/api/files/big?wide=320', undefined, { 'if-none-match': mark })).status).toBe(200); expect(made).toEqual([320, 320])
  })
  it('whoever would wait for a small picture gets the whole one', async () => {
    const os = await open(folder(), { photos: { fit: () => new Promise(() => {}) } as never }), bob = await enter(os, 'bob'), at = new Uint8Array(40); at.set([82, 73, 70, 70, 32, 0, 0, 0, 87, 69, 66, 80, 86, 80, 56, 88, 10]); at.set([231, 3, 0, 231, 3, 0], 24)
    await bob.ask('PUT', '/api/files/big', new Blob([at], { type: 'image/webp' })); const got = await bob.ask('GET', '/api/files/big?wide=320'); expect([got.headers.get('content-type'), (await got.arrayBuffer()).byteLength, got.headers.get('etag')!.includes('-320')]).toEqual(['image/webp', 40, false])
  })
  it('are there after a restart', async () => { const os = await open(), bob = await enter(os, 'bob'); await bob.ask('PUT', '/api/files/pic', new Blob(['hello'], { type: 'image/png' })); await os.close(); const again = Object.assign(new Browser(await open(os.data)), { cookie: bob.cookie }); expect(await (await again.ask('GET', '/api/files/pic')).text()).toBe('hello') })
})

describe('rules', () => {
  const rule = (part: Partial<Rule>): Rule => ({ id: 'r', on: true, when: { is: 'becomes', table: 'jobs', field: 'state', value: 'done' }, tests: [], then: [{ id: 'a', do: 'tell', who: ['*owners'], words: '{Name} is done' }], by: 'ann', at: 1, since: 1, ...part })
  it('run once with nobody looking, and only the one they tell hears of it', async () => {
    const os = await open(), roof = os.box.one('row', 'roof')!; await os.write('ann', [edit('rule', null, rule({}))]); await os.write('bob', [edit('row', roof, { ...roof, values: { ...roof.values, state: 'done' }, by: 'bob' })])
    const told = os.box.all('notice').filter((one) => one.via === 'r'); expect(told.map((one) => [one.to, one.words])).toEqual([['ann', 'roof is done'], ['olga', 'roof is done']]); expect(os.box.all('ran')).toHaveLength(1)
    await os.close(); const again = await open(os.data); expect(again.box.all('notice').filter((one) => one.via === 'r')).toEqual(told); expect(again.box.all('ran')).toHaveLength(1); expect(JSON.stringify((await (await enter(again, 'bob')).all()).held)).not.toContain('roof is done')
  })
  it('answer to the clock as well', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    try { const os = await open(), ann = await enter(os, 'ann'), now = Date.now(); await ann.put(edit('rule', null, rule({ when: { is: 'added', table: 'jobs' }, since: now }))); await ann.put(edit('row', null, { ...ROW('new', 'jobs'), at: now, made: now })); vi.spyOn(Date, 'now').mockReturnValue(now + 30_000); for (let n = 0; n < 3; n++) { vi.advanceTimersByTime(20_000); await ann.all() } expect(os.box.all('ran')).toHaveLength(1) } finally { vi.useRealTimers() }
  })
  it('do not listen in on two people for whoever made them', async () => {
    const os = await open(); await os.write('ann', [edit('rule', null, rule({ when: { is: 'said', words: 'secret' }, then: [{ id: 'a', do: 'tell', who: ['*owners'], words: '{Words}' }] }))]); await os.write('bob', [edit('message', null, SAID('x', 'pair', 'bob', 'our secret'))]); expect(os.box.all('ran')).toEqual([])
    await os.write('bob', [edit('message', null, SAID('y', 'hall', 'bob', 'no secret'))]); expect(os.box.all('ran')).toHaveLength(1)
  })
})
it('answers a question a few words at a time, from what the page found', async () => {
  const os = await open(folder(), { ask: async function* (question, found) { yield `${question} `; yield found[0]!.title } }), bob = await enter(os, 'bob'); page(os, bob); let said = ''; for await (const part of serverSource('/api', { ask: true }).ask!('Why?', [{ title: 'Because', words: '', href: 'row/roof' }])) said += part; expect(said).toBe('Why? roof'); expect(serverSource().ask).toBeUndefined()
})

describe('a page: its versions, and one of them open to the web', () => {
  const KEY = 'k'.repeat(30), text = (id: string, words: string) => ({ id, type: 'paragraph', content: [{ type: 'text', text: words, styles: {} }] })
  it('the server keeps the versions, shows them to whoever may read the page, and sends them to nobody who did not ask', async () => {
    const os = await open(), ann = await enter(os, 'ann'), bob = await enter(os, 'bob'), cy = await enter(os, 'cy'), doc = () => os.box.one('doc', 'welcome')!
    await ann.put(edit('doc', doc(), { ...doc(), body: [text('a', 'First')], at: 5 })); await bob.put(edit('doc', doc(), { ...doc(), body: [text('a', 'Second')], by: 'bob', at: 6 }))
    expect((await bob.all()).held.past ?? []).toEqual([]); const list = (await (await cy.ask('GET', '/api/past/welcome')).json()) as unknown[]; expect(list.length).toBeGreaterThan(0)
    await ann.put(edit('doc', doc(), { ...doc(), only: ['ann', 'bob'] })); expect((await cy.ask('GET', '/api/past/welcome')).status).toBe(404); expect((await bob.ask('GET', '/api/past/welcome')).status).toBe(200); expect((await new Browser(os).ask('GET', '/api/past/welcome')).status).toBe(401)
    expect((await bob.put(edit('past', null, { id: 'v', doc: 'welcome', at: 1, who: ['ann'], had: { by: 'ann', at: 1 }, title: '', body: [] }))).status).toBe(403)
  })
  it('a page open to the web is read by anybody with its link and by nobody without it, runs nothing, and leads nowhere else', async () => {
    const os = await open(), bob = await enter(os, 'bob'), out = new Browser(os), doc = () => os.box.one('doc', 'welcome')!, get = async (path: string) => { const answer = await out.ask('GET', path); return { status: answer.status, words: await answer.text(), headers: answer.headers } }
    await bob.ask('PUT', '/api/files/pic', new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], { type: 'image/png' })); await bob.ask('PUT', '/api/files/secret', new Blob(['no'], { type: 'image/png' }))
    const closed = { ...doc(), id: 'closed', title: 'Closed page', parent: null, by: 'bob' }; await bob.put(edit('doc', null, closed))
    const body = [text('a', '<script>alert(1)</script>'), { id: 'i', type: 'image', props: { url: 'kept:pic' } }, { id: 'm', type: 'paragraph', content: [{ type: 'mention', props: { of: 'doc', id: 'closed' } }, { type: 'mention', props: { of: 'person', id: 'ann' } }] }]
    expect((await bob.put(edit('doc', doc(), { ...doc(), title: 'For <all>', body, by: 'bob', web: { key: KEY, by: 'bob', at: 1, until: '2099-01-01' } }))).status).toBe(200)
    const shown = await get(`/p/${KEY}`); expect(shown.status).toBe(200); expect(shown.words).toContain('For &lt;all&gt;'); expect(shown.words).toContain('&lt;script&gt;'); expect(shown.words).not.toMatch(/<script|\/api\/|#\/|@team\.test|href="\/p\//); expect(shown.words).toContain('Closed page'); expect(shown.headers.get('content-security-policy')).toContain("default-src 'none'"); expect(shown.headers.get('set-cookie')).toBeNull(); expect(shown.words).toMatch(/--sys-action/)
    expect((await get(`/p/${KEY}/f/pic`)).status).toBe(200); expect((await get(`/p/${KEY}/f/secret`)).status).toBe(404); expect((await get('/api/files/pic')).status).toBe(401); expect((await out.ask('POST', `/p/${KEY}`, {})).status).toBe(405)
    const none = (await get(`/p/${'x'.repeat(30)}`)).words
    for (const part of [{ web: { ...doc().web!, until: '2020-01-01' } }, { bin: 5 }, { web: undefined }]) { const was = doc(); await bob.put(edit('doc', was, { ...was, ...part, by: 'bob' })); const gone = await get(`/p/${KEY}`); expect([gone.status, gone.words]).toEqual([404, none]); expect((await get(`/p/${KEY}/f/pic`)).status).toBe(404); await bob.put(edit('doc', doc(), { ...was, by: 'bob' })) }
    expect((await get(`/p/${KEY}`)).status).toBe(200)
  })
})

describe('what happened to a row', () => {
  it('is read from the log, by those who see the row, and an agent hears it too', async () => {
    const os = await open(), [ann, bob, gus] = [await enter(os, 'ann'), await enter(os, 'bob'), await enter(os, 'gus')], was = ROW('roof', 'jobs', { state: 'new' }), now = { ...was, values: { ...was.values, state: 'done' }, by: 'ann', at: 9 }, deal = ROW('deal', 'sales', { price: 900 })
    expect((await ann.put(edit('row', was, now), edit('row', deal, { ...deal, values: { ...deal.values, price: 950 }, at: 9 }))).status).toBe(200)
    const past = async (who: Browser, row: string) => (await (await who.ask('GET', `/api/steps/${row}`)).json()) as Change[]
    expect((await past(bob, 'roof')).at(-1)).toMatchObject({ by: 'ann', was: { values: { state: 'new' } }, now: { values: { state: 'done' } } }); expect(JSON.stringify(await past(ann, 'deal'))).toContain('950')
    expect(await past(gus, 'deal')).toEqual([]); expect(await past(bob, 'no-such-row')).toEqual([]); expect((await new Browser(os).ask('GET', '/api/steps/roof')).status).toBe(401)
  })
})

describe('going back in time', () => {
  const DAY = 86_400_000
  it('gives each person the workspace as they could see it then, and only who is signed in', async () => {
    const os = await open(), [ann, bob, gus] = [await enter(os, 'ann'), await enter(os, 'bob'), await enter(os, 'gus')], was = os.box.one('row', 'roof')!, before = Date.now(); await new Promise((done) => setTimeout(done, 5))
    expect((await ann.put(edit('row', was, { ...was, values: { ...was.values, state: 'done' } }), edit('row', os.box.one('row', 'deal')!, null), edit('message', null, SAID('late', 'hall', 'ann')))).status).toBe(200)
    const then = async (who: Browser, from = before, until = Date.now() + 1) => { const answer = await who.ask('GET', `/api/then?from=${from}&until=${until}`); return { status: answer.status, told: (await answer.json()) as Stretch } }
    const hers = await then(ann), his = await then(bob), guest = await then(gus)
    expect(hers.status).toBe(200); expect(hers.told.held.row!.find((one) => one.id === 'roof')!.values.state).toBe('new'); expect(names(hers.told.held, 'row')).toEqual(['deal', 'roof']); expect(names(hers.told.held, 'message')).not.toContain('late')
    expect(hers.told.steps.map((one) => [one.of, one.item, one.by])).toEqual([['row', 'roof', 'ann'], ['row', 'deal', 'ann'], ['message', 'late', 'ann']])
    expect(his.told.held.row!.find((one) => one.id === 'roof')!.values.state).toBe('new'); expect(names(guest.told.held, 'row')).not.toContain('deal'); expect(guest.told.steps.map((one) => one.item)).not.toContain('deal'); expect(guest.told.steps.map((one) => one.item)).not.toContain('late')
    expect(JSON.stringify(his.told)).toContain('secret between two'); expect(JSON.stringify(hers.told)).not.toContain('secret between two'); expect(JSON.stringify(guest.told)).not.toMatch(/\b900\b/)
    expect((await then(new Browser(os))).status).toBe(401); expect((await then(ann, before - 9 * DAY)).status).toBe(400); expect((await then(ann, before, before)).status).toBe(400); expect((await ann.ask('GET', '/api/then')).status).toBe(400)
  })
  it('lets an agent read how it stood, and changes nothing', async () => {
    const os = await open(folder(), WITH), ann = await enter(os, 'ann'), { key } = (await (await ann.ask('POST', '/api/keys', { agent: 'scout' })).json()) as { key: string }, was = os.box.one('row', 'roof')!
    const use = async (name: string, given: Record<string, unknown>) => { const answer = await os.fetch(new Request(`${AT}/mcp`, { method: 'POST', headers: { authorization: `Bearer ${key}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: given } }) })), { result } = (await answer.json()) as { result: { isError?: boolean; content: { text: string }[] } }; return { wrong: !!result.isError, text: result.content[0]!.text } }
    const minute = (at: number) => { const day = new Date(at), two = (one: number) => String(one).padStart(2, '0'); return `${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())} ${two(day.getHours())}:${two(day.getMinutes())}` }
    const clock = vi.spyOn(Date, 'now'), start = new Date(2026, 11, 22, 10, 0).getTime(); clock.mockReturnValue(start + 60 * 60_000)
    expect((await ann.put(edit('row', was, { ...was, values: { ...was.values, state: 'done' } }))).status).toBe(200); clock.mockReturnValue(start + 3 * 60 * 60_000)
    expect((await use('rows', { table: 'jobs' })).text).toContain('done')
    const old = await use('rows', { table: 'jobs', as_of: minute(start) }), one = await use('open', { what: 'row/roof', as_of: minute(start) }); expect(old.wrong).toBe(false); expect(old.text).toContain('new'); expect(old.text).not.toContain('done'); expect(one.text).toContain('new'); expect(one.text).not.toContain('done')
    expect((await use('rows', { table: 'jobs', as_of: minute(start + 2 * 60 * 60_000) })).text).toContain('done'); expect(await use('rows', { table: 'jobs', as_of: '2027-01-01 10:00' })).toMatchObject({ wrong: true }); expect(await use('open', { what: 'room/pair', as_of: minute(start) })).toMatchObject({ wrong: true }); expect(os.box.one('row', 'roof')!.values.state).toBe('done')
  })
})
