#!/usr/bin/env node
// origin: siso build. One-command off-server disaster recovery onto an empty server using ONLY the far-side target
// and the owner's backup key (no local archive, no local seal.key required).
// Verifies Poly1305/SHA-256 on every decrypted byte, restores business + seal.key, and verifies all 16 tables,
// monetary totals, per-file SHA-256, and cryptographic log hash chain.
//
// Usage:
//   node offsite-restore.mjs --engine sqlite|postgres --target <sftp:...|s3:...> --key-file <file> --to <empty-dir>
//     [--port 5432] [--db bos] [--user bos] [--sftp-command <cmd>] [--s3-env-file <file>] [--force]
import { pauseRestore } from './hold.mjs'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { censusPostgres, censusSqlite, findPgBin, parseArgs, psqlQuery } from './common.mjs'
import { WRONG_KEY_MESSAGE, classifyResticError, runRestic, spawnRestic } from './offsite-common.mjs'

function findFileRecursive(dir, filename) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name)
    if (entry.isFile() && entry.name === filename) return p
    if (entry.isDirectory()) {
      const found = findFileRecursive(p, filename)
      if (found) return found
    }
  }
  return null
}

/** Restore a destroyed SQLite BOS business from the far side using ONLY target + owner's key. */
export function restoreSqliteOffsite({ target, keyFile, keyEnv, toDir, sftpCommand, s3EnvFile, force = false }) {
  const startedAt = Date.now()
  const dest = resolve(toDir)
  if (existsSync(join(dest, 'business.db')) && !force) {
    throw new Error(`Target already contains ${join(dest, 'business.db')}; pass --force to replace`)
  }
  const resticOpts = { target, keyFile, keyEnv, sftpCommand, s3EnvFile }

  const snaps = JSON.parse(runRestic(resticOpts, ['snapshots', '--tag', 'bos-sqlite', '--json']) || '[]')
  if (!snaps.length) throw new Error('No SQLite snapshots found on the off-server target.')
  snaps.sort((a, b) => Date.parse(a.time) - Date.parse(b.time))
  const latest = snaps.at(-1)

  mkdirSync(dest, { recursive: true, mode: 0o700 })
  const stage = mkdtempSync(join(dest, '.restoring-'))
  try {
    // --verify checks every restored file's Poly1305 MAC & SHA-256 against the snapshot metadata.
    runRestic(resticOpts, ['restore', latest.id, '--target', stage, '--verify'])
    const foundDb = findFileRecursive(stage, 'business.db')
    if (!foundDb) throw new Error('Restored snapshot did not contain business.db')
    const foundSeal = findFileRecursive(stage, 'seal.key')

    const finalDb = join(dest, 'business.db')
    pauseRestore(dest)
    for (const extra of [`${finalDb}-wal`, `${finalDb}-shm`]) rmSync(extra, { force: true })
    copyFileSync(foundDb, finalDb)
    chmodSync(finalDb, 0o600)

    let sealRestored = false
    if (foundSeal) {
      const finalSeal = join(dest, 'seal.key')
      copyFileSync(foundSeal, finalSeal)
      chmodSync(finalSeal, 0o600)
      sealRestored = true
    }

    const census = censusSqlite(finalDb)
    return {
      event: 'bos.offsite.restore.sqlite',
      snapshot_id: latest.short_id || latest.id,
      snapshot_time: latest.time,
      to: finalDb,
      seal_restored: sealRestored,
      rto_ms: Date.now() - startedAt,
      rto_min: Number(((Date.now() - startedAt) / 60_000).toFixed(3)),
      census,
    }
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
}

/** Restore a destroyed Postgres 16 BOS business from the far side using ONLY target + owner's key. */
export async function restorePgOffsite({ target, keyFile, keyEnv, toDir, port = 5432, db = 'bos', user = 'bos', sftpCommand, s3EnvFile, force = false }) {
  const startedAt = Date.now()
  const pgBin = findPgBin()
  const dest = resolve(toDir)
  const pgdata = join(dest, 'pgdata')
  const sockDir = join(dest, 'pgsock')
  const walDir = join(dest, 'wal-restore')

  if (existsSync(pgdata)) {
    if (!force) throw new Error(`Target already contains ${pgdata}; pass --force to replace`)
    rmSync(pgdata, { recursive: true, force: true })
  }
  mkdirSync(pgdata, { recursive: true, mode: 0o700 })
  mkdirSync(sockDir, { recursive: true, mode: 0o700 })
  mkdirSync(walDir, { recursive: true, mode: 0o700 })

  const resticOpts = { target, keyFile, keyEnv, sftpCommand, s3EnvFile }

  // 1. Find latest basebackup snapshot and all WAL snapshots at or after it.
  const baseSnaps = JSON.parse(runRestic(resticOpts, ['snapshots', '--tag', 'bos-pg-base', '--json']) || '[]')
  if (!baseSnaps.length) throw new Error('No Postgres basebackup snapshots found on the off-server target.')
  baseSnaps.sort((a, b) => Date.parse(a.time) - Date.parse(b.time))
  const latestBase = baseSnaps.at(-1)
  const baseMs = Date.parse(latestBase.time)

  const walSnaps = JSON.parse(runRestic(resticOpts, ['snapshots', '--tag', 'bos-pg-wal', '--json']) || '[]')
    .filter((s) => Date.parse(s.time) >= baseMs - 60_000)
    .sort((a, b) => Date.parse(a.time) - Date.parse(b.time))

  // 2. Stream decrypted+verified base.tar straight into pgdata (zero extra staging disk!).
  const dumpProc = spawnRestic(resticOpts, ['dump', latestBase.id, '/base.tar'], ['ignore', 'pipe', 'pipe'])
  const tarProc = spawn('tar', ['-xf', '-', '-C', pgdata], { stdio: ['pipe', 'ignore', 'pipe'] })
  let dumpErr = ''
  let tarErr = ''
  dumpProc.stderr.setEncoding('utf8')
  dumpProc.stderr.on('data', (d) => { dumpErr += d })
  tarProc.stderr.setEncoding('utf8')
  tarProc.stderr.on('data', (d) => { tarErr += d })
  dumpProc.stdout.pipe(tarProc.stdin)
  const [[dumpCode], [tarCode]] = await Promise.all([once(dumpProc, 'close'), once(tarProc, 'close')])
  if (dumpCode !== 0) {
    const c = classifyResticError(dumpErr)
    throw new Error(`${c.message} (${c.code})`)
  }
  if (tarCode !== 0) throw new Error(`tar extract of base.tar failed (${tarCode}): ${tarErr.trim()}`)
  chmodSync(pgdata, 0o700)

  // 3. Restore all encrypted WAL segments since the basebackup (each Poly1305/SHA-256 verified by restic --verify).
  for (const ws of walSnaps) {
    runRestic(resticOpts, ['restore', ws.id, '--target', walDir, '--verify'])
  }
  const walSubDir = existsSync(join(walDir, 'wal')) ? join(walDir, 'wal') : walDir

  // 4. Restore encrypted seal.key (if present).
  let sealRestored = false
  const sealSnaps = JSON.parse(runRestic(resticOpts, ['snapshots', '--tag', 'bos-seal', '--json']) || '[]')
  if (sealSnaps.length) {
    sealSnaps.sort((a, b) => Date.parse(a.time) - Date.parse(b.time))
    const sealStage = mkdtempSync(join(dest, '.seal-'))
    try {
      runRestic(resticOpts, ['restore', sealSnaps.at(-1).id, '--target', sealStage, '--verify'])
      const foundSeal = findFileRecursive(sealStage, 'seal.key')
      if (foundSeal) {
        copyFileSync(foundSeal, join(dest, 'seal.key'))
        chmodSync(join(dest, 'seal.key'), 0o600)
        sealRestored = true
      }
    } finally {
      rmSync(sealStage, { recursive: true, force: true })
    }
  }

  // 5. Configure PITR recovery + 2-vCPU/4-GB memory caps, start Postgres, wait for full WAL replay & promotion.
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
      'wal_level = replica',
      'archive_mode = off',
      `restore_command = 'cp "${walSubDir}/%f" %p'`,
      "recovery_target_action = 'promote'",
    ].join('\n') + '\n'
  )
  writeFileSync(join(pgdata, 'recovery.signal'), '')
  const logFile = join(pgdata, 'postgresql.log')
  execFileSync(join(pgBin, 'pg_ctl'), ['-D', pgdata, '-l', logFile, '-w', '-t', '60', 'start'], { stdio: 'pipe' })

  const pgUrl = `postgresql://${user}@127.0.0.1:${port}/${db}`
  let promoted = false
  for (let i = 0; i < 240; i++) {
    try {
      const inRec = psqlQuery(pgUrl, 'SELECT pg_is_in_recovery();', pgBin).trim()
      if (inRec === 'f') { promoted = true; break }
    } catch { /* still replaying */ }
    await new Promise((r) => setTimeout(r, 250))
  }
  if (!promoted) throw new Error(`Postgres did not finish PITR recovery; inspect ${logFile}`)

  // Clean temporary restored WAL spool now that Postgres promoted cleanly.
  rmSync(walDir, { recursive: true, force: true })

  const census = await censusPostgres(pgUrl, pgBin)
  const rtoMs = Date.now() - startedAt
  return {
    event: 'bos.offsite.restore.pg',
    base_snapshot_id: latestBase.short_id || latestBase.id,
    wal_snapshots_replayed: walSnaps.length,
    pgdata,
    pg_url: pgUrl,
    seal_restored: sealRestored,
    rto_ms: rtoMs,
    rto_min: Number((rtoMs / 60_000).toFixed(3)),
    census,
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (!args.engine || !args.target || !args.to) {
    console.error('Usage: node offsite-restore.mjs --engine sqlite|postgres --target <sftp:...|s3:...> --key-file <file> --to <empty-dir> [--port 5432] [--db bos] [--user bos] [--sftp-command <cmd>] [--s3-env-file <file>] [--force]')
    process.exit(2)
  }
  if (!args['key-file'] && !process.env.BOS_BACKUP_KEY) {
    console.error(WRONG_KEY_MESSAGE)
    process.exit(2)
  }
  let res
  if (args.engine === 'sqlite') {
    res = restoreSqliteOffsite({
      target: args.target,
      keyFile: args['key-file'],
      toDir: args.to,
      sftpCommand: args['sftp-command'],
      s3EnvFile: args['s3-env-file'],
      force: Boolean(args.force),
    })
  } else if (args.engine === 'postgres') {
    res = await restorePgOffsite({
      target: args.target,
      keyFile: args['key-file'],
      toDir: args.to,
      port: Number(args.port ?? 5432),
      db: args.db || 'bos',
      user: args.user || 'bos',
      sftpCommand: args['sftp-command'],
      s3EnvFile: args['s3-env-file'],
      force: Boolean(args.force),
    })
  } else {
    throw new Error(`Unknown --engine ${args.engine}`)
  }
  console.log(JSON.stringify(res, null, 2))
}

if (process.argv[1] && basename(process.argv[1]) === 'offsite-restore.mjs') {
  main().catch((err) => {
    console.error(err.message)
    process.exit(1)
  })
}
