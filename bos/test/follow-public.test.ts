import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { newestGreen, round } from '../bin/follow-public.mjs'

let work = '', kit = '', app = '', now = Date.parse('2027-01-01T00:00:00Z')
const git = (at: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: at, encoding: 'utf8' }).trim()
const put = (at: string, path: string, text: string) => { mkdirSync(join(at, path, '..'), { recursive: true }); writeFileSync(join(at, path), text) }
const commit = (at: string) => { git(at, 'add', '.'); git(at, 'commit', '-qm', 'x'); return git(at, 'rev-parse', 'HEAD') }
const says = (sha: string) => async () => new Response(JSON.stringify({ workflow_runs: sha ? [{ head_sha: sha }] : [] }))
// A kit that lays one file, and says that a file is open when the app changed it.
const lays = (text: string) => `import { readFileSync, writeFileSync } from 'node:fs'
const [, , app] = process.argv, mine = readFileSync(app + '/src.txt', 'utf8')
if (mine.startsWith('mine')) writeFileSync(app + '/.os-kit.json', JSON.stringify({ kit: 'a', files: {}, open: { 'src.txt': {} } }))
else { writeFileSync(app + '/src.txt', ${JSON.stringify(text)}); writeFileSync(app + '/.os-kit.json', JSON.stringify({ kit: 'b', files: {} })) }`
const release = (text: string) => { put(kit, 'bos/bin/update-os.mjs', lays(text)); return commit(kit) }
const go = (sha: string, more = {}) => round(app, { ask: says(sha), kitUrl: kit, now, ...more })
const installed = () => (existsSync(join(work, 'live')) ? readFileSync(join(work, 'live'), 'utf8') : '')

beforeEach(() => {
  work = mkdtempSync(join(tmpdir(), 'follow-public-')); kit = join(work, 'kit'); app = join(work, 'shop')
  mkdirSync(kit); mkdirSync(app); git(kit, 'init', '-q', '-b', 'main'); git(app, 'init', '-q', '-b', 'main')
  put(app, 'src.txt', 'old'); put(app, '.os-kit.json', '{"kit":"a","files":{}}')
  put(app, 'package.json', JSON.stringify({ name: 'shop', version: '1.0.0', scripts: { build: 'node -e "if (/bad/.test(require(\'fs\').readFileSync(\'src.txt\',\'utf8\'))) { console.error(\'red\'); process.exit(1) }"' } }))
  put(app, 'own/follow-public.json', JSON.stringify({ from: 'owner/repo', look: ['true'], install: ['cp', 'src.txt', join(work, 'live')], note: { in: 'ops/notes', says: 'A new version.' } }))
  commit(app)
})
afterEach(() => rmSync(work, { recursive: true, force: true }))

it('a green version goes in by itself, once, and the next one not on the same day', async () => {
  const one = release('one')
  expect(await go(one)).toMatchObject({ state: 'updated', runs: one })
  expect(installed()).toBe('one')
  expect(readFileSync(join(app, 'src.txt'), 'utf8')).toBe('one')
  expect(readFileSync(join(app, `ops/notes/2027-01-01-${one.slice(0, 7)}.md`), 'utf8')).toBe('A new version.\n')
  expect(git(app, 'status', '--porcelain')).toBe('')
  expect((await go(one)).state).toBe('current')
  const two = release('two')
  expect((await go(two)).state).toBe('later')
  now += 13 * 3_600_000
  expect((await go(two)).state).toBe('updated')
  expect(installed()).toBe('two')
}, 60_000)

it('nothing moves when the build is red, and that version is not tried again until somebody asks', async () => {
  const before = git(app, 'rev-parse', 'HEAD'), bad = release('bad')
  expect(await go(bad)).toMatchObject({ state: 'held', tried: bad, why: expect.stringContaining('red') })
  expect([installed(), git(app, 'rev-parse', 'HEAD'), existsSync(`${app}.next`)]).toEqual(['', before, false])
  const at = readFileSync(`${app}.follow.json`, 'utf8')
  expect((await go(bad, { kitUrl: join(work, 'nowhere') })).why).toBe(JSON.parse(at).why)
  expect((await go(release('good'))).state).toBe('updated')
}, 60_000)

it('a file that both sides changed, or a change in no commit, waits for a person', async () => {
  put(app, 'src.txt', 'mine'); commit(app)
  expect((await go(release('one'))).why).toContain('somebody has to choose: src.txt')
  put(app, 'src.txt', 'not in a commit')
  expect((await go(release('two'))).why).toContain('in no commit')
  expect(installed()).toBe('')
}, 60_000)

it('--look builds it and leaves what runs alone', async () => {
  const one = release('one')
  expect(await go(one, { look: true })).toMatchObject({ state: 'ready', ready: one })
  expect([installed(), readFileSync(join(app, 'src.txt'), 'utf8')]).toEqual(['', 'old'])
  expect((await go(one)).state).toBe('updated')
}, 60_000)

it('an app that comes after a trial takes what the trial took, and nothing from a trial that stands still', async () => {
  const one = release('one'), trial = (said: object) => writeFileSync(join(work, 'trial.follow.json'), JSON.stringify(said)), now = Date.now(), at = new Date(now).toISOString()
  put(app, 'own/follow-public.json', JSON.stringify({ ...JSON.parse(readFileSync(join(app, 'own/follow-public.json'), 'utf8')), after: 'trial' })); commit(app)
  const two = release('two'); await expect(go(two)).rejects.toThrow('has not followed')
  trial({ at, state: 'held', tried: two }); expect((await go(two)).state).toBe('current')
  trial({ at, state: 'updated', runs: one }); expect(await go(two)).toMatchObject({ state: 'updated', runs: one })
  trial({ at: new Date(now - 4 * 86_400_000).toISOString(), runs: two }); await expect(go(two)).rejects.toThrow('has not looked')
}, 60_000)

it('without a green run there is nothing to take, and an answer that is no answer is an error', async () => {
  expect(await newestGreen('owner/repo', says(''))).toBe('')
  await expect(newestGreen('owner/repo', async () => new Response('', { status: 403 }))).rejects.toThrow('403')
  await expect(newestGreen('owner/repo', says('main; rm x'))).rejects.toThrow('no commit')
})
