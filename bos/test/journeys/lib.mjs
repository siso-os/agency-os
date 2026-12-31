// Shared fresh-app + real-Chromium harness for `bos/test/journeys/*.mjs`, for the shop and (through `agency-lib.mjs`) the agency.
// Builds one fresh Agency OS app in an empty temp folder via `newOs()` with the seed of the business as `src/first.ts`,
// boots `node dist-server/start.js` per journey against a fresh empty SQLite DATA directory,
// signs in real staff via `dist-server/start.js link <person>` + `/api/door`,
// captures pictures in the folder of the business under `~/out/`, and reads saved records back from the server + SQLite.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { newOs } from '../../bin/new-os.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
export const KIT_ROOT = resolve(HERE, '../../..')

/** JOURNEY_WIDTH=390 puts everybody on a screen of that width, whatever the journey asks for. */
const asWide = (width) => Number(process.env.JOURNEY_WIDTH) || width

/** The made-up shop. Another business that people go through the day of says the same about itself. */
export const SHOP = {
  seed: 'seed.ts', pictures: join(homedir(), 'out', process.env.JOURNEY_WIDTH ? `shop-day-${process.env.JOURNEY_WIDTH}` : 'shop-day'), built: 'JOURNEY_APP_DIR', locale: 'vi-VN', zone: 'Asia/Ho_Chi_Minh', timeout: 30_000, foreign: true,
  is: { name: 'Nhà Gốm Mộc', line: 'Đồ gia dụng & gốm sứ thủ công', look: 'moss', frame: 'side', lang: 'vi', currency: 'VND', zone: 'Asia/Ho_Chi_Minh', noLibrary: true },
}

export function findChrome() {
  const known = [
    process.env.CHROME,
    process.env.CHROME_PATH,
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ]
  const executablePath = known.find((p) => p && existsSync(p))
  return { ...(executablePath ? { executablePath } : {}), env: { ...process.env } }
}

/** A seed reads its parts from the kit, so it is typechecked with it. In the app it stands beside them. */
export function putSeed(name, appDir) {
  writeFileSync(join(appDir, 'src', 'first.ts'), readFileSync(join(HERE, name), 'utf8').replaceAll("'../../workspace/src/", "'./"))
}

/** Creates and builds a fresh Agency OS app in an empty temp folder with the seed of a made-up business. */
export function buildFreshApp(business = SHOP) {
  const built = process.env[business.built]
  if (built && existsSync(join(built, 'dist-server/start.js'))) return { appDir: built, owned: false }
  const appDir = mkdtempSync(join(tmpdir(), 'bos-journey-app-'))
  newOs(appDir, business.is)
  putSeed(business.seed, appDir)
  const env = {
    ...process.env,
    PATH: join(KIT_ROOT, 'node_modules', '.bin') + ':' + (process.env.PATH ?? ''),
    NODE_PATH: join(KIT_ROOT, 'node_modules'),
    GOMAXPROCS: '1',
    RAYON_NUM_THREADS: '1',
  }
  // Link shared node_modules via hardlink/symlink without installing packages
  execFileSync('ln', ['-s', join(KIT_ROOT, 'node_modules'), join(appDir, 'node_modules')])
  execFileSync('vite', ['build'], { cwd: appDir, env, stdio: 'pipe', maxBuffer: 16 << 20 })
  execFileSync('vite', ['build', '--ssr'], { cwd: appDir, env, stdio: 'pipe', maxBuffer: 16 << 20 })
  execFileSync(process.execPath, ['--no-warnings', 'dist-server/start.js', 'check'], { cwd: appDir, env, stdio: 'pipe' })
  return { appDir, owned: true }
}

/** Looks for something in a list that is chosen from. On a phone the list opens as a sheet with a search of its own, and the field itself takes no typing. */
export async function searchIn(page, box, words) {
  await box.click()
  await ((await box.isEditable()) ? box : page.locator('.kit-pick-find input')).fill(words)
}

export async function settle(page, ms = 300) {
  await page.waitForLoadState('domcontentloaded')
  await page.waitForFunction(() => {
    const root = document.getElementById('root')
    if (!root) return document.readyState === 'complete' // a page for customers comes whole from the server
    if (!root.textContent?.trim()) return false
    if (document.querySelector('[data-outline]')) return false
    if (document.body.innerText.includes('Đang mở ')) return false
    return true
  }, null, { timeout: 25_000 }).catch(() => {})
  await page.evaluate(async (quiet) => {
    await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 800))])
    await new Promise((done) => {
      let timer = setTimeout(end, quiet)
      const obs = new MutationObserver(() => {
        clearTimeout(timer)
        timer = setTimeout(end, quiet)
      })
      const cap = setTimeout(end, 1600)
      obs.observe(document.body, { subtree: true, childList: true, characterData: true })
      function end() {
        clearTimeout(timer)
        clearTimeout(cap)
        obs.disconnect()
        done(undefined)
      }
    })
  }, ms)
  // One final check in case a nested Suspense boundary rendered an outline during quiet window
  await page.waitForFunction(() => !document.querySelector('[data-outline]') && !document.body.innerText.includes('Đang mở '), null, { timeout: 15_000 }).catch(() => {})
}

const ENGLISH_LEAKS = new Set([
  'save', 'cancel', 'delete', 'confirm', 'orders', 'order', 'customer', 'customers', 'loading', 'submit',
  'approve', 'reject', 'discount', 'total', 'subtotal', 'price', 'prices', 'stock', 'supplier', 'suppliers',
  'deposit', 'balance', 'return', 'returns', 'refund', 'draft', 'paid', 'unpaid', 'status', 'search',
  'create', 'edit', 'close', 'open', 'next', 'back', 'export', 'import', 'settings', 'dashboard',
  'revenue', 'profit', 'margin', 'channel', 'channels', 'seller', 'sellers', 'quantity', 'amount',
  'date', 'notes', 'phone', 'address', 'invoice', 'invoices', 'receipt', 'payment', 'payments',
  'overdue', 'promise', 'promises', 'transfer', 'count', 'variance', 'publish', 'published', 'delivery',
  'shipping', 'checkout', 'cart', 'basket', 'undo', 'redo', 'apply', 'reset', 'filter', 'filters',
  'today', 'yesterday', 'week', 'month', 'year', 'product', 'products', 'warehouse', 'cost',
  'costs', 'owed', 'owing', 'bill', 'bills', 'quote', 'quotes', 'purchase', 'purchases', 'receive',
  'received', 'pending', 'completed', 'cancelled', 'unknown', 'error', 'warning', 'offline', 'online',
])

let day = null
/** One shop for a whole day: the journeys started after this go in by its doors, with everything the ones before them wrote. */
export async function openDay(name, business = SHOP) {
  day = await startJourney(name, business)
  return { ...day, close: async () => { const over = day; day = null; await over.close() } }
}

export async function startJourney(name, business = SHOP) {
  if (day) return { ...day, close: day.goHome }
  mkdirSync(business.pictures, { recursive: true })
  const { appDir, owned } = buildFreshApp(business)
  const dataDir = mkdtempSync(join(tmpdir(), `bos-journey-data-${name}-`))
  const clock = `${dataDir}.clock`
  const env = { ...process.env, PORT: '0', HOST: '127.0.0.1', DATA: dataDir, JOURNEY_CLOCK: clock }
  const node = ['--no-warnings', '--import', pathToFileURL(join(HERE, '_clock.mjs')).href, 'dist-server/start.js']
  const proc = spawn(process.execPath, node, {
    cwd: appDir,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  let out = ''
  let errOut = ''
  const url = await new Promise((resolveUrl, rejectUrl) => {
    const timer = setTimeout(() => rejectUrl(new Error(`Server start timeout. stdout=${out} stderr=${errOut}`)), 20_000)
    proc.stdout.on('data', (chunk) => {
      out += chunk.toString()
      const m = /Open at (http:\/\/127\.0\.0\.1:\d+)/.exec(out)
      if (m) {
        clearTimeout(timer)
        resolveUrl(m[1])
      }
    })
    proc.stderr.on('data', (chunk) => {
      errOut += chunk.toString()
    })
    proc.once('exit', (code) => {
      clearTimeout(timer)
      rejectUrl(new Error(`Server exited early (${code}): ${errOut || out}`))
    })
  })

  const { executablePath, env: chromeEnv } = findChrome()
  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    env: chromeEnv,
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
  })
  const contexts = []
  const allErrors = []
  const audits = []

  function linkFor(personId) {
    const line = execFileSync(process.execPath, [...node, 'link', personId], {
      cwd: appDir,
      env,
      encoding: 'utf8',
    }).trim()
    return line.split('/').at(-1)
  }

  let ahead = 0
  /** So many days later, for the server and for whoever opens a page from now on. */
  async function goOn(days) {
    ahead += days * 86_400_000
    writeFileSync(clock, String(ahead))
    await delay(200)
  }
  const later = (context) => ahead ? context.addInitScript((ms) => {
    const Real = Date
    globalThis.Date = class extends Real {
      constructor(...asked) { if (asked.length) super(...asked); else super(Real.now() + ms) }
      static now() { return Real.now() + ms }
    }
  }, ahead) : undefined

  function attachListeners(page, errors) {
    const add = (said) => { errors.push(said); allErrors.push(said) }
    page.on('pageerror', (e) => add(`pageerror: ${e.message}`))
    page.on('console', (m) => {
      if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) add(`console: ${m.text()}`)
    })
    page.on('response', (r) => {
      if (r.status() >= 400 && !r.url().includes('/api/write')) add(`http ${r.status()} ${new URL(r.url()).pathname}`)
    })
  }

  async function openAs(personId, asked = 1440) {
    const width = asWide(asked)
    const context = await browser.newContext({
      viewport: { width, height: width === 390 ? 844 : 900 },
      locale: business.locale,
      timezoneId: business.zone,
      serviceWorkers: 'block',
    })
    contexts.push(context)
    await later(context)
    const token = linkFor(personId)
    const signIn = await context.request.post(`${url}/api/door`, {
      headers: { origin: url, 'content-type': 'application/json' },
      data: { link: token },
    })
    if (signIn.status() !== 200) throw new Error(`Sign-in failed for ${personId}: ${signIn.status()}`)
    const page = await context.newPage()
    page.setDefaultTimeout(business.timeout)
    const errors = []
    attachListeners(page, errors)
    return { context, page, errors }
  }

  async function openPublic(width = business.width ?? 390) {
    const context = await browser.newContext({
      viewport: { width, height: width === 390 ? 844 : 900 },
      locale: business.locale,
      timezoneId: business.zone,
      serviceWorkers: 'block',
    })
    contexts.push(context)
    await later(context)
    const page = await context.newPage()
    page.setDefaultTimeout(business.timeout)
    const errors = []
    attachListeners(page, errors)
    return { context, page, errors }
  }

  async function snap(page, shotName, errors = []) {
    await settle(page, 250)
    await page.screenshot({ path: join(business.pictures, `${shotName}.png`), fullPage: false })
    const audit = await page.evaluate((englishList) => {
      const englishSet = new Set(englishList)
      const overflowX = Math.max(0, Math.round(document.documentElement.scrollWidth - window.innerWidth))
      const clipped = []
      const seenClip = new Set()
      for (const el of document.querySelectorAll('button, a, h1, h2, h3, [role="tab"], label, th')) {
        const rect = el.getBoundingClientRect()
        if (rect.width < 4 || rect.height < 4 || rect.bottom < 0 || rect.top > window.innerHeight) continue
        const style = getComputedStyle(el)
        if (style.visibility === 'hidden' || style.display === 'none') continue
        const txt = (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)
        if (!txt) continue
        if (rect.right > window.innerWidth + 2 && !el.closest('[style*="overflow-x"], .ws-tabs, table')) {
          const key = `right:${txt}`
          if (!seenClip.has(key)) {
            seenClip.add(key)
            clipped.push(`past-right(${Math.round(rect.right - window.innerWidth)}px): "${txt}"`)
          }
        }
        if (el.scrollWidth > el.clientWidth + 4 && (style.overflowX === 'hidden' || style.textOverflow === 'ellipsis')) {
          const key = `trunc:${txt}`
          if (!seenClip.has(key)) {
            seenClip.add(key)
            clipped.push(`clipped(${el.scrollWidth}>${el.clientWidth}): "${txt}"`)
          }
        }
      }
      const english = []
      const seenEn = new Set()
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
      let node
      while ((node = walker.nextNode())) {
        const parent = node.parentElement
        if (!parent || ['SCRIPT', 'STYLE', 'CODE'].includes(parent.tagName)) continue
        const rect = parent.getBoundingClientRect()
        if (rect.width < 2 || rect.height < 2) continue
        const raw = (node.textContent ?? '').trim()
        if (!raw || raw.length > 80) continue
        if (/[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i.test(raw)) continue
        const words = raw.match(/[A-Za-z]{3,}/g) ?? []
        const hit = words.find((w) => englishSet.has(w.toLowerCase()))
        if (hit && !seenEn.has(raw)) {
          seenEn.add(raw)
          english.push(raw)
        }
      }
      return { overflowX, clipped: clipped.slice(0, 8), english: english.slice(0, 12) }
    }, business.foreign ? [...ENGLISH_LEAKS] : [])
    const hit = { shot: shotName, ...audit, errors: [...errors] }
    audits.push(hit)
    return hit
  }

  /** Opens a page again as wide as a phone: what matters stands there, and nothing breaks. */
  async function verifyPhone(session, routeOrUrl, expectedText, shotName) {
    const target = routeOrUrl.startsWith('http') ? routeOrUrl : `${url}${routeOrUrl.startsWith('/') ? '' : '/#/'}${routeOrUrl}`
    const page = await session.context.newPage()
    page.setDefaultTimeout(business.timeout)
    await page.setViewportSize({ width: 390, height: 844 })
    const errors = []
    attachListeners(page, errors)
    await page.goto(target)
    // A name on a paper stands in a field that is only read, and a field's words are not text on the page.
    if (expectedText) await page.getByText(expectedText).or(page.locator(`input[value=${JSON.stringify(expectedText)}]`)).filter({ visible: true }).first().waitFor()
    await settle(page, 350)
    if (shotName) await snap(page, shotName, errors)
    if (errors.length) throw new Error(`errors at 390px (${target}): ${errors.join('; ')}`)
    await page.close()
  }

  function assertNoErrors() {
    if (allErrors.length) throw new Error(`Browser console/page/HTTP errors: ${allErrors.join(' | ')}`)
  }

  /** Read saved records straight back from the server's SQLite database (ground truth). */
  function readDb() {
    const db = new DatabaseSync(join(dataDir, 'business.db'), { readOnly: true })
    try {
      const byKind = {}
      for (const row of db.prepare('SELECT kind, value FROM items').all()) {
        const arr = (byKind[row.kind] ??= [])
        arr.push(JSON.parse(row.value))
      }
      return byKind
    } finally {
      db.close()
    }
  }

  /** Read saved records back over HTTP `/api/all` as a real signed-in context. */
  async function readApi(context) {
    const res = await context.request.get(`${url}/api/all`)
    if (res.status() !== 200) throw new Error(`/api/all returned ${res.status()}`)
    return (await res.json()).held
  }

  /** Everybody closes their screens, and the shop stays open. */
  async function goHome() { for (const c of contexts.splice(0)) await c.close().catch(() => {}) }

  async function close() {
    // JOURNEY_SEE=<folder>: keeps how each person's screen looked at the end, to see where a journey stopped.
    if (process.env.JOURNEY_SEE) for (const [n, c] of contexts.entries()) for (const page of c.pages()) {
      const at = join(process.env.JOURNEY_SEE, `${name}-${n}`)
      await page.screenshot({ path: `${at}.png` }).catch(() => {})
      writeFileSync(`${at}.txt`, `${page.url()}\n${await page.locator('body').innerText().catch(String)}`)
    }
    for (const c of contexts) await c.close().catch(() => {})
    await browser.close().catch(() => {})
    if (!proc.killed) {
      proc.kill('SIGTERM')
      await Promise.race([new Promise((r) => proc.once('exit', r)), delay(3000)])
      if (proc.exitCode === null) proc.kill('SIGKILL')
    }
    rmSync(clock, { force: true })
    rmSync(dataDir, { recursive: true, force: true })
    if (owned) rmSync(appDir, { recursive: true, force: true })
  }

  return { url, dataDir, appDir, goOn, openAs, openPublic, snap, verifyPhone, assertNoErrors, readDb, readApi, audits, allErrors, goHome, close }
}

/** Was this file started by itself? Through a symlink too, where the typed path and the module's own differ. */
export const isMain = (url) => !!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(url))

/** Standard runner wrapper for standalone `node bos/test/journeys/<name>.mjs` execution. */
export async function runStandalone(label, fn) {
  let step = 'start'
  const setStep = (s) => { step = s }
  try {
    const result = await fn(setStep)
    console.log(JSON.stringify({ ok: true, label, step, ...result }))
  } catch (err) {
    console.log(JSON.stringify({ ok: false, label, step, error: String(err?.message ?? err).split('\n')[0] }))
    if (process.env.JOURNEY_SEE) console.error(err?.stack ?? err)
    process.exitCode = 1
  }
}
