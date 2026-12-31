#!/usr/bin/env node
// origin: siso build. Incremental client-side-encrypted off-server backup for Agency OS (SQLite & Postgres).
// - SQLite: freezes business.db at an exact WAL read-mark (verified via immutable=1 disk_n === snap_n; falls back
//   to sqlite3 .backup if another long reader holds an older mark), then runs restic CDC backup of business.db + seal.key.
//   Ships ONLY changed encrypted chunks over SFTP/S3; zero plaintext seal.key ever leaves the host.
// - Postgres:
//     --mode base : streams `pg_basebackup -Ft -X fetch -D -` straight into encrypted restic (zero local staging) + encrypts seal.key.
//     --mode wal  : called by PostgreSQL archive_command; streams one compressed, encrypted WAL segment into restic.
// - Lock safety: clears stale exclusive locks ONLY when their owner process is confirmed gone; waits up to --retry-lock
//   (default 6m) when an active daily prune holds the lock, so minute copies wait instead of failing.
//
// Usage:
//   node offsite-backup.mjs --config <config.json> [--mode auto|sqlite|base|wal] [--wal-path <p> --wal-name <n>] [--time <timestamp>]
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { findPgBin, parseArgs } from './common.mjs'
import { NO_TARGET_MESSAGE, classifyResticError, clearStaleLocksIfOwnerGone, loadConfig, runRestic, spawnRestic } from './offsite-common.mjs'

function parseResticSummary(stdout) {
  let summary = null
  for (const line of String(stdout || '').split('\n')) {
    const trimmed = line.trim()
    if (!trimmed.startsWith('{')) continue
    try {
      const obj = JSON.parse(trimmed)
      if (obj.message_type === 'summary') summary = obj
    } catch { /* ignore */ }
  }
  return summary
}

/** Query MAX(n) from business.db ignoring any -wal file via sqlite3 URI immutable=1. */
function readImmutableMaxN(dbPath) {
  const out = execFileSync('sqlite3', [`file:${dbPath}?immutable=1`, 'SELECT COALESCE(MAX(n), 0) FROM log;'], {
    encoding: 'utf8',
    timeout: 10_000,
  }).trim()
  return Number(out)
}

export function backupSqliteOffsite(cfg, { time, retryLock = '6m' } = {}) {
  if (!cfg.target) throw new Error(NO_TARGET_MESSAGE)
  const dataDir = resolve(cfg.data_dir)
  const dbPath = join(dataDir, 'business.db')
  const sealPath = cfg.seal_file ? resolve(cfg.seal_file) : join(dataDir, 'seal.key')
  if (!existsSync(dbPath)) throw new Error(`SQLite database not found: ${dbPath}`)

  const startedAt = Date.now()
  const resticOpts = {
    target: cfg.target,
    keyFile: cfg.key_file,
    sftpCommand: cfg.sftp_command,
    s3EnvFile: cfg.s3_env_file,
    cacheDir: cfg.cache_dir,
  }

  // Clear stale lock ONLY if its owner PID is confirmed gone (never touches a live prune).
  const lockCheck = clearStaleLocksIfOwnerGone(resticOpts)
  const timeArgs = time ? ['--time', String(time)] : []

  let reader = null
  let ckpt = null
  let frozen = false
  let snapN = 0
  let method = 'wal-freeze-zero-stage'

  try {
    ckpt = new DatabaseSync(dbPath)
    ckpt.exec('PRAGMA busy_timeout = 5000;')
    reader = new DatabaseSync(dbPath, { readOnly: true })
    reader.exec('PRAGMA busy_timeout = 5000;')

    for (let attempt = 0; attempt < 3; attempt++) {
      ckpt.prepare('PRAGMA wal_checkpoint(PASSIVE)').all()
      reader.exec('BEGIN DEFERRED')
      snapN = Number(reader.prepare('SELECT COALESCE(MAX(n), 0) AS n FROM log').get()?.n ?? 0)
      ckpt.prepare('PRAGMA wal_checkpoint(PASSIVE)').all()
      const diskN = readImmutableMaxN(dbPath)
      if (diskN === snapN) {
        frozen = true
        break
      }
      reader.exec('COMMIT')
    }

    if (frozen) {
      const filesToBackup = existsSync(sealPath) ? [dbPath, sealPath] : [dbPath]
      const out = runRestic(
        resticOpts,
        ['backup', '--tag', 'bos-sqlite', '--compression', 'auto', '--no-scan', '--json', ...timeArgs, ...filesToBackup],
        { retryLock }
      )
      const summary = parseResticSummary(out)
      return {
        event: 'bos.offsite.backup.sqlite',
        method,
        snap_n: snapN,
        duration_ms: Date.now() - startedAt,
        snapshot_id: summary?.snapshot_id ?? null,
        data_added_bytes: summary?.data_added ?? null,
        total_bytes_processed: summary?.total_bytes_processed ?? null,
        seal_included: existsSync(sealPath),
        stale_locks_cleared: lockCheck.cleared,
      }
    }
  } finally {
    if (reader) {
      try { if (frozen) reader.exec('COMMIT') } catch { /* ignore */ }
      try { reader.close() } catch { /* ignore */ }
    }
    if (ckpt) {
      try { ckpt.close() } catch { /* ignore */ }
    }
  }

  // Fallback: page-aligned online backup via sqlite3 .backup into temp dir (preserves page offsets for restic CDC).
  method = 'sqlite3-online-backup'
  const stage = mkdtempSync(join(tmpdir(), 'bos-sqstage-'))
  try {
    const stagedDb = join(stage, 'business.db')
    execFileSync('sqlite3', [dbPath, `.timeout 30000`, `.backup '${stagedDb}'`], { stdio: 'pipe', timeout: 300_000 })
    const filesToBackup = [stagedDb]
    if (existsSync(sealPath)) {
      const stagedSeal = join(stage, 'seal.key')
      copyFileSync(sealPath, stagedSeal)
      filesToBackup.push(stagedSeal)
    }
    const out = runRestic(
      resticOpts,
      ['backup', '--tag', 'bos-sqlite', '--compression', 'auto', '--no-scan', '--json', ...timeArgs, ...filesToBackup],
      { retryLock }
    )
    const summary = parseResticSummary(out)
    return {
      event: 'bos.offsite.backup.sqlite',
      method,
      snap_n: readImmutableMaxN(stagedDb),
      duration_ms: Date.now() - startedAt,
      snapshot_id: summary?.snapshot_id ?? null,
      data_added_bytes: summary?.data_added ?? null,
      total_bytes_processed: summary?.total_bytes_processed ?? null,
      seal_included: existsSync(sealPath),
      stale_locks_cleared: lockCheck.cleared,
    }
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
}

/** Stream pg_basebackup (-Ft -X fetch -D -) directly into encrypted restic (zero local staging copy), plus encrypted seal.key. */
export async function backupPgBaseOffsite(cfg, { retryLock = '6m' } = {}) {
  if (!cfg.target) throw new Error(NO_TARGET_MESSAGE)
  const startedAt = Date.now()
  const pgBin = findPgBin()
  const url = new URL(cfg.pg_url)
  const host = url.hostname || '127.0.0.1'
  const port = url.port || '5432'
  const user = decodeURIComponent(url.username || 'bos')

  const resticOpts = {
    target: cfg.target,
    keyFile: cfg.key_file,
    sftpCommand: cfg.sftp_command,
    s3EnvFile: cfg.s3_env_file,
    cacheDir: cfg.cache_dir,
  }
  const lockCheck = clearStaleLocksIfOwnerGone(resticOpts)

  const pgEnv = { ...process.env }
  if (url.password) pgEnv.PGPASSWORD = decodeURIComponent(url.password)

  const pgProc = spawn(
    join(pgBin, 'pg_basebackup'),
    ['-h', host, '-p', port, '-U', user, '-Ft', '-X', 'fetch', '-c', 'fast', '-D', '-'],
    { env: pgEnv, stdio: ['ignore', 'pipe', 'pipe'] }
  )
  const resticProc = spawnRestic(
    resticOpts,
    ['backup', '--tag', 'bos-pg-base', '--compression', 'auto', '--stdin', '--stdin-filename', 'base.tar', '--json'],
    ['pipe', 'pipe', 'pipe'],
    { retryLock }
  )

  let pgErr = ''
  let rOut = ''
  let rErr = ''
  pgProc.stderr.setEncoding('utf8')
  pgProc.stderr.on('data', (d) => { pgErr += d })
  resticProc.stdout.setEncoding('utf8')
  resticProc.stdout.on('data', (d) => { rOut += d })
  resticProc.stderr.setEncoding('utf8')
  resticProc.stderr.on('data', (d) => { rErr += d })

  pgProc.stdout.pipe(resticProc.stdin)
  const [[pgCode], [rCode]] = await Promise.all([once(pgProc, 'close'), once(resticProc, 'close')])
  if (pgCode !== 0) throw new Error(`pg_basebackup failed (${pgCode}): ${pgErr.trim()}`)
  if (rCode !== 0) {
    const c = classifyResticError(rErr || rOut)
    throw new Error(`${c.message} (${c.code})`)
  }
  const summary = parseResticSummary(rOut)

  let sealBackedUp = false
  if (cfg.seal_file && existsSync(cfg.seal_file)) {
    runRestic(resticOpts, ['backup', '--tag', 'bos-seal', '--compression', 'auto', '--no-scan', '--json', resolve(cfg.seal_file)], { retryLock })
    sealBackedUp = true
  }

  return {
    event: 'bos.offsite.backup.pg_base',
    duration_ms: Date.now() - startedAt,
    snapshot_id: summary?.snapshot_id ?? null,
    data_added_bytes: summary?.data_added ?? null,
    total_bytes_processed: summary?.total_bytes_processed ?? null,
    seal_included: sealBackedUp,
    stale_locks_cleared: lockCheck.cleared,
  }
}

/** Ship one PostgreSQL WAL segment compressed & encrypted into restic (called by archive_command). */
export function backupPgWalOffsite(cfg, { walPath, walName, retryLock = '6m' }) {
  if (!cfg.target) throw new Error(NO_TARGET_MESSAGE)
  if (!walPath || !walName) throw new Error('--wal-path and --wal-name are required for --mode wal')
  const startedAt = Date.now()
  const resticOpts = {
    target: cfg.target,
    keyFile: cfg.key_file,
    sftpCommand: cfg.sftp_command,
    s3EnvFile: cfg.s3_env_file,
    cacheDir: cfg.cache_dir,
  }
  const lockCheck = clearStaleLocksIfOwnerGone(resticOpts)
  const out = runRestic(
    resticOpts,
    ['backup', '--tag', 'bos-pg-wal', '--tag', `wal-${walName}`, '--compression', 'auto', '--stdin', '--stdin-filename', `wal/${walName}`, '--json'],
    { input: readFileSync(resolve(walPath)), retryLock }
  )
  const summary = parseResticSummary(out)
  return {
    event: 'bos.offsite.backup.pg_wal',
    wal_name: walName,
    duration_ms: Date.now() - startedAt,
    snapshot_id: summary?.snapshot_id ?? null,
    data_added_bytes: summary?.data_added ?? null,
    stale_locks_cleared: lockCheck.cleared,
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (!args.config) {
    console.error('Usage: node offsite-backup.mjs --config <config.json> [--mode auto|sqlite|base|wal] [--wal-path <p> --wal-name <n>] [--time <timestamp>]')
    process.exit(2)
  }
  const cfg = loadConfig(args.config)
  if (cfg.missing || !cfg.target) {
    console.error(NO_TARGET_MESSAGE)
    process.exit(2)
  }
  const mode = args.mode || (cfg.engine === 'sqlite' ? 'sqlite' : 'base')
  let res
  if (mode === 'sqlite') res = backupSqliteOffsite(cfg, { time: args.time })
  else if (mode === 'base') res = await backupPgBaseOffsite(cfg)
  else if (mode === 'wal') res = backupPgWalOffsite(cfg, { walPath: args['wal-path'], walName: args['wal-name'] })
  else throw new Error(`Unknown --mode ${mode}`)
  console.log(JSON.stringify(res))
}

if (process.argv[1] && basename(process.argv[1]) === 'offsite-backup.mjs') {
  main().catch((err) => {
    console.error(err.message)
    process.exit(1)
  })
}
