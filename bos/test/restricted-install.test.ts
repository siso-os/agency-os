// Restricted installs (LOCAL_ONLY=1 / ZERO_EGRESS=1): the one managed local model is admitted at its pinned loopback address only,
// runs at a zero local tariff in any house money without a USD rate or an outside price list, every other model address fails closed
// under ZERO_EGRESS=1, the default SSRF guard is unchanged, and no WebRTC peer line is opened where none may be. The server's own API
// saves that one address and refuses the rest, and a browser call reads the server's peer rules and makes no connection. Synthetic data only.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Between, Change, Held, House, Ice, Person, Rule, Table, Word } from '../workspace/src/base/model.ts'
import { serverSource } from '../workspace/src/base/server.ts'
import { giveJob } from '../workspace/src/agents/jobs.ts'
import { MAY } from '../workspace/src/apps/names.ts'
import { hands } from '../workspace/src/hands/mcp.ts'
import type { Live } from '../workspace/src/live/live.ts'
import { openDoor } from '../workspace/src/masks/door.ts'
import { guardInstallModelAddress, guardModelAddress, openAtWork, type RpcReply } from '../workspace/src/server/at-work.ts'
import { EgressBlockedError, isWebRtcDisabled, resolveServerIce, serverPeerPolicy, zeroEgressFetch, zeroEgressReach, type EnvReader } from '../workspace/src/server/egress.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { LOCAL_TARIFF, isAllowedManagedLocalUrl, isManagedLocalTarget, localModelFetch, parseLocalModelUrl, resolveManagedLocalModel } from '../workspace/src/server/local-model.ts'
import { NotThere, type Post, type Reach } from '../workspace/src/server/reach.ts'
import { makeKeys, readLine, send } from '../workspace/src/server/push.ts'
import { openSeal } from '../workspace/src/server/seal.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { openWatch, OUTSIDE } from '../workspace/src/server/watch.ts'
import { openVault, type Values } from '../workspace/src/server/vault.ts'
import { Call, iceConfigOf, peerPolicyOf } from '../workspace/src/voice/call.ts'
import { Peer, PeerLockedError, assertPeerAllowed, isPeerAllowed, peerLockOf, type PeerHears } from '../workspace/src/voice/peer.ts'

// Every outside price lookup is counted, so "never called" is observed rather than assumed.
const priced = vi.hoisted(() => ({ calls: 0 }))
// So is every ask for the outside model list: its answers are kept for a while, so a fetch alone would not show it.
const listed = vi.hoisted(() => ({ calls: 0 }))
vi.mock('@siso-blocks/loop', async (importOriginal) => {
  const real = await importOriginal<typeof import('@siso-blocks/loop')>()
  return {
    ...real,
    fetchOpenRouterPrice: (...args: Parameters<typeof real.fetchOpenRouterPrice>) => { priced.calls += 1; return real.fetchOpenRouterPrice(...args) },
    fetchOpenRouterModels: (...args: Parameters<typeof real.fetchOpenRouterModels>) => { listed.calls += 1; return real.fetchOpenRouterModels(...args) },
  }
})

const LOCAL_URL = 'http://127.0.0.1:11434/v1'
const LOCAL_MODEL = 'synthetic-local:7b'
const PIN = 'a'.repeat(64)
const NOW = Date.parse('2026-12-23T11:00:00Z')
const ENV_KEYS = ['ZERO_EGRESS', 'LOCAL_ONLY', 'DISABLE_WEBRTC', 'LOCAL_MODEL_URL', 'LOCAL_MODEL_NAME', 'LOCAL_MODEL_SHA256', 'WATCH_ADDRESS'] as const
const savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]))
const cleanups: (() => Promise<void> | void)[] = []

const reader = (values: Record<string, string>): EnvReader => (name) => values[name]
const MANAGED = { LOCAL_MODEL_URL: LOCAL_URL, LOCAL_MODEL_NAME: LOCAL_MODEL, LOCAL_MODEL_SHA256: PIN, ZERO_EGRESS: '1' }

beforeEach(() => { for (const key of ENV_KEYS) delete process.env[key]; priced.calls = 0; listed.calls = 0 })
afterEach(async () => {
  for (const fn of cleanups.splice(0).reverse()) await fn()
  for (const key of ENV_KEYS) { const was = savedEnv[key]; if (was === undefined) delete process.env[key]; else process.env[key] = was }
  vi.unstubAllGlobals()
})

// ---------- at-work harness (synthetic house, owner and agent) ----------

const TASKS = { id: 'tasks', name: 'Tasks', order: 1, fields: [{ id: 'task', name: 'Task', type: 'text' }] } as unknown as Table
const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', ...part })
const oai = (text: string, tokens = { in: 1200, out: 300 }) => ({
  id: 'c1',
  choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: text } }],
  usage: { prompt_tokens: tokens.in, completion_tokens: tokens.out },
})

interface Seen { url: string; redirect?: RequestRedirect }
/** A fetch that answers like a model and writes down every address it was asked for. Nothing leaves the test. */
function stubFetch(answers: unknown[]) {
  const seen: Seen[] = []
  const way = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    seen.push({ url, ...(init?.redirect ? { redirect: init.redirect } : {}) })
    if (url.endsWith('/models')) return new Response(JSON.stringify({ data: [] }), { status: 200, headers: { 'content-type': 'application/json' } })
    const body = answers.shift() ?? { error: { message: 'No answer left' } }
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
  }) as typeof fetch
  return { way, seen }
}

interface Saved { local?: { origin: string; model: string; sha256?: string }; reportedMinor: number; loop: { usage: { input: number; output: number }; costMicros: number; status: string } }

async function makeEnv(options: {
  env: Record<string, string>
  service: string
  model: string
  values: Values
  house?: Partial<House>
  rates?: unknown[]
  answers?: unknown[]
  guardAddress?: (address: string) => Promise<true | 'address' | 'inside'>
  /** Its way out is the server's own one (`zeroEgressFetch`), as `serve()` hands it on. */
  wrapped?: boolean
}) {
  const folder = mkdtempSync(join(tmpdir(), 'restricted-install-'))
  cleanups.push(() => rmSync(folder, { recursive: true, force: true }))
  const keep = sqliteKeep(folder)
  cleanups.push(() => keep.close())
  const owner = PERSON('ann', { access: 'owner', name: 'Ann' })
  const agent = PERSON('scout', { name: 'Scout', agent: true, mind: { service: options.service, model: options.model, on: true } })
  const start = bare({ name: 'Studio', currency: 'USD', lang: 'en', zone: 'UTC', ...options.house }, owner) as Record<string, unknown>
  const box = new Box(memorySource(), { ...start, person: [owner, agent], table: [TASKS], row: [], job: [], deed: [], rate: options.rates ?? [], room: [], message: [], thread: [], turn: [] } as never)
  box.me = 'ann'
  const models = await openDoor({ keep, box, now: () => NOW })
  const vault = { get: async (id: string): Promise<Values | null> => (id === options.service ? options.values : null) }
  const call = async (who: string, method: string, params: Record<string, unknown>, reads: boolean): Promise<RpcReply> => {
    const req = new Request('http://local/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })
    const { request: plain, lost, told } = await models.agent(who, req, reads || undefined)
    if (lost) return (await lost.json()) as RpcReply
    const prev = box.me, prevApp = box.app
    box.me = who
    if (reads) box.app = { id: 'ask', name: 'Ask', may: MAY.read, reads: true }
    let res: Response
    try { res = await hands(plain, who, box) } finally { box.me = prev; box.app = prevApp }
    return (await (await told(res)).json()) as RpcReply
  }
  const fetched = stubFetch(options.answers ?? [])
  const saves: Saved[] = []
  const guarded: string[] = []
  const atwork = openAtWork({
    box, keep, vault, models,
    rpc: (agentId, method, params = {}) => call(agentId, method, params, false),
    readRpc: (who, _hushed, method, params = {}) => call(who, method, params, true),
    seatOf: async () => box,
    env: reader(options.env),
    fetch: options.wrapped ? zeroEgressFetch(fetched.way, reader(options.env)) : fetched.way,
    now: () => NOW,
    sleep: async () => {},
    guardAddress: async (address) => { guarded.push(address); return options.guardAddress ? options.guardAddress(address) : guardModelAddress(address) },
    onSaved: (record) => { saves.push(JSON.parse(JSON.stringify(record)) as Saved) },
  })
  return { box, atwork, seen: fetched.seen, saves, guarded }
}

const LOCAL_VALUES: Values = { address: LOCAL_URL, key: 'local-stub', protocol: 'openai' }
const USD_RATE = { id: 'r1', currency: 'USD', rate: '25400', per: 'theirs', from: '2026-12-23', by: 'ann', at: NOW }

// ---------- 1. default mode: the SSRF guard is unchanged ----------

describe('1. default mode keeps the SSRF guard exactly as it was', () => {
  it('still refuses loopback, metadata and private model addresses, and lets the open internet in', async () => {
    // Plain http is refused before the host is looked at (pinned by workspace-at-work.test.ts); over https the same loopback is 'inside'.
    expect(await guardModelAddress('http://127.0.0.1:11434/v1')).toBe('address')
    expect(await guardModelAddress('https://127.0.0.1:11434/v1')).toBe('inside')
    expect(await guardModelAddress('https://[::1]:11434/v1')).toBe('inside')
    expect(await guardModelAddress('https://169.254.169.254/latest')).toBe('inside')
    expect(await guardModelAddress('https://192.168.1.50/v1')).toBe('inside')
    expect(await guardModelAddress('https://models.example.test/v1', async () => ['93.184.216.34'])).toBe(true)

    // With nothing set, the install guard is the SSRF guard itself.
    const none = reader({})
    expect(resolveManagedLocalModel(none)).toBeNull()
    expect(resolveManagedLocalModel()).toBeNull()
    expect(await guardInstallModelAddress('http://127.0.0.1:11434/v1', none)).toBe('address')
    expect(await guardInstallModelAddress('https://127.0.0.1:11434/v1', none)).toBe('inside')
    expect(await guardInstallModelAddress('https://127.0.0.1:11434/v1')).toBe('inside')
    expect(await guardInstallModelAddress('https://models.example.test/v1', none, (one) => guardModelAddress(one, async () => ['93.184.216.34']))).toBe(true)
  })

  it('planted: a local model address alone, without LOCAL_ONLY=1 or ZERO_EGRESS=1, opens nothing', async () => {
    const half = reader({ LOCAL_MODEL_URL: LOCAL_URL })
    expect(resolveManagedLocalModel(half)).toBeNull()
    expect(await guardInstallModelAddress(LOCAL_URL, half)).toBe('address')
    expect(await guardInstallModelAddress('https://127.0.0.1:11434/v1', half)).toBe('inside')
  })
})

// ---------- 2. managed local mode: only the pinned loopback endpoint ----------

describe('2. managed local mode admits the pinned loopback endpoint and nothing else', () => {
  const read = reader(MANAGED)

  it('reads the pinned endpoint, model and digest', () => {
    expect(resolveManagedLocalModel(read)).toEqual({ url: LOCAL_URL, origin: 'http://127.0.0.1:11434', host: '127.0.0.1', port: 11434, path: '/v1', model: LOCAL_MODEL, sha256: PIN, zeroEgress: true })
    expect(resolveManagedLocalModel(reader({ LOCAL_MODEL_URL: 'http://[::1]:8000/', LOCAL_ONLY: '1' }))).toEqual({ url: 'http://[::1]:8000', origin: 'http://[::1]:8000', host: '::1', port: 8000, path: '', zeroEgress: false })
    expect(resolveManagedLocalModel(reader({ ...MANAGED, LOCAL_MODEL_SHA256: `sha256:${'B'.repeat(64)}` }))?.sha256).toBe('b'.repeat(64))
    expect(LOCAL_TARIFF).toEqual({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 })
    expect(Object.isFrozen(LOCAL_TARIFF)).toBe(true)
  })

  it('lets the exact pinned endpoint through and fails closed on every other address, without looking any name up', async () => {
    const fallback = vi.fn(async () => true as const)
    expect(await guardInstallModelAddress(LOCAL_URL, read, fallback)).toBe(true)
    expect(await guardInstallModelAddress(`${LOCAL_URL}/`, read, fallback)).toBe(true)
    const refused = [
      'http://127.0.0.1:8080/v1', // wrong loopback port
      'http://169.254.169.254/latest/meta-data', // cloud metadata
      'http://192.168.1.50:11434/v1', // RFC 1918 LAN
      'http://10.0.0.7:11434/v1',
      'https://api.openai.com/v1', // public cloud
      'https://openrouter.ai/api/v1',
      'http://localhost:11434/v1', // a name, not the literal
      'http://127.1:11434/v1', // short IPv4 the URL parser rewrites
      'http://0x7f000001:11434/v1', // hex IPv4
      'http://[::ffff:127.0.0.1]:11434/v1', // mapped IPv4
      'http://[::1]:11434/v1', // the other loopback, not the pinned one
      'https://127.0.0.1:11434/v1', // another scheme
      'http://user@127.0.0.1:11434/v1', // userinfo
      'http://127.0.0.1:11434@models.example.test/v1', // authority confusion
      'http://127.0.0.1:11434/v2', // outside the pinned base path
      'http://127.0.0.1:11434/v1x',
      'http://127.0.0.1:11434/v1/../admin',
      'http://127.0.0.1:011434/v1', // leading zero port
    ]
    for (const address of refused) expect(await guardInstallModelAddress(address, read, fallback), address).toBe('egress')
    expect(fallback).not.toHaveBeenCalled()
  })

  it('reads only the canonical loopback form, and names why anything else is refused', () => {
    expect(parseLocalModelUrl(LOCAL_URL)).toMatchObject({ ok: true, origin: 'http://127.0.0.1:11434', path: '/v1' })
    expect(parseLocalModelUrl('http://127.0.0.1:80/v1')).toMatchObject({ ok: true, origin: 'http://127.0.0.1:80', port: 80 })
    expect(parseLocalModelUrl('https://127.0.0.1:11434/v1')).toEqual({ ok: false, why: 'scheme' })
    expect(parseLocalModelUrl(42)).toEqual({ ok: false, why: 'scheme' })
    expect(parseLocalModelUrl('http://localhost:11434/v1')).toEqual({ ok: false, why: 'host' })
    expect(parseLocalModelUrl('http://169.254.169.254:80/latest')).toEqual({ ok: false, why: 'host' })
    expect(parseLocalModelUrl('http://127.0.0.1/v1')).toEqual({ ok: false, why: 'port' })
    expect(parseLocalModelUrl('http://127.0.0.1:70000/v1')).toEqual({ ok: false, why: 'port' })
    expect(parseLocalModelUrl('http://127.0.0.1:11434/v1?next=http://169.254.169.254')).toEqual({ ok: false, why: 'path' })
    expect(parseLocalModelUrl('http://127.0.0.1:11434/%2e%2e/admin')).toEqual({ ok: false, why: 'path' })
    expect(parseLocalModelUrl('http://127.0.0.1:11434//v1')).toEqual({ ok: false, why: 'path' })

    const config = resolveManagedLocalModel(read)
    expect(isAllowedManagedLocalUrl(`${LOCAL_URL}/chat/completions`, config)).toBe(true)
    expect(isAllowedManagedLocalUrl(`${LOCAL_URL}/chat/completions`, null)).toBe(false)
    expect(isManagedLocalTarget({ baseUrl: LOCAL_URL, model: LOCAL_MODEL }, config)).toBe(true)
    expect(isManagedLocalTarget({ baseUrl: `${LOCAL_URL}/chat`, model: LOCAL_MODEL }, config)).toBe(false)
    expect(isManagedLocalTarget({ baseUrl: LOCAL_URL, model: 'another-model' }, config)).toBe(false)
  })

  it('planted: one malformed setting turns the local model off instead of widening it', async () => {
    const broken = [
      { ...MANAGED, LOCAL_MODEL_URL: 'http://192.168.1.50:11434/v1' },
      { ...MANAGED, LOCAL_MODEL_URL: 'http://169.254.169.254:80/latest' },
      { ...MANAGED, LOCAL_MODEL_URL: 'http://localhost:11434/v1' },
      { ...MANAGED, LOCAL_MODEL_URL: 'https://api.openai.com/v1' },
      { ...MANAGED, LOCAL_MODEL_SHA256: 'not-a-digest' },
      { ...MANAGED, LOCAL_MODEL_NAME: 'bad name with spaces' },
    ]
    for (const values of broken) {
      const bad = reader(values)
      expect(resolveManagedLocalModel(bad), JSON.stringify(values)).toBeNull()
      expect(await guardInstallModelAddress(values.LOCAL_MODEL_URL, bad)).toBe('egress')
    }
  })

  it('under LOCAL_ONLY=1 without ZERO_EGRESS=1, the pinned endpoint is let in and everything else meets the SSRF guard', async () => {
    const local = reader({ LOCAL_MODEL_URL: LOCAL_URL, LOCAL_ONLY: '1' })
    expect(await guardInstallModelAddress(LOCAL_URL, local)).toBe(true)
    expect(await guardInstallModelAddress('http://127.0.0.1:8080/v1', local)).toBe('address')
    expect(await guardInstallModelAddress('https://127.0.0.1:8080/v1', local)).toBe('inside')
    expect(await guardInstallModelAddress('https://169.254.169.254/latest', local)).toBe('inside')
  })

  it('its fetch reaches the pinned origin only, never follows a redirect, and refuses an answer from elsewhere', async () => {
    const config = resolveManagedLocalModel(read)!
    const calls: Seen[] = []
    const base = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), ...(init?.redirect ? { redirect: init.redirect } : {}) })
      return new Response('{}')
    }) as typeof fetch
    const pinned = localModelFetch(config, base)
    expect((await pinned(`${LOCAL_URL}/chat/completions`, { method: 'POST', redirect: 'follow' })).status).toBe(200)
    expect(calls).toEqual([{ url: `${LOCAL_URL}/chat/completions`, redirect: 'error' }])
    for (const away of ['http://169.254.169.254/latest', 'http://127.0.0.1:8080/v1/chat/completions', 'https://api.openai.com/v1/chat/completions']) {
      await expect(pinned(away)).rejects.toThrow(/Local model refused/)
    }
    expect(calls).toHaveLength(1)

    const hopped = localModelFetch(config, (async () => Object.defineProperty(new Response('{}'), 'redirected', { value: true })) as typeof fetch)
    await expect(hopped(`${LOCAL_URL}/chat/completions`)).rejects.toThrow(/redirect/)
    const elsewhere = localModelFetch(config, (async () => Object.defineProperty(new Response('{}'), 'url', { value: 'http://192.168.1.50:11434/v1/chat/completions' })) as typeof fetch)
    await expect(elsewhere(`${LOCAL_URL}/chat/completions`)).rejects.toThrow(/redirect/)
  })
})

// ---------- 3-5. at-work: zero local tariff, cloud safety, zero egress ----------

describe('3. a VND house with no USD rate runs the managed local model at no cost', () => {
  it('runs a job and a question end to end on the stub loopback model, with no rate, no price lookup and nothing outside', async () => {
    const env = await makeEnv({
      env: MANAGED,
      service: 'ai-custom',
      model: LOCAL_MODEL,
      values: LOCAL_VALUES,
      house: { currency: 'VND', ai: { most: 50_000 } },
      answers: [oai('All tasks are in order.'), oai('There are no tasks yet.', { in: 800, out: 120 })],
    })
    const job = giveJob(env.box, 'scout', 'Check the tasks')
    await env.atwork.look()
    await env.atwork.quiet()

    const done = env.box.one('job', job.id)!
    expect(done.state).toBe('done')
    expect(done.cost).toBe(0)
    expect(done.costUnknown).toBeUndefined()
    expect(done.ask).toBeUndefined()
    expect(env.seen).toEqual([{ url: `${LOCAL_URL}/chat/completions`, redirect: 'error' }])
    expect(env.guarded).toEqual([]) // the pinned endpoint is admitted by the install, not handed to the open-internet guard
    expect(priced.calls).toBe(0)
    const last = env.saves.at(-1)!
    expect(last.local).toEqual({ origin: 'http://127.0.0.1:11434', model: LOCAL_MODEL, sha256: PIN })
    expect(last.reportedMinor).toBe(0)
    expect(last.loop.costMicros).toBe(0)
    expect(last.loop.usage).toMatchObject({ input: 1200, output: 300 })
    expect(env.saves.every((one) => one.local?.origin === 'http://127.0.0.1:11434')).toBe(true)

    const asked = await env.atwork.askBusiness('ann', 'How many tasks are there?')
    expect(asked?.answer).toBe('There are no tasks yet.')
    expect(env.seen.map((one) => one.url)).toEqual([`${LOCAL_URL}/chat/completions`, `${LOCAL_URL}/chat/completions`])
    expect(env.seen.every((one) => one.redirect === 'error')).toBe(true)
    expect(priced.calls).toBe(0)
    const use = env.box.one('house', 'house')!.ai!.uses!.find((one) => one.kind === 'helper')!
    expect(use).toMatchObject({ cents: 0, micros: 0, many: 1 })
  })

  it('still keeps a spent job limit: a free model does not go past a limit a person set', async () => {
    const env = await makeEnv({ env: MANAGED, service: 'ai-custom', model: LOCAL_MODEL, values: LOCAL_VALUES, house: { currency: 'VND' }, answers: [oai('unused')] })
    const job = giveJob(env.box, 'scout', 'Check the tasks', undefined, { most: 500 })
    env.box.patch('job', job.id, { cost: 500 })
    await env.atwork.look()
    await env.atwork.quiet()
    expect(env.seen).toHaveLength(0)
    expect(env.box.one('job', job.id)!.state).not.toBe('done')
    expect(priced.calls).toBe(0)
  })
})

describe('4. a VND house with no USD rate still refuses a cloud model', () => {
  it('asks for a USD rate and calls nothing, with or without a local model configured beside it', async () => {
    for (const settings of [{}, { LOCAL_MODEL_URL: LOCAL_URL, LOCAL_ONLY: '1' }] as Record<string, string>[]) {
      const env = await makeEnv({ env: settings, service: 'ai-openai', model: 'synthetic-cloud-model', values: { key: 'cloud-stub' }, house: { currency: 'VND', ai: { most: 50_000 } }, answers: [oai('never')] })
      const job = giveJob(env.box, 'scout', 'Check the tasks')
      await env.atwork.look()
      await env.atwork.quiet()
      const asked = env.box.one('job', job.id)!
      expect(asked.state).toBe('asks')
      expect(asked.ask?.to).toBe('#/settings/house')
      expect((await env.atwork.askBusiness('ann', 'How many tasks?'))?.answer.toLowerCase()).toContain('usd')
      expect(env.seen).toHaveLength(0)
      expect(priced.calls).toBe(0)
    }
  })

  it('planted: a custom address on another loopback port is not the local model, and the SSRF guard refuses it', async () => {
    const env = await makeEnv({ env: { LOCAL_MODEL_URL: LOCAL_URL, LOCAL_ONLY: '1' }, service: 'ai-custom', model: LOCAL_MODEL, values: { ...LOCAL_VALUES, address: 'http://127.0.0.1:8080/v1' }, house: { currency: 'VND' }, answers: [oai('never')] })
    const job = giveJob(env.box, 'scout', 'Check the tasks')
    await env.atwork.look()
    await env.atwork.quiet()
    expect(env.box.one('job', job.id)!.state).toBe('asks')
    expect(env.guarded).toEqual(['http://127.0.0.1:8080/v1'])
    expect(env.seen).toHaveLength(0)
  })
})

describe('5. ZERO_EGRESS=1 refuses a cloud model even where a USD rate exists', () => {
  it('asks with the zero-egress words, calls no model, looks nothing up and fetches no price', async () => {
    const env = await makeEnv({ env: { ZERO_EGRESS: '1' }, service: 'ai-openrouter', model: 'synthetic/unlisted', values: { key: 'cloud-stub' }, house: { currency: 'VND' }, rates: [USD_RATE], answers: [oai('never')] })
    const job = giveJob(env.box, 'scout', 'Check the tasks')
    await env.atwork.look()
    await env.atwork.quiet()
    const asked = env.box.one('job', job.id)!
    expect(asked.state).toBe('asks')
    expect(asked.ask?.words).toContain('ZERO_EGRESS=1')
    expect(asked.ask?.to).toBe('#/settings/apps')
    expect((await env.atwork.askBusiness('ann', 'How many tasks?'))?.answer).toContain('ZERO_EGRESS=1')
    expect(await env.atwork.answerCustomer('When do you open?', [])).toBeNull()
    expect(env.seen).toHaveLength(0)
    expect(env.guarded).toHaveLength(0)
    expect(priced.calls).toBe(0)
  })

  it('refuses a custom target on the wrong loopback port and a model id other than the pinned one', async () => {
    for (const [address, model] of [['http://127.0.0.1:8080/v1', LOCAL_MODEL], [LOCAL_URL, 'another-model']] as const) {
      const env = await makeEnv({ env: MANAGED, service: 'ai-custom', model, values: { ...LOCAL_VALUES, address }, house: { currency: 'VND', lang: 'vi' }, rates: [USD_RATE], answers: [oai('never')] })
      const job = giveJob(env.box, 'scout', 'Check the tasks')
      await env.atwork.look()
      await env.atwork.quiet()
      expect(env.box.one('job', job.id)!.ask?.words).toContain('ZERO_EGRESS=1')
      expect(env.seen).toHaveLength(0)
      expect(env.guarded).toHaveLength(0)
    }
  })

  it('planted control: the same cloud target without ZERO_EGRESS=1 is priced through the counted lookup and called', async () => {
    const env = await makeEnv({ env: {}, service: 'ai-openrouter', model: 'synthetic/unlisted', values: { key: 'cloud-stub' }, house: { currency: 'VND' }, rates: [USD_RATE], answers: [oai('Done in the cloud.')] })
    const job = giveJob(env.box, 'scout', 'Check the tasks')
    await env.atwork.look()
    await env.atwork.quiet()
    expect(priced.calls).toBeGreaterThan(0)
    expect(env.seen.some((one) => one.url.startsWith('https://openrouter.ai/'))).toBe(true)
    expect(env.box.one('job', job.id)!.state).toBe('done')
  })
})

// ---------- 6. WebRTC peer lockout ----------

interface Said { id: string; offer?: string; answer?: string; ice?: unknown }
class FakePeerConnection {
  static made: FakePeerConnection[] = []
  signalingState = 'stable'
  connectionState = 'new'
  localDescription: { type: string; sdp: string } | null = null
  remoteDescription: unknown = null
  onicecandidate: ((event: { candidate: { toJSON(): unknown } | null }) => void) | null = null
  onconnectionstatechange: (() => void) | null = null
  private transceivers: unknown[] = []
  readonly config: unknown
  constructor(config: unknown) { this.config = config; FakePeerConnection.made.push(this) }
  createDataChannel() { return { readyState: 'connecting', onmessage: null, send() {}, close() {} } }
  addTransceiver() {
    const one = { direction: 'sendrecv', receiver: { track: {} }, sender: { track: null, replaceTrack: async () => {}, getParameters: () => ({ encodings: [] }), setParameters: async () => {} } }
    this.transceivers.push(one)
    return one
  }
  getTransceivers() { return this.transceivers }
  async createOffer() { return { type: 'offer', sdp: 'v=0 synthetic-offer' } }
  async createAnswer() { return { type: 'answer', sdp: 'v=0 synthetic-answer' } }
  async setLocalDescription(description: { type: string; sdp: string }) {
    this.localDescription = description
    this.onicecandidate?.({ candidate: { toJSON: () => ({ candidate: 'candidate:1 1 udp 1 192.0.2.1 9 typ host', sdpMid: '0' }) } })
  }
  async setRemoteDescription(description: unknown) { this.remoteDescription = description; while (this.transceivers.length < 3) this.addTransceiver() }
  async addIceCandidate() {}
  close() { this.signalingState = 'closed' }
}

function listen() {
  const said: Said[] = []
  let changed = 0
  const hears: PeerHears = { own: () => ({ mic: null, face: null, screen: null }), say: (data) => { said.push(data as Said) }, changed: () => { changed += 1 }, told: () => {} }
  return { hears, said, changed: () => changed }
}
const settle = () => new Promise<void>((done) => setTimeout(done, 0))

describe('6. no WebRTC peer line on a zero-egress or restricted install', () => {
  beforeEach(() => {
    FakePeerConnection.made = []
    vi.stubGlobal('RTCPeerConnection', FakePeerConnection)
    vi.stubGlobal('MediaStream', class { tracks: unknown[]; constructor(tracks: unknown[]) { this.tracks = tracks } })
  })

  it('normal mode keeps today\'s peer: it connects, offers, answers and sends its addresses', async () => {
    const host = listen()
    const caller = new Peer(true, [], host.hears)
    cleanups.push(() => caller.close())
    await settle()
    expect(caller.locked).toBeNull()
    expect(FakePeerConnection.made).toHaveLength(1)
    expect(host.said.some((one) => one.offer === 'v=0 synthetic-offer')).toBe(true)
    expect(host.said.some((one) => one.ice)).toBe(true)

    const guest = listen()
    const callee = new Peer(false, [], guest.hears, { localOnly: true })
    cleanups.push(() => callee.close())
    callee.take({ id: 'try-1', offer: 'v=0 synthetic-offer' })
    await settle()
    expect(FakePeerConnection.made).toHaveLength(2)
    expect(guest.said.some((one) => one.answer === 'v=0 synthetic-answer')).toBe(true)
    expect(isPeerAllowed()).toBe(true)
    expect(() => assertPeerAllowed({ localOnly: true })).not.toThrow()
  })

  const locks: [string, () => Peer['locked'] | undefined, Record<string, string>, ConstructorParameters<typeof Peer>[3]][] = [
    ['policy zeroEgress', () => 'zero-egress', {}, { zeroEgress: true }],
    ['ZERO_EGRESS=1 in the environment', () => 'zero-egress', { ZERO_EGRESS: '1' }, undefined],
    ['policy disablePeer', () => 'disabled', {}, { disablePeer: true }],
    ['DISABLE_WEBRTC=1 in the environment', () => 'disabled', { DISABLE_WEBRTC: '1' }, undefined],
    ['DISABLE_WEBRTC=1 that a policy tries to reopen', () => 'disabled', { DISABLE_WEBRTC: '1' }, { disablePeer: false, zeroEgress: false }],
  ]
  for (const [label, expected, settings, policy] of locks) {
    it(`locks the peer under ${label}: no connection, no offer, no answer, no address`, async () => {
      Object.assign(process.env, settings)
      for (const ice of [[], [{ urls: 'stun:127.0.0.1:3478' }]] as RTCIceServer[][]) {
        for (const hosts of [true, false]) {
          const line = listen()
          const peer = new Peer(hosts, ice, line.hears, policy)
          cleanups.push(() => peer.close())
          peer.take({ id: 'try-1', offer: 'v=0 synthetic-offer' })
          peer.take({ id: 'try-1', ice: { candidate: 'candidate:1 1 udp 1 192.0.2.1 9 typ host' } })
          peer.give()
          await settle()
          expect(peer.locked).toBe(expected())
          expect(peer.state).toBe('lost')
          expect(peer.tell({ hello: true })).toBe(false)
          expect(line.said).toEqual([])
          expect(line.changed()).toBe(1)
        }
      }
      expect(FakePeerConnection.made).toHaveLength(0)
      expect(isPeerAllowed(policy)).toBe(false)
      expect(peerLockOf(policy)).toBe(expected())
      let thrown: unknown
      try { assertPeerAllowed(policy) } catch (error) { thrown = error }
      expect(thrown).toBeInstanceOf(PeerLockedError)
      expect(thrown).toMatchObject({ code: 'peer-locked', why: expected() })
    })
  }

  it('planted: an external ICE server under ZERO_EGRESS=1 still fails closed before any lock or connection', () => {
    const line = listen()
    expect(() => new Peer(true, [{ urls: 'stun:stun.example.test:3478' }], line.hears, { zeroEgress: true })).toThrow(/ZERO_EGRESS=1/)
    expect(FakePeerConnection.made).toHaveLength(0)
    expect(line.said).toEqual([])
  })

  it('the server\'s peer rules lock a browser peer under ZERO_EGRESS=1 and DISABLE_WEBRTC=1, and leave LOCAL_ONLY=1 calls open', async () => {
    for (const settings of [{ ZERO_EGRESS: '1' }, { DISABLE_WEBRTC: '1' }] as Record<string, string>[]) {
      const line = listen()
      const peer = new Peer(true, [], line.hears, serverPeerPolicy(reader(settings)))
      cleanups.push(() => peer.close())
      await settle()
      expect(peer.locked).not.toBeNull()
    }
    expect(FakePeerConnection.made).toHaveLength(0)
    const open = listen()
    const peer = new Peer(true, [], open.hears, serverPeerPolicy(reader({ LOCAL_ONLY: '1' })))
    cleanups.push(() => peer.close())
    await settle()
    expect(peer.locked).toBeNull()
    expect(FakePeerConnection.made).toHaveLength(1)
  })
})

// ---------- 7. server egress helpers ----------

describe('7. server egress helpers stay fail-closed', () => {
  const external: Ice[] = [{ urls: 'stun:stun.example.test:3478' }]
  const local: Ice[] = [{ urls: 'stun:127.0.0.1:3478' }, { urls: ['turn:192.168.10.5:3478', 'turn:turn.example.test:3478'] }]
  const fallback: Ice[] = [{ urls: 'stun:stun.example.test:3478' }]

  it('resolveServerIce: zero egress refuses outside servers and never falls back; local-only strips them; default is unchanged', () => {
    const zero = reader({ ZERO_EGRESS: '1' }), only = reader({ LOCAL_ONLY: '1' }), none = reader({})
    expect(resolveServerIce(undefined, fallback, zero)).toEqual([])
    expect(() => resolveServerIce(external, fallback, zero)).toThrow(/ZERO_EGRESS=1/)
    expect(() => resolveServerIce(local, fallback, zero)).toThrow(/turn\.example\.test/)
    expect(resolveServerIce([{ urls: 'stun:127.0.0.1:3478' }], fallback, zero)).toEqual([{ urls: 'stun:127.0.0.1:3478' }])
    expect(resolveServerIce(undefined, fallback, only)).toEqual([])
    expect(resolveServerIce(local, fallback, only)).toEqual([{ urls: 'stun:127.0.0.1:3478' }, { urls: ['turn:192.168.10.5:3478'] }])
    expect(resolveServerIce(undefined, fallback, none)).toEqual(fallback)
    expect(resolveServerIce(external, fallback, none)).toEqual(external)
  })

  it('serverPeerPolicy and isWebRtcDisabled read the install\'s settings', () => {
    expect(serverPeerPolicy(reader({}))).toEqual({ zeroEgress: false, localOnly: false, disablePeer: false })
    expect(serverPeerPolicy(reader({ ZERO_EGRESS: '1' }))).toEqual({ zeroEgress: true, localOnly: false, disablePeer: true })
    expect(serverPeerPolicy(reader({ DISABLE_WEBRTC: '1' }))).toEqual({ zeroEgress: false, localOnly: false, disablePeer: true })
    expect(serverPeerPolicy(reader({ LOCAL_ONLY: '1' }))).toEqual({ zeroEgress: false, localOnly: true, disablePeer: false })
    expect(serverPeerPolicy(reader({ ZERO_EGRESS: '0', DISABLE_WEBRTC: 'yes' }))).toEqual({ zeroEgress: false, localOnly: false, disablePeer: false })
    expect(isWebRtcDisabled(reader({ DISABLE_WEBRTC: ' 1 ' }))).toBe(true)
    expect(isWebRtcDisabled(reader({}))).toBe(false)
    process.env.DISABLE_WEBRTC = '1'
    expect(isWebRtcDisabled()).toBe(true)
    expect(serverPeerPolicy().disablePeer).toBe(true)
  })
})

// ---------- 8-10. the server's own API and a browser call, end to end ----------

const AT = 'http://team.test'
const SEAL = '0123456789abcdef0123456789abcdef'
const STUN = [{ urls: 'stun:stun.cloudflare.com:3478' }]

interface Shown { id: string; on: boolean; fields: { id: string; says?: string }[] }
interface Install { os: Served; ask(method: string, path: string, body?: unknown): Promise<Response>; save(address: string): Promise<{ status: number; why?: string; on?: boolean }>; saved(): Promise<boolean | undefined>; address(): Promise<string | undefined>; seen: string[]; read: string[] }

/** A whole server with these settings. Its way out answers like a model and writes down every address; nothing leaves the test.
 *  `up`: what it reads of a website answers too, as a watcher outside does; left out, nobody answers there. */
async function openInstall(settings: Record<string, string>, options: { reach?: boolean; up?: boolean; ice?: Ice[] } = {}): Promise<Install> {
  const folder = mkdtempSync(join(tmpdir(), 'restricted-serve-'))
  cleanups.push(() => rmSync(folder, { recursive: true, force: true }))
  const seen: string[] = [], read: string[] = []
  const way = (async (input: RequestInfo | URL) => {
    seen.push(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
    return new Response(JSON.stringify({ data: [{ id: LOCAL_MODEL }] }), { status: 200, headers: { 'content-type': 'application/json' } })
  }) as typeof fetch
  const reach: Reach = async (address) => { read.push(address); if (options.up) return { bytes: new Uint8Array(), type: 'text/plain', at: address }; throw new NotThere('gone') }
  const os = await serve({
    keep: sqliteKeep(folder), seal: SEAL, hands, env: reader(settings), fetch: way,
    who: (request) => request.headers.get('x-who'),
    first: () => bare({ name: 'Studio', currency: 'VND', lang: 'en', zone: 'UTC' }, PERSON('ann', { access: 'owner', name: 'Ann' })) as unknown as Held,
    ...(options.reach === false ? {} : { reach }),
    ...(options.ice === undefined ? {} : { ice: options.ice }),
  })
  cleanups.push(() => os.close())
  const ask = (method: string, path: string, body?: unknown) =>
    os.fetch(new Request(`${AT}${path}`, { method, headers: { 'x-who': 'ann', 'content-type': 'application/json', origin: AT }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), '10.0.0.1')
  const save = async (address: string) => {
    const answer = await ask('POST', '/api/services/ai-custom', { fields: { address, key: 'local-stub' } })
    const { why, on } = (await answer.json()) as { why?: string; on?: boolean }
    return { status: answer.status, ...(why === undefined ? {} : { why }), ...(on === undefined ? {} : { on }) }
  }
  const shown = async () => ((await (await ask('GET', '/api/services')).json()) as { all: Shown[] }).all.find((one) => one.id === 'ai-custom')
  const saved = async () => (await shown())?.on
  const address = async () => (await shown())?.fields.find((one) => one.id === 'address')?.says
  return { os, ask, save, saved, address, seen, read }
}

const LOCAL_ONLY = { LOCAL_MODEL_URL: LOCAL_URL, LOCAL_MODEL_NAME: LOCAL_MODEL, LOCAL_ONLY: '1' }
const NOT_A_WEBSITE = 'That is not the address of a website.'
const OWN_NETWORK = 'That address leads into your own network, so it is not read.'

describe('8. the server API saves the pinned local model address and nothing else', () => {
  it('under LOCAL_ONLY=1 and ZERO_EGRESS=1 an owner saves the exact pinned loopback address, and its key is tried there only', async () => {
    for (const settings of [LOCAL_ONLY, MANAGED]) {
      const install = await openInstall(settings)
      expect(await install.saved()).toBe(false)
      expect(await install.save(LOCAL_URL), JSON.stringify(settings)).toEqual({ status: 200, on: true })
      expect(await install.saved()).toBe(true)
      expect(await install.address()).toBe(LOCAL_URL)
      expect(install.seen).toEqual([`${LOCAL_URL}/models`])
      expect(install.read).toEqual([])
    }
  })

  it('under ZERO_EGRESS=1 a wrong loopback port or any cloud address is refused as egress, never saved and never reached', async () => {
    for (const reach of [true, false]) {
      const install = await openInstall(MANAGED, { reach })
      const refused = [
        'http://127.0.0.1:8080/v1', // wrong loopback port
        'http://[::1]:11434/v1', // the other loopback
        'http://localhost:11434/v1',
        'http://192.168.1.50:11434/v1', // RFC 1918 LAN
        'http://169.254.169.254/latest/meta-data', // cloud metadata
        'https://api.openai.com/v1', // public cloud
        'https://models.example.test/v1',
        `${LOCAL_URL}x`,
      ]
      for (const address of refused) {
        const said = await install.save(address)
        expect(said.status, address).toBe(422)
        expect(said.why, address).toMatch(/ZERO_EGRESS=1/)
      }
      expect(await install.saved()).toBe(false)
      expect(install.seen).toEqual([])
      expect(install.read).toEqual([])
      // The pinned one still goes in after them, and a cloud address cannot take its place afterwards.
      expect((await install.save(LOCAL_URL)).status).toBe(200)
      expect((await install.save('https://api.openai.com/v1')).status).toBe(422)
      expect(await install.address()).toBe(LOCAL_URL)
      expect(install.seen).toEqual([`${LOCAL_URL}/models`])
    }
  })

  it('under LOCAL_ONLY=1 any other address meets the SSRF guard exactly as before', async () => {
    const install = await openInstall(LOCAL_ONLY)
    expect(await install.save('http://127.0.0.1:8080/v1')).toEqual({ status: 422, why: NOT_A_WEBSITE })
    expect(await install.save('https://127.0.0.1:11434/v1')).toEqual({ status: 422, why: OWN_NETWORK })
    expect(await install.save('https://192.168.1.50/v1')).toEqual({ status: 422, why: OWN_NETWORK })
    expect(await install.saved()).toBe(false)
    expect(install.seen).toEqual([])
  })

  it('planted: in default mode, and with a local model address alone, loopback and private addresses still fail closed', async () => {
    for (const settings of [{}, { LOCAL_MODEL_URL: LOCAL_URL, LOCAL_MODEL_NAME: LOCAL_MODEL }] as Record<string, string>[]) {
      const install = await openInstall(settings)
      expect(await install.save(LOCAL_URL)).toEqual({ status: 422, why: NOT_A_WEBSITE })
      for (const address of ['https://127.0.0.1:11434/v1', 'https://[::1]:11434/v1', 'https://localhost/v1', 'https://192.168.1.50/v1', 'https://10.0.0.7/v1', 'https://169.254.169.254/latest']) {
        expect(await install.save(address), address).toEqual({ status: 422, why: OWN_NETWORK })
      }
      expect(await install.saved()).toBe(false)
      expect(install.seen).toEqual([])
    }
  })
})

describe('9. /api/ice says the peer rules beside the list, and /api/word carries no peer line where none may be', () => {
  it('answers a normal install exactly as before, and one that keeps a rule with its list and its rules', async () => {
    const normal = await (await openInstall({}, { ice: STUN })).ask('GET', '/api/ice')
    expect(await normal.json()).toEqual({ ice: STUN })
    const cases: [Record<string, string>, Ice[], { zeroEgress: boolean; localOnly: boolean; disablePeer: boolean }][] = [
      [{ LOCAL_ONLY: '1' }, [], { zeroEgress: false, localOnly: true, disablePeer: false }],
      [{ ZERO_EGRESS: '1' }, [], { zeroEgress: true, localOnly: false, disablePeer: true }],
      [{ DISABLE_WEBRTC: '1' }, [], { zeroEgress: false, localOnly: false, disablePeer: true }],
      [{ ZERO_EGRESS: '1', DISABLE_WEBRTC: '1', LOCAL_ONLY: '1' }, [], { zeroEgress: true, localOnly: true, disablePeer: true }],
    ]
    for (const [settings, ice, policy] of cases) {
      const install = await openInstall(settings)
      const answer = await install.ask('GET', '/api/ice')
      expect(answer.status).toBe(200)
      expect(await answer.json(), JSON.stringify(settings)).toEqual({ ice, policy })
    }
  })

  it('refuses to pass on an offer under ZERO_EGRESS=1 and DISABLE_WEBRTC=1, and passes words as before otherwise', async () => {
    const word = { tab: 'tab-a', to: 'tab-b', room: 'r1', data: { id: 'try-1', offer: 'v=0 synthetic-offer' } }
    for (const settings of [{ ZERO_EGRESS: '1' }, { DISABLE_WEBRTC: '1' }] as Record<string, string>[]) {
      const said = await (await openInstall(settings)).ask('POST', '/api/word', word)
      expect(said.status).toBe(403)
      expect(((await said.json()) as { why: string }).why).toMatch(/switched off/)
    }
    // Today's answer for a window that is not there.
    expect((await (await openInstall({})).ask('POST', '/api/word', word)).status).toBe(404)
  })
})

describe('10. a browser call reads the server\'s peer rules and opens no line where none may be', () => {
  beforeEach(() => {
    FakePeerConnection.made = []
    vi.stubGlobal('RTCPeerConnection', FakePeerConnection)
    vi.stubGlobal('MediaStream', class { tracks: unknown[]; constructor(tracks: unknown[]) { this.tracks = tracks } })
    vi.stubGlobal('Audio', class { srcObject: unknown = null; play() { return Promise.resolve() } })
    vi.stubGlobal('AudioContext', class {
      state = 'suspended'
      createMediaStreamSource() { return { connect() {}, disconnect() {} } }
      createAnalyser() { return { fftSize: 0, getFloatTimeDomainData() {} } }
      resume() { return Promise.resolve() }
      close() { return Promise.resolve() }
    })
    vi.stubGlobal('requestAnimationFrame', () => 1)
    vi.stubGlobal('cancelAnimationFrame', () => {})
    vi.stubGlobal('addEventListener', () => {})
    vi.stubGlobal('removeEventListener', () => {})
  })

  /**
   * One window in a call with two others, its page's requests going to the install's server: one it calls, one that calls it. `made`: its
   * line to the server, as the page makes it; left out, a line made up here that hands on the ICE list alone. `asked`: every path asked.
   */
  async function joinCall(install: Install, made?: () => Between) {
    const asked: string[] = []
    vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => {
      asked.push(new URL(String(input), AT).pathname)
      const headers = new Headers(init?.headers)
      headers.set('x-who', 'ann'); headers.set('origin', AT)
      return install.os.fetch(new Request(new URL(String(input), AT), { method: init?.method ?? 'GET', headers }), '10.0.0.1')
    })
    const sent: unknown[] = []
    let heard: ((word: Word) => void) | undefined
    const own = made?.()
    const between: Between = own
      // The page's own line, heard and watched here: what it asks the server for is its own.
      ? { ...own, tab: 'tab-b', hear(run) { heard = run; const end = own.hear(run); return () => { heard = undefined; end() } }, send: async (to, room, data) => { sent.push(data); await own.send(to, room, data) } }
      : {
          tab: 'tab-b',
          on: () => true,
          hear(run: (word: Word) => void) { heard = run; return () => { heard = undefined } },
          // A line that hands on the list alone, as an older page's did.
          ice: async () => ((await (await fetch('/api/ice')).json()) as { ice: Ice[] }).ice,
          send: async (_to: string, _room: string, data: unknown) => { sent.push(data) },
        }
    const live = { between, plays: undefined, calls: [{ who: 'bob', tab: 'tab-a', call: { room: 'r1', at: 1, mic: true, face: false, screen: false, hand: false } }], say() {}, hear: () => () => {} } as unknown as Live
    const call = new Call({ overhear: () => () => {}, one: () => undefined } as unknown as Box, live, 'r1', () => {})
    cleanups.push(async () => { call.leave(); await new Promise((done) => setTimeout(done, 300)) })
    await call.come()
    heard?.({ tab: 'tab-c', who: 'cat', room: 'r1', data: { id: 'try-1', offer: 'v=0 synthetic-offer' } })
    await settle(); await settle()
    return { call, sent, asked }
  }

  it('planted control: a normal install connects, offers, answers and sends addresses with the server\'s list', async () => {
    const { call, sent } = await joinCall(await openInstall({}, { ice: STUN }))
    expect(FakePeerConnection.made).toHaveLength(2)
    expect(FakePeerConnection.made[0]!.config).toMatchObject({ iceServers: STUN })
    expect(sent).toContainEqual(expect.objectContaining({ offer: 'v=0 synthetic-offer' }))
    expect(sent).toContainEqual(expect.objectContaining({ answer: 'v=0 synthetic-answer' }))
    expect(sent.some((one) => !!(one as Said).ice)).toBe(true)
    expect(call.mates.map((one) => one.state)).not.toContain('lost')
  })

  for (const settings of [{ ZERO_EGRESS: '1' }, { DISABLE_WEBRTC: '1' }, { ZERO_EGRESS: '1', LOCAL_MODEL_URL: LOCAL_URL }] as Record<string, string>[]) {
    it(`under ${Object.keys(settings).join(' and ')} no RTCPeerConnection is made and no offer, answer or address is said`, async () => {
      const { call, sent } = await joinCall(await openInstall(settings))
      expect(FakePeerConnection.made).toHaveLength(0)
      expect(sent).toEqual([])
      expect(call.mates.map((one) => [one.tab, one.state])).toEqual([['tab-a', 'lost'], ['tab-c', 'lost']])
    })
  }

  it('peerPolicyOf keeps only a yes or a no, and an older server, a refusal or no server at all says no rules', async () => {
    const answer = (body: unknown, status = 200) => (async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })) as typeof fetch
    expect(await peerPolicyOf(answer({ ice: [], policy: { zeroEgress: true, localOnly: false, disablePeer: true } }))).toEqual({ zeroEgress: true, localOnly: false, disablePeer: true })
    expect(await peerPolicyOf(answer({ ice: [], policy: { zeroEgress: 'yes', disablePeer: true, more: 1 } }))).toEqual({ disablePeer: true })
    expect(await peerPolicyOf(answer({ ice: STUN }))).toBeUndefined()
    expect(await peerPolicyOf(answer({ ice: [], policy: null }))).toBeUndefined()
    expect(await peerPolicyOf(answer({ why: 'Signed out' }, 401))).toBeUndefined()
    expect(await peerPolicyOf((async () => { throw new TypeError('offline') }) as typeof fetch)).toBeUndefined()
    // No server to ask, as in a test of a call made up in memory: nothing changes for it.
    expect(await peerPolicyOf()).toBeUndefined()
  })

  for (const settings of [{ ZERO_EGRESS: '1' }, { DISABLE_WEBRTC: '1' }] as Record<string, string>[]) {
    it(`the page's own line asks /api/ice once under ${Object.keys(settings).join(' and ')} and hands its rules to every peer: none is made`, async () => {
      const { call, sent, asked } = await joinCall(await openInstall(settings), () => serverSource().live!.between!)
      expect(asked.filter((one) => one === '/api/ice')).toHaveLength(1)
      expect(FakePeerConnection.made).toHaveLength(0)
      expect(sent).toEqual([])
      expect(call.mates.map((one) => [one.tab, one.state])).toEqual([['tab-a', 'lost'], ['tab-c', 'lost']])
    })
  }

  it('planted control: on a normal install the page\'s own line asks /api/ice once, says no rules, and the peers connect with the list', async () => {
    const line = serverSource().live!.between!
    const { call, asked } = await joinCall(await openInstall({}, { ice: STUN }), () => line)
    expect(asked.filter((one) => one === '/api/ice')).toHaveLength(1)
    expect(FakePeerConnection.made).toHaveLength(2)
    expect(FakePeerConnection.made[0]!.config).toMatchObject({ iceServers: STUN })
    expect(call.mates.map((one) => one.state)).not.toContain('lost')
    // Every page that asks it for the list alone is answered as before.
    expect(await line.ice()).toEqual(STUN)
    expect(await line.iceConfig!()).toEqual({ ice: STUN })
  })

  it('a line that gives its rules with the list is asked nothing more, and every peer keeps them', async () => {
    const made = (): Between => ({ tab: 'tab-x', on: () => true, hear: () => () => {}, send: async () => {}, ice: async () => { throw new Error('asked twice') }, iceConfig: async () => ({ ice: [], policy: { zeroEgress: true, localOnly: false, disablePeer: true } }) })
    // The install itself keeps no rule: what locks the peers is what the line said.
    const { call, sent, asked } = await joinCall(await openInstall({}), made)
    expect(asked).not.toContain('/api/ice')
    expect(FakePeerConnection.made).toHaveLength(0)
    expect(sent).toEqual([])
    expect(call.mates.map((one) => one.state)).toEqual(['lost', 'lost'])
  })

  it('iceConfigOf keeps only a yes or a no, asks nothing of a line that says its rules, and asks the server beside one that does not', async () => {
    const plain: Between = { tab: 'tab-x', on: () => true, hear: () => () => {}, send: async () => {}, ice: async () => { throw new Error('asked twice') } }
    let asked = 0
    vi.stubGlobal('fetch', async () => { asked += 1; throw new TypeError('offline') })
    const rules = { zeroEgress: true, localOnly: false, disablePeer: true }
    expect(await iceConfigOf({ ...plain, iceConfig: async () => ({ ice: STUN, policy: rules }) })).toEqual({ ice: STUN, policy: rules })
    expect(await iceConfigOf({ ...plain, iceConfig: async () => ({ ice: [], policy: { zeroEgress: 'yes', disablePeer: true, more: 1 } as never }) })).toEqual({ ice: [], policy: { disablePeer: true } })
    expect(await iceConfigOf({ ...plain, iceConfig: async () => ({ ice: STUN }) })).toEqual({ ice: STUN, policy: undefined })
    expect(await iceConfigOf({ ...plain, iceConfig: async () => { throw new TypeError('offline') } })).toEqual({ ice: [], policy: undefined })
    expect(asked).toBe(0)
    // The list alone: the rules are asked of the server beside it, as before, and no answer says none.
    expect(await iceConfigOf({ ...plain, ice: async () => STUN })).toEqual({ ice: STUN, policy: undefined })
    expect(asked).toBe(1)
  })
})

// ---------- 11. ZERO_EGRESS=1 seals the server's outside services ----------

/** A public model address, written as one so that no name is looked up. */
const CLOUD_AT = 'https://93.184.216.34/v1'
const HEARTBEAT = 'https://heartbeat.example.test/synthetic'
const OUTSIDE_KEYS: [string, Record<string, string>][] = [
  ['ai-openai', { key: 'sk-synthetic-0000000000' }],
  ['ai-anthropic', { key: 'sk-ant-synthetic-000000' }],
  ['ai-openrouter', { key: 'sk-or-synthetic-0000000' }],
  ['ai-google', { key: 'synthetic-google-000000' }],
  ['watch', { address: HEARTBEAT }],
  ['telegram', { token: `12345:${'a'.repeat(30)}`, chat: '123456789' }],
  ['email', { key: `re_${'a'.repeat(12)}`, from: 'hello@team.test' }],
]
const ROTATED = 'synthetic-rotated-key'
const whyOf = async (answer: Response) => ((await answer.json()) as { why?: string }).why

describe('11. under ZERO_EGRESS=1 the server takes no key for anything outside the install, and asks no model list of anybody', () => {
  it('refuses the outside model list before it is asked for: nothing leaves', async () => {
    const install = await openInstall(MANAGED)
    const answer = await install.ask('GET', '/api/services/openrouter/models')
    expect(answer.status).toBe(422)
    expect(await whyOf(answer)).toMatch(/ZERO_EGRESS=1/)
    expect(listed.calls).toBe(0)
    expect(install.seen).toEqual([])
  })

  it('planted control: without ZERO_EGRESS=1 the same list is asked of the open internet', async () => {
    for (const [n, settings] of [{}, LOCAL_ONLY].entries()) {
      const install = await openInstall(settings)
      expect((await install.ask('GET', '/api/services/openrouter/models')).status).toBe(200)
      expect(listed.calls).toBe(n + 1)
    }
  })

  it('refuses every outside service before its key is tried or kept: cloud models, the outside watcher, chat and mail', async () => {
    for (const reach of [true, false]) {
      const install = await openInstall(MANAGED, { reach })
      for (const [id, fields] of OUTSIDE_KEYS) {
        const answer = await install.ask('POST', `/api/services/${id}`, { fields })
        expect(answer.status, id).toBe(422)
        expect(await whyOf(answer), id).toMatch(/ZERO_EGRESS=1/)
      }
      const outside = await install.ask('POST', '/api/watch/outside', { address: HEARTBEAT })
      expect(outside.status).toBe(422)
      expect(await whyOf(outside)).toMatch(/ZERO_EGRESS=1/)
      const all = ((await (await install.ask('GET', '/api/services')).json()) as { all: { id: string; on: boolean; fields: { set: boolean }[] }[] }).all
      for (const [id] of OUTSIDE_KEYS) expect(all.find((one) => one.id === id)?.fields.some((one) => one.set), id).toBe(false)
      expect(install.seen).toEqual([])
      expect(install.read).toEqual([])
    }
  })

  it('planted control: without ZERO_EGRESS=1 those saves try their keys and addresses outside, as they always have', async () => {
    const install = await openInstall({})
    const answer = await install.ask('POST', '/api/services/ai-openai', { fields: { key: 'sk-synthetic-0000000000' } })
    expect(answer.status).toBe(200)
    expect(install.seen.some((one) => one.startsWith('https://api.openai.com/')), JSON.stringify(install.seen)).toBe(true)
    // The stub reach answers nobody, so the watcher is refused, but only after it was asked.
    expect((await install.ask('POST', '/api/services/watch', { fields: { address: HEARTBEAT } })).status).toBe(422)
    expect((await install.ask('POST', '/api/watch/outside', { address: HEARTBEAT })).status).toBe(422)
    expect(install.read).toEqual([HEARTBEAT, HEARTBEAT])
  })

  it('a cloud model address kept from before cannot have a new key tried at it once ZERO_EGRESS=1 is set', async () => {
    for (const reach of [true, false]) {
      const settings: Record<string, string> = {}
      const install = await openInstall(settings, { reach })
      expect(await install.save(CLOUD_AT)).toEqual({ status: 200, on: true })
      expect(install.seen).toEqual([`${CLOUD_AT}/models`])
      // The same install once its settings say ZERO_EGRESS=1: they are read on each request, as a restart reads them.
      Object.assign(settings, MANAGED)
      for (const fields of [{ key: ROTATED }, { address: '', key: ROTATED }, { address: '   ', key: ROTATED }, { address: 7, key: ROTATED }]) {
        const answer = await install.ask('POST', '/api/services/ai-custom', { fields })
        expect(answer.status, JSON.stringify(fields)).toBe(422)
        expect(await whyOf(answer), JSON.stringify(fields)).toMatch(/ZERO_EGRESS=1/)
      }
      expect(install.seen).toEqual([`${CLOUD_AT}/models`])
      expect(await install.address()).toBe(CLOUD_AT)
    }
  })

  it('planted control: without ZERO_EGRESS=1 a new key alone is tried at the kept address', async () => {
    const install = await openInstall({})
    expect((await install.save(CLOUD_AT)).status).toBe(200)
    const answer = await install.ask('POST', '/api/services/ai-custom', { fields: { key: ROTATED } })
    expect(answer.status).toBe(200)
    expect(install.seen).toEqual([`${CLOUD_AT}/models`, `${CLOUD_AT}/models`])
  })

  it('a kept address meets the guard again in every mode: once the local model is switched off, a new key is not tried at its loopback', async () => {
    const settings: Record<string, string> = { ...LOCAL_ONLY }
    const install = await openInstall(settings)
    expect((await install.save(LOCAL_URL)).status).toBe(200)
    for (const key of Object.keys(LOCAL_ONLY)) delete settings[key]
    const answer = await install.ask('POST', '/api/services/ai-custom', { fields: { key: ROTATED } })
    expect({ status: answer.status, why: await whyOf(answer) }).toEqual({ status: 422, why: NOT_A_WEBSITE })
    expect(install.seen).toEqual([`${LOCAL_URL}/models`])
  })

  it('the pinned local model still saves under ZERO_EGRESS=1, fresh and with a new key alone, and is tried there only', async () => {
    const install = await openInstall(MANAGED)
    expect(await install.save(LOCAL_URL)).toEqual({ status: 200, on: true })
    for (const fields of [{ key: ROTATED }, { address: '', key: ROTATED }]) {
      const answer = await install.ask('POST', '/api/services/ai-custom', { fields })
      expect(answer.status, JSON.stringify(fields)).toBe(200)
      expect(((await answer.json()) as { on?: boolean }).on).toBe(true)
    }
    expect(await install.address()).toBe(LOCAL_URL)
    expect(install.seen).toEqual([`${LOCAL_URL}/models`, `${LOCAL_URL}/models`, `${LOCAL_URL}/models`])
    expect(install.read).toEqual([])
  })

  it('an address set in the server\'s surroundings is the one a key is tried at, so under ZERO_EGRESS=1 it must be the pinned one too', async () => {
    const install = await openInstall({ ...MANAGED, AI_CUSTOM_URL: CLOUD_AT })
    for (const fields of [{ address: LOCAL_URL, key: 'local-stub' }, { key: 'local-stub' }]) {
      const answer = await install.ask('POST', '/api/services/ai-custom', { fields })
      expect(answer.status, JSON.stringify(fields)).toBe(422)
      expect(await whyOf(answer), JSON.stringify(fields)).toMatch(/ZERO_EGRESS=1/)
    }
    expect(install.seen).toEqual([])
    const pinned = await openInstall({ ...MANAGED, AI_CUSTOM_URL: LOCAL_URL })
    expect((await pinned.ask('POST', '/api/services/ai-custom', { fields: { key: 'local-stub' } })).status).toBe(200)
    expect(pinned.seen).toEqual([`${LOCAL_URL}/models`])
    // Planted control: without ZERO_EGRESS=1 the operator's address is theirs, and a key is tried there as before.
    const open = await openInstall({ AI_CUSTOM_URL: CLOUD_AT })
    expect((await open.ask('POST', '/api/services/ai-custom', { fields: { key: 'local-stub' } })).status).toBe(200)
    expect(open.seen).toEqual([`${CLOUD_AT}/models`])
  })
})

// ---------- 12. ZERO_EGRESS=1 calls no watcher outside, kept or set ----------

/** A watcher outside set in the server's surroundings (`WATCH_ADDRESS`), with its secret in the address as such services give it. */
const SET_WATCHER = 'https://example.invalid/beat/secret'
const SHOP_AT = 'https://shop.example/'
const T = Date.UTC(2026, 11, 23, 10)
/** What a watcher of ours says when the shop is down out there; it gives the shop's address, so that it is asked about from here. */
const SAW_DOWN = JSON.stringify({ is: 'watcher', looked: T, parts: [{ id: 'shop', name: ['The shop', 'Cửa hàng'], state: 'down', since: T - 5 * 60_000, bars: '0', address: SHOP_AT }] })
interface Run { state?: string }

/** The watcher alone, its outside one kept, on a way out that answers and writes down every address. `settings` left out: this process's own. */
async function openWatcher(settings: Record<string, string> | undefined, answer = () => '') {
  const folder = mkdtempSync(join(tmpdir(), 'restricted-watch-'))
  cleanups.push(() => rmSync(folder, { recursive: true, force: true }))
  const keep = sqliteKeep(folder)
  cleanups.push(() => keep.close())
  const owner = PERSON('ann', { access: 'owner', name: 'Ann' })
  const box = new Box(memorySource(), { ...(bare({ name: 'Studio', currency: 'USD', lang: 'en', zone: 'UTC' }, owner) as Record<string, unknown>), person: [owner] } as never)
  box.me = 'ann'
  const called: string[] = []
  const reach: Reach = async (address) => { called.push(address); return { bytes: new TextEncoder().encode(answer()), type: 'application/json', at: address } }
  const watch = await openWatch({
    keep, box, reach, address: AT, began: T, tell: async () => {},
    vault: { get: async (id) => (id === OUTSIDE ? { address: SET_WATCHER } : null) },
    hands: { every: () => undefined, again: async () => false, hasAgent: () => false, person: async () => {} },
    ...(settings ? { env: reader(settings) } : {}),
  })
  return { watch, called, tried: async (at: number) => (await watch.shown(at)).wrong.flatMap((one) => one.tried ?? []).map((one) => one.does) }
}

describe('12. under ZERO_EGRESS=1 no watcher outside is called, whether it was kept before or is set in the surroundings', () => {
  it('the watcher fails closed by itself: its timer, a Try and a new address are not called, and it says it cannot call one', async () => {
    const one = await openWatcher({ ZERO_EGRESS: '1' })
    await expect(one.watch.call(T)).resolves.toBe(false)
    await expect(one.watch.call(T + 60_000, true)).resolves.toBe(false)
    expect(await one.watch.answers(SET_WATCHER)).toBe('egress')
    expect((await one.watch.shown(T)).outside).toEqual({ can: false, on: true, host: 'example.invalid' })
    expect(one.called).toEqual([])
  })

  it('given no surroundings it reads this process\'s own, at each call', async () => {
    process.env.ZERO_EGRESS = '1'
    const one = await openWatcher(undefined)
    expect(await one.watch.call(T)).toBe(false)
    expect(await one.watch.answers(SET_WATCHER)).toBe('egress')
    expect(one.called).toEqual([])
    delete process.env.ZERO_EGRESS
    expect(await one.watch.call(T)).toBe(true)
    expect(one.called).toEqual([SET_WATCHER])
  })

  it('a part our watcher saw down before is not asked about from here once ZERO_EGRESS=1 is set: the ladder has no outside step', async () => {
    const settings: Record<string, string> = {}
    const one = await openWatcher(settings, () => SAW_DOWN)
    expect(await one.watch.call(T)).toBe(true)
    await one.watch.round(T)
    expect((await one.watch.shown(T)).wrong.map((each) => each.id)).toEqual(['out.shop'])
    Object.assign(settings, MANAGED)
    one.called.length = 0
    for (let n = 0; n < 20; n++) await Promise.all(await one.watch.mend(T + n * 60_000))
    expect(one.called).toEqual([])
    expect(await one.tried(T)).not.toContain('ask')
  })

  it('planted control: without ZERO_EGRESS=1 the watcher is called and tried, and a part seen down is asked about from here', async () => {
    const one = await openWatcher({}, () => SAW_DOWN)
    expect(await one.watch.answers(SET_WATCHER)).toBe(true)
    expect(await one.watch.call(T)).toBe(true)
    await one.watch.round(T)
    await Promise.all(await one.watch.mend(T))
    expect(one.called).toEqual([SET_WATCHER, SET_WATCHER, SHOP_AT])
    expect(await one.tried(T)).toEqual(['ask'])
    expect((await one.watch.shown(T)).outside).toMatchObject({ can: true, on: true, host: 'example.invalid', ok: true })
  })

  it('WATCH_ADDRESS is not called by the server: a Try is refused with the reason, the timer and the ladder stay quiet', async () => {
    const install = await openInstall({ ...MANAGED, WATCH_ADDRESS: SET_WATCHER }, { up: true })
    const tried = await install.ask('POST', '/api/watch/try')
    expect(tried.status).toBe(422)
    expect(await whyOf(tried)).toMatch(/ZERO_EGRESS=1/)
    for (const job of ['beat', 'mend', 'watch']) {
      const ran = await install.ask('POST', `/api/jobs/${job}`)
      expect(ran.status, job).toBe(200)
      expect(((await ran.json()) as Run).state, job).toBe('well')
    }
    const shown = await (await install.ask('GET', '/api/watch')).text()
    expect(JSON.parse(shown)).toMatchObject({ outside: { can: false, on: true } })
    expect(shown).not.toContain('beat/secret')
    expect(install.read).toEqual([])
    expect(install.seen).toEqual([])
  })

  it('a watcher kept before ZERO_EGRESS=1 was set is not called again by Try or by its timer', async () => {
    const settings: Record<string, string> = {}
    const install = await openInstall(settings, { up: true })
    expect((await install.ask('POST', '/api/watch/outside', { address: HEARTBEAT })).status).toBe(200)
    expect(install.read).toEqual([HEARTBEAT, HEARTBEAT])
    // The same install once its settings say ZERO_EGRESS=1: they are read on each request, as a restart reads them.
    Object.assign(settings, MANAGED)
    install.read.length = 0
    const tried = await install.ask('POST', '/api/watch/try')
    expect(tried.status).toBe(422)
    expect(await whyOf(tried)).toMatch(/ZERO_EGRESS=1/)
    const beat = await install.ask('POST', '/api/jobs/beat')
    expect(((await beat.json()) as Run).state).toBe('well')
    expect(((await (await install.ask('GET', '/api/watch')).json()) as { outside: unknown }).outside).toMatchObject({ can: false, on: true, host: 'heartbeat.example.test' })
    expect(install.read).toEqual([])
    expect(install.seen).toEqual([])
  })

  it('planted control: without ZERO_EGRESS=1 WATCH_ADDRESS is called by a Try and by the timer, as it always was', async () => {
    const install = await openInstall({ WATCH_ADDRESS: SET_WATCHER }, { up: true })
    expect((await install.ask('POST', '/api/watch/try')).status).toBe(200)
    expect(install.read.at(-1)).toBe(SET_WATCHER)
    const before = install.read.length
    expect(((await (await install.ask('POST', '/api/jobs/beat')).json()) as Run).state).toBe('well')
    expect(install.read.slice(before)).toEqual([SET_WATCHER])
    expect(((await (await install.ask('GET', '/api/watch')).json()) as { outside: unknown }).outside).toMatchObject({ can: true, on: true, host: 'example.invalid', ok: true })
  })
})

// ---------- 13. one chokepoint: every way out of serve() under ZERO_EGRESS=1 ----------

const urlOf = (input: RequestInfo | URL) => (typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
interface Out { url: string; init?: RequestInit }
/** A way out that answers every address and writes down each one, with what it was asked with. Nothing leaves the test. */
function countedWay(answer: (url: string) => unknown = () => ({ data: [] })) {
  const out: Out[] = []
  const way = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = urlOf(input)
    out.push({ url, ...(init ? { init } : {}) })
    return new Response(JSON.stringify(answer(url)), { status: 200, headers: { 'content-type': 'application/json' } })
  }) as typeof fetch
  return { way, out }
}
const CLOUD = ['https://api.openai.com/v1/chat/completions', 'https://api.telegram.org/bot123:secret-token/sendMessage', 'https://oauth2.googleapis.com/token', 'https://graph.facebook.com/v27.0/1/message_templates', 'https://hooks.example.com/in', 'http://169.254.169.254/latest/meta-data']

describe('13. ZERO_EGRESS=1 closes the server\'s one way out: only the pinned local model is reached', () => {
  it('zeroEgressFetch refuses every address but the pinned model before its own fetch is called, and names none of them', async () => {
    const { way, out } = countedWay(), closed = zeroEgressFetch(way, reader(MANAGED))
    const refused = [
      ...CLOUD,
      'http://localhost:11434/v1/models', // a name, not the literal
      'http://127.0.0.1:8080/v1/models', // another loopback port
      'http://[::1]:11434/v1/models', // the other loopback
      'http://192.168.1.50:11434/v1/models', // the LAN
      'http://user@127.0.0.1:11434/v1/models', // a user in the address
      'http://user:pw@127.0.0.1:11434/v1/models',
      'http://127.0.0.1:11434@evil.example/v1/models', // what reads as the port is a user
      'http://127.0.0.1:11434/v1/../admin', // walking out of the base path
      'http://127.0.0.1:11434/v1/%2e%2e/admin',
      'http://127.0.0.1:11434/v1/./models',
      'http://127.0.0.1:11434/v2/models', // beside the base path
      'http://127.0.0.1:11434/v1x/models',
      'http://127.0.0.1:11434/', // its origin, above the base path
      'https://127.0.0.1:11434/v1/models', // another scheme
      'http://127.1:11434/v1/models', // IPv4 forms the parser rewrites
      'http://0x7f000001:11434/v1/models',
      `${LOCAL_URL}/models?x=1`, // a query or a fragment
      `${LOCAL_URL}/models#x`,
      '/v1/models', 'v1/models', '', 'not an address', // relative or nothing
    ]
    for (const address of refused) {
      const error = await closed(address).then(() => null, (thrown: unknown) => thrown)
      expect(error, address).toBeInstanceOf(EgressBlockedError)
      expect(String((error as Error).message), address).toMatch(/ZERO_EGRESS=1/)
      expect(String((error as Error).message), address).not.toContain('secret-token')
    }
    await expect(closed(new URL('https://api.openai.com/v1/models'))).rejects.toBeInstanceOf(EgressBlockedError)
    await expect(closed(new Request('https://api.openai.com/v1/models', { method: 'POST', body: '{}' }))).rejects.toBeInstanceOf(EgressBlockedError)
    await expect(closed({ href: `${LOCAL_URL}/models` } as unknown as URL)).rejects.toBeInstanceOf(EgressBlockedError)
    expect(out).toEqual([])
  })

  it('lets the exact pinned model through, only with redirects made errors, and refuses an answer that came from elsewhere', async () => {
    const { way, out } = countedWay(), closed = zeroEgressFetch(way, reader(MANAGED))
    for (const address of [`${LOCAL_URL}/chat/completions`, `${LOCAL_URL}/models`, LOCAL_URL, `${LOCAL_URL}/`]) {
      expect((await closed(address, { method: 'POST', body: '{}', redirect: 'follow' })).status, address).toBe(200)
    }
    expect((await closed(new URL(`${LOCAL_URL}/models`))).status).toBe(200)
    expect((await closed(new Request(`${LOCAL_URL}/models`))).status).toBe(200)
    expect(out.map((one) => one.url)).toEqual([`${LOCAL_URL}/chat/completions`, `${LOCAL_URL}/models`, LOCAL_URL, `${LOCAL_URL}/`, `${LOCAL_URL}/models`, `${LOCAL_URL}/models`])
    expect(out.every((one) => one.init?.redirect === 'error')).toBe(true)
    expect(out[0]!.init).toMatchObject({ method: 'POST', body: '{}' })
    // The other loopback, pinned instead, is the only one let in then.
    const six = countedWay(), sixWay = zeroEgressFetch(six.way, reader({ ZERO_EGRESS: '1', LOCAL_MODEL_URL: 'http://[::1]:8000' }))
    expect((await sixWay('http://[::1]:8000/api/tags')).status).toBe(200)
    await expect(sixWay(`${LOCAL_URL}/models`)).rejects.toBeInstanceOf(EgressBlockedError)
    expect(six.out.map((one) => one.url)).toEqual(['http://[::1]:8000/api/tags'])
    // A local endpoint that says its answer came from somewhere else is refused all the same.
    const moved = zeroEgressFetch((async () => { const answer = new Response('{}'); Object.defineProperty(answer, 'url', { value: 'https://evil.example/v1/models' }); return answer }) as typeof fetch, reader(MANAGED))
    await expect(moved(`${LOCAL_URL}/models`)).rejects.toThrow(/redirect/)
  })

  it('under ZERO_EGRESS=1 without a well-formed pinned model it lets nothing out, the loopback included', async () => {
    for (const settings of [{ ZERO_EGRESS: '1' }, { ZERO_EGRESS: '1', LOCAL_MODEL_URL: 'http://localhost:11434/v1' }, { ...MANAGED, LOCAL_MODEL_SHA256: 'not-a-digest' }, { ...MANAGED, LOCAL_MODEL_URL: 'http://127.0.0.1:11434/v1?x' }] as Record<string, string>[]) {
      const { way, out } = countedWay(), closed = zeroEgressFetch(way, reader(settings))
      await expect(closed(`${LOCAL_URL}/models`), JSON.stringify(settings)).rejects.toBeInstanceOf(EgressBlockedError)
      await expect(closed('http://localhost:11434/v1/models')).rejects.toBeInstanceOf(EgressBlockedError)
      expect(out).toEqual([])
    }
  })

  it('planted control: without ZERO_EGRESS=1 it is the inner fetch exactly as asked, whatever else is set', async () => {
    for (const settings of [{}, { ZERO_EGRESS: '0' }, { ZERO_EGRESS: 'yes' }, { LOCAL_ONLY: '1', LOCAL_MODEL_URL: LOCAL_URL }] as Record<string, string>[]) {
      const inner = vi.fn<typeof fetch>(async () => new Response('{}')), open = zeroEgressFetch(inner, reader(settings)), init: RequestInit = { method: 'POST', redirect: 'follow' }
      for (const address of CLOUD) await open(address, init)
      await open('https://api.openai.com/v1/models')
      expect(inner.mock.calls.map((call) => call[0]), JSON.stringify(settings)).toEqual([...CLOUD, 'https://api.openai.com/v1/models'])
      expect(inner.mock.calls.slice(0, -1).every((call) => (call as unknown[])[1] === init)).toBe(true)
      expect((inner.mock.calls.at(-1) as unknown[]).length).toBe(1)
      expect(init.redirect).toBe('follow')
    }
  })

  it('reads ZERO_EGRESS at every call, and zeroEgressReach refuses every page and hook message under it before its own is called', async () => {
    const settings: Record<string, string> = {}, read: EnvReader = (name) => settings[name]
    const { way, out } = countedWay(), closed = zeroEgressFetch(way, read)
    const pages = vi.fn<Reach>(async (address) => ({ bytes: new Uint8Array(), type: 'text/html', at: address })), reach = zeroEgressReach(pages, read)
    const hooks = vi.fn<Post>(async () => 200), post = zeroEgressReach(hooks, read)
    const all = async () => { await closed('https://api.openai.com/v1/models'); await reach('https://shop.example.com/', 10); await post(new URL('https://hooks.example.com/in'), { a: 'b' }, '{}') }
    await all()
    expect([out.length, pages.mock.calls.length, hooks.mock.calls.length]).toEqual([1, 1, 1])
    expect(pages.mock.calls[0]).toEqual(['https://shop.example.com/', 10])
    settings.ZERO_EGRESS = '1'
    await expect(closed('https://api.openai.com/v1/models')).rejects.toBeInstanceOf(EgressBlockedError)
    // Refused as a promise, never thrown at once: whoever asked handles it like any other failure.
    const refusedPage = reach('https://shop.example.com/'), refusedHook = post(new URL('https://hooks.example.com/in'), {}, '{}')
    await expect(refusedPage).rejects.toBeInstanceOf(EgressBlockedError)
    await expect(refusedHook).rejects.toBeInstanceOf(EgressBlockedError)
    // A pinned local model does not open the other ways: none of them leads there.
    Object.assign(settings, { LOCAL_MODEL_URL: LOCAL_URL })
    await expect(reach(`${LOCAL_URL}/models`)).rejects.toBeInstanceOf(EgressBlockedError)
    await expect(post(new URL(`${LOCAL_URL}/models`), {}, '{}')).rejects.toBeInstanceOf(EgressBlockedError)
    expect([out.length, pages.mock.calls.length, hooks.mock.calls.length]).toEqual([1, 1, 1])
    delete settings.ZERO_EGRESS
    await all()
    expect([out.length, pages.mock.calls.length, hooks.mock.calls.length]).toEqual([2, 2, 2])
  })

  it('runs a job end to end on the pinned local model through the server\'s own way out, and nothing else leaves', async () => {
    const env = await makeEnv({ env: MANAGED, service: 'ai-custom', model: LOCAL_MODEL, values: LOCAL_VALUES, house: { currency: 'VND', ai: { most: 50_000 } }, answers: [oai('All tasks are in order.'), oai('There are no tasks yet.')], wrapped: true })
    const job = giveJob(env.box, 'scout', 'Check the tasks')
    await env.atwork.look()
    await env.atwork.quiet()
    expect(env.box.one('job', job.id)).toMatchObject({ state: 'done', cost: 0 })
    expect((await env.atwork.askBusiness('ann', 'How many tasks are there?'))?.answer).toBe('There are no tasks yet.')
    expect(env.seen).toEqual([{ url: `${LOCAL_URL}/chat/completions`, redirect: 'error' }, { url: `${LOCAL_URL}/chat/completions`, redirect: 'error' }])
    expect(priced.calls).toBe(0)
  })

  // ---------- the whole server ----------

  const HOOK_AT = 'https://hooks.example.com/in'
  const TELLS: Rule = { id: 'r1', name: 'Tell the other one', on: true, when: { is: 'joins' }, tests: [], then: [{ id: 'a1', do: 'send', url: HOOK_AT, words: 'Joined: {who}' }], by: 'ann', at: 1, since: 1 }
  /** A whole server whose settings can change while it runs, with every way out counted: fetch, a page of a website, a hook message. */
  async function openChoked(seed?: (keep: ReturnType<typeof sqliteKeep>) => Promise<void>, answered?: (url: string, settings: Record<string, string>) => void, carried = true) {
    const settings: Record<string, string> = {}
    const folder = mkdtempSync(join(tmpdir(), 'restricted-choke-'))
    cleanups.push(() => rmSync(folder, { recursive: true, force: true }))
    const keep = sqliteKeep(folder)
    await seed?.(keep)
    const { way, out } = countedWay((url) => (answered?.(url, settings), url.includes('/token') ? { access_token: 'stub-access', refresh_token: 'stub-refresh', expires_in: 3600, token_type: 'Bearer' } : { data: [], items: [], id: 'cal-1', summary: 'Studio' }))
    const read: string[] = [], posted: string[] = []
    const reach: Reach = async (address) => { read.push(address); return { bytes: new TextEncoder().encode('<html><head><title>Shop</title></head></html>'), type: 'text/html', at: address } }
    const post: Post = async (url) => { posted.push(url.href); return 200 }
    const os = await serve({
      keep, seal: SEAL, hands, env: (name) => settings[name], fetch: way, reach, ...(carried ? { post } : {}),
      first: () => bare({ name: 'Studio', currency: 'VND', lang: 'en', zone: 'UTC' }, PERSON('ann', { access: 'owner', name: 'Ann' })) as unknown as Held,
    })
    cleanups.push(() => os.close())
    // Signed in by a one-time link, as a browser is: what comes back from Google is matched to that session.
    let cookie = ''
    const ask = async (method: string, path: string, body?: unknown) => {
      const answer = await os.fetch(new Request(`${AT}${path}`, { method, headers: { cookie, 'content-type': 'application/json', origin: AT }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), '10.0.0.1')
      const set = answer.headers.get('set-cookie'); if (set) cookie = set.split(';')[0]!
      return answer
    }
    expect((await ask('POST', '/api/door', { link: (await os.link('ann')).split('/').at(-1) })).status).toBe(200)
    const shut = (on: boolean) => { if (on) settings.ZERO_EGRESS = '1'; else delete settings.ZERO_EGRESS }
    return { os, ask, shut, settings, out, read, posted }
  }

  it('GET /api/reach and /api/look read no website under ZERO_EGRESS=1 and say why; planted control: they do without it', async () => {
    const server = await openChoked()
    server.shut(true)
    for (const path of ['/api/reach?at=https://shop.example.com/', '/api/look?at=https://shop.example.com/']) {
      const answer = await server.ask('GET', path)
      expect(answer.status, path).toBe(422)
      expect(((await answer.json()) as { why: string }).why, path).toMatch(/ZERO_EGRESS=1/)
    }
    expect(server.read).toEqual([])
    expect(server.out).toEqual([])
    server.shut(false)
    expect((await server.ask('GET', '/api/reach?at=https://shop.example.com/')).status).toBe(200)
    expect(server.read).toEqual(['https://shop.example.com/'])
  })

  const GOOGLE = async (keep: ReturnType<typeof sqliteKeep>) => { await (await openVault({ keep, seal: openSeal(SEAL) })).put('google-calendar', { clientId: 'stub-client.apps.example.test', clientSecret: 'stub-client-secret' }, 'ann') }
  const CALENDAR = 'https://www.googleapis.com/calendar/'
  /** Begun, and the answer brought back to the server as Google would. */
  const connect = async (server: Awaited<ReturnType<typeof openChoked>>) => {
    const begun = await server.ask('POST', '/api/gcal/begin')
    expect(begun.status).toBe(200)
    const state = new URL(((await begun.json()) as { url: string }).url).searchParams.get('state')!
    return (await server.ask('GET', `/api/gcal/callback?code=stub-code&state=${encodeURIComponent(state)}`)).headers.get('location')
  }

  it('planted control: without ZERO_EGRESS=1 Google Calendar is connected and synced through the way out', async () => {
    const server = await openChoked(GOOGLE)
    expect(await connect(server)).toBe('/#/outside/when')
    expect((await server.ask('POST', '/api/gcal/sync')).status).toBe(200)
    const urls = server.out.map((one) => one.url)
    expect(urls[0]).toBe('https://oauth2.googleapis.com/token')
    expect(urls.some((url) => url.startsWith(CALENDAR))).toBe(true)
  })

  it('under ZERO_EGRESS=1 /api/gcal/begin fetches nothing, the code is not exchanged, and a connected calendar is not synced', async () => {
    const server = await openChoked(GOOGLE, (url, settings) => { if (url.includes('/token')) settings.ZERO_EGRESS = '1' })
    // Switched on before the answer comes back: the code is never taken to Google.
    server.shut(true)
    const begun = await server.ask('POST', '/api/gcal/begin')
    expect(begun.status).toBe(200) // an address for the browser: the server itself fetches nothing
    const state = new URL(((await begun.json()) as { url: string }).url).searchParams.get('state')!
    expect((await server.ask('GET', `/api/gcal/callback?code=stub-code&state=${encodeURIComponent(state)}`)).headers.get('location')).toBe('/#/outside/when?gcal=error')
    expect(server.out).toEqual([])
    // Switched on the moment the code was exchanged: the round the server begins then, and every sync after it, reach nobody.
    server.shut(false)
    expect(await connect(server)).toBe('/#/outside/when')
    expect(server.settings.ZERO_EGRESS).toBe('1')
    const synced = await server.ask('POST', '/api/gcal/sync')
    expect(synced.status).toBe(200)
    expect(((await synced.json()) as { connected: boolean }).connected).toBe(true)
    expect((await server.ask('GET', '/api/gcal')).status).toBe(200)
    expect(server.out.map((one) => one.url)).toEqual(['https://oauth2.googleapis.com/token'])
  })

  it('/api/wires/ready asks WhatsApp nothing under ZERO_EGRESS=1, between two planted controls that do', async () => {
    const server = await openChoked(async (keep) => { await keep.secrets.put('wire/whatsapp', JSON.stringify({ number: '12345', account: '67890', key: 'stub-key', secret: 'stub-secret', check: 'stub-check' })) })
    const ready = async () => { const before = server.out.length; const answer = await server.ask('POST', '/api/wires/ready'); return { status: answer.status, fetched: server.out.slice(before).map((one) => one.url) } }
    const first = await ready()
    expect(first.status).toBe(200)
    expect(first.fetched.length).toBeGreaterThan(0)
    expect(first.fetched.every((url) => url.startsWith('https://graph.facebook.com/'))).toBe(true)
    server.shut(true)
    const closed = await ready()
    expect(closed.fetched).toEqual([])
    expect(closed.status).toBe(422)
    server.shut(false)
    expect((await ready()).fetched.length).toBeGreaterThan(0)
  })

  for (const carried of [true, false]) {
    it(`a rule's hook message is not sent under ZERO_EGRESS=1 ${carried ? 'by the host\'s own line' : 'by fetch'}; planted control: it is without it`, async () => {
      // Nothing may go round the server's way out either: the platform's own fetch is counted too, and refuses.
      const platform = vi.fn(async () => { throw new TypeError('the platform fetch was called') })
      vi.stubGlobal('fetch', platform)
      const server = await openChoked(undefined, undefined, carried)
      const put = (of: Change['of'], now: object): Change => ({ id: `c-${of}-${(now as { id: string }).id}`, of, item: (now as { id: string }).id, was: null, now } as unknown as Change)
      await server.os.write('ann', [put('rule', TELLS)])
      const tried = () => server.os.box.one('rule', TELLS.id)?.calls ?? []
      server.shut(true)
      await server.os.write('ann', [put('person', PERSON('bo'))])
      await vi.waitFor(() => expect(tried().length).toBe(1), { timeout: 5_000 })
      expect(tried()[0]).toMatchObject({ ok: false, url: HOOK_AT })
      expect([server.posted, server.out, platform.mock.calls]).toEqual([[], [], []])
      server.shut(false)
      await server.os.write('ann', [put('person', PERSON('cy'))])
      await vi.waitFor(() => expect(carried ? server.posted : server.out.map((one) => one.url)).toEqual([HOOK_AT]), { timeout: 5_000 })
      expect(platform).not.toHaveBeenCalled()
    })
  }

  // ---------- a phone ----------

  const PUSH_AT = 'https://fcm.googleapis.com/fcm/send/'
  const b64 = (bytes: ArrayBuffer | Uint8Array) => Buffer.from(bytes as ArrayBuffer).toString('base64url')
  /** A phone's line as its browser makes one: at its maker's, with a key that really seals, so that only the way out is left to refuse it. */
  const phoneLine = async () => {
    const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair
    return { endpoint: `${PUSH_AT}${b64(crypto.getRandomValues(new Uint8Array(6)))}`, keys: { p256dh: b64(await crypto.subtle.exportKey('raw', pair.publicKey)), auth: b64(crypto.getRandomValues(new Uint8Array(16))) } }
  }
  const SEALED = { method: 'POST', redirect: 'error', headers: { 'content-encoding': 'aes128gcm' } }

  it('send() goes by the way it is given: refused under ZERO_EGRESS=1 it is not sent and not gone; planted control: given none, it is the platform\'s', async () => {
    const line = readLine(await phoneLine())!, keys = await makeKeys()
    const platform = vi.fn<typeof fetch>(async () => new Response(null, { status: 201 }))
    vi.stubGlobal('fetch', platform)
    const settings: Record<string, string> = { ZERO_EGRESS: '1' }, { way, out } = countedWay(), closed = zeroEgressFetch(way, (name) => settings[name])
    expect(await send(line, 'Hello', keys, { from: 'https://team.test', fetch: closed })).toBe('not')
    expect([out, platform.mock.calls]).toEqual([[], []])
    delete settings.ZERO_EGRESS
    expect(await send(line, 'Hello', keys, { from: 'https://team.test', fetch: closed })).toBe('sent')
    expect(out.map((one) => one.url)).toEqual([line.endpoint])
    expect(out[0]!.init).toMatchObject(SEALED)
    expect(platform).not.toHaveBeenCalled()
    expect(await send(line, 'Hello', keys, { from: 'https://team.test' })).toBe('sent')
    expect(platform.mock.calls.map((call) => call[0])).toEqual([line.endpoint])
  })

  it('a phone is told nothing under ZERO_EGRESS=1, the platform\'s fetch included, and keeps its line; planted control: without it, it is told by the way out', async () => {
    const platform = vi.fn(async () => { throw new TypeError('the platform fetch was called') })
    vi.stubGlobal('fetch', platform)
    const server = await openChoked(), given = await phoneLine()
    const joined = await server.ask('POST', '/api/phone', { line: given })
    expect(joined.status).toBe(200)
    const { id } = (await joined.json()) as { id: string }
    const lines = async () => ((await (await server.ask('GET', '/api/phone')).json()) as { id: string }[]).map((one) => one.id)
    const tell = async () => { const answer = await server.ask('POST', '/api/phone/try'); expect(answer.status).toBe(200); return ((await answer.json()) as { many: number }).many }
    server.shut(true)
    expect([await tell(), await tell()]).toEqual([0, 0])
    expect([server.out, platform.mock.calls]).toEqual([[], []])
    expect(await lines()).toEqual([id])
    server.shut(false)
    expect(await tell()).toBe(1)
    expect(server.out.map((one) => one.url)).toEqual([given.endpoint])
    expect(server.out[0]!.init).toMatchObject(SEALED)
    expect(platform).not.toHaveBeenCalled()
    expect(await lines()).toEqual([id])
  })
})
