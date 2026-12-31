// origin: siso build. Shared schema, hash-chain, streaming O(1)-RAM census, and made-up business fixtures for BOS backup, restore, and migration.
import { createHash, randomBytes } from 'node:crypto'
import { execFileSync, spawn } from 'node:child_process'
import { chmodSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
export const WORKSPACE_ROOT = resolve(HERE, '../..')
import { schema } from '../../packages/foundation.js'
export const APPROVALS_SQLITE_SQL = schema()
export const APPROVALS_PG_SQL = schema('postgres')
export const SCHEMA_PG_SQL = join(HERE, 'schema.pg.sql')

/** How far a store can be: as many as `src/server/steps.ts` has steps (`workspace-safe.test.ts` holds the two together). */
export const SCHEMA_VERSION = 6
export const ERASED = 'erased'

export const ALL_TABLES = [
  'items',
  'log',
  'files',
  'pieces',
  'secrets',
  'about',
  'job',
  'ran',
  'out',
  'out_to',
  'out_rules',
  'once',
  'approval_proposal',
  'approval_decision',
  'approval_start',
  'approval_finish',
]

export const ONCE_TABLE_SQLITE = `CREATE TABLE IF NOT EXISTS once (
  key TEXT PRIMARY KEY CHECK (length(key) BETWEEN 1 AND 255),
  fingerprint TEXT NOT NULL,
  claim TEXT NOT NULL,
  held_until INTEGER NOT NULL,
  answer TEXT
) WITHOUT ROWID`

export const CORE_TABLES_SQLITE = `
  CREATE TABLE IF NOT EXISTS items (kind TEXT NOT NULL, id TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY (kind, id)) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS log (n INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, item TEXT NOT NULL, who TEXT NOT NULL, at INTEGER NOT NULL, was TEXT, now TEXT, salt TEXT, seal TEXT, hash TEXT);
  CREATE INDEX IF NOT EXISTS log_item ON log (kind, item, n);
  CREATE INDEX IF NOT EXISTS log_at ON log (at, n);
  CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY, type TEXT NOT NULL, who TEXT NOT NULL, at INTEGER NOT NULL, bytes BLOB NOT NULL);
  CREATE TABLE IF NOT EXISTS pieces (id TEXT NOT NULL, n INTEGER NOT NULL, bytes BLOB NOT NULL, PRIMARY KEY (id, n)) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS secrets (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS about (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS job (id TEXT PRIMARY KEY, lease INTEGER NOT NULL DEFAULT 0, holder TEXT, value TEXT) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS ran (n INTEGER PRIMARY KEY, job TEXT NOT NULL, at INTEGER NOT NULL, since INTEGER NOT NULL, took INTEGER NOT NULL, ok INTEGER NOT NULL, did INTEGER NOT NULL, many INTEGER NOT NULL, why TEXT NOT NULL);
  CREATE INDEX IF NOT EXISTS ran_job ON ran (job, n);
  CREATE TABLE IF NOT EXISTS out (id TEXT PRIMARY KEY, once TEXT NOT NULL UNIQUE, way TEXT NOT NULL, dest TEXT NOT NULL, kind TEXT NOT NULL, about TEXT NOT NULL, body TEXT NOT NULL, by TEXT NOT NULL, alone INTEGER NOT NULL, at INTEGER NOT NULL, until INTEGER NOT NULL, state TEXT NOT NULL, next INTEGER, lease INTEGER NOT NULL DEFAULT 0, holder TEXT, called INTEGER, doubt INTEGER, tries INTEGER NOT NULL DEFAULT 0, ended INTEGER, ref TEXT, why TEXT) WITHOUT ROWID;
  CREATE INDEX IF NOT EXISTS out_next ON out (state, next);
  CREATE TABLE IF NOT EXISTS out_to (way TEXT NOT NULL, dest TEXT NOT NULL, key TEXT NOT NULL UNIQUE, stop INTEGER, at INTEGER NOT NULL, PRIMARY KEY (way, dest)) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS out_rules (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
`

export const LOG_TRIGGERS_SQLITE = [
  "CREATE TRIGGER IF NOT EXISTS log_tied BEFORE INSERT ON log WHEN new.hash IS NULL BEGIN SELECT RAISE(ABORT, 'This business was opened by a newer version. Update this one to go on.'); END",
  "CREATE TRIGGER IF NOT EXISTS log_fixed BEFORE UPDATE ON log WHEN old.hash IS NOT NULL AND (new.hash IS NOT old.hash OR new.seal IS NOT old.seal OR new.n <> old.n OR new.kind <> old.kind OR new.at <> old.at OR new.salt IS old.salt) BEGIN SELECT RAISE(ABORT, 'What happened is not edited.'); END",
  "CREATE TRIGGER IF NOT EXISTS log_stays BEFORE DELETE ON log BEGIN SELECT RAISE(ABORT, 'What happened is not taken out.'); END",
]

export const shaParts = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest('base64url')
export const sealOf = (salt, { id, item, who, was, now }) => shaParts(salt, id, item, who, was, now)
export const hashOf = (before, { n, kind, at }, seal) => shaParts(before, n, kind, at, seal)
export const newSalt = () => randomBytes(16).toString('base64url')

/** Stream SHA-256 of any file in constant 4 MiB RAM (safe for multi-GB files under 4 GB cgroup). */
export function sha256File(file) {
  const h = createHash('sha256')
  const fd = openSync(file, 'r')
  const buf = Buffer.allocUnsafe(4 * 1024 * 1024)
  try {
    for (;;) {
      const n = readSync(fd, buf, 0, buf.length, null)
      if (n <= 0) break
      h.update(n === buf.length ? buf : buf.subarray(0, n))
    }
  } finally {
    closeSync(fd)
  }
  return h.digest('hex')
}

/** Read enforced Linux cgroupv2 limits from inside the running process. */
export function readCgroupLimits() {
  if (!existsSync('/proc/self/cgroup')) return null
  const cgLine = readFileSync('/proc/self/cgroup', 'utf8').trim().split('\n').find((l) => l.startsWith('0::'))
  if (!cgLine) return null
  const rel = cgLine.slice(3)
  const dir = join('/sys/fs/cgroup', rel)
  const read = (f) => {
    const p = join(dir, f)
    return existsSync(p) ? readFileSync(p, 'utf8').trim() : null
  }
  return {
    cgroup: dir,
    memory_max: read('memory.max'),
    memory_swap_max: read('memory.swap.max'),
    cpu_max: read('cpu.max'),
    memory_current: read('memory.current'),
    memory_peak: read('memory.peak'),
  }
}

/** Initialize a BOS SQLite data directory with identical schema, pragmas, and triggers as keep.ts/sql.ts/steps.ts. */
export function initSqliteBusiness(dataDir) {
  mkdirSync(dataDir, { recursive: true, mode: 0o700 })
  const dbPath = join(dataDir, 'business.db')
  closeSync(openSync(dbPath, 'a', 0o600))
  chmodSync(dbPath, 0o600)
  const sealPath = join(dataDir, 'seal.key')
  if (!existsSync(sealPath)) {
    writeFileSync(sealPath, randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' })
  }
  const db = new DatabaseSync(dbPath)
  db.exec('PRAGMA busy_timeout = 5000;')
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA secure_delete = ON;')
  db.exec('BEGIN IMMEDIATE')
  try {
    db.exec(CORE_TABLES_SQLITE)
    db.exec(ONCE_TABLE_SQLITE)
    db.exec(APPROVALS_SQLITE_SQL)
    for (const trig of LOG_TRIGGERS_SQLITE) db.exec(trig)
    db.prepare("INSERT OR REPLACE INTO about (key, value) VALUES ('version', ?)").run(String(SCHEMA_VERSION))
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    db.close()
    throw err
  }
  return { db, dbPath, sealPath }
}

/** Append one chained BOS write (item upsert + log entry + about.head) in a single IMMEDIATE transaction. */
export function appendSqliteWrite(db, entry, itemObj) {
  const getLast = db.prepare('SELECT n, hash FROM log ORDER BY n DESC LIMIT 1')
  const insLog = db.prepare(
    'INSERT INTO log (n, id, kind, item, who, at, was, now, salt, seal, hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  )
  const putItem = db.prepare(
    'INSERT INTO items (kind, id, value) VALUES (?, ?, ?) ON CONFLICT (kind, id) DO UPDATE SET value = excluded.value'
  )
  const delItem = db.prepare('DELETE FROM items WHERE kind = ? AND id = ?')
  const setHead = db.prepare("INSERT OR REPLACE INTO about (key, value) VALUES ('head', ?)")

  db.exec('BEGIN IMMEDIATE')
  try {
    const last = getLast.get()
    const n = last ? Number(last.n) + 1 : 1
    const before = last ? String(last.hash) : ''
    const was = entry.was ?? null
    const now = entry.now ?? (itemObj ? JSON.stringify(itemObj) : null)
    const salt = newSalt()
    const full = { n, id: entry.id, kind: entry.kind, item: entry.item, who: entry.who, at: entry.at, was, now }
    const seal = sealOf(salt, full)
    const hash = hashOf(before, full, seal)
    insLog.run(n, full.id, full.kind, full.item, full.who, full.at, was, now, salt, seal, hash)
    if (itemObj !== null && itemObj !== undefined) {
      putItem.run(entry.kind, entry.item, JSON.stringify(itemObj))
    } else if (entry.deleteItem) {
      delItem.run(entry.kind, entry.item)
    }
    setHead.run(`${n} ${hash}`)
    db.exec('COMMIT')
    return { n, hash, seal }
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

/** Compute the minor-unit total of a BOS bill object. */
export function billMinorTotal(bill) {
  if (!bill || typeof bill !== 'object') return 0
  if (typeof bill.total_minor === 'number') return bill.total_minor
  const lines = Array.isArray(bill.lines) ? bill.lines : []
  let sum = 0
  for (const line of lines) {
    const qty = Number(line?.count ?? line?.qty ?? 1)
    const unit = Number(line?.price ?? line?.amount ?? 0)
    if (Number.isFinite(qty) && Number.isFinite(unit)) sum += Math.round(qty * unit)
  }
  return sum
}

/** Compute the minor-unit total of a BOS order object. */
export function orderMinorTotal(order) {
  if (!order || typeof order !== 'object') return 0
  if (typeof order.total_minor === 'number') return order.total_minor
  const lines = Array.isArray(order.lines) ? order.lines : []
  let sum = 0
  for (const line of lines) {
    const qty = Number(line?.count ?? line?.qty ?? 1)
    const unit = Number(line?.price ?? 0)
    if (Number.isFinite(qty) && Number.isFinite(unit)) sum += Math.round(qty * unit)
  }
  return sum
}

/** Incremental streaming log hash-chain verifier (constant memory). */
export function createLogChainVerifier() {
  let before = ''
  let last = null
  let many = 0
  const said = new Map()
  const seals = new Map()
  let wrong = null

  return {
    push(row) {
      if (wrong) return
      const one = {
        n: Number(row.n),
        id: String(row.id),
        kind: String(row.kind),
        item: String(row.item),
        who: String(row.who),
        at: Number(row.at),
        was: row.was === null || row.was === undefined ? null : String(row.was),
        now: row.now === null || row.now === undefined ? null : String(row.now),
      }
      const seal = String(row.seal ?? '')
      const hash = String(row.hash ?? '')
      const salt = String(row.salt ?? '')
      if (hashOf(before, one, seal) !== hash) {
        wrong = { n: one.n, why: one.n !== (last?.n ?? 0) + 1 ? 'missing' : 'changed' }
        return
      }
      const nowSeal = sealOf(salt, one)
      if (nowSeal !== seal) said.set(one.n, { seal: nowSeal, one })
      if (one.kind === ERASED && nowSeal === seal) {
        const parsed = JSON.parse(one.now ?? '{}')
        for (const [at, s] of Object.entries(parsed.seals ?? {})) seals.set(Number(at), String(s))
      }
      before = hash
      last = one
      many += 1
    },
    finish(expectedHead) {
      if (wrong) return { ok: false, many, head: before, wrong }
      for (const [n, { seal }] of said) {
        if (seals.get(n) !== seal) return { ok: false, many, head: before, wrong: { n, why: 'changed' } }
      }
      const actualHead = last ? `${last.n} ${before}` : ''
      if (expectedHead !== actualHead) {
        return { ok: false, many, head: before, wrong: { n: last?.n ?? 0, why: 'cut', expectedHead, actualHead } }
      }
      return { ok: true, many, head: before, max_n: last?.n ?? 0, max_at: last?.at ?? 0 }
    },
  }
}

export function verifyLogChain(rows, expectedHead) {
  const v = createLogChainVerifier()
  for (const row of rows) v.push(row)
  return v.finish(expectedHead)
}

/**
 * Streaming O(1)-RAM deterministic census of a BOS SQLite file.
 * Uses per-file SHA-256 (`sha256(bytes)`) so SQLite and Postgres digests match identically without buffering 2+ GB blobs.
 */
export function censusSqlite(dbPath, { skipIntegrityCheck = false } = {}) {
  if (!existsSync(dbPath)) throw new Error(`SQLite file does not exist: ${dbPath}`)
  const db = new DatabaseSync(dbPath, { readOnly: true })
  try {
    if (!skipIntegrityCheck) {
      const ic = db.prepare('PRAGMA integrity_check').all().map((r) => String(r.integrity_check))
      const badIc = ic.filter((x) => x !== 'ok')
      if (badIc.length) throw new Error(`PRAGMA integrity_check failed: ${badIc[0]}`)
    }

    const versionRow = db.prepare("SELECT value FROM about WHERE key = 'version'").get()
    const version = Number(versionRow?.value ?? 0)
    if (version < 1 || version > SCHEMA_VERSION) {
      throw new Error(`Unexpected schema version ${version} (expected 1..${SCHEMA_VERSION})`)
    }

    const counts = {}
    for (const table of ALL_TABLES) {
      counts[table] = Number(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n)
    }

    const itemsHash = createHash('sha256')
    let people = 0
    let rows = 0
    let bills = 0
    let billsTotalMinor = 0
    let orders = 0
    let ordersTotalMinor = 0
    let hasHouse = false
    for (const r of db.prepare('SELECT kind, id, value FROM items ORDER BY kind, id').iterate()) {
      const kind = String(r.kind)
      const id = String(r.id)
      const value = String(r.value)
      const parsed = JSON.parse(value)
      itemsHash.update(JSON.stringify([kind, id, value]))
      if (kind === 'house') hasHouse = true
      if (kind === 'person') people += 1
      if (kind === 'row') rows += 1
      if (kind === 'bill') {
        bills += 1
        billsTotalMinor += billMinorTotal(parsed)
      }
      if (kind === 'order') {
        orders += 1
        ordersTotalMinor += orderMinorTotal(parsed)
      }
    }
    if (!hasHouse) throw new Error('No house item found in database')

    const filesHash = createHash('sha256')
    let fileBytes = 0
    for (const r of db.prepare('SELECT id, type, who, at, bytes FROM files ORDER BY id').iterate()) {
      const buf = Buffer.from(r.bytes)
      const bSha = createHash('sha256').update(buf).digest('hex')
      fileBytes += buf.length
      filesHash.update(JSON.stringify(['f', String(r.id), String(r.type), String(r.who), Number(r.at), buf.length, bSha]))
    }
    for (const r of db.prepare('SELECT id, n, bytes FROM pieces ORDER BY id, n').iterate()) {
      const buf = Buffer.from(r.bytes)
      const bSha = createHash('sha256').update(buf).digest('hex')
      fileBytes += buf.length
      filesHash.update(JSON.stringify(['p', String(r.id), Number(r.n), buf.length, bSha]))
    }

    const headRow = db.prepare("SELECT value FROM about WHERE key = 'head'").get()
    const expectedHead = headRow ? String(headRow.value) : ''
    const logCheck = verifyLogChain(
      db.prepare('SELECT n, id, kind, item, who, at, was, now, salt, seal, hash FROM log ORDER BY n ASC').iterate(),
      expectedHead
    )
    if (!logCheck.ok) throw new Error(`Log chain check failed: ${JSON.stringify(logCheck.wrong)}`)

    const digestTable = (sql, mapRow) => {
      const h = createHash('sha256')
      for (const r of db.prepare(sql).iterate()) h.update(JSON.stringify(mapRow(r)))
      return h.digest('hex')
    }

    const digests = {
      items: itemsHash.digest('hex'),
      files_and_pieces: filesHash.digest('hex'),
      secrets: digestTable('SELECT key, value FROM secrets ORDER BY key', (r) => [String(r.key), String(r.value)]),
      about: digestTable('SELECT key, value FROM about ORDER BY key', (r) => [String(r.key), String(r.value)]),
      job: digestTable('SELECT id, lease, holder, value FROM job ORDER BY id', (r) => [String(r.id), Number(r.lease), r.holder ?? null, r.value ?? null]),
      ran: digestTable('SELECT n, job, at, since, took, ok, did, many, why FROM ran ORDER BY n', (r) => [Number(r.n), String(r.job), Number(r.at), Number(r.since), Number(r.took), Number(r.ok), Number(r.did), Number(r.many), String(r.why)]),
      out: digestTable('SELECT id, once, way, dest, kind, about, body, by, alone, at, until, state, next, lease, holder, called, doubt, tries, ended, ref, why FROM out ORDER BY id', (r) => [
        String(r.id), String(r.once), String(r.way), String(r.dest), String(r.kind), String(r.about), String(r.body), String(r.by), Number(r.alone), Number(r.at), Number(r.until), String(r.state), r.next === null ? null : Number(r.next), Number(r.lease), r.holder ?? null, r.called === null ? null : Number(r.called), r.doubt === null ? null : Number(r.doubt), Number(r.tries), r.ended === null ? null : Number(r.ended), r.ref ?? null, r.why ?? null,
      ]),
      out_to: digestTable('SELECT way, dest, key, stop, at FROM out_to ORDER BY way, dest', (r) => [String(r.way), String(r.dest), String(r.key), r.stop === null ? null : Number(r.stop), Number(r.at)]),
      out_rules: digestTable('SELECT key, value FROM out_rules ORDER BY key', (r) => [String(r.key), String(r.value)]),
      once: digestTable('SELECT key, fingerprint, claim, held_until, answer FROM once ORDER BY key', (r) => [String(r.key), String(r.fingerprint), String(r.claim), Number(r.held_until), r.answer ?? null]),
      approval_proposal: digestTable('SELECT id, scope, kind, subject, version, digest, for_person, amount_minor, currency, body, proposer, proposer_human, needs, ttl_ms, at FROM approval_proposal ORDER BY id', (r) => [
        String(r.id), String(r.scope), String(r.kind), String(r.subject), Number(r.version), String(r.digest), r.for_person ?? null, r.amount_minor === null ? null : Number(r.amount_minor), r.currency ?? null, String(r.body), String(r.proposer), Number(r.proposer_human), Number(r.needs), Number(r.ttl_ms), Number(r.at),
      ]),
      approval_decision: digestTable('SELECT scope, proposal_id, actor, actor_human, verdict, reason, at FROM approval_decision ORDER BY proposal_id, actor, verdict', (r) => [
        String(r.scope), String(r.proposal_id), String(r.actor), Number(r.actor_human), String(r.verdict), r.reason ?? null, Number(r.at),
      ]),
      approval_start: digestTable('SELECT scope, proposal_id, actor, at FROM approval_start ORDER BY proposal_id', (r) => [String(r.scope), String(r.proposal_id), String(r.actor), Number(r.at)]),
      approval_finish: digestTable('SELECT scope, proposal_id, ok, result, at FROM approval_finish ORDER BY proposal_id', (r) => [String(r.scope), String(r.proposal_id), Number(r.ok), String(r.result), Number(r.at)]),
    }

    return {
      engine: 'sqlite',
      version,
      db_bytes: statSync(dbPath).size,
      counts,
      totals: {
        people,
        rows,
        bills,
        bills_total_minor: billsTotalMinor,
        orders,
        orders_total_minor: ordersTotalMinor,
        file_bytes: fileBytes,
      },
      log: {
        ok: logCheck.ok,
        many: logCheck.many,
        max_n: logCheck.max_n,
        max_at: logCheck.max_at,
        head: expectedHead,
      },
      digests,
    }
  } finally {
    db.close()
  }
}

/** Find PostgreSQL 16 (or matching) binary directory. */
export function findPgBin() {
  const candidates = [
    process.env.PG_BIN,
    '/usr/lib/postgresql/16/bin',
    '/usr/lib/postgresql/17/bin',
    '/opt/homebrew/opt/postgresql@16/bin',
    '/usr/bin',
  ].filter(Boolean)
  for (const dir of candidates) {
    if (existsSync(join(dir, 'psql')) && existsSync(join(dir, 'pg_basebackup'))) return dir
  }
  throw new Error('PostgreSQL binaries (psql, pg_basebackup) not found; set PG_BIN')
}

/** Run small psql query returning stdout. */
export function psqlQuery(pgUrl, sql, pgBin = findPgBin()) {
  return execFileSync(join(pgBin, 'psql'), [pgUrl, '-v', 'ON_ERROR_STOP=1', '-q', '-t', '-A', '-F', '\t', '-c', sql], {
    encoding: 'utf8',
    maxBuffer: 64 << 20,
  })
}

/** Unescape one field of PostgreSQL COPY text format. */
function unescapeCopyField(raw) {
  if (raw === '\\N') return null
  if (!raw.includes('\\')) return raw
  let out = ''
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]
    if (ch === '\\' && i + 1 < raw.length) {
      const next = raw[++i]
      if (next === 'n') out += '\n'
      else if (next === 'r') out += '\r'
      else if (next === 't') out += '\t'
      else if (next === 'b') out += '\b'
      else if (next === 'f') out += '\f'
      else if (next === 'v') out += '\v'
      else out += next
    } else {
      out += ch
    }
  }
  return out
}

/** Stream `COPY (<sql>) TO STDOUT` line-by-line in O(1) RAM. */
export function streamPgCopy(pgUrl, selectSql, onRow, pgBin = findPgBin()) {
  return new Promise((resolvePromise, rejectPromise) => {
    const proc = spawn(
      join(pgBin, 'psql'),
      [pgUrl, '-v', 'ON_ERROR_STOP=1', '-q', '-c', `COPY (${selectSql}) TO STDOUT`],
      { stdio: ['ignore', 'pipe', 'pipe'] }
    )
    let buf = ''
    let stderr = ''
    let failed = null
    proc.stdout.setEncoding('utf8')
    proc.stderr.setEncoding('utf8')
    proc.stderr.on('data', (d) => { stderr += d })
    proc.stdout.on('data', (chunk) => {
      if (failed) return
      buf += chunk
      let nl
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl)
        buf = buf.slice(nl + 1)
        const fields = line.split('\t').map(unescapeCopyField)
        try {
          onRow(fields)
        } catch (err) {
          failed = err
          proc.kill('SIGTERM')
          return
        }
      }
    })
    proc.on('error', rejectPromise)
    proc.on('close', (code) => {
      if (failed) return rejectPromise(failed)
      if (code !== 0) return rejectPromise(new Error(`psql COPY failed (${code}): ${stderr.trim()}`))
      if (buf.length > 0) {
        try {
          onRow(buf.split('\t').map(unescapeCopyField))
        } catch (err) {
          return rejectPromise(err)
        }
      }
      resolvePromise()
    })
  })
}

/**
 * Streaming O(1)-RAM deterministic census of a BOS Postgres database, directly comparable key-for-key against censusSqlite().
 * Safe for 500k+ bills and 2+ GB of files inside a strict 4 GB cgroup.
 */
export async function censusPostgres(pgUrl, pgBin = findPgBin()) {
  const queryJson = (sql) => {
    const out = psqlQuery(pgUrl, `SELECT COALESCE(json_agg(t), '[]'::json)::text FROM (${sql}) t`, pgBin).trim()
    return JSON.parse(out || '[]')
  }

  const versionRows = queryJson("SELECT value FROM about WHERE key = 'version'")
  const version = Number(versionRows[0]?.value ?? 0)
  if (version < 1 || version > SCHEMA_VERSION) {
    throw new Error(`Unexpected Postgres schema version ${version} (expected 1..${SCHEMA_VERSION})`)
  }

  const countSelects = ALL_TABLES.map((t) => `SELECT '${t}' AS tbl, COUNT(*)::bigint AS n FROM ${t}`).join(' UNION ALL ')
  const counts = {}
  for (const r of queryJson(countSelects)) counts[r.tbl] = Number(r.n)

  const dbSizeBytes = Number(psqlQuery(pgUrl, 'SELECT pg_database_size(current_database())::bigint', pgBin).trim() || 0)

  const itemsHash = createHash('sha256')
  let people = 0
  let rows = 0
  let bills = 0
  let billsTotalMinor = 0
  let orders = 0
  let ordersTotalMinor = 0
  let hasHouse = false
  await streamPgCopy(
    pgUrl,
    'SELECT kind, id, value FROM items ORDER BY kind COLLATE "C", id COLLATE "C"',
    ([kind, id, value]) => {
      const parsed = JSON.parse(value)
      itemsHash.update(JSON.stringify([kind, id, value]))
      if (kind === 'house') hasHouse = true
      if (kind === 'person') people += 1
      if (kind === 'row') rows += 1
      if (kind === 'bill') {
        bills += 1
        billsTotalMinor += billMinorTotal(parsed)
      }
      if (kind === 'order') {
        orders += 1
        ordersTotalMinor += orderMinorTotal(parsed)
      }
    },
    pgBin
  )
  if (!hasHouse) throw new Error('No house item found in Postgres database')

  // Compute exact per-file SHA-256 directly in Postgres core sha256(bytea) so 2+ GB never buffers in Node.
  const filesHash = createHash('sha256')
  let fileBytes = 0
  await streamPgCopy(
    pgUrl,
    `SELECT id, type, who, at, octet_length(bytes)::bigint, encode(sha256(bytes), 'hex') FROM files ORDER BY id COLLATE "C"`,
    ([id, type, who, at, len, bSha]) => {
      const nLen = Number(len)
      fileBytes += nLen
      filesHash.update(JSON.stringify(['f', id, type, who, Number(at), nLen, bSha]))
    },
    pgBin
  )
  await streamPgCopy(
    pgUrl,
    `SELECT id, n, octet_length(bytes)::bigint, encode(sha256(bytes), 'hex') FROM pieces ORDER BY id COLLATE "C", n`,
    ([id, n, len, bSha]) => {
      const nLen = Number(len)
      fileBytes += nLen
      filesHash.update(JSON.stringify(['p', id, Number(n), nLen, bSha]))
    },
    pgBin
  )

  const headRows = queryJson("SELECT value FROM about WHERE key = 'head'")
  const expectedHead = headRows[0]?.value ? String(headRows[0].value) : ''
  const verifier = createLogChainVerifier()
  await streamPgCopy(
    pgUrl,
    'SELECT n, id, kind, item, who, at, was, now, salt, seal, hash FROM log ORDER BY n ASC',
    ([n, id, kind, item, who, at, was, now, salt, seal, hash]) => {
      verifier.push({ n, id, kind, item, who, at, was, now, salt, seal, hash })
    },
    pgBin
  )
  const logCheck = verifier.finish(expectedHead)
  if (!logCheck.ok) throw new Error(`Postgres log chain check failed: ${JSON.stringify(logCheck.wrong)}`)

  const digestRows = (sql, mapRow) => {
    const h = createHash('sha256')
    for (const r of queryJson(sql)) h.update(JSON.stringify(mapRow(r)))
    return h.digest('hex')
  }

  const digests = {
    items: itemsHash.digest('hex'),
    files_and_pieces: filesHash.digest('hex'),
    secrets: digestRows('SELECT key, value FROM secrets ORDER BY key COLLATE "C"', (r) => [String(r.key), String(r.value)]),
    about: digestRows('SELECT key, value FROM about ORDER BY key COLLATE "C"', (r) => [String(r.key), String(r.value)]),
    job: digestRows('SELECT id, lease, holder, value FROM job ORDER BY id COLLATE "C"', (r) => [String(r.id), Number(r.lease), r.holder ?? null, r.value ?? null]),
    ran: digestRows('SELECT n, job, at, since, took, ok, did, many, why FROM ran ORDER BY n', (r) => [Number(r.n), String(r.job), Number(r.at), Number(r.since), Number(r.took), Number(r.ok), Number(r.did), Number(r.many), String(r.why)]),
    out: digestRows('SELECT id, once, way, dest, kind, about, body, by, alone, at, until, state, next, lease, holder, called, doubt, tries, ended, ref, why FROM out ORDER BY id COLLATE "C"', (r) => [
      String(r.id), String(r.once), String(r.way), String(r.dest), String(r.kind), String(r.about), String(r.body), String(r.by), Number(r.alone), Number(r.at), Number(r.until), String(r.state), r.next === null ? null : Number(r.next), Number(r.lease), r.holder ?? null, r.called === null ? null : Number(r.called), r.doubt === null ? null : Number(r.doubt), Number(r.tries), r.ended === null ? null : Number(r.ended), r.ref ?? null, r.why ?? null,
    ]),
    out_to: digestRows('SELECT way, dest, key, stop, at FROM out_to ORDER BY way COLLATE "C", dest COLLATE "C"', (r) => [String(r.way), String(r.dest), String(r.key), r.stop === null ? null : Number(r.stop), Number(r.at)]),
    out_rules: digestRows('SELECT key, value FROM out_rules ORDER BY key COLLATE "C"', (r) => [String(r.key), String(r.value)]),
    once: digestRows('SELECT key, fingerprint, claim, held_until, answer FROM once ORDER BY key COLLATE "C"', (r) => [String(r.key), String(r.fingerprint), String(r.claim), Number(r.held_until), r.answer ?? null]),
    approval_proposal: digestRows(
      'SELECT id, scope, kind, subject, version, digest, for_person, amount_minor, currency, body, proposer, proposer_human, needs, ttl_ms, round(extract(epoch from at) * 1000)::bigint AS at_ms FROM approval_proposal ORDER BY id COLLATE "C"',
      (r) => [
        String(r.id), String(r.scope), String(r.kind), String(r.subject), Number(r.version), String(r.digest), r.for_person ?? null, r.amount_minor === null ? null : Number(r.amount_minor), r.currency ?? null, String(r.body), String(r.proposer), Number(r.proposer_human), Number(r.needs), Number(r.ttl_ms), Number(r.at_ms),
      ]
    ),
    approval_decision: digestRows(
      'SELECT scope, proposal_id, actor, actor_human, verdict, reason, round(extract(epoch from at) * 1000)::bigint AS at_ms FROM approval_decision ORDER BY proposal_id COLLATE "C", actor COLLATE "C", verdict COLLATE "C"',
      (r) => [String(r.scope), String(r.proposal_id), String(r.actor), Number(r.actor_human), String(r.verdict), r.reason ?? null, Number(r.at_ms)]
    ),
    approval_start: digestRows(
      'SELECT scope, proposal_id, actor, round(extract(epoch from at) * 1000)::bigint AS at_ms FROM approval_start ORDER BY proposal_id COLLATE "C"',
      (r) => [String(r.scope), String(r.proposal_id), String(r.actor), Number(r.at_ms)]
    ),
    approval_finish: digestRows(
      'SELECT scope, proposal_id, ok, result, round(extract(epoch from at) * 1000)::bigint AS at_ms FROM approval_finish ORDER BY proposal_id COLLATE "C"',
      (r) => [String(r.scope), String(r.proposal_id), Number(r.ok), String(r.result), Number(r.at_ms)]
    ),
  }

  return {
    engine: 'postgres',
    version,
    db_bytes: dbSizeBytes,
    counts,
    totals: {
      people,
      rows,
      bills,
      bills_total_minor: billsTotalMinor,
      orders,
      orders_total_minor: ordersTotalMinor,
      file_bytes: fileBytes,
    },
    log: {
      ok: logCheck.ok,
      many: logCheck.many,
      max_n: logCheck.max_n,
      max_at: logCheck.max_at,
      head: expectedHead,
    },
    digests,
  }
}

/** Compare two census objects and return an array of diffs. */
export function compareCensus(left, right) {
  const diffs = []
  if (left.version !== right.version) diffs.push(`version: ${left.version} !== ${right.version}`)
  for (const t of ALL_TABLES) {
    if (left.counts[t] !== right.counts[t]) diffs.push(`count.${t}: ${left.counts[t]} !== ${right.counts[t]}`)
  }
  for (const k of Object.keys(left.totals)) {
    if (left.totals[k] !== right.totals[k]) diffs.push(`total.${k}: ${left.totals[k]} !== ${right.totals[k]}`)
  }
  if (left.log.head !== right.log.head) diffs.push(`log.head: ${left.log.head} !== ${right.log.head}`)
  if (left.log.many !== right.log.many) diffs.push(`log.many: ${left.log.many} !== ${right.log.many}`)
  for (const k of Object.keys(left.digests)) {
    if (left.digests[k] !== right.digests[k]) diffs.push(`digest.${k}: ${left.digests[k]} !== ${right.digests[k]}`)
  }
  return diffs
}

/**
 * Seed a made-up BOS business into SQLite in fast batched transactions (handles 500k+ bills and 2+ GB of files in seconds).
 * `blobMiB`: total MiB of incompressible random file blobs to store across `files` and `pieces` (0 = tiny default blobs only).
 */
export function seedSampleBusiness(db, { billCount = 25, rowCount = 60, orderCount = 15, blobMiB = 0 } = {}) {
  const baseAt = Date.UTC(2026, 11, 20, 9, 0, 0)
  let seq = 0
  const nextAt = () => baseAt + (++seq) * 1000

  const insLog = db.prepare(
    'INSERT INTO log (n, id, kind, item, who, at, was, now, salt, seal, hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  )
  const putItem = db.prepare(
    'INSERT INTO items (kind, id, value) VALUES (?, ?, ?) ON CONFLICT (kind, id) DO UPDATE SET value = excluded.value'
  )
  const setHead = db.prepare("INSERT OR REPLACE INTO about (key, value) VALUES ('head', ?)")

  const lastRow = db.prepare('SELECT n, hash FROM log ORDER BY n DESC LIMIT 1').get()
  let n = lastRow ? Number(lastRow.n) : 0
  let before = lastRow ? String(lastRow.hash) : ''

  const writeOne = (id, kind, item, who, at, obj) => {
    n += 1
    const nowJson = JSON.stringify(obj)
    const salt = newSalt()
    const full = { n, id, kind, item, who, at, was: null, now: nowJson }
    const seal = sealOf(salt, full)
    const hash = hashOf(before, full, seal)
    insLog.run(n, id, kind, item, who, at, null, nowJson, salt, seal, hash)
    putItem.run(kind, item, nowJson)
    before = hash
  }

  // 1. Base business metadata + rows + orders in one transaction.
  db.exec('BEGIN IMMEDIATE')
  try {
    writeOne('seed-house', 'house', 'house', 'owner-1', nextAt(), {
      id: 'house',
      name: 'Northbridge Workshop',
      line: 'Made-up drill business',
      lang: 'en',
      zone: 'UTC',
      currency: 'GBP',
    })

    const people = [
      { id: 'owner-1', name: 'Sam Patel', role: 'Owner', team: 'Office', email: 'sam@workshop.example', access: 'owner' },
      { id: 'staff-1', name: 'Nora Chen', role: 'Ops', team: 'Delivery', email: 'nora@workshop.example', access: 'member' },
      { id: 'staff-2', name: 'Owen Brooks', role: 'Finance', team: 'Office', email: 'owen@workshop.example', access: 'member' },
      { id: 'agent-1', name: 'Desk Helper', role: 'Assistant', team: 'Office', email: 'helper@workshop.example', access: 'member', agent: true },
    ]
    for (const p of people) writeOne(`seed-person-${p.id}`, 'person', p.id, 'owner-1', nextAt(), p)

    writeOne('seed-table-jobs', 'table', 'jobs', 'owner-1', nextAt(), {
      id: 'jobs',
      name: 'Jobs',
      one: 'Job',
      icon: 'Briefcase',
      order: 1,
      by: 'owner-1',
      at: baseAt,
      views: [],
      fields: [
        { id: 'name', name: 'Name', type: 'text' },
        { id: 'price', name: 'Price', type: 'money', currency: 'GBP' },
      ],
    })

    for (let i = 1; i <= rowCount; i++) {
      const id = `row-${String(i).padStart(4, '0')}`
      writeOne(`seed-${id}`, 'row', id, 'staff-1', nextAt(), {
        id,
        table: 'jobs',
        order: i,
        values: { name: `Sample item ${i}`, price: i * 1250 },
        by: 'staff-1',
        at: baseAt + i * 500,
        made: baseAt + i * 500,
      })
    }

    for (let i = 1; i <= orderCount; i++) {
      const id = `order-${String(i).padStart(4, '0')}`
      writeOne(`seed-${id}`, 'order', id, 'staff-1', nextAt(), {
        id,
        number: `ORD-${String(i).padStart(4, '0')}`,
        who: `Buyer ${i}`,
        lines: [{ id: 'o1', words: `Crate ${i}`, count: 2, price: 4200 + i * 100 }],
        state: 'confirmed',
        by: 'staff-1',
        at: baseAt + i * 900,
      })
    }

    setHead.run(`${n} ${before}`)
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }

  // 2. Bills + chained log entries in 10,000-row transactions (fast & low memory even at 500,000 bills).
  const BATCH = 10_000
  for (let start = 1; start <= billCount; start += BATCH) {
    const end = Math.min(billCount, start + BATCH - 1)
    db.exec('BEGIN IMMEDIATE')
    try {
      for (let i = start; i <= end; i++) {
        const id = `bill-${String(i).padStart(6, '0')}`
        const price = 1500 + (i % 97) * 325
        const count = (i % 4) + 1
        writeOne(`seed-${id}`, 'bill', id, 'staff-2', nextAt(), {
          id,
          way: i % 2 === 0 ? 'in' : 'out',
          number: `INV-${String(i).padStart(6, '0')}`,
          who: `Supplier ${i % 500}`,
          lines: [{ id: 'l1', words: `Service ${i}`, count, price }],
          tax: '0',
          currency: 'GBP',
          sent: '2026-12-20',
          due: '2026-12-30',
          state: 'sent',
          by: 'staff-2',
          at: baseAt + (i % 86_400) * 1000,
        })
      }
      setHead.run(`${n} ${before}`)
      db.exec('COMMIT')
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }

  // 3. Auxiliary tables + base files.
  db.exec('BEGIN IMMEDIATE')
  try {
    const smallBlob = Buffer.from('Sample PDF invoice payload for drill verification\n', 'utf8')
    const chunkA = randomBytes(16_384)
    const chunkB = randomBytes(8_192)
    db.prepare('INSERT INTO files (id, type, who, at, bytes) VALUES (?, ?, ?, ?, ?)').run('file-small', 'application/pdf', 'owner-1', baseAt + 100, smallBlob)
    db.prepare('INSERT INTO files (id, type, who, at, bytes) VALUES (?, ?, ?, ?, ?)').run('file-multi', 'application/octet-stream', 'staff-1', baseAt + 200, chunkA)
    db.prepare('INSERT INTO pieces (id, n, bytes) VALUES (?, ?, ?)').run('file-multi', 1, chunkB)

    db.prepare('INSERT INTO secrets (key, value) VALUES (?, ?)').run('session/owner-1', 'v1:sample-sealed-token-1')
    db.prepare('INSERT INTO secrets (key, value) VALUES (?, ?)').run('vault/mail', 'v1:sample-sealed-token-2')

    db.prepare('INSERT INTO once (key, fingerprint, claim, held_until, answer) VALUES (?, ?, ?, ?, ?)').run(
      'form-submit-0001',
      createHash('sha256').update('fp-1').digest('hex'),
      'claim-0001',
      baseAt + 86_400_000,
      JSON.stringify({ ok: true, ref: 'order-0001' })
    )

    db.prepare('INSERT INTO job (id, lease, holder, value) VALUES (?, ?, ?, ?)').run(
      'copy',
      0,
      'worker-1',
      JSON.stringify({ born: baseAt, last: baseAt + 60_000, well: baseAt + 60_000, fails: 0 })
    )
    db.prepare('INSERT INTO ran (n, job, at, since, took, ok, did, many, why) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
      1, 'copy', baseAt + 60_000, baseAt + 60_000, 42, 1, 1, 1, ''
    )

    db.prepare('INSERT INTO out_to (way, dest, key, stop, at) VALUES (?, ?, ?, ?, ?)').run('email', 'buyer1@example.test', 'stop-key-1', null, baseAt + 300)
    db.prepare('INSERT INTO out_rules (key, value) VALUES (?, ?)').run('rules', JSON.stringify({ on: { email: true } }))
    db.prepare(
      'INSERT INTO out (id, once, way, dest, kind, about, body, by, alone, at, until, state, next, lease, holder, called, doubt, tries, ended, ref, why) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(
      'out-0001', 'once-out-0001', 'email', 'buyer1@example.test', 'invoice', 'bill-000001',
      JSON.stringify({ words: 'Invoice ready' }), 'staff-2', 0, baseAt + 400, baseAt + 86_400_000,
      'sent', null, 0, null, baseAt + 450, null, 1, baseAt + 500, 'msg-ref-1', null
    )

    const dig1 = createHash('sha256').update('proposal-1').digest('hex')
    const dig2 = createHash('sha256').update('proposal-2').digest('hex')
    db.prepare(
      'INSERT INTO approval_proposal (id, scope, kind, subject, version, digest, for_person, amount_minor, currency, body, proposer, proposer_human, needs, ttl_ms, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run('ap-1', 'house', 'bill', 'bill-000001', 1, dig1, null, 3650, 'GBP', JSON.stringify({ bill: 'bill-000001' }), 'staff-2', 1, 1, 86_400_000 * 30, baseAt + 1000)
    db.prepare(
      'INSERT INTO approval_decision (scope, proposal_id, actor, actor_human, verdict, reason, at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run('house', 'ap-1', 'owner-1', 1, 'approve', null, baseAt + 2000)
    db.prepare(
      'INSERT INTO approval_start (scope, proposal_id, actor, at) VALUES (?, ?, ?, ?)'
    ).run('house', 'ap-1', 'owner-1', baseAt + 3000)
    db.prepare(
      'INSERT INTO approval_finish (scope, proposal_id, ok, result, at) VALUES (?, ?, ?, ?, ?)'
    ).run('house', 'ap-1', 1, JSON.stringify({ paid: true }), baseAt + 4000)

    db.prepare(
      'INSERT INTO approval_proposal (id, scope, kind, subject, version, digest, for_person, amount_minor, currency, body, proposer, proposer_human, needs, ttl_ms, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run('ap-2', 'house', 'agent', 'deed-0001', 1, dig2, null, null, null, JSON.stringify({ deed: 'deed-0001' }), 'agent-1', 0, 1, 86_400_000 * 30, baseAt + 5000)

    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }

  // 4. Optional multi-GB incompressible random file blobs (8 MiB per file: 4 MiB in `files` + 4 MiB in `pieces`).
  if (blobMiB > 0) {
    const insFile = db.prepare('INSERT INTO files (id, type, who, at, bytes) VALUES (?, ?, ?, ?, ?)')
    const insPiece = db.prepare('INSERT INTO pieces (id, n, bytes) VALUES (?, ?, ?)')
    const FILE_MIB = 8
    const HALF = 4 * 1024 * 1024
    const count = Math.ceil(blobMiB / FILE_MIB)
    let remainingBytes = blobMiB * 1024 * 1024
    for (let i = 1; i <= count; i++) {
      const fid = `blob-${String(i).padStart(4, '0')}`
      const totalForThis = Math.min(remainingBytes, FILE_MIB * 1024 * 1024)
      const part1Len = Math.min(totalForThis, HALF)
      const part2Len = Math.max(0, totalForThis - part1Len)
      db.exec('BEGIN IMMEDIATE')
      try {
        insFile.run(fid, 'application/octet-stream', 'staff-1', baseAt + 10_000 + i, randomBytes(part1Len))
        if (part2Len > 0) insPiece.run(fid, 1, randomBytes(part2Len))
        db.exec('COMMIT')
      } catch (err) {
        db.exec('ROLLBACK')
        throw err
      }
      remainingBytes -= totalForThis
    }
  }
}

export function parseArgs(argv) {
  const out = { _: [] }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a.startsWith('--')) {
      const k = a.slice(2)
      const next = argv[i + 1]
      if (next === undefined || next.startsWith('--')) out[k] = true
      else { out[k] = next; i++ }
    } else {
      out._.push(a)
    }
  }
  return out
}
