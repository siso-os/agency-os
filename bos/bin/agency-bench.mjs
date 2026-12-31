#!/usr/bin/env node
// Longitudinal SQLite WAL concurrency, pagination & FTS5 VN/CJK benchmark with fail-closed p95/p99 ratchet.
// Usage:
//   node bos/bin/agency-bench.mjs [--rows 25000] [--baseline path.json] [--check-ratchet] [--write-baseline path.json] [--max-ratio 1.25] [--schema id]
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { Worker } from 'node:worker_threads'

let serverModulesPromise
function loadServerModules() {
  if (!serverModulesPromise) {
    // Plain Node CLI execution skips UI CSS/TSX files transitively referenced by workspace metadata barrels.
    if (import.meta.main || !process.env.VITEST) {
      registerHooks({
        load(url, ctx, next) {
          if (url.endsWith('.css') || url.endsWith('.svg') || url.endsWith('.png')) {
            return { format: 'module', source: 'export default ""', shortCircuit: true }
          }
          if (url.endsWith('.tsx')) {
            const text = readFileSync(fileURLToPath(url), 'utf8')
            const names = new Set()
            for (const m of text.matchAll(/export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z_$][\w$]*)/g)) names.add(m[1])
            for (const m of text.matchAll(/export\s*\{([^}]+)\}/g)) {
              for (const part of m[1].split(',')) {
                const clean = part.trim().replace(/^type\s+/, '')
                if (!clean) continue
                const asMatch = clean.match(/\bas\s+([A-Za-z_$][\w$]*)$/)
                const id = asMatch ? asMatch[1] : clean.split(/\s+/)[0]
                if (/^[A-Za-z_$][\w$]*$/.test(id) && id !== 'default') names.add(id)
              }
            }
            const src = 'export default () => null;\n' + [...names].map((n) => `export const ${n} = () => null;`).join('\n')
            return { format: 'module', source: src, shortCircuit: true }
          }
          return next(url, ctx)
        },
      })
    }
    serverModulesPromise = Promise.all([
      import('../workspace/src/base/fold.ts'),
      import('../workspace/src/server/keep.ts'),
      import('../workspace/src/server/big-query.ts'),
    ]).then(([foldMod, keepMod, queryMod]) => ({
      fold: foldMod.fold,
      sqliteKeep: keepMod.sqliteKeep,
      findBigKind: queryMod.findBigKind,
    }))
  }
  return serverModulesPromise
}

export const DEFAULT_BENCH_SCHEMA = 'agency-bench/1'
export const BENCH_SCHEMA_RE = /^(?:[a-z0-9-]+\.)?agency-bench\/1$/
export const DEFAULT_MAX_RATIO = 1.25

const RATCHET_METRICS = [
  'concurrentWriteReadP95Ms',
  'concurrentWriteReadP99Ms',
  'paginatedOrdersP95Ms',
  'paginatedProductsP95Ms',
  'ftsVnCjkP95Ms',
  'ftsVnCjkP99Ms',
  'peakRssMiB',
]

function percentile(samples, p) {
  if (!samples.length) return 0
  const sorted = [...samples].sort((a, b) => a - b)
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))
  return Number(sorted[idx].toFixed(3))
}

function round2(n) {
  return Number(n.toFixed(2))
}

function currentRssMiB() {
  return process.memoryUsage().rss / (1024 * 1024)
}

function parseArgs(argv) {
  const opts = {
    rows: 25_000,
    baseline: '',
    writeBaseline: '',
    checkRatchet: false,
    maxRatio: DEFAULT_MAX_RATIO,
    schema: '',
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--rows') {
      const val = Number.parseInt(argv[++i] ?? '', 10)
      if (!Number.isFinite(val) || val < 100) throw new Error(`Invalid --rows value: ${argv[i]}`)
      opts.rows = val
    } else if (arg === '--baseline') {
      opts.baseline = argv[++i] ?? ''
    } else if (arg === '--write-baseline') {
      opts.writeBaseline = argv[++i] ?? ''
    } else if (arg === '--check-ratchet') {
      opts.checkRatchet = true
    } else if (arg === '--max-ratio') {
      const val = Number(argv[++i] ?? '')
      if (!Number.isFinite(val) || val <= 1) throw new Error(`Invalid --max-ratio value: ${argv[i]}`)
      opts.maxRatio = val
    } else if (arg === '--schema') {
      opts.schema = argv[++i] ?? ''
    } else if (arg === '--help' || arg === '-h') {
      opts.help = true
    } else {
      throw new Error(`Unknown flag: ${arg}`)
    }
  }
  return opts
}

async function seedBenchDb(dir, totalRows, sqliteKeep) {
  const baseAt = 1_767_000_000_000
  const house = { id: 'house', name: 'Benchmark Shop', currency: 'VND', zone: 'UTC', lang: 'vi' }
  const keep = sqliteKeep(dir)
  await keep.write([{ n: 1, id: 'seed-house-1', of: 'house', item: 'house', by: 'owner-1', at: baseAt, was: null, now: house, whole: house }])
  await keep.close()
  const file = join(dir, 'business.db')
  const db = new DatabaseSync(file)
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = OFF; PRAGMA temp_store = MEMORY;')
  const owner = { id: 'owner-1', name: 'Owner One', role: 'Owner', team: 'HQ', email: 'owner@bench.test', access: 'owner' }
    const seller = { id: 'seller-1', name: 'Seller One', role: 'Seller', team: 'Sales', email: 'seller@bench.test', access: 'member', roles: ['role-seller'] }
    const roleSeller = {
      id: 'role-seller',
      name: 'Seller',
      icon: 'Briefcase',
      order: 1,
      opens: ['home', 'orders', 'tables', 'goods'],
      parts: { orders: { sees: 'own', add: true, change: true, drop: false }, bills: { sees: 'none' } },
      tables: {
        goods: { sees: 'all', add: false, change: false, drop: false, money: 'hidden', columns: { cost: 'hidden', internal_margin: 'hidden' } },
        buyers: { sees: 'all', add: false, change: false, drop: false, columns: { secret: 'hidden' } },
      },
      by: 'owner-1',
      at: baseAt,
    }
    const goodsTable = {
      id: 'goods',
      name: 'Products',
      one: 'Product',
      icon: 'Package',
      order: 1,
      views: [],
      by: 'owner-1',
      at: baseAt,
      fields: [
        { id: 'name', name: 'Name', type: 'text' },
        { id: 'sku', name: 'SKU', type: 'text' },
        { id: 'price', name: 'Price', type: 'number' },
        { id: 'cost', name: 'Cost', type: 'money' },
        { id: 'internal_margin', name: 'Internal Margin', type: 'text', seenBy: [] },
      ],
      stock: { field: 'price', cost: 'cost', moves: [] },
      sell: { price: 'price', code: 'sku' },
    }
    const buyersTable = {
      id: 'buyers',
      name: 'Customers',
      one: 'Customer',
      icon: 'Users',
      order: 2,
      views: [],
      by: 'owner-1',
      at: baseAt,
      fields: [
        { id: 'name', name: 'Name', type: 'text' },
        { id: 'city', name: 'City', type: 'text' },
        { id: 'secret', name: 'Secret Note', type: 'text', seenBy: [] },
      ],
    }

    const put = db.prepare('INSERT OR REPLACE INTO items (kind, id, value) VALUES (?, ?, ?)')

    const nOrders = Math.floor(totalRows * 0.55)
    const nProducts = Math.floor(totalRows * 0.25)
    const nCustomers = Math.max(10, totalRows - nOrders - nProducts)

    const vnProducts = [
      'Áo sơ mi lụa trắng',
      'Áo khoác gió xanh',
      'Ly thủy tinh cao cấp',
      'Ly giữ nhiệt inox',
      'Cà phê đá Sài Gòn',
      'Trà đào cam sả đá',
      'Bánh mì giòn',
      'Phở bò đặc biệt',
      '绿茶精选礼盒',
      '手冲咖啡豆',
      '抹茶拿铁粉',
      'Calderwood Ceramic Mug',
    ]

    db.exec('BEGIN IMMEDIATE')
    put.run('house', 'house', JSON.stringify(house))
    put.run('person', owner.id, JSON.stringify(owner))
    put.run('person', seller.id, JSON.stringify(seller))
    put.run('role', roleSeller.id, JSON.stringify(roleSeller))
    put.run('table', goodsTable.id, JSON.stringify(goodsTable))
    put.run('table', buyersTable.id, JSON.stringify(buyersTable))

    let logN = 1
    const pad = (n) => String(n).padStart(7, '0')
    for (let i = 0; i < nProducts; i += 1) {
      const id = `p-${pad(i)}`
      const name = i < vnProducts.length
        ? vnProducts[i]
        : (i % 97 === 0 ? `Áo mẫu ${i}` : i % 89 === 0 ? `Ly sứ ${i}` : i % 83 === 0 ? `Cà phê đá ${i}` : i % 131 === 0 ? `高山茶 ${i}` : i % 137 === 0 ? `精选咖啡 ${i}` : `Widget Item ${pad(i)}`)
      const hiddenVal = i === 0 ? 'hidden-cost-probe-alpha' : `COGS-${i}`
      const row = {
        id,
        table: 'goods',
        order: i,
        by: 'owner-1',
        at: baseAt + i * 10,
        made: baseAt + i * 10,
        values: {
          name,
          sku: `SKU-${pad(i)}`,
          price: 10_000 + (i % 500) * 1000,
          cost: 4_000 + (i % 200) * 500,
          internal_margin: hiddenVal,
        },
      }
      put.run('row', id, JSON.stringify(row))
    }

    for (let i = 0; i < nCustomers; i += 1) {
      const id = `c-${pad(i)}`
      const row = {
        id,
        table: 'buyers',
        order: i,
        by: 'owner-1',
        at: baseAt + i * 10,
        made: baseAt + i * 10,
        values: {
          name: i === 0 ? 'Nguyễn Văn Ánh' : i === 1 ? 'Trần Thị Ly' : `Member ${pad(i)}`,
          city: i % 17 === 0 ? 'Đà Nẵng' : 'Hà Nội',
          secret: i === 0 ? 'hidden-buyer-probe-beta' : `NOTE-${i}`,
        },
      }
      put.run('row', id, JSON.stringify(row))
    }

    for (let i = 0; i < nOrders; i += 1) {
      const id = `o-${pad(i)}`
      const custId = `c-${pad(i % nCustomers)}`
      const words = i % 113 === 0 ? 'Áo sơ mi' : i % 107 === 0 ? 'Ly đá' : i % 149 === 0 ? '绿茶 咖啡' : `Order Line ${pad(i)}`
      const order = {
        id,
        number: `DH-${pad(i)}`,
        who: i % 113 === 0 ? 'Khách Áo' : `Customer ${pad(i % nCustomers)}`,
        row: custId,
        by: i % 2 === 0 ? 'owner-1' : 'seller-1',
        at: baseAt + i * 10,
        currency: 'VND',
        state: 'confirmed',
        steps: [],
        lines: [{ id: `l-${i}`, words, count: 1, price: 25_000, tax: '0' }],
      }
      put.run('order', id, JSON.stringify(order))
    }

    db.exec('COMMIT')
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
    db.close()
    return { nOrders, nProducts, nCustomers, lastLogN: logN, baseAt, goodsTable, buyersTable }
}

const READER_WORKER_CODE = `
const { parentPort, workerData } = require('node:worker_threads')
const { DatabaseSync } = require('node:sqlite')
const db = new DatabaseSync(workerData.file, { readOnly: true })
db.exec('PRAGMA query_only = ON; PRAGMA busy_timeout = 5000; PRAGMA cache_size = -16000; PRAGMA temp_store = MEMORY;')
const pageStmt = db.prepare("SELECT id, value FROM items WHERE kind = 'order' ORDER BY COALESCE(json_extract(value, '$.at'), 0) DESC, id ASC LIMIT 50")
const countStmt = db.prepare("SELECT COUNT(*) AS n FROM items WHERE kind = 'order'")
const samples = []
let busyErrors = 0
let running = true
parentPort.on('message', (msg) => {
  if (msg === 'stop') {
    running = false
    try { db.close() } catch {}
    parentPort.postMessage({ samples, busyErrors })
  }
})
function loop() {
  if (!running) return
  for (let i = 0; i < 4 && running; i += 1) {
    const t0 = performance.now()
    try {
      const rows = pageStmt.all()
      if (i === 0) countStmt.get()
      if (rows.length >= 0) samples.push(performance.now() - t0)
    } catch (err) {
      if (err && (err.errcode === 5 || err.errcode === 6 || /BUSY|LOCKED/i.test(String(err.message)))) busyErrors += 1
    }
  }
  if (running) setImmediate(loop)
}
parentPort.postMessage('ready')
loop()
`

export async function runAgencyBench({ rows = 25_000, schema = DEFAULT_BENCH_SCHEMA } = {}) {
  const { fold, sqliteKeep, findBigKind } = await loadServerModules()
  const dir = mkdtempSync(join(tmpdir(), 'agency-bench-'))
  let peakRss = currentRssMiB()
  const sampleRss = () => {
    const now = currentRssMiB()
    if (now > peakRss) peakRss = now
  }

  let keep
  try {
    const tSeed0 = performance.now()
    const seeded = await seedBenchDb(dir, rows, sqliteKeep)
    const seedMs = round2(performance.now() - tSeed0)
    sampleRss()

    keep = sqliteKeep(dir)
    const big = keep.big
    const tIdx0 = performance.now()
    const keepAlive = setInterval(() => {}, 500)
    try { await big.ready() } finally { clearInterval(keepAlive) }
    const indexBuildMs = round2(performance.now() - tIdx0)
    sampleRss()

    // Warm up SQLite page cache & prepared statements before measuring steady-state pagination latency.
    for (let w = 0; w < 2; w += 1) {
      big.pageByAt('order', 100)
      big.page('row', '', 100)
    }

    // 1. Paginated order & product list latency (first, mid, deep keyset cursor pages)
    const orderPageSamples = []
    let afterAt
    let afterId
    for (let p = 0; p < 40; p += 1) {
      const t0 = performance.now()
      const page = big.pageByAt('order', 100, afterAt, afterId)
      orderPageSamples.push(performance.now() - t0)
      if (page.length < 100) { afterAt = undefined; afterId = undefined }
      else { afterAt = page.at(-1).at; afterId = page.at(-1).id }
    }

    const productPageSamples = []
    let prodAfter = ''
    for (let p = 0; p < 40; p += 1) {
      const t0 = performance.now()
      const page = big.page('row', prodAfter, 100)
      productPageSamples.push(performance.now() - t0)
      if (page.length < 100) prodAfter = ''
      else prodAfter = page.at(-1).id
    }
    sampleRss()

    // 2. Concurrent writer + dedicated WAL reader + separate-thread WAL reader contention proof
    const dbFile = join(dir, 'business.db')
    const worker = new Worker(READER_WORKER_CODE, { eval: true, workerData: { file: dbFile } })
    await new Promise((res, rej) => {
      worker.once('message', (msg) => (msg === 'ready' ? res() : rej(new Error(`Unexpected worker msg: ${msg}`))))
      worker.once('error', rej)
    })

    const writeSamples = []
    const readSamples = []
    let busyErrors = 0
    let logN = seeded.lastLogN
    const writeIters = 40
    for (let i = 0; i < writeIters; i += 1) {
      const id = `live-order-${i}`
      const at = seeded.baseAt + 1_000_000 + i * 100
      const order = {
        id,
        number: `LIVE-${i}`,
        who: 'Khách Áo Đá',
        row: 'c-0000000',
        by: 'seller-1',
        at,
        currency: 'VND',
        state: 'confirmed',
        steps: [],
        lines: [{ id: `ll-${i}`, words: 'Áo sơ mi ly đá 绿茶', count: 1, price: 30_000, tax: '0' }],
      }
      logN += 1
      const tw0 = performance.now()
      try {
        await keep.write([{ n: logN, id: `chg-${logN}`, of: 'order', item: id, by: 'seller-1', at, was: null, now: order, whole: order }])
        writeSamples.push(performance.now() - tw0)
      } catch (err) {
        if (err && (err.errcode === 5 || err.errcode === 6 || /BUSY|LOCKED/i.test(String(err.message)))) busyErrors += 1
        else throw err
      }
      // Immediately execute concurrent WAL reads (page + snapshot + FTS) on dedicated reader connection.
      const tr0 = performance.now()
      try {
        big.pageByAt('order', 50)
        keep.readOnly((r) => {
          for (const _ of r("SELECT id FROM items WHERE kind = 'order' ORDER BY id DESC LIMIT 20")) { /* consume */ }
        })
        readSamples.push(performance.now() - tr0)
      } catch (err) {
        if (err && (err.errcode === 5 || err.errcode === 6 || /BUSY|LOCKED/i.test(String(err.message)))) busyErrors += 1
        else throw err
      }
      if (i % 8 === 0) await new Promise((res) => setImmediate(res))
    }

    const workerResult = await new Promise((res, rej) => {
      worker.once('message', res)
      worker.once('error', rej)
      worker.postMessage('stop')
    })
    await worker.terminate()
    busyErrors += workerResult.busyErrors
    // Measure concurrent WAL reader latency under active concurrent writer load (deterministic regardless of worker iteration count).
    const concurrentReadUnderWriteSamples = [...readSamples, ...workerResult.samples]
    sampleRss()

    // 3. FTS5 1-2 char Vietnamese ("áo", "ly", "đá", "cà") + CJK ("茶", "咖啡") + full-word + ACL leak probe
    const vnCjkQueries = ['áo', 'ly', 'đá', 'cà', '茶', '咖啡']
    const fullWordQueries = ['phở bò', 'calderwood', 'sài gòn']
    const vnCjkSamples = []
    const fullWordSamples = []
    const ftsHitCounts = {}

    // Restricted seller view of `goods` and `buyers`: cost, internal_margin, secret are stripped!
    const sellerTables = new Map([
      ['goods', { ...seeded.goodsTable, fields: seeded.goodsTable.fields.filter((f) => f.id !== 'cost' && f.id !== 'internal_margin') }],
      ['buyers', { ...seeded.buyersTable, fields: seeded.buyersTable.fields.filter((f) => f.id !== 'secret') }],
    ])
    const sellerSafe = (kind, item) => {
      if (kind !== 'row') return item
      const visible = sellerTables.get(item.table)
      if (!visible) return null
      const allowed = new Set(visible.fields.map((f) => f.id))
      const values = Object.fromEntries(Object.entries(item.values ?? {}).filter(([k]) => allowed.has(k)))
      return { ...item, values }
    }
    const say = (en) => en

    // Warm up FTS5 tables before steady-state VN/CJK measurement.
    for (const q of vnCjkQueries) {
      const tokens = fold(q).split(/\s+/).filter(Boolean)
      const fits = (text) => { const f = fold(text); return tokens.every((tok) => f.includes(tok)) }
      findBigKind({ big, kind: 'row', tokens, per: 5, safe: sellerSafe, fits, tables: sellerTables, say })
    }

    for (let round = 0; round < 20; round += 1) {
      for (const q of vnCjkQueries) {
        const tokens = fold(q).split(/\s+/).filter(Boolean)
        const fits = (text) => { const f = fold(text); return tokens.every((tok) => f.includes(tok)) }
        const t0 = performance.now()
        const hits = findBigKind({ big, kind: 'row', tokens, per: 5, safe: sellerSafe, fits, tables: sellerTables, say })
        vnCjkSamples.push(performance.now() - t0)
        if (round === 0) ftsHitCounts[q] = hits ? hits.length : 0
      }
      if (round < 5) {
        for (const q of fullWordQueries) {
          const tokens = fold(q).split(/\s+/).filter(Boolean)
          const fits = (text) => { const f = fold(text); return tokens.every((tok) => f.includes(tok)) }
          const t0 = performance.now()
          const hits = findBigKind({ big, kind: 'row', tokens, per: 5, safe: sellerSafe, fits, tables: sellerTables, say })
          fullWordSamples.push(performance.now() - t0)
          if (round === 0) ftsHitCounts[q] = hits ? hits.length : 0
        }
      }
    }

    // Planted ACL hidden-field leak check (restricted seller probing hidden fields via FTS5 directly and via findBigKind).
    const hiddenProbes = ['hidden-cost-probe-alpha', 'hidden-buyer-probe-beta']
    let aclLeakHits = 0
    for (const probe of hiddenProbes) {
      const tokens = fold(probe).split(/\s+/).filter(Boolean)
      const directFts = big.searchFts('row', tokens, 20, { tables: ['goods', 'buyers'] })
      if (directFts && directFts.rows.length > 0) aclLeakHits += directFts.rows.length
      const viaFind = findBigKind({ big, kind: 'row', tokens, per: 5, safe: sellerSafe, fits: (t) => fold(t).includes(tokens[0]), tables: sellerTables, say })
      if (viaFind && viaFind.length > 0) aclLeakHits += viaFind.length
    }
    sampleRss()

    return {
      schema,
      rows,
      counts: { orders: seeded.nOrders, products: seeded.nProducts, customers: seeded.nCustomers },
      timings: { seedMs, indexBuildMs },
      metrics: {
        concurrentWriteReadP95Ms: percentile(concurrentReadUnderWriteSamples, 0.95),
        concurrentWriteReadP99Ms: percentile(concurrentReadUnderWriteSamples, 0.99),
        concurrentWriteP95Ms: percentile(writeSamples, 0.95),
        concurrentReadP95Ms: percentile(concurrentReadUnderWriteSamples, 0.95),
        paginatedOrdersP95Ms: percentile(orderPageSamples, 0.95),
        paginatedOrdersP99Ms: percentile(orderPageSamples, 0.99),
        paginatedProductsP95Ms: percentile(productPageSamples, 0.95),
        paginatedProductsP99Ms: percentile(productPageSamples, 0.99),
        ftsVnCjkP95Ms: percentile(vnCjkSamples, 0.95),
        ftsVnCjkP99Ms: percentile(vnCjkSamples, 0.99),
        ftsFullWordP95Ms: percentile(fullWordSamples, 0.95),
        peakRssMiB: round2(peakRss),
        sqliteBusyErrors: busyErrors,
        aclLeakHits,
      },
      ftsHitCounts,
      workerReadSamples: workerResult.samples.length,
    }
  } finally {
    await keep?.close().catch(() => {})
    rmSync(dir, { recursive: true, force: true })
  }
}

export function evaluateRatchet(report, baseline, { maxRatio = DEFAULT_MAX_RATIO } = {}) {
  const failures = []
  if (!baseline || typeof baseline !== 'object') {
    return { ok: false, maxRatio, failures: ['Missing or unreadable baseline JSON'] }
  }
  if (typeof baseline.schema !== 'string' || !BENCH_SCHEMA_RE.test(baseline.schema)) {
    failures.push(`Invalid baseline schema: ${String(baseline.schema)}`)
  }
  if (!baseline.metrics || typeof baseline.metrics !== 'object') {
    return { ok: false, maxRatio, failures: [...failures, 'Baseline missing metrics object'] }
  }
  if (report.metrics.sqliteBusyErrors > 0) {
    failures.push(`sqliteBusyErrors=${report.metrics.sqliteBusyErrors} (expected 0)`)
  }
  if (report.metrics.aclLeakHits > 0) {
    failures.push(`aclLeakHits=${report.metrics.aclLeakHits} (expected 0)`)
  }
  for (const [q, n] of Object.entries(report.ftsHitCounts ?? {})) {
    if (n <= 0) failures.push(`ftsHitCounts["${q}"]=${n} (expected > 0)`)
  }
  const effectiveRatio = typeof baseline.maxRatio === 'number' && baseline.maxRatio > 1 ? Math.min(maxRatio, baseline.maxRatio) : maxRatio
  const floors = baseline.floors && typeof baseline.floors === 'object' ? baseline.floors : {}
  const comparisons = {}
  for (const key of RATCHET_METRICS) {
    const baseVal = baseline.metrics[key]
    const curVal = report.metrics[key]
    if (typeof baseVal !== 'number' || !Number.isFinite(baseVal) || baseVal <= 0) {
      failures.push(`Baseline missing positive numeric metric "${key}"`)
      continue
    }
    if (typeof curVal !== 'number' || !Number.isFinite(curVal)) {
      failures.push(`Report missing numeric metric "${key}"`)
      continue
    }
    const floorVal = typeof floors[key] === 'number' && Number.isFinite(floors[key]) ? floors[key] : 0
    const limit = Number(Math.max(baseVal * effectiveRatio, floorVal).toFixed(3))
    const ratio = Number((curVal / baseVal).toFixed(3))
    comparisons[key] = { baseline: baseVal, actual: curVal, limit, ratio, pass: curVal <= limit }
    if (curVal > limit) {
      failures.push(`${key}: ${curVal} > ${limit} (baseline=${baseVal}, ratio=${ratio}x, max=${effectiveRatio}x)`)
    }
  }
  return { ok: failures.length === 0, maxRatio: effectiveRatio, comparisons, failures }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) {
    console.log('Usage: node agency-bench.mjs [--rows 25000] [--baseline <file>] [--check-ratchet] [--write-baseline <file>] [--max-ratio 1.25] [--schema <id>]')
    return
  }
  let baseline = null
  if (opts.baseline) {
    const full = resolve(opts.baseline)
    if (!existsSync(full)) {
      if (opts.checkRatchet) {
        console.error(`FAIL agency-bench ratchet: baseline file not found: ${full}`)
        process.exit(1)
      }
    } else {
      baseline = JSON.parse(readFileSync(full, 'utf8'))
    }
  } else if (opts.checkRatchet) {
    console.error('FAIL agency-bench ratchet: --check-ratchet requires --baseline <file>')
    process.exit(1)
  }

  const schema = opts.schema || (baseline && typeof baseline.schema === 'string' && BENCH_SCHEMA_RE.test(baseline.schema) ? baseline.schema : DEFAULT_BENCH_SCHEMA)
  const report = await runAgencyBench({ rows: opts.rows, schema })

  if (opts.writeBaseline) {
    const target = resolve(opts.writeBaseline)
    mkdirSync(dirname(target), { recursive: true })
    const out = {
      schema,
      rows: report.rows,
      maxRatio: opts.maxRatio,
      generatedAt: new Date().toISOString(),
      floors: {
        concurrentWriteReadP95Ms: 5,
        concurrentWriteReadP99Ms: 15,
        paginatedOrdersP95Ms: 5,
        paginatedProductsP95Ms: 5,
        ftsVnCjkP95Ms: 25,
        ftsVnCjkP99Ms: 40,
      },
      metrics: report.metrics,
    }
    writeFileSync(target, `${JSON.stringify(out, null, 2)}\n`, 'utf8')
  }

  let ratchet = null
  if (opts.checkRatchet) {
    ratchet = evaluateRatchet(report, baseline, { maxRatio: opts.maxRatio })
    report.ratchet = ratchet
  }

  console.log(JSON.stringify(report, null, 2))
  if (ratchet && !ratchet.ok) {
    console.error(`FAIL agency-bench ratchet:\n- ${ratchet.failures.join('\n- ')}`)
    process.exit(1)
  }
}

if (import.meta.main) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.stack || err.message : String(err))
    process.exit(1)
  })
}
