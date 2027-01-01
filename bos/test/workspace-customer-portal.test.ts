// Real-server privacy-first tests for the customer's own page (/k) by one-time link:
// shows ONLY that customer's orders, open balance (including opening debts), warranties/claims, points/tier/coupons.
// Proves another customer's link shows NOTHING of theirs, links are strictly one-time, and customer cookies cannot reach staff APIs.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import type { Bill, Claim, Coupon, Held, Order, Payment, Person, Role, Row, Serial, Table } from '../workspace/src/base/model.ts'
import { dayKey } from '../workspace/src/fields/values.ts'
import type { MemberTier, TierPlan } from '../workspace/src/customers/kinds.ts'
import type { OpeningDebt } from '../workspace/src/debts/kinds.ts'
import type { CustomerPortalView } from '../workspace/src/outside/customer-page.ts'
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
}

async function startServer(change: (held: Held) => Held = (held) => held) {
  const dir = mkdtempSync(join(tmpdir(), 'os-cportal-'))
  folders.push(dir)
  const base = bare({ name: 'Harbour Supply', currency: 'VND', lang: 'en' }, { id: 'ann', name: 'Ann' })
  const custTable: Table = {
    id: 'tbl-cust', name: 'Customers', one: 'Customer', icon: 'Users', order: 1, views: [], fields: [
      { id: 'f-name', name: 'Name', type: 'text' },
      { id: 'f-phone', name: 'Phone', type: 'phone' },
      { id: 'f-email', name: 'Email', type: 'email' },
    ], by: 'ann', at: 1000,
  }
  const prodTable: Table = {
    id: 'tbl-prod', name: 'Products', one: 'Product', icon: 'Box', order: 2, views: [], fields: [{ id: 'f-pname', name: 'Name', type: 'text' }], by: 'ann', at: 1000,
  }
  const now = Date.now()
  const rows: Row[] = [
    { id: 'row-a', table: 'tbl-cust', order: 1, made: 1000, values: { 'f-name': 'Alice Nguyen', 'f-phone': '0901112222', 'f-email': 'alice-secret@example.com' }, by: 'ann', at: 1000 },
    { id: 'row-b', table: 'tbl-cust', order: 2, made: 1000, values: { 'f-name': 'Bob Tran', 'f-phone': '0909998888', 'f-email': 'bob-secret@example.com' }, by: 'ann', at: 1000 },
    { id: 'prod-1', table: 'tbl-prod', order: 1, made: 1000, values: { 'f-pname': 'Espresso Pro X1' }, after: { months: 24 }, by: 'ann', at: 1000 },
    { id: 'prod-2', table: 'tbl-prod', order: 2, made: 1000, values: { 'f-pname': 'Secret Commercial Oven' }, after: { months: 36 }, by: 'ann', at: 1000 },
  ]
  const pieces: Serial[] = [
    { id: 'pc-a1', row: 'prod-1', batch: 'b1', code: 'SN-ALICE-001', by: 'ann', at: 1000 },
    { id: 'pc-b1', row: 'prod-2', batch: 'b2', code: 'SN-BOB-999', by: 'ann', at: 1000 },
  ]
  const orders: Order[] = [
    {
      id: 'ord-a1', number: 'SO-A100', who: 'Alice Nguyen', row: 'row-a',
      lines: [{ id: 'la1', stock: 'prod-1', pieces: ['pc-a1'], words: 'Espresso Pro X1', count: 1, price: 2_000_000, tax: '0' }],
      currency: 'VND', state: 'over',
      steps: [{ id: 'sa1', to: 'over', by: 'ann', at: now - 86_400_000 }],
      by: 'ann', at: now - 86_400_000,
    },
    {
      id: 'ord-b1', number: 'SO-B900', who: 'Bob Tran', row: 'row-b',
      lines: [{ id: 'lb1', stock: 'prod-2', pieces: ['pc-b1'], words: 'Secret Commercial Oven', count: 1, price: 9_500_000, tax: '0' }],
      currency: 'VND', state: 'over',
      steps: [{ id: 'sb1', to: 'over', by: 'ann', at: now - 86_400_000 }],
      by: 'ann', at: now - 86_400_000,
    },
  ]
  const payments: Payment[] = [
    // Alice paid 1,500,000 of 2,000,000 -> owes 500,000 on SO-A100 and earned 150 points (10,000 VND/pt)
    { id: 'pay-a1', order: 'ord-a1', dir: 'in', way: 'transfer', for: 'part', amount: 1_500_000, currency: 'VND', by: 'ann', at: now - 40_000_000 },
    // Bob paid 5,000,000 of 9,500,000 -> owes 4,500,000 on SO-B900
    { id: 'pay-b1', order: 'ord-b1', dir: 'in', way: 'transfer', for: 'part', amount: 5_000_000, currency: 'VND', by: 'ann', at: now - 40_000_000 },
  ]
  const bills: Bill[] = [
    // Paid standalone invoice from 30 days ago (6,000,000 VND) so annual tier review (Jan 1–15) keeps Bob at Gold VIP (>= 5,000,000) all year.
    {
      id: 'bill-b0', way: 'in', number: 'INV-B800', who: 'Bob Tran', row: 'row-b',
      lines: [{ id: 'lb0', words: 'Commercial Espresso Kit', count: 1, price: 6_000_000 }],
      tax: '0', currency: 'VND', state: 'paid',
      sent: dayKey(now - 30 * 86_400_000), due: dayKey(now - 15 * 86_400_000), paid: dayKey(now - 25 * 86_400_000),
      by: 'bob', at: now - 30 * 86_400_000,
    },
  ]
  const openingDebts: OpeningDebt[] = [
    { id: 'open-a', number: 'OP-A01', row: 'row-a', who: 'Alice Nguyen', cents: 300_000, currency: 'VND', on: '2026-01-01', due: '2026-01-15', words: 'Brought forward', by: 'ann', at: 1000 },
    { id: 'open-b', number: 'OP-B99', row: 'row-b', who: 'Bob Tran', cents: 1_200_000, currency: 'VND', on: '2026-01-01', due: '2026-01-15', words: 'Bob old balance', by: 'ann', at: 1000 },
  ]
  const claims: Claim[] = [
    {
      id: 'cl-a', number: 'WR-A01', who: 'Alice Nguyen', row: 'row-a', order: 'ord-a1', piece: 'pc-a1', what: 'Espresso Pro X1',
      words: 'Steam valve drips', state: 'in', steps: [{ id: 'cs1', to: 'in', by: 'ann', at: now }],
      cover: { on: '2026-12-27', from: '2026-12-26', until: '2028-12-26' }, key: 'claimkeya000000000000000000001', by: 'ann', at: now,
    },
    {
      id: 'cl-b', number: 'WR-B99', who: 'Bob Tran', row: 'row-b', order: 'ord-b1', piece: 'pc-b1', what: 'Secret Commercial Oven',
      words: 'Thermostat issue', state: 'seen', steps: [{ id: 'cs2', to: 'seen', by: 'ann', at: now }],
      cover: { on: '2026-12-27', from: '2026-12-26', until: '2029-12-26' }, key: 'claimkeyb000000000000000000002', by: 'ann', at: now,
    },
  ]
  const tierPlan: TierPlan = {
    id: 'tiers', currency: 'VND', months: 12, reviewMonth: 1, days: 15, policy: 'annual',
    levels: [{ id: 'base', name: 'Member', min: 0 }, { id: 'gold', name: 'Gold VIP', min: 5_000_000 }],
    by: 'ann', at: 1000,
  }
  const memberTiers: MemberTier[] = [
    { id: 'row-a', level: 'base', spend: 2_000_000, since: dayKey(now - 30 * 86_400_000), checked: dayKey(now - 86_400_000), history: [] },
    { id: 'row-b', level: 'gold', spend: 6_000_000, since: dayKey(now - 30 * 86_400_000), checked: dayKey(now - 86_400_000), history: [] },
  ]
  const coupons: Coupon[] = [
    { id: 'cp-a', code: 'CP-ALICE1', row: 'row-a', name: 'Alice Coffee Perk', off: { cents: 50_000 }, points: 0, state: 'new', by: 'ann', at: now },
    { id: 'cp-b', code: 'CP-BOB999', row: 'row-b', name: 'Bob Secret VIP Voucher', off: { cents: 500_000 }, points: 0, state: 'new', by: 'ann', at: now },
  ]

  const first = (): Held => ({
    ...base,
    house: base.house!.map((h) => ({
      ...h,
      payto: 'cash' as const,
      places: ['home', 'customers', 'orders', 'debts', 'after'],
      points: { per: 10_000, gifts: [] },
    })),
    person: [...base.person!, person('bob'), person('gus', { access: 'guest' })],
    table: [...base.table!, custTable, prodTable],
    row: rows,
    piece: pieces,
    order: orders,
    bill: bills,
    payment: payments,
    openingDebt: openingDebts,
    claim: claims,
    tierPlan: [tierPlan],
    memberTier: memberTiers,
    coupon: coupons,
  })
  const os = await serve({ keep: sqliteKeep(dir), first: () => change(first()) })
  opened.push(os)
  return os
}

describe('customer self-service page (/k) by one-time link — privacy first', () => {
  it('redeems a one-time link strictly once, shows only that customer’s orders/debt/warranties/points, and leaks zero data of another customer', async () => {
    const os = await startServer()
    const staff = new Client(os), gus = new Client(os), alice = new Client(os), bob = new Client(os), anon = new Client(os)
    await staff.login('bob')
    await gus.login('gus')

    // Unauthenticated & guest cannot mint links
    expect((await anon.ask('POST', '/api/customers/portal-link', { row: 'row-a' })).status).toBe(401)
    expect((await gus.ask('POST', '/api/customers/portal-link', { row: 'row-a' })).status).toBe(404)
    // Unauthenticated access to /k fails closed with 401 and zero data
    const unauth = await anon.ask('GET', '/k?format=json', undefined, {}, '203.0.113.1')
    expect(unauth.status).toBe(401)

    // Staff mints one-time links for Alice and Bob
    const linkARes = await staff.ask('POST', '/api/customers/portal-link', { row: 'row-a' })
    expect(linkARes.status).toBe(200)
    const { path: pathA } = (await linkARes.json()) as { path: string; url: string; until: number }
    expect(pathA).toMatch(/^\/k\/in\/[A-Za-z0-9_-]{43}$/)

    const linkBRes = await staff.ask('POST', '/api/customers/portal-link', { row: 'row-b' })
    expect(linkBRes.status).toBe(200)
    const { path: pathB } = (await linkBRes.json()) as { path: string }

    // A chat app draws a preview of the link, a mail scanner opens it, a program asks for its head: none of them uses it up or gets in.
    for (const method of ['GET', 'HEAD', 'GET']) {
      const look = await anon.ask(method, pathA, undefined, {}, '203.0.113.12')
      expect(look.status).toBe(200)
      expect(look.headers.get('set-cookie')).toBeNull()
      if (method === 'GET') { const html = await look.text(); expect(html).toContain(`method="post" action="${pathA}"`); expect(html).not.toContain('Alice') }
    }
    // Nor does a form on somebody else's page.
    expect((await anon.ask('POST', pathA, undefined, { origin: 'http://elsewhere.test' }, '203.0.113.12')).status).toBe(403)

    // Alice presses the button on it -> gets HttpOnly session cookie
    const redeemA = await alice.ask('POST', pathA, undefined, {}, '203.0.113.10')
    expect(redeemA.status).toBe(303)
    expect(redeemA.headers.get('location')).toBe('/k')
    expect(redeemA.headers.get('set-cookie')).toContain('HttpOnly')
    expect(redeemA.headers.get('set-cookie')).toContain('cp_sess=')

    // One-time guarantee: redeeming Alice's link a SECOND time returns 404!
    expect((await anon.ask('GET', `${pathA}?format=json`, undefined, {}, '203.0.113.11')).status).toBe(404)
    expect((await anon.ask('POST', `${pathA}?format=json`, undefined, {}, '203.0.113.11')).status).toBe(404)

    // Alice reads her page (JSON + HTML), even attempting query-parameter tampering (?row=row-b)
    const aliceJsonRes = await alice.ask('GET', '/k?format=json&row=row-b&id=row-b&customer=row-b', undefined, {}, '203.0.113.10')
    expect(aliceJsonRes.status).toBe(200)
    const viewA = (await aliceJsonRes.json()) as CustomerPortalView
    expect(viewA.customerName).toBe('Alice Nguyen')
    expect(viewA.orders.map((o) => o.number)).toEqual(['SO-A100'])
    expect(viewA.debt.total).toBe(800_000) // 500,000 open on SO-A100 + 300,000 counted OP-A01
    expect(viewA.debt.items.map((d) => d.number).sort()).toEqual(['OP-A01', 'SO-A100'])
    expect(viewA.warranties).toHaveLength(1)
    expect(viewA.warranties[0]).toMatchObject({ item: 'Espresso Pro X1', code: 'SN-ALICE-001', inWarranty: true })
    expect(viewA.claims.map((c) => c.number)).toEqual(['WR-A01'])
    expect(viewA.points?.balance).toBe(150)
    expect(viewA.tier?.name).toBe('Member')
    expect(viewA.coupons.map((c) => c.code)).toEqual(['CP-ALICE1'])

    const aliceHtmlRes = await alice.ask('GET', '/k?row=row-b', undefined, {}, '203.0.113.10')
    expect(aliceHtmlRes.status).toBe(200)
    const combinedA = `${JSON.stringify(viewA)}\n${await aliceHtmlRes.text()}`

    // PRIVACY FIRST: Alice's page (JSON + HTML) leaks ZERO data of Bob or internal staff info
    for (const bobSecret of [
      'Bob Tran', '0909998888', 'bob-secret@example.com', 'row-b',
      'SO-B900', 'INV-B800', 'OP-B99', 'Secret Commercial Oven', 'SN-BOB-999',
      'WR-B99', 'Thermostat', 'CP-BOB999', 'Bob Secret VIP Voucher',
      '4500000', '4,500,000', '9500000', '9,500,000', '1200000', '1,200,000',
      'alice-secret@example.com', '0901112222', 'ann@shop.test', 'bob@shop.test',
    ]) {
      expect(combinedA, `Alice must NEVER see ${bobSecret}`).not.toContain(bobSecret)
    }

    // Bob redeems his link and sees ONLY Bob's data, NEVER Alice's!
    const redeemB = await bob.ask('POST', `${pathB}?format=json`, undefined, {}, '203.0.113.20')
    expect(redeemB.status).toBe(200)
    const { view: viewB } = (await redeemB.json()) as { ok: true; view: CustomerPortalView }
    expect(viewB.customerName).toBe('Bob Tran')
    expect(viewB.orders.map((o) => o.number)).toEqual(['SO-B900'])
    expect(viewB.debt.total).toBe(5_700_000) // 4,500,000 + 1,200,000
    expect(viewB.warranties[0]).toMatchObject({ code: 'SN-BOB-999', inWarranty: true })
    expect(viewB.claims.map((c) => c.number)).toEqual(['WR-B99'])
    expect(viewB.points?.balance).toBe(500)
    expect(viewB.tier?.name).toBe('Gold VIP')
    expect(viewB.coupons.map((c) => c.code)).toEqual(['CP-BOB999'])

    const bobHtml = await (await bob.ask('GET', '/k?row=row-a', undefined, {}, '203.0.113.20')).text()
    const combinedB = `${JSON.stringify(viewB)}\n${bobHtml}`
    for (const aliceSecret of ['Alice Nguyen', 'SO-A100', 'OP-A01', 'Espresso Pro X1', 'SN-ALICE-001', 'WR-A01', 'CP-ALICE1', 'row-a']) {
      expect(combinedB, `Bob must NEVER see ${aliceSecret}`).not.toContain(aliceSecret)
    }

    // Customer portal session cookie NEVER opens staff APIs
    expect((await alice.ask('GET', '/api/all')).status).toBe(401)
    expect((await alice.ask('POST', '/api/customers/portal-link', { row: 'row-b' })).status).toBe(401)

    // Staff revoking Alice's access immediately invalidates her active session
    expect((await staff.ask('POST', '/api/customers/portal-shut', { row: 'row-a' })).status).toBe(200)
    expect((await alice.ask('GET', '/k?format=json', undefined, {}, '203.0.113.10')).status).toBe(401)
    // Bob's session stays unaffected
    expect((await bob.ask('GET', '/k?format=json', undefined, {}, '203.0.113.20')).status).toBe(200)
  })

  it('gives no link to somebody who does not see every order, bill and old debt on the page', async () => {
    const all = { sees: 'all' as const }, own = { sees: 'own' as const }
    const role = (id: string, parts: Role['parts']): Role => ({ id, name: id, icon: 'User', order: 1, by: 'ann', at: 1, opens: ['customers'], parts, tables: {}, rest: all })
    const os = await startServer((held) => ({
      ...held,
      role: [role('desk', { customers: all, orders: own, bills: all }), role('packer', { customers: all, orders: all, bills: { sees: 'none' } }), role('full', { customers: all, orders: all, bills: all })],
      person: [...held.person!, person('desk', { roles: ['desk'] }), person('packer', { roles: ['packer'] }), person('full', { roles: ['full'] })],
    }))
    const asks = async (who: string) => { const one = new Client(os); await one.login(who); return one.ask('POST', '/api/customers/portal-link', { row: 'row-a' }) }
    const desk = await asks('desk'), packer = await asks('packer')
    expect([desk.status, await desk.text()]).toEqual([403, expect.stringContaining('everything that is on their page')])
    expect(packer.status).toBe(403)
    expect((await asks('full')).status).toBe(200)
  })
})
