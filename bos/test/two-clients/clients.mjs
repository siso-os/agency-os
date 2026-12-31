// The same two clients in the quick test and the historical browser run.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readLock, versionOf } from '../../bin/laid.mjs'
import { BACK_DIR } from '../../bin/update.mjs'

export const kit = fileURLToPath(new URL('../../..', import.meta.url))
export const clients = [
  { trade: 'shop', id: 'dispatch', label: 'Dispatch', colour: 'tide', off: 'boards', switchName: 'Whiteboards' },
  { trade: 'studio', id: 'briefs', label: 'Briefs', colour: 'brass', off: 'rota', switchName: 'Rota' },
]
export const read = path => readFileSync(path, 'utf8')
const put = (path, body) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, body) }
const shared = 'src/base/fold.ts'
const home = 'bos/workspace/' + shared
const improvement = 'export const foldedWords = (value: string) => fold(value).trim().split(/\\s+/).filter(Boolean)'
const local = 'export const sameWords = (a: string, b: string) => fold(a) === fold(b)'
const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args], { cwd, encoding: 'utf8' }).trim()

export function command(root, tool, ...args) {
  return execFileSync(process.execPath, [join(root, 'bos/bin', tool + '.mjs'), ...args], { encoding: 'utf8', env: { ...process.env, KIT_REPO: kit } })
}

// Take the actual examples the agent receives, including the imports and the page's default export.
export function customise(app, guide, { id, label, trade }, postgres = false) {
  const files = [...guide.matchAll(/```tsx?\n\/\/ own\/bookings\/(\S+)\n([\s\S]*?)```/g)]
  assert.equal(files.length, 3)
  for (const [, file, example] of files) {
    let code = example.replaceAll('bookings', id).replaceAll('Bookings', label)
    if (file === 'block.tsx') put(join(app, 'own/weekplan/block.tsx'), example.replace("id: 'bookings',", "id: 'weekplan', instead: 'calendar',").replace('Bookings', 'Week plan'))
    if (postgres && file === 'server.ts') {
      const alternative = guide.match(/\/\/ PostgreSQL alternative for own\/bookings\/server.ts\n([\s\S]*?)```/)
      assert.ok(alternative)
      put(join(app, 'own', id, 'postgres.ts'), alternative[1].replaceAll('bookings', id))
      put(join(app, 'own', id, 'sqlite.ts'), code)
      code = `import postgres from './postgres.ts'
import sqlite from './sqlite.ts'
export default process.env.PGHOST ? postgres : sqlite
`
    }
    put(join(app, 'own', id, file), code)
  }
  put(join(app, 'own/weekplan/page.tsx'), `export default function Plan() { return <h1>Week plan for ${label}</h1> }\n`)
  if (trade === 'shop') appendFileSync(join(app, shared), '\n' + improvement + '\n')
  else put(join(app, shared), local + '\n\n' + read(join(app, shared)))
}

export function snapshot(root, ignore = []) {
  const files = {}
  function visit(folder) {
    for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
      if (!folder && ignore.includes(entry.name)) continue
      const path = join(folder, entry.name)
      if (entry.isDirectory()) visit(path)
      else files[path] = createHash('sha256').update(readFileSync(join(root, path))).digest('hex')
    }
  }
  visit('')
  return files
}

export function interrupt(app, root = kit) {
  const before = snapshot(app, ['dist', 'dist-server', 'node_modules'])
  const result = spawnSync(process.execPath, ['--import', fileURLToPath(new URL('./interrupt.mjs', import.meta.url)), join(root, 'bos/bin/update.mjs'), app], { encoding: 'utf8' })
  assert.equal(result.status, 1, result.stderr)
  assert.match(result.stderr, /Update stopped.*\nNothing was changed/)
  assert.deepEqual(snapshot(app, ['dist', 'dist-server', 'node_modules']), before)
}

// A real second commit in a disposable kit, never the working checkout.
export function give(root, shop) {
  const later = join(root, 'later')
  mkdirSync(later)
  const tar = join(root, 'kit.tar')
  git(kit, 'archive', '-o', tar, 'HEAD', '--', '.')
  execFileSync('tar', ['-xf', tar, '-C', later])
  git(later, 'init', '-q')
  git(later, 'add', '-f', '.')
  git(later, 'commit', '-qm', 'Before the contribution')
  const clean = read(join(later, home))
  const name = readLock(shop).name, address = 'nilo@inbox.local', key = 'sk-' + 'x'.repeat(27)
  for (const [path, value] of [['src/base/words.ts', name], ['src/base/late.ts', address], ['src/tables/named.ts', key]]) {
    appendFileSync(join(shop, path), '\n// ' + value + '\n')
  }
  const output = command(kit, 'give-os', shop, '--into', later)
  assert.ok(!output.includes(key))
  assert.equal(git(later, 'diff', '--name-only'), home)
  assert.equal(read(join(later, home)), clean + '\n' + improvement + '\n')
  git(later, 'commit', '-qam', 'Split search terms after folding accents')
  assert.notEqual(versionOf(later), versionOf(kit))
  return later
}

export function secondUpdate(app, later, client, own) {
  const before = snapshot(app, [BACK_DIR, 'data', 'dist', 'dist-server', 'node_modules'])
  command(later, 'update', app)
  assert.equal(readLock(app).kit, versionOf(later))
  assert.ok(read(join(app, shared)).includes(improvement))
  if (client.trade === 'studio') assert.ok(read(join(app, shared)).includes(local))
  assert.deepEqual(snapshot(join(app, 'own')), own)
  return () => {
    command(later, 'update', app, '--back')
    assert.ok(!existsSync(join(app, BACK_DIR)))
    assert.deepEqual(snapshot(app, [BACK_DIR, 'data', 'dist', 'dist-server', 'node_modules']), before)
  }
}
