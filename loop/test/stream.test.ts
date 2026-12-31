// What a service streams comes to the very reply it sends when it does not stream, its words are told as they come, and an answer that breaks off never passes for a whole one.
import { describe, expect, it } from 'vitest'
import { callModel, type ModelTarget } from '../index.ts'

type Sent = { stream?: boolean; stream_options?: { include_usage: boolean } }
const target = (protocol: ModelTarget['protocol']): ModelTarget => ({ protocol, baseUrl: 'http://model.test', apiKey: 'tok-pretend', model: 'm' })
const event = (one: object) => `event: x\ndata: ${JSON.stringify(one)}\n\n`
/** Sends each piece by itself; `breaks` cuts the line after the last one. */
const stream = (pieces: string[], breaks = false) => new Response(new ReadableStream({ async start(to) { for (const one of pieces) { to.enqueue(new TextEncoder().encode(one)); await new Promise((go) => setTimeout(go, 0)) } if (breaks) to.error(new Error('gone')); else to.close() } }), { headers: { 'content-type': 'text/event-stream; charset=utf-8' } })
const service = (...answers: (() => Response)[]) => { const seen: Sent[] = []; return { seen, fetch: (async (_url: unknown, how: RequestInit) => { seen.push(JSON.parse(String(how.body)) as Sent); const next = answers.length > 1 ? answers.shift()! : answers[0]!; return next() }) as typeof fetch } }
const ask = async (protocol: ModelTarget['protocol'], ...answers: (() => Response)[]) => { const told: string[] = [], one = service(...answers); const reply = await callModel(target(protocol), { messages: [{ role: 'user', text: 'hi' }] }, { fetch: one.fetch, sleep: async () => {}, onText: (more) => told.push(more) }).then((is) => ({ is }), (error: Error & { kind?: string }) => ({ error })); return { ...reply, told, seen: one.seen } as { is?: Awaited<ReturnType<typeof callModel>>; error?: Error & { kind?: string }; told: string[]; seen: Sent[] } }

const claude = [
  event({ type: 'message_start', message: { usage: { input_tokens: 100, cache_read_input_tokens: 7, output_tokens: 1 } } }), event({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }),
  event({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Bốn khách ' } }), event({ type: 'ping' }), event({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'còn nợ.' } }), event({ type: 'content_block_stop', index: 0 }),
]
const claudeEnd = (reason: string) => [event({ type: 'message_delta', delta: { stop_reason: reason }, usage: { output_tokens: 40 } }), event({ type: 'message_stop' })]
const chunk = (delta: object, finish: string | null = null) => `data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`

describe('a streamed answer', () => {
  it('Anthropic: the words as they come, then the whole reply with its count', async () => {
    const { is, told, seen } = await ask('anthropic', () => stream([...claude, ...claudeEnd('end_turn')]))
    expect(told).toEqual(['Bốn khách ', 'còn nợ.']); expect(is).toEqual({ text: 'Bốn khách còn nợ.', calls: [], usage: { input: 100, output: 40, cacheRead: 7 }, stop: 'end' }); expect(seen[0]!.stream).toBe(true)
  })
  it('Anthropic: a tool is called with what was streamed for it', async () => {
    const { is, told } = await ask('anthropic', () => stream([event({ type: 'message_start', message: { usage: { input_tokens: 5 } } }), event({ type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 't1', name: 'rows', input: {} } }), event({ type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{"table":' } }), event({ type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '"Goods"}' } }), ...claudeEnd('tool_use')]))
    expect(is).toMatchObject({ calls: [{ id: 't1', name: 'rows', input: { table: 'Goods' } }], stop: 'tools', text: '' }); expect(told).toEqual([])
  })
  it('OpenAI: words, two tools at once and the count, which comes last', async () => {
    const words = await ask('openai', () => stream([chunk({ role: 'assistant', content: '' }), chunk({ content: 'Four ' }), chunk({ content: 'owe.' }), chunk({}, 'stop'), `data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 9, completion_tokens: 3 } })}\n\n`, 'data: [DONE]\n\n']))
    expect(words.told).toEqual(['Four ', 'owe.']); expect(words.is).toEqual({ text: 'Four owe.', calls: [], usage: { input: 9, output: 3 }, stop: 'end' }); expect(words.seen[0]!.stream_options).toEqual({ include_usage: true })
    const tools = await ask('openai', () => stream([chunk({ tool_calls: [{ index: 0, id: 'a', function: { name: 'rows', arguments: '{"table"' } }] }), chunk({ tool_calls: [{ index: 1, id: 'b', function: { name: 'find', arguments: '{}' } }] }), chunk({ tool_calls: [{ index: 0, function: { arguments: ':"Goods"}' } }] }), chunk({}, 'tool_calls')]))
    expect(tools.is!.calls).toEqual([{ id: 'a', name: 'rows', input: { table: 'Goods' } }, { id: 'b', name: 'find', input: {} }])
  })
  it('a letter and an event cut anywhere come through whole', async () => {
    const all = new TextEncoder().encode([...claude, ...claudeEnd('end_turn')].join('')), bytes = () => new Response(new ReadableStream({ start(to) { for (let at = 0; at < all.length; at += 7) to.enqueue(all.slice(at, at + 7)); to.close() } }), { headers: { 'content-type': 'text/event-stream' } })
    expect((await ask('anthropic', bytes)).is!.text).toBe('Bốn khách còn nợ.')
  })
  it('broken off before a word: asked again. After one: said to be broken, and never begun anew', async () => {
    const again = await ask('anthropic', () => stream(claude.slice(0, 2), true), () => stream([...claude, ...claudeEnd('end_turn')])); expect(again.is!.text).toBe('Bốn khách còn nợ.'); expect(again.told).toHaveLength(2)
    for (const cut of [() => stream(claude, true), () => stream(claude), () => stream([...claude, event({ type: 'error', error: { message: 'Overloaded' } })])]) { const { is, error, seen, told } = await ask('anthropic', cut); expect(is).toBeUndefined(); expect(error!.message).toMatch(/broke off/); expect(seen).toHaveLength(1); expect(told).toHaveLength(2) }
    expect((await ask('openai', () => stream([chunk({ content: 'Four ' })]))).error!.message).toMatch(/broke off/)
  })
  it('a service that cannot stream is asked the plain way, and one that answers whole is read whole', async () => {
    const whole = () => new Response(JSON.stringify({ choices: [{ message: { content: 'Four owe.' }, finish_reason: 'stop' }], usage: { prompt_tokens: 9, completion_tokens: 3 } }), { headers: { 'content-type': 'application/json' } })
    const plain = await ask('openai', () => new Response(JSON.stringify({ error: { message: 'stream is not supported' } }), { status: 400 }), whole); expect(plain.is!.text).toBe('Four owe.'); expect(plain.seen.map((one) => !!one.stream)).toEqual([true, false])
    expect((await ask('openai', whole)).is!.text).toBe('Four owe.')
  })
})
