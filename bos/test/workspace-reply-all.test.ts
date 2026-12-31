// Point 5 tests: customer answering across all wires (web, WhatsApp, drawn phone) via a connected vault model:
// drafts by default until a person sends, sends alone only for owner-named topics, checks every figure/price/date/promise
// against records (masks/stranger.ts), and hands over when unsure, asking for a person, or upset.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import type { Held, Person, Row, Site, Table, Thread, Turn } from '../workspace/src/base/model.ts'
import { agree, writesTo } from '../workspace/src/hands/answer.ts'
import { hands } from '../workspace/src/hands/mcp.ts'
import { isUpset, matchesTopics, wantsPerson } from '../workspace/src/masks/stranger.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

const AT = 'http://team.test'
const SEAL = '0123456789abcdef0123456789abcdef'
const cleanups: (() => Promise<void>)[] = []
afterEach(async () => {
  for (const fn of cleanups.splice(0).reverse()) await fn().catch(() => {})
})

async function startFakeModel(responder: (prompt: string) => string) {
  const seen: string[] = []
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const chunks: Buffer[] = []
    req.on('data', (c: Buffer) => chunks.push(c))
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8')
      if ((req.url ?? '').endsWith('/models')) {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ data: [{ id: 'test-model' }] }))
        return
      }
      let prompt = ''
      try {
        const body = JSON.parse(raw) as { messages?: { content?: string }[] }
        prompt = body.messages?.map((m) => m.content ?? '').join('\n') ?? ''
      } catch { /* ignore */ }
      seen.push(prompt)
      const content = responder(prompt)
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        id: 'c1',
        choices: [{ finish_reason: 'stop', message: { role: 'assistant', content } }],
        usage: { prompt_tokens: 40, completion_tokens: 15 },
      }))
    })
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const port = (server.address() as AddressInfo).port
  cleanups.push(() => new Promise((done) => server.close(() => done())))
  return { url: `http://127.0.0.1:${port}/v1`, seen }
}

const GOODS: Table = { id: 'goods', name: 'Goods', order: 1, sell: { price: 'price' }, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money', currency: 'EUR' }] } as unknown as Table
const row = (id: string, name: string, price: number): Row => ({ id, table: 'goods', order: 1, by: 'ann', at: 1, values: { name, price } }) as unknown as Row

async function openInboxServer(fakeUrl: string, reply: { on?: boolean; topics?: string[] } = { on: true }) {
  const folder = mkdtempSync(join(tmpdir(), 'reply-all-'))
  cleanups.push(async () => rmSync(folder, { recursive: true, force: true }))
  const held = bare({ name: 'Team', currency: 'EUR', lang: 'en', ai: { reply } }, { id: 'ann', name: 'Ann Owner', presence: 'here' })
  const base = { by: 'ann', at: 1 }
  const thread: Thread = { id: 'th-phone', wire: 'pretend', who: { name: 'Customer One' }, state: 'open', read: {}, at: Date.now(), heard: Date.now(), made: Date.now() }
  const os: Served = await serve({
    keep: sqliteKeep(folder),
    seal: SEAL,
    hands,
    who: (req) => req.headers.get('x-who'),
    first: () => ({
      ...held,
      person: [
        ...(held.person as Person[]),
        { id: 'bob', name: 'Bob Staff', role: 'Support', team: '', email: 'bob@team.test', access: 'member', presence: 'here' },
        { id: 'scout', name: 'Scout', role: 'Helper', team: '', email: '', access: 'member', agent: true, mind: { service: 'ai-custom', model: 'test-model', on: true } },
      ],
      table: [GOODS],
      row: [row('r1', 'Clay Mug', 12.5)],
      rate: [{ id: 'r-usd', currency: 'USD', rate: '1.08', per: 'ours', from: '2026-01-01', by: 'ann', at: 1 }],
      site: [{ ...base, id: 'shop', kind: 'shop', key: 'k', on: true, shop: { hours: 'Monday to Friday 9:00-18:00' } } as unknown as Site],
      thread: [thread],
    }) as unknown as Held,
  })
  cleanups.push(() => os.close())

  const req = (who: string, method: string, path: string, body?: unknown) =>
    os.fetch(new Request(`${AT}${path}`, { method, headers: { 'x-who': who, 'content-type': 'application/json', origin: AT }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), '10.0.0.1')

  expect((await req('ann', 'POST', '/api/services/ai-custom', { fields: { address: fakeUrl, key: 'tok-reply-secret-999' } })).status).toBe(200)
  return { os, req, thread }
}

async function waitFor(check: () => boolean) {
  for (let i = 0; i < 60; i++) {
    if (check()) return
    await new Promise((done) => setTimeout(done, 25))
  }
}

describe('customer handover and topic detectors', () => {
  it('detects requests for a person, upset messages, and owner-named topics in EN and VI', () => {
    expect(wantsPerson('Can I talk to a real person please?')).toBe(true)
    expect(wantsPerson('Cho em gặp nhân viên tư vấn ạ')).toBe(true)
    expect(wantsPerson('How much is the Clay Mug?')).toBe(false)

    expect(isUpset('This is unacceptable, the item arrived damaged!')).toBe(true)
    expect(isUpset('Quá tệ, tôi muốn khiếu nại và đòi hoàn tiền')).toBe(true)
    expect(isUpset('What are your opening hours?')).toBe(false)

    expect(matchesTopics('What are your opening hours?', ['hours', 'shipping'])).toBe(true)
    expect(matchesTopics('Phí giao hàng bao nhiêu?', ['giao hàng', 'giá'])).toBe(true)
    expect(matchesTopics('How much is the Clay Mug?', ['hours', 'shipping'])).toBe(false)
  })
})

describe('inbox and multi-wire customer answering', () => {
  it('never drafts an answer to a mail that may be from somebody else, or that a machine sent', async () => {
    const fake = await startFakeModel(() => 'The Clay Mug is €12.50.')
    const { os, req, thread } = await openInboxServer(fake.url, { on: true })
    const said = async (id: string, more: Partial<Turn>) => {
      const turn: Turn = { id, thread: thread.id, way: 'in', by: '', at: Date.now(), words: 'How much is the Clay Mug?', ...more }
      expect((await req('ann', 'POST', '/api/changes', { changes: [{ id: `ch-${id}`, of: 'turn', item: id, was: null, now: turn, by: 'ann', at: Date.now() }] })).status).toBe(200)
    }
    await said('t-fake', { unsure: true }); await said('t-auto', { auto: true }); await said('t-real', {})
    await waitFor(() => !!os.box.one('deed', 'draft-t-real'))
    expect(os.box.all('deed').map((one) => one.id).filter((id) => id.startsWith('draft-'))).toEqual(['draft-t-real'])
  })

  it('drafts a verified answer in Inbox by default until a person sends it', async () => {
    const fake = await startFakeModel(() => 'The Clay Mug is €12.50.')
    const { os, req, thread } = await openInboxServer(fake.url, { on: true })

    const turn: Turn = { id: 't-in-1', thread: thread.id, way: 'in', by: '', at: Date.now(), words: 'How much is the Clay Mug?' }
    expect((await req('ann', 'POST', '/api/changes', { changes: [{ id: 'ch-1', of: 'turn', item: turn.id, was: null, now: turn, by: 'ann', at: Date.now() }] })).status).toBe(200)

    await waitFor(() => os.box.all('deed').some((d) => d.state === 'asks' && writesTo(d) === thread.id))
    // Nothing sent automatically: a draft Deed waits for a person.
    expect(os.box.all('turn').filter((t) => t.way === 'out')).toHaveLength(0)
    const draft = os.box.all('deed').find((d) => d.state === 'asks' && writesTo(d) === thread.id)!
    expect(draft).toBeDefined()
    expect((draft.changes[0]!.now as Turn).words).toBe('The Clay Mug is €12.50.')

    // Person approves/sends the draft.
    // Only somebody who may answer for the one that wrote it: the server says the same.
    os.box.me = 'bob'
    expect(agree(os.box, draft)).toBe('moved')
    os.box.me = 'ann'
    expect(agree(os.box, draft)).toBe('done')
    expect(os.box.all('turn').some((t) => t.way === 'out' && t.words === 'The Clay Mug is €12.50.')).toBe(true)
  })

  it('answers alone only when the question matches an owner-named topic, and still checks figures', async () => {
    let answerText = 'We are open Monday to Friday 9:00-18:00.'
    const fake = await startFakeModel(() => answerText)
    const { os, req, thread } = await openInboxServer(fake.url, { on: true, topics: ['hours'] })

    // Matches topic "hours" -> sent alone!
    const t1: Turn = { id: 't-hours', thread: thread.id, way: 'in', by: '', at: Date.now(), words: 'What are your opening hours?' }
    await req('ann', 'POST', '/api/changes', { changes: [{ id: 'ch-h1', of: 'turn', item: t1.id, was: null, now: t1, by: 'ann', at: Date.now() }] })
    await waitFor(() => os.box.all('turn').some((t) => t.way === 'out' && t.id === 't-hours-a'))
    expect(os.box.one('turn', 't-hours-a')!.words).toBe('We are open Monday to Friday 9:00-18:00.')

    // Hallucinated price even on a matching topic -> refused and handed over to a person!
    answerText = 'Our hours include a 50% discount for €5.'
    const t2: Turn = { id: 't-bad', thread: thread.id, way: 'in', by: '', at: Date.now() + 10, words: 'Any hours deal?' }
    await req('ann', 'POST', '/api/changes', { changes: [{ id: 'ch-h2', of: 'turn', item: t2.id, was: null, now: t2, by: 'ann', at: Date.now() + 10 }] })
    await waitFor(() => os.box.all('turn').some((t) => t.way === 'note' && t.words.includes('Handed over')))
    expect(os.box.all('turn').some((t) => t.way === 'out' && t.words.includes('50%'))).toBe(false)
    expect(os.box.one('thread', thread.id)!.whose).toBeDefined()
  })

  it('hands over without calling the model when the customer asks for a person or is upset', async () => {
    const fake = await startFakeModel(() => 'Should never be called')
    const { os, req, thread } = await openInboxServer(fake.url, { on: true, topics: ['hours', 'person', 'damaged'] })

    const t1: Turn = { id: 't-human', thread: thread.id, way: 'in', by: '', at: Date.now(), words: 'Please let me talk to a real person.' }
    await req('ann', 'POST', '/api/changes', { changes: [{ id: 'ch-u1', of: 'turn', item: t1.id, was: null, now: t1, by: 'ann', at: Date.now() }] })
    await waitFor(() => os.box.all('turn').some((t) => t.way === 'note' && t.words.includes('speak with a person')))
    expect(fake.seen).toHaveLength(0)
    expect(os.box.one('thread', thread.id)!.whose).toBeDefined()

    const t2: Turn = { id: 't-upset', thread: thread.id, way: 'in', by: '', at: Date.now() + 10, words: 'This is terrible and my mug arrived damaged!' }
    await req('ann', 'POST', '/api/changes', { changes: [{ id: 'ch-u2', of: 'turn', item: t2.id, was: null, now: t2, by: 'ann', at: Date.now() + 10 }] })
    await waitFor(() => os.box.all('turn').some((t) => t.way === 'note' && t.words.includes('upset')))
    expect(fake.seen).toHaveLength(0)
  })
})
