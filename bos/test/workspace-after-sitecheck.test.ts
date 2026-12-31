// Real-server tests for pre-delivery site-readiness photo checks (/check/<token>) and the delivery dispatch gate.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { approvalPatch, newSiteCheck } from '../workspace/src/after/site-check.ts'
import type { SiteCheck } from '../workspace/src/after/kinds.ts'
import type { Carrier, Held, Order, Parcel, Person } from '../workspace/src/base/model.ts'
import { dayKey } from '../workspace/src/fields/values.ts'
import type { PublicSiteCheck } from '../workspace/src/outside/site-check.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

const AT = 'http://shop.test'
const folders: string[] = []
const opened: Served[] = []
afterEach(async () => {
  for (const os of opened.splice(0)) await os.close().catch(() => {})
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const PNG_1X1 = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde, 0x00, 0x00, 0x00,
  0x0c, 0x49, 0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
  0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d, 0xb0, 0x00, 0x00, 0x00,
  0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
])
const JPEG_TINY = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9])

const person = (id: string, part: Partial<Person> = {}): Person => ({
  id, name: id, role: '', team: '', email: `${id}@shop.test`, access: 'member', ...part,
})

class Client {
  cookie = ''
  readonly os: Served
  constructor(os: Served) { this.os = os }
  async ask(method: string, path: string, body?: unknown, headers: Record<string, string> = {}, from = '10.0.0.1'): Promise<Response> {
    const isForm = body instanceof FormData
    const res = await this.os.fetch(new Request(AT + path, {
      method,
      headers: {
        ...(method === 'GET' ? {} : { origin: AT }),
        ...(this.cookie ? { cookie: this.cookie } : {}),
        ...(!isForm && body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...headers,
      },
      body: isForm ? body : body === undefined ? undefined : JSON.stringify(body),
    }), from)
    const set = res.headers.get('set-cookie')
    if (set) this.cookie = set.split(';')[0]!
    return res
  }
  async login(who: string) {
    const link = (await this.os.link(who)).split('/').at(-1)
    expect((await this.ask('POST', '/api/door', { link })).status).toBe(200)
  }
  async change(of: string, item: string, was: unknown, now: unknown) {
    return this.ask('POST', '/api/changes', {
      changes: [{ id: `chg-${Math.random().toString(36).slice(2)}`, of, item, was, now, by: 'whoever', at: Date.now() }],
    })
  }
}

async function startServer(seed: Partial<Held> = {}, siteCheckOn = true) {
  const dir = mkdtempSync(join(tmpdir(), 'os-sitecheck-'))
  folders.push(dir)
  const base = bare({ name: 'Harbour Supply', currency: 'VND', lang: 'en' }, { id: 'ann', name: 'Ann' })
  const carriers: Carrier[] = [{ id: 'own', name: 'Shop Van', by: 'own', days: 1 }]
  const first = (): Held => ({
    ...base,
    house: base.house!.map((h) => ({
      ...h,
      payto: 'cash' as const,
      places: ['home', 'orders', 'deliver', 'after'],
      carriers,
      ...(siteCheckOn ? { siteCheck: { on: true, approvalDays: 14, linkDays: 7 } } : {}),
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
    id: 'ord-install', number: 'SO-5001', who: 'Claire Private', place: '44 Harbour Road',
    lines: [{ id: 'l1', words: 'Built-in Induction Hob 70cm', count: 1, price: 8_500_000, tax: '0' }],
    currency: 'VND', state: 'confirmed', steps: [{ id: 's1', to: 'confirmed', by: 'ann', at: 1000 }], by: 'ann', at: 1000,
  },
  {
    id: 'ord-plain', number: 'SO-5002', who: 'David Other', place: '99 Plain Ave',
    lines: [{ id: 'l2', words: 'Countertop Kettle', count: 1, price: 650_000, tax: '0' }],
    currency: 'VND', state: 'confirmed', steps: [{ id: 's2', to: 'confirmed', by: 'ann', at: 1000 }], by: 'ann', at: 1000,
  },
]

const today = dayKey(Date.now())
const parcelFor = (id: string, order: Order, by: string): Parcel => ({
  id, order: order.id, number: `${order.number}-1`, carrier: 'own', state: 'made',
  steps: [{ id: `st-${id}`, to: 'made', on: today, from: 'hand', by, at: Date.now() }],
  to: { name: order.who, place: order.place },
  cod: order.lines.reduce((s, l) => s + l.price * l.count, 0),
  currency: order.currency, by, at: Date.now(),
})

describe('pre-delivery site-readiness photo check (/check/<token>) and dispatch gate', () => {
  it('holds delivery until customer uploads valid site photos via signed link and staff approve, with strict privacy and reissue/re-upload guards', async () => {
    const os = await startServer({ order: ORDERS }, true)
    const anon = new Client(os), bob = new Client(os), ann = new Client(os), gus = new Client(os)
    await bob.login('bob')
    await ann.login('ann')
    await gus.login('gus')

    // 1. Order WITHOUT a siteCheck passes parcel creation untouched
    const plainParcel = parcelFor('prc-plain', ORDERS[1]!, 'bob')
    expect((await bob.change('parcel', plainParcel.id, null, plainParcel)).status).toBe(200)

    // 2. Staff opens a site-readiness check on the installation order (2 required slots)
    const check: SiteCheck = newSiteCheck(
      { one: (of, id) => (of === 'order' ? ORDERS.find((o) => o.id === id) : { lang: 'en', siteCheck: { on: true, linkDays: 7 } }) as never },
      'ord-install',
      'bob',
      [{
        id: 'u1',
        label: 'Built-in Induction Hob 70cm',
        spec: 'Cutout 560x490mm, 32A breaker',
        slots: [
          { id: 'cutout', label: 'Counter cutout', hint: 'With measuring tape' },
          { id: 'power', label: 'Breaker panel', hint: 'Show rating' },
        ],
      }],
    )
    expect((await bob.change('siteCheck', check.id, null, check)).status).toBe(200)

    // 3. Dispatch is HELD before photos are uploaded
    const blockedParcel = parcelFor('prc-install', ORDERS[0]!, 'bob')
    const blocked1 = await bob.change('parcel', blockedParcel.id, null, blockedParcel)
    expect(blocked1.status).toBeGreaterThanOrEqual(400)

    // 4. Staff CANNOT approve before all photos are uploaded
    const prematureApprove = { ...check, ...approvalPatch({ one: () => ({ siteCheck: { approvalDays: 14 } }) as never }, 'bob') }
    expect((await bob.change('siteCheck', check.id, check, prematureApprove)).status).toBeGreaterThanOrEqual(400)

    // 5. Only staff can mint the signed upload link (anon 401, guest 404)
    expect((await anon.ask('GET', `/api/after/site-check-link?id=${check.id}`)).status).toBe(401)
    expect((await gus.ask('GET', `/api/after/site-check-link?id=${check.id}`)).status).toBe(404)
    const linkRes = await bob.ask('GET', `/api/after/site-check-link?id=${check.id}`)
    expect(linkRes.status).toBe(200)
    const { path: uploadPath } = (await linkRes.json()) as { path: string; gen: number; until: number }
    expect(uploadPath).toMatch(/^\/check\/.+\.1\.[A-Za-z0-9_-]{22}$/)

    // 6. Customer opens the signed link without logging in — zero PII / order codes / other customers
    const getJson = await anon.ask('GET', `${uploadPath}?format=json`, undefined, {}, '203.0.113.10')
    expect(getJson.status).toBe(200)
    const view = (await getJson.json()) as PublicSiteCheck
    expect(view.allUploaded).toBe(false)
    expect(view.approved).toBe(false)
    expect(view.items).toHaveLength(1)
    const getHtml = await anon.ask('GET', uploadPath, undefined, {}, '203.0.113.11')
    expect(getHtml.status).toBe(200)
    const combined = `${JSON.stringify(view)}\n${await getHtml.text()}`
    for (const forbidden of ['Claire', 'Private', 'Harbour Road', 'SO-5001', 'SO-5002', 'David', 'Kettle', '8500000', '8,500,000', 'bob@shop.test']) {
      expect(combined, `must not leak ${forbidden}`).not.toContain(forbidden)
    }

    // 7. Tampered link returns 404; spoofed file (HTML claiming PNG) returns 415
    const flipped = uploadPath.slice(0, -1) + (uploadPath.endsWith('a') ? 'b' : 'a')
    expect((await anon.ask('GET', `${flipped}?format=json`, undefined, {}, '203.0.113.12')).status).toBe(404)

    const badForm = new FormData()
    badForm.append('slot:u1:cutout', new Blob(['<html><script>alert(1)</script></html>'], { type: 'image/png' }), 'fake.png')
    expect((await anon.ask('POST', `${uploadPath}?format=json`, badForm, {}, '203.0.113.13')).status).toBe(415)

    // 8. Customer uploads real PNG + JPEG without signing in
    const okForm = new FormData()
    okForm.append('slot:u1:cutout', new Blob([PNG_1X1], { type: 'image/png' }), 'cutout.png')
    okForm.append('slot:u1:power', new Blob([JPEG_TINY], { type: 'image/jpeg' }), 'breaker.jpg')
    const upRes = await anon.ask('POST', `${uploadPath}?format=json`, okForm, {}, '203.0.113.14')
    expect(upRes.status).toBe(200)
    const uploaded = (await upRes.json()) as { ok: true; view: PublicSiteCheck }
    expect(uploaded.view.allUploaded).toBe(true)
    expect(uploaded.view.approved).toBe(false)

    // 9. Delivery is STILL held until staff say yes!
    expect((await bob.change('parcel', blockedParcel.id, null, blockedParcel)).status).toBeGreaterThanOrEqual(400)

    // 10. Staff fetches the updated check and can view the uploaded photo bytes
    const snap = (await (await bob.ask('GET', '/api/all')).json()) as { held: Held }
    const withPhotos = snap.held.siteCheck!.find((c) => c.id === check.id)!
    const photoId = withPhotos.items[0]!.slots[0]!.photo!
    expect(photoId).toBeTruthy()
    const photoRes = await bob.ask('GET', `/api/after/site-check-photo?id=${check.id}&file=${photoId}`)
    expect(photoRes.status).toBe(200)
    expect(photoRes.headers.get('content-type')).toBe('image/png')
    expect(new Uint8Array(await photoRes.arrayBuffer())).toEqual(PNG_1X1)

    // 11. Staff approves -> parcel creation now SUCCEEDS!
    const approved: SiteCheck = {
      ...withPhotos,
      ...approvalPatch({ one: () => ({ siteCheck: { approvalDays: 14 } }) as never }, 'bob', 'Cutout and 32A breaker verified'),
    }
    expect((await bob.change('siteCheck', check.id, withPhotos, approved)).status).toBe(200)
    expect((await bob.change('parcel', blockedParcel.id, null, blockedParcel)).status).toBe(200)

    // 12. Re-uploading a new photo clears prior approval -> dispatching the made parcel is blocked again until re-approved
    const retakeForm = new FormData()
    retakeForm.append('slot:u1:cutout', new Blob([PNG_1X1], { type: 'image/png' }), 'cutout2.png')
    expect((await anon.ask('POST', `${uploadPath}?format=json`, retakeForm, {}, '203.0.113.15')).status).toBe(200)

    const dispatched: Parcel = {
      ...blockedParcel,
      state: 'taken',
      steps: [...blockedParcel.steps, { id: 'st-taken', to: 'taken', on: today, from: 'hand', by: 'bob', at: Date.now() }],
    }
    expect((await bob.change('parcel', blockedParcel.id, blockedParcel, dispatched)).status).toBeGreaterThanOrEqual(400)

    // 13. Reissuing the link bumps gen and invalidates the old link
    const reRes = await bob.ask('GET', `/api/after/site-check-link?id=${check.id}&reissue=1`)
    expect(reRes.status).toBe(200)
    const { path: newPath, gen } = (await reRes.json()) as { path: string; gen: number }
    expect(gen).toBe(2)
    expect((await anon.ask('GET', `${uploadPath}?format=json`, undefined, {}, '203.0.113.16')).status).toBe(404)
    expect((await anon.ask('GET', `${newPath}?format=json`, undefined, {}, '203.0.113.17')).status).toBe(200)

    // 14. Turning the master switch OFF immediately releases the waiting order for dispatch
    const snap2 = (await (await ann.ask('GET', '/api/all')).json()) as { held: Held }
    const houseNow = snap2.held.house![0]!
    expect((await ann.change('house', 'house', houseNow, { ...houseNow, siteCheck: { ...houseNow.siteCheck, on: false } })).status).toBe(200)
    expect((await bob.change('parcel', blockedParcel.id, blockedParcel, dispatched)).status).toBe(200)
  })

  it('passes orders untouched when the site-check switch is off by default', async () => {
    const os = await startServer({ order: ORDERS }, false)
    const bob = new Client(os)
    await bob.login('bob')
    const check = newSiteCheck(
      { one: (of, id) => (of === 'order' ? ORDERS.find((o) => o.id === id) : { lang: 'en' }) as never },
      'ord-install',
      'bob',
    )
    expect((await bob.change('siteCheck', check.id, null, check)).status).toBe(200)
    // Switch is OFF -> parcel creation succeeds even with missing photos and no approval
    const parcel = parcelFor('prc-off-switch', ORDERS[0]!, 'bob')
    expect((await bob.change('parcel', parcel.id, null, parcel)).status).toBe(200)
  })
})
