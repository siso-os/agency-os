#!/usr/bin/env node
// origin: siso build. The timers of `install-systemd.mjs` for a Mac: copies every minute, a daily clear-out, a check every five minutes and a nightly
// test restore, as LaunchDaemons. They run with nobody signed in and start again after a restart. A run that fell into the Mac's sleep comes once it wakes.
//
// Usage:
//   sudo node install-launchd.mjs --config <config.json> --user <mac-user> [--name bos-backup] [--dir /Library/LaunchDaemons]
//     [--status-file <file>] [--log-dir <folder>] [--restic-method auto|package|release] [--skip-restic] [--enable] [--dry-run]
import { execFileSync } from 'node:child_process'
import { chmodSync, chownSync, mkdirSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from './common.mjs'
import { installRestic } from './install-restic.mjs'
import { NO_TARGET_MESSAGE, loadConfig } from './offsite-common.mjs'
import { DEFAULT_STATUS_FILE } from './offsite-status.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const text = (one) => String(one).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const value = (one) => typeof one === 'number' ? `<integer>${one}</integer>`
  : typeof one === 'boolean' ? `<${one}/>`
    : Array.isArray(one) ? `<array>${one.map(value).join('')}</array>`
      : typeof one === 'object' ? `<dict>${Object.entries(one).map(([key, each]) => `<key>${text(key)}</key>${value(each)}`).join('')}</dict>`
        : `<string>${text(one)}</string>`
const plist = (one) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">${value(one)}</plist>
`

export function renderDaemons({ configPath, name = 'bos-backup', user, intervalSec = 60, statusFile = DEFAULT_STATUS_FILE, logDir = '/Library/Logs/bos-backup', nodeBin = process.execPath }) {
  if (!/^[\w.-]+$/.test(name)) throw new Error('--name may only have letters, numbers, dots and dashes')
  const cfg = resolve(configPath), status = resolve(statusFile), logs = resolve(logDir), all = {}
  const job = (id, script, args, when) => {
    const label = `${name}${id}`
    all[`${label}.plist`] = plist({
      Label: label, ProgramArguments: [nodeBin, join(HERE, script), '--config', cfg, ...args], ...(user ? { UserName: user } : {}),
      // launchd gives a job almost no PATH, and `restic` from Homebrew lies in one of these.
      EnvironmentVariables: { PATH: '/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin' },
      ProcessType: 'Background', LowPriorityIO: true, Umask: 63, StandardOutPath: join(logs, `${label}.log`), StandardErrorPath: join(logs, `${label}.log`), ...when,
    })
  }
  job('', 'offsite-backup.mjs', ['--mode', 'sqlite'], { RunAtLoad: true, StartInterval: intervalSec })
  job('-check', 'offsite-status.mjs', ['--write', status], { RunAtLoad: true, StartInterval: 300 })
  job('-prune', 'offsite-prune.mjs', [], { StartCalendarInterval: { Hour: 3, Minute: 15 } })
  job('-restore', 'offsite-drill.mjs', ['--write', `${status}.restore`], { StartCalendarInterval: { Hour: 2, Minute: 0 } })
  return all
}

export async function installLaunchd({ configPath, name = 'bos-backup', dir = '/Library/LaunchDaemons', user, statusFile = DEFAULT_STATUS_FILE, logDir = '/Library/Logs/bos-backup', resticMethod = 'auto', skipRestic = false, enable = false, dryRun = false }) {
  const cfg = loadConfig(configPath)
  if (cfg.missing || !cfg.target) throw new Error(NO_TARGET_MESSAGE)
  if (cfg.engine !== 'sqlite') throw new Error('On a Mac only the business in one file (sqlite) is copied by these timers.')
  if (!user) throw new Error('Say with --user which Mac user runs Agency OS, so the copies are not made by root.')
  const restic = skipRestic ? { status: 'skipped' } : await installRestic({ method: resticMethod, dryRun })
  const daemons = renderDaemons({ configPath, name, user, intervalSec: Number(cfg.interval_sec ?? 60), statusFile, logDir }), written = []
  if (!dryRun) {
    const id = (flag) => Number(execFileSync('id', [flag, user], { encoding: 'utf8' }).trim()), owner = process.getuid?.() === 0 ? [id('-u'), id('-g')] : null
    // Both are written by that user. The app reads the status and nothing else of the backup.
    for (const folder of [dirname(resolve(statusFile)), resolve(logDir)]) { mkdirSync(folder, { recursive: true, mode: 0o755 }); if (owner) chownSync(folder, ...owner) }
    mkdirSync(resolve(dir), { recursive: true })
    for (const [file, content] of Object.entries(daemons)) {
      const path = join(resolve(dir), file)
      // launchd refuses a file that others may write.
      writeFileSync(path, content, { mode: 0o644 }); chmodSync(path, 0o644); written.push(path)
      if (!enable) continue
      try { execFileSync('launchctl', ['bootout', `system/${file.slice(0, -6)}`], { stdio: 'ignore' }) } catch { /* it was not there yet */ }
      execFileSync('launchctl', ['bootstrap', 'system', path], { stdio: 'inherit' })
    }
  }
  return { event: 'bos.offsite.install_launchd', restic, status_file: resolve(statusFile), dry_run: dryRun, enabled: enable && !dryRun, daemons: dryRun ? daemons : written }
}

if (process.argv[1] && basename(process.argv[1]) === 'install-launchd.mjs') {
  const args = parseArgs(process.argv.slice(2))
  if (!args.config || !args.user) { console.error('Usage: sudo node install-launchd.mjs --config <config.json> --user <mac-user> [--enable] [--dry-run]'); process.exit(2) }
  installLaunchd({ configPath: args.config, name: args.name, dir: args.dir, user: args.user, statusFile: args['status-file'], logDir: args['log-dir'], resticMethod: args['restic-method'], skipRestic: Boolean(args['skip-restic']), enable: Boolean(args.enable), dryRun: Boolean(args['dry-run']) })
    .then((done) => console.log(JSON.stringify(done, null, 2))).catch((error) => { console.error(error.message); process.exit(1) })
}
