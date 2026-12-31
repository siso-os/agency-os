// origin: siso build. Zero-dependency, read-only off-server backup status reader for the Agency OS web app.
// Never touches /etc/bos-backup, backup keys, restic, child processes, or the far side.
// Reads ONLY the atomic mode-0644 status file written by the root/backup-user health timer.
import { existsSync, readFileSync } from 'node:fs'

export const NO_TARGET_MESSAGE =
  'Your copies are on this same server — no off-server backup target is set. Configure an SFTP (SSH) or S3-compatible target so a lost server does not lose the business.'

export const STATUS_UNREADABLE_MESSAGE =
  'Backup status file is unreadable or incomplete.'

export function formatAge(sec) {
  if (sec < 60) return `${Math.round(sec)}s`
  if (sec < 3600) {
    const m = Math.floor(sec / 60)
    const s = Math.round(sec % 60)
    return s ? `${m}m ${s}s` : `${m}m`
  }
  if (sec < 86_400) {
    const h = Math.floor(sec / 3600)
    const m = Math.floor((sec % 3600) / 60)
    return m ? `${h}h ${m}m` : `${h}h`
  }
  const d = Math.floor(sec / 86_400)
  const h = Math.floor((sec % 86_400) / 3600)
  return h ? `${d}d ${h}h` : `${d}d`
}

/**
 * Read the sanitized off-server backup status JSON file written by `offsite-status.mjs --write <file>`.
 * - No file set or missing file -> { ok: false, code: 'NO_TARGET', line: NO_TARGET_MESSAGE, checkedAt: null }
 * - Unreadable, truncated, or malformed JSON -> { ok: false, code: 'STATUS_UNREADABLE', ... } (never ok)
 * - checkedAt older than maxAgeSec (default 900s = 15m) -> { ok: false, code: 'CHECK_STOPPED', line: 'The backup check itself stopped <age> ago.', checkedAt }
 * - Otherwise -> { ok, code, line, checkedAt }
 */
export function readOffsiteStatus(file, { maxAgeSec = 900, nowMs = Date.now() } = {}) {
  const path = typeof file === 'string' ? file.trim() : ''
  if (!path || !existsSync(path)) {
    return { ok: false, code: 'NO_TARGET', line: NO_TARGET_MESSAGE, checkedAt: null }
  }

  let parsed
  try {
    const raw = readFileSync(path, 'utf8')
    if (!raw || !raw.trim()) {
      return { ok: false, code: 'STATUS_UNREADABLE', line: STATUS_UNREADABLE_MESSAGE, checkedAt: null }
    }
    parsed = JSON.parse(raw)
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      return { ok: false, code: 'NO_TARGET', line: NO_TARGET_MESSAGE, checkedAt: null }
    }
    return { ok: false, code: 'STATUS_UNREADABLE', line: STATUS_UNREADABLE_MESSAGE, checkedAt: null }
  }

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    Array.isArray(parsed) ||
    typeof parsed.ok !== 'boolean' ||
    typeof parsed.code !== 'string' ||
    !parsed.code.trim() ||
    typeof parsed.line !== 'string' ||
    !parsed.line.trim() ||
    typeof parsed.checkedAt !== 'string' ||
    !parsed.checkedAt.trim()
  ) {
    return { ok: false, code: 'STATUS_UNREADABLE', line: STATUS_UNREADABLE_MESSAGE, checkedAt: null }
  }

  const checkedMs = Date.parse(parsed.checkedAt)
  if (!Number.isFinite(checkedMs)) {
    return { ok: false, code: 'STATUS_UNREADABLE', line: STATUS_UNREADABLE_MESSAGE, checkedAt: null }
  }

  const ageSec = Math.max(0, Math.round((nowMs - checkedMs) / 1000))
  if (ageSec > maxAgeSec) {
    return {
      ok: false,
      code: 'CHECK_STOPPED',
      line: `The backup check itself stopped ${formatAge(ageSec)} ago.`,
      checkedAt: parsed.checkedAt,
    }
  }

  return {
    ...recovery(path, nowMs),
    ...(typeof parsed.retention === 'string' && /^[1-9]\d{0,4}[hdmy]$/.test(parsed.retention) ? { retention: parsed.retention } : {}),
    ok: parsed.ok,
    code: parsed.code,
    line: parsed.line,
    checkedAt: parsed.checkedAt,
  }
}

// A successful freshness check alone is never evidence of a restore.
function recovery(path, now) {
  const file = path + '.restore'
  if (!existsSync(file)) return {}
  try {
    const proof = JSON.parse(readFileSync(file, 'utf8')), at = Date.parse(proof.checkedAt)
    if (proof.ok === true && proof.code === 'OK' && at > 0 && at <= now && now - at <= 93_600_000) return { restored: at }
  } catch { /* a partial receipt is not proof */ }
  return { restored: 0 }
}
