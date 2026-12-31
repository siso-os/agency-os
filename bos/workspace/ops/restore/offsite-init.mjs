#!/usr/bin/env node
// origin: siso build. Initialize an encrypted off-server backup target (SSH/SFTP or S3-compatible).
// Generates a 256-bit key on the client's server, stores it mode 0600 locally, initializes the encrypted
// restic repository on the far side, writes configurable retention rules, and prints the key ONCE so
// the owner can save it off this server.
//
// Usage:
//   node offsite-init.mjs --config <config.json> --engine sqlite|postgres --target <sftp:...|s3:...>
//     [--data <dir>] [--pg <url>] [--pgdata <dir>] [--seal <seal.key>] [--key-file <path>]
//     [--sftp-command <cmd>] [--s3-env-file <file>] [--interval <sec>]
//     [--keep-within 2h] [--keep-within-hourly 2d] [--keep-within-daily 30d] [--keep-within-monthly 12m]
//     [--max-repack-size 256M]
import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { parseArgs } from './common.mjs'
import { DEFAULT_RETENTION, generateBackupKey, normalizeTarget, resolveRetention, runRestic, saveConfig } from './offsite-common.mjs'

/** Said when the business has a Library: whoever sets this up must not think its papers go along. */
const LIBRARY_APART = 'The Library (data/library) is not in these copies. Copy it with: node library/engine/bin/data-os.mjs backup <space> <new folder>'

export function initOffsite({
  configPath,
  engine,
  target,
  dataDir,
  pgUrl,
  pgdata,
  sealFile,
  keyFile,
  sftpCommand,
  s3EnvFile,
  intervalSec = 60,
  retention,
  quietKey = false,
}) {
  if (!['sqlite', 'postgres'].includes(engine)) throw new Error('--engine must be sqlite or postgres')
  const normalized = normalizeTarget(target)
  const cfgFull = resolve(configPath)
  const cfgDir = dirname(cfgFull)
  mkdirSync(cfgDir, { recursive: true, mode: 0o700 })

  const resolvedKeyFile = keyFile ? resolve(keyFile) : join(cfgDir, 'backup.key')
  let createdKey = false
  let keyValue = null
  if (!existsSync(resolvedKeyFile)) {
    keyValue = generateBackupKey()
    mkdirSync(dirname(resolvedKeyFile), { recursive: true, mode: 0o700 })
    writeFileSync(resolvedKeyFile, keyValue + '\n', { mode: 0o600, flag: 'wx' })
    chmodSync(resolvedKeyFile, 0o600)
    createdKey = true
  }

  const cacheDir = join(cfgDir, 'restic-cache')
  mkdirSync(cacheDir, { recursive: true, mode: 0o700 })

  const resolvedRetention = resolveRetention(retention || DEFAULT_RETENTION)

  const cfg = {
    version: 1,
    engine,
    target: normalized,
    key_file: resolvedKeyFile,
    cache_dir: cacheDir,
    interval_sec: intervalSec,
    retention: resolvedRetention,
    ...(dataDir ? { data_dir: resolve(dataDir) } : {}),
    ...(pgUrl ? { pg_url: pgUrl } : {}),
    ...(pgdata ? { pgdata: resolve(pgdata) } : {}),
    ...(sealFile ? { seal_file: resolve(sealFile) } : {}),
    ...(sftpCommand ? { sftp_command: sftpCommand } : {}),
    ...(s3EnvFile ? { s3_env_file: resolve(s3EnvFile) } : {}),
    initialized_at: new Date().toISOString(),
  }

  // Initialize the encrypted repository on the far side (no-op if already initialized with this key).
  try {
    runRestic(
      { target: cfg.target, keyFile: cfg.key_file, sftpCommand: cfg.sftp_command, s3EnvFile: cfg.s3_env_file, cacheDir: cfg.cache_dir },
      ['cat', 'config'],
      { noLock: true }
    )
  } catch {
    runRestic(
      { target: cfg.target, keyFile: cfg.key_file, sftpCommand: cfg.sftp_command, s3EnvFile: cfg.s3_env_file, cacheDir: cfg.cache_dir },
      ['init', '--repository-version', '2']
    )
  }

  saveConfig(cfgFull, cfg)

  return {
    event: 'bos.offsite.init',
    config: cfgFull,
    engine,
    target: normalized,
    key_file: resolvedKeyFile,
    key_created: createdKey,
    retention: resolvedRetention,
    owner_key_once: createdKey && !quietKey ? keyValue : undefined,
    ...(dataDir && existsSync(join(resolve(dataDir), 'library')) ? { not_in_it: LIBRARY_APART } : {}),
  }
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  if (!args.config || !args.engine || !args.target) {
    console.error('Usage: node offsite-init.mjs --config <config.json> --engine sqlite|postgres --target <sftp:...|s3:...> [--data <dir>] [--pg <url>] [--seal <file>] [--sftp-command <cmd>] [--s3-env-file <file>]')
    process.exit(2)
  }
  const retention = {
    ...(args['keep-within'] ? { keep_within: args['keep-within'] } : {}),
    ...(args['keep-within-hourly'] ? { keep_within_hourly: args['keep-within-hourly'] } : {}),
    ...(args['keep-within-daily'] ? { keep_within_daily: args['keep-within-daily'] } : {}),
    ...(args['keep-within-monthly'] ? { keep_within_monthly: args['keep-within-monthly'] } : {}),
    ...(args['max-repack-size'] ? { max_repack_size: args['max-repack-size'] } : {}),
  }
  const res = initOffsite({
    configPath: args.config,
    engine: args.engine,
    target: args.target,
    dataDir: args.data,
    pgUrl: args.pg,
    pgdata: args.pgdata,
    sealFile: args.seal,
    keyFile: args['key-file'],
    sftpCommand: args['sftp-command'],
    s3EnvFile: args['s3-env-file'],
    intervalSec: Number(args.interval ?? 60),
    retention,
    quietKey: Boolean(args['quiet-key']),
  })
  if (res.owner_key_once) {
    console.error('\nIMPORTANT — SAVE THIS BACKUP KEY OFF THIS SERVER (shown once; without it, backups cannot be restored):')
    console.error(`  ${res.owner_key_once}\n`)
  }
  const { owner_key_once: _omit, ...safe } = res
  console.log(JSON.stringify(safe, null, 2))
}

if (process.argv[1] && basename(process.argv[1]) === 'offsite-init.mjs') {
  try {
    main()
  } catch (err) {
    console.error(err.message)
    process.exit(1)
  }
}
