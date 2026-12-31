#!/usr/bin/env node
// origin: siso build. Far-side backup health check for Agency OS.
// Answers "when did the last copy arrive over there, does it open, how full is the far side, and did clear-out run?"
// by reading the FAR side directly.
// With `--write <file>`, atomically writes a sanitized mode-0644 status file containing only
// health, time and the retention window (never target address, path, bucket, or key — error text included),
// on both success and failure, so the internet-facing app can read it via `readOffsiteStatus()`
// without ever touching the backup config, backup key, or far side.
//
// Usage:
//   node offsite-status.mjs [--config <config.json>] [--write <status.json>] [--max-age-sec 300]
//     [--max-prune-age-sec 259200] [--check-data] [--json]
import { randomBytes } from 'node:crypto'
import { chmodSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { parseArgs } from './common.mjs'
import {
  DEFAULT_MAX_PRUNE_AGE_SEC,
  NO_TARGET_MESSAGE,
  formatBytes,
  loadConfig,
  buildRetentionArgs,
  queryFarSideDiskSpace,
  runRestic,
} from './offsite-common.mjs'
import { formatAge, readOffsiteStatus } from './read-offsite-status.mjs'

export { readOffsiteStatus }

export const DEFAULT_STATUS_FILE = '/var/lib/bos-backup/status.json'

const SAFE_ERROR_LINES = {
  NO_TARGET: NO_TARGET_MESSAGE,
  WRONG_KEY: 'Cannot open the backup: the backup key is missing or wrong.',
  UNREACHABLE: 'Cannot reach the off-server backup target.',
  DAMAGED: 'Backup integrity check failed: one or more encrypted pieces on the far side are damaged.',
  LOCKED: 'Off-server backup repository is locked by another operation.',
  RESTIC_ERROR: 'Off-server backup check failed.',
  ERROR: 'Off-server backup check failed.',
}

function extractForbiddenTokens(values) {
  const out = new Set()
  for (const v of values) {
    if (!v || typeof v !== 'string') continue
    out.add(v)
    for (const part of v.split(/[:/@?&=,\s]+/)) {
      if (part.length >= 4 && !/^(sftp|https?|ssh|local|backup|backups|data|var|etc|srv|tmp)$/i.test(part)) {
        out.add(part)
      }
    }
  }
  return [...out]
}

/**
 * Strip any accidental URI, filesystem path, host/user token, or configured secret from a status line
 * before writing it to the world-readable app status file.
 */
export function sanitizePublicLine(line, code, forbiddenTokens = []) {
  const s = String(line || '').trim()
  if (!s) return SAFE_ERROR_LINES[code] || 'Off-server backup check failed.'
  if (code === 'RESTIC_ERROR' || code === 'ERROR') {
    return SAFE_ERROR_LINES[code]
  }
  const tokens = extractForbiddenTokens(forbiddenTokens)
  const hasForbidden = tokens.some((tok) => s.includes(tok))
  const hasUrlOrPath = /\b(sftp|s3|https?|ssh):\/\/|\bsftp:|\bs3:|\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+|bosk1-[A-Za-z0-9_-]+/i.test(s)
  if (hasForbidden || hasUrlOrPath) {
    return SAFE_ERROR_LINES[code] || 'Off-server backup check failed.'
  }
  return s
}

/** Build the exact 4-field public payload for the app status file (nothing else). */
export function toPublicStatusPayload(res, { nowMs = Date.now(), forbiddenTokens = [] } = {}) {
  const code = String(res?.code || (res?.ok ? 'OK' : 'ERROR'))
  return {
    ok: Boolean(res?.ok),
    code,
    line: sanitizePublicLine(res?.line, code, forbiddenTokens),
    checkedAt: new Date(nowMs).toISOString(),
  }
}

/** Atomically write `{ ok, code, line, checkedAt }` (temp file in same dir, chmod 0644, rename). */
export function writePublicStatusFile(filePath, payload) {
  const full = resolve(filePath)
  const dir = dirname(full)
  mkdirSync(dir, { recursive: true, mode: 0o755 })
  try { chmodSync(dir, 0o755) } catch { /* ignore if non-owner dir like /tmp */ }
  const tmp = join(dir, `.${basename(full)}.tmp-${process.pid}-${randomBytes(6).toString('hex')}`)
  const body = JSON.stringify(
    {
      ok: Boolean(payload.ok),
      code: String(payload.code),
      line: String(payload.line),
      checkedAt: String(payload.checkedAt),
      ...(/^[1-9]\d{0,4}[hdmy]$/.test(payload.retention) ? { retention: payload.retention } : {}),
    },
    null,
    2
  ) + '\n'
  try {
    writeFileSync(tmp, body, { mode: 0o644, flag: 'wx' })
    chmodSync(tmp, 0o644)
    renameSync(tmp, full)
  } catch (err) {
    try { rmSync(tmp, { force: true }) } catch { /* ignore */ }
    throw err
  }
  return full
}

export function checkOffsiteStatus({
  configPath,
  maxAgeSec = 300,
  maxPruneAgeSec = DEFAULT_MAX_PRUNE_AGE_SEC,
  checkData = false,
  nowMs = Date.now(),
}) {
  if (!configPath) {
    return { ok: false, code: 'NO_TARGET', line: NO_TARGET_MESSAGE }
  }
  let cfg
  try {
    cfg = loadConfig(configPath)
  } catch {
    return { ok: false, code: 'ERROR', line: 'Off-server backup configuration could not be read.' }
  }
  if (cfg.missing || !cfg.target) {
    return { ok: false, code: 'NO_TARGET', line: NO_TARGET_MESSAGE }
  }

  const resticOpts = {
    target: cfg.target,
    keyFile: cfg.key_file,
    sftpCommand: cfg.sftp_command,
    s3EnvFile: cfg.s3_env_file,
    cacheDir: cfg.cache_dir,
  }

  try {
    // 1. Read snapshots directly from the far side without taking a lock (so status never blocks behind prune).
    const rawSnaps = runRestic(resticOpts, ['snapshots', '--json'], { noLock: true, timeoutMs: 30_000 })
    const allSnaps = JSON.parse(rawSnaps || '[]')
    const relevantTags = cfg.engine === 'postgres' ? new Set(['bos-pg-base', 'bos-pg-wal']) : new Set(['bos-sqlite'])
    const snaps = allSnaps
      .filter((s) => Array.isArray(s.tags) && s.tags.some((t) => relevantTags.has(t)))
      .sort((a, b) => Date.parse(a.time) - Date.parse(b.time))

    if (!snaps.length) {
      return {
        ok: false,
        code: 'NO_SNAPSHOTS',
        target: cfg.target,
        line: 'Off-server target is reachable, but no backup copy has arrived there yet.',
      }
    }

    const latest = snaps.at(-1)
    const oldest = snaps[0]
    const arrivedMs = Date.parse(latest.time)
    const oldestMs = Date.parse(oldest.time)
    const ageSec = Math.max(0, Math.round((nowMs - arrivedMs) / 1000))

    // 2. Prove the latest snapshot opens and decrypts cleanly on the far side (reads its encrypted tree).
    const lsOut = runRestic(resticOpts, ['ls', '--json', latest.id], { noLock: true, timeoutMs: 30_000 })
    const entries = lsOut.split('\n').filter((l) => l.trim().startsWith('{')).length
    if (entries < 2) {
      return {
        ok: false,
        code: 'EMPTY_SNAPSHOT',
        target: cfg.target,
        snapshot_id: latest.short_id || latest.id,
        arrived_at: latest.time,
        age_sec: ageSec,
        line: `Last off-server copy (${latest.short_id || latest.id}) opened empty.`,
      }
    }

    // 3. Optional full encrypted piece integrity check on the far side.
    if (checkData) {
      runRestic(resticOpts, ['check', '--read-data-subset=1/1'], { timeoutMs: 300_000 })
    }

    // 4. Far-side fullness: raw encrypted repo bytes + disk space (where the target can report it).
    let farRepoBytes = null
    try {
      const statsRaw = runRestic(resticOpts, ['stats', '--mode', 'raw-data', '--json'], { noLock: true, timeoutMs: 30_000 })
      const statsObj = JSON.parse(statsRaw || '{}')
      if (Number.isFinite(statsObj.total_size)) farRepoBytes = statsObj.total_size
    } catch { /* non-fatal */ }

    const farDisk = queryFarSideDiskSpace(cfg)
    const fullnessText =
      farRepoBytes != null
        ? farDisk
          ? `Far side: ${formatBytes(farRepoBytes)} in backups (disk ${farDisk.used_pct}% full, ${formatBytes(farDisk.avail_bytes)} free)`
          : `Far side: ${formatBytes(farRepoBytes)} in backups`
        : farDisk
          ? `Far side disk ${farDisk.used_pct}% full (${formatBytes(farDisk.avail_bytes)} free)`
          : null

    // 5. Clear-out (forget + prune) freshness from encrypted far-side `bos-prune` receipt.
    const pruneSnaps = allSnaps
      .filter((s) => Array.isArray(s.tags) && s.tags.includes('bos-prune'))
      .sort((a, b) => Date.parse(a.time) - Date.parse(b.time))
    const latestPrune = pruneSnaps.at(-1) || null
    const lastPruneAt = latestPrune ? latestPrune.time : null
    const pruneAgeSec = latestPrune ? Math.max(0, Math.round((nowMs - Date.parse(latestPrune.time)) / 1000)) : null
    const repoSpanSec = Math.max(0, Math.round(Math.max(nowMs - oldestMs, arrivedMs - oldestMs) / 1000))

    const base = {
      target: cfg.target,
      engine: cfg.engine,
      snapshot_id: latest.short_id || latest.id,
      snapshots_count: snaps.length,
      arrived_at: latest.time,
      age_sec: ageSec,
      max_age_sec: maxAgeSec,
      opens: true,
      far_repo_bytes: farRepoBytes,
      far_disk: farDisk,
      last_prune_at: lastPruneAt,
      prune_age_sec: pruneAgeSec,
      max_prune_age_sec: maxPruneAgeSec,
    }

    if (ageSec > maxAgeSec) {
      return {
        ok: false,
        code: 'STALE',
        ...base,
        line: `Last off-server copy arrived ${formatAge(ageSec)} ago (${latest.time}), over the ${formatAge(maxAgeSec)} limit.`,
      }
    }

    if (pruneAgeSec !== null && pruneAgeSec > maxPruneAgeSec) {
      return {
        ok: false,
        code: 'PRUNE_OVERDUE',
        ...base,
        line: `Last backup clear-out ran ${formatAge(pruneAgeSec)} ago (${lastPruneAt}), over the ${formatAge(maxPruneAgeSec)} limit.${fullnessText ? ` ${fullnessText}.` : ''}`,
      }
    }
    if (pruneAgeSec === null && repoSpanSec > maxPruneAgeSec) {
      return {
        ok: false,
        code: 'PRUNE_OVERDUE',
        ...base,
        line: `No backup clear-out has ever run (copies span ${formatAge(repoSpanSec)}, over the ${formatAge(maxPruneAgeSec)} limit).${fullnessText ? ` ${fullnessText}.` : ''}`,
      }
    }

    if (farDisk && farDisk.used_pct >= 95) {
      return {
        ok: false,
        code: 'DISK_FULL',
        ...base,
        line: `Off-server backup target is ${farDisk.used_pct}% full (${formatBytes(farDisk.avail_bytes)} free) — clear space or expand the target.`,
      }
    }

    const pruneText = pruneAgeSec !== null ? `last clear-out ${formatAge(pruneAgeSec)} ago` : 'clear-out scheduled daily'
    const tail = fullnessText ? ` ${fullnessText}; ${pruneText}.` : ` Clear-out: ${pruneText}.`

    return {
      ok: true,
      code: 'OK',
      ...base,
      line: `Last off-server copy arrived ${formatAge(ageSec)} ago (${latest.time}) and opens cleanly.${tail}`,
    }
  } catch (err) {
    const code = err.code || 'ERROR'
    return {
      ok: false,
      code,
      target: cfg.target,
      line: sanitizePublicLine(err.message, code, [cfg.target, cfg.key_file, cfg.data_dir, cfg.sftp_command]),
    }
  }
}

// Publish only a duration. Count-based policies have no fixed expiry.
export function longestRetention(retention) {
  const args = buildRetentionArgs(retention)
  const hours = { h: 1, d: 24, m: 730, y: 8760 }
  let longest = 0, window
  for (let i = 0; i < args.length; i += 2) {
    const match = /^([1-9]\d{0,4})([hdmy])$/.exec(args[i + 1])
    if (!args[i].startsWith('--keep-within') || !match) return
    const count = Number(match[1]) * hours[match[2]]
    if (count > longest) { longest = count; window = match[0] }
  }
  return window
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  const nowMs = args['now-ms'] ? Number(args['now-ms']) : Date.now()
  const res = checkOffsiteStatus({
    configPath: args.config,
    maxAgeSec: Number(args['max-age-sec'] ?? 300),
    maxPruneAgeSec: Number(args['max-prune-age-sec'] ?? DEFAULT_MAX_PRUNE_AGE_SEC),
    checkData: Boolean(args['check-data']),
    nowMs,
  })
  if (args.write) {
    const forbidden = [args.config, res.target].filter(Boolean)
    const payload = toPublicStatusPayload(res, { nowMs, forbiddenTokens: forbidden })
    if (args.config && res.ok) payload.retention = longestRetention(loadConfig(args.config).retention)
    writePublicStatusFile(args.write, payload)
  }
  if (args.json) {
    console.log(JSON.stringify(res, null, 2))
  } else {
    console.log(res.line)
  }
  process.exit(res.ok ? 0 : 1)
}

if (process.argv[1] && basename(process.argv[1]) === 'offsite-status.mjs') {
  main()
}
