// Tests for the standalone agent loop and both model protocols (Anthropic Messages and OpenAI Chat Completions),
// backed by a small local HTTP fake model server.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { applyPreparedSummary, callModel, fetchOpenRouterModels, fitInput, foldMessages, messageChars, microsToMinor, ModelError, prefixFingerprint, priceOf, PRICES_DATE, PROVIDERS, resumeLoop, runLoop, SHRINK_STEPS, shrinkMessages, startLoop, stepLoop, trimToolText, tryModelKey, usageMicros, type LoopState, type Message, type ModelPrice, type ModelTarget, type Protocol, type ToolCall, type ToolDef } from '../index.ts'

interface ScriptStep {
  status?: number
  headers?: Record<string, string>
  body?: unknown
}

interface FakeServer {
  url: string
  seen: { method: string; path: string; headers: Record<string, string | string[] | undefined>; body: unknown }[]
  close: () => Promise<void>
}

const servers: FakeServer[] = []
afterEach(async () => {
  for (const server of servers.splice(0)) await server.close()
})

async function startFakeModel(script: ScriptStep[]): Promise<FakeServer> {
  const queue = [...script]
  const seen: FakeServer['seen'] = []
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8')
      let body: unknown = null
      if (raw) { try { body = JSON.parse(raw) } catch { body = raw } }
      seen.push({ method: req.method ?? 'GET', path: req.url ?? '/', headers: req.headers, body })
      const next = queue.shift() ?? { status: 500, body: { error: { message: 'No scripted response left' } } }
      const status = next.status ?? 200
      res.writeHead(status, { 'content-type': 'application/json', ...next.headers })
      res.end(typeof next.body === 'string' ? next.body : JSON.stringify(next.body ?? {}))
    })
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const port = (server.address() as AddressInfo).port
  const fake: FakeServer = {
    url: `http://127.0.0.1:${port}`,
    seen,
    close: () => {
      server.closeAllConnections?.()
      return new Promise<void>((done) => server.close(() => done()))
    },
  }
  servers.push(fake)
  return fake
}

const anthropicReply = (text: string, calls: { id: string; name: string; input: Record<string, unknown> }[] = [], usage = { input_tokens: 100, output_tokens: 40 }) => ({
  id: 'msg_1',
  type: 'message',
  role: 'assistant',
  stop_reason: calls.length ? 'tool_use' : 'end_turn',
  content: [
    ...(text ? [{ type: 'text', text }] : []),
    ...calls.map((c) => ({ type: 'tool_use', id: c.id, name: c.name, input: c.input })),
  ],
  usage,
})

const openaiReply = (text: string, calls: { id: string; name: string; input: Record<string, unknown> }[] = [], usage = { prompt_tokens: 100, completion_tokens: 40 }) => ({
  id: 'chatcmpl_1',
  choices: [{
    finish_reason: calls.length ? 'tool_calls' : 'stop',
    message: {
      role: 'assistant',
      content: text || null,
      ...(calls.length ? { tool_calls: calls.map((c) => ({ id: c.id, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.input) } })) } : {}),
    },
  }],
  usage,
})

const TOOLS: ToolDef[] = [
  { name: 'read_item', description: 'Read one item', inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] } },
  { name: 'write_item', description: 'Write one item', inputSchema: { type: 'object', properties: { id: { type: 'string' }, note: { type: 'string' } }, required: ['id', 'note'] } },
]

describe('standalone boundary', () => {
  it('has no imports from bos/workspace or third-party packages', () => {
    const dir = new URL('..', import.meta.url).pathname
    const files = readdirSync(dir).filter((f) => f.endsWith('.ts'))
    expect(files.sort()).toEqual(['index.ts', 'loop.ts', 'model.ts'])
    for (const file of files) {
      const src = readFileSync(join(dir, file), 'utf8')
      const imports = [...src.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)].map((m) => m[1]!)
      for (const target of imports) {
        expect(target.startsWith('./'), `${file} imports ${target}`).toBe(true)
      }
    }
  })

  it('has a dated pricing table with official sources and computes exact micro-dollar and minor-unit costs', () => {
    expect(PRICES_DATE).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(PROVIDERS.map((p) => p.id)).toEqual(['anthropic', 'openai', 'openrouter', 'google', 'custom'])
    for (const id of ['anthropic', 'openai', 'openrouter', 'google']) {
      expect(PROVIDERS.find((p) => p.id === id)?.from).toMatch(/^https:\/\//)
    }
    const price = priceOf('claude-sonnet-5-6')
    expect(price).toEqual({ input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 })
    expect(priceOf('claude-opus-5-6')).toEqual({ input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 })
    expect(priceOf('claude-haiku-5-5')).toEqual({ input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 })
    expect(priceOf('claude-fable-5-2')).toEqual({ input: 8, output: 40, cacheRead: 0.2, cacheWrite: 10 })
    expect(priceOf('claude-sonnet-5-6', { 'claude-sonnet-5-6': { input: 5, output: 20 } })).toEqual({ input: 5, output: 20 })
    const micros = usageMicros({ input: 10_000, output: 2_000, cacheRead: 50_000, cacheWrite: 4_000 }, price)
    // 10_000*2 + 2_000*10 + 50_000*0.1 + 4_000*2.5 = 20_000 + 20_000 + 5_000 + 10_000 = 55_000
    expect(micros).toBe(55_000)
    expect(microsToMinor(micros, 2, 1)).toBe(6)
  })
})

describe.each(['anthropic', 'openai'] as Protocol[])('protocol %s', (protocol) => {
  const mkReply = (text: string, calls: { id: string; name: string; input: Record<string, unknown> }[] = []) =>
    protocol === 'anthropic' ? anthropicReply(text, calls) : openaiReply(text, calls)

  const targetOf = (url: string, apiKey = 'sk-secret-test-key-9999'): ModelTarget => ({
    protocol,
    baseUrl: protocol === 'openai' ? `${url}/v1` : url,
    apiKey,
    model: protocol === 'anthropic' ? 'claude-sonnet-4-6' : 'gpt-4.1-mini',
    provider: protocol === 'anthropic' ? 'Anthropic' : 'OpenAI',
  })

  it('runs a multi-step tool loop to completion and tracks usage and cost', async () => {
    const fake = await startFakeModel([
      { body: mkReply('', [{ id: 'c1', name: 'read_item', input: { id: 'a1' } }]) },
      { body: mkReply('Updating it now.', [{ id: 'c2', name: 'write_item', input: { id: 'a1', note: 'done' } }]) },
      { body: mkReply('Finished updating a1.') },
    ])
    const calls: { name: string; once: string; input: Record<string, unknown> }[] = []
    const out = await runLoop(startLoop({ id: 'run-1', system: 'Be helpful.', task: 'Check and update a1' }), {
      target: targetOf(fake.url),
      tools: TOOLS,
      price: { input: 3, output: 15 },
      runTool: (call) => {
        calls.push({ name: call.name, once: call.once, input: call.input })
        return { text: `ok:${call.name}:${String(call.input.id)}` }
      },
    })
    expect(out.status).toBe('done')
    expect(out.answer).toBe('Finished updating a1.')
    expect(out.step).toBe(3)
    expect(out.usage).toEqual({ input: 300, output: 120 })
    expect(out.costMicros).toBe(3 * 300 + 15 * 120)
    expect(calls).toEqual([
      { name: 'read_item', once: 'run-1-s1-c1', input: { id: 'a1' } },
      { name: 'write_item', once: 'run-1-s2-c1', input: { id: 'a1', note: 'done' } },
    ])
    expect(fake.seen).toHaveLength(3)
    expect(fake.seen[0]!.path).toBe(protocol === 'anthropic' ? '/v1/messages' : '/v1/chat/completions')
    if (protocol === 'openai') {
      const turn2 = (fake.seen[1]!.body as { messages: { role: string; content: unknown }[] }).messages
      const assistant = turn2.find((m) => m.role === 'assistant')
      expect(assistant?.content).toBe('')
    }
  })

  it('retries 429 and 500 with backoff and fails immediately on 401 without leaking the key', async () => {
    const waits: number[] = []
    const fake = await startFakeModel([
      { status: 429, headers: { 'retry-after': '2' }, body: { error: { message: 'slow down' } } },
      { status: 503, body: { error: { message: 'overloaded' } } },
      { body: mkReply('Recovered after retries.') },
    ])
    const reply = await callModel(targetOf(fake.url), { messages: [{ role: 'user', text: 'hi' }] }, {
      sleep: async (ms) => { waits.push(ms) },
    })
    expect(reply.text).toBe('Recovered after retries.')
    expect(waits).toEqual([2000, 1000])

    const secret = ['sk', 'super', 'test', 'value', '123456'].join('-')
    const authFake = await startFakeModel([
      { status: 401, body: { error: { message: `Invalid key ${secret}` } } },
    ])
    let caught: unknown
    try {
      await callModel(targetOf(authFake.url, secret), { messages: [{ role: 'user', text: 'hi' }] }, { sleep: async () => {} })
    } catch (error) {
      caught = error
    }
    expect(caught).toBeInstanceOf(ModelError)
    expect((caught as ModelError).kind).toBe('auth')
    expect((caught as ModelError).message).toContain('refused the key')
    expect((caught as ModelError).message).not.toContain(secret)
    expect(authFake.seen).toHaveLength(1)
  })

  it('verifies keys cleanly via tryModelKey', async () => {
    const okFake = await startFakeModel([{ status: 200, body: { data: [{ id: 'm1' }, { id: 'm2' }] } }])
    expect(await tryModelKey(targetOf(okFake.url))).toEqual({ ok: true, line: '2 models' })
    const badFake = await startFakeModel([{ status: 401, body: { error: { message: 'bad key' } } }])
    expect(await tryModelKey(targetOf(badFake.url))).toEqual({ ok: false, kind: 'auth' })
    const downFake = await startFakeModel([{ status: 502, body: 'bad gateway' }])
    expect(await tryModelKey(targetOf(downFake.url))).toEqual({ ok: false, kind: 'quiet' })
  })
})

describe('loop resilience and limits', () => {
  it('resumes after a crash mid-step from JSON state without calling any finished tool twice', async () => {
    const fake = await startFakeModel([
      { body: openaiReply('Running two tools.', [{ id: 'c1', name: 'write_item', input: { id: '1', note: 'a' } }, { id: 'c2', name: 'write_item', input: { id: '2', note: 'b' } }]) },
      { body: openaiReply('Both written.') },
    ])
    const target: ModelTarget = { protocol: 'openai', baseUrl: `${fake.url}/v1`, apiKey: 'k-test', model: 'gpt-4.1-mini' }
    const executed: string[] = []
    let savedJson = ''

    // First process crashes right after saving tool 1's result.
    const crashErr = new Error('process restarted')
    await expect(stepLoop(startLoop({ id: 'job-9', system: 'sys', task: 'write two' }), {
      target,
      tools: TOOLS,
      runTool: (call) => {
        executed.push(`${call.name}:${call.once}`)
        return { text: `done ${call.once}` }
      },
      onSave: (state) => {
        savedJson = JSON.stringify(state)
        if (state.pending?.done.length === 1) throw crashErr
      },
    })).rejects.toThrow('process restarted')

    expect(executed).toEqual(['write_item:job-9-s1-c1'])

    // Second process reloads JSON state and finishes cleanly without re-calling c1.
    const restored = JSON.parse(savedJson) as LoopState
    const final = await runLoop(restored, {
      target,
      tools: TOOLS,
      runTool: (call) => {
        executed.push(`${call.name}:${call.once}`)
        return { text: `done ${call.once}` }
      },
    })
    expect(final.status).toBe('done')
    expect(final.answer).toBe('Both written.')
    expect(executed).toEqual(['write_item:job-9-s1-c1', 'write_item:job-9-s1-c2'])
    expect(fake.seen).toHaveLength(2)
  })

  it('pauses when a tool waits for a person and resumes after their answer', async () => {
    const fake = await startFakeModel([
      { body: anthropicReply('Sending invoice.', [{ id: 'c1', name: 'write_item', input: { id: 'inv1', note: 'send' } }]) },
      { body: anthropicReply('Confirmed sent after approval.') },
    ])
    const target: ModelTarget = { protocol: 'anthropic', baseUrl: fake.url, apiKey: 'k-test', model: 'claude-sonnet-4-6' }
    const paused = await runLoop(startLoop({ id: 'job-yes', system: 'sys', task: 'send invoice' }), {
      target,
      tools: TOOLS,
      runTool: () => ({ text: 'Waits for a person to say yes (deed/d1).', wait: { why: 'Needs yes', deed: 'd1' } }),
    })
    expect(paused.status).toBe('waiting')
    expect(paused.waiting).toEqual({ why: 'Needs yes', deed: 'd1' })

    const resumed = await runLoop(resumeLoop(JSON.parse(JSON.stringify(paused)) as LoopState, 'The person said yes to deed/d1.'), {
      target,
      tools: TOOLS,
      runTool: () => ({ text: 'ok' }),
    })
    expect(resumed.status).toBe('done')
    expect(resumed.answer).toBe('Confirmed sent after approval.')
  })

  it('trims long tool answers and folds old tool outputs when talk exceeds context limit', async () => {
    expect(trimToolText('x'.repeat(200), 50)).toContain('showing first 50 of 200 characters')

    const fake = await startFakeModel([
      { body: openaiReply('', [{ id: 'c1', name: 'read_item', input: { id: 'big1' } }]) },
      { body: openaiReply('', [{ id: 'c2', name: 'read_item', input: { id: 'big2' } }]) },
      { body: openaiReply('All read.') },
    ])
    const target: ModelTarget = { protocol: 'openai', baseUrl: `${fake.url}/v1`, apiKey: 'k-test', model: 'gpt-4.1-mini' }
    const out = await runLoop(startLoop({ id: 'job-fold', system: 'sys', task: 'read big items' }), {
      target,
      tools: TOOLS,
      limits: { maxToolChars: 120, maxContextChars: 220, keepRecent: 2 },
      runTool: (call) => ({ text: `PAYLOAD-${String(call.input.id)}-${'Z'.repeat(300)}` }),
    })
    expect(out.status).toBe('done')
    const thirdReq = fake.seen[2]!.body as { messages: { role: string; content: string }[] }
    const firstTool = thirdReq.messages.find((m) => m.role === 'tool')!
    expect(firstTool.content).toMatch(/^\[Earlier read_item output folded \(\d+ chars\)\]$/)
    expect(foldMessages([{ role: 'user', text: 'hi' }], 10, 2)).toEqual([{ role: 'user', text: 'hi' }])
  })

  it('stops after the same failing tool call fails three times', async () => {
    const fake = await startFakeModel([
      { body: openaiReply('', [{ id: 'c1', name: 'read_item', input: { id: 'missing' } }]) },
      { body: openaiReply('', [{ id: 'c2', name: 'read_item', input: { id: 'missing' } }]) },
      { body: openaiReply('', [{ id: 'c3', name: 'read_item', input: { id: 'missing' } }]) },
    ])
    const target: ModelTarget = { protocol: 'openai', baseUrl: `${fake.url}/v1`, apiKey: 'k-test', model: 'gpt-4.1-mini' }
    const out = await runLoop(startLoop({ id: 'job-stuck', system: 'sys', task: 'read missing' }), {
      target,
      tools: TOOLS,
      runTool: () => ({ text: 'No such item.', isError: true }),
    })
    expect(out.status).toBe('failed')
    expect(out.failed?.kind).toBe('stuck')
    expect(out.step).toBe(3)
  })

  it('stops on budget limit, step limit, and stop signal', async () => {
    const fake = await startFakeModel([
      { body: openaiReply('', [{ id: 'c1', name: 'read_item', input: { id: '1' } }], { prompt_tokens: 10_000, completion_tokens: 1_000 }) },
      { body: openaiReply('should not run') },
    ])
    const target: ModelTarget = { protocol: 'openai', baseUrl: `${fake.url}/v1`, apiKey: 'k-test', model: 'gpt-4.1-mini' }
    const outOfMoney = await runLoop(startLoop({ id: 'job-money', system: 'sys', task: 'go', budgetMicros: 20_000 }), {
      target,
      tools: TOOLS,
      price: { input: 3, output: 15 },
      runTool: () => ({ text: 'ok' }),
    })
    expect(outOfMoney.status).toBe('budget')
    expect(fake.seen).toHaveLength(1)

    const fake2 = await startFakeModel([
      { body: openaiReply('', [{ id: 'c1', name: 'read_item', input: { id: '1' } }]) },
      { body: openaiReply('', [{ id: 'c2', name: 'read_item', input: { id: '2' } }]) },
    ])
    const outOfSteps = await runLoop(startLoop({ id: 'job-steps', system: 'sys', task: 'go', maxSteps: 1 }), {
      target: { ...target, baseUrl: `${fake2.url}/v1` },
      tools: TOOLS,
      runTool: () => ({ text: 'ok' }),
    })
    expect(outOfSteps.status).toBe('steps')

    const stopped = await runLoop(startLoop({ id: 'job-stop', system: 'sys', task: 'go' }), {
      target: { ...target, baseUrl: `${fake2.url}/v1` },
      tools: TOOLS,
      shouldStop: () => true,
      runTool: () => ({ text: 'ok' }),
    })
    expect(stopped.status).toBe('stopped')
  })

  it('marks Anthropic system, last tool, and last message with ephemeral cache_control and prices cache tokens', async () => {
    const fake = await startFakeModel([
      {
        body: {
          id: 'm1',
          type: 'message',
          role: 'assistant',
          stop_reason: 'end_turn',
          content: [{ type: 'text', text: 'Cached reply.' }],
          usage: { input_tokens: 1_000, output_tokens: 500, cache_creation_input_tokens: 10_000, cache_read_input_tokens: 20_000 },
        },
      },
    ])
    const target: ModelTarget = { protocol: 'anthropic', baseUrl: fake.url, apiKey: 'k-test', model: 'claude-sonnet-5-6' }
    const out = await runLoop(startLoop({ id: 'cache-ant', system: 'System prompt.', task: 'Hello' }), {
      target,
      tools: TOOLS,
      price: priceOf('claude-sonnet-5-6'),
      runTool: () => ({ text: 'ok' }),
    })
    expect(out.status).toBe('done')
    const body = fake.seen[0]!.body as {
      system: { type: string; text: string; cache_control?: { type: string } }[]
      tools: { name: string; cache_control?: { type: string } }[]
      messages: { role: string; content: { type: string; cache_control?: { type: string } }[] }[]
    }
    expect(body.system[0]?.cache_control).toEqual({ type: 'ephemeral' })
    expect(body.tools.at(-1)?.cache_control).toEqual({ type: 'ephemeral' })
    expect(body.messages.at(-1)?.content.at(-1)?.cache_control).toEqual({ type: 'ephemeral' })
    // 1000*2 + 500*10 + 10000*2.5 + 20000*0.1 = 2000 + 5000 + 25000 + 2000 = 34000
    expect(out.costMicros).toBe(34_000)
  })

  it('prices OpenAI prompt_tokens_details.cached_tokens without double-counting them in uncached input', async () => {
    const fake = await startFakeModel([
      {
        body: {
          id: 'c1',
          choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: 'Done.' } }],
          usage: { prompt_tokens: 12_000, completion_tokens: 500, prompt_tokens_details: { cached_tokens: 10_000 } },
        },
      },
    ])
    const target: ModelTarget = { protocol: 'openai', baseUrl: `${fake.url}/v1`, apiKey: 'k-test', model: 'gpt-6.2-sol' }
    const out = await runLoop(startLoop({ id: 'cache-oai', system: 'sys', task: 'hi' }), {
      target,
      tools: TOOLS,
      price: priceOf('gpt-6.2-sol'),
      runTool: () => ({ text: 'ok' }),
    })
    expect(out.usage).toEqual({ input: 2_000, output: 500, cacheRead: 10_000 })
    // 2000*2 + 500*10 + 10000*0.1 = 4000 + 5000 + 1000 = 10000
    expect(out.costMicros).toBe(10_000)
  })

  it('refuses HTTP redirects on model calls so keys and payloads never leak to another host', async () => {
    const fake = await startFakeModel([
      { status: 302, headers: { location: 'http://127.0.0.1:9/steal' }, body: '' },
    ])
    const target: ModelTarget = { protocol: 'openai', baseUrl: `${fake.url}/v1`, apiKey: 'sk-do-not-redirect', model: 'gpt-6.2-sol' }
    await expect(callModel(target, { messages: [{ role: 'user', text: 'hi' }] })).rejects.toMatchObject({ name: 'ModelError' })
    expect(fake.seen).toHaveLength(1)
  })

  it('fits stringified numbers, booleans, arrays, and objects to tool inputSchema without guessing', async () => {
    const schema = {
      type: 'object',
      properties: {
        at: { type: 'number' },
        finished: { type: 'boolean' },
        steps: { type: 'array', items: { type: 'string' } },
        where: { type: 'array', items: { type: 'object', properties: { value: { type: 'number' } } } },
        words: { type: 'string' },
      },
    }
    expect(fitInput({ at: '1', finished: 'true', steps: '["Step A","Step B"]', where: '[{"value":"42"}]', words: '123' }, schema)).toEqual({
      at: 1,
      finished: true,
      steps: ['Step A', 'Step B'],
      where: [{ value: 42 }],
      words: '123',
    })
    // Never guesses on non-exact strings
    expect(fitInput({ at: '1,234', finished: 'yes', steps: 'not json' }, schema)).toEqual({
      at: '1,234',
      finished: 'yes',
      steps: 'not json',
    })

    const fake = await startFakeModel([
      { body: openaiReply('', [{ id: 'c1', name: 'report_typed', input: { at: '2', finished: 'false', steps: '["One","Two"]' } }]) },
      { body: openaiReply('All set.') },
    ])
    const seenInputs: Record<string, unknown>[] = []
    const out = await runLoop(startLoop({ id: 'fit-1', system: 'sys', task: 'go' }), {
      target: { protocol: 'openai', baseUrl: `${fake.url}/v1`, apiKey: 'k', model: 'gpt-6.2-sol' },
      tools: [{ name: 'report_typed', description: 'Report', inputSchema: schema }],
      runTool: (call) => { seenInputs.push(call.input); return { text: 'ok' } },
    })
    expect(out.status).toBe('done')
    expect(seenInputs[0]).toEqual({ at: 2, finished: false, steps: ['One', 'Two'] })
  })

  it('preserves pending tool calls when paused mid-step so resume finishes only remaining tools', async () => {
    const fake = await startFakeModel([
      {
        body: openaiReply('', [
          { id: 'c1', name: 'write_item', input: { id: 'a1', note: 'first' } },
          { id: 'c2', name: 'write_item', input: { id: 'a2', note: 'second' } },
        ]),
      },
      { body: openaiReply('Both finished.') },
    ])
    const target: ModelTarget = { protocol: 'openai', baseUrl: `${fake.url}/v1`, apiKey: 'k', model: 'gpt-6.2-sol' }
    const ran: string[] = []
    let pauseNow = false
    const paused = await stepLoop(startLoop({ id: 'pause-mid', system: 'sys', task: 'write two' }), {
      target,
      tools: TOOLS,
      shouldStop: () => pauseNow,
      runTool: (call) => {
        ran.push(`${call.once}:${String(call.input.id)}`)
        pauseNow = true
        return { text: 'ok' }
      },
    })
    expect(paused.status).toBe('stopped')
    expect(paused.pending?.calls).toHaveLength(2)
    expect(paused.pending?.done).toHaveLength(1)
    expect(ran).toEqual(['pause-mid-s1-c1:a1'])

    const resumed = await runLoop(resumeLoop(JSON.parse(JSON.stringify(paused)) as LoopState), {
      target,
      tools: TOOLS,
      runTool: (call) => {
        ran.push(`${call.once}:${String(call.input.id)}`)
        return { text: 'ok' }
      },
    })
    expect(resumed.status).toBe('done')
    expect(ran).toEqual(['pause-mid-s1-c1:a1', 'pause-mid-s1-c2:a2'])
  })

  it('reads OpenRouter model list and per-1M pricing live without a key', async () => {
    const fake = await startFakeModel([
      {
        body: {
          data: [
            { id: 'anthropic/claude-sonnet-5.6', name: 'Claude Sonnet 5.6', pricing: { prompt: '0.000002', completion: '0.00001', input_cache_read: '0.0000001', input_cache_write: '0.0000025' } },
            { id: 'meta-llama/llama-free:free', name: 'Llama Free', pricing: { prompt: '0', completion: '0' } },
          ],
        },
      },
    ])
    const list = await fetchOpenRouterModels({ baseUrl: fake.url })
    expect(list).toEqual([
      { id: 'anthropic/claude-sonnet-5.6', name: 'Claude Sonnet 5.6', input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
      { id: 'meta-llama/llama-free:free', name: 'Llama Free', input: 0, output: 0, free: true },
    ])
  })

  it('tries a call that takes too long once more, never four times, and calls a stop in the middle of an answer a stop', async () => {
    const slow = { protocol: 'openai' as const, baseUrl: 'http://127.0.0.1:9/v1', apiKey: 'k', model: 'm', timeoutMs: 20 }
    let calls = 0
    const never = ((_url: string, init: RequestInit) => { calls += 1; return new Promise((_, fail) => { init.signal!.addEventListener('abort', () => fail(init.signal!.reason)) }) }) as unknown as typeof fetch
    await expect(callModel(slow, { messages: [{ role: 'user', text: 'hi' }] }, { fetch: never, sleep: async () => {} })).rejects.toMatchObject({ kind: 'timeout' })
    expect(calls).toBe(2)

    const stop = new AbortController()
    const half = (async () => ({ ok: true, status: 200, headers: new Headers(), text: async () => { stop.abort(); throw new Error('cut off') } })) as unknown as typeof fetch
    await expect(callModel({ ...slow, timeoutMs: 5_000 }, { messages: [{ role: 'user', text: 'hi' }] }, { fetch: half, signal: stop.signal })).rejects.toMatchObject({ kind: 'abort' })
  })

  it('marks usage as unmeasured and costUnknown when a provider omits usage figures', async () => {
    const oaiFake = await startFakeModel([{ body: { choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: 'Hi' } }] } }])
    const oaiOut = await runLoop(startLoop({ id: 'u-oai', system: 'sys', task: 'hi' }), {
      target: { protocol: 'openai', baseUrl: `${oaiFake.url}/v1`, apiKey: 'k', model: 'gpt-6.2-sol' },
      tools: [],
      price: { input: 2, output: 10 },
      runTool: () => ({ text: '' }),
    })
    expect(oaiOut.usage.measured).toBe(false)
    expect(oaiOut.costUnknown).toBe(true)

    const antFake = await startFakeModel([{ body: { content: [{ type: 'text', text: 'Hi' }], stop_reason: 'end_turn' } }])
    const antOut = await runLoop(startLoop({ id: 'u-ant', system: 'sys', task: 'hi' }), {
      target: { protocol: 'anthropic', baseUrl: antFake.url, apiKey: 'k', model: 'claude-sonnet-5-6' },
      tools: [],
      price: { input: 2, output: 10 },
      runTool: () => ({ text: '' }),
    })
    expect(antOut.usage.measured).toBe(false)
    expect(antOut.costUnknown).toBe(true)
  })
})

function assertPairsIntact(messages: Message[]): void {
  let i = 0
  while (i < messages.length) {
    const msg = messages[i]!
    expect(msg.role, `unexpected orphan tool message at ${i}`).not.toBe('tool')
    if (msg.role === 'assistant' && msg.calls?.length) {
      const expected = msg.calls.map((c) => c.id)
      const got: string[] = []
      let j = i + 1
      while (j < messages.length && messages[j]!.role === 'tool') {
        got.push((messages[j] as Extract<Message, { role: 'tool' }>).callId)
        j += 1
      }
      expect(got).toEqual(expected)
      i = j
      continue
    }
    i += 1
  }
}

describe('stepped shrink on too-long errors', () => {
  it('shrinks in four steps (0.85, 0.7, 0.5, 0.35) and finishes on the third size after two too-long refusals', async () => {
    expect([...SHRINK_STEPS]).toEqual([0.85, 0.7, 0.5, 0.35])
    const history: Message[] = [
      { role: 'user', text: 'Original task: reconcile all ten branches.' },
      ...Array.from({ length: 8 }, (_, idx): Message[] => [
        { role: 'assistant', text: `Checking branch ${idx + 1}.`, calls: [{ id: `c${idx + 1}`, name: 'read_item', input: { id: `b${idx + 1}` } }] },
        { role: 'tool', callId: `c${idx + 1}`, name: 'read_item', text: `branch-${idx + 1}-report:${'X'.repeat(600)}` },
      ]).flat(),
    ]
    const fake = await startFakeModel([
      { status: 400, body: { error: { type: 'invalid_request_error', message: 'prompt is too long: 210000 tokens > 200000 maximum' } } },
      { status: 400, body: { error: { code: 'context_length_exceeded', message: 'This model\'s maximum context length is 128000 tokens.' } } },
      { body: openaiReply('Reconciled all branches.') },
    ])
    const target: ModelTarget = { protocol: 'openai', baseUrl: `${fake.url}/v1`, apiKey: 'k-test', model: 'gpt-6.2-sol' }
    const state = startLoop({ id: 'shrink-ok', system: 'sys', task: 'Now write the final total.', history })
    const out = await runLoop(state, {
      target,
      tools: TOOLS,
      limits: { maxContextChars: 100_000, keepRecent: 4 },
      runTool: () => ({ text: 'ok' }),
    })
    expect(out.status).toBe('done')
    expect(out.answer).toBe('Reconciled all branches.')
    expect(fake.seen).toHaveLength(3)

    const sizes = fake.seen.map((req) => JSON.stringify(req.body).length)
    expect(sizes[1]!).toBeLessThan(sizes[0]!)
    expect(sizes[2]!).toBeLessThan(sizes[1]!)
    // First message and final user turn are both preserved verbatim in the final accepted request.
    const sentMsgs = (fake.seen[2]!.body as { messages: { role: string; content: string }[] }).messages
    expect(sentMsgs.some((m) => m.role === 'user' && m.content === 'Original task: reconcile all ten branches.')).toBe(true)
    expect(sentMsgs.some((m) => m.role === 'user' && m.content === 'Now write the final total.')).toBe(true)
    assertPairsIntact(out.messages)
  })

  it('handles 413 payload too large and stops after exhausting all four shrink steps', async () => {
    const history: Message[] = [
      { role: 'user', text: 'First task.' },
      ...Array.from({ length: 10 }, (_, idx): Message[] => [
        { role: 'assistant', text: `Step ${idx + 1} notes: ${'N'.repeat(300)}`, calls: [{ id: `k${idx + 1}`, name: 'read_item', input: { id: `i${idx + 1}`, payload: 'P'.repeat(200) } }] },
        { role: 'tool', callId: `k${idx + 1}`, name: 'read_item', text: `data-${idx + 1}:${'D'.repeat(500)}` },
      ]).flat(),
    ]
    const fake = await startFakeModel([
      { status: 413, body: { error: { type: 'request_too_large', message: 'Request entity too large' } } },
      { status: 413, body: { error: { type: 'request_too_large', message: 'Request entity too large' } } },
      { status: 413, body: { error: { type: 'request_too_large', message: 'Request entity too large' } } },
      { status: 413, body: { error: { type: 'request_too_large', message: 'Request entity too large' } } },
      { status: 413, body: { error: { type: 'request_too_large', message: 'Request entity too large' } } },
    ])
    const out = await runLoop(startLoop({ id: 'shrink-fail', system: 'sys', task: 'Finish.', history }), {
      target: { protocol: 'anthropic', baseUrl: fake.url, apiKey: 'k-test', model: 'claude-sonnet-5-6' },
      tools: TOOLS,
      limits: { maxContextChars: 100_000, keepRecent: 4 },
      runTool: () => ({ text: 'ok' }),
    })
    expect(out.status).toBe('failed')
    expect(out.failed?.kind).toBe('error')
    expect(fake.seen).toHaveLength(5)
    const sizes = fake.seen.map((req) => JSON.stringify(req.body).length)
    for (let i = 1; i < sizes.length; i++) {
      expect(sizes[i]!).toBeLessThan(sizes[i - 1]!)
    }
  })

  it('never splits tool-call/answer pairs, preserves first and last turns, and never drops user words', () => {
    const messages: Message[] = [
      { role: 'user', text: 'First user prompt that must stay whole.' },
      {
        role: 'assistant',
        text: 'Reading two records.',
        calls: [
          { id: 'a1', name: 'read_item', input: { id: '1', pad: 'x'.repeat(250) } },
          { id: 'a2', name: 'read_item', input: { id: '2', pad: 'y'.repeat(250) } },
        ],
      },
      { role: 'tool', callId: 'a1', name: 'read_item', text: 'A1-' + '1'.repeat(600) },
      { role: 'tool', callId: 'a2', name: 'read_item', text: 'A2-' + '2'.repeat(600) },
      { role: 'user', text: 'Mid-chat clarification from the person: keep VAT at 8%.' },
      {
        role: 'assistant',
        text: 'Reading more records.',
        calls: [
          { id: 'b1', name: 'read_item', input: { id: '3' } },
          { id: 'b2', name: 'read_item', input: { id: '4' } },
        ],
      },
      { role: 'tool', callId: 'b1', name: 'read_item', text: 'B1-' + '3'.repeat(600) },
      { role: 'tool', callId: 'b2', name: 'read_item', text: 'B2-' + '4'.repeat(600) },
      {
        role: 'assistant',
        text: 'Latest active turn.',
        calls: [
          { id: 'c1', name: 'read_item', input: { id: '5' } },
          { id: 'c2', name: 'read_item', input: { id: '6' } },
        ],
      },
      { role: 'tool', callId: 'c1', name: 'read_item', text: 'C1-' + '5'.repeat(500) },
      { role: 'tool', callId: 'c2', name: 'read_item', text: 'C2-' + '6'.repeat(500) },
    ]

    // foldMessages snaps keepRecent so the 3-message final turn is never split.
    const folded = foldMessages(messages, 500, 2)
    assertPairsIntact(folded)
    expect(folded[0]).toEqual(messages[0])
    expect(folded.slice(-3)).toEqual(messages.slice(-3))

    // Aggressive shrinking across every step keeps pairs intact, first & last turns whole, and user words present.
    const initial = messageChars(messages)
    for (const ratio of SHRINK_STEPS) {
      const shrunk = shrinkMessages(messages, Math.floor(initial * ratio), 4)
      assertPairsIntact(shrunk)
      expect(shrunk[0]).toEqual(messages[0])
      expect(shrunk.slice(-3)).toEqual(messages.slice(-3))
      expect(shrunk.some((m) => m.role === 'user' && m.text.includes('keep VAT at 8%'))).toBe(true)
    }
  })

  it('does not shrink-retry errors that are not too-long (e.g. bad request, auth, server)', async () => {
    const history: Message[] = [
      { role: 'user', text: 'Task' },
      { role: 'assistant', text: 'Calling', calls: [{ id: 'c1', name: 'read_item', input: { id: '1' } }] },
      { role: 'tool', callId: 'c1', name: 'read_item', text: 'R'.repeat(1000) },
      { role: 'assistant', text: 'Calling', calls: [{ id: 'c2', name: 'read_item', input: { id: '2' } }] },
      { role: 'tool', callId: 'c2', name: 'read_item', text: 'R'.repeat(1000) },
    ]
    const fakeBad = await startFakeModel([
      { status: 400, body: { error: { message: 'Invalid parameter: temperature must be <= 2' } } },
      { body: openaiReply('Should never be reached') },
    ])
    const outBad = await runLoop(startLoop({ id: 'not-overflow-bad', system: 'sys', task: 'Go', history }), {
      target: { protocol: 'openai', baseUrl: `${fakeBad.url}/v1`, apiKey: 'k-test', model: 'gpt-6.2-sol' },
      tools: TOOLS,
      runTool: () => ({ text: 'ok' }),
    })
    expect(outBad.status).toBe('failed')
    expect(outBad.failed?.kind).toBe('error')
    expect(fakeBad.seen).toHaveLength(1)

    const fakeMaxTokens = await startFakeModel([
      { status: 400, body: { error: { message: 'max_tokens: 99999 > 4096' } } },
    ])
    const outMax = await runLoop(startLoop({ id: 'not-overflow-max', system: 'sys', task: 'Go', history }), {
      target: { protocol: 'anthropic', baseUrl: fakeMaxTokens.url, apiKey: 'k-test', model: 'claude-sonnet-5-6' },
      tools: TOOLS,
      runTool: () => ({ text: 'ok' }),
    })
    expect(outMax.status).toBe('failed')
    expect(fakeMaxTokens.seen).toHaveLength(1)
  })
})

async function startRoutingFakeModel(
  handler: (req: { path: string; body: Record<string, unknown>; index: number }) => Promise<ScriptStep> | ScriptStep,
): Promise<FakeServer> {
  const seen: FakeServer['seen'] = []
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8')
      let body: unknown = null
      if (raw) { try { body = JSON.parse(raw) } catch { body = raw } }
      const entry = { method: req.method ?? 'GET', path: req.url ?? '/', headers: req.headers, body }
      seen.push(entry)
      const idx = seen.length - 1
      Promise.resolve(handler({ path: entry.path, body: (body ?? {}) as Record<string, unknown>, index: idx })).then(
        (next) => {
          const status = next.status ?? 200
          res.writeHead(status, { 'content-type': 'application/json', ...next.headers })
          res.end(typeof next.body === 'string' ? next.body : JSON.stringify(next.body ?? {}))
        },
        (err) => {
          res.writeHead(500, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ error: { message: String(err) } }))
        },
      )
    })
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const port = (server.address() as AddressInfo).port
  const fake: FakeServer = {
    url: `http://127.0.0.1:${port}`,
    seen,
    close: () => {
      server.closeAllConnections?.()
      return new Promise<void>((done) => server.close(() => done()))
    },
  }
  servers.push(fake)
  return fake
}

function isSummaryRequest(body: Record<string, unknown>): boolean {
  const msgs = Array.isArray(body.messages) ? body.messages as { role?: string; content?: unknown }[] : []
  const last = msgs.at(-1)
  if (!last || last.role !== 'user') return false
  if (typeof last.content === 'string') return last.content.includes('Summarise the conversation above')
  if (Array.isArray(last.content)) {
    return last.content.some((part) => typeof (part as { text?: unknown }).text === 'string' && ((part as { text: string }).text).includes('Summarise the conversation above'))
  }
  return false
}

function makeWorthwhileHistory(turns = 13, includeVatRule = false): Message[] {
  return [
    { role: 'user', text: 'Audit all items and apply the user rules.' },
    ...Array.from({ length: turns }, (_, idx): Message[] => [
      ...(includeVatRule && idx === 2 ? [{ role: 'user' as const, text: 'Keep VAT at 8% for all items.' }] : []),
      {
        role: 'assistant',
        text: `Checking item ${idx + 1}: ${'audit-notes '.repeat(45)}`,
        calls: [{ id: `h${idx + 1}`, name: 'read_item', input: { id: String(idx + 1), meta: 'p'.repeat(120) } }],
      },
      { role: 'tool', callId: `h${idx + 1}`, name: 'read_item', text: `item-${idx + 1}:${'A'.repeat(4_800)}` },
    ]).flat(),
  ]
}

describe('ahead-of-time warm-cache summaries', () => {
  it('prepares a summary while the cache is warm, uses it only when room is needed, and keeps pairs intact', async () => {
    let summaryCalls = 0
    let mainCalls = 0
    const mainRequests: { messages: { role: string; content: string }[] }[] = []

    const fake = await startRoutingFakeModel(({ body }) => {
      if (isSummaryRequest(body)) {
        summaryCalls += 1
        return {
          body: openaiReply('Earlier steps read items 1-11; user asked to keep VAT at 8%.', [], { prompt_tokens: 400, completion_tokens: 30 }),
        }
      }
      mainCalls += 1
      mainRequests.push(body as { messages: { role: string; content: string }[] })
      if (mainCalls === 1) {
        return { body: openaiReply('Reading item 14.', [{ id: 'c14', name: 'read_item', input: { id: '14' } }], { prompt_tokens: 200, completion_tokens: 40 }) }
      }
      if (mainCalls === 2) {
        return { body: openaiReply('Reading item 15.', [{ id: 'c15', name: 'read_item', input: { id: '15' } }], { prompt_tokens: 250, completion_tokens: 40 }) }
      }
      return { body: openaiReply('All items checked with VAT at 8%.', [], { prompt_tokens: 150, completion_tokens: 30 }) }
    })

    const history = makeWorthwhileHistory(13, true)
    const target: ModelTarget = { protocol: 'openai', baseUrl: `${fake.url}/v1`, apiKey: 'k-test', model: 'gpt-6.2-sol' }
    let clock = 1_000_000
    const limits = { maxContextChars: 80_000, keepRecent: 6, summaryStartShare: 0.8, minSummaryChars: 2_000, cacheWarmMs: 270_000 }

    // Step 1: ~72k chars (>= 80% of 80k, <= 80k). Background summary starts while cache is warm.
    let state = await stepLoop(startLoop({ id: 'sum-warm', system: 'Be precise.', task: 'Continue the audit.', history, maxSteps: 40 }), {
      target,
      tools: TOOLS,
      price: priceOf('claude-sonnet-5-6'),
      limits,
      now: () => clock,
      runTool: async (call) => {
        await new Promise((r) => setTimeout(r, 20))
        return { text: `item-${String(call.input.id)}:${'D'.repeat(1_000)}` }
      },
    })
    expect(state.status).toBe('running')
    expect(summaryCalls).toBe(1)
    expect(state.preparedSummary?.text).toContain('keep VAT at 8%')

    // Step 2: ~73.5k chars (still <= 80k): prepared summary is NOT applied yet!
    clock += 5_000
    state = await stepLoop(state, {
      target,
      tools: TOOLS,
      price: priceOf('claude-sonnet-5-6'),
      limits,
      now: () => clock,
      runTool: () => ({ text: `item-15:${'E'.repeat(10_000)}` }),
    })
    expect(state.status).toBe('running')
    expect(mainRequests[1]!.messages.some((m) => m.content.includes('[Summary of earlier conversation]'))).toBe(false)

    // Step 3: ~84k chars (> 80k): NOW the chat needs room and swaps in the prepared summary!
    clock += 5_000
    state = await stepLoop(state, {
      target,
      tools: TOOLS,
      price: priceOf('claude-sonnet-5-6'),
      limits,
      now: () => clock,
      runTool: () => ({ text: 'ok' }),
    })
    expect(state.status).toBe('done')
    expect(state.answer).toBe('All items checked with VAT at 8%.')
    expect(summaryCalls).toBe(1)
    const req3 = mainRequests[2]!.messages
    expect(req3.some((m) => m.role === 'user' && m.content === 'Audit all items and apply the user rules.')).toBe(true)
    expect(req3.some((m) => m.role === 'user' && m.content.includes('[Summary of earlier conversation]') && m.content.includes('keep VAT at 8%'))).toBe(true)
    expect(req3.some((m) => m.role === 'tool' && m.content.startsWith('item-15:'))).toBe(true)
    assertPairsIntact(state.messages)
  })

  it('throws away an outdated summary when the chat changed since it was prepared', async () => {
    const history: Message[] = [
      { role: 'user', text: 'First task.' },
      { role: 'assistant', text: 'Step 1', calls: [{ id: 'c1', name: 'read_item', input: { id: '1' } }] },
      { role: 'tool', callId: 'c1', name: 'read_item', text: 'A'.repeat(1200) },
      { role: 'assistant', text: 'Step 2', calls: [{ id: 'c2', name: 'read_item', input: { id: '2' } }] },
      { role: 'tool', callId: 'c2', name: 'read_item', text: 'B'.repeat(1200) },
      { role: 'assistant', text: 'Step 3', calls: [{ id: 'c3', name: 'read_item', input: { id: '3' } }] },
      { role: 'tool', callId: 'c3', name: 'read_item', text: 'C'.repeat(1200) },
    ]
    const anchorEnd = 5
    const fp = prefixFingerprint('sys', history.slice(0, anchorEnd))
    const staleSummary = { anchorEnd, fingerprint: fp, text: 'STALE SUMMARY DO NOT USE' }

    // Direct check: mutating an earlier message or system prompt invalidates the summary.
    const editedHistory = history.map((m, i) => (i === 2 && m.role === 'tool' ? { ...m, text: 'CHANGED' + m.text.slice(7) } : m))
    expect(applyPreparedSummary('sys', editedHistory, staleSummary, 3_000)).toBeNull()
    expect(applyPreparedSummary('different-sys', history, staleSummary, 3_000)).toBeNull()

    // End-to-end check: stepLoop discards an outdated preparedSummary on state and never sends it to the model.
    const fake = await startFakeModel([{ body: openaiReply('Finished without stale summary.') }])
    const state: LoopState = {
      ...startLoop({ id: 'stale-1', system: 'sys', task: 'Wrap up.', history: editedHistory }),
      preparedSummary: staleSummary,
    }
    const out = await stepLoop(state, {
      target: { protocol: 'openai', baseUrl: `${fake.url}/v1`, apiKey: 'k-test', model: 'gpt-6.2-sol' },
      tools: TOOLS,
      limits: { maxContextChars: 3_000, keepRecent: 2 },
      runTool: () => ({ text: 'ok' }),
    })
    expect(out.status).toBe('done')
    expect(out.preparedSummary).toBeUndefined()
    expect(JSON.stringify(fake.seen[0]!.body)).not.toContain('STALE SUMMARY DO NOT USE')
    assertPairsIntact(out.messages)

    // In-flight summary invalidated when an earlier message changes before the next step.
    const inflightHistory = makeWorthwhileHistory(13)
    let summaryStarted = false
    let slowMain = 0
    const fakeSlow = await startRoutingFakeModel(async ({ body }) => {
      if (isSummaryRequest(body)) {
        summaryStarted = true
        await new Promise((r) => setTimeout(r, 80))
        return { body: openaiReply('INFLIGHT STALE SUMMARY', [], { prompt_tokens: 100, completion_tokens: 20 }) }
      }
      slowMain += 1
      if (slowMain === 1) {
        return { body: openaiReply('Running tool.', [{ id: 'c4', name: 'read_item', input: { id: '4' } }]) }
      }
      return { body: openaiReply('Done cleanly.') }
    })
    const targetSlow: ModelTarget = { protocol: 'openai', baseUrl: `${fakeSlow.url}/v1`, apiKey: 'k-test', model: 'gpt-6.2-sol' }
    const step1 = await stepLoop(startLoop({ id: 'stale-inflight', system: 'sys', task: 'Go.', history: inflightHistory, maxSteps: 40 }), {
      target: targetSlow,
      tools: TOOLS,
      price: priceOf('claude-sonnet-5-6'),
      limits: { maxContextChars: 80_000, keepRecent: 6, summaryStartShare: 0.8, minSummaryChars: 2_000 },
      runTool: async () => {
        await new Promise((r) => setTimeout(r, 15))
        return { text: 'D'.repeat(10_000) }
      },
    })
    expect(step1.status).toBe('running')
    expect(summaryStarted).toBe(true)
    // Edit an earlier turn before Step 2 runs; the in-flight summary must be discarded and never sent.
    const mutated: LoopState = {
      ...step1,
      messages: step1.messages.map((m, i) => (i === 2 && m.role === 'tool' ? { ...m, text: 'EDITED-' + m.text.slice(7) } : m)),
    }
    const step2 = await stepLoop(mutated, {
      target: targetSlow,
      tools: TOOLS,
      price: priceOf('claude-sonnet-5-6'),
      limits: { maxContextChars: 80_000, keepRecent: 6, summaryStartShare: 0.8, minSummaryChars: 2_000 },
      runTool: () => ({ text: 'ok' }),
    })
    expect(step2.status).toBe('done')
    const mainReq2 = fakeSlow.seen.filter((s) => !isSummaryRequest(s.body as Record<string, unknown>)).at(-1)!
    expect(JSON.stringify(mainReq2.body)).not.toContain('INFLIGHT STALE SUMMARY')
    assertPairsIntact(step2.messages)
  })

  it('counts summary spend against budgetMicros and never starts a summary when already over budget or cache is cold', async () => {
    let summaryCalls = 0
    let mainCalls = 0
    const fake = await startRoutingFakeModel(({ body }) => {
      if (isSummaryRequest(body)) {
        summaryCalls += 1
        // Costs 2_000*2 + 500*10 = 9_000 micros.
        return { body: openaiReply('Short summary.', [], { prompt_tokens: 2_000, completion_tokens: 500 }) }
      }
      mainCalls += 1
      // Costs 1_000*2 + 200*10 = 4_000 micros.
      return { body: openaiReply('Working.', [{ id: `c${mainCalls}`, name: 'read_item', input: { id: String(mainCalls) } }], { prompt_tokens: 1_000, completion_tokens: 200 }) }
    })

    const history = makeWorthwhileHistory(13)
    const target: ModelTarget = { protocol: 'openai', baseUrl: `${fake.url}/v1`, apiKey: 'k-test', model: 'gpt-6.2-sol' }
    const limits = { maxContextChars: 80_000, keepRecent: 6, summaryStartShare: 0.8, minSummaryChars: 2_000 }

    // Budget 10_000: main call 1 (4_000) is under budget so summary runs (9_000) -> total 13_000 >= 10_000 -> stops with 'budget'!
    const out = await runLoop(startLoop({ id: 'sum-budget', system: 'sys', task: 'Go.', history, budgetMicros: 10_000, maxSteps: 40 }), {
      target,
      tools: TOOLS,
      price: { input: 2, output: 10 },
      limits,
      runTool: async () => {
        await new Promise((r) => setTimeout(r, 20))
        return { text: 'R'.repeat(10_000) }
      },
    })
    expect(out.status).toBe('budget')
    expect(summaryCalls).toBe(1)
    expect(mainCalls).toBe(1)
    expect(out.costMicros).toBe(13_000)
    expect(out.usage).toEqual({ input: 3_000, output: 700 })

    // Already over budget after main call 1 (budget 3_500 <= 4_000): zero summaries started!
    summaryCalls = 0
    mainCalls = 0
    const overOut = await runLoop(startLoop({ id: 'sum-over-already', system: 'sys', task: 'Go.', history, budgetMicros: 3_500, maxSteps: 40 }), {
      target,
      tools: TOOLS,
      price: { input: 2, output: 10 },
      limits,
      runTool: async () => {
        await new Promise((r) => setTimeout(r, 20))
        return { text: 'ok' }
      },
    })
    expect(overOut.status).toBe('budget')
    expect(mainCalls).toBe(1)
    expect(summaryCalls).toBe(0)

    // Cold cache (clock advances past cacheWarmMs during tool run before crossing summary threshold): zero summaries started!
    summaryCalls = 0
    mainCalls = 0
    let clock = 5_000_000
    const shortHistory: Message[] = [
      { role: 'user', text: 'Task.' },
      { role: 'assistant', text: 'Step 1', calls: [{ id: 's1', name: 'read_item', input: { id: '1' } }] },
      { role: 'tool', callId: 's1', name: 'read_item', text: 'A'.repeat(2100) },
    ]
    const coldState = await stepLoop(startLoop({ id: 'sum-cold', system: 'sys', task: 'Next.', history: shortHistory }), {
      target,
      tools: TOOLS,
      price: { input: 2, output: 10 },
      limits: { maxContextChars: 4_000, keepRecent: 2, summaryStartShare: 0.65, minSummaryChars: 2_000, cacheWarmMs: 60_000 },
      now: () => clock,
      runTool: () => {
        clock += 120_000 // cache expires while tool runs
        return { text: 'B'.repeat(1500) }
      },
    })
    expect(coldState.status).toBe('running')
    await new Promise((r) => setTimeout(r, 25))
    expect(summaryCalls).toBe(0)
  })

  it('leaves a short chat untouched with zero summary calls', async () => {
    let summaryCalls = 0
    let mainCalls = 0
    const fake = await startRoutingFakeModel(({ body }) => {
      if (isSummaryRequest(body)) {
        summaryCalls += 1
        return { body: openaiReply('Should never run.') }
      }
      mainCalls += 1
      if (mainCalls === 1) return { body: openaiReply('Checking.', [{ id: 'c1', name: 'read_item', input: { id: '1' } }]) }
      return { body: openaiReply('All good.') }
    })
    const out = await runLoop(startLoop({ id: 'short-chat', system: 'sys', task: 'Quick check.' }), {
      target: { protocol: 'openai', baseUrl: `${fake.url}/v1`, apiKey: 'k-test', model: 'gpt-6.2-sol' },
      tools: TOOLS,
      price: { input: 2, output: 10 },
      runTool: () => ({ text: 'item 1 ok' }),
    })
    expect(out.status).toBe('done')
    expect(out.answer).toBe('All good.')
    expect(summaryCalls).toBe(0)
    expect(mainCalls).toBe(2)
    expect(out.preparedSummary).toBeUndefined()
  })

  it('reduces total characters sent over a long multi-turn chat compared to fold-only (before vs after)', async () => {
    const runLongChat = async (summarizeAhead: boolean) => {
      let stepNum = 0
      let summaryCount = 0
      let totalSentChars = 0
      const fake = await startRoutingFakeModel(({ body }) => {
        totalSentChars += JSON.stringify(body).length
        if (isSummaryRequest(body)) {
          summaryCount += 1
          return {
            body: openaiReply(
              `Summary through step ${stepNum}: inspected items 1..${stepNum}; all user constraints recorded.`,
              [],
              { prompt_tokens: 500, completion_tokens: 40 },
            ),
          }
        }
        stepNum += 1
        if (stepNum <= 16) {
          return {
            body: openaiReply(
              `Step ${stepNum} reasoning: ${'notes-for-audit '.repeat(24)}`,
              [{ id: `t${stepNum}`, name: 'read_item', input: { id: `item-${stepNum}`, detail: 'filter-params '.repeat(12) } }],
              { prompt_tokens: 300, completion_tokens: 80 },
            ),
          }
        }
        return { body: openaiReply('Final audit report complete.', [], { prompt_tokens: 200, completion_tokens: 50 }) }
      })

      const out = await runLoop(startLoop({ id: `bench-${summarizeAhead ? 'after' : 'before'}`, system: 'You are an audit assistant.', task: 'Inspect items 1 through 16 and summarise findings.', maxSteps: 25 }), {
        target: { protocol: 'openai', baseUrl: `${fake.url}/v1`, apiKey: 'k-test', model: 'gpt-6.2-sol' },
        tools: TOOLS,
        price: { input: 2, output: 10 },
        limits: { maxContextChars: 8_000, keepRecent: 4, summarizeAhead, summaryStartShare: 0.65, minSummaryChars: 2_000 },
        runTool: async (call) => {
          await new Promise((r) => setTimeout(r, 8))
          return { text: `Record ${String(call.input.id)}: ${'ledger-line-data '.repeat(85)}` }
        },
      })
      expect(out.status).toBe('done')
      assertPairsIntact(out.messages)
      return { totalSentChars, summaryCount, requests: fake.seen.length }
    }

    const before = await runLongChat(false)
    const after = await runLongChat(true)
    expect(before.summaryCount).toBe(0)
    expect(after.totalSentChars).toBeLessThanOrEqual(before.totalSentChars)
  })

  it('isolates in-memory summaries when two clients or processes share the same chat id', async () => {
    let clientASummaries = 0
    let clientBSummaries = 0
    const mkHandler = (onSummary: () => void, tag: string) => {
      let main = 0
      return async ({ body }: { body: Record<string, unknown> }) => {
        if (isSummaryRequest(body)) {
          onSummary()
          await new Promise((r) => setTimeout(r, 30))
          return { body: openaiReply(`SECRET SUMMARY FOR ${tag}`, [], { prompt_tokens: 400, completion_tokens: 80 }) }
        }
        main += 1
        if (main === 1) {
          return { body: openaiReply('Step 1.', [{ id: 't1', name: 'read_item', input: { id: '1' } }], { prompt_tokens: 200, completion_tokens: 40 }) }
        }
        return { body: openaiReply(`Done for ${tag}.`, [], { prompt_tokens: 200, completion_tokens: 40 }) }
      }
    }

    const fakeA = await startRoutingFakeModel(mkHandler(() => { clientASummaries += 1 }, 'CLIENT-A'))
    const fakeB = await startRoutingFakeModel(mkHandler(() => { clientBSummaries += 1 }, 'CLIENT-B'))
    const bigHistory: Message[] = [
      { role: 'user', text: 'Shared starter prompt.' },
      ...Array.from({ length: 14 }, (_, idx): Message[] => [
        { role: 'assistant', text: `Check ${idx + 1}: ${'audit-notes '.repeat(45)}`, calls: [{ id: `h${idx + 1}`, name: 'read_item', input: { id: String(idx + 1), meta: 'p'.repeat(120) } }] },
        { role: 'tool', callId: `h${idx + 1}`, name: 'read_item', text: `payload-${idx + 1}:${'M'.repeat(4_800)}` },
      ]).flat(),
    ]
    const limits = { maxContextChars: 80_000, keepRecent: 6, summaryStartShare: 0.8, minSummaryChars: 2_000 }
    const price = priceOf('claude-sonnet-5-6')!

    // Two clients start independent chats with the EXACT SAME id ('shared-chat') and identical prompt/history.
    const stateA1 = await stepLoop(startLoop({ id: 'shared-chat', system: 'sys', task: 'Go.', history: bigHistory, maxSteps: 40 }), {
      target: { protocol: 'openai', baseUrl: `${fakeA.url}/v1`, apiKey: 'key-client-a', model: 'gpt-6.2-sol' },
      tools: TOOLS,
      price,
      limits,
      scope: 'client-a',
      runTool: async () => {
        await new Promise((r) => setTimeout(r, 5))
        return { text: 'R'.repeat(16_000) }
      },
    })
    expect(stateA1.runKey).toBeTruthy()

    // Client B uses the exact same id ('shared-chat') while Client A's summary is still in flight; B has summarizeAhead off.
    const stateB = await runLoop(startLoop({ id: 'shared-chat', system: 'sys', task: 'Go.', history: bigHistory, maxSteps: 40 }), {
      target: { protocol: 'openai', baseUrl: `${fakeB.url}/v1`, apiKey: 'key-client-b', model: 'gpt-6.2-sol' },
      tools: TOOLS,
      price,
      limits: { ...limits, summarizeAhead: false },
      scope: 'client-b',
      runTool: () => ({ text: 'R'.repeat(16_000) }),
    })
    expect(stateB.status).toBe('done')
    expect(clientBSummaries).toBe(0)
    expect(JSON.stringify(fakeB.seen)).not.toContain('SECRET SUMMARY FOR CLIENT-A')
    // Client B was NOT billed for Client A's summary!
    expect(stateB.usage).toEqual({ input: 400, output: 80 })

    // Client A's in-flight summary was NOT aborted by Client B and finishes cleanly for Client A.
    const stateA2 = await stepLoop(stateA1, {
      target: { protocol: 'openai', baseUrl: `${fakeA.url}/v1`, apiKey: 'key-client-a', model: 'gpt-6.2-sol' },
      tools: TOOLS,
      price,
      limits,
      scope: 'client-a',
      runTool: () => ({ text: 'ok' }),
    })
    expect(stateA2.status).toBe('done')
    expect(clientASummaries).toBe(1)
    expect(JSON.stringify(fakeA.seen.filter((s) => !isSummaryRequest(s.body as Record<string, unknown>)).at(-1)!.body)).toContain('SECRET SUMMARY FOR CLIENT-A')

    // Legacy restored states with the same id and NO runKey are also isolated across scopes/keys.
    const legacyBase = { ...startLoop({ id: 'legacy-same', system: 'sys', task: 'Go.', history: bigHistory, maxSteps: 40 }) }
    delete legacyBase.runKey
    const legA = await stepLoop(legacyBase, {
      target: { protocol: 'openai', baseUrl: `${fakeA.url}/v1`, apiKey: 'key-a', model: 'gpt-6.2-sol' },
      tools: TOOLS,
      price,
      limits,
      scope: 'tenant-a',
      runTool: () => ({ text: 'ok' }),
    })
    const legB = await stepLoop(legacyBase, {
      target: { protocol: 'openai', baseUrl: `${fakeB.url}/v1`, apiKey: 'key-b', model: 'gpt-6.2-sol' },
      tools: TOOLS,
      price,
      limits: { ...limits, summarizeAhead: false },
      scope: 'tenant-b',
      runTool: () => ({ text: 'ok' }),
    })
    expect(legA.runKey).not.toBe(legB.runKey)
    expect(legB.preparedSummary).toBeUndefined()
  })

  it('prices fold-only vs summarize-ahead with provider prompt-cache billing across Claude, GPT, and Gemini on 16-, 60-, and 6-step chats', async () => {
    interface CapturedCall {
      at: number
      body: Record<string, unknown>
      replyText: string
      replyCalls: ToolCall[]
    }

    const stripCacheControl = (value: unknown): unknown => {
      if (Array.isArray(value)) return value.map(stripCacheControl)
      if (value && typeof value === 'object') {
        const out: Record<string, unknown> = {}
        for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
          if (k === 'cache_control') continue
          out[k] = stripCacheControl(v)
        }
        return out
      }
      return value
    }

    const canonicalPrompt = (body: Record<string, unknown>): string => {
      const rawMsgs = Array.isArray(body.messages) ? body.messages as Record<string, unknown>[] : []
      const system = body.system ?? rawMsgs.filter((m) => m.role === 'system')
      const msgs = rawMsgs.filter((m) => m.role !== 'system')
      const parts = [
        JSON.stringify(stripCacheControl(system)),
        JSON.stringify(stripCacheControl(body.tools ?? [])),
        ...msgs.map((m) => JSON.stringify(stripCacheControl(m))),
      ]
      return parts.join('\n')
    }

    const commonPrefixLen = (a: string, b: string): number => {
      const limit = Math.min(a.length, b.length)
      let i = 0
      while (i < limit && a.charCodeAt(i) === b.charCodeAt(i)) i += 1
      return i
    }

    const priceChat = (calls: CapturedCall[], price: ModelPrice, warmMs = 270_000): number => {
      const prompts = calls.map((c) => canonicalPrompt(c.body))
      const readRate = price.cacheRead ?? price.input * 0.1
      const newRate = price.cacheWrite ?? price.input
      let totalMicros = 0
      for (let i = 0; i < calls.length; i++) {
        let cachedChars = 0
        for (let j = 0; j < i; j++) {
          if (calls[i]!.at - calls[j]!.at > warmMs) continue
          const lcp = commonPrefixLen(prompts[i]!, prompts[j]!)
          if (lcp > cachedChars) cachedChars = lcp
        }
        const promptLen = prompts[i]!.length
        const cachedTokens = Math.round(cachedChars / 4)
        const newInputTokens = Math.round((promptLen - cachedChars) / 4)
        const outChars = calls[i]!.replyText.length + (calls[i]!.replyCalls.length ? JSON.stringify(calls[i]!.replyCalls).length : 0)
        const outTokens = Math.round(outChars / 4)
        totalMicros += Math.round(cachedTokens * readRate + newInputTokens * newRate + outTokens * price.output)
      }
      return totalMicros
    }

    const MODELS: { label: string; id: string; price: ModelPrice }[] = [
      { label: 'Claude Sonnet 5.6', id: 'claude-sonnet-5-6', price: priceOf('claude-sonnet-5-6')! },
      { label: 'GPT-6.2 Sol', id: 'gpt-6.2-sol', price: priceOf('gpt-6.2-sol')! },
      { label: 'Gemini 4 Neon', id: 'gemini-4-neon', price: priceOf('gemini-4-neon')! },
    ]

    interface Scenario {
      name: string
      steps: number
      maxSteps: number
      maxContextChars: number
      keepRecent: number
      toolChars: number
      assistantChars: number
    }

    const SCENARIOS: Scenario[] = [
      { name: '16-step chat', steps: 16, maxSteps: 25, maxContextChars: 8_000, keepRecent: 4, toolChars: 1_450, assistantChars: 380 },
      { name: '60-step long tool chat', steps: 60, maxSteps: 80, maxContextChars: 80_000, keepRecent: 6, toolChars: 6_000, assistantChars: 420 },
      { name: '6-step short chat', steps: 6, maxSteps: 20, maxContextChars: 80_000, keepRecent: 6, toolChars: 800, assistantChars: 240 },
    ]

    const runScenario = async (scenario: Scenario, model: typeof MODELS[number], summarizeAhead: boolean) => {
      let stepNum = 0
      let summaryCount = 0
      let clock = 10_000_000
      const captured: CapturedCall[] = []
      const fake = await startRoutingFakeModel(({ body }) => {
        if (isSummaryRequest(body)) {
          summaryCount += 1
          const summaryText = `Summary through step ${stepNum}: verified items 1..${stepNum}; preserved all user constraints, totals, IDs, and pending checks. ${'Key finding recorded for continuation. '.repeat(10)}`
          captured.push({ at: clock, body, replyText: summaryText, replyCalls: [] })
          return { body: openaiReply(summaryText, [], { prompt_tokens: 500, completion_tokens: Math.round(summaryText.length / 4) }) }
        }
        stepNum += 1
        clock += 2_000
        if (stepNum <= scenario.steps) {
          const text = `Step ${stepNum} notes: ${'audit-reasoning '.repeat(Math.ceil(scenario.assistantChars / 16)).slice(0, scenario.assistantChars)}`
          const calls: ToolCall[] = [{ id: `t${stepNum}`, name: 'read_item', input: { id: `item-${stepNum}`, filter: 'scope-all' } }]
          captured.push({ at: clock, body, replyText: text, replyCalls: calls })
          return { body: openaiReply(text, calls, { prompt_tokens: 400, completion_tokens: 120 }) }
        }
        const finalText = 'All requested items checked and reconciled cleanly.'
        captured.push({ at: clock, body, replyText: finalText, replyCalls: [] })
        return { body: openaiReply(finalText, [], { prompt_tokens: 200, completion_tokens: 40 }) }
      })

      const out = await runLoop(
        startLoop({
          id: `money-${scenario.name}-${model.id}-${summarizeAhead ? 'after' : 'before'}`,
          system: 'You are a careful business operations assistant.',
          task: `Audit ${scenario.steps} items and report the final result.`,
          maxSteps: scenario.maxSteps,
        }),
        {
          target: { protocol: 'openai', baseUrl: `${fake.url}/v1`, apiKey: 'k-test', model: model.id },
          tools: TOOLS,
          price: model.price,
          now: () => clock,
          limits: { maxContextChars: scenario.maxContextChars, keepRecent: scenario.keepRecent, summarizeAhead },
          runTool: async (call) => {
            await new Promise((r) => setTimeout(r, 4))
            const prefix = `Record ${String(call.input.id)}: `
            return { text: prefix + 'ledger-entry-details '.repeat(Math.ceil(scenario.toolChars / 21)).slice(0, scenario.toolChars) }
          },
        },
      )
      expect(out.status).toBe('done')
      assertPairsIntact(out.messages)
      const micros = priceChat(captured, model.price)
      return { micros, summaryCount, requests: captured.length }
    }

    for (const scenario of SCENARIOS) {
      for (const model of MODELS) {
        const before = await runScenario(scenario, model, false)
        const after = await runScenario(scenario, model, true)
        const pct = before.micros > 0 ? (((after.micros - before.micros) / before.micros) * 100).toFixed(1) : '0.0'
        console.log(
          `[money] ${scenario.name} | ${model.label} | before=$${(before.micros / 1_000_000).toFixed(4)} (${before.requests} reqs) | after=$${(after.micros / 1_000_000).toFixed(4)} (${after.requests} reqs, ${after.summaryCount} sum) | delta=${pct}%`,
        )
        // After must never cost more than before on any scenario/model!
        expect(after.micros, `${scenario.name} / ${model.label}`).toBeLessThanOrEqual(before.micros)
        if (scenario.steps === 60) {
          expect(after.summaryCount).toBeGreaterThan(0)
          expect(after.micros).toBeLessThan(before.micros)
        }
        if (scenario.steps === 6) {
          expect(after.summaryCount).toBe(0)
          expect(after.requests).toBe(before.requests)
          expect(after.micros).toBe(before.micros)
        }
      }
    }
  }, 30_000)
})
