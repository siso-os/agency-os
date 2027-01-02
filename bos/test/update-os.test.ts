// A newer workspace is laid down under a business that is already at work: what the business wrote stays, to the letter.
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { diskPolicyFor, hasLibrary, hash, isTheirs, readLock, versionOf, writeLock } from '../bin/laid.mjs'
import { KIT_TEST } from '../bin/check-app.mjs'
import { CHECK, newOs } from '../bin/new-os.mjs'
import { olderKit, wentTo } from '../bin/three.mjs'
import { planOf, update } from '../bin/update-os.mjs'

const FRONT = ['src', 'home', 'home.tsx'].join('/')
/** Each of these lays down thousands of files, which takes a minute where others are at work. */
vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })
let home = '', app = ''
const at = (path: string) => join(app, path), read = (path: string) => readFileSync(at(path), 'utf8'), put = (path: string, words: string) => { mkdirSync(dirname(at(path)), { recursive: true }); writeFileSync(at(path), words) }
/** As if the kit had said something else about this file when the app was made. */
const older = (path: string, words: string) => { const lock = readLock(app); lock.files[path] = hash(words); writeLock(app, lock) }
beforeAll(() => { home = mkdtempSync(join(tmpdir(), 'update-')); app = join(home, 'quay'); newOs(app, { name: 'Quay', look: 'tide', as: 'vans' }) })
afterAll(() => rmSync(home, { recursive: true, force: true }))

describe('an update', () => {
  it('of the newest changes nothing', () => {
    const before = read('src/first.ts'), { plan, packages } = update(app); expect([plan.add, plan.take, plan.drop, plan.keep, plan.both, packages]).toEqual([[], [], [], [], [], false]); expect(plan.same).toBeGreaterThan(500); expect(read('src/first.ts')).toBe(before)
  })
  it('brings what is newer, and leaves what is theirs', () => {
    const real = { day: read('src/mine/day.tsx'), home: read(FRONT), money: read('src/money/sums.ts'), chat: read('src/talk/rooms.ts') }
    put('src/mine/day.tsx', 'older'); older('src/mine/day.tsx', 'older')                       // the kit moved on, nobody here touched it
    put(FRONT, `${real.home}// ours\n`)                                          // touched here, the kit stood still
    put('src/money/sums.ts', `${real.money}// ours\n`); older('src/money/sums.ts', 'older')     // touched here, and the kit moved on
    rmSync(at('src/talk/rooms.ts')); put('src/gone.ts', 'old'); older('src/gone.ts', 'old')     // taken out here; and one the kit no longer has
    put('own/debts/block.tsx', 'their block'); put('own/debts/deep/page.tsx', 'their page'); put('src/first.ts', 'their first day'); put('src/theirs.ts', 'a file of theirs')
    const app0 = JSON.parse(read('package.json')), missing = app0.dependencies['react-dom']
    delete app0.dependencies['react-dom']
    app0.dependencies.leaflet = '1.9.4'
    app0.dependencies.react = '18.0.0'
    app0.devDependencies.typescript = '5.7.3'
    app0.dependencies.vite = '6.0.0'
    delete app0.devDependencies.vite
    app0.scripts.build = 'their build'
    put('package.json', JSON.stringify(app0))
    expect(update(app, { look: true }).plan.take).toEqual(['src/mine/day.tsx']); expect(read('src/mine/day.tsx')).toBe('older')
    const { plan, packages } = update(app)
    expect(plan).toMatchObject({ add: [], take: ['src/mine/day.tsx'], drop: ['src/gone.ts'], keep: [FRONT, 'src/talk/rooms.ts'], both: [], blind: ['src/money/sums.ts'] }); expect(packages).toBe(true)
    expect(read('src/mine/day.tsx')).toBe(real.day); expect(read(FRONT)).toBe(`${real.home}// ours\n`); expect(read('src/money/sums.ts')).toBe(`${real.money}// ours\n`); expect(read('.os-kit-new/src/money/sums.ts')).toBe(real.money)
    expect([existsSync(at('src/talk/rooms.ts')), existsSync(at('src/gone.ts'))]).toEqual([false, false])
    expect([read('own/debts/block.tsx'), read('own/debts/deep/page.tsx'), read('src/first.ts'), read('src/theirs.ts')]).toEqual(['their block', 'their page', 'their first day', 'a file of theirs'])
    const now = JSON.parse(read('package.json'))
    expect(now.dependencies).toEqual({ ...app0.dependencies, 'react-dom': missing })
    expect(now.devDependencies).toEqual(app0.devDependencies)
    expect(now.scripts.build).toBe('their build'); expect(now.name).toBe('quay')
  })
  it('asks about a file it could not lay together until somebody settled it', () => {
    const again = update(app)
    expect(again.packages).toBe(false)
    expect(again.plan).toMatchObject({ take: [], blind: ['src/money/sums.ts'] }); rmSync(at('.os-kit-new/src/money/sums.ts'))
    expect(update(app).plan).toMatchObject({ take: [], keep: [FRONT, 'src/money/sums.ts', 'src/talk/rooms.ts'], both: [], blind: [] })
  })
  it('finds what an app started from in the app\'s own repository, when no machine has that kit any more', () => {
    const git = (...args: string[]) => execFileSync('git', ['-C', app, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'core.hooksPath=/dev/null', ...args], { stdio: 'pipe' }), path = 'src/home/first.tsx', real = read(path), was = real.replace(/\n$/, '\n// said before\n')
    put(path, was); older(path, was); const lock = readLock(app); lock.kit = 'unknown'; writeLock(app, lock)
    git('init', '-q'); git('add', path); git('commit', '-qm', 'Made'); const ours = `// ours\n${was}`; put(path, ours)
    const { plan } = update(app); rmSync(at('.git'), { recursive: true })
    expect([plan.merged, plan.blind, plan.both]).toEqual([[path], [], []]); expect(read(path)).toBe(`// ours\n${real}`); put(path, real)
  })
  it('fetches the published release named in the lock via SISO_BLOCKS_FROM, verifies SHA256SUMS, caches it, and merges three ways', () => {
    const sha = (b: string | Buffer) => createHash('sha256').update(b).digest('hex')
    const relFrom = mkdtempSync(join(tmpdir(), 'rel-from-')), relCache = mkdtempSync(join(tmpdir(), 'rel-cache-'))
    const path = 'src/home/first.tsx', real = read(path), was = real.replace(/\n$/, '\n// old release line\n')
    const makeRel = (tag: string, files: Record<string, string>, badSum = false) => {
      const tree = join(relFrom, `tree-${tag}`), out = join(relFrom, tag), sums: Record<string, string> = {}
      mkdirSync(out, { recursive: true })
      for (const [f, body] of Object.entries(files)) { mkdirSync(dirname(join(tree, f)), { recursive: true }); writeFileSync(join(tree, f), body); sums[f] = sha(body) }
      writeFileSync(join(tree, 'RELEASE.json'), JSON.stringify({ tag, files: sums }))
      const name = `siso-blocks-${tag}.tar.gz`
      execFileSync('tar', ['-czf', join(out, name), '-C', tree, '.'])
      writeFileSync(join(out, 'SHA256SUMS'), `${badSum ? '0'.repeat(64) : sha(readFileSync(join(out, name)))}  ${name}\n`)
    }
    const prevFrom = process.env.SISO_BLOCKS_FROM, prevCache = process.env.SISO_BLOCKS_CACHE, prevOff = process.env.SISO_BLOCKS_OFFLINE
    try {
      makeRel('v0.1.9', { [`bos/workspace/${path}`]: was })
      process.env.SISO_BLOCKS_FROM = relFrom; process.env.SISO_BLOCKS_CACHE = relCache; process.env.SISO_BLOCKS_OFFLINE = '1'
      put(path, `// client edit\n${was}`); older(path, was); const lock = readLock(app); lock.kit = 'v0.1.9'; writeLock(app, lock)
      const { plan } = update(app)
      expect([plan.merged, plan.blind, plan.both]).toEqual([[path], [], []])
      expect(read(path)).toBe(`// client edit\n${real}`)
      expect(existsSync(join(relCache, 'v0.1.9', 'RELEASE.json'))).toBe(true)

      // Second merge uses cache without SISO_BLOCKS_FROM
      delete process.env.SISO_BLOCKS_FROM
      put(path, `// second edit\n${was}`); older(path, was); const lock2 = readLock(app); lock2.kit = 'v0.1.9'; writeLock(app, lock2)
      const second = update(app)
      expect(second.plan.merged).toEqual([path])
      expect(read(path)).toBe(`// second edit\n${real}`)

      // Tampered SHA256SUMS is refused
      makeRel('v0.1.8', { [`bos/workspace/${path}`]: was }, true)
      process.env.SISO_BLOCKS_FROM = relFrom
      put(path, `// tampered\n${was}`); older(path, was); const lock3 = readLock(app); lock3.kit = 'v0.1.8'; writeLock(app, lock3)
      expect(() => update(app)).toThrow('does not match SHA256SUMS')

      // Missing everywhere falls back to blind beside
      put(path, `// missing\n${was}`); older(path, was); const lock4 = readLock(app); lock4.kit = 'v9.9.9'; writeLock(app, lock4)
      const missing = update(app)
      expect(missing.plan.blind).toEqual([path])
      expect(read(`.os-kit-new/${path}`)).toBe(real)
      rmSync(at(`.os-kit-new/${path}`), { force: true })
      put(path, real); update(app)
    } finally {
      if (prevFrom === undefined) delete process.env.SISO_BLOCKS_FROM; else process.env.SISO_BLOCKS_FROM = prevFrom
      if (prevCache === undefined) delete process.env.SISO_BLOCKS_CACHE; else process.env.SISO_BLOCKS_CACHE = prevCache
      if (prevOff === undefined) delete process.env.SISO_BLOCKS_OFFLINE; else process.env.SISO_BLOCKS_OFFLINE = prevOff
      rmSync(relFrom, { recursive: true, force: true }); rmSync(relCache, { recursive: true, force: true })
    }
  })
  it('reads home.sums and moved.txt: retires changes that came home and prints moved notes', () => {
    const sha = (b: string | Buffer) => createHash('sha256').update(b).digest('hex')
    const metaDir = mkdtempSync(join(tmpdir(), 'meta-os-'))
    const path = 'src/home/first.tsx', real = read(path), edited = `${real}\n// change already upstreamed\n`
    try {
      writeFileSync(join(metaDir, 'home.sums'), `${sha(edited)}  bos/workspace/${path}\n`)
      writeFileSync(join(metaDir, 'moved.txt'), 'v0.1.0  Old note.\nv0.2.0  Call configureRegion once.\n')
      put(path, edited); older(path, 'older-base'); const lock = readLock(app); lock.kit = 'v0.1.5'; writeLock(app, lock)
      const res = update(app, { metaDir })
      expect(res.plan.homed).toEqual([path])
      expect(res.plan.take).toContain(path)
      expect(res.plan.blind).toEqual([])
      expect(read(path)).toBe(real)
      expect(res.moved).toEqual(['Call configureRegion once.'])
    } finally {
      rmSync(metaDir, { recursive: true, force: true })
    }
  })
  it('names the place of the very line a business changed, however much else of that file moved elsewhere', () => {
    const line = (n: number) => `export interface Thing${n} { id: string; name: string }`, was = Array.from({ length: 9 }, (_, n) => line(n)), split = new Map([['src/a.ts', new Set(was.slice(0, 7))], ['src/b.ts', new Set(was.slice(7))]])
    const said = (mine: string[]) => wentTo(`<<<<<<< yours\n${mine.join('\n')}\n||||||| before\n${was.join('\n')}\n=======\nexport * from './a.ts'\n>>>>>>> kit\n`, split)
    expect(said(was.map((one, n) => (n === 8 ? one.replace('{', '{ branch?: string;') : one)))).toEqual(['src/b.ts']); expect(said([...was.slice(0, 8), 'export type Ours = 1', was[8]!])).toEqual(['src/b.ts']); expect(said(was)).toEqual(['src/a.ts', 'src/b.ts'])
  })
  it('says where the lines went that an app changed and the kit has moved', () => {
    const marked = ['<<<<<<< this app', 'export const limit = 280, said = "ours"', '||||||| the kit it was made with', 'export const limit = 500, said = "a long line of the kit"', '=======', '>>>>>>> the kit today', ''].join('\n'), was = 'export const limit = 500, said = "a long line of the kit"'
    expect(wentTo(marked, new Map([['src/a.ts', new Set(['short'])], ['src/wins/server.ts', new Set([was])]]))).toEqual(['src/wins/server.ts'])
    // Written another way in the same place, it went nowhere.
    expect(wentTo(marked, new Map([['src/a.ts', new Set(['short'])]]))).toEqual([]); expect(wentTo(marked.replace('=======\n', `=======\n  ${was}\n`), new Map([['src/b.ts', new Set([was])]]))).toEqual([])
  })
  it('knows a release by its number, and any other kit by its tree', () => {
    const kit = join(home, 'kit'); mkdirSync(kit); writeFileSync(join(kit, 'RELEASE.json'), JSON.stringify({ tag: 'v9.8.7' })); expect(versionOf(kit)).toBe('v9.8.7')
    const other = join(home, 'other'), git = (...words: string[]) => execFileSync('git', ['-C', other, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'core.hooksPath=/dev/null', ...words], { stdio: 'ignore' })
    mkdirSync(other); writeFileSync(join(other, 'one.txt'), 'one'); git('init', '-q'); git('add', 'one.txt'); git('commit', '-qm', 'one'); expect(versionOf(other)).toMatch(/^[0-9a-f]{16}$/)
    const bare = join(home, 'bare'); mkdirSync(bare); expect(versionOf(bare)).toBe('unknown')
    const staged = join(home, 'staged-non-git'), fold = 'export const fold = (s: string) => s\n'
    mkdirSync(join(staged, 'bos/bin'), { recursive: true }); mkdirSync(join(staged, 'bos/workspace/src/base'), { recursive: true })
    writeFileSync(join(staged, 'bos/bin/new-os.mjs'), '// kit\n'); writeFileSync(join(staged, 'bos/workspace/src/base/fold.ts'), fold)
    const ver = versionOf(staged); expect(ver).toMatch(/^[0-9a-f]{16}$/); expect(versionOf(staged)).toBe(ver)
    const fromStaged = olderKit({ folder: bare, lock: { kit: ver, files: { 'src/base/fold.ts': hash(fold) } }, beside: home, kit: staged })
    expect(fromStaged('src/base/fold.ts')?.toString('utf8')).toBe(fold)
    expect(olderKit({ folder: bare, lock: { kit: 'unknown', files: { 'src/base/fold.ts': hash(fold) } }, beside: home, kit: staged })('src/base/fold.ts')).toBeNull()
    expect(olderKit({ folder: bare, lock: { kit: '0123456789abcdef', files: { 'src/base/fold.ts': hash(fold) } }, beside: home, kit: staged })('src/base/fold.ts')).toBeNull()
    expect(olderKit({ folder: bare, lock: { kit: ver, files: { 'src/base/fold.ts': hash('different') } }, beside: home, kit: staged })('src/base/fold.ts')).toBeNull()
    writeFileSync(join(staged, 'bos/workspace/src/base/fold.ts'), `${fold}// v2\n`); expect(versionOf(staged)).not.toBe(ver)
  })
  it('finds the list of an app that has it under an older name, and leaves one list', () => {
    renameSync(at('.os-kit.json'), at('.kit-os.json')); mkdirSync(at('.kit-os-new'), { recursive: true }); put('.kit-os-new/left.ts', 'laid beside last time')
    expect(readLock(app).name).toBe('Quay'); expect(update(app).plan).toMatchObject({ add: [], take: [], both: [] })
    expect([existsSync(at('.os-kit.json')), existsSync(at('.kit-os.json'))]).toEqual([true, false]); expect(Object.keys(readLock(app).files).filter((path) => path.startsWith('.kit'))).toEqual([])
  })
  it('of an app from before is only done when it is asked for, and what stood there is kept beside it', () => {
    rmSync(at('.os-kit.json')); put(FRONT, 'from before'); expect(() => update(app)).toThrow('--take-all'); expect(read(FRONT)).toBe('from before')
    const { plan } = update(app, { takeAll: true }); expect(plan.take).toContain(FRONT); expect(read('.os-kit-new/before/src/home/home.tsx')).toBe('from before'); expect(read('own/debts/block.tsx')).toBe('their block'); expect(read('src/first.ts')).toBe('their first day'); expect(readLock(app).name).toBe('quay')
    expect(() => update(home)).toThrow('no app made with')
  })
})

it.each([false, true])('keeps applied SQL byte-for-byte across upstream edits and removals (takeAll=%s)', async (takeAll) => {
  const folder = join(home, `sql-${takeAll}`), changed = 'migrations/001.sql', removed = 'src/db/migrations/old/002.sql'
  const added = 'src/db/migrations/003.sql', local = 'src/db/migrations/004.sql', query = 'src/db/query.sql'
  const applied = Buffer.from('\uFEFF-- applied\r\nSELECT 1;\r\n'), newer = 'SELECT 2;\n'
  const write = (root: string, path: string, body: string | Buffer) => {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), body)
  }
  write(folder, 'package.json', '{"name":"sql"}')
  write(folder, 'src/server/server.ts', '')
  for (const path of [changed, removed, local, query]) write(folder, path, applied)
  // The client's own step has since been accepted into the kit under the same name.
  write(folder, 'home.sums', `${createHash('sha256').update(applied).digest('hex')}  -\n`)
  writeLock(folder, { name: 'sql', files: { [changed]: hash(applied), [removed]: hash(applied), [query]: hash(applied) } })
  const kit: { newOs(folder: string): void } = await import('../bin/new-os.mjs')
  const make = vi.spyOn(kit, 'newOs').mockImplementation((fresh) => {
    mkdirSync(join(fresh, 'own'), { recursive: true })
    write(fresh, 'package.json', '{"dependencies":{},"devDependencies":{}}')
    for (const path of [changed, added, local, query]) write(fresh, path, newer)
  })
  try {
    const { plan } = update(folder, { takeAll, metaDir: folder })
    expect(plan).toMatchObject({ keep: [changed, local], left: [removed], take: [query], add: [added], drop: [], both: [], blind: [], homed: [] })
    expect(readLock(folder).files[changed]).toBe(hash(applied))
    for (const path of [changed, removed, local]) expect(readFileSync(join(folder, path))).toEqual(applied)
    for (const path of [added, query]) expect(readFileSync(join(folder, path), 'utf8')).toBe(newer)
  } finally { make.mockRestore() }
})

describe('the connectors in an app', () => {
  const make = (name: string, more = {}) => { app = join(home, name); newOs(app, { name: 'Quay', ...more }) }
  it('get newer with an update, and what one reaches stays the word of the business', () => {
    make('linked', { whatsappLink: 'http://127.0.0.1:5491' }); const page = read('connect/whatsapp/page.tsx'), set = read('own/whatsapp/config.ts'), view = read('connect/task-os/view.ts')
    put('connect/whatsapp/page.tsx', 'older'); older('connect/whatsapp/page.tsx', 'older'); put('connect/task-os/view.ts', `${view}// ours\n`)
    expect(update(app).plan).toMatchObject({ add: [], take: ['connect/whatsapp/page.tsx'], drop: [], keep: ['connect/task-os/view.ts'], both: [], blind: [] })
    expect([read('connect/whatsapp/page.tsx'), read('own/whatsapp/config.ts'), read('connect/task-os/view.ts')]).toEqual([page, set, `${view}// ours\n`]); expect(set).toContain('5491')
  })
  it('are taken new where they were laid in before anybody kept count of them', () => {
    const lock = readLock(app), files = Object.fromEntries(Object.entries(lock.files).filter(([path]) => !path.startsWith('connect/whatsapp/'))); writeLock(app, { ...lock, files }); put('connect/whatsapp/view.ts', 'as it was then'); put('connect/whatsapp/page.tsx', 'as we made it')
    const fresh = join(home, 'linked-new'); newOs(fresh, { name: 'Quay' }); const then: Record<string, string> = { 'connect/whatsapp/view.ts': 'as it was then', 'connect/whatsapp/page.tsx': 'as it was then' }
    const { plan } = planOf(app, fresh, readLock(app), { beside: home, older: (path: string) => (then[path] ? Buffer.from(then[path]) : null) }); expect([plan.take, plan.both, plan.blind]).toEqual([['connect/whatsapp/view.ts'], ['connect/whatsapp/page.tsx'], []])
  })
  it('stay out where the business left them out, and leave its own block of that name alone', () => {
    make('unlinked', { noWhatsapp: true }); rmSync(at('connect/task-os'), { recursive: true }); put('own/whatsapp/block.tsx', '// Our own phone.'); const { plan } = update(app)
    expect([plan.add, plan.take, plan.drop, plan.both, plan.blind]).toEqual([[], [], [], [], []]); expect(read('own/whatsapp/block.tsx')).toBe('// Our own phone.'); expect([existsSync(at('connect/whatsapp')), existsSync(at('connect/task-os')), existsSync(at('connect/client-desk'))]).toEqual([false, false, true])
  })
  it('migrates legacy own/ lock entries to connect/ and library/ without mutating own/', () => {
    const hasDataOs = existsSync(fileURLToPath(new URL('../../../data-os/bin/data-os.mjs', import.meta.url)))
    make('legacy', { noLibrary: true, noWhatsapp: true, noClientDesk: true, noTaskOs: true })
    put('own/debts/block.tsx', '// custom business block\n')
    put('own/whatsapp/config.ts', 'export const CONFIG = { url: "http://127.0.0.1:5491" }\n')
    put('own/whatsapp/block.tsx', '// legacy kit whatsapp block\n')
    put('own/whatsapp/server.ts', '// legacy kit whatsapp server\n')
    put('own/library/library.json', '{"stays":true}\n')
    put('own/library/page.tsx', '// legacy kit library page\n')
    put('own/library/engine/bin/data-os.mjs', '// legacy kit library engine\n')
    const lock = readLock(app)
    lock.files['own/whatsapp/block.tsx'] = hash('// legacy kit whatsapp block\n')
    lock.files['own/whatsapp/server.ts'] = hash('// legacy kit whatsapp server\n')
    lock.files['own/task-os/block.tsx'] = hash('// legacy removed task-os\n')
    lock.files['own/library/page.tsx'] = hash('// legacy kit library page\n')
    lock.files['own/library/engine/bin/data-os.mjs'] = hash('// legacy kit library engine\n')
    writeLock(app, lock)
    const walkOwn = (dir: string, base = dir): Record<string, string> => Object.fromEntries(readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap((one) => {
      const full = join(dir, one.name)
      return one.isDirectory() ? Object.entries(walkOwn(full, base)) : [[full.slice(base.length + 1), readFileSync(full, 'utf8')]]
    }))
    const ownBefore = walkOwn(at('own'))
    const logs: string[] = []
    const spy = vi.spyOn(console, 'log').mockImplementation((...args) => { logs.push(args.join(' ')) })
    try {
      const res = update(app)
      expect(walkOwn(at('own'))).toEqual(ownBefore)
      expect(res.plan.drop.filter((p: string) => p.startsWith('own/'))).toEqual([])
      expect(Object.keys(readLock(app).files).filter((p) => p.startsWith('own/'))).toEqual([])
      expect(existsSync(at('connect/whatsapp/server.ts'))).toBe(true)
      expect(existsSync(at('connect/task-os'))).toBe(false)
      expect(existsSync(at('connect/client-desk'))).toBe(false)
      expect(existsSync(at('library/engine/bin/data-os.mjs'))).toBe(hasDataOs)
      expect(logs).toHaveLength(1)
      expect(logs[0]).toContain('own/whatsapp/block.tsx')
      expect(logs[0]).toContain('own/whatsapp/server.ts')
      if (hasDataOs) expect(logs[0]).toContain('own/library/page.tsx')
      expect(logs[0]).not.toContain('own/debts/block.tsx')
      expect(logs[0]).not.toContain('own/task-os/block.tsx')
      expect(res.obsoleteOwn).not.toContain('own/whatsapp/config.ts')
      expect(res.obsoleteOwn).not.toContain('own/library/library.json')
      logs.length = 0
      const second = update(app)
      expect([second.plan.add, second.plan.take, second.plan.drop, second.obsoleteOwn, logs]).toEqual([[], [], [], [], []])
      expect(walkOwn(at('own'))).toEqual(ownBefore)
    } finally { spy.mockRestore() }
  })
})
it('nothing that only the business has may be tidied away', () => {
  expect(diskPolicyFor('/srv/quay').cache_keep_latest).toEqual([])
  const { sacred_paths: safe } = diskPolicyFor('/srv/quay'); expect(safe).toEqual(expect.arrayContaining(['business.db', 'seal.key', 'library', 'uploads', 'copies'].map((one) => join('/srv/quay/data', one))))
  expect(isTheirs('own/whatsapp/server.ts')).toBe(true)
  expect(isTheirs('own/library/page.tsx')).toBe(true)
  expect(isTheirs('connect/whatsapp/server.ts')).toBe(false)
  expect(isTheirs('library/page.tsx')).toBe(false)
  expect(['own/debts/block.tsx', 'own/whatsapp/config.ts', 'own/library/library.json', 'own/whatsapp/server.ts', 'own/library/page.tsx', 'connect/whatsapp/server.ts', 'library/page.tsx', 'src/home/home.tsx'].map(isTheirs)).toEqual([true, true, true, true, true, false, false, false])
})
// Data OS lies beside the kit in our own repository, not in a checkout that left it out nor in a release of the kit alone.
describe.skipIf(!existsSync(fileURLToPath(new URL('../../../data-os/bin/data-os.mjs', import.meta.url))))('the Library in an app', () => {
  const lib = (name: string, more = {}) => { app = join(home, name); newOs(app, { name: 'Quay', ...more }) }
  it('comes by itself, and an update brings its newer files and leaves the word of the business', () => {
    lib('with', { stays: true }); expect(JSON.parse(read('own/library/library.json'))).toEqual({ stays: true }); expect(Object.keys(readLock(app).files)).not.toContain('own/library/library.json'); expect(read('package.json')).toContain('>=22.18')
    const page = read('library/page.tsx'), engine = read('library/engine/src/agent.ts'); put('library/page.tsx', 'older'); older('library/page.tsx', 'older'); put('library/engine/src/agent.ts', `${engine}// ours\n`)
    expect(update(app).plan).toMatchObject({ add: [], take: ['library/page.tsx'], drop: [], keep: ['library/engine/src/agent.ts'], both: [], blind: [] })
    expect(read('library/page.tsx')).toBe(page); expect(read('library/engine/src/agent.ts')).toBe(`${engine}// ours\n`); expect(JSON.parse(read('own/library/library.json'))).toEqual({ stays: true })
  })
  it('stays as it is when the kit has none beside it, and out when the business took it out', () => {
    const fresh = join(home, 'alone'); newOs(fresh, { name: 'Quay', noLibrary: true }); expect([hasLibrary(app), hasLibrary(fresh)]).toEqual([true, false])
    const { plan, now } = planOf(app, fresh, readLock(app)); expect([plan.drop, plan.left]).toEqual([[], []]); expect(now['library/page.tsx']).toBe(readLock(app).files['library/page.tsx'])
    rmSync(at('library'), { recursive: true }); const { plan: after } = update(app); expect([after.add, after.take, after.drop]).toEqual([[], [], []]); expect(existsSync(at('library'))).toBe(false); expect(JSON.parse(read('own/library/library.json'))).toEqual({ stays: true })
  })
  it('is not laid in behind the back of a business that never had it, and is taken up where Data OS laid it in by itself', () => {
    lib('without', { noLibrary: true }); expect(update(app).plan.add).toEqual([]); expect([hasLibrary(app), read('package.json').includes('>=22.13')]).toEqual([false, true])
    execFileSync(process.execPath, ['--no-warnings', fileURLToPath(new URL('../../../data-os/bin/data-os.mjs', import.meta.url)), 'block', app]); put('library/page.tsx', 'an older one')
    expect(update(app).plan.blind).toEqual(['library/page.tsx']); expect(read('library/page.tsx')).toBe('an older one'); expect(Object.keys(readLock(app).files)).toContain('library/page.tsx')
  })
})

/** An app of an earlier kit: its package.json as that kit wrote it, with what the business changed in it. */
const earlier = (name: string, scripts: Record<string, string>) => {
  const folder = join(home, name), pkg = join(folder, 'package.json')
  newOs(folder, { name, noLibrary: true })
  const old = JSON.parse(readFileSync(pkg, 'utf8')); Object.assign(old.scripts, scripts); writeFileSync(pkg, JSON.stringify(old))
  return { folder, notices: update(folder).notices.join('\n'), now: JSON.parse(readFileSync(pkg, 'utf8')).scripts as Record<string, string> }
}
/** The step of the one check that runs the tests of the business. */
const ownTests = (folder: string) => {
  spawnSync(process.execPath, ['--no-warnings', 'blocks/bos/bin/check-app.mjs', '--only', 'own-tests'], { cwd: folder, encoding: 'utf8', timeout: 120_000 })
  return (JSON.parse(readFileSync(join(folder, 'dist/check.json'), 'utf8')) as { steps: { id: string; state: string; names?: string[]; detail?: string }[] }).steps.find((one) => one.id === 'own-tests')!
}
const failing = (name: string, why: string) => `import { test } from '${'node:'}test'\ntest('${name}', () => { throw new Error('${why}') })\n`

it('an older generated app runs the new gates and keeps its own scripts', () => {
  const { folder, now, notices } = earlier('earlier', {
    check: 'npm start check', local: 'echo kept',
    test: 'node --no-warnings --test packages/approvals/approvals.test.ts packages/do-once/once-sqlite.test.ts',
  })
  expect(now.local).toBe('echo kept')
  expect(now.check).toBe(CHECK); expect(notices).not.toContain('npm run check'); expect(now.test).toBe(KIT_TEST)
  expect(execFileSync('npm', ['test'], { cwd: folder, encoding: 'utf8' })).toContain('approvals')
  // The new check runs what the business tests itself, and says in words why it is red.
  for (const one of readdirSync(join(folder, 'tests')).filter((name) => name.includes('.test.'))) rmSync(join(folder, 'tests', one))
  writeFileSync(join(folder, 'tests/fees.test.mjs'), failing('the harbour fee is whole', 'a penny short'))
  expect(ownTests(folder)).toMatchObject({ state: 'fail', names: ['the harbour fee is whole'], detail: 'Error: a penny short' })
  rmSync(join(folder, 'tests/fees.test.mjs')); expect(ownTests(folder)).toMatchObject({ state: 'pass', detail: 'tests/ has no tests' })
  writeFileSync(join(folder, 'packages/foundation.js'), 'export function checkFoundation() { return ["fake"] }')
  expect(() => execFileSync('npm', ['test'], { cwd: folder, stdio: 'pipe' })).toThrow()
})
it('a check command of the business stays its own, and the update says so', () => {
  const { now, notices } = earlier('own-check', { check: 'node my-check.mjs' })
  expect(now.check).toBe('node my-check.mjs')
  expect(notices).toContain('`npm run check` uses your own command. It was left alone.'); expect(notices).toContain(CHECK)
})
it('a test command of the business still runs in the check that replaced the older one', () => {
  const { folder, now } = earlier('own-test', { check: 'npm test && npm start check', test: 'node mine.mjs' })
  expect([now.check, now.test]).toEqual([CHECK, 'node mine.mjs'])
  for (const one of readdirSync(join(folder, 'tests')).filter((name) => name.includes('.test.'))) rmSync(join(folder, 'tests', one))
  writeFileSync(join(folder, 'mine.mjs'), 'console.log("our stock does not add up"); process.exit(1)\n')
  expect(ownTests(folder)).toMatchObject({ state: 'fail', detail: expect.stringContaining('our stock does not add up') as string })
  writeFileSync(join(folder, 'mine.mjs'), ''); expect(ownTests(folder).state).toBe('pass')
  // One that runs the check itself comes to an end.
  writeFileSync(join(folder, 'mine.mjs'), "import { execFileSync } from 'node:child_process'\nexecFileSync(process.execPath, ['--no-warnings', 'blocks/bos/bin/check-app.mjs', '--only', 'own-tests'])\n")
  expect(ownTests(folder).state).toBe('pass')
})
