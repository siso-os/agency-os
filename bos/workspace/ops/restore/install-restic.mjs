#!/usr/bin/env node
// origin: siso build. Safe restic installer for fresh Agency OS servers.
// Installs restic via the distro package manager (apt/dnf/yum/apk/pacman/brew) OR from the official
// pinned GitHub release verified against its hardcoded SHA-256 digest. Never pipes anything from the
// internet into a shell.
//
// Usage:
//   node install-restic.mjs [--method auto|package|release] [--dest /usr/local/bin/restic] [--force] [--dry-run]
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { parseArgs } from './common.mjs'
import { findResticBin } from './offsite-common.mjs'

export const RESTIC_VERSION = '0.20.0'

// Official SHA256SUMS from https://github.com/restic/restic/releases/download/v0.20.0/SHA256SUMS
export const RESTIC_SHA256 = {
  linux_amd64: '0ccd9fa7885074a24603b051e01bf9bd8b5e45d6a1791e9d9887e9e9372107f7',
  linux_arm64: '1188daded239bccb5952a01d2ad33e77a0d3dc34f9d9fc1e7fdda618d44938ef',
  darwin_amd64: '21f0070ef2bc6f3da2e33c070628e3e026e5237ba5fcddb1f9e0e8cabdd809d5',
  darwin_arm64: '0962c515acd9fb6937a658e9d8505200f72a6a0c6a2d334c0290b8002377dfb7',
}

export function platformKey(platform = process.platform, arch = process.arch) {
  const osMap = { linux: 'linux', darwin: 'darwin' }
  const archMap = { x64: 'amd64', arm64: 'arm64' }
  const os = osMap[platform]
  const a = archMap[arch]
  if (!os || !a) throw new Error(`Unsupported platform/arch for pinned restic release: ${platform}/${arch}`)
  return `${os}_${a}`
}

export function releaseDownloadInfo(platform = process.platform, arch = process.arch) {
  const key = platformKey(platform, arch)
  const sha256 = RESTIC_SHA256[key]
  if (!sha256) throw new Error(`No pinned SHA-256 digest for ${key}`)
  const filename = `restic_${RESTIC_VERSION}_${key}.bz2`
  const url = `https://github.com/restic/restic/releases/download/v${RESTIC_VERSION}/${filename}`
  return { version: RESTIC_VERSION, key, filename, url, sha256 }
}

export function verifyFileSha256(filePath, expectedHex) {
  const actual = createHash('sha256').update(readFileSync(filePath)).digest('hex')
  if (actual !== expectedHex.toLowerCase()) {
    throw new Error(`SHA-256 mismatch for ${basename(filePath)}: expected ${expectedHex}, got ${actual}`)
  }
  return actual
}

function commandExists(cmd) {
  try {
    execFileSync('which', [cmd], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

export function detectPackageManager() {
  if (process.platform === 'linux') {
    if (commandExists('apt-get')) return { name: 'apt-get', steps: [['apt-get', ['update', '-qq']], ['apt-get', ['install', '-y', '-qq', 'restic']]], env: { DEBIAN_FRONTEND: 'noninteractive' } }
    if (commandExists('dnf')) return { name: 'dnf', steps: [['dnf', ['install', '-y', '-q', 'restic']]], env: {} }
    if (commandExists('yum')) return { name: 'yum', steps: [['yum', ['install', '-y', '-q', 'restic']]], env: {} }
    if (commandExists('apk')) return { name: 'apk', steps: [['apk', ['add', '--no-cache', 'restic']]], env: {} }
    if (commandExists('pacman')) return { name: 'pacman', steps: [['pacman', ['-Sy', '--noconfirm', 'restic']]], env: {} }
  }
  if (process.platform === 'darwin' && commandExists('brew')) {
    return { name: 'brew', steps: [['brew', ['install', 'restic']]], env: {} }
  }
  return null
}

function readResticVersion(binPath) {
  return execFileSync(binPath, ['version'], { encoding: 'utf8', timeout: 10_000 }).trim()
}

export async function installRestic({ method = 'auto', dest = '/usr/local/bin/restic', force = false, dryRun = false } = {}) {
  const destPath = resolve(dest)
  const customDest = dest !== '/usr/local/bin/restic'

  if (!force) {
    if (customDest && existsSync(destPath)) {
      return { event: 'bos.offsite.install_restic', status: 'already_installed', path: destPath, version: readResticVersion(destPath) }
    }
    if (!customDest) {
      try {
        const existing = findResticBin()
        return { event: 'bos.offsite.install_restic', status: 'already_installed', path: existing, version: readResticVersion(existing) }
      } catch { /* not installed yet */ }
    }
  }

  if (!['auto', 'package', 'release'].includes(method)) {
    throw new Error(`--method must be auto, package, or release (got ${method})`)
  }

  // 1. Distro package manager (when requested or auto on default path).
  const pm = !customDest ? detectPackageManager() : null
  if (method === 'package' || (method === 'auto' && pm)) {
    if (!pm) throw new Error('No supported distro package manager found; re-run with --method release')
    if (dryRun) {
      return {
        event: 'bos.offsite.install_restic',
        status: 'dry_run',
        method: 'package',
        package_manager: pm.name,
        commands: pm.steps.map(([bin, args]) => [bin, ...args].join(' ')),
      }
    }
    try {
      for (const [bin, args] of pm.steps) {
        execFileSync(bin, args, { env: { ...process.env, ...pm.env }, stdio: 'inherit', timeout: 180_000 })
      }
      const installed = findResticBin()
      return {
        event: 'bos.offsite.install_restic',
        status: 'installed',
        method: 'package',
        package_manager: pm.name,
        path: installed,
        version: readResticVersion(installed),
      }
    } catch (err) {
      if (method === 'package') throw err
      // Fall back to pinned release verified by SHA-256.
    }
  }

  // 2. Pinned official GitHub release verified by SHA-256 (never piped into a shell).
  const info = releaseDownloadInfo()
  if (dryRun) {
    return {
      event: 'bos.offsite.install_restic',
      status: 'dry_run',
      method: 'release',
      version: info.version,
      url: info.url,
      sha256: info.sha256,
      dest: destPath,
    }
  }

  const stage = mkdtempSync(join(tmpdir(), 'bos-restic-install-'))
  try {
    const bz2Path = join(stage, info.filename)
    const binStage = join(stage, 'restic')
    const resp = await fetch(info.url, { redirect: 'follow' })
    if (!resp.ok) throw new Error(`Failed to download ${info.url}: HTTP ${resp.status}`)
    const buf = Buffer.from(await resp.arrayBuffer())
    writeFileSync(bz2Path, buf, { mode: 0o600 })

    // Verify exact SHA-256 before unpacking or executing anything.
    const verifiedSha = verifyFileSha256(bz2Path, info.sha256)

    // Decompress using bzip2/bunzip2 without invoking a shell.
    const decompressed = execFileSync('bzip2', ['-dc', bz2Path], { maxBuffer: 128 << 20, timeout: 60_000 })
    writeFileSync(binStage, decompressed, { mode: 0o755 })
    chmodSync(binStage, 0o755)

    // Verify the unpacked binary responds cleanly before moving into place.
    const version = readResticVersion(binStage)
    mkdirSync(dirname(destPath), { recursive: true })
    try {
      renameSync(binStage, destPath)
    } catch {
      copyFileSync(binStage, destPath)
      chmodSync(destPath, 0o755)
    }

    return {
      event: 'bos.offsite.install_restic',
      status: 'installed',
      method: 'release',
      version,
      pinned_version: info.version,
      sha256: verifiedSha,
      path: destPath,
    }
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const res = await installRestic({
    method: args.method || 'auto',
    dest: args.dest || '/usr/local/bin/restic',
    force: Boolean(args.force),
    dryRun: Boolean(args['dry-run']),
  })
  console.log(JSON.stringify(res, null, 2))
}

if (process.argv[1] && basename(process.argv[1]) === 'install-restic.mjs') {
  main().catch((err) => {
    console.error(err.message)
    process.exit(1)
  })
}
