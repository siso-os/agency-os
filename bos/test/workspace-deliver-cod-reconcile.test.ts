// Comprehensive tests for Carrier COD Reconciliation & Return-to-Warehouse Discrepancy Tracking (`deliver/cod-reconcile.ts`):
//   1. Pure exact-integer / BigInt reconciliation engine, CSV parsing, overdue thresholds, idempotent replay guard, carrier rollups.
//   2. Real HTTP server routes (`/modules/deliver/cod-reconcile*`), strict 403 RBAC walls, audit history, and zero cost/PII leakage.
//   3. Bilingual (EN + VI) UI rendering & role-gated interactive workflows inside the Deliveries screen.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { newId, type Carrier, type Held, type Order, type Parcel, type Person, type Role, type Transit } from '../workspace/src/base/model.ts'
import {
  canConfirmReturn,
  canViewCodReconcile,
  canWriteCodReconcile,
  parseCodPayoutCsv,
  parseExactMinor,
  planCodBatchImport,
  planConfirmReturnReceipt,
  planRecordCodDispute,
  reconcileCodAndReturns,
  reconcilePayoutBatch,
  validatePayoutRows,
  type CodReconcileSummary,
} from '../workspace/src/deliver/cod-reconcile.ts'
import { CodReconcilePage } from '../workspace/src/deliver/reconcile.tsx'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { FULL, OWNLY, READ } from '../workspace/src/roles/things.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

await vi.hoisted(async () => {
  const { builtinEnvironments } = await import('vitest/runtime')
  await builtinEnvironments.jsdom.setup(globalThis, {})
})
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const AT = 'http://shop.example.com'
const TODAY = '2027-03-10'
const NOW = Date.parse(`${TODAY}T10:00:00Z`)

const CARRIERS: Carrier[] = [
  { id: 'own', name: '', by: 'own', days: 1 },
  { id: 'fastship', name: 'FastShip Express', by: 'hand', days: 5 },
  { id: 'metro', name: 'Metro Parcel', by: 'hand', days: 7 },
]

const folders: string[] = []
const servers: Served[] = []
const cleanups: (() => unknown)[] = []

afterEach(async () => {
  for (const fn of cleanups.splice(0).reverse()) await fn()
  for (const srv of servers.splice(0)) await srv.close().catch(() => {})
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true })
  vi.useRealTimers()
  setLocale('en')
})

const makePerson = (id: string, name: string, access: Person['access'] = 'member', roles?: string[]): Person => ({
  id,
  name,
  role: '',
  team: 'Ops',
  email: `${id}@example.com`,
  access,
  ...(roles ? { roles } : {}),
})

const ROLES: Role[] = [
  {
    id: 'role-deputy',
    name: 'Deputy',
    icon: 'Compass',
    order: 1,
    deputy: true,
    opens: ['orders', 'deliver', 'money', 'cash'],
    parts: { orders: FULL, bills: FULL },
    tables: {},
    by: 'owner1',
    at: 1,
  },
  {
    id: 'role-finance',
    name: 'Finance',
    icon: 'Calculator',
    order: 2,
    opens: ['orders', 'deliver', 'money', 'cash'],
    parts: { orders: READ, bills: FULL },
    tables: {},
    by: 'owner1',
    at: 1,
  },
  {
    id: 'role-warehouse',
    name: 'Warehouse',
    icon: 'Warehouse',
    order: 3,
    opens: ['orders', 'deliver'],
    parts: { orders: { sees: 'all', change: true } },
    tables: {},
    by: 'owner1',
    at: 1,
  },
  {
    id: 'role-seller',
    name: 'Sales',
    icon: 'Handshake',
    order: 4,
    opens: ['orders'],
    parts: { orders: OWNLY, customers: OWNLY },
    tables: {},
    by: 'owner1',
    at: 1,
  },
  {
    id: 'role-viewer',
    name: 'Viewer',
    icon: 'BookOpen',
    order: 5,
    opens: ['money'],
    parts: { bills: READ },
    tables: {},
    by: 'owner1',
    at: 1,
  },
]

function buildSeed(currency = 'VND', lang: 'en' | 'vi' = 'en', codOverdueDays?: number): Held {
  const base = bare({ name: 'Example Shop', currency, lang }, { id: 'owner1', name: 'An Owner' })
  const people: Person[] = [
    makePerson('owner1', 'An Owner', 'owner'),
    makePerson('deputy1', 'Binh Deputy', 'member', ['role-deputy']),
    makePerson('fin1', 'Chi Finance', 'member', ['role-finance']),
    makePerson('wh1', 'Dung Warehouse', 'member', ['role-warehouse']),
    makePerson('sell1', 'Minh Seller', 'member', ['role-seller']),
    makePerson('view1', 'Linh Viewer', 'member', ['role-viewer']),
  ]

  const mkOrder = (id: string, num: string, price: number): Order => ({
    id,
    number: num,
    who: 'Customer Synthetic',
    place: '123 Test Ave, Example City',
    currency,
    state: 'over',
    lines: [newLine({ id: `ln-${id}`, words: 'Ceramic Mug', count: 1, price })],
    steps: [{ id: `os-${id}`, to: 'over', by: 'owner1', at: Date.parse('2027-03-01T08:00:00Z') }],
    by: 'owner1',
    at: Date.parse('2027-03-01T08:00:00Z'),
  })

  const orders: Order[] = [
    mkOrder('ord-1', 'SO-1001', 450_000),
    mkOrder('ord-2', 'SO-1002', 620_000),
    mkOrder('ord-3', 'SO-1003', 310_000),
    mkOrder('ord-4', 'SO-1004', 500_000),
    mkOrder('ord-5', 'SO-1005', 280_000),
    mkOrder('ord-6', 'SO-1006', 195_000),
    mkOrder('ord-7', 'SO-1007', 740_000),
  ]

  const mkParcel = (part: Partial<Parcel> & { id: string; order: string; number: string; carrier: string; code: string; cod: number; state: Parcel['state']; deliveredOn?: string; backOn?: string; failedWhy?: string }): Parcel => {
    const steps: Parcel['steps'] = [
      { id: `st-${part.id}-1`, to: 'made', on: '2027-03-01', from: 'hand', by: 'owner1', at: Date.parse('2027-03-01T09:00:00Z') },
      { id: `st-${part.id}-2`, to: 'taken', on: '2027-03-02', from: 'hand', by: 'owner1', at: Date.parse('2027-03-02T09:00:00Z') },
    ]
    if (part.state === 'over' && part.deliveredOn) {
      steps.push({ id: `st-${part.id}-3`, to: 'over', on: part.deliveredOn, from: 'carrier', by: 'owner1', at: Date.parse(`${part.deliveredOn}T10:00:00Z`) })
    }
    if (part.state === 'back') {
      const on = part.backOn ?? '2027-03-05'
      steps.push({ id: `st-${part.id}-3`, to: 'back', on, from: 'carrier', by: 'owner1', at: Date.parse(`${on}T10:00:00Z`) })
    }
    if (part.state === 'out' && part.failedWhy) {
      steps.push({ id: `st-${part.id}-3`, to: 'out', on: '2027-03-06', from: 'carrier', by: 'owner1', at: Date.parse('2027-03-06T10:00:00Z'), why: part.failedWhy })
    }
    return {
      id: part.id,
      order: part.order,
      number: part.number,
      carrier: part.carrier,
      code: part.code,
      state: part.state,
      steps,
      to: { name: 'Customer Synthetic', phone: '0900000099', place: '123 Test Ave, Example City' },
      cod: part.cod,
      currency,
      ...(part.fee !== undefined ? { fee: part.fee } : {}),
      ...(part.got ? { got: part.got } : {}),
      by: 'owner1',
      at: Date.parse('2027-03-01T09:00:00Z'),
    }
  }

  const parcels: Parcel[] = [
    // TRK-001: delivered 2027-03-05 (5 days ago -> overdue > 3 days before payout)
    mkParcel({ id: 'pcl-1', order: 'ord-1', number: 'SO-1001-1', carrier: 'fastship', code: 'TRK-001', cod: 450_000, fee: 25_000, state: 'over', deliveredOn: '2027-03-05' }),
    // TRK-002: delivered 2027-03-05 (short remit test)
    mkParcel({ id: 'pcl-2', order: 'ord-2', number: 'SO-1002-1', carrier: 'fastship', code: 'TRK-002', cod: 620_000, fee: 30_000, state: 'over', deliveredOn: '2027-03-05' }),
    // TRK-003: delivered 2027-03-04 (over remit test)
    mkParcel({ id: 'pcl-3', order: 'ord-3', number: 'SO-1003-1', carrier: 'metro', code: 'TRK-003', cod: 310_000, fee: 22_000, state: 'over', deliveredOn: '2027-03-04' }),
    // TRK-004: delivered 2027-03-07 (exactly 3 days ago -> NOT overdue at threshold 3, overdue at threshold 2)
    mkParcel({ id: 'pcl-4', order: 'ord-4', number: 'SO-1004-1', carrier: 'fastship', code: 'TRK-004', cod: 500_000, state: 'over', deliveredOn: '2027-03-07' }),
    // TRK-005: returned by carrier, NOT yet confirmed at warehouse -> return_missing
    mkParcel({ id: 'pcl-5', order: 'ord-5', number: 'SO-1005-1', carrier: 'fastship', code: 'TRK-005', cod: 280_000, state: 'back', backOn: '2027-03-06' }),
    // TRK-006: returned & already confirmed at warehouse -> return_received
    mkParcel({
      id: 'pcl-6',
      order: 'ord-6',
      number: 'SO-1006-1',
      carrier: 'metro',
      code: 'TRK-006',
      cod: 195_000,
      state: 'back',
      backOn: '2027-03-05',
      got: { how: 'whole', then: 'shelf', by: 'wh1', at: Date.parse('2027-03-07T11:00:00Z') },
    }),
    // TRK-007: failed delivery step on carrier -> return_missing
    mkParcel({ id: 'pcl-7', order: 'ord-7', number: 'SO-1007-1', carrier: 'metro', code: 'TRK-007', cod: 740_000, state: 'out', failedWhy: 'failed_delivery: buyer unreachable' }),
  ]

  const transits: Transit[] = [
    { id: 'tr-5', how: 'carrier', cents: 280_000, currency, order: 'ord-5', holder: 'FastShip Express', code: 'TRK-005', on: '2027-03-02', by: 'owner1', at: Date.parse('2027-03-02T09:00:00Z') },
    { id: 'tr-7', how: 'carrier', cents: 740_000, currency, order: 'ord-7', holder: 'Metro Parcel', code: 'TRK-007', on: '2027-03-02', by: 'owner1', at: Date.parse('2027-03-02T09:00:00Z') },
  ]

  return {
    ...base,
    house: base.house!.map((h) => ({
      ...h,
      carriers: CARRIERS,
      ...(codOverdueDays !== undefined ? { codOverdueDays } : {}),
    })),
    person: people,
    role: ROLES,
    order: orders,
    parcel: parcels,
    transit: transits,
  }
}

class TestClient {
  cookie = ''
  readonly os: Served
  constructor(os: Served) {
    this.os = os
  }
  async ask(method: string, path: string, body?: unknown): Promise<Response> {
    const res = await this.os.fetch(new Request(AT + path, {
      method,
      headers: {
        ...(method === 'GET' ? {} : { origin: AT }),
        ...(this.cookie ? { cookie: this.cookie } : {}),
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    }), '127.0.0.1')
    const set = res.headers.get('set-cookie')
    if (set) this.cookie = set.split(';')[0]!
    return res
  }
  async login(who: string) {
    const link = (await this.os.link(who)).split('/').at(-1)
    expect((await this.ask('POST', '/api/door', { link })).status).toBe(200)
  }
}

async function startServer(seed: Held = buildSeed()) {
  const dir = mkdtempSync(join(tmpdir(), 'os-cod-rec-'))
  folders.push(dir)
  const os = await serve({ keep: sqliteKeep(dir), first: () => seed, address: AT })
  servers.push(os)
  return os
}

describe('pure integer-money COD & return reconciliation core', () => {
  it('enforces exact BigInt integer minor units and rejects floats, NaN, and negatives', () => {
    expect(parseExactMinor(450_000)).toBe(450_000n)
    expect(parseExactMinor('12500000000')).toBe(12_500_000_000n)
    expect(parseExactMinor(0n)).toBe(0n)
    expect(parseExactMinor(12.34)).toBeNull()
    expect(parseExactMinor('12.34')).toBeNull()
    expect(parseExactMinor(Number.NaN)).toBeNull()
    expect(parseExactMinor(Number.POSITIVE_INFINITY)).toBeNull()
    expect(parseExactMinor(-100)).toBeNull()
    expect(parseExactMinor(-100, { allowNegative: true })).toBe(-100n)
  })

  it('classifies overdue COD (configurable threshold), pending COD, return_missing, and return_received', () => {
    const box = new Box(memorySource(), buildSeed('VND', 'en'))
    box.me = 'owner1'

    const summaryDefault = reconcileCodAndReturns(box, { today: TODAY }, NOW)
    const byTrack = new Map(summaryDefault.items.map((i) => [i.trackingCode, i]))

    expect(summaryDefault.overdueDays).toBe(3)
    expect(byTrack.get('TRK-001')).toMatchObject({ state: 'overdue_cod', expectedMinor: 450_000, remittedMinor: 0, deltaMinor: -450_000, daysSinceDelivered: 5 })
    expect(byTrack.get('TRK-004')).toMatchObject({ state: 'pending_cod', expectedMinor: 500_000, remittedMinor: 0, deltaMinor: 0, daysSinceDelivered: 3 })
    expect(byTrack.get('TRK-005')).toMatchObject({ state: 'return_missing', expectedMinor: 0 })
    expect(byTrack.get('TRK-005')?.returnConfirmedAt).toBeUndefined()
    expect(byTrack.get('TRK-006')).toMatchObject({ state: 'return_received', returnCondition: 'good', returnConfirmedBy: 'wh1' })
    expect(byTrack.get('TRK-006')?.returnConfirmedAt).toBe(Date.parse('2027-03-07T11:00:00Z'))
    expect(byTrack.get('TRK-007')).toMatchObject({ state: 'return_missing' })

    // Override threshold to 2 days -> TRK-004 (delivered 3 days ago) flips to overdue_cod
    const summaryStrict = reconcileCodAndReturns(box, { today: TODAY, overdueDays: 2 }, NOW)
    expect(summaryStrict.items.find((i) => i.trackingCode === 'TRK-004')?.state).toBe('overdue_cod')
    expect(summaryStrict.totals.outstandingOverdueMinor).toBe(450_000 + 620_000 + 310_000 + 500_000)

    // House-level configured threshold (codOverdueDays: 6) -> 5-day parcels stay pending_cod
    const boxHouseCfg = new Box(memorySource(), buildSeed('VND', 'en', 6))
    const summaryHouse = reconcileCodAndReturns(boxHouseCfg, { today: TODAY }, NOW)
    expect(summaryHouse.overdueDays).toBe(6)
    expect(summaryHouse.items.find((i) => i.trackingCode === 'TRK-001')?.state).toBe('pending_cod')
    expect(summaryHouse.items.find((i) => i.trackingCode === 'TRK-003')?.state).toBe('pending_cod')
  })

  it('reconciles matched, short_remit (with fee overcharge), over_remit, unknown_tracking, and duplicate_batch idempotently', () => {
    const box = new Box(memorySource(), buildSeed('VND', 'en'))
    box.me = 'owner1'

    const parsed = validatePayoutRows(
      [
        { carrier: 'fastship', trackingCode: 'TRK-001', remittedMinor: 450_000, shippingFeeMinor: 25_000, returnFeeMinor: 0, settledAt: '2027-03-08', batchRef: 'COD-TEST-1' },
        { carrier: 'fastship', trackingCode: 'TRK-002', remittedMinor: 585_000, shippingFeeMinor: 45_000, returnFeeMinor: 0, settledAt: '2027-03-08', batchRef: 'COD-TEST-1' },
        { carrier: 'metro', trackingCode: 'TRK-003', remittedMinor: 325_000, shippingFeeMinor: 22_000, returnFeeMinor: 0, settledAt: '2027-03-08', batchRef: 'COD-TEST-1' },
        { carrier: 'fastship', trackingCode: 'TRK-UNKNOWN-9', remittedMinor: 100_000, shippingFeeMinor: 0, returnFeeMinor: 0, settledAt: '2027-03-08', batchRef: 'COD-TEST-1' },
        // Intra-batch duplicate row for TRK-001 -> must be classified duplicate_batch and NEVER double-counted
        { carrier: 'fastship', trackingCode: 'TRK-001', remittedMinor: 450_000, shippingFeeMinor: 25_000, returnFeeMinor: 0, settledAt: '2027-03-08', batchRef: 'COD-TEST-1' },
      ],
      { today: TODAY },
    )
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return

    const first = reconcilePayoutBatch(box, parsed.rows, { by: 'fin1', at: NOW })
    expect(first.duplicateCount).toBe(1)
    expect(first.counts).toMatchObject({ matched: 1, short_remit: 1, over_remit: 1, unknown_tracking: 1, duplicate_batch: 1 })
    expect(first.lines[0]).toMatchObject({ trackingCode: 'TRK-001', state: 'matched', deltaMinor: 0 })
    expect(first.lines[1]).toMatchObject({ trackingCode: 'TRK-002', state: 'short_remit', deltaMinor: -35_000, feeDeltaMinor: 15_000, why: 'carrier_fee_overcharge' })
    expect(first.lines[2]).toMatchObject({ trackingCode: 'TRK-003', state: 'over_remit', deltaMinor: 15_000 })
    expect(first.lines[3]).toMatchObject({ trackingCode: 'TRK-UNKNOWN-9', state: 'unknown_tracking', deltaMinor: 100_000 })
    expect(first.lines[4]).toMatchObject({ trackingCode: 'TRK-001', state: 'duplicate_batch', deltaMinor: 0 })
    // Remitted total MUST exclude duplicate_batch line!
    expect(first.batch.remittedTotalMinor).toBe(450_000 + 585_000 + 325_000 + 100_000)

    // Persist batch and verify full replay is 100% idempotent
    box.put('codBatch', first.batch)
    const replay = reconcilePayoutBatch(box, parsed.rows.slice(0, 3), { by: 'fin1', at: NOW + 1000 })
    expect(replay.allDuplicates).toBe(true)
    expect(replay.duplicateCount).toBe(3)
    expect(replay.batch.remittedTotalMinor).toBe(0)

    // Check per-carrier rollup sums
    const summary = reconcileCodAndReturns(box, { today: TODAY }, NOW)
    const fastship = summary.byCarrier.find((c) => c.carrier === 'fastship')!
    const metro = summary.byCarrier.find((c) => c.carrier === 'metro')!
    expect(fastship).toMatchObject({
      totalExpectedMinor: 450_000 + 620_000 + 500_000,
      totalRemittedMinor: 450_000 + 585_000 + 100_000,
      netDiscrepancyDeltaMinor: -35_000 + 100_000,
      pendingReturnsCount: 1,
      receivedReturnsCount: 0,
    })
    expect(metro).toMatchObject({
      totalExpectedMinor: 310_000,
      totalRemittedMinor: 325_000,
      netDiscrepancyDeltaMinor: 15_000,
      pendingReturnsCount: 1,
      receivedReturnsCount: 1,
    })
  })

  it('parses carrier payout CSV with English and Vietnamese headers and rejects float/future rows', () => {
    const csv = [
      'Đơn vị;Mã vận đơn;Tiền thu hộ;Phí giao;Phí hoàn;Ngày đối soát;Mã phiên',
      'fastship;TRK-001;450000;25000;0;2027-03-08;COD-CSV-1',
      'metro;TRK-003;310000;22000;0;2027-03-08;COD-CSV-1',
    ].join('\n')
    const ok = parseCodPayoutCsv(csv, { today: TODAY })
    expect(ok.ok).toBe(true)
    if (ok.ok) {
      expect(ok.rows).toHaveLength(2)
      expect(ok.rows[0]).toMatchObject({ carrier: 'fastship', trackingCode: 'TRK-001', remittedMinor: 450_000n, shippingFeeMinor: 25_000n, batchRef: 'COD-CSV-1' })
    }

    const badFloat = parseCodPayoutCsv('carrier,trackingCode,remittedMinor,settledAt,batchRef\nfastship,TRK-001,450.5,2027-03-08,B-1', { today: TODAY })
    expect(badFloat).toMatchObject({ ok: false, error: 'invalid_remitted_minor' })

    const badFuture = parseCodPayoutCsv('carrier,trackingCode,remittedMinor,settledAt,batchRef\nfastship,TRK-001,450000,2027-03-15,B-1', { today: TODAY })
    expect(badFuture).toMatchObject({ ok: false, error: 'invalid_settled_at' })
  })

  it('enforces exact RBAC matrix across owner, deputy, finance, warehouse, seller, and viewer', () => {
    const box = new Box(memorySource(), buildSeed('VND', 'en'))
    const byId = (id: string) => box.one('person', id)

    expect([canViewCodReconcile(box, byId('owner1')), canWriteCodReconcile(box, byId('owner1')), canConfirmReturn(box, byId('owner1'))]).toEqual([true, true, true])
    expect([canViewCodReconcile(box, byId('deputy1')), canWriteCodReconcile(box, byId('deputy1')), canConfirmReturn(box, byId('deputy1'))]).toEqual([true, true, true])
    expect([canViewCodReconcile(box, byId('fin1')), canWriteCodReconcile(box, byId('fin1')), canConfirmReturn(box, byId('fin1'))]).toEqual([true, true, false])
    expect([canViewCodReconcile(box, byId('wh1')), canWriteCodReconcile(box, byId('wh1')), canConfirmReturn(box, byId('wh1'))]).toEqual([true, false, true])
    expect([canViewCodReconcile(box, byId('sell1')), canWriteCodReconcile(box, byId('sell1')), canConfirmReturn(box, byId('sell1'))]).toEqual([false, false, false])
    expect([canViewCodReconcile(box, byId('view1')), canWriteCodReconcile(box, byId('view1')), canConfirmReturn(box, byId('view1'))]).toEqual([false, false, false])
  })
})

describe('server HTTP API, strict 403 RBAC walls, audit trail & zero PII/cost leakage', () => {
  it('enforces 403 walls on every endpoint for unauthorized roles and succeeds for authorized roles', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW })
    const os = await startServer(buildSeed('VND', 'en'))

    const owner = new TestClient(os); await owner.login('owner1')
    const deputy = new TestClient(os); await deputy.login('deputy1')
    const finance = new TestClient(os); await finance.login('fin1')
    const warehouse = new TestClient(os); await warehouse.login('wh1')
    const seller = new TestClient(os); await seller.login('sell1')
    const viewer = new TestClient(os); await viewer.login('view1')

    const importBody = {
      rows: [
        { carrier: 'fastship', trackingCode: 'TRK-001', remittedMinor: 450_000, shippingFeeMinor: 25_000, returnFeeMinor: 0, settledAt: '2027-03-08', batchRef: 'COD-SRV-1' },
        { carrier: 'fastship', trackingCode: 'TRK-002', remittedMinor: 600_000, shippingFeeMinor: 30_000, returnFeeMinor: 0, settledAt: '2027-03-08', batchRef: 'COD-SRV-1' },
      ],
    }

    // Sellers & viewers get 403 on ALL endpoints
    for (const denied of [seller, viewer]) {
      expect((await denied.ask('GET', '/api/modules/deliver/cod-reconcile')).status).toBe(403)
      expect((await denied.ask('POST', '/api/modules/deliver/cod-reconcile/import', importBody)).status).toBe(403)
      expect((await denied.ask('POST', '/api/modules/deliver/cod-reconcile/return', { parcelId: 'pcl-5', condition: 'good' })).status).toBe(403)
      expect((await denied.ask('POST', '/api/modules/deliver/cod-reconcile/dispute', { parcelId: 'pcl-1', status: 'disputed', reason: 'Shortfall check' })).status).toBe(403)
    }

    // Warehouse gets 403 on COD import & dispute, but succeeds on return confirmation
    expect((await warehouse.ask('POST', '/api/modules/deliver/cod-reconcile/import', importBody)).status).toBe(403)
    expect((await warehouse.ask('POST', '/api/modules/deliver/cod-reconcile/dispute', { parcelId: 'pcl-1', status: 'disputed', reason: 'Checking' })).status).toBe(403)

    // Finance gets 403 on warehouse physical return check-in
    expect((await finance.ask('POST', '/api/modules/deliver/cod-reconcile/return', { parcelId: 'pcl-5', condition: 'good' })).status).toBe(403)

    // Finance preview mode: returns classification without writing any batch
    const prevRes = await finance.ask('POST', '/api/modules/deliver/cod-reconcile/import', { ...importBody, preview: true })
    expect(prevRes.status).toBe(200)
    const prevJson = (await prevRes.json()) as { ok: boolean; preview: boolean; counts: Record<string, number> }
    expect(prevJson).toMatchObject({ ok: true, preview: true, counts: { matched: 1, short_remit: 1 } })
    expect(os.box.all('codBatch')).toHaveLength(0)

    // Finance applies batch -> persisted & audited
    const applyRes = await finance.ask('POST', '/api/modules/deliver/cod-reconcile/import', importBody)
    expect(applyRes.status).toBe(200)
    const applyJson = (await applyRes.json()) as { ok: boolean; duplicate: boolean; batch: { id: string; by: string } }
    expect(applyJson).toMatchObject({ ok: true, duplicate: false, batch: { by: 'fin1' } })
    expect(os.box.all('codBatch')).toHaveLength(1)

    // Idempotent replay of the exact same batch -> zero duplicate writes, zero double-count
    const replayRes = await finance.ask('POST', '/api/modules/deliver/cod-reconcile/import', importBody)
    expect(replayRes.status).toBe(200)
    expect(await replayRes.json()).toMatchObject({ ok: true, idempotent: true, duplicate: true, duplicateCount: 2 })
    expect(os.box.all('codBatch')).toHaveLength(1)

    // Warehouse confirms damaged return -> requires note first (400), then succeeds with audit metadata
    expect((await warehouse.ask('POST', '/api/modules/deliver/cod-reconcile/return', { parcelId: 'pcl-5', condition: 'damaged' })).status).toBe(400)
    const retRes = await warehouse.ask('POST', '/api/modules/deliver/cod-reconcile/return', {
      parcelId: 'pcl-5',
      condition: 'damaged',
      note: 'Outer box crushed in transit',
    })
    expect(retRes.status).toBe(200)
    expect(await retRes.json()).toMatchObject({
      ok: true,
      parcelId: 'pcl-5',
      state: 'return_received',
      returnConfirmedBy: 'wh1',
      condition: 'damaged',
      note: 'Outer box crushed in transit',
    })
    // Warehouse return check-in is recorded on parcel.got; duplicate return confirmation returns 409
    expect(os.box.one('parcel', 'pcl-5')?.got).toMatchObject({ how: 'broken', why: 'Outer box crushed in transit', by: 'wh1' })
    expect((await warehouse.ask('POST', '/api/modules/deliver/cod-reconcile/return', { parcelId: 'pcl-5', condition: 'good' })).status).toBe(409)

    // Deputy confirms failed-delivery parcel (pcl-7 in state 'out' with failed_delivery step) and closes its carrier transit
    const retFailedRes = await deputy.ask('POST', '/api/modules/deliver/cod-reconcile/return', {
      trackingCode: 'TRK-007',
      condition: 'missing_items',
      note: '1 unit missing from returned parcel',
    })
    expect(retFailedRes.status).toBe(200)
    expect(os.box.one('parcel', 'pcl-7')?.state).toBe('back')
    expect(os.box.one('parcel', 'pcl-7')?.got?.how).toBe('short')
    expect(os.box.one('transit', 'tr-7')?.off).toBeTruthy()

    // Finance records dispute on short_remit parcel TRK-002, then Owner resolves it -> append-only audit trail
    expect((await finance.ask('POST', '/api/modules/deliver/cod-reconcile/dispute', { parcelId: 'pcl-1', status: 'disputed', reason: 'Already matched' })).status).toBe(409)
    const dispRes = await finance.ask('POST', '/api/modules/deliver/cod-reconcile/dispute', {
      parcelId: 'pcl-2',
      status: 'disputed',
      reason: 'Carrier deducted 20,000 extra fee without agreement',
    })
    expect(dispRes.status).toBe(200)
    const resvRes = await owner.ask('POST', '/api/modules/deliver/cod-reconcile/dispute', {
      parcelId: 'pcl-2',
      status: 'resolved',
      reason: 'Carrier credited 20,000 back on statement',
    })
    expect(resvRes.status).toBe(200)
    const resvJson = (await resvRes.json()) as { ok: boolean; dispute: { status: string; history: { status: string; by: string }[] } }
    expect(resvJson.dispute.status).toBe('resolved')
    expect(resvJson.dispute.history).toMatchObject([
      { status: 'disputed', by: 'fin1' },
      { status: 'resolved', by: 'owner1' },
    ])

    // GET summary with filters & zero PII / cost leakage verification
    const getRes = await finance.ask('GET', `/api/modules/deliver/cod-reconcile?carrier=fastship&today=${TODAY}`)
    expect(getRes.status).toBe(200)
    const rawText = await getRes.text()
    const summary = JSON.parse(rawText) as CodReconcileSummary
    expect(summary.items.every((i) => i.carrier === 'fastship')).toBe(true)
    expect(summary.items.find((i) => i.trackingCode === 'TRK-002')?.dispute?.status).toBe('resolved')
    expect(summary.items.find((i) => i.trackingCode === 'TRK-005')?.state).toBe('return_received')
    // Zero customer phone, street address, email, or cost/margin leaked in payload
    expect(rawText).not.toContain('0900000099')
    expect(rawText).not.toContain('123 Test Ave')
    expect(rawText).not.toContain('@example.com')
    expect(rawText).not.toContain('cost')
    expect(rawText).not.toContain('margin')
  })
})

describe('bilingual (EN + VI) UI rendering and role-gated actions', () => {
  async function mountPage(box: Box, lang: 'en' | 'vi') {
    setLocale(lang)
    const host = document.body.appendChild(document.createElement('div'))
    const root = createRoot(host)
    cleanups.push(async () => {
      await act(async () => root.unmount())
      host.remove()
    })
    await act(async () => {
      root.render(
        h(ToastProvider, null, h(BoxContext.Provider, { value: box }, h(CodReconcilePage, { today: TODAY }))),
      )
    })
    return host
  }

  it('renders KPI strip, per-carrier cards, and role-gated controls in English and Vietnamese', async () => {
    const boxEn = new Box(memorySource(), buildSeed('VND', 'en'))
    boxEn.me = 'owner1'
    const hostEn = await mountPage(boxEn, 'en')

    expect(hostEn.textContent).toContain('Expected COD')
    expect(hostEn.textContent).toContain('FastShip Express')
    expect(hostEn.textContent).toContain('TRK-001')
    expect(hostEn.textContent).toContain('TRK-005')
    expect(hostEn.textContent).toContain('Import payout')
    expect(hostEn.textContent).toContain('Confirm return')

    // Vietnamese UI check
    const boxVi = new Box(memorySource(), buildSeed('VND', 'vi'))
    boxVi.me = 'owner1'
    const hostVi = await mountPage(boxVi, 'vi')
    expect(hostVi.textContent).toContain('Thu hộ dự kiến')
    expect(hostVi.textContent).toContain('Hoàn chưa về kho')
    expect(hostVi.textContent).toContain('Quá hạn thu hộ')
    expect(hostVi.textContent).toContain('Nhập bảng kê')

    // Seller sees access notice instead of reconciliation actions
    const boxSeller = new Box(memorySource(), buildSeed('VND', 'en'))
    boxSeller.me = 'sell1'
    const hostSeller = await mountPage(boxSeller, 'en')
    expect(hostSeller.textContent).toContain('Reconciliation actions require finance or warehouse permission.')
    expect(hostSeller.textContent).not.toContain('Import payout')

    // Warehouse sees Confirm return but NOT Import payout
    const boxWh = new Box(memorySource(), buildSeed('VND', 'en'))
    boxWh.me = 'wh1'
    const hostWh = await mountPage(boxWh, 'en')
    expect(hostWh.textContent).toContain('Confirm return')
    expect(hostWh.textContent).not.toContain('Import payout')
  })

  it('applies local planners cleanly when triggered from client controller', () => {
    const box = new Box(memorySource(), buildSeed('VND', 'en'))
    box.me = 'owner1'
    const owner = box.one('person', 'owner1')!
    const imp = planCodBatchImport(box, owner, {
      rows: [{ carrier: 'fastship', trackingCode: 'TRK-001', remittedMinor: 450_000, settledAt: '2027-03-08', batchRef: 'COD-UI-1' }],
    }, NOW)
    expect(imp.ok).toBe(true)
    if (imp.ok) {
      for (const c of imp.changes) if (c.now) box.put(c.of, c.now as never)
    }
    const ret = planConfirmReturnReceipt(box, owner, { parcelId: 'pcl-5', condition: 'good' }, NOW)
    expect(ret.ok).toBe(true)
    if (ret.ok) {
      for (const c of ret.changes) if (c.now) box.put(c.of, c.now as never)
    }
    const disp = planRecordCodDispute(box, owner, { parcelId: 'pcl-2', status: 'disputed', reason: 'Overdue follow-up' }, NOW)
    expect(disp.ok).toBe(true)
    if (disp.ok) {
      for (const c of disp.changes) if (c.now) box.put(c.of, c.now as never)
    }
    const final = reconcileCodAndReturns(box, { today: TODAY }, NOW)
    expect(final.items.find((i) => i.trackingCode === 'TRK-001')?.state).toBe('matched')
    expect(final.items.find((i) => i.trackingCode === 'TRK-005')?.state).toBe('return_received')
    expect(final.items.find((i) => i.trackingCode === 'TRK-002')?.dispute?.status).toBe('disputed')
  })
})
