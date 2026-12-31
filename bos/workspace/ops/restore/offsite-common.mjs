// origin: siso build. Shared config, client-side encryption key helpers, lock safety, and restic SFTP/S3 driver for off-server BOS backups.
// Uses restic (BSD-2-Clause): AES-256-CTR + Poly1305-AES client-side encryption before bytes leave the host,
// Rabin content-defined chunking (incremental wire transfer), native SFTP/SSH and S3-compatible targets, no vendor lock-in.
import { execFileSync, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, readFileSync, statfsSync, writeFileSync } from 'node:fs'
import { hostname } from 'node:os'
import { dirname, resolve } from 'node:path'

export const NO_TARGET_MESSAGE =
  'Your copies are on this same server — no off-server backup target is set. Configure an SFTP (SSH) or S3-compatible target so a lost server does not lose the business.'

export const WRONG_KEY_MESSAGE =
  'Cannot open the backup: the backup key is missing or wrong.'

export const UNREACHABLE_MESSAGE =
  'Cannot reach the off-server backup target.'

export const DAMAGED_MESSAGE =
  'Backup integrity check failed: one or more encrypted pieces on the far side are damaged.'

// Default keeping rules: every copy for 2 hours, hourly for 2 days, daily for 30 days, monthly for 12 months.
// All fields are overridable in config.json under "retention".
export const DEFAULT_RETENTION = {
  keep_within: '2h',
  keep_within_hourly: '2d',
  keep_within_daily: '30d',
  keep_within_monthly: '12m',
  max_repack_size: '256M',
}

export const DEFAULT_MAX_PRUNE_AGE_SEC = 3 * 24 * 3600 // 3 days

export function findResticBin() {
  for (const p of [process.env.RESTIC_BIN, '/usr/local/bin/restic', '/usr/bin/restic', '/opt/homebrew/bin/restic'].filter(Boolean)) {
    if (existsSync(p)) return p
  }
  throw new Error('restic binary not found (run: node install-restic.mjs, or set RESTIC_BIN)')
}

/** Format byte counts cleanly for owner-facing status lines. */
export function formatBytes(bytes) {
  const n = Number(bytes)
  if (!Number.isFinite(n) || n < 0) return '0 B'
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(2)} GiB`
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(1)} MiB`
  if (n >= 1024) return `${(n / 1024).toFixed(1)} KiB`
  return `${Math.round(n)} B`
}

/** Normalize target URI to restic repository syntax; refuses empty/default targets. */
export function normalizeTarget(raw) {
  const t = String(raw ?? '').trim()
  if (!t) throw new Error(NO_TARGET_MESSAGE)
  if (t.startsWith('sftp://')) {
    const u = new URL(t)
    const auth = u.username ? `${u.username}@` : ''
    const host = u.port ? `${u.hostname}:${u.port}` : u.hostname
    return `sftp:${auth}${host}:${u.pathname}`
  }
  if (t.startsWith('s3://')) {
    const rest = t.slice('s3://'.length)
    return `s3:https://${rest}`
  }
  if (t.startsWith('sftp:') || t.startsWith('s3:')) return t
  throw new Error('Unsupported off-server target. Use sftp:user@host:/path (SSH) or s3:https://endpoint/bucket/prefix (S3-compatible).')
}

/** Merge retention policy with defaults and emit restic `forget` keep flags. */
export function resolveRetention(raw = {}) {
  return { ...DEFAULT_RETENTION, ...(raw && typeof raw === 'object' ? raw : {}) }
}

export function buildRetentionArgs(retention = {}) {
  const r = resolveRetention(retention)
  const args = []
  if (r.keep_within) args.push('--keep-within', String(r.keep_within))
  if (r.keep_within_hourly) args.push('--keep-within-hourly', String(r.keep_within_hourly))
  else if (r.keep_hourly != null) args.push('--keep-hourly', String(r.keep_hourly))
  if (r.keep_within_daily) args.push('--keep-within-daily', String(r.keep_within_daily))
  else if (r.keep_daily != null) args.push('--keep-daily', String(r.keep_daily))
  if (r.keep_within_monthly) args.push('--keep-within-monthly', String(r.keep_within_monthly))
  else if (r.keep_monthly != null) args.push('--keep-monthly', String(r.keep_monthly))
  return args
}

/** Generate a 256-bit random backup key on the client server (never transmitted to the far side). */
export function generateBackupKey() {
  return `bosk1-${randomBytes(32).toString('base64url')}`
}

/** Load backup config JSON without ever logging secrets. */
export function loadConfig(configPath) {
  const full = resolve(configPath)
  if (!existsSync(full)) {
    return { missing: true, configPath: full }
  }
  const cfg = JSON.parse(readFileSync(full, 'utf8'))
  return { missing: false, configPath: full, ...cfg }
}

export function saveConfig(configPath, cfg) {
  const full = resolve(configPath)
  mkdirSync(dirname(full), { recursive: true, mode: 0o700 })
  writeFileSync(full, JSON.stringify(cfg, null, 2) + '\n', { mode: 0o600 })
  chmodSync(full, 0o600)
  return full
}

/** Parse KEY=VALUE lines from an optional 0600 credentials file (e.g. S3 access keys) without printing them. */
function loadEnvFile(filePath) {
  const out = {}
  if (!filePath || !existsSync(filePath)) return out
  for (const raw of readFileSync(filePath, 'utf8').split('\n')) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq <= 0) continue
    out[line.slice(0, eq).trim()] = line.slice(eq + 1).trim()
  }
  return out
}

/** Build restic CLI args & environment (key via RESTIC_PASSWORD_FILE or RESTIC_PASSWORD, never argv). */
export function buildResticCall({ target, keyFile, keyEnv, sftpCommand, s3EnvFile, cacheDir, limitUploadKib, limitDownloadKib }) {
  const repo = normalizeTarget(target)
  const extraArgs = ['-r', repo]
  if (sftpCommand) extraArgs.push('-o', `sftp.command=${sftpCommand}`)
  if (cacheDir) extraArgs.push('--cache-dir', cacheDir)
  if (limitUploadKib) extraArgs.push('--limit-upload', String(limitUploadKib))
  if (limitDownloadKib) extraArgs.push('--limit-download', String(limitDownloadKib))

  const env = { ...process.env, ...loadEnvFile(s3EnvFile) }
  if (keyFile) {
    const kf = resolve(keyFile)
    if (!existsSync(kf)) throw new Error(WRONG_KEY_MESSAGE)
    env.RESTIC_PASSWORD_FILE = kf
    delete env.RESTIC_PASSWORD
  } else if (keyEnv) {
    env.RESTIC_PASSWORD = keyEnv
    delete env.RESTIC_PASSWORD_FILE
  } else if (process.env.BOS_BACKUP_KEY) {
    env.RESTIC_PASSWORD = process.env.BOS_BACKUP_KEY
    delete env.RESTIC_PASSWORD_FILE
  } else {
    throw new Error(WRONG_KEY_MESSAGE)
  }

  return { bin: findResticBin(), baseArgs: extraArgs, env }
}

/** Classify restic stderr into clear owner-readable sentences without leaking keys. */
export function classifyResticError(stderrOrMsg) {
  const s = String(stderrOrMsg || '')
  if (/wrong password|no key found|incorrect password|invalid password|key is missing/i.test(s)) {
    return { code: 'WRONG_KEY', message: WRONG_KEY_MESSAGE }
  }
  if (/ciphertext verification failed|invalid data returned|hash mismatch|wrong hash|corrupt|damaged|pack .* not found|tree .* not found/i.test(s)) {
    return { code: 'DAMAGED', message: DAMAGED_MESSAGE }
  }
  if (/connection refused|no such host|i\/o timeout|network is unreachable|sftp.*failed|start sftp|unable to open config file|unexpected EOF|exit status 255|exit status 127|Broken pipe|dial tcp|Could not resolve hostname/i.test(s)) {
    return { code: 'UNREACHABLE', message: UNREACHABLE_MESSAGE }
  }
  if (/repository is already locked/i.test(s)) {
    return { code: 'LOCKED', message: 'Off-server backup repository is locked by another operation.' }
  }
  return { code: 'RESTIC_ERROR', message: 'Off-server backup command failed.' }
}

/** Execute restic synchronously with retry-lock (default 6m so minute backups wait for prune) and sanitized errors. */
export function runRestic(opts, args, { input, timeoutMs = 600_000, retryLock = '6m', noLock = false } = {}) {
  const { bin, baseArgs, env } = buildResticCall(opts)
  const lockArgs = noLock ? ['--no-lock'] : retryLock ? ['--retry-lock', String(retryLock)] : []
  try {
    return execFileSync(bin, [...baseArgs, ...lockArgs, ...args], {
      env,
      input,
      encoding: 'utf8',
      maxBuffer: 64 << 20,
      timeout: timeoutMs,
      stdio: [input !== undefined ? 'pipe' : 'ignore', 'pipe', 'pipe'],
    })
  } catch (err) {
    const raw = `${err.stderr || ''}\n${err.stdout || ''}\n${err.message || ''}`
    const classified = classifyResticError(raw)
    const wrapped = new Error(`${classified.message} (${classified.code})`)
    wrapped.code = classified.code
    wrapped.detail = String(err.stderr || err.message || '').trim()
    throw wrapped
  }
}

/** Spawn restic for streaming stdin/stdout pipelines (basebackup tar stream, prune, or restore stream). */
export function spawnRestic(opts, args, stdio = ['pipe', 'pipe', 'pipe'], { retryLock = '6m', noLock = false } = {}) {
  const { bin, baseArgs, env } = buildResticCall(opts)
  const lockArgs = noLock ? ['--no-lock'] : retryLock ? ['--retry-lock', String(retryLock)] : []
  return spawn(bin, [...baseArgs, ...lockArgs, ...args], { env, stdio })
}

function isPidAlive(pid) {
  const n = Number(pid)
  if (!Number.isInteger(n) || n <= 0) return false
  try {
    process.kill(n, 0)
    return true
  } catch (err) {
    return err.code === 'EPERM'
  }
}

/** Inspect every lock file in the repository without taking a lock. */
export function inspectRepoLocks(opts, { nowMs = Date.now(), remoteStaleAgeMs = 30 * 60 * 1000 } = {}) {
  const rawIds = runRestic(opts, ['list', 'locks'], { noLock: true, timeoutMs: 30_000 })
  const ids = rawIds.split('\n').map((s) => s.trim()).filter(Boolean)
  const localHost = hostname()
  const locks = []
  for (const id of ids) {
    try {
      const raw = runRestic(opts, ['cat', 'lock', id], { noLock: true, timeoutMs: 30_000 })
      const info = JSON.parse(raw)
      const sameHost = info.hostname === localHost
      const ownerAlive = sameHost ? isPidAlive(info.pid) : null
      const ageMs = Math.max(0, nowMs - Date.parse(info.time || 0))
      const stale = sameHost ? !ownerAlive : ageMs > remoteStaleAgeMs
      locks.push({
        id,
        exclusive: Boolean(info.exclusive),
        hostname: info.hostname || null,
        pid: info.pid ?? null,
        time: info.time || null,
        age_sec: Math.round(ageMs / 1000),
        same_host: sameHost,
        owner_alive: ownerAlive,
        stale,
      })
    } catch {
      // Lock may have been released concurrently between list and cat.
    }
  }
  return locks
}

/**
 * Clear stale repository locks ONLY when their owner is confirmed gone:
 * - Same host: only if the lock's PID no longer exists (ESRCH). Active local locks are NEVER touched.
 * - Another host: only if older than 30 minutes (restic refreshes active locks every 5 minutes).
 */
export function clearStaleLocksIfOwnerGone(opts) {
  const before = inspectRepoLocks(opts)
  if (!before.length) return { cleared: 0, active: 0, locks: [] }

  const staleLocks = before.filter((l) => l.stale)
  const activeLocks = before.filter((l) => !l.stale)
  if (!staleLocks.length) {
    return { cleared: 0, active: activeLocks.length, locks: before }
  }

  // `restic unlock` (WITHOUT --remove-all) removes only dead-PID local locks or locks >30m old,
  // leaving any live lock untouched.
  runRestic(opts, ['unlock'], { noLock: true, timeoutMs: 30_000 })
  const after = inspectRepoLocks(opts)
  const afterIds = new Set(after.map((l) => l.id))
  const clearedIds = staleLocks.filter((l) => !afterIds.has(l.id)).map((l) => l.id)
  return {
    cleared: clearedIds.length,
    cleared_ids: clearedIds,
    active: after.filter((l) => !l.stale).length,
    remaining_locks: after,
  }
}

/** Parse sftp:<user@host>:<path> into { dest, path } or null if not an SFTP target. */
export function parseSftpTarget(target) {
  const norm = normalizeTarget(target)
  if (!norm.startsWith('sftp:')) return null
  const rest = norm.slice('sftp:'.length)
  const colon = rest.indexOf(':')
  if (colon <= 0) return null
  return { dest: rest.slice(0, colon), path: rest.slice(colon + 1) }
}

/**
 * Query far-side filesystem capacity where the target can report it:
 * - SFTP over loopback/custom local sftp_command (where path exists locally): reads statfsSync directly.
 * - SFTP over SSH: queries `ssh -o BatchMode=yes -o ConnectTimeout=5 <dest> df -Pk -- <path>` (fails silently if SFTP-only).
 * - S3-compatible targets: returns null (buckets do not expose a fixed disk capacity).
 */
export function queryFarSideDiskSpace(cfg) {
  if (!cfg || !cfg.target) return null
  const parsed = parseSftpTarget(cfg.target)
  if (!parsed || !parsed.path) return null

  // Local/loopback SFTP target (e.g. custom sftp_command wrapper pointing at a local path).
  if (cfg.sftp_command && existsSync(parsed.path)) {
    try {
      const st = statfsSync(parsed.path)
      const total = Number(st.blocks) * Number(st.bsize)
      const avail = Number(st.bavail) * Number(st.bsize)
      const used = Math.max(0, total - Number(st.bfree) * Number(st.bsize))
      const usedPct = total > 0 ? Math.round((used / total) * 100) : 0
      return { total_bytes: total, used_bytes: used, avail_bytes: avail, used_pct: usedPct, source: 'local-statfs' }
    } catch {
      return null
    }
  }

  // Standard SSH SFTP target: ask far host's `df -Pk` if SSH shell is allowed.
  try {
    const out = execFileSync(
      'ssh',
      ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=5', parsed.dest, 'df', '-Pk', '--', parsed.path],
      { encoding: 'utf8', timeout: 8_000, stdio: ['ignore', 'pipe', 'ignore'] }
    )
    const lines = out.trim().split('\n').filter(Boolean)
    const dataLine = lines.at(-1)
    if (!dataLine) return null
    const cols = dataLine.trim().split(/\s+/)
    // POSIX df -Pk columns: Filesystem 1024-blocks Used Available Capacity Mounted-on
    if (cols.length < 5) return null
    const total = Number(cols[1]) * 1024
    const used = Number(cols[2]) * 1024
    const avail = Number(cols[3]) * 1024
    const usedPct = Number(String(cols[4]).replace('%', ''))
    if (!Number.isFinite(total) || total <= 0) return null
    return {
      total_bytes: total,
      used_bytes: used,
      avail_bytes: avail,
      used_pct: Number.isFinite(usedPct) ? usedPct : Math.round((used / total) * 100),
      source: 'ssh-df',
    }
  } catch {
    // SFTP-only server without SSH shell access — gracefully omit disk %.
    return null
  }
}
