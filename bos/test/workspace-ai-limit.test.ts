// Monthly AI limit: owner sets cap (including 0), every model call is counted from provider usage figures,
// near-limit warns once, limit holds waiting work without losing progress while people still work, and
// unknown cost (missing provider usage or unlisted model price) shows as unknown, never as zero.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { House, Person, Row, Table } from '../workspace/src/base/model.ts'
import { answer, giveJob } from '../workspace/src/agents/jobs.ts'
import { hasUnknownCost, monthAt, purseOf } from '../workspace/src/agents/purse.ts'
import { monthOf } from '../workspace/src/agents/worth.ts'
import { MAY } from '../workspace/src/apps/names.ts'
import { hands } from '../workspace/src/hands/mcp.ts'
import { openDoor } from '../workspace/src/masks/door.ts'
import { openAtWork, type RpcReply } from '../workspace/src/server/at-work.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { mayWrite, type Here } from '../workspace/src/server/sight.ts'
import type { Values } from '../workspace/src/server/vault.ts'

interface Step { status?: number; body?: unknown; onHit?: () => void | Promise<void> }
const cleanups: (() => Promise<void>)[] = []
afterEach(async () => {
  setLocale('en')
  for (const fn of cleanups.splice(0).reverse()) await fn().catch(() => {})
})

async function startFake(steps: Step[]) {
  const queue = [...steps]
  const seen: { path: string; body: unknown }[] = []
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const chunks: Buffer[] = []
    req.on('data', (c: Buffer) => chunks.push(c))
    req.on('end', () => {
      void (async () => {
        const raw = Buffer.concat(chunks).toString('utf8')
        let body: unknown = null
        if (raw) { try { body = JSON.parse(raw) } catch { body = raw } }
        seen.push({ path: req.url ?? '/', body })
        const next = queue.shift() ?? { status: 500, body: { error: { message: 'No step left' } } }
        await next.onHit?.()
        res.writeHead(next.status ?? 200, { 'content-type': 'application/json' })
        res.end(JSON.stringify(next.body ?? {}))
      })()
    })
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const port = (server.address() as AddressInfo).port
  const close = () => new Promise<void>((done) => server.close(() => done()))
  cleanups.push(close)
  return { url: `http://127.0.0.1:${port}`, seen }
}

const oai = (
  text: string,
  calls: { id: string; name: string; input: Record<string, unknown> }[] = [],
  usage: { prompt_tokens: number; completion_tokens: number } | null = { prompt_tokens: 1000, completion_tokens: 500 },
) => ({
  id: 'c1',
  choices: [{
    finish_reason: calls.length ? 'tool_calls' : 'stop',
    message: {
      role: 'assistant',
      content: text || '',
      ...(calls.length ? { tool_calls: calls.map((c) => ({ id: c.id, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.input) } })) } : {}),
    },
  }],
  ...(usage === null ? {} : { usage }),
})

const TASKS: Table = { id: 'tasks', name: 'Tasks', order: 1, fields: [{ id: 'task', name: 'Task', type: 'text' }] } as unknown as Table
const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', ...part })
/** This month: what is spent is written down by the real clock. */
const NOW = Date.now()

async function makeEnv({
  url,
  housePart = {},
  model = 'gpt-6.2-sol',
}: {
  url: string
  housePart?: Partial<House>
  model?: string
}) {
  const folder = mkdtempSync(join(tmpdir(), 'ai-limit-'))
  cleanups.push(async () => rmSync(folder, { recursive: true, force: true }))
  const keep = sqliteKeep(folder)
  cleanups.push(() => keep.close())
  const owner = PERSON('ann', { access: 'owner', name: 'Ann' })
  const staff = PERSON('bob', { access: 'member', name: 'Bob' })
  const scout = PERSON('scout', { name: 'Scout', agent: true, boss: 'ann', mind: { service: 'ai-custom', model, on: true } })
  const start = bare({ name: 'Studio', currency: 'USD', lang: 'en', zone: 'UTC', ...housePart }, owner) as Record<string, unknown>
  const box = new Box(memorySource(), { ...start, person: [owner, staff, scout], table: [TASKS], row: [], job: [], deed: [], rate: [], room: [], message: [], thread: [], turn: [] } as never)
  box.me = 'ann'

  const models = await openDoor({ keep, box, now: () => NOW })
  const vault = { get: async (id: string): Promise<Values | null> => (id === 'ai-custom' ? { address: `${url}/v1`, key: 'sk-test-limit', protocol: 'openai' } : null) }

  let turn = Promise.resolve()
  const inRpc = <T,>(run: () => Promise<T>): Promise<T> => {
    const next = turn.then(run, run)
    turn = next.then(() => undefined, () => undefined)
    return next
  }

  const rpc = (agentId: string, method: string, params: Record<string, unknown> = {}): Promise<RpcReply> => inRpc(async () => {
    const req = new Request('http://local/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })
    const { request: plain, lost, told } = await models.agent(agentId, req)
    if (lost) return (await lost.json()) as RpcReply
    const prev = box.me, prevApp = box.app; box.me = agentId; box.app = undefined
    let res: Response
    try { res = await hands(plain, agentId, box) } finally { box.me = prev; box.app = prevApp }
    return (await (await told(res)).json()) as RpcReply
  })

  const readRpc = (who: string, _hushed: boolean, method: string, params: Record<string, unknown> = {}): Promise<RpcReply> => inRpc(async () => {
    const req = new Request('http://local/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })
    const { request: plain, lost, told } = await models.agent(who, req, true)
    if (lost) return (await lost.json()) as RpcReply
    const prev = box.me, prevApp = box.app; box.me = who; box.app = { id: 'ask', name: 'Ask', may: MAY.read, reads: true }
    let res: Response
    try { res = await hands(plain, who, box) } finally { box.me = prev; box.app = prevApp }
    return (await (await told(res)).json()) as RpcReply
  })

  const atwork = openAtWork({
    box, keep, vault, models, rpc, readRpc,
    seatOf: async () => box,
    now: () => NOW,
    sleep: async () => {},
    guardAddress: async () => true,
  })
  return { box, keep, atwork }
}

describe('monthly AI limit', () => {
  it('treats owner-set 0 limit as zero spend allowed, holds waiting jobs, and lets people keep working', async () => {
    const fake = await startFake([{ body: oai('Should never run.') }])
    const { box, atwork } = await makeEnv({ url: fake.url, housePart: { ai: { most: 0 } } })
    const month = monthAt(box, NOW)

    expect(purseOf(box, null, month)).toMatchObject({ most: 0, spent: 0, kept: 0, left: 0, share: 100, near: false })

    // Helper and customer calls refuse before touching the model provider.
    const asked = await atwork.askBusiness('bob', 'Any tasks?')
    expect(asked?.answer.toLowerCase()).toContain('limit')
    expect(await atwork.answerCustomer('Are you open?', [])).toBeNull()
    expect(fake.seen).toHaveLength(0)

    // Background job is held cleanly and says why; nothing is lost.
    const job = giveJob(box, 'scout', 'Draft weekly summary')
    await atwork.look()
    await atwork.quiet()
    expect(fake.seen).toHaveLength(0)
    const held = box.one('job', job.id)!
    expect(held.state).toBe('asks')
    expect(held.ask?.money).toMatchObject({ of: 'house', left: 0 })
    expect(held.ask?.words).toContain('left this month')

    // A person can still work normally in the business while AI is held.
    const row: Row = { id: 'r-human', table: 'tasks', order: 1, by: 'bob', at: NOW, made: NOW, values: { task: 'Ship order #1' } } as unknown as Row
    expect(mayWrite(box as unknown as Here, 'bob', { of: 'row', was: null, now: row })).toBe(true)

    // Raising the limit and approving lets the held job finish with nothing lost.
    box.patch('house', 'house', { ai: { most: 500 } })
    answer(box, held, true, 'Raised limit.')
    await atwork.look()
    await atwork.quiet()
    expect(fake.seen).toHaveLength(1)
    expect(box.one('job', job.id)?.state).toBe('done')
  })

  it('notifies the owner once near the limit and once at the limit, and holds mid-job work without losing prior steps', async () => {
    // gpt-6.2-sol: $2/1M in, $10/1M out. 10,000 in + 2,000 out = 40,000 micros = 4 cents.
    const fake = await startFake([
      { body: oai('Answer 1', [], { prompt_tokens: 10_000, completion_tokens: 2_000 }) }, // 4 cents (80% of 5) -> near notice ONCE
      { body: oai('', [{ id: 'c1', name: 'put_rows', input: { table: 'Tasks', rows: [{ values: { Task: 'Step 1 kept' } }] } }], { prompt_tokens: 2_500, completion_tokens: 500 }) }, // 1 cent -> total 5/5 (100%)
      { body: oai('Step 2 finished after limit raised.', [], { prompt_tokens: 1_000, completion_tokens: 200 }) },
    ])
    const { box, atwork } = await makeEnv({ url: fake.url, housePart: { ai: { most: 5 } } })

    // 1. Helper call reaches 4/5 cents (80%) -> owner gets ONE near-limit notice immediately.
    await atwork.askBusiness('bob', 'Q1')
    const nearNotices = () => box.all('notice').filter((one) => one.id.startsWith('spent.') && one.id.includes('.near.'))
    expect(nearNotices()).toHaveLength(1)
    expect(nearNotices()[0]!.to).toBe('ann')

    // 2. Start a multi-step job with 1 cent left: step 1 creates a row and uses the last cent (5/5).
    const job = giveJob(box, 'scout', 'Create task and summarise', undefined, { most: 1 })
    await atwork.look()
    await atwork.quiet()

    // Step 1's work is preserved, step 2 did NOT call the provider, job is held with ask.money, and full notice fired ONCE.
    expect(box.all('row').map((r) => r.values.task)).toEqual(['Step 1 kept'])
    expect(fake.seen).toHaveLength(2)
    const held = box.one('job', job.id)!
    expect(held.state).toBe('asks')
    expect(held.ask?.money).toBeDefined()
    const fullNotices = () => box.all('notice').filter((one) => one.id.startsWith('spent.') && one.id.includes('.full.'))
    expect(fullNotices()).toHaveLength(1)
    expect(nearNotices()).toHaveLength(1)

    // 3. Raise limit & approve -> job resumes at step 2 without duplicating step 1's row.
    box.patch('house', 'house', { ai: { ...box.one('house', 'house')!.ai, most: 50 } })
    answer(box, held, true, 'Go on.')
    await atwork.look()
    await atwork.quiet()
    expect(box.one('job', job.id)?.state).toBe('done')
    expect(box.all('row').map((r) => r.values.task)).toEqual(['Step 1 kept'])
    expect(fake.seen).toHaveLength(3)
  })

  it('marks unknown cost when provider omits usage figures and renders unknown, never zero', async () => {
    const fake = await startFake([
      { body: oai('Helper answer without usage.', [], null) },
      { body: oai('Customer reply without usage.', [], null) },
      { body: oai('Job finished without usage.', [], null) },
    ])
    const { box, atwork } = await makeEnv({ url: fake.url, housePart: { ai: {} } })
    const month = monthAt(box, NOW)

    await atwork.askBusiness('ann', 'What is on?')
    await atwork.answerCustomer('Hello?', [])
    const job = giveJob(box, 'scout', 'Check status')
    await atwork.look()
    await atwork.quiet()

    // Provider omitted usage on a known-price model -> still marked costUnknown, never treated as $0!
    expect(box.one('job', job.id)?.costUnknown).toBe(true)
    const uses = box.one('house', 'house')?.ai?.uses ?? []
    expect(uses.find((u) => u.kind === 'helper')?.costUnknown).toBe(true)
    expect(uses.find((u) => u.kind === 'customers')?.costUnknown).toBe(true)
    expect(hasUnknownCost(box, null, month)).toBe(true)
    expect(hasUnknownCost(box, 'scout', month)).toBe(true)

    // Monthly worth report never treats unknown cost as $0 or invents an ROI multiple.
    const worth = monthOf(box, month)
    for (const src of worth.sources) {
      expect(src.costUnknown).toBe(true)
      expect(src.cost).toBeUndefined()
    }
    expect(worth.missing.filter((m) => m.what === 'cost').length).toBe(worth.sources.length)
    expect(worth.times).toBeUndefined()
  })
})
