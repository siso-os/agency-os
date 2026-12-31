// origin: siso build. A business with more orders than are sent to a page in one go: nothing somebody or their AI helper can ask for reads a whole long list
// while others wait to save. Whoever adds such a reading finds it here, by the question that made it.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import type { Held, Kind, Person } from '../workspace/src/base/model.ts'
import { serverSource } from '../workspace/src/base/server.ts'
import { hands } from '../workspace/src/hands/mcp.ts'
import { draftOf, READY } from '../workspace/src/roles/ready.ts'
import type { BigKind } from '../workspace/src/server/big-tables.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { AS_A_ROLE } from '../workspace/src/server/looks.ts'
import { serve } from '../workspace/src/server/server.ts'
import { asSeen, sees } from '../workspace/src/server/sight.ts'
import { heldUp } from '../workspace/src/server/their-box.ts'

const AT = 'http://large.test', LONG = ['order', 'bill', 'payment', 'row'] as const
const person = (id: string, more = {}) => ({ id, name: `Người ${id}`, role: '', team: '', email: `${id}@large.test`, access: 'member', ...more }) as unknown as Person
const PEOPLE = { id: 'people', name: 'Khách', one: 'Khách', icon: 'Table2', views: [], order: 1, by: 'ann', at: 1, fields: [{ id: 'name', name: 'Tên', type: 'text' }] }
const roles = READY.map((one) => ({ ...draftOf({ all: (of: Kind) => (of === 'table' ? [PEOPLE] : []) } as unknown as Parameters<typeof draftOf>[0], one, false), id: `role-${one}` }))
const many = <T,>(n: number, make: (at: number) => T) => Array.from({ length: n }, (_, at) => make(at))
const SELLERS = ['sam', 'sue', 'ann']

async function business(orders: number) {
  const folder = mkdtempSync(join(tmpdir(), 'nobody-waits-')), keep = sqliteKeep(folder), big = keep.big!, start = bare({ name: 'Large', currency: 'VND' }, { id: 'ann', name: 'Ann' })
  const by = (at: number) => SELLERS[at % 3]!, sale = roles.find((one) => /sale|sell/.test(one.id)) ?? roles[0]!
  const held = {
    ...start, role: roles, person: [person('ann', { access: 'owner' }), person('sam', { roles: [sale.id] }), person('sue', { roles: roles.slice(0, 3).map((one) => one.id) }), person('nil'), person('bot', { agent: true, of: 'ann' })],
    table: [PEOPLE],
    row: many(300, (at) => ({ id: `r${at}`, table: 'people', order: at, by: by(at), at: at + 1, made: 1, values: { name: `Khách số ${at}` } })),
    order: many(orders, (at) => ({ id: `o${at}`, number: `DH-${at}`, who: `Khách số ${at % 300}`, row: `r${at % 300}`, state: at % 4 ? 'over' : 'confirmed', by: by(at), at: at + 1, steps: [], currency: 'VND', lines: [{ id: 'l', words: 'Quạt', price: 1000, count: 1, tax: '0' }] })),
    payment: many(600, (at) => ({ id: `p${at}`, dir: 'in', amount: 1000, currency: 'VND', order: `o${at}`, by: by(at), at: at + 1, day: '2026-01-05', how: 'cash' })),
    bill: many(200, (at) => ({ id: `b${at}`, way: 'in', number: `HD-${at}`, who: `Khách số ${at}`, row: `r${at}`, lines: [], tax: '0', currency: 'VND', sent: '2026-01-05', due: '2026-02-05', state: 'sent', by: by(at), at: at + 1, order: `o${at}` })),
  } as unknown as Held
  const os = await serve({ keep, first: () => held, hands, who: (request) => request.headers.get('x-who') })
  await big.ready()
  const ask = async (who: string, method: string, path: string, body?: unknown) => {
    const answer = await os.fetch(new Request(`${AT}${path}`, { method, headers: { 'x-who': who, origin: AT, 'sec-fetch-site': 'same-origin', ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) })), text = await answer.text()
    let said: Record<string, unknown> = {}; try { said = JSON.parse(text) as Record<string, unknown> } catch { /* a page */ }
    return { status: answer.status, said }
  }
  return { os, big, ask, close: async () => { await os.close(); rmSync(folder, { recursive: true, force: true }) } }
}
type Business = Awaited<ReturnType<typeof business>>
/** The page itself, as this person has it open. */
function page(one: Business, who: string) {
  vi.stubGlobal('location', { protocol: 'http:', hash: '#/home', origin: AT, pathname: '/' }); vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  vi.stubGlobal('fetch', (path: string, how: RequestInit = {}) => one.os.fetch(new Request(`${AT}${path}`, { method: how.method ?? 'GET', headers: { ...(how.headers as Record<string, string>), 'x-who': who, origin: AT, 'sec-fetch-site': 'same-origin' }, ...(how.body ? { body: how.body } : {}) })))
  return serverSource('/api', { who })
}

let large: Business, small: Business
beforeAll(async () => { large = await business(5_200); small = await business(300) }, 120_000)
afterEach(() => { vi.unstubAllGlobals() })
afterAll(async () => { await large?.close(); await small?.close() })

describe('a business with more than fits one answer', () => {
  it('reads no whole list while others wait, whatever is asked', async () => {
    const { big, ask } = large, whole = big.allOf.bind(big), read: string[] = []
    let now = ''
    big.allOf = ((kind: BigKind) => { read.push(`${now}: ${kind}`); return whole(kind) }) as typeof big.allOf
    const seats = heldUp.n
    try {
      const go = async (who: string, method: string, path: string, body?: unknown) => { now = `${who} ${method} ${path}`; return ask(who, method, path, body) }
      for (const who of ['ann', 'sam', 'sue', 'nil']) {
        const boot = await go(who, 'GET', '/api/boot?parts=1'); expect(boot.status, now).toBe(200)
        expect((await go(who, 'GET', `/api/parts?key=${encodeURIComponent(boot.said.parts as string)}`)).status, now).toBe(200)
        for (const kind of LONG) expect((await go(who, 'GET', `/api/k/${kind}?limit=50`)).status, now).toBe(200)
        for (const words of ['DH-12', 'khach', 'ng']) expect((await go(who, 'GET', `/api/find?q=${words}`)).status, now).toBe(200)
        expect((await go(who, 'GET', '/api/all')).status, now).toBe(409)
        expect((await go(who, 'GET', '/api/steps/r1')).status, now).toBeLessThan(500)
      }
      for (const whose of [{ person: 'sam' }, { person: 'nil' }, { role: roles[1]!.id }]) {
        expect((await go('ann', 'POST', '/api/looks', { ...whose, parts: true })).status, now).toBe(200)
        expect((await go('ann', 'GET', '/api/boot?parts=1')).status, now).toBe(200)
        for (const kind of LONG) expect((await go('ann', 'GET', `/api/k/${kind}?limit=50`)).status, now).toBe(200)
        await go('ann', 'DELETE', '/api/looks')
      }
      const { key } = (await go('ann', 'POST', '/api/keys', { agent: 'bot', name: 'Desk' })).said as { key: string }
      const mcp = async (method: string, params: object) => (await (await large.os.fetch(new Request(`${AT}/mcp`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }))).json()) as { result?: { tools?: { name: string; annotations?: { readOnlyHint?: boolean } }[]; isError?: boolean } }
      // Every tool that only reads, also one that is added later. What it needs to know is the same for most.
      const reads = (await mcp('tools/list', {})).result!.tools!.filter((one) => one.annotations?.readOnlyHint).map((one) => one.name); expect(reads).toContain('look')
      const well = new Set<string>()
      for (const name of reads) for (const args of [{}, { words: 'Khách số 7' }, { table: 'Khách' }, { what: 'order/o8' }, { what: ['order/o8'] }]) {
        now = `bot ${name} ${JSON.stringify(args)}`
        const { result } = await mcp('tools/call', { name, arguments: args }); if (result && !result.isError) well.add(name)
      }
      expect([...well].sort()).toEqual(expect.arrayContaining(['find', 'look', 'open', 'rows']))
      expect((await go('ann', 'GET', '/api/ground')).status, now).toBe(200)
      expect((await go('ann', 'GET', '/api/forget?of=row&id=r7')).status, now).toBe(200)
      expect((await go('ann', 'GET', '/v/not-a-code')).status, now).toBeLessThan(500)
      for (const job of ['theirs', 'evening', 'holds', 'again', 'repeats', 'way', 'books', 'customer-tiers']) expect((await go('ann', 'POST', `/api/jobs/${job}`)).status, now).toBe(200)
      const order = { id: 'new', number: 'DH-999999', who: 'Khách số 1', row: 'r1', state: 'draft', by: 'ann', at: Date.now(), steps: [], currency: 'VND', lines: [] }
      const saved = await go('ann', 'POST', '/api/changes', { changes: [{ id: 'c1', of: 'order', item: 'new', by: 'ann', at: Date.now(), was: null, now: order }] }); expect(saved.status, JSON.stringify(saved.said)).toBe(200)
    } finally { big.allOf = whole }
    expect(read).toEqual([]); expect(heldUp.n, heldUp.last).toBe(seats)
  }, 120_000)

  // Each on a business that was just opened: a list that an earlier question left at hand would hide what this one reads.
  it.each([['GET', '/api/ground'], ['GET', '/api/forget?of=row&id=r7'], ['GET', '/v/not-a-code'], ['POST', '/in/stripe'], ['POST', '/api/jobs/theirs']])('gets the lists ready first for %s %s', async (method, path) => {
    const one = await business(5_200), whole = one.big.allOf.bind(one.big), read: string[] = []
    one.big.allOf = ((kind: BigKind) => { read.push(kind); return whole(kind) }) as typeof one.big.allOf
    try { expect((await one.ask('ann', method, path, method === 'POST' ? {} : undefined)).status).toBeLessThan(500); expect(read).toEqual([]) } finally { await one.close() }
  }, 60_000)

  it('shows an owner the same as before when they look as somebody else', async () => {
    for (const whose of [{ person: 'sam' }, { person: 'sue' }, { person: 'nil' }, ...roles.slice(0, 4).map(({ id }) => ({ role: id }))]) {
      const { box } = large.os, role = 'role' in whose ? whose.role : undefined
      const as = role ? { ...person(AS_A_ROLE), name: '', email: '', roles: [role] } as Person : box.one('person', (whose as { person: string }).person)!
      const here = { one: ((of: Kind, id: string) => (of === 'person' && id === as.id ? as : box.one(of, id))) as typeof box.one, all: ((of: Kind) => (role && of === 'person' ? [...box.all('person'), as] : box.all(of))) as typeof box.all }
      const source = page(large, 'ann'), look = await source.looks!.begin(whose as { person: string })
      for (const kind of LONG) {
        const want = box.all(kind).filter((one) => sees(box, 'ann', kind, one) && sees(here, as.id, kind, one)).map((one) => asSeen(here, as.id, kind, one))
        expect(look.held?.[kind] ?? [], `${JSON.stringify(whose)} ${kind}`).toEqual(want)
      }
      expect(look.held?.person?.length).toBeGreaterThan(0)
      await source.looks!.end()
    }
  }, 120_000)

  it('sends a page from before to the new way once, and never again and again', async () => {
    const old = await large.ask('ann', 'GET', '/api/all'); expect(old.status).toBe(409); expect(old.said.why).toBe('Load this page again.')
    expect((await large.ask('ann', 'POST', '/api/looks', { person: 'sam' })).status).toBe(409)
    // Loaded again it is a page of today: it opens in parts and asks for nothing that is refused.
    const source = page(large, 'ann'), asked: [string, number][] = [], plain = globalThis.fetch
    vi.stubGlobal('fetch', async (path: string, how?: RequestInit) => { const answer = await plain(path, how); asked.push([path, answer.status]); return answer })
    const held = await source.read()
    expect(held.order!.length).toBeGreaterThan(5_000)
    expect(asked.filter(([path, status]) => path.startsWith('/api/all') || status !== 200)).toEqual([])
    // A small one still gets all of it at once.
    expect((await small.ask('ann', 'GET', '/api/all')).status).toBe(200)
    expect((await small.ask('ann', 'POST', '/api/looks', { person: 'sam' })).said.held).toBeTruthy(); await small.ask('ann', 'DELETE', '/api/looks')
  }, 120_000)

  it('replays one day or list through the client without enumerating a long list', async () => {
    const source = page(large, 'ann'), { box } = large.os
    const from = Date.now() - 1_000
    const change = async (name: string) => {
      const row = box.one('row', 'r8')!
      const result = await large.ask('ann', 'POST', '/api/changes', { changes: [
        { id: name, of: 'row', item: row.id, by: 'ann', at: Date.now(), was: { values: row.values }, now: { values: { name } } },
      ] })
      expect(result.status).toBe(200)
    }
    await change('first-name')
    const until = Date.now()
    await new Promise(resolve => setTimeout(resolve, 10))
    await change('later-name')
    const all = vi.spyOn(large.big, 'allOf')
    try {
      const day = await source.stretch!(from, until)
      expect(day.window).toBe('day')
      expect(day.held.row?.map(row => row.id)).toEqual(['r8'])
      expect(JSON.stringify(day.steps)).toContain('first-name')
      expect(JSON.stringify(day)).not.toContain('later-name')
      const orders = await source.stretch!(from, until, 'order')
      expect(orders.kind).toBe('order')
      expect(orders.held.row).toBeUndefined()
      expect(orders.steps.some(step => step.of === 'row')).toBe(false)
      expect((await large.ask('ann', 'GET', `/api/then?from=${from}&until=${until}&kind=bogus`)).status).toBe(400)
      expect(all).not.toHaveBeenCalled()
    } finally { all.mockRestore() }
  }, 30_000)

  it('refuses an unbounded look back and where the history is, in both languages, and that history works', async () => {
    const now = Date.now(), then = `/api/then?from=${now - 3_600_000}&until=${now}`, row = large.os.box.one('row', 'r9')!
    const no = await large.ask('ann', 'GET', then); expect(no.status).toBe(413); expect(no.said.why).toContain('its history')
    const house = large.os.box.one('house', 'house')!
    large.os.box.put('house', { ...house, lang: 'vi' }); await large.os.box.settled()
    expect((await large.ask('ann', 'GET', then)).said.why).toContain('lịch sử')
    large.os.box.put('house', { ...large.os.box.one('house', 'house')!, lang: 'en' }); await large.os.box.settled()
    const saved = await large.ask('ann', 'POST', '/api/changes', { changes: [{ id: 'h1', of: 'row', item: 'r9', by: 'ann', at: now, was: { values: row.values }, now: { values: { name: 'Tên mới' } } }] }); expect(saved.status, JSON.stringify(saved.said)).toBe(200)
    const steps = await large.ask('ann', 'GET', '/api/steps/r9'); expect(steps.status).toBe(200); expect(JSON.stringify(steps.said)).toContain('Tên mới')
    expect((await small.ask('ann', 'GET', then)).status).toBe(200)
  }, 60_000)
})
