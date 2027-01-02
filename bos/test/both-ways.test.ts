// What an app makes better in the kit's own files lives through an update, and goes back into the kit; what is the business's stays home.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { PACKAGES } from '../vite.mjs'
import { changesIn, layOver, staysFor } from '../bin/give-os.mjs'
import { hash, readLock, writeLock } from '../bin/laid.mjs'
import { newOs } from '../bin/new-os.mjs'
import { layTogether } from '../bin/three.mjs'
import { update } from '../bin/update-os.mjs'
import { loadDictionary } from '../../host/bin/tenant-words.mjs'

/** Each of these lays down thousands of files, which takes a minute where others are at work. */
vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })
const HOME = 'src/home/home.tsx', SNAGS = 'src/snags/snags.tsx', FILES = 'src/files/files.tsx', BUTTON = 'className="ws-hero-find"', OURS = 'className="ws-hero-find" data-tall=""'
let root = '', app = '', repo = '', beside = '', real: Record<string, string> = {}
const put = (at: string, words: string) => { mkdirSync(dirname(at), { recursive: true }); writeFileSync(at, words) }, read = (path: string) => readFileSync(join(app, path), 'utf8')
const git = (...words: string[]) => execFileSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...words], { encoding: 'utf8' }).trim()
/** The app as an older kit laid it down: that kit is in git, and said these files otherwise than today's. */
function madeWith(older: Record<string, string>) {
  for (const [path, words] of Object.entries(older)) { put(join(repo, 'bos/workspace', path), words); put(join(app, path), words) }
  git('add', '-A'); git('commit', '-qm', 'an older kit'); const lock = readLock(app)
  for (const [path, words] of Object.entries(older)) lock.files[path] = hash(words)
  delete lock.open; delete lock.pending; rmSync(join(app, '.os-kit-new'), { recursive: true, force: true }); writeLock(app, { ...lock, kit: git('rev-parse', '--short=16', 'HEAD^{tree}') })
}
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'both-ways-')); app = join(root, 'quay'); repo = join(root, 'repo'); beside = join(root, 'beside'); mkdirSync(repo); mkdirSync(beside)
  git('init', '-q'); process.env.KIT_REPO = repo; process.env.KIT_AT = 'packages/kit'; newOs(app, { name: 'Quay' }); real = Object.fromEntries([HOME, SNAGS, FILES].map((path) => [path, read(path)]))
})
afterAll(() => { delete process.env.KIT_REPO; delete process.env.KIT_AT; rmSync(root, { recursive: true, force: true }) })

describe('an update', () => {
  it('keeps a button somebody changed, and brings what the kit made new in the same file', () => {
    expect(real[HOME]).toContain(BUTTON); madeWith({ [HOME]: `// said otherwise then\n${real[HOME]}` }); put(join(app, HOME), read(HOME).replace(BUTTON, OURS))
    const { plan } = update(app); expect(plan).toMatchObject({ merged: [HOME], both: [], blind: [], take: [] }); expect(read(HOME)).toBe(real[HOME]!.replace(BUTTON, OURS))
    expect(update(app).plan).toMatchObject({ keep: [HOME], merged: [], both: [] })
  })
  it('names a file where both changed the same line, leaves it as it was, and asks until it is settled', () => {
    const [line] = real[SNAGS]!.split('\n').filter((one) => one.startsWith('import ')); madeWith({ [SNAGS]: real[SNAGS]!.replace(line!, '// one') }); put(join(app, SNAGS), read(SNAGS).replace('// one', '// two'))
    const mine = read(SNAGS), first = update(app).plan; expect(first.both).toEqual([SNAGS]); expect(read(SNAGS)).toBe(mine)
    const marked = read(`.os-kit-new/${SNAGS}`); expect(marked).toMatch(/<<<<<<< this app\n\/\/ two\n\|\|\|\|\|\|\| the kit it was made with\n\/\/ one\n=======/); expect(marked).toContain(line)
    expect(update(app).plan.both).toEqual([SNAGS]); expect(changesIn(app, { beside }).unsettled).toEqual([SNAGS]) // a second update does not take it for settled
    rmSync(join(app, '.os-kit-new', SNAGS)); expect(update(app).plan).toMatchObject({ both: [], keep: [HOME, SNAGS] }); expect(readLock(app).open).toBeUndefined()
    writeFileSync(join(app, SNAGS), real[SNAGS]!)
  })
  it('says so when the older kit is not here, and never guesses', () => {
    madeWith({ [FILES]: `// then\n${real[FILES]}` }); put(join(app, FILES), `${read(FILES)}// theirs\n`); const lock = readLock(app); writeLock(app, { ...lock, kit: '0123456789abcdef' })
    const mine = read(FILES); expect(update(app).plan).toMatchObject({ blind: [FILES], both: [] }); expect(read(FILES)).toBe(mine)
    writeFileSync(join(app, FILES), real[FILES]!); rmSync(join(app, '.os-kit-new'), { recursive: true })
  })
  it('of a system that took only the kit keeps its own blocks, its versions and its change', () => {
    const shop = join(root, 'shop'), kit = join(shop, 'blocks/bos/src/money/cash-tender.tsx'); put(join(shop, 'package.json'), '{"name":"shop","dependencies":{"react":"^19.0.0"},"devDependencies":{"vite":"^7.0.0"}}'); put(join(shop, 'blocks/till/a.ts'), 'theirs')
    execFileSync(process.execPath, ['--no-warnings', fileURLToPath(new URL('../bin/new-os.mjs', import.meta.url)), shop, '--kit-only']); expect(Object.keys(readLock(shop).files).filter((path) => ![...PACKAGES.map((one: string) => `${one}/`), 'shelf/', 'PROVENANCE'].some((one) => path.startsWith(`blocks/${one}`)))).toEqual([])
    const mine = `${readFileSync(kit, 'utf8')}// theirs\n`; writeFileSync(kit, mine); expect(update(shop).plan).toMatchObject({ keep: ['blocks/bos/src/money/cash-tender.tsx'], take: [], both: [] })
    const now = JSON.parse(readFileSync(join(shop, 'package.json'), 'utf8')); expect([now.dependencies.react, now.devDependencies.vite, now.dependencies.vite, now.scripts]).toEqual(['^19.0.0', '^7.0.0', undefined, undefined]); expect(now.dependencies.clsx).toBeTruthy()
    expect([readFileSync(kit, 'utf8'), readFileSync(join(shop, 'blocks/till/a.ts'), 'utf8'), existsSync(join(shop, 'own'))]).toEqual([mine, 'theirs', false])
  })
  it('of a picture both changed takes neither side by itself', () => {
    const [mine, was, next] = ['a\0b', 'a\0', 'a\0c'].map((one) => Buffer.from(one)); expect(layTogether({ mine, was, next }, beside).clash).toBe(1); expect(layTogether({ mine, was, next: was }, beside)).toEqual({ bytes: mine, clash: 0 })
  })
})
describe('a give', () => {
  const words = loadDictionary(undefined, { words: ['Quay', 'quillby'] }), why = (line: string, was = '') => staysFor('src/a.ts', Buffer.from(`${was}\n${line}`), Buffer.from(was), words)
  it('takes a change and the file it brought along, and lays it over what the kit became since', () => {
    madeWith({ [HOME]: real[HOME]! }); put(join(app, 'src/home/tall.ts'), 'export const tall = true\n'); put(join(app, 'src/alone.ts'), 'export {}\n'); put(join(app, 'own/debts/block.tsx'), 'theirs')
    put(join(app, HOME), `import { tall } from './tall.ts'\n${real[HOME]!.replace(BUTTON, `${BUTTON} data-tall={tall}`)}`)
    const { give, stays, extra } = changesIn(app, { beside }); expect([[...give.keys()], stays, extra]).toEqual([[HOME, 'src/home/tall.ts'], [], ['src/alone.ts']])
    const into = join(root, 'today'), kit = join(into, 'packages/kit/bos'), at = join(kit, 'workspace', HOME); put(join(kit, 'bin/new-os.mjs'), ''); put(at, `${real[HOME]}// newer\n`)
    expect(layOver(give, into, beside)).toEqual({ laid: [`packages/kit/bos/workspace/${HOME}`, 'packages/kit/bos/workspace/src/home/tall.ts'], clash: [], had: [], refused: [] })
    expect(readFileSync(at, 'utf8')).toBe(`${read(HOME)}// newer\n`); expect(existsSync(join(kit, 'workspace/src/alone.ts'))).toBe(false)
    expect(layOver(give, into, beside)).toMatchObject({ laid: [], had: [expect.stringContaining('home.tsx'), expect.stringContaining('tall.ts')] }) // given twice changes nothing
  })
  it('names the line for a name, a key or somebody\'s data, and copies nothing of that file', () => {
    put(join(app, 'src/home/tall.ts'), 'export const tall = "Quay"\n'); const { give, stays } = changesIn(app, { beside })
    expect(give.size).toBe(0); expect(stays).toEqual(expect.arrayContaining([['src/home/tall.ts', 'line 1 says "Quay"'], [HOME, 'it asks for src/home/tall.ts, which stays here']]))
  })
  it('reads only what the app wrote itself, and never prints a key', () => {
    const key = `gh${'p_'}${'a1B2'.repeat(9)}`; expect(why(`const it = '${key}'`)).toBe('line 2 holds a key'); expect(why('const password = "correct-horse-battery"')).toBe('line 2 holds a key')
    expect(why('// ask nilo@inbox.local')).toContain('email'); expect(why('call(\'+44 113 496 0000\')')).toContain('phone'); expect(why("get('https://shop.boats.co/x')")).toContain('website'); expect(why('// GB29 NWBK 6016 1331 9268 19')).toContain('bank')
    expect(why('// Quillby wants it')).toContain('says'); expect(why("t('Quays', 'x', 'ann@example.com', 'http://127.0.0.1:4600')")).toBeUndefined(); expect(why('', 'Quay, nilo@inbox.local')).toBeUndefined()
  })
  it('of a file the kit has no more, or has another by that name, says so and writes nothing', () => {
    const into = join(root, 'other'), kit = join(into, 'bos'); put(join(kit, 'bin/new-os.mjs'), ''); put(join(kit, 'a.ts'), 'another')
    const { laid, refused } = layOver(new Map([['src/gone.ts', { home: 'bos/gone.ts', mine: Buffer.from('b'), was: Buffer.from('a') }], ['src/a.ts', { home: 'bos/a.ts', mine: Buffer.from('b'), was: null }]]), into, beside)
    expect(laid).toEqual([]); expect(refused.map(([path]: string[]) => path)).toEqual(['src/gone.ts', 'src/a.ts']); expect(readFileSync(join(kit, 'a.ts'), 'utf8')).toBe('another'); expect(existsSync(join(kit, 'gone.ts'))).toBe(false)
  })
})
