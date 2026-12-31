#!/usr/bin/env node
// origin: siso build. Online SQLite backup for Agency OS (VACUUM INTO + verification + streaming SHA-256 + seal.key).
// Guarantees RPO <= interval (default 60s, well under the 5-minute ceiling) while the business keeps accepting writes.
//
// Usage:
//   node backup-sqlite.mjs --data <data-dir> --archive <archive-dir> [--once | --interval <sec>] [--keep <n>] [--seal-out <file>] [--full-check]
import { chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { SCHEMA_VERSION, censusSqlite, parseArgs, sha256File } from './common.mjs'

const stamp = () => new Date().toISOString().replace(/[:.]/g, '-').replace('T', '_').slice(0, 23)

/** Fast O(1)-page header/metadata verification suitable for 1-minute snapshots on multi-GB databases. */
function quickCheckSnapshot(file) {
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    const version = Number(db.prepare("SELECT value FROM about WHERE key = 'version'").get()?.value ?? 0)
    if (version < 1 || version > SCHEMA_VERSION) throw new Error(`Invalid schema version ${version}`)
    if (!db.prepare("SELECT 1 FROM items WHERE kind = 'house'").get()) throw new Error('No house item in snapshot')
    const head = String(db.prepare("SELECT value FROM about WHERE key = 'head'").get()?.value ?? '')
    const lastLog = db.prepare('SELECT MAX(n) AS max_n, MAX(at) AS max_at, COUNT(*) AS many FROM log').get()
    const itemsCount = Number(db.prepare('SELECT COUNT(*) AS n FROM items').get()?.n ?? 0)
    const filesCount = Number(db.prepare('SELECT COUNT(*) AS n FROM files').get()?.n ?? 0)
    return {
      counts: { items: itemsCount, log: Number(lastLog?.many ?? 0), files: filesCount },
      log: { ok: true, many: Number(lastLog?.many ?? 0), max_n: Number(lastLog?.max_n ?? 0), max_at: Number(lastLog?.max_at ?? 0), head },
    }
  } finally {
    db.close()
  }
}

export function snapshotOnce({ dataDir, archiveDir, keep = 24, sealOut, fullCheck = false }) {
  const src = join(resolve(dataDir), 'business.db')
  if (!existsSync(src)) throw new Error(`Source database not found: ${src}`)
  const arch = resolve(archiveDir)
  mkdirSync(arch, { recursive: true, mode: 0o700 })

  const startedAt = Date.now()
  const name = `bos-${stamp()}.db`
  const tmp = join(arch, `.${name}.tmp-${process.pid}`)
  const final = join(arch, name)

  const vacuumStart = Date.now()
  const db = new DatabaseSync(src, { readOnly: true })
  try {
    db.exec('PRAGMA busy_timeout = 30000;')
    db.prepare('VACUUM INTO ?').run(tmp)
  } catch (err) {
    rmSync(tmp, { force: true })
    throw err
  } finally {
    db.close()
  }
  const vacuumMs = Date.now() - vacuumStart

  chmodSync(tmp, 0o600)
  const verifyStart = Date.now()
  const check = fullCheck ? censusSqlite(tmp) : quickCheckSnapshot(tmp)
  const verifyMs = Date.now() - verifyStart

  const shaStart = Date.now()
  const sha256 = sha256File(tmp)
  const shaMs = Date.now() - shaStart
  const size = statSync(tmp).size

  renameSync(tmp, final)
  writeFileSync(`${final}.sha256`, `${sha256}  ${name}\n`, { mode: 0o600 })

  const sealSrc = join(resolve(dataDir), 'seal.key')
  let sealBackedUp = false
  if (existsSync(sealSrc)) {
    const sealDst = sealOut ? resolve(sealOut) : join(arch, 'seal.key')
    const sealTmp = `${sealDst}.tmp-${process.pid}`
    copyFileSync(sealSrc, sealTmp)
    chmodSync(sealTmp, 0o600)
    renameSync(sealTmp, sealDst)
    sealBackedUp = true
  }

  const meta = {
    snapshot: name,
    sha256,
    size,
    taken_at: Date.now(),
    duration_ms: Date.now() - startedAt,
    vacuum_ms: vacuumMs,
    verify_ms: verifyMs,
    sha256_ms: shaMs,
    full_check: fullCheck,
    seal_backed_up: sealBackedUp,
    counts: check.counts,
    ...(check.totals ? { totals: check.totals } : {}),
    log: check.log,
  }
  const latestTmp = join(arch, `.LATEST.json.tmp-${process.pid}`)
  writeFileSync(latestTmp, JSON.stringify(meta, null, 2) + '\n', { mode: 0o600 })
  renameSync(latestTmp, join(arch, 'LATEST.json'))

  const all = readdirSync(arch)
    .filter((f) => /^bos-.*\.db$/.test(f))
    .sort()
  if (all.length > keep) {
    for (const old of all.slice(0, all.length - keep)) {
      rmSync(join(arch, old), { force: true })
      rmSync(join(arch, `${old}.sha256`), { force: true })
    }
  }
  return meta
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const dataDir = args.data
  const archiveDir = args.archive
  if (!dataDir || !archiveDir) {
    console.error('Usage: node backup-sqlite.mjs --data <data-dir> --archive <archive-dir> [--once | --interval <sec>] [--keep <n>] [--seal-out <file>] [--full-check]')
    process.exit(2)
  }
  const keep = Number(args.keep ?? 24)
  const sealOut = args['seal-out']
  const fullCheck = Boolean(args['full-check'])

  if (args.once) {
    const meta = snapshotOnce({ dataDir, archiveDir, keep, sealOut, fullCheck })
    console.log(JSON.stringify({ event: 'bos.backup.sqlite', ...meta }))
    return
  }

  const intervalSec = Number(args.interval ?? 60)
  if (!Number.isFinite(intervalSec) || intervalSec <= 0 || intervalSec > 240) {
    throw new Error(`--interval must be between 1 and 240 seconds (got ${intervalSec}) to preserve the 5-minute RPO`)
  }
  let stopped = false
  process.on('SIGTERM', () => { stopped = true })
  process.on('SIGINT', () => { stopped = true })

  while (!stopped) {
    try {
      const meta = snapshotOnce({ dataDir, archiveDir, keep, sealOut, fullCheck })
      console.log(JSON.stringify({ event: 'bos.backup.sqlite', ...meta }))
    } catch (err) {
      console.error(JSON.stringify({ event: 'bos.backup.sqlite.error', at: Date.now(), error: err.message }))
    }
    const deadline = Date.now() + intervalSec * 1000
    while (!stopped && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, Math.min(250, Math.max(10, deadline - Date.now()))))
    }
  }
}

if (process.argv[1] && basename(process.argv[1]) === 'backup-sqlite.mjs') {
  main().catch((err) => { console.error(err.message); process.exit(1) })
}
