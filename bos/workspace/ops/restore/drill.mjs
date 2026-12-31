#!/usr/bin/env node
// origin: siso build. End-to-end timed disaster-recovery and scale drill for Agency OS (T-572 & T-573).
// Supports small smoke runs and realistic client scale (--bills 500000 --blob-mib 2048) under an enforced
// Linux cgroupv2 limit (2 CPUs, 4 GiB RAM, 0 swap), printing live cgroup limits + peak memory from inside the run.
//
// Usage:
//   node drill.mjs [--only sqlite|pg|migrate|all] [--bills <n>] [--blob-mib <n>] [--require-cgroup-limits] [--workdir <dir>] [--out <json>]
import { execFileSync, spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { cpus, tmpdir, totalmem } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  ALL_TABLES,
  APPROVALS_PG_SQL,
  SCHEMA_PG_SQL,
  SCHEMA_VERSION,
  appendSqliteWrite,
  censusPostgres,
  censusSqlite,
  compareCensus,
  findPgBin,
  hashOf,
  initSqliteBusiness,
  newSalt,
  parseArgs,
  psqlQuery,
  readCgroupLimits,
  sealOf,
  seedSampleBusiness,
  sha256File,
} from './common.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const BACKUP_SQLITE = join(HERE, 'backup-sqlite.mjs')
const RESTORE_SQLITE = join(HERE, 'restore-sqlite.mjs')
const BACKUP_PG = join(HERE, 'backup-pg.sh')
const RESTORE_PG = join(HERE, 'restore-pg.sh')
const MIGRATE_SCRIPT = join(HERE, 'migrate-sqlite-to-pg.mjs')

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const sqlLit = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`)

function copyCell(val, kind = 'text') {
  if (val === null || val === undefined) return '\\N'
  if (kind === 'bytea') return '\\\\x' + Buffer.from(val).toString('hex')
  if (kind === 'timestamptz_ms') return new Date(Number(val)).toISOString()
  return String(val).replace(/\\/g, '\\\\').replace(/\t/g, '\\t').replace(/\n/g, '\\n').replace(/\r/g, '\\r')
}

async function writeChunk(stream, text) {
  if (!stream.write(text)) await once(stream, 'drain')
}

function latencyStats(samples) {
  if (!samples.length) return { count: 0, p50_ms: 0, p95_ms: 0, max_ms: 0 }
  const s = samples.slice().sort((a, b) => a - b)
  const pct = (p) => Number(s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))].toFixed(2))
  return { count: s.length, p50_ms: pct(50), p95_ms: pct(95), max_ms: Number(s[s.length - 1].toFixed(2)) }
}

function makeBillItem(seq, at) {
  const id = `live-bill-${String(seq).padStart(6, '0')}`
  const price = 1000 + (seq % 97) * 50
  const count = (seq % 3) + 1
  return {
    id,
    item: {
      id,
      way: 'out',
      number: `LIVE-${String(seq).padStart(6, '0')}`,
      who: `Customer ${seq}`,
      lines: [{ id: 'l1', words: `Job ${seq}`, count, price }],
      tax: '0',
      currency: 'GBP',
      sent: '2026-12-25',
      due: '2027-01-05',
      state: 'sent',
      by: 'staff-2',
      at,
    },
    minor: price * count,
  }
}

/** Persistent single-connection psql writer so each COMMIT genuinely flushes to WAL without process-spawn overhead. */
class PgTxWriter {
  constructor(pgUrl, pgBin) {
    this.proc = spawn(join(pgBin, 'psql'), [pgUrl, '-v', 'ON_ERROR_STOP=1', '-q', '-t', '-A'], {
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    this.buf = ''
    this.waiter = null
    this.stderr = ''
    this.closed = false
    this.proc.stdout.setEncoding('utf8')
    this.proc.stdout.on('data', (chunk) => {
      this.buf += chunk
      let idx
      while ((idx = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, idx).trim()
        this.buf = this.buf.slice(idx + 1)
        if (this.waiter && line.startsWith('ACK:')) {
          const { resolve: res } = this.waiter
          this.waiter = null
          res(line)
        }
      }
    })
    this.proc.stderr.setEncoding('utf8')
    this.proc.stderr.on('data', (d) => { this.stderr += d })
    this.proc.on('exit', (code) => {
      this.closed = true
      if (this.waiter) {
        const { reject: rej } = this.waiter
        this.waiter = null
        rej(new Error(`psql exited (${code}): ${this.stderr.trim()}`))
      }
    })
  }

  commitBosWrite(entry, itemObj, head) {
    if (this.closed) return Promise.reject(new Error('psql writer closed'))
    const nowJson = JSON.stringify(itemObj)
    const sql = [
      'BEGIN;',
      `INSERT INTO log (n, id, kind, item, who, at, was, now, salt, seal, hash) VALUES (${entry.n}, ${sqlLit(entry.id)}, ${sqlLit(entry.kind)}, ${sqlLit(entry.item)}, ${sqlLit(entry.who)}, ${entry.at}, NULL, ${sqlLit(nowJson)}, ${sqlLit(entry.salt)}, ${sqlLit(entry.seal)}, ${sqlLit(entry.hash)});`,
      `INSERT INTO items (kind, id, value) VALUES (${sqlLit(entry.kind)}, ${sqlLit(entry.item)}, ${sqlLit(nowJson)}) ON CONFLICT (kind, id) DO UPDATE SET value = excluded.value;`,
      `INSERT INTO about (key, value) VALUES ('head', ${sqlLit(head)}) ON CONFLICT (key) DO UPDATE SET value = excluded.value;`,
      'COMMIT;',
      `SELECT 'ACK:' || ${entry.n};`,
    ].join('\n') + '\n'

    return new Promise((res, rej) => {
      this.waiter = { resolve: res, reject: rej }
      this.proc.stdin.write(sql)
    })
  }

  close() {
    if (!this.closed) {
      try { this.proc.stdin.end() } catch { /* ignore */ }
      try { this.proc.kill('SIGTERM') } catch { /* ignore */ }
    }
  }
}

/** Stream-seed Postgres directly via COPY FROM stdin (zero intermediate 2.5 GB SQLite file on disk, O(1) RAM). */
async function seedPostgresDirect(pgUrl, pgBin, { billCount = 25, rowCount = 60, orderCount = 15, blobMiB = 0 } = {}) {
  const baseAt = Date.UTC(2026, 11, 20, 9, 0, 0)
  let seq = 0
  const nextAt = () => baseAt + (++seq) * 1000

  const proc = spawn(join(pgBin, 'psql'), [pgUrl, '-v', 'ON_ERROR_STOP=1', '-q'], {
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  let stderr = ''
  proc.stderr.setEncoding('utf8')
  proc.stderr.on('data', (d) => { stderr += d })
  const exitPromise = once(proc, 'close')

  await writeChunk(proc.stdin, 'BEGIN;\n')
  await writeChunk(proc.stdin, readFileSync(SCHEMA_PG_SQL, 'utf8') + '\n')
  await writeChunk(proc.stdin, APPROVALS_PG_SQL + '\n')
  for (const tbl of ['log', 'approval_proposal', 'approval_decision', 'approval_start', 'approval_finish']) {
    await writeChunk(proc.stdin, `ALTER TABLE ${tbl} DISABLE TRIGGER USER;\n`)
  }

  // Generate items & log in two streaming COPY passes using deterministic PRNG salt so both match identically without buffering 500k rows.
  // First write `items` via COPY, then `log` via COPY, computing chain head along the way.
  const baseItems = []
  baseItems.push(['house', 'house', 'owner-1', nextAt(), {
    id: 'house', name: 'Northbridge Workshop', line: 'Made-up drill business', lang: 'en', zone: 'UTC', currency: 'GBP',
  }])
  const people = [
    { id: 'owner-1', name: 'Sam Patel', role: 'Owner', team: 'Office', email: 'sam@workshop.example', access: 'owner' },
    { id: 'staff-1', name: 'Nora Chen', role: 'Ops', team: 'Delivery', email: 'nora@workshop.example', access: 'member' },
    { id: 'staff-2', name: 'Owen Brooks', role: 'Finance', team: 'Office', email: 'owen@workshop.example', access: 'member' },
    { id: 'agent-1', name: 'Desk Helper', role: 'Assistant', team: 'Office', email: 'helper@workshop.example', access: 'member', agent: true },
  ]
  for (const p of people) baseItems.push(['person', p.id, 'owner-1', nextAt(), p])
  baseItems.push(['table', 'jobs', 'owner-1', nextAt(), {
    id: 'jobs', name: 'Jobs', one: 'Job', icon: 'Briefcase', order: 1, by: 'owner-1', at: baseAt, views: [],
    fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money', currency: 'GBP' }],
  }])
  for (let i = 1; i <= rowCount; i++) {
    const id = `row-${String(i).padStart(4, '0')}`
    baseItems.push(['row', id, 'staff-1', nextAt(), {
      id, table: 'jobs', order: i, values: { name: `Sample item ${i}`, price: i * 1250 },
      by: 'staff-1', at: baseAt + i * 500, made: baseAt + i * 500,
    }])
  }
  for (let i = 1; i <= orderCount; i++) {
    const id = `order-${String(i).padStart(4, '0')}`
    baseItems.push(['order', id, 'staff-1', nextAt(), {
      id, number: `ORD-${String(i).padStart(4, '0')}`, who: `Buyer ${i}`,
      lines: [{ id: 'o1', words: `Crate ${i}`, count: 2, price: 4200 + i * 100 }],
      state: 'confirmed', by: 'staff-1', at: baseAt + i * 900,
    }])
  }

  const billObj = (i) => {
    const id = `bill-${String(i).padStart(6, '0')}`
    const price = 1500 + (i % 97) * 325
    const count = (i % 4) + 1
    return {
      id,
      obj: {
        id, way: i % 2 === 0 ? 'in' : 'out', number: `INV-${String(i).padStart(6, '0')}`,
        who: `Supplier ${i % 500}`, lines: [{ id: 'l1', words: `Service ${i}`, count, price }],
        tax: '0', currency: 'GBP', sent: '2026-12-20', due: '2026-12-30', state: 'sent',
        by: 'staff-2', at: baseAt + (i % 86_400) * 1000,
      },
      minor: price * count,
    }
  }

  // Stream `items` COPY
  let billsTotalMinor = 0
  await writeChunk(proc.stdin, 'COPY items (kind, id, value) FROM stdin;\n')
  let buf = ''
  for (const [kind, id, , , obj] of baseItems) {
    buf += `${copyCell(kind)}\t${copyCell(id)}\t${copyCell(JSON.stringify(obj))}\n`
  }
  for (let i = 1; i <= billCount; i++) {
    const { id, obj, minor } = billObj(i)
    billsTotalMinor += minor
    buf += `bill\t${id}\t${copyCell(JSON.stringify(obj))}\n`
    if (buf.length >= 262_144) { await writeChunk(proc.stdin, buf); buf = '' }
  }
  if (buf.length) { await writeChunk(proc.stdin, buf); buf = '' }
  await writeChunk(proc.stdin, '\\.\n')

  // Stream `log` COPY
  await writeChunk(proc.stdin, 'COPY log (n, id, kind, item, who, at, was, now, salt, seal, hash) FROM stdin;\n')
  let n = 0
  let before = ''
  const emitLog = (lid, kind, item, who, at, nowJson) => {
    n += 1
    const salt = newSalt()
    const full = { n, id: lid, kind, item, who, at, was: null, now: nowJson }
    const seal = sealOf(salt, full)
    const hash = hashOf(before, full, seal)
    before = hash
    return `${n}\t${copyCell(lid)}\t${copyCell(kind)}\t${copyCell(item)}\t${copyCell(who)}\t${at}\t\\N\t${copyCell(nowJson)}\t${copyCell(salt)}\t${copyCell(seal)}\t${copyCell(hash)}\n`
  }
  for (const [kind, id, who, at, obj] of baseItems) {
    buf += emitLog(`seed-${kind}-${id}`, kind, id, who, at, JSON.stringify(obj))
  }
  for (let i = 1; i <= billCount; i++) {
    const { id, obj } = billObj(i)
    buf += emitLog(`seed-${id}`, 'bill', id, 'staff-2', baseAt + (i + 1000) * 1000, JSON.stringify(obj))
    if (buf.length >= 262_144) { await writeChunk(proc.stdin, buf); buf = '' }
  }
  if (buf.length) { await writeChunk(proc.stdin, buf); buf = '' }
  await writeChunk(proc.stdin, '\\.\n')

  // `about`
  const head = `${n} ${before}`
  await writeChunk(proc.stdin, `INSERT INTO about (key, value) VALUES ('version', '${SCHEMA_VERSION}'), ('head', ${sqlLit(head)});\n`)

  // Auxiliary tables (secrets, once, job, ran, out*, approvals)
  await writeChunk(proc.stdin, `INSERT INTO secrets (key, value) VALUES ('session/owner-1', 'v1:sample-sealed-token-1'), ('vault/mail', 'v1:sample-sealed-token-2');\n`)
  const fp1 = createHash('sha256').update('fp-1').digest('hex')
  await writeChunk(proc.stdin, `INSERT INTO once (key, fingerprint, claim, held_until, answer) VALUES ('form-submit-0001', '${fp1}', 'claim-0001', ${baseAt + 86_400_000}, '{"ok":true,"ref":"order-0001"}');\n`)
  await writeChunk(proc.stdin, `INSERT INTO job (id, lease, holder, value) VALUES ('copy', 0, 'worker-1', '{"born":${baseAt},"last":${baseAt + 60_000},"well":${baseAt + 60_000},"fails":0}');\n`)
  await writeChunk(proc.stdin, `INSERT INTO ran (n, job, at, since, took, ok, did, many, why) VALUES (1, 'copy', ${baseAt + 60_000}, ${baseAt + 60_000}, 42, 1, 1, 1, '');\n`)
  await writeChunk(proc.stdin, `INSERT INTO out_to (way, dest, key, stop, at) VALUES ('email', 'buyer1@example.test', 'stop-key-1', NULL, ${baseAt + 300});\n`)
  await writeChunk(proc.stdin, `INSERT INTO out_rules (key, value) VALUES ('rules', '{"on":{"email":true}}');\n`)
  await writeChunk(proc.stdin, `INSERT INTO out (id, once, way, dest, kind, about, body, by, alone, at, until, state, next, lease, holder, called, doubt, tries, ended, ref, why) VALUES ('out-0001', 'once-out-0001', 'email', 'buyer1@example.test', 'invoice', 'bill-000001', '{"words":"Invoice ready"}', 'staff-2', 0, ${baseAt + 400}, ${baseAt + 86_400_000}, 'sent', NULL, 0, NULL, ${baseAt + 450}, NULL, 1, ${baseAt + 500}, 'msg-ref-1', NULL);\n`)

  const dig1 = createHash('sha256').update('proposal-1').digest('hex')
  const dig2 = createHash('sha256').update('proposal-2').digest('hex')
  await writeChunk(proc.stdin, `INSERT INTO approval_proposal (id, scope, kind, subject, version, digest, for_person, amount_minor, currency, body, proposer, proposer_human, needs, ttl_ms, at) VALUES ('ap-1', 'house', 'bill', 'bill-000001', 1, '${dig1}', NULL, 3650, 'GBP', '{"bill":"bill-000001"}', 'staff-2', 1, 1, ${86_400_000 * 30}, '${new Date(baseAt + 1000).toISOString()}'), ('ap-2', 'house', 'agent', 'deed-0001', 1, '${dig2}', NULL, NULL, NULL, '{"deed":"deed-0001"}', 'agent-1', 0, 1, ${86_400_000 * 30}, '${new Date(baseAt + 5000).toISOString()}');\n`)
  await writeChunk(proc.stdin, `INSERT INTO approval_decision (scope, proposal_id, actor, actor_human, verdict, reason, at) VALUES ('house', 'ap-1', 'owner-1', 1, 'approve', NULL, '${new Date(baseAt + 2000).toISOString()}');\n`)
  await writeChunk(proc.stdin, `INSERT INTO approval_start (scope, proposal_id, actor, at) VALUES ('house', 'ap-1', 'owner-1', '${new Date(baseAt + 3000).toISOString()}');\n`)
  await writeChunk(proc.stdin, `INSERT INTO approval_finish (scope, proposal_id, ok, result, at) VALUES ('house', 'ap-1', 1, '{"paid":true}', '${new Date(baseAt + 4000).toISOString()}');\n`)

  // Stream `files` + `pieces` (including optional multi-GB random blobs, 4 MiB per row -> O(1) RAM)
  const smallBlob = Buffer.from('Sample PDF invoice payload for drill verification\n', 'utf8')
  const chunkA = randomBytes(16_384)
  const chunkB = randomBytes(8_192)
  let totalFileBytes = smallBlob.length + chunkA.length + chunkB.length

  await writeChunk(proc.stdin, 'COPY files (id, type, who, at, bytes) FROM stdin;\n')
  await writeChunk(proc.stdin, `file-small\tapplication/pdf\towner-1\t${baseAt + 100}\t${copyCell(smallBlob, 'bytea')}\n`)
  await writeChunk(proc.stdin, `file-multi\tapplication/octet-stream\tstaff-1\t${baseAt + 200}\t${copyCell(chunkA, 'bytea')}\n`)

  const piecePlan = []
  if (blobMiB > 0) {
    const FILE_MIB = 8
    const HALF = 4 * 1024 * 1024
    const count = Math.ceil(blobMiB / FILE_MIB)
    let rem = blobMiB * 1024 * 1024
    for (let i = 1; i <= count; i++) {
      const fid = `blob-${String(i).padStart(4, '0')}`
      const tot = Math.min(rem, FILE_MIB * 1024 * 1024)
      const p1 = Math.min(tot, HALF)
      const p2 = Math.max(0, tot - p1)
      await writeChunk(proc.stdin, `${fid}\tapplication/octet-stream\tstaff-1\t${baseAt + 10_000 + i}\t${copyCell(randomBytes(p1), 'bytea')}\n`)
      totalFileBytes += p1
      if (p2 > 0) piecePlan.push([fid, p2])
      rem -= tot
    }
  }
  await writeChunk(proc.stdin, '\\.\n')

  await writeChunk(proc.stdin, 'COPY pieces (id, n, bytes) FROM stdin;\n')
  await writeChunk(proc.stdin, `file-multi\t1\t${copyCell(chunkB, 'bytea')}\n`)
  for (const [fid, p2] of piecePlan) {
    await writeChunk(proc.stdin, `${fid}\t1\t${copyCell(randomBytes(p2), 'bytea')}\n`)
    totalFileBytes += p2
  }
  await writeChunk(proc.stdin, '\\.\n')

  for (const tbl of ['log', 'approval_proposal', 'approval_decision', 'approval_start', 'approval_finish']) {
    await writeChunk(proc.stdin, `ALTER TABLE ${tbl} ENABLE TRIGGER USER;\n`)
  }
  await writeChunk(proc.stdin, `SELECT setval(pg_get_serial_sequence('ran', 'n'), COALESCE((SELECT MAX(n) FROM ran), 1), (SELECT COUNT(*) > 0 FROM ran));\nCOMMIT;\n`)
  proc.stdin.end()

  const [code] = await exitPromise
  if (code !== 0) throw new Error(`seedPostgresDirect failed (${code}): ${stderr.trim()}`)

  return {
    max_n: n,
    head,
    bills: billCount,
    bills_total_minor: billsTotalMinor,
    file_bytes: totalFileBytes,
  }
}

/** Start an isolated PostgreSQL 16 cluster tuned for a 2 vCPU / 4 GB server with continuous WAL archiving. */
function startPgCluster({ pgdata, walDir, port, pgBin, archiveTimeout = 10 }) {
  mkdirSync(pgdata, { recursive: true, mode: 0o700 })
  mkdirSync(walDir, { recursive: true, mode: 0o700 })
  const sockDir = `${pgdata}.sock`
  execFileSync(join(pgBin, 'initdb'), ['-D', pgdata, '-U', 'bos', '--auth=trust', '--encoding=UTF8', '--locale=C'], {
    stdio: 'pipe',
  })
  mkdirSync(sockDir, { recursive: true, mode: 0o700 })
  writeFileSync(
    join(pgdata, 'postgresql.auto.conf'),
    [
      "listen_addresses = '127.0.0.1'",
      `port = ${port}`,
      `unix_socket_directories = '${sockDir}'`,
      "shared_buffers = '512MB'",
      "effective_cache_size = '2GB'",
      "work_mem = '16MB'",
      "maintenance_work_mem = '128MB'",
      'max_connections = 50',
      'synchronous_commit = on',
      'wal_level = replica',
      'archive_mode = on',
      `archive_command = 'cp %p "${walDir}/%f.tmp" && mv "${walDir}/%f.tmp" "${walDir}/%f"'`,
      `archive_timeout = ${archiveTimeout}`,
    ].join('\n') + '\n'
  )
  const logFile = join(pgdata, 'postgresql.log')
  execFileSync(join(pgBin, 'pg_ctl'), ['-D', pgdata, '-l', logFile, '-w', '-t', '30', 'start'], { stdio: 'pipe' })
  execFileSync(join(pgBin, 'createdb'), ['-h', '127.0.0.1', '-p', String(port), '-U', 'bos', 'bos'], { stdio: 'pipe' })
  return { pgUrl: `postgresql://bos@127.0.0.1:${port}/bos`, logFile, sockDir }
}

function stopPgImmediate(pgdata, pgBin) {
  try { execFileSync(join(pgBin, 'pg_ctl'), ['-D', pgdata, '-m', 'immediate', '-w', '-t', '15', 'stop'], { stdio: 'pipe' }) } catch { /* ignore */ }
}

function stopPgFast(pgdata, pgBin) {
  try { execFileSync(join(pgBin, 'pg_ctl'), ['-D', pgdata, '-m', 'fast', '-w', '-t', '15', 'stop'], { stdio: 'pipe' }) } catch { /* ignore */ }
}

/** Drill 1: SQLite scale drill — seed, write bench, backup usability + duration, destroy mid-write, one-command restore. */
async function runSqliteDrill(workDir, { billCount, blobMiB }) {
  const drillDir = join(workDir, 'sqlite-drill')
  const dataDir = join(drillDir, 'live-data')
  const archiveDir = join(drillDir, 'archive')
  const restoredDir = join(drillDir, 'restored-data')
  mkdirSync(archiveDir, { recursive: true, mode: 0o700 })

  try {
    const seedStart = Date.now()
    const { db, dbPath, sealPath } = initSqliteBusiness(dataDir)
    seedSampleBusiness(db, { billCount, rowCount: 60, orderCount: 15, blobMiB })
    db.exec('PRAGMA wal_checkpoint(TRUNCATE);')
    const seedMs = Date.now() - seedStart

    // Read seed metadata quickly (avoid double full-scan before drill).
    const seedMaxN = Number(db.prepare('SELECT MAX(n) AS n FROM log').get().n)
    const seedHead = String(db.prepare("SELECT value FROM about WHERE key = 'head'").get().value)
    const seedFileBytes = Number(db.prepare('SELECT (SELECT COALESCE(SUM(length(bytes)),0) FROM files) + (SELECT COALESCE(SUM(length(bytes)),0) FROM pieces) AS b').get().b)
    const seedBillsCount = Number(db.prepare("SELECT COUNT(*) AS n FROM items WHERE kind = 'bill'").get().n)
    let seedBillsMinor = 0
    for (const r of db.prepare("SELECT value FROM items WHERE kind = 'bill'").iterate()) {
      const obj = JSON.parse(String(r.value))
      for (const l of obj.lines ?? []) seedBillsMinor += Math.round(Number(l.count ?? 1) * Number(l.price ?? 0))
    }
    const dbBytes = statSync(dbPath).size
    const origSealSha = sha256File(sealPath)

    // 1a. Sustained durable write throughput + baseline write latency (5s, WAL + synchronous=FULL).
    const benchStart = Date.now()
    let benchWrites = 0
    let liveSeq = 0
    const ledger = []
    const baselineLat = []
    while (Date.now() - benchStart < 5000) {
      liveSeq += 1
      const at = Date.now()
      const { id, item, minor } = makeBillItem(liveSeq, at)
      const t0 = performance.now()
      const { n, hash } = appendSqliteWrite(db, { id: `w-${liveSeq}`, kind: 'bill', item: id, who: 'staff-2', at }, item)
      baselineLat.push(performance.now() - t0)
      ledger.push({ seq: liveSeq, n, id, at, minor, hash })
      benchWrites += 1
    }
    const benchElapsedMs = Date.now() - benchStart
    const writesPerSec = Number(((benchWrites * 1000) / benchElapsedMs).toFixed(2))

    // 1b. Measure ONE live regular backup (`backup-sqlite.mjs --once --keep 1`) WHILE live writes keep arriving!
    // Tracks app usability: write latency & busy/failure counts during the backup.
    const duringLat = []
    let duringErrors = 0
    const backupProc = spawn(
      process.execPath,
      [BACKUP_SQLITE, '--data', dataDir, '--archive', archiveDir, '--once', '--keep', '1'],
      { stdio: ['ignore', 'pipe', 'pipe'] }
    )
    let backupOut = ''
    let backupErr = ''
    backupProc.stdout.setEncoding('utf8')
    backupProc.stdout.on('data', (d) => { backupOut += d })
    backupProc.stderr.setEncoding('utf8')
    backupProc.stderr.on('data', (d) => { backupErr += d })

    let backupDone = false
    const backupExitPromise = once(backupProc, 'close').then(([code]) => {
      backupDone = true
      return code
    })

    // Stream writes every ~25ms while the backup runs (and for 2 seconds after it finishes, so there is real post-backup work lost on destruction).
    while (!backupDone) {
      liveSeq += 1
      const at = Date.now()
      const { id, item, minor } = makeBillItem(liveSeq, at)
      const t0 = performance.now()
      try {
        const { n, hash } = appendSqliteWrite(db, { id: `w-${liveSeq}`, kind: 'bill', item: id, who: 'staff-2', at }, item)
        duringLat.push(performance.now() - t0)
        ledger.push({ seq: liveSeq, n, id, at, minor, hash })
      } catch {
        duringErrors += 1
      }
      await sleep(25)
    }
    const backupCode = await backupExitPromise
    if (backupCode !== 0) throw new Error(`SQLite backup failed (${backupCode}): ${backupErr.trim()}`)
    const backupMeta = JSON.parse(backupOut.trim().split('\n').at(-1))

    // Keep writing for 2s after the backup completed before destroying DATA mid-write.
    const postEnd = Date.now() + 2000
    while (Date.now() < postEnd) {
      liveSeq += 1
      const at = Date.now()
      const { id, item, minor } = makeBillItem(liveSeq, at)
      const { n, hash } = appendSqliteWrite(db, { id: `w-${liveSeq}`, kind: 'bill', item: id, who: 'staff-2', at }, item)
      ledger.push({ seq: liveSeq, n, id, at, minor, hash })
      await sleep(25)
    }

    // 1c. Destroy DATA completely mid-write!
    const destroyedAt = Date.now()
    const totalCommittedPostSeed = ledger.length
    const lastCommitted = ledger.at(-1)
    try { db.close() } catch { /* ignore */ }
    rmSync(dataDir, { recursive: true, force: true })
    if (existsSync(dataDir)) throw new Error('SQLite dataDir was not destroyed')

    // 1d. Bring the destroyed business back with ONE command and time exact RTO.
    const restoreOut = execFileSync(
      process.execPath,
      [RESTORE_SQLITE, '--archive', archiveDir, '--data', restoredDir],
      { encoding: 'utf8', maxBuffer: 64 << 20 }
    )
    const restoreRes = JSON.parse(restoreOut)
    const restoredCensus = restoreRes.census
    const restoredSealSha = sha256File(join(restoredDir, 'seal.key'))

    // 1e. Verify counts, monetary totals, file bytes, hash chain, RPO, and RTO.
    const restoredPostSeed = restoredCensus.log.max_n - seedMaxN
    if (restoredPostSeed <= 0 || restoredPostSeed > ledger.length) {
      throw new Error(`Unexpected restoredPostSeed=${restoredPostSeed} (ledger=${ledger.length})`)
    }
    const expectedPrefix = ledger.slice(0, restoredPostSeed)
    const expectedBills = seedBillsCount + expectedPrefix.length
    const expectedMinor = seedBillsMinor + expectedPrefix.reduce((s, x) => s + x.minor, 0)
    const lastRestored = expectedPrefix.at(-1)

    const parityErrors = []
    if (restoredCensus.totals.bills !== expectedBills) parityErrors.push(`bills: ${restoredCensus.totals.bills} !== ${expectedBills}`)
    if (restoredCensus.totals.bills_total_minor !== expectedMinor) parityErrors.push(`bills_total_minor: ${restoredCensus.totals.bills_total_minor} !== ${expectedMinor}`)
    if (restoredCensus.log.head !== `${lastRestored.n} ${lastRestored.hash}`) parityErrors.push(`log.head mismatch`)
    if (restoredCensus.totals.file_bytes !== seedFileBytes) parityErrors.push(`file_bytes: ${restoredCensus.totals.file_bytes} !== ${seedFileBytes}`)
    if (restoredSealSha !== origSealSha) parityErrors.push('seal.key SHA-256 mismatch')
    if (parityErrors.length) throw new Error(`SQLite restore verification failed:\n  ${parityErrors.join('\n  ')}`)

    const lostWrites = totalCommittedPostSeed - restoredPostSeed
    const dataLostMs = Math.max(0, lastCommitted.at - lastRestored.at)
    const rtoMs = restoreRes.rto_ms

    return {
      engine: 'sqlite',
      pass: dataLostMs <= 300_000 && rtoMs <= 1_800_000,
      business_size: {
        seed_bills: seedBillsCount,
        committed_bills: seedBillsCount + totalCommittedPostSeed,
        log_entries: restoredCensus.log.many,
        file_bytes: seedFileBytes,
        file_gib: Number((seedFileBytes / (1024 ** 3)).toFixed(3)),
        db_bytes: dbBytes,
        db_gib: Number((dbBytes / (1024 ** 3)).toFixed(3)),
        seed_ms: seedMs,
      },
      writes_per_sec: writesPerSec,
      baseline_write_latency: latencyStats(baselineLat),
      during_backup_usability: {
        ...latencyStats(duringLat),
        write_errors: duringErrors,
      },
      regular_backup: {
        duration_ms: backupMeta.duration_ms,
        duration_sec: Number((backupMeta.duration_ms / 1000).toFixed(3)),
        vacuum_ms: backupMeta.vacuum_ms,
        verify_ms: backupMeta.verify_ms,
        sha256_ms: backupMeta.sha256_ms,
        snapshot_bytes: backupMeta.size,
        fits_in_60s_interval: backupMeta.duration_ms < 60_000,
      },
      destroyed_at: destroyedAt,
      committed_post_seed: totalCommittedPostSeed,
      restored_post_seed: restoredPostSeed,
      lost_writes: lostWrites,
      data_lost_ms: dataLostMs,
      data_lost_sec: Number((dataLostMs / 1000).toFixed(3)),
      rto_ms: rtoMs,
      rto_sec: Number((rtoMs / 1000).toFixed(3)),
      rto_min: Number((rtoMs / 60_000).toFixed(3)),
      cgroup_after: readCgroupLimits(),
      verified_totals: {
        restored_bills: restoredCensus.totals.bills,
        restored_bills_total_minor: restoredCensus.totals.bills_total_minor,
        restored_file_bytes: restoredCensus.totals.file_bytes,
        restored_log_entries: restoredCensus.log.many,
        restored_log_head: restoredCensus.log.head,
        seal_restored_match: true,
      },
    }
  } finally {
    rmSync(drillDir, { recursive: true, force: true })
  }
}

/** Drill 2: Postgres scale drill — direct COPY seed, basebackup usability + duration, live WAL archiving, destroy, PITR restore. */
async function runPostgresDrill(workDir, pgBin, { billCount, blobMiB }) {
  const drillDir = join(workDir, 'pg-drill')
  const pgdata = join(drillDir, 'live-pgdata')
  const archiveDir = join(drillDir, 'archive')
  const walDir = join(archiveDir, 'wal')
  const restoredPgdata = join(drillDir, 'restored-pgdata')
  const sealPath = join(drillDir, 'seal.key')
  const livePort = 55432
  const restorePort = 55433
  mkdirSync(drillDir, { recursive: true, mode: 0o700 })
  writeFileSync(sealPath, randomBytes(32).toString('hex'), { mode: 0o600 })
  const origSealSha = sha256File(sealPath)

  const { pgUrl } = startPgCluster({ pgdata, walDir, port: livePort, pgBin, archiveTimeout: 10 })
  try {
    const seedStart = Date.now()
    const seed = await seedPostgresDirect(pgUrl, pgBin, { billCount, rowCount: 60, orderCount: 15, blobMiB })
    psqlQuery(pgUrl, 'CHECKPOINT;', pgBin)
    // Remove pre-basebackup seeding WAL segments before taking the initial verified pg_basebackup (-X stream).
    rmSync(walDir, { recursive: true, force: true })
    mkdirSync(walDir, { recursive: true, mode: 0o700 })
    const seedMs = Date.now() - seedStart
    const dbBytes = Number(psqlQuery(pgUrl, 'SELECT pg_database_size(current_database())::bigint', pgBin).trim() || 0)

    let [curNStr, curHash] = seed.head.split(' ')
    let curN = Number(curNStr)
    const writer = new PgTxWriter(pgUrl, pgBin)
    const ledger = []
    let liveSeq = 0

    // 2a. Sustained durable write throughput + baseline write latency (5s, synchronous_commit=on).
    const benchStart = Date.now()
    let benchWrites = 0
    const baselineLat = []
    while (Date.now() - benchStart < 5000) {
      liveSeq += 1
      curN += 1
      const at = Date.now()
      const { id, item, minor } = makeBillItem(liveSeq, at)
      const nowJson = JSON.stringify(item)
      const salt = newSalt()
      const full = { n: curN, id: `pg-w-${liveSeq}`, kind: 'bill', item: id, who: 'staff-2', at, was: null, now: nowJson }
      const seal = sealOf(salt, full)
      const hash = hashOf(curHash, full, seal)
      curHash = hash
      const t0 = performance.now()
      await writer.commitBosWrite({ ...full, salt, seal, hash }, item, `${curN} ${hash}`)
      baselineLat.push(performance.now() - t0)
      ledger.push({ seq: liveSeq, n: curN, id, at, minor, hash })
      benchWrites += 1
    }
    const benchElapsedMs = Date.now() - benchStart
    const writesPerSec = Number(((benchWrites * 1000) / benchElapsedMs).toFixed(2))

    // 2b. Take verified pg_basebackup WHILE live writes keep arriving! Measure basebackup duration & write usability.
    const duringLat = []
    let duringErrors = 0
    const backupProc = spawn(
      'bash',
      [BACKUP_PG, '--archive', archiveDir, '--host', '127.0.0.1', '--port', String(livePort), '--user', 'bos', '--seal', sealPath],
      { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PG_BIN: pgBin } }
    )
    let backupOut = ''
    let backupErr = ''
    backupProc.stdout.setEncoding('utf8')
    backupProc.stdout.on('data', (d) => { backupOut += d })
    backupProc.stderr.setEncoding('utf8')
    backupProc.stderr.on('data', (d) => { backupErr += d })

    let backupDone = false
    const backupExitPromise = once(backupProc, 'close').then(([code]) => {
      backupDone = true
      return code
    })

    while (!backupDone) {
      liveSeq += 1
      curN += 1
      const at = Date.now()
      const { id, item, minor } = makeBillItem(liveSeq, at)
      const nowJson = JSON.stringify(item)
      const salt = newSalt()
      const full = { n: curN, id: `pg-w-${liveSeq}`, kind: 'bill', item: id, who: 'staff-2', at, was: null, now: nowJson }
      const seal = sealOf(salt, full)
      const hash = hashOf(curHash, full, seal)
      curHash = hash
      const t0 = performance.now()
      try {
        await writer.commitBosWrite({ ...full, salt, seal, hash }, item, `${curN} ${hash}`)
        duringLat.push(performance.now() - t0)
        ledger.push({ seq: liveSeq, n: curN, id, at, minor, hash })
      } catch {
        duringErrors += 1
      }
      await sleep(25)
    }
    const backupCode = await backupExitPromise
    if (backupCode !== 0) throw new Error(`Postgres basebackup failed (${backupCode}): ${backupErr.trim()}`)
    const backupMeta = JSON.parse(backupOut.trim().split('\n').at(-1))

    // 2c. Keep streaming live writes for 12s while archive_timeout=10 ships WAL segments to archive/wal/.
    const streamEnd = Date.now() + 12_000
    while (Date.now() < streamEnd) {
      liveSeq += 1
      curN += 1
      const at = Date.now()
      const { id, item, minor } = makeBillItem(liveSeq, at)
      const nowJson = JSON.stringify(item)
      const salt = newSalt()
      const full = { n: curN, id: `pg-w-${liveSeq}`, kind: 'bill', item: id, who: 'staff-2', at, was: null, now: nowJson }
      const seal = sealOf(salt, full)
      const hash = hashOf(curHash, full, seal)
      curHash = hash
      await writer.commitBosWrite({ ...full, salt, seal, hash }, item, `${curN} ${hash}`)
      ledger.push({ seq: liveSeq, n: curN, id, at, minor, hash })
      await sleep(25)
    }

    // Measure one incremental WAL switch + archive latency (the ongoing <=60s backup step in Postgres).
    const walSwitchStart = Date.now()
    psqlQuery(pgUrl, 'SELECT pg_switch_wal();', pgBin)
    const walSwitchMs = Date.now() - walSwitchStart

    // Write 2 more seconds of unarchived post-switch writes so destruction really tests mid-write data loss!
    const postSwitchEnd = Date.now() + 2000
    while (Date.now() < postSwitchEnd) {
      liveSeq += 1
      curN += 1
      const at = Date.now()
      const { id, item, minor } = makeBillItem(liveSeq, at)
      const nowJson = JSON.stringify(item)
      const salt = newSalt()
      const full = { n: curN, id: `pg-w-${liveSeq}`, kind: 'bill', item: id, who: 'staff-2', at, was: null, now: nowJson }
      const seal = sealOf(salt, full)
      const hash = hashOf(curHash, full, seal)
      curHash = hash
      await writer.commitBosWrite({ ...full, salt, seal, hash }, item, `${curN} ${hash}`)
      ledger.push({ seq: liveSeq, n: curN, id, at, minor, hash })
      await sleep(25)
    }

    // 2d. Destroy Postgres mid-write: immediate crash-stop + rm -rf PGDATA!
    writer.close()
    const destroyedAt = Date.now()
    const lastCommitted = ledger.at(-1)
    const totalCommittedPostSeed = ledger.length

    stopPgImmediate(pgdata, pgBin)
    rmSync(pgdata, { recursive: true, force: true })
    rmSync(`${pgdata}.sock`, { recursive: true, force: true })
    if (existsSync(pgdata)) throw new Error('Postgres PGDATA was not destroyed')

    // 2e. Bring the destroyed Postgres server back with ONE command and time exact RTO.
    const restoreOut = execFileSync(
      'bash',
      [RESTORE_PG, '--archive', archiveDir, '--pgdata', restoredPgdata, '--port', String(restorePort), '--db', 'bos', '--user', 'bos'],
      { encoding: 'utf8', maxBuffer: 64 << 20, env: { ...process.env, PG_BIN: pgBin } }
    )
    const restoreRes = JSON.parse(restoreOut)
    const restoredCensus = restoreRes.census
    const restoredSealSha = sha256File(join(restoredPgdata, 'seal.key'))

    // 2f. Verify restored counts, monetary totals, file bytes, hash chain, RPO, and RTO.
    const restoredPostSeed = restoredCensus.log.max_n - seed.max_n
    if (restoredPostSeed <= 0 || restoredPostSeed > ledger.length) {
      throw new Error(`Unexpected Postgres restoredPostSeed=${restoredPostSeed} (ledger=${ledger.length})`)
    }
    const expectedPrefix = ledger.slice(0, restoredPostSeed)
    const expectedBills = seed.bills + expectedPrefix.length
    const expectedMinor = seed.bills_total_minor + expectedPrefix.reduce((s, x) => s + x.minor, 0)
    const lastRestored = expectedPrefix.at(-1)

    const parityErrors = []
    if (restoredCensus.totals.bills !== expectedBills) parityErrors.push(`bills: ${restoredCensus.totals.bills} !== ${expectedBills}`)
    if (restoredCensus.totals.bills_total_minor !== expectedMinor) parityErrors.push(`bills_total_minor: ${restoredCensus.totals.bills_total_minor} !== ${expectedMinor}`)
    if (restoredCensus.log.head !== `${lastRestored.n} ${lastRestored.hash}`) parityErrors.push('log.head mismatch')
    if (restoredCensus.totals.file_bytes !== seed.file_bytes) parityErrors.push(`file_bytes: ${restoredCensus.totals.file_bytes} !== ${seed.file_bytes}`)
    if (restoredSealSha !== origSealSha) parityErrors.push('seal.key SHA-256 mismatch')
    if (parityErrors.length) throw new Error(`Postgres restore verification failed:\n  ${parityErrors.join('\n  ')}`)

    const lostWrites = totalCommittedPostSeed - restoredPostSeed
    const dataLostMs = Math.max(0, lastCommitted.at - lastRestored.at)
    const rtoMs = restoreRes.rto_ms

    return {
      engine: 'postgres',
      pass: dataLostMs <= 300_000 && rtoMs <= 1_800_000,
      business_size: {
        seed_bills: seed.bills,
        committed_bills: seed.bills + totalCommittedPostSeed,
        log_entries: restoredCensus.log.many,
        file_bytes: seed.file_bytes,
        file_gib: Number((seed.file_bytes / (1024 ** 3)).toFixed(3)),
        db_bytes: dbBytes,
        db_gib: Number((dbBytes / (1024 ** 3)).toFixed(3)),
        seed_ms: seedMs,
      },
      writes_per_sec: writesPerSec,
      baseline_write_latency: latencyStats(baselineLat),
      during_basebackup_usability: {
        ...latencyStats(duringLat),
        write_errors: duringErrors,
      },
      regular_backup: {
        basebackup_duration_ms: backupMeta.duration_ms,
        basebackup_duration_sec: Number((backupMeta.duration_ms / 1000).toFixed(3)),
        incremental_wal_switch_ms: walSwitchMs,
      },
      destroyed_at: destroyedAt,
      committed_post_seed: totalCommittedPostSeed,
      restored_post_seed: restoredPostSeed,
      lost_writes: lostWrites,
      data_lost_ms: dataLostMs,
      data_lost_sec: Number((dataLostMs / 1000).toFixed(3)),
      rto_ms: rtoMs,
      rto_sec: Number((rtoMs / 1000).toFixed(3)),
      rto_min: Number((rtoMs / 60_000).toFixed(3)),
      cgroup_after: readCgroupLimits(),
      verified_totals: {
        restored_bills: restoredCensus.totals.bills,
        restored_bills_total_minor: restoredCensus.totals.bills_total_minor,
        restored_file_bytes: restoredCensus.totals.file_bytes,
        restored_log_entries: restoredCensus.log.many,
        restored_log_head: restoredCensus.log.head,
        seal_restored_match: true,
      },
    }
  } finally {
    stopPgImmediate(pgdata, pgBin)
    stopPgFast(restoredPgdata, pgBin)
    rmSync(drillDir, { recursive: true, force: true })
  }
}

/** Drill 3: T-573 SQLite -> Postgres one-command migration + parity + PG trigger proofs + restore on migrated copy. */
async function runMigrationDrill(workDir, pgBin) {
  const drillDir = join(workDir, 'mig-drill')
  const sqliteDir = join(drillDir, 'sqlite-data')
  const pgdata = join(drillDir, 'pg-data')
  const archiveDir = join(drillDir, 'pg-archive')
  const walDir = join(archiveDir, 'wal')
  const restoredPgdata = join(drillDir, 'pg-restored')
  const livePort = 55434
  const restorePort = 55435

  const { db, dbPath, sealPath } = initSqliteBusiness(sqliteDir)
  seedSampleBusiness(db, { billCount: 40, rowCount: 120, orderCount: 20 })
  db.close()
  const sqliteCensus = censusSqlite(dbPath)

  const { pgUrl } = startPgCluster({ pgdata, walDir, port: livePort, pgBin, archiveTimeout: 60 })
  try {
    const migOut = execFileSync(
      process.execPath,
      [MIGRATE_SCRIPT, '--sqlite', dbPath, '--pg', pgUrl],
      { encoding: 'utf8', maxBuffer: 64 << 20, env: { ...process.env, PG_BIN: pgBin } }
    )
    const migRes = JSON.parse(migOut)
    if (!migRes.parity_ok || migRes.diffs.length) throw new Error(`Migration failed parity: ${JSON.stringify(migRes.diffs)}`)

    const statesOut = psqlQuery(pgUrl, "SELECT id || '=' || state FROM approval_state ORDER BY id", pgBin).trim().split('\n')
    if (JSON.stringify(statesOut) !== JSON.stringify(['ap-1=done', 'ap-2=waiting'])) {
      throw new Error(`approval_state mismatch: ${JSON.stringify(statesOut)}`)
    }

    let agentApprovalBlocked = false
    try {
      psqlQuery(pgUrl, "INSERT INTO approval_decision (scope, proposal_id, actor, actor_human, verdict) VALUES ('house', 'ap-2', 'agent-1', 0, 'approve')", pgBin)
    } catch (err) {
      if (String(err.stderr || err.message).includes('APPROVAL_HUMAN')) agentApprovalBlocked = true
    }
    if (!agentApprovalBlocked) throw new Error('Expected APPROVAL_HUMAN trigger to reject agent approval')

    let logDeleteBlocked = false
    try {
      psqlQuery(pgUrl, 'DELETE FROM log WHERE n = 1', pgBin)
    } catch (err) {
      if (String(err.stderr || err.message).includes('What happened is not taken out')) logDeleteBlocked = true
    }
    if (!logDeleteBlocked) throw new Error('Expected log_stays trigger to reject DELETE FROM log')

    execFileSync(
      'bash',
      [BACKUP_PG, '--archive', archiveDir, '--host', '127.0.0.1', '--port', String(livePort), '--user', 'bos', '--seal', sealPath],
      { stdio: 'pipe', env: { ...process.env, PG_BIN: pgBin } }
    )
    psqlQuery(pgUrl, 'SELECT pg_switch_wal()', pgBin)
    await sleep(500)

    stopPgImmediate(pgdata, pgBin)
    rmSync(pgdata, { recursive: true, force: true })

    const restoreOut = execFileSync(
      'bash',
      [RESTORE_PG, '--archive', archiveDir, '--pgdata', restoredPgdata, '--port', String(restorePort), '--db', 'bos', '--user', 'bos'],
      { encoding: 'utf8', maxBuffer: 64 << 20, env: { ...process.env, PG_BIN: pgBin } }
    )
    const restoreRes = JSON.parse(restoreOut)
    const postRestoreDiffs = compareCensus(sqliteCensus, restoreRes.census)
    if (postRestoreDiffs.length) throw new Error(`Post-restore parity mismatch:\n  ${postRestoreDiffs.join('\n  ')}`)

    return {
      pass: true,
      migration_duration_ms: migRes.duration_ms,
      tables_verified: ALL_TABLES.length,
      totals: migRes.target.totals,
      pg_triggers_verified: { approval_state: statesOut, agent_approval_blocked: agentApprovalBlocked, log_delete_blocked: logDeleteBlocked },
      migrated_pg_restore_rto_ms: restoreRes.rto_ms,
      migrated_pg_restore_parity_ok: true,
    }
  } finally {
    stopPgImmediate(pgdata, pgBin)
    stopPgFast(restoredPgdata, pgBin)
    rmSync(drillDir, { recursive: true, force: true })
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const only = args.only || 'all'
  const billCount = Number(args.bills ?? 25)
  const blobMiB = Number(args['blob-mib'] ?? 0)
  const requireLimits = Boolean(args['require-cgroup-limits'])

  const cgroupStart = readCgroupLimits()
  if (requireLimits) {
    if (!cgroupStart) throw new Error('No Linux cgroupv2 found')
    const memMax = Number(cgroupStart.memory_max)
    if (!Number.isFinite(memMax) || memMax > 4294967296) {
      throw new Error(`Enforced memory.max (${cgroupStart.memory_max}) exceeds 4 GiB (4294967296)`)
    }
    if (cgroupStart.memory_swap_max !== '0') {
      throw new Error(`Enforced memory.swap.max (${cgroupStart.memory_swap_max}) must be 0`)
    }
    const [quota, period] = String(cgroupStart.cpu_max || '').split(' ').map(Number)
    if (!Number.isFinite(quota) || !Number.isFinite(period) || quota / period > 2.01) {
      throw new Error(`Enforced cpu.max (${cgroupStart.cpu_max}) exceeds 2 CPUs`)
    }
  }

  const baseDir = args.workdir ? resolve(args.workdir) : tmpdir()
  mkdirSync(baseDir, { recursive: true })
  const workDir = mkdtempSync(join(baseDir, 'bos-drill-'))
  chmodSync(workDir, 0o700)
  const pgBin = only === 'sqlite' ? null : findPgBin()

  const report = {
    started_at: new Date().toISOString(),
    environment: {
      node: process.version,
      cpus: cpus().length,
      host_ram_mb: Math.round(totalmem() / (1024 * 1024)),
      cgroup_enforced: cgroupStart,
      postgres_version: pgBin ? execFileSync(join(pgBin, 'postgres'), ['--version'], { encoding: 'utf8' }).trim() : null,
    },
    scale: { billCount, blobMiB },
    drills: {},
  }

  try {
    if (only === 'all' || only === 'sqlite') {
      report.drills.sqlite = await runSqliteDrill(workDir, { billCount, blobMiB })
    }
    if (only === 'all' || only === 'pg') {
      report.drills.postgres = await runPostgresDrill(workDir, pgBin, { billCount, blobMiB })
    }
    if (only === 'all' || only === 'migrate') {
      report.drills.migrate = await runMigrationDrill(workDir, pgBin)
    }
    report.cgroup_final = readCgroupLimits()
    report.node_peak_rss_mb = Math.round(process.memoryUsage().rss / (1024 * 1024))
    report.finished_at = new Date().toISOString()

    const text = JSON.stringify(report, null, 2) + '\n'
    if (args.out) {
      mkdirSync(dirname(resolve(args.out)), { recursive: true })
      writeFileSync(resolve(args.out), text)
    }
    process.stdout.write(text)
  } finally {
    rmSync(workDir, { recursive: true, force: true })
  }
}

if (process.argv[1] && basename(process.argv[1]) === 'drill.mjs') {
  main().catch((err) => {
    console.error(err.stack || err.message)
    process.exit(1)
  })
}
