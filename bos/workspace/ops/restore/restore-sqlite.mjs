#!/usr/bin/env node
// origin: siso build. One-command disaster recovery for a destroyed SQLite Agency OS server.
// Works on a completely missing or destroyed DATA folder: verifies checksum, restores business.db + seal.key,
// checks PRAGMA integrity_check, schema version, JSON items, and the full SHA-256 log hash chain.
//
// --force replaces a live business only after the staged backup has passed every check. Until then nothing in DATA changes:
// the live -wal can hold the newest orders. The swap keeps the replaced set as business.db.replaced-<pid>* and removes it
// last, so a failed swap is put back, and one cut short by a crash leaves a file that still opens with every order.
// Stop the app first: a running app keeps writing to the replaced file.
//
// Usage:
//   node restore-sqlite.mjs --archive <archive-dir> --data <target-data-dir> [--seal <seal-key-file>] [--snapshot <file>] [--force]
import { pauseRestore } from './hold.mjs'
import { chmodSync, closeSync, copyFileSync, existsSync, fsyncSync, linkSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { censusSqlite, parseArgs, sha256File } from './common.mjs'

const SIDECARS = ['-wal', '-shm', '-journal']
const dropDb = (file) => { for (const end of ['', ...SIDECARS]) rmSync(file + end, { force: true }) }

function flush(path) {
  const fd = openSync(path, 'r')
  try { fsyncSync(fd) } finally { closeSync(fd) }
}

/** Put a checked database in place of the live one. Any failure puts the live file and its -wal back as they were. */
function swapDb(staged, live, finish) {
  const old = `${live}.replaced-${process.pid}`
  if (['', ...SIDECARS].some((end) => existsSync(old + end))) throw new Error(`An earlier restore left ${old}; move it away first`)
  const moved = []
  const hadLive = existsSync(live)
  let swapped = false
  try {
    // A second name for the live file, so there is always a business.db in place. Some disks have no hard links.
    if (hadLive) try { linkSync(live, old) } catch { renameSync(live, old) }
    // The old -wal and -journal must be gone before the new file arrives, or SQLite would replay them onto the restored business.
    for (const end of SIDECARS) {
      if (!existsSync(live + end)) continue
      renameSync(live + end, old + end)
      moved.push(end)
    }
    renameSync(staged, live)
    swapped = true
    finish()
  } catch (error) {
    if (swapped && !hadLive) rmSync(live, { force: true })
    if (hadLive && existsSync(old)) {
      renameSync(old, live)
      // Renaming one name of a file onto its other name leaves both.
      rmSync(old, { force: true })
    }
    for (const end of moved) renameSync(old + end, live + end)
    throw error
  }
  return old
}

export function restoreSqlite({ archiveDir, dataDir, sealFile, snapshot, force = false }) {
  const startedAt = Date.now()
  const arch = resolve(archiveDir)
  const target = resolve(dataDir)

  let snapPath
  let expectedSha = null
  if (snapshot) {
    snapPath = resolve(snapshot)
  } else {
    const latestPath = join(arch, 'LATEST.json')
    if (existsSync(latestPath)) {
      const latest = JSON.parse(readFileSync(latestPath, 'utf8'))
      snapPath = join(arch, latest.snapshot)
      expectedSha = latest.sha256 || null
    } else {
      const files = readdirSync(arch).filter((f) => /\.(db|sqlite)$/.test(f) && !f.startsWith('.')).sort()
      if (!files.length) throw new Error(`No SQLite snapshots found in ${arch}`)
      snapPath = join(arch, files.at(-1))
    }
  }
  if (!existsSync(snapPath)) throw new Error(`Snapshot file does not exist: ${snapPath}`)

  const shaSidecar = `${snapPath}.sha256`
  if (!expectedSha && existsSync(shaSidecar)) {
    expectedSha = readFileSync(shaSidecar, 'utf8').trim().split(/\s+/)[0]
  }

  const destDb = join(target, 'business.db')
  if (existsSync(destDb) && !force) {
    throw new Error(`Target already contains ${destDb}; pass --force to replace it`)
  }

  mkdirSync(target, { recursive: true, mode: 0o700 })
  const staged = `${destDb}.restoring-${process.pid}`
  const sealSrc = sealFile ? resolve(sealFile) : join(arch, 'seal.key')
  const sealDst = join(target, 'seal.key')
  const sealStaged = `${sealDst}.restoring-${process.pid}`
  let actualSha
  let census
  let sealRestored = false
  try {
    // Check the staged copy itself, on the same disk, before the live business is touched.
    dropDb(staged)
    copyFileSync(snapPath, staged)
    chmodSync(staged, 0o600)
    actualSha = sha256File(staged)
    if (expectedSha && actualSha !== expectedSha) {
      throw new Error(`Checksum mismatch for ${snapPath}: expected ${expectedSha}, got ${actualSha}`)
    }
    census = censusSqlite(staged)
    // Reading a WAL-mode copy leaves these behind; they hold nothing.
    for (const end of SIDECARS) rmSync(staged + end, { force: true })
    flush(staged)
    if (existsSync(sealSrc)) {
      copyFileSync(sealSrc, sealStaged)
      chmodSync(sealStaged, 0o600)
      flush(sealStaged)
      sealRestored = true
    }

    pauseRestore(target)
    const old = swapDb(staged, destDb, () => {
      if (sealRestored) renameSync(sealStaged, sealDst)
    })
    flush(target)
    dropDb(old)
  } finally {
    dropDb(staged)
    rmSync(sealStaged, { force: true })
  }

  return {
    event: 'bos.restore.sqlite',
    from: snapPath,
    to: destDb,
    sha256: actualSha,
    seal_restored: sealRestored,
    rto_ms: Date.now() - startedAt,
    census,
  }
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  if (!args.archive || !args.data) {
    console.error('Usage: node restore-sqlite.mjs --archive <archive-dir> --data <target-data-dir> [--seal <seal-key-file>] [--snapshot <file>] [--force]')
    process.exit(2)
  }
  const result = restoreSqlite({
    archiveDir: args.archive,
    dataDir: args.data,
    sealFile: args.seal,
    snapshot: args.snapshot,
    force: Boolean(args.force),
  })
  console.log(JSON.stringify(result, null, 2))
}

if (process.argv[1] && basename(process.argv[1]) === 'restore-sqlite.mjs') {
  try {
    main()
  } catch (err) {
    console.error(err.message)
    process.exit(1)
  }
}
