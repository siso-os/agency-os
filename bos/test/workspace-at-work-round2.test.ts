// Round-2 tests for money accuracy (FX rate, unknown price, non-job usage counting + daily stranger cap),
// pause/shutdown/turn-limit recovery, non-blocking concurrency, waiting-deed skipping, read-only deed immunity,
// and per-turn SSRF re-checking.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Deed, House, Person, Row, Table, Thread, Turn } from '../workspace/src/base/model.ts'
import { answer, giveJob, validDecision } from '../workspace/src/agents/jobs.ts'
import { monthAt, purseOf } from '../workspace/src/agents/purse.ts'
import { monthOf } from '../workspace/src/agents/worth.ts'
import { MAY } from '../workspace/src/apps/names.ts'
import { agree } from '../workspace/src/hands/answer.ts'
import { hands } from '../workspace/src/hands/mcp.ts'
import { openDoor } from '../workspace/src/masks/door.ts'
import { openReplies } from '../workspace/src/masks/reply.ts'
import { microsToHouseMinor, openAtWork, withoutRefs, type RpcReply } from '../workspace/src/server/at-work.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { limits } from '../workspace/src/server/limits.ts'
import type { Values } from '../workspace/src/server/vault.ts'

interface Step { status?: number; body?: unknown; onHit?: () => void | Promise<void> }
const cleanups: (() => Promise<void>)[] = []
afterEach(async () => { for (const fn of cleanups.splice(0).reverse()) await fn().catch(() => {}) })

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
  return { url: `http://127.0.0.1:${port}`, seen, close }
}

const oai = (text: string, calls: { id: string; name: string; input: Record<string, unknown> }[] = [], tokens = { in: 1000, out: 500 }) => ({
  id: 'c1',
  choices: [{
    finish_reason: calls.length ? 'tool_calls' : 'stop',
    message: {
      role: 'assistant',
      content: text || '',
      ...(calls.length ? { tool_calls: calls.map((c) => ({ id: c.id, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.input) } })) } : {}),
    },
  }],
  usage: { prompt_tokens: tokens.in, completion_tokens: tokens.out },
})

const TASKS: Table = { id: 'tasks', name: 'Tasks', order: 1, fields: [{ id: 'task', name: 'Task', type: 'text' }, { id: 'state', name: 'State', type: 'choice', options: [{ id: 'todo', label: 'To do', tone: 'neutral' }, { id: 'done', label: 'Done', tone: 'ok' }] }] } as unknown as Table
const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', ...part })
const NOW = Date.parse('2026-12-23T11:00:00Z')

async function makeEnv({
  url,
  housePart = {},
  agents,
  rows = [],
  deeds = [],
  rates = [],
  folder: existingFolder,
  turnLimitMs,
  guardAddress = async () => true,
  onSaved,
}: {
  url: string
  housePart?: Partial<House>
  agents?: Person[]
  rows?: Row[]
  deeds?: Deed[]
  rates?: unknown[]
  folder?: string
  turnLimitMs?: number
  guardAddress?: (address: string) => Promise<true | 'address' | 'inside'>
  onSaved?: (rec: { jobId: string; loop: { pending?: { done: unknown[] } } }) => void | Promise<void>
}) {
  const folder = existingFolder ?? mkdtempSync(join(tmpdir(), 'atwork-r2-'))
  if (!existingFolder) cleanups.push(async () => rmSync(folder, { recursive: true, force: true }))
  const keep = sqliteKeep(folder)
  cleanups.push(() => keep.close())
  const owner = PERSON('ann', { access: 'owner', name: 'Ann' })
  const list = agents ?? [PERSON('scout', { name: 'Scout', agent: true, mind: { service: 'ai-custom', model: 'gpt-6.2-sol', on: true } })]
  const start = bare({ name: 'Studio', currency: 'USD', lang: 'en', zone: 'UTC', ...housePart }, owner) as Record<string, unknown>
  const box = new Box(memorySource(), { ...start, person: [owner, ...list], table: [TASKS], row: rows, job: [], deed: deeds, rate: rates, room: [], message: [], thread: [], turn: [] } as never)
  box.me = 'ann'

  const models = await openDoor({ keep, box, now: () => NOW })
  const vault = { get: async (id: string): Promise<Values | null> => (id === 'ai-custom' ? { address: `${url}/v1`, key: 'sk-test-r2', protocol: 'openai' } : null) }

  const rpc = async (agentId: string, method: string, params: Record<string, unknown> = {}): Promise<RpcReply> => {
    const req = new Request('http://local/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })
    const { request: plain, lost, told } = await models.agent(agentId, req)
    if (lost) return (await lost.json()) as RpcReply
    const prev = box.me; box.me = agentId
    let res: Response
    try { res = await hands(plain, agentId, box) } finally { box.me = prev }
    return (await (await told(res)).json()) as RpcReply
  }

  let askDepth = 0
  const readRpc = async (who: string, _hushed: boolean, method: string, params: Record<string, unknown> = {}): Promise<RpcReply> => {
    const req = new Request('http://local/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })
    const { request: plain, lost, told } = await models.agent(who, req, true)
    if (lost) return (await lost.json()) as RpcReply
    const prev = box.me; box.me = who; askDepth += 1; box.app = { id: 'ask', name: 'Ask', may: MAY.read, reads: true }
    let res: Response
    try { res = await hands(plain, who, box) } finally { box.me = prev; askDepth -= 1; if (!askDepth) box.app = undefined }
    return (await (await told(res)).json()) as RpcReply
  }

  const atwork = openAtWork({
    box, keep, vault, models, rpc, readRpc,
    seatOf: async () => box,
    now: () => NOW,
    sleep: async () => {},
    turnLimitMs,
    guardAddress,
    onSaved,
  })
  return { box, keep, models, vault, rpc, readRpc, atwork, folder }
}

describe('atwork round 2: money, pausing, concurrency, deeds, and SSRF', () => {
  it('refuses to start or spend in non-USD house without a USD rate, and works once rate is written', async () => {
    const fake = await startFake([
      { body: oai('All clear.', [], { in: 100_000, out: 10_000 }) }, // askBusiness (no FX rate needed)
      { body: oai('All clear.', [], { in: 100_000, out: 10_000 }) }, // job: $0.20 + $0.10 = $0.30 = 7,620 VND at 25,400
    ])
    const { box, atwork } = await makeEnv({ url: fake.url, housePart: { currency: 'VND' } })
    expect(microsToHouseMinor(box, 1_000_000, NOW)).toBeNull()

    const job = giveJob(box, 'scout', 'Check tasks')
    await atwork.look()
    await atwork.quiet()
    expect(fake.seen).toHaveLength(0)
    const asked = box.one('job', job.id)!
    expect(asked.state).toBe('asks')
    expect(asked.ask?.to).toBe('#/settings/house')

    // Ask answers directly in USD without requiring a house USD rate (purchase cost/pay own FX rates)
    const askRes = await atwork.askBusiness('ann', 'How many tasks?')
    expect(fake.seen).toHaveLength(1)
    expect(askRes?.answer).toBe('All clear.')

    // Add USD rate: 1 USD = 25,400 VND, approve the job, and run
    box.put('rate', { id: 'r1', currency: 'USD', rate: '25400', per: 'theirs', from: '2026-12-23', by: 'ann', at: NOW } as never)
    expect(microsToHouseMinor(box, 1_000_000, NOW)).toBe(25_400)
    answer(box, box.one('job', job.id)!, true, 'Rate added, go on.')
    await atwork.look()
    await atwork.quiet()
    expect(fake.seen).toHaveLength(2)
    const done = box.one('job', job.id)!
    expect(done.state).toBe('done')
    expect(done.cost).toBe(7_620)
  })

  it('refuses unknown-price model under any spending limit, allows 0 price, and marks costUnknown when uncapped', async () => {
    const fake = await startFake([
      { body: oai('Done free.') },
      { body: oai('Done uncapped.') },
    ])
    const scout = PERSON('scout', { name: 'Scout', agent: true, mind: { service: 'ai-custom', model: 'my-unlisted-model', on: true } })
    const { box, atwork } = await makeEnv({ url: fake.url, agents: [scout], housePart: { ai: { most: 500 } } })

    const cappedJob = giveJob(box, 'scout', 'Summarise tasks')
    await atwork.look()
    await atwork.quiet()
    expect(fake.seen).toHaveLength(0)
    expect(box.one('job', cappedJob.id)?.state).toBe('asks')
    expect(box.one('job', cappedJob.id)?.ask?.to).toBe('#/agents/scout')

    // Owner types 0 ("free") -> allowed under limit
    box.patch('house', 'house', { ai: { most: 500, prices: { 'my-unlisted-model': { input: 0, output: 0 } } } })
    answer(box, box.one('job', cappedJob.id)!, true, 'Price is 0.')
    await atwork.look()
    await atwork.quiet()
    expect(box.one('job', cappedJob.id)?.state).toBe('done')
    expect(box.one('job', cappedJob.id)?.cost).toBe(0)
    expect(box.one('job', cappedJob.id)?.costUnknown).toBeUndefined()

    // Remove all limits and price -> allowed, marked costUnknown
    box.patch('house', 'house', { ai: {} })
    const uncapped = giveJob(box, 'scout', 'Uncapped check')
    await atwork.look()
    await atwork.quiet()
    expect(box.one('job', uncapped.id)?.state).toBe('done')
    expect(box.one('job', uncapped.id)?.costUnknown).toBe(true)
  })

  it('counts Ask, direct chat, and customer replies with exact micro carry-over, purse checks, and daily stranger cap', async () => {
    // gpt-6.2-sol: $2/1M in, $10/1M out. 1000 in + 200 out = 2000 + 2000 = 4000 micros ($0.004) per call.
    // Three calls = 12,000 micros = 1 cent + 2,000 micros carry-over!
    const fake = await startFake([
      { body: oai('Answer 1', [], { in: 1000, out: 200 }) },
      { body: oai('Answer 2', [], { in: 1000, out: 200 }) },
      { body: oai('Answer 3', [], { in: 1000, out: 200 }) },
      { body: oai('Chat reply', [], { in: 5000, out: 1000 }) }, // 20,000 micros = 2 cents
      { body: oai('We are open daily.', [], { in: 5000, out: 1000 }) }, // 20,000 micros = 2 cents
    ])
    const scout = PERSON('scout', { name: 'Scout', agent: true, budget: 5, mind: { service: 'ai-custom', model: 'gpt-6.2-sol', on: true } })
    const { box, keep, atwork } = await makeEnv({
      url: fake.url,
      agents: [scout],
      housePart: { ai: { most: 5, holds: true, reply: { on: true, daily: 1 } } },
    })
    const month = monthAt(box, NOW)

    // 3 tiny Helper calls carry over micros and reach 1 cent
    await atwork.askBusiness('ann', 'Q1')
    await atwork.askBusiness('ann', 'Q2')
    await atwork.askBusiness('ann', 'Q3')
    expect(purseOf(box, null, month)?.spent).toBe(1)
    const helperUse = box.one('house', 'house')?.ai?.uses?.find((u) => u.kind === 'helper')
    expect(helperUse?.cents).toBe(1)
    expect(helperUse?.micros).toBe(2_000)
    expect(helperUse?.many).toBe(3)

    // Direct chat with Scout counts in both house purse and Scout's own purse
    box.put('room', { id: 'dm1', name: '', kind: 'direct', people: ['ann', 'scout'] } as never)
    box.put('message', { id: 'm1', room: 'dm1', by: 'ann', at: NOW, words: 'Status?', marks: {} } as never)
    await atwork.answerChat('dm1', 'm1', 'ann', 'scout')
    expect(purseOf(box, 'scout', month)?.spent).toBe(2)
    expect(purseOf(box, null, month)?.spent).toBe(3)

    // Customer reply counts in house purse and enforces daily stranger cap of 1
    const door = await openDoor({
      keep, box, now: () => NOW,
      hasModel: () => true,
      resolveModel: async () => async function* (q, f) {
        const text = await atwork.answerCustomer(String(q), f.map((x) => ({ title: String(x.title), words: String(x.words), href: String(x.href) })))
        if (text) yield text
      },
    })
    const replies = openReplies({ box, door, keep, inTurn: async (run) => run(), limits: limits(keep, 'stranger'), now: () => NOW })
    box.put('thread', { id: 'th1', wire: 'whatsapp', state: 'open', at: NOW, heard: NOW, who: { name: 'Guest 1', phone: '+15551111' } } as unknown as Thread)
    const t1: Turn = { id: 't1', thread: 'th1', way: 'in', by: '', at: NOW, words: 'When are you open?' }
    box.put('turn', t1)
    await replies(t1, 'https://shop.test')
    expect(purseOf(box, null, month)?.spent).toBe(5)
    expect(box.one('deed', 'draft-t1')?.state).toBe('asks')

    // Worth shows all three by name
    const worth = monthOf(box, month)
    expect(worth.sources.map((s) => s.name)).toEqual(expect.arrayContaining(['The helper', 'Chat with Scout', 'Customers']))

    // Purse is now full (5 of 5 cents): next Ask spends 0 and returns a plain line
    const callsBefore = fake.seen.length
    const blocked = await atwork.askBusiness('ann', 'Q4')
    expect(fake.seen).toHaveLength(callsBefore)
    expect(blocked?.answer.toLowerCase()).toContain('limit')

    // Raise purse limit so only daily stranger cap (1) blocks the second customer message
    box.patch('house', 'house', { ai: { ...box.one('house', 'house')!.ai, most: 100 } })
    box.put('thread', { id: 'th2', wire: 'whatsapp', state: 'open', at: NOW, heard: NOW, who: { name: 'Guest 2', phone: '+15552222' } } as unknown as Thread)
    const t2: Turn = { id: 't2', thread: 'th2', way: 'in', by: '', at: NOW + 1000, words: 'Are you open?' }
    box.put('turn', t2)
    await replies(t2, 'https://shop.test')
    expect(fake.seen).toHaveLength(callsBefore)
    expect(box.one('deed', 'draft-t2')).toBeUndefined()
  })

  it('keeps state across shutdown between two tool calls, pause/unpause, and turn time limit without duplicate writes', async () => {
    const fake = await startFake([
      {
        body: oai('', [
          { id: 'c1', name: 'put_rows', input: { table: 'Tasks', rows: [{ values: { Task: 'Alpha', State: 'To do' } }] } },
          { id: 'c2', name: 'put_rows', input: { table: 'Tasks', rows: [{ values: { Task: 'Beta', State: 'To do' } }] } },
        ]),
      },
      { body: oai('Both rows added.') },
    ])
    const folder = mkdtempSync(join(tmpdir(), 'atwork-pause-'))
    cleanups.push(async () => rmSync(folder, { recursive: true, force: true }))

    // Server 1: signal graceful shutdown right after tool 1 saves, before tool 2 starts
    let pausedOnce = false
    let stopEnv1!: () => Promise<void>
    const env1 = await makeEnv({
      url: fake.url,
      folder,
      onSaved: (rec) => {
        if (!pausedOnce && rec.loop.pending?.done.length === 1) {
          pausedOnce = true
          void stopEnv1()
        }
      },
    })
    stopEnv1 = () => env1.atwork.stop()
    const job = giveJob(env1.box, 'scout', 'Add Alpha and Beta')

    await env1.atwork.look()
    await env1.atwork.quiet()
    const rowsAfterStop = env1.box.all('row').filter((r) => r.table === 'tasks')
    expect(rowsAfterStop.map((r) => r.values.task)).toEqual(['Alpha'])
    // State MUST still be in SQLite!
    expect(await env1.keep.secrets.get(`atwork/job/${job.id}`)).toBeTruthy()
    await env1.keep.close()

    // Server 2 on the exact same SQLite store & state resumes and runs ONLY Beta (never duplicates Alpha)
    const env2 = await makeEnv({ url: fake.url, folder, rows: rowsAfterStop })
    env2.box.put('job', env1.box.one('job', job.id)!)
    await env2.atwork.look()
    await env2.atwork.quiet()
    expect(env2.box.one('job', job.id)?.state).toBe('done')
    const finalTasks = env2.box.all('row').filter((r) => r.table === 'tasks').map((r) => r.values.task)
    expect(finalTasks).toEqual(['Alpha', 'Beta'])

    // Pause (`house.still = true`) and un-pause preserves state too
    let box3!: Box
    const fake2 = await startFake([
      { body: oai('', [{ id: 'c1', name: 'look', input: {} }]), onHit: () => { box3.patch('house', 'house', { still: true }) } },
      { body: oai('Resumed after unpause.') },
    ])
    const env3 = await makeEnv({ url: fake2.url })
    box3 = env3.box
    const job2 = giveJob(env3.box, 'scout', 'Check status')
    await env3.atwork.look()
    await env3.atwork.quiet()
    expect(env3.box.one('job', job2.id)?.state).toBe('running')
    expect(await env3.keep.secrets.get(`atwork/job/${job2.id}`)).toBeTruthy()
    env3.box.patch('house', 'house', { still: undefined })
    await env3.atwork.look()
    await env3.atwork.quiet()
    expect(env3.box.one('job', job2.id)?.state).toBe('done')

    // Turn time limit pauses without losing state and finishes on next look
    let delayFirst = true
    const fake3 = await startFake([
      { body: oai('', [{ id: 'c1', name: 'look', input: {} }]), onHit: async () => { if (delayFirst) { delayFirst = false; await new Promise((r) => setTimeout(r, 120)) } } },
      { body: oai('Finished on second turn.') },
    ])
    const env4 = await makeEnv({ url: fake3.url, turnLimitMs: 40 })
    const job3 = giveJob(env4.box, 'scout', 'Long step')
    await env4.atwork.look()
    await env4.atwork.quiet()
    expect(env4.box.one('job', job3.id)?.state).toBe('running')
    expect(await env4.keep.secrets.get(`atwork/job/${job3.id}`)).toBeTruthy()
    // Next look with normal turn limit completes cleanly
    const env4b = await makeEnv({ url: fake3.url, folder: env4.folder, turnLimitMs: 5_000 })
    env4b.box.put('job', env4.box.one('job', job3.id)!)
    await env4b.atwork.look()
    await env4b.atwork.quiet()
    expect(env4b.box.one('job', job3.id)?.state).toBe('done')
  })

  it('runs look() without blocking other agents, skips deed-waiting jobs, ignores open deeds when reading, and re-checks SSRF', async () => {
    // 1. Non-blocking look(): slow agent does not block fast agent
    let releaseSlow!: () => void
    const slowWait = new Promise<void>((r) => { releaseSlow = r })
    const fakeSlow = await startFake([{ body: oai('Slow done.'), onHit: () => slowWait }])
    const fakeFast = await startFake([{ body: oai('Fast done.') }])
    const slowAgent = PERSON('slow', { name: 'Slow', agent: true, mind: { service: 'ai-custom', model: 'gpt-6.2-sol', on: true } })
    const fastAgent = PERSON('fast', { name: 'Fast', agent: true, mind: { service: 'ai-openai', model: 'gpt-6.2-sol', on: true } })
    const envConc = await makeEnv({ url: fakeSlow.url, agents: [slowAgent, fastAgent] })
    // Give fastAgent its own endpoint by swapping vault get
    const origGet = envConc.vault.get
    envConc.vault.get = async (id: string) => (id === 'ai-openai' ? { key: 'sk-fast', address: `${fakeFast.url}/v1`, protocol: 'openai' } : origGet(id))
    // Use direct openAtWork with custom vault so both agents use their local fakes
    const slowJob = giveJob(envConc.box, 'slow', 'Take your time')
    const t0 = Date.now()
    const started = await envConc.atwork.look()
    const lookElapsed = Date.now() - t0
    expect(started).toBeGreaterThanOrEqual(1)
    expect(lookElapsed).toBeLessThan(150) // look() returned immediately without awaiting slowWait!
    releaseSlow()
    await envConc.atwork.quiet()
    expect(envConc.box.one('job', slowJob.id)?.state).toBe('done')

    // 2. Waiting on a deed in Job 1 does NOT block Job 2 for the same agent
    const fakeDeed = await startFake([
      { body: oai('', [{ id: 'c1', name: 'put_rows', input: { table: 'Tasks', rows: [{ row: 'r1', values: { State: 'Done' } }] } }]) },
      { body: oai('Job 2 done.') },
      { body: oai('Job 1 finished after yes.') },
    ])
    const envDeed = await makeEnv({
      url: fakeDeed.url,
      agents: [PERSON('scout', { name: 'Scout', agent: true, may: { rows: 'asks' }, mind: { service: 'ai-custom', model: 'gpt-6.2-sol', on: true } })],
      rows: [{ id: 'r1', table: 'tasks', order: 1, by: 'ann', at: 1, values: { task: 'Old', state: 'todo' } } as unknown as Row],
    })
    const j2 = giveJob(envDeed.box, 'scout', 'Quick check')
    const j1 = giveJob(envDeed.box, 'scout', 'Remove Old')
    envDeed.box.patch('job', j1.id, { at: NOW - 1000 })
    envDeed.box.patch('job', j2.id, { at: NOW + 1000 })
    await envDeed.atwork.look()
    await envDeed.atwork.quiet()
    const openDeed = envDeed.box.all('deed').find((d) => d.state === 'asks')!
    expect(openDeed).toMatchObject({ job: j1.id, state: 'asks' })
    const saved = (await envDeed.keep.secrets.list('atwork/job/')).filter(([, text]) => text.includes('waitingDeed')).map(([, text]) => JSON.parse(text))
    expect(saved).toMatchObject([{ jobId: j1.id, waitingDeed: openDeed.id }])
    // Next look picks up j2 while j1 still waits on openDeed!
    await envDeed.atwork.look()
    await envDeed.atwork.quiet()
    expect(envDeed.box.one('job', j2.id)?.state).toBe('done')
    // Approve openDeed -> j1 resumes and finishes
    // The agent that asked cannot say yes to itself. A person can.
    expect(agree(envDeed.box, openDeed)).toBe('moved')
    envDeed.box.me = 'ann'
    expect(agree(envDeed.box, openDeed)).toBe('done')
    const decision = { value: true, evidence: [{ of: 'deed', id: openDeed.id }] }
    expect(validDecision(envDeed.box, j1, decision)).toBe(true)
    expect(validDecision(envDeed.box, j2, decision)).toBe(false)
    await envDeed.atwork.look()
    await envDeed.atwork.quiet()
    expect(envDeed.box.one('job', j1.id)?.state).toBe('done')

    // 3. Reading a row that mentions an existing open (deed/...) does NOT pause the job
    const fakeRead = await startFake([
      { body: oai('', [{ id: 'c1', name: 'rows', input: { table: 'Tasks' } }]) },
      { body: oai('Read the list without pausing.') },
    ])
    const preExistingDeed: Deed = { id: 'open99', by: 'scout', at: NOW - 1000, tool: 'remove', state: 'asks', told: 'Remove something', changes: [] }
    const envRead = await makeEnv({
      url: fakeRead.url,
      deeds: [preExistingDeed],
      rows: [{ id: 'r2', table: 'tasks', order: 1, by: 'ann', at: 1, values: { task: 'See (deed/open99) later', state: 'todo' } } as unknown as Row],
    })
    const readJob = giveJob(envRead.box, 'scout', 'List tasks')
    await envRead.atwork.look()
    await envRead.atwork.quiet()
    expect(envRead.box.one('job', readJob.id)?.state).toBe('done')

    // 4. SSRF guard is re-checked BEFORE each job turn, Ask, and chat
    const fakeSsrf = await startFake([{ body: oai('Should never be called') }])
    const envSsrf = await makeEnv({ url: fakeSsrf.url, guardAddress: async () => 'inside' })
    const ssrfJob = giveJob(envSsrf.box, 'scout', 'Blocked job')
    await envSsrf.atwork.look()
    await envSsrf.atwork.quiet()
    expect(fakeSsrf.seen).toHaveLength(0)
    expect(envSsrf.box.one('job', ssrfJob.id)?.state).toBe('asks')
    const ssrfAsk = await envSsrf.atwork.askBusiness('ann', 'Blocked ask')
    expect(fakeSsrf.seen).toHaveLength(0)
    expect(ssrfAsk?.answer.toLowerCase()).toContain('address')
  })

  it('asks a person when the job cannot be handed in, keeps what it found, and spends nothing more until they answer', async () => {
    const fake = await startFake([{ body: oai('The answer is 42.') }, { body: oai('Handed in: 42.') }])
    const env = await makeEnv({ url: fake.url })
    let shut = true
    const atwork = openAtWork({
      box: env.box, keep: env.keep, vault: env.vault, models: env.models, now: () => NOW, sleep: async () => {}, guardAddress: async () => true,
      rpc: async (who, method, params) => (shut && (params?.arguments as { finished?: boolean } | undefined)?.finished ? { result: { isError: true, content: [{ type: 'text', text: 'Not now.' }] } } : env.rpc(who, method, params)),
    })
    const job = giveJob(env.box, 'scout', 'Count the crates')
    await atwork.look(); await atwork.quiet()
    expect(env.box.one('job', job.id)).toMatchObject({ state: 'asks', ask: { words: expect.stringContaining('could not be handed in') } })
    expect(env.box.one('job', job.id)?.lines.some((one) => one.words.includes('42'))).toBe(false)
    for (let n = 0; n < 3; n += 1) { await atwork.look(); await atwork.quiet() }
    expect(fake.seen).toHaveLength(1)

    shut = false
    answer(env.box, env.box.one('job', job.id)!, true, 'Yes, try again')
    await atwork.look(); await atwork.quiet()
    expect(env.box.one('job', job.id)?.state).toBe('done')
    expect(env.box.one('job', job.id)?.lines.at(-1)?.words).toBe('Handed in: 42.')
  })

  it('hands in what it had found before the server stopped, without asking the model again', async () => {
    const fake = await startFake([{ body: oai('All twelve are here.') }])
    let gone = false
    const env = await makeEnv({ url: fake.url, onSaved: (rec) => { if (!gone && (rec.loop as { status?: string }).status === 'done') { gone = true; throw new Error('the power went') } } })
    const job = giveJob(env.box, 'scout', 'Count the boxes')
    await env.atwork.look(); await env.atwork.quiet()
    expect(env.box.one('job', job.id)?.state).toBe('running')
    await env.atwork.look(); await env.atwork.quiet()
    expect(env.box.one('job', job.id)).toMatchObject({ state: 'done' })
    expect(env.box.one('job', job.id)?.lines.at(-1)?.words).toBe('All twelve are here.')
    expect(fake.seen).toHaveLength(1)
  })

  it('leaves a job alone that somebody else took meanwhile', async () => {
    let box!: Box, id = ''
    const fake = await startFake([{ body: oai('Mine.'), onHit: () => { box.patch('job', id, { held: { until: NOW + 60_000, turn: 'theirs' } }) } }])
    const env = await makeEnv({ url: fake.url }); box = env.box
    id = giveJob(box, 'scout', 'Sort the shelf').id
    await env.atwork.look(); await env.atwork.quiet()
    expect(box.one('job', id)).toMatchObject({ state: 'running', held: { turn: 'theirs' } })
    expect(box.one('job', id)?.lines.some((one) => one.words === 'Mine.')).toBe(false)
    await env.atwork.look(); await env.atwork.quiet()
    expect(fake.seen).toHaveLength(1)
  })

  it('says so when it looked everywhere and found nothing, and names only what it relied on', async () => {
    const looking = Array.from({ length: 9 }, (_, n) => ({ body: oai('', [{ id: `c${n}`, name: 'look', input: { n } }]) }))
    const lost = await makeEnv({ url: (await startFake(looking)).url })
    expect((await lost.atwork.askBusiness('ann', 'Where is it?'))?.answer).toContain('did not find the answer')

    const rows = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id: `row-${id}`, table: 'tasks', at: NOW, by: 'ann', values: { task: `Task ${id}` } }) as unknown as Row)
    const named = await makeEnv({ url: (await startFake([{ body: oai('', [{ id: 'c1', name: 'rows', input: { table: 'Tasks' } }]) }, { body: oai('It is row/row-b.') }])).url, rows })
    expect((await named.atwork.askBusiness('ann', 'Which one?'))?.sources.map((one) => one.id)).toEqual(['row-b'])
  })

  it('reads an answer the way a person says it: names, never the numbers of records', () => {
    const titles: Record<string, string> = { 'row/site': 'Front door sign', 'bill/b-7': 'Invoice 7' }, plain = (said: string) => withoutRefs(said, (ref) => titles[ref])
    expect(plain('The sign (row/site, 68% done) comes first.')).toBe('The sign (68% done) comes first.')
    expect(plain('The sign (row/site) and the bill [bill/b-7].')).toBe('The sign and the bill.')
    expect(plain('Look at `row/site`; bill/b-7 is late.')).toBe('Look at Front door sign; Invoice 7 is late.')
    expect(plain('It is [the sign](row/site) you mean.')).toBe('It is the sign you mean.')
    expect(plain('Two are open (row/site, bill/b-7).')).toBe('Two are open.')
    for (const said of ['Costs (in all) are 5/6 of it.', 'Ask Ann (Sales).\nThen write.', 'Hạn ngày 10/12 (thứ Năm).']) expect(plain(said)).toBe(said)
  })
})
