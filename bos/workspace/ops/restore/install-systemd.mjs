#!/usr/bin/env node
// origin: siso build. One-command installer for automated Agency OS off-server backups, daily retention clear-out,
// and health checks. Ensures `restic` is installed (distro package or pinned SHA-256 release, never piped to shell)
// and writes systemd service & timer units that run continuously and resume automatically after reboot.
//
// Usage:
//   node install-systemd.mjs --config <config.json> [--name bos-backup] [--unit-dir /etc/systemd/system]
//     [--user <linux-user>] [--restic-method auto|package|release] [--skip-restic] [--enable] [--dry-run]
import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from './common.mjs'
import { installRestic } from './install-restic.mjs'
import { NO_TARGET_MESSAGE, loadConfig } from './offsite-common.mjs'
import { DEFAULT_STATUS_FILE } from './offsite-status.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const BACKUP_SCRIPT = join(HERE, 'offsite-backup.mjs')
const PRUNE_SCRIPT = join(HERE, 'offsite-prune.mjs')
const STATUS_SCRIPT = join(HERE, 'offsite-status.mjs')

export function renderUnits({
  configPath,
  engine,
  name = 'bos-backup',
  user,
  intervalSec = 60,
  statusFile = DEFAULT_STATUS_FILE,
  nodeBin = process.execPath,
}) {
  const cfg = resolve(configPath)
  const resolvedStatusFile = resolve(statusFile)
  const userLine = user ? `User=${user}\n` : ''
  const stateDirLines =
    resolvedStatusFile.startsWith('/var/lib/bos-backup/')
      ? 'StateDirectory=bos-backup\nStateDirectoryMode=0755\n'
      : ''
  const units = {}

  if (engine === 'sqlite') {
    units[`${name}-restore.service`] = `[Unit]
Description=Verify the latest encrypted SQLite copy in a private directory
After=network-online.target ${name}.service
Wants=network-online.target

[Service]
Type=oneshot
${userLine}${stateDirLines}PrivateTmp=yes
UMask=0077
TimeoutStartSec=30min
ExecStart=${nodeBin} ${join(HERE, 'offsite-drill.mjs')} --config ${cfg} --write ${resolvedStatusFile}.restore
`
    units[`${name}-restore.timer`] = `[Timer]
OnActiveSec=5min
OnCalendar=*-*-* 02:00:00
RandomizedDelaySec=60s
Persistent=true

[Install]
WantedBy=timers.target
`
    units[`${name}.service`] = `[Unit]
Description=Agency OS encrypted off-server SQLite incremental backup
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
${userLine}Nice=10
IOSchedulingClass=best-effort
IOSchedulingPriority=6
ExecStart=${nodeBin} ${BACKUP_SCRIPT} --config ${cfg} --mode sqlite
`
    units[`${name}.timer`] = `[Unit]
Description=Run Agency OS encrypted off-server SQLite backup every ${intervalSec}s

[Timer]
OnBootSec=45s
OnActiveSec=5s
OnUnitActiveSec=${intervalSec}s
AccuracySec=5s
Persistent=true

[Install]
WantedBy=timers.target
`
  } else {
    units[`${name}-base.service`] = `[Unit]
Description=Agency OS encrypted off-server Postgres basebackup
After=network-online.target postgresql.service
Wants=network-online.target

[Service]
Type=oneshot
${userLine}Nice=10
IOSchedulingClass=best-effort
IOSchedulingPriority=6
ExecStart=${nodeBin} ${BACKUP_SCRIPT} --config ${cfg} --mode base
`
    units[`${name}-base.timer`] = `[Unit]
Description=Run Agency OS encrypted off-server Postgres basebackup daily

[Timer]
OnBootSec=120s
OnCalendar=daily
Persistent=true

[Install]
WantedBy=timers.target
`
  }

  // Daily clear-out (forget + prune) on its own timer so far-side storage stays bounded.
  units[`${name}-prune.service`] = `[Unit]
Description=Agency OS off-server backup retention clear-out (forget + prune)
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
${userLine}Nice=15
IOSchedulingClass=idle
ExecStart=${nodeBin} ${PRUNE_SCRIPT} --config ${cfg}
`
  units[`${name}-prune.timer`] = `[Unit]
Description=Run Agency OS off-server backup clear-out once a day

[Timer]
OnCalendar=*-*-* 03:15:00
RandomizedDelaySec=15m
Persistent=true

[Install]
WantedBy=timers.target
`

  units[`${name}-check.service`] = `[Unit]
Description=Agency OS off-server backup freshness, fullness & clear-out check (reads far side)
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
${userLine}${stateDirLines}ExecStart=${nodeBin} ${STATUS_SCRIPT} --config ${cfg} --write ${resolvedStatusFile} --max-age-sec 300 --json
`
  units[`${name}-check.timer`] = `[Unit]
Description=Verify Agency OS off-server backup arrives within 5 minutes and clear-out is fresh

[Timer]
OnActiveSec=30s
OnUnitActiveSec=300s
Persistent=true

[Install]
WantedBy=timers.target
`

  const archiveCommand =
    engine === 'postgres'
      ? `${nodeBin} ${BACKUP_SCRIPT} --config ${cfg} --mode wal --wal-path %p --wal-name %f`
      : null

  return { units, archiveCommand }
}

export async function installSystemd({
  configPath,
  name = 'bos-backup',
  unitDir = '/etc/systemd/system',
  user,
  statusFile = DEFAULT_STATUS_FILE,
  resticMethod = 'auto',
  skipRestic = false,
  enable = false,
  dryRun = false,
}) {
  const cfg = loadConfig(configPath)
  if (cfg.missing || !cfg.target) throw new Error(NO_TARGET_MESSAGE)

  const resticResult = skipRestic ? { status: 'skipped' } : await installRestic({ method: resticMethod, dryRun })

  const { units, archiveCommand } = renderUnits({
    configPath,
    engine: cfg.engine,
    name,
    user,
    intervalSec: Number(cfg.interval_sec ?? 60),
    statusFile,
  })

  const written = []
  const dir = resolve(unitDir)
  const resolvedStatusFile = resolve(statusFile)
  if (!dryRun) {
    mkdirSync(dir, { recursive: true })
    // Ensure the status file directory exists and is world-traversable (0755) so the web app can read status.json
    // without any access to /etc/bos-backup (0700).
    const statusDir = dirname(resolvedStatusFile)
    try {
      mkdirSync(statusDir, { recursive: true, mode: 0o755 })
      chmodSync(statusDir, 0o755)
    } catch { /* systemd StateDirectory=bos-backup creates it on boot if installer runs non-root */ }
    for (const [filename, content] of Object.entries(units)) {
      const p = join(dir, filename)
      writeFileSync(p, content, { mode: 0o644 })
      chmodSync(p, 0o644)
      written.push(p)
    }
    if (enable) {
      const timers = Object.keys(units).filter((u) => u.endsWith('.timer'))
      execFileSync('systemctl', ['daemon-reload'], { stdio: 'inherit' })
      execFileSync('systemctl', ['enable', '--now', ...timers], { stdio: 'inherit' })
    }
  }

  return {
    event: 'bos.offsite.install_systemd',
    engine: cfg.engine,
    restic: resticResult,
    unit_dir: dir,
    status_file: resolvedStatusFile,
    dry_run: dryRun,
    enabled: enable && !dryRun,
    units: dryRun ? units : written,
    ...(archiveCommand ? { postgres_archive_command: archiveCommand } : {}),
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (!args.config) {
    console.error('Usage: node install-systemd.mjs --config <config.json> [--name bos-backup] [--unit-dir /etc/systemd/system] [--status-file /var/lib/bos-backup/status.json] [--user <user>] [--restic-method auto|package|release] [--skip-restic] [--enable] [--dry-run]')
    process.exit(2)
  }
  const res = await installSystemd({
    configPath: args.config,
    name: args.name || 'bos-backup',
    unitDir: args['unit-dir'] || '/etc/systemd/system',
    user: args.user,
    statusFile: args['status-file'] || DEFAULT_STATUS_FILE,
    resticMethod: args['restic-method'] || 'auto',
    skipRestic: Boolean(args['skip-restic']),
    enable: Boolean(args.enable),
    dryRun: Boolean(args['dry-run']),
  })
  console.log(JSON.stringify(res, null, 2))
}

if (process.argv[1] && basename(process.argv[1]) === 'install-systemd.mjs') {
  main().catch((err) => {
    console.error(err.message)
    process.exit(1)
  })
}
