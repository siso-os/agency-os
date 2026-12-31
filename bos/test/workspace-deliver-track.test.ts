// Real-server tests for signed public parcel tracking links (/d/<token>):
// no login needed, strict allowlist, zero PII/internal IDs/other customers' data, COD rules, uniform 404 on tamper, and per-IP rate limiting.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import type { Carrier, Held, Order, Parcel, Person } from '../workspace/src/base/model.ts'
import type { PublicParcel } from '../workspace/src/outside/parcel.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

const AT = 'http://shop.test'
const folders: string[] = []
const opened: Served[] = []
afterEach(async () => {
  for (const os of opened.splice(0)) await os.close().catch(() => {})
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const person = (id: string, part: Partial<Person> = {}): Person => ({
  id, name: id, role: '', team: '', email: `${id}@shop.test`, access: 'member', ...part,
})

class Client {
  cookie = ''
  readonly os: Served
  constructor(os: Served) { this.os = os }
  async ask(method: string, path: string, body?: unknown, headers: Record<string, string> = {}, from = '10.0.0.1'): Promise<Response> {
    const res = await this.os.fetch(new Request(AT + path, {
      method,
      headers: {
        ...(method === 'GET' ? {} : { origin: AT }),
        ...(this.cookie ? { cookie: this.cookie } : {}),
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    }), from)
    const set = res.headers.get('set-cookie')
    if (set) this.cookie = set.split(';')[0]!
    return res
  }
  async login(who: string) {
    const link = (await this.os.link(who)).split('/').at(-1)
    expect((await this.ask('POST', '/api/door', { link })).status).toBe(200)
  }
}

async function startServer(seed: Partial<Held> = {}, limit?: number) {
  const dir = mkdtempSync(join(tmpdir(), 'os-track-'))
  folders.push(dir)
  const base = bare({ name: 'Harbour Supply', currency: 'VND', lang: 'en' }, { id: 'ann', name: 'Ann' })
  const carriers: Carrier[] = [
    { id: 'own', name: 'Shop Van', by: 'own', days: 1 },
    { id: 'swift', name: 'Swift Express', by: 'hand', days: 3, price: 30_000 },
  ]
  const first = (): Held => ({
    ...base,
    house: base.house!.map((h) => ({
      ...h,
      payto: 'cash' as const,
      places: ['home', 'orders', 'deliver'],
      carriers,
      ...(limit !== undefined ? { parcelTrackLimit: limit } : {}),
    })),
    person: [...base.person!, person('bob'), person('gus', { access: 'guest' })],
    ...seed,
  })
  const os = await serve({ keep: sqliteKeep(dir), first })
  opened.push(os)
  return os
}

const ORDERS: Order[] = [
  {
    id: 'ord-a', number: 'SO-9001', who: 'Alice PrivateName', place: '12 Secret Street',
    lines: [{ id: 'l1', words: 'Secret Espresso Machine', count: 1, price: 1_250_000, tax: '0' }],
    currency: 'VND', state: 'over', steps: [{ id: 's1', to: 'over', by: 'ann', at: 1000 }], by: 'ann', at: 1000,
  },
  {
    id: 'ord-b', number: 'SO-9002', who: 'Bob OtherCustomer', place: '88 Other Road',
    lines: [{ id: 'l2', words: 'Other Blender', count: 1, price: 900_000, tax: '0' }],
    currency: 'VND', state: 'over', steps: [{ id: 's2', to: 'over', by: 'ann', at: 2000 }], by: 'ann', at: 2000,
  },
]

const PARCELS: Parcel[] = [
  {
    id: 'prc-a', order: 'ord-a', number: 'SO-9001-1', carrier: 'swift', code: 'SW-SECRET-7788',
    state: 'out',
    steps: [
      { id: 'st1', to: 'made', on: '2026-12-20', from: 'hand', by: 'bob', at: 1000, why: 'Internal note 0901234567' },
      { id: 'st2', to: 'taken', on: '2026-12-21', from: 'carrier', by: 'bob', at: 2000, why: 'Driver Minh 0908887777 picked up at 12 Secret Street' },
      { id: 'st3', to: 'out', on: '2026-12-22', from: 'carrier', by: 'bob', at: 3000, why: 'Delivering to Alice PrivateName' },
    ],
    to: { name: 'Alice PrivateName', phone: '0901234567', place: '12 Secret Street' },
    cod: 1_250_000, buyerFee: 41_000, fee: 37_000, grams: 1850, currency: 'VND',
    note: 'Leave with guard, gate code 4321', by: 'bob', at: 1000,
  },
  {
    id: 'prc-prepaid', order: 'ord-b', number: 'SO-9002-1', carrier: 'own', driver: 'bob',
    state: 'over',
    steps: [
      { id: 'st4', to: 'made', on: '2026-12-20', from: 'hand', by: 'bob', at: 1000 },
      { id: 'st5', to: 'over', on: '2026-12-21', from: 'hand', by: 'bob', at: 2000 },
    ],
    to: { name: 'Bob OtherCustomer', phone: '0909998888', place: '88 Other Road' },
    cod: 0, currency: 'VND', by: 'bob', at: 1000,
  },
  {
    id: 'prc-off', order: 'ord-b', number: 'SO-9002-2', carrier: 'swift',
    state: 'off',
    steps: [
      { id: 'st6', to: 'made', on: '2026-12-20', from: 'hand', by: 'bob', at: 1000 },
      { id: 'st7', to: 'off', on: '2026-12-20', from: 'hand', by: 'bob', at: 1500, why: 'Customer cancelled' },
    ],
    to: { name: 'Bob OtherCustomer', phone: '0909998888', place: '88 Other Road' },
    cod: 900_000, currency: 'VND', by: 'bob', at: 1000,
  },
]

describe('signed parcel tracking link (/d/<token>) through real server', () => {
  it('mints a signed link for staff only, renders strictly allowlisted tracking with zero PII/internal IDs, and handles COD vs prepaid/cancelled', async () => {
    const os = await startServer({ order: ORDERS, parcel: PARCELS })
    const anon = new Client(os), bob = new Client(os), gus = new Client(os)
    await bob.login('bob')
    await gus.login('gus')

    // Unauthenticated and guest cannot mint tracking links
    expect((await anon.ask('GET', '/api/deliver/track-link?id=prc-a')).status).toBe(401)
    expect((await gus.ask('GET', '/api/deliver/track-link?id=prc-a')).status).toBe(404)
    expect((await bob.ask('GET', '/api/deliver/track-link?id=nonexistent')).status).toBe(404)

    // Staff gets signed links for parcels
    const linkRes = await bob.ask('GET', '/api/deliver/track-link?id=prc-a')
    expect(linkRes.status).toBe(200)
    const { path: pathA } = (await linkRes.json()) as { path: string; url: string }
    expect(pathA).toMatch(/^\/d\/prc-a\.[A-Za-z0-9_-]{22}$/)
    const tokenA = pathA.slice(3)

    // Anonymous customer opens JSON view without signing in
    const jsonRes = await anon.ask('GET', `${pathA}?format=json`, undefined, {}, '203.0.113.10')
    expect(jsonRes.status).toBe(200)
    expect(jsonRes.headers.get('cache-control')).toBe('no-store')
    expect(jsonRes.headers.get('x-robots-tag')).toBe('noindex')
    expect(jsonRes.headers.get('referrer-policy')).toBe('no-referrer')
    expect(jsonRes.headers.get('x-frame-options')).toBe('DENY')
    const view = (await jsonRes.json()) as PublicParcel

    // Strict key allowlist
    expect(Object.keys(view).sort()).toEqual(['carrier', 'codToPay', 'currency', 'shopName', 'state', 'steps'])
    for (const step of view.steps) expect(Object.keys(step).sort()).toEqual(['on', 'state'])
    expect(view).toEqual({
      shopName: 'Harbour Supply',
      carrier: 'Swift Express',
      state: 'out',
      codToPay: 1_250_000,
      currency: 'VND',
      steps: [
        { state: 'made', on: '2026-12-20' },
        { state: 'taken', on: '2026-12-21' },
        { state: 'out', on: '2026-12-22' },
      ],
    })

    // HTML view without login also contains zero private or other-customer data
    const htmlRes = await anon.ask('GET', pathA, undefined, {}, '203.0.113.11')
    expect(htmlRes.status).toBe(200)
    expect(htmlRes.headers.get('content-type')).toContain('text/html')
    const html = await htmlRes.text()
    expect(html).toContain('Harbour Supply')
    expect(html).toContain('Swift Express')
    expect(html).toContain('Out for delivery')

    const combined = `${JSON.stringify(view)}\n${html}`
    for (const forbidden of [
      'Alice', 'PrivateName', '0901234567', 'Secret Street',
      'Bob', 'OtherCustomer', '0909998888', 'Other Road',
      'SO-9001', 'SO-9002', 'SW-SECRET-7788', 'prc-a', 'ord-a',
      'Espresso', 'Blender', 'Minh', '0908887777', 'gate code', '4321',
      '37,000', '37000', '41,000', '41000', '1850', tokenA, 'token',
    ]) {
      expect(combined, `must not leak ${forbidden}`).not.toContain(forbidden)
    }

    // Prepaid and cancelled parcels show codToPay: null
    const { path: pathPre } = (await (await bob.ask('GET', '/api/deliver/track-link?id=prc-prepaid')).json()) as { path: string }
    const preView = (await (await anon.ask('GET', `${pathPre}?format=json`, undefined, {}, '203.0.113.12')).json()) as PublicParcel
    expect(preView).toMatchObject({ carrier: 'Shop Van', state: 'over', codToPay: null, currency: null })

    const { path: pathOff } = (await (await bob.ask('GET', '/api/deliver/track-link?id=prc-off')).json()) as { path: string }
    const offView = (await (await anon.ask('GET', `${pathOff}?format=json`, undefined, {}, '203.0.113.13')).json()) as PublicParcel
    expect(offView).toMatchObject({ state: 'off', codToPay: null, currency: null })

    // POST/PUT refused with 405
    expect((await anon.ask('POST', pathA, {}, {}, '203.0.113.14')).status).toBe(405)
  })

  it('returns uniform bare 404 on tampered/wrong tokens and enforces per-IP rate limit', async () => {
    const os = await startServer({ order: ORDERS, parcel: PARCELS }, 3)
    const anon = new Client(os), bob = new Client(os)
    await bob.login('bob')
    const { path } = (await (await bob.ask('GET', '/api/deliver/track-link?id=prc-a')).json()) as { path: string }
    const flipped = path.slice(0, -1) + (path.endsWith('a') ? 'b' : 'a')

    // All invalid/tampered/missing tokens return identical 404 JSON
    const bodies = new Set<string>()
    const badPaths = [flipped, '/d/prc-a', '/d/bad.AAAAAAAAAAAAAAAAAAAAAA', '/d/prc-missing.BBBBBBBBBBBBBBBBBBBBBB']
    for (let i = 0; i < badPaths.length; i++) {
      const bad = badPaths[i]!
      const r = await anon.ask('GET', `${bad}?format=json`, undefined, {}, `198.51.100.${i + 1}`)
      expect(r.status, bad).toBe(404)
      bodies.add(await r.text())
    }
    expect(bodies.size).toBe(1)

    // Per-IP limit = 3: 4th request from same IP -> 429, while another IP still gets 200
    const ip = '203.0.113.99'
    expect((await anon.ask('GET', `${path}?format=json`, undefined, {}, ip)).status).toBe(200)
    expect((await anon.ask('GET', `${flipped}?format=json`, undefined, {}, ip)).status).toBe(404)
    expect((await anon.ask('GET', `${path}?format=json`, undefined, {}, ip)).status).toBe(200)
    const blocked = await anon.ask('GET', `${path}?format=json`, undefined, {}, ip)
    expect(blocked.status).toBe(429)
    expect(await blocked.text()).not.toContain('Swift Express')
    expect((await anon.ask('GET', `${path}?format=json`, undefined, {}, '203.0.113.100')).status).toBe(200)
  })
})
