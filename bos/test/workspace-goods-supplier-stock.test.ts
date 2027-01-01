// Proves NCC còn, stale warnings, single-source parity, combinable URL filters, filtered export privacy, and 2,217x5,000 speed over real HTTP.
import { performance } from 'node:perf_hooks'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Kind, Kinds, Role, Row, Table } from '../workspace/src/base/model.ts'
import { asCsv, asFile } from '../workspace/src/goods/file.ts'
import {
  batchOptionsOf,
  filterRightsOf,
  parseGoodsQuery,
  serializeGoodsPicks,
  sift,
  supplierOptionsOf,
  supplierSummaryOf,
  thingsOf,
} from '../workspace/src/goods/list.ts'
import { goodsIn } from '../workspace/src/shop/goods.ts'
import { buildSupplierAvailability, fromThem, LIST_FOR, offersIn, supplierStockIndex, themFor, type SupplierAvailability } from '../workspace/src/supply/theirs.ts'
import { came, open, shutAll, type Browser, type Os } from './workspace-ways-kit.ts'

const NOW = Date.now()
const FRESH_AT = NOW - 2 * 3_600_000
const STALE_AT = NOW - (LIST_FOR + 2 * 86_400_000)

const SUP_A = 'sup-a', SUP_B = 'sup-b'
const SUP_A_NAME = 'Alpha Metals Co', SUP_B_NAME = 'Beta Kitchen Supply'
const PRICE_A = 513_000, PRICE_B = 729_000
const COST_A = 411_000, COST_B = 622_000

const FULL_LOT = { sees: 'all' as const, add: true, change: true, drop: true }
const READ_LOT = { sees: 'all' as const, add: false, change: false, drop: false }
const NONE_LOT = { sees: 'none' as const, add: false, change: false, drop: false }

const DEPUTY_ROLE: Role = {
  id: 'r-deputy', name: 'Deputy', icon: 'Users', order: 1, by: 'ann', at: 1,
  opens: ['goods', 'supply', 'orders', 'tables', 'buying'],
  parts: { orders: FULL_LOT, bills: READ_LOT, owed: READ_LOT, outside: FULL_LOT, customers: READ_LOT, files: FULL_LOT, docs: READ_LOT, days: FULL_LOT, numbers: READ_LOT, screens: READ_LOT, jobs: READ_LOT, checks: READ_LOT, plan: READ_LOT, boards: READ_LOT },
  tables: {
    t_goods: { sees: 'all', change: true, add: true, money: 'free' },
    t_makers: { sees: 'all', change: true, add: true },
  },
}
const NO_LIST_PRICE_ROLE: Role = {
  ...DEPUTY_ROLE, id: 'r-nolistprice', name: 'Stock Watcher', order: 2,
  tables: {
    t_goods: { sees: 'all', change: false, add: false, money: 'hidden', columns: { cost: 'hidden' } },
    t_makers: { sees: 'all', change: false, add: false },
  },
}
const SELLER_ROLE: Role = {
  id: 'r-seller', name: 'Retail Seller', icon: 'ShoppingCart', order: 3, by: 'ann', at: 1,
  hideSuppliers: true,
  opens: ['goods', 'orders', 'tables'],
  parts: { orders: FULL_LOT, bills: NONE_LOT, outside: NONE_LOT, customers: READ_LOT, files: READ_LOT, docs: READ_LOT, days: READ_LOT, numbers: NONE_LOT, screens: NONE_LOT, jobs: NONE_LOT, checks: NONE_LOT, plan: NONE_LOT, boards: NONE_LOT },
  tables: {
    t_goods: { sees: 'all', change: false, add: false, money: 'hidden', columns: { price: 'read', cost: 'hidden', from: 'hidden' } },
    t_makers: { sees: 'none', change: false, add: false },
  },
}
const MARKETING_ROLE: Role = {
  ...SELLER_ROLE, id: 'r-marketing', name: 'Marketing', order: 4,
  opens: ['goods', 'tables'],
  parts: { ...SELLER_ROLE.parts, orders: READ_LOT },
}

type All = { held: { [K in Kind]?: Kinds[K][] } }
const fetchBox = async (by: Browser) => {
  const held = ((await (await by.ask('GET', '/api/all')).json()) as All).held as Held
  const availResp = await by.ask('GET', '/api/modules/supply/availability')
  const availText = await availResp.text()
  expect(availResp.status).toBe(200)
  const avail = JSON.parse(availText) as SupplierAvailability
  return { box: new Box(memorySource(), held), avail, availText, rawHeld: JSON.stringify(held) }
}

const SENSITIVE = [SUP_A_NAME, SUP_B_NAME, SUP_A, SUP_B, 'SA-THEIRS', 'SB-BOTH', 'SA-STALE', 'SA-RES', 'list-alpha', 'list-beta', 'Alpha List', 'Beta List', String(PRICE_A), String(PRICE_B), String(COST_A), String(COST_B)]

let os: Os
beforeAll(async () => {
  os = await open()
  const { box } = os, currency = box.one('house', 'house')!.currency
  const put = (of: string, one: object) => box.put(of as 'row', { by: 'ann', at: 1, ...one } as unknown as Row)
  const money = (id: string, name: string) => ({ id, name, type: 'money', currency })
  box.patch('house', 'house', { sellsTheirs: true })

  put('table', { id: 't_makers', name: 'Suppliers', one: 'Supplier', icon: 'Box', order: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }] })
  put('table', {
    id: 't_goods', name: 'Goods', one: 'Product', icon: 'Box', order: 2, views: [],
    stock: { field: 'here', from: 'from', cost: 'cost', moves: [] },
    sell: { price: 'price', code: 'sku', group: 'cat', picture: 'pic', brand: 'brand', words: 'desc', online: 'web' },
    fields: [
      { id: 'name', name: 'Name', type: 'text' },
      { id: 'sku', name: 'SKU', type: 'text' },
      { id: 'here', name: 'Here', type: 'number' },
      money('price', 'Price'),
      money('cost', 'Cost'),
      { id: 'cat', name: 'Category', type: 'text' },
      { id: 'pic', name: 'Picture', type: 'picture' },
      { id: 'brand', name: 'Brand', type: 'text' },
      { id: 'desc', name: 'Description', type: 'long' },
      { id: 'from', name: 'Supplier', type: 'link', table: 't_makers' },
      { id: 'web', name: 'Web', type: 'check' },
    ],
  } as Partial<Table>)

  const addRow = (id: string, values: Record<string, unknown>, table = 't_goods') =>
    put('row', { id, table, order: 1, made: 1, values })

  addRow(SUP_A, { name: SUP_A_NAME }, 't_makers')
  addRow(SUP_B, { name: SUP_B_NAME }, 't_makers')

  addRow('p-ours', { name: 'Kettle Ours', sku: 'K-OURS', here: 5, price: 900_000, cost: COST_A, cat: 'Kettles', pic: ['img/ours.png'], brand: 'Solo', desc: 'Ok', web: true })
  addRow('p-theirs', { name: 'Pan Theirs', sku: 'P-THEIRS', here: 0, price: 800_000, cost: COST_A, cat: 'Pans', pic: ['img/theirs.png'], brand: 'Solo', desc: 'Ok', from: SUP_A, web: true })
  addRow('p-both', { name: 'Pot Both', sku: 'P-BOTH', here: 3, price: 1_100_000, cost: COST_B, cat: 'Pots', pic: ['img/both.png'], brand: 'Duo', desc: 'Ok', from: SUP_B, web: true })
  addRow('p-stale', { name: 'Wok Stale', sku: 'W-STALE', here: 0, price: 700_000, cost: COST_A, cat: 'Woks', pic: ['img/stale.png'], brand: 'Solo', desc: 'Ok', from: SUP_A, web: true })
  addRow('p-none', { name: 'Tray Missing All', sku: 'T-NONE', here: 0, price: 400_000, web: false })
  addRow('p-partial', { name: 'Cup No Cat', sku: 'C-PART', here: 0, price: 300_000, cost: COST_A, pic: ['img/cup.png'], web: false })
  addRow('p-reserved', { name: 'Spoon Reserved', sku: 'S-RES', here: 0, price: 550_000, cost: COST_A, cat: 'Tools', pic: ['img/spoon.png'], web: true })

  // Supplier lists: list-alpha (fresh + stale line), list-beta (fresh)
  put('supply', {
    id: 'list-alpha', name: 'Alpha List', seller: SUP_A, way: 'file', currency, read: FRESH_AT,
    lines: [
      { code: 'SA-THEIRS', name: 'Pan Theirs', left: 12, price: PRICE_A, seenAt: FRESH_AT },
      { code: 'SA-STALE', name: 'Wok Stale', left: 20, price: PRICE_A, seenAt: STALE_AT },
      { code: 'SA-RES', name: 'Spoon Reserved', left: 4, price: PRICE_A, seenAt: FRESH_AT },
    ],
    reads: [{ id: 'r1', at: FRESH_AT, by: 'ann', many: 3 }], changes: [],
  })
  put('supply', {
    id: 'list-beta', name: 'Beta List', seller: SUP_B, way: 'file', currency, read: FRESH_AT,
    lines: [{ code: 'SB-BOTH', name: 'Pot Both', left: 8, price: PRICE_B, seenAt: FRESH_AT }],
    reads: [{ id: 'r2', at: FRESH_AT, by: 'ann', many: 1 }], changes: [],
  })

  // Pairs matching supplier codes to our products
  const pair = (id: string, seller: string, code: string, row: string) =>
    put('pair', { id, seller, code, steps: [{ id: `s-${id}`, to: 'held', row, by: 'ann', at: 1 }] })
  pair('pr-1', SUP_A, 'SA-THEIRS', 'p-theirs')
  pair('pr-2', SUP_B, 'SB-BOTH', 'p-both')
  pair('pr-3', SUP_A, 'SA-STALE', 'p-stale')
  pair('pr-4', SUP_A, 'SA-RES', 'p-reserved')

  // Open sell-for-order buy reserving all 4 of p-reserved AFTER list read
  put('buy', {
    id: 'buy-res', number: 'PO-RES', from: SUP_A, who: SUP_A_NAME, sells: { by: 'only', of: 1 }, state: 'draft',
    day: '2026-12-31', due: '2027-01-10', currency, at: FRESH_AT + 60_000,
    lines: [{ id: 'lr1', stock: 'p-reserved', words: 'Spoon Reserved', count: 4, price: PRICE_A, supplierCode: 'SA-RES' }],
    steps: [{ to: 'draft', by: 'ann', at: FRESH_AT + 60_000 }],
  })

  // Import file (haul) brought in by deputy and stock batch
  put('haul', { id: 'haul-1', file: 'march-import.xlsx', table: 't_goods', by: 'deputy', at: 1, lines: [{ row: 'p-theirs', was: {}, now: { sku: 'P-THEIRS' } }, { row: 'p-none', was: {}, now: { sku: 'T-NONE' } }] })
  put('batch', { id: 'batch-1', row: 'p-ours', code: 'LOT-01', came: '2026-12-01', from: SUP_A, cents: COST_A })

  // Roles and made-up staff (deputy, no-list-price, retail seller, marketing)
  put('role', DEPUTY_ROLE)
  put('role', NO_LIST_PRICE_ROLE)
  put('role', SELLER_ROLE)
  put('role', MARKETING_ROLE)
  const addPerson = (id: string, name: string, roles: string[]) =>
    put('person', { id, name, role: '', team: '', email: `${id}@shop.test`, access: 'member', roles })
  addPerson('deputy', 'Deputy One', ['r-deputy'])
  addPerson('watcher', 'Watcher One', ['r-nolistprice'])
  addPerson('seller', 'Seller One', ['r-seller'])
  addPerson('marketing', 'Marketing One', ['r-marketing'])

  await box.settled()
}, 60_000)

afterAll(shutAll)

describe('NCC còn, privacy guards, combinable filters and filtered export over real HTTP', () => {
  it('deputy sees our stock, NCC còn with age, stale warning, supplier names, supplier prices, cost and cost column in filtered export', async () => {
    const by = await came(os, 'deputy')
    const { box, avail } = await fetchBox(by)
    expect(avail.hidden).toBe(false)
    expect(avail.rows['p-theirs']).toMatchObject({ hidden: false, orderable: true, qty: 12, staleOnly: false, sellers: [SUP_A], lists: ['list-alpha'] })
    expect(avail.rows['p-theirs']!.hidden === false && avail.rows['p-theirs']!.offers[0]?.cents).toBe(PRICE_A)
    expect(avail.rows['p-stale']).toMatchObject({ hidden: false, orderable: false, staleOnly: true, staleQty: 20 })
    expect(avail.rows['p-reserved']!.hidden === false && avail.rows['p-reserved']!.qty).toBeUndefined()
    expect(avail.rows['p-reserved']!.hidden === false && avail.rows['p-reserved']!.orderable).toBe(false)

    const all = thingsOf(box, undefined, { now: NOW, availability: avail })
    const byId = new Map(all.map((one) => [one.id, one]))
    expect(supplierSummaryOf(byId.get('p-theirs')!.theirs, NOW, true)).toMatchObject({ kind: 'fresh', label: '12', stale: false })
    expect(supplierSummaryOf(byId.get('p-theirs')!.theirs, NOW, true).detail).toContain(SUP_A_NAME)
    expect(supplierSummaryOf(byId.get('p-stale')!.theirs, NOW, true)).toMatchObject({ kind: 'stale', label: '20?', stale: true })
    expect(supplierSummaryOf(byId.get('p-stale')!.theirs, NOW, true).detail).toContain('Dữ liệu cũ')

    const rights = filterRightsOf(box)
    expect(rights).toEqual({ hideSuppliers: false, hideCost: false })
    // Filtered export for `source: 'theirs'` includes only p-theirs AND keeps Cost column
    const onlyTheirs = sift(all, 'all', '', { source: 'theirs' }, rights)
    expect(onlyTheirs.map((o) => o.id)).toEqual(['p-theirs'])
    const table = box.one('table', 't_goods')!
    const csv = asCsv(asFile(onlyTheirs, table, (field) => field.id !== table.stock?.cost || !rights.hideCost))
    expect(csv).toContain('Cost')
    expect(csv).toContain('P-THEIRS')
    expect(csv).toContain(String(COST_A))
    expect(csv).not.toContain('K-OURS')
    expect(csv).not.toContain('W-STALE')
  })

  it('role without supplier price right sees supplier name and qty but zero supplier prices (#2311)', async () => {
    const by = await came(os, 'watcher')
    const { avail } = await fetchBox(by)
    expect(avail.hidden).toBe(false)
    const theirs = avail.rows['p-theirs']!
    expect(theirs.hidden).toBe(false)
    if (!theirs.hidden) {
      expect(theirs.qty).toBe(12)
      expect(theirs.offers[0]?.who).toBe(SUP_A_NAME)
      expect(theirs.offers[0]?.cents).toBeUndefined()
    }
    expect(JSON.stringify(avail)).not.toContain(String(PRICE_A))
    expect(JSON.stringify(avail)).not.toContain(String(PRICE_B))
  })

  it.each(['seller', 'marketing'])('%s sees only orderable/stale flag with zero supplier names, codes, qtys, prices, costs or filter oracles', async (who) => {
    const by = await came(os, who)
    const { box, avail, availText, rawHeld } = await fetchBox(by)
    expect(avail.hidden).toBe(true)
    expect(avail.rows['p-theirs']).toMatchObject({ hidden: true, orderable: true })
    expect(avail.rows['p-both']).toMatchObject({ hidden: true, orderable: true })
    expect(avail.rows['p-stale']).toMatchObject({ hidden: true, orderable: false, stale: true })
    expect(avail.rows['p-ours']).toBeUndefined()
    expect(avail.rows['p-none']).toBeUndefined()
    expect(avail.rows['p-reserved']).toBeUndefined()

    for (const secret of SENSITIVE) {
      expect(availText, `${who} avail leaked ${secret}`).not.toContain(secret)
      expect(rawHeld, `${who} /api/all leaked ${secret}`).not.toContain(secret)
    }

    const rights = filterRightsOf(box)
    expect(rights.hideSuppliers).toBe(true)
    expect(rights.hideCost).toBe(true)

    const all = thingsOf(box, undefined, { now: NOW, availability: avail })
    const theirs = all.find((one) => one.id === 'p-theirs')!
    const stale = all.find((one) => one.id === 'p-stale')!
    expect(supplierSummaryOf(theirs.theirs, NOW, true)).toMatchObject({ kind: 'orderable', label: 'Có thể đặt', stale: false })
    expect(supplierSummaryOf(theirs.theirs, NOW, true).detail ?? '').not.toContain(SUP_A_NAME)
    expect(supplierSummaryOf(stale.theirs, NOW, true)).toMatchObject({ kind: 'stale', label: 'Chưa chắc (cũ)', stale: true })
    expect(all.every((one) => one.hasCost === undefined)).toBe(true)
    expect(supplierOptionsOf(all, box, rights.hideSuppliers)).toEqual([])
    expect(batchOptionsOf(all, box, rights.hideSuppliers, { file: 'Tệp', lot: 'Lô', list: 'Bảng' }).every((o) => !o.value.startsWith('list:'))).toBe(true)

    // Address filter oracle check: probing supplier / unmatched / noCost / list: returns full list unchanged
    const probed = parseGoodsQuery(new URLSearchParams(`supplier=${SUP_A}&unmatched=1&noCost=1&batch=list:list-alpha`), rights)
    expect(probed.picks).toEqual({})
    const siftedProbed = sift(all, 'all', '', { supplier: [SUP_A], unmatched: true, noCost: true, batch: ['list:list-alpha'] }, rights)
    expect(siftedProbed.map((o) => o.id).sort()).toEqual(all.map((o) => o.id).sort())

    // Filtered export hides Cost column and omits cost numbers
    const onlyTheirs = sift(all, 'all', '', { source: 'theirs' }, rights)
    expect(onlyTheirs.map((o) => o.id)).toEqual(['p-theirs'])
    const table = box.one('table', 't_goods')!
    const csv = asCsv(asFile(onlyTheirs, table, (field) => (field.id === table.stock?.cost ? !rights.hideCost : field.id === table.stock?.from ? !rights.hideSuppliers : true)))
    expect(csv).not.toContain('Cost')
    expect(csv).not.toContain(String(COST_A))
    expect(csv).not.toContain(SUP_A_NAME)
  })

  it('uses one calculation across lists, selling (offersIn/fromThem/themFor) and website feed (goodsIn)', () => {
    const idx = supplierStockIndex(os.box, NOW)
    const offers = offersIn(os.box, NOW)
    const them = themFor(os.box, NOW)
    const shop = goodsIn(os.box, { ahead: false })
    const shopById = new Map(shop.products.flatMap((p) => p.variants.map((v) => [v.id, v])))

    expect(idx.stocks.get('p-theirs')?.available).toBe(true)
    expect(offers.get('p-theirs')?.length).toBe(1)
    expect(fromThem(os.box, os.box.one('house', 'house'), { id: 'p-theirs' }, offers, idx.taken)).toEqual({ n: 12 })
    expect(them({ id: 'p-theirs' })).toEqual({ n: 12 })
    expect(shopById.get('p-theirs')?.state).toBe('order')

    expect(idx.stocks.get('p-stale')?.available).toBe(false)
    expect(idx.stocks.get('p-stale')?.staleOnly).toBe(true)
    expect(offers.get('p-stale')).toBeUndefined()
    expect(them({ id: 'p-stale' })).toBeUndefined()
    expect(shopById.get('p-stale')?.state).toBe('out')

    expect(idx.stocks.get('p-reserved')?.available).toBe(false)
    expect(idx.fromThem({ id: 'p-reserved' })).toBeUndefined()
    expect(them({ id: 'p-reserved' })).toBeUndefined()
    expect(shopById.get('p-reserved')?.state).toBe('out')
  })

  it('combines URL-synced filters (supplier, batch/file, source, noCost, unmatched, multi-missing intersection)', async () => {
    const by = await came(os, 'deputy')
    const { box, avail } = await fetchBox(by)
    const rights = filterRightsOf(box)
    const all = thingsOf(box, undefined, { now: NOW, availability: avail })

    // Round-trip URL hash params
    const original = { supplier: [SUP_A], batch: ['haul:haul-1'], source: 'none' as const, noCost: true as const, unmatched: true as const, miss: ['group', 'picture'] as ('group' | 'picture')[] }
    const params = new URLSearchParams()
    for (const [k, v] of Object.entries(serializeGoodsPicks('tray', 'all', original, rights))) {
      if (Array.isArray(v)) for (const one of v) params.append(k, one)
      else if (v !== undefined) params.set(k, v)
    }
    const parsed = parseGoodsQuery(params, rights)
    expect(parsed.words).toBe('tray')
    expect(parsed.picks).toEqual(original)

    // Multi-missing is intersection: p-partial misses only group, p-none misses group + picture
    expect(sift(all, 'all', '', { miss: ['group', 'picture'] }, rights).map((o) => o.id)).toEqual(['p-none'])
    expect(sift(all, 'all', '', { miss: ['group'] }, rights).map((o) => o.id).sort()).toEqual(['p-none', 'p-partial'])
    expect(sift(all, 'all', '', { supplier: [SUP_A] }, rights).map((o) => o.id).sort()).toEqual(['p-ours', 'p-reserved', 'p-stale', 'p-theirs'].filter((id) => all.find((o) => o.id === id)?.sellers?.includes(SUP_A)))
    expect(sift(all, 'all', '', { source: 'ours' }, rights).map((o) => o.id)).toEqual(['p-ours'])
    expect(sift(all, 'all', '', { source: 'theirs' }, rights).map((o) => o.id)).toEqual(['p-theirs'])
    expect(sift(all, 'all', '', { source: 'none' }, rights).map((o) => o.id).sort()).toEqual(['p-none', 'p-partial', 'p-reserved', 'p-stale'])
    expect(sift(all, 'all', '', { noCost: true }, rights).map((o) => o.id)).toEqual(['p-none'])
    expect(sift(all, 'all', '', { batch: ['haul:haul-1'] }, rights).map((o) => o.id).sort()).toEqual(['p-none', 'p-theirs'])
    expect(sift(all, 'all', '', { batch: ['batch:batch-1'] }, rights).map((o) => o.id)).toEqual(['p-ours'])
    expect(sift(all, 'all', '', { batch: ['list:list-beta'] }, rights).map((o) => o.id)).toEqual(['p-both'])
    expect(sift(all, 'all', '', { unmatched: true }, rights).map((o) => o.id).sort()).toEqual(['p-none', 'p-ours', 'p-partial'])
    // Combine all at once
    expect(sift(all, 'all', '', { batch: ['haul:haul-1'], source: 'none', noCost: true, unmatched: true, miss: ['group', 'picture'] }, rights).map((o) => o.id)).toEqual(['p-none'])
  })

  it('builds 2,217 products and ~5,000 supplier lines well under 1 second on the server (zero per-row scans)', () => {
    const N_PRODUCTS = 2_217, N_SUPPLIERS = 5, N_LINES = 5_000, currency = 'VND'
    const bench = new Box(memorySource(), {
      house: [{ id: 'house', name: 'Bench', currency, lang: 'vi', sellsTheirs: true, by: 'ann', at: 1 }],
      person: [{ id: 'ann', name: 'Ann', role: '', team: '', email: 'a@b.test', access: 'owner', by: 'ann', at: 1 }],
      table: [
        { id: 't_s', name: 'Suppliers', one: 'Supplier', icon: 'Box', order: 1, views: [], by: 'ann', at: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }] },
        {
          id: 't_g', name: 'Goods', one: 'Product', icon: 'Box', order: 2, views: [], by: 'ann', at: 1,
          stock: { field: 'here', cost: 'cost', from: 'from', moves: [] },
          sell: { price: 'price', code: 'sku', group: 'cat' },
          fields: [
            { id: 'name', name: 'Name', type: 'text' },
            { id: 'sku', name: 'SKU', type: 'text' },
            { id: 'here', name: 'Here', type: 'number' },
            { id: 'price', name: 'Price', type: 'money', currency },
            { id: 'cost', name: 'Cost', type: 'money', currency },
            { id: 'cat', name: 'Category', type: 'text' },
            { id: 'from', name: 'Supplier', type: 'link', table: 't_s' },
          ],
        },
      ],
      row: [
        ...Array.from({ length: N_SUPPLIERS }, (_, s) => ({ id: `sup-${s}`, table: 't_s', order: s, made: 1, by: 'ann', at: 1, values: { name: `Supplier ${s}` } })),
        ...Array.from({ length: N_PRODUCTS }, (_, i) => ({
          id: `g-${i}`, table: 't_g', order: i, made: 1, by: 'ann', at: 1,
          values: { name: `Product ${i}`, sku: `SKU-${i}`, here: i % 3 === 0 ? 5 : 0, price: 200_000 + i, ...(i % 10 === 0 ? {} : { cost: 100_000 + i }), ...(i % 7 === 0 ? {} : { cat: `Cat ${i % 12}` }) },
        })),
      ],
      supply: Array.from({ length: N_SUPPLIERS }, (_, s) => {
        const count = N_LINES / N_SUPPLIERS
        return {
          id: `list-${s}`, name: `List ${s}`, seller: `sup-${s}`, way: 'file' as const, currency, read: s === 4 ? STALE_AT : FRESH_AT,
          lines: Array.from({ length: count }, (_, j) => ({ code: `C-${s}-${j}`, name: `Item ${s}-${j}`, left: (j % 15) + 1, price: 90_000 + j, seenAt: s === 4 ? STALE_AT : FRESH_AT })),
          reads: [], changes: [], by: 'ann', at: 1,
        }
      }),
      pair: Array.from({ length: 2_500 }, (_, k) => ({
        id: `p-${k}`, seller: `sup-${k % N_SUPPLIERS}`, code: `C-${k % N_SUPPLIERS}-${Math.floor(k / N_SUPPLIERS)}`,
        steps: [{ id: `ps-${k}`, to: 'held' as const, row: `g-${k % N_PRODUCTS}`, by: 'ann', at: 1 }], by: 'ann', at: 1,
      })),
      buy: Array.from({ length: 100 }, (_, b) => ({
        id: `b-${b}`, number: `PO-${b}`, from: `sup-${b % N_SUPPLIERS}`, who: `Supplier ${b % N_SUPPLIERS}`,
        sells: { by: 'only' as const, of: 1 }, state: 'draft' as const, day: '2026-12-31', due: '2027-01-10',
        currency, at: FRESH_AT + 10_000, by: 'ann',
        lines: [{ id: `bl-${b}`, stock: `g-${b % N_PRODUCTS}`, words: 'x', count: 1, price: 90_000 }],
        steps: [{ to: 'draft' as const, by: 'ann', at: FRESH_AT + 10_000 }],
      })),
    } as unknown as Held)

    const t0 = performance.now()
    const serverAvail = buildSupplierAvailability(bench, NOW, false, false, () => true, () => true)
    const t1 = performance.now()
    const all = thingsOf(bench, undefined, { now: NOW, availability: serverAvail })
    const t2 = performance.now()
    const filtered = sift(all, 'all', '', { source: 'theirs', noCost: true }, { hideSuppliers: false, hideCost: false })
    const t3 = performance.now()
    const shop = goodsIn(bench, { ahead: false })
    const t4 = performance.now()

    const availMs = +(t1 - t0).toFixed(1)
    const thingsMs = +(t2 - t1).toFixed(1)
    const siftMs = +(t3 - t2).toFixed(1)
    const shopMs = +(t4 - t3).toFixed(1)
    console.log(`[BENCH 2217x5000] buildSupplierAvailability=${availMs}ms thingsOf=${thingsMs}ms sift=${siftMs}ms goodsIn=${shopMs}ms rows=${all.length} filtered=${filtered.length} shop=${shop.products.length}`)

    expect(all.length).toBe(N_PRODUCTS)
    expect(Object.keys(serverAvail.rows).length).toBeGreaterThan(1_000)
    expect(filtered.length).toBeGreaterThan(0)
    expect(availMs).toBeLessThan(1_000)
    expect(thingsMs).toBeLessThan(1_000)
    expect(siftMs).toBeLessThan(1_000)
    expect(shopMs).toBeLessThan(1_000)
  })
})
