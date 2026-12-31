// @vitest-environment node
// Wave 3 core performance & search proofs:
// 1. Dedicated WAL reader-pool concurrent read+write throughput (zero SQLITE_BUSY, incremental auto-vacuum)
// 2. FTS5 1-2 char Vietnamese ("áo", "ly", "đá", "cà") & CJK ("茶", "咖啡") search accuracy + <= 30ms p95
// 3. Planted hidden-field ACL leak test (indexTextFor stripping + FTS5 pre-filter -> 0 hits for restricted roles)
// 4. Executable agency-bench.mjs CLI + fail-closed > 1.25x ratchet regression check
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Worker } from 'node:worker_threads'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { fold } from '../workspace/src/base/fold.ts'
import type { Held, Order, Person, Role, Row, SearchHit, Table } from '../workspace/src/base/model.ts'
import { findBigKind } from '../workspace/src/server/big-query.ts'
import { indexTextFor } from '../workspace/src/server/big-tables.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import type { Written } from '../workspace/src/server/sql.ts'
import { turns } from '../workspace/src/server/turns.ts'
import { evaluateRatchet } from '../bin/agency-bench.mjs'

const THIS_DIR = dirname(fileURLToPath(import.meta.url))
const BENCH_CLI = resolve(THIS_DIR, '../bin/agency-bench.mjs')

const tempDirs: string[] = []
const servers: Served[] = []

afterEach(async () => {
  for (const s of servers.splice(0)) await s.close().catch(() => {})
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function scratchDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

function p95(samples: number[]): number {
  const sorted = [...samples].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(0.95 * sorted.length) - 1))] ?? 0
}

describe('Wave 3: SQLite WAL reader-pool, FTS5 VN/CJK + ACL pre-filter, and agency-bench ratchet', () => {
  it('1. serves concurrent WAL reader + writer throughput with zero SQLITE_BUSY and incremental auto-vacuum', async () => {
    const dir = scratchDir('w3-wal-pool-')
    const keep = sqliteKeep(dir)
    try {
      // Brand-new DB enables incremental auto-vacuum cleanly (mode 2) + WAL mode.
      const pragmas = keep.readOnly!((r) => {
        let av = -1
        let jm = ''
        let qo = -1
        for (const row of r('PRAGMA auto_vacuum')) av = Number(Object.values(row)[0])
        for (const row of r('PRAGMA journal_mode')) jm = String(Object.values(row)[0]).toLowerCase()
        for (const row of r('PRAGMA query_only')) qo = Number(Object.values(row)[0])
        return { av, jm, qo }
      })
      expect(pragmas.av).toBe(2)
      expect(pragmas.jm).toBe('wal')
      expect(pragmas.qo).toBe(1)

      const baseAt = 1_767_000_000_000
      const house = { id: 'house', name: 'Concurrent Shop', currency: 'VND', zone: 'UTC', lang: 'vi' }
      let logN = 1
      await keep.write([{ n: logN, id: 'init-house', of: 'house', item: 'house', by: 'owner', at: baseAt, was: null, now: house, whole: house }] as unknown as Written[])

      // Seed 1,000 orders in batches.
      for (let b = 0; b < 10; b += 1) {
        const batch: Written[] = []
        for (let i = 0; i < 100; i += 1) {
          const idx = b * 100 + i
          const id = `ord-${String(idx).padStart(5, '0')}`
          const order: Order = {
            id,
            number: `DH-${idx}`,
            who: `Khách ${idx}`,
            by: 'owner',
            at: baseAt + idx * 10,
            currency: 'VND',
            state: 'confirmed',
            steps: [],
            lines: [{ id: `l-${idx}`, words: 'Áo sơ mi', count: 1, price: 100_000, tax: '0' }],
          }
          logN += 1
          batch.push({ n: logN, id: `c-${logN}`, of: 'order', item: id, by: 'owner', at: order.at, was: null, now: order, whole: order } as unknown as Written)
        }
        await keep.write(batch)
      }
      await keep.big!.ready()

      // Launch a concurrent Worker reading continuously on its own read-only WAL handle while we write + read concurrently.
      const readerCode = `
        const { parentPort, workerData } = require('node:worker_threads')
        const { DatabaseSync } = require('node:sqlite')
        const db = new DatabaseSync(workerData.file, { readOnly: true })
        db.exec('PRAGMA query_only = ON; PRAGMA busy_timeout = 5000;')
        const stmt = db.prepare("SELECT id, value FROM items WHERE kind = 'order' ORDER BY id DESC LIMIT 50")
        let reads = 0, busy = 0, run = true
        parentPort.on('message', (m) => {
          if (m === 'stop') { run = false; db.close(); parentPort.postMessage({ reads, busy }) }
        })
        function step() {
          if (!run) return
          for (let i = 0; i < 5 && run; i++) {
            try { stmt.all(); reads++ }
            catch (e) { if (e && (e.errcode === 5 || e.errcode === 6)) busy++ }
          }
          if (run) setImmediate(step)
        }
        parentPort.postMessage('ready')
        step()
      `
      const worker = new Worker(readerCode, { eval: true, workerData: { file: join(dir, 'business.db') } })
      await new Promise<void>((res, rej) => {
        worker.once('message', (m) => (m === 'ready' ? res() : rej(new Error(String(m)))))
        worker.once('error', rej)
      })

      const sched = turns()
      const writeLat: number[] = []
      const readLat: number[] = []
      let busyErrors = 0

      for (let i = 0; i < 50; i += 1) {
        const id = `live-${i}`
        const at = baseAt + 500_000 + i * 10
        const order: Order = {
          id,
          number: `LIVE-${i}`,
          who: `Concurrent Buyer ${i}`,
          by: 'owner',
          at,
          currency: 'VND',
          state: 'confirmed',
          steps: [],
          lines: [{ id: `ll-${i}`, words: 'Ly đá', count: 1, price: 45_000, tax: '0' }],
        }
        logN += 1
        const tw = performance.now()
        try {
          await sched.inTurn(() => keep.write([{ n: logN, id: `live-c-${logN}`, of: 'order', item: id, by: 'owner', at, was: null, now: order, whole: order } as unknown as Written]))
          writeLat.push(performance.now() - tw)
        } catch (err) {
          if (err && ((err as { errcode?: number }).errcode === 5 || (err as { errcode?: number }).errcode === 6)) busyErrors += 1
          else throw err
        }

        const tr = performance.now()
        const snapCount = await sched.readOnly(async () => {
          const page = keep.big!.pageByAt('order', 50)
          expect(page.length).toBe(50)
          return keep.readOnly!((r) => {
            let n = 0
            for (const row of r("SELECT COUNT(*) AS n FROM items WHERE kind = 'order'")) n = Number(row.n)
            return n
          })
        })
        readLat.push(performance.now() - tr)
        expect(snapCount).toBe(1000 + i + 1)
      }

      const workerStats = await new Promise<{ reads: number; busy: number }>((res, rej) => {
        worker.once('message', res)
        worker.once('error', rej)
        worker.postMessage('stop')
      })
      await worker.terminate()
      await sched.idle()

      expect(busyErrors).toBe(0)
      expect(workerStats.busy).toBe(0)
      expect(workerStats.reads).toBeGreaterThan(20)
      expect(p95(readLat)).toBeLessThan(50)
      expect(keep.big!.one('order', 'live-49')?.number).toBe('LIVE-49')
    } finally {
      await keep.close()
    }
  }, 30_000)

  it('2. matches 1-2 char Vietnamese ("áo", "ly", "đá", "cà") and CJK ("茶", "咖啡") via FTS5 at <= 30ms p95', async () => {
    const dir = scratchDir('w3-fts5-vn-cjk-')
    const keep = sqliteKeep(dir)
    const baseAt = 1_767_000_000_000
    const start = bare({ name: 'VN & CJK Tea House', currency: 'VND', zone: 'UTC', lang: 'vi' }, { id: 'ann', name: 'Ann Owner' })
    const goodsTable: Table = {
      id: 'goods',
      name: 'Products',
      one: 'Product',
      icon: 'Package',
      order: 1,
      views: [],
      by: 'ann',
      at: baseAt,
      fields: [
        { id: 'name', name: 'Name', type: 'text' },
        { id: 'sku', name: 'SKU', type: 'text' },
        { id: 'price', name: 'Price', type: 'number' },
      ],
      sell: { price: 'price', code: 'sku' },
    }
    const rows: Row[] = [
      { id: 'r-ao', table: 'goods', order: 1, by: 'ann', at: baseAt + 10, made: baseAt + 10, values: { name: 'Áo sơ mi lụa trắng', sku: 'VN-AO-1', price: 250_000 } },
      { id: 'r-ly', table: 'goods', order: 2, by: 'ann', at: baseAt + 20, made: baseAt + 20, values: { name: 'Ly thủy tinh chịu nhiệt', sku: 'VN-LY-1', price: 85_000 } },
      { id: 'r-da', table: 'goods', order: 3, by: 'ann', at: baseAt + 30, made: baseAt + 30, values: { name: 'Cà phê sữa đá truyền thống', sku: 'VN-DA-1', price: 35_000 } },
      { id: 'r-tea', table: 'goods', order: 4, by: 'ann', at: baseAt + 40, made: baseAt + 40, values: { name: '高山绿茶礼盒', sku: 'CJK-TEA-1', price: 420_000 } },
      { id: 'r-coffee', table: 'goods', order: 5, by: 'ann', at: baseAt + 50, made: baseAt + 50, values: { name: '手冲精选咖啡豆', sku: 'CJK-COF-1', price: 380_000 } },
      // Add 2,500 background catalog rows so a full scan would be visibly slower than indexed FTS5.
      ...Array.from({ length: 2_500 }, (_, i): Row => ({
        id: `r-bg-${String(i).padStart(5, '0')}`,
        table: 'goods',
        order: 10 + i,
        by: 'ann',
        at: baseAt + 100 + i,
        made: baseAt + 100 + i,
        values: { name: `Generic Merchandise Item ${i}`, sku: `BG-${i}`, price: 10_000 + i },
      })),
    ]
    const held: Held = { ...start, table: [...(start.table ?? []), goodsTable], row: rows }
    const os = await serve({ keep, first: () => held, who: () => 'ann' })
    servers.push(os)
    await keep.big!.ready()

    const cases: { q: string; expectedId: string }[] = [
      { q: 'áo', expectedId: 'r-ao' },
      { q: 'ly', expectedId: 'r-ly' },
      { q: 'đá', expectedId: 'r-da' },
      { q: 'cà', expectedId: 'r-da' },
      { q: '茶', expectedId: 'r-tea' },
      { q: '咖啡', expectedId: 'r-coffee' },
    ]

    const tables = new Map([[goodsTable.id, goodsTable]])
    const samples: number[] = []
    for (let round = 0; round < 10; round += 1) {
      for (const { q, expectedId } of cases) {
        const tokens = fold(q).split(/\s+/).filter(Boolean)
        const fits = (text: string) => { const f = fold(text); return tokens.every((tok) => f.includes(tok)) }
        const t0 = performance.now()
        const hits = findBigKind({
          big: keep.big!,
          kind: 'row',
          tokens,
          per: 5,
          safe: (_k, item) => item,
          fits,
          tables,
          say: (en) => en,
        })
        samples.push(performance.now() - t0)
        expect(hits, `query "${q}"`).not.toBeNull()
        expect(hits!.some((h) => h.id === expectedId), `query "${q}" should match ${expectedId}`).toBe(true)
      }
    }

    // Also prove HTTP /api/find returns exact hits for 2-char VN & CJK queries end-to-end.
    for (const { q, expectedId } of cases.filter((c) => c.q.length >= 2)) {
      const res = await os.fetch(new Request(`http://vn-cjk.test/api/find?q=${encodeURIComponent(q)}`, { headers: { 'x-user': 'ann' } }))
      expect(res.status).toBe(200)
      const body = (await res.json()) as { hits: SearchHit[] }
      expect(body.hits.some((h) => h.id === expectedId), `/api/find?q=${q} should include ${expectedId}`).toBe(true)
    }

    const p95Ms = p95(samples)
    expect(p95Ms).toBeLessThanOrEqual(30)
  }, 30_000)

  it('3. prevents hidden-field ACL leaks: strips cost/margin/secret before indexing and returns 0 hits for restricted roles', async () => {
    const dir = scratchDir('w3-acl-leak-')
    const keep = sqliteKeep(dir)
    const baseAt = 1_767_000_000_000

    const PLANTED_COST_PROBE = 'hidden-cost-probe-alpha'
    const PLANTED_MARGIN_PROBE = 'hidden-margin-probe-beta'
    const PLANTED_BUYER_PROBE = 'hidden-buyer-probe-gamma'
    const PLANTED_VN_PROBE = 'đá'
    const PLANTED_CJK_PROBE = '茶'

    const sellerRole: Role = {
      id: 'role-seller',
      name: 'Seller',
      icon: 'Briefcase',
      order: 1,
      opens: ['home', 'orders', 'tables', 'goods', 'customers'],
      parts: { orders: { sees: 'own', add: true, change: true, drop: false }, bills: { sees: 'none' } },
      tables: {
        goods: { sees: 'all', add: false, change: false, drop: false, money: 'hidden', columns: { cost: 'hidden', internal_margin: 'hidden', hidden_vn: 'hidden' } },
        buyers: { sees: 'all', add: false, change: false, drop: false, columns: { secret: 'hidden' } },
      },
      by: 'ann',
      at: baseAt,
    }
    const warehouseRole: Role = {
      id: 'role-warehouse',
      name: 'Warehouse',
      icon: 'Package',
      order: 2,
      opens: ['home', 'tables', 'goods'],
      parts: { orders: { sees: 'none' }, bills: { sees: 'none' } },
      tables: {
        goods: { sees: 'all', add: false, change: false, drop: false, money: 'hidden', columns: { cost: 'hidden', internal_margin: 'hidden', hidden_vn: 'hidden' } },
        buyers: { sees: 'none' },
      },
      by: 'ann',
      at: baseAt,
    }

    const goodsTable: Table = {
      id: 'goods',
      name: 'Products',
      one: 'Product',
      icon: 'Package',
      order: 1,
      views: [],
      by: 'ann',
      at: baseAt,
      fields: [
        { id: 'name', name: 'Name', type: 'text' },
        { id: 'sku', name: 'SKU', type: 'text' },
        { id: 'price', name: 'Price', type: 'number' },
        { id: 'cost', name: 'Cost', type: 'money' },
        { id: 'internal_margin', name: 'Internal Margin', type: 'text', seenBy: [] },
        { id: 'hidden_vn', name: 'Private Tag', type: 'text', seenBy: [] },
      ],
      stock: { field: 'price', cost: 'cost', moves: [] },
      sell: { price: 'price', code: 'sku' },
    }
    const buyersTable: Table = {
      id: 'buyers',
      name: 'Customers',
      one: 'Customer',
      icon: 'Users',
      order: 2,
      views: [],
      by: 'ann',
      at: baseAt,
      fields: [
        { id: 'name', name: 'Name', type: 'text' },
        { id: 'city', name: 'City', type: 'text' },
        { id: 'secret', name: 'Secret Note', type: 'text', seenBy: [] },
      ],
    }

    const secretGood: Row = {
      id: 'good-secret-1',
      table: 'goods',
      order: 1,
      by: 'ann',
      at: baseAt + 10,
      made: baseAt + 10,
      values: {
        name: 'Plain Ceramic Bowl',
        sku: 'BOWL-001',
        price: 120_000,
        cost: PLANTED_COST_PROBE,
        internal_margin: PLANTED_MARGIN_PROBE,
        hidden_vn: `${PLANTED_VN_PROBE} ${PLANTED_CJK_PROBE}`,
      },
    }
    const secretBuyer: Row = {
      id: 'buyer-secret-1',
      table: 'buyers',
      order: 1,
      by: 'ann',
      at: baseAt + 20,
      made: baseAt + 20,
      values: {
        name: 'Lan Pham',
        city: 'Hanoi',
        secret: PLANTED_BUYER_PROBE,
      },
    }

    // 3a. Direct unit proof: indexTextFor MUST strip hidden/cost/margin/secret fields BEFORE indexing!
    const indexedGood = indexTextFor('row', secretGood, { table: goodsTable, roles: [sellerRole, warehouseRole] })
    expect(indexedGood).toContain('plain ceramic bowl')
    expect(indexedGood).not.toContain(fold(PLANTED_COST_PROBE))
    expect(indexedGood).not.toContain(fold(PLANTED_MARGIN_PROBE))
    expect(indexedGood).not.toContain(fold(PLANTED_VN_PROBE))
    expect(indexedGood).not.toContain(PLANTED_CJK_PROBE)

    const indexedBuyer = indexTextFor('row', secretBuyer)
    expect(indexedBuyer).toContain('lan pham')
    expect(indexedBuyer).not.toContain(fold(PLANTED_BUYER_PROBE))

    const start = bare({ name: 'ACL Shop', currency: 'VND', zone: 'UTC', lang: 'en' }, { id: 'ann', name: 'Ann Owner' })
    const seller: Person = { id: 'seller-1', name: 'Sam Seller', role: 'Seller', team: 'Sales', email: 'sam@acl.test', access: 'member', roles: ['role-seller'] }
    const warehouse: Person = { id: 'wh-1', name: 'Will Warehouse', role: 'Warehouse', team: 'Ops', email: 'will@acl.test', access: 'member', roles: ['role-warehouse'] }
    const held: Held = {
      ...start,
      role: [sellerRole, warehouseRole],
      person: [...start.person!, seller, warehouse],
      table: [...(start.table ?? []), goodsTable, buyersTable],
      row: [secretGood, secretBuyer],
    }

    const os = await serve({ keep, first: () => held, who: (req) => req.headers.get('x-user') ?? 'ann' })
    servers.push(os)
    await keep.big!.ready()

    // 3b. Direct FTS5 fail-closed proof: searchFts without restricted authorization returns ZERO rows for planted secrets!
    for (const probe of [PLANTED_COST_PROBE, PLANTED_MARGIN_PROBE, PLANTED_BUYER_PROBE, PLANTED_VN_PROBE, PLANTED_CJK_PROBE]) {
      const res = keep.big!.searchFts('row', [probe], 20, { tables: ['goods', 'buyers'] })
      expect(res?.rows ?? [], `direct FTS5 probe for "${probe}" must return 0 rows`).toEqual([])
      const ordered = keep.big!.searchFtsOrdered('row', [probe], { tables: ['goods', 'buyers'] })
      expect(ordered ?? [], `ordered FTS5 probe for "${probe}" must return 0 rows`).toEqual([])
    }

    // 3c. Table-level ACL pre-filter proof: warehouse only sees 'goods', never 'buyers'.
    const whBuyerProbe = keep.big!.searchFts('row', ['lan'], 20, { tables: ['goods'] })
    expect(whBuyerProbe?.rows ?? []).toEqual([])
    const whEmptyTables = keep.big!.searchFts('row', ['bowl'], 20, { tables: [] })
    expect(whEmptyTables?.rows ?? []).toEqual([])

    // 3d. End-to-end HTTP /api/find proof for seller & warehouse: 0 hits on every planted hidden/secret/cost/margin probe!
    const askFind = async (who: string, q: string) => {
      const r = await os.fetch(new Request(`http://acl.test/api/find?q=${encodeURIComponent(q)}`, { headers: { 'x-user': who } }))
      expect(r.status).toBe(200)
      return ((await r.json()) as { hits: SearchHit[] }).hits
    }

    for (const actor of ['seller-1', 'wh-1']) {
      expect(await askFind(actor, 'Ceramic')).toHaveLength(1)
      for (const probe of [PLANTED_COST_PROBE, PLANTED_MARGIN_PROBE, PLANTED_BUYER_PROBE, PLANTED_VN_PROBE]) {
        expect(await askFind(actor, probe), `${actor} probing "${probe}" must get 0 hits`).toEqual([])
      }
    }
    // Warehouse cannot discover customers in 'buyers' table at all.
    expect(await askFind('wh-1', 'Lan Pham')).toEqual([])

    // Owner still has full visibility and finds authorized fields cleanly.
    expect(await askFind('ann', PLANTED_BUYER_PROBE)).toHaveLength(1)
    expect(await askFind('ann', PLANTED_COST_PROBE)).toHaveLength(1)
  }, 30_000)

  it('4. runs agency-bench.mjs cleanly and fails closed on a planted > 1.25x ratchet regression', () => {
    const dir = scratchDir('w3-bench-cli-')
    const baselinePath = join(dir, 'baseline.json')

    // 4a. Run benchmark CLI and write a baseline in os.tmpdir().
    const gen = spawnSync(process.execPath, [BENCH_CLI, '--rows', '400', '--write-baseline', baselinePath], {
      encoding: 'utf8',
      timeout: 30_000,
    })
    expect(gen.status, gen.stderr).toBe(0)
    const report = JSON.parse(gen.stdout) as {
      schema: string
      rows: number
      metrics: Record<string, number>
      ftsHitCounts: Record<string, number>
    }
    expect(report.schema).toBe('agency-bench/1')
    expect(report.rows).toBe(400)
    expect(report.metrics.sqliteBusyErrors).toBe(0)
    expect(report.metrics.aclLeakHits).toBe(0)
    for (const q of ['áo', 'ly', 'đá', 'cà', '茶', '咖啡']) {
      expect(report.ftsHitCounts[q], `bench hit count for "${q}"`).toBeGreaterThan(0)
    }

    // 4b. Plant a tight baseline so actual peakRssMiB & latencies regress well past 1.25x -> CLI MUST fail closed (exit 1)!
    const saved = JSON.parse(readFileSync(baselinePath, 'utf8')) as {
      schema: string
      rows: number
      maxRatio: number
      metrics: Record<string, number>
    }
    const tightPath = join(dir, 'tight-baseline.json')
    writeFileSync(
      tightPath,
      JSON.stringify({
        ...saved,
        floors: {},
        metrics: {
          ...saved.metrics,
          peakRssMiB: 1, // guaranteed > 1.25x regression
          ftsVnCjkP95Ms: 0.0001,
        },
      }),
      'utf8',
    )
    const regressed = spawnSync(process.execPath, [BENCH_CLI, '--rows', '400', '--baseline', tightPath, '--check-ratchet'], {
      encoding: 'utf8',
      timeout: 30_000,
    })
    expect(regressed.status).toBe(1)
    expect(regressed.stderr).toContain('FAIL agency-bench ratchet')
    expect(regressed.stderr).toContain('peakRssMiB')

    // 4c. Deterministic unit checks of evaluateRatchet boundary (1.20x passes, 1.26x fails, ACL leak fails).
    const base = {
      schema: 'agency-bench/1',
      maxRatio: 1.25,
      metrics: {
        concurrentWriteReadP95Ms: 10,
        concurrentWriteReadP99Ms: 20,
        paginatedOrdersP95Ms: 5,
        paginatedProductsP95Ms: 5,
        ftsVnCjkP95Ms: 4,
        ftsVnCjkP99Ms: 8,
        peakRssMiB: 100,
        sqliteBusyErrors: 0,
        aclLeakHits: 0,
      },
    }
    const passReport = {
      ftsHitCounts: { áo: 5, 茶: 2 },
      metrics: {
        concurrentWriteReadP95Ms: 12, // 1.20x <= 1.25x
        concurrentWriteReadP99Ms: 24,
        paginatedOrdersP95Ms: 6,
        paginatedProductsP95Ms: 6,
        ftsVnCjkP95Ms: 4.8,
        ftsVnCjkP99Ms: 9.6,
        peakRssMiB: 120,
        sqliteBusyErrors: 0,
        aclLeakHits: 0,
      },
    }
    expect(evaluateRatchet(passReport, base).ok).toBe(true)

    const failRatioReport = { ...passReport, metrics: { ...passReport.metrics, ftsVnCjkP95Ms: 5.04 } } // 1.26x > 1.25x
    const failRes = evaluateRatchet(failRatioReport, base)
    expect(failRes.ok).toBe(false)
    expect(failRes.failures.some((f: string) => f.includes('ftsVnCjkP95Ms'))).toBe(true)

    const failLeakReport = { ...passReport, metrics: { ...passReport.metrics, aclLeakHits: 1 } }
    expect(evaluateRatchet(failLeakReport, base).ok).toBe(false)
  }, 60_000)
})
