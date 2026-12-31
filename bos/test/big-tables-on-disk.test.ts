// Step 1: 100,000-record processor-time & memory test + >= 2,000-question record-by-record
// equivalence suite comparing the old in-memory server path against the indexed SQLite path.
import { copyFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync, StatementSync } from 'node:sqlite'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { newId, type Bill, type Change, type Held, type Kind, type Order, type Payment, type Person, type Role, type Row, type Table } from '../workspace/src/base/model.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import type { Keep } from '../workspace/src/server/sql.ts'

const BASE_TIME = Date.UTC(2026, 11, 27, 12, 0, 0)
const ORIGIN = 'http://big-tables.test'

const cleanupDirs: string[] = []
const openServers: Served[] = []

afterEach(async () => {
  for (const os of openServers.splice(0)) await os.close().catch(() => {})
  for (const dir of cleanupDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  cleanupDirs.push(dir)
  return dir
}

/** Strips any optional SQLite big-table / index hooks so `serve()` runs the pure legacy in-memory path. */
function legacyKeep(keep: Keep): Keep {
  return {
    ...(keep.writersOpen ? { writersOpen: () => keep.writersOpen!() } : {}),
    all: () => keep.all(),
    write: (step, also, after) => keep.write(step, also, after),
    beside: (work) => keep.beside(work),
    since: (n, most) => keep.since(n, most),
    after: (at, most) => keep.after(at, most),
    about: (of, item, most) => keep.about(of, item, most),
    known: (ids) => keep.known(ids),
    putFile: (id, file) => keep.putFile(id, file),
    file: (id) => keep.file(id),
    dropFile: (id) => keep.dropFile(id),
    secrets: keep.secrets,
    erase: (how, by, at) => keep.erase(how, by, at),
    foresee: (how) => keep.foresee(how),
    checkLog: () => keep.checkLog(),
    ...(keep.tidy ? { tidy: () => keep.tidy!() } : {}),
    ...(keep.rehearse ? { rehearse: () => keep.rehearse!() } : {}),
    close: () => keep.close(),
  }
}

/** The clock stands still while `work` runs, so servers asked one after the other answer for the same moment. A sale falls into
 *  "the same stretch last time" as the clock passes it, and the sales here are a minute apart. */
async function atOneMoment<T>(work: () => Promise<T>): Promise<T> {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() })
  try { return await work() } finally { vi.useRealTimers() }
}

function cpuMs(start: NodeJS.CpuUsage): number {
  const diff = process.cpuUsage(start)
  return Number(((diff.user + diff.system) / 1000).toFixed(2))
}

function copyDataDir(src: string, dst: string) {
  for (const name of ['business.db', 'business.db-wal', 'business.db-shm', 'seal.key']) {
    const from = join(src, name)
    if (existsSync(from)) copyFileSync(from, join(dst, name))
  }
}

/** What a question reads of the file: how many rows come out, over how many statements, and which of them go through a whole kind or the whole table. That is
 *  what makes it slow, and it is the same on a busy machine as on a quiet one. */
async function readsOf<T>(dir: string, work: () => Promise<T>): Promise<{ is: T; rows: number; statements: number; whole: string[] }> {
  type Any = (...given: unknown[]) => never
  const real = { all: StatementSync.prototype.all, get: StatementSync.prototype.get, iterate: StatementSync.prototype.iterate }, asked = new Set<string>()
  let rows = 0, statements = 0
  const note = (one: StatementSync) => { statements += 1; asked.add(one.sourceSQL) }
  StatementSync.prototype.all = function (this: StatementSync, ...given: never[]) { note(this); const out = (real.all as unknown as Any).apply(this, given) as unknown[]; rows += out.length; return out } as never
  StatementSync.prototype.get = function (this: StatementSync, ...given: never[]) { note(this); const out = (real.get as unknown as Any).apply(this, given); if (out) rows += 1; return out } as never
  StatementSync.prototype.iterate = function (this: StatementSync, ...given: never[]) {
    note(this)
    const out = (real.iterate as unknown as Any).apply(this, given) as Iterator<unknown>, next = out.next.bind(out)
    out.next = (() => { const step = next(); if (!step.done) rows += 1; return step }) as never
    return out
  } as never
  try {
    const is = await work(), db = new DatabaseSync(join(dir, 'business.db'), { readOnly: true }), whole: string[] = []
    for (const sql of asked) {
      if (!/\bitems\b/.test(sql) || !/^\s*(SELECT|WITH)/i.test(sql)) continue
      const steps = (db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all() as { detail: string }[]).map((one) => one.detail)
      if (steps.some((one) => /^SCAN items\b/.test(one) || (/\(kind=\?\)$/.test(one) && !/LIMIT/i.test(sql)))) whole.push(`${sql.slice(0, 160)} -> ${steps.join('; ')}`)
    }
    db.close()
    return { is, rows, statements, whole }
  } finally { Object.assign(StatementSync.prototype, real) }
}

/** Processor time to open a server on this keep and answer its first /api/boot. */
async function startAndBootMs(keep: Keep): Promise<number> {
  const from = process.cpuUsage()
  const os = await serve({
    keep,
    first: () => bare({ name: 'Harbour Works', currency: 'USD' }, { id: 'ann', name: 'Ann Owner' }),
    who: (req) => req.headers.get('x-user') ?? 'ann',
  })
  const boot = await ask(os, '/api/boot?parts=1', 'ann'), ms = cpuMs(from)
  await os.close()
  expect(boot.status).toBe(200)
  return ms
}

/** Wait for any optional background index builder on `keep` to finish (instant if none exists). */
async function waitIndexReady(keep: Keep, timeoutMs = 120_000): Promise<void> {
  const maybe = keep as Keep & { big?: { ready?: () => Promise<void> } }
  if (!maybe.big?.ready) return
  await Promise.race([
    maybe.big.ready(),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Background index timed out')), timeoutMs)),
  ])
}

/** Seeds a valid Agency OS business.db with exact `totalRecords`, rich roles, Vietnamese & Latin accents, stock, late bills and payments. */
async function seedRichDb(dir: string, totalRecords: number): Promise<void> {
  // Initialize exact schema, steps version, installation id, and base house via sqliteKeep + serve once.
  const initKeep = sqliteKeep(dir)
  const init = bare({ name: 'Harbour Works', currency: 'USD', zone: 'UTC', lang: 'en' }, { id: 'ann', name: 'Ann Owner' })
  const initOs = await serve({ keep: initKeep, first: () => init, who: () => 'ann' })
  await initOs.close()

  const db = new DatabaseSync(join(dir, 'business.db'))
  db.exec('PRAGMA synchronous = OFF; PRAGMA journal_mode = WAL;')

  const houseRow = db.prepare("SELECT value FROM items WHERE kind='house' AND id='house'").get() as { value: string }
  const house = {
    ...JSON.parse(houseRow.value),
    name: 'Harbour Works',
    currency: 'USD',
    zone: 'UTC',
    lang: 'en',
    teams: [{ id: 'team-sales', name: 'Sales', lead: 'dan' }],
  }

  const put = db.prepare('INSERT OR REPLACE INTO items (kind, id, value) VALUES (?, ?, ?)')
  const add = (kind: Kind, obj: { id: string }) => put.run(kind, obj.id, JSON.stringify(obj))

  const roles: Role[] = [
    {
      id: 'role-sales',
      name: 'Sales Rep',
      icon: 'Briefcase',
      order: 1,
      opens: ['home', 'orders', 'tables', 'customers', 'goods', 'docs', 'people', 'files'],
      parts: {
        orders: { sees: 'own', add: true, change: true, drop: false },
        bills: { sees: 'none', add: false, change: false, drop: false },
        customers: { sees: 'own', add: true, change: true, drop: false },
        docs: { sees: 'all', add: true, change: true, drop: false },
        files: { sees: 'all', add: true, change: false, drop: false },
      },
      tables: {
        buyers: { sees: 'own', add: true, change: true, drop: false, columns: { secret: 'hidden' } },
        goods: { sees: 'all', add: false, change: false, drop: false, money: 'hidden', columns: { cost: 'hidden' } },
      },
      by: 'ann',
      at: BASE_TIME - 1000,
    },
    {
      id: 'role-clerk',
      name: 'Books Clerk',
      icon: 'BookOpen',
      order: 2,
      opens: ['home', 'orders', 'money', 'tables', 'customers', 'goods', 'docs', 'people'],
      parts: {
        orders: { sees: 'all', add: true, change: true, drop: false },
        bills: { sees: 'all', add: true, change: true, drop: false },
        customers: { sees: 'all', add: false, change: false, drop: false },
        docs: { sees: 'all', add: false, change: false, drop: false },
      },
      tables: {
        buyers: { sees: 'all', add: false, change: false, drop: false, columns: { secret: 'hidden' } },
        goods: { sees: 'all', add: false, change: false, drop: false },
      },
      by: 'ann',
      at: BASE_TIME - 1000,
    },
    {
      id: 'role-lead',
      name: 'Sales Lead',
      icon: 'Users',
      order: 3,
      opens: ['home', 'orders', 'money', 'tables', 'customers', 'goods', 'docs', 'people'],
      parts: {
        orders: { sees: 'own', add: true, change: true, drop: false },
        bills: { sees: 'all', add: true, change: true, drop: false },
        customers: { sees: 'own', add: true, change: true, drop: false },
      },
      tables: {
        buyers: { sees: 'own', add: true, change: true, drop: false },
        goods: { sees: 'all', add: true, change: true, drop: false },
      },
      by: 'ann',
      at: BASE_TIME - 1000,
    },
  ]

  const people: Person[] = [
    { id: 'ann', name: 'Ann Owner', email: 'ann@example.test', team: 'HQ', role: 'Owner', access: 'owner' },
    { id: 'bob', name: 'Bob Nguyễn', email: 'bob@example.test', team: 'Sales', role: 'Sales', access: 'member' },
    { id: 'cara', name: 'Cara Trần', email: 'cara@example.test', team: 'Sales', role: 'Sales Rep', access: 'member', roles: ['role-sales'], boss: 'dan' },
    { id: 'dan', name: 'Dan Lead', email: 'dan@example.test', team: 'Sales', role: 'Lead', access: 'member', roles: ['role-lead'] },
    { id: 'fiona', name: 'Fiona Clerk', email: 'fiona@example.test', team: 'Finance', role: 'Clerk', access: 'member', roles: ['role-clerk'] },
    { id: 'eve', name: 'Eve Guest', email: 'eve@example.test', team: 'Outside', role: 'Guest', access: 'guest' },
    { id: 'bot-ask', name: 'Helper Agent', email: 'bot1@example.test', team: 'Ops', role: 'Agent', access: 'member', agent: true, boss: 'ann', may: { money: 'asks', customers: 'alone' } },
    { id: 'bot-no', name: 'Quiet Agent', email: 'bot2@example.test', team: 'Ops', role: 'Agent', access: 'member', agent: true, boss: 'ann', may: { money: 'never', customers: 'alone' } },
  ]

  const initAt = BASE_TIME - 365 * 86_400_000
  const field = (id: string, name: string, type: Table['fields'][number]['type'] = 'text') => ({ id, name, type })
  const tables: Table[] = [
    {
      id: 'buyers',
      name: 'Customers',
      one: 'Customer',
      fields: [
        field('name', 'Name'),
        field('email', 'Email', 'email'),
        field('city', 'City'),
        field('owner', 'Owner', 'person'),
        field('secret', 'Secret Note'),
      ],
      views: [],
      by: 'ann',
      at: initAt,
      order: 1,
      icon: 'Table2',
    },
    {
      id: 'goods',
      name: 'Products',
      one: 'Product',
      fields: [
        field('name', 'Name'),
        field('sku', 'SKU'),
        field('here', 'In stock', 'number'),
        field('low', 'Reorder', 'number'),
        field('price', 'Price', 'number'),
        field('cost', 'Cost', 'money'),
      ],
      views: [],
      by: 'ann',
      at: initAt,
      order: 2,
      icon: 'Table2',
      stock: { field: 'here', low: 'low', cost: 'cost', moves: [] },
      sell: { price: 'price', code: 'sku' },
    },
  ]

  const docs = [
    { id: 'doc-1', parent: null, order: 1, title: 'Đà Nẵng Delivery Guide', body: [], by: 'ann', at: BASE_TIME - 5000, made: BASE_TIME - 5000 },
    { id: 'doc-2', parent: null, order: 2, title: 'Café Crème SOP', body: [], by: 'bob', at: BASE_TIME - 4000, made: BASE_TIME - 4000 },
    { id: 'doc-3', parent: null, order: 3, title: 'Binned Draft Note', body: [], by: 'ann', at: BASE_TIME - 3000, made: BASE_TIME - 3000, bin: BASE_TIME - 2000 },
  ]
  const files = [
    { id: 'file-1', name: 'Phở Bò Recipe.pdf', folder: null, type: 'application/pdf', size: 120, by: 'ann', at: BASE_TIME - 4500 },
    { id: 'file-2', name: 'Harbour Invoice Pack.pdf', folder: null, type: 'application/pdf', size: 220, by: 'bob', at: BASE_TIME - 3500 },
  ]

  const fixedCount = 1 + roles.length + people.length + tables.length + docs.length + files.length
  const rem = totalRecords - fixedCount
  if (rem < 100) throw new Error(`totalRecords too small: ${totalRecords}`)

  const nOrders = Math.floor(rem * 0.40)
  const nBills = Math.max(20, Math.floor(nOrders / 10))
  const nPayments = nOrders - nBills
  const nProducts = Math.max(40, Math.floor(rem * 0.04))
  const nCustomers = rem - nOrders - nBills - nPayments - nProducts

  const pad = (n: number) => String(n).padStart(7, '0')
  const specialCustomers = [
    { name: 'Mai Calderwood', city: 'Bristol', owner: 'cara', secret: 'VIP-CALDER-SECRET' },
    { name: 'Nguyễn Thị Ánh', city: 'Đà Nẵng', owner: 'cara', secret: 'HIDDEN-ANH-CODE' },
    { name: 'Trần Đức Đạt', city: 'Hà Nội', owner: 'bob', secret: 'HIDDEN-DAT-CODE' },
    { name: 'José García', city: 'Sevilla', owner: 'dan', secret: 'HIDDEN-JOSE-CODE' },
    { name: 'Lukas Müller', city: 'München', owner: 'ann', secret: 'HIDDEN-MULLER-CODE' },
    { name: 'Phạm Hoàng Điệp', city: 'Huế', owner: 'cara', secret: 'HIDDEN-DIEP-CODE' },
    { name: 'Binned Customer Đỗ', city: 'Đà Lạt', owner: 'cara', secret: 'HIDDEN-BIN-CODE', bin: true },
  ]
  const specialProducts = [
    { name: 'Phở Bò Đặc Biệt', sku: 'PHO-001', price: 1200, cost: 450 },
    { name: 'Café Crème Roast', sku: 'CAFE-002', price: 1850, cost: 700 },
    { name: 'Bánh Mì Trứng', sku: 'BANH-003', price: 650, cost: 210 },
    { name: 'Đường Lê Lợi Tea', sku: 'TEA-004', price: 950, cost: 320 },
  ]
  const staffIds = ['ann', 'bob', 'cara', 'dan', 'fiona']

  db.exec('BEGIN; DELETE FROM items;')
  add('house', house)
  for (const r of roles) add('role', r)
  for (const p of people) add('person', p)
  for (const t of tables) add('table', t)
  for (const d of docs) add('doc', d)
  for (const f of files) add('file', f)

  const custIndexFor = (slot: number) => Math.min(nCustomers - 1, Math.floor((nCustomers * (slot + 1)) / (specialCustomers.length + 2)))
  const specialCustMap = new Map<number, (typeof specialCustomers)[number]>()
  specialCustomers.forEach((sc, idx) => specialCustMap.set(custIndexFor(idx), sc))

  const custName = (i: number) => specialCustMap.get(i)?.name ?? `Customer ${pad(i)}`

  for (let i = 0; i < nCustomers; i++) {
    const sp = specialCustMap.get(i)
    const owner = sp?.owner ?? staffIds[i % staffIds.length]!
    const row: Row = {
      table: 'buyers',
      id: 'c' + pad(i),
      order: i,
      values: {
        name: custName(i),
        email: `c${i}@example.test`,
        city: sp?.city ?? (i % 7 === 0 ? 'Đà Nẵng' : 'Harbour'),
        owner,
        secret: sp?.secret ?? `SECRET-TOKEN-${i}`,
      },
      by: owner,
      maker: owner,
      at: initAt + i * 1000,
      made: initAt + i * 1000,
      ...(sp?.bin ? { bin: BASE_TIME - 5000 } : {}),
    }
    add('row', row)
  }

  for (let i = 0; i < nProducts; i++) {
    const sp = specialProducts[i]
    const row: Row = {
      table: 'goods',
      id: 'p' + pad(i),
      order: i,
      values: {
        name: sp?.name ?? `Coffee ${pad(i)}`,
        sku: sp?.sku ?? `SKU${i}`,
        here: i % 31,
        low: 5,
        price: sp?.price ?? (300 + (i % 5000)),
        cost: sp?.cost ?? (150 + (i % 2000)),
      },
      by: 'ann',
      at: initAt + i * 1000,
      made: initAt + i * 1000,
    }
    add('row', row)
  }

  let billsAdded = 0
  let paysAdded = 0
  for (let i = 0; i < nOrders; i++) {
    const p = i % nProducts
    const c = i < specialCustomers.length ? custIndexFor(i) : (i % nCustomers)
    const orderId = 'o' + pad(i)
    const who = custName(c)
    const rowId = 'c' + pad(c)
    const at = BASE_TIME - 600_000 - i * 60_000
    const day = new Date(at).toISOString().slice(0, 10)
    const actor = specialCustMap.get(c)?.owner ?? staffIds[i % staffIds.length]!
    const prod = specialProducts[p]
    const lineWords = prod?.name ?? `Coffee ${pad(p)}`
    const price = prod?.price ?? (300 + (p % 5000))
    const lines = [{ id: 'l' + i, words: lineWords, count: 1 + (i % 3), price, tax: '0', stock: 'p' + pad(p) }]
    const amount = lines[0]!.count * lines[0]!.price
    const state: Order['state'] = i === 1 ? 'draft' : i === 2 ? 'confirmed' : i === 3 ? 'ready' : i === 4 ? 'cancelled' : 'over'
    const steps: Order['steps'] = state === 'draft'
      ? []
      : state === 'confirmed'
        ? [{ id: `s${i}-0`, to: 'confirmed', at: at + 1, by: actor }]
        : state === 'ready'
          ? [{ id: `s${i}-0`, to: 'confirmed', at: at + 1, by: actor }, { id: `s${i}-1`, to: 'ready', at: at + 2, by: actor }]
          : state === 'cancelled'
            ? [{ id: `s${i}-0`, to: 'cancelled', at: at + 1, by: actor }]
            : [
                { id: `s${i}-0`, to: 'confirmed', at: at + 1, by: actor },
                { id: `s${i}-1`, to: 'ready', at: at + 2, by: actor },
                { id: `s${i}-2`, to: 'over', at: at + 3, by: actor },
              ]
    const order: Order = {
      id: orderId,
      number: 'ORD-' + pad(i),
      row: rowId,
      who,
      lines,
      currency: 'USD',
      at,
      by: actor,
      whose: actor,
      state,
      ...(state === 'confirmed' ? { day: '2026-12-20' } : {}),
      steps,
    }
    add('order', order)

    if (i % 10 === 0 && billsAdded < nBills) {
      const isOut = billsAdded % 7 === 0
      const bill: Bill = {
        id: 'b' + pad(i),
        number: 'INV-' + pad(i),
        ...(isOut ? {} : { order: orderId }),
        row: rowId,
        who,
        lines,
        way: isOut ? 'out' : 'in',
        tax: '0',
        sent: day,
        due: billsAdded % 3 === 0 ? '2026-12-20' : '2027-01-15',
        state: billsAdded % 5 === 0 ? 'draft' : 'sent',
        currency: 'USD',
        by: actor,
        at,
      }
      add('bill', bill)
      billsAdded++
    } else if (paysAdded < nPayments) {
      const payment: Payment = {
        id: 'pay' + pad(i),
        order: orderId,
        amount,
        currency: 'USD',
        by: actor,
        at,
        way: i % 2 === 0 ? 'card' : 'cash',
        for: 'rest',
        dir: 'in',
      }
      add('payment', payment)
      paysAdded++
    }
  }

  db.exec('COMMIT; PRAGMA synchronous = FULL; PRAGMA wal_checkpoint(TRUNCATE);')
  const total = Number((db.prepare('SELECT COUNT(*) AS n FROM items').get() as { n: number }).n)
  db.close()
  if (total !== totalRecords) throw new Error(`Expected ${totalRecords} records, got ${total}`)
}

async function ask(os: Served, path: string, who = 'ann', init?: RequestInit) {
  const method = init?.method ?? 'GET'
  const headers = new Headers(init?.headers)
  headers.set('x-user', who)
  if (method !== 'GET' && method !== 'HEAD') {
    headers.set('origin', ORIGIN)
    if (!headers.has('content-type')) headers.set('content-type', 'application/json')
  }
  const res = await os.fetch(new Request(`${ORIGIN}${path}`, { ...init, method, headers }))
  const data = res.headers.get('content-type')?.includes('application/json') ? await res.json() : await res.text()
  return { status: res.status, data }
}

/** Normalize non-deterministic snapshot token UUIDs in `/boot` and `/k/:kind` responses so two servers can be compared record-by-record. */
function normalizePage(payload: Record<string, unknown>) {
  const { nextCursor, ...rest } = payload
  return {
    ...rest,
    hasNext: typeof nextCursor === 'string' && nextCursor.length > 0,
    nextOffset: typeof nextCursor === 'string' ? nextCursor.split(':').at(-1) : null,
  }
}

function normalizeBoot(payload: Record<string, unknown>) {
  const { parts, overview, ...rest } = payload
  const normOverview = overview && typeof overview === 'object'
    ? { ...(overview as Record<string, unknown>), now: 0 }
    : overview
  return { ...rest, hasParts: typeof parts === 'string', overview: normOverview }
}

describe('big tables on disk: processor-time/memory limits and record-by-record equivalence', () => {
  it('starts, boots, lists and searches 100,000 records within processor-time and memory limits, and matches the old way', async () => {
    const templateDir = tempDir('big-100k-tpl-')
    await seedRichDb(templateDir, 100_000)

    const runDir = tempDir('big-100k-new-')
    copyDataDir(templateDir, runDir)

    // Measure start + first /api/boot?parts=1 processor time and memory growth
    const memBefore = process.memoryUsage()
    const cpuStart0 = process.cpuUsage()
    const keep = sqliteKeep(runDir)
    const os = await serve({
      keep,
      first: () => bare({ name: 'Harbour Works', currency: 'USD' }, { id: 'ann', name: 'Ann Owner' }),
      who: (req) => req.headers.get('x-user') ?? 'ann',
    })
    openServers.push(os)
    const openCpuMs = cpuMs(cpuStart0)

    const { bootCpuMs, secondCpuMs, memAfterBoot } = await atOneMoment(async () => {
      const cpuBoot0 = process.cpuUsage()
      const bootRes = await ask(os, '/api/boot?parts=1', 'ann')
      const bootCpuMs = cpuMs(cpuBoot0)
      expect(bootRes.status).toBe(200)
      const memAfterBoot = process.memoryUsage()

      // A second opening must not inherit the cost of building the book.
      const secondStart = process.cpuUsage()
      const second = await ask(os, '/api/boot?parts=1', 'ann')
      const secondCpuMs = cpuMs(secondStart)
      expect(second.status).toBe(200)
      expect(normalizeBoot(second.data as Record<string, unknown>)).toEqual(normalizeBoot(bootRes.data as Record<string, unknown>))
      return { bootCpuMs, secondCpuMs, memAfterBoot }
    })
    const startTotalCpuMs = Number((openCpuMs + bootCpuMs).toFixed(2))
    const heapDeltaMiB = Number(((memAfterBoot.heapUsed - memBefore.heapUsed) / 1048576).toFixed(1))
    const rssDeltaMiB = Number(((memAfterBoot.rss - memBefore.rss) / 1048576).toFixed(1))

    expect(os.overviewReady).toBeDefined()
    const begun = performance.now()
    await waitIndexReady(keep)
    await os.overviewReady
    const bookMs = Math.round(performance.now() - begun)
    const heapWithBookMiB = Number(((process.memoryUsage().heapUsed - memBefore.heapUsed) / 1048576).toFixed(1))

    // Measure fresh list & cursor list across all 4 big kinds in processor time
    const listReads: Record<string, { fresh: number; next: number }> = {}, whole: string[] = []
    for (const kind of ['order', 'bill', 'payment', 'row'] as const) {
      const fresh = await readsOf(runDir, () => ask(os, `/api/k/${kind}?limit=50`, 'ann')), firstPage = fresh.is
      expect(firstPage.status).toBe(200)
      expect((firstPage.data as { rows: unknown[] }).rows.length).toBe(50)
      const cursor = (firstPage.data as { nextCursor: string | null }).nextCursor!
      expect(cursor).toBeTruthy()
      const next = await readsOf(runDir, () => ask(os, `/api/k/${kind}?limit=50&cursor=${encodeURIComponent(cursor)}`, 'ann')), nextPage = next.is
      expect(nextPage.status).toBe(200)
      expect((nextPage.data as { rows: unknown[] }).rows.length).toBe(50)
      listReads[kind] = { fresh: fresh.rows, next: next.rows }; whole.push(...fresh.whole, ...next.whole)
    }

    // Measure searches (including unaccented Vietnamese, đ, accented, and code searches)
    const searchQueries = ['calderwood', 'nguyen', 'da nang', 'pho bo', 'ORD-0000005']
    const searchReads: Record<string, { rows: number; statements: number; hits: number }> = {}
    for (const q of searchQueries) {
      const { is: found, rows, statements, whole: through } = await readsOf(runDir, () => ask(os, `/api/find?q=${encodeURIComponent(q)}`, 'ann'))
      expect(found.status).toBe(200)
      const hits = (found.data as { hits: unknown[] }).hits
      expect(hits.length, `expected hits for "${q}"`).toBeGreaterThan(0)
      searchReads[q] = { rows, statements, hits: hits.length }; whole.push(...through)
    }

    console.log('100k_METRICS', JSON.stringify({
      openCpuMs,
      bootCpuMs,
      startTotalCpuMs, secondCpuMs, bookMs, heapWithBookMiB,
      heapDeltaMiB,
      rssDeltaMiB,
      listReads,
      searchReads,
      whole,
    }))

    // Processor-time & memory limits on 100,000 records (fails today on main, passes once big tables stay on disk).
    expect(openCpuMs, `open CPU time ${openCpuMs}ms >= 800ms`).toBeLessThan(800)
    // Start for start against the old way, not in milliseconds: a slower machine is not a slower app, and one machine can have
    // fast and slow processor cores. In turns, best of three: ours needs 0.3 to 0.5 of the old way's processor time on either
    // kind of core, and the same code against itself about 1.
    const starts = { ours: [] as number[], old: [] as number[] }
    for (let turn = 0; turn < 3; turn += 1) {
      for (const way of ['ours', 'old'] as const) {
        const again = tempDir('big-100k-again-'); copyDataDir(templateDir, again)
        const fresh = sqliteKeep(again)
        starts[way].push(await startAndBootMs(way === 'old' ? legacyKeep(fresh) : fresh))
        rmSync(again, { recursive: true, force: true })
      }
    }
    expect(Math.min(...starts.ours) / Math.min(...starts.old), `start+boot CPU ${starts.ours.join(', ')}ms against the old way's ${starts.old.join(', ')}ms`).toBeLessThan(0.7)
    expect(secondCpuMs / Math.min(...starts.old), `second boot CPU ${secondCpuMs}ms against the old way's ${starts.old.join(', ')}ms`).toBeLessThan(0.7)
    expect(heapDeltaMiB, `heap growth ${heapDeltaMiB}MiB >= 60MiB`).toBeLessThan(60)
    expect(rssDeltaMiB, `RSS growth ${rssDeltaMiB}MiB >= 90MiB`).toBeLessThan(90)
    expect(whole, 'a page or a search goes through a whole kind').toEqual([])
    for (const [kind, { fresh, next }] of Object.entries(listReads)) expect(Math.max(fresh, next), `rows read for 50 of ${kind}`).toBeLessThan(120)
    for (const [q, { rows }] of Object.entries(searchReads)) expect(rows, `rows read to search "${q}"`).toBeLessThan(3_000)

    // Spot-check exact equivalence on the 100,000-record DB against the old way
    const oldDir = tempDir('big-100k-old-')
    copyDataDir(templateDir, oldDir)
    const oldOs = await serve({
      keep: legacyKeep(sqliteKeep(oldDir)),
      first: () => bare({ name: 'Harbour Works', currency: 'USD' }, { id: 'ann', name: 'Ann Owner' }),
      who: (req) => req.headers.get('x-user') ?? 'ann',
    })
    openServers.push(oldOs)

    for (const actor of ['ann', 'cara', 'eve']) {
      const [a, b] = await atOneMoment(async () => [await ask(oldOs, '/api/boot?parts=1', actor), await ask(os, '/api/boot?parts=1', actor)])
      expect(b.status).toBe(a.status)
      // The figures of a large business may come after the page.
      const said = b.data as Record<string, unknown>
      if (said.soon) { delete said.soon; Object.assign(said, (await ask(os, '/api/figures', actor)).data) }
      expect(normalizeBoot(b.data as Record<string, unknown>)).toEqual(normalizeBoot(a.data as Record<string, unknown>))
    }
    for (const kind of ['order', 'bill', 'payment', 'row'] as const) {
      const a = await ask(oldOs, `/api/k/${kind}?limit=50`, 'ann')
      const b = await ask(os, `/api/k/${kind}?limit=50`, 'ann')
      expect(normalizePage(b.data as Record<string, unknown>)).toEqual(normalizePage(a.data as Record<string, unknown>))
    }
    for (const q of ['calderwood', 'nguyen', 'da nang', 'pho bo', 'derwood', 'HIDDEN-ANH-CODE']) {
      for (const actor of ['ann', 'cara', 'eve']) {
        const a = await ask(oldOs, `/api/find?q=${encodeURIComponent(q)}`, actor)
        const b = await ask(os, `/api/find?q=${encodeURIComponent(q)}`, actor)
        expect(b.data, `100k find "${q}" as ${actor}`).toEqual(a.data)
      }
    }
  })

  it('matches the old way record by record over >= 2,000 made-up questions (lists, cursors, search, accents, totals, View As, roles, undo)', async () => {
    const tplDir = tempDir('big-eq-tpl-')
    await seedRichDb(tplDir, 1500)

    const oldDir = tempDir('big-eq-old-')
    const newDir = tempDir('big-eq-new-')
    copyDataDir(tplDir, oldDir)
    copyDataDir(tplDir, newDir)

    const oldKeep = legacyKeep(sqliteKeep(oldDir))
    const newKeep = sqliteKeep(newDir)

    const oldOs = await serve({
      keep: oldKeep,
      first: () => bare({ name: 'Harbour Works', currency: 'USD' }, { id: 'ann', name: 'Ann Owner' }),
      who: (req) => req.headers.get('x-user') ?? 'ann',
    })
    openServers.push(oldOs)
    const newOs = await serve({
      keep: newKeep,
      first: () => bare({ name: 'Harbour Works', currency: 'USD' }, { id: 'ann', name: 'Ann Owner' }),
      who: (req) => req.headers.get('x-user') ?? 'ann',
    })
    openServers.push(newOs)

    await waitIndexReady(newKeep)

    let questions = 0
    const checkSame = async (label: string, path: string, actor: string, normalize?: (d: Record<string, unknown>) => unknown) => {
      const [a, b] = await atOneMoment(async () => [await ask(oldOs, path, actor), await ask(newOs, path, actor)])
      expect(b.status, `${label} status`).toBe(a.status)
      const lhs = normalize ? normalize(a.data as Record<string, unknown>) : a.data
      const rhs = normalize ? normalize(b.data as Record<string, unknown>) : b.data
      expect(rhs, label).toEqual(lhs)
      questions++
      return { a: a.data as Record<string, unknown>, b: b.data as Record<string, unknown> }
    }

    const actors = ['ann', 'bob', 'cara', 'dan', 'fiona', 'eve', 'bot-ask', 'bot-no']
    const bigKinds: readonly Kind[] = ['order', 'bill', 'payment', 'row']

    // 1. Boot & totals across all actors
    for (const actor of actors) {
      await checkSame(`boot ${actor}`, '/api/boot', actor, normalizeBoot)
      await checkSame(`boot parts ${actor}`, '/api/boot?parts=1', actor, normalizeBoot)
    }

    // 2. Paged lists + multi-page cursor walks across all 4 big kinds, limits & actors
    for (const actor of actors) {
      for (const kind of bigKinds) {
        for (const limit of [1, 7, 25, 100]) {
          let curA: string | null = null
          let curB: string | null = null
          for (let pageNo = 0; pageNo < 4; pageNo++) {
            const pA = curA ? `/api/k/${kind}?limit=${limit}&cursor=${encodeURIComponent(curA)}` : `/api/k/${kind}?limit=${limit}`
            const pB = curB ? `/api/k/${kind}?limit=${limit}&cursor=${encodeURIComponent(curB)}` : `/api/k/${kind}?limit=${limit}`
            const resA = await ask(oldOs, pA, actor)
            const resB = await ask(newOs, pB, actor)
            expect(resB.status, `k/${kind} p${pageNo} lim=${limit} ${actor}`).toBe(resA.status)
            expect(
              normalizePage(resB.data as Record<string, unknown>),
              `k/${kind} p${pageNo} lim=${limit} ${actor}`,
            ).toEqual(normalizePage(resA.data as Record<string, unknown>))
            questions++
            curA = (resA.data as { nextCursor: string | null }).nextCursor
            curB = (resB.data as { nextCursor: string | null }).nextCursor
            if (!curA || !curB) break
          }
        }
      }
    }

    // 3. Search questions (accented, unaccented, Vietnamese đ/Đ, substrings, hidden columns, binned rows, multi-word, numbers)
    const queries = [
      'calderwood', 'Calderwood', 'CALDERWOOD', 'derwood', 'mai calderwood', 'mai',
      'nguyen', 'Nguyễn', 'nguyễn thi anh', 'nguyen thi anh', 'anh', 'ánh',
      'tran duc dat', 'Trần Đức Đạt', 'duc dat', 'đức đạt', 'dat', 'đạt',
      'da nang', 'Đà Nẵng', 'da', 'nang', 'nẵng',
      'pho bo', 'Phở Bò', 'pho bo dac biet', 'Phở Bò Đặc Biệt', 'dac biet', 'đặc biệt', 'bo',
      'cafe creme', 'Café Crème', 'creme', 'crème', 'roast',
      'banh mi', 'Bánh Mì', 'trung', 'trứng',
      'duong le loi', 'Đường Lê Lợi', 'le loi', 'tea',
      'jose garcia', 'José García', 'garcia', 'sevilla',
      'muller', 'Müller', 'munchen', 'München', 'lukas',
      'diep', 'Điệp', 'pham hoang', 'Phạm Hoàng', 'hue', 'Huế',
      'binned', 'Binned Customer', 'Binned Draft',
      'ORD-0000000', 'ORD-0000001', 'ORD-0000010', 'ORD-0000100', '0000010',
      'INV-0000000', 'INV-0000010', 'INV-0000020', 'INV-0000050',
      'PHO-001', 'CAFE-002', 'BANH-003', 'TEA-004', 'SKU10', 'SKU25',
      'Coffee 0000005', 'coffee', 'Customer 0000010', 'customer',
      'c1@example.test', 'c10@example.test', 'ann@example.test', 'bob@example.test',
      'VIP-CALDER-SECRET', 'HIDDEN-ANH-CODE', 'HIDDEN-DAT-CODE', 'SECRET-TOKEN-1',
      'Harbour', 'Guide', 'Recipe', 'Owner', 'Clerk',
      'nonexistent-xyz-999', 'a', ' ', '  ', 'đ', 'd', 'zz', 'ord 000', 'pho 001',
    ]

    for (const actor of actors) {
      for (const q of queries) {
        await checkSame(`find "${q}" as ${actor}`, `/api/find?q=${encodeURIComponent(q)}`, actor)
      }
    }

    // 4. View As person and View As role (boot, list pages, searches)
    const viewTargets: ({ person: string } | { role: string })[] = [
      { person: 'bob' },
      { person: 'cara' },
      { person: 'dan' },
      { person: 'fiona' },
      { person: 'eve' },
      { role: 'role-sales' },
      { role: 'role-clerk' },
      { role: 'role-lead' },
    ]
    const viewQueries = queries.slice(0, 45)
    for (const target of viewTargets) {
      const label = 'person' in target ? `as-person:${target.person}` : `as-role:${target.role}`
      const aStart = await ask(oldOs, '/api/looks', 'ann', { method: 'POST', body: JSON.stringify(target) })
      const bStart = await ask(newOs, '/api/looks', 'ann', { method: 'POST', body: JSON.stringify(target) })
      expect(bStart.status, `begin look ${label}`).toBe(aStart.status)
      expect(aStart.status).toBe(200)

      await checkSame(`boot ${label}`, '/api/boot', 'ann', normalizeBoot)
      await checkSame(`boot parts ${label}`, '/api/boot?parts=1', 'ann', normalizeBoot)
      for (const kind of bigKinds) {
        for (const limit of [5, 30]) {
          let curA: string | null = null
          let curB: string | null = null
          for (let pageNo = 0; pageNo < 3; pageNo++) {
            const pA = curA ? `/api/k/${kind}?limit=${limit}&cursor=${encodeURIComponent(curA)}` : `/api/k/${kind}?limit=${limit}`
            const pB = curB ? `/api/k/${kind}?limit=${limit}&cursor=${encodeURIComponent(curB)}` : `/api/k/${kind}?limit=${limit}`
            const rA = await ask(oldOs, pA, 'ann')
            const rB = await ask(newOs, pB, 'ann')
            expect(rB.status, `k/${kind} p${pageNo} ${label}`).toBe(rA.status)
            expect(normalizePage(rB.data as Record<string, unknown>), `k/${kind} p${pageNo} ${label}`).toEqual(normalizePage(rA.data as Record<string, unknown>))
            questions++
            curA = (rA.data as { nextCursor: string | null }).nextCursor
            curB = (rB.data as { nextCursor: string | null }).nextCursor
            if (!curA || !curB) break
          }
        }
      }
      for (const q of viewQueries) {
        await checkSame(`find "${q}" ${label}`, `/api/find?q=${encodeURIComponent(q)}`, 'ann')
      }

      const aEnd = await ask(oldOs, '/api/looks', 'ann', { method: 'DELETE' })
      const bEnd = await ask(newOs, '/api/looks', 'ann', { method: 'DELETE' })
      expect(bEnd.status).toBe(aEnd.status)
    }

    // 5. Writes, edits, deletes, and undo across all 4 big kinds — compare after every mutation!
    const bothWrite = async (who: string, changes: Change[], label: string) => {
      const rA = await ask(oldOs, '/api/changes', who, { method: 'POST', body: JSON.stringify({ changes }) })
      const rB = await ask(newOs, '/api/changes', who, { method: 'POST', body: JSON.stringify({ changes }) })
      expect(rB.status, `write ${label}`).toBe(rA.status)
      expect(rB.data, `write ${label} body`).toEqual(rA.data)
      questions++
    }

    const now = BASE_TIME + 10_000
    // 5a. Add a new customer row with accents, edit it, delete it, then undo the delete!
    const newRow: Row = {
      id: 'c-added-undo',
      table: 'buyers',
      order: 99999,
      values: { name: 'Đặng Quỳnh Chi', email: 'chi@example.test', city: 'Cần Thơ', owner: 'cara', secret: 'TOP-SECRET-CHI' },
      by: 'ann',
      at: now,
      made: now,
    }
    await bothWrite('ann', [{ id: newId(), of: 'row', item: newRow.id, by: 'ann', at: now, was: null, now: newRow }], 'add row')
    for (const q of ['dang quynh chi', 'Đặng Quỳnh', 'can tho', 'TOP-SECRET-CHI']) {
      for (const actor of ['ann', 'cara', 'eve']) await checkSame(`after add row "${q}" ${actor}`, `/api/find?q=${encodeURIComponent(q)}`, actor)
    }
    await checkSame('boot after add row', '/api/boot', 'ann', normalizeBoot)

    const editedRow: Row = { ...newRow, values: { ...newRow.values, name: 'Đặng Quỳnh Hương', city: 'Hải Phòng' }, at: now + 1000 }
    await bothWrite('ann', [{ id: newId(), of: 'row', item: newRow.id, by: 'ann', at: now + 1000, was: newRow, now: editedRow }], 'edit row')
    for (const q of ['quynh chi', 'quynh huong', 'hai phong', 'Hải Phòng']) {
      for (const actor of ['ann', 'cara']) await checkSame(`after edit row "${q}" ${actor}`, `/api/find?q=${encodeURIComponent(q)}`, actor)
    }

    // Delete row, verify gone from lists & search, then undo by re-inserting as the same actor (server undoable path!)
    await bothWrite('ann', [{ id: newId(), of: 'row', item: newRow.id, by: 'ann', at: now + 2000, was: editedRow, now: null }], 'delete row')
    for (const q of ['quynh huong', 'hai phong']) {
      for (const actor of ['ann', 'cara']) await checkSame(`after delete row "${q}" ${actor}`, `/api/find?q=${encodeURIComponent(q)}`, actor)
    }
    await checkSame('k/row after delete', '/api/k/row?limit=50', 'ann', normalizePage)

    await bothWrite('ann', [{ id: newId(), of: 'row', item: newRow.id, by: 'ann', at: now + 3000, was: null, now: editedRow }], 'undo delete row')
    for (const q of ['quynh huong', 'hai phong', 'TOP-SECRET-CHI']) {
      for (const actor of ['ann', 'cara']) await checkSame(`after undo row "${q}" ${actor}`, `/api/find?q=${encodeURIComponent(q)}`, actor)
    }
    await checkSame('boot after undo row', '/api/boot', 'ann', normalizeBoot)

    // 5b. Add draft order, confirm it, add bill & payment, then delete a second draft order & undo it
    const newOrder: Order = {
      id: 'o-added-1',
      number: 'ORD-9999001',
      row: newRow.id,
      who: 'Đặng Quỳnh Hương',
      lines: [{ id: 'l-new-1', words: 'Bún Chả Hà Nội', count: 2, price: 1500, tax: '0' }],
      currency: 'USD',
      at: now + 4000,
      by: 'ann',
      state: 'draft',
      steps: [],
    }
    await bothWrite('ann', [{ id: newId(), of: 'order', item: newOrder.id, by: 'ann', at: now + 4000, was: null, now: newOrder }], 'add order')
    const confirmedOrder: Order = { ...newOrder, state: 'confirmed', steps: [{ id: 'st-new-1', to: 'confirmed', by: 'ann', at: now + 4500 }], at: now + 4500 }
    await bothWrite('ann', [{ id: newId(), of: 'order', item: newOrder.id, by: 'ann', at: now + 4500, was: newOrder, now: confirmedOrder }], 'confirm order')
    const newBill: Bill = {
      id: 'b-added-1',
      number: 'INV-9999001',
      order: newOrder.id,
      row: newRow.id,
      who: 'Đặng Quỳnh Hương',
      lines: newOrder.lines,
      way: 'in',
      tax: '0',
      sent: '2026-12-27',
      due: '2026-12-20',
      state: 'sent',
      currency: 'USD',
      by: 'ann',
      at: now + 5000,
    }
    await bothWrite('ann', [{ id: newId(), of: 'bill', item: newBill.id, by: 'ann', at: now + 5000, was: null, now: newBill }], 'add bill')
    const newPay: Payment = {
      id: 'pay-added-1',
      order: newOrder.id,
      bill: newBill.id,
      amount: 1000,
      currency: 'USD',
      by: 'ann',
      at: now + 5500,
      way: 'cash',
      for: 'part',
      dir: 'in',
    }
    await bothWrite('ann', [{ id: newId(), of: 'payment', item: newPay.id, by: 'ann', at: now + 5500, was: null, now: newPay }], 'add payment')

    // Draft order delete + undo
    const undoOrder: Order = { ...newOrder, id: 'o-added-undo', number: 'ORD-9999002', who: 'Vũ Đình Khôi', at: now + 6000 }
    await bothWrite('ann', [{ id: newId(), of: 'order', item: undoOrder.id, by: 'ann', at: now + 6000, was: null, now: undoOrder }], 'add undoable order')
    await bothWrite('ann', [{ id: newId(), of: 'order', item: undoOrder.id, by: 'ann', at: now + 6100, was: undoOrder, now: null }], 'delete order')
    await checkSame('find deleted order', '/api/find?q=vu%20dinh%20khoi', 'ann')
    await bothWrite('ann', [{ id: newId(), of: 'order', item: undoOrder.id, by: 'ann', at: now + 6200, was: null, now: undoOrder }], 'undo delete order')

    // Re-check boot totals, lists and searches across all actors after all mutations + undos
    for (const actor of actors) {
      await checkSame(`final boot ${actor}`, '/api/boot', actor, normalizeBoot)
      for (const kind of bigKinds) {
        await checkSame(`final k/${kind} ${actor}`, `/api/k/${kind}?limit=50`, actor, normalizePage)
      }
      for (const q of ['bun cha', 'Bún Chả', 'ORD-9999001', 'INV-9999001', 'vu dinh khoi', 'Vũ Đình Khôi', 'quynh huong', 'calderwood']) {
        await checkSame(`final find "${q}" ${actor}`, `/api/find?q=${encodeURIComponent(q)}`, actor)
      }
    }

    // Extra round of randomized deterministic pagination + search questions to guarantee >= 2,000 total comparisons
    let seed = 1337
    const nextRand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed }
    while (questions < 2100) {
      const actor = actors[nextRand() % actors.length]!
      if (nextRand() % 2 === 0) {
        const kind = bigKinds[nextRand() % bigKinds.length]!
        const limit = 1 + (nextRand() % 80)
        await checkSame(`rand k/${kind} lim=${limit} ${actor}`, `/api/k/${kind}?limit=${limit}`, actor, normalizePage)
      } else {
        const q = queries[nextRand() % queries.length]!
        await checkSame(`rand find "${q}" ${actor}`, `/api/find?q=${encodeURIComponent(q)}`, actor)
      }
    }

    console.log('EQUIVALENCE_QUESTIONS_CHECKED', questions)
    expect(questions).toBeGreaterThanOrEqual(2000)
  })
})

it('lets a save through while the first overview reads 100,000 orders', async () => {
  const keep = sqliteKeep(tempDir('big-opening-')), big = keep.big!
  const first = bare({ name: 'Fold', currency: 'USD' }, { id: 'ann', name: 'Ann' })
  await keep.beside(run => {
    for (const [kind, list] of Object.entries(first)) for (const one of list ?? []) run('INSERT INTO items (kind,id,value) VALUES (?,?,?)', kind, one.id, JSON.stringify(one))
    run(`WITH RECURSIVE ids(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM ids WHERE i<100000)
      INSERT INTO items (kind,id,value) SELECT 'payment', 'p'||i, json_object('id','p'||i, 'order','o'||i,
      'by','ann','at',1,'amount',100,'currency','USD','way','cash','for','rest','dir','in') FROM ids`)
    run(`WITH RECURSIVE ids(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM ids WHERE i<100000)
      INSERT INTO items (kind,id,value) SELECT 'order', 'o'||i, json_object('id','o'||i, 'number','N'||i, 'state','over',
      'by','ann', 'at',1, 'who','Counter', 'steps',json_array(json_object('id','sent','to','over','at',1,'by','ann')),
      'currency','USD','lines',json_array(json_object('id','item','words','Paper','price',100,'count',1,'tax','0'))) FROM ids`)
  })
  const os = await serve({ keep, first: () => first, who: () => 'ann' })
  openServers.push(os)
  let saving: Promise<number> | undefined
  const page = big.page.bind(big)
  big.page = (kind, after, limit) => {
    if (!saving) {
      const start = performance.now()
      saving = new Promise<number>((resolve, reject) => setImmediate(() => {
        os.box.patch('order', 'o1', { who: 'Changed' })
        os.box.settled().then(() => resolve(performance.now() - start), reject)
      }))
    }
    return page(kind, after, limit)
  }
  expect((await ask(os, '/api/boot?parts=1', 'ann')).status).toBe(200)
  // The first person in does not wait for them: the page asks for them by itself.
  const figures = await ask(os, '/api/figures', 'ann')
  expect(figures.data).toMatchObject({ overview: { currency: 'USD' } })
  expect(saving).toBeDefined()
  const waited = await saving!
  console.log('100k_SAVE', waited)
  expect(big.one('order', 'o1')?.who).toBe('Changed')
  expect(waited).toBeLessThan(300)
}, 60_000)
