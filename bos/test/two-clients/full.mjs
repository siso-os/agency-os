// Run sequentially, with this package's installed dependencies and an isolated PostgreSQL cluster.
import { chromium } from 'playwright-core'
import { cluster } from '../pg-store/cluster.ts'
import { items, run } from './browser.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createRequire } from 'node:module'
import { newOs } from '../../bin/new-os.mjs'
import { readLock, versionOf } from '../../bin/laid.mjs'
import { clients, command, customise, give, interrupt, kit, read, secondUpdate, snapshot } from './clients.mjs'

const root = mkdtempSync(join(process.env.UPGRADE_TMP || kit, '.upgrades-'))
const scratch = mkdtempSync(join(tmpdir(), 'old-kit-'))
const env = { ...process.env, PATH: join(kit, 'node_modules/.bin') + ':' + process.env.PATH, GOMAXPROCS: '1', RAYON_NUM_THREADS: '1' }
function build(app) {
  console.log('Building', app, readLock(app).kit)
  const exec = (command, ...args) => execFileSync(command, args, { cwd: app, env, encoding: 'utf8', maxBuffer: 16 << 20, stdio: 'pipe' })
  if (process.env.UPGRADE_BUNDLE_ONLY === '1') {
    exec('vite', 'build')
    exec('vite', 'build', '--ssr')
  }
  const output = process.env.UPGRADE_BUNDLE_ONLY === '1' ? exec('npm', 'start', 'check') : exec('npm', 'run', 'build')
  assert.match(output, /What it opens with holds/)
}

function historicalKit() {
  // The Dec 23 generator only makes a rental starter. This is the first kit with own/, a server and a workspace lock.
  const tree = 'de8312c2b9f985da6dceafd2778b4e77300c6380'
  const old = join(scratch, 'os-kit-' + tree.slice(0, 16))
  mkdirSync(old)
  const tar = join(scratch, 'old.tar')
  // Running archive in a monorepo subfolder filters the already-selected kit tree a second time.
  const history = process.env.UPGRADE_HISTORY || kit
  const gitDir = execFileSync('git', ['-C', history, 'rev-parse', '--absolute-git-dir'], { encoding: 'utf8' }).trim()
  execFileSync('git', ['--git-dir', gitDir, 'archive', '-o', tar, tree], { cwd: scratch })
  execFileSync('tar', ['-xf', tar, '-C', old])
  return old
}

// Exercise the database undo on a separate copy so the upgraded app can still take another update.
function restore(app, engine, expected) {
  const data = join(root, 'restore-' + engine + '-' + readLock(app).name)
  cpSync(join(app, 'data', engine), data, { recursive: true })
  const copies = readdirSync(join(data, 'copies')).filter(file => file.startsWith('before-step-'))
  assert.equal(copies.length, 1)
  execFileSync('npm', ['start', 'back', join(data, 'copies', copies[0])], { cwd: app, env: { ...env, DATA: data } })
  assert.deepEqual(items(data), expected)
}

try {
  const old = historicalKit(), guideApp = join(root, 'guide')
  newOs(guideApp, { noLibrary: true })
  const guide = read(join(guideApp, 'AGENTS.md'))
  for (const client of clients) {
    const app = join(root, client.id)
    command(old, 'new-os', app, '--as', client.trade, '--team', '--name', client.label + 'Trial')
    assert.equal(readLock(app).kit, versionOf(old))
    customise(app, guide, client, true)
    const pkg = JSON.parse(read(join(app, 'package.json')))
    pkg.dependencies.pg = createRequire(import.meta.url)('pg/package.json').version
    pkg.devDependencies['@types/pg'] = JSON.parse(read(join(kit, 'package.json'))).devDependencies['@types/pg']
    writeFileSync(join(app, 'package.json'), JSON.stringify(pkg, null, 2) + '\n')
    build(app)
  }
  const pg = await cluster()
  let browser
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROME, timeout: 90_000 })
    const apps = []
    for (const client of clients) {
      const app = join(root, client.id), own = snapshot(join(app, 'own'))
      const table = guide.match(/```sql\n(CREATE TABLE bookings [^\n]+)\n```/)
      assert.ok(table)
      await pg.admin.query(table[1].replace('bookings', client.id))
      await pg.admin.query(`CREATE ROLE ${client.id} LOGIN; GRANT SELECT ON ${client.id} TO ${client.id}`)
      const sqlite = await run(browser, app, client)
      const postgres = await run(browser, app, client, pg)
      apps.push({ app, client, own, sqlite, postgres })
      const before = snapshot(app, ['dist', 'dist-server', 'node_modules'])
      interrupt(app)
      const summary = command(kit, 'update', app)
      assert.match(summary, /step 0 to \d+/)
      assert.deepEqual(snapshot(join(app, 'own')), own)
      assert.ok(read(join(app, 'src/base/fold.ts')).includes(client.trade === 'shop' ? 'foldedWords' : 'sameWords'))
      command(kit, 'update', app, '--back')
      assert.deepEqual(snapshot(app, ['dist', 'dist-server', 'node_modules']), before)
      command(kit, 'update', app)
      assert.equal(readLock(app).kit, versionOf(kit))
      console.log(client.trade, 'interrupt, undo and first update passed')
      build(app)
      await run(browser, app, client, null, sqlite)
      await run(browser, app, client, pg, postgres)
      restore(app, 'sqlite', sqlite)
      restore(app, 'pg', postgres)
    }
    const later = give(root, apps[0].app)
    await pg.restart()
    for (const { app, client, own, sqlite, postgres } of apps) {
      const undo = secondUpdate(app, later, client, own)
      build(app)
      await run(browser, app, client, null, sqlite)
      await run(browser, app, client, pg, postgres)
      undo()
      console.log(client.trade, 'second update and undo passed')
    }
  } finally { try { await browser?.close() } finally { await pg.close() } }
} finally {
  rmSync(scratch, { recursive: true, force: true })
  rmSync(root, { recursive: true, force: true })
}
