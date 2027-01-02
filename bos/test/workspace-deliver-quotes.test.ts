// Real-server tests for delivery: carrier rate comparison through real carrier adapters + local HTTP server,
// free delivery from a set amount and for web orders paid online in full, seller override with audit trail,
// and web orders keeping the buyer's agreed delivery fee.
import { createServer, type Server } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createVietnamCountryPack } from '../workspace/packages/vietnam/country-pack.ts'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { newId, type Carrier, type Change, type Held, type Order, type Parcel, type Payment, type Person } from '../workspace/src/base/model.ts'
import { make } from '../workspace/src/deliver/acts.ts'
import { collection, deliverySuggestion } from '../workspace/src/deliver/collection.ts'
import type { CarrierQuoteResult } from '../workspace/src/deliver/kinds.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

const AT = 'http://shop.test'
const folders: string[] = []
const opened: Served[] = []
const httpServers: Server[] = []

afterEach(async () => {
  for (const s of httpServers.splice(0)) await new Promise<void>((done) => s.close(() => done()))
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
  async ask(method: string, path: string, body?: unknown): Promise<Response> {
    const res = await this.os.fetch(new Request(AT + path, {
      method,
      headers: {
        ...(method === 'GET' ? {} : { origin: AT }),
        ...(this.cookie ? { cookie: this.cookie } : {}),
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    }), '10.0.0.1')
    const set = res.headers.get('set-cookie')
    if (set) this.cookie = set.split(';')[0]!
    return res
  }
  async login(who: string) {
    const link = (await this.os.link(who)).split('/').at(-1)
    expect((await this.ask('POST', '/api/door', { link })).status).toBe(200)
  }
  async all() {
    const res = await this.ask('GET', '/api/all')
    expect(res.status).toBe(200)
    return (await res.json()) as { held: Held; at: number }
  }
  async put(...changes: Array<Pick<Change, 'of' | 'item' | 'was' | 'now'>>) {
    const full: Change[] = changes.map((one) => ({ id: newId(), by: 'whoever', at: Date.now(), ...one }))
    const res = await this.ask('POST', '/api/changes', { changes: full })
    return { status: res.status, ...((await res.json()) as { why?: string; at?: number }) }
  }
}

/** Three days from whenever this runs. As a fixed day it was later than tomorrow until that day came, and then GHN was the soonest and main went red. */
const GHN_BY = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10)
async function startCarrierHttp(): Promise<string> {
  const srv = createServer((req, res) => {
    const chunks: Buffer[] = []
    req.on('data', (c) => chunks.push(c as Buffer))
    req.on('end', () => {
      res.setHeader('content-type', 'application/json')
      if (req.url === '/v2/shipping-order/fee') {
        res.end(JSON.stringify({ code: 200, message: 'OK', data: { total: 28_000 } }))
        return
      }
      if (req.url === '/v2/shipping-order/leadtime') {
        res.end(JSON.stringify({ code: 200, message: 'OK', data: { leadtime: Math.floor(Date.parse(`${GHN_BY}T10:00:00Z`) / 1000) } }))
        return
      }
      if (req.url === '/shipments') {
        res.end(JSON.stringify({
          id: 'shp_1',
          rates: [
            { id: 'r1', rate: '45000', currency: 'VND', delivery_days: 1 },
            { id: 'r2', rate: '60000', currency: 'VND', delivery_days: 3 },
          ],
        }))
        return
      }
      if (req.url?.startsWith('/services/shipment/fee?')) {
        res.end(JSON.stringify({ success: true, fee: { fee: 19_000, insurance_fee: 2_500, delivery: true } }))
        return
      }
      if (req.url === '/order/getPriceAll') {
        res.end(JSON.stringify([{ MA_DV_CHINH: 'VCN', GIA_CUOC: 24_000, THOI_GIAN: '24 giờ' }]))
        return
      }
      res.statusCode = 404
      res.end(JSON.stringify({ code: 404, message: 'not found' }))
    })
  })
  httpServers.push(srv)
  await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', () => resolve()))
  const addr = srv.address() as { port: number }
  return `http://127.0.0.1:${addr.port}`
}

async function startServer(seed: Partial<Held> = {}, carriers?: Carrier[], deliveryFree?: { over?: number; webPaidOnline?: boolean }) {
  const dir = mkdtempSync(join(tmpdir(), 'os-deliver-'))
  folders.push(dir)
  const base = bare({ name: 'Harbour Supply', currency: 'VND', lang: 'en' }, { id: 'ann', name: 'Ann' })
  const first = (): Held => ({
    ...base,
    house: base.house!.map((h) => ({
      ...h,
      payto: 'cash' as const,
      places: ['home', 'orders', 'deliver', 'money'],
      ...(carriers ? { carriers } : {}),
      ...(deliveryFree ? { deliveryFree } : {}),
    })),
    person: [...base.person!, person('bob')],
    ...seed,
  })
  const os = await serve({ keep: sqliteKeep(dir), first, seal: 'deliver-quotes-test-seal-key-0123456789' })
  opened.push(os)
  return os
}

const makeOrder = (id: string, total: number, extra: Partial<Order> = {}): Order => ({
  id, number: `ORD-${id}`, who: 'River Guest', place: '12 Market St',
  lines: [{ id: 'l1', words: 'Kettle', count: 1, price: total, tax: '0' }],
  currency: 'VND', state: 'confirmed',
  steps: [{ id: 's1', to: 'confirmed', by: 'ann', at: Date.now() - 5000 }],
  by: 'ann', at: Date.now() - 10_000, ...extra,
})

describe('delivery: carrier rate comparison & free-delivery rules through real server', () => {
  it('compares prices across active carrier adapters before booking, marks cheapest/soonest, and explains carriers with no price', async () => {
    const carrierUrl = await startCarrierHttp()
    const carriers: Carrier[] = [
      { id: 'own', name: 'Shop Van', by: 'own', days: 2 }, // no flat price set -> must say so!
      { id: 'flat', name: 'Local Runner', by: 'hand', days: 3, price: 35_000 },
      { id: 'ghn1', name: 'GHN Express', by: 'ghn', days: 2 },
      { id: 'ghn_unconfigured', name: 'GHN Backup', by: 'ghn', days: 2 },
      { id: 'ep1', name: 'EasyPost Global', by: 'easypost', days: 1 },
    ]
    const ord = makeOrder('Q1', 500_000)
    const os = await startServer({ order: [ord] }, carriers)
    const ann = new Client(os), bob = new Client(os)
    await ann.login('ann')
    await bob.login('bob')

    // Non-owner cannot write carrier credentials
    expect((await bob.ask('POST', '/api/modules/deliver/carrier-creds', { carrier: 'ghn1', token: 'tok', shop: '123', base: carrierUrl })).status).toBe(404)

    // Owner configures real adapter endpoints pointing to local HTTP server
    expect((await ann.ask('POST', '/api/modules/deliver/carrier-creds', { carrier: 'ghn1', token: 'tok', shop: '123', base: carrierUrl })).status).toBe(200)
    expect((await ann.ask('POST', '/api/modules/deliver/carrier-creds', { carrier: 'ep1', key: 'ep_key', base: carrierUrl })).status).toBe(200)

    // Seller compares prices on the order before booking a parcel
    const res = await bob.ask('POST', '/api/modules/deliver/quotes', {
      order: ord.id,
      grams: 1200,
      to: { name: 'River Guest', place: '12 Market St', code: '1488:1A0807', city: 'Hanoi', zip: '100000', country: 'VN' },
      from: { name: 'Harbour Supply', place: '1 Dock Rd', city: 'Hanoi', zip: '100000', country: 'VN' },
    })
    expect(res.status).toBe(200)
    const result = (await res.json()) as CarrierQuoteResult
    expect(result.order).toBe('Q1')
    expect(result.currency).toBe('VND')

    const byId = new Map(result.offers.map((o) => [o.id, o]))
    // GHN answered 28,000 -> cheapest!
    expect(byId.get('ghn1')).toMatchObject({ price: { cents: 28_000, currency: 'VND', by: GHN_BY }, cheapest: true })
    // Flat-rate carrier answered 35,000
    expect(byId.get('flat')).toMatchObject({ price: { cents: 35_000, currency: 'VND' }, cheapest: false })
    // EasyPost answered 45,000 in 1 day -> soonest!
    expect(byId.get('ep1')).toMatchObject({ price: { cents: 45_000, currency: 'VND' }, cheapest: false, soonest: true })
    // Unpriced own driver explicitly says it has no price and is never cheapest/soonest
    expect(byId.get('own')).toMatchObject({ cheapest: false, soonest: false })
    expect(byId.get('own')!.price).toBeUndefined()
    expect(byId.get('own')!.wrong).toMatch(/no price/i)
    // Unconfigured carrier explicitly says credentials are missing and does not break other quotes
    expect(byId.get('ghn_unconfigured')).toMatchObject({ cheapest: false, soonest: false })
    expect(byId.get('ghn_unconfigured')!.price).toBeUndefined()
    expect(byId.get('ghn_unconfigured')!.wrong).toMatch(/credentials/i)

    // Missing order -> 404
    expect((await bob.ask('POST', '/api/modules/deliver/quotes', { order: 'missing' })).status).toBe(404)
  })

  it('wires GHTK & Viettel Post CountryPack adapters into carrier quotes and blocks SSRF carrier-creds hosts', async () => {
    const carrierUrl = await startCarrierHttp()
    const carriers: Carrier[] = [
      { id: 'flat', name: 'Local Runner', by: 'hand', days: 3, price: 35_000 },
      { id: 'ghtk1', name: 'GHTK Express', by: 'ghtk', days: 2 },
      { id: 'vtp1', name: 'Viettel Post', by: 'vtp', days: 2 },
    ]
    const ord = makeOrder('VNQ1', 600_000)
    const dir = mkdtempSync(join(tmpdir(), 'os-deliver-vn-'))
    folders.push(dir)
    const base = bare({ name: 'Harbour Supply', currency: 'VND', lang: 'en' }, { id: 'ann', name: 'Ann' })
    const os = await serve({
      keep: sqliteKeep(dir),
      first: () => ({
        ...base,
        house: base.house!.map((h) => ({ ...h, payto: 'cash' as const, places: ['home', 'orders', 'deliver', 'money'], carriers })),
        person: [...base.person!, person('bob')],
        order: [ord],
      }),
      countryPack: createVietnamCountryPack(),
      seal: 'deliver-vn-quotes-test-seal-0123456789',
    })
    opened.push(os)
    const ann = new Client(os), bob = new Client(os)
    await ann.login('ann')
    await bob.login('bob')

    // Planted SSRF faults: carrier-creds refuses cloud metadata, RFC1918, evil host, suffix bypass, plain HTTP
    for (const badBase of [
      'http://169.254.169.254/latest/meta-data',
      'http://10.0.0.1:8080',
      'https://evil.example.com',
      'https://services.giaohangtietkiem.vn.evil.com',
      'http://services.giaohangtietkiem.vn',
    ]) {
      const bad = await ann.ask('POST', '/api/modules/deliver/carrier-creds', { carrier: 'ghtk1', token: 'tok', base: badBase })
      expect(bad.status, `must reject ${badBase}`).toBe(400)
    }

    // Configure GHTK + Viettel Post against local test HTTP server (explicitly allowed in Vitest test env only)
    expect((await ann.ask('POST', '/api/modules/deliver/carrier-creds', { carrier: 'ghtk1', token: 'ghtk-tok', client_source: 'S1', base: carrierUrl })).status).toBe(200)
    expect((await ann.ask('POST', '/api/modules/deliver/carrier-creds', { carrier: 'vtp1', token: 'vtp-tok', base: carrierUrl })).status).toBe(200)

    const res = await bob.ask('POST', '/api/modules/deliver/quotes', {
      order: ord.id,
      grams: 1000,
      to: { name: 'River Guest', place: '12 Market St', code: '1488:20101', city: '201' },
      from: { name: 'Harbour Supply', place: '1 Dock Rd', code: '1442:20109', city: '201' },
    })
    expect(res.status).toBe(200)
    const result = (await res.json()) as CarrierQuoteResult
    const byId = new Map(result.offers.map((o) => [o.id, o]))
    // GHTK answered 19,000 + 2,500 = 21,500 -> cheapest!
    expect(byId.get('ghtk1')).toMatchObject({ by: 'ghtk', price: { cents: 21_500, currency: 'VND' }, cheapest: true })
    // Viettel Post answered 24,000 in 24h -> soonest!
    expect(byId.get('vtp1')).toMatchObject({ by: 'vtp', price: { cents: 24_000, currency: 'VND' }, cheapest: false, soonest: true })
    expect(byId.get('flat')).toMatchObject({ price: { cents: 35_000, currency: 'VND' }, cheapest: false })
  })

  it('suggests free delivery over threshold or for web orders paid online in full, audits seller overrides, and locks web buyer delivery fee', async () => {
    const bigOrder = makeOrder('BIG', 1_200_000)
    const smallOrder = makeOrder('SML', 400_000)
    const webPaid = makeOrder('WEBP', 350_000, {
      from: 'web',
      placed: { way: 'Standard', pay: 'card', phone: '+84901234567', lang: 'en', thread: 'th1', buyerFee: 0 },
    })
    const webPay: Payment = {
      id: 'pay-webp', dir: 'in', way: 'card', for: 'rest', amount: 350_000, currency: 'VND',
      order: 'WEBP', by: 'ann', at: Date.now() - 2000,
    }
    const webCod = makeOrder('WEBC', 1_230_000, {
      from: 'web',
      lines: [
        { id: 'l1', words: 'Blender', count: 1, price: 1_200_000, tax: '0' },
        { id: 'l2', words: 'Delivery', count: 1, price: 30_000, tax: '0' },
      ],
      placed: { way: 'Standard', pay: 'delivery', phone: '+84901234567', lang: 'en', thread: 'th2', buyerFee: 30_000 },
    })
    const webDeposit: Payment = {
      id: 'pay-webc', dir: 'in', way: 'transfer', for: 'deposit', amount: 200_000, currency: 'VND',
      order: 'WEBC', by: 'ann', at: Date.now() - 2000,
    }

    const os = await startServer(
      { order: [bigOrder, smallOrder, webPaid, webCod], payment: [webPay, webDeposit] },
      [{ id: 'own', name: 'Shop Van', by: 'own', days: 1, price: 30_000 }],
      { over: 1_000_000, webPaidOnline: true },
    )
    const bob = new Client(os)
    await bob.login('bob')

    const readBox = async () => new Box(memorySource(), (await bob.all()).held)
    const box = await readBox()

    // 1. Suggestions match rules with reasons
    expect(deliverySuggestion(box, bigOrder)).toMatchObject({ free: true, reason: 'over_amount', threshold: 1_000_000 })
    expect(deliverySuggestion(box, smallOrder)).toMatchObject({ free: false, reason: 'none' })
    expect(deliverySuggestion(box, webPaid)).toMatchObject({ free: true, reason: 'web_paid_online' })

    // 2. Parcel for webPaid accepts suggested free delivery through real server
    const webPaidParcel = make(new Box(memorySource(), { ...(await bob.all()).held, house: (await bob.all()).held.house!.map((h) => ({ ...h, me: 'bob' })) }), webPaid.id, { carrier: 'own' }) as Parcel
    expect(webPaidParcel.freeShip).toEqual({ free: true, suggested: true, reason: 'web_paid_online' })
    expect((await bob.put({ of: 'parcel', item: webPaidParcel.id, was: null, now: webPaidParcel })).status).toBe(200)

    // 3. Seller changing the free-delivery suggestion on bigOrder WITHOUT reason is blocked by both helper and server
    const bobBox = () => new Box(memorySource(), { ...(box as unknown as { all: never }), house: box.all('house').map((h) => ({ ...h, me: 'bob' })), order: box.all('order'), payment: box.all('payment'), parcel: [] })
    expect(make(bobBox(), bigOrder.id, { carrier: 'own', freeShip: false })).toBe('why')

    // Bypassing helper: server rejects override with missing reason or spoofed actor or faked suggestion
    const rawNoWhy: Parcel = { ...webPaidParcel, id: 'p-bad1', order: bigOrder.id, number: 'ORD-BIG-1', cod: 1_200_000, buyerFee: 0, freeShip: { free: false, suggested: true, reason: 'over_amount' } }
    expect((await bob.put({ of: 'parcel', item: rawNoWhy.id, was: null, now: rawNoWhy })).status).toBeGreaterThanOrEqual(400)
    const rawSpoof: Parcel = { ...rawNoWhy, id: 'p-bad2', freeShip: { free: false, suggested: true, reason: 'over_amount', override: { by: 'ann', at: Date.now(), why: 'Remote island' } } }
    expect((await bob.put({ of: 'parcel', item: rawSpoof.id, was: null, now: rawSpoof })).status).toBeGreaterThanOrEqual(400)
    const rawFakeSuggest: Parcel = { ...rawNoWhy, id: 'p-bad3', freeShip: { free: false, suggested: false, reason: 'none' } }
    expect((await bob.put({ of: 'parcel', item: rawFakeSuggest.id, was: null, now: rawFakeSuggest })).status).toBeGreaterThanOrEqual(400)

    // Seller changing suggestion WITH real reason succeeds through server and is kept immutably
    const heldNow = (await bob.all()).held
    const overrideParcel = make(
      new Box(memorySource(), { ...heldNow, house: heldNow.house!.map((h) => ({ ...h, me: 'bob' })) }),
      bigOrder.id,
      { carrier: 'own', cod: 1_200_000, freeShip: false, freeShipWhy: 'Heavy appliance outside free zone' },
    ) as Parcel
    expect(overrideParcel.freeShip).toMatchObject({
      free: false, suggested: true, reason: 'over_amount',
      override: { by: 'bob', why: 'Heavy appliance outside free zone' },
    })
    expect((await bob.put({ of: 'parcel', item: overrideParcel.id, was: null, now: overrideParcel })).status).toBe(200)

    // Tampering with freeShip after parcel creation is refused by server
    const tamper = await bob.put({
      of: 'parcel', item: overrideParcel.id, was: overrideParcel,
      now: { ...overrideParcel, freeShip: { free: true, suggested: true, reason: 'over_amount' } },
    })
    expect(tamper.status).toBeGreaterThanOrEqual(400)

    // 4. Web COD order keeps the delivery fee the buyer agreed to (30,000), even when goods >= 1,000,000 and after a 200,000 deposit -> COD 1,030,000, buyerFee 30,000
    const dueWeb = collection(webCod, 1_030_000)
    expect(dueWeb).toEqual({ cod: 1_030_000, buyerFee: 30_000 })
    const heldWeb = (await bob.all()).held
    const webCodParcel = make(
      new Box(memorySource(), { ...heldWeb, house: heldWeb.house!.map((h) => ({ ...h, me: 'bob' })) }),
      webCod.id,
      { carrier: 'own' },
    ) as Parcel
    expect(webCodParcel.cod).toBe(1_030_000)
    expect(webCodParcel.buyerFee).toBe(30_000)

    // Server refuses dropping buyerFee to 0 or changing COD on web order
    expect((await bob.put({ of: 'parcel', item: 'p-badfee', was: null, now: { ...webCodParcel, id: 'p-badfee', buyerFee: 0 } })).status).toBeGreaterThanOrEqual(400)
    expect((await bob.put({ of: 'parcel', item: 'p-badcod', was: null, now: { ...webCodParcel, id: 'p-badcod', cod: 1_000_000 } })).status).toBeGreaterThanOrEqual(400)
    // Valid web COD parcel with exact buyerFee & COD succeeds
    expect((await bob.put({ of: 'parcel', item: webCodParcel.id, was: null, now: webCodParcel })).status).toBe(200)
  })
})
