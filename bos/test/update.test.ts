// One command (bos/bin/update.mjs) for whole apps, released blocks and single parts, alone or combined in one repo.
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'
import { readLock, writeLock } from '../bin/laid.mjs'
import { newOs } from '../bin/new-os.mjs'
import { readPartsLock, take, writePartsLock } from '../bin/take-part.mjs'
import { BACK_DIR, detectKinds, formatSummary, rollbackUpdate, runUpdate } from '../bin/update.mjs'

const KIT = fileURLToPath(new URL('../..', import.meta.url))
const UPDATE_BIN = join(KIT, 'bos/bin/update.mjs')
const VENDOR_BIN = join(KIT, 'host/bin/vendor.mjs')
const sha = (b: string | Buffer) => createHash('sha256').update(b).digest('hex')
const made: string[] = []
afterAll(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })))

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'core.hooksPath=/dev/null', ...args], { encoding: 'utf8', stdio: 'pipe' }).trim()

function makeRelease(fromDir: string, tag: string, files: Record<string, string>) {
  const tree = join(fromDir, `tree-${tag}`), out = join(fromDir, tag), sums: Record<string, string> = {}
  mkdirSync(out, { recursive: true })
  for (const [f, body] of Object.entries(files)) {
    mkdirSync(dirname(join(tree, f)), { recursive: true })
    writeFileSync(join(tree, f), body)
    sums[f] = sha(body)
  }
  writeFileSync(join(tree, 'RELEASE.json'), JSON.stringify({ tag, files: sums }))
  const name = `siso-blocks-${tag}.tar.gz`
  execFileSync('tar', ['-czf', join(out, name), '-C', tree, '.'])
  writeFileSync(join(out, 'SHA256SUMS'), `${sha(readFileSync(join(out, name)))}  ${name}\n`)
}

describe('one command for all three kinds (bos/bin/update.mjs)', () => {
  it('updates both released blocks and nested single parts in one repo with one plain summary, and --look writes nothing', () => {
    const work = mkdtempSync(join(tmpdir(), 'uni-update-'))
    made.push(work)
    const fromDir = join(work, 'releases')
    makeRelease(fromDir, 'v0.0.1', {
      'alpha/src/a.ts': 'line 1\nline 2\nline 3\nline 4\nline 5\n',
      'alpha/src/b.ts': 'export const b = 1\n',
    })
    makeRelease(fromDir, 'v0.0.2', {
      'alpha/src/a.ts': 'line 1\nline 2\nline 3\nline 4\nline 5 (new)\n',
      'alpha/src/b.ts': 'export const b = 2\n',
    })

    const repo = join(work, 'client')
    mkdirSync(join(repo, 'src'), { recursive: true })
    writeFileSync(join(repo, 'package.json'), '{"name":"client-repo"}\n')
    writeFileSync(join(repo, 'siso-blocks.json'), '{"release":"v0.0.1","blocks":["alpha"]}\n')
    git(repo, 'init', '-q', '-b', 'main')

    // 1. Vendor blocks v0.0.1
    const init = spawnSync(process.execPath, [VENDOR_BIN, 'init', 'v0.0.1', '--root', repo], {
      encoding: 'utf8',
      env: { ...process.env, SISO_BLOCKS_FROM: fromDir, SISO_BLOCKS_NPM: '0' },
    })
    expect(init.status, init.stderr).toBe(0)

    // 2. Take a single part into src/taken
    const takenDir = join(repo, 'src/taken')
    take('badge', takenDir)
    const badgePath = 'ui/src/badge/badge.tsx'
    const cssPath = 'ui/tokens/default.css'
    const realBadge = readFileSync(join(takenDir, badgePath), 'utf8')
    const realCss = readFileSync(join(takenDir, cssPath), 'utf8')
    const oldBadge = `// old badge header\n${realBadge}`
    const oldCss = '/* old css */\n'
    writeFileSync(join(takenDir, badgePath), oldBadge)
    writeFileSync(join(takenDir, cssPath), oldCss)
    const partLock = readPartsLock(takenDir)
    partLock.kit = 'deadbeef00000000'
    partLock.files[badgePath] = { from: badgePath, sha256: sha(oldBadge) }
    partLock.files[cssPath] = { from: cssPath, sha256: sha(oldCss) }
    writePartsLock(takenDir, partLock)

    git(repo, 'add', '-A')
    git(repo, 'commit', '-qm', 'initial vendor and taken parts')

    // Client edits both a vendored block file and a taken part file
    writeFileSync(join(repo, 'blocks/alpha/src/a.ts'), 'line 1 (client)\nline 2\nline 3\nline 4\nline 5\n')
    writeFileSync(join(takenDir, badgePath), `${oldBadge}\n// client badge tweak\n`)

    expect(detectKinds(repo)).toEqual({ app: false, blocks: true, parts: ['src/taken'] })

    const env = { ...process.env, SISO_BLOCKS_FROM: fromDir, SISO_BLOCKS_NPM: '0' }
    // --look writes nothing
    const look = spawnSync(process.execPath, [UPDATE_BIN, repo, '--look', '--to', 'v0.0.2'], { encoding: 'utf8', env })
    expect(look.status, look.stderr).toBe(0)
    expect(look.stdout).toContain('would update blocks (v0.0.1 to v0.0.2), parts (src/taken)')
    expect(look.stdout).toContain('replaced:')
    expect(look.stdout).toContain('merged:')
    expect(look.stdout).toContain('clashes to settle: 0')
    expect(look.stdout).toContain('left alone:')
    expect(look.stdout).toContain('what to run now:')
    expect(readFileSync(join(repo, 'blocks/alpha/src/b.ts'), 'utf8')).toBe('export const b = 1\n')
    expect(readFileSync(join(takenDir, cssPath), 'utf8')).toBe(oldCss)

    // Real run updates both kinds
    const applied = spawnSync(process.execPath, [UPDATE_BIN, repo, '--to', 'v0.0.2'], { encoding: 'utf8', env })
    expect(applied.status, applied.stderr).toBe(0)
    expect(applied.stdout).toContain('updated blocks (v0.0.1 to v0.0.2), parts (src/taken)')
    expect(applied.stdout).toContain('blocks/alpha/src/a.ts')
    expect(applied.stdout).toContain(`src/taken/${badgePath}`)
    expect(readFileSync(join(repo, 'blocks/alpha/src/a.ts'), 'utf8')).toBe('line 1 (client)\nline 2\nline 3\nline 4\nline 5 (new)\n')
    expect(readFileSync(join(repo, 'blocks/alpha/src/b.ts'), 'utf8')).toBe('export const b = 2\n')
    expect(readFileSync(join(takenDir, badgePath), 'utf8')).toBe(`${realBadge}\n// client badge tweak\n`)
    expect(readFileSync(join(takenDir, cssPath), 'utf8')).toBe(realCss)
  })

  it('updates a --kit-only app via the same command and fails plainly when nothing is found', () => {
    const work = mkdtempSync(join(tmpdir(), 'uni-app-'))
    made.push(work)
    const empty = join(work, 'empty')
    mkdirSync(empty)
    expect(() => runUpdate(empty)).toThrow('nothing from the kit found')

    const shop = join(work, 'shop')
    mkdirSync(shop, { recursive: true })
    writeFileSync(join(shop, 'package.json'), '{"name":"shop","dependencies":{"react":"^19.0.0"}}\n')
    execFileSync(process.execPath, ['--no-warnings', join(KIT, 'bos/bin/new-os.mjs'), shop, '--kit-only'])
    expect(detectKinds(shop)).toEqual({ app: true, blocks: false, parts: [] })
    // Kit-only copies the blocks into an existing project. Missing packages are still an update.
    const preview = runUpdate(shop, { look: true })
    expect(preview.dbStepAdded).toBeNull()
    const res = runUpdate(shop)
    expect(preview.packageChanges).toEqual(res.packageChanges)
    expect(res.packagesChanged).toBe(true)
    expect(formatSummary(res)).toContain('packages to install')
    expect(formatSummary(res)).not.toContain('already up to date')
    expect(formatSummary(runUpdate(shop, { look: true }))).toContain('already up to date')
  })

  // The release's own tests run this in the copy that ships, so what is missing there is missing here.
  it('comes with take-part.mjs and the list of parts, and install.sh and BOTH-WAYS.md name it', () => {
    for (const one of ['bos/bin/take-part.mjs', 'bos/docs/bank.json']) expect(existsSync(join(KIT, one)), one).toBe(true)
    expect(existsSync(UPDATE_BIN)).toBe(true)
    if (existsSync(join(KIT, 'install.sh'))) expect(readFileSync(join(KIT, 'install.sh'), 'utf8')).toContain('bos/bin/update.mjs') // The public copy has no private installer.
    expect(readFileSync(join(KIT, 'bos/docs/BOTH-WAYS.md'), 'utf8')).toContain('bos/bin/update.mjs')
    expect(readFileSync(join(KIT, 'bos/docs/BOTH-WAYS.md'), 'utf8')).toContain('--back')
  })

  it('restores files and locks with --back, refuses and names files edited since the update, and notes npm start back when a DB step is added', () => {
    const work = mkdtempSync(join(tmpdir(), 'uni-back-'))
    made.push(work)
    const fromDir = join(work, 'releases')
    makeRelease(fromDir, 'v0.0.1', { 'alpha/src/a.ts': 'export const a = 1\n' })
    makeRelease(fromDir, 'v0.0.2', { 'alpha/src/a.ts': 'export const a = 2\n', 'alpha/src/added.ts': 'export const added = true\n' })

    // Repo holding both released blocks and single parts
    const repo = join(work, 'both')
    mkdirSync(join(repo, 'src'), { recursive: true })
    writeFileSync(join(repo, 'package.json'), '{"name":"both-repo"}\n')
    writeFileSync(join(repo, 'siso-blocks.json'), '{"release":"v0.0.1","blocks":["alpha"]}\n')
    git(repo, 'init', '-q', '-b', 'main')
    const env = { ...process.env, SISO_BLOCKS_FROM: fromDir, SISO_BLOCKS_NPM: '0' }
    expect(spawnSync(process.execPath, [VENDOR_BIN, 'init', 'v0.0.1', '--root', repo], { encoding: 'utf8', env }).status).toBe(0)

    const takenDir = join(repo, 'src/taken')
    take('badge', takenDir)
    const cssPath = 'ui/tokens/default.css'
    const oldCss = '/* before update */\n'
    writeFileSync(join(takenDir, cssPath), oldCss)
    const partLock0 = readPartsLock(takenDir)
    partLock0.kit = 'deadbeef00000000'
    partLock0.files[cssPath] = { from: cssPath, sha256: sha(oldCss) }
    writePartsLock(takenDir, partLock0)
    const partLockBefore = readFileSync(join(takenDir, '.siso-parts.json'), 'utf8')
    const pinBefore = readFileSync(join(repo, 'siso-blocks.json'), 'utf8')

    // Apply update
    const up = spawnSync(process.execPath, [UPDATE_BIN, repo, '--to', 'v0.0.2'], { encoding: 'utf8', env })
    expect(up.status, up.stderr).toBe(0)
    expect(readFileSync(join(repo, 'blocks/alpha/src/a.ts'), 'utf8')).toBe('export const a = 2\n')
    expect(existsSync(join(repo, 'blocks/alpha/src/added.ts'))).toBe(true)
    expect(readFileSync(join(takenDir, cssPath), 'utf8')).not.toBe(oldCss)

    // Edit one updated file after the update -> --back must refuse and name it, changing nothing
    writeFileSync(join(repo, 'blocks/alpha/src/a.ts'), 'export const a = 99\n')
    const refused = spawnSync(process.execPath, [UPDATE_BIN, repo, '--back'], { encoding: 'utf8' })
    expect(refused.status).toBe(1)
    expect(refused.stderr).toContain('cannot go back')
    expect(refused.stderr).toContain('blocks/alpha/src/a.ts')
    expect(readFileSync(join(repo, 'blocks/alpha/src/a.ts'), 'utf8')).toBe('export const a = 99\n')
    expect(existsSync(join(repo, 'blocks/alpha/src/added.ts'))).toBe(true)

    // Revert that manual edit -> --back succeeds and restores every file and lock cleanly
    writeFileSync(join(repo, 'blocks/alpha/src/a.ts'), 'export const a = 2\n')
    const back = spawnSync(process.execPath, [UPDATE_BIN, repo, '--back'], { encoding: 'utf8' })
    expect(back.status, back.stderr).toBe(0)
    expect(back.stdout).toContain('put back as before the last update')
    expect(readFileSync(join(repo, 'blocks/alpha/src/a.ts'), 'utf8')).toBe('export const a = 1\n')
    expect(existsSync(join(repo, 'blocks/alpha/src/added.ts'))).toBe(false)
    expect(readFileSync(join(repo, 'siso-blocks.json'), 'utf8')).toBe(pinBefore)
    expect(readFileSync(join(takenDir, cssPath), 'utf8')).toBe(oldCss)
    expect(readFileSync(join(takenDir, '.siso-parts.json'), 'utf8')).toBe(partLockBefore)
    expect(existsSync(join(repo, BACK_DIR))).toBe(false)

    // Whole app: when update brings a new DB step in src/server/steps.ts, summary and --back both mention npm start back
    const appDir = join(work, 'quay')
    newOs(appDir, { name: 'Quay', noLibrary: true })
    const stepsFile = join(appDir, 'src/server/steps.ts')
    const realSteps = readFileSync(stepsFile, 'utf8')
    const olderSteps = "export const STEPS = [\n  { what: 'first step', run() {} },\n]\n"
    writeFileSync(stepsFile, olderSteps)
    const osLock = readLock(appDir)
    osLock.files['src/server/steps.ts'] = sha(olderSteps).slice(0, 24)
    writeLock(appDir, osLock)

    const appUp = runUpdate(appDir)
    expect(appUp.dbStepAdded).toBeTruthy()
    expect(formatSummary(appUp)).toContain('npm start back')
    expect(readFileSync(stepsFile, 'utf8')).toBe(realSteps)

    const appBack = rollbackUpdate(appDir)
    expect(appBack.ok).toBe(true)
    expect(appBack.dbStepAdded).toBeTruthy()
    expect(readFileSync(stepsFile, 'utf8')).toBe(olderSteps)
  }, 60_000)
  /** A repository with one block of two files, on v0.0.1, made by the tool of the release itself. */
  function client(name: string, tool = '') {
    const work = mkdtempSync(join(tmpdir(), `uni-${name}-`)), fromDir = join(work, 'releases'), repo = join(work, 'client')
    made.push(work)
    const files = (n: number) => ({ 'alpha/src/a.ts': `export const a = ${n}\n`, ...(tool ? { 'host/bin/vendor.mjs': tool } : {}) })
    makeRelease(fromDir, 'v0.0.1', files(1)); makeRelease(fromDir, 'v0.0.2', files(2))
    mkdirSync(repo, { recursive: true })
    writeFileSync(join(repo, 'package.json'), '{"name":"client-repo"}\n')
    writeFileSync(join(repo, 'siso-blocks.json'), `{"release":"v0.0.1","blocks":${tool ? '["alpha","host"]' : '["alpha"]'}}\n`)
    git(repo, 'init', '-q', '-b', 'main')
    const env = { ...process.env, SISO_BLOCKS_FROM: fromDir, SISO_BLOCKS_NPM: '0' }
    const init = spawnSync(process.execPath, [VENDOR_BIN, 'init', 'v0.0.1', '--root', repo], { encoding: 'utf8', env })
    expect(init.status, init.stderr).toBe(0)
    const run = (...args: string[]) => spawnSync(process.execPath, [UPDATE_BIN, repo, ...args], { encoding: 'utf8', env })
    return { repo, run, a: () => readFileSync(join(repo, 'blocks/alpha/src/a.ts'), 'utf8') }
  }

  it('updates a client whose own tool, and whose next release, know nothing of looking first or JSON', () => {
    const { run, a } = client('old-tool', 'console.error("usage: vendor.mjs upgrade <tag>"); process.exit(1)\n')
    const look = run('--look')
    expect(look.status, look.stderr).toBe(0)
    expect(look.stdout).toContain('blocks (v0.0.1 to v0.0.2)')
    expect(a()).toBe('export const a = 1\n')
    expect(run().status).toBe(0)
    expect(a()).toBe('export const a = 2\n')
  }, 60_000)

  it('goes back over files changed since only when asked to, and keeps those beside; the saved copy never lands in git', () => {
    const { repo, run, a } = client('over')
    expect(run().status).toBe(0)
    git(repo, 'add', '-A')
    expect(git(repo, 'ls-files')).not.toContain(BACK_DIR)
    writeFileSync(join(repo, 'blocks/alpha/src/a.ts'), 'export const a = 3\n')
    const no = run('--back')
    expect(no.status).toBe(1)
    expect(no.stderr).toContain('--over')
    expect(a()).toBe('export const a = 3\n')
    expect(run('--over').status).toBe(1)
    const yes = run('--back', '--over')
    expect(yes.status, yes.stderr).toBe(0)
    expect(a()).toBe('export const a = 1\n')
    expect(readFileSync(join(repo, 'blocks/alpha/src/a.ts.before-back'), 'utf8')).toBe('export const a = 3\n')
  }, 60_000)

  it('leaves nothing half done when a later kind fails: the blocks it had updated are as they were', () => {
    const { repo, run, a } = client('halfway')
    const taken = join(repo, 'src/taken')
    take('badge', taken)
    writePartsLock(taken, { ...readPartsLock(taken), parts: ['no-such-part'] })
    const lock = readFileSync(join(repo, 'blocks/RELEASE.json'), 'utf8')
    const r = run()
    expect(r.status).toBe(1)
    expect(r.stderr).toContain('no-such-part')
    expect(r.stderr).toContain('Nothing was changed')
    expect(a()).toBe('export const a = 1\n')
    expect(readFileSync(join(repo, 'blocks/RELEASE.json'), 'utf8')).toBe(lock)
    expect(existsSync(join(repo, BACK_DIR))).toBe(false)
  }, 60_000)

  it('never takes a client back to an older kit by itself, and never calls a client up to date when it could not ask', () => {
    const { repo, run } = client('backwards')
    expect(run().status).toBe(0)
    const env = { ...process.env, SISO_BLOCKS_FROM: '', SISO_BLOCKS_TAG: '', SISO_BLOCKS_OFFLINE: '1' }
    const blind = spawnSync(process.execPath, [UPDATE_BIN, repo], { encoding: 'utf8', env })
    expect(blind.status).toBe(1)
    expect(blind.stderr).toContain('--to')
    const older = spawnSync(process.execPath, [UPDATE_BIN, repo], { encoding: 'utf8', env: { ...env, SISO_BLOCKS_TAG: 'v0.0.1' } })
    expect(older.status).toBe(1)
    expect(older.stderr).toContain('older')
  }, 60_000)
})
