#!/usr/bin/env node
// origin: siso build. Off-server encrypted disaster-recovery drill + steady-load wire bandwidth + 3 planted-mistake proofs (T-572).
// Runs SQLite and Postgres 16 at realistic scale (--bills 500000 --blob-mib 2048) inside a kernel-enforced
// 2-CPU / 4-GiB / 0-swap cgroup, shipping encrypted incremental backups over OpenSSH SFTP protocol, deleting
// EVERYTHING on the server (DB, local archive, seal.key, config, local backup key), and restoring from ONLY the
// far side + owner's key.
//
// Usage:
//   node drill-offsite.mjs [--only sqlite|pg|mistakes|all] [--bills 500000] [--blob-mib 2048] [--steady-sec 60]
//     [--require-cgroup-limits] [--workdir <dir>] [--out <json>]
import { execFileSync, spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readSync, readdirSync, rmSync, statSync, writeFileSync, writeSync, closeSync } from 'node:fs'
import { cpus, tmpdir, totalmem } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  APPROVALS_PG_SQL,
  SCHEMA_PG_SQL,
  SCHEMA_VERSION,
  appendSqliteWrite,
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
import { installSystemd } from './install-systemd.mjs'
import { initOffsite } from './offsite-init.mjs'
import { backupPgBaseOffsite, backupSqliteOffsite } from './offsite-backup.mjs'
import { restorePgOffsite, restoreSqliteOffsite } from './offsite-restore.mjs'
import { checkOffsiteStatus } from './offsite-status.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const BACKUP_SCRIPT = join(HERE, 'offsite-backup.mjs')
const RESTORE_SCRIPT = join(HERE, 'offsite-restore.mjs')
const STATUS_SCRIPT = join(HERE, 'offsite-status.mjs')
const SFTP_METER = join(HERE, 'sftp-wire-meter.mjs')
const SFTP_SERVER = ['/usr/lib/openssh/sftp-server', '/usr/libexec/sftp-server'].find((p) => existsSync(p))

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const sqlLit = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`)

function copyCell(val, kind = 'text') {
  if (val === null || val === undefined) return '\\N'
  if (kind === 'bytea') return '\\\\x' + Buffer.from(val).toString('hex')
  return String(val).replace(/\\/g, '\\\\').replace(/\t/g, '\\t').replace(/\n/g, '\\n').replace(/\r/g, '\\r')
}
async function writeChunk(stream, text) { if (!stream.write(text)) await once(stream, 'drain') }

function sumWireLog(logFile) {
  if (!existsSync(logFile)) return { tx_bytes: 0, rx_bytes: 0, calls: 0 }
  let tx = 0
  let rx = 0
  let calls = 0
  for (const line of readFileSync(logFile, 'utf8').split('\n').filter(Boolean)) {
    const o = JSON.parse(line)
    tx += o.tx_bytes || 0
    rx += o.rx_bytes || 0
    calls += 1
  }
  return { tx_bytes: tx, rx_bytes: rx, calls }
}

function makeBillItem(seq, at) {
  const id = `live-bill-${String(seq).padStart(6, '0')}`
  const price = 1000 + (seq % 97) * 50
  const count = (seq % 3) + 1
  return {
    id,
    item: {
      id, way: 'out', number: `LIVE-${String(seq).padStart(6, '0')}`, who: `Customer ${seq}`,
      lines: [{ id: 'l1', words: `Job ${seq}`, count, price }],
      tax: '0', currency: 'GBP', sent: '2026-12-25', due: '2027-01-05', state: 'sent', by: 'staff-2', at,
    },
    minor: price * count,
  }
}

/** Verify no plaintext seal.key or unencrypted SQLite header exists anywhere on the far side. */
function assertNoPlaintextOnFarSide(farDir, sealText) {
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name)
      if (e.isDirectory()) walk(p)
      else {
        if (e.name === 'seal.key' || e.name === 'business.db') {
          throw new Error(`Plaintext file leaked to far side: ${p}`)
        }
        const st = statSync(p)
        if (st.size < 1024 * 1024) {
          const content = readFileSync(p)
          if (content.includes(Buffer.from(sealText, 'utf8'))) {
            throw new Error(`Plaintext seal.key bytes leaked inside far-side file: ${p}`)
          }
          if (content.subarray(0, 15).toString('utf8') === 'SQLite format 3') {
            throw new Error(`Plaintext SQLite header leaked on far side: ${p}`)
          }
        }
      }
    }
  }
  walk(farDir)
}

class PgTxWriter {
  constructor(pgUrl, pgBin) {
    this.proc = spawn(join(pgBin, 'psql'), [pgUrl, '-v', 'ON_ERROR_STOP=1', '-q', '-t', '-A'], { stdio: ['pipe', 'pipe', 'pipe'] })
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
        if (this.waiter && line.startsWith('ACK:')) { const w = this.waiter; this.waiter = null; w.resolve(line) }
      }
    })
    this.proc.stderr.setEncoding('utf8')
    this.proc.stderr.on('data', (d) => { this.stderr += d })
    this.proc.on('exit', (code) => {
      this.closed = true
      if (this.waiter) { const w = this.waiter; this.waiter = null; w.reject(new Error(`psql exited (${code}): ${this.stderr.trim()}`)) }
    })
  }
  commitBosWrite(entry, itemObj, head) {
    const nowJson = JSON.stringify(itemObj)
    const sql = [
      'BEGIN;',
      `INSERT INTO log (n, id, kind, item, who, at, was, now, salt, seal, hash) VALUES (${entry.n}, ${sqlLit(entry.id)}, ${sqlLit(entry.kind)}, ${sqlLit(entry.item)}, ${sqlLit(entry.who)}, ${entry.at}, NULL, ${sqlLit(nowJson)}, ${sqlLit(entry.salt)}, ${sqlLit(entry.seal)}, ${sqlLit(entry.hash)});`,
      `INSERT INTO items (kind, id, value) VALUES (${sqlLit(entry.kind)}, ${sqlLit(entry.item)}, ${sqlLit(nowJson)}) ON CONFLICT (kind, id) DO UPDATE SET value = excluded.value;`,
      `INSERT INTO about (key, value) VALUES ('head', ${sqlLit(head)}) ON CONFLICT (key) DO UPDATE SET value = excluded.value;`,
      'COMMIT;',
      `SELECT 'ACK:' || ${entry.n};`,
    ].join('\n') + '\n'
    return new Promise((res, rej) => { this.waiter = { resolve: res, reject: rej }; this.proc.stdin.write(sql) })
  }
  close() {
    if (!this.closed) {
      try { this.proc.stdin.end() } catch { /* ignore */ }
      try { this.proc.kill('SIGTERM') } catch { /* ignore */ }
    }
  }
}

async function seedPostgresDirect(pgUrl, pgBin, { billCount = 25, rowCount = 60, orderCount = 15, blobMiB = 0 } = {}) {
  const baseAt = Date.UTC(2026, 11, 20, 9, 0, 0)
  let seq = 0
  const nextAt = () => baseAt + (++seq) * 1000
  const proc = spawn(join(pgBin, 'psql'), [pgUrl, '-v', 'ON_ERROR_STOP=1', '-q'], { stdio: ['pipe', 'pipe', 'pipe'] })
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

  const baseItems = [
    ['house', 'house', 'owner-1', nextAt(), { id: 'house', name: 'Northbridge Workshop', line: 'Made-up drill business', lang: 'en', zone: 'UTC', currency: 'GBP' }],
    ['person', 'owner-1', 'owner-1', nextAt(), { id: 'owner-1', name: 'Sam Patel', role: 'Owner', team: 'Office', email: 'sam@workshop.example', access: 'owner' }],
    ['person', 'staff-1', 'owner-1', nextAt(), { id: 'staff-1', name: 'Nora Chen', role: 'Ops', team: 'Delivery', email: 'nora@workshop.example', access: 'member' }],
    ['person', 'staff-2', 'owner-1', nextAt(), { id: 'staff-2', name: 'Owen Brooks', role: 'Finance', team: 'Office', email: 'owen@workshop.example', access: 'member' }],
    ['person', 'agent-1', 'owner-1', nextAt(), { id: 'agent-1', name: 'Desk Helper', role: 'Assistant', team: 'Office', email: 'helper@workshop.example', access: 'member', agent: true }],
    ['table', 'jobs', 'owner-1', nextAt(), { id: 'jobs', name: 'Jobs', one: 'Job', icon: 'Briefcase', order: 1, by: 'owner-1', at: baseAt, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money', currency: 'GBP' }] }],
  ]
  for (let i = 1; i <= rowCount; i++) {
    const id = `row-${String(i).padStart(4, '0')}`
    baseItems.push(['row', id, 'staff-1', nextAt(), { id, table: 'jobs', order: i, values: { name: `Sample item ${i}`, price: i * 1250 }, by: 'staff-1', at: baseAt + i * 500, made: baseAt + i * 500 }])
  }
  for (let i = 1; i <= orderCount; i++) {
    const id = `order-${String(i).padStart(4, '0')}`
    baseItems.push(['order', id, 'staff-1', nextAt(), { id, number: `ORD-${String(i).padStart(4, '0')}`, who: `Buyer ${i}`, lines: [{ id: 'o1', words: `Crate ${i}`, count: 2, price: 4200 + i * 100 }], state: 'confirmed', by: 'staff-1', at: baseAt + i * 900 }])
  }
  const billObj = (i) => {
    const id = `bill-${String(i).padStart(6, '0')}`
    const price = 1500 + (i % 97) * 325
    const count = (i % 4) + 1
    return { id, obj: { id, way: i % 2 === 0 ? 'in' : 'out', number: `INV-${String(i).padStart(6, '0')}`, who: `Supplier ${i % 500}`, lines: [{ id: 'l1', words: `Service ${i}`, count, price }], tax: '0', currency: 'GBP', sent: '2026-12-20', due: '2026-12-30', state: 'sent', by: 'staff-2', at: baseAt + (i % 86_400) * 1000 }, minor: price * count }
  }

  let billsTotalMinor = 0
  await writeChunk(proc.stdin, 'COPY items (kind, id, value) FROM stdin;\n')
  let buf = ''
  for (const [kind, id, , , obj] of baseItems) buf += `${copyCell(kind)}\t${copyCell(id)}\t${copyCell(JSON.stringify(obj))}\n`
  for (let i = 1; i <= billCount; i++) {
    const { id, obj, minor } = billObj(i)
    billsTotalMinor += minor
    buf += `bill\t${id}\t${copyCell(JSON.stringify(obj))}\n`
    if (buf.length >= 262_144) { await writeChunk(proc.stdin, buf); buf = '' }
  }
  if (buf.length) { await writeChunk(proc.stdin, buf); buf = '' }
  await writeChunk(proc.stdin, '\\.\n')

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
  for (const [kind, id, who, at, obj] of baseItems) buf += emitLog(`seed-${kind}-${id}`, kind, id, who, at, JSON.stringify(obj))
  for (let i = 1; i <= billCount; i++) {
    const { id, obj } = billObj(i)
    buf += emitLog(`seed-${id}`, 'bill', id, 'staff-2', baseAt + (i + 1000) * 1000, JSON.stringify(obj))
    if (buf.length >= 262_144) { await writeChunk(proc.stdin, buf); buf = '' }
  }
  if (buf.length) { await writeChunk(proc.stdin, buf); buf = '' }
  await writeChunk(proc.stdin, '\\.\n')

  const head = `${n} ${before}`
  await writeChunk(proc.stdin, `INSERT INTO about (key, value) VALUES ('version', '${SCHEMA_VERSION}'), ('head', ${sqlLit(head)});\n`)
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
  return { max_n: n, head, bills: billCount, bills_total_minor: billsTotalMinor, file_bytes: totalFileBytes }
}

function stopPg(pgdata, pgBin, mode = 'immediate') {
  try { execFileSync(join(pgBin, 'pg_ctl'), ['-D', pgdata, '-m', mode, '-w', '-t', '15', 'stop'], { stdio: 'pipe' }) } catch { /* ignore */ }
}

/** 1. SQLite off-server encrypted incremental drill (500k bills + 2 GiB files). */
async function runSqliteOffsiteDrill(workDir, { billCount, blobMiB, steadySec }) {
  if (!SFTP_SERVER) throw new Error('OpenSSH sftp-server not found')
  const drillDir = join(workDir, 'offsite-sqlite')
  const serverDir = join(drillDir, 'server')
  const dataDir = join(serverDir, 'data')
  const cfgDir = join(serverDir, 'etc-bos-backup')
  const farDir = join(drillDir, 'far-side-sftp-repo')
  const ownerSafeDir = join(drillDir, 'owner-key-safe')
  const emptyBoxDir = join(drillDir, 'new-empty-server')
  const wireLog = join(drillDir, 'sftp-wire.jsonl')
  mkdirSync(farDir, { recursive: true, mode: 0o700 })
  mkdirSync(ownerSafeDir, { recursive: true, mode: 0o700 })

  const sftpTarget = `sftp:far-side:${farDir}`
  const sftpCmd = `${process.execPath} ${SFTP_METER} ${wireLog} ${SFTP_SERVER}`

  try {
    // Seed realistic business on the client server.
    const seedStart = Date.now()
    const { db, dbPath, sealPath } = initSqliteBusiness(dataDir)
    seedSampleBusiness(db, { billCount, rowCount: 60, orderCount: 15, blobMiB })
    db.exec('PRAGMA wal_checkpoint(TRUNCATE);')
    const seedMs = Date.now() - seedStart

    const seedMaxN = Number(db.prepare('SELECT MAX(n) AS n FROM log').get().n)
    const seedFileBytes = Number(db.prepare('SELECT (SELECT COALESCE(SUM(length(bytes)),0) FROM files) + (SELECT COALESCE(SUM(length(bytes)),0) FROM pieces) AS b').get().b)
    const seedBillsCount = Number(db.prepare("SELECT COUNT(*) AS n FROM items WHERE kind = 'bill'").get().n)
    let seedBillsMinor = 0
    for (const r of db.prepare("SELECT value FROM items WHERE kind = 'bill'").iterate()) {
      const obj = JSON.parse(String(r.value))
      for (const l of obj.lines ?? []) seedBillsMinor += Math.round(Number(l.count ?? 1) * Number(l.price ?? 0))
    }
    const dbBytes = statSync(dbPath).size
    const origSealText = readFileSync(sealPath, 'utf8').trim()
    const origSealSha = sha256File(sealPath)

    // Initialize encrypted off-server target; owner saves the one-time key off-server.
    const cfgPath = join(cfgDir, 'config.json')
    const initRes = initOffsite({ configPath: cfgPath, engine: 'sqlite', target: sftpTarget, dataDir, sftpCommand: sftpCmd })
    const ownerKeyFile = join(ownerSafeDir, 'owner-backup.key')
    writeFileSync(ownerKeyFile, initRes.owner_key_once + '\n', { mode: 0o600 })

    // Initial baseline backup to the far side.
    const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'))
    const initialBackup = backupSqliteOffsite(cfg)
    assertNoPlaintextOnFarSide(farDir, origSealText)

    // Steady-load incremental bandwidth test: ~5 writes/sec continuously while running 3 incremental backups.
    rmSync(wireLog, { force: true })
    const ledger = []
    let liveSeq = 0
    const incRuns = []
    const steadyStart = Date.now()
    const rounds = steadySec >= 120 ? Math.max(2, Math.round(steadySec / 60)) : 3
    const intervalMs = Math.max(4000, Math.round((steadySec * 1000) / rounds))

    let stopWrites = false
    const writeLoop = (async () => {
      while (!stopWrites) {
        liveSeq += 1
        const at = Date.now()
        const { id, item, minor } = makeBillItem(liveSeq, at)
        const { n, hash } = appendSqliteWrite(db, { id: `sq-w-${liveSeq}`, kind: 'bill', item: id, who: 'staff-2', at }, item)
        ledger.push({ seq: liveSeq, n, id, at, minor, hash })
        await sleep(200) // ~5 writes/sec steady client load
      }
    })()

    for (let round = 1; round <= rounds; round++) {
      await sleep(intervalMs)
      const bOut = execFileSync(process.execPath, [BACKUP_SCRIPT, '--config', cfgPath, '--mode', 'sqlite'], { encoding: 'utf8', maxBuffer: 16 << 20 })
      incRuns.push(JSON.parse(bOut.trim()))
    }
    const steadyElapsedMs = Date.now() - steadyStart
    const steadyWire = sumWireLog(wireLog)
    const steadyMbPerHour = Number((((steadyWire.tx_bytes / (1024 * 1024)) * 3_600_000) / steadyElapsedMs).toFixed(2))

    // Verify far-side status check passes before disaster.
    const statusOk = checkOffsiteStatus({ configPath: cfgPath, maxAgeSec: 300 })
    if (!statusOk.ok) throw new Error(`Expected far-side status OK, got: ${JSON.stringify(statusOk)}`)

    // Let 2s more live writes commit, then DESTROY EVERYTHING on the client server (data, seal.key, config, local backup key!).
    await sleep(2000)
    stopWrites = true
    await writeLoop
    const lastCommitted = ledger.at(-1)
    const totalCommittedPostSeed = ledger.length
    try { db.close() } catch { /* ignore */ }
    rmSync(serverDir, { recursive: true, force: true })
    if (existsSync(serverDir)) throw new Error('Client serverDir was not destroyed')

    // Bring the business back on an empty server using ONLY the far-side target + owner's key!
    const restoreRes = restoreSqliteOffsite({
      target: sftpTarget,
      keyFile: ownerKeyFile,
      toDir: emptyBoxDir,
      sftpCommand: sftpCmd,
    })
    const restoredCensus = restoreRes.census
    const restoredSealSha = sha256File(join(emptyBoxDir, 'seal.key'))

    const restoredPostSeed = restoredCensus.log.max_n - seedMaxN
    if (restoredPostSeed <= 0 || restoredPostSeed > ledger.length) {
      throw new Error(`Unexpected SQLite restoredPostSeed=${restoredPostSeed} (ledger=${ledger.length})`)
    }
    const expectedPrefix = ledger.slice(0, restoredPostSeed)
    const expectedBills = seedBillsCount + expectedPrefix.length
    const expectedMinor = seedBillsMinor + expectedPrefix.reduce((s, x) => s + x.minor, 0)
    const lastRestored = expectedPrefix.at(-1)

    const errors = []
    if (restoredCensus.totals.bills !== expectedBills) errors.push(`bills ${restoredCensus.totals.bills} !== ${expectedBills}`)
    if (restoredCensus.totals.bills_total_minor !== expectedMinor) errors.push(`minor ${restoredCensus.totals.bills_total_minor} !== ${expectedMinor}`)
    if (restoredCensus.log.head !== `${lastRestored.n} ${lastRestored.hash}`) errors.push('log.head mismatch')
    if (restoredCensus.totals.file_bytes !== seedFileBytes) errors.push(`file_bytes ${restoredCensus.totals.file_bytes} !== ${seedFileBytes}`)
    if (restoredSealSha !== origSealSha) errors.push('seal.key SHA-256 mismatch')
    if (errors.length) throw new Error(`SQLite offsite restore mismatch:\n  ${errors.join('\n  ')}`)

    const dataLostMs = Math.max(0, lastCommitted.at - lastRestored.at)
    return {
      engine: 'sqlite',
      pass: dataLostMs <= 300_000 && restoreRes.rto_ms <= 1_800_000,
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
      initial_backup: {
        method: initialBackup.method,
        duration_sec: Number((initialBackup.duration_ms / 1000).toFixed(2)),
        data_added_mib: Number(((initialBackup.data_added_bytes || 0) / (1024 * 1024)).toFixed(2)),
      },
      steady_load: {
        duration_sec: Number((steadyElapsedMs / 1000).toFixed(2)),
        writes_committed: totalCommittedPostSeed,
        incremental_backups: incRuns.length,
        methods: [...new Set(incRuns.map((r) => r.method))],
        avg_backup_sec: Number((incRuns.reduce((s, r) => s + r.duration_ms, 0) / incRuns.length / 1000).toFixed(2)),
        restic_data_added_mib: Number((incRuns.reduce((s, r) => s + (r.data_added_bytes || 0), 0) / (1024 * 1024)).toFixed(2)),
        sftp_wire_tx_bytes: steadyWire.tx_bytes,
        sftp_wire_mb_per_hour: steadyMbPerHour,
      },
      far_side_status_before_disaster: statusOk.line,
      lost_writes: totalCommittedPostSeed - restoredPostSeed,
      data_lost_sec: Number((dataLostMs / 1000).toFixed(3)),
      rto_sec: Number((restoreRes.rto_ms / 1000).toFixed(3)),
      rto_min: restoreRes.rto_min,
      seal_restored_match: true,
      no_plaintext_on_far_side: true,
      cgroup_after: readCgroupLimits(),
    }
  } finally {
    rmSync(drillDir, { recursive: true, force: true })
  }
}

/** 2. Postgres 16 off-server encrypted incremental WAL drill (500k bills + 2 GiB files). */
async function runPostgresOffsiteDrill(workDir, pgBin, { billCount, blobMiB, steadySec }) {
  if (!SFTP_SERVER) throw new Error('OpenSSH sftp-server not found')
  const drillDir = join(workDir, 'offsite-pg')
  const serverDir = join(drillDir, 'server')
  const pgdata = join(serverDir, 'pgdata')
  const pgsock = join(serverDir, 'pgsock')
  const cfgDir = join(serverDir, 'etc-bos-backup')
  const sealPath = join(serverDir, 'seal.key')
  const farDir = join(drillDir, 'far-side-sftp-repo')
  const ownerSafeDir = join(drillDir, 'owner-key-safe')
  const emptyBoxDir = join(drillDir, 'new-empty-server')
  const wireLog = join(drillDir, 'sftp-wire.jsonl')
  const livePort = 55442
  const restorePort = 55443

  mkdirSync(serverDir, { recursive: true, mode: 0o700 })
  mkdirSync(pgdata, { recursive: true, mode: 0o700 })
  mkdirSync(pgsock, { recursive: true, mode: 0o700 })
  mkdirSync(farDir, { recursive: true, mode: 0o700 })
  mkdirSync(ownerSafeDir, { recursive: true, mode: 0o700 })

  const origSealText = randomBytes(32).toString('hex')
  writeFileSync(sealPath, origSealText, { mode: 0o600 })
  const origSealSha = sha256File(sealPath)
  const sftpTarget = `sftp:far-side:${farDir}`
  const sftpCmd = `${process.execPath} ${SFTP_METER} ${wireLog} ${SFTP_SERVER}`

  try {
    // Boot Postgres 16 with archive_mode=on, dummy /bin/true during seed so pre-basebackup WAL is not shipped.
    execFileSync(join(pgBin, 'initdb'), ['-D', pgdata, '-U', 'bos', '--auth=trust', '--encoding=UTF8', '--locale=C'], { stdio: 'pipe' })
    const writeAutoConf = (archiveCmd, archiveTimeout) => {
      writeFileSync(
        join(pgdata, 'postgresql.auto.conf'),
        [
          "listen_addresses = '127.0.0.1'",
          `port = ${livePort}`,
          `unix_socket_directories = '${pgsock}'`,
          "shared_buffers = '512MB'",
          "effective_cache_size = '2GB'",
          "work_mem = '16MB'",
          "maintenance_work_mem = '128MB'",
          'max_connections = 50',
          'synchronous_commit = on',
          'wal_level = replica',
          'archive_mode = on',
          `archive_command = '${archiveCmd}'`,
          `archive_timeout = ${archiveTimeout}`,
        ].join('\n') + '\n'
      )
    }
    writeAutoConf('/bin/true', 60)
    execFileSync(join(pgBin, 'pg_ctl'), ['-D', pgdata, '-l', join(pgdata, 'postgresql.log'), '-w', '-t', '30', 'start'], { stdio: 'pipe' })
    execFileSync(join(pgBin, 'createdb'), ['-h', '127.0.0.1', '-p', String(livePort), '-U', 'bos', 'bos'], { stdio: 'pipe' })
    const pgUrl = `postgresql://bos@127.0.0.1:${livePort}/bos`

    const seedStart = Date.now()
    const seed = await seedPostgresDirect(pgUrl, pgBin, { billCount, rowCount: 60, orderCount: 15, blobMiB })
    psqlQuery(pgUrl, 'CHECKPOINT;', pgBin)
    const seedMs = Date.now() - seedStart
    const dbBytes = Number(psqlQuery(pgUrl, 'SELECT pg_database_size(current_database())::bigint', pgBin).trim() || 0)

    // Init encrypted off-server repo; owner copies one-time key off-server.
    const cfgPath = join(cfgDir, 'config.json')
    const initRes = initOffsite({ configPath: cfgPath, engine: 'postgres', target: sftpTarget, pgUrl, pgdata, sealFile: sealPath, sftpCommand: sftpCmd })
    const ownerKeyFile = join(ownerSafeDir, 'owner-backup.key')
    writeFileSync(ownerKeyFile, initRes.owner_key_once + '\n', { mode: 0o600 })

    // Enable live encrypted WAL archiving to far side BEFORE taking initial basebackup.
    const walTimeout = steadySec >= 120 ? 60 : Math.max(10, Math.round(steadySec / 3))
    writeAutoConf(`${process.execPath} ${BACKUP_SCRIPT} --config ${cfgPath} --mode wal --wal-path %p --wal-name %f`, walTimeout)
    execFileSync(join(pgBin, 'pg_ctl'), ['-D', pgdata, 'reload'], { stdio: 'pipe' })

    const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'))
    const baseRes = await backupPgBaseOffsite(cfg)
    assertNoPlaintextOnFarSide(farDir, origSealText)

    // Steady-load live writes (~5 writes/sec) while WAL segments archive incrementally to far side!
    rmSync(wireLog, { force: true })
    let [curNStr, curHash] = seed.head.split(' ')
    let curN = Number(curNStr)
    const writer = new PgTxWriter(pgUrl, pgBin)
    const ledger = []
    let liveSeq = 0
    const steadyStart = Date.now()
    const steadyEnd = steadyStart + steadySec * 1000
    while (Date.now() < steadyEnd) {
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
      await sleep(200)
    }
    // Force final steady-window WAL switch and wait briefly for archive_command to finish shipping it.
    psqlQuery(pgUrl, 'SELECT pg_switch_wal();', pgBin)
    await sleep(3000)
    const steadyElapsedMs = Date.now() - steadyStart
    const steadyWire = sumWireLog(wireLog)
    const steadyMbPerHour = Number((((steadyWire.tx_bytes / (1024 * 1024)) * 3_600_000) / steadyElapsedMs).toFixed(2))

    const statusOk = checkOffsiteStatus({ configPath: cfgPath, maxAgeSec: 300 })
    if (!statusOk.ok) throw new Error(`Expected PG far-side status OK, got: ${JSON.stringify(statusOk)}`)

    // Write 2 more seconds of live unarchived writes, then DESTROY EVERYTHING on the server!
    const postEnd = Date.now() + 2000
    while (Date.now() < postEnd) {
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
      await sleep(200)
    }

    writer.close()
    const lastCommitted = ledger.at(-1)
    const totalCommittedPostSeed = ledger.length
    stopPg(pgdata, pgBin, 'immediate')
    rmSync(serverDir, { recursive: true, force: true })
    if (existsSync(serverDir)) throw new Error('Postgres serverDir was not destroyed')

    // Bring Postgres back on an empty server using ONLY the far-side target + owner's key!
    const restoreRes = await restorePgOffsite({
      target: sftpTarget,
      keyFile: ownerKeyFile,
      toDir: emptyBoxDir,
      port: restorePort,
      db: 'bos',
      user: 'bos',
      sftpCommand: sftpCmd,
    })
    const restoredCensus = restoreRes.census
    const restoredSealSha = sha256File(join(emptyBoxDir, 'seal.key'))

    const restoredPostSeed = restoredCensus.log.max_n - seed.max_n
    if (restoredPostSeed <= 0 || restoredPostSeed > ledger.length) {
      throw new Error(`Unexpected PG restoredPostSeed=${restoredPostSeed} (ledger=${ledger.length})`)
    }
    const expectedPrefix = ledger.slice(0, restoredPostSeed)
    const expectedBills = seed.bills + expectedPrefix.length
    const expectedMinor = seed.bills_total_minor + expectedPrefix.reduce((s, x) => s + x.minor, 0)
    const lastRestored = expectedPrefix.at(-1)

    const errors = []
    if (restoredCensus.totals.bills !== expectedBills) errors.push(`bills ${restoredCensus.totals.bills} !== ${expectedBills}`)
    if (restoredCensus.totals.bills_total_minor !== expectedMinor) errors.push(`minor ${restoredCensus.totals.bills_total_minor} !== ${expectedMinor}`)
    if (restoredCensus.log.head !== `${lastRestored.n} ${lastRestored.hash}`) errors.push('log.head mismatch')
    if (restoredCensus.totals.file_bytes !== seed.file_bytes) errors.push(`file_bytes ${restoredCensus.totals.file_bytes} !== ${seed.file_bytes}`)
    if (restoredSealSha !== origSealSha) errors.push('seal.key SHA-256 mismatch')
    if (errors.length) throw new Error(`Postgres offsite restore mismatch:\n  ${errors.join('\n  ')}`)

    const dataLostMs = Math.max(0, lastCommitted.at - lastRestored.at)
    return {
      engine: 'postgres',
      pass: dataLostMs <= 300_000 && restoreRes.rto_ms <= 1_800_000,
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
      initial_basebackup: {
        duration_sec: Number((baseRes.duration_ms / 1000).toFixed(2)),
        data_added_mib: Number(((baseRes.data_added_bytes || 0) / (1024 * 1024)).toFixed(2)),
      },
      steady_load: {
        duration_sec: Number((steadyElapsedMs / 1000).toFixed(2)),
        writes_committed: totalCommittedPostSeed,
        wal_snapshots_replayed: restoreRes.wal_snapshots_replayed,
        sftp_wire_tx_bytes: steadyWire.tx_bytes,
        sftp_wire_mb_per_hour: steadyMbPerHour,
      },
      far_side_status_before_disaster: statusOk.line,
      lost_writes: totalCommittedPostSeed - restoredPostSeed,
      data_lost_sec: Number((dataLostMs / 1000).toFixed(3)),
      rto_sec: Number((restoreRes.rto_ms / 1000).toFixed(3)),
      rto_min: restoreRes.rto_min,
      seal_restored_match: true,
      no_plaintext_on_far_side: true,
      cgroup_after: readCgroupLimits(),
    }
  } finally {
    stopPg(pgdata, pgBin, 'immediate')
    stopPg(join(emptyBoxDir, 'pgdata'), pgBin, 'fast')
    rmSync(drillDir, { recursive: true, force: true })
  }
}

/** 3. Three planted mistakes (each MUST exit non-zero with clear plain message) + systemd installer proof. */
async function runPlantedMistakes(workDir) {
  if (!SFTP_SERVER) throw new Error('OpenSSH sftp-server not found')
  const dir = join(workDir, 'planted-mistakes')
  const dataDir = join(dir, 'data')
  const cfgDir = join(dir, 'etc')
  const farDir = join(dir, 'far-repo')
  const unitDir = join(dir, 'systemd-units')
  mkdirSync(farDir, { recursive: true, mode: 0o700 })

  const sftpTarget = `sftp:far-side:${farDir}`
  const sftpCmd = SFTP_SERVER
  const cfgPath = join(cfgDir, 'config.json')

  try {
    const { db } = initSqliteBusiness(dataDir)
    seedSampleBusiness(db, { billCount: 15, rowCount: 10, orderCount: 5 })
    db.close()

    const initRes = initOffsite({ configPath: cfgPath, engine: 'sqlite', target: sftpTarget, dataDir, sftpCommand: sftpCmd })
    const goodKeyFile = join(dir, 'good.key')
    writeFileSync(goodKeyFile, initRes.owner_key_once + '\n', { mode: 0o600 })
    const wrongKeyFile = join(dir, 'wrong.key')
    writeFileSync(wrongKeyFile, 'bosk1-definitely-the-wrong-backup-key-000000\n', { mode: 0o600 })

    const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'))
    backupSqliteOffsite(cfg)

    // Bonus check: systemd unit generation & no-target warning.
    const sysRes = await installSystemd({ configPath: cfgPath, name: 'bos-backup', unitDir, user: 'bos', skipRestic: true })
    const noTargetRun = spawnSyncCli(process.execPath, [STATUS_SCRIPT, '--config', join(dir, 'nonexistent.json')])
    if (noTargetRun.status === 0) throw new Error('Expected no-target status to exit non-zero')

    // Mistake 1: Far side unreachable for 6 minutes (both unreachable endpoint AND >6 min stale copy).
    const unreachableCfg = join(dir, 'unreachable.json')
    writeFileSync(unreachableCfg, JSON.stringify({ ...cfg, sftp_command: '/bin/false' }), { mode: 0o600 })
    const m1Unreachable = spawnSyncCli(process.execPath, [STATUS_SCRIPT, '--config', unreachableCfg, '--max-age-sec', '300'])
    if (m1Unreachable.status === 0) throw new Error('Planted mistake 1a (unreachable) unexpectedly exited 0')

    const sixMinLaterMs = Date.now() + 365_000
    const m1Stale6Min = spawnSyncCli(process.execPath, [STATUS_SCRIPT, '--config', cfgPath, '--max-age-sec', '300', '--now-ms', String(sixMinLaterMs)])
    if (m1Stale6Min.status === 0) throw new Error('Planted mistake 1b (stale 6m) unexpectedly exited 0')

    // Mistake 2: Wrong key on restore.
    const m2WrongKey = spawnSyncCli(process.execPath, [
      RESTORE_SCRIPT, '--engine', 'sqlite', '--target', sftpTarget, '--key-file', wrongKeyFile,
      '--to', join(dir, 'restore-wrong-key'), '--sftp-command', sftpCmd,
    ])
    if (m2WrongKey.status === 0) throw new Error('Planted mistake 2 (wrong key) unexpectedly exited 0')

    // Mistake 3: One damaged piece on the far side (flip 1 byte inside an encrypted data pack file).
    const dataSub = join(farDir, 'data')
    let packFile = null
    for (const sub of readdirSync(dataSub)) {
      const subPath = join(dataSub, sub)
      const files = readdirSync(subPath)
      if (files.length) { packFile = join(subPath, files[0]); break }
    }
    if (!packFile) throw new Error('No pack file found under far-side data/ to corrupt')
    const fd = openSync(packFile, 'r+')
    const b = Buffer.alloc(1)
    readSync(fd, b, 0, 1, 64)
    b[0] ^= 0xff
    writeSync(fd, b, 0, 1, 64)
    closeSync(fd)

    const m3Damaged = spawnSyncCli(process.execPath, [
      RESTORE_SCRIPT, '--engine', 'sqlite', '--target', sftpTarget, '--key-file', goodKeyFile,
      '--to', join(dir, 'restore-damaged'), '--sftp-command', sftpCmd,
    ])
    if (m3Damaged.status === 0) throw new Error('Planted mistake 3 (damaged far-side piece) unexpectedly exited 0')

    return {
      pass: true,
      systemd_units_written: sysRes.units.map((p) => basename(p)),
      no_target_red: { exit_code: noTargetRun.status, output: noTargetRun.output },
      mistake_1_far_side_unreachable_and_6m_stale: {
        unreachable: { exit_code: m1Unreachable.status, output: m1Unreachable.output },
        stale_6m: { exit_code: m1Stale6Min.status, output: m1Stale6Min.output },
      },
      mistake_2_wrong_key: { exit_code: m2WrongKey.status, output: m2WrongKey.output },
      mistake_3_damaged_far_side_piece: {
        corrupted_pack: basename(packFile),
        exit_code: m3Damaged.status,
        output: m3Damaged.output,
      },
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

function spawnSyncCli(bin, args) {
  try {
    const out = execFileSync(bin, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
    return { status: 0, output: out.trim() }
  } catch (err) {
    return { status: err.status ?? 1, output: `${err.stdout || ''}${err.stderr || ''}`.trim() }
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const only = args.only || 'all'
  const billCount = Number(args.bills ?? 25)
  const blobMiB = Number(args['blob-mib'] ?? 0)
  const steadySec = Number(args['steady-sec'] ?? 30)
  const requireLimits = Boolean(args['require-cgroup-limits'])

  const cgroupStart = readCgroupLimits()
  if (requireLimits) {
    if (!cgroupStart) throw new Error('No Linux cgroupv2 found')
    const memMax = Number(cgroupStart.memory_max)
    if (!Number.isFinite(memMax) || memMax > 4294967296) throw new Error(`memory.max (${cgroupStart.memory_max}) exceeds 4 GiB`)
    if (cgroupStart.memory_swap_max !== '0') throw new Error(`memory.swap.max (${cgroupStart.memory_swap_max}) must be 0`)
    const [quota, period] = String(cgroupStart.cpu_max || '').split(' ').map(Number)
    if (!Number.isFinite(quota) || !Number.isFinite(period) || quota / period > 2.01) throw new Error(`cpu.max (${cgroupStart.cpu_max}) exceeds 2 CPUs`)
  }

  const baseDir = args.workdir ? resolve(args.workdir) : tmpdir()
  mkdirSync(baseDir, { recursive: true })
  const workDir = mkdtempSync(join(baseDir, 'bos-offsite-drill-'))
  chmodSync(workDir, 0o700)
  const pgBin = (only === 'sqlite' || only === 'mistakes') ? null : findPgBin()

  const report = {
    started_at: new Date().toISOString(),
    environment: {
      node: process.version,
      cpus: cpus().length,
      host_ram_mb: Math.round(totalmem() / (1024 * 1024)),
      cgroup_enforced: cgroupStart,
      postgres_version: pgBin ? execFileSync(join(pgBin, 'postgres'), ['--version'], { encoding: 'utf8' }).trim() : null,
    },
    scale: { billCount, blobMiB, steadySec },
    results: {},
  }

  try {
    if (only === 'all' || only === 'mistakes') {
      report.results.planted_mistakes = await runPlantedMistakes(workDir)
    }
    if (only === 'all' || only === 'sqlite') {
      report.results.sqlite = await runSqliteOffsiteDrill(workDir, { billCount, blobMiB, steadySec })
    }
    if (only === 'all' || only === 'pg') {
      report.results.postgres = await runPostgresOffsiteDrill(workDir, pgBin, { billCount, blobMiB, steadySec })
    }
    report.cgroup_final = readCgroupLimits()
    report.node_peak_rss_mb = Math.round(process.memoryUsage().rss / (1024 * 1024))
    report.finished_at = new Date().toISOString()

    const text = JSON.stringify(report, null, 2) + '\n'
    if (args.out) { mkdirSync(dirname(resolve(args.out)), { recursive: true }); writeFileSync(resolve(args.out), text) }
    process.stdout.write(text)
  } finally {
    rmSync(workDir, { recursive: true, force: true })
  }
}

if (process.argv[1] && basename(process.argv[1]) === 'drill-offsite.mjs') {
  main().catch((err) => { console.error(err.stack || err.message); process.exit(1) })
}
