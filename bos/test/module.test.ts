// The units: every one has its page and its line for the last change, and nobody opens one past its door. The message is the line to paste.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { back, checkAll, faults, importsOf, note, noteFrom, purpose, read, unsaid, versionFiles } from '../bin/module.mjs'

let kit = ''
const put = (path: string, words: string) => { mkdirSync(dirname(join(kit, path)), { recursive: true }); writeFileSync(join(kit, path), words) }
const git = (...words: string[]) => execFileSync('git', ['-C', kit, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...words], { stdio: 'pipe' })
const keep = () => { git('add', '-A'); git('commit', '-qm', 'one') }
const thanks = 'bos/workspace/src/thanks/', wall = () => read(kit).get('thanks')
beforeAll(() => {
  kit = mkdtempSync(join(tmpdir(), 'units-'))
  for (const one of ['ui', 'bos']) put(`${one}/package.json`, JSON.stringify({ name: `@kit/${one}`, exports: { '.': './src/index.ts' } }))
  put('ui/src/index.ts', "export { Button } from './button/button.tsx'\n"); put('ui/src/button/button.tsx', 'export const Button = 1\n')
  put('bos/workspace/src/os.tsx', "import { Home } from './home/home.tsx'\n")
  put('bos/workspace/src/home/home.tsx', "import { Button } from '@kit/ui'\nimport { thank } from '../thanks/say.ts'\nexport const Home = [Button, thank]\n")
  put(`${thanks}say.ts`, '// origin: made here. Saying thank you: who, and what for. And more.\nexport const thank = 1\n'); put(`${thanks}inside.ts`, 'export const inside = 1\n')
  git('init', '-q')
  for (const unit of read(kit).values()) note(unit, `What ${unit.id} is`, { on: '2026-01-01' })
  keep()
})
afterAll(() => rmSync(kit, { recursive: true, force: true }))

it('holds in the kit itself (units + modular ceilings)', () => expect(checkAll().wrong).toEqual([]), 30_000)

it('writes the first page with the ways in of that day, and what it needs through the name of a package', () => {
  expect(wall().page).toMatchObject({ door: ['say.ts'], needs: [], versions: [{ n: 1, what: 'What thanks is' }] })
  expect(read(kit).get('home').page.needs).toEqual(['thanks', 'ui/button'])
  expect(faults(read(kit))).toEqual([])
})

it('asks for a line after a change, and has every version again by its seal', () => {
  put(`${thanks}say.ts`, 'export const thank = 2\nexport const more = 2\n')
  expect(unsaid(read(kit))).toEqual(['thanks'])
  // Words for the news are asked for: work without them is still sound work.
  expect(faults(read(kit))).toEqual([])
  note(wall(), 'More to say', { why: 'One word was not enough' })
  keep()
  put(`${thanks}say.ts`, 'export const thank = 3\nexport const more = 3\n')
  note(wall(), 'and louder', { small: true })
  keep()
  expect(unsaid(read(kit))).toEqual([])
  expect(wall().page.versions.map((one: { n: number; what: string }) => [one.n, one.what])).toEqual([[1, 'What thanks is'], [2, 'More to say; and louder']])
  expect(String(versionFiles(wall(), 1).get('say.ts'))).toContain('thank = 1')
  expect(() => note(wall(), 'Nothing')).toThrow('Nothing in thanks changed')
  expect(() => versionFiles(wall(), 7)).toThrow('has no version 7')
})

it('says who opens a unit past its door, and when nobody uses a way in', () => {
  put('bos/workspace/src/home/home.tsx', "import { inside } from '../thanks/inside.ts'\nexport const Home = inside\n")
  note(read(kit).get('home'), 'Looks inside')
  const said = faults(read(kit))
  expect(said).toHaveLength(2)
  expect(said[0]).toMatch(/home\.tsx opens thanks\/inside\.ts, which is not in its door\. Take it from say\.ts, or .* door thanks \+inside\.ts$/)
  expect(said[1]).toContain('door thanks -say.ts')
})

it('takes the lists that plug a module in for what they are, and anybody else for somebody who opens it', () => {
  put('bos/workspace/src/thanks/kinds.ts', 'export const thanks = 1\n'); put('bos/workspace/src/kinds.ts', "export { thanks } from './thanks/kinds.ts'\n")
  expect(faults(read(kit)).filter((one: string) => one.includes('kinds.ts'))).toEqual([])
  put('bos/workspace/src/pages.tsx', "export { thanks } from './thanks/kinds.ts'\n")
  expect(faults(read(kit)).filter((one: string) => one.includes('kinds.ts'))).toEqual([expect.stringContaining('pages.tsx opens thanks/kinds.ts, which is not in its door')])
  for (const one of ['thanks/kinds.ts', 'kinds.ts', 'pages.tsx']) rmSync(join(kit, 'bos/workspace/src', one))
})

it('puts a version back only over what is committed, and names what others miss in it', () => {
  put('bos/workspace/src/home/home.tsx', "import { more, thank } from '../thanks/say.ts'\nexport const Home = [more, thank]\n")
  put(`${thanks}inside.ts`, 'export const inside = 2\n')
  expect(() => back(wall(), 1)).toThrow('they would be lost')
  expect(readFileSync(join(kit, thanks, 'inside.ts'), 'utf8')).toContain('inside = 2')
  keep()
  expect(back(wall(), 1)).toContain('say.ts did not have more then, which home needs')
  expect(readFileSync(join(kit, thanks, 'say.ts'), 'utf8')).toContain('thank = 1')
})

it('reads imports and not what a comment shows, and the purpose from the first line', () => {
  expect(importsOf("// import { a } from './a.ts'\nimport { b as c, type D } from './b.ts'\nconst e = import('./e.ts')\n@import './f.css';").map((one: { to: string }) => one.to)).toEqual(['./b.ts', './e.ts', './f.css'])
  expect(purpose('// origin: made here. Saying thank you: who, and\n// what for. And more.\nconst a = 1')).toBe('Saying thank you: who, and what for.')
})

it('applies a table of notes at once, skips unchanged units, and fails before writing on an unknown id', () => {
  put(`${thanks}say.ts`, 'export const thank = 4\nexport const more = 4\n')
  put('bos/workspace/src/fresh/fresh.ts', 'export const fresh = 1\n')
  const beforeThanks = readFileSync(join(kit, thanks, 'unit.json'), 'utf8')
  expect(() => noteFrom(read(kit), [
    'id\twhat\twhy\tsmall\tname',
    'thanks\tNew thanks line\tBecause people asked\t\t',
    'ghost\tShould fail\t\t\t',
  ].join('\n'))).toThrow('there is no unit ghost')
  expect(readFileSync(join(kit, thanks, 'unit.json'), 'utf8')).toBe(beforeThanks)
  const res = noteFrom(read(kit), [
    'id\twhat\twhy\tsmall\tname',
    'thanks\tSmall repair to thanks\t\tyes\t',
    'home\tNew home screen\tPeople asked for it\t\t',
    'ui/button\tDid not change\t\t\t',
    'fresh\tFresh things people can track\t\t\tFresh',
  ].join('\n'), { on: '2026-01-02' })
  expect(res.skipped).toEqual(['ui/button'])
  expect(res.noted.map((one: { id: string; n: number }) => [one.id, one.n])).toEqual([['thanks', 2], ['home', 3], ['fresh', 1]])
  expect(read(kit).get('thanks').page.versions.at(-1).what).toContain('Small repair to thanks')
  expect(read(kit).get('home').page.versions.at(-1)).toMatchObject({ n: 3, what: 'New home screen', why: 'People asked for it' })
  expect(read(kit).get('fresh').page).toMatchObject({ id: 'fresh', name: 'Fresh', what: 'Fresh things people can track' })
  const badTsv = join(kit, 'bad.tsv')
  writeFileSync(badTsv, 'id\twhat\twhy\tsmall\tname\nmissing_unit\tNope\t\t\t\n')
  let cliErr = ''
  try { execFileSync('node', [join(import.meta.dirname, '../bin/module.mjs'), 'note', '--from', badTsv], { stdio: 'pipe' }) } catch (err: unknown) { cliErr = String((err as { stderr?: Buffer }).stderr ?? '') }
  expect(cliErr).toContain('there is no unit missing_unit')
  rmSync(join(kit, 'bos/workspace/src/fresh'), { recursive: true, force: true })
  rmSync(badTsv, { force: true })
})

it('joins two real branches with notes on one unit, verifies each seal and keeps both notes when going back', () => {
  const root = mkdtempSync(join(tmpdir(), 'join-units-')), src = join(root, 'bos/workspace/src'), folder = join(src, 'pair')
  const run = (...args: string[]) => execFileSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { stdio: 'pipe' })
  const save = () => { run('add', '-A'); run('commit', '-qm', 'save') }
  const pair = () => read(root).get('pair')
  try {
    mkdirSync(folder, { recursive: true })
    writeFileSync(join(src, 'os.tsx'), '')
    for (const side of ['a', 'b']) writeFileSync(join(folder, side), 'before')
    const page = JSON.stringify({ id: 'pair', name: 'Pair', what: 'Both', door: [], versions: [{ n: 7, what: 'Start', seal: pair().seal }] })
    writeFileSync(join(folder, 'unit.json'), page)
    run('init', '-q', '-b', 'start'); save()
    for (const side of ['a', 'b']) {
      run('switch', '-qc', side, 'start')
      writeFileSync(join(folder, side), side)
      note(pair(), side)
      expect(readFileSync(join(folder, 'unit.json'), 'utf8')).toBe(page)
      save()
    }
    run('merge', '-q', '--no-edit', 'a')
    expect(faults(read(root))).toEqual([])
    const unit = pair()
    expect(unit.notes).toHaveLength(2)
    expect(unit.page.versions.map(({ n }: { n: number }) => n)).toEqual([7, 8, 9])
    for (const { n, what } of unit.page.versions.slice(1)) {
      const files = versionFiles(unit, n)
      expect(String(files.get(what))).toBe(what)
      expect(String(files.get(what === 'a' ? 'b' : 'a'))).toBe('before')
    }
    writeFileSync(join(folder, 'a'), 'forgotten')
    expect(unsaid(read(root))).toEqual(['pair'])
    writeFileSync(join(folder, 'a'), 'a')
    back(pair(), 7)
    expect(readFileSync(join(folder, 'b'), 'utf8')).toBe('before')
    expect(pair().notes).toEqual(unit.notes)
    expect(pair().page.versions).toEqual(unit.page.versions)
    expect(unsaid(read(root))).toEqual(['pair'])
  } finally { rmSync(root, { recursive: true, force: true }) }
})
