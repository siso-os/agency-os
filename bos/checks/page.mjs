// One page of this app in a real browser, for a test of its own: the built app runs in demo on a free port of this machine, with data that is
// thrown away after, and Chrome or Chromium opens the page. `npm run check` builds before it runs tests/, so the build is there.
//   const page = await openPage('/#/home'); page.errors; await page.text(); await page.close()
// The browser: CHROME_PATH names it; else Google Chrome or Chromium where they are installed, the one T3 Code keeps, or the one Playwright brought.
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const INSTALLED = ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium']
/** The headless shell has no speech on the device, and a page that only asks whether it has (Ask, the microphone in My day) falls over there: the press then never
 * comes back. With this the question is not there to be asked, as in a browser that does not know it. A full Chrome answers it by itself. */
export const NO_SPEECH = '--disable-blink-features=OnDeviceWebSpeechAvailable'
/** The newest Chromium that Playwright brought to this machine. */
export function fromPlaywright() {
  const home = process.env.PLAYWRIGHT_BROWSERS_PATH || join(homedir(), process.platform === 'darwin' ? 'Library/Caches/ms-playwright' : '.cache/ms-playwright')
  if (!existsSync(home)) return undefined
  const newest = readdirSync(home).filter((one) => /^chromium(_headless_shell)?-\d+$/.test(one)).sort((a, z) => Number(z.split('-')[1]) - Number(a.split('-')[1]))
  for (const one of newest) for (const inside of readdirSync(join(home, one)).filter((name) => name.startsWith('chrome-'))) {
    const path = ['chrome-headless-shell', 'chrome'].map((name) => join(home, one, inside, name)).find((each) => existsSync(each)); if (path) return path
  }
}
export function findBrowser(env = process.env) {
  if (env.CHROME_PATH) return env.CHROME_PATH
  const shells = join(homedir(), '.t3/tools/chrome-headless-shell'), kept = existsSync(shells) ? readdirSync(shells).flatMap((cpu) => readdirSync(join(shells, cpu)).map((v) => join(shells, cpu, v, 'chrome-headless-shell'))).sort((a, z) => z.localeCompare(a, 'en', { numeric: true })) : []
  const found = [...INSTALLED, ...kept].find((one) => existsSync(one)) ?? fromPlaywright()
  if (!found) throw new Error('no Chrome or Chromium on this machine, so no page can be opened: install one, or name it in CHROME_PATH')
  return found
}

/** The built app, in demo, on 127.0.0.1 only. */
export async function demo(app = APP) {
  const entry = join(app, 'dist-server/start.js')
  if (!existsSync(entry)) throw new Error('there is no build: npm run build')
  const data = mkdtempSync(join(tmpdir(), 'app-demo-'))
  const child = fork(entry, ['demo'], { cwd: app, env: { ...process.env, DATA: data, PORT: '0', HOST: '127.0.0.1', ADDRESS: '' }, stdio: ['ignore', 'ignore', 'pipe', 'ipc'] })
  let said = ''; child.stderr.on('data', (bytes) => { said = (said + bytes).slice(-2000) })
  const stop = async () => { if (child.exitCode === null && !child.signalCode) { child.kill('SIGTERM'); await once(child, 'exit') } rmSync(data, { recursive: true, force: true }) }
  try {
    const [{ port }] = await Promise.race([once(child, 'message'), once(child, 'exit').then(() => { throw new Error(`the demo stopped: ${said.trim().split('\n').at(-1) ?? ''}`) }), new Promise((_, no) => setTimeout(() => no(new Error('the demo did not start in 60 s')), 60_000).unref())])
    return { url: `http://127.0.0.1:${port}`, stop }
  } catch (error) { await stop(); throw error }
}

/** Waits until the page itself is there, and not only the line that says its records are on their way: on a machine with other work that took longer than the
 * wait below, and a good version was refused for it (31 Dec 2026). */
export const pageStands = (page, timeout = 20_000) => page.waitForFunction(() => document.querySelector('#root')?.childElementCount && !document.querySelector('#root [data-waiting]'), undefined, { timeout })
/** What a page says to whoever reads it: its words, and the name of every picture that has one. A logo that is the name in letters is such a picture. */
export async function pageSays(page) {
  const pictures = await page.$$eval('img[alt], [role="img"][aria-label]', (all) => all.filter((one) => one.checkVisibility({ visibilityProperty: true })).map((one) => one.getAttribute('alt') ?? one.getAttribute('aria-label')))
  return [await page.innerText('body'), ...pictures.filter(Boolean)].join('\n')
}
/** Opens one page: `errors` holds every error the page threw or wrote, `text()` what it says. */
export async function openPage(path = '/', { app = APP, width = 1280, height = 800, wait = 1500 } = {}) {
  const { chromium } = await import('playwright-core'), served = await demo(app)
  let browser
  try {
    browser = process.env.CHROME_WS_ENDPOINT
      ? await chromium.connect(process.env.CHROME_WS_ENDPOINT).catch(() => chromium.launch({ executablePath: findBrowser(), args: ['--no-sandbox', '--disable-gpu', NO_SPEECH] }))
      : await chromium.launch({ executablePath: findBrowser(), args: ['--no-sandbox', '--disable-gpu', NO_SPEECH] })
    const page = await browser.newPage({ viewport: { width, height } }), errors = []
    page.on('pageerror', (error) => errors.push(String(error?.message ?? error)))
    page.on('console', (line) => { if (line.type() === 'error') errors.push(line.text()) })
    await page.goto(served.url + path, { waitUntil: 'load' })
    await pageStands(page); await page.waitForTimeout(wait)
    return { page, errors, text: () => pageSays(page), close: async () => { await browser.close(); await served.stop() } }
  } catch (error) { await browser?.close(); await served.stop(); throw error }
}
