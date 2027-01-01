// Real-server HTTP proof for live Google Sheet supplier stock sync using a localhost fake Google OAuth2 + Sheets v4 server.
// Generates an ephemeral RSA keypair at runtime so no key-like material is committed.
import { generateKeyPairSync } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import type { Held, Person, Role, Row, Table } from '../workspace/src/base/model.ts'
import { draftOf } from '../workspace/src/roles/ready.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { onNode } from '../workspace/src/server/start.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import type { Supply } from '../workspace/src/supply/kinds.ts'
import { bare } from '../workspace/src/bare.ts'
import { folder, KEY, shutAll, edit } from './workspace-ways-kit.ts'
import { waiting } from './supply-fixture.ts'

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const PRIVATE_KEY_PEM = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()

interface FakeGoogle {
  url: string
  tokenCalls: number
  sheetCalls: number
  setRows(rows: unknown[][]): void
  setNextStatus(status: number | null): void
  setTokenStatus(status: number | null): void
  close(): Promise<void>
}

async function startFakeGoogle(initialRows: unknown[][]): Promise<FakeGoogle> {
  let rows = initialRows
  let nextStatus: number | null = null
  let tokenStatus: number | null = null
  let tokenCalls = 0
  let sheetCalls = 0

  const server = createServer((req, res) => {
    const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1')
    if (req.method === 'POST' && reqUrl.pathname === '/token') {
      tokenCalls += 1
      req.resume()
      req.on('end', () => {
        if (tokenStatus !== null) {
          res.writeHead(tokenStatus, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ error: `http_${tokenStatus}` }))
          return
        }
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ access_token: 'synthetic-tok', expires_in: 3600, token_type: 'Bearer' }))
      })
      return
    }
    if (req.method === 'GET' && reqUrl.pathname.startsWith('/v4/spreadsheets/')) {
      sheetCalls += 1
      if (req.headers.authorization !== 'Bearer synthetic-tok') {
        res.writeHead(401, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ error: { code: 401, message: 'Missing token' } }))
        return
      }
      if (nextStatus !== null) {
        const status = nextStatus
        res.writeHead(status, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ error: { code: status, message: `Fake Google HTTP ${status}` } }))
        return
      }
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ range: 'Stock!A1:ZZ', majorDimension: 'ROWS', values: rows }))
      return
    }
    res.writeHead(404).end()
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const port = (server.address() as AddressInfo).port
  return {
    url: `http://127.0.0.1:${port}`,
    get tokenCalls() { return tokenCalls },
    get sheetCalls() { return sheetCalls },
    setRows(next) { rows = next },
    setNextStatus(status) { nextStatus = status },
    setTokenStatus(status) { tokenStatus = status },
    close: () => new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  }
}

const SHEET_ID = 'SYNTH_SHEET_LIVE_0001'
const BASE = { by: 'ann', at: 1 }
const GOODS = {
  ...BASE,
  id: 'goods',
  name: 'Goods',
  one: 'Item',
  icon: 'Box',
  order: 1,
  views: [],
  fields: [
    { id: 'name', name: 'Name', type: 'text' },
    { id: 'level', name: 'In stock', type: 'number' },
    { id: 'cost', name: 'Cost', type: 'money', currency: 'VND' },
    { id: 'price', name: 'Price', type: 'money', currency: 'VND' },
    { id: 'from', name: 'Supplier', type: 'link', to: 'sellers' },
  ],
  stock: { field: 'level', from: 'from', cost: 'cost', moves: [] },
  sell: { price: 'price' },
} as unknown as Table
const SELLERS = {
  ...BASE,
  id: 'sellers',
  name: 'Suppliers',
  one: 'Supplier',
  order: 2,
  views: [],
  fields: [{ id: 'name', name: 'Name', type: 'text' }],
} as unknown as Table
const SELLER_ROW = {
  ...BASE,
  id: 'sup-alpha',
  table: 'sellers',
  order: 1,
  made: 1,
  values: { name: 'Alpha Wholesale Hidden' },
} as Row

const makeLines = (qty = 5, price = 100_000, count = 10) =>
  Array.from({ length: count }, (_, i) => ({
    code: `SKU-${i + 1}`,
    name: `Product ${i + 1}`,
    left: qty,
    price,
  }))

const makeSheetRows = (qty = 5, price = 100_000, count = 10, priceOverrides: Record<number, number> = {}) => [
  ['Note row above header'],
  ['Mã', 'Tên', 'Tồn', 'Giá'],
  ...Array.from({ length: count }, (_, i) => [`SKU-${i + 1}`, `Product ${i + 1}`, qty, priceOverrides[i] ?? price]),
]

const makeHeld = (supply: Supply): Held => {
  const base = bare({ name: 'Test Shop', currency: 'VND', lang: 'vi' }, { id: 'ann', name: 'Ann' })
  const sellerRole: Role = {
    ...draftOf({ one: () => undefined, all: () => [] } as never, 'sales', false),
    id: 'role-seller',
    name: 'Seller',
    order: 1,
    hideSuppliers: true,
    opens: ['sell'],
    tables: { goods: { sees: 'all', make: false, change: false, drop: false, money: 'hidden' } },
    ...BASE,
  } as unknown as Role
  const people: Person[] = [
    ...base.person!,
    { id: 'olga', name: 'Olga', role: '', team: '', email: 'olga@example.test', access: 'owner' },
    { id: 'seller1', name: 'Seller One', role: '', team: '', email: 'seller@example.test', access: 'member', roles: ['role-seller'] },
  ]
  return {
    ...base,
    person: people,
    role: [sellerRole],
    table: [GOODS, SELLERS],
    row: [SELLER_ROW],
    supply: [supply],
  }
}

const makeSupply = (overrides: Partial<Supply> = {}): Supply => ({
  id: 'live-sheet-1',
  name: 'Alpha Sheet',
  seller: 'sup-alpha',
  way: 'link',
  url: `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit`,
  sheetId: SHEET_ID,
  tab: 'Stock',
  headerRow: 2,
  decimalMark: ',',
  pollIntervalMs: 120,
  daily: true,
  feedBy: 'ann',
  currency: 'VND',
  map: { code: 'Mã', name: 'Tên', left: 'Tồn', price: 'Giá' },
  lines: makeLines(5, 100_000, 10),
  read: Date.now() - 10_000,
  reads: [{ id: 'init-read', at: Date.now() - 10_000, by: 'ann', many: 10 }],
  changes: [],
  by: 'ann',
  at: 1,
  ...overrides,
})

interface LiveServer {
  baseUrl: string
  os: Served
  data: string
  close(): Promise<void>
}

async function startLiveServer(data: string, supply: Supply, fakeUrl: string | null, extraEnv: Record<string, string | undefined> = {}): Promise<LiveServer> {
  const keep = sqliteKeep(data)
  const sa = fakeUrl
    ? JSON.stringify({
        client_email: 'sheets-sync@example.test',
        private_key: PRIVATE_KEY_PEM,
        token_uri: `${fakeUrl}/token`,
      })
    : undefined
  const envMap: Record<string, string | undefined> = {
    ...(sa ? { GOOGLE_SHEETS_SA_JSON: sa } : {}),
    ...(fakeUrl ? { GOOGLE_SHEETS_API_BASE: fakeUrl } : {}),
    ...extraEnv,
  }
  const serveOptions = {
    keep,
    first: () => makeHeld(supply),
    seal: KEY,
    env: (name: string) => envMap[name],
    listsTickMs: 60,
  } as Parameters<typeof serve>[0]
  const os = await serve(serveOptions)
  const httpServer: Server = createServer(onNode((req, from) => os.fetch(req, from)))
  await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve))
  const port = (httpServer.address() as AddressInfo).port
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    os,
    data,
    async close() {
      await new Promise<void>((resolve) => { httpServer.close(() => resolve()); httpServer.closeAllConnections() })
      await os.close()
    },
  }
}

class HttpBrowser {
  private cookie = ''
  private readonly baseUrl: string
  constructor(baseUrl: string) { this.baseUrl = baseUrl }
  async signIn(os: Served, person: string) {
    const token = (await os.link(person)).split('/').at(-1)!
    const res = await fetch(`${this.baseUrl}/api/door`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: this.baseUrl },
      body: JSON.stringify({ link: token }),
    })
    expect(res.status).toBe(200)
    const setCookie = res.headers.getSetCookie().map((c) => c.split(';')[0]!).join('; ')
    this.cookie = setCookie
  }
  async get(path: string) {
    const res = await fetch(`${this.baseUrl}${path}`, { headers: { cookie: this.cookie } })
    const body = await res.text()
    return { status: res.status, text: body, json: body ? JSON.parse(body) : null }
  }
  async post(path: string, body: unknown) {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: this.baseUrl, cookie: this.cookie },
      body: JSON.stringify(body),
    })
    const text = await res.text()
    return { status: res.status, text, json: text ? JSON.parse(text) : null }
  }
}

async function waitFor<T>(fn: () => Promise<T>, pred: (value: T) => boolean, timeoutMs = 4_000): Promise<T> {
  const deadline = Date.now() + timeoutMs
  let last = await fn()
  while (!pred(last) && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 40))
    last = await fn()
  }
  return last
}

const cleanups: (() => Promise<void>)[] = []
afterEach(async () => {
  for (const fn of cleanups.splice(0).reverse()) await fn().catch(() => {})
  await shutAll()
})

describe('live Google Sheet supplier stock sync over HTTP', () => {
  it('polls on the server interval and serves the updated stock number and read time over HTTP', async () => {
    const fake = await startFakeGoogle(makeSheetRows(5, 100_000, 10))
    cleanups.push(() => fake.close())
    const dir = folder()
    const supply = makeSupply()
    const live = await startLiveServer(dir, supply, fake.url)
    cleanups.push(() => live.close())

    const ann = new HttpBrowser(live.baseUrl)
    await ann.signIn(live.os, 'ann')

    const before = await ann.get('/api/all')
    expect(before.status).toBe(200)
    const beforeSupply = before.json.held.supply.find((s: Supply) => s.id === 'live-sheet-1') as Supply
    expect(beforeSupply.lines[0]!.left).toBe(5)
    const initialRead = beforeSupply.read!

    // Change stock in fake Google Sheet from 5 -> 19 and wait for one polling interval
    fake.setRows(makeSheetRows(19, 100_000, 10))
    const afterSupply = await waitFor(
      async () => ((await ann.get('/api/all')).json.held.supply.find((s: Supply) => s.id === 'live-sheet-1')) as Supply,
      (s) => s.lines[0]?.left === 19 && (s.read ?? 0) > initialRead,
    )
    expect(afterSupply.lines[0]!.left).toBe(19)
    expect(afterSupply.read!).toBeGreaterThan(initialRead)
    expect(afterSupply.changes.some((c) => c.code === 'SKU-1' && c.what === 'left' && c.was === 5 && c.now === 19)).toBe(true)

    const syncStatus = await ann.get('/api/supply/sync')
    expect(syncStatus.status).toBe(200)
    expect(syncStatus.json).toMatchObject({ enabled: true, reason: 'ok', googleSheetSources: 1 })

    // Words under the stock heading say it too, as they do in a file.
    const worded = makeSheetRows(19, 100_000, 10); worded[2]![2] = 'CÒN HÀNG'; worded[3]![2] = 'HẾT HÀNG'; worded[4]![2] = 'Còn 2 cái'
    fake.setRows(worded)
    const said = await waitFor(
      async () => ((await ann.get('/api/all')).json.held.supply.find((s: Supply) => s.id === 'live-sheet-1')) as Supply,
      (s) => s.lines[1]?.left === 0,
    )
    expect(said.lines.slice(0, 4).map((line) => [line.has, line.left])).toEqual([[true, undefined], [undefined, 0], [undefined, 2], [undefined, 19]])
  })

  it('holds a 35% price jump at the old price until an authorized second person approves it', async () => {
    const fake = await startFakeGoogle(makeSheetRows(5, 100_000, 10, { 0: 135_000 }))
    cleanups.push(() => fake.close())
    const dir = folder()
    const live = await startLiveServer(dir, makeSupply(), fake.url)
    cleanups.push(() => live.close())

    const ann = new HttpBrowser(live.baseUrl)
    await ann.signIn(live.os, 'ann')
    const olga = new HttpBrowser(live.baseUrl)
    await olga.signIn(live.os, 'olga')

    const heldSupply = await waitFor(
      async () => ((await olga.get('/api/all')).json.held.supply.find((s: Supply) => s.id === 'live-sheet-1')) as Supply,
      (s) => waiting(s).some((h) => h.code === 'SKU-1' && h.now === 135_000),
    )
    // Old price stays in use meanwhile
    expect(heldSupply.lines[0]!.price).toBe(100_000)
    expect(waiting(heldSupply)).toMatchObject([{ code: 'SKU-1', was: 100_000, now: 135_000, deltaPct: 35, hold: 'price-swing', fed: 'ann' }])

    // Source feeder cannot approve her own held price
    const ids = new Set(waiting(heldSupply).map((h) => h.id))
    const approvePayload = (who: string, reason: string): Supply => ({
      ...heldSupply,
      lines: heldSupply.lines.map((l) => (l.code === 'SKU-1' ? { ...l, price: 135_000 } : l)),
      heldPriceCount: 0,
      heldPrices: heldSupply.heldPrices!.map((h) =>
        ids.has(h.id) ? { ...h, status: 'accepted' as const, decidedBy: who, decidedAt: Date.now(), reason } : h,
      ),
    })
    const selfRes = await ann.post('/api/changes', { changes: [edit('supply', heldSupply, approvePayload('ann', 'self'))] })
    expect(selfRes.status).toBeGreaterThanOrEqual(400)

    // Authorized second person approves it -> new price applies
    const okRes = await olga.post('/api/changes', { changes: [edit('supply', heldSupply, approvePayload('olga', 'Confirmed new supplier price'))] })
    expect(okRes.status).toBe(200)
    const afterApprove = (await olga.get('/api/all')).json.held.supply.find((s: Supply) => s.id === 'live-sheet-1') as Supply
    expect(afterApprove.lines[0]!.price).toBe(135_000)
    expect(afterApprove.heldPriceCount).toBe(0)
  })

  it('holds a pull with over 10% missing codes and keeps the last good stock', async () => {
    // Drop 2 of 10 codes (20% missing)
    const fake = await startFakeGoogle(makeSheetRows(5, 100_000, 8))
    cleanups.push(() => fake.close())
    const dir = folder()
    const live = await startLiveServer(dir, makeSupply(), fake.url)
    cleanups.push(() => live.close())

    const ann = new HttpBrowser(live.baseUrl)
    await ann.signIn(live.os, 'ann')

    const heldSupply = await waitFor(
      async () => ((await ann.get('/api/all')).json.held.supply.find((s: Supply) => s.id === 'live-sheet-1')) as Supply,
      (s) => Boolean(s.held),
    )
    expect(heldSupply.lines).toHaveLength(10)
    expect(heldSupply.held?.lines).toHaveLength(8)
    expect(heldSupply.reads.at(-1)?.wrong).toBe('missing')
  })

  it('survives Google 500 then 403, keeps old stock, exposes the error, and recovers', async () => {
    const fake = await startFakeGoogle(makeSheetRows(5, 100_000, 10))
    fake.setNextStatus(500)
    cleanups.push(() => fake.close())
    const dir = folder()
    const live = await startLiveServer(dir, makeSupply(), fake.url)
    cleanups.push(() => live.close())

    const ann = new HttpBrowser(live.baseUrl)
    await ann.signIn(live.os, 'ann')

    // 500 error recorded, old stock intact
    const after500 = await waitFor(
      async () => ((await ann.get('/api/all')).json.held.supply.find((s: Supply) => s.id === 'live-sheet-1')) as Supply,
      (s) => s.reads.at(-1)?.wrong === 'sheet_http',
    )
    expect(after500.lines).toHaveLength(10)
    expect(after500.lines[0]!.left).toBe(5)

    // 403 error recorded, old stock intact
    fake.setNextStatus(403)
    const after403 = await waitFor(
      async () => ((await ann.get('/api/all')).json.held.supply.find((s: Supply) => s.id === 'live-sheet-1')) as Supply,
      (s) => s.reads.at(-1)?.wrong === 'sheet_auth',
    )
    expect(after403.lines).toHaveLength(10)
    expect(after403.lines[0]!.left).toBe(5)

    // Google recovers with updated data -> clears error and updates stock
    fake.setNextStatus(null)
    fake.setRows(makeSheetRows(12, 100_000, 10))
    const recovered = await waitFor(
      async () => ((await ann.get('/api/all')).json.held.supply.find((s: Supply) => s.id === 'live-sheet-1')) as Supply,
      (s) => !s.reads.at(-1)?.wrong && s.lines[0]?.left === 12,
    )
    expect(recovered.lines[0]!.left).toBe(12)
  })

  it('does not double-import after server restart when the sheet is unchanged', async () => {
    const fake = await startFakeGoogle(makeSheetRows(9, 100_000, 10))
    cleanups.push(() => fake.close())
    const dir = folder()

    let live = await startLiveServer(dir, makeSupply(), fake.url)
    const ann1 = new HttpBrowser(live.baseUrl)
    await ann1.signIn(live.os, 'ann')
    const afterFirst = await waitFor(
      async () => ((await ann1.get('/api/all')).json.held.supply.find((s: Supply) => s.id === 'live-sheet-1')) as Supply,
      (s) => s.lines[0]?.left === 9 && Boolean(s.lastChecksum),
    )
    const readCountAfterFirst = afterFirst.reads.length
    const changeCountAfterFirst = afterFirst.changes.length
    await live.close()

    // Restart on the same SQLite data directory with identical sheet content
    live = await startLiveServer(dir, makeSupply(), fake.url)
    cleanups.push(() => live.close())
    const ann2 = new HttpBrowser(live.baseUrl)
    await ann2.signIn(live.os, 'ann')

    // Wait across several polling intervals after restart
    await new Promise((r) => setTimeout(r, 350))
    const afterRestart = (await ann2.get('/api/all')).json.held.supply.find((s: Supply) => s.id === 'live-sheet-1') as Supply
    expect(afterRestart.reads.length).toBe(readCountAfterFirst)
    expect(afterRestart.changes.length).toBe(changeCountAfterFirst)
    expect(afterRestart.lines[0]!.left).toBe(9)
  })

  it('never leaks cost price or supplier name to a signed-in seller, and stays quiet without a key', async () => {
    const dir = folder()
    const live = await startLiveServer(dir, makeSupply(), null)
    cleanups.push(() => live.close())

    const ann = new HttpBrowser(live.baseUrl)
    await ann.signIn(live.os, 'ann')
    const status = await ann.get('/api/supply/sync')
    expect(status.status).toBe(200)
    expect(status.json).toMatchObject({ enabled: false, reason: 'no_key', googleSheetSources: 1 })

    const seller = new HttpBrowser(live.baseUrl)
    await seller.signIn(live.os, 'seller1')
    const sellerAll = await seller.get('/api/all')
    expect(sellerAll.status).toBe(200)
    expect(sellerAll.text).not.toContain('Alpha Wholesale Hidden')
    expect(sellerAll.text).not.toContain('100000')
    expect(sellerAll.text).not.toContain(SHEET_ID)
    expect(sellerAll.json.held.supply ?? []).toHaveLength(0)

    const sellerBoot = await seller.get('/api/boot')
    expect(sellerBoot.status).toBe(200)
    expect(sellerBoot.text).not.toContain('Alpha Wholesale Hidden')
    expect(sellerBoot.text).not.toContain('100000')

    const sellerSync = await seller.get('/api/supply/sync')
    expect(sellerSync.status).toBeGreaterThanOrEqual(400)
  })

  it('supports pull-now, recovers on unchanged rows after 500, strips sheet metadata for noSupplierPrices, and leaves file uploads untouched', async () => {
    const fake = await startFakeGoogle(makeSheetRows(5, 100_000, 10))
    fake.setNextStatus(500)
    cleanups.push(() => fake.close())
    const dir = folder()
    const baseHeld = makeHeld(makeSupply({ pollIntervalMs: 3_600_000, daily: false }))
    const fileSupply: Supply = {
      id: 'file-upload-1',
      name: 'Manual File',
      seller: 'sup-alpha',
      way: 'file',
      currency: 'VND',
      lines: [{ code: 'F-1', name: 'File Item', left: 3, price: 50_000 }],
      read: Date.now() - 10_000,
      reads: [{ id: 'file-r1', at: Date.now() - 10_000, by: 'ann', many: 1 }],
      changes: [],
      by: 'ann',
      at: 1,
    }
    const noPriceRole: Role = {
      ...draftOf({ one: () => undefined, all: () => [] } as never, 'sales', false),
      id: 'role-no-price',
      name: 'No Supplier Prices',
      order: 2,
      opens: ['supply'],
      hideSuppliers: false,
      noSupplierPrices: true,
      tables: { goods: { sees: 'all', make: false, change: false, drop: false, money: 'hidden' } },
      ...BASE,
    } as unknown as Role
    const keep = sqliteKeep(dir)
    const sa = JSON.stringify({ client_email: 'sheets-sync@example.test', private_key: PRIVATE_KEY_PEM, token_uri: `${fake.url}/token` })
    const envMap: Record<string, string | undefined> = { GOOGLE_SHEETS_SA_JSON: sa, GOOGLE_SHEETS_API_BASE: fake.url }
    const os = await serve({
      keep,
      first: () => ({
        ...baseHeld,
        role: [...baseHeld.role!, noPriceRole],
        person: [...baseHeld.person!, { id: 'viewer1', name: 'Viewer One', role: '', team: '', email: 'viewer@example.test', access: 'member', roles: ['role-no-price'] }],
        supply: [...baseHeld.supply!, fileSupply],
      }),
      seal: KEY,
      env: (name: string) => envMap[name],
      listsTickMs: 60,
    } as Parameters<typeof serve>[0])
    const httpServer: Server = createServer(onNode((req, from) => os.fetch(req, from)))
    await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve))
    const baseUrl = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`
    cleanups.push(async () => {
      await new Promise<void>((resolve) => { httpServer.close(() => resolve()); httpServer.closeAllConnections() })
      await os.close()
    })

    const ann = new HttpBrowser(baseUrl)
    await ann.signIn(os, 'ann')
    const viewer = new HttpBrowser(baseUrl)
    await viewer.signIn(os, 'viewer1')

    // Manual pull-now triggers immediate fetch even with daily: false and 1h interval
    const before = (await ann.get('/api/all')).json.held.supply.find((s: Supply) => s.id === 'live-sheet-1') as Supply
    expect(before.reads).toHaveLength(1)
    const ask1 = await ann.post('/api/changes', { changes: [edit('supply', before, { ...before, ask: Date.now() })] })
    expect(ask1.status).toBe(200)
    const failed = await waitFor(
      async () => ((await ann.get('/api/all')).json.held.supply.find((s: Supply) => s.id === 'live-sheet-1')) as Supply,
      (s) => s.reads.at(-1)?.wrong === 'sheet_http',
    )
    expect(failed.lines[0]!.left).toBe(5)

    // Google recovers with UNCHANGED rows -> pull-now clears error
    fake.setNextStatus(null)
    const ask2 = await ann.post('/api/changes', { changes: [edit('supply', failed, { ...failed, ask: Date.now() + 5 })] })
    expect(ask2.status).toBe(200)
    const recovered = await waitFor(
      async () => ((await ann.get('/api/all')).json.held.supply.find((s: Supply) => s.id === 'live-sheet-1')) as Supply,
      (s) => !s.reads.at(-1)?.wrong && s.reads.length > failed.reads.length,
    )
    expect(recovered.lines[0]!.left).toBe(5)

    // File upload source stays untouched
    const fileAfter = (await ann.get('/api/all')).json.held.supply.find((s: Supply) => s.id === 'file-upload-1') as Supply
    expect(fileAfter.reads).toHaveLength(1)
    expect(fileAfter.lines[0]!.left).toBe(3)

    // Role with noSupplierPrices (without hideSuppliers) gets sheet metadata and prices stripped, and >=400 on /api/supply/sync
    const viewerAll = await viewer.get('/api/all')
    expect(viewerAll.status).toBe(200)
    expect(viewerAll.text).not.toContain(SHEET_ID)
    expect(viewerAll.text).not.toContain('100000')
    expect((await viewer.get('/api/supply/sync')).status).toBeGreaterThanOrEqual(400)
  })

  it('overwrites lastCheckedAt on unchanged (skipped) Google Sheet polls without appending to reads[], and waits the full interval', async () => {
    const fake = await startFakeGoogle(makeSheetRows(5, 100_000, 10))
    cleanups.push(() => fake.close())
    const dir = folder()
    const live = await startLiveServer(dir, makeSupply({ pollIntervalMs: 300 }), fake.url)
    cleanups.push(() => live.close())

    const ann = new HttpBrowser(live.baseUrl)
    await ann.signIn(live.os, 'ann')

    const first = await waitFor(
      async () => ((await ann.get('/api/all')).json.held.supply.find((s: Supply) => s.id === 'live-sheet-1')) as Supply,
      (s) => s.reads.length >= 2 && Boolean(s.lastCheckedAt),
    )
    const afterFirstRead = first.read!
    const afterFirstChecked = first.lastCheckedAt!
    const readCountAfterFirst = first.reads.length
    expect(fake.sheetCalls).toBe(1)

    const second = await waitFor(
      async () => ((await ann.get('/api/all')).json.held.supply.find((s: Supply) => s.id === 'live-sheet-1')) as Supply,
      (s) => (s.lastCheckedAt ?? 0) > afterFirstChecked,
    )
    expect(second.read!).toBeGreaterThan(afterFirstRead)
    expect(second.reads.length).toBe(readCountAfterFirst)
    expect(second.reads.at(-1)?.wrong).toBeUndefined()
    // Should not hammer the sheet API between polls when unchanged.
    expect(fake.sheetCalls).toBe(2)
  })
})
