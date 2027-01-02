// Planted-fault and new-client-app proofs for bos/bin/prove-screens.mjs.
// Every planted fault must turn prove-screens red; a newly generated client app must carry and run it.
import { spawnSync } from 'node:child_process'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { BrowserContextOptions, Page } from 'playwright-core'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { PRESS_FLAGS } from '../bin/verify/ui-verify/press/clock.ts'
import {
  assertLoopbackOnly,
  buildInItsOwnProcess,
  buildKey,
  keptBuild,
  launchBrowser,
  makeCutOffBrowser,
  painted,
  proveScreens,
  resolveProofJobs,
  runBedrockPress,
  REQUIRED_ROLES,
  REQUIRED_VIEWPORTS,
  selectPages,
  shmFree,
  shmLaunch,
  verifyReceiptCompleteness,
  waitForAppSettle,
} from '../bin/prove-screens.mjs'

vi.setConfig({ testTimeout: 240_000, hookTimeout: 120_000 })

const KIT = resolve(fileURLToPath(new URL('../..', import.meta.url)))
const scratch = mkdtempSync(join(tmpdir(), 'prove-screens-test-'))

const SIDEWAYS = (label: string) => `<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><style>
    body { margin: 0; font-family: sans-serif; } main { height: 100vh; overflow-y: auto; } .page { position: relative; }
    .rail { display: flex; overflow-x: auto; } .rail p { flex: none; width: 1600px; margin: 0; }
    label { flex: none; position: ${label}; } .sr-only { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; border: 0; overflow: hidden; clip-path: inset(50%); }
  </style></head><body><main><div class="page"><h1>Rail</h1><div class="rail"><p>Stages</p><label>Bring<input type="file" class="sr-only"></label></div></div></main></body></html>`

const LATE = (after: number | null) => `<!doctype html><html><head><meta charset=utf-8></head><body><main id="root"><h1>The page before</h1></main><script>
    setTimeout(() => { document.getElementById('root').innerHTML = '<div data-outline>...</div>' }, 60)
    ${after === null ? '' : `setTimeout(() => { document.getElementById('root').innerHTML = '<h1>Settings</h1><button>Go</button>' }, ${after})`}
  </script></body></html>`
const PAGES: Record<string, string> = {
  '/preview': `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><h1>Preview</h1>
    <iframe sandbox="" title="Preview" srcdoc="<p>Example</p>"></iframe><button onclick="throw Error('broken action')">Try it</button>`,
  '/prove.html': `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><h1>Opened</h1>
    <script>window.__proveReady = true</script>`,
  '/ok': `<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><style>
    body { margin: 0; font-family: sans-serif; padding: 16px; }
    button { background: #1d4ed8; color: #fff; border: 0; padding: 10px 16px; border-radius: 6px; }
  </style></head><body><main><h1>Clean Screen</h1><p>Everything renders within the viewport.</p><button type="button" onclick="document.getElementById('out').textContent='clicked'">Primary Action</button><p id="out"></p></main></body></html>`,
  // The file box is placed against the page, not its label, so the rail does not hold it and the page itself slides sideways (Studio, 27 Dec).
  '/slides-sideways': SIDEWAYS('static'),
  '/rail-holds-it': SIDEWAYS('relative'),
  '/throws': `<!doctype html><html><head><meta charset=utf-8></head><body><main><h1>Exploding Screen</h1><button>Go</button></main><script>
    throw new Error('planted uncaught error on open')
  </script></body></html>`,
  '/console-error': `<!doctype html><html><head><meta charset=utf-8></head><body><main><h1>Console Fault</h1><p>Visible text</p><button>Go</button></main><script>
    console.error('planted console error fault')
  </script></body></html>`,
  '/cutoff-390': `<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><style>
    body { margin: 0; font-family: sans-serif; }
    .row { display: flex; width: 640px; padding: 16px; justify-content: flex-end; }
    button { background: #1d4ed8; color: #fff; border: 0; padding: 10px 24px; white-space: nowrap; }
  </style></head><body><main><h1>Wide Screen</h1><div class="row"><button type="button">Cut Off Action Button</button></div></main></body></html>`,
  // A press on the page before opened this one: it stands there whole, then shows its outline, and one of the two never finishes.
  '/comes-late': LATE(700), '/never-comes': LATE(null),
  '/anew': `<!doctype html><title>Before</title><h1>Page</h1><script>
    if (sessionStorage.anew) document.title = 'After'; else { sessionStorage.anew = '1'; setTimeout(() => location.reload(), 150) }
  </script>`,
  '/failed-request': `<!doctype html><html><head><meta charset=utf-8></head><body><main><h1>Broken API</h1><p>Waiting for data</p><button>Go</button></main><script>
    fetch('/api/broken-500').catch(() => {})
  </script></body></html>`,
  '/error-boundary': `<!doctype html><html><head><meta charset=utf-8></head><body><main><div data-scene="offline"><h1>This page broke</h1><p>It is written down for the owners.</p><button>Try again</button></div></main></body></html>`,
  // The press before is still changing the view: the button leaves the page while the tester looks for a point of it to press.
  '/moves-on': `<!doctype html><html><head><meta charset=utf-8></head><body><main><h1>Goods</h1><p>Visible text</p><button>Filter</button></main><script>
    const button = document.querySelector('button')
    new MutationObserver(() => { document.elementFromPoint = () => { button.style.display = 'none'; return null } }).observe(button, { attributeFilter: ['data-prove-ref'] })
  </script></body></html>`,
  // The button in the closed fold lies, by its measures, under what comes after it. Nobody can see it, so nobody can be kept from it.
  '/folded': `<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><style>
    body { margin: 0; font-family: sans-serif; } button { background: #1d4ed8; color: #fff; border: 0; padding: 12px 24px; } h2 { margin: 0; padding: 40px 0; }
    .line { overflow: hidden; width: 40px; white-space: nowrap; }
  </style></head><body><main><details><summary>Requests</summary><p class="line">Tomorrow morning</p><button type="button" data-primary>Review</button></details><h2>This week</h2><p>Two things wait.</p></main></body></html>`,
  // The button goes while it is being pressed: on the way to another page, whose code came late, or just so.
  ...Object.fromEntries([['/page-came-late', "location.hash = '/money'"], ['/slips-away', '']].map(([path, go]) => [path, `<!doctype html><html><head><meta charset=utf-8></head><body><main><h1>Goods</h1><p>Visible text</p><button>Filter</button></main><script>
    const button = document.querySelector('button')
    const find = document.elementFromPoint.bind(document)
    document.elementFromPoint = (x, y) => {
      if (!button.getAttribute('data-prove-ref')) return find(x, y)
      document.elementFromPoint = find
      const moving = setInterval(() => { button.style.marginLeft = (parseFloat(button.style.marginLeft || 0) + 3) % 90 + 'px' }, 5)
      setTimeout(() => { clearInterval(moving); ${go}; button.remove() }, 500)
      return find(x, y)
    }
  </script></body></html>`])),
  '/covered-button': `<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><style>
    body { margin: 0; font-family: sans-serif; padding: 16px; }
    button { background: #1d4ed8; color: #fff; border: 0; padding: 12px 24px; }
    .blocker { position: fixed; inset: 0; background: rgba(0,0,0,0.2); z-index: 99; }
  </style></head><body><main><h1>Covered</h1><button type="button" data-primary>Save Order</button><div class="blocker"></div></main></body></html>`,
}

let server: ReturnType<typeof createServer>
let baseUrl = ''

beforeAll(async () => {
  server = createServer((req, res) => {
    const pathname = new URL(req.url || '/', 'http://127.0.0.1').pathname
    if (pathname === '/api/broken-500') {
      res.writeHead(500, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: 'planted 500' }))
      return
    }
    // The browser asks for an icon by itself; a 404 for it is this server's gap, not a fault on the page.
    if (pathname === '/favicon.ico') { res.writeHead(204); res.end(); return }
    const html = PAGES[pathname]
    if (!html) {
      res.writeHead(404)
      res.end('not found')
      return
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(html)
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const addr = server.address()
  if (!addr || typeof addr === 'string') throw new Error('failed to bind test server')
  baseUrl = `http://127.0.0.1:${addr.port}`
})

afterAll(async () => {
  await new Promise<void>((done) => server?.close(() => done()))
  rmSync(scratch, { recursive: true, force: true })
})

async function runPlanted(route: string, settleTimeoutMs?: number) {
  return proveScreens({
    mode: 'only',
    settleTimeoutMs,
    baseUrl,
    pages: [{ id: route.slice(1), en: route.slice(1), vi: route.slice(1), file: `${route.slice(1)}.html`, aside: false, own: false }],
    urlForPage: ({ baseUrl: origin }: { baseUrl: string }) => `${origin}${route}`,
    roles: REQUIRED_ROLES,
    viewports: REQUIRED_VIEWPORTS,
    maxClicks: 1,
  })
}

describe('a page that is loaded anew while it is looked at', () => {
  // The app does that once when the code of a page does not load. On a busy machine it fell between two looks, and the whole run ended without a page's name.
  const page = (says: string) => {
    let left = 1
    return { waited: 0, evaluate: async () => { if (left-- > 0) throw new Error(says) }, waitForFunction: async () => {}, async waitForLoadState() { this.waited += 1 } }
  }
  it('is looked at again once it stands', async () => {
    const one = page('page.evaluate: Execution context was destroyed, most likely because of a navigation'); await painted(one as never); expect(one.waited).toBe(1)
  })
  it('hides no other fault', async () => {
    const one = page('page.evaluate: Target crashed'); await expect(painted(one as never)).rejects.toThrow('Target crashed'); expect(one.waited).toBe(0)
  })
  it('is read again by the look for cut-off words too, which ended the whole run', async () => {
    const { browser } = await launchBrowser()
    try {
      const tab = await makeCutOffBrowser(browser).newPage({ width: 390, height: 844 })
      expect(await tab.open(`${baseUrl}/anew`, 10_000)).toBeNull()
      expect(await tab.read('new Promise((done) => setTimeout(() => done(document.title), 600))')).toBe('After')
    } finally { await browser.close() }
  })
})

describe('prove-screens planted faults and fail-closed invariants', () => {
  it('passes a clean loopback page across owner/staff and 1440x900/390x844', async () => {
    const receipt = await runPlanted('/ok')
    expect(receipt.ok, JSON.stringify(receipt.pages[0]?.findings)).toBe(true)
    expect(receipt.screens).toEqual({ total: 1, opened: 1, passed: 1, failed: 0, ok: true })
    expect(receipt.completeness.ok).toBe(true)
    expect(receipt.pages[0]?.views).toHaveLength(4)
    expect(receipt.pages[0]?.clicksRun).toBe(1)
    expect(receipt.press.ran).toBe(false)
    expect(receipt.press.note).toMatch(/not exhaustively pressed/i)
  })

  it('planted fault 1: turns red when a page throws an uncaught error on open', async () => {
    const receipt = await runPlanted('/throws')
    expect(receipt.ok).toBe(false)
    expect(receipt.screens.failed).toBe(1)
    expect(receipt.pages[0]?.findings.some((f: { code: string }) => f.code === 'page-error')).toBe(true)
  })

  it('planted fault 2: turns red on a console.error', async () => {
    const receipt = await runPlanted('/console-error')
    expect(receipt.ok).toBe(false)
    expect(receipt.screens.failed).toBe(1)
    expect(receipt.pages[0]?.findings.some((f: { code: string; detail: string }) => f.code === 'console-error' && f.detail.includes('planted console error'))).toBe(true)
  })

  it('leaves out a button whose view went away before the press: nobody can press it', async () => {
    const receipt = await runPlanted('/moves-on')
    expect(receipt.pages[0]?.findings.filter((f: { code: string }) => f.code === 'click-error')).toEqual([])
  })

  it('leaves out a button that went with its page, as the press before led to another; one that goes while the page stays is a fault', async () => {
    const [moved, slipped] = await Promise.all([runPlanted('/page-came-late'), runPlanted('/slips-away')])
    const faults = (receipt: typeof moved) => receipt.pages[0]?.findings.filter((f: { code: string }) => f.code === 'click-error').length
    expect(faults(moved)).toBe(0)
    expect(faults(slipped)).toBeGreaterThan(0)
  })

  it('planted fault 3: turns red when a button is cut off at 390 px', async () => {
    const receipt = await runPlanted('/cutoff-390')
    expect(receipt.ok).toBe(false)
    expect(receipt.screens.failed).toBe(1)
    const mobileFindings = receipt.pages[0]?.findings.filter((f: { viewport: string }) => f.viewport === '390x844') ?? []
    expect(mobileFindings.some((f: { code: string }) => ['clipped-interactive', 'horizontal-overflow', 'offscreen_clipping', 'button-cut-off', 'main-button-unreachable'].includes(f.code))).toBe(true)
  })

  it('waits for a page that comes late, and gives up on one that never finishes loading', async () => {
    const { browser } = await launchBrowser(), page = await browser.newPage()
    try {
      const outlined = () => page.locator('[data-outline]').count()
      await page.goto(`${baseUrl}/comes-late`); await waitForAppSettle(page, 5000); expect(await outlined()).toBe(0); expect(await page.innerText('h1')).toBe('Settings')
      await page.goto(`${baseUrl}/never-comes`); const started = Date.now(); await waitForAppSettle(page, 1500); expect(await outlined()).toBe(1); expect(Date.now() - started).toBeLessThan(6000)
    } finally { await browser.close() }
  })

  it('planted fault 5: a page that never finishes loading is red, in words', async () => {
    const receipt = await runPlanted('/never-comes', 1500)
    expect(receipt.pages[0]?.views).toHaveLength(4)
    expect(receipt.ok).toBe(false)
    expect(receipt.pages[0]?.findings.some((f: { code: string; detail: string }) => f.code === 'blank-root' && f.detail === 'Page stayed on loading outline skeleton')).toBe(true)
  }, 180_000)

  it('planted fault 4: turns red when a page is missing from the visited list', () => {
    const completePage = {
      id: 'home',
      visited: true,
      views: (REQUIRED_ROLES as string[]).flatMap((role: string) =>
        (REQUIRED_VIEWPORTS as Array<{ width: number; height: number }>).map((vp) => ({ role, viewport: `${vp.width}x${vp.height}`, visited: true })),
      ),
    }
    const res = verifyReceiptCompleteness(['home', 'orders'], [completePage])
    expect(res.ok).toBe(false)
    expect(res.missingPages).toEqual(['orders'])
    expect(res.visited).toBe(1)
    expect(res.expected).toBe(2)
  })

  it('turns red on failed requests, error-boundary screens, and unreachable covered main buttons', async () => {
    const failedReq = await runPlanted('/failed-request')
    expect(failedReq.ok).toBe(false)
    expect(failedReq.pages[0]?.findings.some((f: { code: string }) => f.code === 'failed-request')).toBe(true)

    const boundary = await runPlanted('/error-boundary')
    expect(boundary.ok).toBe(false)
    expect(boundary.pages[0]?.findings.some((f: { code: string }) => f.code === 'error-boundary')).toBe(true)

    const folded = await runPlanted('/folded')
    expect(folded.pages[0]?.findings).toEqual([])
    const covered = await runPlanted('/covered-button')
    expect(covered.ok).toBe(false)
    expect(covered.pages[0]?.findings.some((f: { code: string }) => f.code === 'main-button-unreachable')).toBe(true)
  })

  it('tells a sideways rail from a page that slides sideways itself', async () => {
    const slides = await runPlanted('/slides-sideways')
    expect(slides.pages[0]?.findings.map((f: { code: string }) => f.code)).toContain('clipped-interactive')
    const held = await runPlanted('/rail-holds-it')
    expect(held.ok, JSON.stringify(held.pages[0]?.findings)).toBe(true)
  })

  it('never passes by skipping: refuses non-loopback hosts, zero pages, and missing browsers', async () => {
    expect(() => assertLoopbackOnly('https://example.com')).toThrow(/REFUSED/)
    expect(() => assertLoopbackOnly('https://dev.example.com')).toThrow(/REFUSED/)
    expect(assertLoopbackOnly('http://127.0.0.1:4600').kind).toBe('loopback')

    const zero = await proveScreens({ mode: 'only', pages: [] })
    expect(zero.ok).toBe(false)
    expect(zero.error).toMatch(/Zero pages/i)

    // A commit that changes nothing a screen is made from is looked at on Home, never skipped.
    const allPages = [{ id: 'home', file: 'home.tsx' }, { id: 'orders', file: 'orders.tsx' }]
    const chosen = (changedFiles: string[]) => selectPages({ mode: 'changed', changedBase: 'HEAD', allPages, changedFiles, made: false }).pages.map((p: { id: string }) => p.id)
    expect(chosen([])).toEqual(['home'])

    await expect(launchBrowser({
      CHROME_PATH: '/nonexistent/path/to/chrome',
      NO_BROWSER_FALLBACK: '1',
      HOME: scratch,
    })).rejects.toThrow(/No working browser/)
  })
})

describe('new client app from new-os.mjs carries and runs prove-screens', () => {
  it('generates a client app containing prove-screens and passes on one page (home)', () => {
    const appDir = join(scratch, 'client-proof-app')
    const made = spawnSync(process.execPath, ['--no-warnings', join(KIT, 'bos/bin/new-os.mjs'), appDir, '--name', 'Proof Studio', '--no-library'], {
      cwd: KIT,
      encoding: 'utf8',
    })
    expect(made.status, made.stderr).toBe(0)
    expect(made.stdout).toContain('npm run prove-screens -- --all')

    const pkg = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8'))
    expect(pkg.scripts['prove-screens']).toBe('node --no-warnings blocks/bos/bin/prove-screens.mjs')
    expect(existsSync(join(appDir, 'blocks/bos/bin/prove-screens.mjs'))).toBe(true)
    expect(existsSync(join(appDir, 'blocks/bos/bin/verify/ui-verify/smoke.ts'))).toBe(true)
    expect(existsSync(join(appDir, 'blocks/bos/bin/verify/ui-verify/cut-off.ts'))).toBe(true)
    expect(existsSync(join(appDir, 'blocks/bos/bin/verify/ui-verify/embed-shell-matrix.ts'))).toBe(true)

    // Link workspace node_modules to avoid network installs during test, then run prove-screens inside the client app.
    symlinkSync(join(KIT, 'node_modules'), join(appDir, 'node_modules'), 'dir')
    const receiptPath = join(scratch, 'client-home-receipt.json')
    const run = spawnSync(process.execPath, ['--no-warnings', 'blocks/bos/bin/prove-screens.mjs', '--only', 'home', '--json', receiptPath], {
      cwd: appDir,
      encoding: 'utf8',
      timeout: 210_000,
    })
    expect(run.status, `${run.stdout}\n${run.stderr}`).toBe(0)
    const receipt = JSON.parse(readFileSync(receiptPath, 'utf8'))
    expect(receipt.ok).toBe(true)
    expect(receipt.appMode).toBe('client-app')
    expect(receipt.screens).toEqual({ total: 1, opened: 1, passed: 1, failed: 0, ok: true })
    expect(receipt.pages[0]?.id).toBe('home')
    expect(receipt.pages[0]?.views).toHaveLength(4)
    // Building in the same process kept 2 GB while every page opened, and a machine short of memory ended the whole check.
    expect(receipt.peakMiB).toBeLessThan(700)
  })
})

describe('pressing from prove-screens', () => {
  it('waits for a lazy action on replay but still fails if the action disappears', async () => {
    const { browser } = await launchBrowser()
    const visits = new Map<string, number>()
    const fixture = createServer((req, res) => {
      const path = req.url!
      const visit = (visits.get(path) ?? 0) + 1
      visits.set(path, visit)
      const delay = visit === 1 ? 0 : path === '/late' ? 900 : null
      res.writeHead(200, { 'content-type': 'text/html', 'cache-control': 'no-store' })
      res.end(`<!doctype html><h1>Home</h1><button hidden onclick="this.textContent='Opened'">Open</button>
        <script>if (${delay} !== null) setTimeout(() => document.querySelector('button').hidden = false, ${delay})</script>`)
    })
    try {
      await new Promise<void>(done => fixture.listen(0, '127.0.0.1', done))
      const address = fixture.address()
      if (!address || typeof address === 'string') throw new Error('No fixture port')
      const result = await runBedrockPress({
        baseUrl: `http://127.0.0.1:${address.port}`, browser, outDir: scratch, env: { PROVE_PRESS: 'on' },
        pages: [{ name: 'late', path: '/late' }, { name: 'gone', path: '/gone' }],
      })
      expect(result.ok).toBe(false)
      expect(result.summary.pages[0]).toMatchObject({ pressedCount: 1, faults: [] })
      expect(result.summary.pages[1].faults).toContainEqual(expect.objectContaining({ code: 'press-not-measured' }))
    } finally {
      fixture.close()
      await browser.close()
    }
  })

  it('gives each screen a fresh tab and reuses it for its actions', async () => {
    const { chromium } = await import('playwright-core')
    const launch = vi.spyOn(chromium, 'launch')
    const { browser } = await launchBrowser({ ...process.env, PROVE_PRESS: 'on' })
    const tabs: Page[] = []
    try {
      expect(launch.mock.calls.at(-1)?.[0]?.args).toEqual(expect.arrayContaining([...PRESS_FLAGS]))
      const result = await runBedrockPress({
        baseUrl, outDir: scratch, env: { PROVE_PRESS: 'on' },
        browser: {
          async newContext(options: BrowserContextOptions) {
            const context = await browser.newContext(options)
            context.on('page', (page: Page) => tabs.push(page))
            return context
          },
        },
        pages: [{ name: 'first', path: '/ok?first' }, { name: 'second', path: '/ok?second' }],
      })
      expect(result.ok).toBe(true)
      expect(result.summary.totalPressed).toBe(2)
      expect(tabs).toHaveLength(2)
      expect(tabs.every(page => page.isClosed())).toBe(true)
      expect(browser.contexts()).toHaveLength(0)
    } finally {
      launch.mockRestore()
      await browser.close()
    }
  })

  it('presses inside a real page with a sandboxed preview and still reports a broken action', async () => {
    const receipt = await proveScreens({
      mode: 'only', only: ['home'], baseUrl, urlForPage: () => baseUrl + '/preview', roles: ['owner'], maxClicks: 0,
      env: { ...process.env, PROVE_PRESS: 'on', CHROME_PATH: '' },
    })
    expect(receipt.ok).toBe(false)
    expect(receipt.press.summary.totalPressed).toBeGreaterThan(0)
    expect(receipt.press.error).toContain('broken action')
    expect(receipt.press.error).not.toContain('serviceWorker')
  })

  it('passes the working browser, selected business and exact routes to a separate presser', async () => {
    const presser = join(scratch, 'browser-path.mjs')
    writeFileSync(presser, `
      import { writeFileSync } from 'node:fs'
      const pages = process.argv[process.argv.indexOf('--pages') + 1].split(',')
      writeFileSync(process.argv[process.argv.indexOf('--json') + 1], JSON.stringify({ ok: true, browser: process.env.CHROME_PATH, pages }))
    `)
    const receipt = await proveScreens({
      mode: 'only', only: ['accounts', 'print'], baseUrl, roles: ['owner'],
      env: { ...process.env, PROVE_PRESS: 'on', PROVE_PRESS_BIN: presser, CHROME_PATH: '' },
    })
    expect(receipt.ok).toBe(true)
    expect(receipt.press.summary.browser).toBe(receipt.browser)
    expect(receipt.press.summary.pages).toEqual([
      'accounts=/prove.html?sample=agency&role=owner&page=accounts#/accounts',
      'print=/prove.html?sample=shop&role=owner&page=print#/print/order/o853',
    ])
    expect(existsSync(receipt.browser)).toBe(true)
  })

  it('presses only when asked, and leaves this process free to serve what it presses', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'press-hook-'))
    const server = createServer((_, answer) => answer.end('here'))
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
    try {
      const baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`, presser = join(dir, 'presser.mjs')
      writeFileSync(presser, "const answer = await fetch(process.argv[process.argv.indexOf('--url') + 1], { signal: AbortSignal.timeout(5000) })\nprocess.exit((await answer.text()) === 'here' ? 0 : 1)\n")
      const asked = (env: Record<string, string>) => runBedrockPress({ baseUrl, outDir: dir, env: { PROVE_PRESS_BIN: presser, ...env } })
      expect((await asked({})).status).toBe('not-asked')
      expect((await asked({ PROVE_PRESS: 'on' })).status).toBe('pass')
    } finally {
      server.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('each view starts at the address it names', () => {
  // A press on the desk view opens a sheet and goes to another page. The phone view must not be read there.
  const planted = (atLoad: string) => `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><title>Planted</title>
<style>body{margin:0;font:16px sans-serif}button{margin:24px;padding:14px 20px;background:#063;color:#fff;border:0}.sheet{position:fixed;inset:0;background:#fff}</style>
<main><h1>Home</h1><p>One button, which opens a sheet over itself.</p><button type="button" data-primary>Open it</button></main>
<script>${atLoad};document.querySelector('button').onclick = () => { location.hash = '#/elsewhere'; const sheet = document.createElement('div'); sheet.className = 'sheet'; sheet.textContent = 'A sheet'; document.body.append(sheet) };window.__proveReady = true;window.__proveOpen = () => {}</script>`
  const proved = async (html: string) => {
    const server = createServer((_, answer) => answer.writeHead(200, { 'content-type': 'text/html' }).end(html))
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
    try {
      return await proveScreens({ mode: 'only', only: ['home'], roles: ['owner'], baseUrl: `http://127.0.0.1:${(server.address() as { port: number }).port}` })
    } finally {
      server.close()
    }
  }
  const covered = (receipt: any) => receipt.pages[0].findings.filter((one: any) => one.code === 'main-button-unreachable')

  it('reads the phone view afresh, not where the desk view pressed to', async () => {
    const receipt = await proved(planted(''))
    expect(receipt.pages[0].clicksRun).toBeGreaterThan(0)
    expect(covered(receipt)).toEqual([])
  })
  it('a wordless line that is itself the button is reached beside what lies on it; with words on it, or under something from outside its line, it is covered', async () => {
    const line = (words: string, inside: string, outside = '') => `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><title>Planted</title>
<style>body{margin:0;font:16px sans-serif}main{position:relative}.line{position:relative;height:48px;margin:24px}.line>button{position:absolute;inset:0;width:100%;border:0;background:#dde}.on{position:absolute;top:0;left:40%;width:20%;height:48px;background:#063;color:#fff}.over{position:absolute;inset:0;background:#fff}</style>
<main><h1>Hours</h1><p>A day, with one shift on it.</p><div class="line"><button type="button" aria-label="Add hours, Monday">${words}</button>${inside}</div>${outside}</main><script>window.__proveReady = true;window.__proveOpen = () => {}</script>`
    const shift = '<span class="on">Shift</span>', [day, named, under] = await Promise.all([line('', shift), line('Add hours', shift), line('', '', '<div class="over">Over it</div>')].map(proved))
    expect(day!.pages[0].metrics?.mainButtonsChecked ?? 1).toBeGreaterThan(0); expect(covered(day)).toEqual([])
    expect(covered(named)[0]?.detail).toContain('is covered by'); expect(covered(under)[0]?.detail).toContain('is covered by')
  })
  it('names the page it stood on when that is not the page asked for', async () => {
    const receipt = await proved(planted("location.hash = '#/elsewhere'; document.body.insertAdjacentHTML('beforeend', '<div class=sheet style=top:40px>A sheet</div>')"))
    expect(covered(receipt)[0].detail).toContain('(on #/elsewhere)')
  })
  it('waits through deferred arrival states (waits -> outline -> here) instead of reading the outline skeleton early', async () => {
    const deferredHtml = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><title>Deferred</title>
<style>body{margin:0;font:16px sans-serif}button{margin:24px;padding:14px 20px}</style>
<div id="root"><main><h1>Previous</h1><p>Old page standing during deferred load.</p><button type="button">Old</button></main></div>
<script>
let state = 'waits'
window.__proveArrival = () => state
window.__proveReady = true
window.__proveOpen = () => {}
setTimeout(() => {
  state = 'outline'
  document.getElementById('root').innerHTML = '<main><div data-outline>Loading...</div></main>'
}, 140)
setTimeout(() => {
  state = 'here'
  document.getElementById('root').innerHTML = '<main><h1>Arrived</h1><p>Real page content is now settled.</p><button type="button">Continue</button></main>'
}, 260)
</script>`
    const receipt = await proved(deferredHtml)
    expect(receipt.pages[0].findings).toEqual([])
    expect(receipt.pages[0].ok).toBe(true)
  })
  it('dismisses a modal drawer via .dw-close when Escape is intercepted so subsequent clicks reach the page', async () => {
    const drawerHtml = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><title>Drawer</title>
<style>body{margin:0;font:16px sans-serif}button{margin:16px;padding:12px 18px}dialog.dw{position:fixed;inset:0;width:100vw;height:100vh;margin:0;border:0;background:#fff}</style>
<main><h1>Customers</h1><p>Customer list with drawer trigger and action button.</p><button type="button" id="open-dw">Add</button><button type="button" id="call-btn">Call</button></main>
<dialog class="dw" id="dw"><button type="button" class="dw-close">Close</button><div class="dw-body">Drawer body</div></dialog>
<script>
const dw = document.getElementById('dw')
dw.addEventListener('cancel', (e) => e.preventDefault())
document.getElementById('open-dw').onclick = () => { if (!dw.open) dw.showModal() }
dw.querySelector('.dw-close').onclick = () => { dw.close() }
document.getElementById('call-btn').onclick = () => { document.body.dataset.called = 'yes' }
window.__proveReady = true
window.__proveOpen = () => {}
</script>`
    const receipt = await proved(drawerHtml)
    expect(receipt.pages[0].findings).toEqual([])
    expect(receipt.pages[0].clicksRun).toBe(2)
    expect(receipt.pages[0].ok).toBe(true)
  })
})

describe('parallel press sharding and cgroup job sizing', () => {
  it('sizes browser workers from available RAM, CPU cores, and explicit overrides', () => {
    const GIB = 1024 ** 3
    expect(resolveProofJobs({ available: 8 * GIB, cpus: 10, count: 72 })).toBe(8)
    expect(resolveProofJobs({ available: 2.5 * GIB, cpus: 10, count: 72 })).toBe(5)
    expect(resolveProofJobs({ available: 1.2 * GIB, cpus: 10, count: 72 })).toBe(1)
    expect(resolveProofJobs({ available: 8 * GIB, cpus: 10, count: 3 })).toBe(3)
    expect(resolveProofJobs({ jobs: 2, available: 8 * GIB, cpus: 10, count: 72 })).toBe(2)
    expect(resolveProofJobs({ env: { PROVE_JOBS: '4' }, available: 8 * GIB, cpus: 10, count: 72 })).toBe(4)
  })

  it('merges parallel press shards in exact page order and preserves planted-fault detection', async () => {
    const { browser } = await launchBrowser({ ...process.env, PROVE_PRESS: 'on' })
    try {
      const result = await runBedrockPress({
        baseUrl,
        outDir: scratch,
        browser,
        jobs: 3,
        env: { ...process.env, PROVE_PRESS: 'on' },
        pages: [
          { name: 'clean-a', path: '/ok?a' },
          { name: 'broken-b', path: '/preview' },
          { name: 'clean-c', path: '/ok?c' },
          { name: 'clean-d', path: '/ok?d' },
        ],
      })
      expect(result.ok).toBe(false)
      expect(result.summary.measuredPages).toBe(4)
      expect(result.summary.pages.map((p: { page: { name: string } }) => p.page.name)).toEqual([
        'clean-a',
        'broken-b',
        'clean-c',
        'clean-d',
      ])
      expect(result.summary.totalPressed).toBe(4)
      expect(result.error).toContain('broken action')
    } finally {
      await browser.close()
    }
  })
})


describe('shared memory', () => {
  const flag = '--disable-dev-shm-usage'
  it('is used when 512 MB of it are free, also against Playwright\'s own flag, and left alone under that', () => {
    expect(shmLaunch(512 * 2 ** 20)).toEqual({ args: [], ignoreDefaultArgs: [flag] })
    expect(shmLaunch(512 * 2 ** 20 - 1)).toEqual({ args: [flag] })
    expect(shmFree(join(scratch, 'no-such-folder'))).toBe(0)
    expect(shmLaunch(shmFree(join(scratch, 'no-such-folder')))).toEqual({ args: [flag] })
  })
  it.runIf(process.platform === 'linux')('is what the browser is really started with', async () => {
    const { browser } = await launchBrowser({ ...process.env, CHROME_WS_ENDPOINT: '' })
    try {
      const mine = readdirSync('/proc').filter((id) => /^\d+$/.test(id)).flatMap((id) => {
        try { return readFileSync(`/proc/${id}/stat`, 'utf8').split(') ')[1]!.split(' ')[1] === String(process.pid) ? [readFileSync(`/proc/${id}/cmdline`, 'utf8')] : [] } catch { return [] }
      }).filter((line) => line.includes('--remote-debugging'))
      expect(mine).toHaveLength(1)
      expect(mine[0]!.includes(flag)).toBe(shmFree() < 512 * 2 ** 20)
    } finally { await browser.close() }
  })
})

describe('the build that is kept', () => {
  const app = (name: string) => {
    const root = join(scratch, name)
    for (const folder of ['src/deep', 'node_modules', 'dist']) mkdirSync(join(root, folder), { recursive: true })
    writeFileSync(join(root, 'src/deep/a.ts'), 'one'); writeFileSync(join(root, 'vite.config.js'), 'v'); writeFileSync(join(root, 'package-lock.json'), '{}')
    writeFileSync(join(root, 'node_modules/.package-lock.json'), '{"a":1}')
    return root
  }
  const env = { NODE_ENV: 'test' }

  it('has a key that changes with every source, setting and package, and with nothing else', () => {
    const root = app('key-a'), key = () => buildKey({ root, made: true, env }), first = key()
    expect(first).toMatch(/^[0-9a-f]{64}$/)
    expect(buildKey({ root: app('key-b'), made: true, env })).toBe(first)
    writeFileSync(join(root, 'dist/out.js'), 'x')
    expect(key()).toBe(first)
    for (const path of ['src/deep/a.ts', 'vite.config.js', 'package-lock.json', 'node_modules/.package-lock.json']) {
      const was = readFileSync(join(root, path), 'utf8')
      writeFileSync(join(root, path), `${was} `); expect(key(), path).not.toBe(first)
      writeFileSync(join(root, path), was); expect(key(), path).toBe(first)
    }
    writeFileSync(join(root, 'src/new.ts'), ''); expect(key()).not.toBe(first)
    rmSync(join(root, 'src/new.ts')); expect(key()).toBe(first)
    expect(buildKey({ root, made: true, env: { ...env, VITE_X: '1' } })).not.toBe(first)
    expect(buildKey({ root, made: false, env })).not.toBe(first)
  })

  it('has no key when a link leads out of the app or npm left no list of packages', () => {
    const linked = app('key-link'); symlinkSync(tmpdir(), join(linked, 'src/out')); expect(buildKey({ root: linked, made: true, env })).toBeNull()
    const bare = app('key-bare'); rmSync(join(bare, 'node_modules/.package-lock.json')); expect(buildKey({ root: bare, made: true, env })).toBeNull()
  })

  it('is built once, again after a change, and never kept when a file changed meanwhile', () => {
    const folder = join(scratch, 'kept'); let key: string | null = 'k1', builds = 0, during = () => {}
    const build = () => { const distDir = mkdtempSync(join(scratch, 'built-')); writeFileSync(join(distDir, 'prove.html'), `build ${++builds}`); during(); return { distDir, cleanup: () => rmSync(distDir, { recursive: true, force: true }) } }
    const run = () => { const one = keptBuild({ key: () => key, build, folder }), said = readFileSync(join(one.distDir, 'prove.html'), 'utf8'); one.cleanup(); return [one.cached, said] }
    expect([run(), run(), run()]).toEqual([[false, 'build 1'], [true, 'build 1'], [true, 'build 1']])
    key = 'k2'; expect([run(), run()]).toEqual([[false, 'build 2'], [true, 'build 2']])
    key = 'k3'; during = () => { key = 'k4' }; expect(run()).toEqual([false, 'build 3'])
    during = () => {}; expect(run()).toEqual([false, 'build 4'])
    key = null; expect([run(), run()]).toEqual([[false, 'build 5'], [false, 'build 6']])
    expect(readdirSync(folder).sort()).toEqual(['k1', 'k2', 'k4'])
    // Old ones go, but not one another run may still be serving.
    const long = new Date(Date.now() - 3 * 3_600_000); for (const one of ['k1', 'k2']) utimesSync(join(folder, one), long, long)
    for (const one of ['k5', 'k6', 'k7']) { key = one; run() }
    expect(readdirSync(folder).sort()).toEqual(['k4', 'k5', 'k6', 'k7'])
  })

  it('of the kit itself is used again, and PROVE_NO_VITE_CACHE=1 always builds', () => {
    const own = { ...process.env, XDG_CACHE_HOME: join(scratch, 'xdg') }, names = (folder: string) => readdirSync(folder, { recursive: true }).map(String).sort()
    const first = buildInItsOwnProcess({ env: own }), second = buildInItsOwnProcess({ env: own })
    expect([first.cached, second.cached]).toEqual([false, true])
    expect(names(second.distDir)).toEqual(names(first.distDir))
    first.cleanup(); second.cleanup()
    expect(existsSync(join(second.distDir, 'prove.html'))).toBe(true)
    // A build that cannot run is not noticed when the kept one is taken, and is when it has to build.
    const broken = { ...own, NODE_OPTIONS: '--no-such-option' }
    expect(buildInItsOwnProcess({ env: broken }).cached).toBe(true)
    expect(() => buildInItsOwnProcess({ env: { ...broken, PROVE_NO_VITE_CACHE: '1' } })).toThrow('could not build')
  })
})
