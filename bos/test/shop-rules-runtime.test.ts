// End-to-end runtime integration tests proving Agency OS's official shop, order, pricing,
// buying, delivery and HTTP server doors enforce the wired shop-rules invariants for both
// Vietnamese (VND, vi, Asia/Ho_Chi_Minh) and non-Vietnamese (GBP/EUR, en, Europe/London) shops.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { newId, type BuyLine, type Change, type Held, type Order, type Parcel, type Payment, type Row, type Table } from '../workspace/src/base/model.ts'
import { writeBuy } from '../workspace/src/buying/acts.ts'
import { costs } from '../workspace/src/buying/sums.ts'
import { collection } from '../workspace/src/deliver/collection.ts'
import { make as makeParcel } from '../workspace/src/deliver/acts.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { validCheckout, type Due } from '../workspace/src/shop/placing.ts'
import { secondYes, waiting } from './second-yes.ts'
import { shopHeld } from './shop-goods.ts'

const AT = 'http://retail.test'
const folders: string[] = []
const opened: Served[] = []

afterEach(async () => {
  for (const os of opened.splice(0)) await os.close().catch(() => {})
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true })
})

class Session {
  cookie = ''
  readonly os: Served
  constructor(os: Served) { this.os = os }

  async api(method: 'GET' | 'POST', path: string, body?: unknown) {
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
    return { status: res.status, body: await res.json().catch(() => null) as Record<string, unknown> | null }
  }

  async login(who = 'me') {
    const link = (await this.os.link(who)).split('/').at(-1)
    const res = await this.api('POST', '/api/door', { link })
    expect(res.status).toBe(200)
  }

  async put(...changes: Array<Pick<Change, 'of' | 'item' | 'was' | 'now'>>) {
    const full: Change[] = changes.map((one) => ({ id: newId(), by: 'me', at: Date.now(), ...one }))
    return this.api('POST', '/api/changes', { changes: full })
  }
}

async function startServer(first: () => Held) {
  const dir = mkdtempSync(join(tmpdir(), 'shop-rules-rt-'))
  folders.push(dir)
  const os = await serve({ keep: sqliteKeep(dir), first })
  opened.push(os)
  return os
}

function webPost(os: Served, path: string, form: Record<string, string>, cookie = '') {
  return os.fetch(new Request(AT + path, {
    method: 'POST',
    headers: {
      origin: AT,
      'content-type': 'application/x-www-form-urlencoded',
      ...(cookie ? { cookie } : {}),
    },
    body: new URLSearchParams(form).toString(),
  }), '10.0.0.1')
}

function vnShopSeed(): Held {
  const seed = shopHeld({ name: 'Lantern House', currency: 'VND', lang: 'vi', zone: 'Asia/Ho_Chi_Minh' }, 25_000, 25_000)
  return {
    ...seed,
    house: seed.house!.map((h) => ({ ...h, payto: 'cash' as const, places: ['home', 'orders', 'deliver', 'buying', 'money'] })),
  }
}

describe('shop-rules wired into Agency OS runtime doors', () => {
  it('allows valid Vietnamese (VND) and non-Vietnamese (GBP) webshop checkouts while refusing bad totals and tampered terms', async () => {
    // 1. Vietnamese VND retail checkout over HTTP (Asia/Ho_Chi_Minh, COD with buyer delivery fee)
    const vnOs = await startServer(vnShopSeed)
    const vnCart = 'cart=kettle-green~1'
    const vnRes = await webPost(vnOs, '/s/checkout', {
      name: 'Minh Tran',
      phone: '0901234567',
      email: 'minh@lantern.test',
      street: '18 Le Loi',
      ward: 'Ben Nghe',
      city: 'Ho Chi Minh',
      post: '',
      way: 'home',
      pay: 'delivery',
      once: 'vn-order-valid-001',
      seen: '1350000',
      goods: 'kettle-green~1',
      do: 'place',
    }, vnCart)
    expect(vnRes.status).toBe(303)
    expect(vnRes.headers.get('location')).toMatch(/^\/s\/orders\/.+#new$/)
    const vnOrder = vnOs.box.all('order')[0]!
    expect(vnOrder.currency).toBe('VND')
    expect(vnOrder.state).toBe('confirmed')
    expect(vnOrder.placed?.pay).toBe('delivery')
    expect(vnOrder.placed?.buyerFee).toBe(125000)

    // Tampered seen total on HTTP checkout is refused (no second order written)
    const vnTamper = await webPost(vnOs, '/s/checkout', {
      name: 'Minh Tran',
      phone: '0901234567',
      email: 'minh@lantern.test',
      street: '18 Le Loi',
      ward: 'Ben Nghe',
      city: 'Ho Chi Minh',
      post: '',
      way: 'home',
      pay: 'delivery',
      once: 'vn-order-tampered-002',
      seen: '100',
      goods: 'kettle-green~1',
      do: 'place',
    }, vnCart)
    expect(vnTamper.status).toBe(200)
    expect(vnOs.box.all('order')).toHaveLength(1)

    // 2. Non-Vietnamese GBP retail checkout over HTTP (Europe/London, COD with buyer delivery fee)
    const gbOs = await startServer(() => shopHeld({ name: 'Harbour Goods', currency: 'GBP', lang: 'en', zone: 'Europe/London' }))
    const gbRes = await webPost(gbOs, '/s/checkout', {
      name: 'Clara Reed',
      phone: '020 7946 0100',
      email: 'clara@harbour.test',
      street: '4 Mill Lane',
      ward: '',
      city: 'Bristol',
      post: 'BS1 4AA',
      way: 'home',
      pay: 'delivery',
      once: 'gb-order-valid-001',
      seen: '5400',
      goods: 'kettle-green~1',
      do: 'place',
    }, 'cart=kettle-green~1')
    expect(gbRes.status).toBe(303)
    expect(gbOs.box.all('order')).toHaveLength(1)
    expect(gbOs.box.all('order')[0]).toMatchObject({ currency: 'GBP', state: 'confirmed' })

    // 3. Direct validCheckout invariants reject planted bad currency, zone, negative price, excess discount, and bad COD fee
    const goodDue: Due = {
      lines: [
        { id: 'l1', words: 'Ceramic Lamp', count: 1, price: 250_000, tax: '0' },
        { id: 'l2', words: 'Delivery', count: 1, price: 30_000, tax: '0' },
      ],
      sum: {
        lines: [
          { id: 'l1', full: 250_000, cut: 0, share: 0, net: 250_000, tax: 0, all: 250_000 },
          { id: 'l2', full: 30_000, cut: 0, share: 0, net: 30_000, tax: 0, all: 30_000 },
        ],
        full: 280_000, off: 0, net: 280_000, tax: 0, all: 280_000, rates: [{ rate: '0', net: 280_000, tax: 0 }],
      },
      fee: 30_000,
      all: 280_000,
      taxIn: true,
    }
    const now = Date.UTC(2026, 11, 1, 12, 0, 0)
    expect(validCheckout(goodDue, 'delivery', 'VND', now, 'Asia/Ho_Chi_Minh')).toBe(true)
    expect(validCheckout(goodDue, 'delivery', 'GBP', now, 'Europe/London')).toBe(true)
    expect(validCheckout(goodDue, 'delivery', 'ZZZ', now, 'Asia/Ho_Chi_Minh')).toBe(false)
    expect(validCheckout({ ...goodDue, lines: [{ ...goodDue.lines[0]!, price: -100 }, goodDue.lines[1]!] }, 'delivery', 'VND', now, 'Asia/Ho_Chi_Minh')).toBe(false)
    expect(validCheckout({ ...goodDue, off: { cents: 300_000 } }, 'delivery', 'VND', now, 'Asia/Ho_Chi_Minh')).toBe(false)
    expect(validCheckout({ ...goodDue, fee: 300_000 }, 'delivery', 'VND', now, 'Asia/Ho_Chi_Minh')).toBe(false)
  })

  it('enforces order, discount, return/credit-note and payment invariants through POST /api/changes', async () => {
    const os = await startServer(() => bare({ name: 'Lantern House', currency: 'VND', lang: 'vi', zone: 'Asia/Ho_Chi_Minh' }))
    const s = new Session(os)
    await s.login('me')

    const baseOrder: Order = {
      id: 'ord-1',
      number: '1001',
      who: 'Minh Tran',
      lines: [{ id: 'l1', words: 'Ceramic Lamp', count: 2, price: 250_000, tax: '0' }],
      taxIn: true,
      currency: 'VND',
      state: 'confirmed',
      steps: [{ id: 's1', to: 'confirmed', by: 'me', at: 100 }],
      by: 'me',
      at: 100,
    }

    // Planted bad orders are refused by server
    // 1. Invalid ISO currency
    expect((await s.put({ of: 'order', item: 'bad-cur', was: null, now: { ...baseOrder, id: 'bad-cur', currency: 'FAKE' } })).status).toBe(403)
    // 2. Negative fixed discount
    expect((await s.put({ of: 'order', item: 'bad-neg-off', was: null, now: { ...baseOrder, id: 'bad-neg-off', off: { cents: -5000 } } })).status).toBe(403)
    // 3. Excess fixed discount > line subtotal (500,000)
    expect((await s.put({ of: 'order', item: 'bad-big-off', was: null, now: { ...baseOrder, id: 'bad-big-off', off: { cents: 600_000 } } })).status).toBe(403)
    // 4. Duplicate line IDs on confirmed order
    expect((await s.put({
      of: 'order', item: 'bad-dup-line', was: null,
      now: { ...baseOrder, id: 'bad-dup-line', lines: [baseOrder.lines[0]!, { ...baseOrder.lines[0]! }] },
    })).status).toBe(403)
    // 5. Overflowing line total (exceeds safe integer minor units)
    expect((await s.put({
      of: 'order', item: 'bad-overflow', was: null,
      now: { ...baseOrder, id: 'bad-overflow', lines: [{ id: 'l1', words: 'Vault', count: 1000, price: Number.MAX_SAFE_INTEGER }] },
    })).status).toBe(403)

    // Valid order with valid fixed discount (50,000 <= 500,000) succeeds
    const validOrder: Order = { ...baseOrder, off: { cents: 50_000 } }
    expect((await s.put({ of: 'order', item: validOrder.id, was: null, now: validOrder })).status).toBe(200)

    // Move order through ready -> over so we can test payments and returns/credit-notes
    const ready: Order = { ...validOrder, state: 'ready', steps: [...validOrder.steps, { id: 's2', to: 'ready', by: 'me', at: 200 }] }
    expect((await s.put({ of: 'order', item: validOrder.id, was: validOrder, now: ready })).status).toBe(200)
    const over: Order = { ...ready, state: 'over', steps: [...ready.steps, { id: 's3', to: 'over', by: 'me', at: 300 }] }
    expect((await s.put({ of: 'order', item: validOrder.id, was: ready, now: over })).status).toBe(200)

    // Planted bad payments are refused
    const payBase: Payment = {
      id: 'pay-1', dir: 'in', way: 'cash', for: 'rest', amount: 450_000, currency: 'VND',
      order: validOrder.id, by: 'me', at: 350,
    }
    // Non-cash tender attempting to produce change
    expect((await s.put({
      of: 'payment', item: 'pay-bad-change', was: null,
      now: { ...payBase, id: 'pay-bad-change', way: 'transfer', given: 500_000 },
    })).status).toBe(403)
    // Cash tender with given < amount
    expect((await s.put({
      of: 'payment', item: 'pay-short-cash', was: null,
      now: { ...payBase, id: 'pay-short-cash', given: 400_000 },
    })).status).toBe(403)
    // Invalid currency payment
    expect((await s.put({
      of: 'payment', item: 'pay-bad-cur', was: null,
      now: { ...payBase, id: 'pay-bad-cur', currency: 'ZZZ' },
    })).status).toBe(403)

    // Valid cash payment with change (500,000 given for 450,000 due) succeeds
    expect((await s.put({
      of: 'payment', item: payBase.id, was: null,
      now: { ...payBase, given: 500_000 },
    })).status).toBe(200)

    // Somebody who neither wrote the sale nor took its money: without them a return is refused whatever is in it.
    os.box.put('person', { id: 'mai', name: 'Mai', role: '', team: '', email: 'mai@retail.test', access: 'owner' })
    await os.box.settled()
    // Planted bad return/credit-note mutations are refused
    // 1. Inflated credit > worthBack (1 of 2 units = 225,000 worth; asking 225,001 credit)
    expect((await s.put({
      of: 'order', item: over.id, was: over,
      now: { ...over, back: [{ id: 'cn-1', by: 'me', at: 400, lines: [{ line: 'l1', count: 1 }], credit: 225_001 }] },
    })).status).toBe(403)
    // 2. Negative credit on return
    expect((await s.put({
      of: 'order', item: over.id, was: over,
      now: { ...over, back: [{ id: 'cn-neg', by: 'me', at: 400, lines: [{ line: 'l1', count: 1 }], credit: -1 }] },
    })).status).toBe(403)

    // Valid partial return with exact store credit (225,000) succeeds
    const afterFirstReturn: Order = {
      ...over,
      back: [{ id: 'cn-1', by: 'me', at: 400, lines: [{ line: 'l1', count: 1 }], credit: 225_000 }],
    }
    expect((await s.put({ of: 'order', item: over.id, was: over, now: afterFirstReturn })).status).toBe(202)
    expect(waiting(os)).toHaveLength(1)
    expect(os.box.one('order', over.id)!.back).toBeUndefined()
    await secondYes(os, 'mai')
    expect(os.box.one('order', over.id)!.back).toHaveLength(1)

    // Duplicate credit-note ID replay is refused
    expect((await s.put({
      of: 'order', item: over.id, was: afterFirstReturn,
      now: { ...afterFirstReturn, back: [...afterFirstReturn.back!, { id: 'cn-1', by: 'me', at: 410, lines: [{ line: 'l1', count: 1 }], credit: 225_000 }] },
    })).status).toBe(403)

    // Over-return exceeding original invoice quantity (1 + 2 > 2) is refused
    expect((await s.put({
      of: 'order', item: over.id, was: afterFirstReturn,
      now: { ...afterFirstReturn, back: [...afterFirstReturn.back!, { id: 'cn-over', by: 'me', at: 420, lines: [{ line: 'l1', count: 2 }] }] },
    })).status).toBe(403)
  })

  it('enforces landed-cost receipt floor on server price edits and allocateLandedCost + date/currency guards on shipments and supplier credits', async () => {
    const goodsTable: Table = {
      id: 'goods', name: 'Goods', one: 'Item', by: 'me', at: 1, order: 1, icon: 'Table2', views: [],
      fields: [
        { id: 'name', name: 'Name', type: 'text' },
        { id: 'qty', name: 'In stock', type: 'number' },
        { id: 'price', name: 'Price', type: 'money', currency: 'VND' },
        { id: 'from', name: 'Supplier', type: 'link', to: 'sellers' },
      ],
      stock: { field: 'qty', from: 'from', moves: [] },
      sell: { price: 'price' },
    }
    const sellersTable: Table = {
      id: 'sellers', name: 'Suppliers', one: 'Supplier', by: 'me', at: 1, order: 2, icon: 'Table2', views: [],
      fields: [{ id: 'name', name: 'Name', type: 'text' }],
    }
    const lampRow: Row = {
      id: 'lamp', table: 'goods', by: 'me', at: 1, made: 1, order: 1,
      values: { name: 'Ceramic Lamp', qty: 3, price: 120_000, from: ['kiln'] },
      lots: { at: 1, on: '2026-11-01', by: 'first' },
    }
    const bowlRow: Row = {
      id: 'bowl', table: 'goods', by: 'me', at: 1, made: 1, order: 2,
      values: { name: 'Ceramic Bowl', qty: 0, price: 80_000, from: ['kiln'] },
    }
    const supplierRow: Row = {
      id: 'kiln', table: 'sellers', by: 'me', at: 1, made: 1, order: 1,
      values: { name: 'River Kiln' },
    }

    // Lot of 3 lamps costing 270,001 VND total -> receiptFloor rounds up to 90,001 VND per unit!
    const os = await startServer(() => ({
      ...bare({ name: 'Lantern House', currency: 'VND', lang: 'vi', zone: 'Asia/Ho_Chi_Minh' }),
      table: [goodsTable, sellersTable],
      row: [lampRow, bowlRow, supplierRow],
      batch: [{ id: 'lot-1', row: 'lamp', by: 'me', came: '2026-11-01', at: 1, cents: 90_000, code: 'L1', total: 270_001 }],
      trip: [{ id: 'trip-1', row: 'lamp', batch: 'lot-1', do: 'in', at: 1, by: 'me', on: '2026-11-01', n: 3 }],
    }))
    const s = new Session(os)
    await s.login('me')

    // 1. Landed receiptFloor enforcement via server POST /api/changes
    // Setting price to 90,000 (1 dong below ceiling 90,001) is rejected (400)
    expect((await s.put({
      of: 'row', item: 'lamp', was: lampRow,
      now: { ...lampRow, values: { ...lampRow.values, price: 90_000 }, priceSign: { id: 'sig-1', field: 'price', large: true } },
    })).status).toBe(400)
    // Setting price to 90,001 (exact landed receipt floor) succeeds (200)
    expect((await s.put({
      of: 'row', item: 'lamp', was: lampRow,
      now: { ...lampRow, values: { ...lampRow.values, price: 90_001 }, priceSign: { id: 'sig-2', field: 'price', large: true } },
    })).status).toBe(200)

    // 2. Multi-purchase landed-cost shipment allocation through real HTTP endpoint
    const line = (id: string, stock: string, count: number, price: number): BuyLine => ({ id, stock, words: stock, count, price })
    const b1 = writeBuy(os.box, { from: 'kiln', who: 'River Kiln', day: '2026-11-10', lines: [line('l1', 'lamp', 3, 90_000)] })
    const b2 = writeBuy(os.box, { from: 'kiln', who: 'River Kiln', day: '2026-11-10', lines: [line('l2', 'bowl', 3, 90_000)] })
    await os.box.settled()

    // Invalid calendar date (Feb 31) and bogus currency refused
    expect((await s.api('POST', '/api/modules/buying/shipments', { action: 'create', name: 'Bad Date', day: '2026-02-31' })).status).toBe(400)
    expect((await s.api('POST', '/api/modules/buying/shipments', { action: 'create', name: 'Bad Cur', day: '2026-11-10', currency: 'ZZZ' })).status).toBe(400)

    // Valid VND shipment allocating 101 VND freight equally across 2 equal lines (51 vs 50, exact conservation = 101)
    const created = await s.api('POST', '/api/modules/buying/shipments', { action: 'create', name: 'Container VN-1', day: '2026-11-10', currency: 'VND' })
    expect(created.status).toBe(200)
    const shId = (created.body!.shipment as { id: string }).id
    expect((await s.api('POST', '/api/modules/buying/shipments', { action: 'attach', shipmentId: shId, buyId: b1.id })).status).toBe(200)
    expect((await s.api('POST', '/api/modules/buying/shipments', { action: 'attach', shipmentId: shId, buyId: b2.id })).status).toBe(200)

    // Planted bad cost: negative amount, bogus currency, impossible date refused
    expect((await s.api('POST', '/api/modules/buying/shipments', { action: 'add_cost', shipmentId: shId, kind: 'freight', amount: -50, by: 'value' })).status).toBe(400)
    expect((await s.api('POST', '/api/modules/buying/shipments', { action: 'add_cost', shipmentId: shId, kind: 'freight', amount: 101, currency: 'ZZZ', by: 'value' })).status).toBe(400)
    expect((await s.api('POST', '/api/modules/buying/shipments', { action: 'add_cost', shipmentId: shId, kind: 'freight', amount: 101, day: '2026-02-30', by: 'value' })).status).toBe(400)

    expect((await s.api('POST', '/api/modules/buying/shipments', { action: 'add_cost', shipmentId: shId, kind: 'freight', words: 'Domestic haul', amount: 101, currency: 'VND', by: 'value' })).status).toBe(200)
    const posted = await s.api('POST', '/api/modules/buying/shipments', { action: 'post', shipmentId: shId })
    expect(posted.status).toBe(200)
    expect(posted.body!.directTotal).toBe(101)
    const afterB1 = os.box.one('buy', b1.id)!
    const afterB2 = os.box.one('buy', b2.id)!
    expect((afterB1.extra ?? 0) + (afterB2.extra ?? 0)).toBe(101)
    expect(costs(afterB1)[0]).toBeGreaterThanOrEqual(90_016)
    expect(costs(afterB2)[0]).toBeGreaterThanOrEqual(90_016)

    // 3. Supplier credits endpoint rejects impossible dates, bogus currencies and non-positive amounts
    expect((await s.api('POST', '/api/modules/buying/credits', { action: 'create', kind: 'credit_note', from: 'kiln', who: 'River Kiln', cents: 50_000, day: '2026-02-30' })).status).toBe(400)
    expect((await s.api('POST', '/api/modules/buying/credits', { action: 'create', kind: 'credit_note', from: 'kiln', who: 'River Kiln', cents: 50_000, currency: 'FAKE', day: '2026-11-10' })).status).toBe(400)
    expect((await s.api('POST', '/api/modules/buying/credits', { action: 'create', kind: 'credit_note', from: 'kiln', who: 'River Kiln', cents: -10, day: '2026-11-10' })).status).toBe(400)
    expect((await s.api('POST', '/api/modules/buying/credits', { action: 'create', kind: 'credit_note', from: 'kiln', who: 'River Kiln', cents: 50_000, currency: 'VND', day: '2026-11-10' })).status).toBe(200)
  })

  it('enforces COD due invariants (goods - deposit + delivery) on delivery parcels over HTTP', async () => {
    const webCod: Order = {
      id: 'cod-1',
      number: '1010',
      who: 'Minh Tran',
      lines: [
        { id: 'l1', words: 'Ceramic Lamp', count: 1, price: 500_000, tax: '0' },
        { id: 'l2', words: 'Delivery', count: 1, price: 30_000, tax: '0' },
      ],
      taxIn: true,
      currency: 'VND',
      state: 'confirmed',
      steps: [{ id: 's1', to: 'confirmed', by: 'me', at: 100 }],
      from: 'web',
      place: '18 Le Loi, Ho Chi Minh',
      placed: { way: 'home', pay: 'delivery', to: '18 Le Loi, Ho Chi Minh', phone: '0901234567', lang: 'vi', thread: 'th-1', buyerFee: 30_000 },
      by: 'me',
      at: 100,
    }
    const deposit: Payment = {
      id: 'dep-1', dir: 'in', way: 'transfer', for: 'deposit', amount: 100_000, currency: 'VND',
      order: webCod.id, by: 'me', at: 150,
    }

    // Valid COD due: 500,000 goods - 100,000 deposit + 30,000 delivery = 430,000
    expect(collection(webCod, 430_000)).toEqual({ cod: 430_000, buyerFee: 30_000 })
    // Excess deposit (510,000 > 500,000 goods, leaving owes = 20,000 <= 30,000 delivery) is rejected
    expect(collection(webCod, 20_000).stop).toBe('shipping')
    // Corrupted owes > order total (negative deposit) is rejected by shop-rules codDue
    expect(collection(webCod, 600_000).stop).toBe('shipping')

    const os = await startServer(() => {
      const base = bare({ name: 'Lantern House', currency: 'VND', lang: 'vi', zone: 'Asia/Ho_Chi_Minh' })
      return {
        ...base,
        house: base.house!.map((h) => ({ ...h, carriers: [{ id: 'own', name: 'Shop Van', by: 'own' as const, days: 1, price: 30_000 }] })),
        order: [webCod],
        payment: [deposit],
      }
    })
    const s = new Session(os)
    await s.login('me')

    const held = (await s.api('GET', '/api/all')).body!.held as Held
    const box = new Box(memorySource(), held)
    const parcel = makeParcel(box, webCod.id, { carrier: 'own' }) as Parcel
    expect(parcel.cod).toBe(430_000)
    expect(parcel.buyerFee).toBe(30_000)

    // Tampered COD parcel (dropping fee or altering COD) is refused by server
    expect((await s.put({ of: 'parcel', item: 'p-bad', was: null, now: { ...parcel, id: 'p-bad', cod: 400_000 } })).status).toBeGreaterThanOrEqual(400)
    // Valid COD parcel succeeds through real server
    expect((await s.put({ of: 'parcel', item: parcel.id, was: null, now: parcel })).status).toBe(200)
  })
})
