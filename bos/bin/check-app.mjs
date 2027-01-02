#!/usr/bin/env node
// One check of this app, on its own pages, settings and modules: one command, one receipt, red on any fault.
//   npm run check                       every step; every page is opened and must show its own screen, nothing is pressed (GitHub runs this)
//   npm run check:press                 the same, and every different button, tab and menu pressed once: before a version goes to a client
//   npm run check -- --press --changed <base>   presses on the pages the change reaches only
//   npm run check -- --only rules,faults   these steps only, while you work on something; it never counts as green
//   npm run check -- --page money,orders   the browser look opens these pages only; it never counts as green either
//   npm run check -- --json <file>      where the receipt goes (dist/check.json by itself)
//   npm run check -- --part 2/4         the presser only, on every fourth page, after `npm run build`; parts run side by side
//   npm run check -- --built --add-up   the whole check, with the parts' presses added up: red if a page was in none or in two
// A step whose program is not in this kit yet says NOT MEASURED, and then the check is not green: nothing is left out without a word.
// Every step has its own time limit (LIMIT_MINUTES below): at it the step is stopped and fails, so nothing can hold a release for ever.
import { spawn, spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { delimiter, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { availableParallelism, homedir, tmpdir, totalmem } from 'node:os'
import { createRequire } from 'node:module'
import { demo, findBrowser, NO_SPEECH } from '../checks/page.mjs'
import { placesIn } from './places.mjs'
import { addUp, buildMark, pagesOfPart, parsePart, partFile, opened, partReports, summary } from './press-parts.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
/** The app this kit lies in: `<app>/blocks/bos/bin`. */
export const APP = resolve(HERE, '../../..')
const NODE = process.execPath

/** Test files under a folder, its own sub-folders too. */
export function testsIn(folder) {
  if (!existsSync(folder)) return []
  return readdirSync(folder, { withFileTypes: true }).flatMap((one) => {
    const at = join(folder, one.name)
    if (one.isDirectory()) return one.name === 'node_modules' || one.name.startsWith('.') ? [] : testsIn(at)
    return /\.test\.(?:m?js|ts)$/.test(one.name) ? [at] : []
  }).sort()
}
const bin = (app, name) => join(app, 'node_modules/.bin', name)
/**
 * The compiler of the app, as a command: the native one wherever it is, nearest first. `APP_TSGO_BIN` names another. TypeScript 7 is native under its
 * own name `tsc`; an app that keeps `typescript` at 6 for the code that calls it has the native one as `@typescript/native`, or as `tsgo` from before that.
 */
export function compilerOf(app, env = process.env) {
  if (env.APP_TSGO_BIN) return [env.APP_TSGO_BIN]
  for (let at = app; ; at = dirname(at)) {
    const native = join(at, 'node_modules/@typescript/native/bin/tsc')
    if (existsSync(bin(at, 'tsgo'))) return [bin(at, 'tsgo')]
    if (existsSync(native)) return [NODE, native]
    // An app's own 7 is not passed over for one in a folder above it.
    if (existsSync(bin(at, 'tsc')) && Number.parseInt(file(join(at, 'node_modules/typescript/package.json'))?.version, 10) >= 7) return [bin(at, 'tsc')]
    if (dirname(at) === at) return [bin(app, 'tsc')]
  }
}
/** The `test` command a new app is made with. Another one is the business's own, and the check runs it too. */
export const KIT_TEST = 'node blocks/bos/bin/check-foundation.mjs'
/** Why tests failed, in the words of their own errors. */
const whyOf = (out) => [...new Set([...out.matchAll(/^\s+(\w*Error(?: \[\w+\])?: .+)$/gm)].map((one) => one[1].trim()))].slice(0, 5).join('\n') || undefined
/** What `node --test` said failed, by the name of each test. */
const failedTests = (out) => [...new Set([...out.matchAll(/^\s*✖ (.+?)(?: \(\d[\d.]*m?s\))?$/gm)].map((one) => one[1].trim()).filter((one) => !/^failing tests:?$/.test(one) && !/\.test\.(?:m?js|ts)$/.test(one)))]
const lastLines = (out, n = 12) => out.trim().split('\n').slice(-n).join('\n')
/** The node:test run of some files, with the app's own names (`@siso-blocks/*`, `.tsx`, `.css`) known as its build knows them. */
const nodeTests = (app, files) => [NODE, '--no-warnings', '--import', join(app, 'blocks/bos/checks/hooks.mjs'), '--test', '--test-reporter=spec', ...files]

/** The places a house has only when it asks, by the app's own rule. */
export function fewOf(app) {
  const said = spawnSync(NODE, ['--no-warnings', '--import', join(app, 'blocks/bos/checks/hooks.mjs'), '--input-type=module', '-e', `console.log(JSON.stringify([...(await import(${JSON.stringify(pathToFileURL(join(app, 'src/own/block.ts')).href)})).FEW]))`], { encoding: 'utf8', timeout: 60_000 })
  if (said.status !== 0) throw new Error(`the places of the app could not be read: ${lastLines(said.stderr ?? '', 3)}`)
  return JSON.parse(said.stdout)
}
/** The check looks at every page, so the house it serves has every place switched on: \`few\` asked for, and none named or left out. What people see is as it was. */
export async function everyPlaceOn(url, few) {
  const asked = async (path, init) => { const answer = await fetch(`${url}/api${path}`, { ...init, signal: AbortSignal.timeout(60_000) }); if (!answer.ok) throw new Error(`switching every page on: ${path} answered ${answer.status} ${(await answer.text()).slice(0, 200)}`); return answer.json() }
  const house = async () => { const boot = await asked('/boot?parts=1'), all = boot.parts ? await asked(`/parts?key=${encodeURIComponent(boot.parts)}`) : boot; return all.held.house[0] }
  const was = await house(), places = few.map((id) => `+${id}`)
  await asked('/changes', { method: 'POST', headers: { 'content-type': 'application/json', origin: url }, body: JSON.stringify({ changes: [{ id: randomUUID(), of: 'house', item: 'house', was, now: { ...was, places }, by: was.me, at: Date.now() }] }) })
  const is = await house()
  if (JSON.stringify(is.places) !== JSON.stringify(places)) throw new Error('switching every page on: the house kept the pages it had')
}

/** The chrome-headless-shell to try first: it draws the same pages with the same engine and starts far quicker than a full Chrome. A browser named in the environment always wins. */
export function headlessShell(env = process.env) {
  const kept = join(env.HOME || homedir(), '.t3/tools/chrome-headless-shell'), folders = (at) => (existsSync(at) ? readdirSync(at, { withFileTypes: true }).filter((one) => one.isDirectory()).map((one) => one.name) : [])
  const newest = folders(kept).flatMap((cpu) => folders(join(kept, cpu)).map((version) => ({ version, path: join(kept, cpu, version, 'chrome-headless-shell') }))).sort((a, z) => z.version.localeCompare(a.version, 'en', { numeric: true })).map((one) => one.path)
  return [...newest, ...(env.PATH ?? '').split(delimiter).filter(Boolean).map((one) => join(one, 'chrome-headless-shell'))].find((one) => existsSync(one))
}
/** Opens the headless shell, or, when there is none or it does not start, the Chrome or Chromium this machine has. Reuses CHROME_WS_ENDPOINT when opted in. */
async function openBrowser(chromium, env = process.env) {
  if (env.CHROME_WS_ENDPOINT) {
    try { return await chromium.connect(env.CHROME_WS_ENDPOINT) } catch { /* fall back to local launch below */ }
  }
  const open = (executablePath) => chromium.launch({ executablePath, args: ['--no-sandbox', '--disable-gpu', NO_SPEECH] })
  const shell = env.CHROME_PATH ? undefined : headlessShell(env)
  if (shell) try { return await open(shell) } catch { /* the full browser below, whose own error is the one to read */ }
  return open(findBrowser(env))
}

/** Nothing moves while a page is read: what would slide or fade in is at its end at once. */
export const FREEZE_CSS = `*, *::before, *::after {
  animation-delay: 0s !important; animation-duration: 0s !important; animation-iteration-count: 1 !important;
  transition: none !important; caret-color: transparent !important; scroll-behavior: auto !important;
}`

/** Runs in the page before its own code, in the page's own frames too. */
export function freeze(css) { const sheet = new CSSStyleSheet(); sheet.replaceSync(css); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet] }

/**
 * How long a page is watched after it is drawn. It is a time and not "two frames and quiet" on purpose: this app fetches its pages in small pieces, one piece asks for the
 * next, and between two of them there are quiet frames with nothing under way. A look that ends in one of those misses what the last piece throws.
 */
const HOLD_MS = 500

/** How many pages `lookAt` has open at once (`APP_CHECK_TABS`): six, fewer on a machine short of processors or memory. */
export const lookTabs = (asked = process.env.APP_CHECK_TABS) => Math.floor(Number(asked)) >= 1 ? Math.floor(Number(asked)) : Math.max(1, Math.min(6, availableParallelism(), Math.floor(process.availableMemory() / (350 * 2 ** 20))))

/**
 * Every page opened in a real browser, nothing pressed. `notSeen`: not loaded, or the workspace saying that the page is switched off or not there. `unclean`: it is on the screen, and an error or a failed request came with it.
 * `tabs` pages are open side by side. Each is a tab of its own and a real start of the app at its own address, never a change of `#`, so an error only a fresh start throws is
 * still thrown, and is told of the right page. A lane keeps the browser's file cache from page to page and nothing else: storage, cookies and workers are wiped between two pages.
 */
export async function lookAt(app, url, pages, sharedBrowser, { tabs } = {}) {
  if (!pages.length) return { notSeen: [], unclean: [] }
  const { chromium } = createRequire(join(app, 'package.json'))('playwright-core')
  const browser = sharedBrowser ?? await openBrowser(chromium), found = pages.map(() => ({ notSeen: [], unclean: [] }))
  const look = async (context, { id, path }, { notSeen, unclean }) => {
    const page = await context.newPage(), said = new Set()
    page.on('pageerror', (error) => said.add(`error: ${String(error.message).split('\n')[0]}`))
    page.on('console', (line) => { if (line.type() === 'error') said.add(`console error: ${line.text().split('\n')[0].slice(0, 200)}`) })
    page.on('response', (answer) => { if (answer.status() >= 400) said.add(`failed request: ${answer.request().method()} ${new URL(answer.url()).pathname} answered ${answer.status()}`) })
    page.on('requestfailed', (request) => { const why = request.failure()?.errorText; if (why !== 'net::ERR_ABORTED') said.add(`failed request: ${request.method()} ${new URL(request.url()).pathname}, ${why}`) })
    try {
      await page.goto(url + path, { waitUntil: 'domcontentloaded', timeout: 30_000 })
      // The page's own frame, with no outline in it, and still so half a second later: the first words on the screen come before the page does.
      await page.waitForFunction((hold) => { const drawn = document.querySelector('.ws-page') && !document.querySelector('[data-outline]'); window.drawnAt = drawn ? (window.drawnAt ?? performance.now()) : undefined; return drawn && performance.now() - window.drawnAt >= hold }, HOLD_MS, { timeout: 30_000, polling: 50 })
      // A page that asks which record it is for (`data-asks-first`) is on the screen; only the workspace's own "not here" is not.
      const why = await page.evaluate(() => { const gone = document.querySelector('[data-not-here]'); return gone && !gone.closest('[data-asks-first]') ? gone.querySelector('h1')?.textContent : null })
      if (why) notSeen.push({ id, why })
      else unclean.push(...[...said].map((each) => ({ id, why: each })))
    } catch (error) { notSeen.push({ id, why: `it did not load: ${String(error.message).split('\n')[0]}` }) } finally { page.removeAllListeners(); await page.close() }
  }
  let next = 0
  const lane = async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    try {
      await context.addInitScript(freeze, FREEZE_CSS)
      const keeper = await context.newPage(), wipe = await context.newCDPSession(keeper)
      while (next < pages.length) {
        const at = next++
        await look(context, pages[at], found[at])
        await wipe.send('Storage.clearDataForOrigin', { origin: new URL(url).origin, storageTypes: 'all' })
      }
    } finally { await context.close() }
  }
  try { await Promise.all(Array.from({ length: Math.min(lookTabs(tabs), pages.length) }, lane)) } finally { if (!sharedBrowser) await browser.close() }
  // In the order of the pages, whichever tab was done first.
  return { notSeen: found.flatMap((one) => one.notSeen), unclean: found.flatMap((one) => one.unclean) }
}
/** The check of every change: each page is on the screen and clean. Pressing its buttons takes far longer and is asked for (`--press`). */
export async function checkOpenPages(app, wanted, browser) {
  const asked = wanted?.split(','), pages = pagesOf(app).pages.filter((one) => !asked || asked.includes(one.id)), served = await demo(app)
  try {
    await everyPlaceOn(served.url, fewOf(app))
    return { asked: pages.map((one) => one.id), ...await lookAt(app, served.url, pages, browser) }
  } finally { await served.stop() }
}

function recordOpens(out, { asked, notSeen, unclean }) {
  writeFileSync(out, `${JSON.stringify({ asked, notSeen, unclean }, null, 1)}\n`)
  const names = [...notSeen.map((one) => `${one.id}: not seen, ${one.why}`), ...unclean.map((one) => `${one.id}: ${one.why}`)]
  return { done: !names.length, names, detail: `${opened(asked, notSeen)}. Nothing pressed: \`npm run check:press\` presses every button` }
}

/** The pages of this app as the button presser opens them, and which of its files reach which page: what is not named reaches every page. */
export function pagesOf(app) {
  const src = join(app, 'src'), places = existsSync(join(src, 'all.tsx')) ? placesIn(src) : []
  const own = existsSync(join(app, 'own')) ? readdirSync(join(app, 'own'), { withFileTypes: true }).filter((one) => one.isDirectory() && existsSync(join(app, 'own', one.name, 'block.tsx'))).map((one) => one.name) : []
  const pages = [...places.map((one) => ({ id: one.id, path: `/#/${one.id}`, folder: `src/${dirname(one.file)}/` })), ...own.map((id) => ({ id, path: `/#/${id}`, folder: `own/${id}/` }))]
  // A folder two pages share reaches both. `src/` itself, `blocks/` and the rest are matched by nothing, and the presser then presses every page.
  const byFolder = new Map(); for (const one of pages) if (one.folder !== 'src/./') byFolder.set(one.folder, [...(byFolder.get(one.folder) ?? []), one.path])
  return { pages, impact: { uiInputPaths: ['src', 'own', 'connect', 'blocks', 'index.html', 'vite.config.js', 'package.json'], rules: [...byFolder].map(([match, paths]) => ({ match, pages: paths })) } }
}

/** The most controls of one page that are pressed (`APP_CHECK_PER_PAGE`, to go quicker while you work): every different control is pressed once in a run. */
const PER_PAGE = () => Number(process.env.APP_CHECK_PER_PAGE) || 200
/** How many browsers press side by side (`APP_CHECK_JOBS`): one for every two processors and every 4 GB, four at most. */
const pressJobs = () => Number(process.env.APP_CHECK_JOBS) || Math.max(1, Math.min(4, Math.floor(availableParallelism() / 2), Math.floor(totalmem() / 2 ** 32)))
/** The reports of the browsers that pressed side by side, as one. A browser that left no report is named by its own exit. */
function mergePress(reports, into) {
  const all = reports.map((path) => file(path)).filter(Boolean), sum = (key) => all.reduce((n, one) => n + (one[key] ?? 0), 0)
  if (!all.length) return
  writeFileSync(into, `${JSON.stringify({ ...(all.every((one) => one.verdict === 'NOT_MEASURED') ? { verdict: 'NOT_MEASURED' } : {}), measuredPages: sum('measuredPages'), totalFound: sum('totalFound'), totalPressed: sum('totalPressed'), totalFaults: sum('totalFaults'), faults: all.flatMap((one) => one.faults ?? []), pages: all.flatMap((one) => one.pages ?? []) }, null, 1)}\n`)
}

/** What runs starts at the pages, the server, and each block the workspace finds by its folder; every other file of its own is a part that something has to use.
 * The tracer follows TypeScript only. So a plain JavaScript part names the files that import it, as far back as one the tracer follows, and its .d.mts goes with it. */
export function ownParts(app) {
  const mine = (folder) => (existsSync(join(app, folder)) ? readdirSync(join(app, folder), { recursive: true }).map((one) => `${folder}/${one}`).filter((one) => /\.(m?[jt]sx?)$/.test(one) && !/\.test\./.test(one)) : [])
  const all = [...mine('own'), ...mine('connect')].filter((one) => !(/\.d\.m?ts$/.test(one) && existsSync(join(app, one.replace(/\.d\.(m?)ts$/, '.$1js')))))
  const starts = ['src/main.tsx', 'src/server/start.ts'].filter((one) => existsSync(join(app, one))), entry = all.filter((one) => /\/(block\.tsx|server\.ts|config\.ts)$/.test(one))
  const takes = new Map(all.map((one) => [one, [...readFileSync(join(app, one), 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '').matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)].map((found) => ({ said: found[1], file: join(dirname(one), found[1]) }))]))
  const plain = (one) => /\.m?jsx?$/.test(one), used = new Map()
  for (let size = -1; size !== used.size;) {
    size = used.size
    for (const [by, some] of takes) if (!plain(by) || used.has(by)) for (const { said, file } of some) if (plain(file) && file !== by && !used.has(file)) used.set(file, { file: by, mention: said })
  }
  return { entrypoints: [...starts, ...entry], parts: all.filter((one) => !entry.includes(one)).map((path) => used.has(path) ? { path, calledBy: [used.get(path)] } : path) }
}

/**
 * The steps, in order. Each says what it proves; `run` answers with how to run it. `program` is a file the step needs from the kit:
 * when it is not there the step is NOT MEASURED.
 */
export function stepsOf(app = APP, { built = false, changed, release = false, press = false, only, pages, part, parts = false } = {}) {
  const pressing = press || release || part !== undefined || parts
  const wanted = pages
  const shareBrowser = !pressing && !pages && (!only || only.includes('press'))
  let opens
  const kit = (path) => join(app, 'blocks/bos', path), out = (path) => join(app, 'dist', path)
  return [
    { id: 'types', what: 'the types of src/, own/, connect/ and library/', run: () => ({ cmd: [...compilerOf(app), '--noEmit'] }) },
    { id: 'build', what: 'the pages and the server build', run: () => (built ? { done: existsSync(out('index.html')) && existsSync(join(app, 'dist-server/start.js')), detail: 'built before this check' } : { cmd: [bin(app, 'vite'), 'build', '--logLevel', 'warn'], parallel: [[bin(app, 'vite'), 'build', '--logLevel', 'warn'], [bin(app, 'vite'), 'build', '--ssr', '--logLevel', 'warn']] }) },
    { id: 'foundation', what: "Bedrock's foundation: approvals, do-once, hear-users, horizontal-physics, llm-fence, secret-patterns", program: kit('bin/check-foundation.mjs'), run: () => ({ cmd: [NODE, kit('bin/check-foundation.mjs')] }) },
    { id: 'opens', what: 'what it opens with (src/first.ts): no link to nothing, no column nobody has, no half a cent', needsBuild: true, run: () => ({ cmd: [NODE, '--no-warnings', join(app, 'dist-server/start.js'), 'check'], env: { DATA: out('check-data') } }) },
    { id: 'rules', what: 'the core rules of money, stock and roles, on its own src/', program: kit('checks/hooks.mjs'), run: () => ({ cmd: nodeTests(app, testsIn(kit('checks'))), tests: true }) },
    { id: 'own-tests', what: 'its own tests (tests/, and its own `npm test` when it has one)', run: () => {
      const files = testsIn(join(app, 'tests')), test = file(join(app, 'package.json'))?.scripts?.test
      // A test command that runs this check itself would never end: the inner one leaves it out.
      const cmds = [...(files.length ? [nodeTests(app, files)] : []), ...(test && test !== KIT_TEST && !process.env.APP_CHECK_RUNS ? [['npm', 'test']] : [])]
      return cmds.length ? { cmd: cmds[0], then: cmds[1], tests: true, env: { APP_CHECK_RUNS: '1' } } : { done: true, detail: 'tests/ has no tests' }
    } },
    { id: 'screens', what: 'every page, its own in own/ too, in a real browser, as owner and staff, on a desk and a phone', program: kit('bin/prove-screens.mjs'), run: () => {
      const screens = out('check-screens.json')
      rmSync(screens, { force: true })
      return {
        cmd: [NODE, '--no-warnings', kit('bin/prove-screens.mjs'), ...(pages ? ['--only', pages] : ['--all']), ...(shareBrowser ? ['--check-opens'] : []), ...(release ? ['--no-cache'] : []), '--json', screens],
        screens, env: { PROVE_PRESS: 'off' },
        after() {
          if (!shareBrowser) return
          const report = file(screens)
          if (report?.mode !== 'all' || !report.completeness?.ok || !report.appOpens) return
          const expected = pagesOf(app).pages.map(({ id }) => id)
          if (JSON.stringify(report.appOpens.asked) === JSON.stringify(expected)) opens = report.appOpens
        },
      }
    } },
    {
      id: 'press', what: !pressing ? 'every page opens on its own screen in a real browser, with no error and no failed request' : `every page's buttons, tabs and menus pressed in a real browser, each different one once: crashes, dead buttons, pop-ups that will not close, failed requests, cut-off words, blank pages (${release || !changed ? 'every page' : `the pages ${changed} to here reaches`})`,
      program: kit('bin/verify/ui-verify/bin/run-press.ts'), needsBuild: true,
      run: async () => {
        if (!pressing) return recordOpens(out('check-press.json'), opens ?? await checkOpenPages(app, wanted))
        if (parts) {
          const found = partReports(out('.')), { wrong, report } = addUp(pagesOf(app).pages.map((one) => one.id), found, buildMark(app))
          Object.assign(report, { asked: found.flatMap((one) => one.asked ?? []), notSeen: found.flatMap((one) => one.notSeen ?? []) })
          writeFileSync(out('check-press.json'), `${JSON.stringify(report, null, 1)}\n`)
          const faults = namesOf({ id: 'press' }, '', { press: out('check-press.json') })
          return { done: !wrong.length && !faults.length, names: [...wrong, ...faults], detail: `in parts, ${summary(report)}` }
        }
        const all = pagesOf(app), impact = all.impact, served = await demo(app)
        await everyPlaceOn(served.url, fewOf(app))
        // A part keeps its files under its own name, so parts can run beside each other on one build.
        const mine = (name) => out(part ? name.replace('.json', `-${partFile(part)}`) : name), report = out(part ? partFile(part) : 'check-press.json')
        rmSync(report, { force: true })
        // `--page` narrows the presser as it does the screens: a part of the check, never green.
        const asked = wanted?.split(','), chosen = asked ? all.pages.filter((one) => asked.includes(one.id)) : all.pages, pages = part ? pagesOfPart(chosen, part) : chosen
        writeFileSync(mine('check-press-impact.json'), `${JSON.stringify(impact, null, 1)}\n`)
        const choose = release || !changed ? [] : ['--impact-base', changed, '--impact-config', mine('check-press-impact.json'), '--repo', app]
        // Shared out over as many browsers as this machine can carry, each on its own pages.
        const jobs = Math.min(pressJobs(), pages.length), shares = Array.from({ length: jobs }, (_, at) => pages.filter((_, n) => n % jobs === at))
        const reports = shares.map((_, at) => mine(`check-press-${at}.json`))
        const { notSeen } = await lookAt(app, served.url, pages)
        const parallel = shares.map((share, at) => [NODE, '--no-warnings', kit('bin/verify/ui-verify/bin/run-press.ts'), '--url', served.url, '--pages', share.map((one) => `${one.id}=${one.path}`).join(','),
          '--once', '--depth', '2', '--per-page', String(PER_PAGE()), '--per-group', '40', '--run-ms', String(Math.max(60_000, limitMs('press') - 120_000)), ...choose, '--json', reports[at]])
        // A part's report says which build it pressed: the add-up takes no other.
        const merge = () => { mergePress(reports, report); if (file(report)) writeFileSync(report, `${JSON.stringify({ ...(part ? { build: buildMark(app) } : {}), ...file(report), asked: pages.map((one) => one.id), notSeen })}\n`) }
        return { cmd: parallel[0], parallel, press: report, merge, after: served.stop }
      },
    },
    {
      id: 'connected', what: 'every part of its own in own/ and connect/ is used by something that runs, not only built', program: kit('bin/verify/code-grader/bin/connected-check.ts'),
      run: () => {
        // Keep config outside dist/ so running concurrently with `vite build` (emptyOutDir) never races.
        const scratch = mkdtempSync(join(tmpdir(), 'check-connected-')), cfg = join(scratch, 'check-connected.json')
        writeFileSync(cfg, `${JSON.stringify(ownParts(app), null, 1)}\n`)
        return { cmd: [NODE, '--no-warnings', kit('bin/verify/code-grader/bin/connected-check.ts'), '--repo', app, '--config', cfg, '--json'], connected: true, after: () => rmSync(scratch, { recursive: true, force: true }) }
      },
    },
    { id: 'faults', what: 'money and stock faults planted on purpose, each caught (split, refund, rounding, stock holds, month close, send once)', program: kit('bin/prove-rules.mjs'), run: () => ({ cmd: [NODE, '--no-warnings', kit('bin/prove-rules.mjs'), '--json'], rules: true }) },
    { id: 'lint', what: "Bedrock's lint rules SCAR-043 to SCAR-045: no random or fixed idempotency key, no made-up money", program: kit('checks/lint/sgconfig.yml'), run: () => ({ cmd: [bin(app, 'ast-grep'), 'scan', '--config', kit('checks/lint/sgconfig.yml'), '--off=unused-suppression', '--error', ...['src', 'own', 'connect'].filter((one) => existsSync(join(app, one)))] }) },
  ]
}

const json = (out) => { try { return JSON.parse(out.slice(out.indexOf('{'))) } catch { return undefined } }
const file = (path) => { try { return JSON.parse(readFileSync(path, 'utf8')) } catch { return undefined } }
/** Who failed, by name, out of what a step printed. */
function namesOf(step, out, ran) {
  if (ran.tests) return failedTests(out)
  if (ran.rules) return (json(out)?.results ?? []).filter((one) => !one.ok).map((one) => `${one.id}: ${one.rule}${one.detail ? ` (${one.detail})` : ''}`)
  if (ran.screens) {
    const report = file(ran.screens), pages = report?.pages ?? report?.results ?? []
    const why = (one) => one.reason ?? one.detail ?? one.findings?.map((each) => `${each.detail} (${[each.code, each.role, each.viewport].filter(Boolean).join(', ')})`).join('; ')
    return pages.filter((one) => one.ok === false || one.pass === false || one.status === 'fail').map((one) => `${one.id ?? one.page}: ${why(one) || 'no reason given'}`)
  }
  if (ran.press) return [...(file(ran.press)?.notSeen ?? []).map((one) => `${one.id}: not seen, ${one.why}`), ...new Set((file(ran.press)?.faults ?? []).map((one) => `${one.page?.name ?? ''}: ${one.code} ${one.code === 'time-limit' ? one.detail : `"${one.path?.at(-1)?.name ?? ''}" ${String(one.detail ?? '').slice(0, 160)}`}`))]
  if (ran.connected) return (json(out)?.parts ?? []).filter((one) => one.status && one.status !== 'connected' && !one.waived).map((one) => `${one.path ?? one.name}: ${one.status}`)
  if (step.id === 'types') return [...new Set([...out.matchAll(/^([^\s(][^(]*\.tsx?)\(\d+,\d+\): error/gm)].map((one) => one[1]))]
  if (step.id === 'lint') return [...new Set([...out.matchAll(/error\[(scar-[^\]]+)\][^\n]*\n\s*┌─ ([^\n]+)/g)].map((one) => `${one[1]} at ${one[2].trim()}`))]
  return []
}

/** How long each step may take, in minutes. `APP_CHECK_LIMIT_SECONDS` sets another for all of them, for a slow machine or a test. */
export const LIMIT_MINUTES = { types: 10, build: 15, foundation: 5, opens: 5, rules: 10, 'own-tests': 20, screens: 45, press: 100, connected: 5, faults: 15, lint: 5 }
const limitMs = (id) => Number(process.env.APP_CHECK_LIMIT_SECONDS) * 1000 || (LIMIT_MINUTES[id] ?? 15) * 60_000

/** One command with a time limit: at it, the command and everything it started is killed. A presser's progress lines are passed on as they come. */
function limited(cmd, { cwd, env, ms }) {
  return new Promise((done) => {
    const child = spawn(cmd[0], cmd.slice(1), { cwd, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = '', stderr = '', late = false
    const end = () => { try { process.kill(-child.pid, 'SIGKILL') } catch { child.kill('SIGKILL') } }
    const stopped = () => { end(); process.exit(130) }
    const timer = setTimeout(() => { late = true; end() }, ms)
    process.once('SIGINT', stopped); process.once('SIGTERM', stopped)
    child.stdout.on('data', (part) => { stdout = (stdout + part).slice(-(64 << 20)) })
    child.stderr.on('data', (part) => { stderr = (stderr + part).slice(-(8 << 20)); if (String(part).startsWith('press: ')) process.stderr.write(part) })
    const over = (status, error) => { clearTimeout(timer); process.off('SIGINT', stopped); process.off('SIGTERM', stopped); done({ status, error, stdout, stderr, late }) }
    child.on('error', (error) => over(null, error))
    child.on('close', (status) => over(status))
  })
}

async function runStep(step, app) {
  const started = Date.now(), ms = () => Date.now() - started, base = { id: step.id, what: step.what }
  if (step.program && !existsSync(step.program)) return { ...base, state: 'not measured', ms: 0, detail: `${relative(app, step.program)} is not in this kit yet` }
  let ran
  try { ran = await step.run() } catch (error) { return { ...base, state: 'fail', ms: ms(), detail: error.message } }
  if (!ran.cmd) return { ...base, state: ran.done ? 'pass' : 'fail', ms: ms(), ...(ran.names ? { names: ran.names } : {}), detail: ran.detail }
  try {
    const missing = (ran.parallel ? ran.parallel.map((c) => c[0]) : [ran.cmd[0], ran.then?.[0]]).find((one) => one?.includes('node_modules') && !existsSync(one))
    if (missing) return { ...base, state: 'fail', ms: 0, detail: `${relative(app, missing)} is missing: npm install` }
    let out = ''
    for (const cmds of ran.parallel ? [ran.parallel] : [ran.cmd, ran.then].filter(Boolean).map((one) => [one])) {
      const all = await Promise.all(cmds.map((cmd) => limited(cmd, { cwd: app, ms: Math.max(1, limitMs(step.id) - ms()), env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1', ...ran.env } })))
      out += all.map((one) => `${one.stdout}${one.stderr}`).join('')
      const done = all.find((one) => one.late) ?? all.find((one) => one.status !== 0) ?? all[0]
      ran.merge?.()
      if (done.late) {
        const where = [...out.matchAll(/^press: (.+)$/gm)].at(-1)?.[1]
        return { ...base, state: 'fail', ms: ms(), detail: `stopped at its time limit of ${Math.round(limitMs(step.id) / 1000)} s${where ? `, while at ${where}` : ''}\n${lastLines(out.replace(/^press: .*$/gm, ''), 6)}`.trim() }
      }
      if (done.status !== 0) { const names = namesOf(step, out, ran); const found = ran.press && file(ran.press)
        return { ...base, state: 'fail', ms: ms(), names, detail: names.length ? (ran.tests ? whyOf(out) : found ? summary(found) : undefined) : lastLines(out || String(done.error ?? `exit ${done.status}`)) } }
    }
    const said = ran.press && file(ran.press)
    const pressed = said && said.verdict !== 'NOT_MEASURED' ? summary(said) : said ? 'no page is reached by this change; every page is pressed before a release' : undefined
    if (said?.notSeen?.length) return { ...base, state: 'fail', ms: ms(), names: namesOf(step, out, ran), detail: pressed }
    return { ...base, state: 'pass', ms: ms(), ...(pressed ? { detail: pressed } : {}) }
  } finally { await ran.after?.() }
}

/** Independent pre-build steps that can run concurrently with `build` (none write to dist/). */
const PRE_BUILD_CONCURRENT = new Set(['types', 'build', 'foundation', 'rules', 'connected', 'lint', 'faults'])
/** Post-build steps that read the build (or their own temp dirs) and do not depend on each other; `press` runs after `screens` so it can reuse `appOpens`. */
const POST_BUILD_CONCURRENT = new Set(['opens', 'own-tests', 'screens'])

/** Runs every step on the app and writes the receipt. Green only when every step passed and none was left unmeasured. */
export async function checkApp(app = APP, { built = false, changed, release = false, press = false, only, pages, part, parts = false, receipt = join(app, part ? `dist/check-${partFile(part)}` : 'dist/check.json'), say = (line) => process.stdout.write(`${line}\n`) } = {}) {
  const started = Date.now(), steps = []
  mkdirSync(join(app, 'dist'), { recursive: true })
  const all = stepsOf(app, { built, changed, release, press, only, pages, part, parts }), stranger = only?.find((id) => !all.some((one) => one.id === id))
  if (stranger) throw new Error(`there is no step "${stranger}": ${all.map((one) => one.id).join(', ')}`)
  const waveOneSteps = all.filter((step) => PRE_BUILD_CONCURRENT.has(step.id) && (!only || only.includes(step.id)))
  const waveOneResults = new Map(await Promise.all(waveOneSteps.map(async (step) => [step.id, await runStep(step, app)])))
  mkdirSync(join(app, 'dist'), { recursive: true })
  const buildFailed = waveOneResults.get('build')?.state === 'fail'
  const waveTwoSteps = all.filter((step) => POST_BUILD_CONCURRENT.has(step.id) && (!only || only.includes(step.id)) && !(step.needsBuild && buildFailed))
  const waveTwoResults = new Map(await Promise.all(waveTwoSteps.map(async (step) => [step.id, await runStep(step, app)])))
  for (const step of all) {
    if (only && !only.includes(step.id)) { steps.push({ id: step.id, what: step.what, state: 'not measured', ms: 0, detail: 'not asked for' }); continue }
    // What a step after a broken build would say is about the build, not about itself.
    const buildState = waveOneResults.get('build')?.state ?? steps.find((one) => one.id === 'build')?.state
    const blocked = step.needsBuild && buildState === 'fail'
    const result = waveOneResults.get(step.id) ?? waveTwoResults.get(step.id) ?? (blocked && (!step.program || existsSync(step.program)) ? { id: step.id, what: step.what, state: 'fail', ms: 0, detail: 'there is no build to open' } : await runStep(step, app))
    steps.push(result)
    const mark = { pass: 'PASS', fail: 'FAIL', 'not measured': 'NOT MEASURED' }[result.state]
    say(`${mark.padEnd(12)} ${result.id.padEnd(10)} ${String(result.ms).padStart(6)} ms  ${result.what}`)
    for (const name of result.names ?? []) say(`${''.padEnd(15)}${name}`)
    if (result.detail) say(result.detail.split('\n').map((line) => `${''.padEnd(15)}${line}`).join('\n'))
  }
  const failed = steps.filter((one) => one.state === 'fail'), unmeasured = steps.filter((one) => one.state === 'not measured')
  const green = !failed.length && !unmeasured.length && !pages && !part, name = JSON.parse(readFileSync(join(app, 'package.json'), 'utf8')).name
  const result = { app: name, kit: file(join(app, '.os-kit.json'))?.kit, at: new Date().toISOString(), mode: only || pages ? `part: ${[...(only ?? []), ...(pages ? [`pages ${pages}`] : [])].join(', ')}` : release ? 'release' : changed ? `changed since ${changed}` : 'all', ms: Date.now() - started, green, failed: failed.map((one) => one.id), notMeasured: unmeasured.map((one) => one.id), steps }
  mkdirSync(dirname(receipt), { recursive: true })
  writeFileSync(receipt, `${JSON.stringify(result, null, 2)}\n`)
  say(`${green ? 'GREEN' : (only || pages) && !failed.length ? 'PART' : 'RED'} ${name}: ${steps.length - failed.length - unmeasured.length} of ${steps.length} steps pass${failed.length ? `, FAILED: ${failed.map((one) => one.id).join(', ')}` : ''}${unmeasured.length ? `, NOT MEASURED: ${unmeasured.map((one) => one.id).join(', ')}` : ''} in ${(result.ms / 1000).toFixed(1)} s. Receipt: ${relative(process.cwd(), receipt) || receipt}`)
  return result
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const rest = process.argv.slice(2), valued = ['--json', '--changed', '--only', '--page', '--part'], value = (flag) => { const at = rest.indexOf(flag); return at < 0 ? undefined : rest[at + 1] }
  const wrong = rest.find((one, n) => (one.startsWith('--') ? !['--built', '--press', '--release', '--add-up', ...valued].includes(one) : !valued.includes(rest[n - 1])))
  if (wrong || rest.includes('--help') || valued.some((flag) => rest.includes(flag) && !value(flag))) { console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 12).map((line) => line.replace(/^\/\/ ?/, '')).join('\n')); process.exit(wrong ? 2 : 0) }
  if (!existsSync(join(APP, 'package.json')) || !existsSync(join(APP, 'blocks/bos'))) { console.error('check-app: run it in an app made with new-os (it lies in <app>/blocks/bos/bin)'); process.exit(2) }
  const part = value('--part') ? parsePart(value('--part')) : undefined
  // A part is the presser alone, on the build that is there.
  const only = part ? ['press'] : value('--only')?.split(','), pages = value('--page')
  const { green, failed } = await checkApp(APP, { only, pages, built: part !== undefined || rest.includes('--built'), part, parts: rest.includes('--add-up'), release: rest.includes('--release'), press: rest.includes('--press'), changed: value('--changed'), ...(value('--json') ? { receipt: resolve(value('--json')) } : {}) })
  process.exitCode = green || ((only || pages) && !failed.length) ? 0 : 1
}
