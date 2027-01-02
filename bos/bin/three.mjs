// The three versions of one file: the one an app was made with, the one it has now and the one of today's kit. An update and a give
// both lay them together line by line, so neither side's work is written over by the other's.
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, relative, sep } from 'node:path'
import { PACKAGES } from '../vite.mjs'
import { CONNECT_PREFIX, LIBRARY, hash, versionOf } from './laid.mjs'

export const BACK_DIR = '.siso-update-back'
export const WAITS = '.os-kit-new'
export const TAG_RE = /^v\d+\.\d+\.\d+$/
export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
const matchesHash = (bytes, wanted) => (wanted.length === 64 ? sha256(bytes) === wanted : hash(bytes) === wanted)
export const bytesAt = (folder, path) => (existsSync(join(folder, path)) ? readFileSync(join(folder, path)) : null)
/** A picture, a font, a packed file: nothing a line can be compared in. */
export const isBinary = (bytes) => bytes.subarray(0, 8000).includes(0)

class ChecksumError extends Error {}

function walkRel(dir, base = dir, out = []) {
  for (const one of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, one.name)
    if (one.isDirectory()) walkRel(p, base, out)
    else if (one.isFile()) out.push(relative(base, p).split(sep).join('/'))
  }
  return out
}

function verifyReleaseDir(dir, tag) {
  const relPath = join(dir, 'RELEASE.json')
  if (!existsSync(relPath)) throw new ChecksumError(`${tag}: RELEASE.json is missing`)
  const rel = JSON.parse(readFileSync(relPath, 'utf8'))
  if (rel.tag !== tag) throw new ChecksumError(`the RELEASE.json of ${tag} says ${rel.tag}`)
  const files = rel.files || {}
  for (const [f, want] of Object.entries(files)) {
    const p = join(dir, f)
    if (!existsSync(p) || sha256(readFileSync(p)) !== want) throw new ChecksumError(`${tag}: ${f} differs from its RELEASE.json`)
  }
  for (const f of walkRel(dir)) {
    if (f !== 'RELEASE.json' && f !== '.tarball-sha256' && !(f in files)) throw new ChecksumError(`${tag}: ${f} is not in its RELEASE.json`)
  }
}

function parseSum(sums, name, tag) {
  const want = sums.split('\n').map((l) => l.trim().split(/\s+\*?/)).find((p) => p[1] === name)?.[0]
  if (!want) throw new ChecksumError(`SHA256SUMS of ${tag} has no line for ${name}`)
  return want
}

function unpackVerified({ tgz, sums, tag, name, target }) {
  const want = parseSum(sums, name, tag)
  if (sha256(tgz) !== want) throw new ChecksumError(`${name} does not match SHA256SUMS`)
  const parent = dirname(target)
  mkdirSync(parent, { recursive: true })
  const stage = mkdtempSync(join(parent, `.unpack-${tag}-`))
  const tgzPath = join(stage, name)
  const unpacked = join(stage, 'tree')
  try {
    mkdirSync(unpacked)
    writeFileSync(tgzPath, tgz)
    execFileSync('tar', ['-xzf', tgzPath, '-C', unpacked], { stdio: ['ignore', 'ignore', 'pipe'] })
    verifyReleaseDir(unpacked, tag)
    writeFileSync(join(unpacked, '.tarball-sha256'), `${want}\n`)
    rmSync(target, { recursive: true, force: true })
    try { renameSync(unpacked, target) } catch { cpSync(unpacked, target, { recursive: true }) }
    return target
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
}

function githubToken() {
  if (process.env.SISO_BLOCKS_TOKEN) return process.env.SISO_BLOCKS_TOKEN.trim()
  const r = spawnSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  return r.status === 0 ? r.stdout.trim() : ''
}

function isCachedRelease(target, tag) {
  const relPath = join(target, 'RELEASE.json')
  if (!existsSync(relPath)) return false
  try { return JSON.parse(readFileSync(relPath, 'utf8')).tag === tag } catch { return false }
}

const REPO = () => process.env.SISO_BLOCKS_REPO ?? 'siso-os/agency-os'

/** One question to GitHub. The token goes along in a file only this account can read, never on the command line. */
function askGithub(work, tok) {
  const header = join(work, 'auth.h')
  writeFileSync(header, `Authorization: Bearer ${tok}\n`, { mode: 0o600 })
  return (url, accept, out) => spawnSync('curl', ['-fsSL', '--max-time', '300', '-H', `@${header}`, '-H', `Accept: ${accept}`, '-H', 'User-Agent: siso-blocks', url, '-o', out], { stdio: 'ignore' }).status === 0
}

/** The tag of the newest published release, or null when GitHub could not be asked. */
export function newestRelease({ repo = REPO() } = {}) {
  if (process.env.SISO_BLOCKS_OFFLINE === '1') return null
  const tok = githubToken()
  if (!tok) return null
  const work = mkdtempSync(join(tmpdir(), 'siso-release-newest-'))
  try {
    const out = join(work, 'latest.json')
    if (!askGithub(work, tok)(`https://api.github.com/repos/${repo}/releases/latest`, 'application/vnd.github+json', out)) return null
    const tag = JSON.parse(readFileSync(out, 'utf8')).tag_name
    return TAG_RE.test(tag ?? '') ? tag : null
  } catch { return null } finally { rmSync(work, { recursive: true, force: true }) }
}

/** Fetch a published release by tag, check its tarball against SHA256SUMS and every file against RELEASE.json, and keep it in the cache folder.
 *  Uses SISO_BLOCKS_FROM=<dir> when set (no network). Returns the unpacked release folder, or null if not available. Throws on checksum mismatch. */
export function fetchRelease(tag, { cacheDir, fromDir, repo } = {}) {
  if (!TAG_RE.test(tag ?? '')) return null
  const cache = cacheDir ?? process.env.SISO_BLOCKS_CACHE ?? join(homedir(), '.cache', 'siso-blocks', 'releases')
  const target = join(cache, tag)
  const name = `siso-blocks-${tag}.tar.gz`
  const from = fromDir ?? process.env.SISO_BLOCKS_FROM

  if (from) {
    const dir = join(from, tag), tgzPath = join(dir, name), sumsPath = join(dir, 'SHA256SUMS')
    if (!existsSync(tgzPath) || !existsSync(sumsPath)) return isCachedRelease(target, tag) ? target : null
    const sums = readFileSync(sumsPath, 'utf8')
    const want = parseSum(sums, name, tag)
    if (isCachedRelease(target, tag) && existsSync(join(target, '.tarball-sha256')) && readFileSync(join(target, '.tarball-sha256'), 'utf8').trim() === want) return target
    return unpackVerified({ tgz: readFileSync(tgzPath), sums, tag, name, target })
  }

  if (isCachedRelease(target, tag)) return target
  if (process.env.SISO_BLOCKS_OFFLINE === '1') return null
  const tok = githubToken()
  if (!tok) return null

  const slug = repo ?? REPO()
  const work = mkdtempSync(join(tmpdir(), 'siso-release-fetch-'))
  try {
    const curl = askGithub(work, tok)
    const metaPath = join(work, 'release.json')
    if (!curl(`https://api.github.com/repos/${slug}/releases/tags/${tag}`, 'application/vnd.github+json', metaPath)) return null
    const meta = JSON.parse(readFileSync(metaPath, 'utf8'))
    const asset = (n) => (meta.assets || []).find((a) => a.name === n)?.url
    const tgzUrl = asset(name), sumsUrl = asset('SHA256SUMS')
    if (!tgzUrl || !sumsUrl) return null
    const tgzOut = join(work, name), sumsOut = join(work, 'SHA256SUMS')
    if (!curl(tgzUrl, 'application/octet-stream', tgzOut) || !curl(sumsUrl, 'application/octet-stream', sumsOut)) return null
    return unpackVerified({ tgz: readFileSync(tgzOut), sums: readFileSync(sumsOut, 'utf8'), tag, name, target })
  } catch (err) {
    if (err instanceof ChecksumError) throw err
    return null
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}

/** `mine` with what changed from `was` to `next` laid into it: the bytes, and in how many places both changed the same lines. */
export function layTogether({ mine, was, next, names = ['this app', 'the kit it was made with', 'the kit today'] }, beside) {
  if (mine.equals(next) || was.equals(next)) return { bytes: mine, clash: 0 }
  if (mine.equals(was)) return { bytes: next, clash: 0 }
  if ([mine, was, next].some(isBinary)) return { bytes: next, clash: 1 }
  const at = mkdtempSync(join(beside, 'three-')), files = [mine, was, next].map((bytes, n) => { const file = join(at, `${n}`); writeFileSync(file, bytes); return file })
  const { status, stdout, stderr } = spawnSync('git', ['merge-file', '-p', '--diff3', ...names.flatMap((name) => ['-L', name]), ...files], { maxBuffer: 1 << 28 })
  rmSync(at, { recursive: true })
  if (status === null || status > 127) throw new Error(`git could not lay the versions together: ${String(stderr).trim().split('\n')[0]}`)
  return { bytes: stdout, clash: status }
}
/** Where the kit keeps now what an app changed in its old place. In each place marked in a file, the lines the business changed or took away are looked for in every file of
 * today's kit; for a line it only added, the ones beside it; and when none of those is anywhere, whatever else stood there. `today` is each path with its lines. The files
 * that have them, the likeliest first; none when they are simply written another way. */
export function wentTo(marked, today) {
  const near = new Map(), around = new Map(), trimmed = (text) => text.split('\n').map((line) => line.trim())
  for (const [, ours, before, after] of String(marked).matchAll(/^<{7}[^\n]*\n([\s\S]*?)^\|{7}[^\n]*\n([\s\S]*?)^={7}\n([\s\S]*?)^>{7}/gm)) {
    const mine = trimmed(ours), was = trimmed(before), had = new Set(was), kept = new Set(mine), still = new Set(trimmed(after))
    const vote = (votes, line) => { if (line.length < 30 || still.has(line)) return; const homes = [...today].filter(([, lines]) => lines.has(line)); if (homes.length < 4) for (const [path] of homes) votes.set(path, (votes.get(path) ?? 0) + 1) }
    const changed = was.filter((line) => !kept.has(line)), beside = mine.flatMap((line, n) => (had.has(line) ? [] : [mine.slice(0, n).findLast((one) => had.has(one)), mine.slice(n + 1).find((one) => had.has(one))])).filter((line) => line !== undefined)
    for (const line of changed.length ? changed : beside) vote(near, line)
    for (const line of was) vote(around, line)
  }
  return [...(near.size ? near : around)].sort((a, b) => b[1] - a[1]).map(([path]) => path).slice(0, 3)
}
/** A file the last update could not lay together stays open until somebody settled it: they took it out of `.os-kit-new/`. */
export const isOpen = (folder, lock, path) => !!lock?.open?.[path] && (existsSync(join(folder, WAITS, path)) || !existsSync(join(folder, WAITS)))
/** The hash of the kit's file that this app's own one started from. */
export const startOf = (folder, lock, path) => (isOpen(folder, lock, path) ? lock.open[path].was : lock?.files[path])
/** Where a file of an app lives in the kit; nothing for one that is written new for each app, packed, or another house's. */
export const homeOf = (path) => (path.startsWith('src/') ? `bos/workspace/${path}` : PACKAGES.some((part) => path.startsWith(`blocks/${part}/`)) ? path.slice(7) : path.startsWith(CONNECT_PREFIX) ? `bos/workspace/${path}` : null)
/** The same for the Library, out of Data OS: what asks for the workspace by its package there asks for it beside itself in an app. */
const inDataOs = (path) => (path.startsWith(`${LIBRARY}engine/`) ? path.slice(LIBRARY.length + 7) : `business-os/${path.slice(LIBRARY.length)}`)
const asLaid = (path, bytes) => (path.startsWith(`${LIBRARY}engine/`) || !/\.tsx?$/.test(path) ? bytes : Buffer.from(bytes.toString().replaceAll("'@siso-blocks/bos/workspace/src/", "'../src/")))
/** A file as the app's own repository once held it, when that is to the letter what the kit laid down: a business that keeps itself in git carries every kit it ever took,
 * and needs neither that kit nor its number. */
export function onceHeld(folder, path, wanted) {
  const git = (...args) => { const { status, stdout } = spawnSync('git', ['-C', folder, ...args], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }); return status === 0 ? stdout : null }
  const lines = String(git('log', '--format=', '--raw', '--no-abbrev', '--no-renames', '--', path) ?? '').split('\n')
  for (const blob of new Set(lines.flatMap((line) => line.split(/\s/).slice(2, 4)))) if (/^[0-9a-f]{40,64}$/.test(blob) && /[1-9a-f]/.test(blob)) { const bytes = git('cat-file', 'blob', blob); if (bytes && matchesHash(bytes, wanted)) return bytes }
  return null
}
/** Reads the kit's files as they were when an app took them: kit git history first, then client git history, then the published release named in the lock.
 *  A file counts only when its hash matches to the letter. Null when none of the three has it. */
export function olderKit({ folder, lock, beside, kit, dress = () => {} }) {
  const made = new Map(), released = new Map(), repos = [kit, process.env.KIT_REPO].filter(Boolean)
  const repoOf = (version) => (/^(?:[0-9a-f]{7,40}|v\d+\.\d+\.\d+)$/.test(version ?? '') ? repos.find((one) => spawnSync('git', ['-C', one, 'cat-file', '-e', `${version}^{tree}`], { stdio: 'ignore' }).status === 0) : undefined)
  const kept = (version, home) => {
    const repo = made.get(version).repo
    const direct = spawnSync('git', ['-C', repo, 'cat-file', 'blob', `${version}:${home}`], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] })
    if (direct.status === 0) return direct.stdout
    const prefix = spawnSync('git', ['-C', repo, 'rev-parse', '--show-prefix'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    const p = prefix.status === 0 ? prefix.stdout.trim().replace(/\/$/, '') : ''
    if (!p) return null
    const prefixed = spawnSync('git', ['-C', repo, 'cat-file', 'blob', `${version}:${p}/${home}`], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] })
    return prefixed.status === 0 ? prefixed.stdout : null
  }
  const again = (version, fromDir) => {
    const app = join(beside, `was-${version}-${fromDir ? 'rel' : 'git'}`)
    let from = fromDir
    if (!from) {
      from = join(beside, `kit-${version}`)
      const tar = join(beside, `${version}.tar`); mkdirSync(from)
      const top = execFileSync('git', ['-C', made.get(version).repo, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim()
      execFileSync('git', ['-C', top, 'archive', '-o', tar, version]); execFileSync('tar', ['-xf', tar, '-C', from]); rmSync(tar)
    }
    if (existsSync(join(from, 'bos/bin/new-os.mjs')) && spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', join(from, 'bos/bin/new-os.mjs'), app, '--name', lock.name], { stdio: 'ignore' }).status === 0) dress(app)
    return app
  }
  // An app from before the connectors were kept count of has no hash of theirs: the number of its kit says what lay there.
  const asks = (path, wanted) => !!wanted || path.startsWith(CONNECT_PREFIX)
  const fromKit = (path) => {
    const library = path.startsWith(LIBRARY), version = isOpen(folder, lock, path) ? lock.open[path].kit : library ? lock.library : lock.pending ?? lock.kit, wanted = startOf(folder, lock, path), home = library ? inDataOs(path) : homeOf(path); if (!asks(path, wanted)) return null
    if (!made.has(version)) made.set(version, { repo: repoOf(version) })
    const old = made.get(version); if (!old.repo) return null
    const from = home && kept(version, home), bytes = home ? from && (library ? asLaid(path, from) : from) : bytesAt(old.app ??= again(version), path)
    return bytes && (!wanted || matchesHash(bytes, wanted)) ? bytes : null
  }
  let current
  const fromCurrentKit = (path) => {
    if (path.startsWith(LIBRARY) || !kit) return null
    const version = isOpen(folder, lock, path) ? lock.open[path].kit : lock.pending ?? lock.kit, wanted = startOf(folder, lock, path), home = homeOf(path)
    if (!asks(path, wanted) || !version || version === 'unknown') return null
    current ??= { version: versionOf(kit) }
    if (current.version !== version) return null
    const bytes = home ? bytesAt(kit, home) : bytesAt(current.app ??= again(version, kit), path)
    return bytes && (!wanted || matchesHash(bytes, wanted)) ? bytes : null
  }
  const fromRelease = (path) => {
    if (path.startsWith(LIBRARY)) return null
    const version = isOpen(folder, lock, path) ? lock.open[path].kit : lock.pending ?? lock.kit, wanted = startOf(folder, lock, path), home = homeOf(path)
    if (!asks(path, wanted) || !TAG_RE.test(version ?? '')) return null
    if (!released.has(version)) released.set(version, { dir: fetchRelease(version) })
    const rel = released.get(version); if (!rel.dir) return null
    const bytes = home ? bytesAt(rel.dir, home) : bytesAt(rel.app ??= again(version, rel.dir), path)
    return bytes && (!wanted || matchesHash(bytes, wanted)) ? bytes : null
  }
  return (path) => { const wanted = startOf(folder, lock, path); return asks(path, wanted) ? fromKit(path) ?? fromCurrentKit(path) ?? (wanted ? onceHeld(folder, path, wanted) : null) ?? fromRelease(path) : null }
}
