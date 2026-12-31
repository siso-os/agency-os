// @vitest-environment node
// Multi-buyer company on the trade portal: roles (buyer/approver/admin), per-order spending limits,
// internal approval by a colleague, counter-quote re-approval when price rises, last-active-admin lock,
// and strict server-side cross-company / cost / supplier isolation.
import { afterEach, describe, expect, it } from 'vitest'
import type { Change, Held, House, Order, OrderLine, Row, Table } from '../workspace/src/base/model.ts'
import { refused } from '../workspace/src/people/refused.ts'
import { onTo, sayYes } from '../workspace/src/trade/acts.ts'
import { hasCompanyCapability, isBuyerRole, roleHasCapability } from '../workspace/src/trade/company.ts'
import { AT, came, open, shutAll, team, type Os } from './workspace-ways-kit.ts'

afterEach(shutAll)

const base = { by: 'ann', at: 1 }, made = { ...base, made: 1, order: 1 }, DAY = 86_400_000, NOW = Date.now(), day = (n: number) => new Date(NOW + n * DAY).toISOString().slice(0, 10)
const FIRMS = { ...base, id: 'firms', name: 'Firms', one: 'firm', icon: 'Table2', order: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'mail', name: 'Email', type: 'email' }, { id: 'limit', name: 'Credit limit', type: 'money' }] } as Table
const GOODS = { ...base, id: 'goods', name: 'Goods', one: 'thing', icon: 'Table2', order: 2, views: [], sell: { price: 'price', code: 'sku', online: 'web' }, stock: { field: 'left', cost: 'cost', from: 'supplier', moves: [] }, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'sku', name: 'SKU', type: 'text' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'cost', name: 'Cost', type: 'money' }, { id: 'supplier', name: 'Supplier', type: 'text' }, { id: 'left', name: 'Left', type: 'number' }, { id: 'web', name: 'On the web', type: 'check' }] } as Table
const line = (id: string, words: string, price: number, count = 1, stock?: string): OrderLine => ({ id, words, count, price, tax: '0', ...(stock ? { stock } : {}) })

const first = (): Held => {
  const held = team()
  const quote1: Order = {
    id: 'aq1', number: 'Q-AQ1', who: 'Alder Lodge', row: 'alder', state: 'draft', currency: 'GBP',
    lines: [line('l1', 'Oak chair', 12_000, 1, 'chair')], steps: [], by: 'ann', at: NOW - DAY,
    quote: { step: 'sent', at: 1, until: day(10), versions: [{ n: 1, at: 1, by: 'ann', lines: [line('l1', 'Oak chair', 12_000, 1, 'chair')], currency: 'GBP', until: day(10), all: 12_000 }] },
  }
  return {
    ...held,
    house: [{ ...(held.house![0] as House), currency: 'GBP', payto: 'cash', groups: [{ id: 'g', name: 'Trade10', less: '10' }] }],
    table: [FIRMS, GOODS],
    row: ([
      { ...made, id: 'alder', table: 'firms', values: { name: 'Alder Lodge', mail: 'office@alder.test' } },
      { ...made, id: 'birch', table: 'firms', values: { name: 'Birchsecret', mail: 'office@birch.test' } },
      { ...made, id: 'chair', table: 'goods', values: { name: 'Oak chair', sku: 'OAK-1', price: 100, cost: 43.21, supplier: 'SUPPLIER_SECRET', left: 99, web: true } },
    ] as unknown as Row[]),
    buyer: [
      {
        id: 'alder', code: 'CALDER', group: 'g', page: true, ...base,
        people: [
          { id: 'p-buyer', name: 'Maya Buyer', email: 'maya@alder.test', role: 'buyer', limit: 10_000, yes: 1 },
          { id: 'p-approver', name: 'Noah Approver', email: 'noah@alder.test', role: 'approver', yes: 1 },
          { id: 'p-admin', name: 'Chloe Admin', email: 'chloe@alder.test', role: 'admin', yes: 1 },
          { id: 'p-paused', name: 'Paused Pete', email: 'pete@alder.test', role: 'buyer', off: true, yes: 1 },
        ],
      },
      {
        id: 'birch', code: 'CBIRCH', page: true, ...base,
        people: [
          { id: 'b-admin', name: 'Birch Boss', email: 'boss@birch.test', role: 'admin', yes: 1 },
        ],
      },
    ],
    order: [quote1],
  }
}

const NEVER = /SUPPLIER_SECRET|4[,.]?321|43[,.]21|Birchsecret|Birch Boss|boss@birch\.test|CBIRCH/

class Street {
  jar = new Map<string, string>(); readonly os: Os; readonly from: string
  constructor(os: Os, from = '203.0.113.20') { this.os = os; this.from = from }
  async go(method: string, path: string, form?: Record<string, string>) {
    const said = await this.os.fetch(new Request(AT + path, {
      method,
      headers: {
        ...(method === 'GET' ? {} : { origin: AT, 'content-type': 'application/x-www-form-urlencoded' }),
        ...(this.jar.size ? { cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join('; ') } : {}),
      },
      body: form ? new URLSearchParams(form).toString() : undefined,
    }), this.from)
    for (const one of said.headers.getSetCookie()) { const [, name, value] = /^([^=]+)=([^;]*)/.exec(one)!; if (value) this.jar.set(name!, value); else this.jar.delete(name!) }
    return { status: said.status, text: await said.text(), headers: said.headers, to: said.headers.get('location') }
  }
  get(path: string) { return this.go('GET', path) }
  post(path: string, form: Record<string, string> = {}) { return this.go('POST', path, form) }
}

async function start() {
  const os = await open(undefined, { first, address: AT }), ann = await came(os, 'ann')
  const enterAs = async (row: string, person: string, ip = '203.0.113.20') => {
    const said = await ann.say<{ link?: string; status: number }>('POST', '/api/trade/link', { row, person })
    expect(said.link).toBeTruthy()
    const one = new Street(os, ip)
    expect((await one.post(new URL(said.link!, AT).pathname)).status).toBe(303)
    return one
  }
  /** The one order that was not there before. The server's list comes by id, and an id says nothing about which is newest. */
  const known = new Set(os.box.all('order').map((order) => order.id))
  const placed = (): Order => {
    const fresh = os.box.all('order').filter((order) => !known.has(order.id))
    expect(fresh).toHaveLength(1); known.add(fresh[0]!.id)
    return fresh[0]!
  }
  return { os, ann, enterAs, placed }
}

describe('buying company with spending limits and internal approval', () => {
  it('holds over-limit orders for a colleague to approve, forbids self-approval, and blocks seller confirm until approved', async () => {
    const { os, enterAs, placed } = await start()
    const maya = await enterAs('alder', 'p-buyer', '203.0.113.21')
    const noah = await enterAs('alder', 'p-approver', '203.0.113.22')

    // Within Maya's £100 limit (1 × £90 = £90) → goes straight to seller
    const small = await maya.post('/t/prices', { 'n-chair': '1', 's-chair': '9000' })
    expect(small.status).toBe(303)
    expect(small.to).toMatch(/\?said=ordered$/)
    const smallOrder = placed()
    expect(smallOrder.company?.need).toBeFalsy()
    expect(sayYes(os.box, smallOrder.id)).toBe('sent')

    // Above Maya's £100 limit (2 × £90 = £180) → waits for internal company approval
    const big = await maya.post('/t/prices', { 'n-chair': '2', 's-chair': '9000' })
    expect(big.status).toBe(303)
    expect(big.to).toMatch(/\?said=needsApproval$/)
    const bigOrder = placed()
    expect(bigOrder.company).toMatchObject({ by: 'p-buyer', need: true })

    // Seller cannot confirm before internal company approval (both via sayYes and via server guard)
    expect(sayYes(os.box, bigOrder.id)).toBe('road')
    const directConfirm: Change = { id: 'c1', of: 'order', item: bigOrder.id, was: bigOrder, now: { ...bigOrder, state: 'confirmed', steps: [...bigOrder.steps, { id: 'st1', to: 'confirmed', by: 'ann', at: NOW }] }, by: 'ann', at: NOW }
    expect(refused(os.box, [directConfirm])).toMatch(/buying company/i)

    // Maya cannot self-approve
    const selfApprove = await maya.post(`/t/approvals/${bigOrder.id}`)
    expect(selfApprove.status).toBe(403)
    expect(os.box.one('order', bigOrder.id)!.company?.need).toBe(true)

    // Noah sees it on /t/approvals without any secret/cost/other-company leaks, and approves it
    const list = await noah.get('/t/approvals')
    expect(list.status).toBe(200)
    expect(list.text).toMatch(new RegExp(bigOrder.number))
    expect(list.text).not.toMatch(NEVER)
    expect(list.text).not.toMatch(/<script/i)
    const approved = await noah.post(`/t/approvals/${bigOrder.id}`)
    expect(approved.status).toBe(303)
    expect(os.box.one('order', bigOrder.id)!.company).toMatchObject({ by: 'p-buyer', need: false, yes: { by: 'p-approver', name: 'Noah Approver', total: 18_000 } })

    // Now seller can confirm the order
    expect(sayYes(os.box, bigOrder.id)).toBe('sent')
  })

  it('keeps the credit hold after a colleague approves an over-limit bulk order', async () => {
    const { os, enterAs, placed } = await start()
    os.box.patch('row', 'alder', { values: { ...os.box.one('row', 'alder')!.values, limit: 150 } })
    const buyer = await enterAs('alder', 'p-buyer'), colleague = await enterAs('alder', 'p-approver')
    const before = os.box.all('order').length
    const review = await buyer.post('/t/prices/bulk', { bulk: 'OAK-1,2' })
    expect(review.text).toContain('Held until payment or owner approval.')
    expect(os.box.all('order')).toHaveLength(before)
    expect((await buyer.post('/t/prices', { bulk: '1', 'n-chair': '2', 's-chair': '9000' })).status).toBe(303)
    const order = placed()
    expect(order).toMatchObject({ overLimitAtSubmit: true, company: { need: true } })
    const list = await buyer.get('/t/orders')
    expect(list.text).toContain('Needs company approval')
    expect(list.text).toContain('Over limit — held')
    expect(sayYes(os.box, order.id, { override: true, reason: 'Extension' })).toBe('road')
    expect(onTo(os.box, order.id, 'confirmed')).toBe('road')
    expect((await colleague.post(`/t/approvals/${order.id}`)).status).toBe(303)
    expect(sayYes(os.box, order.id)).toBe('creditLimit')
    expect(os.box.one('order', order.id)?.state).toBe('draft')
  })

  it('a staff preview cannot issue a trade link or act as a company member', async () => {
    const { os, ann } = await start()
    expect((await ann.say('POST', '/api/looks', { person: 'bob' })).status).toBe(200)
    expect((await ann.say('POST', '/api/trade/link', { row: 'alder', person: 'p-admin' })).status).toBe(403)
    const visitor = new Street(os)
    visitor.jar = ann.jar
    expect((await visitor.post('/t/company/p-buyer', { role: 'admin' })).to).toBe('/t')
    expect((await visitor.post('/t/approvals/aq1')).to).toBe('/t')
    expect(os.box.one('buyer', 'alder')!.people![0]!.role).toBe('buyer')
    expect(os.box.one('order', 'aq1')!.company).toBeUndefined()
  })

  it('requires re-approval when a seller counter-quote raises the total above what was approved', async () => {
    const { os, enterAs } = await start()
    const maya = await enterAs('alder', 'p-buyer', '203.0.113.23')
    const noah = await enterAs('alder', 'p-approver', '203.0.113.24')

    // Quote v1 is £120 (> Maya's £100 limit): Maya cannot accept yet
    const blocked1 = await maya.post('/t/quotes/aq1', { n: '1', name: 'Maya Buyer', yes: '1' })
    expect(blocked1.status).toBe(409)
    expect(os.box.one('order', 'aq1')!.state).toBe('draft')
    expect(os.box.one('order', 'aq1')!.company?.need).toBe(true)

    // Noah approves v1 (£120)
    expect((await noah.post('/t/approvals/aq1')).status).toBe(303)
    expect(os.box.one('order', 'aq1')!.company?.yes?.total).toBe(12_000)

    // Seller counters with v2 at £140 (> £120 approved)
    const q = os.box.one('order', 'aq1')!
    const v2Lines = [line('l1', 'Oak chair', 14_000, 1, 'chair')]
    os.box.patch('order', 'aq1', {
      lines: v2Lines,
      quote: { ...q.quote!, versions: [...q.quote!.versions!, { n: 2, at: 2, by: 'ann', lines: v2Lines, currency: 'GBP', until: day(10), all: 14_000 }] },
    })

    // Maya trying to accept v2 is blocked again until £140 is approved
    const blocked2 = await maya.post('/t/quotes/aq1', { n: '2', name: 'Maya Buyer', yes: '1' })
    expect(blocked2.status).toBe(409)
    expect(os.box.one('order', 'aq1')!.state).toBe('draft')

    // Noah approves £140 → Maya can now accept v2
    expect((await noah.post('/t/approvals/aq1')).status).toBe(303)
    const accepted = await maya.post('/t/quotes/aq1', { n: '2', name: 'Maya Buyer', yes: '1' })
    expect(accepted.status).toBe(303)
    expect(os.box.one('order', 'aq1')!.state).toBe('confirmed')
  })

  it('lets only a company admin add/edit colleagues and blocks demoting or pausing the last active admin', async () => {
    const { os, ann, enterAs } = await start()
    const maya = await enterAs('alder', 'p-buyer', '203.0.113.25')
    const chloe = await enterAs('alder', 'p-admin', '203.0.113.26')

    // Paused person cannot get a link
    const pausedLink = await ann.say('POST', '/api/trade/link', { row: 'alder', person: 'p-paused' })
    expect(pausedLink.status).toBe(400)

    // Non-admin cannot add or edit people
    expect((await maya.post('/t/company/add', { name: 'Sneaky', email: 's@alder.test', role: 'admin' })).status).toBe(403)
    expect((await maya.post('/t/company/p-buyer', { role: 'admin', limit: '' })).status).toBe(403)

    // Last active admin cannot demote or pause themselves
    expect((await chloe.post('/t/company/p-admin', { role: 'buyer', limit: '' })).status).toBe(409)
    expect((await chloe.post('/t/company/p-admin', { role: 'admin', limit: '', off: '1' })).status).toBe(409)

    // Admin adds a second admin, then edits Maya's spending limit to £250
    const added = await chloe.post('/t/company/add', { name: 'Sam Second', email: 'sam@alder.test', role: 'admin', limit: '500' })
    expect(added.status).toBe(303)
    const people = os.box.one('buyer', 'alder')!.people!
    expect(people.find((one) => one.email === 'sam@alder.test')).toMatchObject({ role: 'admin', limit: 50_000 })

    // Now that Sam is also an active admin, Chloe can update Maya's limit to £250
    const edited = await chloe.post('/t/company/p-buyer', { role: 'buyer', limit: '250' })
    expect(edited.status).toBe(303)
    expect(os.box.one('buyer', 'alder')!.people!.find((one) => one.id === 'p-buyer')?.limit).toBe(25_000)
  })

  it('strictly isolates companies: another company’s admin cannot see or touch Alder’s orders, approvals, or people', async () => {
    const { os, enterAs, placed } = await start()
    const maya = await enterAs('alder', 'p-buyer', '203.0.113.27')
    const birchBoss = await enterAs('birch', 'b-admin', '203.0.113.28')

    await maya.post('/t/prices', { 'n-chair': '2', 's-chair': '9000' })
    const alderOrder = placed()

    // Birch sees neither Alder's approvals nor Alder's people
    const birchApprovals = await birchBoss.get('/t/approvals')
    expect(birchApprovals.status).toBe(200)
    expect(birchApprovals.text).not.toMatch(/Alder|Maya Buyer|Noah Approver|Chloe Admin/)
    expect(birchApprovals.text).not.toContain(alderOrder.number)

    const birchCompany = await birchBoss.get('/t/company')
    expect(birchCompany.status).toBe(200)
    expect(birchCompany.text).toMatch(/Birch Boss/)
    expect(birchCompany.text).not.toMatch(/Alder|Maya Buyer|Noah Approver|Chloe Admin|maya@alder\.test/)

    // Birch attempting to approve Alder's order or edit Alder's person returns 403 and mutates nothing
    expect((await birchBoss.post(`/t/approvals/${alderOrder.id}`)).status).toBe(403)
    expect(os.box.one('order', alderOrder.id)!.company?.need).toBe(true)
    expect((await birchBoss.post('/t/company/p-buyer', { role: 'admin', limit: '' })).status).toBe(403)
    expect(os.box.one('buyer', 'alder')!.people!.find((one) => one.id === 'p-buyer')?.role).toBe('buyer')
  })

  it('authorizes company actions via explicit capabilities rather than role literals', () => {
    expect(isBuyerRole('buyer')).toBe(true)
    expect(isBuyerRole('approver')).toBe(true)
    expect(isBuyerRole('admin')).toBe(true)
    expect(isBuyerRole('superuser')).toBe(false)
    expect(isBuyerRole(undefined)).toBe(false)

    expect(roleHasCapability('buyer', 'company:approve')).toBe(false)
    expect(roleHasCapability('buyer', 'company:manage')).toBe(false)
    expect(roleHasCapability('approver', 'company:approve')).toBe(true)
    expect(roleHasCapability('approver', 'company:manage')).toBe(false)
    expect(roleHasCapability('admin', 'company:approve')).toBe(true)
    expect(roleHasCapability('admin', 'company:manage')).toBe(true)

    expect(hasCompanyCapability(undefined, 'company:approve')).toBe(false)
    expect(hasCompanyCapability({ role: 'buyer' }, 'company:approve')).toBe(false)
    expect(hasCompanyCapability({ role: 'approver' }, 'company:approve')).toBe(true)
    expect(hasCompanyCapability({ role: 'approver', off: true }, 'company:approve')).toBe(false)
    expect(hasCompanyCapability({ role: 'approver' }, 'company:manage')).toBe(false)
    expect(hasCompanyCapability({ role: 'admin' }, 'company:approve')).toBe(true)
    expect(hasCompanyCapability({ role: 'admin' }, 'company:manage')).toBe(true)
    expect(hasCompanyCapability({ role: 'admin', off: true }, 'company:manage')).toBe(false)
  })
})
