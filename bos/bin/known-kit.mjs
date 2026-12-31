// Identify an app's starting kit by comparing its file hashes against known kits
// (cached or local published releases, the current kit, and git history). Never guesses silently.
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { hash, isTheirs, laid, versionOf } from './laid.mjs'
import { fetchRelease, homeOf, sha256, TAG_RE } from './three.mjs'

const LEGACY_OWN_RE = /^own\/(library|whatsapp|client-desk|task-os)\//
const PREFERRED_ANCHORS = [
  'src/server/server.ts',
  'src/os.tsx',
  'src/base/kinds.ts',
  'src/server/steps.ts',
  'src/hands/tools.ts',
  'src/home/home.tsx',
  'src/home/first.tsx',
]
const MIN_RATIO = 0.8

const sameHash = (a, b) => Boolean(a && b) && (a === b || (a.length >= 24 && b.length >= 24 && (a.startsWith(b) || b.startsWith(a))))
const shortHash = (h) => h.slice(0, 24)

/** Extract comparable [appPath, hash24, homePath] entries from lock.files, or from disk when lock.files is empty. */
function comparableEntries(folder, lock) {
  const raw = lock?.files && Object.keys(lock.files).length ? lock.files : laid(folder)
  const out = []
  for (const [path, h] of Object.entries(raw).sort(([a], [b]) => a.localeCompare(b))) {
    if (!h || LEGACY_OWN_RE.test(path) || isTheirs(path)) continue
    const home = homeOf(path)
    if (home) out.push([path, shortHash(h), home])
  }
  return out
}

function readReleaseJson(dir) {
  const file = join(dir, 'RELEASE.json')
  if (!existsSync(file)) return null
  try {
    const data = JSON.parse(readFileSync(file, 'utf8'))
    if (TAG_RE.test(data?.tag ?? '') && data.files && typeof data.files === 'object') return data
  } catch { /* ignore unreadable release metadata */ }
  return null
}

function scoreMap(entries, map) {
  let matched = 0
  const files = {}
  for (const [appPath, wanted, home] of entries) {
    const got = map[home]
    if (!got) continue
    files[appPath] = shortHash(got)
    if (sameHash(got, wanted)) matched += 1
  }
  return { matched, files }
}

function collectReleaseCandidates(entries, { cacheDir, fromDir } = {}) {
  const out = new Map()
  const cache = cacheDir ?? process.env.SISO_BLOCKS_CACHE ?? join(homedir(), '.cache', 'siso-blocks', 'releases')
  const from = fromDir ?? process.env.SISO_BLOCKS_FROM

  const addRelease = (rel, source) => {
    if (!rel || out.has(rel.tag)) return
    const { matched, files } = scoreMap(entries, rel.files)
    if (matched > 0) out.set(rel.tag, { kit: rel.tag, matched, total: entries.length, source, files })
  }

  if (cache && existsSync(cache)) {
    for (const one of readdirSync(cache, { withFileTypes: true })) {
      if (!one.isDirectory() || !TAG_RE.test(one.name)) continue
      addRelease(readReleaseJson(join(cache, one.name)), 'cache')
    }
  }
  if (from && existsSync(from)) {
    for (const one of readdirSync(from, { withFileTypes: true })) {
      if (!one.isDirectory() || !TAG_RE.test(one.name) || out.has(one.name)) continue
      try {
        const dir = fetchRelease(one.name, { cacheDir: cache, fromDir: from })
        if (dir) addRelease(readReleaseJson(dir), 'release')
      } catch { /* skip unreadable or corrupt archive during discovery */ }
    }
  }
  return [...out.values()]
}

function currentKitCandidate(entries, kitRoot) {
  if (!kitRoot || !existsSync(kitRoot)) return null
  const rel = readReleaseJson(kitRoot)
  if (rel) {
    const { matched, files } = scoreMap(entries, rel.files)
    return matched > 0 ? { kit: rel.tag, matched, total: entries.length, source: 'kit', files } : null
  }
  const id = versionOf(kitRoot)
  if (!id || id === 'unknown') return null
  let matched = 0
  const files = {}
  for (const [appPath, wanted, home] of entries) {
    const full = join(kitRoot, home)
    if (!existsSync(full)) continue
    const h = hash(readFileSync(full))
    files[appPath] = h
    if (sameHash(h, wanted)) matched += 1
  }
  return matched > 0 ? { kit: id, matched, total: entries.length, source: 'kit', files } : null
}

// Only what is on this disk: in a clone without its old files (`--filter=blob:none`) git would ask GitHub for each one, minutes for one update.
function gitRun(repo, args, input) {
  const r = spawnSync('git', ['-C', repo, ...args], {
    env: { ...process.env, GIT_NO_LAZY_FETCH: '1' },
    input,
    maxBuffer: 1 << 28,
    stdio: [input !== undefined ? 'pipe' : 'ignore', 'pipe', 'ignore'],
  })
  return r.status === 0 ? r.stdout : null
}

function gitPrefix(repo) {
  const raw = gitRun(repo, ['rev-parse', '--show-prefix'])
  const shown = raw ? String(raw).trim() : ''
  if (shown) return { prefix: shown, logPath: '.' }
  if (gitRun(repo, ['cat-file', '-e', 'HEAD:bos/workspace']) !== null) return { prefix: '', logPath: '.' }
  if (gitRun(repo, ['cat-file', '-e', 'HEAD:packages/siso-blocks/bos/workspace']) !== null) return { prefix: 'packages/siso-blocks/', logPath: 'packages/siso-blocks' }
  return { prefix: '', logPath: '.' }
}

function readBlobs(repo, shas) {
  const out = new Map()
  if (!shas.length) return out
  const buf = gitRun(repo, ['cat-file', '--batch'], `${shas.join('\n')}\n`)
  if (!buf) return out
  let at = 0
  for (const sha of shas) {
    const nl = buf.indexOf(10, at)
    if (nl < 0) break
    const header = String(buf.subarray(at, nl)).split(' ')
    if (header[1] === 'missing') { at = nl + 1; continue }
    const size = Number(header[2])
    const bytes = buf.subarray(nl + 1, nl + 1 + size)
    out.set(sha, hash(bytes))
    at = nl + 1 + size + 1
  }
  return out
}

function pickAnchors(entries) {
  const picked = []
  const seen = new Set()
  const byPath = new Map(entries.map((e) => [e[0], e]))
  for (const p of PREFERRED_ANCHORS) {
    const hit = byPath.get(p)
    if (hit && !seen.has(p)) { picked.push(hit); seen.add(p) }
  }
  const step = Math.max(1, Math.floor(entries.length / 8))
  for (let i = 0; i < entries.length && picked.length < 8; i += step) {
    if (!seen.has(entries[i][0])) { picked.push(entries[i]); seen.add(entries[i][0]) }
  }
  return picked
}

function collectGitCandidates(entries, repos) {
  const out = new Map()
  const seenRepos = new Set()
  const anchors = pickAnchors(entries)
  if (!anchors.length) return []

  for (const rawRepo of repos) {
    if (!rawRepo || !existsSync(rawRepo)) continue
    const repo = resolve(rawRepo)
    if (seenRepos.has(repo)) continue
    seenRepos.add(repo)
    if (!gitRun(repo, ['rev-parse', '--git-dir'])) continue

    const { prefix, logPath } = gitPrefix(repo)
    // All of the history: with only the newest part of it, an app older than that part is taken for a kit it was never made with, and its update does not build.
    const logOut = gitRun(repo, ['log', '--all', '--format=%H', '--', logPath])
    if (!logOut) continue
    const commits = String(logOut).trim().split('\n').filter(Boolean)
    if (!commits.length) continue

    // Score commits against anchor files via batched git cat-file
    const scores = new Map()
    const blobHashCache = new Map()
    for (const [, wanted, home] of anchors) {
      const specs = commits.map((c) => `${c}:${prefix}${home}`).join('\n') + '\n'
      const checked = gitRun(repo, ['cat-file', '--batch-check=%(objectname) %(objecttype)'], specs)
      if (!checked) continue
      const lines = String(checked).trimEnd().split('\n')
      const commitBlobs = []
      const uncached = new Set()
      for (let i = 0; i < commits.length && i < lines.length; i += 1) {
        const parts = lines[i].split(' ')
        if (parts[1] !== 'blob') continue
        const sha = parts[0]
        commitBlobs.push([commits[i], sha])
        if (!blobHashCache.has(sha)) uncached.add(sha)
      }
      if (uncached.size) {
        for (const [sha, h] of readBlobs(repo, [...uncached])) blobHashCache.set(sha, h)
      }
      for (const [c, sha] of commitBlobs) {
        if (sameHash(blobHashCache.get(sha), wanted)) scores.set(c, (scores.get(c) ?? 0) + 1)
      }
    }

    const bestAnchor = Math.max(0, ...scores.values())
    if (!bestAnchor) continue
    const topCommits = [...scores.entries()]
      .filter(([, s]) => s === bestAnchor)
      .map(([c]) => c)
      .slice(0, 30)

    // Map commits to kit ID (16-char tree hash of kit root) and shipped-content key to avoid false ambiguity
    // when two commits differ only in non-shipped files (e.g. tests/docs).
    const treePrefix = prefix.replace(/\/$/, '')
    const treeSpecs = topCommits.map((c) => (treePrefix ? `${c}:${treePrefix}` : `${c}^{tree}`)).join('\n') + '\n'
    const treeChecked = gitRun(repo, ['cat-file', '--batch-check=%(objectname) %(objecttype)'], treeSpecs)
    if (!treeChecked) continue
    const treeLines = String(treeChecked).trimEnd().split('\n')

    const evaluated = []
    for (let i = 0; i < topCommits.length && i < treeLines.length; i += 1) {
      const parts = treeLines[i].split(' ')
      if (parts[1] !== 'tree') continue
      const treeId = parts[0].slice(0, 16)
      if (out.has(treeId)) continue
      const commit = topCommits[i]
      // Evaluate all comparable entries against this commit
      const specs = entries.map(([, , home]) => `${commit}:${prefix}${home}`).join('\n') + '\n'
      const res = gitRun(repo, ['cat-file', '--batch-check=%(objectname) %(objecttype)'], specs)
      if (!res) continue
      const lines = String(res).trimEnd().split('\n')
      const needed = new Set()
      const rowShas = []
      for (let j = 0; j < entries.length && j < lines.length; j += 1) {
        const p = lines[j].split(' ')
        if (p[1] === 'blob') {
          rowShas.push(p[0])
          if (!blobHashCache.has(p[0])) needed.add(p[0])
        } else {
          rowShas.push(null)
        }
      }
      if (needed.size) {
        for (const [sha, h] of readBlobs(repo, [...needed])) blobHashCache.set(sha, h)
      }
      let matched = 0
      const files = {}
      const sigParts = []
      for (let j = 0; j < entries.length; j += 1) {
        const sha = rowShas[j]
        if (!sha) continue
        const h = blobHashCache.get(sha)
        if (!h) continue
        files[entries[j][0]] = h
        sigParts.push(`${entries[j][0]}:${h}`)
        if (sameHash(h, entries[j][1])) matched += 1
      }
      if (matched > 0) {
        evaluated.push({ kit: treeId, matched, total: entries.length, source: 'git', files, sig: sha256(sigParts.join('\n')) })
      }
    }

    // Deduplicate git commits that have identical hashes across every shipped file in entries
    // (keep the earliest commit in history, which is last in git log order).
    const bySig = new Map()
    for (const item of evaluated) bySig.set(item.sig, item)
    for (const item of bySig.values()) {
      const { sig: _, ...clean } = item
      if (!out.has(clean.kit)) out.set(clean.kit, clean)
    }
  }
  return [...out.values()]
}

/** Identify a starting kit when .os-kit.json has "kit": "unknown" (or missing kit).
 *  Returns { status: 'found' | 'ambiguous' | 'none', kit, matched, total, files, candidates }. */
export function identifyKit(folder, lock, { kitRoot, cacheDir, fromDir, repos = [] } = {}) {
  const entries = comparableEntries(folder, lock)
  if (!entries.length) return { status: 'none', kit: null, matched: 0, total: 0, files: {}, candidates: [] }

  const all = new Map()
  const add = (c) => {
    if (!c) return
    const prev = all.get(c.kit)
    if (!prev || c.matched > prev.matched) all.set(c.kit, c)
  }

  for (const c of collectReleaseCandidates(entries, { cacheDir, fromDir })) add(c)
  add(currentKitCandidate(entries, kitRoot))
  for (const c of collectGitCandidates(entries, [kitRoot, process.env.KIT_REPO, ...repos])) add(c)

  const minMatches = Math.ceil(entries.length * MIN_RATIO)
  const qualifying = [...all.values()]
    .filter((c) => c.matched >= minMatches)
    .sort((a, b) => b.matched - a.matched || a.kit.localeCompare(b.kit))

  if (!qualifying.length) return { status: 'none', kit: null, matched: 0, total: entries.length, files: {}, candidates: [] }

  const topScore = qualifying[0].matched
  const tied = qualifying.filter((c) => c.matched === topScore)
  if (tied.length > 1) {
    return {
      status: 'ambiguous',
      kit: null,
      matched: topScore,
      total: entries.length,
      files: {},
      candidates: tied.map(({ kit, matched, total, source }) => ({ kit, matched, total, source })),
    }
  }

  const best = tied[0]
  return {
    status: 'found',
    kit: best.kit,
    matched: best.matched,
    total: best.total,
    files: best.files,
    candidates: [{ kit: best.kit, matched: best.matched, total: best.total, source: best.source }],
  }
}
