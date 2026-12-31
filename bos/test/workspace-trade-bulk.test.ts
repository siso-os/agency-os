// @vitest-environment node
// Bulk spreadsheet ordering on a trade buyer's own page: parsing, previewing what was understood vs what needs fixing,
// correcting before ordering, CSV upload, cross-search kept items, and strict server-side company/cost/supplier isolation.
import { afterEach, describe, expect, it } from 'vitest'
import type { Accord, Held, House, Row, Table } from '../workspace/src/base/model.ts'
import { BULK_MAX_BYTES, BULK_MAX_ITEMS, bulkIssueWords, readBulk } from '../workspace/src/trade/bulk.ts'
import { AT, came, open, shutAll, team, type Os } from './workspace-ways-kit.ts'

afterEach(shutAll)

const base = { by: 'ann', at: 1 }, made = { ...base, made: 1, order: 1 }, DAY = 86_400_000, NOW = Date.now(), day = (n: number) => new Date(NOW + n * DAY).toISOString().slice(0, 10)
const FIRMS = { ...base, id: 'firms', name: 'Firms', one: 'firm', icon: 'Table2', order: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'mail', name: 'Email', type: 'email' }] } as Table
const GOODS = { ...base, id: 'goods', name: 'Goods', one: 'thing', icon: 'Table2', order: 2, views: [], sell: { price: 'price', code: 'sku', online: 'web' }, stock: { field: 'left', cost: 'cost', from: 'supplier', moves: [] }, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'sku', name: 'SKU', type: 'text' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'cost', name: 'Cost', type: 'money' }, { id: 'floor', name: 'Lowest price', type: 'money' }, { id: 'supplier', name: 'Supplier', type: 'text' }, { id: 'left', name: 'Left', type: 'number' }, { id: 'web', name: 'On the web', type: 'check' }] } as Table

const first = (extraGoods: Row[] = []): Held => {
  const held = team()
  const birchAccord: Accord = { id: 'ab', number: 'A-B1', row: 'birch', who: 'Birchsecret', currency: 'GBP', from: day(-10), until: day(300), state: 'signed', signed: { name: 'Bi', at: 1, from: '203.0.113.1', seal: 's' }, prices: { secret: 4_200, chair: 7_500 }, ...base }
  return {
    ...held,
    house: [{ ...(held.house![0] as House), currency: 'GBP', groups: [{ id: 'g', name: 'Trade10', less: '10' }] }],
    table: [FIRMS, GOODS],
    row: ([
      { ...made, id: 'alder', table: 'firms', values: { name: 'Alder Lodge', mail: 'al@alder.test' } },
      { ...made, id: 'birch', table: 'firms', values: { name: 'Birchsecret', mail: 'bi@birch.test' } },
      { ...made, id: 'chair', table: 'goods', values: { name: 'Oak chair', sku: 'OAK-1', price: 100, cost: 6123.45, floor: 7123.45, supplier: 'SUPPLIER_SECRET', left: 71717, web: true } },
      { ...made, id: 'lamp', table: 'goods', values: { name: 'Brass lamp', sku: 'LMP-2', price: 50, cost: 2111.11, floor: 2500, supplier: 'SUPPLIER_SECRET', left: 30, web: true } },
      { ...made, id: 'secret', table: 'goods', values: { name: 'Birch private item', sku: 'BIRCH-ONLY', price: 80, cost: 3111.11, supplier: 'SUPPLIER_SECRET', left: 10, web: false } },
      { ...made, id: 'dup1', table: 'goods', values: { name: 'Pine stool', sku: 'DUP-1', price: 40, web: true } },
      { ...made, id: 'dup2', table: 'goods', values: { name: 'Pine bench', sku: 'DUP-1', price: 60, web: true } },
    ] as unknown as Row[]).concat(extraGoods),
    buyer: [
      { id: 'alder', code: 'CALDER', group: 'g', page: true, places: [{ id: 'p1', kind: 'shop', name: 'High Street', place: '1 High Street' }], ...base },
      { id: 'birch', code: 'CBIRCH', page: true, ...base },
    ],
    accord: [birchAccord],
  }
}

const NEVER = /SUPPLIER_SECRET|6[,.]?123|7[,.]?123|2[,.]?111|3[,.]?111|71[,.]?717|Birchsecret|Birch private|75\.00|42\.00/

class Street {
  jar = new Map<string, string>(); readonly os: Os; readonly from: string
  constructor(os: Os, from = '203.0.113.10') { this.os = os; this.from = from }
  async go(method: string, path: string, bodyInit?: BodyInit, headers: Record<string, string> = {}) {
    const said = await this.os.fetch(new Request(AT + path, {
      method,
      headers: { ...(method === 'GET' ? {} : { origin: AT }), ...(this.jar.size ? { cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join('; ') } : {}), ...headers },
      body: bodyInit,
    }), this.from)
    for (const one of said.headers.getSetCookie()) { const [, name, value] = /^([^=]+)=([^;]*)/.exec(one)!; if (value) this.jar.set(name!, value); else this.jar.delete(name!) }
    return { status: said.status, text: await said.text(), headers: said.headers, to: said.headers.get('location') }
  }
  get(path: string) { return this.go('GET', path) }
  post(path: string, form: Record<string, string>) { return this.go('POST', path, new URLSearchParams(form).toString(), { 'content-type': 'application/x-www-form-urlencoded' }) }
}

async function start(extraGoods: Row[] = []) {
  const os = await open(undefined, { first: () => first(extraGoods), address: AT }), ann = await came(os, 'ann')
  const enter = async (row: string) => {
    const said = await ann.say<{ link: string }>('POST', '/api/trade/link', { row })
    const one = new Street(os)
    expect((await one.post(new URL(said.link!, AT).pathname, {})).status).toBe(303)
    return one
  }
  return { os, ann, enter }
}

describe('readBulk pure parser and matcher', () => {
  it('strips BOM, skips header and blanks, accepts comma/semicolon/tab/quotes, and merges duplicate SKUs', async () => {
    const { os } = await start()
    const check = readBulk(os.box, 'alder', '\uFEFFSKU,Qty\n"OAK-1", 2\n\noak-1\t3\nLMP-2;4\nOak chair, 1')
    expect(check.bad).toEqual([])
    expect(check.ok).toEqual([
      { id: 'chair', sku: 'OAK-1', name: 'Oak chair', count: 6, price: 9_000, list: 10_000, all: 54_000, lines: [2, 4, 6] },
      { id: 'lamp', sku: 'LMP-2', name: 'Brass lamp', count: 4, price: 4_500, list: 5_000, all: 18_000, lines: [5] },
    ])
    expect(check.total).toBe(72_000)
  })

  it('reports every bad line alongside understood rows with exact line numbers and reasons', async () => {
    const { os } = await start()
    const check = readBulk(os.box, 'alder', [
      'SKU\tQuantity',
      'OAK-1\t2',
      'BAD-ONLY-ONE-COL',
      'LMP-2\t0',
      'LMP-2\t2.5',
      'UNKNOWN-SKU\t3',
      'DUP-1\t2',
      'OAK-1\t1000001',
    ].join('\n'))
    expect(check.ok.map((one) => [one.id, one.count])).toEqual([['chair', 2]])
    expect(check.bad.map((one) => [one.line, one.why])).toEqual([
      [3, 'format'],
      [4, 'qty'],
      [5, 'qty'],
      [6, 'unknown'],
      [7, 'ambiguous'],
      [8, 'huge'],
    ])
    expect(bulkIssueWords('unknown', 'en')).toMatch(/price list/i)
    expect(bulkIssueWords('unknown', 'vi')).toMatch(/bảng giá/i)
  })

  it('never matches another company’s private agreed SKU or leaks its price', async () => {
    const { os } = await start()
    const alder = readBulk(os.box, 'alder', 'BIRCH-ONLY, 2')
    expect(alder.ok).toEqual([])
    expect(alder.bad).toEqual([{ line: 1, raw: 'BIRCH-ONLY, 2', sku: 'BIRCH-ONLY', qty: '2', why: 'unknown' }])
    const birch = readBulk(os.box, 'birch', 'BIRCH-ONLY, 2')
    expect(birch.bad).toEqual([])
    expect(birch.ok[0]).toMatchObject({ id: 'secret', count: 2, price: 4_200, all: 8_400 })
  })

  it('enforces 100 KB byte limit and 200 unique product limit', async () => {
    const many = Array.from({ length: BULK_MAX_ITEMS + 2 }, (_, n) => ({ ...made, id: `g${n}`, table: 'goods', values: { name: `Item ${n}`, sku: `SKU-${n}`, price: 10, web: true } })) as unknown as Row[]
    const { os } = await start(many)
    const tooMany = readBulk(os.box, 'alder', Array.from({ length: BULK_MAX_ITEMS + 1 }, (_, n) => `SKU-${n}, 1`).join('\n'))
    expect(tooMany.ok).toHaveLength(BULK_MAX_ITEMS)
    expect(tooMany.bad).toEqual([{ line: BULK_MAX_ITEMS + 1, raw: `SKU-${BULK_MAX_ITEMS}, 1`, sku: `SKU-${BULK_MAX_ITEMS}`, qty: '1', why: 'many' }])
    const huge = readBulk(os.box, 'alder', 'OAK-1, 1\n'.repeat(Math.ceil(BULK_MAX_BYTES / 8)))
    expect(huge.tooBig).toBe(true)
    expect(huge.ok).toEqual([])
  })
})

describe('trade portal bulk order workflow on the server', () => {
  it('shows what was understood and what was not, lets the buyer fix and re-check, and orders only when submitted', async () => {
    const { os, enter } = await start(), buyer = await enter('alder')
    const ordersBefore = os.box.all('order').length
    const firstCheck = await buyer.post('/t/prices/bulk', { bulk: 'SKU,Qty\nOAK-1, 2\nBIRCH-ONLY, 5\nLMP-2, nope\nOAK-1, 3' })
    expect(firstCheck.status).toBe(200)
    expect(firstCheck.text).toMatch(/Understood \(1\)/)
    expect(firstCheck.text).toMatch(/Oak chair/)
    expect(firstCheck.text).toMatch(/value="5"/)
    expect(firstCheck.text).toMatch(/Not understood \(2\)/)
    expect(firstCheck.text).toMatch(/Line 3/)
    expect(firstCheck.text).toMatch(/Line 4/)
    expect(firstCheck.text).not.toMatch(NEVER)
    expect(firstCheck.text).not.toMatch(/<script/i)
    expect(firstCheck.headers.get('content-security-policy')).toContain("default-src 'none'")
    // Preview never creates an order
    expect(os.box.all('order').length).toBe(ordersBefore)

    // Buyer fixes the bad lines and checks again
    const fixed = await buyer.post('/t/prices/bulk', { bulk: 'SKU,Qty\nOAK-1, 5\nLMP-2, 4' })
    expect(fixed.status).toBe(200)
    expect(fixed.text).toMatch(/Understood \(2\)/)
    expect(fixed.text).not.toMatch(/Not understood/)
    expect(fixed.text).not.toMatch(NEVER)
    expect(os.box.all('order').length).toBe(ordersBefore)

    // Buyer adjusts quantity of lamp from 4 to 6 and submits with once idempotency key
    const once = 'bulk-once-1'
    const sent = await buyer.post('/t/prices', { bulk: '1', once, 'n-chair': '5', 's-chair': '9000', 'n-lamp': '6', 's-lamp': '4500', place: 'p1', note: 'Morning drop' })
    expect(sent.status).toBe(303)
    expect(sent.to).toMatch(/^\/t\/orders\/.+\?said=ordered$/)
    expect(os.box.all('order').length).toBe(ordersBefore + 1)
    const created = os.box.all('order').at(-1)!
    expect(created).toMatchObject({ row: 'alder', state: 'draft', from: 'trade', note: 'Morning drop', to: { name: 'High Street' } })
    expect(created.lines.map((one) => [one.stock, one.count, one.price])).toEqual([['chair', 5, 9_000], ['lamp', 6, 4_500]])

    // Double-submit with same once creates no second order
    const twice = await buyer.post('/t/prices', { bulk: '1', once, 'n-chair': '5', 's-chair': '9000', 'n-lamp': '6', 's-lamp': '4500' })
    expect(twice.status).toBe(303)
    expect(os.box.all('order').length).toBe(ordersBefore + 1)

    // Tampered seen price is refused
    const tampered = await buyer.post('/t/prices', { bulk: '1', 'n-chair': '5', 's-chair': '1' })
    expect(tampered.status).toBe(200)
    expect(tampered.text).toMatch(/price has changed/i)
    expect(os.box.all('order').length).toBe(ordersBefore + 1)
  })

  it('accepts CSV upload via multipart form and refuses files over 100 KB cleanly', async () => {
    const { enter } = await start(), buyer = await enter('alder')
    const fd = new FormData()
    fd.set('file', new File(['SKU,Qty\nOAK-1,10\nLMP-2,2\n'], 'order.csv', { type: 'text/csv' }))
    const req = new Request(`${AT}/t/prices/bulk`, { method: 'POST', body: fd })
    const rawBody = new Uint8Array(await req.arrayBuffer())
    const ok = await buyer.go('POST', '/t/prices/bulk', rawBody, { 'content-type': req.headers.get('content-type')! })
    expect(ok.status).toBe(200)
    expect(ok.text).toMatch(/Understood \(2\)/)
    expect(ok.text).not.toMatch(NEVER)

    const bigFd = new FormData()
    bigFd.set('file', new File(['OAK-1,1\n'.repeat(15_000)], 'huge.csv', { type: 'text/csv' }))
    const bigReq = new Request(`${AT}/t/prices/bulk`, { method: 'POST', body: bigFd })
    const bigRes = await buyer.go('POST', '/t/prices/bulk', new Uint8Array(await bigReq.arrayBuffer()), { 'content-type': bigReq.headers.get('content-type')! })
    expect(bigRes.status).toBe(200)
    expect(bigRes.text).toMatch(/over 100 KB/i)
  })

  it('keeps picked items intact when searching for another product', async () => {
    const { os, enter } = await start(), buyer = await enter('alder')
    const keep = await buyer.post('/t/prices', { step: 'keep', 'n-chair': '3', 's-chair': '9000' })
    expect(keep.status).toBe(200)
    const searched = await buyer.get('/t/prices?q=lamp')
    expect(searched.status).toBe(200)
    expect(searched.text).toMatch(/Also in your order \(1\)/)
    expect(searched.text).toMatch(/Oak chair/)
    expect(searched.text).toMatch(/name="n-chair" value="3"/)
    expect(searched.text).toMatch(/Brass lamp/)
    // Submitting with both hidden kept chair + newly entered lamp creates one combined order
    const sent = await buyer.post('/t/prices', { 'n-chair': '3', 's-chair': '9000', 'n-lamp': '2', 's-lamp': '4500' })
    expect(sent.status).toBe(303)
    const created = os.box.all('order').at(-1)!
    expect(created.lines.map((one) => [one.stock, one.count])).toEqual([['chair', 3], ['lamp', 2]])
  })
})
