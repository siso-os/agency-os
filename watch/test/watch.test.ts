// @vitest-environment node
// origin: siso build
// Unit and integration tests for @siso-blocks/watch: probes, hysteresis, durable outbox, storage budget, 90-day bars, and HTTP surface.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { readSaw } from '../../bos/workspace/src/watch/saw.ts'
import { lookAt, lookAtAll, type Get, type Thing } from '../src/look.ts'
import { page } from '../src/page.ts'
import { DAY, daysOf, HOUR, MINUTE, observe, type Part, type Past } from '../src/parts.ts'
import { houseOf, QUIET, readNow, readPast, round, standing, type House, type Store } from '../src/round.ts'
import { send, TRIES, waysOf, type Post } from '../src/tell.ts'
import worker, { Keeper } from '../src/worker.ts'

const START_MS = Date.UTC(2026, 11, 2, 9, 0)

const DEFAULT_THINGS: Thing[] = [
  { id: 'storefront', name: ['Storefront', 'Cửa hàng'], address: 'https://store.example/' },
  { id: 'backoffice', name: ['Backoffice', 'Nội bộ'], address: 'https://admin.example/', inside: true },
]

function makeHouse(overrides: Partial<House> = {}): House {
  return houseOf({
    name: 'Cedar Goods',
    lang: 'en',
    zone: 'UTC',
    things: DEFAULT_THINGS,
    ...overrides,
  })
}

function createMemoryStore() {
  const data = new Map<string, unknown>()
  let writeOps = 0
  const store: Store = {
    async get<T>(key: string) {
      return structuredClone(data.get(key)) as T | undefined
    },
    async put(entries: Record<string, unknown>) {
      for (const [key, value] of Object.entries(entries)) {
        data.set(key, structuredClone(value))
        writeOps += 1
      }
    },
  }
  return { store, writeOps: () => writeOps }
}

const okTelegram = () => Response.json({ ok: true })

function createHarness(opts: {
  house?: House
  env?: Record<string, string>
  respond?: () => Response | Promise<Response>
} = {}) {
  const house = opts.house ?? makeHouse()
  const env = opts.env ?? { TELEGRAM_TOKEN: 'tok', TELEGRAM_CHAT: '42' }
  const mem = createMemoryStore()
  const delivered: string[] = []
  let responder = opts.respond ?? okTelegram
  let seq = 0

  const mockFetch: Get = async (_url, init) => {
    const parsed = JSON.parse(String(init.body)) as { text?: string; message?: string }
    delivered.push(parsed.text ?? parsed.message ?? '')
    return responder()
  }

  const tick = (minuteOffset: number, ...statuses: (boolean | null)[]) => {
    const probeMap = new Map<string, boolean | null>(
      house.things.map((item, idx) => [item.id, statuses[idx] === undefined ? true : statuses[idx]!]),
    )
    return round(
      mem.store,
      house,
      probeMap,
      env,
      mockFetch,
      START_MS + minuteOffset * MINUTE,
      () => `msg-${seq++}`,
    )
  }

  return {
    store: mem.store,
    writeOps: mem.writeOps,
    delivered,
    setResponder(fn: () => Response | Promise<Response>) {
      responder = fn
    },
    tick,
  }
}

describe('HTTP probe classification', () => {
  const stub = (status: number, body = 'ok', headers: Record<string, string> = {}): Get =>
    async () => new Response(body, { status, headers })

  it('distinguishes healthy, failing, and blocked/challenged responses', async () => {
    const target = { address: 'https://store.example/' }
    expect(await lookAt(target, stub(200))).toBe(true)
    for (const errCode of [404, 500, 502, 503, 530]) {
      expect(await lookAt(target, stub(errCode))).toBe(false)
    }
    for (const blockCode of [401, 403, 407, 429, 451]) {
      expect(await lookAt(target, stub(blockCode))).toBeNull()
    }
    expect(await lookAt(target, stub(200, 'checking', { 'cf-mitigated': 'challenge' }))).toBeNull()
  })

  it('requires expected body text when configured', async () => {
    const target = { address: 'https://store.example/', says: 'Cedar Goods' }
    expect(await lookAt(target, stub(200, 'Parked page'))).toBe(false)
    expect(await lookAt(target, stub(200, 'Welcome to Cedar Goods'))).toBe(true)
  })

  it('uses canary reachability to distinguish target failure from worker isolation', async () => {
    const transportDown = (canaryAlive: boolean): Get => async (url) => {
      if (url === 'https://canary.example/' && canaryAlive) return new Response('alive')
      throw new Error('network unreachable')
    }
    const house = makeHouse()
    expect(Object.fromEntries(await lookAtAll(house.things, transportDown(true), 'https://canary.example/'))).toEqual({
      storefront: false,
      backoffice: false,
    })
    expect(Object.fromEntries(await lookAtAll(house.things, transportDown(false), 'https://canary.example/'))).toEqual({
      storefront: null,
      backoffice: null,
    })
  })
})

describe('outage hysteresis and alert batching', () => {
  it('ignores single blips, confirms on two failures, repeats after an hour, and reports recovery once', async () => {
    const run = createHarness()
    await run.tick(0)
    await run.tick(1, false)
    await run.tick(2)
    expect(run.delivered).toEqual([])

    await run.tick(3, false)
    await run.tick(4, false)
    expect(run.delivered).toEqual(['Cedar Goods: Storefront cannot be opened from outside, since 09:03.'])

    for (let m = 5; m < 64; m += 1) await run.tick(m, false)
    expect(run.delivered).toHaveLength(1)

    await run.tick(64, false)
    expect(run.delivered.at(-1)).toBe('Cedar Goods: Storefront still cannot be opened from outside, since 09:03.')

    for (let m = 65; m < 300; m += 1) await run.tick(m, false)
    expect(run.delivered).toHaveLength(2)

    await run.tick(300)
    await run.tick(301)
    expect(run.delivered.slice(2)).toEqual(['Cedar Goods: Storefront can be opened again. Away from 09:03 to 14:00.'])
  })

  it('preserves existing state across indeterminate probes without paging', async () => {
    const run = createHarness()
    await run.tick(0)
    for (let m = 1; m < 20; m += 1) await run.tick(m, null)
    expect(run.delivered).toEqual([])

    const snap = await standing(run.store, makeHouse(), START_MS + 20 * MINUTE)
    expect(snap.parts[0]).toMatchObject({ state: 'blind', share: 100 })

    await run.tick(20, false)
    await run.tick(21, false)
    await run.tick(22, null)
    await run.tick(23, null)
    await run.tick(24, false)
    expect(run.delivered).toHaveLength(1)
  })

  it('combines simultaneous outages into one notification', async () => {
    const run = createHarness()
    await run.tick(0)
    await run.tick(1, false, false)
    await run.tick(2, false, false)
    expect(run.delivered).toEqual([
      'Cedar Goods: Storefront, Backoffice cannot be opened from outside, since 09:01.',
    ])
  })

  it('monitors push heartbeats only after the first call arrives', async () => {
    const pushHouse = makeHouse({
      things: [{ id: 'core', name: ['Core server', 'Máy chủ'], calls: true }],
    })
    const run = createHarness({ house: pushHouse })
    await run.tick(0)
    await run.tick(1)
    expect(run.delivered).toEqual([])

    const cur = await readNow(run.store)
    await run.store.put({ now: { ...cur, called: START_MS + 2 * MINUTE } })
    await run.tick(3)
    await run.tick(13)
    expect(run.delivered).toEqual([])

    const overdue = 2 + QUIET / MINUTE + 1
    await run.tick(overdue)
    await run.tick(overdue + 1)
    expect(run.delivered).toHaveLength(1)
  })

  it('drops state and outage history when a target is removed from config', async () => {
    const run = createHarness()
    await run.tick(0)
    await run.tick(1, false)
    await run.tick(2, false)
    const narrowed = makeHouse({ things: [DEFAULT_THINGS[1]!] })
    await round(run.store, narrowed, new Map([['backoffice', true]]), {}, async () => okTelegram(), START_MS + 3 * MINUTE)
    expect((await readPast(run.store)).downs).toEqual([])
    expect(Object.keys((await readNow(run.store)).parts)).toEqual(['backoffice'])
  })
})

describe('durable alert outbox', () => {
  it('persists queued alerts, backs off on 429, and clears after success', async () => {
    const run = createHarness({ respond: () => new Response('rate limit', { status: 429 }) })
    await run.tick(0)
    await run.tick(1, false)
    await run.tick(2, false)
    expect(run.delivered).toHaveLength(1)
    expect((await readNow(run.store)).posts).toHaveLength(1)

    await run.tick(3, false)
    expect(run.delivered).toHaveLength(2)
    await run.tick(4, false)
    expect(run.delivered).toHaveLength(2)

    run.setResponder(okTelegram)
    await run.tick(5, false)
    expect(run.delivered).toHaveLength(3)
    await run.tick(6, false)
    expect(run.delivered).toHaveLength(3)
    expect((await readNow(run.store)).posts).toEqual([])
  })

  it('records attempt before send so an interrupted worker resumes accurately', async () => {
    const run = createHarness({ respond: () => new Promise(() => {}) })
    await run.tick(0)
    await run.tick(1, false)
    void run.tick(2, false)
    await new Promise((resolve) => setTimeout(resolve, 20))

    const queued = (await readNow(run.store)).posts
    expect(queued[0]).toMatchObject({ tries: 1, how: 'down' })

    run.setResponder(okTelegram)
    await run.tick(3, false)
    expect(run.delivered).toHaveLength(2)
    expect((await readNow(run.store)).posts).toEqual([])
  })

  it('honors Retry-After, stops at TRIES on 5xx, and does not retry 401', async () => {
    const delayed = createHarness({
      respond: () => Response.json({ ok: false, parameters: { retry_after: 600 } }, { status: 429 }),
    })
    await delayed.tick(0)
    await delayed.tick(1, false)
    await delayed.tick(2, false)
    for (let m = 3; m < 12; m += 1) await delayed.tick(m, false)
    expect(delayed.delivered).toHaveLength(1)
    await delayed.tick(12, false)
    expect(delayed.delivered).toHaveLength(2)

    const failing = createHarness({ respond: () => new Response('', { status: 500 }) })
    await failing.tick(0)
    for (let m = 1; m < 60; m += 1) await failing.tick(m, false)
    expect(failing.delivered.length).toBeLessThanOrEqual(TRIES)

    const unauthorized = createHarness({ respond: () => Response.json({ ok: false }, { status: 401 }) })
    await unauthorized.tick(0)
    for (let m = 1; m < 40; m += 1) await unauthorized.tick(m, false)
    expect(unauthorized.delivered).toHaveLength(1)
  })

  it('supersedes unsent outage alerts when recovery arrives', async () => {
    const run = createHarness({ respond: () => new Response('', { status: 500 }) })
    await run.tick(0)
    await run.tick(1, false)
    await run.tick(2, false)
    await run.tick(3)
    run.setResponder(okTelegram)
    for (let m = 4; m < 12; m += 1) await run.tick(m)
    expect(run.delivered.at(-1)).toContain('can be opened again. Away from 09:01 to 09:03')
    expect(run.delivered.filter((msg) => msg.includes('cannot')).length).toBe(1)
  })

  it('refuses empty or whitespace TELEGRAM_TOKEN without issuing a request and trims NTFY_TOKEN', async () => {
    const tgPost: Post = {
      id: 'p-tg',
      at: START_MS,
      way: 'telegram',
      words: 'down',
      parts: ['storefront'],
      how: 'down',
      tries: 0,
      next: START_MS,
    }
    let called = 0
    const spyGet: Get = async () => {
      called += 1
      return okTelegram()
    }
    expect(await send(tgPost, { TELEGRAM_CHAT: '42' }, spyGet)).toEqual({ gone: false, again: false })
    expect(await send(tgPost, { TELEGRAM_TOKEN: '', TELEGRAM_CHAT: '42' }, spyGet)).toEqual({ gone: false, again: false })
    expect(await send(tgPost, { TELEGRAM_TOKEN: '   \t\n ', TELEGRAM_CHAT: '42' }, spyGet)).toEqual({ gone: false, again: false })
    expect(called).toBe(0)
    expect(waysOf({ TELEGRAM_TOKEN: '   ', TELEGRAM_CHAT: '42' })).toEqual([])

    const ntfyPost: Post = { ...tgPost, id: 'p-ntfy', way: 'ntfy' }
    const seenHeaders: Record<string, string>[] = []
    const captureGet: Get = async (_url, init) => {
      seenHeaders.push((init.headers ?? {}) as Record<string, string>)
      return new Response('ok', { status: 200 })
    }
    expect(await send(ntfyPost, { NTFY_TOPIC: 'alerts', NTFY_TOKEN: '   ' }, captureGet)).toEqual({ gone: true })
    expect(seenHeaders[0]?.authorization).toBeUndefined()
    expect(await send(ntfyPost, { NTFY_TOPIC: 'alerts', NTFY_TOKEN: '  tok-123  ' }, captureGet)).toEqual({ gone: true })
    expect(seenHeaders[1]?.authorization).toBe('Bearer tok-123')
  })
})

describe('storage write budget', () => {
  it('stays under 300 writes on a quiet day and writes zero when unconfigured', async () => {
    const quiet = createHarness()
    for (let m = 0; m < 1440; m += 1) await quiet.tick(m)
    expect(quiet.writeOps()).toBeGreaterThan(280)
    expect(quiet.writeOps()).toBeLessThan(300)

    const idle = createHarness({ house: makeHouse({ things: [] }) })
    await idle.tick(0)
    expect(idle.writeOps()).toBe(0)
  })

  it('stays under 2,000 writes on a severe flapping day across 30 targets', async () => {
    const thirty: Thing[] = Array.from({ length: 30 }, (_, i) => ({
      id: `svc-${i}`,
      name: [`Service ${i}`, `Dịch vụ ${i}`],
      address: 'https://svc.example/',
    }))
    const stormy = createHarness({ house: makeHouse({ things: thirty }) })
    for (let m = 0; m < 1440; m += 1) {
      const up = m % 10 < 5
      await stormy.tick(m, ...Array.from({ length: 30 }, () => up))
    }
    expect(stormy.writeOps()).toBeLessThan(2000)
  })
})

describe('90-day bars and uptime calculation', () => {
  const mature: Part = { state: 'up', since: START_MS - 180 * DAY, born: START_MS - 180 * DAY, misses: 0 }

  it('maps downtime tiers to severity digits and leaves gaps blank', () => {
    const past: Past = {
      downs: [
        { part: 'a', from: START_MS - 3 * DAY, to: START_MS - 3 * DAY + 6 * MINUTE },
        { part: 'a', from: START_MS - 2 * DAY, to: START_MS - 2 * DAY + 25 * MINUTE },
        { part: 'a', from: START_MS - DAY, to: START_MS - DAY + 90 * MINUTE },
        { part: 'other', from: START_MS - 5 * DAY },
      ],
      gaps: [{ part: '', from: START_MS - 10 * DAY, to: START_MS - 8 * DAY }],
    }
    const { bars, share } = daysOf('a', mature, past, START_MS)
    expect(bars).toHaveLength(90)
    expect(bars.slice(-4)).toBe('1230')
    expect(bars.slice(-10, -9)).toBe(' ')
    expect(share).toBeGreaterThan(99.8)
    expect(share).toBeLessThan(100)
  })

  it('never rounds any downtime up to 100 and leaves unmonitored history blank', () => {
    const tinyBlip = daysOf(
      'a',
      mature,
      { downs: [{ part: 'a', from: START_MS - DAY, to: START_MS - DAY + 500 }], gaps: [] },
      START_MS,
    )
    expect(tinyBlip.share).toBe(99.99)

    const brandNew = daysOf('a', { ...mature, born: START_MS - 2 * DAY }, { downs: [], gaps: [] }, START_MS)
    expect(brandNew.bars.trim()).toBe('000')
    expect(brandNew.share).toBe(100)
  })

  it('records a global blind gap when the worker stops running', async () => {
    const run = createHarness()
    await run.tick(0)
    await run.tick(1)
    const staleSnap = await standing(run.store, makeHouse(), START_MS + 5 * HOUR)
    expect(staleSnap.parts[0]).toMatchObject({ state: 'blind' })

    await run.tick(300)
    expect((await readPast(run.store)).gaps).toEqual([{ part: '', from: START_MS, to: START_MS + 300 * MINUTE }])
  })

  it('initializes unseen parts cleanly via observe', () => {
    const past: Past = { downs: [], gaps: [] }
    const parts: Record<string, Part> = {}
    observe(parts, past, [{ id: 'a', ok: true }], START_MS)
    expect(parts.a).toMatchObject({ state: 'up', born: START_MS })
  })
})

describe('HTTP surface, XSS safety, and /beat/<WORD> contract', () => {
  const BEAT_WORD = ['alpha', 'beta', 'gamma', '0123456789'].join('-')

  function createSite(overrides: Record<string, unknown> = {}) {
    const { store } = createMemoryStore()
    const envObj = {
      HOUSE: { name: 'Cedar <Goods>', lang: 'en', zone: 'UTC', things: DEFAULT_THINGS },
      WORD: BEAT_WORD,
      ...overrides,
    }
    const keeper = new Keeper({ storage: store }, envObj as never)
    const workerEnv = {
      ...envObj,
      KEEPER: { idFromName: () => 'primary', get: () => keeper },
    } as never
    return {
      store,
      request: (path: string, init?: RequestInit) =>
        worker.fetch(new Request(`https://status.example${path}`, init), workerEnv),
    }
  }

  it('escapes HTML, omits internal targets and URLs, and serves strict CSP headers', async () => {
    const { request, store } = createSite()
    await round(
      store,
      makeHouse(),
      new Map([
        ['storefront', true],
        ['backoffice', false],
      ]),
      {},
      async () => okTelegram(),
      Date.now(),
    )
    const res = await request('/')
    const body = await res.text()
    expect(body).toContain('All well')
    expect(body).toContain('Cedar &#60;Goods&#62;')
    expect(body).not.toContain('<Goods>')
    expect(body).not.toMatch(/backoffice|store\.example|<script/i)
    expect(res.headers.get('content-security-policy')).toContain("default-src 'none'")

    const viHtml = await (await request('/?lang=vi')).text()
    expect(viHtml).toContain('Mọi thứ đều ổn')

    const pubJson = JSON.stringify(await (await request('/status.json')).json())
    expect(pubJson).not.toMatch(/backoffice|store\.example/)
  })

  it('exposes internal snapshot via /beat/<WORD> compatible with workspace readSaw and rejects bad requests', async () => {
    const { request, store } = createSite()
    await round(
      store,
      makeHouse(),
      new Map([
        ['storefront', true],
        ['backoffice', false],
      ]),
      {},
      async () => okTelegram(),
      Date.now(),
    )

    const beatRes = await request(`/beat/${BEAT_WORD}`)
    const parsed = readSaw(new Uint8Array(await beatRes.arrayBuffer()))!
    expect(parsed.parts.map((p) => p.id)).toEqual(['storefront', 'backoffice'])
    expect(parsed.parts[1]!.address).toBe('https://admin.example/')
    expect(parsed.page).toBe('https://status.example/')

    for (const denied of ['/beat/', '/beat/wrong', `/beat/${BEAT_WORD}!`, '/round', '/called', '/stand', '/unknown']) {
      expect((await request(denied)).status).toBe(404)
    }
    expect((await request('/', { method: 'POST' })).status).toBe(405)
    expect((await createSite({ WORD: '' }).request('/beat/')).status).toBe(404)
    expect((await createSite({ WORD: 'too-short' }).request('/beat/too-short')).status).toBe(404)
  })

  it('never displays healthy copy before first probe or while blind', () => {
    const empty = page(START_MS, makeHouse(), { is: 'watcher', looked: 0, parts: [], past: [] }, 'en')
    expect(empty).toContain('Not looked yet')

    const blind = page(
      START_MS,
      makeHouse(),
      {
        is: 'watcher',
        looked: START_MS,
        parts: [{ id: 'storefront', name: ['Storefront', 'Cửa hàng'], state: 'blind', since: START_MS, bars: ' '.repeat(90) }],
        past: [],
      },
      'en',
    )
    expect(blind).not.toContain('All well')
  })

  it('ships disabled by default in wrangler.jsonc and rejects invalid config', () => {
    const raw = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '')
    const cfg = JSON.parse(raw) as { vars: { HOUSE: { things: unknown[] } } }
    expect(cfg.vars.HOUSE.things).toEqual([])
    expect(houseOf('{bad json').things).toEqual([])
    expect(houseOf({ things: [{ id: 'x', name: ['X'], address: 'http://insecure.example' }, null, { id: 'y' }] }).things).toEqual([])
  })
})
