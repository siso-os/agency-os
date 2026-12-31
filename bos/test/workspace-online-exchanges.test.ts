// Real-server end-to-end tests for online self-service returns and exchanges (Rules 1-6).
// Zero mocks of our own code: every action runs through the real HTTP server, SQLite store, stock engine, and till math.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import type { Held, Order, Payment, Person, Row, Table } from '../workspace/src/base/model.ts'
import type { Box } from '../workspace/src/base/box.ts'
import { availableStock, endExchangeHolds, holdKeyOf, previewReturnMoney, type ReturnMoneyPreview, type ReturnRequest } from '../workspace/src/after/returns.ts'
import { returnNo } from '../workspace/src/after/say.ts'
import type { CustomerPortalView } from '../workspace/src/outside/customer-page.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { keptFor } from '../workspace/src/stock/goods.ts'
import { backing } from '../workspace/src/till/acts.ts'

const AT = 'http://shop.test'
const DAY_MS = 86_400_000
const HOUR_MS = 3_600_000

// Valid minimal 1x1 PNG bytes for real magic-byte upload verification
const TINY_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cf0000000400012734270a0000000049454e44ae426082',
  'hex',
)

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
    const isForm = typeof FormData !== 'undefined' && body instanceof FormData
    const res = await this.os.fetch(new Request(AT + path, {
      method,
      headers: {
        ...(method === 'GET' ? {} : { origin: AT }),
        ...(this.cookie ? { cookie: this.cookie } : {}),
        ...(body !== undefined && !isForm ? { 'content-type': 'application/json' } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    }), from)
    const set = res.headers.get('set-cookie')
    if (set) {
      const part = set.split(';')[0]!
      if (part.endsWith('=')) this.cookie = ''
      else this.cookie = part
    }
    return res
  }
  async login(who: string) {
    const link = (await this.os.link(who)).split('/').at(-1)
    expect((await this.ask('POST', '/api/door', { link })).status).toBe(200)
  }
  async openPortal(staff: Client, rowId: string, ip = '203.0.113.10') {
    const minted = await staff.ask('POST', '/api/customers/portal-link', { row: rowId })
    expect(minted.status).toBe(200)
    const { path } = (await minted.json()) as { path: string }
    const res = await this.ask('POST', path, undefined, {}, ip)
    expect(res.status).toBe(303)
  }
}

interface SeedOptions {
  lang?: 'en' | 'vi'
  returns?: { days?: number; holdHours?: number; customerShipFee?: number }
  extraOrders?: Order[]
  extraPayments?: Payment[]
  points?: { per: number; gifts: { id: string; name: string; points: number; off: { cents: number } }[] }
}

async function startShop(opts: SeedOptions = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'os-exch-'))
  folders.push(dir)
  const now = Date.now()
  const base = bare({ name: 'Linen & Loom', currency: 'VND', lang: opts.lang ?? 'en' }, { id: 'ann', name: 'Ann' })
  const custTable: Table = {
    id: 'tbl-cust', name: 'Customers', one: 'Customer', icon: 'Users', order: 1, views: [], fields: [
      { id: 'f-name', name: 'Name', type: 'text' },
      { id: 'f-phone', name: 'Phone', type: 'phone' },
    ], by: 'ann', at: 1000,
  }
  const prodTable: Table = {
    id: 'tbl-prod', name: 'Products', one: 'Product', icon: 'Box', order: 2, views: [],
    stock: { field: 'f-qty', moves: [] },
    sell: { price: 'f-price' },
    fields: [
      { id: 'f-pname', name: 'Name', type: 'text' },
      { id: 'f-size', name: 'Size', type: 'text' },
      { id: 'f-colour', name: 'Colour', type: 'text' },
      { id: 'f-price', name: 'Price', type: 'money', currency: 'VND' },
      { id: 'f-qty', name: 'Qty', type: 'number' },
    ],
    by: 'ann', at: 1000,
  }

  const rows: Row[] = [
    { id: 'cust-a', table: 'tbl-cust', order: 1, made: 1000, values: { 'f-name': 'Alice Tran', 'f-phone': '0901000001' }, by: 'ann', at: 1000 },
    { id: 'cust-b', table: 'tbl-cust', order: 2, made: 1000, values: { 'f-name': 'Bob Le', 'f-phone': '0901000002' }, by: 'ann', at: 1000 },
    // Shirt S: started at 10, 3 went out on ord-a1 -> currently 7 on shelf
    {
      id: 'prod-s', table: 'tbl-prod', order: 1, made: 1000,
      values: { 'f-pname': 'Linen Shirt', 'f-size': 'S', 'f-colour': 'White', 'f-price': 500_000, 'f-qty': { n: 10, on: '2026-01-01', at: 1000, by: 'ann' } },
      slips: [{ id: 'slip-out-a1', n: -3, at: now - 2 * DAY_MS, by: 'ann', order: 'ord-a1', why: 'Order SO-1001' }],
      by: 'ann', at: 1000,
    },
    // Shirt M: exactly 1 in stock (tests single-unit hold & race)
    {
      id: 'prod-m', table: 'tbl-prod', order: 2, made: 1000,
      values: { 'f-pname': 'Linen Shirt', 'f-size': 'M', 'f-colour': 'Navy', 'f-price': 550_000, 'f-qty': { n: 1, on: '2026-01-01', at: 1000, by: 'ann' } },
      by: 'ann', at: 1000,
    },
    // Shirt L: 0 in stock (must NEVER be offered or exchangeable)
    {
      id: 'prod-l', table: 'tbl-prod', order: 3, made: 1000,
      values: { 'f-pname': 'Linen Shirt', 'f-size': 'L', 'f-colour': 'Black', 'f-price': 550_000, 'f-qty': { n: 0, on: '2026-01-01', at: 1000, by: 'ann' } },
      by: 'ann', at: 1000,
    },
    // Tote bag: 5 in stock, cheaper replacement (300,000)
    {
      id: 'prod-bag', table: 'tbl-prod', order: 4, made: 1000,
      values: { 'f-pname': 'Canvas Tote', 'f-size': 'One', 'f-colour': 'Sand', 'f-price': 300_000, 'f-qty': { n: 5, on: '2026-01-01', at: 1000, by: 'ann' } },
      by: 'ann', at: 1000,
    },
  ]

  const orders: Order[] = [
    // Delivered 2 days ago (inside 14-day window): 3 × Linen Shirt S @ 500,000 = 1,500,000, paid in full
    {
      id: 'ord-a1', number: 'SO-1001', who: 'Alice Tran', row: 'cust-a',
      lines: [{ id: 'l-a1', stock: 'prod-s', words: 'Linen Shirt S', count: 3, price: 500_000, tax: '0' }],
      currency: 'VND', state: 'over',
      steps: [{ id: 's-a1', to: 'over', by: 'ann', at: now - 2 * DAY_MS }],
      by: 'ann', at: now - 3 * DAY_MS,
    },
    // Still confirmed (NOT delivered yet) -> must NEVER be returnable
    {
      id: 'ord-a-undeliv', number: 'SO-1002', who: 'Alice Tran', row: 'cust-a',
      lines: [{ id: 'l-a2', stock: 'prod-s', words: 'Linen Shirt S', count: 1, price: 500_000, tax: '0' }],
      currency: 'VND', state: 'confirmed',
      steps: [{ id: 's-a2', to: 'confirmed', by: 'ann', at: now - DAY_MS }],
      by: 'ann', at: now - DAY_MS,
    },
    // Delivered 30 days ago (OUTSIDE 14-day window) -> expired
    {
      id: 'ord-a-old', number: 'SO-1003', who: 'Alice Tran', row: 'cust-a',
      lines: [{ id: 'l-a3', stock: 'prod-s', words: 'Linen Shirt S', count: 1, price: 500_000, tax: '0' }],
      currency: 'VND', state: 'over',
      steps: [{ id: 's-a3', to: 'over', by: 'ann', at: now - 30 * DAY_MS }],
      by: 'ann', at: now - 31 * DAY_MS,
    },
    // Bob's delivered order (for privacy & hold contention tests)
    {
      id: 'ord-b1', number: 'SO-2001', who: 'Bob Le', row: 'cust-b',
      lines: [{ id: 'l-b1', stock: 'prod-s', words: 'Linen Shirt S', count: 2, price: 500_000, tax: '0' }],
      currency: 'VND', state: 'over',
      steps: [{ id: 's-b1', to: 'over', by: 'ann', at: now - 2 * DAY_MS }],
      by: 'ann', at: now - 2 * DAY_MS,
    },
    ...(opts.extraOrders ?? []),
  ]

  const payments: Payment[] = [
    { id: 'pay-a1', order: 'ord-a1', dir: 'in', way: 'transfer', for: 'rest', amount: 1_500_000, currency: 'VND', by: 'ann', at: now - 3 * DAY_MS },
    { id: 'pay-a-old', order: 'ord-a-old', dir: 'in', way: 'transfer', for: 'rest', amount: 500_000, currency: 'VND', by: 'ann', at: now - 31 * DAY_MS },
    { id: 'pay-b1', order: 'ord-b1', dir: 'in', way: 'transfer', for: 'rest', amount: 1_000_000, currency: 'VND', by: 'ann', at: now - 2 * DAY_MS },
    ...(opts.extraPayments ?? []),
  ]

  const first = (): Held => ({
    ...base,
    house: base.house!.map((h) => ({
      ...h,
      payto: 'cash' as const,
      places: ['home', 'customers', 'orders', 'debts', 'after', 'stock'],
      ...(opts.returns ? { returns: opts.returns } : {}),
      ...(opts.points ? { points: opts.points } : {}),
    })),
    person: [...base.person!, person('staff1')],
    table: [...base.table!, custTable, prodTable],
    row: rows,
    order: orders,
    payment: payments,
  })

  const os = await serve({ keep: sqliteKeep(dir), first })
  opened.push(os)
  return os
}

describe('online self-service returns & exchanges (Rules 1-6)', () => {
  it('Rule 1: off by default until window set; only delivered lines in window within remaining qty; accepts valid photos and rejects spoofed files', async () => {
    // Part A: Shop has NOT set house.returns -> off by default!
    const osOff = await startShop()
    const staffOff = new Client(osOff), aliceOff = new Client(osOff)
    await staffOff.login('staff1')
    await aliceOff.openPortal(staffOff, 'cust-a')

    const viewOff = (await (await aliceOff.ask('GET', '/k?format=json', undefined, {}, '203.0.113.10')).json()) as CustomerPortalView
    expect(viewOff.returnsEnabled).toBeFalsy()
    expect(viewOff.orders.filter((o) => o.returnable)).toEqual([])
    const blockedOff = await aliceOff.ask('POST', '/k/returns?format=json', {
      order: 'ord-a1', kind: 'return', lines: [{ line: 'l-a1', count: 1 }], reason: 'defect', words: 'Broken button',
    }, {}, '203.0.113.10')
    expect(blockedOff.status).toBe(403)
    expect(((await blockedOff.json()) as { error: string }).error).toBe('off')

    // Part B: Shop enables 14-day return window
    const os = await startShop({ returns: { days: 14, holdHours: 48, customerShipFee: 30_000 } })
    const staff = new Client(os), alice = new Client(os)
    await staff.login('staff1')
    await alice.openPortal(staff, 'cust-a')

    const view = (await (await alice.ask('GET', '/k?format=json', undefined, {}, '203.0.113.10')).json()) as CustomerPortalView
    expect(view.returnsEnabled).toBe(true)
    // Only SO-1001 (delivered 2 days ago) is eligible; SO-1002 (confirmed) and SO-1003 (30d old) are excluded!
    const eligibleOrders = view.orders.filter((o) => o.returnable)
    expect(eligibleOrders.map((r) => r.number)).toEqual(['SO-1001'])
    expect(eligibleOrders[0]?.items[0]).toMatchObject({ id: 'l-a1', count: 3, returnable: 3 })

    // Undelivered order refused (409 not_delivered)
    const undelivRes = await alice.ask('POST', '/k/returns?format=json', {
      order: 'ord-a-undeliv', kind: 'return', lines: [{ line: 'l-a2', count: 1 }], reason: 'defect', words: 'Not delivered yet',
    }, {}, '203.0.113.10')
    expect(undelivRes.status).toBe(409)
    expect(((await undelivRes.json()) as { error: string }).error).toBe('not_delivered')

    // Expired order (>14d) refused (409 expired)
    const expiredRes = await alice.ask('POST', '/k/returns?format=json', {
      order: 'ord-a-old', kind: 'return', lines: [{ line: 'l-a3', count: 1 }], reason: 'defect', words: 'Too late now',
    }, {}, '203.0.113.10')
    expect(expiredRes.status).toBe(409)
    expect(((await expiredRes.json()) as { error: string }).error).toBe('expired')

    // Quantity > bought refused
    expect((await alice.ask('POST', '/k/returns?format=json', {
      order: 'ord-a1', kind: 'return', lines: [{ line: 'l-a1', count: 4 }], reason: 'defect', words: 'More than bought',
    }, {}, '203.0.113.10')).status).toBe(422)

    // Another customer's order refused with 404
    expect((await alice.ask('POST', '/k/returns?format=json', {
      order: 'ord-b1', kind: 'return', lines: [{ line: 'l-b1', count: 1 }], reason: 'defect', words: 'Not mine',
    }, {}, '203.0.113.10')).status).toBe(404)

    // Spoofed photo upload (HTML pretending to be PNG) rejected with 415
    const badForm = new FormData()
    badForm.set('order', 'ord-a1')
    badForm.set('kind', 'return')
    badForm.set('reason', 'defect')
    badForm.set('words', 'Seam tore on collar')
    badForm.append('line', 'l-a1')
    badForm.set('qty-l-a1', '2')
    badForm.append('photos', new File([Buffer.from('<html>not png</html>')], 'fake.png', { type: 'image/png' }))
    expect((await alice.ask('POST', '/k/returns?format=json', badForm, {}, '203.0.113.10')).status).toBe(415)

    // Valid multipart upload with real PNG photo succeeds (2 units of 3)
    const okForm = new FormData()
    okForm.set('order', 'ord-a1')
    okForm.set('kind', 'return')
    okForm.set('reason', 'defect')
    okForm.set('words', 'Seam tore on collar')
    okForm.append('line', 'l-a1')
    okForm.set('qty-l-a1', '2')
    okForm.append('photos', new File([TINY_PNG], 'collar.png', { type: 'image/png' }))
    const createdRes = await alice.ask('POST', '/k/returns?format=json', okForm, {}, '203.0.113.10')
    expect(createdRes.status).toBe(201)
    const { request: created } = (await createdRes.json()) as { request: ReturnRequest }
    expect(created.lines).toHaveLength(1)
    expect(created.lines[0]?.count).toBe(2)
    expect(created.photos).toHaveLength(1)

    // Staff can view the uploaded photo bytes via authenticated staff endpoint
    const photoRes = await staff.ask('GET', `/api/after/returns/photo?id=${encodeURIComponent(created.id)}&file=${encodeURIComponent(created.photos![0]!)}`)
    expect(photoRes.status).toBe(200)
    expect(photoRes.headers.get('content-type')).toBe('image/png')
    expect(Buffer.from(await photoRes.arrayBuffer())).toEqual(TINY_PNG)

    // Second request for 2 more units exceeds remaining (3 - 2 pending = 1) -> refused (422)
    expect((await alice.ask('POST', '/k/returns?format=json', {
      order: 'ord-a1', kind: 'return', lines: [{ line: 'l-a1', count: 2 }], reason: 'size', words: 'Want 2 more',
    }, {}, '203.0.113.10')).status).toBe(422)

    // Request for the last remaining 1 unit succeeds!
    expect((await alice.ask('POST', '/k/returns?format=json', {
      order: 'ord-a1', kind: 'return', lines: [{ line: 'l-a1', count: 1 }], reason: 'size', words: 'Last unit too small',
    }, {}, '203.0.113.10')).status).toBe(201)
  })

  it('Rule 2: exchange offers only in-stock variants, holds stock while open, blocks double-claim, and auto-releases after holdHours', async () => {
    const os = await startShop({ returns: { days: 14, holdHours: 24, customerShipFee: 30_000 } })
    const staff = new Client(os), alice = new Client(os), bob = new Client(os)
    await staff.login('staff1')
    await alice.openPortal(staff, 'cust-a', '203.0.113.10')
    await bob.openPortal(staff, 'cust-b', '203.0.113.20')

    // Portal lists Shirt M (qty 1) and Canvas Tote (qty 5), EXCLUDES out-of-stock Shirt L (qty 0)
    const viewA = (await (await alice.ask('GET', '/k?format=json', undefined, {}, '203.0.113.10')).json()) as CustomerPortalView
    const optIds = viewA.exchangeOptions?.map((o) => o.row) ?? []
    expect(optIds).toContain('prod-m')
    expect(optIds).toContain('prod-bag')
    expect(optIds).not.toContain('prod-l')

    // Trying to exchange for out-of-stock Shirt L fails with 409 out_of_stock
    const oosRes = await alice.ask('POST', '/k/returns?format=json', {
      order: 'ord-a1', kind: 'exchange', lines: [{ line: 'l-a1', count: 1 }],
      reason: 'size', words: 'Need size L', exchange: { row: 'prod-l', count: 1 },
    }, {}, '203.0.113.10')
    expect(oosRes.status).toBe(409)
    expect(((await oosRes.json()) as { error: string }).error).toBe('out_of_stock')

    // Alice exchanges for the LAST Shirt M (in stock: 1) -> succeeds and places stock hold
    const exRes = await alice.ask('POST', '/k/returns?format=json', {
      order: 'ord-a1', kind: 'exchange', lines: [{ line: 'l-a1', count: 1 }],
      reason: 'size', words: 'Swap S for M', exchange: { row: 'prod-m', count: 1 },
    }, {}, '203.0.113.10')
    expect(exRes.status).toBe(201)
    const { request: exReq } = (await exRes.json()) as { request: ReturnRequest }
    expect(exReq.hold).toBeDefined()
    expect(exReq.hold!.row).toBe('prod-m')
    expect(exReq.hold!.count).toBe(1)
    expect(keptFor(os.box, 'prod-m', holdKeyOf(exReq.id))).toBe(1)
    expect(availableStock(os.box, 'prod-m')).toBe(0)

    // Bob is blocked from claiming Shirt M while Alice's hold is active!
    const bobBlocked = await bob.ask('POST', '/k/returns?format=json', {
      order: 'ord-b1', kind: 'exchange', lines: [{ line: 'l-b1', count: 1 }],
      reason: 'size', words: 'I also want M', exchange: { row: 'prod-m', count: 1 },
    }, {}, '203.0.113.20')
    expect(bobBlocked.status).toBe(409)

    // After holdHours (24h + 1 min), endExchangeHolds releases Shirt M back into free stock!
    const released = endExchangeHolds(os.box, exReq.hold!.until + 60_000)
    expect(released).toBe(1)
    expect(keptFor(os.box, 'prod-m', holdKeyOf(exReq.id))).toBe(0)
    expect(availableStock(os.box, 'prod-m')).toBe(1)
    expect(os.box.one('returnRequest', exReq.id)?.hold?.ended).toBeDefined()

    // Now Bob CAN reserve Shirt M!
    const bobOk = await bob.ask('POST', '/k/returns?format=json', {
      order: 'ord-b1', kind: 'exchange', lines: [{ line: 'l-b1', count: 1 }],
      reason: 'size', words: 'Taking released M', exchange: { row: 'prod-m', count: 1 },
    }, {}, '203.0.113.20')
    expect(bobOk.status).toBe(201)
  })

  it('Rule 3: money preview matches till backing() to the cent across coupons, loyalty points, gift-with-purchase, part-paid orders, exchanges, and carriage', async () => {
    const now = Date.now()
    const extraOrders: Order[] = [
      // 1. Coupon/promo order: 2 items @ 500,000 = 1,000,000 minus 100,000 coupon = 900,000 paid in full
      {
        id: 'ord-coupon', number: 'SO-C1', who: 'Alice Tran', row: 'cust-a',
        lines: [
          { id: 'lc1', stock: 'prod-s', words: 'Linen Shirt S', count: 1, price: 500_000, tax: '0' },
          { id: 'lc2', stock: 'prod-s', words: 'Linen Shirt S', count: 1, price: 500_000, tax: '0' },
        ],
        off: { cents: 100_000 },
        promo: { code: 'SAVE100', cents: 100_000 },
        currency: 'VND', state: 'over',
        steps: [{ id: 'sc1', to: 'over', by: 'ann', at: now - DAY_MS }],
        by: 'ann', at: now - DAY_MS,
      },
      // 2. Loyalty points order: 2 × 500,000 = 1,000,000 minus 200,000 point gift (20 pts spent) = 800,000 paid -> earns 80 pts (10,000 VND/pt)
      {
        id: 'ord-pts', number: 'SO-P1', who: 'Alice Tran', row: 'cust-a',
        lines: [{ id: 'lp1', stock: 'prod-s', words: 'Linen Shirt S', count: 2, price: 500_000, tax: '0' }],
        off: { cents: 200_000 },
        gift: { id: 'g1', name: '200k voucher', points: 20 },
        currency: 'VND', state: 'over',
        steps: [{ id: 'sp1', to: 'over', by: 'ann', at: now - DAY_MS }],
        by: 'ann', at: now - DAY_MS,
      },
      // 3. Gift-with-purchase order: 1 paid shirt @ 500,000 + 1 free tote @ 0 -> paid 500,000
      {
        id: 'ord-gwp', number: 'SO-G1', who: 'Alice Tran', row: 'cust-a',
        lines: [
          { id: 'lg1', stock: 'prod-s', words: 'Linen Shirt S', count: 1, price: 500_000, tax: '0' },
          { id: 'lg2', stock: 'prod-bag', words: 'Free Gift Tote', count: 1, price: 0, tax: '0' },
        ],
        currency: 'VND', state: 'over',
        steps: [{ id: 'sg1', to: 'over', by: 'ann', at: now - DAY_MS }],
        by: 'ann', at: now - DAY_MS,
      },
      // 4. Part-paid order: 2 × 500,000 = 1,000,000; customer paid 600,000, still owes 400,000
      {
        id: 'ord-part', number: 'SO-PP1', who: 'Alice Tran', row: 'cust-a',
        lines: [{ id: 'lpp1', stock: 'prod-s', words: 'Linen Shirt S', count: 2, price: 500_000, tax: '0' }],
        currency: 'VND', state: 'over',
        steps: [{ id: 'spp1', to: 'over', by: 'ann', at: now - DAY_MS }],
        by: 'ann', at: now - DAY_MS,
      },
    ]
    const extraPayments: Payment[] = [
      { id: 'pay-c1', order: 'ord-coupon', dir: 'in', way: 'transfer', for: 'rest', amount: 900_000, currency: 'VND', by: 'ann', at: now - DAY_MS },
      { id: 'pay-p1', order: 'ord-pts', dir: 'in', way: 'transfer', for: 'rest', amount: 800_000, currency: 'VND', by: 'ann', at: now - DAY_MS },
      { id: 'pay-g1', order: 'ord-gwp', dir: 'in', way: 'transfer', for: 'rest', amount: 500_000, currency: 'VND', by: 'ann', at: now - DAY_MS },
      { id: 'pay-pp1', order: 'ord-part', dir: 'in', way: 'transfer', for: 'part', amount: 600_000, currency: 'VND', by: 'ann', at: now - DAY_MS },
    ]

    const os = await startShop({
      returns: { days: 14, holdHours: 48, customerShipFee: 30_000 },
      extraOrders,
      extraPayments,
      points: { per: 10_000, gifts: [{ id: 'g1', name: '200k voucher', points: 20, off: { cents: 200_000 } }] },
    })
    const staff = new Client(os), alice = new Client(os)
    await staff.login('staff1')
    await alice.openPortal(staff, 'cust-a')

    // Case 1: Coupon order — returning 1 of 2 items proportionally deducts 50,000 coupon -> worth 450,000 == till backing()!
    const tillCoupon = backing(os.box as Box, 'ord-coupon', [{ line: 'lc1', count: 1 }])
    const prevCouponRes = await alice.ask('POST', '/k/returns/preview?format=json', {
      order: 'ord-coupon', kind: 'return', lines: [{ line: 'lc1', count: 1 }], reason: 'defect',
    }, {}, '203.0.113.10')
    expect(prevCouponRes.status).toBe(200)
    const { money: mCoupon } = (await prevCouponRes.json()) as { money: ReturnMoneyPreview }
    expect(mCoupon.worth).toBe(tillCoupon.worth)
    expect(mCoupon.tillRefund).toBe(tillCoupon.sum)
    expect(mCoupon.worth).toBe(450_000)
    expect(mCoupon.shippingPayer).toBe('shop')
    expect(mCoupon.shippingFee).toBe(0)
    expect(mCoupon.netRefund).toBe(450_000)
    expect(mCoupon.stillOwes).toBe(0)

    // Case 2: Points order — partial return reverses earned points; full return reverses earned points AND restores spent gift points!
    const tillPtsPartial = backing(os.box as Box, 'ord-pts', [{ line: 'lp1', count: 1 }])
    const mPtsPartial = previewReturnMoney(os.box, os.box.one('order', 'ord-pts')!, [{ line: 'lp1', count: 1 }], { reason: 'defect' })!
    expect(mPtsPartial.worth).toBe(tillPtsPartial.worth)
    expect(mPtsPartial.tillRefund).toBe(tillPtsPartial.sum)
    expect(mPtsPartial.netRefund).toBe(400_000)
    expect(mPtsPartial.pointsReversed).toBe(40)
    expect(mPtsPartial.pointsRestored).toBe(0)

    const tillPtsFull = backing(os.box as Box, 'ord-pts', [{ line: 'lp1', count: 2 }])
    const mPtsFull = previewReturnMoney(os.box, os.box.one('order', 'ord-pts')!, [{ line: 'lp1', count: 2 }], { reason: 'defect' })!
    expect(mPtsFull.worth).toBe(tillPtsFull.worth)
    expect(mPtsFull.tillRefund).toBe(tillPtsFull.sum)
    expect(mPtsFull.netRefund).toBe(800_000)
    expect(mPtsFull.pointsReversed).toBe(80)
    expect(mPtsFull.pointsRestored).toBe(20)

    // Case 3: Gift-with-purchase — returning only free gift gives 0 refund; returning paid item without gift flags requiresGiftReturn
    const mGwpFree = previewReturnMoney(os.box, os.box.one('order', 'ord-gwp')!, [{ line: 'lg2', count: 1 }], { reason: 'defect' })!
    expect(mGwpFree.worth).toBe(0)
    expect(mGwpFree.netRefund).toBe(0)

    const mGwpPaid = previewReturnMoney(os.box, os.box.one('order', 'ord-gwp')!, [{ line: 'lg1', count: 1 }], { reason: 'defect' })!
    expect(mGwpPaid.netRefund).toBe(500_000)
    expect(mGwpPaid.giftWithPurchase?.hasFreeGift).toBe(true)
    expect(mGwpPaid.giftWithPurchase?.requiresGiftReturn).toBe(true)
    expect(mGwpPaid.giftWithPurchase?.unreturnedGifts).toEqual([{ line: 'lg2', name: 'Free Gift Tote', count: 1 }])

    // Case 4: Part-paid order (total 1,000,000, paid 600,000, owes 400,000): returning 1 item (500,000) cancels 400,000 debt and refunds 100,000!
    const tillPart = backing(os.box as Box, 'ord-part', [{ line: 'lpp1', count: 1 }])
    const mPartShop = previewReturnMoney(os.box, os.box.one('order', 'ord-part')!, [{ line: 'lpp1', count: 1 }], { reason: 'damaged' })!
    expect(mPartShop.worth).toBe(tillPart.worth)
    expect(mPartShop.tillRefund).toBe(tillPart.sum)
    expect(mPartShop.tillRefund).toBe(100_000)
    expect(mPartShop.debtReduced).toBe(400_000)
    expect(mPartShop.netRefund).toBe(100_000)
    expect(mPartShop.stillOwes).toBe(0)

    // Case 5: Customer-paid carriage (changed_mind / size) + pricier exchange (550,000 Shirt M vs 500,000 Shirt S)
    const prevExchRes = await alice.ask('POST', '/k/returns/preview?format=json', {
      order: 'ord-a1', kind: 'exchange', lines: [{ line: 'l-a1', count: 1 }],
      reason: 'size', exchange: { row: 'prod-m', count: 1 },
    }, {}, '203.0.113.10')
    expect(prevExchRes.status).toBe(200)
    const { money: mExch } = (await prevExchRes.json()) as { money: ReturnMoneyPreview }
    expect(mExch.shippingPayer).toBe('customer')
    expect(mExch.shippingFee).toBe(30_000)
    expect(mExch.worth).toBe(500_000)
    expect(mExch.replacementTotal).toBe(550_000)
    expect(mExch.netRefund).toBe(0)
    // 550,000 replacement - 500,000 return + 30,000 carriage = 80,000 still owed!
    expect(mExch.stillOwes).toBe(80_000)
  })

  it('Rule 4: staff list, edit (with hold swap), refuse with reason (releases hold), and idempotent approve & settlement on double-press/retry', async () => {
    const os = await startShop({ returns: { days: 14, holdHours: 48, customerShipFee: 30_000 } })
    const staff = new Client(os), alice = new Client(os), bob = new Client(os)
    await staff.login('staff1')
    await alice.openPortal(staff, 'cust-a', '203.0.113.10')
    await bob.openPortal(staff, 'cust-b', '203.0.113.20')

    // Alice requests exchange of 2 × Shirt S for 1 × Shirt M (holds last Shirt M)
    const r1 = (await (await alice.ask('POST', '/k/returns?format=json', {
      order: 'ord-a1', kind: 'exchange', lines: [{ line: 'l-a1', count: 2 }],
      reason: 'size', words: 'Swap for M', exchange: { row: 'prod-m', count: 1 },
    }, {}, '203.0.113.10')).json()) as { request: ReturnRequest }

    // Bob requests return of 1 × Shirt S
    const r2 = (await (await bob.ask('POST', '/k/returns?format=json', {
      order: 'ord-b1', kind: 'return', lines: [{ line: 'l-b1', count: 1 }],
      reason: 'changed_mind', words: 'No longer needed',
    }, {}, '203.0.113.20')).json()) as { request: ReturnRequest }

    // Staff sees both in one list
    const listRes = await staff.ask('GET', '/api/after/returns')
    expect(listRes.status).toBe(200)
    const { items } = (await listRes.json()) as { items: (ReturnRequest & { money: ReturnMoneyPreview | null })[] }
    expect(items.map((x) => x.id).sort()).toEqual([r1.request.id, r2.request.id].sort())

    // Refuse without reason -> 400
    expect((await staff.ask('POST', `/api/after/returns/${r2.request.id}/refuse`, { why: '   ' })).status).toBe(400)
    // Refuse Bob's request with reason -> refused
    const refRes = await staff.ask('POST', `/api/after/returns/${r2.request.id}/refuse`, { why: 'Tags removed' })
    expect(refRes.status).toBe(200)
    expect(((await refRes.json()) as { request: ReturnRequest }).request).toMatchObject({ state: 'refused', refuseWhy: 'Tags removed' })

    // Staff edits Alice's request: reduce qty from 2 -> 1, swap exchange from Shirt M -> Canvas Tote, waive shipping
    expect(availableStock(os.box, 'prod-m')).toBe(0)
    const editRes = await staff.ask('POST', `/api/after/returns/${r1.request.id}/edit`, {
      lines: [{ line: 'l-a1', count: 1 }],
      exchange: { row: 'prod-bag', count: 1 },
      shippingPayer: 'shop',
      shippingFee: 0,
      note: 'Agreed to tote bag exchange, shop covers shipping',
    })
    expect(editRes.status).toBe(200)
    // Old hold on Shirt M released (available = 1), new hold placed on Canvas Tote (available 5 -> 4)!
    expect(availableStock(os.box, 'prod-m')).toBe(1)
    expect(availableStock(os.box, 'prod-bag')).toBe(4)

    // Approving TWICE (double-press / retry) runs cleanly once!
    const app1 = await staff.ask('POST', `/api/after/returns/${r1.request.id}/approve`, { key: 'approve-key-1' })
    expect(app1.status).toBe(200)
    const app2 = await staff.ask('POST', `/api/after/returns/${r1.request.id}/approve`, { key: 'approve-key-1' })
    expect(app2.status).toBe(200)
    const approvedReq = os.box.one('returnRequest', r1.request.id)!
    expect(approvedReq.steps.filter((s) => s.to === 'approved')).toHaveLength(1)

    // Inspecting & settling TWICE with the same key (retry after dropped connection) executes ONCE!
    const inspectBody = { key: 'settle-key-1', items: [{ line: 'l-a1', count: 1, condition: 'good' as const }] }
    const set1 = await staff.ask('POST', `/api/after/returns/${r1.request.id}/inspect`, inspectBody)
    expect(set1.status).toBe(200)
    const set2 = await staff.ask('POST', `/api/after/returns/${r1.request.id}/inspect`, inspectBody)
    expect(set2.status).toBe(200)

    const finalReq = os.box.one('returnRequest', r1.request.id)!
    expect(finalReq.state).toBe('settled')
    // Exactly ONE order.back entry on SO-1001
    expect(os.box.one('order', 'ord-a1')?.back).toHaveLength(1)
    // Exactly ONE refund payment of 200,000 (500,000 returned - 300,000 Canvas Tote exchange)
    const refundPays = os.box.all('payment').filter((p) => p.id === `retpay:${r1.request.id}`)
    expect(refundPays).toHaveLength(1)
    expect(refundPays[0]?.amount).toBe(200_000)
    // Exactly ONE exchange order created & paid by the 300,000 applied credit
    const exOrders = os.box.all('order').filter((o) => o.id === `exch-ord:${r1.request.id}`)
    expect(exOrders).toHaveLength(1)
    expect(finalReq.settled?.refundCents).toBe(200_000)
    // Trying to settle again with a DIFFERENT key returns 409 conflict
    expect((await staff.ask('POST', `/api/after/returns/${r1.request.id}/inspect`, { ...inspectBody, key: 'different-key' })).status).toBe(409)
  })

  it('Rule 5: goods are booked to stock ONLY after inspection (good restocks, damaged does not restock, not_ours neither stocks nor refunds)', async () => {
    const os = await startShop({ returns: { days: 14, holdHours: 48, customerShipFee: 30_000 } })
    const staff = new Client(os), alice = new Client(os), bob = new Client(os)
    await staff.login('staff1')
    await alice.openPortal(staff, 'cust-a', '203.0.113.10')
    await bob.openPortal(staff, 'cust-b', '203.0.113.20')

    // Shelf stock of prod-s starts at 7 (10 counted - 3 sold on ord-a1)
    expect(availableStock(os.box, 'prod-s')).toBe(7)

    // Alice asks to return all 3 Linen Shirt S (worth 1,500,000) for defect (shop pays carriage)
    const created = (await (await alice.ask('POST', '/k/returns?format=json', {
      order: 'ord-a1', kind: 'return', lines: [{ line: 'l-a1', count: 3 }],
      reason: 'defect', words: 'Stitching issue on shirts',
    }, {}, '203.0.113.10')).json()) as { request: ReturnRequest }

    // Staff approves — BEFORE inspection, stock MUST NOT change and NO refund payment exists!
    expect((await staff.ask('POST', `/api/after/returns/${created.request.id}/approve`, { key: 'a1' })).status).toBe(200)
    expect(availableStock(os.box, 'prod-s')).toBe(7)
    expect(os.box.one('order', 'ord-a1')?.back ?? []).toHaveLength(0)
    expect(os.box.all('payment').filter((p) => p.order === 'ord-a1' && p.dir === 'back')).toHaveLength(0)

    // Staff inspects the 3 returned units: 1 good, 1 damaged, 1 not_ours
    const insRes = await staff.ask('POST', `/api/after/returns/${created.request.id}/inspect`, {
      key: 'ins-mixed-1',
      items: [
        { line: 'l-a1', count: 1, condition: 'good' },
        { line: 'l-a1', count: 1, condition: 'damaged' },
        { line: 'l-a1', count: 1, condition: 'not_ours' },
      ],
    })
    expect(insRes.status).toBe(200)

    // Shelf stock increased by EXACTLY +1 (from 7 -> 8): ONLY the `good` unit was restocked!
    expect(availableStock(os.box, 'prod-s')).toBe(8)
    // Order return records 1 good + 1 damaged = 2 units total (NEVER not_ours!)
    const backUnits = (os.box.one('order', 'ord-a1')?.back ?? []).flatMap((b) => b.lines).reduce((n, l) => n + l.count, 0)
    expect(backUnits).toBe(2)
    // Refund payment equals 2 × 500,000 = 1,000,000 (NEVER for not_ours!)
    const refunds = os.box.all('payment').filter((p) => p.order === 'ord-a1' && p.dir === 'back')
    expect(refunds).toHaveLength(1)
    expect(refunds[0]?.amount).toBe(1_000_000)

    // Also test all-not_ours on an exchange (Bob swaps for last Shirt M):
    // 0 restocked, 0 refunded, Shirt M hold released, NO exchange order created!
    const bobEx = (await (await bob.ask('POST', '/k/returns?format=json', {
      order: 'ord-b1', kind: 'exchange', lines: [{ line: 'l-b1', count: 1 }],
      reason: 'size', words: 'Swap for M', exchange: { row: 'prod-m', count: 1 },
    }, {}, '203.0.113.20')).json()) as { request: ReturnRequest }
    expect(availableStock(os.box, 'prod-m')).toBe(0)
    expect((await staff.ask('POST', `/api/after/returns/${bobEx.request.id}/approve`, { key: 'ab1' })).status).toBe(200)
    const bobIns = await staff.ask('POST', `/api/after/returns/${bobEx.request.id}/inspect`, {
      key: 'ins-not-ours',
      items: [{ line: 'l-b1', count: 1, condition: 'not_ours' }],
    })
    expect(bobIns.status).toBe(200)
    expect(availableStock(os.box, 'prod-s')).toBe(8) // unchanged
    expect(availableStock(os.box, 'prod-m')).toBe(1) // hold released!
    expect(os.box.one('order', `exch-ord:${bobEx.request.id}`)).toBeUndefined()
    expect(os.box.all('payment').filter((p) => p.order === 'ord-b1' && p.dir === 'back')).toHaveLength(0)
  })

  it('Rule 7: a return is approved by a second person: not whoever sold it or took its money, an owner neither, and again after it was changed', async () => {
    const os = await startShop({ returns: { days: 14, holdHours: 48, customerShipFee: 30_000 } })
    const ann = new Client(os), staff = new Client(os), alice = new Client(os)
    await ann.login('ann'); await staff.login('staff1')
    await alice.openPortal(staff, 'cust-a', '203.0.113.10')
    const { request } = (await (await alice.ask('POST', '/k/returns?format=json', {
      order: 'ord-a1', kind: 'return', lines: [{ line: 'l-a1', count: 1 }], reason: 'defect', words: 'Loose button',
    }, {}, '203.0.113.10')).json()) as { request: ReturnRequest }
    const at = `/api/after/returns/${request.id}`, now = () => os.box.one('returnRequest', request.id)!, refunds = () => os.box.all('payment').filter((one) => one.dir === 'back')
    const no = async (who: Client, path: string, body: object, why: string) => { const res = await who.ask('POST', at + path, body); expect([res.status, await res.text()]).toEqual([409, expect.stringContaining(why)]) }

    // Planted: Ann owns the shop, wrote the sale and took its money. Her own yes is none, and nothing moves.
    await no(ann, '/approve', { key: 'own' }, 'self_approval')
    expect(now().state).toBe('asked'); expect(refunds()).toEqual([])

    // Somebody else approves. Ann then changes what comes back, so the yes was to something else and is asked again.
    expect((await staff.ask('POST', at + '/approve', { key: 'a' })).status).toBe(200)
    expect((await ann.ask('POST', at + '/edit', { lines: [{ line: 'l-a1', count: 2 }] })).status).toBe(200)
    expect(now().state).toBe('asked')
    const inspected = { key: 'i', items: [{ line: 'l-a1', count: 2, condition: 'good' }] }
    await no(ann, '/inspect', inspected, 'bad_state')
    expect((await staff.ask('POST', at + '/approve', { key: 'b' })).status).toBe(200)
    expect((await ann.ask('POST', at + '/inspect', inspected)).status).toBe(200)
    expect(refunds()).toHaveLength(1)
  })

  it('a role that only reads orders changes, refuses, approves and settles nothing', async () => {
    const os = await startShop({ returns: { days: 14, holdHours: 48, customerShipFee: 30_000 } })
    const ann = new Client(os), staff = new Client(os), reader = new Client(os), alice = new Client(os)
    await ann.login('ann'); await staff.login('staff1'); await alice.openPortal(staff, 'cust-a', '203.0.113.10')
    os.box.put('role', { id: 'reads', name: 'Reads', icon: 'User', order: 1, by: 'ann', at: 1, opens: ['orders', 'after'], parts: { orders: { sees: 'all' }, customers: { sees: 'all' }, bills: { sees: 'all' } }, tables: {}, rest: { sees: 'all' } })
    os.box.put('person', person('reader', { roles: ['reads'] })); await os.box.settled(); await reader.login('reader')
    const { request } = (await (await alice.ask('POST', '/k/returns?format=json', { order: 'ord-a1', kind: 'return', lines: [{ line: 'l-a1', count: 1 }], reason: 'defect', words: 'Loose button' }, {}, '203.0.113.10')).json()) as { request: ReturnRequest }
    const at = `/api/after/returns/${request.id}`
    for (const [path, body] of [['/edit', { shippingFee: 0 }], ['/refuse', { why: 'Not today' }], ['/approve', { key: 'r' }], ['/inspect', { key: 'i', items: [{ line: 'l-a1', count: 1, condition: 'good' }] }]] as const) expect([path, (await reader.ask('POST', at + path, body)).status]).toEqual([path, 403])
    expect(os.box.one('returnRequest', request.id)).toMatchObject({ state: 'asked' }); expect(os.box.all('payment').filter((one) => one.dir === 'back')).toEqual([])
  })
  it('Rule 7: a yes of the seller from before this rule pays nothing out, and somebody who works alone hears what to do', async () => {
    const os = await startShop({ returns: { days: 14, holdHours: 48, customerShipFee: 30_000 } })
    const ann = new Client(os), staff = new Client(os), alice = new Client(os)
    await ann.login('ann'); await staff.login('staff1')
    await alice.openPortal(staff, 'cust-a', '203.0.113.10')
    const { request } = (await (await alice.ask('POST', '/k/returns?format=json', {
      order: 'ord-a1', kind: 'return', lines: [{ line: 'l-a1', count: 1 }], reason: 'defect', words: 'Loose button',
    }, {}, '203.0.113.10')).json()) as { request: ReturnRequest }
    os.box.patch('returnRequest', request.id, { state: 'approved', steps: [...request.steps, { id: 'old', to: 'approved', by: 'ann', at: 1 }] }); await os.box.settled()
    const at = `/api/after/returns/${request.id}`, inspected = { key: 'i', items: [{ line: 'l-a1', count: 1, condition: 'good' }] }
    const old = await ann.ask('POST', at + '/inspect', inspected); expect([old.status, await old.text()]).toEqual([409, expect.stringContaining('self_approval')])
    expect(os.box.all('payment').filter((one) => one.dir === 'back')).toEqual([])
    expect((await staff.ask('POST', at + '/approve', { key: 'again' })).status).toBe(200)
    os.box.patch('person', 'staff1', { left: 1 } as never); await os.box.settled()
    const alone = await ann.ask('POST', at + '/inspect', inspected); expect([alone.status, await alone.text()]).toEqual([409, expect.stringContaining('second_person')])
  })

  it.each(['en', 'vi'] as const)('writes the notes of a settled exchange in the language of the house (%s), and leaves numbers and typed words alone', async (lang) => {
    const os = await startShop({ lang, returns: { days: 14, holdHours: 48, customerShipFee: 30_000 } })
    const staff = new Client(os), alice = new Client(os)
    await staff.login('staff1')
    await alice.openPortal(staff, 'cust-a', '203.0.113.10')
    const { request } = (await (await alice.ask('POST', '/k/returns?format=json', {
      order: 'ord-a1', kind: 'exchange', lines: [{ line: 'l-a1', count: 2 }],
      reason: 'defect', words: 'Loose button (left)', exchange: { row: 'prod-bag', count: 1 },
    }, {}, '203.0.113.10')).json()) as { request: ReturnRequest }
    const at = `/api/after/returns/${request.id}`
    // The wire keeps its words in both languages.
    const early = await staff.ask('POST', `${at}/inspect`, { key: 'early', items: [{ line: 'l-a1', count: 2, condition: 'good' }] })
    expect([early.status, await early.json()]).toMatchObject([409, { why: 'bad_state' }])
    expect((await staff.ask('POST', `${at}/approve`, { key: 'yes' })).status).toBe(200)
    expect((await staff.ask('POST', `${at}/inspect`, { key: 'in', items: [{ line: 'l-a1', count: 1, condition: 'good' }, { line: 'l-a1', count: 1, condition: 'damaged' }] })).status).toBe(200)

    const n = request.number, made = os.box.one('order', `exch-ord:${request.id}`)!, why = (id: string) => os.box.one('payment', `${id}:${request.id}`)?.why
    const said = [os.box.one('order', 'ord-a1')!.back!.map((one) => one.why), made.steps[0]!.why, made.note, why('retxfr'), why('exchpay'), why('retpay')]
    expect(said).toEqual(lang === 'vi'
      ? [[`${n}: Loose button (left)`, `${n}: Loose button (left) (hàng hỏng)`], `Đổi hàng theo phiếu ${n}`, `Đổi hàng cho đơn SO-1001 (phiếu ${n})`, `Chuyển tiền sang đơn đổi hàng theo phiếu ${n}`, `Nhận tiền chuyển từ đơn SO-1001 (phiếu ${n})`, `Hoàn tiền theo phiếu ${n}`]
      : [[`${n}: Loose button (left)`, `${n}: Loose button (left) (damaged)`], `Exchange ${n}`, `Exchange for SO-1001 (${n})`, `Exchange credit -> ${n}`, `Exchange credit from SO-1001 (${n})`, `Refund ${n}`])
    // The same money either way: 1,000,000 back, 300,000 of it on the bag.
    expect(['retxfr', 'exchpay', 'retpay'].map((id) => os.box.one('payment', `${id}:${request.id}`)?.amount)).toEqual([300_000, 300_000, 700_000])
  })

  it('tells staff why a return request did not go through, and never shows them a code', () => {
    const vi = {
      not_found: 'Không tìm thấy yêu cầu trả hàng hoặc đơn gốc.', bad_state: 'Yêu cầu không còn ở bước này. Hãy tải lại danh sách.', bad_lines: 'Hãy kiểm tra mặt hàng và số lượng cần trả.',
      out_of_stock: 'Không đủ hàng để đổi.', bad_reason: 'Hãy ghi lý do từ chối.', bad_inspect: 'Hãy kiểm tra lại số lượng và tình trạng của từng mặt hàng.', twice: 'Yêu cầu trả hàng này đã được xử lý.',
    }
    for (const [code, words] of Object.entries(vi)) {
      expect(returnNo('vi', code)).toBe(words)
      expect(returnNo('en', code)).toMatch(/^[A-Z][a-z ,.A-Z]+\.$/)
    }
    const lost = 'Không thể xử lý yêu cầu trả hàng. Hãy thử lại.'
    for (const odd of ['brand_new_code', 'toString', '', 'Failed to fetch', 'Only 3 Áo sơ mi left in stock']) expect(returnNo('vi', odd)).toBe(lost)
    expect(returnNo('en', 'brand_new_code')).toBe('The return request could not be processed. Try again.')
    // What the server wrote for people is kept.
    expect(returnNo('vi', 'Việc này cần chủ duyệt.')).toBe('Việc này cần chủ duyệt.')
    expect(returnNo('en', 'This has to wait for an owner.')).toBe('This has to wait for an owner.')
  })

  it('Rule 6: customer sees every step on /k in both English and Vietnamese, with strict customer isolation', async () => {
    const os = await startShop({ lang: 'en', returns: { days: 14, holdHours: 48, customerShipFee: 30_000 } })
    const staff = new Client(os), alice = new Client(os), bob = new Client(os)
    await staff.login('staff1')
    await alice.openPortal(staff, 'cust-a', '203.0.113.10')
    await bob.openPortal(staff, 'cust-b', '203.0.113.20')

    // Alice submits -> staff edits -> approves -> inspects & settles
    const created = (await (await alice.ask('POST', '/k/returns?format=json', {
      order: 'ord-a1', kind: 'return', lines: [{ line: 'l-a1', count: 1 }],
      reason: 'defect', words: 'Loose button',
    }, {}, '203.0.113.10')).json()) as { request: ReturnRequest }

    expect((await staff.ask('POST', `/api/after/returns/${created.request.id}/edit`, { note: 'Confirmed defect photo' })).status).toBe(200)
    expect((await staff.ask('POST', `/api/after/returns/${created.request.id}/approve`, { key: 'a-en' })).status).toBe(200)
    expect((await staff.ask('POST', `/api/after/returns/${created.request.id}/inspect`, {
      key: 'i-en', items: [{ line: 'l-a1', count: 1, condition: 'good' }],
    })).status).toBe(200)

    // English rendering on /k shows every step clearly
    const enHtml = await (await alice.ask('GET', '/k', undefined, {}, '203.0.113.10')).text()
    expect(enHtml).toContain('Returns & exchanges')
    expect(enHtml).toContain(created.request.number)
    expect(enHtml).toContain('Request received')
    expect(enHtml).toContain('Updated by shop')
    expect(enHtml).toContain('Approved — send items back')
    expect(enHtml).toContain('Returned goods checked')
    expect(enHtml).toContain('Completed')
    expect(enHtml).toContain('Good — restocked')

    // Switch shop language to Vietnamese and check /k renders every step in Vietnamese!
    os.box.patch('house', 'house', { lang: 'vi' })
    const viHtml = await (await alice.ask('GET', '/k', undefined, {}, '203.0.113.10')).text()
    expect(viHtml).toContain('Đổi trả hàng')
    expect(viHtml).toContain(created.request.number)
    expect(viHtml).toContain('Đã nhận yêu cầu')
    expect(viHtml).toContain('Cửa hàng đã điều chỉnh')
    expect(viHtml).toContain('Đã duyệt — vui lòng gửi hàng về')
    expect(viHtml).toContain('Đã kiểm tra hàng gửi về')
    expect(viHtml).toContain('Đã hoàn tất')
    expect(viHtml).toContain('Tốt — nhập lại kho')

    // HTML money preview page also renders cleanly in Vietnamese before customer submits
    const prevForm = new FormData()
    prevForm.set('order', 'ord-a1')
    prevForm.set('kind', 'return')
    prevForm.set('reason', 'size')
    prevForm.set('words', 'Đổi kích cỡ')
    prevForm.append('line', 'l-a1')
    prevForm.set('qty-l-a1', '1')
    const viPrevRes = await alice.ask('POST', '/k/returns/preview', prevForm, {}, '203.0.113.10')
    expect(viPrevRes.status).toBe(200)
    const viPrevHtml = await viPrevRes.text()
    expect(viPrevHtml).toContain('Khách chịu phí vận chuyển')
    expect(viPrevHtml).toContain('470.000')

    // Privacy check: Bob's /k leaks NOTHING about Alice's return request!
    const bobHtml = await (await bob.ask('GET', '/k', undefined, {}, '203.0.113.20')).text()
    expect(bobHtml).not.toContain(created.request.number)
    expect(bobHtml).not.toContain('Loose button')
    expect(bobHtml).not.toContain('SO-1001')
  })
})
