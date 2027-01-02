// What of a made app is the workspace's and what is the business's. The workspace's files are written down with their hash when they are
// laid down (`.os-kit.json`), so a newer workspace can take their place and never touches a line somebody wrote.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join, relative, resolve, sep } from 'node:path'

export const LOCK = '.os-kit.json'
export const DISK_POLICY = 'disk-policy.json'
/** The first apps hold it under an older name, by its shape: an update writes the new one and takes the old away. */
const lockIn = (folder) => (existsSync(join(folder, LOCK)) ? LOCK : readdirSync(folder).find((name) => OLDER.test(name)))
const OLDER = /^\.[a-z]+-os\.json$/, OLDER_WAITS = /^\.[a-z]+-os-new$/
/** The Library is a block of Data OS laid in its own kit-owned folder; what may leave the machine stays in `own/library/library.json`. */
export const LIBRARY = 'library/'
/** Kit-owned connectors live under `connect/<name>/`; each business's non-secret defaults stay in `own/<name>/config.ts`. */
export const CONNECT_PREFIX = 'connect/'
/** Written once for this business, and its own from then on. */
const THEIRS = /^(own\/|tests\/|public\/|data\/|index\.html$|package(-lock)?\.json$|\.gitignore$|\.os-kit|\.[a-z]+-os\.json$|disk-policy\.json$|src\/(first\.ts|trade\.ts|main\.tsx|main\.css)$)/
export const isTheirs = (path) => THEIRS.test(path)
/** What a language leaves beside our files when they run; never sent to anybody. */
export const leftBehind = (path) => /(^|[\\/])__pycache__([\\/]|$)/.test(path)
const NEVER = new Set(['.follow', '__pycache__', 'node_modules', 'dist', 'dist-server', '.git', '.online', 'data', '.os-kit-new', '.siso-update-back'])
export const hash = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 24)
export function filesIn(folder, from = folder) {
  return readdirSync(from, { withFileTypes: true }).flatMap((one) => (NEVER.has(one.name) || OLDER_WAITS.test(one.name) ? [] : one.isDirectory() ? filesIn(folder, join(from, one.name)) : [relative(folder, join(from, one.name)).split(sep).join('/')]))
}
/** Deterministic 16-hex fingerprint for a standalone non-git kit tree (e.g. a staged release tree before RELEASE.json is written). */
function stagedTreeHash(kit) {
  if (!existsSync(join(kit, 'bos/bin/new-os.mjs')) || !existsSync(join(kit, 'bos/workspace/src'))) return null
  const h = createHash('sha256')
  for (const file of ['package.json', 'bos/package.json']) {
    const at = join(kit, file)
    if (existsSync(at)) { h.update(file); h.update('\0'); h.update(readFileSync(at)); h.update('\0') }
  }
  for (const sub of ['bos/bin', 'bos/workspace/src']) {
    for (const file of filesIn(kit, join(kit, sub)).sort()) {
      h.update(file); h.update('\0'); h.update(readFileSync(join(kit, file))); h.update('\0')
    }
  }
  return h.digest('hex').slice(0, 16)
}
/** Which kit this is: a release by its number, any other by the tree git keeps it under, or a digest of a standalone non-git kit tree. */
export function versionOf(kit) {
  const release = join(kit, 'RELEASE.json'), tag = existsSync(release) && JSON.parse(readFileSync(release, 'utf8')).tag
  if (tag) return tag
  try { return execFileSync('git', ['-C', kit, 'rev-parse', '--short=16', 'HEAD:./'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() } catch {
    return /os-kit-([0-9a-f]{16})/.exec(basename(resolve(kit)))?.[1] ?? stagedTreeHash(kit) ?? 'unknown'
  }
}
/** Whether an app has the Library: its engine lies there, whoever laid it in. */
export const hasLibrary = (folder) => existsSync(join(folder, LIBRARY, 'engine/bin/data-os.mjs'))
/** Everything in a freshly laid app that is the workspace's, by its hash. */
export const laid = (folder, but = []) => Object.fromEntries(filesIn(folder).filter((path) => !isTheirs(path) && !but.includes(path)).sort().map((path) => [path, hash(readFileSync(join(folder, path)))]))
export const readLock = (folder) => {
  const name = lockIn(folder)
  return name ? JSON.parse(readFileSync(join(folder, name), 'utf8')) : null
}
/** Which regional parts an app has. Its lock says so. One from before that was written down is told by what lies there, or by the money and
 *  language it opened with (src/first.ts), as `resolveScaffoldPacks` tells a new one. An agency has none, whatever it speaks. */
export function packsOf(folder, lock = readLock(folder)) {
  if (lock?.packs) return lock.packs
  const first = join(folder, 'src/first.ts'), said = existsSync(first) ? readFileSync(first, 'utf8') : ''
  return { vietnam: existsSync(join(folder, 'packages/vietnam/country-pack.ts')) || (!/\bagencyOps\(/.test(said) && /"?\bcurrency"?:\s*["']VND["']|"?\blang"?:\s*["']vi["']/.test(said)) }
}
export const writeLock = (folder, lock) => {
  const old = lockIn(folder)
  // Each hash on the line under its file: beside a name with "key" or "token" in it, a secret scan takes it for one.
  writeFileSync(join(folder, LOCK), `${JSON.stringify(lock, null, 1).replace(/": ("[0-9a-f]{24}")/g, '":\n      $1')}\n`)
  if (old && old !== LOCK) rmSync(join(folder, old))
}

/** Disk OS policy for an Agency OS house: sacred databases/copies/uploads/keys (L0), reclaimable builds/caches (L1),
 *  cold archive to move off-host first (L3), fail-closed scratch (L4), and a growth cap on copies. Compatible with both
 *  siso-disk-os v2.4.2 and siso-disk 3.0.0; ignored on hosts without Disk OS. */
export function diskPolicyFor(folder, { copiesLimitGib = 2 } = {}) {
  const root = resolve(folder)
  const at = (...parts) => join(root, ...parts)
  return {
    tenant: 'business-os',
    use_catalog_defaults: false,
    scan_roots: [root, at('data')],
    sacred_paths: [
      at('data', 'business.db'),
      at('data', 'business.db-wal'),
      at('data', 'business.db-shm'),
      at('data', 'copies'),
      at('data', 'uploads'),
      at('data', 'keys'),
      at('data', 'seal.key'),
      at('data', 'library'),
      at('own'),
      at(LOCK),
    ],
    sqlite_watches: [at('data', 'business.db')],
    cache_paths: [
      at('dist'),
      at('dist-server'),
      at('.vite'),
      at('.cache'),
      at('data', 'rehearsal'),
    ],
    hibernation_dirs: ['node_modules', 'dist', 'dist-server', '.vite', '.turbo', '.cache'],
    scratch_roots: [at('scratch'), at('tmp')],
    archive_roots: [at('data', 'archive')],
    owners: {
      [at('data', 'copies')]: { owner: 'business-os', limit_gib: copiesLimitGib },
    },
    cache_keep_latest: [],
  }
}
