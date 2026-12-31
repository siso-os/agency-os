import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import test from 'node:test'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Scanner } from '@tailwindcss/oxide'
import { health, openState } from './follow.mjs'

async function probe(t, { shop, broken, required, version = 'v1' }) {
  const paths = []
  const server = createServer(({ url }, res) => {
    paths.push(url)
    if (url === '/health') return res.end('ok')
    if (url === '/health?version=1') return res.end(JSON.stringify({ version, shop }))
    if (shop === false || broken && url === '/s/checkout') return res.writeHead(404).end()
    if (url === '/s/checkout') return res.writeHead(303, { location: '/s/cart' }).end()
    res.writeHead(200, { 'content-type': 'text/html' }).end('<p>Prints</p>')
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const result = await health(server.address().port, 'v1', required)
  return { ...result, paths: paths.slice(2) }
}

test('an agency needs no shop pages but still needs the right version', async t => {
  assert.deepEqual(await probe(t, { shop: false }), { up: true, checkout: true, shop: false, paths: [] })
  assert.equal((await probe(t, { shop: false, version: 'old' })).up, false)
})
test('a shop must open its front and checkout, including an empty cart', async t => {
  assert.deepEqual(await probe(t, { shop: true }), { up: true, checkout: true, shop: true, paths: ['/s/', '/s/checkout', '/s/cart'] })
})
test('a broken checkout refuses the release', async t => {
  assert.equal((await probe(t, { shop: true, broken: true })).checkout, false)
})
test('a new version cannot drop the running shop', async t => {
  const live = await probe(t, { shop: true })
  assert.equal((await probe(t, { shop: false, required: live.shop })).up, false)
})
test('an older version still has to serve both pages', async t => {
  assert.deepEqual(await probe(t, {}), { up: true, checkout: true, shop: true, paths: ['/s/', '/s/checkout', '/s/cart'] })
  assert.equal((await probe(t, { broken: true })).checkout, false)
  assert.equal((await probe(t, { shop: 'false' })).up, false)
})

test('Git ignores the backup and release while Tailwind still sees the staged pages', t => {
  const root = mkdtempSync(join(tmpdir(), 'follow-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' })
  const folder = join(root, '.follow'), ignore = join(folder, '.gitignore')
  const src = join(folder, 'release-1/src')
  mkdirSync(src, { recursive: true })
  writeFileSync(join(src, 'page.tsx'), '<input type="file" className="sr-only" />')
  writeFileSync(ignore, '*\n') // What an older installation left.
  openState(folder)
  // The build runs from the release directory, including in houses without a Git checkout.
  const cwd = process.cwd()
  process.chdir(join(folder, 'release-1'))
  try {
    const scanner = new Scanner({ sources: [{ base: src, pattern: '.', negated: false }] })
    assert.ok(scanner.scan().includes('sr-only'))
  } finally { process.chdir(cwd) }
  git('init', '-q')
  const privatePaths = ['.follow/backups/copy.db', '.follow/pending.json', '.follow/release-1/src/page.tsx']
  assert.deepEqual(git('check-ignore', ...privatePaths).trim().split('\n'), privatePaths)
  writeFileSync(ignore, '/*\n# local rule\n')
  openState(folder)
  assert.equal(readFileSync(ignore, 'utf8'), '/*\n# local rule\n')
})
