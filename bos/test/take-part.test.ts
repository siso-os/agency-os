// One part of the kit in an app that has none of it: `bos/bin/take-part.mjs`, which the hub's `take siso:bos-<id>` runs, and the list it goes by.
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'
import { CLASH_SUFFIX, filesOf, giveParts, PARTS_LOCK, readPartsLock, take, unmarked, updateParts, writePartsLock } from '../bin/take-part.mjs'

const kit = resolve(dirname(fileURLToPath(import.meta.url)), '../..'), made: string[] = []
// The list is made where the kit is written; a release brings the list and not its maker.
const maker = join(kit, 'bos/bin/bank-json.mjs'), ours = existsSync(maker)
const kept = readFileSync(join(kit, 'bos/docs/bank.json'), 'utf8'), live = ours ? (await import(/* @vite-ignore */ pathToFileURL(maker).href) as Maker) : null
type Fault = Record<string, unknown>
interface Maker { bank: () => string; faultsOf: (all: unknown) => string[]; checkTree: (kept?: string) => { behind: boolean } }
type Bank = { parts: { id: string; job: string; at: string }[]; pages: { id: string; rules: string[] }[]; icons: { count: number }; marks: string[] }
// What there is comes from the code; what can be taken goes by the kept list, which may be behind until main writes it again.
const now = JSON.parse(live?.bank() ?? kept) as Bank, has = new Set([...now.parts, ...now.pages].map((one) => one.id)), listed = JSON.parse(kept) as Bank
const bank: Bank = { ...now, parts: listed.parts.filter((one) => has.has(one.id)), pages: listed.pages.filter((one) => has.has(one.id)) }
const app = (manifest = {}) => { const at = mkdtempSync(join(tmpdir(), 'take-')); made.push(at); mkdirSync(join(at, 'src')); writeFileSync(join(at, 'package.json'), JSON.stringify(manifest)); return at }
const all = (folder: string): string[] => readdirSync(folder, { withFileTypes: true }).flatMap((one) => (one.isDirectory() ? all(join(folder, one.name)) : [join(folder, one.name)]))
/** What a file asks for beside it and does not find. */
const lost = (file: string) => (/\.tsx?$/.test(file) ? [...readFileSync(file, 'utf8').matchAll(/(?:from |import )['"](\.[^'"\n]+)['"]/g)].map((one) => resolve(dirname(file), one[1]!)).filter((one) => !['', '.ts', '.tsx', '/index.ts', '/index.tsx'].some((end) => existsSync(one + end))) : [])
afterAll(() => made.forEach((one) => rmSync(one, { recursive: true, force: true })))

describe('one part, taken', () => {
  const run = (script: string, flag: string) => spawnSync('node', ['--experimental-strip-types', '--no-warnings', script, flag], { encoding: 'utf8' })
  it.skipIf(!ours)('goes by a list the code can make, whether or not the kept one has caught up', () => { const got = run(maker, '--check-tree'); expect(got.stderr).toBe(''); expect(got.status).toBe(0) }, 180_000)

  it.skipIf(!ours)('lets a new part by without the kept list, and stops a broken one', () => {
    const now = JSON.parse(live!.bank()) as { parts: Fault[]; pages: Fault[]; marks: string[] }, part = now.parts.find((one) => one.id === 'trend-plot')!
    const without = JSON.stringify({ ...now, parts: now.parts.filter((one) => one !== part) })
    expect(live!.checkTree(without)).toMatchObject({ behind: true }); expect(live!.checkTree(live!.bank())).toMatchObject({ behind: false })
    expect(() => live!.checkTree('<<<<<<< ours\n{}')).toThrow('cannot be read')
    const planted = (change: Fault) => live!.faultsOf({ ...now, parts: now.parts.map((one) => (one === part ? { ...one, ...change } : one)) })
    expect(live!.faultsOf(now)).toEqual([])
    expect(planted({ summary: '' })).toEqual(['trend-plot: no summary']); expect(planted({ use_when: [] })).toEqual(['trend-plot: no use_when']); expect(planted({ name: 'NoSuchPart' })).toEqual(['trend-plot: none of its files says NoSuchPart'])
    expect(planted({ files: ['bos/src/gone.tsx'] })).toContain('trend-plot: bos/src/gone.tsx is not there'); expect(planted({ id: 'badge' })).toEqual(['badge: two entries have this id']); expect(planted({ id: 'Trend Plot' })).toEqual(['Trend Plot: an id is small letters, digits and single dashes'])
    expect(live!.faultsOf({ ...now, marks: [...now.marks, 'no-such-mark'] })).toEqual(['mark no-such-mark: draws nothing'])
    expect(live!.faultsOf({ ...now, pages: [{ ...now.pages[0], id: 'page-new', summary: '' }, ...now.pages] })).toEqual(['page-new: its file opens without a word of what it is'])
  }, 180_000)

  // The same through the command, in a kit of its own where the code itself was changed.
  it.skipIf(!ours)('holds a changed kit to that by the command a pull request runs', () => {
    const at = join(app(), 'kit'), source = (from: string) => !/[\\/]node_modules([\\/]|$)/.test(from) && (statSync(from).isDirectory() || /\.(tsx?|mjs|json|md|css|txt)$/.test(from))
    for (const one of ['bos/bin', 'bos/src', 'bos/workspace/src', 'bos/docs', 'bos/package.json', 'ui/src', 'ui/package.json', 'package.json']) cpSync(join(kit, one), join(at, one), { recursive: true, filter: source })
    mkdirSync(join(at, 'node_modules')); for (const one of readdirSync(join(kit, 'node_modules')).filter((name) => name !== '@siso-blocks' && !name.startsWith('.'))) symlinkSync(join(kit, 'node_modules', one), join(at, 'node_modules', one))
    mkdirSync(join(at, 'node_modules/@siso-blocks')); for (const one of ['bos', 'ui']) symlinkSync(join(at, one), join(at, 'node_modules/@siso-blocks', one))
    const script = join(at, 'bos/bin/bank-json.mjs'), file = join(at, 'bos/src/parts/catalogue.ts'), was = readFileSync(file, 'utf8'); expect(was).toContain("id: 'switch',")
    writeFileSync(join(at, 'bos/docs/bank.json'), kept.replace('"summary":"', '"summary":"Older. '))
    expect(run(script, '--check-tree')).toMatchObject({ status: 0, stderr: '' }); expect(run(script, '--check').status).toBe(1)
    writeFileSync(file, was.replace("id: 'switch',", "id: 'more-menu',"))
    const got = run(script, '--check-tree'); expect(got.status).toBe(1); expect(got.stderr).toContain('two entries are called more-menu')
  }, 180_000)

  it('brings the files it is drawn from, each asking only for what came along', () => {
    const at = app(), into = join(at, 'src/taken')
    for (const id of ['data-table', 'trend-plot', 'approval-card', 'stage', 'marks', 'sheet']) take(id, into)
    const files = all(into); expect(files.flatMap(lost)).toEqual([]); expect(files.length).toBeLessThan(160)
    expect(readFileSync(join(into, 'approval-card.ts'), 'utf8')).toMatch(/^\/\/ uihub: siso:bos-approval-card\n/); expect(existsSync(join(into, 'kit.css'))).toBe(true)
  })

  it('brings no whole library for one chart', () => { for (const one of bank.parts.filter((part) => part.job === 'charts')) expect(filesOf(one.id).length, one.id).toBeLessThan(90) }, 60_000)

  it('keeps the licence of what is somebody else’s', () => { const at = app(); take('trend-plot', join(at, 'src/taken')); expect(readdirSync(join(at, 'src/taken')).filter((one) => one.startsWith('LICENCE'))).not.toEqual([]) })

  it('leaves alone what the app has changed, and says so', () => {
    const at = app(), into = join(at, 'src/taken'); take('badge', into); const file = join(into, 'ui/src/badge/badge.tsx'); writeFileSync(file, 'mine')
    expect(take('badge', into).kept).toEqual(['ui/src/badge/badge.tsx']); expect(readFileSync(file, 'utf8')).toBe('mine')
  })

  it('tells an app that has the kit where to import it from', () => { const at = app({ dependencies: { '@siso-blocks/bos': '*' } }); expect(take('approval-card', join(at, 'src/taken'))).toMatchObject({ files: [], steps: [expect.stringContaining("import { ApprovalCard } from '@siso-blocks/bos'")] }) })

  it('hands over the icons and marks as files', () => { const at = app(); expect(take('icons', join(at, 'i')).files).toHaveLength(bank.icons.count); expect(take('marks-svg', join(at, 'm')).files).toHaveLength(bank.marks.length); expect(take('icon-truck', join(at, 'one')).files).toHaveLength(1) })

  it('takes the rules of every page without React, but for a type or two', () => {
    const at = app(); const bare: string[] = []
    for (const page of bank.pages) { try { take(page.id, at) } catch (none) { expect(String(none)).toContain('has no rules apart from its screens'); continue }
      const files = all(join(at, page.id)); bare.push(...files.filter((one) => /^\s*(import|export) (?!type\b)[^;\n]*from ['"]react(-dom)?['"]/m.test(readFileSync(one, 'utf8'))).map((one) => `${page.id}: ${one}`), ...files.flatMap(lost)) }
    expect(bare).toEqual([])
  }, 180_000)

  it('goes into a client’s own repository without a word of whose it was, and with its own colours', () => {
    const at = app(), into = join(at, 'src/taken'), got = take('turn-icon', into, '', { plain: true, ownColours: true }), told = got.steps.join('\n')
    const said = (got.files as string[]).filter((one) => !/LICEN/i.test(one) && /siso/i.test(readFileSync(one, 'utf8')))
    expect([said, existsSync(join(into, 'kit.css')), /our name still stands/.test(told)]).toEqual([[], false, false]); expect(told).toContain('--sys-action')
  })
  it('keeps what a remark goes on to explain when it takes our name out', () => {
    expect(unmarked('// origin: siso build. A row that waits.\n// uihub: siso:charts\nconst a = 1\n')).toBe('// A row that waits.\nconst a = 1\n')
    expect(unmarked('/* origin: siso build */\n.a { top: 0 }\n')).toBe('.a { top: 0 }\n'); expect(unmarked('// origin: Arc UI (MIT)\n')).toBe('// origin: Arc UI (MIT)\n')
  })
  it('says plainly that there is no such part', () => expect(() => take('zzqx', app())).toThrow('no part called zzqx'))
})

describe('lock and update for single parts', () => {
  const sha = (buf: string | Buffer) => createHash('sha256').update(buf).digest('hex')
  const git = (cwd: string, ...args: string[]) => execFileSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'core.hooksPath=/dev/null', ...args], { encoding: 'utf8', stdio: 'pipe' }).trim()

  it('writes .siso-parts.json with version, parts, options, kit paths and sha256 hashes', () => {
    const at = app(), into = join(at, 'src/taken')
    take('badge', into, 'v0.2.1', { plain: true, ownColours: true })
    take('approval-card', into, 'v0.2.1', { plain: true, ownColours: true })
    const lock = readPartsLock(into)
    expect(lock).toBeTruthy()
    expect(lock.kit).toBe('v0.2.1')
    expect(lock.parts).toEqual(['approval-card', 'badge'])
    expect(lock.options).toEqual({ plain: true, ownColours: true })
    const badgePath = 'ui/src/badge/badge.tsx'
    expect(lock.files[badgePath]).toEqual({
      from: badgePath,
      sha256: sha(readFileSync(join(into, badgePath))),
    })
    expect(lock.files['badge.ts'].from).toBeNull()
    expect(lock.files['badge.ts'].sha256).toBe(sha(readFileSync(join(into, 'badge.ts'))))
  })

  it('replaces untouched files, 3-way merges changed ones, writes clashes beside, drops only untouched removed files, respects --look, and is a no-op on a second run', () => {
    const at = app(), into = join(at, 'src/taken')
    take('badge', into)
    const lock0 = readPartsLock(into)
    const badgePath = 'ui/src/badge/badge.tsx'
    const cssPath = 'ui/tokens/default.css'
    const realBadge = readFileSync(join(into, badgePath), 'utf8')
    const realCss = readFileSync(join(into, cssPath), 'utf8')

    // Simulate an older kit state recorded in the client's git history:
    // - cssPath untouched by client, changed in kit
    // - badgePath changed at top in kit, changed at bottom by client -> clean 3-way merge
    // - badge.ts changed on same line by both -> clash written beside as badge.ts.siso-new
    // - gone-untouched.ts removed in kit, untouched by client -> dropped
    // - gone-edited.ts removed in kit, edited by client -> kept (left)
    const oldCss = '/* old badge css */\n'
    const oldBadge = `// old kit header\n${realBadge}`
    const oldDoor = '// old door line 1\nexport * from "./old"\n'
    writeFileSync(join(into, cssPath), oldCss)
    writeFileSync(join(into, badgePath), oldBadge)
    writeFileSync(join(into, 'badge.ts'), oldDoor)
    writeFileSync(join(into, 'gone-untouched.ts'), 'export const old = 1\n')
    writeFileSync(join(into, 'gone-edited.ts'), 'export const old = 2\n')

    lock0.kit = 'deadbeef00000000'
    lock0.files[cssPath] = { from: cssPath, sha256: sha(oldCss) }
    lock0.files[badgePath] = { from: badgePath, sha256: sha(oldBadge) }
    lock0.files['badge.ts'] = { from: null, sha256: sha(oldDoor) }
    lock0.files['gone-untouched.ts'] = { from: 'ui/src/gone-untouched.ts', sha256: sha('export const old = 1\n') }
    lock0.files['gone-edited.ts'] = { from: 'ui/src/gone-edited.ts', sha256: sha('export const old = 2\n') }
    writePartsLock(into, lock0)

    // Commit the old laid state in the client repo so base lookup finds it in client git history.
    git(at, 'init', '-q')
    git(at, 'add', '-A')
    git(at, 'commit', '-qm', 'taken parts')

    // Now the client makes edits:
    writeFileSync(join(into, badgePath), `${oldBadge}\n// client footer\n`)
    writeFileSync(join(into, 'badge.ts'), '// client door line 1\nexport * from "./old"\n')
    writeFileSync(join(into, 'gone-edited.ts'), 'export const old = 2\n// client kept this\n')
    writeFileSync(join(into, 'own-helper.ts'), 'export const own = true\n')

    // --look writes nothing
    const lookOut = execFileSync(process.execPath, [join(kit, 'bos/bin/take-part.mjs'), 'update', into, '--look'], { encoding: 'utf8' })
    expect(lookOut).toContain('would bring')
    expect(lookOut).toContain(`badge.ts -> badge.ts${CLASH_SUFFIX}`)
    expect(readFileSync(join(into, cssPath), 'utf8')).toBe(oldCss)
    expect(existsSync(join(into, `badge.ts${CLASH_SUFFIX}`))).toBe(false)
    expect(existsSync(join(into, 'gone-untouched.ts'))).toBe(true)

    // Real update via CLI
    const runOut = execFileSync(process.execPath, [join(kit, 'bos/bin/take-part.mjs'), 'update', into], { encoding: 'utf8' })
    expect(runOut).toContain(`badge.ts${CLASH_SUFFIX}`)
    expect(readFileSync(join(into, cssPath), 'utf8')).toBe(realCss)
    expect(readFileSync(join(into, badgePath), 'utf8')).toBe(`${realBadge}\n// client footer\n`)
    // Clash: original kept, marked diff3 copy beside it
    expect(readFileSync(join(into, 'badge.ts'), 'utf8')).toBe('// client door line 1\nexport * from "./old"\n')
    const marked = readFileSync(join(into, `badge.ts${CLASH_SUFFIX}`), 'utf8')
    expect(marked).toContain('<<<<<<< your copy')
    expect(marked).toContain('||||||| when it was taken')
    expect(marked).toContain('>>>>>>> the kit today')
    // Removed files: untouched dropped, edited left alone, client's own file untouched
    expect(existsSync(join(into, 'gone-untouched.ts'))).toBe(false)
    expect(readFileSync(join(into, 'gone-edited.ts'), 'utf8')).toContain('// client kept this')
    expect(readFileSync(join(into, 'own-helper.ts'), 'utf8')).toBe('export const own = true\n')

    // Settle the clash by removing the side file, then update twice in a row
    rmSync(join(into, `badge.ts${CLASH_SUFFIX}`))
    const first = updateParts(into)
    expect([first.plan.add, first.plan.take, first.plan.drop, first.plan.merged, first.plan.both, first.plan.blind]).toEqual([[], [], [], [], [], []])
    const lockBeforeSecond = readFileSync(join(into, PARTS_LOCK), 'utf8')
    const second = updateParts(into)
    expect([second.plan.add, second.plan.take, second.plan.drop, second.plan.merged, second.plan.both, second.plan.blind]).toEqual([[], [], [], [], [], []])
    expect(readFileSync(join(into, PARTS_LOCK), 'utf8')).toBe(lockBeforeSecond)
  })

  it('gives clean changes back into a kit checkout via 3-way merge and blocks leaks and local imports', () => {
    const at = app({ name: 'harbour-quay' }), into = join(at, 'src/taken')
    take('badge', into)
    const badgePath = 'ui/src/badge/badge.tsx'
    const realBadge = readFileSync(join(into, badgePath), 'utf8')
    git(at, 'init', '-q')
    git(at, 'add', '-A')
    git(at, 'commit', '-qm', 'taken')

    // Prepare a throwaway kit checkout whose badge.tsx also moved at the top
    const kitCopy = mkdtempSync(join(tmpdir(), 'take-give-kit-'))
    made.push(kitCopy)
    mkdirSync(join(kitCopy, 'bos/bin'), { recursive: true })
    writeFileSync(join(kitCopy, 'bos/bin/new-os.mjs'), '')
    mkdirSync(dirname(join(kitCopy, badgePath)), { recursive: true })
    writeFileSync(join(kitCopy, badgePath), `// newer kit top\n${realBadge}`)

    // Client improves badge.tsx cleanly
    writeFileSync(join(into, badgePath), `${realBadge}\n// better badge aria\n`)
    const lookRes = giveParts(into, { into: kitCopy, look: true })
    expect(lookRes.laid).toEqual([badgePath])
    expect(readFileSync(join(kitCopy, badgePath), 'utf8')).toBe(`// newer kit top\n${realBadge}`)

    const given = giveParts(into, { into: kitCopy })
    expect(given.laid).toEqual([badgePath])
    expect(given.clash).toEqual([])
    expect(readFileSync(join(kitCopy, badgePath), 'utf8')).toBe(`// newer kit top\n${realBadge}\n// better badge aria\n`)

    // Guard checks: key, email, phone, private address, client name, own-code import
    const key = `gh${'p_'}${'a1B2'.repeat(9)}`
    const cases: [string, string][] = [
      [`const k = '${key}'\n`, 'holds a key'],
      ['// mail nilo@inbox.local\n', 'email'],
      ['// call +44 113 496 0000\n', 'phone'],
      ['// host 192.168.10.42\n', 'private address'],
      ['// made for harbour-quay\n', 'says "harbour-quay"'],
      [`import { x } from '${'../'.repeat(4)}own/secret.ts'\n`, 'which stays here'],
      ["import { y } from '@/own/client'\n", 'which stays here'],
    ]
    for (const [badLine, expected] of cases) {
      writeFileSync(join(into, badgePath), `${badLine}${realBadge}`)
      const blocked = giveParts(into, { into: kitCopy, look: true })
      expect(blocked.laid, badLine).toEqual([])
      expect(blocked.stays.some(([p, why]: string[]) => p === badgePath && !!why?.includes(expected)), `${badLine} -> ${JSON.stringify(blocked.stays)}`).toBe(true)
    }
  }, 120_000)

  it('finds the merge base from a published release via SISO_BLOCKS_FROM and caches it, and lays beside when missing everywhere', () => {
    const at = app(), into = join(at, 'src/taken')
    take('badge', into)
    const badgePath = 'ui/src/badge/badge.tsx'
    const realBadge = readFileSync(join(into, badgePath), 'utf8')
    const oldBadge = `// from release v0.1.9\n${realBadge}`

    // Build a fake published release v0.1.9 containing oldBadge
    const relFrom = mkdtempSync(join(tmpdir(), 'part-rel-from-')), relCache = mkdtempSync(join(tmpdir(), 'part-rel-cache-'))
    made.push(relFrom, relCache)
    const tree = join(relFrom, 'tree'), out = join(relFrom, 'v0.1.9')
    mkdirSync(dirname(join(tree, badgePath)), { recursive: true })
    mkdirSync(out, { recursive: true })
    writeFileSync(join(tree, badgePath), oldBadge)
    writeFileSync(join(tree, 'RELEASE.json'), JSON.stringify({ tag: 'v0.1.9', files: { [badgePath]: sha(oldBadge) } }))
    const tgzName = 'siso-blocks-v0.1.9.tar.gz'
    execFileSync('tar', ['-czf', join(out, tgzName), '-C', tree, '.'])
    writeFileSync(join(out, 'SHA256SUMS'), `${sha(readFileSync(join(out, tgzName)))}  ${tgzName}\n`)

    // Client has NO git repo, lock points to v0.1.9, client edited the bottom of badge.tsx
    const lock = readPartsLock(into)
    lock.kit = 'v0.1.9'
    lock.files[badgePath] = { from: badgePath, sha256: sha(oldBadge) }
    writePartsLock(into, lock)
    writeFileSync(join(into, badgePath), `${oldBadge}\n// client bottom line\n`)

    const prevFrom = process.env.SISO_BLOCKS_FROM, prevCache = process.env.SISO_BLOCKS_CACHE, prevOff = process.env.SISO_BLOCKS_OFFLINE
    try {
      process.env.SISO_BLOCKS_FROM = relFrom; process.env.SISO_BLOCKS_CACHE = relCache; process.env.SISO_BLOCKS_OFFLINE = '1'
      const res = updateParts(into)
      expect([res.plan.merged, res.plan.blind, res.plan.both]).toEqual([[badgePath], [], []])
      expect(readFileSync(join(into, badgePath), 'utf8')).toBe(`${realBadge}\n// client bottom line\n`)
      expect(existsSync(join(relCache, 'v0.1.9', 'RELEASE.json'))).toBe(true)

      // When no base exists anywhere, falls back to blind and lays the new file beside
      const lockMissing = readPartsLock(into)
      lockMissing.kit = 'v9.9.9'
      lockMissing.files[badgePath] = { from: badgePath, sha256: sha(oldBadge) }
      writePartsLock(into, lockMissing)
      writeFileSync(join(into, badgePath), `${oldBadge}\n// client edit\n`)
      const blind = updateParts(into)
      expect(blind.plan.blind).toEqual([badgePath])
      expect(readFileSync(join(into, `${badgePath}${CLASH_SUFFIX}`), 'utf8')).toBe(realBadge)
      expect(readFileSync(join(into, badgePath), 'utf8')).toBe(`${oldBadge}\n// client edit\n`)
    } finally {
      if (prevFrom === undefined) delete process.env.SISO_BLOCKS_FROM; else process.env.SISO_BLOCKS_FROM = prevFrom
      if (prevCache === undefined) delete process.env.SISO_BLOCKS_CACHE; else process.env.SISO_BLOCKS_CACHE = prevCache
      if (prevOff === undefined) delete process.env.SISO_BLOCKS_OFFLINE; else process.env.SISO_BLOCKS_OFFLINE = prevOff
    }
  })

  it('reads home.sums and moved.txt on single-part updates', () => {
    const at = app(), into = join(at, 'src/taken'), metaDir = mkdtempSync(join(tmpdir(), 'part-meta-'))
    made.push(metaDir)
    take('badge', into)
    const badgePath = 'ui/src/badge/badge.tsx'
    const realBadge = readFileSync(join(into, badgePath), 'utf8')
    const clientEdit = `${realBadge}\n// upstreamed edit\n`
    writeFileSync(join(metaDir, 'home.sums'), `${sha(clientEdit)}  ${badgePath}\n`)
    writeFileSync(join(metaDir, 'moved.txt'), 'v0.1.0  Old.\nv0.2.0  Use setLocaleStorageKey.\n')
    const lock = readPartsLock(into)
    lock.kit = 'v0.1.5'
    lock.files[badgePath] = { from: badgePath, sha256: sha('older-base') }
    writePartsLock(into, lock)
    writeFileSync(join(into, badgePath), clientEdit)

    const res = updateParts(into, { metaDir })
    expect(res.plan.homed).toEqual([badgePath])
    expect(res.plan.take).toEqual([badgePath])
    expect(res.plan.blind).toEqual([])
    expect(readFileSync(join(into, badgePath), 'utf8')).toBe(realBadge)
    expect(res.moved).toEqual(['Use setLocaleStorageKey.'])
  })
  it('keeps for each file the kit it came from when a second part is taken from a newer one, and the way of taking of the first', () => {
    const into = mkdtempSync(join(tmpdir(), 'part-two-kits-'))
    take('badge', into, 'aaaaaaa', { plain: true })
    const first = readPartsLock(into)
    take('approval-card', into, 'bbbbbbb')
    const both = readPartsLock(into)
    expect(both.kit).toBe('bbbbbbb')
    expect(both.files['badge.ts'].kit).toBe('aaaaaaa')
    expect(both.files['approval-card.ts'].kit).toBeUndefined()
    expect(both.options).toEqual({ plain: true, ownColours: false })
    expect(first.files['badge.ts'].kit).toBeUndefined()
    rmSync(into, { recursive: true })
  })
})
