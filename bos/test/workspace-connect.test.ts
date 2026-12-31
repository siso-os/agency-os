// End-to-end proof for T-571:
// 1. Message sent to a test business's number (via apps/whatsapp-link's real Go server + fakeLink) shows in its own Inbox,
//    and an answer typed there arrives back on that business's fakeLink.
// 2. Two businesses running side-by-side never see each other's messages or cross-deliver replies.
// 3. Client-desk page and Task OS panels connect through the same self-declared block switch without rebuilding them.
// 4. A new business made with bin/new-os.mjs has whatsapp, client-desk and task-os ready and off; one that is given its address is on from the start.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { newOs } from '../bin/new-os.mjs'
import { bare } from '../workspace/src/bare.ts'
import type { Held, Person, Turn } from '../workspace/src/base/model.ts'
import { isOn } from '../workspace/src/own/block.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import type { OwnDoor } from '../workspace/src/server/own.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import whatsappDoor, { bridge as whatsappBridge, keys as whatsappKeys } from '../workspace/connect/whatsapp/server.ts'
import { jidFor, toCame } from '../workspace/connect/whatsapp/wire.ts'
import clientDeskDoor, { keys as clientDeskKeys } from '../workspace/connect/client-desk/server.ts'
import taskOsDoor, { keys as taskOsKeys } from '../workspace/connect/task-os/server.ts'
import { fetchTaskOsStatus, resolveTaskOsConfig } from '../workspace/connect/task-os/client.ts'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

const KIT = resolve(import.meta.dirname, '../..'), REPO = join(KIT, '../..')
const WA_LINK_DIR = join(REPO, 'apps/whatsapp-link')
const TASK_OS_DIR = join(REPO, 'packages/task-os')
const CACHE_ROOT = join(KIT, 'node_modules/.cache')
// The app behind WhatsApp and the task board stand beside the blocks, not in them: a copy of the blocks has neither, and says so instead of failing.
const HAS_LINK = existsSync(join(WA_LINK_DIR, 'go.mod')) && spawnSync('go', ['version']).status === 0
const HAS_TASKS = existsSync(join(TASK_OS_DIR, 'src/store.mjs'))
const AT = 'http://team.test'
const makeTemp = (prefix: string) => { mkdirSync(CACHE_ROOT, { recursive: true }); return mkdtempSync(join(CACHE_ROOT, prefix)) }

interface FakeGateway {
  url: string
  token: string
  inbound(msg: { chat: string; name: string; isGroup?: boolean; id: string; senderName?: string; text: string; ts?: number }): Promise<void>
  sent(): Promise<{ sent: string[]; texts: string[]; replies: string[] }>
  setState(state: { state: string; connected: boolean; loggedIn: boolean }): Promise<void>
  stop(): Promise<void>
}

/** The harness as one program, built before any clock runs: on a fresh machine Go fetches its modules first, and that is not the start of the harness. */
function buildHarness(folder: string): string {
  const program = join(folder, 'harness')
  const built = spawnSync('go', ['test', '-c', '-o', program, '.'], { cwd: WA_LINK_DIR, encoding: 'utf8', timeout: 280_000 })
  if (built.status !== 0) throw new Error(`the whatsapp-link harness did not build: ${built.error?.message ?? built.stderr}`)
  return program
}

async function startRealWhatsappLinkFake(program: string, label: string): Promise<FakeGateway> {
  const token = `tok-${label}-secret-value`
  const child: ChildProcess = spawn(program, ['-test.v', '-test.count=1', '-test.run', '^TestFakeLinkHarness$'], {
    cwd: WA_LINK_DIR,
    env: { ...process.env, WA_HARNESS: '1', WA_HARNESS_TOKEN: token },
    stdio: ['pipe', 'pipe', 'pipe'],
  })

  let stderr = ''
  child.stderr?.on('data', (chunk) => { stderr += String(chunk) })

  const ready = await new Promise<{ url: string; token: string }>((done, fail) => {
    const timeout = setTimeout(() => fail(new Error(`whatsapp-link harness timed out (${label}). stderr:\n${stderr}`)), 60_000)
    child.once('error', (err) => { clearTimeout(timeout); fail(err) })
    child.once('exit', (code) => { clearTimeout(timeout); fail(new Error(`whatsapp-link harness exited ${code} (${label}). stderr:\n${stderr}`)) })
    const rl = createInterface({ input: child.stdout! })
    rl.on('line', (line) => {
      const m = /^READY (\{.*\})$/.exec(line.trim())
      if (m) {
        clearTimeout(timeout)
        rl.close()
        done(JSON.parse(m[1]!) as { url: string; token: string })
      }
    })
  })

  return {
    url: ready.url,
    token: ready.token,
    async inbound(msg) {
      const res = await fetch(`${ready.url}/_harness/inbound`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(msg),
      })
      if (!res.ok) throw new Error(`inbound failed: ${res.status} ${await res.text()}`)
    },
    async sent() {
      const res = await fetch(`${ready.url}/_harness/sent`)
      return (await res.json()) as { sent: string[]; texts: string[]; replies: string[] }
    },
    async setState(state) {
      const res = await fetch(`${ready.url}/_harness/state`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(state),
      })
      if (!res.ok) throw new Error(`state failed: ${res.status}`)
    },
    async stop() {
      await fetch(`${ready.url}/_harness/stop`, { method: 'POST' }).catch(() => {})
      await new Promise<void>((done) => {
        const timer = setTimeout(() => { child.kill('SIGTERM'); done() }, 5_000)
        child.once('exit', () => { clearTimeout(timer); done() })
      })
    },
  }
}

describe('Agency OS connect modules (whatsapp-link, client-desk, task-os)', () => {
  const folders: string[] = []
  const servers: Served[] = []
  const httpServers: Server[] = []
  const gateways: FakeGateway[] = []

  afterEach(async () => {
    for (const os of servers.splice(0)) await os.close().catch(() => {})
    for (const gw of gateways.splice(0)) await gw.stop().catch(() => {})
    for (const srv of httpServers.splice(0)) await new Promise<void>((done) => srv.close(() => done()))
    for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true })
  })

  const makeOwnDoors = (): Record<string, OwnDoor> => ({
    whatsapp: { open: whatsappDoor, bridge: whatsappBridge, keys: whatsappKeys },
    'client-desk': { open: clientDeskDoor, keys: clientDeskKeys },
    'task-os': { open: taskOsDoor, keys: taskOsKeys },
  })

  async function startBusiness(name: string, envMap: Record<string, string>) {
    const dir = makeTemp(`bos-connect-${name}-`)
    folders.push(dir)
    const first = (): Held => {
      const held = bare({ name, places: ['+whatsapp', '+client-desk', '+task-os'] }, { id: 'ann', name: 'Ann Lee' })
      const member: Person = { id: 'bob', name: 'Bob Park', role: 'Staff', team: '', email: 'bob@harbour.test', access: 'member' }
      const guest: Person = { id: 'gus', name: 'Gus Guest', role: '', team: '', email: 'gus@harbour.test', access: 'guest' }
      return { ...held, person: [...held.person!, member, guest] }
    }
    const os = await serve({
      keep: sqliteKeep(dir),
      first,
      own: makeOwnDoors(),
      env: (key) => envMap[key],
    })
    servers.push(os)

    const enter = async (who: string) => {
      const link = (await os.link(who)).split('/').at(-1)!
      const got = await os.fetch(new Request(`${AT}/api/door`, {
        method: 'POST',
        headers: { origin: AT },
        body: JSON.stringify({ link }),
      }), '10.0.0.1')
      const cookie = got.headers.get('set-cookie')!.split(';')[0]!
      return (method: string, path: string, body?: unknown) => os.fetch(new Request(`${AT}/api${path}`, {
        method,
        headers: { cookie, origin: AT, ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      }), '10.0.0.1')
    }
    const ann = await enter('ann')
    const bob = await enter('bob')
    const gus = await enter('gus')
    const all = async (ask = ann) => ((await (await ask('GET', '/all')).json()) as { held: Held }).held
    return { os, ann, bob, gus, all }
  }

  it('converts whatsapp-link messages cleanly and maps thread JIDs for 1:1 and group chats', () => {
    const direct = toCame({ jid: '12025550120@s.whatsapp.net', name: 'Mina Tran', isGroup: false }, {
      chat: '12025550120@s.whatsapp.net', id: 'm1', fromMe: false, ts: 1766480000, kind: 'text', text: 'Hello there',
    })
    expect(direct).toMatchObject({ id: 'm1', at: 1766480000000, who: { user: '12025550120@s.whatsapp.net', phone: '12025550120', name: 'Mina Tran' }, words: 'Hello there' })
    expect(jidFor({ who: { user: '12025550120@s.whatsapp.net', phone: '12025550120', name: 'Mina' } })).toBe('12025550120@s.whatsapp.net')
    expect(jidFor({ who: { phone: '+1 202 555 0120', name: 'Mina' } })).toBe('12025550120@s.whatsapp.net')
    expect(toCame({ jid: '12025550120@s.whatsapp.net', name: 'Mina', isGroup: false }, {
      chat: '12025550120@s.whatsapp.net', id: 'm2', fromMe: true, ts: 1766480001, kind: 'text', text: 'own echo',
    })).toBeNull()
    expect(toCame({ jid: 'status@broadcast', name: 'Status', isGroup: false }, {
      chat: 'status@broadcast', id: 'm3', fromMe: false, ts: 1766480002, kind: 'text', text: 'status',
    })).toBeNull()
  })

  it.skipIf(!HAS_LINK)('proves the end-to-end message loop and strict isolation across two businesses with real whatsapp-link fakeLink', async () => {
    const folder = makeTemp('wa-harness-'); folders.push(folder)
    const harness = buildHarness(folder)
    const waA = await startRealWhatsappLinkFake(harness, 'biz-a')
    const waB = await startRealWhatsappLinkFake(harness, 'biz-b')
    gateways.push(waA, waB)

    const bizA = await startBusiness('Harbour North', { WA_LINK_URL: waA.url, WA_LINK_TOKEN: waA.token })
    const bizB = await startBusiness('Harbour South', { WA_LINK_URL: waB.url, WA_LINK_TOKEN: waB.token })

    // 1. Both businesses report connected & sending enabled, and NEVER leak their API tokens.
    const statusAText = await (await bizA.ann('GET', '/own/whatsapp/status')).text()
    expect(statusAText).not.toContain(waA.token)
    expect(JSON.parse(statusAText)).toMatchObject({ configured: true, enabled: true, reachable: true, connected: true, sendEnabled: true })
    expect((await bizA.gus('GET', '/own/whatsapp/status')).status).toBe(403)
    expect((await bizA.bob('POST', '/own/whatsapp/pair', {})).status).toBe(403)

    // 2. Inbound message to Business A's number arrives in Business A's Inbox via live SSE + real connector.
    await waA.inbound({
      chat: '12025550120@s.whatsapp.net',
      name: 'Mina Tran',
      id: 'wa-in-a1',
      text: 'Can I book Tuesday at 3pm?',
    })
    await vi.waitFor(async () => {
      const heldA = await bizA.all()
      expect(heldA.thread ?? []).toHaveLength(1)
      expect(heldA.turn ?? []).toHaveLength(1)
    }, { timeout: 15_000 })

    const heldA1 = await bizA.all()
    const threadA = heldA1.thread![0]!
    const turnInA = heldA1.turn![0]!
    expect(threadA).toMatchObject({ wire: 'whatsapp', state: 'open', who: { name: 'Mina Tran', phone: '12025550120', user: '12025550120@s.whatsapp.net' } })
    expect(turnInA).toMatchObject({ way: 'in', words: 'Can I book Tuesday at 3pm?', from: 'wa-in-a1' })

    // Business B MUST NOT see Business A's message.
    await bizB.ann('POST', '/own/whatsapp/sync', {})
    const heldB1 = await bizB.all()
    expect(heldB1.thread ?? []).toEqual([])
    expect(heldB1.turn ?? []).toEqual([])

    // 3. Inbound message to Business B's number arrives ONLY in Business B's Inbox.
    await waB.inbound({
      chat: '12025550121@s.whatsapp.net',
      name: 'Devon Reed',
      id: 'wa-in-b1',
      text: 'Is my parcel ready for pickup?',
    })
    await vi.waitFor(async () => {
      const heldB = await bizB.all()
      expect(heldB.thread ?? []).toHaveLength(1)
      expect(heldB.turn ?? []).toHaveLength(1)
    }, { timeout: 15_000 })

    const heldB2 = await bizB.all()
    const threadB = heldB2.thread![0]!
    const turnInB = heldB2.turn![0]!
    expect(threadB.who.name).toBe('Devon Reed')
    expect(turnInB.words).toBe('Is my parcel ready for pickup?')

    // Business A still sees ONLY Mina Tran's thread.
    await bizA.ann('POST', '/own/whatsapp/sync', {})
    const heldA2 = await bizA.all()
    expect(heldA2.thread!.map((t) => t.who.name)).toEqual(['Mina Tran'])

    // 4. Reply typed in Business A's Inbox arrives on Business A's fakeLink, NEVER on Business B's.
    const replyA: Turn = {
      id: 'reply-a1',
      thread: threadA.id,
      way: 'out',
      by: 'ann',
      at: Date.now(),
      words: 'Yes, Tuesday at 3pm is confirmed.',
      state: 'sending',
      to: turnInA.id,
    }
    expect((await bizA.ann('POST', '/changes', {
      changes: [{ id: 'ch-reply-a1', of: 'turn', item: replyA.id, was: null, now: replyA, by: 'ann', at: Date.now() }],
    })).status).toBe(200)

    await vi.waitFor(async () => {
      const held = await bizA.all()
      expect(held.turn!.find((t) => t.id === 'reply-a1')).toMatchObject({ state: 'sent', from: 'SENT1' })
    }, { timeout: 15_000 })

    expect(await waA.sent()).toEqual({
      sent: ['12025550120@s.whatsapp.net'],
      texts: ['Yes, Tuesday at 3pm is confirmed.'],
      replies: ['wa-in-a1'],
    })
    expect(await waB.sent()).toEqual({ sent: null, texts: null, replies: null })

    // 5. Reply typed in Business B's Inbox arrives ONLY on Business B's fakeLink.
    const replyB: Turn = {
      id: 'reply-b1',
      thread: threadB.id,
      way: 'out',
      by: 'ann',
      at: Date.now(),
      words: 'Ready at counter 2.',
      state: 'sending',
      to: turnInB.id,
    }
    expect((await bizB.ann('POST', '/changes', {
      changes: [{ id: 'ch-reply-b1', of: 'turn', item: replyB.id, was: null, now: replyB, by: 'ann', at: Date.now() }],
    })).status).toBe(200)

    await vi.waitFor(async () => {
      const held = await bizB.all()
      expect(held.turn!.find((t) => t.id === 'reply-b1')).toMatchObject({ state: 'sent', from: 'SENT1' })
    }, { timeout: 15_000 })

    expect(await waB.sent()).toEqual({
      sent: ['12025550121@s.whatsapp.net'],
      texts: ['Ready at counter 2.'],
      replies: ['wa-in-b1'],
    })
    expect((await waA.sent()).texts).toEqual(['Yes, Tuesday at 3pm is confirmed.'])

    // 6. Owner pairing QR flow works on whatsapp-link when pairing is started.
    await waA.setState({ state: 'needs_qr', connected: false, loggedIn: false })
    const pairRes = await (await bizA.ann('POST', '/own/whatsapp/pair', {})).json() as { ok: boolean; state: string }
    expect(pairRes).toMatchObject({ ok: true, state: 'pairing' })
    const qrRes = await (await bizA.ann('GET', '/own/whatsapp/qr')).json() as { ok: boolean; active: boolean; png?: string }
    expect(qrRes.ok).toBe(true)
    expect(qrRes.active).toBe(true)
    expect(qrRes.png).toMatch(/^data:image\/png;base64,/)

    // 7. Switching off the whatsapp block shuts the door and stops further inbound sync.
    const houseA = bizA.os.box.one('house', 'house')!
    await bizA.os.write('ann', [{
      id: 'ch-off-wa',
      of: 'house',
      item: 'house',
      was: houseA,
      now: { ...houseA, places: ['-whatsapp'] },
      by: 'ann',
      at: Date.now(),
    }])
    expect((await bizA.ann('GET', '/own/whatsapp/status')).status).toBe(404)
  })

  it.skipIf(!HAS_TASKS)('connects client-desk page and real Task OS board through the same block switch without leaking keys', async () => {
    // Start a stand-in client-desk status page server (using client-desk's feed/page contract).
    const deskKey = 'desk-look-secret-0123456789abcdef'
    let sawCookie = ''
    const deskSrv = createServer((req, res) => {
      sawCookie = String(req.headers.cookie ?? '')
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({
        title: 'Quay Client Status',
        items: [
          { id: 'c1', title: 'Dock booking calendar', stage: 'check', note: 'Ready to review on staging' },
          { id: 'c2', title: 'Receipt printer setup', stage: 'doing' },
        ],
      }))
    })
    await new Promise<void>((done) => deskSrv.listen(0, '127.0.0.1', done))
    httpServers.push(deskSrv)
    const deskUrl = `http://127.0.0.1:${(deskSrv.address() as AddressInfo).port}`

    // Start a REAL packages/task-os server (`serve.mjs` + in-memory `store.mjs`).
    const { openStore } = await import(/* @vite-ignore */ pathToFileURL(join(TASK_OS_DIR, 'src/store.mjs')).href) as { openStore: (db: string) => any }
    const { server: taskServer } = await import(/* @vite-ignore */ pathToFileURL(join(TASK_OS_DIR, 'src/serve.mjs')).href) as { server: (houses: any[], opts: any) => Server }
    const store = openStore(':memory:')
    const nowIso = new Date().toISOString()
    store.run(
      `insert into work (id, title, distance, priority, asked_at, made_at, moved_at, said_state) values (?, ?, ?, ?, ?, ?, ?, ?)`,
      'T-1', 'Check mooring lines before Friday', 'now', 'P1', nowIso, nowIso, nowIso, null,
    )
    store.run(
      `insert into work (id, title, distance, priority, asked_at, made_at, moved_at, checked_at, yours) values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      'T-2', 'Confirm winter berth list', 'month', 'P2', nowIso, nowIso, nowIso, nowIso, 'Confirm the berth assignments',
    )
    const house = { id: 'quay', name: 'Quay Harbour', db: ':memory:', goals: [], people: ['Ann'] }
    const tSrv = taskServer([house], { stores: [store] })
    await new Promise<void>((done) => tSrv.listen(0, '127.0.0.1', done))
    httpServers.push(tSrv)
    const taskUrl = `http://127.0.0.1:${(tSrv.address() as AddressInfo).port}`

    const biz = await startBusiness('Quay Harbour', {
      CLIENT_DESK_URL: deskUrl,
      CLIENT_DESK_KEY: deskKey,
      TASK_OS_URL: taskUrl,
      TASK_OS_HOUSE: 'quay',
    })

    // Client-desk panel returns live items + openUrl, passes cookie server-side, never leaks key.
    const deskRaw = await (await biz.ann('GET', '/own/client-desk/status')).text()
    expect(deskRaw).not.toContain(deskKey)
    expect(sawCookie).toContain(`page=${deskKey}`)
    expect(JSON.parse(deskRaw)).toMatchObject({
      configured: true,
      enabled: true,
      reachable: true,
      openUrl: deskUrl,
      mode: 'feed',
      title: 'Quay Client Status',
      counts: { check: 1, doing: 1, you: 0, got: 0, done: 0 },
    })

    // Task OS panel reads the REAL Task OS server board.
    const taskJson = await (await biz.ann('GET', '/own/task-os/status')).json() as {
      configured: boolean
      reachable: boolean
      houseId: string
      houseName: string
      pageUrl: string
      counts: { you: number }
      items: Array<{ id: string; title: string }>
    }
    expect(taskJson).toMatchObject({
      configured: true,
      reachable: true,
      houseId: 'quay',
      houseName: 'Quay Harbour',
      pageUrl: taskUrl,
    })
    expect(taskJson.counts.you).toBe(1)
    expect(taskJson.items.map((one) => one.title)).toContain('Check mooring lines before Friday')

    // Guests are refused on both doors.
    expect((await biz.gus('GET', '/own/client-desk/status')).status).toBe(403)
    expect((await biz.gus('GET', '/own/task-os/status')).status).toBe(403)

    // Switching off client-desk and task-os shuts both doors.
    const houseRec = biz.os.box.one('house', 'house')!
    await biz.os.write('ann', [{
      id: 'ch-off-panels',
      of: 'house',
      item: 'house',
      was: houseRec,
      now: { ...houseRec, places: ['-client-desk', '-task-os'] },
      by: 'ann',
      at: Date.now(),
    }])
    expect((await biz.ann('GET', '/own/client-desk/status')).status).toBe(404)
    expect((await biz.ann('GET', '/own/task-os/status')).status).toBe(404)

    store.close()
  })

  it.skipIf(!HAS_TASKS)('refuses Task OS when no house is chosen: zero requests to a two-house board and zero cross-house leakage', async () => {
    const { openStore } = await import(/* @vite-ignore */ pathToFileURL(join(TASK_OS_DIR, 'src/store.mjs')).href) as { openStore: (db: string) => any }
    const { server: taskServer } = await import(/* @vite-ignore */ pathToFileURL(join(TASK_OS_DIR, 'src/serve.mjs')).href) as { server: (houses: any[], opts: any) => Server }
    const nowIso = new Date().toISOString()

    const storeA = openStore(':memory:')
    storeA.run(
      `insert into work (id, title, distance, priority, asked_at, made_at, moved_at) values (?, ?, ?, ?, ?, ?, ?)`,
      'T-101', 'Alpha private renewal', 'now', 'P1', nowIso, nowIso, nowIso,
    )
    const storeB = openStore(':memory:')
    storeB.run(
      `insert into work (id, title, distance, priority, asked_at, made_at, moved_at) values (?, ?, ?, ?, ?, ?, ?)`,
      'T-202', 'Beta private invoice', 'now', 'P1', nowIso, nowIso, nowIso,
    )
    const houses = [
      { id: 'alpha', name: 'Alpha Works', db: ':memory:', goals: [], people: ['Ann'] },
      { id: 'beta', name: 'Beta Goods', db: ':memory:', goals: [], people: ['Ben'] },
    ]
    const tSrv = taskServer(houses, { stores: [storeA, storeB] })
    let requestCount = 0
    tSrv.on('request', () => { requestCount += 1 })
    await new Promise<void>((done) => tSrv.listen(0, '127.0.0.1', done))
    httpServers.push(tSrv)
    const taskUrl = `http://127.0.0.1:${(tSrv.address() as AddressInfo).port}`

    try {
      // `house` must be required in Outside Services keys schema.
      const houseField = taskOsKeys.fields.find((f) => f.id === 'house')
      expect(houseField).toBeDefined()
      expect(houseField?.optional).toBeFalsy()

      // 1. Address set, no house: zero requests reach the two-house board server and zero leakage.
      const noHouseCfg = resolveTaskOsConfig((k) => (k === 'TASK_OS_URL' ? taskUrl : undefined))
      const noHouse = await fetchTaskOsStatus(noHouseCfg, true)
      expect(requestCount).toBe(0)
      expect(noHouse).toMatchObject({ configured: false, enabled: true, reachable: false, error: 'Choose which house to show.' })
      const noHouseText = JSON.stringify(noHouse)
      for (const secret of ['alpha', 'Alpha Works', 'Alpha private renewal', 'beta', 'Beta Goods', 'Beta private invoice']) {
        expect(noHouseText).not.toContain(secret)
      }

      // 2. Address + token set, no house: still zero requests and zero leakage.
      const tokenNoHouseCfg = resolveTaskOsConfig((k) => (k === 'TASK_OS_URL' ? taskUrl : k === 'TASK_OS_TOKEN' ? 'tok-secret' : undefined))
      const tokenNoHouse = await fetchTaskOsStatus(tokenNoHouseCfg, true)
      expect(requestCount).toBe(0)
      expect(tokenNoHouse).toMatchObject({ configured: false, enabled: true, reachable: false, error: 'Choose which house to show.' })

      // 3. Through the live Agency OS /own/task-os/status route with TASK_OS_URL in env and no house: zero requests.
      const prevUrl = process.env.TASK_OS_URL
      const prevHouse = process.env.TASK_OS_HOUSE
      process.env.TASK_OS_URL = taskUrl
      delete process.env.TASK_OS_HOUSE
      try {
        const biz = await startBusiness('Isolated Biz', {})
        const raw = await (await biz.ann('GET', '/own/task-os/status')).text()
        expect(requestCount).toBe(0)
        expect(JSON.parse(raw)).toMatchObject({ configured: false, enabled: true, reachable: false, error: 'Choose which house to show.' })
        for (const secret of ['alpha', 'Alpha Works', 'Alpha private renewal', 'beta', 'Beta Goods', 'Beta private invoice']) {
          expect(raw).not.toContain(secret)
        }
      } finally {
        if (prevUrl === undefined) delete process.env.TASK_OS_URL; else process.env.TASK_OS_URL = prevUrl
        if (prevHouse === undefined) delete process.env.TASK_OS_HOUSE; else process.env.TASK_OS_HOUSE = prevHouse
      }

      // 4. Unknown house returns "not found" without naming either real house.
      const unknownCfg = resolveTaskOsConfig((k) => (k === 'TASK_OS_URL' ? taskUrl : k === 'TASK_OS_HOUSE' ? 'missing' : undefined))
      const unknown = await fetchTaskOsStatus(unknownCfg, true)
      expect(requestCount).toBe(1)
      expect(unknown).toMatchObject({ configured: true, reachable: true, error: 'House "missing" not found.' })
      const unknownText = JSON.stringify(unknown)
      for (const secret of ['alpha', 'Alpha Works', 'Alpha private renewal', 'beta', 'Beta Goods', 'Beta private invoice']) {
        expect(unknownText).not.toContain(secret)
      }
    } finally {
      storeA.close()
      storeB.close()
    }
  })

  it('lays whatsapp, client-desk and task-os ready in a new business, off until turned on, and leaves out what is not wanted', () => {
    const root = makeTemp('bos-new-connect-')
    folders.push(root)

    // All three lie ready, and none of them is in anybody's menu yet.
    const defDir = join(root, 'default-biz')
    newOs(defDir, { name: 'Quay Default', noLibrary: true })
    for (const id of ['whatsapp', 'client-desk', 'task-os']) {
      expect(existsSync(join(defDir, 'connect', id, 'block.tsx')), `${id}/block.tsx`).toBe(true)
      expect(existsSync(join(defDir, 'connect', id, 'server.ts')), `${id}/server.ts`).toBe(true)
      expect(existsSync(join(defDir, 'connect', id, 'page.tsx')), `${id}/page.tsx`).toBe(true)
      expect(existsSync(join(defDir, 'own', id)), `own/${id}`).toBe(false)
      expect(isOn({ places: [] }, id)).toBe(false)
    }

    // Configured business: non-secret URLs written to config.ts, no tokens stored.
    const cfgDir = join(root, 'configured-biz')
    newOs(cfgDir, {
      name: 'Quay Linked',
      noLibrary: true,
      whatsappLink: 'http://127.0.0.1:5491',
      clientDesk: 'https://status.quay.test',
      taskOs: 'http://127.0.0.1:5495',
      taskOsHouse: 'quay',
    })
    expect(readFileSync(join(cfgDir, 'own/whatsapp/config.ts'), 'utf8')).toContain('http://127.0.0.1:5491')
    expect(readFileSync(join(cfgDir, 'own/client-desk/config.ts'), 'utf8')).toContain('https://status.quay.test')
    expect(readFileSync(join(cfgDir, 'own/task-os/config.ts'), 'utf8')).toContain('"house": "quay"')
    expect(readFileSync(join(cfgDir, 'src/first.ts'), 'utf8')).toContain('"places":["+whatsapp","+client-desk","+task-os"]')
    expect(readFileSync(join(defDir, 'src/first.ts'), 'utf8')).not.toContain('whatsapp')

    // --task-os without --task-os-house stops with a clear error and writes no folder.
    const noHouseDir = join(root, 'no-house-biz')
    expect(() => newOs(noHouseDir, { name: 'Quay No House', noLibrary: true, taskOs: 'http://127.0.0.1:5495' })).toThrow('--task-os needs --task-os-house')
    expect(existsSync(noHouseDir)).toBe(false)
    const cliNoHouse = spawnSync(process.execPath, [
      '--no-warnings', '--experimental-strip-types',
      resolve(import.meta.dirname, '../bin/new-os.mjs'),
      noHouseDir, '--name', 'Quay No House', '--no-library', '--task-os', 'http://127.0.0.1:5495',
    ], { encoding: 'utf8' })
    expect(cliNoHouse.status).not.toBe(0)
    expect(cliNoHouse.stderr).toContain('--task-os needs --task-os-house')
    expect(existsSync(noHouseDir)).toBe(false)

    // Opt-out switches leave blocks out cleanly.
    const offDir = join(root, 'opt-out-biz')
    newOs(offDir, { name: 'Quay Bare', noLibrary: true, noWhatsapp: true, noClientDesk: true, noTaskOs: true })
    for (const id of ['whatsapp', 'client-desk', 'task-os']) {
      expect(existsSync(join(offDir, 'connect', id))).toBe(false)
      expect(existsSync(join(offDir, 'own', id))).toBe(false)
    }

    // A Haravan shop is for few: only who asks for it has it, and it is off there too.
    expect(existsSync(join(defDir, 'connect/haravan'))).toBe(false); expect(isOn({ places: [] }, 'haravan')).toBe(false)
    const shopDir = join(root, 'haravan-biz')
    newOs(shopDir, { name: 'Quay Shop', noLibrary: true, haravan: true })
    for (const file of ['block.tsx', 'page.tsx', 'server.ts', 'wire.ts']) expect(existsSync(join(shopDir, 'connect/haravan', file)), file).toBe(true)
    expect(readFileSync(join(shopDir, 'src/first.ts'), 'utf8')).not.toContain('haravan')
  })
})
