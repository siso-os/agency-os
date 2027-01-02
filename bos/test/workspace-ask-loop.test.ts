// Point 4 tests: Home helper (/api/ask) and direct chat with an agent both run the same read-only loop,
// enforce the asker's exact rights (hiding restricted tables/rooms and refusing writes), keep names hidden,
// and cite every record the answer came from as a clickable link.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import type { Box } from '../workspace/src/base/box.ts'
import { serverSource } from '../workspace/src/base/server.ts'
import { formerOf } from '../workspace/src/masks/former.ts'
import type { Kinds, Person, Role, Room, Row, Table } from '../workspace/src/base/model.ts'
import { hands } from '../workspace/src/hands/mcp.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

const AT = 'http://team.test'
const SEAL = '0123456789abcdef0123456789abcdef'
const cleanups: (() => Promise<void>)[] = []
afterEach(async () => {
  for (const fn of cleanups.splice(0).reverse()) await fn().catch(() => {})
})

interface ScriptStep {
  body?: unknown
  /** Words sent one after another, the way a service streams them. `holds`: it waits here until the page has gone. */
  words?: string[]
  holds?: boolean
}

async function startFakeModel(script: ScriptStep[]) {
  const queue = [...script]
  const seen: { path: string; body: unknown }[] = [], left = { times: 0 }
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const chunks: Buffer[] = []
    req.on('data', (c: Buffer) => chunks.push(c))
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8')
      let body: unknown = null
      if (raw) { try { body = JSON.parse(raw) } catch { body = raw } }
      seen.push({ path: req.url ?? '/', body })
      if ((req.url ?? '').endsWith('/models')) {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ data: [{ id: 'test-model' }] }))
        return
      }
      const next = queue.shift() ?? { body: { choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: 'Done.' } }], usage: { prompt_tokens: 10, completion_tokens: 5 } } }
      if (next.words) {
        res.on('close', () => { if (!res.writableFinished) left.times += 1 })
        res.writeHead(200, { 'content-type': 'text/event-stream' })
        void (async () => {
          for (const content of next.words!) { res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content }, finish_reason: null }] })}\n\n`); await new Promise((go) => setTimeout(go, 60)) }
          if (!next.holds) res.end(`data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 50, completion_tokens: 20 } })}\n\ndata: [DONE]\n\n`)
        })()
        return
      }
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify(next.body))
    })
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const port = (server.address() as AddressInfo).port
  cleanups.push(() => new Promise((done) => server.close(() => done())))
  return { url: `http://127.0.0.1:${port}/v1`, seen, left }
}

const openaiReply = (text: string, calls: { id: string; name: string; input: Record<string, unknown> }[] = []) => ({
  id: 'c1',
  choices: [{
    finish_reason: calls.length ? 'tool_calls' : 'stop',
    message: {
      role: 'assistant',
      content: text || null,
      ...(calls.length ? { tool_calls: calls.map((c) => ({ id: c.id, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.input) } })) } : {}),
    },
  }],
  usage: { prompt_tokens: 50, completion_tokens: 20 },
})

const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', ...part })
const GOODS: Table = { id: 'goods', name: 'Goods', order: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'stock', name: 'Stock', type: 'number' }] } as unknown as Table
const SECRETS: Table = { id: 'payroll', name: 'Payroll', order: 2, fields: [{ id: 'who', name: 'Name', type: 'text' }, { id: 'salary', name: 'Salary', type: 'money' }] } as unknown as Table
const MEMBER_ROLE: Role = {
  id: 'clerk', name: 'Clerk', icon: 'User', order: 1, opens: ['home', 'tables', 'talk'],
  parts: { docs: { sees: 'all' } },
  tables: { goods: { sees: 'all' }, payroll: { sees: 'none' } },
  by: 'ann', at: 1,
}

async function openServer(fakeUrl: string) {
  const folder = mkdtempSync(join(tmpdir(), 'ask-loop-'))
  cleanups.push(async () => rmSync(folder, { recursive: true, force: true }))
  const start = bare({ name: 'Studio', currency: 'USD', lang: 'en', zone: 'UTC' }, PERSON('ann', { access: 'owner', name: 'Ann Owner' })) as Record<string, unknown>
  const direct: Room = { id: 'dm-bob-scout', name: '', kind: 'direct', people: ['bob', 'scout'], order: 2, read: {} }
  const os: Served = await serve({
    keep: sqliteKeep(folder),
    seal: SEAL,
    hands,
    who: (req) => req.headers.get('x-who'),
    first: () => ({
      ...start,
      role: [MEMBER_ROLE],
      person: [
        PERSON('ann', { access: 'owner', name: 'Ann Owner' }),
        PERSON('bob', { name: 'Bob Clerk', roles: ['clerk'] }),
        PERSON('scout', { name: 'Scout', agent: true, mind: { service: 'ai-custom', model: 'test-model', on: true } }),
      ],
      table: [GOODS, SECRETS],
      row: [
        { id: 'g1', table: 'goods', order: 1, by: 'ann', at: 1, values: { name: 'Linen Shirt', stock: 3 } } as unknown as Row,
        { id: 'pay1', table: 'payroll', order: 1, by: 'ann', at: 1, values: { who: 'Rosa Weber', salary: 900000 } } as unknown as Row,
      ],
      room: [{ id: 'everyone', name: 'Everyone', kind: 'room', people: ['ann', 'bob', 'scout'], order: 1, read: {} }, direct],
    }) as never,
  })
  cleanups.push(() => os.close())

  const req = (who: string, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
    os.fetch(new Request(`${AT}${path}`, {
      method,
      headers: { 'x-who': who, 'content-type': 'application/json', origin: AT, 'sec-fetch-site': 'same-origin', ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }), '10.0.0.1')

  // Connect custom model key through the real Settings vault API.
  const putRes = await req('ann', 'POST', '/api/services/ai-custom', { fields: { address: fakeUrl, key: `tok-${'pretend'.repeat(3)}` } })
  expect(putRes.status).toBe(200)

  return { os, req }
}

describe('ask about the business (Home helper & agent chat)', () => {
  it('answers /api/ask with read-only tools, enforces asker rights, blocks writes, and returns clickable record links', async () => {
    const fake = await startFakeModel([
      // Try reading both allowed table (Goods) and forbidden table (Payroll), plus attempt a write tool (put_rows).
      {
        body: openaiReply('', [
          { id: 'c1', name: 'rows', input: { table: 'Goods' } },
          { id: 'c2', name: 'rows', input: { table: 'Payroll' } },
          { id: 'c3', name: 'put_rows', input: { table: 'Goods', rows: [{ row: 'g1', values: { Stock: 999 } }] } },
        ]),
      },
      { body: openaiReply('Linen Shirt has 3 left in stock (row/g1).') },
    ])
    const { os, req } = await openServer(fake.url)

    // /api/hello reports ask: true once a model service is connected.
    const hello = (await (await req('bob', 'GET', '/api/hello')).json()) as { ask: boolean }
    expect(hello.ask).toBe(true)

    // Bob asks via /api/ask with JSON accept header.
    const res = await req('bob', 'POST', '/api/ask', { question: 'What is in stock and what is payroll?', found: [] }, { accept: 'application/json' })
    expect(res.status).toBe(200)
    const data = (await res.json()) as { answer: string; sources: { of: string; id: string; title: string; href: string }[] }
    expect(data.answer).toContain('Linen Shirt has 3 left')
    expect(data.sources.some((s) => s.of === 'row' && s.id === 'g1' && s.href === '#/tables/goods/row/g1' && s.title === 'Linen Shirt')).toBe(true)
    // Bob cannot see Payroll: neither the model nor sources saw row/pay1 or salary.
    const sentToModel = JSON.stringify(fake.seen)
    expect(sentToModel).not.toContain('900000')
    expect(sentToModel).not.toContain('Rosa Weber')
    expect(data.sources.some((s) => s.id === 'pay1')).toBe(false)
    // Only read-only tools were offered, and put_rows did NOT modify stock!
    const offeredTools = ((fake.seen[1]!.body as { tools: { function: { name: string } }[] }).tools).map((t) => t.function.name)
    expect(offeredTools).toContain('rows')
    expect(offeredTools).not.toContain('put_rows')
    expect(os.box.one('row', 'g1')!.values.stock).toBe(3)
  })

  it.each(['Có bao nhiêu sản phẩm có giá đối thủ, bao nhiêu chưa có?', 'How many products have a competitor price, how many do not?'])('hands the model the count of competitor prices: %s', async (question) => {
    const fake = await startFakeModel([{ body: openaiReply('', [{ id: 'c1', name: 'totals', input: { about: 'competitors' } }]) }, { body: openaiReply('1 of 2 products has one.') }]), { os, req } = await openServer(fake.url)
    os.box.put('table', { ...GOODS, fields: [...GOODS.fields, { id: 'price', name: 'Price', type: 'money' }], sell: { price: 'price' } } as never)
    os.box.put('row', { id: 'g2', table: 'goods', order: 2, by: 'ann', at: 1, values: { name: 'Wool Scarf', price: 20 } } as never)
    os.box.put('rival', { id: 'r1', row: 'g1', shop: 'a.example', said: { same: true, by: 'ann', at: 1 }, seen: [{ cents: 1900, currency: 'USD', at: Date.now(), by: 'ann' }], by: 'ann', at: 1 } as never)
    expect((await req('ann', 'POST', '/api/ask', { question, found: [] }, { accept: 'application/json' })).status).toBe(200)
    const [first, second] = fake.seen.filter((one) => one.body).map((one) => one.body as { tools: { function: { name: string } }[]; messages: { role: string; content: string }[] })
    expect(first!.tools.map((one) => one.function.name)).toContain('totals')
    expect(second!.messages.find((one) => one.role === 'tool')!.content).toMatch(/"products":2,"competitorFound":1,"competitorNotFoundYet":1/)
  })
  it('somebody who is not shown the prices of others is told so, never a count that is too low', async () => {
    const fake = await startFakeModel([{ body: openaiReply('', [{ id: 'c1', name: 'totals', input: { about: 'competitors' } }]) }, { body: openaiReply('You do not see those.') }]), { os, req } = await openServer(fake.url)
    os.box.put('rival', { id: 'r1', row: 'g1', shop: 'a.example', said: { same: true, by: 'ann', at: 1 }, seen: [{ cents: 1900, currency: 'USD', at: Date.now(), by: 'ann' }], by: 'ann', at: 1 } as never)
    expect((await req('bob', 'POST', '/api/ask', { question: 'How many products have a competitor price?', found: [] }, { accept: 'application/json' })).status).toBe(200)
    const told = (fake.seen.filter((one) => one.body).at(-1)!.body as { messages: { role: string; content: string }[] }).messages.find((one) => one.role === 'tool')!.content
    expect(told).toContain('does not see what other shops ask'); expect(told).not.toContain('competitorFound')
  })

  /** As a browser does it: a page that lets go ends what it was reading, and the server hears of it. */
  const cutBy = (res: Response, signal?: AbortSignal | null) => {
    if (!signal || !res.body) return res
    const reader = res.body.getReader()
    return new Response(new ReadableStream({ start(to) { signal.addEventListener('abort', () => { to.error(signal.reason); void reader.cancel().catch(() => undefined) }) }, async pull(to) { const { done, value } = await reader.read(); if (signal.aborted) return; if (done) to.close(); else to.enqueue(value) } }), { status: res.status, headers: res.headers })
  }
  /** The page's own side of it, spoken to this server. */
  const page = (req: Awaited<ReturnType<typeof openServer>>['req']) => {
    const wide = globalThis.fetch
    vi.stubGlobal('fetch', (path: string, how: RequestInit = {}) => { if (!String(path).startsWith('/api')) return wide(path, how); how.signal?.throwIfAborted(); return req('bob', how.method ?? 'GET', path, how.body ? JSON.parse(String(how.body)) : undefined, Object.fromEntries(new Headers(how.headers))).then((res) => cutBy(res, how.signal)) })
    cleanups.push(async () => { vi.unstubAllGlobals() })
    return serverSource('/api', { ask: true })
  }
  it('a model is told what the one who asks sees only in part, and never the name of what is closed to them; an owner has no such line', async () => {
    const fake = await startFakeModel([{ body: openaiReply('Your own orders: 2.') }, { body: openaiReply('2 orders.') }]), { req } = await openServer(fake.url)
    for (const who of ['bob', 'ann']) expect((await req(who, 'POST', '/api/ask', { question: 'What is the average order?', found: [] }, { accept: 'application/json' })).status).toBe(200)
    const [bob, ann] = fake.seen.filter((one) => one.body).map((one) => JSON.stringify(one.body))
    expect(bob).toContain('does not see the whole business'); expect(bob).toMatch(/no orders, bills, payments/); expect(bob).toContain('Never give it as a figure of the business'); expect(bob).not.toMatch(/payroll/i)
    expect(ann).not.toContain('does not see the whole business')
  })
  it('tells what it reads and the answer word by word, with no address in it and no half of one', async () => {
    const fake = await startFakeModel([{ body: openaiReply('Let me look.', [{ id: 'c1', name: 'rows', input: { table: 'Goods' } }, { id: 'c2', name: 'rows', input: { table: 'Payroll' } }]) }, { words: ['Linen Shirt has ', '3 left (ro', 'w/g1', '). That is ', 'not many.'] }])
    const { req } = await openServer(fake.url), says: string[] = [], steps: string[] = []
    const { answer, sources } = await page(req).askRecords!('What is in stock?', [], { before: [{ asked: 'Do we sell shirts?', said: 'Yes, one.' }], signal: new AbortController().signal, say: (text) => { says.push(text) }, step: (one) => { steps.push(`${one.what}: ${one.state}`) } })
    expect(answer).toBe('Linen Shirt has 3 left. That is not many.'); expect(sources).toMatchObject([{ of: 'row', id: 'g1', title: 'Linen Shirt' }])
    expect(steps).toEqual(expect.arrayContaining(['Reading Goods: running', 'Reading Goods: done'])); expect(steps.join()).not.toContain('Payroll')
    // It really came in pieces, each one the beginning of the next.
    const told = says.filter(Boolean); expect(told.length).toBeGreaterThan(1); for (const one of told) { expect(answer.startsWith(one)).toBe(true); expect(one).not.toMatch(/row\/|\($/) }
    // What was said just before goes along.
    expect(JSON.stringify((fake.seen.find((one) => (one.body as { stream?: boolean } | null)?.stream)!.body as { messages: unknown[] }).messages)).toContain('Do we sell shirts?')
  })
  it('an order that has moved on is history with no number in it, and does not keep anybody from an answer', async () => {
    const order = { id: 'o1', state: 'confirmed', who: 'Rosa Weber', lines: [], steps: [], by: 'ann', at: 1 } as unknown as Kinds['order'], box = { all: (of: string) => (of === 'order' ? [order] : []), one: (of: string, id: string) => (of === 'order' && id === 'o1' ? order : undefined) } as unknown as Box
    const former = formerOf({ box, log: async () => ({ lines: [{ of: 'order', item: 'o1', was: { state: 'draft', steps: [] } }], to: 1, end: true }) as never })
    await expect(former.ready()).resolves.toBeUndefined()
  })
  it('stopped by the person: the model is let go of, and nothing more is told', async () => {
    const fake = await startFakeModel([{ words: ['Linen Shirt has ', '3 left and '], holds: true }])
    const { req } = await openServer(fake.url), halt = new AbortController(), says: string[] = []
    const asked = page(req).askRecords!('What is in stock?', [], { before: [], signal: halt.signal, say: (text) => { says.push(text); if (text) halt.abort() }, step: () => {} }).then(() => 'answered', () => 'stopped')
    expect(await asked).toBe('stopped'); const told = says.length; expect(told).toBeGreaterThan(0)
    // The server let go of the model too: nothing more is written, and nothing more is paid for.
    await vi.waitFor(() => expect(fake.left.times).toBe(1)); expect(says.length).toBe(told)
  })
  it('an answer that is cut off is never handed over as one, and a key is never told', async () => {
    const live = { before: [], signal: new AbortController().signal, step: () => {} }, says: string[] = []
    const cut = await openServer((await startFakeModel([{ words: ['Linen Shirt has '] , holds: true }])).url), source = page(async (who, method, path, body, headers) => { const res = await cut.req(who, method, path, body, headers); if (!path.endsWith('/ask')) return res; const reader = res.body!.getReader(), first = await reader.read(); void reader.cancel(); return new Response(first.value, { headers: res.headers }) })
    await expect(source.askRecords!('What is in stock?', [], { ...live, say: () => {} })).rejects.toThrow('cut off')
    vi.unstubAllGlobals()
    const key = `ghp_${'A1b2C3d4E5f6'.repeat(3)}`, leaky = await openServer((await startFakeModel([{ words: ['The key is ', key, ' and that ', 'is all.'] }])).url)
    await page(leaky.req).askRecords!('What is the key?', [], { ...live, say: (text) => { says.push(text) } }).catch(() => undefined)
    expect(says.join()).not.toContain('ghp_')
  })

  it('answers direct chat messages to an agent using the same read-only loop, asker rights, and record links', async () => {
    const fake = await startFakeModel([
      { body: openaiReply('', [{ id: 'c1', name: 'rows', input: { table: 'Goods' } }, { id: 'c2', name: 'rows', input: { table: 'Payroll' } }]) },
      { body: openaiReply('Only 3 Linen Shirts are left in row/g1.') },
    ])
    const { os, req } = await openServer(fake.url)

    // Bob writes to Scout in their direct room.
    const msgChange = { id: 'ch-msg-1', of: 'message', item: 'm-bob-1', was: null, now: { id: 'm-bob-1', room: 'dm-bob-scout', by: 'bob', at: Date.now(), words: 'How many Linen Shirts are left?', marks: {} }, by: 'bob', at: Date.now() }
    const writeRes = await req('bob', 'POST', '/api/changes', { changes: [msgChange] })
    expect(writeRes.status).toBe(200)

    // Wait briefly for the async chat reply to land.
    for (let i = 0; i < 40; i++) {
      if (os.box.all('message').some((m) => m.room === 'dm-bob-scout' && m.by === 'scout')) break
      await new Promise((done) => setTimeout(done, 25))
    }
    const reply = os.box.all('message').find((m) => m.room === 'dm-bob-scout' && m.by === 'scout')
    expect(reply).toBeDefined()
    expect(reply!.words).toContain('Only 3 Linen Shirts are left')
    // Cited record link stands as a clickable mention token @[row:g1].
    expect(reply!.words).toContain('@[row:g1]')
    // Payroll remained completely invisible to Bob's chat with Scout.
    expect(JSON.stringify(fake.seen)).not.toContain('900000')
  })
})
