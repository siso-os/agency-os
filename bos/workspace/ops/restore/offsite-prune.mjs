#!/usr/bin/env node
// origin: siso build. Daily retention & clear-out (`forget` + `prune`) for Agency OS off-server backups.
// Default keeping rules (overridable in config.json under "retention"):
//   - Every copy for 2 hours (--keep-within 2h)
//   - Hourly for 2 days (--keep-within-hourly 2d)
//   - Daily for 30 days (--keep-within-daily 30d)
//   - Monthly for 12 months (--keep-within-monthly 12m)
//
// Lock safety:
//   - Clears stale locks ONLY when their owner PID is confirmed gone (never touches an active lock).
//   - Bounds each daily repack (--max-repack-size 256M by default) so the exclusive prune lock stays short
//     and concurrent minute backups wait cleanly (--retry-lock 6m) without crossing the 5-minute RPO line.
//   - Records a tiny encrypted `bos-prune` receipt snapshot on the far side so `offsite-status.mjs` can verify
//     directly from the far side when the last clear-out completed.
//
// Usage:
//   node offsite-prune.mjs --config <config.json> [--dry-run] [--max-repack-size 256M]
import { basename } from 'node:path'
import { parseArgs } from './common.mjs'
import {
  NO_TARGET_MESSAGE,
  buildRetentionArgs,
  clearStaleLocksIfOwnerGone,
  loadConfig,
  resolveRetention,
  runRestic,
} from './offsite-common.mjs'

function countForgetOutput(rawJson) {
  let kept = 0
  let removed = 0
  const groups = JSON.parse(rawJson || '[]')
  for (const g of groups) {
    kept += Array.isArray(g.keep) ? g.keep.length : 0
    removed += Array.isArray(g.remove) ? g.remove.length : 0
  }
  return { kept, removed }
}

export function pruneOffsite(cfg, { dryRun = false, maxRepackSize, retryLock = '6m', nowIso } = {}) {
  if (!cfg || cfg.missing || !cfg.target) throw new Error(NO_TARGET_MESSAGE)
  const startedAt = Date.now()
  const resticOpts = {
    target: cfg.target,
    keyFile: cfg.key_file,
    sftpCommand: cfg.sftp_command,
    s3EnvFile: cfg.s3_env_file,
    cacheDir: cfg.cache_dir,
    limitUploadKib: cfg.limit_upload_kib,
    limitDownloadKib: cfg.limit_download_kib,
  }

  // Clear any stale lock from a previously killed run ONLY when its owner is confirmed gone.
  const lockCheck = clearStaleLocksIfOwnerGone(resticOpts)
  const retention = resolveRetention(cfg.retention)
  const repackLimit = maxRepackSize ?? retention.max_repack_size ?? '256M'
  const keepArgs = buildRetentionArgs(retention)
  const dryArgs = dryRun ? ['--dry-run'] : []

  const forgetStart = Date.now()
  let keptSnapshots = 0
  let removedSnapshots = 0
  let walRemoved = 0

  if (cfg.engine === 'sqlite') {
    const out = runRestic(
      resticOpts,
      ['forget', '--tag', 'bos-sqlite', '--group-by', 'tags', ...keepArgs, ...dryArgs, '--json'],
      { retryLock }
    )
    const c = countForgetOutput(out)
    keptSnapshots = c.kept
    removedSnapshots = c.removed
  } else if (cfg.engine === 'postgres') {
    // Always keep at least 1 basebackup so PITR is never orphaned.
    const baseOut = runRestic(
      resticOpts,
      ['forget', '--tag', 'bos-pg-base', '--group-by', 'tags', '--keep-last', '1', ...keepArgs, ...dryArgs, '--json'],
      { retryLock }
    )
    const c = countForgetOutput(baseOut)
    keptSnapshots = c.kept
    removedSnapshots = c.removed

    // Remove only WAL snapshots strictly older than (oldest remaining basebackup - 60s).
    const allSnaps = JSON.parse(runRestic(resticOpts, ['snapshots', '--json'], { noLock: true }) || '[]')
    const bases = allSnaps
      .filter((s) => Array.isArray(s.tags) && s.tags.includes('bos-pg-base'))
      .sort((a, b) => Date.parse(a.time) - Date.parse(b.time))
    if (bases.length) {
      const oldestBaseMs = Date.parse(bases[0].time)
      const oldWals = allSnaps
        .filter((s) => Array.isArray(s.tags) && s.tags.includes('bos-pg-wal') && Date.parse(s.time) < oldestBaseMs - 60_000)
        .map((s) => s.id)
      walRemoved = oldWals.length
      if (oldWals.length && !dryRun) {
        runRestic(resticOpts, ['forget', ...oldWals], { retryLock })
      }
    }
    // Keep the latest 2 encrypted seal.key snapshots.
    if (!dryRun) {
      try {
        runRestic(resticOpts, ['forget', '--tag', 'bos-seal', '--group-by', 'tags', '--keep-last', '2'], { retryLock })
      } catch { /* no seal snapshots yet */ }
    }
  } else {
    throw new Error(`Unsupported engine for prune: ${cfg.engine}`)
  }

  // Keep only the latest 2 clear-out receipts so receipt metadata never accumulates.
  if (!dryRun) {
    try {
      runRestic(resticOpts, ['forget', '--tag', 'bos-prune', '--group-by', 'tags', '--keep-last', '2'], { retryLock })
    } catch { /* first prune */ }
  }
  const forgetMs = Date.now() - forgetStart

  let pruneMs = 0
  let pruneOutput = ''
  if (!dryRun) {
    const pruneStart = Date.now()
    const pruneArgs = ['prune']
    if (repackLimit) pruneArgs.push('--max-repack-size', String(repackLimit))
    if (retention.max_unused != null) pruneArgs.push('--max-unused', String(retention.max_unused))
    pruneOutput = runRestic(resticOpts, pruneArgs, { retryLock, timeoutMs: 1_200_000 })
    pruneMs = Date.now() - pruneStart

    // Record encrypted far-side receipt proving when clear-out last completed.
    const prunedAt = nowIso || new Date().toISOString()
    const receipt = JSON.stringify({
      pruned_at: prunedAt,
      engine: cfg.engine,
      kept_snapshots: keptSnapshots,
      removed_snapshots: removedSnapshots,
      wal_removed: walRemoved,
      forget_ms: forgetMs,
      prune_ms: pruneMs,
      retention,
    }) + '\n'
    const timeArgs = nowIso ? ['--time', nowIso] : []
    runRestic(
      resticOpts,
      ['backup', '--tag', 'bos-prune', '--stdin', '--stdin-filename', 'prune-receipt.json', '--json', ...timeArgs],
      { input: receipt, retryLock }
    )
  }

  return {
    event: 'bos.offsite.prune',
    engine: cfg.engine,
    dry_run: dryRun,
    before_snapshots: keptSnapshots + removedSnapshots,
    kept_snapshots: keptSnapshots,
    removed_snapshots: removedSnapshots,
    wal_removed: walRemoved,
    stale_locks_cleared: lockCheck.cleared,
    forget_ms: forgetMs,
    prune_ms: pruneMs,
    total_ms: Date.now() - startedAt,
    max_repack_size: repackLimit,
    retention,
    ...(pruneOutput ? { prune_summary: pruneOutput.trim().split('\n').slice(-4).join(' | ') } : {}),
  }
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  if (!args.config) {
    console.error('Usage: node offsite-prune.mjs --config <config.json> [--dry-run] [--max-repack-size 256M]')
    process.exit(2)
  }
  const cfg = loadConfig(args.config)
  if (cfg.missing || !cfg.target) {
    console.error(NO_TARGET_MESSAGE)
    process.exit(2)
  }
  const res = pruneOffsite(cfg, {
    dryRun: Boolean(args['dry-run']),
    maxRepackSize: args['max-repack-size'],
  })
  console.log(JSON.stringify(res, null, 2))
}

if (process.argv[1] && basename(process.argv[1]) === 'offsite-prune.mjs') {
  try {
    main()
  } catch (err) {
    console.error(err.message)
    process.exit(1)
  }
}
