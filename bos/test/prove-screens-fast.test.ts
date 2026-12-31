// The quick ways of looking at pages may leave nothing out: a fault planted in a built page is caught by the pretend browser (Tier 1, prove-screens-dom.mjs) and by the real one
// (Tier 2, prove-screens.mjs), a receipt is worth nothing once one byte of what it stands for is different, and pages looked at side by side are told of as they are one by one.
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { headlessShell, lookAt } from '../bin/check-app.mjs'
import { SCOPE, main as domMain, proveDom } from '../bin/prove-screens-dom.mjs'
import type { Page } from 'playwright-core'
import { besideWhatLiesOnIt, buildInItsOwnProcess, buildKey, closuresOf, harnessHash, launchBrowser, lookAgain, openReceipts, proveScreens, REQUIRED_ROLES, REQUIRED_VIEWPORTS } from '../bin/prove-screens.mjs'

vi.setConfig({ testTimeout: 240_000, hookTimeout: 240_000 })
const KIT = resolve(import.meta.dirname, '../..'), scratch = mkdtempSync(join(tmpdir(), 'prove-fast-'))
afterAll(() => rmSync(scratch, { recursive: true, force: true }))

/** Changes a file, and gives back how to undo it. */
const edit = (path: string, change: (text: string) => string) => { const was = readFileSync(path); writeFileSync(path, change(was.toString('latin1')), 'latin1'); return () => writeFileSync(path, was) }
type Finding = { code: string; detail: string; role: string }

describe('one real build, looked at in both browsers', () => {
  const PAGE = 'help', OTHER = 'rules'
  let built: { distDir: string; cleanup(): void }, closures: Record<string, string[]>, receiptsDir = ''
  // A copy: the build itself may be the one kept for every run (keptBuild), and these tests spoil theirs.
  // Built as by hand, where nobody says NODE_ENV: Vitest says `test`, a shell and a client's own checks say nothing.
  beforeAll(() => { const { NODE_ENV: _, ...byHand } = process.env, kept = buildInItsOwnProcess({ root: KIT, made: false, env: byHand }), distDir = join(scratch, 'dist'); cpSync(kept.distDir, distDir, { recursive: true }); kept.cleanup(); built = { distDir, cleanup() {} }; closures = JSON.parse(readFileSync(join(built.distDir, 'page-closures.json'), 'utf8')).pages; receiptsDir = join(scratch, 'receipts') })
  afterAll(() => built?.cleanup())
  /** A script only this page brings. */
  const own = (id: string) => { const others = new Set(Object.entries(closures).filter(([one]) => one !== id).flatMap(([, files]) => files)), mine = (closures[id] ?? []).filter((one) => new RegExp(`^assets/${id}\\d*\\.js$`).test(one) && !others.has(one)); expect(mine).toHaveLength(1); return join(built.distDir, mine[0]!) }
  const real = (more = {}) => proveScreens({ mode: 'only', only: PAGE, distDir: built.distDir, receiptsDir, made: false, root: KIT, maxClicks: 0, ...more })
  const pretend = () => proveDom({ distDir: built.distDir, pages: [{ id: PAGE, route: PAGE, sample: 'shop' }], jobs: 2 })

  it('every page has its closure, and only a page of its own is left out of another', () => {
    expect(Object.keys(closures).length).toBeGreaterThan(60)
    for (const files of Object.values(closures)) expect(files).toContain('assets/prove.js')
    expect(own(PAGE)).toMatch(/help\d*\.js$/); expect(own(OTHER)).toMatch(/rules\d*\.js$/)
  })

  it('is a build that says what React and Base UI warn of, though nobody asked for one', () => {
    const scripts = readdirSync(join(built.distDir, 'assets')).filter((one) => one.endsWith('.js')).map((one) => readFileSync(join(built.distDir, 'assets', one), 'utf8'))
    for (const warning of ['A component that acts as a button expected a native <button>', 'Each child in a list should have a unique']) expect(scripts.some((text) => text.includes(warning)), warning).toBe(true)
  })

  it('a clean page passes in both, as owner and staff', async () => {
    const quick = await pretend(), slow = await real({ noCache: true })
    expect(quick.pages[0].findings).toEqual([]); expect(quick.ok).toBe(true); expect(quick.screens.views).toBe(2)
    expect(slow.pages[0].findings).toEqual([]); expect(slow.ok).toBe(true); expect(slow.pages[0].views).toHaveLength(4)
    expect(slow.receipts).toMatchObject({ used: 0, written: 0 })
  })

  const PLANTS: [string, string, string, string][] = [
    ['an error written to the console', "console.error('planted: a console error');", 'console-error', 'planted: a console error'],
    ['a button without a name', "{ const bare = document.createElement('button'); bare.id = 'planted'; bare.style.cssText = 'width:40px;height:40px'; document.body.append(bare) }", 'unlabeled-control', 'planted'],
    ['a page that crashes into its error boundary', "throw new Error('planted: the page crashes');", 'error-boundary', 'error boundary'],
    ['an error thrown a moment after the page is there', "setTimeout(() => { throw new Error('planted: late') }, 30);", 'page-error', 'planted: late'],
  ]
  for (const [what, code, finding, words] of PLANTS) it(`both catch ${what}, and it gets no receipt`, async () => {
    const undo = edit(own(PAGE), (text) => `${text}\n${code}\n`), folder = join(scratch, `planted-${finding}`)
    try {
      const quick = await pretend(), slow = await real({ receiptsDir: folder })
      for (const [ok, findings] of [[quick.ok, quick.pages[0].findings], [slow.ok, slow.pages[0].findings]] as [boolean, Finding[]][]) {
        expect(ok).toBe(false)
        expect(findings.filter((one) => one.code === finding && one.detail.includes(words)).map((one) => one.role)).toEqual(expect.arrayContaining(['owner', 'staff']))
      }
      expect(slow.receipts.written).toBe(0)
      expect(existsSync(join(folder, `${PAGE}.json`))).toBe(false)
    } finally { undo() }
  })

  it('a page that asks a server for something is refused and told of, in the pretend browser', async () => {
    const undo = edit(own(PAGE), (text) => `${text}\nfetch('/api/planted').catch(() => {});\n`)
    try { expect((await pretend()).pages[0].findings).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'offline-request', detail: 'GET /api/planted' })])) } finally { undo() }
  })

  it('leaves out only the page nothing changed for, and one byte opens it again', async () => {
    const opened = async (more = {}) => { const report = await real(more); expect(report.ok, JSON.stringify(report.pages[0].findings)).toBe(true); expect(report.completeness.ok).toBe(true); return report.screens.opened }
    expect(await opened()).toBe(1)
    const kept = await real()
    expect(kept.screens).toEqual({ total: 1, opened: 0, passed: 1, failed: 0, cached: 1, ok: true })
    expect(kept.pages[0].cached).toMatch(/^20/)
    expect(kept.pages[0].views).toHaveLength(4)
    const undo = edit(own(PAGE), (text) => `${text}\n`)
    expect(await opened()).toBe(1); undo()
    expect(await opened()).toBe(1) // That run wrote its own receipt over the first.
    expect(await opened()).toBe(0)
    expect(await opened({ noCache: true })).toBe(1)
    expect(await opened({ env: { ...process.env, PROVE_NO_RECEIPTS: '1' } })).toBe(1)
  })
})

describe('what a receipt stands for', () => {
  // A small build: the start, a page of its own each for `a` and `b`, the sample, the styles.
  const FILES: Record<string, string> = { 'prove.html': '<html>', 'assets/prove.js': 'start', 'assets/a.js': 'a', 'assets/b.js': 'b', 'assets/sample.js': 'seed 1', 'assets/main.css': '.a{}' }
  const shared = ['assets/prove.js', 'assets/sample.js', 'assets/main.css']
  const make = () => {
    const at = mkdtempSync(join(scratch, 'small-')), distDir = join(at, 'dist'); mkdirSync(join(distDir, 'assets'), { recursive: true })
    for (const [name, text] of Object.entries(FILES)) writeFileSync(join(distDir, name), text)
    writeFileSync(join(distDir, 'page-closures.json'), JSON.stringify({ pages: { a: ['assets/a.js', ...shared], b: ['assets/b.js', ...shared] } }))
    const open = (more = {}) => openReceipts({ distDir, folder: join(at, 'receipts'), browserVersion: '159.0.1', executablePath: '/chrome', roles: REQUIRED_ROLES, viewports: REQUIRED_VIEWPORTS, maxClicks: 2, harness: 'one', day: new Date(2026, 0, 5), ...more })
    return { at, distDir, open }
  }
  const page = (id: string) => ({ id, sample: 'shop', visited: true, ok: true, findings: [], views: REQUIRED_ROLES.flatMap((role: string) => REQUIRED_VIEWPORTS.map((one: { width: number; height: number }) => ({ role, viewport: `${one.width}x${one.height}`, visited: true, ok: true }))) })
  const asked = { sample: 'shop', route: 'a' }

  it('one byte of the page, a style, the sample, the start or the html ends it; another page\'s own script does not', () => {
    const { distDir, open } = make(); expect(open().write(page('a'), { route: 'a', went: new Set() })).toBe(true)
    expect(open().read('a', asked)).toMatchObject({ id: 'a', ok: true })
    for (const name of ['assets/a.js', 'assets/main.css', 'assets/sample.js', 'assets/prove.js', 'prove.html']) { const undo = edit(join(distDir, name), (text) => `${text} `); expect(open().read('a', asked), name).toBeUndefined(); undo(); expect(open().read('a', asked)).toBeDefined() }
    const undo = edit(join(distDir, 'assets/b.js'), (text) => `${text} `); expect(open().read('a', asked)).toBeDefined(); undo()
    rmSync(join(distDir, 'assets/a.js')); expect(open().read('a', asked)).toBeUndefined()
  })
  it('another Chrome, harness, day, size, role or number of presses ends it', () => {
    const { open } = make(); open().write(page('a'), { route: 'a', went: new Set() })
    for (const other of [{ browserVersion: '159.0.2' }, { executablePath: '/chromium' }, { harness: 'two' }, { day: new Date(2026, 0, 6) }, { viewports: [...REQUIRED_VIEWPORTS, { name: 'tablet', width: 800, height: 900 }] }, { roles: ['owner'] }, { maxClicks: 1 }]) expect(open(other).read('a', asked), JSON.stringify(other)).toBeUndefined()
    expect(open().read('a', { ...asked, route: 'a/other' })).toBeUndefined(); expect(open().read('a', { ...asked, sample: 'agency' })).toBeUndefined()
  })
  it('one byte of any script the check is made of is another harness', () => {
    const bin = join(scratch, 'harness/bin'), was = harnessHash()
    cpSync(join(KIT, 'bos/bin'), bin, { recursive: true }); cpSync(join(KIT, 'bos/checks'), join(scratch, 'harness/checks'), { recursive: true })
    expect(harnessHash(bin)).toBe(was)
    for (const name of ['prove-screens.mjs', 'check-app.mjs', 'verify/ui-verify/smoke.ts', '../checks/page.mjs']) { const undo = edit(join(bin, name), (text) => `${text} `); expect(harnessHash(bin), name).not.toBe(was); undo() }
  })
  it('a kept build is another one when a source, a package beside the app or a build setting changes, and the receipts are not part of it', () => {
    const root = join(scratch, 'beside/app'), put = (path: string, text: string) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text) }
    put(join(root, 'node_modules/.package-lock.json'), '{}'); put(join(root, 'src/a.ts'), `export * from '${['..', '..', 'words', 'src', 'say.ts'].join('/')}'`); put(join(root, '../words/src/say.ts'), 'export * from "./more.ts"'); put(join(root, '../words/src/more.ts'), 'export const say = 1'); put(join(root, '../other/x.ts'), '1')
    const key = () => buildKey({ root, made: false, env: {} }), was = key()
    expect(was).toMatch(/^[0-9a-f]{64}$/)
    for (const path of ['src/a.ts', '../words/src/more.ts']) { const undo = edit(join(root, path), (text) => `${text} `); expect(key(), path).not.toBe(was); undo(); expect(key()).toBe(was) }
    expect(buildKey({ root, made: false, env: { VITE_X: '1' } })).not.toBe(was)
    put(join(root, '../other/x.ts'), '2'); put(join(root, '.out/screen-receipts/home.json'), '{}'); expect(key()).toBe(was)
  })
  it('a press that led to another page makes that page count too', () => {
    const { distDir, open } = make(); expect(open().write(page('a'), { route: 'a', went: new Set(['b']) })).toBe(true); expect(open().read('a', asked)).toBeDefined()
    edit(join(distDir, 'assets/b.js'), (text) => `${text} `); expect(open().read('a', asked)).toBeUndefined()
    expect(open().write(page('a'), { route: 'a', went: new Set(['nowhere']) })).toBe(false)
  })
  it('a failed, half-read, torn or missing one is none', () => {
    const { at, distDir, open } = make(), file = join(at, 'receipts/a.json')
    expect(open().write({ ...page('a'), ok: false }, { route: 'a', went: new Set() })).toBe(false); expect(existsSync(file)).toBe(false)
    open().write(page('a'), { route: 'a', went: new Set() })
    for (const spoil of [(text: string) => text.slice(0, -40), (text: string) => text.replace('"ok": true', '"ok": false'), (text: string) => { const all = JSON.parse(text); all.page.views.pop(); return JSON.stringify(all) }]) { const undo = edit(file, spoil); expect(open().read('a', asked)).toBeUndefined(); undo() }
    expect(open().read('a', asked)).toBeDefined()
    rmSync(join(distDir, 'page-closures.json')); expect(open().read('a', asked)).toBeUndefined()
  })
  it('a step to another page that is not its menu row keeps that page in', () => {
    const src = join(scratch, 'src'); mkdirSync(src, { recursive: true })
    writeFileSync(join(src, 'all.tsx'), "{ id: 'a', page: late(() => import('./a.tsx')) },\n{ id: 'b', page: late(() => import('./b.tsx')) }")
    const at = (name: string) => join(src, name), chunk = (name: string, more = {}) => ({ type: 'chunk', fileName: `${name}.js`, moduleIds: [at(`${name}.tsx`)], imports: [], isEntry: false, facadeModuleId: at(`${name}.tsx`), ...more })
    const bundle = { 'all.js': chunk('all', { isEntry: true }), 'a.js': chunk('a'), 'b.js': chunk('b'), 'x.css': { type: 'asset', fileName: 'x.css' } }, pages = [{ id: 'a', file: 'a.tsx' }, { id: 'b', file: 'b.tsx' }]
    const graph = (fromA: string[]) => (id: string) => ({ importedIds: [], dynamicallyImportedIds: id === at('all.tsx') ? [at('a.tsx'), at('b.tsx')] : id === at('a.tsx') ? fromA : [] })
    expect(closuresOf(bundle, graph([]), pages, src)).toEqual({ a: ['a.js', 'all.js', 'x.css'], b: ['all.js', 'b.js', 'x.css'] })
    expect(closuresOf(bundle, graph([at('b.tsx')]), pages, src).a).toEqual(['a.js', 'all.js', 'b.js', 'x.css'])
  })
})

describe('a page that was open while the network of the machine changed', () => {
  const dropped = { code: 'failed-request', detail: 'GET http://127.0.0.1:1/assets/a.js (net::ERR_NETWORK_CHANGED)' }, broken = { code: 'failed-request', detail: 'GET http://127.0.0.1:1/assets/a.js -> HTTP 404' }
  const looks = async (...seen: { code: string; detail: string }[][]) => {
    let looked = 0, renewed = 0
    const res = await lookAgain(async () => ({ findings: seen[looked++] ?? [] }), async () => { renewed += 1 })
    return { found: res.findings, looked, renewed, again: 'again' in res }
  }
  it('is looked at once more in a new tab, and the second look counts', async () => {
    expect(await looks([dropped], [])).toEqual({ found: [], looked: 2, renewed: 1, again: true })
    expect(await looks([dropped], [broken])).toMatchObject({ found: [broken], looked: 2 })
    expect(await looks([dropped], [dropped], [])).toMatchObject({ found: [dropped], looked: 2 })
  })
  it('any other fault is told at the first look', async () => {
    expect(await looks([broken], [])).toEqual({ found: [broken], looked: 1, renewed: 0, again: false })
  })
})

describe('pages looked at side by side', () => {
  let server: Server, url = ''
  const drawn = (script = '', more = '') => `<!doctype html><link rel="icon" href="data:,"><main class="ws-page"><h1>Here</h1>${more}</main><script>${script}</script>`
  const PAGES: Record<string, string> = {
    clean: drawn(), throws: drawn("throw new Error('planted: at once')"), writes: drawn("console.error('planted: written')"), asks: drawn("fetch('/broken').catch(() => {})"),
    // Three tenths of a second after the page is drawn, with nothing on it moving meanwhile.
    late: drawn("setTimeout(() => { throw new Error('planted: late') }, 300)"),
    // The same, but by a script that was only asked for then, as a page's last piece is.
    piece: drawn("setTimeout(() => import('/piece.js').catch(() => {}), 150)"),
    gone: drawn('', '<div data-not-here><h1>Not here</h1></div>'), outlined: drawn("setTimeout(() => document.querySelector('[data-outline]').remove(), 400)", '<div data-outline></div>'),
    // Red when anything is left from another page, or from its own visit before.
    fresh: drawn("if (localStorage.length || document.cookie) console.error('planted: not a fresh start'); localStorage.setItem('was', 'here'); document.cookie = 'was=here'"),
  }
  beforeAll(async () => {
    server = createServer((request, answer) => {
      const name = new URL(request.url!, 'http://x').pathname.slice(1)
      if (name === 'cut') return void request.socket.destroy()
      if (name === 'piece.js') return void answer.writeHead(200, { 'content-type': 'text/javascript' }).end("setTimeout(() => { throw new Error('planted: the last piece') })")
      if (name === 'broken') return void answer.writeHead(500).end()
      answer.writeHead(200, { 'content-type': 'text/html' }).end(PAGES[name.replace(/-again$/, '')] ?? '')
    })
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
    url = `http://127.0.0.1:${(server.address() as { port: number }).port}`
  })
  afterAll(() => new Promise<void>((done) => { server.closeAllConnections(); server.close(() => done()) }))

  it('finds the very same faults of the very same pages as one by one, in the same order', async () => {
    const pages = ['fresh', ...Object.keys(PAGES).filter((one) => one !== 'fresh'), 'cut', 'fresh-again', 'throws-again'].map((id) => ({ id, path: `/${id}` }))
    const { browser } = await launchBrowser()
    try {
      const single = await lookAt(KIT, url, pages, browser, { tabs: 1 }), many = await lookAt(KIT, url, pages, browser, { tabs: 6 })
      // The two reports of one failed request reach us in either order; the pages never do.
      const sorted = (all: { id: string; why: string }[]) => [...all].sort((a, b) => pages.findIndex((one) => one.id === a.id) - pages.findIndex((one) => one.id === b.id) || a.why.localeCompare(b.why))
      expect(many.unclean.map((one: { id: string }) => one.id)).toEqual(single.unclean.map((one: { id: string }) => one.id))
      expect({ ...many, unclean: sorted(many.unclean) }).toEqual({ ...single, unclean: sorted(single.unclean) })
      expect(sorted(single.unclean)).toEqual([
        { id: 'throws', why: 'error: planted: at once' }, { id: 'writes', why: 'console error: planted: written' },
        { id: 'asks', why: expect.stringContaining('console error: Failed to load resource') }, { id: 'asks', why: 'failed request: GET /broken answered 500' },
        { id: 'late', why: 'error: planted: late' }, { id: 'piece', why: 'error: planted: the last piece' }, { id: 'throws-again', why: 'error: planted: at once' },
      ].sort((a, b) => pages.findIndex((one) => one.id === a.id) - pages.findIndex((one) => one.id === b.id)).map((one) => expect.objectContaining(one)))
      expect(single.notSeen).toEqual([{ id: 'gone', why: 'Not here' }, { id: 'cut', why: expect.stringContaining('it did not load') }])
      expect(browser.contexts()).toHaveLength(0)
    } finally { await browser.close() }
  })

  it('takes the newest headless shell, and another browser when that one does not start', async () => {
    const home = join(scratch, 'home'), shell = (version: string) => join(home, '.t3/tools/chrome-headless-shell/linux', version, 'chrome-headless-shell')
    expect(headlessShell({ HOME: home, PATH: '' })).toBeUndefined()
    for (const version of ['99.0.1', '159.0.2']) { mkdirSync(dirname(shell(version)), { recursive: true }); writeFileSync(shell(version), '#!/bin/sh\nexit 1\n'); chmodSync(shell(version), 0o755) }
    expect(headlessShell({ HOME: home, PATH: '' })).toBe(shell('159.0.2'))
    const { browser, executablePath } = await launchBrowser({ ...process.env, HOME: home, CHROME_PATH: '', CHROME: '', BEDROCK_CHROMIUM: '', AGENT_BROWSER_EXECUTABLE_PATH: '' })
    await browser.close(); expect(executablePath).not.toContain(home)
  })

  it('presses a line without words beside what lies on it, and never through something from outside the line', async () => {
    const { browser } = await launchBrowser(), page: Page = await browser.newPage()
    try {
      const top = async (outside: string) => {
        await page.setContent(`<style>body{margin:0}div{position:relative;height:48px}button,i,b{position:absolute;inset:0}i{left:45%;right:45%}</style><div><button aria-label="Skip a stone"></button><i></i></div>${outside}`)
        const at = await page.evaluate(() => ({ x: innerWidth / 2, y: 24, name: 'Skip a stone' })); await page.evaluate(besideWhatLiesOnIt, at)
        return page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName, at)
      }
      expect(await top('')).toBe('BUTTON'); expect(await top('<b></b>')).toBe('B')
    } finally { await browser.close() }
  })

  it('a page that asks about speech on the device does not bring the browser down', async () => {
    const { browser } = await launchBrowser(), page: Page = await browser.newPage()
    try {
      await page.route('**/*', (route) => route.fulfill({ contentType: 'text/html', body: '<h1>Ask</h1>' })); await page.goto('http://127.0.0.1/')
      expect(await page.evaluate(async () => {
        const ears = (globalThis as unknown as { webkitSpeechRecognition?: { available?: (what: object) => Promise<string> } }).webkitSpeechRecognition
        return String(await ears?.available?.({ langs: ['en-US'], processLocally: true }))
      })).not.toBe('available')
    } finally { await browser.close() }
  })
})

describe('the pretend browser says what it is', () => {
  it('Class A only, in the file, in its help and in every report', async () => {
    const said: string[] = [], log = vi.spyOn(console, 'log').mockImplementation((line) => { said.push(String(line)) })
    try { expect(await domMain(['--help'])).toBe(0) } finally { log.mockRestore() }
    expect(said.join('\n')).toMatch(/CLASS A ONLY[\s\S]*does NOT replace the Tier 2 gate/i)
    expect(SCOPE).toMatch(/^Class A only: no layout/)
    await expect(proveDom({ distDir: scratch, pages: [] })).rejects.toThrow(/refusing to pass by skipping/)
  })
})
