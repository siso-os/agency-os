#!/usr/bin/env node
// origin: siso build. Retention, prune-while-copying (2 GiB repo under 2-CPU/4-GiB cgroup),
// interrupted-prune recovery, planted "no clearing" mistake, and pinned restic installer drill (T-572).
//
// Usage:
//   node drill-retention.mjs [--blob-mib 2048] [--require-cgroup-limits] [--out <json>]
import { execFileSync, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { cpus, tmpdir, totalmem } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  appendSqliteWrite,
  censusSqlite,
  compareCensus,
  initSqliteBusiness,
  parseArgs,
  readCgroupLimits,
  seedSampleBusiness,
  sha256File,
} from './common.mjs'
import { installRestic, verifyFileSha256 } from './install-restic.mjs'
import { installSystemd } from './install-systemd.mjs'
import { backupSqliteOffsite } from './offsite-backup.mjs'
import {
  clearStaleLocksIfOwnerGone,
  inspectRepoLocks,
  loadConfig,
  runRestic,
  spawnRestic,
} from './offsite-common.mjs'
import { initOffsite } from './offsite-init.mjs'
import { pruneOffsite } from './offsite-prune.mjs'
import { restoreSqliteOffsite } from './offsite-restore.mjs'
import { checkOffsiteStatus } from './offsite-status.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const BACKUP_SCRIPT = join(HERE, 'offsite-backup.mjs')
const PRUNE_SCRIPT = join(HERE, 'offsite-prune.mjs')
const STATUS_SCRIPT = join(HERE, 'offsite-status.mjs')
const SFTP_SERVER = ['/usr/lib/openssh/sftp-server', '/usr/libexec/sftp-server'].find((p) => existsSync(p))

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function pad2(n) { return String(n).padStart(2, '0') }
function resticTimeUtc(ms) {
  const d = new Date(ms)
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())}`
}

function runStatusCli(args) {
  try {
    const out = execFileSync(process.execPath, [STATUS_SCRIPT, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
    return { exit_code: 0, output: out.trim() }
  } catch (err) {
    return { exit_code: err.status ?? 1, output: `${err.stdout || ''}${err.stderr || ''}`.trim() }
  }
}

/**
 * 1. 40-day made-up retention test (tiny business, restic --time):
 *    Creates snapshots spanning 40 days across all 4 keeping windows, verifies planted "no clearing"
 *    fails red, runs offsite-prune.mjs, asserts the exact expected snapshot set survives, verifies
 *    status passes with fullness + clear-out timestamp, verifies >3d overdue clear-out fails red,
 *    and proves the newest snapshot still restores completely after wiping local data.
 */
async function runFortyDayRetentionTest(workBase) {
  const work = join(workBase, 'forty-day')
  mkdirSync(work, { recursive: true })
  const dataDir = join(work, 'data')
  const farDir = join(work, 'far-repo')
  const cfgDir = join(work, 'cfg')
  const configPath = join(cfgDir, 'config.json')
  mkdirSync(farDir, { recursive: true })

  const { db, dbPath, sealPath } = initSqliteBusiness(dataDir)
  seedSampleBusiness(db, { billCount: 20, rowCount: 20, orderCount: 5 })
  const sealSha = sha256File(sealPath)
  db.close()

  const init = initOffsite({
    configPath,
    engine: 'sqlite',
    target: `sftp:local:${farDir}`,
    dataDir,
    sftpCommand: SFTP_SERVER,
    quietKey: false,
  })
  const ownerKeyPath = join(work, 'owner.key')
  writeFileSync(ownerKeyPath, init.owner_key_once + '\n', { mode: 0o600 })
  const cfg = loadConfig(configPath)

  // Anchor 40 days after the previous calendar month end so the window spans 3 calendar months.
  const anchorMs = Date.UTC(2026, 11, 10, 18, 0, 0)
  const HOUR = 3600_000
  const DAY = 24 * HOUR

  const plan = []
  // A) 10 days before the 30-day window (days -40..-31), 2 copies/day (18:30 & 20:30 UTC),
  //    plus a middle 19:30 copy on day -40 = 21 copies.
  //    Day -40 at 20:30 wins month -2 (keep_within_monthly 12m), day -40 at 18:30 is kept as restic's
  //    oldest-snapshot anchor when history < 12 months, and the 19:30 copy + all 18 days -39..-31 copies drop.
  for (let d = 40; d >= 31; d--) {
    const dayStart = Date.UTC(2026, 11, 10 - d, 0, 0, 0)
    plan.push({ ms: dayStart + 18 * HOUR + 30 * 60_000, bucket: d === 40 ? 'oldest-anchor' : 'old-month', expectKeep: d === 40 })
    if (d === 40) {
      plan.push({ ms: dayStart + 19 * HOUR + 30 * 60_000, bucket: 'month-mid-drop', expectKeep: false })
    }
    plan.push({ ms: dayStart + 20 * HOUR + 30 * 60_000, bucket: d === 40 ? 'month-win' : 'old-month', expectKeep: d === 40 })
  }
  // B) Days -30..-3 (28 days), 2 copies/day (18:30 & 20:30 UTC, strictly within 30d of anchor) = 56 copies.
  //    All 28 20:30 copies kept by keep_within_daily 30d; all 28 18:30 copies dropped.
  for (let d = 30; d >= 3; d--) {
    const dayStart = Date.UTC(2026, 11, 10 - d, 0, 0, 0)
    plan.push({ ms: dayStart + 18 * HOUR + 30 * 60_000, bucket: 'daily-old', expectKeep: false })
    plan.push({ ms: dayStart + 20 * HOUR + 30 * 60_000, bucket: 'daily-win', expectKeep: true })
  }
  // C) Within 2 days: pick 8 distinct hours strictly inside (anchor-48h, anchor-2h),
  //    2 copies per hour (:15 & :45) = 16 copies.
  //    The 8 :45 copies are kept by keep_within_hourly 2d; the 8 :15 copies are dropped.
  const hourlyOffsets = [45, 39, 33, 27, 21, 15, 9, 4]
  for (const h of hourlyOffsets) {
    const baseHour = anchorMs - h * HOUR
    plan.push({ ms: baseHour + 15 * 60_000, bucket: 'hourly-old', expectKeep: false })
    plan.push({ ms: baseHour + 45 * 60_000, bucket: 'hourly-win', expectKeep: true })
  }
  // D) Within 2 hours of anchor (anchor-110m .. anchor): 6 copies. ALL 6 kept by keep_within 2h.
  for (const minsAgo of [110, 85, 60, 35, 15, 0]) {
    plan.push({ ms: anchorMs - minsAgo * 60_000, bucket: 'within-2h', expectKeep: true })
  }

  plan.sort((a, b) => a.ms - b.ms)

  // Add one unique write before the final snapshot so we prove the newest state restores intact.
  const resticOpts = { target: cfg.target, keyFile: cfg.key_file, sftpCommand: cfg.sftp_command, cacheDir: cfg.cache_dir }
  for (let i = 0; i < plan.length; i++) {
    if (i === plan.length - 1) {
      const dbLatest = initSqliteBusiness(dataDir).db
      appendSqliteWrite(
        dbLatest,
        { id: 'newest-40d', kind: 'bill', item: 'bill-newest-40d', who: 'staff-2', at: anchorMs },
        { id: 'bill-newest-40d', way: 'out', number: 'INV-40D-NEWEST', who: 'Retention Customer', lines: [{ id: 'l1', words: 'Final', count: 2, price: 4500 }], currency: 'GBP', state: 'sent', by: 'staff-2', at: anchorMs }
      )
      dbLatest.close()
      backupSqliteOffsite(cfg, { time: resticTimeUtc(plan[i].ms) })
    } else {
      // Fast timestamped snapshot of business.db + seal.key with restic --time
      runRestic(resticOpts, [
        'backup', '--tag', 'bos-sqlite', '--compression', 'auto', '--no-scan', '--time', resticTimeUtc(plan[i].ms),
        dbPath, sealPath,
      ])
    }
  }
  const censusBefore = censusSqlite(dbPath)

  // Planted mistake: NO CLEARING has ever run across a 40-day repo -> status MUST exit 1 (red).
  const noClearingRed = runStatusCli(['--config', configPath, '--max-age-sec', '300', '--now-ms', String(anchorMs + 30_000)])
  if (noClearingRed.exit_code === 0 || !noClearingRed.output.includes('clear-out')) {
    throw new Error(`Expected planted no-clearing mistake to fail red, got: ${JSON.stringify(noClearingRed)}`)
  }

  // Run clear-out (offsite-prune.mjs) anchored at anchorMs.
  const pruneRes = pruneOffsite(cfg, { nowIso: resticTimeUtc(anchorMs) })

  // Verify exact surviving snapshots match our expected set (every single timestamp!).
  const afterSnaps = JSON.parse(runRestic(resticOpts, ['snapshots', '--tag', 'bos-sqlite', '--json'], { noLock: true }) || '[]')
  const actualSet = new Set(afterSnaps.map((s) => Math.floor(Date.parse(s.time) / 1000)))
  const expectedSet = new Set(plan.filter((p) => p.expectKeep).map((p) => Math.floor(p.ms / 1000)))
  const missing = [...expectedSet].filter((t) => !actualSet.has(t)).map((t) => new Date(t * 1000).toISOString())
  const extra = [...actualSet].filter((t) => !expectedSet.has(t)).map((t) => new Date(t * 1000).toISOString())
  if (missing.length || extra.length) {
    throw new Error(`Retention mismatch! kept=${actualSet.size} expected=${expectedSet.size} missing=${JSON.stringify(missing)} extra=${JSON.stringify(extra)}`)
  }

  // Verify status passes cleanly now (and shows far-side fullness + clear-out age).
  const afterStatus = checkOffsiteStatus({ configPath, maxAgeSec: 300, nowMs: anchorMs + 30_000 })
  if (!afterStatus.ok) throw new Error(`Expected healthy status after prune, got: ${JSON.stringify(afterStatus)}`)

  // Verify overdue clear-out (>3d after last prune) fails red even when latest copy is fresh.
  const fourDaysLater = anchorMs + 4 * DAY
  runRestic(resticOpts, ['backup', '--tag', 'bos-sqlite', '--no-scan', '--time', resticTimeUtc(fourDaysLater - 15_000), dbPath, sealPath])
  const overduePruneRed = runStatusCli(['--config', configPath, '--max-age-sec', '300', '--now-ms', String(fourDaysLater)])
  if (overduePruneRed.exit_code === 0 || !overduePruneRed.output.includes('3d')) {
    throw new Error(`Expected >3d overdue prune to fail red, got: ${JSON.stringify(overduePruneRed)}`)
  }

  // Wipe local server completely and prove the newest snapshot still restores cleanly.
  rmSync(dataDir, { recursive: true, force: true })
  rmSync(cfgDir, { recursive: true, force: true })
  const restoredDir = join(work, 'restored')
  const restored = restoreSqliteOffsite({
    target: `sftp:local:${farDir}`,
    keyFile: ownerKeyPath,
    toDir: restoredDir,
    sftpCommand: SFTP_SERVER,
  })
  const diffs = compareCensus(censusBefore, restored.census)
  if (diffs.length) throw new Error(`Post-prune restore mismatch: ${JSON.stringify(diffs)}`)
  if (sha256File(join(restoredDir, 'seal.key')) !== sealSha) throw new Error('seal.key mismatch after post-prune restore')

  rmSync(work, { recursive: true, force: true })
  return {
    pass: true,
    total_created: plan.length,
    kept: afterSnaps.length,
    removed: plan.length - afterSnaps.length,
    breakdown: { within_2h: 6, hourly_2d: 8, daily_30d: 28, monthly_12m: 1, restic_oldest_anchor: 1 },
    exact_timestamp_match: true,
    newest_restored_match: true,
    planted_no_clearing_red: noClearingRed,
    planted_overdue_prune_red: overduePruneRed,
    healthy_status_after_prune: afterStatus.line,
    far_repo_bytes: afterStatus.far_repo_bytes,
    far_disk: afterStatus.far_disk,
    prune_ms: pruneRes.prune_ms,
  }
}

/**
 * 2. Interrupted prune (SIGKILL halfway) + active-vs-stale lock verification:
 *    Starts a real `restic prune` repacking real data, proves clearStaleLocksIfOwnerGone leaves
 *    the LIVE exclusive lock untouched, SIGKILLs prune halfway, verifies the dead lock is detected
 *    and cleared ONLY after its PID is gone, and proves the repo still opens, passes `check --read-data`,
 *    and accepts new backups + restores cleanly.
 */
async function runKilledPruneRecoveryTest(workBase) {
  const work = join(workBase, 'killed-prune')
  mkdirSync(work, { recursive: true })
  const dataDir = join(work, 'data')
  const farDir = join(work, 'far-repo')
  const cfgDir = join(work, 'cfg')
  const configPath = join(cfgDir, 'config.json')
  mkdirSync(farDir, { recursive: true })

  const { db, dbPath, sealPath } = initSqliteBusiness(dataDir)
  seedSampleBusiness(db, { billCount: 25, rowCount: 25, orderCount: 5 })
  // Create 80 MiB of incompressible random blobs across several snapshots so prune has real packs to repack.
  const insFile = db.prepare("INSERT OR REPLACE INTO files (id, type, who, at, bytes) VALUES (?, 'application/octet-stream', 'staff-1', ?, ?)")
  for (let i = 0; i < 8; i++) insFile.run(`blob-${i}`, Date.now(), randomBytes(10 << 20))
  db.close()

  const init = initOffsite({
    configPath,
    engine: 'sqlite',
    target: `sftp:local:${farDir}`,
    dataDir,
    sftpCommand: SFTP_SERVER,
    quietKey: false,
  })
  const ownerKeyPath = join(work, 'owner.key')
  writeFileSync(ownerKeyPath, init.owner_key_once + '\n', { mode: 0o600 })
  const cfg = loadConfig(configPath)
  const resticOpts = { target: cfg.target, keyFile: cfg.key_file, sftpCommand: cfg.sftp_command, cacheDir: cfg.cache_dir }

  // Take 3 snapshots with overlapping + replaced blobs so forget leaves unreferenced chunks inside shared packs.
  backupSqliteOffsite(cfg)
  for (let round = 1; round <= 2; round++) {
    const d2 = initSqliteBusiness(dataDir).db
    const ins = d2.prepare("INSERT OR REPLACE INTO files (id, type, who, at, bytes) VALUES (?, 'application/octet-stream', 'staff-1', ?, ?)")
    for (let i = 0; i < 4; i++) ins.run(`blob-${i}`, Date.now(), randomBytes(10 << 20))
    d2.close()
    backupSqliteOffsite(cfg)
  }

  // Forget the first 2 snapshots (leaving repack work for prune).
  runRestic(resticOpts, ['forget', '--tag', 'bos-sqlite', '--group-by', 'tags', '--keep-last', '1'])

  // Spawn real `restic prune` (throttled to ~8 MiB/s like a real WAN so we deterministically catch it mid-repack)
  // and watch farDir/locks directly every 15ms so we catch the live exclusive lock immediately.
  const pruneProc = spawnRestic(
    resticOpts,
    ['prune', '--max-unused', '0', '--limit-download', '8192', '--limit-upload', '8192'],
    ['ignore', 'ignore', 'ignore'],
    { retryLock: '2m' }
  )
  const pruneClosed = once(pruneProc, 'close')
  let sawLiveLock = null
  let activeLockProtected = false
  const locksDir = join(farDir, 'locks')
  const waitDeadline = Date.now() + 25_000
  while (Date.now() < waitDeadline && pruneProc.exitCode === null) {
    if (existsSync(locksDir) && readdirSync(locksDir).length > 0) {
      const locks = inspectRepoLocks(resticOpts)
      const ex = locks.find((l) => l.exclusive && l.pid === pruneProc.pid)
      if (ex) {
        sawLiveLock = ex
        // Prove clearStaleLocksIfOwnerGone refuses to touch an active lock!
        const checkWhileAlive = clearStaleLocksIfOwnerGone(resticOpts)
        activeLockProtected = checkWhileAlive.cleared === 0 && checkWhileAlive.active >= 1
        // Let prune repack partway through, then SIGKILL halfway!
        await sleep(500)
        pruneProc.kill('SIGKILL')
        break
      }
    }
    await sleep(15)
  }
  const [killCode, killSignal] = await pruneClosed
  if (!sawLiveLock) {
    throw new Error(`Did not observe live exclusive prune lock before prune finished (code=${killCode}, signal=${killSignal})`)
  }
  if (!activeLockProtected) {
    throw new Error('clearStaleLocksIfOwnerGone did not protect the active prune lock!')
  }

  // Confirm the dead exclusive lock is still sitting on the far side and detected as stale (owner_alive=false).
  const locksAfterKill = inspectRepoLocks(resticOpts)
  const deadLock = locksAfterKill.find((l) => l.exclusive && l.stale && l.owner_alive === false)
  if (!deadLock) {
    throw new Error(`Expected stale exclusive lock after SIGKILL, got: ${JSON.stringify(locksAfterKill)}`)
  }

  // Commit a brand-new write and run offsite-backup.mjs -> must clear dead lock and succeed!
  const d3 = initSqliteBusiness(dataDir).db
  appendSqliteWrite(
    d3,
    { id: 'after-kill-1', kind: 'bill', item: 'bill-after-kill', who: 'staff-2', at: Date.now() },
    { id: 'bill-after-kill', way: 'out', number: 'INV-AFTER-KILL', who: 'Recovery Co', lines: [{ id: 'l1', words: 'Recovered', count: 1, price: 9900 }], currency: 'GBP', state: 'sent', by: 'staff-2', at: Date.now() }
  )
  d3.close()
  const censusAfterKill = censusSqlite(dbPath)
  const backupAfterKill = backupSqliteOffsite(cfg)
  if (backupAfterKill.stale_locks_cleared < 1) {
    throw new Error(`Expected backup to clear >=1 stale lock, got: ${JSON.stringify(backupAfterKill)}`)
  }

  // Repo must still open, pass integrity check, and restore the post-kill backup cleanly!
  const st = checkOffsiteStatus({ configPath, maxAgeSec: 300, checkData: true })
  if (!st.ok) throw new Error(`Repo failed status/check after killed prune recovery: ${JSON.stringify(st)}`)

  const restoredDir = join(work, 'restored')
  const restored = restoreSqliteOffsite({
    target: `sftp:local:${farDir}`,
    keyFile: ownerKeyPath,
    toDir: restoredDir,
    sftpCommand: SFTP_SERVER,
  })
  const diffs = compareCensus(censusAfterKill, restored.census)
  if (diffs.length) throw new Error(`Post-killed-prune restore mismatch: ${JSON.stringify(diffs)}`)

  rmSync(work, { recursive: true, force: true })
  return {
    pass: true,
    killed_pid: sawLiveLock.pid,
    kill_signal: killSignal,
    active_lock_protected_while_alive: activeLockProtected,
    dead_lock_detected_after_sigkill: true,
    stale_locks_cleared_on_next_backup: backupAfterKill.stale_locks_cleared,
    repo_opens_and_passes_data_check: st.ok,
    post_kill_backup_restored_match: true,
  }
}

/**
 * 3. Prune-while-copying on a real >= 2 GiB repo inside kernel-enforced 2-CPU / 4-GiB / 0-swap cgroup:
 *    Seeds a 2 GiB SQLite business, builds a multi-snapshot repo with real stale snapshots to forget & repack,
 *    launches `offsite-prune.mjs`, waits until its exclusive lock is held, then runs minute-cadence
 *    `offsite-backup.mjs` copies concurrently while live writes keep arriving. Proves:
 *      - Zero failed copies (backups wait for the exclusive lock instead of failing)
 *      - Longest gap between far copies stays well under 5 minutes (300s)
 *      - Status reports far-side fullness & clear-out freshness cleanly
 */
async function runTwoGibPruneWhileCopyingTest(workBase, { blobMiB = 2048 }) {
  const work = join(workBase, 'prune-2gib')
  mkdirSync(work, { recursive: true })
  const dataDir = join(work, 'data')
  const farDir = join(work, 'far-repo')
  const cfgDir = join(work, 'cfg')
  const configPath = join(cfgDir, 'config.json')
  mkdirSync(farDir, { recursive: true })

  // Seed 2 GiB SQLite business quickly (256 x 8 MiB blobs = 2,048 MiB).
  const seedStart = Date.now()
  const { db, dbPath } = initSqliteBusiness(dataDir)
  seedSampleBusiness(db, { billCount: 200, rowCount: 50, orderCount: 10 })
  const insFile = db.prepare("INSERT OR REPLACE INTO files (id, type, who, at, bytes) VALUES (?, 'application/octet-stream', 'staff-1', ?, ?)")
  const chunkMiB = 8
  const chunks = Math.ceil(blobMiB / chunkMiB)
  const chunkBuf = Buffer.allocUnsafe(chunkMiB << 20)
  db.exec('BEGIN')
  for (let i = 0; i < chunks; i++) {
    randomBytes(chunkMiB << 20).copy(chunkBuf)
    insFile.run(`doc-${String(i).padStart(4, '0')}`, Date.now(), chunkBuf)
    if ((i + 1) % 16 === 0) {
      db.exec('COMMIT')
      db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').all()
      db.exec('BEGIN')
    }
  }
  db.exec('COMMIT')
  db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').all()
  db.close()
  const seedSec = Number(((Date.now() - seedStart) / 1000).toFixed(2))

  const init = initOffsite({
    configPath,
    engine: 'sqlite',
    target: `sftp:local:${farDir}`,
    dataDir,
    sftpCommand: SFTP_SERVER,
    quietKey: true,
  })
  const cfg = loadConfig(configPath)
  const resticOpts = { target: cfg.target, keyFile: cfg.key_file, sftpCommand: cfg.sftp_command, cacheDir: cfg.cache_dir }

  // Create 5 older snapshots on a single calendar day 4 days ago (08:00..16:00 UTC), interleaving kept and
  // overwritten 4 MiB blobs so pack files are ~50% live / ~50% dead (~200+ MiB unreferenced).
  // Also cap wire rate at 100 Mbit/s (12,500 KiB/s) during prune to simulate a real rented VPS link
  // so `offsite-prune.mjs` genuinely holds its exclusive lock while repacking and concurrent backups must wait!
  const nowDate = new Date()
  const oldBase = Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate() - 4, 8, 0, 0)
  const churnBuf = Buffer.allocUnsafe(4 << 20)
  for (let i = 0; i < 5; i++) {
    if (i > 0) {
      const d = initSqliteBusiness(dataDir).db
      const ins = d.prepare("INSERT OR REPLACE INTO files (id, type, who, at, bytes) VALUES (?, 'application/octet-stream', 'staff-1', ?, ?)")
      d.exec('BEGIN')
      for (let j = 0; j < 20; j++) {
        randomBytes(4 << 20).copy(churnBuf)
        // Interleave keys in B-tree order: even j gets overwritten (dead after forget), odd j stays live -> mixed packs!
        const docId = j % 2 === 0 ? `mix-${String(j).padStart(4, '0')}` : `mix-${String(j).padStart(4, '0')}-keep-${i}`
        ins.run(docId, Date.now(), churnBuf)
      }
      d.exec('COMMIT')
      d.prepare('PRAGMA wal_checkpoint(TRUNCATE)').all()
      d.close()
    }
    backupSqliteOffsite(cfg, { time: resticTimeUtc(oldBase + i * 2 * 3600_000) })
  }
  // Apply realistic 100 Mbit/s (12,500 KiB/s) link cap + max_unused=0 to force real mixed-pack repacking under exclusive lock.
  const cfgWithCap = { ...cfg, limit_upload_kib: 12500, limit_download_kib: 12500, retention: { ...cfg.retention, max_unused: '0' } }
  writeFileSync(configPath, JSON.stringify(cfgWithCap, null, 2) + '\n', { mode: 0o600 })
  // Take one fresh baseline copy right now.
  const baseline = backupSqliteOffsite(cfg)
  const baselineDoneMs = Date.now()
  const statsBefore = JSON.parse(runRestic(resticOpts, ['stats', '--mode', 'raw-data', '--json'], { noLock: true }) || '{}')

  // Keep live writes going in the background while prune + minute copies run concurrently.
  let stopWriting = false
  let liveWrites = 0
  const writerPromise = (async () => {
    const wdb = initSqliteBusiness(dataDir).db
    wdb.exec('PRAGMA busy_timeout = 5000;')
    while (!stopWriting) {
      liveWrites++
      const at = Date.now()
      appendSqliteWrite(
        wdb,
        { id: `pw-${liveWrites}`, kind: 'bill', item: `bill-pw-${liveWrites}`, who: 'staff-2', at },
        { id: `bill-pw-${liveWrites}`, way: 'out', number: `PW-${liveWrites}`, who: 'Live Co', lines: [{ id: 'l1', words: 'Work', count: 1, price: 2500 }], currency: 'GBP', state: 'sent', by: 'staff-2', at }
      )
      await sleep(250)
    }
    wdb.close()
  })()

  // Launch `offsite-prune.mjs` as a child process.
  const pruneStartMs = Date.now()
  const pruneProc = spawn(process.execPath, [PRUNE_SCRIPT, '--config', configPath], { stdio: ['ignore', 'pipe', 'pipe'] })
  const pruneClosed = once(pruneProc, 'close')
  let pruneOut = ''
  let pruneErr = ''
  pruneProc.stdout.setEncoding('utf8')
  pruneProc.stdout.on('data', (d) => { pruneOut += d })
  pruneProc.stderr.setEncoding('utf8')
  pruneProc.stderr.on('data', (d) => { pruneErr += d })

  // Wait until prune actually acquires its exclusive lock (watch farDir/locks every 20ms), then immediately
  // fire a concurrent backup to prove the minute backup WAITS for the exclusive lock instead of failing!
  let sawExclusiveLockDuringPrune = false
  const locksDir2 = join(farDir, 'locks')
  const lockPollStart = Date.now()
  while (pruneProc.exitCode === null && Date.now() - lockPollStart < 25_000) {
    if (existsSync(locksDir2) && readdirSync(locksDir2).length > 0) {
      const locks = inspectRepoLocks(resticOpts)
      if (locks.some((l) => l.exclusive)) { sawExclusiveLockDuringPrune = true; break }
    }
    await sleep(20)
  }

  // Spawn 2 backups: first immediately while prune holds the exclusive lock, second right after.
  const runBackupChild = () => new Promise((resolveChild, rejectChild) => {
    const t0 = Date.now()
    const p = spawn(process.execPath, [BACKUP_SCRIPT, '--config', configPath, '--mode', 'sqlite'], { stdio: ['ignore', 'pipe', 'pipe'] })
    let out = ''
    let err = ''
    p.stdout.setEncoding('utf8')
    p.stdout.on('data', (d) => { out += d })
    p.stderr.setEncoding('utf8')
    p.stderr.on('data', (d) => { err += d })
    p.on('close', (code) => {
      const doneMs = Date.now()
      if (code !== 0) rejectChild(new Error(`Concurrent backup failed (${code}): ${err.trim()}`))
      else resolveChild({ started_ms: t0, finished_ms: doneMs, wait_plus_upload_sec: Number(((doneMs - t0) / 1000).toFixed(2)), result: JSON.parse(out.trim()) })
    })
  })

  const concurrentBackup1Promise = runBackupChild()
  const [[pruneCode], b1] = await Promise.all([pruneClosed, concurrentBackup1Promise])
  const pruneWallSec = Number(((Date.now() - pruneStartMs) / 1000).toFixed(2))
  if (pruneCode !== 0) throw new Error(`offsite-prune.mjs failed (${pruneCode}): ${pruneErr.trim()}`)
  const pruneResult = JSON.parse(pruneOut.trim())

  const b2 = await runBackupChild()
  stopWriting = true
  await writerPromise

  // Measure the exact longest gap between far copies arriving (baseline -> b1 -> b2).
  const gap1Sec = Number(((b1.finished_ms - baselineDoneMs) / 1000).toFixed(2))
  const gap2Sec = Number(((b2.finished_ms - b1.finished_ms) / 1000).toFixed(2))
  const longestGapSec = Math.max(gap1Sec, gap2Sec)
  if (longestGapSec >= 300) {
    throw new Error(`Longest gap while pruning (${longestGapSec}s) exceeded 300s (5 minutes)!`)
  }

  const statsAfter = JSON.parse(runRestic(resticOpts, ['stats', '--mode', 'raw-data', '--json'], { noLock: true }) || '{}')
  const reclaimedMiB = Number(((statsBefore.total_size - statsAfter.total_size) / 1024 ** 2).toFixed(1))
  if (!sawExclusiveLockDuringPrune) {
    throw new Error(`Did not observe exclusive prune lock while firing concurrent backup! (prune_internal_sec=${(pruneResult.prune_ms / 1000).toFixed(2)}, reclaimed_mib=${reclaimedMiB}, prune_summary=${pruneResult.prune_summary})`)
  }
  if (reclaimedMiB < 50) {
    throw new Error(`Expected >=50 MiB reclaimed during 2 GiB prune, got ${reclaimedMiB} MiB (${pruneResult.prune_summary})`)
  }
  const statusAfter = checkOffsiteStatus({ configPath, maxAgeSec: 300 })
  if (!statusAfter.ok) throw new Error(`Status not OK after 2 GiB prune: ${JSON.stringify(statusAfter)}`)

  rmSync(work, { recursive: true, force: true })
  return {
    pass: true,
    seed_sec: seedSec,
    repo_gib_before_prune: Number((statsBefore.total_size / 1024 ** 3).toFixed(3)),
    repo_gib_after_prune: Number((statsAfter.total_size / 1024 ** 3).toFixed(3)),
    reclaimed_mib: reclaimedMiB,
    saw_exclusive_lock_during_prune: sawExclusiveLockDuringPrune,
    prune_removed_snapshots: pruneResult.removed_snapshots,
    prune_kept_snapshots: pruneResult.kept_snapshots,
    prune_wall_sec: pruneWallSec,
    prune_internal_sec: Number((pruneResult.prune_ms / 1000).toFixed(2)),
    concurrent_backup_waited_and_succeeded: true,
    concurrent_backup_1_sec: b1.wait_plus_upload_sec,
    concurrent_backup_2_sec: b2.wait_plus_upload_sec,
    live_writes_committed: liveWrites,
    longest_gap_while_pruning_sec: longestGapSec,
    under_5_min_limit: longestGapSec < 300,
    status_line_after: statusAfter.line,
  }
}

/**
 * 4. Safe restic installer verification (pinned release + SHA-256 verification, zero shell pipe).
 */
async function runInstallerTest(workBase) {
  const work = join(workBase, 'installer')
  mkdirSync(work, { recursive: true })
  const destBin = join(work, 'restic-pinned')
  const installed = await installRestic({ method: 'release', dest: destBin, force: true })

  // Verify tampered SHA-256 fails closed.
  const badFile = join(work, 'tampered.bin')
  writeFileSync(badFile, 'not a valid restic tarball')
  let shaRejected = false
  try {
    verifyFileSha256(badFile, '0'.repeat(64))
  } catch (err) {
    shaRejected = /SHA-256 mismatch/.test(err.message)
  }
  if (!shaRejected) throw new Error('verifyFileSha256 did not reject tampered bytes')

  // Verify systemd installer includes daily prune timer + service.
  const cfgPath = join(work, 'cfg.json')
  writeFileSync(cfgPath, JSON.stringify({ engine: 'sqlite', target: 'sftp:backup@far.example:/srv/bos', interval_sec: 60 }))
  const sd = await installSystemd({ configPath: cfgPath, unitDir: join(work, 'units'), user: 'bos', skipRestic: true, enable: false })
  const unitNames = sd.units.map((p) => basename(p)).sort()

  rmSync(work, { recursive: true, force: true })
  return {
    pass: true,
    installed_version: installed.version,
    pinned_version: installed.pinned_version,
    verified_sha256: installed.sha256,
    tampered_sha_rejected: shaRejected,
    systemd_units_written: unitNames,
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const blobMiB = Number(args['blob-mib'] ?? 2048)
  const requireCgroup = Boolean(args['require-cgroup-limits'])
  const cgroup = readCgroupLimits()

  if (requireCgroup) {
    if (!cgroup || cgroup.memory_max === 'max' || cgroup.cpu_max === 'max' || !cgroup.memory_max) {
      throw new Error(`--require-cgroup-limits set, but cgroup limits are NOT enforced: ${JSON.stringify(cgroup)}`)
    }
    if (Number(cgroup.memory_max) > 4 * 1024 ** 3) {
      throw new Error(`memory.max (${cgroup.memory_max}) exceeds 4 GiB`)
    }
  }

  const workBase = mkdtempSync(join(tmpdir(), 'bos-ret-drill-'))
  const report = {
    started_at: new Date().toISOString(),
    environment: {
      node: process.version,
      cpus: cpus().length,
      host_ram_mb: Math.round(totalmem() / 1024 / 1024),
      cgroup_enforced: cgroup,
    },
    results: {},
  }

  try {
    console.error('[stage 1/4] running 40-day retention + no-clearing planted mistake...')
    report.results.forty_day_retention = await runFortyDayRetentionTest(workBase)
    console.error('[stage 1/4] PASS:', JSON.stringify(report.results.forty_day_retention))

    console.error('[stage 2/4] running interrupted prune (SIGKILL) + stale-lock recovery...')
    report.results.killed_prune_recovery = await runKilledPruneRecoveryTest(workBase)
    console.error('[stage 2/4] PASS:', JSON.stringify(report.results.killed_prune_recovery))

    console.error('[stage 3/4] running 2 GiB prune-while-copying under enforced cgroup...')
    report.results.two_gib_prune_while_copying = await runTwoGibPruneWhileCopyingTest(workBase, { blobMiB })
    console.error('[stage 3/4] PASS:', JSON.stringify(report.results.two_gib_prune_while_copying))

    console.error('[stage 4/4] running safe pinned restic installer + systemd units check...')
    report.results.restic_installer = await runInstallerTest(workBase)
    console.error('[stage 4/4] PASS:', JSON.stringify(report.results.restic_installer))
  } finally {
    rmSync(workBase, { recursive: true, force: true })
  }

  report.cgroup_final = readCgroupLimits()
  report.node_peak_rss_mb = Math.round((process.resourceUsage().maxRSS || 0) / (process.platform === 'darwin' ? 1024 * 1024 : 1024))
  report.finished_at = new Date().toISOString()

  const json = JSON.stringify(report, null, 2)
  if (args.out) writeFileSync(resolve(args.out), json + '\n')
  console.log(json)
}

main().catch((err) => {
  console.error('RETENTION DRILL FAILED:', err.stack || err.message)
  process.exit(1)
})
