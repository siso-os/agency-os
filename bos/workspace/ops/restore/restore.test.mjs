// origin: siso build. Self-contained tests for BOS backup, disaster-recovery restore, and SQLite->Postgres migration.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { appendSqliteWrite, censusSqlite, compareCensus, initSqliteBusiness, seedSampleBusiness, sha256File } from './common.mjs'
import { snapshotOnce } from './backup-sqlite.mjs'
import { restoreSqlite } from './restore-sqlite.mjs'
import { renderUnits } from './install-systemd.mjs'
import { RESTIC_SHA256, RESTIC_VERSION, releaseDownloadInfo, verifyFileSha256 } from './install-restic.mjs'
import { DEFAULT_RETENTION, NO_TARGET_MESSAGE, buildRetentionArgs, normalizeTarget } from './offsite-common.mjs'
import { installLaunchd, renderDaemons } from './install-launchd.mjs'
import { DEFAULT_STATUS_FILE, longestRetention, checkOffsiteStatus, sanitizePublicLine, writePublicStatusFile } from './offsite-status.mjs'
import { readOffsiteStatus } from './read-offsite-status.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))

test('SQLite backup + full destruction + one-command restore matches all 16 tables, totals, hash chain, and seal.key', () => {
  const work = mkdtempSync(join(tmpdir(), 'bos-restore-test-'))
  try {
    const dataDir = join(work, 'data')
    const archiveDir = join(work, 'archive')
    const restoredDir = join(work, 'restored')

    const { db, dbPath, sealPath } = initSqliteBusiness(dataDir)
    seedSampleBusiness(db, { billCount: 10, rowCount: 20, orderCount: 5 })
    appendSqliteWrite(
      db,
      { id: 'live-1', kind: 'bill', item: 'bill-extra', who: 'staff-2', at: Date.now() },
      { id: 'bill-extra', way: 'out', number: 'INV-EXTRA', who: 'Buyer', lines: [{ id: 'x', words: 'Part', count: 3, price: 2500 }], currency: 'GBP', state: 'sent', by: 'staff-2', at: Date.now() }
    )
    const before = censusSqlite(dbPath)
    const sealSha = sha256File(sealPath)
    db.close()

    const snap = snapshotOnce({ dataDir, archiveDir, fullCheck: true })
    assert.equal(snap.seal_backed_up, true)
    assert.equal(snap.totals.bills, before.totals.bills)
    assert.equal(snap.totals.bills_total_minor, before.totals.bills_total_minor)

    // Destroy original DATA folder completely.
    rmSync(dataDir, { recursive: true, force: true })
    assert.equal(existsSync(dataDir), false)

    // Restore into a brand-new folder.
    const res = restoreSqlite({ archiveDir, dataDir: restoredDir })
    assert.equal(res.seal_restored, true)
    assert.equal(sha256File(join(restoredDir, 'seal.key')), sealSha)
    assert.deepEqual(compareCensus(before, res.census), [])
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
})

test('SQLite restore refuses a tampered snapshot (checksum mismatch)', () => {
  const work = mkdtempSync(join(tmpdir(), 'bos-restore-tamper-'))
  try {
    const dataDir = join(work, 'data')
    const archiveDir = join(work, 'archive')
    const restoredDir = join(work, 'restored')

    const { db } = initSqliteBusiness(dataDir)
    seedSampleBusiness(db, { billCount: 2, rowCount: 4, orderCount: 1 })
    db.close()

    const snap = snapshotOnce({ dataDir, archiveDir })
    // Corrupt the archived snapshot bytes.
    writeFileSync(join(archiveDir, snap.snapshot), 'corrupted bytes')
    assert.throws(() => restoreSqlite({ archiveDir, dataDir: restoredDir }), /Checksum mismatch/)
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
})

test('SQLite restore refuses to overwrite an existing business without --force', () => {
  const work = mkdtempSync(join(tmpdir(), 'bos-restore-overwrite-'))
  try {
    const dataDir = join(work, 'data')
    const archiveDir = join(work, 'archive')

    const { db } = initSqliteBusiness(dataDir)
    seedSampleBusiness(db, { billCount: 2, rowCount: 4, orderCount: 1 })
    db.close()
    snapshotOnce({ dataDir, archiveDir })

    assert.throws(() => restoreSqlite({ archiveDir, dataDir }), /already contains/)
    const ok = restoreSqlite({ archiveDir, dataDir, force: true })
    assert.equal(ok.event, 'bos.restore.sqlite')
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
})

/** A business whose newest orders are only in business.db-wal, because the process that took them was killed. */
function businessWithOrdersInWal(work, late = 25) {
  const dataDir = join(work, 'data')
  const archiveDir = join(work, 'archive')
  const { db, dbPath } = initSqliteBusiness(dataDir)
  seedSampleBusiness(db, { billCount: 3, rowCount: 5, orderCount: 2 })
  db.close()
  const snap = snapshotOnce({ dataDir, archiveDir, fullCheck: true })
  const writer = `
    import { DatabaseSync } from 'node:sqlite'
    import { appendSqliteWrite } from ${JSON.stringify(pathToFileURL(join(HERE, 'common.mjs')).href)}
    const db = new DatabaseSync(${JSON.stringify(dbPath)})
    db.exec('PRAGMA synchronous = FULL')
    for (let i = 0; i < ${late}; i++) appendSqliteWrite(db, { id: 'late-' + i, kind: 'order', item: 'late-' + i, who: 'staff-1', at: Date.now() },
      { id: 'late-' + i, lines: [{ id: 'x', words: 'Part', count: 1, price: 100 + i }], currency: 'GBP', state: 'new', at: Date.now() })
    process.kill(process.pid, 'SIGKILL')`
  assert.equal(spawnSync(process.execPath, ['--input-type=module', '-e', writer]).signal, 'SIGKILL')
  assert.ok(statSync(`${dbPath}-wal`).size > 0)
  // The file without its -wal has none of them: losing the -wal is losing the orders.
  const alone = join(work, 'without-wal.db')
  copyFileSync(dbPath, alone)
  assert.equal(lateOrders(alone), 0)
  return { dataDir, archiveDir, dbPath, snapPath: join(archiveDir, snap.snapshot), late }
}
function lateOrders(file) {
  const db = new DatabaseSync(file)
  try { return Number(db.prepare("SELECT COUNT(*) AS n FROM items WHERE kind = 'order' AND id LIKE 'late-%'").get().n) } finally { db.close() }
}
const folderBytes = (dir) => Object.fromEntries(readdirSync(dir).sort().map((f) => [f, sha256File(join(dir, f))]))
const restoreCli = (dataDir, archiveDir, ...more) => spawnSync(process.execPath, [join(HERE, 'restore-sqlite.mjs'), '--archive', archiveDir, '--data', dataDir, '--force', ...more], { encoding: 'utf8' })

// None of these backups has a checksum beside it, so only reading the backup itself can catch the damage.
for (const [name, damage, reason] of [
  ['bit-flipped', (good) => { const bad = Buffer.from(good); bad[4096] ^= 0x40; return bad }, /malformed|integrity_check|corrupt/i],
  ['0-byte', () => Buffer.alloc(0), /no such table/],
  ['cut-short', (good) => good.subarray(0, good.length >> 1), /malformed|integrity_check|corrupt/i],
  ['not-a-database', () => Buffer.from('not a database '.repeat(600)), /not a database/],
]) {
  test(`restore --force with a ${name} backup fails and keeps every live order still in the WAL`, () => {
    const work = mkdtempSync(join(tmpdir(), 'bos-restore-wal-'))
    try {
      const { dataDir, archiveDir, dbPath, snapPath, late } = businessWithOrdersInWal(work)
      const bad = join(work, 'bad.db')
      writeFileSync(bad, damage(readFileSync(snapPath)))
      const before = folderBytes(dataDir)

      const run = restoreCli(dataDir, archiveDir, '--snapshot', bad)
      assert.equal(run.status, 1, run.stdout)
      assert.match(run.stderr, reason)

      assert.deepEqual(folderBytes(dataDir), before, 'a refused restore changes, adds and removes no file')
      assert.equal(lateOrders(dbPath), late)
      const live = censusSqlite(dbPath)
      assert.equal(live.totals.orders, 2 + late)
      assert.equal(live.log.ok, true)
    } finally {
      rmSync(work, { recursive: true, force: true })
    }
  })
}

test('restore --force with a checksum that does not match keeps the live WAL', () => {
  const work = mkdtempSync(join(tmpdir(), 'bos-restore-wal-sum-'))
  try {
    const { dataDir, archiveDir, dbPath, snapPath, late } = businessWithOrdersInWal(work)
    writeFileSync(snapPath, Buffer.alloc(0))
    const before = folderBytes(dataDir)
    const run = restoreCli(dataDir, archiveDir)
    assert.equal(run.status, 1)
    assert.match(run.stderr, /Checksum mismatch/)
    assert.deepEqual(folderBytes(dataDir), before)
    assert.equal(lateOrders(dbPath), late)
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
})

test('restore --force puts the live business and its WAL back when the swap itself fails', () => {
  const work = mkdtempSync(join(tmpdir(), 'bos-restore-wal-swap-'))
  try {
    const { dataDir, archiveDir, dbPath, late } = businessWithOrdersInWal(work)
    // A folder where the key belongs: the key is the last file moved, after the database is already in place.
    rmSync(join(dataDir, 'seal.key'))
    mkdirSync(join(dataDir, 'seal.key'))
    const wal = sha256File(`${dbPath}-wal`)
    const run = restoreCli(dataDir, archiveDir)
    assert.equal(run.status, 1)
    assert.match(run.stderr, /seal\.key/)
    assert.equal(sha256File(`${dbPath}-wal`), wal)
    assert.deepEqual(readdirSync(dataDir).filter((f) => /restoring|replaced/.test(f)), [])
    assert.equal(lateOrders(dbPath), late)
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
})

test('restore --force with a good backup leaves exactly the backup: no old WAL is replayed', () => {
  const work = mkdtempSync(join(tmpdir(), 'bos-restore-wal-good-'))
  try {
    const { dataDir, archiveDir, dbPath, snapPath } = businessWithOrdersInWal(work)
    const wanted = censusSqlite(snapPath)
    const run = restoreCli(dataDir, archiveDir)
    assert.equal(run.status, 0, run.stderr)
    assert.equal(sha256File(dbPath), sha256File(snapPath))
    assert.deepEqual(readdirSync(dataDir).sort(), ['OUTBOUND_PAUSED.json', 'business.db', 'seal.key'])
    const db = new DatabaseSync(dbPath)
    try { assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok') } finally { db.close() }
    assert.equal(lateOrders(dbPath), 0)
    assert.deepEqual(compareCensus(wanted, censusSqlite(dbPath)), [])
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
})

test('CLI smoke: backup-sqlite.mjs and restore-sqlite.mjs execute cleanly via node', () => {
  const work = mkdtempSync(join(tmpdir(), 'bos-restore-cli-'))
  try {
    const dataDir = join(work, 'data')
    const archiveDir = join(work, 'archive')
    const restoredDir = join(work, 'restored')

    const { db } = initSqliteBusiness(dataDir)
    seedSampleBusiness(db, { billCount: 3, rowCount: 5, orderCount: 2 })
    db.close()

    const bOut = execFileSync(process.execPath, [join(HERE, 'backup-sqlite.mjs'), '--data', dataDir, '--archive', archiveDir, '--once'], { encoding: 'utf8' })
    const bJson = JSON.parse(bOut.trim())
    assert.equal(bJson.event, 'bos.backup.sqlite')

    rmSync(dataDir, { recursive: true, force: true })
    const rOut = execFileSync(process.execPath, [join(HERE, 'restore-sqlite.mjs'), '--archive', archiveDir, '--data', restoredDir], { encoding: 'utf8' })
    const rJson = JSON.parse(rOut)
    assert.equal(rJson.event, 'bos.restore.sqlite')
    assert.equal(rJson.census.totals.bills, 3)
    assert.equal(rJson.census.log.ok, true)
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
})

test('offsite config rejects empty target and normalizes SFTP/S3 URLs; status fails closed with no target', () => {
  assert.throws(() => normalizeTarget(''), /same server/)
  assert.equal(normalizeTarget('sftp://backup@box.example/srv/bos'), 'sftp:backup@box.example:/srv/bos')
  assert.equal(normalizeTarget('s3://s3.eu-west-1.example/bucket/bos'), 's3:https://s3.eu-west-1.example/bucket/bos')
  const st = checkOffsiteStatus({ configPath: '/nonexistent/bos-config.json' })
  assert.equal(st.ok, false)
  assert.equal(st.code, 'NO_TARGET')
  assert.equal(st.line, NO_TARGET_MESSAGE)
})

test('install-systemd renders timer/service units with reboot persistence and daily prune timer for SQLite and Postgres', () => {
  const sq = renderUnits({ configPath: '/etc/bos-backup/config.json', engine: 'sqlite', intervalSec: 60 })
  assert.ok(sq.units['bos-backup.timer'].includes('OnBootSec='))
  assert.ok(sq.units['bos-backup.timer'].includes('OnUnitActiveSec=60s'))
  assert.ok(sq.units['bos-backup.timer'].includes('Persistent=true'))
  assert.ok(sq.units['bos-backup.timer'].includes('WantedBy=timers.target'))
  assert.ok(sq.units['bos-backup-prune.service'].includes('offsite-prune.mjs'))
  assert.ok(sq.units['bos-backup-prune.timer'].includes('Persistent=true'))
  assert.ok(sq.units['bos-backup-check.service'].includes('offsite-status.mjs'))
  assert.ok(sq.units['bos-backup-check.service'].includes(`--write ${DEFAULT_STATUS_FILE}`))
  assert.ok(sq.units['bos-backup-check.service'].includes('StateDirectory=bos-backup'))
  assert.ok(sq.units['bos-backup-check.service'].includes('StateDirectoryMode=0755'))
  assert.ok(sq.units['bos-backup-check.timer'].includes('OnActiveSec=30s'))
  assert.equal(sq.units['bos-backup-check.timer'].includes('OnBootSec='), false)

  const pg = renderUnits({ configPath: '/etc/bos-backup/config.json', engine: 'postgres' })
  assert.ok(pg.units['bos-backup-base.timer'].includes('Persistent=true'))
  assert.ok(pg.units['bos-backup-prune.timer'].includes('Persistent=true'))
  assert.ok(pg.archiveCommand.includes('--mode wal --wal-path %p --wal-name %f'))
})

test('install-launchd renders daemons for a Mac: copy every minute, check, daily clear-out and nightly test restore, as the named user', async () => {
  const all = renderDaemons({ configPath: '/etc/bos & co/config.json', user: 'shop' })
  assert.deepEqual(Object.keys(all).sort(), ['bos-backup-check.plist', 'bos-backup-prune.plist', 'bos-backup-restore.plist', 'bos-backup.plist'])
  assert.ok(all['bos-backup.plist'].includes('<key>StartInterval</key><integer>60</integer>'))
  assert.ok(all['bos-backup.plist'].includes('<key>UserName</key><string>shop</string>'))
  assert.ok(all['bos-backup.plist'].includes('/etc/bos &amp; co/config.json'))
  assert.ok(all['bos-backup-prune.plist'].includes('<key>StartCalendarInterval</key><dict><key>Hour</key><integer>3</integer>'))
  assert.ok(all['bos-backup-restore.plist'].includes('offsite-drill.mjs'))
  assert.throws(() => renderDaemons({ configPath: 'a', name: '../x' }), /--name/)
  // What Apple's own format says, where something here can read it.
  const work = mkdtempSync(join(tmpdir(), 'bos-launchd-'))
  try {
    const config = join(work, 'config.json'); writeFileSync(config, JSON.stringify({ engine: 'sqlite', target: 'sftp:me@far.test:/copies', key_file: join(work, 'key') }))
    await assert.rejects(installLaunchd({ configPath: config, dir: work, skipRestic: true }), /--user/)
    const made = await installLaunchd({ configPath: config, dir: join(work, 'daemons'), user: 'shop', statusFile: join(work, 'status', 'status.json'), logDir: join(work, 'logs'), skipRestic: true })
    assert.equal(made.enabled, false)
    for (const path of made.daemons) assert.equal(statSync(path).mode & 0o777, 0o644)
  } finally { rmSync(work, { recursive: true, force: true }) }
})

test('retention flags match default keeping rules (2h / 2d hourly / 30d daily / 12m monthly) and allow config overrides', () => {
  assert.deepEqual(buildRetentionArgs(DEFAULT_RETENTION), [
    '--keep-within', '2h',
    '--keep-within-hourly', '2d',
    '--keep-within-daily', '30d',
    '--keep-within-monthly', '12m',
  ])
  assert.deepEqual(buildRetentionArgs({ keep_within: '4h', keep_within_daily: '14d' }), [
    '--keep-within', '4h',
    '--keep-within-hourly', '2d',
    '--keep-within-daily', '14d',
    '--keep-within-monthly', '12m',
  ])
})

test('install-restic pins release version + SHA-256 and rejects tampered files', () => {
  const info = releaseDownloadInfo('linux', 'x64')
  assert.equal(info.version, RESTIC_VERSION)
  assert.equal(info.sha256, RESTIC_SHA256.linux_amd64)
  assert.ok(info.url.startsWith('https://github.com/restic/restic/releases/download/v'))

  const work = mkdtempSync(join(tmpdir(), 'bos-sha-test-'))
  try {
    const f = join(work, 'fake.bz2')
    writeFileSync(f, 'tampered payload')
    assert.throws(() => verifyFileSha256(f, RESTIC_SHA256.linux_amd64), /SHA-256 mismatch/)
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
})

test('offsite-status --write strips target, bucket, path, and made-up secret on failure and writes 0644 with only 4 fields', () => {
  const work = mkdtempSync(join(tmpdir(), 'bos-status-scrub-'))
  try {
    const secretToken = 'madeup-tok-987654-xyz'
    const secretBucket = 'private-client-vault-77'
    const secretHost = 'hidden-far-box.internal.example'
    const secretKey = 'bosk1-fake-backup-key-do-not-leak-000111'
    const target = `s3:https://ops:${secretToken}@${secretHost}/${secretBucket}/biz-42`

    const cfgDir = join(work, 'etc-bos-backup')
    mkdirSync(cfgDir, { mode: 0o700 })
    const keyFile = join(cfgDir, 'backup.key')
    writeFileSync(keyFile, secretKey + '\n', { mode: 0o600 })
    const cfgPath = join(cfgDir, 'config.json')
    writeFileSync(cfgPath, JSON.stringify({ engine: 'sqlite', target, key_file: keyFile }), { mode: 0o600 })

    // Fake restic binary that deliberately echoes argv (including target/secret/bucket) and key onto stderr and fails.
    const fakeRestic = join(work, 'fake-restic.sh')
    writeFileSync(
      fakeRestic,
      `#!/bin/sh\necho "Fatal: backend failure at $* key=$(cat "$RESTIC_PASSWORD_FILE") path=${cfgPath}" >&2\nexit 1\n`,
      { mode: 0o755 }
    )
    chmodSync(fakeRestic, 0o755)

    const statusFile = join(work, 'public-status', 'status.json')
    let exitCode = 0
    try {
      execFileSync(
        process.execPath,
        [join(HERE, 'offsite-status.mjs'), '--config', cfgPath, '--write', statusFile],
        { env: { ...process.env, RESTIC_BIN: fakeRestic }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
      )
    } catch (err) {
      exitCode = err.status ?? 1
    }
    assert.notEqual(exitCode, 0, 'expected failing status check to exit non-zero')
    assert.equal(existsSync(statusFile), true, 'status file must be written on failure too')
    assert.equal(statSync(statusFile).mode & 0o777, 0o644)

    const raw = readFileSync(statusFile, 'utf8')
    for (const forbidden of [secretToken, secretBucket, secretHost, secretKey, target, cfgPath, 's3:https://']) {
      assert.equal(raw.includes(forbidden), false, `status file leaked forbidden value: ${forbidden}`)
    }
    const parsed = JSON.parse(raw)
    assert.deepEqual(Object.keys(parsed).sort(), ['checkedAt', 'code', 'line', 'ok'])
    assert.equal(parsed.ok, false)
    assert.ok(parsed.line.length > 0)
    assert.ok(Number.isFinite(Date.parse(parsed.checkedAt)))

    // Double-check sanitizer also scrubs tokens if a classified message ever carried one.
    assert.equal(
      sanitizePublicLine(`failed at ${target}`, 'UNREACHABLE', [target]),
      'Cannot reach the off-server backup target.'
    )
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
})

test('owners see the longest configured backup window only for time-based retention', () => {
  assert.equal(longestRetention(), '12m')
  assert.equal(longestRetention({ keep_within_monthly: '2m', keep_within_daily: '90d' }), '90d')
  assert.equal(longestRetention({ keep_within_monthly: null, keep_monthly: 3 }), undefined)
})

test('readOffsiteStatus rejects old checkedAt, half-written/broken files, and missing files (never ok)', () => {
  const work = mkdtempSync(join(tmpdir(), 'bos-read-status-'))
  try {
    // 1. No file set or missing file -> NO_TARGET ("same server")
    const unset = readOffsiteStatus(undefined)
    assert.equal(unset.ok, false)
    assert.equal(unset.code, 'NO_TARGET')
    assert.equal(unset.line, NO_TARGET_MESSAGE)

    const missing = readOffsiteStatus(join(work, 'does-not-exist.json'))
    assert.equal(missing.ok, false)
    assert.equal(missing.code, 'NO_TARGET')
    assert.equal(missing.line, NO_TARGET_MESSAGE)

    // 2. Old file (checkedAt 20m ago > 15m default) is NOT ok even when stored ok=true
    const nowMs = Date.UTC(2026, 11, 25, 20, 0, 0)
    const oldFile = join(work, 'old.json')
    writePublicStatusFile(oldFile, {
      ok: true,
      code: 'OK',
      line: 'Last off-server copy arrived 10s ago and opens cleanly.',
      checkedAt: new Date(nowMs - 20 * 60_000).toISOString(),
    })
    const staleRes = readOffsiteStatus(oldFile, { maxAgeSec: 900, nowMs })
    assert.equal(staleRes.ok, false)
    assert.equal(staleRes.code, 'CHECK_STOPPED')
    assert.equal(staleRes.line, 'The backup check itself stopped 20m ago.')

    // Fresh file within maxAgeSec succeeds with exact 4 fields
    const freshRes = readOffsiteStatus(oldFile, { maxAgeSec: 900, nowMs: nowMs - 15 * 60_000 })
    assert.equal(freshRes.ok, true)
    assert.equal(freshRes.code, 'OK')

    // 3. Half-written / truncated / empty / schema-broken files are never ok
    const halfFile = join(work, 'half.json')
    writeFileSync(halfFile, '{"ok":true,"code":"OK","line":"Last copy')
    assert.equal(readOffsiteStatus(halfFile).ok, false)
    assert.equal(readOffsiteStatus(halfFile).code, 'STATUS_UNREADABLE')

    const emptyFile = join(work, 'empty.json')
    writeFileSync(emptyFile, '')
    assert.equal(readOffsiteStatus(emptyFile).ok, false)

    const noCheckedAt = join(work, 'no-checked.json')
    writeFileSync(noCheckedAt, JSON.stringify({ ok: true, code: 'OK', line: 'ok' }))
    assert.equal(readOffsiteStatus(noCheckedAt).ok, false)

    // 4. Verify read-offsite-status.mjs never imports child_process, restic drivers, or spawns anything
    const readerSrc = readFileSync(join(HERE, 'read-offsite-status.mjs'), 'utf8')
    const codeOnly = readerSrc.replace(/\/\/.*$/gm, '')
    assert.equal(/child_process|spawn|execFile|offsite-common|restic/i.test(codeOnly), false)
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
})

test('reader without rights to the 0700 config folder still gets the status line from status.json', () => {
  const work = mkdtempSync(join(tmpdir(), 'bos-perm-boundary-'))
  const cfgDir = join(work, 'private-config')
  try {
    mkdirSync(cfgDir, { mode: 0o700 })
    const cfgPath = join(cfgDir, 'config.json')
    writeFileSync(cfgPath, JSON.stringify({ engine: 'sqlite', target: 'sftp:backup@far.example:/srv/biz' }), { mode: 0o600 })

    const statusDir = join(work, 'public-state')
    const statusFile = join(statusDir, 'status.json')
    const nowMs = Date.UTC(2026, 11, 25, 20, 30, 0)
    const expectedLine = 'Last off-server copy arrived 12s ago (2026-12-25T20:29:48Z) and opens cleanly.'
    writePublicStatusFile(statusFile, {
      ok: true,
      code: 'OK',
      line: expectedLine,
      checkedAt: new Date(nowMs - 30_000).toISOString(),
    })

    // Lock down the private config folder completely so the app reader cannot traverse or read it.
    chmodSync(cfgDir, 0o000)
    if (process.getuid?.() !== 0) {
      assert.throws(() => readFileSync(cfgPath), /EACCES/)
    }

    const res = readOffsiteStatus(statusFile, { maxAgeSec: 900, nowMs })
    assert.equal(res.ok, true)
    assert.equal(res.code, 'OK')
    assert.equal(res.line, expectedLine)
    assert.equal(statSync(statusDir).mode & 0o777, 0o755)
    assert.equal(statSync(statusFile).mode & 0o777, 0o644)
  } finally {
    try { chmodSync(cfgDir, 0o700) } catch { /* ignore */ }
    rmSync(work, { recursive: true, force: true })
  }
})

test('a separate restore timer checks the key and a known row in an empty folder, with expiring proof', async () => {
  const { drill } = await import('./offsite-drill.mjs')
  const { units } = renderUnits({ configPath: '/etc/example.json', engine: 'sqlite' })
  assert.match(units['bos-backup-restore.service'], /offsite-drill.mjs .*status.json.restore/)
  assert.match(units['bos-backup-restore.timer'], /OnCalendar=/)
  const work = mkdtempSync(join(tmpdir(), 'drill-'))
  try {
    const check = join(work, 'check.mjs'), file = join(work, 'status.json')
    const cfg = { engine: 'sqlite', target: 'fixture', data_dir: work }
    writeFileSync(check, "if(process.argv[2]!=='check'||process.env.PROBE_ONLY!=='1')process.exit(1)")
    writeFileSync(join(work, 'seal.key'), 'k'.repeat(64))
    writePublicStatusFile(file, { ok: true, code: 'OK', line: 'ok', checkedAt: new Date().toISOString() })
    let seen, wrong = '', missing = false
    function restore({ toDir }) {
      seen = toDir
      assert.equal(existsSync(join(toDir, 'business.db')), false)
      const { db, sealPath } = initSqliteBusiness(toDir)
      if (!missing) db.prepare('INSERT INTO items VALUES(?,?,?)').run('house', 'house', '{"id":"house"}')
      db.close()
      writeFileSync(sealPath, (wrong || 'k').repeat(64))
      return { snapshot_id: 'test', snapshot_time: new Date().toISOString(), seal_restored: true }
    }
    const run = () => drill(cfg, file + '.restore', restore, check)
    run()
    assert.equal(existsSync(seen), false)
    assert.ok(readOffsiteStatus(file).restored > 0)
    assert.equal(readOffsiteStatus(file, { nowMs: Date.now() + 27 * 3600_000, maxAgeSec: 100000 }).restored, 0)
    wrong = 'x'
    assert.throws(run, /Wrong recovery key/)
    assert.equal(readOffsiteStatus(file).restored, 0)
    wrong = ''
    missing = true
    assert.throws(run, /Missing workspace record/)
    assert.equal(existsSync(seen), false)
  } finally { rmSync(work, { recursive: true, force: true }) }
})
