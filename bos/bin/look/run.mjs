// Opens every page in every view in one browser, asks the page's rules and takes the pictures.
import { createServer } from 'node:http'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import { fromPlaywright, NO_SPEECH } from '../../checks/page.mjs'
import { SIZES, englishLeft, viewsOf } from './judge.mjs'

export const PAGE_RULES = readFileSync(new URL('./page.js', import.meta.url), 'utf8')
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon' }

/** A Chrome or Chromium that is already on this machine, else the one Playwright brought. */
export function chromePath() {
  const known = [process.env.CHROME_PATH, '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium']
  return known.find((path) => path && existsSync(path)) ?? fromPlaywright()
}

export async function launch(args = []) {
  const { chromium } = await import('playwright-core').catch(() => { throw new Error('This needs playwright-core: npm install -D playwright-core') })
  if (process.env.CHROME_WS_ENDPOINT && args.length === 0) {
    try { return await chromium.connect(process.env.CHROME_WS_ENDPOINT) } catch { /* fall back to local launch */ }
  }
  return chromium.launch({ executablePath: chromePath(), args: ['--no-sandbox', '--disable-gpu', NO_SPEECH, ...args] })
}

/** A built folder is served from this machine; an address is taken as it is. */
export async function open(target) {
  const [folder, query = ''] = /^(https?|file):/.test(target) ? [target] : target.split('?')
  if (/^(https?|file):/.test(target)) return { address: target, close: () => {} }
  const root = resolve(folder)
  if (!existsSync(root) || !statSync(root).isDirectory()) throw new Error(`${target} is not an address or a folder`)
  const pages = readdirSync(root).filter((one) => one.endsWith('.html')), entry = pages.includes('index.html') ? 'index.html' : pages[0]
  if (!entry) throw new Error(`${target} holds no page. Build it first.`)
  const server = createServer((asked, answer) => {
    let path = join(root, decodeURIComponent(new URL(asked.url, 'http://localhost').pathname))
    if (!path.startsWith(root)) path = root
    if (existsSync(path) && statSync(path).isDirectory()) path = join(path, entry)
    if (!existsSync(path)) { if (extname(path)) { answer.writeHead(404); return answer.end() } path = join(root, entry) }
    answer.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }); answer.end(readFileSync(path))
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  return { address: `http://127.0.0.1:${server.address().port}/${entry === 'index.html' ? '' : entry}${query && `?${query}`}`, close: () => server.close() }
}

/** "home" is the app's page at #/home; "/about" or "about.html" is a page of its own. The view's mode and language ride in the query. */
export function urlOf(address, page, view) {
  const hash = !/^\/|\.html?($|[?#])/.test(page) && !/^https?:/.test(page)
  const url = hash ? new URL(address) : new URL(page, address)
  url.searchParams.set('mode', view.mode); url.searchParams.set('lang', view.lang)
  if (hash) url.hash = page === '.' ? '' : `#/${page}`
  return url.href
}
export const fileName = (page) => page.replace(/^\W+|\W+$/g, '').replace(/[^\w-]+/g, '.') || 'start'

/** What says "still coming": the kit's grey bars, anything marked busy, and a page with nothing drawn yet. */
const COMING = '[data-slot=skeleton],[aria-busy=true],[data-loading=true],[class*=skeleton i]'

/** Waits until the page is drawn and has stopped changing. Says false when it never finished loading. */
export const settle = async (tab, quiet = 200, most = 1500) => {
  const drawn = await tab.waitForFunction((coming) => (document.body.innerText.trim() || document.querySelector('img,canvas,svg,input,video')) && ![...document.querySelectorAll(coming)].some((e) => e.getBoundingClientRect().height > 0 && e.checkVisibility()), COMING, { timeout: 10000, polling: 100 }).then(() => true, () => false)
  await tab.evaluate(async ([quiet, most]) => {
    const late = (ms) => new Promise((done) => setTimeout(done, ms))
    await Promise.race([document.fonts.ready, late(most)])
    await new Promise((done) => {
      let timer = setTimeout(end, quiet)
      const watch = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(end, quiet) }), cap = setTimeout(end, most)
      watch.observe(document.body, { subtree: true, childList: true, characterData: true })
      function end() { clearTimeout(timer); clearTimeout(cap); watch.disconnect(); done() }
    })
    // what is on its way in is judged where it lands; what turns for ever is not waited for
    await Promise.race([Promise.allSettled(document.getAnimations().filter((one) => Number.isFinite(one.effect?.getComputedTiming().endTime)).map((one) => one.finished)), late(1200)])
  }, [quiet, most])
  return drawn
}

const SHIFTS = () => {
  window.__shift = { total: 0, from: '', most: 0 }
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (entry.hadRecentInput) continue
      window.__shift.total += entry.value
      const node = entry.sources?.find((one) => one.node?.nodeType === 1)?.node
      if (node && entry.value > window.__shift.most) { window.__shift.most = entry.value; window.__shift.from = node.tagName.toLowerCase() + [...node.classList].slice(0, 2).map((c) => '.' + c).join('') }
    }
  }).observe({ type: 'layout-shift', buffered: true })
}

async function contextOf(browser, view) {
  const { width, height, ...device } = SIZES[view.size]
  const context = await browser.newContext({ viewport: { width, height }, ...device, colorScheme: view.mode, reducedMotion: 'reduce', locale: view.lang === 'vi' ? 'vi-VN' : 'en-GB', serviceWorkers: 'block' })
  await context.addInitScript(SHIFTS)
  await context.addInitScript(PAGE_RULES)
  return context
}

/** The page's errors and failed requests, kept under whichever page is open. */
function listen(tab, now, hits, view) {
  const add = (rule, place, size) => hits.push({ page: now(), rule, place, size: String(size).replace(/\s+/g, ' ').slice(0, 160), view: view.id })
  tab.on('pageerror', (error) => add('errors', 'the page', error.message))
  tab.on('console', (message) => { if (message.type() === 'error' && !/Failed to load resource/.test(message.text())) add('errors', 'the console', message.text()) })
  const short = (url) => { const { pathname, host } = new URL(url); return host.startsWith('127.0.0.1') ? pathname : host + pathname }
  tab.on('requestfailed', (request) => { const why = request.failure()?.errorText ?? 'failed'; if (!/ERR_ABORTED/.test(why)) add('requests', short(request.url()), why) })
  tab.on('response', (response) => { if (response.status() >= 400) add('requests', short(response.url()), `answered ${response.status()}`) })
}

/** The first page's own links are the pages, when none are named. */
export async function pagesOf(browser, address) {
  const context = await contextOf(browser, viewsOf({ sizes: ['desk'], modes: ['light'], langs: ['en'] })[0]), tab = await context.newPage()
  await tab.goto(urlOf(address, '.', { mode: 'light', lang: 'en' }), { waitUntil: 'load' }); await settle(tab, 500, 5000)
  const found = await tab.evaluate(() => [...document.querySelectorAll('a[href]')].flatMap((a) => {
    const url = new URL(a.href)
    if (url.origin !== location.origin) return []
    if (url.hash.startsWith('#/')) return [url.hash.slice(2)]
    return url.pathname !== location.pathname && !/\.(?!html?$)\w+$/.test(url.pathname) ? [url.pathname] : []
  }))
  await context.close()
  const pages = [...new Set(found.filter(Boolean))]
  return pages.length ? pages : ['.']
}

/** At most `jobs` at once. */
async function pool(jobs, list, work) {
  let next = 0
  await Promise.all(Array.from({ length: Math.min(jobs, list.length) }, async () => { while (next < list.length) await work(list[next++]) }))
}

export async function look({ browser, address, pages, views = viewsOf(), rules, pictures, jobs = 6, press = true, say = () => {} }) {
  const hits = [], furniture = {}, words = {}, wanted = (name) => !rules || rules.includes(name)
  if (pictures) await mkdir(pictures, { recursive: true })
  // presses are tried alongside, and whatever seemed dead or slow is tried again once the machine is quiet
  const suspects = [], pressing = press && wanted('press') ? presses(browser, address, pages, suspects, { jobs: 2 }) : undefined
  await pool(jobs, views, async (view) => {
    let context, tab, loaded = false, at = pages[0]
    // a tab that crashes takes nothing else with it: the page is tried once more in a new one
    const fresh = async () => { await context?.close().catch(() => {}); context = await contextOf(browser, view); tab = await context.newPage(); loaded = false; listen(tab, () => at, hits, view) }
    await fresh()
    // one view of each size and language stands for the other mode where only the words and the movement matter
    const cold = view.mode === 'light' && view.lang === 'en' && view.size !== 'tablet'
    const read = async (page, again) => {
      const url = urlOf(address, page, view), mine = []
      // a page is loaded from nothing where its movement is counted; elsewhere the app is only walked
      if (cold && loaded) await tab.goto('about:blank')
      await tab.goto(url, { waitUntil: 'load', timeout: 20000 }); loaded = true
      // once is a busy machine; twice is the page
      if (!(await settle(tab))) if (!again) throw new Error('slow'); else mine.push({ page, rule: 'errors', place: 'the page', size: 'never finishes loading', view: view.id })
      const found = await tab.evaluate((names) => window.__look.run(names ?? window.__look.names), rules ?? null)
      for (const [rule, list] of Object.entries(found)) for (const one of list) mine.push({ page, rule, ...one, view: view.id })
      if (view.mode === 'light' && wanted('english')) {
        furniture[`${page}|${view.size}|${view.lang}`] = await tab.evaluate(() => window.__look.furniture())
        words[`${page}|${view.size}|${view.lang}`] = await tab.evaluate(() => window.__look.words())
      }
      if (cold && wanted('shift')) {
        const moved = await tab.evaluate(() => window.__shift)
        if (moved.total > 0.02) mine.push({ page, rule: 'shift', place: moved.from || 'the page', size: `moves by ${moved.total.toFixed(3)} of the screen`, view: view.id })
      }
      if (pictures) await tab.screenshot({ path: join(pictures, `${fileName(page)}--${view.id}.jpg`), type: 'jpeg', quality: 62, scale: 'css', animations: 'disabled' })
      hits.push(...mine)
    }
    for (const page of pages) {
      at = page
      try { await read(page) } catch {
        try { await fresh(); await read(page, true) } catch (error) {
          hits.push({ page, rule: 'errors', place: 'opening it', size: String(error.message).split('\n')[0].slice(0, 160), view: view.id })
          await fresh()
        }
      }
    }
    say(`${view.id} done`)
    await context.close()
  })
  // a site with no Vietnamese at all is told so once; one that has it is held to it on every page
  const twins = pages.flatMap((page) => [...new Set(views.map((view) => view.size))].map((size) => [`${page}|${size}|en`, `${page}|${size}|vi`])).filter(([en, vi]) => words[en] && words[vi])
  const speaks = twins.some(([en, vi]) => words[en] !== words[vi])
  if (twins.length && !speaks) say('No Vietnamese view: no page changed with ?lang=vi, so English words were not looked for.', true)
  if (wanted('english') && speaks) for (const page of pages) for (const size of new Set(views.map((view) => view.size))) {
    const key = (lang) => `${page}|${size}|${lang}`, view = `${size}-light-vi`
    if (!words[key('en')] || !words[key('vi')]) continue
    if (words[key('en')] === words[key('vi')]) { if (/[a-z]{3}/i.test(words[key('en')])) hits.push({ page, rule: 'english', place: 'the page', size: 'does not change in Vietnamese', view }) }
    else for (const one of englishLeft(furniture[key('en')], furniture[key('vi')])) hits.push({ page, rule: 'english', ...one, view })
  }
  if (pressing) {
    say('pressing')
    await pressing
    const slow = suspects.filter((one) => one.rule === 'press')
    hits.push(...suspects.filter((one) => one.rule !== 'press'))
    if (slow.length) await presses(browser, address, [...new Set(slow.map((one) => one.page))], hits, { jobs: 1, only: new Set(slow.map((one) => `${one.page}|${one.id}`)) })
  }
  return hits
}

const SAFE = 'button:not(:disabled):not([aria-pressed=true]):not([aria-selected=true]):not([aria-current]):not([type=submit]):not([type=reset]),[role=tab]:not([aria-selected=true]),summary'
const LEAVE = /delete|remove|send|pay|sign out|log out|xoá|xóa|gửi|thoát/i

/** Presses a few harmless controls on each page and times the first sign of an answer. A control met before is not pressed again. */
export async function presses(browser, address, pages, hits, { most = 3, jobs = 3, only } = {}) {
  const view = { size: 'desk', mode: 'light', lang: 'en', id: 'desk-light-en' }, tried = new Set()
  await pool(jobs, pages, async (page) => {
    const context = await contextOf(browser, view)
    let chose = false
    try {
      const tab = await context.newPage(), url = urlOf(address, page, view)
      tab.on('filechooser', () => { chose = true })
      tab.on('dialog', (dialog) => { chose = true; void dialog.dismiss() })
      const start = async () => { await tab.goto('about:blank'); await tab.goto(url, { waitUntil: 'load' }); await settle(tab) }
      await start()
      const list = await tab.evaluate(([safe]) => {
        const out = []
        document.querySelectorAll(safe).forEach((e, i) => {
          const r = e.getBoundingClientRect(), name = (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 30)
          if (r.width < 2 || r.top < 0 || r.bottom > innerHeight || e.closest('[data-look-skip],[inert],label')) return
          const classes = [...e.classList].slice(0, 2).map((c) => '.' + c).join(''), parent = e.parentElement
          out.push({ i, name, place: (parent?.classList[0] ? `${parent.tagName.toLowerCase()}.${parent.classList[0]} > ` : '') + e.tagName.toLowerCase() + classes })
        })
        return out
      }, [SAFE])
      const time = async (one) => {
        chose = false
        const element = (await tab.$$(SAFE))[one.i]
        if (!element) return 0
        await element.evaluate((e) => {
          window.__answer = null
          let from = null
          const answered = () => { if (from !== null && window.__answer === null) window.__answer = performance.now() - from }
          new MutationObserver(answered).observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true })
          for (const kind of ['hashchange', 'popstate', 'scroll', 'selectionchange']) addEventListener(kind, answered, true)
          addEventListener('focusin', (event) => { if (event.target !== e && !e.contains(event.target)) answered() }, true)
          e.addEventListener('pointerdown', () => { from = performance.now() }, { capture: true, once: true })
        })
        await element.click({ timeout: 1500, noWaitAfter: true })
        await tab.waitForFunction(() => window.__answer !== null, null, { timeout: 800, polling: 50 }).catch(() => {})
        const answer = await tab.evaluate(() => window.__answer).catch(() => 0)
        return chose ? 0 : answer
      }
      let done = 0
      for (const one of list) {
        const id = `${one.place}|${one.name}`
        if (only ? !only.has(`${page}|${id}`) : done >= most || tried.has(id) || LEAVE.test(one.name)) continue
        tried.add(id); done++
        try {
          let took = await time(one)
          await start()
          // a busy machine is slow once; a slow control is slow again
          if (took === null || took > 200) { const again = await time(one); took = again === null || took === null ? again : Math.min(took, again); await start() }
          if (took === null || took > 200) hits.push({ page, rule: 'press', place: one.place, size: `"${one.name}" ${took === null ? 'gives no answer' : `answers after ${Math.round(took)} ms`}`, view: view.id, id })
        } catch { await start() }
      }
    } catch (error) {
      hits.push({ page, rule: 'errors', place: 'pressing on it', size: String(error.message).split('\n')[0].slice(0, 160), view: view.id })
    } finally { await context.close().catch(() => {}) }
  })
}
