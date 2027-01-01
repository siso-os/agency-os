// @vitest-environment node
// End-to-end + unit proof for unified automatic job health evaluation, silent-success fixes,
// strict owner-only authorization, and direct one-button recovery actions.
import { generateKeyPairSync } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, House, Person, Row, Supply, Table } from '../workspace/src/base/model.ts'
import { HOUR, MINUTE } from '../workspace/src/calendar/times.ts'
import { runRivalFetch } from '../workspace/src/prices/fetch.ts'
import { runRivalSearch } from '../workspace/src/prices/search.ts'
import { copiesIn } from '../workspace/src/server/copies.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { runShopJobs } from '../workspace/src/shop-jobs/runner.ts'
import { resolveShopJobs, type ShopJobId, type ShopJobRunState } from '../workspace/src/shop-jobs/spec.ts'
import { evaluateAutoJobs, parseLibraryBackupNote, type AutoJobsStatus } from '../workspace/src/watch/auto-jobs.ts'
import { Browser, came, folder, KEY, shutAll } from './workspace-ways-kit.ts'

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const PRIVATE_KEY_PEM = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString()

const SHEET_ID = 'SYNTH_SHEET_AUTO_001'
const BASE = { by: 'ann', at: 1 }

const GOODS = {
  ...BASE,
  id: 'goods',
  name: 'Hàng hoá',
  one: 'Sản phẩm',
  icon: 'Box',
  order: 1,
  views: [],
  fields: [
    { id: 'name', name: 'Tên', type: 'text' },
    { id: 'level', name: 'Tồn kho', type: 'number' },
    { id: 'cost', name: 'Giá nhập', type: 'money', currency: 'VND' },
    { id: 'price', name: 'Giá bán', type: 'money', currency: 'VND' },
    { id: 'from', name: 'Nhà cung cấp', type: 'link', to: 'sellers' },
  ],
  stock: { field: 'level', from: 'from', cost: 'cost', moves: [] },
  sell: { price: 'price' },
} as unknown as Table

const SELLERS = {
  ...BASE,
  id: 'sellers',
  name: 'Nhà cung cấp',
  one: 'Nhà cung cấp',
  order: 2,
  views: [],
  fields: [{ id: 'name', name: 'Tên', type: 'text' }],
} as unknown as Table

const SELLER_ROW: Row = {
  ...BASE,
  id: 'sup-alpha',
  table: 'sellers',
  order: 1,
  made: 1,
  values: { name: 'Nhà cung cấp A' },
}

const GOOD_ROW: Row = {
  ...BASE,
  id: 'sku-001',
  table: 'goods',
  order: 1,
  made: 1,
  values: { name: 'Máy lọc không khí FP-J30E-B', level: 3, cost: 1_000_000, price: 1_500_000, from: 'sup-alpha' },
}

const todayInVn = (now: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(now))

function healthyShopRuns(now: number): Partial<Record<ShopJobId, ShopJobRunState>> {
  const day = todayInVn(now)
  const runs: Partial<Record<ShopJobId, ShopJobRunState>> = {}
  for (const spec of resolveShopJobs(undefined)) {
    runs[spec.id] = { day, at: now - 30 * MINUTE, lastWorkAt: now - 30 * MINUTE, status: 'ok', note: 'OK' }
  }
  return runs
}

function makeSheetSupply(now: number, patch: Partial<Supply> = {}): Supply {
  return {
    id: 'sheet-ncc',
    name: 'Kho nhà cung cấp A',
    seller: 'sup-alpha',
    way: 'link',
    currency: 'VND',
    sheetId: SHEET_ID,
    tab: 'Stock',
    daily: true,
    pollIntervalMs: 30 * MINUTE,
    map: { code: 'SKU', name: 'Ten', left: 'Ton', price: 'Gia' },
    read: now - 10 * MINUTE,
    lastCheckedAt: now - 10 * MINUTE,
    lastAttemptAt: now - 10 * MINUTE,
    reads: [{ id: 'read-1', at: now - 10 * MINUTE, by: 'server', many: 1 }],
    changes: [],
    lines: [{ code: 'SKU-001', name: 'Máy lọc không khí', left: 5, price: 1_000_000 }],
    at: now - 2 * HOUR,
    by: 'ann',
    ...patch,
  }
}

function makeHeld(now: number, housePatch: Partial<House> = {}, supplies: Supply[] = [makeSheetSupply(now)]): Held {
  const base = bare({ name: 'Cửa hàng mẫu', lang: 'vi', currency: 'VND', zone: 'Asia/Ho_Chi_Minh' }, { id: 'ann', name: 'Chủ shop' })
  const staff: Person = { id: 'bob', name: 'Nhân viên bán hàng', role: 'Bán hàng', team: '', email: 'bob@example.com', access: 'member' }
  const house: House = {
    ...base.house![0]!,
    shopJobs: { runs: healthyShopRuns(now) },
    ...housePatch,
  }
  return {
    ...base,
    house: [house],
    person: [...base.person!, staff],
    table: [...(base.table ?? []), GOODS, SELLERS],
    row: [...(base.row ?? []), SELLER_ROW, GOOD_ROW],
    supply: supplies,
  }
}

async function startFakeGoogle(rows: unknown[][]) {
  let sheetCalls = 0
  const server = createServer((req, res) => {
    const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1')
    if (req.method === 'POST' && reqUrl.pathname === '/token') {
      req.resume()
      req.on('end', () => {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ access_token: 'synthetic-tok', expires_in: 3600, token_type: 'Bearer' }))
      })
      return
    }
    if (req.method === 'GET' && reqUrl.pathname.startsWith('/v4/spreadsheets/')) {
      sheetCalls += 1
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
    get sheetCalls() { return sheetCalls },
    close: () => new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  }
}

const opened: Served[] = []
afterEach(async () => {
  for (const os of opened.splice(0)) await os.close().catch(() => {})
  await shutAll()
})

describe('evaluateAutoJobs (single source of truth + silent-success fixes)', () => {
  const NOW = Date.UTC(2026, 11, 31, 4, 0, 0) // 11:00 Asia/Ho_Chi_Minh

  it('returns empty items when all automatic shop jobs are healthy', () => {
    const box = new Box(memorySource(), makeHeld(NOW))
    const status = evaluateAutoJobs({
      box,
      now: NOW,
      runs: [],
      sheetSync: { enabled: true, reason: 'ok', googleSheetSources: 1, serviceEmailState: 'known' },
      watching: { copies: { looked: NOW, many: 1, at: NOW - 5 * MINUTE, size: 1024, place: '/copies' } },
      libraryBackup: { status: 'no_work', lastRunAt: NOW - 20 * MINUTE, lastWorkAt: NOW - 2 * HOUR },
    })
    expect(status.ok).toBe(true)
    expect(status.items).toEqual([])
  })

  it('flags overdue jobs even when lastRunAt/lastAttemptAt is recent (distinguishes last_work_at from last_run_at)', () => {
    const held = makeHeld(
      NOW,
      {
        shopJobs: {
          runs: {
            ...healthyShopRuns(NOW),
            money_watch: {
              day: '2026-12-30',
              at: NOW - 5 * MINUTE,
              lastWorkAt: NOW - 30 * HOUR,
              status: 'ok',
              note: 'old',
            },
          },
        },
        rivalFetch: { on: true, lastRunAt: NOW - 5 * MINUTE, lastWorkAt: NOW - 30 * HOUR, lastStatus: 'ok' },
        rivalSearch: { on: true, ownDomains: ['example.com'], lastRunAt: NOW - 5 * MINUTE, lastWorkAt: NOW - 30 * HOUR, lastStatus: 'ok' },
      },
      [
        makeSheetSupply(NOW, {
          lastAttemptAt: NOW - 5 * MINUTE,
          lastCheckedAt: NOW - 2 * HOUR,
          read: NOW - 2 * HOUR,
          reads: [{ id: 'read-old', at: NOW - 2 * HOUR, by: 'server', many: 1 }],
        }),
      ],
    )
    held.rival = [{ id: 'riv-1', row: 'sku-001', shop: 'Shop B', url: 'https://example.com/item', seen: [], at: NOW - 30 * HOUR, by: 'ann' }]
    const box = new Box(memorySource(), held)
    const status = evaluateAutoJobs({
      box,
      now: NOW,
      runs: [],
      sheetSync: { enabled: true, reason: 'ok', googleSheetSources: 1, serviceEmailState: 'known' },
      hasSearchSource: true,
    })

    expect(status.ok).toBe(false)
    expect(status.items.map((one) => one.id).sort()).toEqual([
      'rival_fetch:overdue',
      'rival_search:overdue',
      'shop_job:money_watch:overdue',
      'supply_sheets:overdue',
    ])
    const sheetItem = status.items.find((one) => one.id === 'supply_sheets:overdue')!
    expect(sheetItem.detail).toContain('Chưa đọc xong tồn kho nhà cung cấp 2 giờ')
    expect(sheetItem.action).toEqual({ kind: 'run', label: 'Chạy ngay', target: 'supply_sheets' })
    expect(sheetItem.lastRunAt).toBe(NOW - 5 * MINUTE)
    expect(sheetItem.lastWorkAt).toBe(NOW - 2 * HOUR)
  })

  it('flags switched-off essential jobs in plain Vietnamese with one Turn back on button', () => {
    const held = makeHeld(
      NOW,
      {
        shopJobs: {
          overrides: { owner_morning: { enabled: false } },
          runs: healthyShopRuns(NOW),
        },
      },
      [
        makeSheetSupply(NOW, {
          daily: false,
          read: NOW - 18 * HOUR,
          lastCheckedAt: NOW - 18 * HOUR,
        }),
      ],
    )
    const box = new Box(memorySource(), held)
    const status = evaluateAutoJobs({
      box,
      now: NOW,
      runs: [],
      sheetSync: { enabled: true, reason: 'ok', googleSheetSources: 1, serviceEmailState: 'known' },
      haravan: { installed: true, enabled: false, hasToken: true, hasSecret: true },
    })

    expect(status.ok).toBe(false)
    const sheet = status.items.find((one) => one.id === 'supply_sheets:off')!
    expect(sheet.detail).toContain('Chưa đọc tồn kho nhà cung cấp 18 giờ')
    expect(sheet.detail).toContain('công tắc tự đọc đang tắt')
    expect(sheet.action).toEqual({ kind: 'enable', label: 'Bật lại', target: 'supply_sheets' })

    const haravan = status.items.find((one) => one.id === 'haravan_orders:off')!
    expect(haravan.detail).toContain('Haravan')
    expect(haravan.action).toEqual({ kind: 'enable', label: 'Bật lại', target: 'haravan_orders' })

    const morning = status.items.find((one) => one.id === 'shop_job:owner_morning:off')!
    expect(morning.detail).toContain('Công tắc đang tắt')
    expect(morning.action).toEqual({ kind: 'enable', label: 'Bật lại', target: 'shop_job:owner_morning' })
  })

  it('preserves lastWorkAt and reports causes when shop jobs, rival fetch, or rival search fail', async () => {
    const prevWork = NOW - 12 * HOUR
    const held = makeHeld(NOW, {
      shopJobs: {
        runs: {
          ...healthyShopRuns(NOW),
          money_watch: { day: '2026-12-30', at: prevWork, lastWorkAt: prevWork, status: 'ok', note: 'prev' },
        },
      },
      rivalFetch: { on: true, lastRunAt: prevWork, lastWorkAt: prevWork, lastStatus: 'ok' },
      rivalSearch: { on: true, ownDomains: ['example.com'], lastRunAt: prevWork, lastWorkAt: prevWork, lastStatus: 'ok' },
    })
    held.rival = [{ id: 'riv-1', row: 'sku-001', shop: 'Shop B', url: 'https://example.com/item', seen: [], at: prevWork, by: 'ann' }]
    const box = new Box(memorySource(), held)

    // 1. Failing daily shop job preserves prior lastWorkAt and reports errors: 1
    const shopRes = await runShopJobs(
      box,
      {
        money_watch: () => {
          throw new Error('boom')
        },
      },
      { now: NOW, force: ['money_watch'] },
    )
    expect(shopRes.errors).toBe(1)
    const moneyRun = box.one('house', 'house')?.shopJobs?.runs?.money_watch
    expect(moneyRun?.status).toBe('error')
    expect(moneyRun?.lastWorkAt).toBe(prevWork)
    expect(moneyRun?.lastErrorAt).toBe(NOW)

    // 2. Failing rival fetch preserves prior lastWorkAt
    await runRivalFetch(box, {
      now: () => NOW,
      force: true,
      sleep: async () => {},
      fetcher: {
        get: async () => {
          throw new Error('network down')
        },
      },
    })
    const rf = box.one('house', 'house')?.rivalFetch
    expect(rf?.lastStatus).toBe('failed')
    expect(rf?.lastWorkAt).toBe(prevWork)
    expect(rf?.lastRunAt).toBe(NOW)

    // 3. Offline rival search preserves prior lastWorkAt
    await runRivalSearch(box, {
      now: () => NOW,
      sleep: async () => {},
      source: {
        ask: async () => ({ status: 0, body: '' }),
      },
    })
    const rs = box.one('house', 'house')?.rivalSearch
    expect(rs?.lastStatus).toBe('skipped_offline')
    expect(rs?.lastWorkAt).toBe(prevWork)
    expect(rs?.lastRunAt).toBe(NOW)

    // 4. Unified evaluator reports all three failures with plain Vietnamese causes and zero partner terms
    const status = evaluateAutoJobs({
      box,
      now: NOW,
      runs: [],
      sheetSync: { enabled: true, reason: 'ok', googleSheetSources: 1, serviceEmailState: 'known' },
      hasSearchSource: true,
      libraryBackup: parseLibraryBackupNote(
        JSON.stringify({ status: 'fail', reason: 'copy_failed', lastRunAt: NOW - 5 * MINUTE, lastWorkAt: prevWork }),
      ),
    })

    expect(status.items.map((one) => one.id).sort()).toEqual([
      'library_backup:issue',
      'rival_fetch:error',
      'rival_search:error',
      'shop_job:money_watch:error',
    ])
    for (const item of status.items) {
      expect(item.severity).toBe('error')
      expect(item.detail.length).toBeGreaterThan(8)
      expect(item.action.label.length).toBeGreaterThan(2)
      const combined = `${item.title} ${item.detail} ${item.action.label}`
      expect(combined).not.toMatch(/\b(si[s]o|ha[l]o|bos|openJobs|cron|systemd)\b/i)
    }
  })

  it('ignores skipped_no_library and flags stale Library backups', () => {
    const box = new Box(memorySource(), makeHeld(NOW))
    const noLib = evaluateAutoJobs({
      box,
      now: NOW,
      runs: [],
      sheetSync: { enabled: true, reason: 'ok', googleSheetSources: 1, serviceEmailState: 'known' },
      libraryBackup: parseLibraryBackupNote(JSON.stringify({ status: 'skipped_no_library', reason: 'no_library', lastRunAt: NOW })),
    })
    expect(noLib.items).toEqual([])

    const staleLib = evaluateAutoJobs({
      box,
      now: NOW,
      runs: [],
      sheetSync: { enabled: true, reason: 'ok', googleSheetSources: 1, serviceEmailState: 'known' },
      libraryBackup: parseLibraryBackupNote(
        JSON.stringify({ status: 'no_work', lastRunAt: NOW - 5 * HOUR, lastWorkAt: NOW - 10 * HOUR }),
      ),
    })
    expect(staleLib.items).toHaveLength(1)
    expect(staleLib.items[0]?.id).toBe('library_backup:issue')
    expect(staleLib.items[0]?.detail).toContain('5 giờ')
  })
})

describe('/api/auto-jobs/status & /api/auto-jobs/action (real server HTTP integration)', () => {
  it('enforces strict owner-only auth (401 unauthenticated, 403 non-owner) and lets owner recover stopped jobs', async () => {
    const now = Date.now()
    const google = await startFakeGoogle([
      ['SKU', 'Ten', 'Ton', 'Gia'],
      ['SKU-001', 'Máy lọc không khí', '9', '1000000'],
    ])
    try {
      const saJson = JSON.stringify({
        type: 'service_account',
        client_email: 'sheets@example.com',
        private_key: PRIVATE_KEY_PEM,
        token_uri: `${google.url}/token`,
      })
      const data = folder()
      const copiesDir = join(data, 'copies')
      mkdirSync(copiesDir, { recursive: true })
      const keep = sqliteKeep(data)
      const os = await serve({
        keep,
        seal: KEY,
        copies: copiesIn(copiesDir),
        env: (name) => {
          if (name === 'GOOGLE_SHEETS_SA_JSON') return saJson
          if (name === 'GOOGLE_SHEETS_API_BASE') return google.url
          return undefined
        },
        first: () =>
          makeHeld(
            now,
            {
              shopJobs: {
                // Schedule money_watch 6 hours ahead in Vietnam time so server startup does not auto-retry it before step 3.
                overrides: {
                  owner_morning: { enabled: false },
                  money_watch: { at: ((new Date(now).getUTCHours() + 7 + 6) % 24) * 60 },
                },
                runs: {
                  ...healthyShopRuns(now),
                  money_watch: {
                    day: todayInVn(now),
                    at: now - 30 * HOUR,
                    lastWorkAt: now - 30 * HOUR,
                    status: 'error',
                    note: 'error',
                    lastErrorAt: now - 10 * MINUTE,
                  },
                },
              },
            },
            [
              makeSheetSupply(now, {
                daily: false,
                read: now - 18 * HOUR,
                lastCheckedAt: now - 18 * HOUR,
              }),
            ],
          ),
      })
      opened.push(os)

      // 1. Unauthenticated -> 401
      const anon = new Browser(os)
      const anonRes = await anon.ask('GET', '/api/auto-jobs/status')
      expect(anonRes.status).toBe(401)

      // 2. Non-owner -> 403 on both GET status and POST action (and cannot mutate switches)
      const staff = await came(os, 'bob')
      const staffGet = await staff.ask('GET', '/api/auto-jobs/status')
      expect(staffGet.status).toBe(403)
      const staffAct = await staff.ask('POST', '/api/auto-jobs/action', { kind: 'enable', target: 'supply_sheets' })
      expect(staffAct.status).toBe(403)
      expect(os.box.one('supply', 'sheet-ncc')?.daily).toBe(false)

      // 3. Owner sees stopped/off/failed jobs in plain Vietnamese
      const owner = await came(os, 'ann')
      const initial = await owner.say<AutoJobsStatus>('GET', '/api/auto-jobs/status')
      expect(initial.status).toBe(200)
      expect(initial.ok).toBe(false)
      expect(initial.items.map((one) => one.id)).toEqual(
        expect.arrayContaining(['supply_sheets:off', 'shop_job:owner_morning:off', 'shop_job:money_watch:error']),
      )

      // 4. Owner enables paused daily shop job -> clears only that item (never auto-flips other switches)
      const afterMorning = await owner.say<AutoJobsStatus>('POST', '/api/auto-jobs/action', {
        kind: 'enable',
        target: 'shop_job:owner_morning',
      })
      expect(afterMorning.status).toBe(200)
      expect(afterMorning.items.some((one) => one.id === 'shop_job:owner_morning:off')).toBe(false)
      expect(afterMorning.items.some((one) => one.id === 'supply_sheets:off')).toBe(true)

      // 5. Owner re-runs failed money_watch -> clears error and records fresh lastWorkAt
      const afterMoney = await owner.say<AutoJobsStatus>('POST', '/api/auto-jobs/action', {
        kind: 'run',
        target: 'shop_job:money_watch',
      })
      expect(afterMoney.status).toBe(200)
      expect(afterMoney.items.some((one) => one.id === 'shop_job:money_watch:error')).toBe(false)
      expect(['ok', 'quiet']).toContain(os.box.one('house', 'house')?.shopJobs?.runs?.money_watch?.status)
      expect(os.box.one('house', 'house')?.shopJobs?.runs?.money_watch?.lastWorkAt).toBeGreaterThan(now - 60_000)

      // 6. Owner turns supplier Google Sheet sync back on -> pulls from fake Google and clears supply_sheets:off
      const afterSheet = await owner.say<AutoJobsStatus>('POST', '/api/auto-jobs/action', {
        kind: 'enable',
        target: 'supply_sheets',
      })
      expect(afterSheet.status).toBe(200)
      expect(google.sheetCalls).toBeGreaterThanOrEqual(1)
      expect(os.box.one('supply', 'sheet-ncc')?.daily).toBe(true)
      expect(afterSheet.items.some((one) => one.kind === 'supply_sheets')).toBe(false)

      // 7. Library backup failure written to copies/library-status.json is immediately visible via /api/auto-jobs/status
      writeFileSync(
        join(copiesDir, 'library-status.json'),
        JSON.stringify({ status: 'fail', reason: 'copy_failed', lastRunAt: Date.now(), lastWorkAt: now - 5 * HOUR }),
      )
      const withLibFail = await owner.say<AutoJobsStatus>('GET', '/api/auto-jobs/status')
      expect(withLibFail.items.some((one) => one.id === 'library_backup:issue')).toBe(true)
    } finally {
      await google.close()
    }
  })

  it('returns ok:true with empty items on a healthy server', async () => {
    const now = Date.now()
    const data = folder()
    const keep = sqliteKeep(data)
    const os = await serve({
      keep,
      seal: KEY,
      env: (name) => (name === 'GOOGLE_SHEETS_SA_JSON' ? JSON.stringify({ type: 'service_account', client_email: 'a@example.com', private_key: PRIVATE_KEY_PEM }) : undefined),
      first: () => makeHeld(now),
    })
    opened.push(os)

    const owner = await came(os, 'ann')
    const status = await owner.say<AutoJobsStatus>('GET', '/api/auto-jobs/status')
    expect(status.status).toBe(200)
    expect(status.ok).toBe(true)
    expect(status.items).toEqual([])
  })

  it('does not silently skip rivalFetch timer when paused is a live Holds function returning null', async () => {
    const now = Date.now()
    const data = folder()
    const keep = sqliteKeep(data)
    const os = await serve({
      keep,
      seal: KEY,
      paused: () => null,
      rivalFetchTickMs: 50,
      env: (name) => (name === 'ZERO_EGRESS' ? '1' : undefined),
      first: () => makeHeld(now, { rivalFetch: { on: true } }, []),
    })
    opened.push(os)

    // Wait for at least one tick of rivalTimer
    const deadline = Date.now() + 2_000
    while (Date.now() < deadline && os.box.one('house', 'house')?.rivalFetch?.lastReason !== 'zero_egress') {
      await new Promise((r) => setTimeout(r, 30))
    }
    expect(os.box.one('house', 'house')?.rivalFetch?.lastReason).toBe('zero_egress')

    const owner = await came(os, 'ann')
    const status = await owner.say<AutoJobsStatus>('GET', '/api/auto-jobs/status')
    expect(status.items.some((one) => one.id === 'rival_fetch:egress')).toBe(true)
  })
})
