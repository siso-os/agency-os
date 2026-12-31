// Restore only into a fresh private directory. No destination, command or key comes from a snapshot.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { WORKSPACE_ROOT, parseArgs } from './common.mjs'
import { loadConfig } from './offsite-common.mjs'
import { restoreSqliteOffsite } from './offsite-restore.mjs'
import { writePublicStatusFile } from './offsite-status.mjs'

export function drill(cfg, receipt, restore = restoreSqliteOffsite, entry = join(WORKSPACE_ROOT, 'dist-server/start.js')) {
  const toDir = mkdtempSync(join(tmpdir(), 'restore-proof-'))
  let ok = false
  try {
    if (cfg.engine !== 'sqlite' || !cfg.target) throw Error('No SQLite backup target')
    const restored = restore({ target: cfg.target, keyFile: cfg.key_file, sftpCommand: cfg.sftp_command, s3EnvFile: cfg.s3_env_file, toDir })
    const age = Date.now() - Date.parse(restored.snapshot_time)
    if (!restored.snapshot_id || !(age >= 0 && age <= 900_000)) throw Error('No recent snapshot')
    const key = readFileSync(cfg.seal_file || join(cfg.data_dir, 'seal.key'))
    if (!restored.seal_restored || key.length < 32 || !readFileSync(join(toDir, 'seal.key')).equals(key)) throw Error('Wrong recovery key')
    const file = join(toDir, 'business.db'), db = new DatabaseSync(file, { readOnly: true })
    try {
      const house = db.prepare("SELECT value FROM items WHERE kind='house' AND id='house'").get()
      if (!house || JSON.parse(house.value).id !== 'house') throw Error('Missing workspace record')
    } finally { db.close() }
    execFileSync(process.execPath, [entry, 'check', file], {
      cwd: toDir, env: { DATA: toDir, PROBE_ONLY: '1' }, stdio: 'ignore', timeout: 300_000,
    })
    ok = true
  } finally {
    rmSync(toDir, { recursive: true, force: true })
    writePublicStatusFile(receipt, { ok, code: ok ? 'OK' : 'DAMAGED', line: ok ? 'Restore verified' : 'Restore failed', checkedAt: new Date().toISOString() })
  }
}

if (process.argv[1] && basename(process.argv[1]) === 'offsite-drill.mjs') {
  const args = parseArgs(process.argv.slice(2))
  try { drill(loadConfig(args.config), args.write) }
  catch { console.error('Restore check failed / Kiểm tra khôi phục thất bại'); process.exitCode = 1 }
}
