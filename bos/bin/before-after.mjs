#!/usr/bin/env node
// How the workspace changed. From the kit or an app made from it, with its dependencies installed.
//   node bos/bin/before-after.mjs [--from origin/main] [--pages home,orders | --all] [--sizes phone,desk]
//     [--modes light,dark] [--out dist/before-after] [--expect home,orders] [--json]
// The figures instead of the pictures, the old system beside this one (src/shadow-sync/README.md):
//   node bos/bin/before-after.mjs --shadow <folder> --days 7 [--as-of 2026-12-28] [--json]
import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir, setPriority } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { MODES, SIZES, viewsOf } from './look/judge.mjs'
import { launch, open } from './look/run.mjs'
import { sampleOf } from './sample.mjs'
import { affected, list } from './before-after/choose.mjs'
import { compare, difference, shoot } from './before-after/pictures.mjs'
import { header, panel, report } from './before-after/report.mjs'
import { shadow } from './before-after/shadow.mjs'

const kit = resolve(import.meta.dirname, '../..'), original = existsSync(join(kit, 'bos/workspace/src'))
const root = original ? kit : resolve(kit, '..'), src = join(root, original ? 'bos/workspace/src' : 'src')
const bank = JSON.parse(readFileSync(join(kit, 'bos/docs/bank.json'), 'utf8')).pages
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 16 << 20 }).trimEnd()

function changed(from) {
  const tracked = git('diff', '--relative', '--name-only', '--no-renames', '-z', from, '--', '.')
  const added = git('ls-files', '-z', '--others', '--exclude-standard', '--', '.')
  return (tracked + added).split('\0').filter(Boolean)
    .filter((file) => !original || /^(bos\/(workspace\/|src\/|kit\.css|vite\.mjs|package\.json)|ui\/|showroom\/|connect\/|loop\/|shelf\/|package(-lock)?\.json)/.test(file))
    .filter((file) => !/(^|\/)(test|node_modules|dist)\//.test(file))
    .map((file) => original ? file.replace(/^bos\/workspace\//, '') : file)
}

function build(cwd, out) {
  execFileSync(process.execPath, [join(import.meta.dirname, 'before-after/build.mjs'), out, original ? 'kit' : 'app'], { cwd, stdio: ['ignore', 2, 2] })
}

/** Export just this package. Never switch branches, write into the checkout or publish a partial build. */
function baseline(commit, temp) {
  const cache = join(git('rev-parse', '--absolute-git-dir'), 'before-after', git('rev-parse', '--show-prefix'))
  const target = join(cache, commit)
  if (existsSync(join(target, original ? 'workspace.html' : 'index.html'))) return target
  const tree = join(temp, 'tree'), archive = join(temp, 'tree.tar')
  mkdirSync(tree)
  git('archive', '--format=tar', '--output=' + archive, commit, '--', '.')
  execFileSync('tar', ['-xf', archive, '-C', tree])
  // The workspace reads this package beside the kit, so the old build needs it beside the old tree.
  const pack = 'pack-vn-sea'
  if (original && git('ls-tree', '--name-only', commit, '--', '../' + pack)) {
    const beside = join(temp, pack), packed = join(temp, 'pack.tar')
    mkdirSync(beside)
    execFileSync('git', ['archive', '--format=tar', '--output=' + packed, commit, '--', '.'], { cwd: join(root, '..', pack) })
    execFileSync('tar', ['-xf', packed, '-C', beside])
  }
  symlinkSync(join(root, 'node_modules'), join(tree, 'node_modules'), 'junction')
  mkdirSync(cache, { recursive: true })
  const stage = mkdtempSync(join(cache, 'build-'))
  try {
    build(tree, stage)
    renameSync(stage, target)
  } finally { rmSync(stage, { recursive: true, force: true }) }
  return target
}

async function pictures(before, after, pages, views, temp) {
  const browser = await launch(['--disable-partial-raster', '--run-all-compositor-stages-before-draw']), sites = [], changes = new Map()
  try {
    for (const folder of [before, after]) sites.push(await open(folder))
    const tab = await browser.newPage(), sample = original && sampleOf(src)
    await tab.addScriptTag({ content: `window.compare = ${compare}` })
    for (const page of pages) for (const view of views) {
      console.error(`  ${page} · ${view.size} · ${view.mode}`)
      try {
        const shots = []
        for (const site of sites) {
          const address = original ? new URL(`workspace.html?fresh&still&${sample(bank.find((one) => one.place === page))}`, site.address).href : site.address
          shots.push(await shoot(browser, address, page, view))
        }
        const result = await difference(tab, ...shots)
        if (!result) continue
        const { images, ...diff } = result, row = { page, size: view.size, mode: view.mode, ...diff }
        // A shared change can produce hundreds of large pictures. Keep only this pair in memory.
        const file = join(temp, `${changes.size}.html`)
        writeFileSync(file, panel(row, images)); changes.set(row, file)
      } catch (error) { throw new Error(`${page} ${view.id}: ${error.message}`) }
    }
    return changes
  } finally { sites.forEach((one) => one.close()); await browser.close() }
}

async function main() {
  const args = process.argv.slice(2)
  if (args.some((one) => one === '--shadow' || one.startsWith('--shadow='))) {
    const { code, out } = await shadow(args, src)
    console.log(out); process.exitCode = code
    return
  }
  const options = Object.fromEntries(['from', 'pages', 'sizes', 'modes', 'out', 'expect'].map((name) => [name, { type: 'string' }]))
  const { values: flags } = parseArgs({ options: { ...options, all: { type: 'boolean' }, json: { type: 'boolean' } } })
  if (flags.all && flags.pages !== undefined) throw new Error('Choose --pages or --all')
  const known = bank.map((one) => one.place), expect = list(flags.expect, known)
  const views = viewsOf({ sizes: list(flags.sizes, Object.keys(SIZES)) ?? ['phone', 'desk'], modes: list(flags.modes, MODES), langs: ['en'] })
  const from = git('rev-parse', '--verify', '--end-of-options', (flags.from ?? 'origin/main') + '^{commit}')
  const chosen = flags.all ? known : list(flags.pages, known)
  const { pages, shared } = chosen ? { pages: chosen } : affected(bank, changed(from), src)
  if (shared) console.error(`Shared change in ${shared}. Checking all ${pages.length} pages.`)
  const out = resolve(flags.out ?? 'dist/before-after'), temp = mkdtempSync(join(tmpdir(), 'before-after-'))
  try {
    let changes = new Map()
    if (pages.length) {
      console.error(`${pages.length} pages, ${views.length} views each against ${from.slice(0, 12)}`)
      const before = baseline(from, temp), after = join(temp, 'after')
      build(root, after)
      changes = await pictures(before, after, pages, views, temp)
    }
    const result = report(from, pages, [...changes.keys()], expect, views.map((view) => view.id))
    const html = join(out, 'index.html'), json = JSON.stringify(result, null, 2)
    mkdirSync(out, { recursive: true })
    writeFileSync(html, header(result))
    for (const row of result.changes) appendFileSync(html, readFileSync(changes.get(row)))
    writeFileSync(join(out, 'changes.json'), json + '\n')
    console.log(flags.json ? json : `${result.summary}\n${html}`)
    if (result.unexpected.length) { console.error(`Unexpected changes on ${result.unexpected.join(', ')}`); process.exitCode = 1 }
  } finally { rmSync(temp, { recursive: true, force: true }) }
}

try { setPriority(10) } catch { /* Not every machine allows this. */ }
main().catch((error) => { console.error(error.message); process.exitCode = 2 })
