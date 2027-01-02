// @vitest-environment node
// Live Bedrock v3.51.0 runtime plugs wired into Agency OS callsites:
// 1) send-wall enforces owner send consent, outbound content/link walls, and delivery receipts in server/send.ts
// 2) spend-breaker enforces daily/period budget caps and settles actual spend in server/at-work.ts
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Person, Table } from '../workspace/src/base/model.ts'
import { openDoor } from '../workspace/src/masks/door.ts'
import { USUAL, type SendRules } from '../workspace/src/send/names.ts'
import { AI_SPEND_SCOPE, openAtWork } from '../workspace/src/server/at-work.ts'
import { budgetReport, evidence, revokeSendConsent, setBudget } from '../workspace/src/server/foundation.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { openSend } from '../workspace/src/server/send.ts'
import type { Values } from '../workspace/src/server/vault.ts'
import { folder, shutAll, team } from './workspace-ways-kit.ts'

const cleanups: (() => Promise<void>)[] = []
afterEach(async () => {
  shutAll()
  for (const fn of cleanups.splice(0).reverse()) await fn().catch(() => {})
})

const NOON = Date.UTC(2026, 11, 1, 12, 0, 0)
const DAY_START = Date.UTC(2026, 11, 1, 0, 0, 0)
const DAY_END = Date.UTC(2026, 11, 2, 0, 0, 0)
const EMAIL_ON: SendRules = { ...USUAL, on: { whatsapp: false, email: true, sms: false, telegram: false, zalo: false } }

describe('Bedrock v3.51.0 send-wall wired into server/send.ts', () => {
  it('allows owner-approved clean outbound mail, records receipt evidence, and blocks unsafe or consent-revoked sends', async () => {
    const held = team()
    const box = new Box(memorySource(), { ...held, house: held.house!.map((one) => ({ ...one, zone: 'UTC' })) })
    const keep = sqliteKeep(folder())
    cleanups.push(() => keep.close())
    const sentBodies: string[] = []
    const send = await openSend({
      keep,
      box,
      address: 'https://team.hearth.test/',
      vault: { get: async (id) => (id === 'email' ? { key: 're_test_key', from: 'hello@hearth.test' } : null), list: async () => [] },
      fetch: (async (_url: string, init?: RequestInit) => {
        sentBodies.push(String(init?.body ?? ''))
        return Response.json({ id: `resend-${sentBodies.length}` })
      }) as unknown as typeof fetch,
    })

    // 1. Turning email on grants owner send consent in Bedrock's foundation_send_consent table.
    await send.setRules(EMAIL_ON, NOON)
    await send.add({ once: 'ok-1', way: 'email', to: 'mia@home.test', head: 'Order ready', words: 'Your parcel is ready for pickup.', kind: 'order', by: 'ann', alone: false }, NOON)
    expect(await send.look(() => NOON)).toBe(1)
    expect(sentBodies).toHaveLength(1)

    const report = await evidence(keep)
    const wall = report.rows.find((row) => row.id === 'send-wall')
    expect(wall?.evidence.some((line) => line.en.includes('Messages allowed out · 1'))).toBe(true)

    // 2. Planted fault: outbound message carrying a secret key is blocked by send-wall before reaching fetch.
    await send.add({ once: 'leak-1', way: 'email', to: 'mia@home.test', head: 'Key', words: ['-----BEGIN', 'PRIVATE KEY-----'].join(' '), kind: 'order', by: 'ann', alone: false }, NOON + 1000)
    // 3. Planted fault: outbound message carrying an unsafe magic-link URL is blocked by send-wall.
    await send.add({ once: 'link-1', way: 'email', to: 'mia@home.test', head: 'Sign in', words: ['Open https://shop.example.com/magic-link', '?tok', 'en=', 'sample', '123456'].join(''), kind: 'order', by: 'ann', alone: false }, NOON + 2000)
    expect(await send.look(() => NOON + 3000)).toBe(0)
    expect(sentBodies).toHaveLength(1)
    const { last } = await send.list(false, NOON + 3000)
    expect(last.filter((row) => row.why === 'private')).toHaveLength(2)

    // 4. Planted fault: revoking the Bedrock consent directly stops outbound sends even while out_rules stays enabled,
    //    and send.ts never writes extra rows into out_rules for consent tracking.
    const consentId = await keep.beside((run) => String([...run("SELECT id FROM foundation_send_consent WHERE channel = 'email' AND revoked_at IS NULL")][0]?.id ?? ''))
    expect(consentId.length).toBeGreaterThan(0)
    expect(await keep.beside((run) => [...run("SELECT key FROM out_rules WHERE key LIKE 'wall-consent/%'")])).toEqual([])
    await revokeSendConsent(keep, consentId, NOON + 4000)
    await send.add({ once: 'revoked-1', way: 'email', to: 'mia@home.test', head: 'After revoke', words: 'Should wait without consent.', kind: 'order', by: 'ann', alone: false }, NOON + 5000)
    expect(await send.look(() => NOON + 6000)).toBe(0)
    expect(sentBodies).toHaveLength(1)
    expect((await send.list(false, NOON + 6000)).waits).toBe(1)
  })
})

describe('Bedrock v3.51.0 spend-breaker wired into server/at-work.ts', () => {
  it('allows model calls within the daily spend budget and trips HARD_STOP once the cap is reached', async () => {
    const seen: unknown[] = []
    const server = createServer((req: IncomingMessage, res: ServerResponse) => {
      const chunks: Buffer[] = []
      req.on('data', (c: Buffer) => chunks.push(c))
      req.on('end', () => {
        seen.push(JSON.parse(Buffer.concat(chunks).toString('utf8')))
        // gpt-6.2-sol: $2/1M in, $10/1M out -> 10,000 in + 2,000 out = 40,000 micros = 4 cents USD.
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({
          id: `c-${seen.length}`,
          choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: `Reply ${seen.length}` } }],
          usage: { prompt_tokens: 10_000, completion_tokens: 2_000 },
        }))
      })
    })
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
    cleanups.push(() => new Promise<void>((done) => server.close(() => done())))
    const port = (server.address() as AddressInfo).port

    const dir = mkdtempSync(join(tmpdir(), 'spend-breaker-'))
    cleanups.push(async () => rmSync(dir, { recursive: true, force: true }))
    const keep = sqliteKeep(dir)
    cleanups.push(() => keep.close())

    const owner: Person = { id: 'ann', name: 'Ann', role: '', team: '', email: 'ann@team.test', access: 'owner' }
    const scout: Person = { id: 'scout', name: 'Scout', role: '', team: '', email: 'scout@team.test', access: 'member', agent: true, boss: 'ann', mind: { service: 'ai-custom', model: 'gpt-6.2-sol', on: true } }
    const tasks: Table = { id: 'tasks', name: 'Tasks', order: 1, fields: [{ id: 'task', name: 'Task', type: 'text' }] } as unknown as Table
    const start = bare({ name: 'Studio', currency: 'USD', lang: 'en', zone: 'UTC', ai: {} }, owner) as Record<string, unknown>
    const box = new Box(memorySource(), { ...start, person: [owner, scout], table: [tasks], row: [], job: [], deed: [], rate: [], room: [], message: [], thread: [], turn: [] } as never)
    box.me = 'ann'

    const models = await openDoor({ keep, box, now: () => NOON })
    const vault = { get: async (id: string): Promise<Values | null> => (id === 'ai-custom' ? { address: `http://127.0.0.1:${port}/v1`, key: 'sk-test-breaker', protocol: 'openai' } : null) }
    const atwork = openAtWork({
      box,
      keep,
      vault,
      models,
      rpc: async () => ({ jsonrpc: '2.0', id: 1, result: {} }),
      now: () => NOON,
      sleep: async () => {},
      guardAddress: async () => true,
    })

    // Set a 4-cent daily spend cap directly via Bedrock v3.51.0 spend-breaker.
    await setBudget(keep, { scope: AI_SPEND_SCOPE, capMinor: 4, currency: 'USD', startsAt: DAY_START, endsAt: DAY_END, setBy: 'Ann' }, NOON)

    // First call costs 4 cents -> allowed, settles 4 cents, trips HARD_STOP at 4/4.
    const first = await atwork.answerCustomer('Are you open today?', [])
    expect(first).toBe('Reply 1')
    expect(seen).toHaveLength(1)
    const afterFirst = await budgetReport(keep, AI_SPEND_SCOPE, NOON)
    expect(afterFirst?.spentMinor).toBe(4)
    expect(afterFirst?.level).toBe('HARD_STOP')

    // Planted fault: second call exceeds cap -> blocked BEFORE touching the model provider!
    const second = await atwork.answerCustomer('Do you deliver?', [])
    expect(second).toBeNull()
    expect(seen).toHaveLength(1)

    // Raising the daily cap clears HARD_STOP and lets the next call succeed.
    await setBudget(keep, { scope: AI_SPEND_SCOPE, capMinor: 10, currency: 'USD', startsAt: DAY_START, endsAt: DAY_END, setBy: 'Ann' }, NOON)
    const third = await atwork.answerCustomer('Do you deliver?', [])
    expect(third).toBe('Reply 2')
    expect(seen).toHaveLength(2)
    expect((await budgetReport(keep, AI_SPEND_SCOPE, NOON))?.spentMinor).toBe(8)
  })
})
