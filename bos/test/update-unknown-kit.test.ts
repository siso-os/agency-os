// An app put together by hand from a package without git can carry "kit": "unknown" in .os-kit.json.
// The updater must explain this in plain words, identify the starting kit by file hashes when it can,
// offer a one-command repair (--record-kit), never guess silently, and never overwrite a client's edit.
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { hash, readLock, writeLock } from '../bin/laid.mjs'
import { formatSummary, rollbackUpdate, runUpdate } from '../bin/update.mjs'

const KIT = fileURLToPath(new URL('../..', import.meta.url))
const UPDATE_BIN = join(KIT, 'bos/bin/update.mjs')
const sha = (b: string | Buffer) => createHash('sha256').update(b).digest('hex')

const V1_FILES: Record<string, string> = {
  'src/server/server.ts': 'line 1\nline 2\nline 3\nline 4\nline 5\n',
  'src/server/a.ts': 'export const a = 1\n',
  'src/server/b.ts': 'export const b = 1\n',
  'src/server/c.ts': 'export const c = 1\n',
  'src/server/d.ts': 'export const d = 1\n',
  'src/server/e.ts': 'export const e = 1\n',
}
const V2_FILES: Record<string, string> = {
  ...V1_FILES,
  'src/server/server.ts': 'line 1\nline 2\nline 3\nline 4\nline 5 (upstream)\n',
  'src/server/a.ts': 'export const a = 2\n',
}

vi.mock('../bin/new-os.mjs', async (original) => ({
  ...(await original<object>()),
  newOs(folder: string) {
    mkdirSync(join(folder, 'own'), { recursive: true })
    writeFileSync(join(folder, 'package.json'), JSON.stringify({ name: 'shop', dependencies: {}, devDependencies: {}, scripts: { start: 'node blocks/bos/bin/follow.mjs --start' } }))
    for (const [rel, body] of Object.entries(V2_FILES)) {
      mkdirSync(dirname(join(folder, rel)), { recursive: true })
      writeFileSync(join(folder, rel), body)
    }
  },
}))

const made: string[] = []
afterEach(() => {
  while (made.length) rmSync(made.pop()!, { recursive: true, force: true })
})

function makeRelease(fromDir: string, tag: string, appFiles: Record<string, string>) {
  const tree = join(fromDir, `tree-${tag}`), out = join(fromDir, tag), sums: Record<string, string> = {}
  mkdirSync(out, { recursive: true })
  for (const [rel, body] of Object.entries(appFiles)) {
    const kitRel = `bos/workspace/${rel}`
    mkdirSync(dirname(join(tree, kitRel)), { recursive: true })
    writeFileSync(join(tree, kitRel), body)
    sums[kitRel] = sha(body)
  }
  writeFileSync(join(tree, 'RELEASE.json'), JSON.stringify({ tag, files: sums }))
  const name = `siso-blocks-${tag}.tar.gz`
  execFileSync('tar', ['-czf', join(out, name), '-C', tree, '.'])
  writeFileSync(join(out, 'SHA256SUMS'), `${sha(readFileSync(join(out, name)))}  ${name}\n`)
}

function makeUnknownApp(work: string, files: Record<string, string>, lockFiles?: Record<string, string>) {
  const app = join(work, 'shop')
  mkdirSync(join(app, 'own'), { recursive: true })
  writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'shop', dependencies: {}, devDependencies: {}, scripts: { start: 'node blocks/bos/bin/follow.mjs --start' } }))
  for (const [rel, body] of Object.entries(files)) {
    mkdirSync(dirname(join(app, rel)), { recursive: true })
    writeFileSync(join(app, rel), body)
  }
  const tracked = lockFiles ?? Object.fromEntries(Object.entries(files).map(([rel, body]) => [rel, hash(body)]))
  writeLock(app, { kit: 'unknown', name: 'Shop', files: tracked })
  return app
}

function withReleaseEnv<T>(fromDir: string, cacheDir: string, fn: () => T): T {
  const prevFrom = process.env.SISO_BLOCKS_FROM, prevCache = process.env.SISO_BLOCKS_CACHE, prevOff = process.env.SISO_BLOCKS_OFFLINE
  process.env.SISO_BLOCKS_FROM = fromDir
  process.env.SISO_BLOCKS_CACHE = cacheDir
  process.env.SISO_BLOCKS_OFFLINE = '1'
  try { return fn() } finally {
    if (prevFrom === undefined) delete process.env.SISO_BLOCKS_FROM; else process.env.SISO_BLOCKS_FROM = prevFrom
    if (prevCache === undefined) delete process.env.SISO_BLOCKS_CACHE; else process.env.SISO_BLOCKS_CACHE = prevCache
    if (prevOff === undefined) delete process.env.SISO_BLOCKS_OFFLINE; else process.env.SISO_BLOCKS_OFFLINE = prevOff
  }
}

describe('unknown starting kit in .os-kit.json', () => {
  it('explains unknown kit in plain words, identifies the matching release, never guesses silently, and repairs with --record-kit', () => {
    const work = mkdtempSync(join(tmpdir(), 'unk-kit-'))
    made.push(work)
    const fromDir = join(work, 'releases'), cacheDir = join(work, 'cache')
    makeRelease(fromDir, 'v0.1.0', V1_FILES)
    makeRelease(fromDir, 'v0.2.0', V2_FILES)

    const clientServer = 'line 1 (client)\nline 2\nline 3\nline 4\nline 5\n'
    const app = makeUnknownApp(work, { ...V1_FILES, 'src/server/server.ts': clientServer }, Object.fromEntries(Object.entries(V1_FILES).map(([k, v]) => [k, hash(v)])))

    withReleaseEnv(fromDir, cacheDir, () => {
      // 1. Preview explains unknown kit, names matched v0.1.0, offers --record-kit, and does not guess silently
      const look = runUpdate(app, { look: true })
      const lookText = formatSummary(look)
      expect(lookText).toContain('unknown')
      expect(lookText).toContain('v0.1.0')
      expect(lookText).toContain('--record-kit')
      expect(look.merged).toEqual([])
      expect(look.clashes.some((c: string) => c.includes('src/server/server.ts'))).toBe(true)
      expect(readLock(app).kit).toBe('unknown')
      expect(readFileSync(join(app, 'src/server/server.ts'), 'utf8')).toBe(clientServer)

      // 2. Applying without --record-kit still never guesses silently and never overwrites the client's edit
      const withoutConsent = runUpdate(app)
      expect(readFileSync(join(app, 'src/server/server.ts'), 'utf8')).toBe(clientServer)
      expect(readLock(app).kit).toBe('unknown')
      expect(formatSummary(withoutConsent)).toContain('--record-kit')
      expect(rollbackUpdate(app).ok).toBe(true)
      expect(readLock(app).kit).toBe('unknown')

      // 3. One-command repair writes v0.1.0 into .os-kit.json without modifying any app files, and is undoable
      const repaired = runUpdate(app, { recordKit: true })
      expect(repaired.recordedKit).toBe('v0.1.0')
      expect(readLock(app).kit).toBe('v0.1.0')
      expect(readFileSync(join(app, 'src/server/server.ts'), 'utf8')).toBe(clientServer)
      expect(readFileSync(join(app, 'src/server/a.ts'), 'utf8')).toBe(V1_FILES['src/server/a.ts'])
      expect(formatSummary(repaired)).toContain('v0.1.0')
      expect(rollbackUpdate(app).ok).toBe(true)
      expect(readLock(app).kit).toBe('unknown')

      // 4. Repair again and run update -> clean 3-way merge using v0.1.0, preserving client's edit with 0 clashes
      runUpdate(app, { recordKit: true })
      const updated = runUpdate(app)
      expect(updated.clashes).toEqual([])
      expect(updated.merged).toEqual(['src/server/server.ts'])
      expect(readFileSync(join(app, 'src/server/server.ts'), 'utf8')).toBe('line 1 (client)\nline 2\nline 3\nline 4\nline 5 (upstream)\n')
      expect(readFileSync(join(app, 'src/server/a.ts'), 'utf8')).toBe('export const a = 2\n')
    })
  })

  it('finds a matching kit from git history when no release archive exists', () => {
    const work = mkdtempSync(join(tmpdir(), 'unk-git-'))
    made.push(work)
    const repo = join(work, 'kit-repo')
    const git = (...args: string[]) => execFileSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'core.hooksPath=/dev/null', ...args], { encoding: 'utf8', stdio: 'pipe' }).trim()
    mkdirSync(repo, { recursive: true })
    git('init', '-q', '-b', 'main')
    for (const [rel, body] of Object.entries(V1_FILES)) {
      const p = join(repo, 'bos/workspace', rel)
      mkdirSync(dirname(p), { recursive: true })
      writeFileSync(p, body)
    }
    git('add', '-A'); git('commit', '-qm', 'v1')
    const v1Tree = git('rev-parse', '--short=16', 'HEAD:./')
    for (const [rel, body] of Object.entries(V2_FILES)) {
      const p = join(repo, 'bos/workspace', rel)
      mkdirSync(dirname(p), { recursive: true })
      writeFileSync(p, body)
    }
    git('add', '-A'); git('commit', '-qm', 'v2')
    // However old it is: over two thousand changes came after it, as in this repository after three busy days.
    const later = Array.from({ length: 2100 }, (_, i) => `commit refs/heads/main\ncommitter t <t@example.com> ${1_800_000_000 + i} +0000\ndata 1\n.\n${i ? '' : `from ${git('rev-parse', 'HEAD')}\n`}M 100644 inline NOTES\ndata ${String(i).length}\n${i}\n`).join('')
    execFileSync('git', ['-C', repo, 'fast-import', '--quiet'], { input: later })

    const app = makeUnknownApp(work, V1_FILES)
    const prevRepo = process.env.KIT_REPO
    process.env.KIT_REPO = repo
    try {
      const look = withReleaseEnv(join(work, 'none'), join(work, 'empty-cache'), () => runUpdate(app, { look: true }))
      expect(formatSummary(look)).toContain(v1Tree)
      expect(formatSummary(look)).toContain('--record-kit')
      const repaired = withReleaseEnv(join(work, 'none'), join(work, 'empty-cache'), () => runUpdate(app, { recordKit: true }))
      expect(repaired.recordedKit).toBe(v1Tree)
      expect(readLock(app).kit).toBe(v1Tree)
    } finally {
      if (prevRepo === undefined) delete process.env.KIT_REPO; else process.env.KIT_REPO = prevRepo
    }
  })

  it('refuses to guess silently when multiple known kits match equally or when none match', () => {
    const work = mkdtempSync(join(tmpdir(), 'unk-ambig-'))
    made.push(work)
    const fromDir = join(work, 'releases'), cacheDir = join(work, 'cache')
    makeRelease(fromDir, 'v0.1.0', V1_FILES)
    makeRelease(fromDir, 'v0.1.1', V1_FILES)

    const app = makeUnknownApp(work, V1_FILES)
    withReleaseEnv(fromDir, cacheDir, () => {
      const look = runUpdate(app, { look: true })
      const text = formatSummary(look)
      expect(text).toContain('unknown')
      expect(text).toContain('v0.1.0')
      expect(text).toContain('v0.1.1')
      expect(text).not.toContain('--record-kit')
      expect(() => runUpdate(app, { recordKit: true })).toThrow(/more than one|ambiguous/i)
      expect(readLock(app).kit).toBe('unknown')
    })

    const strange = makeUnknownApp(join(work, 'other'), { 'src/server/server.ts': 'completely custom\n' })
    withReleaseEnv(fromDir, cacheDir, () => {
      const look = runUpdate(strange, { look: true })
      expect(formatSummary(look)).toContain('unknown')
      expect(formatSummary(look)).not.toContain('--record-kit')
      expect(() => runUpdate(strange, { recordKit: true })).toThrow(/no known kit/i)
      expect(readLock(strange).kit).toBe('unknown')
    })
  })

  it('never overwrites a client edit even when .os-kit.json has empty files or recorded already-edited hashes', () => {
    const work = mkdtempSync(join(tmpdir(), 'unk-hand-'))
    made.push(work)
    const fromDir = join(work, 'releases'), cacheDir = join(work, 'cache')
    makeRelease(fromDir, 'v0.1.0', V1_FILES)
    const clientServer = 'line 1 (client)\nline 2\nline 3\nline 4\nline 5\n'

    // Case A: hand-built lock with empty files map
    const appEmpty = makeUnknownApp(join(work, 'empty-lock'), { ...V1_FILES, 'src/server/server.ts': clientServer }, {})
    // Case B: hand-built lock whose files map recorded the already-edited file hash
    const appPostEdit = makeUnknownApp(join(work, 'post-edit'), { ...V1_FILES, 'src/server/server.ts': clientServer })

    withReleaseEnv(fromDir, cacheDir, () => {
      for (const app of [appEmpty, appPostEdit]) {
        // Without --record-kit, client edit must survive
        runUpdate(app)
        expect(readFileSync(join(app, 'src/server/server.ts'), 'utf8')).toBe(clientServer)
        expect(rollbackUpdate(app).ok).toBe(true)

        // With --record-kit, baseline hashes from v0.1.0 are recorded and client edit merges cleanly on update
        runUpdate(app, { recordKit: true })
        expect(readLock(app).kit).toBe('v0.1.0')
        expect(readFileSync(join(app, 'src/server/server.ts'), 'utf8')).toBe(clientServer)
        const updated = runUpdate(app)
        expect(updated.clashes).toEqual([])
        expect(updated.merged).toEqual(['src/server/server.ts'])
        expect(readFileSync(join(app, 'src/server/server.ts'), 'utf8')).toBe('line 1 (client)\nline 2\nline 3\nline 4\nline 5 (upstream)\n')
      }
    })
  })

  it('supports --record-kit directly from the CLI', () => {
    const work = mkdtempSync(join(tmpdir(), 'unk-cli-'))
    made.push(work)
    const fromDir = join(work, 'releases'), cacheDir = join(work, 'cache')
    makeRelease(fromDir, 'v0.1.0', V1_FILES)
    const app = makeUnknownApp(work, V1_FILES)
    const env = { ...process.env, SISO_BLOCKS_FROM: fromDir, SISO_BLOCKS_CACHE: cacheDir, SISO_BLOCKS_OFFLINE: '1' }
    const res = spawnSync(process.execPath, [UPDATE_BIN, app, '--record-kit'], { encoding: 'utf8', env })
    expect(res.status, res.stderr).toBe(0)
    expect(res.stdout).toContain('v0.1.0')
    expect(readLock(app).kit).toBe('v0.1.0')
  })
})
