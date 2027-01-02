#!/usr/bin/env node
// Prove every Agency OS screen in a real browser as owner and staff at 1440x900 and 390x844,
// against the app as it is now, built with sample data. Never passes by skipping. A build is kept in ~/.cache/prove-screens-vite
// and used again only while every file and package it is made of is the same; PROVE_NO_VITE_CACHE=1 always builds.
//   node bos/bin/prove-screens.mjs --all [--json <file>] [--jobs N]
//   node bos/bin/prove-screens.mjs --changed <base> [--json <file>]
//   node bos/bin/prove-screens.mjs --only <page[,page...]> [--json <file>]
// A page that passed keeps a receipt in .out/screen-receipts, under a hash of everything it was made and read with. While not one byte of that changes, its render is
// not repeated, and the report says so (`cached`). --no-cache, or PROVE_NO_RECEIPTS=1, opens every page again.
import { execFile, execFileSync, spawnSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statfsSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { availableParallelism, homedir, setPriority, tmpdir } from 'node:os'
import { createRequire } from 'node:module'
import { dirname, extname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { findBrowser, fromPlaywright, NO_SPEECH } from '../checks/page.mjs'
import { affected } from './before-after/choose.mjs'
import { checkOpenPages, FREEZE_CSS, freeze, headlessShell } from './check-app.mjs'
import { placesIn } from './places.mjs'
import { routeOf, sampleOf } from './sample.mjs'
import { findChrome } from './verify/ui-verify/chrome.ts'
import { runCutOff } from './verify/ui-verify/cut-off.ts'
import { assertDrillOrigin, classifyOrigin } from './verify/ui-verify/dev-fuzz-guard.ts'
import { auditViewportLayout, VIEWPORT_DIMENSIONS } from './verify/ui-verify/embed-shell-matrix.ts'
import { isDestructiveLabel, runSmoke } from './verify/ui-verify/smoke.ts'

const HERE = dirname(fileURLToPath(import.meta.url))
const KIT = resolve(HERE, '../..')
const MADE = existsSync(join(KIT, '../src/pages.tsx')) && !existsSync(join(KIT, 'bos/workspace/src'))
export const APP_ROOT = MADE ? resolve(KIT, '..') : KIT

export const REQUIRED_ROLES = ['owner', 'staff']
export const REQUIRED_VIEWPORTS = [
  { name: 'desktop', width: VIEWPORT_DIMENSIONS.desktop.width, height: VIEWPORT_DIMENSIONS.desktop.height },
  { name: 'mobile', width: VIEWPORT_DIMENSIONS.mobile.width, height: VIEWPORT_DIMENSIONS.mobile.height },
]

const USAGE = [
  'usage: prove-screens.mjs (--all | --changed <base> | --only <page[,page...]>) [--json <file>] [--jobs <n>] [--no-cache]',
].join('\n')

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
}

/** Strict loopback-only guard built on Bedrock dev-fuzz-guard. Never permits any non-loopback host. */
export function assertLoopbackOnly(url, env = process.env) {
  const verdict = classifyOrigin(url, env)
  if (!verdict.allowed || verdict.kind !== 'loopback') {
    throw new Error(`prove-screens: REFUSED non-loopback host ${url}: ${verdict.reason} (kind=${verdict.kind})`)
  }
  assertDrillOrigin(url)
  return verdict
}

/** Discover every workspace page (plus any client-owned `own/<id>/block.tsx` pages in a made app). */
export function discoverPages(root = APP_ROOT, made = MADE) {
  const srcDir = join(root, made ? 'src' : 'bos/workspace/src')
  if (!existsSync(join(srcDir, 'all.tsx'))) return []
  const list = placesIn(srcDir).map((p) => ({
    id: p.id,
    en: p.en,
    vi: p.vi,
    file: p.file,
    aside: p.aside,
    own: false,
  }))
  if (made) {
    const ownDir = join(root, 'own')
    if (existsSync(ownDir)) {
      for (const entry of readdirSync(ownDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        if (!entry.isDirectory()) continue
        const blockFile = join(ownDir, entry.name, 'block.tsx')
        if (!existsSync(blockFile)) continue
        if (list.some((p) => p.id === entry.name)) continue
        list.push({ id: entry.name, en: entry.name, vi: entry.name, file: `../own/${entry.name}/block.tsx`, aside: false, own: true })
      }
    }
  }
  return list
}

function gitChangedFiles(root, base, made) {
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 16 << 20 }).trimEnd()
  const ref = git('rev-parse', '--verify', '--end-of-options', `${base}^{commit}`)
  const tracked = git('diff', '--relative', '--name-only', '--no-renames', '-z', ref, '--', '.')
  const added = git('ls-files', '-z', '--others', '--exclude-standard', '--', '.')
  return (tracked + added)
    .split('\0')
    .filter(Boolean)
    .filter((file) => made || /^(bos\/(workspace\/|src\/|kit\.css|vite\.mjs|package\.json)|ui\/|showroom\/|connect\/|loop\/|shelf\/|package(-lock)?\.json)/.test(file))
    .filter((file) => !/(^|\/)(test|node_modules|dist)\//.test(file))
    .map((file) => (!made ? file.replace(/^bos\/workspace\//, '') : file))
}

/** Select the pages to prove for `--all`, `--only`, or `--changed <base>`. */
export function selectPages({ mode, only, changedBase, allPages, root = APP_ROOT, made = MADE, changedFiles }) {
  if (!allPages.length) {
    throw new Error('Zero pages found in workspace (refusing to pass by skipping)')
  }
  const byId = new Map(allPages.map((p) => [p.id, p]))
  if (mode === 'all') {
    return { pages: [...allPages], shared: null }
  }
  if (mode === 'only') {
    const names = [...new Set(String(only || '').split(',').map((s) => s.trim()).filter(Boolean))]
    if (!names.length) throw new Error('--only requires at least one page id')
    const out = []
    for (const name of names) {
      const match = byId.get(name) ?? allPages.find((p) => [p.id, p.en, p.vi].some((s) => s.toLowerCase() === name.toLowerCase()))
      if (!match) throw new Error(`Unknown page "${name}". Known ids: ${allPages.map((p) => p.id).slice(0, 12).join(', ')}...`)
      out.push(match)
    }
    return { pages: out, shared: null }
  }
  if (mode === 'changed') {
    if (!changedBase) throw new Error('--changed requires a git base ref (e.g. --changed origin/main)')
    const files = changedFiles ?? gitChangedFiles(root, changedBase, made)
    // Nothing a screen is made from changed. Skipping proves nothing, so open Home.
    if (!files.length && byId.has('home')) return { pages: [byId.get('home')], shared: 'no screen changed: Home, so that something is looked at' }
    const srcDir = join(root, made ? 'src' : 'bos/workspace/src')
    const bankLike = allPages.filter((p) => !p.own).map((p) => ({ place: p.id, file: p.file }))
    const res = affected(bankLike, files, srcDir)
    const chosen = new Set(res.pages)
    if (made) {
      for (const file of files) {
        const m = /^own\/([^/]+)\//.exec(file)
        if (m && byId.has(m[1])) chosen.add(m[1])
      }
    }
    const pages = allPages.filter((p) => chosen.has(p.id))
    return { pages, shared: res.shared ?? null }
  }
  throw new Error(USAGE)
}

/** Verify no page or (role, viewport) cell was silently skipped. */
export function verifyReceiptCompleteness(expectedPageIds, pageReceipts, roles = REQUIRED_ROLES, viewports = REQUIRED_VIEWPORTS) {
  const missingPages = []
  const missingViews = []
  if (!expectedPageIds.length) {
    return {
      ok: false,
      expected: 0,
      visited: 0,
      missingPages: ['(zero pages expected)'],
      missingViews: [],
      reason: 'Zero pages found to check (never pass by skipping)',
    }
  }
  const byId = new Map(pageReceipts.map((r) => [r.id, r]))
  let visitedPages = 0
  for (const id of expectedPageIds) {
    const rec = byId.get(id)
    if (!rec || rec.visited !== true) {
      missingPages.push(id)
      continue
    }
    visitedPages += 1
    for (const role of roles) {
      for (const vp of viewports) {
        const vpLabel = `${vp.width}x${vp.height}`
        const view = (rec.views ?? []).find((v) => v.role === role && v.viewport === vpLabel)
        if (!view || view.visited !== true) {
          missingViews.push(`${id} [${role} ${vpLabel}]`)
        }
      }
    }
  }
  const ok = missingPages.length === 0 && missingViews.length === 0
  return {
    ok,
    expected: expectedPageIds.length,
    visited: visitedPages,
    missingPages,
    missingViews,
    ...(ok ? {} : { reason: `Incomplete run: ${missingPages.length} missing page(s), ${missingViews.length} missing view(s)` }),
  }
}

function cachedChromiumCandidates(env = process.env) {
  const out = []
  const cacheRoot = join(env.HOME || homedir(), '.cache')
  if (existsSync(cacheRoot)) {
    for (const entry of readdirSync(cacheRoot, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const bin = join(cacheRoot, entry.name, 'temp', 'chromium')
      const lib = join(cacheRoot, entry.name, 'temp', 'lib')
      if (existsSync(bin)) out.push({ executablePath: bin, libDir: existsSync(lib) ? lib : null })
    }
  }
  return out
}

/** The least free shared memory Chromium gets to use; under it (Docker gives 64 MB) its pages crash, and it keeps to /tmp instead. */
const SHM_LEAST = 512 * 2 ** 20
/** The bytes free in shared memory; none where there is no such folder. */
export function shmFree(folder = '/dev/shm') {
  try { const { bavail, bsize } = statfsSync(folder); return bavail * bsize } catch { return 0 }
}
/** How Chromium is started for this much of it. Playwright says --disable-dev-shm-usage by itself, so using the memory means taking that out. */
export const shmLaunch = (free = shmFree()) => (free >= SHM_LEAST ? { args: [], ignoreDefaultArgs: ['--disable-dev-shm-usage'] } : { args: ['--disable-dev-shm-usage'] })

/** Launch a real Chromium browser. Reuses Bedrock's findChrome first; fails hard if no browser starts. */
export async function launchBrowser(env = process.env) {
  const { chromium } = await import('playwright-core').catch(() => {
    throw new Error('playwright-core is not installed (cannot run browser proof)')
  })
  const home = env.HOME || homedir()
  const candidates = []
  const explicit = env.CHROME_PATH || env.CHROME || env.AGENT_BROWSER_EXECUTABLE_PATH
  if (explicit) candidates.push({ executablePath: explicit, libDir: env.CHROMIUM_LIBS || null })
  // The headless shell first: the same engine, started far quicker. A browser somebody named still wins, and every other one is tried after it.
  const shell = explicit || env.BEDROCK_CHROMIUM || env.NO_BROWSER_FALLBACK ? undefined : headlessShell({ ...env, HOME: home })
  if (shell) candidates.push({ executablePath: shell, libDir: null })
  try {
    const found = explicit && env.NO_BROWSER_FALLBACK ? null : findChrome(env, home)
    if (found && !candidates.some((c) => c.executablePath === found)) {
      candidates.push({ executablePath: found, libDir: env.CHROMIUM_LIBS || null })
    }
  } catch {
    // findChrome throws when none of its default paths exist; try cached/playwright fallbacks next.
  }
  if (!env.NO_BROWSER_FALLBACK) {
    for (const cand of cachedChromiumCandidates(env)) {
      if (!candidates.some((c) => c.executablePath === cand.executablePath)) candidates.push(cand)
    }
    // The app's own playwright-core may be newer than the browser that is here, and then does not find it by itself.
    try { const full = findBrowser(env); if (!candidates.some((c) => c.executablePath === full)) candidates.push({ executablePath: full, libDir: null }) } catch { /* none is installed; the last ones below */ }
    const brought = fromPlaywright()
    if (brought && !candidates.some((c) => c.executablePath === brought)) candidates.push({ executablePath: brought, libDir: null })
    candidates.push({ executablePath: undefined, libDir: null })
  }
  const errors = [], shm = shmLaunch()
  // Sharing Chromium must retain Bedrock's raster and navigation settings.
  const pressFlags = env.PROVE_PRESS === 'on' && !env.PROVE_PRESS_BIN && existsSync(join(HERE, 'verify/ui-verify/press/clock.ts'))
    ? (await import('./verify/ui-verify/press/clock.ts')).PRESS_FLAGS : []
  if (env.CHROME_WS_ENDPOINT && !env.NO_BROWSER_FALLBACK && pressFlags.length === 0) {
    try {
      const browser = await chromium.connect(env.CHROME_WS_ENDPOINT)
      return {
        browser,
        executablePath: env.CHROME_WS_EXECUTABLE || explicit || shell || fromPlaywright() || chromium.executablePath(),
        libraryPath: env.LD_LIBRARY_PATH,
      }
    } catch (err) {
      errors.push(`ws(${env.CHROME_WS_ENDPOINT}): ${String(err?.message ?? err).split('\n')[0]}`)
    }
  }
  for (const cand of candidates) {
    const launchEnv = { ...env }
    if (cand.libDir) {
      launchEnv.LD_LIBRARY_PATH = [cand.libDir, launchEnv.LD_LIBRARY_PATH].filter(Boolean).join(':')
    }
    try {
      const browser = await chromium.launch({
        ...(cand.executablePath ? { executablePath: cand.executablePath } : {}),
        env: launchEnv,
        ...shm,
        args: ['--no-sandbox', '--disable-gpu', NO_SPEECH, ...shm.args, ...pressFlags],
      })
      return { browser, executablePath: cand.executablePath ?? chromium.executablePath(), libraryPath: launchEnv.LD_LIBRARY_PATH }
    } catch (err) {
      errors.push(`${cand.executablePath ?? 'playwright-default'}: ${String(err?.message ?? err).split('\n')[0]}`)
    }
  }
  throw new Error(`No working browser could be launched (refusing to skip): ${errors.join(' | ')}`)
}

/**
 * Which files of the build each page is made of, from the bundle's own graph. A page's closure is everything the app reaches from its start, except what only another
 * page brings: the one step left out is the menu row that opens that other page (`late(() => import(...))` in `all.tsx`, or in the module's own row file). Anything else
 * that leads to another page keeps it in. Styles and every other file that is no script count for every page, as the app fetches them all while it stands idle.
 */
export function closuresOf(bundle, moduleOf, pages, srcDir) {
  const chunks = Object.values(bundle).filter((one) => one.type === 'chunk'), shared = Object.values(bundle).filter((one) => one.type !== 'chunk').map((one) => one.fileName)
  const files = new Map(pages.map((page) => [page.id, resolve(srcDir, page.file)])), pageFiles = new Set(files.values())
  const rows = new Set([join(srcDir, 'all.tsx'), ...(moduleOf(join(srcDir, 'pages.tsx'))?.importedIds ?? [])])
  /** Is this step only the menu row of another page? A row file that names the page twice uses it for something else too. */
  const onlyItsRow = (from, to) => {
    if (!rows.has(from) || !pageFiles.has(to) || !existsSync(from)) return false
    const spec = relative(dirname(from), to), named = readFileSync(from, 'utf8').split(`'./${spec}'`).length - 1
    return named === 1 && readFileSync(from, 'utf8').includes(`page: late(() => import('./${spec}')`)
  }
  const starts = chunks.filter((one) => one.isEntry).flatMap((one) => one.facadeModuleId ? [one.facadeModuleId] : one.moduleIds)
  const out = {}
  for (const [id, file] of files) {
    const reached = new Set(starts), queue = [...starts]
    while (queue.length) {
      const at = queue.pop(), one = moduleOf(at)
      if (!one) continue
      const next = [...one.importedIds, ...one.dynamicallyImportedIds.filter((to) => to === file || !onlyItsRow(at, to))]
      for (const to of next) if (!reached.has(to)) { reached.add(to); queue.push(to) }
    }
    if (!reached.has(file)) continue // No receipt for a page the graph cannot follow: it is opened every time.
    const mine = new Set(chunks.filter((one) => one.isEntry || one.moduleIds.some((each) => reached.has(each))).map((one) => one.fileName))
    for (const name of mine) for (const to of bundle[name]?.imports ?? []) mine.add(to)
    out[id] = [...mine, ...shared].sort()
  }
  return out
}

/** Build a fresh production bundle of the workspace with sample data into a temp directory. */
export async function buildFreshApp({ root = APP_ROOT, made = MADE } = {}) {
  const outDir = mkdtempSync(join(tmpdir(), 'prove-screens-build-'))
  const srcRel = made ? '/src' : '/bos/workspace/src'
  const cssImport = made ? '/src/main.css' : '/bos/bin/page.css'
  const [{ build }, { default: tailwindcss }, { default: blocks }] = await Promise.all([
    import('vite'),
    import('@tailwindcss/vite'),
    import('../vite.mjs'),
  ])

  const hasFirst = made && existsSync(join(root, 'src/first.ts'))
  const hasDress = existsSync(join(root, made ? 'src' : 'bos/workspace/src', 'dress/index.ts'))
  const hasBlock = existsSync(join(root, made ? 'src' : 'bos/workspace/src', 'own/block.ts'))
  const hasArrival = existsSync(join(root, made ? 'src' : 'bos/workspace/src', 'base/arrival.ts'))
  const connectImport = !made && existsSync(join(root, 'bos/workspace/connect/pretend.ts'))
    ? `const connectMod = await import('/bos/workspace/connect/pretend.ts'); Object.assign(box.source, connectMod.pretendConnect(box));`
    : ''

  const entryCode = `
import '${cssImport}'
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { Workspace, memorySource, openWorkspace } from '${srcRel}/index.ts'
import { shop } from '${srcRel}/sample/shop/open.ts'
import { agency } from '${srcRel}/sample/agency/open.ts'
${hasFirst ? `import { first as appFirst } from '/src/first.ts'` : ''}
${hasDress ? `import { closeDress } from '${srcRel}/dress/index.ts'` : ''}
${hasBlock ? `import { isOn } from '${srcRel}/own/block.ts'` : ''}
${hasArrival ? `import { arrival } from '${srcRel}/base/arrival.ts'` : ''}

const q = new URLSearchParams(location.search)
// prove.html runs against a frozen local build: a chunk import error is a real crash, not a rolling deploy.
globalThis.__proveNoLateRetry = true
const sampleKind = q.get('sample') || 'shop'
const role = q.get('role') || 'owner'
const initialPage = (q.get('page') || location.hash.slice(2).split('/')[0] || 'home').trim()
const lang = q.get('lang') === 'vi' ? 'vi' : 'en'
const mode = q.get('mode') === 'dark' ? 'dark' : 'light'

function enablePlace(places, id) {
  const list = Array.isArray(places) ? [...places] : []
  const named = list.some((p) => !/^[-+]/.test(p))
  if (named) return list.includes(id) ? list : [...list, id]
  return [...list.filter((p) => p !== '-' + id && p !== '+' + id), '+' + id]
}

async function boot() {
  let data
  if (sampleKind === 'agency') {
    data = agency({ lang, mode }, '')
  } ${hasFirst ? `else if (sampleKind === 'first') {
    data = await appFirst()
  }` : ''} else {
    data = await shop({ house: { lang, mode }, pictures: '' })
  }
  // Keep the seed out of the mutable workspace. Clicks get a fresh box without
  // having to load the JS bundle and rebuild the sample in another document.
  const seed = structuredClone(data)
  let dispose = await mount(data, initialPage)
  // The presser waits for aria-busy. The load event alone can precede the
  // sample, the first React commit and the requested page's lazy imports.
  const host = document.getElementById('root')
  const waitMounted = async () => {
    while (!host.childElementCount || ((host.querySelector('[data-outline]') ${hasArrival ? "|| arrival() !== 'here'" : ''}) && !host.querySelector('[data-scene="offline"]'))) {
      await new Promise(requestAnimationFrame)
    }
  }
  await waitMounted()
  host.removeAttribute('aria-busy')
  window.__proveCleanUi = () => {
    // Only reset non-DOM-destructive shell state while React stays mounted (removing body children while mounted breaks React portals).
    ${hasDress ? 'closeDress()' : ''}
    localStorage.clear()
    sessionStorage.clear()
    window.scrollTo(0, 0)
  }
  window.__proveReset = async (pageId, route) => {
    host.setAttribute('aria-busy', 'true')
    dispose()
    window.__proveCleanUi()
    // The page stays, so what the app keeps outside its parts stays too: the panel beside Home would lie over every press after its own.
    for (const child of [...document.body.children]) {
      if (child !== host && child.tagName !== 'SCRIPT') child.remove()
    }
    q.set('page', pageId)
    history.replaceState(null, '', '?' + q + '#/' + route)
    dispose = await mount(structuredClone(seed), pageId)
    await waitMounted()
    host.removeAttribute('aria-busy')
  }
  window.__proveReady = true
}

let cachedPretend = null
function loadPretend() {
  if (cachedPretend) return cachedPretend
  cachedPretend = Promise.all([
    import('${srcRel}/watch/pretend.ts'),
    import('${srcRel}/agents/pretend.ts'),
    import('${srcRel}/apps/pretend.ts'),
    sampleKind === 'shop' ? Promise.all([
      import('${srcRel}/masks/pretend.ts'),
      import('${srcRel}/chat/pretend.ts'),
      import('${srcRel}/bank/pretend.ts'),
      import('${srcRel}/logins/pretend.ts'),
    ]) : Promise.resolve(null),
    sampleKind === 'agency' ? import('${srcRel}/sample/agency/accounts.ts') : Promise.resolve(null),
  ])
  return cachedPretend
}

async function mount(data, initialPage) {
  const house = data.house[0]
  house.lang = lang
  house.mode = mode
  house.places = enablePlace(house.places, initialPage)
  if (!Array.isArray(data.person)) data.person = []
  const owner = data.person.find((p) => p.access === 'owner' && !p.agent)
  if (owner) owner.toured = 1
  if (role === 'staff') {
    let staff = data.person.find((p) => p.access !== 'owner' && !p.agent && (!p.roles || p.roles.length === 0))
      || data.person.find((p) => p.access !== 'owner' && !p.agent)
    if (!staff) {
      staff = { id: 'prove-staff', name: 'Sam Staff', role: 'Staff', access: 'member', presence: 'here', toured: 1 }
      data.person = [...data.person, staff]
    }
    staff.toured = 1
    if (staff.roles && staff.roles.length > 0) staff = { ...staff, roles: undefined }
    data.person = data.person.map((p) => (p.id === staff.id ? staff : p))
    house.me = staff.id
  } else if (owner) {
    house.me = owner.id
  }
  document.documentElement.lang = lang
  const [box, [watchMod, agentsMod, appsMod, shopMods, agencyAccountsMod]] = await Promise.all([
    openWorkspace(memorySource(), () => data, { demo: true }),
    loadPretend(),
  ])
  Object.assign(box.source, watchMod.pretendWatch(box), agentsMod.pretendKeys(box), appsMod.pretendApps(box))
  ${connectImport}
  if (shopMods) {
    const [masksMod, chatMod, bankMod, loginsMod] = shopMods
    Object.assign(box.source, masksMod.pretendMasks(box), chatMod.pretendChats(box), bankMod.pretendFeeds(box), loginsMod.pretendLogins(box, { pay: false }))
  }
  if (agencyAccountsMod) {
    const { sampleCosts } = agencyAccountsMod
    const away = async () => { throw new Error('Browser offline') }
    box.source.accounts = {
      desk: async () => ({ online: false, costs: sampleCosts(box.all('accounts'), Date.now()) }),
      open: away, frame: away, close: away, decide: away,
    }
  }
  box.source.reach = async () => { throw new Error('Offline in prove-screens') }
  let mutated = false
  let opening = false
  const unsub = typeof box.heed === 'function'
    ? box.heed(() => { if (!opening) mutated = true }, true)
    : box.subscribe(() => { if (!opening) mutated = true })
  window.__proveArrival = () => ${hasArrival ? 'arrival()' : "'here'"}
  window.__proveDirty = () => mutated
    || document.cookie.length > 0
    || localStorage.length > 0
    || sessionStorage.length > 0
    || Boolean(document.querySelector('dialog[open],[role="dialog"],[data-slot="dialog-overlay"],[data-base-ui-inert],.ws-beside'))
  window.__proveOpen = (pageId, route) => {
    const current = box.one('house', 'house')
    if (current ${hasBlock ? '&& !isOn(current, pageId)' : ''}) {
      opening = true
      try { box.quietly(() => box.patch('house', 'house', { places: enablePlace(current.places, pageId) })) } finally { opening = false }
    }
    const targetHash = '#/' + route
    if (location.hash === targetHash) return
    return new Promise((done) => {
      let finished = false
      const finish = () => { if (finished) return; finished = true; done() }
      window.addEventListener('hashchange', () => requestAnimationFrame(finish), { once: true })
      location.hash = targetHash
      setTimeout(finish, 1000)
    })
  }
  const root = createRoot(document.getElementById('root'))
  root.render(createElement(Workspace, { box }))
  return () => { unsub(); root.unmount(); box.dispose() }
}
boot().catch((err) => {
  window.__proveBootError = String(err?.message ?? err)
  console.error('prove-screens boot failed:', err)
  throw err
})
`

  const htmlFile = join(root, 'prove.html')
  const entryFile = join(root, '__prove_screens_entry__.js')
  const htmlCode = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><title>Prove Screens</title></head><body><div id="root" aria-busy="true" style="min-height:1px"></div><script type="module" src="/__prove_screens_entry__.js"></script></body></html>\n'

  const distDir = join(outDir, 'dist')
  try {
    await build({
      root,
      configFile: false,
      envFile: false,
      // A made app's own files are part of it: its logo is public/logo.svg. The kit itself has none.
      publicDir: made ? join(root, 'public') : false,
      logLevel: 'error',
      define: { SHOP_PICTURES: '""', COMMON_PICTURES: '""', AGENCY_MEDIA: '""', VERSION_PICTURES: '""' },
      plugins: [
        tailwindcss(),
        blocks({ icons: 'first' }),
        {
          name: 'prove-screens-entry',
          resolveId(id) {
            if (id === htmlFile || id === '/prove.html') return htmlFile
            if (id === '/__prove_screens_entry__.js' || id === entryFile) return entryFile
            return null
          },
          load(id) {
            if (id === htmlFile) return htmlCode
            if (id === entryFile) return entryCode
            return null
          },
          writeBundle(_, bundle) {
            const srcDir = join(root, made ? 'src' : 'bos/workspace/src')
            const pages = closuresOf(bundle, (id) => this.getModuleInfo(id), discoverPages(root, made), srcDir)
            // Any page may show one of the app's own files, so a change to one ends every page's receipt.
            const own = made && existsSync(join(root, 'public')) ? readdirSync(join(root, 'public'), { recursive: true, withFileTypes: true }).filter((one) => one.isFile()).map((one) => relative(join(root, 'public'), join(one.parentPath, one.name))) : []
            for (const files of Object.values(pages)) files.push(...own)
            writeFileSync(join(distDir, 'package.json'), '{"type":"module"}\n') // For the DOM tier, which has Node read these scripts.
            writeFileSync(join(distDir, 'page-closures.json'), `${JSON.stringify({ pages }, null, 1)}\n`)
          },
        },
      ],
      build: {
        outDir: distDir,
        emptyOutDir: true,
        cssCodeSplit: false,
        minify: false,
        reportCompressedSize: false,
        chunkSizeWarningLimit: 8192,
        rolldownOptions: {
          input: htmlFile,
          // Named by what is in them and not by their bytes: a name that changes with the bytes is written in the files that fetch it, and one edited page would change them all.
          // Keep codeSplitting groups active (setting `output` bypasses vite.mjs's default groups) so prove.html does not explode into ~1,650 micro-chunks + 331 CSS files,
          // while preserving every lazy page's own `assets/<page>.js` chunk for per-page receipt invalidation.
          output: {
            entryFileNames: 'assets/[name].js',
            chunkFileNames: 'assets/[name].js',
            assetFileNames: 'assets/[name][extname]',
            codeSplitting: {
              groups: [
                { name: (id, ctx) => { const info = ctx.getModuleInfo(id); return !info || info.isEntry || info.importers.some((one) => one.endsWith('.html')) ? null : 'first' }, tags: ['$initial'], priority: 2 },
                { name: 'shared', test: (id) => !id.includes('/node_modules/') && /\.[jt]sx?$/.test(id), minShareCount: 4, priority: 1 },
              ],
            },
          },
        },
      },
    })
  } catch (err) {
    rmSync(outDir, { recursive: true, force: true })
    throw err
  }
  if (!existsSync(join(distDir, 'prove.html'))) {
    const found = findHtmlIn(distDir)
    if (!found) {
      rmSync(outDir, { recursive: true, force: true })
      throw new Error('prove-screens build produced no HTML entry')
    }
    writeFileSync(join(distDir, 'prove.html'), readFileSync(found))
  }
  return {
    distDir,
    cleanup: () => rmSync(outDir, { recursive: true, force: true }),
  }
}

const notSource = new Set(['node_modules', '.git']), notSourceAtTop = new Set(['dist', 'dist-server', 'data', '.out', '.follow', '.os-kit-new'])
/** A module import/export path in a script that leads up and out of its own folder. */
const UPWARD = /(?:from|import)\s*\(?\s*['"]((?:\.\.\/)+[^'"\n]+)['"]/g, SCRIPT = /\.(?:[cm]?[jt]sx?|css)$/, TEST_PATH = /(?:^|\/)test\/|\.(?:test|spec)\.[cm]?[jt]sx?$/
/**
 * What a build is made of, as one hash: every file under the app, the packages that are installed, and what of the machine a build asks.
 * Where the app lies is not in it: a build says the same from any folder. Null when that cannot be said for certain, and then nothing is kept.
 */
export function buildKey({ root = APP_ROOT, made = MADE, env = process.env } = {}) {
  // npm's own list of what it installed: the lock file alone does not say that it was followed.
  const installed = join(root, 'node_modules/.package-lock.json')
  if (!existsSync(installed)) return null
  const hash = createHash('sha256'), add = (name, bytes) => hash.update(`${name}\0${bytes.length}\0`).update(bytes)
  const settings = Object.entries(env).filter(([name]) => /^(VITE_|NODE_ENV$|BROWSERSLIST)/.test(name)).sort(([a], [b]) => (a < b ? -1 : 1))
  add('how', Buffer.from(JSON.stringify([process.version, process.platform, process.arch, made, settings])))
  add('installed', readFileSync(installed))
  // A package beside the app that a file of it brings in is built in with it, so the whole of that package counts.
  const beside = new Set(), top = resolve(root)
  const walk = (folder, inside, from = root) => {
    for (const one of readdirSync(folder, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (notSource.has(one.name) || (!inside && from === root && notSourceAtTop.has(one.name))) continue
      const name = inside + one.name, path = join(folder, one.name)
      if (one.isDirectory()) { if (!walk(path, `${name}/`, from)) return false }
      else if (one.isFile()) {
        const bytes = readFileSync(path)
        add(name, bytes)
        if (!SCRIPT.test(one.name) || TEST_PATH.test(name)) continue
        for (const [, to] of bytes.toString('latin1').matchAll(UPWARD)) {
          const at = resolve(folder, to.split('?')[0])
          if (at === top || at.startsWith(`${top}/`) || !at.startsWith(`${dirname(top)}/`) || !existsSync(at)) continue
          beside.add(relative(dirname(top), at).split('/')[0])
        }
      }
      // A link may lead out of the app, to files nobody here looks at.
      else if (one.isSymbolicLink()) return false
    }
    return true
  }
  if (!walk(root, '')) return null
  for (const name of beside) { const at = join(dirname(top), name); add(`beside ${name}`, Buffer.alloc(0)); if (!(statSync(at).isDirectory() ? walk(at, `../${name}/`, at) : (add(name, readFileSync(at)), true))) return null }
  return hash.digest('hex')
}

const KEPT = 4, IN_USE_MS = 2 * 3_600_000
/** The build kept under this key, or a new one, kept for the next run. `build` answers `{ distDir, cleanup }`, and so does this. */
export function keptBuild({ key, build, folder }) {
  const now = key(), kept = now && join(folder, now)
  if (kept && existsSync(join(kept, 'prove.html'))) {
    // Used just now: the tidying below leaves it alone.
    try { utimesSync(kept, new Date(), new Date()) } catch { /* another person's folder: it is still the same build */ }
    return { distDir: kept, cached: true, cleanup() {} }
  }
  const built = build()
  // A file that changed while it was built may be in the build or not.
  if (!kept || key() !== now) return { ...built, cached: false }
  const mine = join(folder, `.${now}-${randomUUID()}`)
  try {
    mkdirSync(folder, { recursive: true })
    cpSync(built.distDir, mine, { recursive: true })
    // Named into place whole; when another run was first, its build is the same one.
    renameSync(mine, kept)
    const old = readdirSync(folder).map((name) => ({ path: join(folder, name), at: statSync(join(folder, name)).mtimeMs })).sort((a, b) => b.at - a.at).slice(KEPT)
    for (const one of old) if (Date.now() - one.at > IN_USE_MS) rmSync(one.path, { recursive: true, force: true })
  } catch { rmSync(mine, { recursive: true, force: true }) }
  return { ...built, cached: false }
}

/** The app built, or the same build from an earlier run when nothing it is made of has changed (`PROVE_NO_VITE_CACHE=1` always builds). */
export function buildInItsOwnProcess({ root = APP_ROOT, made = MADE, env: given = process.env } = {}) {
  // A test build, whoever starts it. A live one leaves out what React and Base UI warn of, so a walk by hand or in a client's own checks was
  // clean on a page the full run of main found a fault on.
  const env = { NODE_ENV: 'test', ...given }
  const build = () => buildApart({ root, made, env })
  if (env.PROVE_NO_VITE_CACHE === '1') return { ...build(), cached: false }
  return keptBuild({ key: () => buildKey({ root, made, env }), build, folder: join(env.XDG_CACHE_HOME || join(env.HOME || homedir(), '.cache'), 'prove-screens-vite') })
}

/** Async variant so proveScreens can launch Chromium and run `--check-opens` while Vite builds in a child process. */
async function buildInItsOwnProcessAsync({ root = APP_ROOT, made = MADE, env: given = process.env } = {}) {
  const env = { NODE_ENV: 'test', ...given }
  const folder = join(env.XDG_CACHE_HOME || join(env.HOME || homedir(), '.cache'), 'prove-screens-vite')
  const now = env.PROVE_NO_VITE_CACHE === '1' ? null : buildKey({ root, made, env })
  const kept = now && join(folder, now)
  if (kept && existsSync(join(kept, 'prove.html'))) {
    try { utimesSync(kept, new Date(), new Date()) } catch { /* another person's folder: it is still the same build */ }
    return { distDir: kept, cached: true, cleanup() {} }
  }
  const work = `const { buildFreshApp } = await import(${JSON.stringify(import.meta.url)}); console.log('\\n' + (await buildFreshApp(${JSON.stringify({ root, made })})).distDir)`
  const run = await ran(process.execPath, ['--no-warnings', '--input-type=module', '-e', work], { cwd: root, env, maxBuffer: 64 << 20 })
  if (run.status !== 0) throw new Error(`prove-screens could not build the app: ${(run.stderr || `exit ${run.status}`).trim()}`)
  const distDir = run.stdout.trim().split('\n').at(-1)
  const built = { distDir, cleanup: () => rmSync(dirname(distDir), { recursive: true, force: true }) }
  if (!kept || buildKey({ root, made, env }) !== now) return { ...built, cached: false }
  const mine = join(folder, `.${now}-${randomUUID()}`)
  try {
    mkdirSync(folder, { recursive: true })
    cpSync(built.distDir, mine, { recursive: true })
    renameSync(mine, kept)
    const old = readdirSync(folder).map((name) => ({ path: join(folder, name), at: statSync(join(folder, name)).mtimeMs })).sort((a, b) => b.at - a.at).slice(KEPT)
    for (const one of old) if (Date.now() - one.at > IN_USE_MS) rmSync(one.path, { recursive: true, force: true })
  } catch { rmSync(mine, { recursive: true, force: true }) }
  return { ...built, cached: false }
}

/** A build in a process that ends: building takes 2 GB, and a process that builds keeps it for as long as it opens pages. */
function buildApart({ root, made, env }) {
  const work = `const { buildFreshApp } = await import(${JSON.stringify(import.meta.url)}); console.log('\\n' + (await buildFreshApp(${JSON.stringify({ root, made })})).distDir)`
  const run = spawnSync(process.execPath, ['--no-warnings', '--input-type=module', '-e', work], { cwd: root, env, encoding: 'utf8', maxBuffer: 64 << 20 })
  if (run.status !== 0) throw new Error(`prove-screens could not build the app: ${(run.stderr || run.error?.message || `ended by ${run.signal}`).trim()}`)
  const distDir = run.stdout.trim().split('\n').at(-1)
  return { distDir, cleanup: () => rmSync(dirname(distDir), { recursive: true, force: true }) }
}

const sha = (...parts) => { const all = createHash('sha256'); for (const part of parts) all.update(typeof part === 'string' || Buffer.isBuffer(part) ? part : JSON.stringify(part)).update('\0'); return all.digest('hex') }
const filesUnder = (at) => (statSync(at).isDirectory() ? readdirSync(at, { withFileTypes: true }).filter((one) => one.name !== 'node_modules' && !/\.test\.\w+$/.test(one.name)).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((one) => filesUnder(join(at, one.name))) : [at])
/** Every file that decides what is looked for and how. */
const HARNESS = ['prove-screens.mjs', 'check-app.mjs', 'sample.mjs', 'places.mjs', 'press-parts.mjs', 'before-after/choose.mjs', 'verify/ui-verify', '../checks/page.mjs']
export function harnessHash(here = HERE) {
  return sha(...HARNESS.flatMap((one) => filesUnder(join(here, one))).flatMap((file) => [relative(here, file), readFileSync(file)]))
}
/** What the machine draws with, besides the browser: its fonts. Memoized per process since system fonts do not change mid-run. */
let cachedFontsHash
function fontsHash() {
  if (cachedFontsHash !== undefined) return cachedFontsHash
  const said = spawnSync('fc-list', [], { encoding: 'utf8', timeout: 20_000 })
  cachedFontsHash = said.status === 0 ? sha(said.stdout.split('\n').sort().join('\n')) : `${process.platform} ${process.arch}, no font list`
  return cachedFontsHash
}

/**
 * The receipts of the pages that passed. A page's render is left out only when its receipt was written under the very same key: every byte of its own scripts, of all
 * styles and other files, of this harness and of what it checks with, the browser and its version, the fonts, the sizes, roles and presses, and the day (the samples are
 * made for today). What cannot be read or does not fit is no receipt, and the page is opened. Only a clean, complete page gets one.
 */
export function openReceipts({ distDir, folder, browserVersion, executablePath, roles, viewports, maxClicks, harness = harnessHash(), day = new Date() }) {
  let closures
  try { closures = JSON.parse(readFileSync(join(distDir, 'page-closures.json'), 'utf8')).pages } catch { closures = {} }
  const bytes = new Map(), hashOf = (name) => { if (!bytes.has(name)) bytes.set(name, sha(readFileSync(join(distDir, name)))); return bytes.get(name) }
  const base = sha({ harness, browserVersion, executablePath, roles, viewports, maxClicks, fonts: fontsHash(), day: [day.getFullYear(), day.getMonth(), day.getDate()], zone: Intl.DateTimeFormat().resolvedOptions(), lang: [process.env.LANG ?? '', process.env.LC_ALL ?? ''],
    playwright: createRequire(import.meta.url)('playwright-core/package.json').version })
  const html = existsSync(join(distDir, 'prove.html')) ? ['prove.html'] : []
  const keys = {}
  for (const [id, files] of Object.entries(closures)) try { keys[id] = sha(base, id, [...new Set([...files, ...html])].map((name) => [name, hashOf(name)])) } catch { /* a file it names is gone: no key, so it is opened */ }
  const at = (id) => join(folder, `${encodeURIComponent(id)}.json`)
  const write = (path, value) => { const draft = `${path}.${process.pid}.tmp`; writeFileSync(draft, `${JSON.stringify(value, null, 1)}\n`); renameSync(draft, path) }
  return {
    keys,
    /** The page as it was read when nothing was different, or nothing. */
    read(id, asked) {
      let kept
      try { kept = JSON.parse(readFileSync(at(id), 'utf8')) } catch { return undefined }
      const page = kept?.page, through = kept?.through
      if (!keys[id] || kept.key !== keys[id] || page?.id !== id || page.ok !== true || page.visited !== true || page.findings?.length !== 0) return undefined
      if (page.sample !== asked.sample || kept.route !== asked.route) return undefined
      if (!through || Object.entries(through).some(([other, key]) => !key || keys[other] !== key)) return undefined
      if (!verifyReceiptCompleteness([id], [page], roles, viewports).ok || page.views.some((view) => view.ok !== true)) return undefined
      return { ...page, cached: kept.at }
    },
    /** `went`: the other pages its presses led to. What they are made of counts for this one too. */
    write(page, { route, went }) {
      if (!keys[page.id] || !page.ok || [...went].some((other) => !keys[other])) return false
      mkdirSync(folder, { recursive: true })
      if (!existsSync(join(folder, '.gitignore'))) writeFileSync(join(folder, '.gitignore'), '*\n')
      write(at(page.id), { key: keys[page.id], route, through: Object.fromEntries([...went].map((other) => [other, keys[other]])), at: new Date().toISOString(), page })
      return true
    },
    /** Which files each page is made of, and their hashes: why a page was opened again can be read from it. */
    writeClosures() {
      mkdirSync(folder, { recursive: true })
      if (!existsSync(join(folder, '.gitignore'))) writeFileSync(join(folder, '.gitignore'), '*\n')
      write(join(folder, 'page-closures.json'), { base, browser: browserVersion, harness, files: Object.fromEntries([...bytes].sort(([a], [b]) => (a < b ? -1 : 1))), pages: Object.fromEntries(Object.entries(closures).map(([id, files]) => [id, { key: keys[id] ?? null, files }])) })
    },
  }
}

function findHtmlIn(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      const inner = findHtmlIn(full)
      if (inner) return inner
    } else if (entry.name.endsWith('.html')) {
      return full
    }
  }
  return null
}

/** Serve a freshly built static folder on 127.0.0.1 only (loopback), caching immutable assets in memory. */
export async function serveStaticLoopback(distDir, entry = 'prove.html') {
  const root = resolve(distDir)
  const cache = new Map()
  const readCached = (pathname) => {
    const hit = cache.get(pathname)
    if (hit) return hit
    let filePath = join(root, pathname === '/' ? entry : pathname.replace(/^\/+/, ''))
    if (!filePath.startsWith(root)) filePath = join(root, entry)
    if (existsSync(filePath) && statSync(filePath).isDirectory()) filePath = join(filePath, entry)
    if (!existsSync(filePath)) {
      if (extname(filePath)) {
        const miss = { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' }, body: Buffer.from('Not found') }
        cache.set(pathname, miss)
        return miss
      }
      filePath = join(root, entry)
    }
    const headers = { 'content-type': MIME[extname(filePath)] ?? 'application/octet-stream' }
    if (pathname.startsWith('/assets/')) headers['cache-control'] = 'public, max-age=3600, immutable'
    const entryVal = { status: 200, headers, body: readFileSync(filePath) }
    cache.set(pathname, entryVal)
    return entryVal
  }
  const server = createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url || '/', 'http://127.0.0.1').pathname)
    const item = readCached(pathname)
    res.writeHead(item.status, item.headers)
    res.end(item.body)
  })
  await new Promise((done, fail) => {
    server.once('error', fail)
    server.listen(0, '127.0.0.1', done)
  })
  const addr = server.address()
  const baseUrl = `http://127.0.0.1:${addr.port}`
  assertLoopbackOnly(baseUrl)
  return {
    baseUrl,
    close: () => new Promise((done) => server.close(() => done())),
  }
}

/** Deterministic seeded Fisher-Yates shuffle for bounded safe random clicks. */
function seededShuffle(items, seedText) {
  const out = [...items]
  let seed = createHash('sha256').update(seedText).digest().readUInt32BE(0) || 1
  for (let i = out.length - 1; i > 0; i--) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    const j = seed % (i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

const EXTRA_PROBE_JS = `(() => {
  const SKIP = '[data-look-skip],[data-uihub-exempt],[aria-hidden="true"],[hidden],[inert],.sr-only'
  const vis = (el) => {
    // What lies in a closed fold keeps its measures but is not on the page: the browser itself knows.
    if (!el || el.closest(SKIP) || !el.checkVisibility()) return false
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false
    const r = el.getBoundingClientRect()
    return r.width > 1 && r.height > 1
  }
  const labelOf = (el) => {
    const al = (el.getAttribute('aria-label') || '').trim()
    if (al) return al
    const t = (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim()
    if (t) return t.slice(0, 60)
    return (el.getAttribute('title') || el.tagName.toLowerCase()).trim().slice(0, 60)
  }
  const iw = window.innerWidth || document.documentElement.clientWidth || 0
  const ih = window.innerHeight || document.documentElement.clientHeight || 0
  const sw = document.documentElement.scrollWidth || 0

  // 1. Error boundary & not-here detection
  const bodyText = (document.body?.innerText || '').trim()
  const offlineNode = document.querySelector('[data-scene="offline"]')
  const notHereNode = document.querySelector('.ws-main [data-not-here], [data-not-here]')
  const notHereWhy = notHereNode ? (notHereNode.getAttribute('data-not-here') || 'gone') : null
  const isErrorBoundary = Boolean(
    offlineNode && /this page broke|trang này bị lỗi/i.test(offlineNode.textContent || '')
  ) || /\\bthis page broke\\b|trang này bị lỗi/i.test(bodyText)
  const stillOutline = Boolean(document.querySelector('[data-outline]'))

  // 2. Layout sample for Bedrock embed-shell-matrix auditViewportLayout
  const hasHScroller = (el) => {
    // Something placed absolutely is only held by a scroller that is placed too, or that holds a placed parent of it.
    let loose = getComputedStyle(el).position === 'absolute'
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const ps = getComputedStyle(p)
      if (loose && ps.position === 'static') continue
      loose = ps.position === 'absolute'
      // The page's own up-and-down scroller is no sideways rail: when that one slides sideways, the page is too wide.
      if (/(auto|scroll)/.test(ps.overflowX) && p.scrollWidth > p.clientWidth + 1) return !(p.clientWidth > iw * 0.9 && p.clientHeight > ih * 0.6)
    }
    return false
  }
  const interactiveSel = 'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="tab"]'
  const interactiveEls = [...document.querySelectorAll(interactiveSel)].filter((el) => el.tabIndex >= 0 && (vis(el) || (el.matches('input.sr-only') && vis(el.closest('label')))))
  const elements = []
  const scrollableOffscreen = []
  for (const el of interactiveEls) {
    const r = el.getBoundingClientRect()
    if (r.right > iw + 1 || r.left < -1) {
      // Named as Bedrock's smoke.ts names it, or the two lists never meet for a control without a label (a file input in its own label).
      const desc = el.tagName.toLowerCase() + '(' + (labelOf(el).slice(0, 40) || (el.id ? '#' + el.id : el.tagName.toLowerCase())) + ')'
      if (hasHScroller(el)) {
        scrollableOffscreen.push(desc)
      } else {
        elements.push({ selector: desc, left: Math.round(r.left), right: Math.round(r.right) })
      }
    }
  }

  // 3. Text & button cut-off inside overflow:hidden/clip containers (without ellipsis / line-clamp)
  const textCutOff = []
  const buttonCutOff = []
  const seenText = new Set()
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  for (let node; (node = walk.nextNode()); ) {
    const el = node.parentElement
    const raw = (node.textContent || '').trim()
    if (!raw || !el || seenText.has(el) || el.closest(SKIP + ',svg,option,select,input,textarea') || !vis(el)) continue
    range.selectNodeContents(node)
    const rects = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1)
    if (!rects.length) continue
    for (let anc = el; anc && anc !== document.body; anc = anc.parentElement) {
      const s = getComputedStyle(anc)
      if (s.textOverflow === 'ellipsis' || (s.webkitLineClamp && s.webkitLineClamp !== 'none')) break
      if (/(auto|scroll)/.test(s.overflowX) || /(auto|scroll)/.test(s.overflowY)) break
      const cx = /(hidden|clip)/.test(s.overflowX)
      const cy = /(hidden|clip)/.test(s.overflowY)
      if (!cx && !cy) continue
      const b = anc.getBoundingClientRect()
      if (b.width <= 2 || b.height <= 2) break
      const lost = rects.reduce((most, r) => {
        const overlaps = r.right > b.left && r.left < b.right && r.bottom > b.top && r.top < b.bottom
        if (!overlaps) return most
        const side = cx ? Math.max(r.right - b.right, b.left - r.left) : 0
        const down = cy ? Math.max(r.bottom - b.bottom, b.top - r.top) : 0
        return Math.max(most, side > 3 ? side : 0, down > r.height * 0.35 ? down : 0)
      }, 0)
      if (lost > 0) {
        seenText.add(el)
        textCutOff.push('"' + raw.slice(0, 40) + '" cut off by ' + Math.round(lost) + 'px')
        break
      }
    }
  }
  for (const el of interactiveEls) {
    if (!el.matches('button, [role="button"], a[href]')) continue
    const r = el.getBoundingClientRect()
    for (let anc = el.parentElement; anc && anc !== document.body; anc = anc.parentElement) {
      const s = getComputedStyle(anc)
      if (/(auto|scroll)/.test(s.overflowX)) break
      if (!/(hidden|clip)/.test(s.overflowX)) continue
      const b = anc.getBoundingClientRect()
      if (b.width <= 2 || b.height <= 2) break
      const overlaps = r.right > b.left && r.left < b.right && r.bottom > b.top && r.top < b.bottom
      if (!overlaps) continue
      const lostX = Math.max(r.right - b.right, b.left - r.left)
      if (lostX > 4) {
        buttonCutOff.push(el.tagName.toLowerCase() + '(' + labelOf(el) + ') clipped by ' + Math.round(lostX) + 'px')
        break
      }
    }
  }

  // 4. Main button reachability check (inside main / .ws-main / body; skip roving-tabindex tabs/radiogroups/grids/toggles)
  const mainArea = document.querySelector('.ws-main') || document.querySelector('main') || document.body
  const allMainButtons = [...mainArea.querySelectorAll('button, [role="button"], input[type="submit"], a.bos-btn, a[data-primary]')]
    .filter((el) => !el.disabled
      && el.getAttribute('aria-disabled') !== 'true'
      && !el.matches('[aria-pressed],[aria-selected],[aria-current],[aria-checked]')
      && !el.closest(SKIP)
      && !el.closest('nav,[role="navigation"],[role="tablist"],[role="radiogroup"],[role="menu"],[role="listbox"],[role="grid"]')
      // One stop for the keyboard with arrow keys inside, and it says which keys: the parts of it are reached through it (the rota).
      && !(el.tabIndex < 0 && el.closest('[role="group"][tabindex][aria-describedby]')))
  const unreachableButtons = []
  let mainButtonsChecked = 0
  const candidates = allMainButtons.filter((el) => {
    if (!vis(el)) return false
    const cs = getComputedStyle(el)
    const isPrimary = el.matches('[type="submit"],[data-primary],[data-variant="primary"],.bos-btn-primary') ||
      (cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent')
    return isPrimary
  })
  const toCheck = (candidates.length ? candidates : allMainButtons.filter(vis)).slice(0, 8)
  // Bringing a button to the middle of the screen makes the browser lay the page out again. Where nothing around it can scroll it moves nothing, so it is left out there, and only there:
  // a button already in view may still be covered once it stands in the middle.
  const canMove = (el) => {
    for (let p = el.parentElement; p; p = p.parentElement) if (p.scrollHeight > p.clientHeight || p.scrollWidth > p.clientWidth) return true
    return false
  }
  for (const btn of toCheck) {
    if (hasHScroller(btn)) continue
    mainButtonsChecked += 1
    const lbl = labelOf(btn)
    const cs = getComputedStyle(btn)
    if (cs.pointerEvents === 'none') {
      unreachableButtons.push('"' + lbl + '" has pointer-events: none')
      continue
    }
    if (btn.tabIndex < 0) {
      unreachableButtons.push('"' + lbl + '" is not keyboard-focusable (tabIndex=' + btn.tabIndex + ')')
      continue
    }
    if (canMove(btn)) btn.scrollIntoView({ block: 'center', inline: 'nearest' })
    const r = btn.getBoundingClientRect()
    if (r.right > iw + 1 || r.left < -1) {
      unreachableButtons.push('"' + lbl + '" extends outside viewport (' + Math.round(r.left) + '..' + Math.round(r.right) + 'px vs ' + iw + 'px)')
      continue
    }
    if (r.top >= 0 && r.bottom <= ih) {
      const cx = Math.min(iw - 1, Math.max(0, r.left + r.width / 2))
      const cy = Math.min(ih - 1, Math.max(0, r.top + r.height / 2))
      const hit = document.elementFromPoint(cx, cy)
      // A whole line may be the button (add hours to a day), with nothing written on it and what the day holds lying on the same
      // line, in its middle too: it is reached where 24 by 24 px of it lie free, the least a finger is given (WCAG 2.5.8).
      // A button with words on it, or under anything from outside its line, is covered as soon as its middle is.
      const own = (x, y) => { const at = document.elementFromPoint(x, y); return at === btn || btn.contains(at) }
      const free = () => {
        if (btn.textContent.trim() || !btn.parentElement.contains(hit)) return false
        for (let x = r.left; x + 24 <= r.right; x += 12) for (let y = r.top; y + 24 <= r.bottom; y += 12) if ([[1, 1], [23, 1], [1, 23], [23, 23], [12, 12]].every(([dx, dy]) => own(x + dx, y + dy))) return true
        return false
      }
      // A notice that goes by itself is not a covered button: this checker's own clicks leave one up for the next view.
      if (hit && hit !== btn && !btn.contains(hit) && !hit.contains(btn) && !hit.closest('section[aria-live] > ol') && !free()) {
        unreachableButtons.push('"' + lbl + '" is covered by <' + hit.tagName.toLowerCase() + (hit.className ? '.' + String(hit.className).trim().split(/\\s+/)[0] : '') + '>')
      }
    }
  }

  return {
    title: (document.querySelector('main h1, .ws-main h1, h1')?.textContent || document.title || '').trim().slice(0, 80),
    textLen: bodyText.length,
    buttonCount: allMainButtons.length,
    mainButtonsChecked,
    clientWidth: iw,
    scrollWidth: sw,
    isErrorBoundary,
    notHereWhy,
    stillOutline,
    elements: elements.slice(0, 15),
    scrollableOffscreen: scrollableOffscreen.slice(0, 30),
    textCutOff: textCutOff.slice(0, 10),
    buttonCutOff: buttonCutOff.slice(0, 10),
    unreachableButtons: unreachableButtons.slice(0, 10),
  }
})()`

/** This browser has no printer: a real print() here takes the whole page down, where a person gets a paper dialog. Runs in frames too. */
function noPrinter() { window.print = () => {} }

const OVERLAY_SEL = 'dialog[open],[role="dialog"],[data-slot="dialog-overlay"],[data-base-ui-inert]'

async function dismissOverlays(pwPage) {
  let acted = false
  for (let attempt = 0; attempt < 2; attempt++) {
    const has = await pwPage.evaluate((sel) => Boolean(document.querySelector(sel)), OVERLAY_SEL).catch(() => false)
    if (!has) {
      if (acted) {
        const settling = await pwPage.evaluate(() => typeof window.__proveArrival === 'function' && window.__proveArrival() !== 'here').catch(() => false)
        if (settling) await waitForAppSettle(pwPage, 5000)
      }
      return false
    }
    acted = true
    await pwPage.keyboard.press('Escape').catch(() => {})
    await painted(pwPage)
  }
  const still = await pwPage.evaluate((sel) => {
    const closeBtn = document.querySelector('dialog[open] .dw-close')
    if (closeBtn instanceof HTMLElement) closeBtn.click()
    for (const d of document.querySelectorAll('dialog[open]')) d.close()
    return Boolean(document.querySelector(sel))
  }, OVERLAY_SEL).catch(() => false)
  await painted(pwPage)
  const settling = await pwPage.evaluate(() => typeof window.__proveArrival === 'function' && window.__proveArrival() !== 'here').catch(() => false)
  if (settling) await waitForAppSettle(pwPage, 5000)
  return still ? pwPage.evaluate((sel) => Boolean(document.querySelector(sel)), OVERLAY_SEL).catch(() => false) : false
}

/** Adapt a Playwright Page into Bedrock's SmokeDriver so Bedrock's runSmoke executes verbatim. */
function makeSmokeDriver(pwPage, state, seedText, { skipGoto = false, onBeforeClick = null, andThen = null, cachedProbe = null } = {}) {
  let currentUrl = pwPage.url() || ''
  const refMap = new Map()
  /** The address the buttons were read at. */
  let readAt = ''
  return {
    name: 'playwright-bedrock-smoke',
    async goto(url) {
      assertLoopbackOnly(url)
      currentUrl = url
      if (skipGoto) return
      await pwPage.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 })
      await waitForAppSettle(pwPage, 30_000)
    },
    async content() {
      return pwPage.content()
    },
    url: () => currentUrl,
    async setViewport(width, height) {
      const current = pwPage.viewportSize()
      if (current?.width !== width || current.height !== height) await resize(pwPage, { width, height })
    },
    async errors(opts = {}) {
      const out = state.pageErrors.join('\n')
      if (opts.clear) state.pageErrors.length = 0
      return out
    },
    async console(opts = {}) {
      const out = state.consoleErrors.map((e) => `[error] ${e}`).join('\n')
      if (opts.clear) state.consoleErrors.length = 0
      return out
    },
    /** What `andThen` found, read in the same call as the first probe and right after it, so both saw one and the same page. */
    extra: undefined,
    lastProbe: undefined,
    async evalJs(expr) {
      if (cachedProbe && !andThen && expr === cachedProbe.expr) return cachedProbe.result
      const [res, extra] = await pwPage.evaluate((codes) => codes.map((code) => (0, eval)(code)), [expr, ...(andThen ? [andThen] : [])])
      if (andThen) this.extra = extra
      const out = typeof res === 'string' ? res : JSON.stringify(res)
      this.lastProbe = { expr, result: out }
      return out
    },
    async snapshotInteractive() {
      refMap.clear()
      readAt = pwPage.url()
      const items = await pwPage.evaluate(() => {
        const SKIP = '[data-look-skip],[aria-hidden="true"],[hidden],[inert],nav,[role="navigation"]'
        const scope = document.querySelector('.ws-main') || document.querySelector('main') || document.body
        const sel = 'button:not(:disabled), [role="tab"], [role="switch"], [role="button"]:not([aria-disabled="true"])'
        const list = []
        let idx = 0
        for (const el of scope.querySelectorAll(sel)) {
          if (el.closest(SKIP)) continue
          const cs = getComputedStyle(el)
          if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0 || cs.pointerEvents === 'none') continue
          const r = el.getBoundingClientRect()
          if (r.width < 4 || r.height < 4 || r.top < 0 || r.bottom > window.innerHeight || r.left < 0 || r.right > window.innerWidth) continue
          const name = (el.getAttribute('aria-label') || el.innerText || el.textContent || el.getAttribute('title') || '').replace(/\s+/g, ' ').trim().slice(0, 60)
          if (!name) continue
          const role = el.getAttribute('role') || 'button'
          const marker = `prove-ref-${++idx}`
          el.setAttribute('data-prove-ref', marker)
          list.push({ marker, role, name })
        }
        return list
      })
      const safe = items.filter((item) => !isDestructiveLabel(item.name) && !/sign out|log out|đăng xuất|xoá|xóa/i.test(item.name))
      const shuffled = seededShuffle(safe, seedText)
      const lines = []
      shuffled.forEach((item, i) => {
        const id = `e${i + 1}`
        refMap.set(`@${id}`, item.marker)
        const cleanName = item.name.replace(/"/g, "'")
        lines.push(`- ${item.role} "${cleanName}" [ref=${id}]`)
      })
      return lines.join('\n')
    },
    async clickRef(ref) {
      assertLoopbackOnly(pwPage.url())
      if (onBeforeClick) await onBeforeClick(readAt)
      const marker = refMap.get(ref)
      if (!marker) throw new Error(`unknown ref ${ref}`)
      const inspectTarget = () => pwPage.evaluate(([m, sel]) => {
        const blocked = Boolean(document.querySelector(sel))
        const el = document.querySelector(`[data-prove-ref="${m}"]`)
        if (!el || !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return { state: 'gone', blocked }
        const cs = getComputedStyle(el)
        if (cs.display === 'none' || cs.visibility !== 'visible' || Number(cs.opacity) === 0) return { state: 'gone', blocked }
        const r = el.getBoundingClientRect()
        if (r.width <= 0 || r.height <= 0) return { state: 'gone', blocked }
        const inView = r.top >= 0 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth
        if (blocked || !inView) return { state: 'need-prep', blocked, inView }
        const at = [0.5, 0.05, 0.95, 0.25, 0.75, 0.15, 0.85, 0.35, 0.65]
        for (const fy of at) for (const fx of at) {
          const hit = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy)
          if (hit && (hit === el || el.contains(hit))) return { state: 'ready', blocked: false, free: { x: r.width * fx, y: r.height * fy } }
        }
        if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return { state: 'gone', blocked: false }
        return { state: 'ready', blocked: false, free: null }
      }, [marker, OVERLAY_SEL]).catch(() => ({ state: 'gone', blocked: false }))
      let info = await inspectTarget()
      if (info.state === 'gone') return
      const loc = pwPage.locator(`[data-prove-ref="${marker}"]`).first()
      let free = info.free ?? null
      if (info.state === 'need-prep') {
        if (info.blocked) await dismissOverlays(pwPage)
        if (!info.inView) await loc.scrollIntoViewIfNeeded({ timeout: 8000 }).catch(() => {})
        info = await inspectTarget()
        if (info.state === 'gone' || info.blocked) return
        free = info.free ?? null
      }
      if (!free && !(await loc.isVisible().catch(() => false))) return
      // The press before may lead to a page whose code is still on its way: until it is there the old page stands whole and still, and goes just as its next
      // button is pressed. Gone with its page is no fault; gone while the address stayed the same is one.
      const pressed = await loc.click({ timeout: 8000, noWaitAfter: true, ...(free ? { position: free } : {}) }).then(() => true, async (error) => {
        if (pwPage.url() === readAt || (await loc.count()) > 0) throw error
        return false
      })
      if (!pressed) return
      await waitForAppSettle(pwPage, 5000)
      // Close any modal/drawer/popover opened by this click so the next safe click can reach the page cleanly.
      const openedModal = await pwPage.evaluate((sel) => Boolean(document.querySelector(sel)), OVERLAY_SEL).catch(() => false)
      if (openedModal) await dismissOverlays(pwPage)
    },
  }
}

/** Adapt Playwright Browser into Bedrock's chrome.ts Browser interface so Bedrock's runCutOff runs verbatim. */
export function makeCutOffBrowser(pwBrowser) {
  return {
    async newPage(size) {
      const ctx = await pwBrowser.newContext({ viewport: { width: size.width, height: size.height }, serviceWorkers: 'block' })
      const pwPage = await ctx.newPage()
      pwPage.on('dialog', (d) => { void d.dismiss().catch(() => {}) })
      return {
        async guard(pass) {
          await pwPage.route('**/*', (route) => {
            const req = route.request()
            const allow = pass({ url: req.url(), method: req.method(), kind: req.resourceType().toLowerCase() })
            return allow ? route.continue() : route.abort('failed')
          })
        },
        async open(url, limitMs) {
          try {
            await pwPage.goto(url, { waitUntil: 'domcontentloaded', timeout: limitMs })
            return null
          } catch (err) {
            return String(err?.message ?? err).split('\n')[0]
          }
        },
        wait: (ms) => pwPage.waitForTimeout(ms),
        async read(expression) {
          return throughReload(pwPage, () => pwPage.evaluate((code) => (0, eval)(code), expression))
        },
        async close() {
          await ctx.close().catch(() => {})
        },
      }
    },
    async close() {
      // Shared browser lifecycle is owned by proveScreens.
    },
  }
}

// A page whose code does not load is loaded anew once by the app itself (`late.ts`). That may happen while we wait here: then look at
// what stands there afterwards, so that the fault is told with the name of its page and the other pages are still opened.
export async function throughReload(page, look) {
  return look().catch(async (error) => {
    if (!/context was destroyed|navigation/i.test(String(error?.message))) throw error
    await page.waitForLoadState('domcontentloaded')
    await waitForAppSettle(page)
    return look()
  })
}

// A wide line without words can be a button with things lying on it (the water of Home, and its boats). A person presses beside them; the tester only knows
// the middle, so what lies there, from the same line, lets that press through. Anything from outside the line still covers it.
export function besideWhatLiesOnIt({ x, y, name }) {
  const here = document.elementsFromPoint(x, y), under = here.findIndex((one) => one.getAttribute('aria-label') === name && !one.textContent.trim())
  if (under < 1 || !here.slice(0, under).every((one) => here[under].parentElement.contains(one))) return
  for (const one of here.slice(0, under)) one.style.pointerEvents = 'none'
}

// Wait for layout, including the frame that delivers ResizeObserver callbacks.
export async function painted(page) {
  await throughReload(page, () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done())))))
}

async function resize(page, { width, height }, state = null) {
  const current = page.viewportSize()
  if (current?.width === width && current.height === height) {
    if (await outlined(page)) await waitForAppSettle(page, 15_000, state)
    return
  }
  await page.setViewportSize({ width, height })
  await painted(page)
  // Another width can fetch parts the page did not have (Numbers and Adverts on a desk), with no outline while they come: two frames alone read those pages half there, now and then.
  await waitForAppSettle(page, 15_000, state)
}

/** Waits until the page stands still and shows no loading outline. A press can start a new page, whose outline comes only after the first look. */
export async function waitForAppSettle(pwPage, timeoutMs = 20_000, state = null) {
  const until = Date.now() + timeoutMs
  let stillOutlined = false
  do stillOutlined = await settleOnce(pwPage, Math.max(1, until - Date.now()), state)
  while (stillOutlined && Date.now() < until && !(state?.pageErrors?.length))
}
const outlined = (pwPage) => pwPage.evaluate(() => Boolean(
  !document.querySelector('[data-scene="offline"]') && (
    document.querySelector('[data-outline]') ||
    (typeof window.__proveArrival === 'function' && window.__proveArrival() !== 'here')
  ),
)).catch(() => false)
// 90 ms without a change, and not "two frames and nothing under way": the pieces of a page come one after another with quiet frames between them (see HOLD_MS in check-app.mjs).
async function settleOnce(pwPage, timeoutMs, state = null) {
  const readyWait = pwPage.waitForFunction(() => {
    if (document.querySelector('[data-scene="offline"]')) return true
    if (typeof window.__proveArrival === 'function' && window.__proveArrival() !== 'here') return false
    const root = document.getElementById('root') || document.body
    if (!root) return false
    const hasContent = Boolean(document.querySelector('svg,canvas,img,input,button')) || (root.textContent || '').trim().length > 0
    const outline = document.querySelector('[data-outline]')
    return hasContent && !outline
  }, null, { timeout: timeoutMs }).catch(() => {})
  if (state) {
    let off = null
    const crashed = state.pageErrors.length > 0
      ? Promise.resolve()
      : new Promise((resolve) => {
        const onErr = () => { pwPage.off('pageerror', onErr); off = null; resolve() }
        off = () => pwPage.off('pageerror', onErr)
        pwPage.on('pageerror', onErr)
      })
    try {
      await Promise.race([readyWait, crashed])
    } finally {
      off?.()
    }
  } else {
    await readyWait
  }
  return await pwPage.evaluate(async () => {
    if (document.fonts && document.fonts.status !== 'loaded') {
      await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 400))])
    }
    await new Promise((done) => {
      let timer = setTimeout(end, 90)
      const cap = setTimeout(end, 900)
      const obs = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(end, 90) })
      if (document.body) obs.observe(document.body, { subtree: true, childList: true, characterData: true })
      function end() { clearTimeout(timer); clearTimeout(cap); obs.disconnect(); done() }
    })
    return Boolean(
      !document.querySelector('[data-scene="offline"]') && (
        document.querySelector('[data-outline]') ||
        (typeof window.__proveArrival === 'function' && window.__proveArrival() !== 'here')
      ),
    )
  }).catch(() => false)
}

function attachListeners(pwPage, state, originHost) {
  pwPage.on('dialog', (d) => { void d.dismiss().catch(() => {}) })
  pwPage.on('pageerror', (err) => { state.pageErrors.push(String(err?.message ?? err)) })
  pwPage.on('console', (msg) => {
    if (msg.type() === 'error') state.consoleErrors.push(msg.text())
  })
  pwPage.on('request', (req) => {
    state.requestCount += 1
    const kind = req.resourceType().toLowerCase()
    try {
      const reqHost = new URL(req.url()).host
      if (['fetch', 'xhr', 'eventsource'].includes(kind) || (req.url().startsWith('http') && reqHost !== originHost)) {
        state.hadDataOrExternalRequests = true
      }
    } catch {
      // Ignore data:/blob: URLs.
    }
  })
  pwPage.on('requestfailed', (req) => {
    const reason = req.failure()?.errorText ?? 'request failed'
    if (/ERR_ABORTED/.test(reason)) return
    state.failedRequests.push(`${req.method()} ${req.url()} (${reason})`)
  })
  pwPage.on('response', (res) => {
    if (res.status() >= 400) {
      state.failedRequests.push(`${res.request().method()} ${res.url()} -> HTTP ${res.status()}`)
    }
  })
}

function resetState(state) {
  state.pageErrors.length = 0
  state.consoleErrors.length = 0
  state.failedRequests.length = 0
  state.requestCount = 0
  state.hadDataOrExternalRequests = false
}

/** Run Bedrock smoke + layout + cut-off + main-button + bounded safe-click checks on an already-navigated pwPage. */
async function inspectLoadedView({ pwPage, state, url, pageId, role, viewport, maxClicks, env, route }) {
  const started = Date.now()
  const vpLabel = `${viewport.width}x${viewport.height}`
  const findings = []
  let seen = { title: '', textLen: 0, buttons: 0, mainButtonsChecked: 0, clicksRun: 0, requests: 0, failedRequests: 0, note: null }
  let visited = false
  try {
    // A goal reached today is celebrated over the whole of Numbers until somebody presses it away, so the made-up data does it on some
    // days and not on others. Press its last button, the one that carries on. One that does not go still covers the buttons, and is found below.
    const celebration = pwPage.locator('.ws-num-moment .bos-win-end button').last()
    if (await celebration.isVisible().catch(() => false)) {
      await celebration.click({ timeout: 4000 }).catch(() => {})
      await painted(pwPage)
    }

    // 1. Run Bedrock's smoke.ts verbatim on the clean settled screen (before clicks).
    const baseDriver = makeSmokeDriver(pwPage, state, `${pageId}:${role}:${vpLabel}`, { skipGoto: true, andThen: EXTRA_PROBE_JS })
    const smokeReport = await runSmoke({
      url,
      driver: baseDriver,
      viewports: [{ width: viewport.width, height: viewport.height }],
      maxClicks: 0,
      env,
    })
    visited = true

    // 2. Inspect clean settled DOM BEFORE clicks (error boundary, not-here, cut-off, main-button reachability, Bedrock layout audit).
    const extra = baseDriver.extra
    const scrollableSet = new Set(extra.scrollableOffscreen ?? [])
    const pageOverflowing = extra.scrollWidth > extra.clientWidth + 1
    for (const f of smokeReport.findings) {
      // Bedrock's smoke.ts flags controls inside intentional overflow-x:auto mobile tab rails even when
      // the page itself has zero horizontal overflow; cross-check with scrollableSet so only real clipping fails.
      if (f.code === 'clipped-interactive' && !pageOverflowing && scrollableSet.has(f.detail)) continue
      findings.push({ code: f.code, detail: f.detail, source: 'bedrock:smoke' })
    }
    const layoutAudit = auditViewportLayout([{
      viewport: viewport.name,
      route: pageId,
      clientWidth: extra.clientWidth,
      scrollWidth: extra.scrollWidth,
      elements: extra.elements,
    }])
    for (const lf of layoutAudit.failures) {
      const dup = lf.code === 'HORIZONTAL_OVERFLOW'
        ? findings.some((f) => f.code === 'horizontal-overflow')
        : lf.code === 'OFFSCREEN_CLIPPING'
          ? findings.some((f) => f.code === 'clipped-interactive')
          : false
      if (!dup) findings.push({ code: lf.code.toLowerCase(), detail: lf.detail, source: 'bedrock:embed-shell-matrix' })
    }

    for (const reqErr of state.failedRequests) {
      findings.push({ code: 'failed-request', detail: reqErr, source: 'prove-screens' })
    }
    if (extra.isErrorBoundary) {
      findings.push({ code: 'error-boundary', detail: 'Page rendered an error boundary', source: 'prove-screens' })
    }
    if (extra.stillOutline) {
      findings.push({ code: 'blank-root', detail: 'Page stayed on loading outline skeleton', source: 'prove-screens' })
    }
    if (extra.notHereWhy) {
      if (role === 'staff' && extra.notHereWhy === 'locked') {
        seen.note = 'locked-for-staff'
      } else {
        findings.push({ code: 'not-here', detail: `Page rendered NotHere (${extra.notHereWhy})`, source: 'prove-screens' })
      }
    }
    for (const cut of extra.textCutOff) {
      findings.push({ code: 'text-cut-off', detail: cut, source: 'prove-screens' })
    }
    for (const bcut of extra.buttonCutOff) {
      findings.push({ code: 'button-cut-off', detail: bcut, source: 'prove-screens' })
    }
    for (const unreach of extra.unreachableButtons) {
      findings.push({ code: 'main-button-unreachable', detail: unreach, source: 'prove-screens' })
    }
    // A finding is under the name of the page asked for: where the browser stands somewhere else, it says so.
    const stood = new URL(pwPage.url()).hash
    if (route && stood && !`${stood.split('?')[0]}/`.startsWith(`#/${route}/`)) for (const f of findings) f.detail = `${f.detail} (on ${stood})`

    // 3. Short bounded random-click pass behind Bedrock dev-fuzz-guard + smoke.ts (desktop owner view).
    let clicksRun = 0
    if (maxClicks > 0 && !extra.isErrorBoundary && !extra.stillOutline) {
      const reqCountBefore = state.failedRequests.length
      const clickDriver = makeSmokeDriver(pwPage, state, `${pageId}:${role}:${vpLabel}:clicks`, {
        skipGoto: true,
        cachedProbe: baseDriver.lastProbe,
        onBeforeClick: async (readAt) => {
          const curHash = new URL(pwPage.url()).hash.split('?')[0]
          const expectedHash = readAt ? new URL(readAt).hash.split('?')[0] : (route ? `#/${route}` : '')
          if (expectedHash && curHash !== expectedHash) {
            const targetRoute = expectedHash.replace(/^#\/?/, '') || route
            await pwPage.evaluate(([id, r]) => window.__proveOpen?.(id, r), [pageId, targetRoute]).catch(() => {})
            await waitForAppSettle(pwPage, 5000)
          }
        },
      })
      const clickReport = await runSmoke({
        url,
        driver: clickDriver,
        viewports: [{ width: viewport.width, height: viewport.height }],
        maxClicks,
        env,
      })
      clicksRun = clickReport.clicksRun
      for (const f of clickReport.findings) {
        if (f.code === 'click-error' || f.code === 'page-error' || f.code === 'console-error') {
          findings.push({ code: f.code, detail: f.detail, source: 'bedrock:smoke-clicks' })
        }
      }
      for (const reqErr of state.failedRequests.slice(reqCountBefore)) {
        findings.push({ code: 'failed-request', detail: `after click: ${reqErr}`, source: 'prove-screens' })
      }
      const postClick = await pwPage.evaluate((sel) => ({
        broke: Boolean(document.querySelector('[data-scene="offline"]')),
        modal: Boolean(document.querySelector(sel)),
      }), OVERLAY_SEL).catch(() => ({ broke: false, modal: false }))
      if (postClick.broke) {
        findings.push({ code: 'error-boundary', detail: 'Click triggered error boundary', source: 'prove-screens' })
      }
      // Dismiss any leftover modal before next view.
      if (postClick.modal) await dismissOverlays(pwPage)
    }

    seen = {
      title: extra.title,
      textLen: extra.textLen,
      buttons: extra.buttonCount,
      mainButtonsChecked: extra.mainButtonsChecked,
      clicksRun,
      requests: state.requestCount,
      failedRequests: state.failedRequests.length,
      note: seen.note,
    }
  } catch (err) {
    findings.push({ code: 'open-failed', detail: String(err?.message ?? err).split('\n')[0], source: 'prove-screens' })
  }
  return {
    role,
    viewport: vpLabel,
    url,
    visited,
    ok: visited && findings.length === 0,
    durationMs: Date.now() - started,
    seen,
    hadDataOrExternalRequests: state.hadDataOrExternalRequests,
    findings,
  }
}

/** What `look` sees, and once more in a new tab when this machine's network changed meanwhile: a container or a VPN that comes or goes makes
 *  Chromium drop what it is loading, also from this very machine. That says nothing of the page. What the second look finds counts, whatever it is. */
export async function lookAgain(look, renew) {
  const seen = await look()
  if (!seen.findings.some((one) => /ERR_NETWORK_CHANGED/.test(one.detail))) return seen
  await renew()
  return { ...await look(), again: 'the network of this machine changed during the first look' }
}

/**
 * Per-worker BrowserContext that keeps Chromium's HTTP + V8 compiled script cache warm across tabs,
 * while wiping all origin storage/cookies/workers via CDP between sessions so no state bleeds across pages.
 */
function createWorkerContext(browser, origin) {
  let context = null, keeper = null, wipe = null
  return {
    async ensure() {
      if (context) return context
      context = await browser.newContext({
        viewport: { width: VIEWPORT_DIMENSIONS.desktop.width, height: VIEWPORT_DIMENSIONS.desktop.height },
        colorScheme: 'light',
        reducedMotion: 'reduce',
        serviceWorkers: 'block',
      })
      await context.addInitScript(noPrinter)
      await context.addInitScript(freeze, FREEZE_CSS)
      keeper = await context.newPage()
      wipe = await context.newCDPSession(keeper)
      return context
    },
    async clearOrigin() {
      if (!wipe || !origin) return
      await wipe.send('Storage.clearDataForOrigin', {
        origin,
        storageTypes: 'cookies,local_storage,indexeddb,cache_storage,service_workers,websql',
      }).catch(() => {})
    },
    async close() {
      if (wipe) await wipe.detach().catch(() => {})
      if (context) await context.close().catch(() => {})
      wipe = null; keeper = null; context = null
    },
  }
}

/** Audit a single standalone loopback URL in an isolated context (used by planted-fault tests and custom URL runs). */
export async function auditScreenView({ browser, workerContext, url, pageId, role, viewport, maxClicks = 0, env = process.env, settleTimeoutMs = 25_000 }) {
  assertLoopbackOnly(url, env)
  // Keep mobile: false (matching Bedrock chrome.ts) so Chromium does not zoom out wide layouts to hide 390px overflow.
  const ownContext = !workerContext
  const context = workerContext
    ? await workerContext.ensure()
    : await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      colorScheme: 'light',
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    })
  const state = { pageErrors: [], consoleErrors: [], failedRequests: [], requestCount: 0, hadDataOrExternalRequests: false }
  let pwPage = null
  try {
    if (ownContext) {
      await context.addInitScript(noPrinter)
      await context.addInitScript(freeze, FREEZE_CSS)
    }
    pwPage = await context.newPage()
    if (!ownContext) await pwPage.setViewportSize({ width: viewport.width, height: viewport.height })
    attachListeners(pwPage, state, new URL(url).host)
    await pwPage.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 })
    await waitForAppSettle(pwPage, settleTimeoutMs, state)
    return await inspectLoadedView({ pwPage, state, url, pageId, role, viewport, maxClicks, env })
  } catch (err) {
    return {
      role,
      viewport: `${viewport.width}x${viewport.height}`,
      url,
      visited: false,
      ok: false,
      durationMs: 0,
      seen: { title: '', textLen: 0, buttons: 0, mainButtonsChecked: 0, clicksRun: 0, requests: 0, failedRequests: 0, note: null },
      hadDataOrExternalRequests: false,
      findings: [{ code: 'open-failed', detail: String(err?.message ?? err).split('\n')[0], source: 'prove-screens' }],
    }
  } finally {
    if (ownContext) {
      await context.close().catch(() => {})
    } else {
      if (pwPage) await pwPage.close().catch(() => {})
      await workerContext.clearOrigin()
    }
  }
}

/**
 * Reusable warm session per `(sample, role)` so `shop()`/`agency()` sample generation runs once per session
 * instead of 284 times, while automatically resetting on any error/crash so faults never bleed across pages.
 */
async function openWarmSession({ browser, workerContext, baseUrl, sample, role, firstPageId, firstRoute, viewport = VIEWPORT_DIMENSIONS.desktop, env }) {
  const url = `${baseUrl}/prove.html?sample=${sample}&role=${role}&page=${encodeURIComponent(firstPageId)}#/${firstRoute}`
  assertLoopbackOnly(url, env)
  const ownContext = !workerContext
  const context = workerContext
    ? await workerContext.ensure()
    : await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      colorScheme: 'light',
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    })
  if (ownContext) {
    await context.addInitScript(noPrinter)
    await context.addInitScript(freeze, FREEZE_CSS)
  }
  const pwPage = await context.newPage()
  try {
    if (!ownContext) await pwPage.setViewportSize({ width: viewport.width, height: viewport.height })
    const state = { pageErrors: [], consoleErrors: [], failedRequests: [], requestCount: 0, hadDataOrExternalRequests: false }
    attachListeners(pwPage, state, new URL(url).host)
    const went = new Set()
    pwPage.on('framenavigated', (frame) => { if (frame === pwPage.mainFrame()) went.add(new URL(frame.url()).hash.slice(2).split(/[/?]/)[0] || 'home') })
    await pwPage.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 })
    let offBoot = null
    const bootCrashed = state.pageErrors.length > 0
      ? Promise.resolve()
      : new Promise((resolve) => {
        const onErr = () => { pwPage.off('pageerror', onErr); offBoot = null; resolve() }
        offBoot = () => pwPage.off('pageerror', onErr)
        pwPage.on('pageerror', onErr)
      })
    try {
      await Promise.race([
        pwPage.waitForFunction(
          () => window.__proveReady === true || Boolean(window.__proveBootError) || Boolean(document.querySelector('[data-scene="offline"]')),
          null,
          { timeout: 45_000 },
        ),
        bootCrashed,
      ])
    } finally {
      offBoot?.()
    }
    await waitForAppSettle(pwPage, 30_000, state)
    let dirty = false
    return {
      pwPage,
      state,
      /** The pages this tab stood on since it was last cleared, by the first word of the address. */
      went,
      isDirty: () => dirty,
      markDirty: () => { dirty = true },
      async resetAfterClicks(pageId, route, nextViewport) {
        const needsReset = await pwPage.evaluate(() => typeof window.__proveDirty !== 'function' || window.__proveDirty()).catch(() => true)
        if (!needsReset) {
          resetState(state)
          if (nextViewport) {
            const cur = pwPage.viewportSize()
            if (cur?.width !== nextViewport.width || cur?.height !== nextViewport.height) {
              await pwPage.setViewportSize({ width: nextViewport.width, height: nextViewport.height })
              await painted(pwPage)
            }
          }
          await pwPage.evaluate(([id, r]) => { window.__proveCleanUi?.(); return window.__proveOpen(id, r) }, [pageId, route])
          await waitForAppSettle(pwPage, 25_000, state)
          return
        }
        await context.clearCookies()
        resetState(state)
        if (nextViewport) {
          const cur = pwPage.viewportSize()
          if (cur?.width !== nextViewport.width || cur?.height !== nextViewport.height) {
            await pwPage.setViewportSize({ width: nextViewport.width, height: nextViewport.height })
            await painted(pwPage)
          }
        }
        await pwPage.evaluate(([id, r]) => window.__proveReset(id, r), [pageId, route])
        await waitForAppSettle(pwPage, 30_000, state)
      },
      async navigate(pageId, route, nextViewport) {
        resetState(state)
        if (nextViewport) {
          const cur = pwPage.viewportSize()
          if (cur?.width !== nextViewport.width || cur?.height !== nextViewport.height) {
            await pwPage.setViewportSize({ width: nextViewport.width, height: nextViewport.height })
            await painted(pwPage)
          }
        }
        await pwPage.evaluate(([id, r]) => window.__proveOpen(id, r), [pageId, route])
        await waitForAppSettle(pwPage, 25_000, state)
      },
      async close() {
        if (ownContext) {
          await context.close().catch(() => {})
        } else {
          await pwPage.close().catch(() => {})
          await workerContext.clearOrigin()
        }
      },
    }
  } catch (err) {
    if (ownContext) await context.close().catch(() => {})
    else {
      await pwPage.close().catch(() => {})
      await workerContext.clearOrigin()
    }
    throw err
  }
}

/** A program run to its end without stopping this one: its exit code and what it said. */
const ran = (program, args, options) => new Promise((done) => execFile(program, args, { ...options, encoding: 'utf8' }, (error, stdout, stderr) => done({ status: error ? (typeof error.code === 'number' ? error.code : 1) : 0, stdout, stderr: stderr || (error?.message ?? '') })))

function availableMemoryBytes() {
  // A cgroup can have more headroom than the host has RAM free.
  let available = process.availableMemory()
  if (existsSync('/proc/meminfo')) {
    const kb = /^MemAvailable:\s+(\d+)/m.exec(readFileSync('/proc/meminfo', 'utf8'))?.[1]
    if (kb) available = Math.min(available, Number(kb) * 1024)
  }
  return available
}

/** Size concurrent Chromium contexts safely from real cgroup/host RAM and CPU cores. */
export function resolveProofJobs({ jobs, env = process.env, available = availableMemoryBytes(), cpus = availableParallelism(), count = 8, maxJobs = 8 } = {}) {
  const raw = jobs ?? env.PROVE_JOBS
  const limit = Math.max(1, count)
  if (raw !== undefined && String(raw).trim() !== '') {
    const n = Math.floor(Number(raw))
    if (Number.isFinite(n) && n >= 1) return Math.max(1, Math.min(n, limit))
  }
  const GIB = 1024 ** 3
  const MIB = 1024 ** 2
  // Build already exited before Chromium starts; each extra tab/context in one shared browser takes ~100-150 MiB.
  // Browser tabs spend most wall time waiting on settle timers and Playwright IPC, so matching full CPU count (bounded by RAM and maxJobs) avoids serial stalls on 4-vCPU runners.
  const memCap = available < 1.5 * GIB ? 1 : Math.max(2, Math.floor((available - 768 * MIB) / (350 * MIB)))
  const cpuCap = Math.max(2, cpus)
  return Math.max(1, Math.min(maxJobs, cpuCap, memCap, limit))
}

function parseProvePath(path) {
  try {
    const u = new URL(path, 'http://127.0.0.1')
    if (!u.pathname.endsWith('/prove.html')) return null
    const pageId = (u.searchParams.get('page') || u.hash.slice(2).split('/')[0] || 'home').trim()
    const route = u.hash.startsWith('#/') ? u.hash.slice(2) : pageId
    const sample = u.searchParams.get('sample') || 'shop'
    const role = u.searchParams.get('role') || 'owner'
    return { pageId, route, sampleKey: `${sample}:${role}` }
  } catch {
    return null
  }
}

// Use Bedrock's PressPage with the working Chromium. Playwright blocks workers
// without reading navigator.serviceWorker in sandboxed, opaque preview frames.
async function pressVisitor(browser, { PressPage, thingFor }, origin, screen, env) {
  const context = await browser.newContext({ serviceWorkers: 'block' })
  let page
  let cdpSession = null
  const driver = {
    async newCdpPage({ width, height, mobile }) {
      page = await context.newPage()
      const cdp = await context.newCDPSession(page)
      cdpSession = cdp
      await cdp.send('Page.enable')
      await cdp.send('Page.setLifecycleEventsEnabled', { enabled: true })
      await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, mobile, deviceScaleFactor: 1 })
      return {
        send: (method, params) => cdp.send(method, params),
        say: (method, params) => { void cdp.send(method, params).catch(() => {}) },
        on: (event, listener) => { cdp.on(event, listener); return () => cdp.off(event, listener) },
        close: () => page.close(),
      }
    },
  }
  // Keep one tab for a screen and its replayed presses (and reuse a clean /prove.html tab across
  // pages of the same sample via window.__proveReset, rotating every 12 pages so Chrome never stalls).
  let tab, current, currentSampleKey = null
  let pagesInTab = 0
  let lastShotClean = false
  let justResetRoot = false
  let dirtySinceLoad = true
  return {
    async go(path, expected) {
      const prove = parseProvePath(path)
      // Right after the initial clean root load + shot of a /prove.html screen, no press has
      // touched the DOM yet, so the first press's walkTo(page.path) needs no redundant reset.
      if (path === current && tab && !dirtySinceLoad && lastShotClean && prove) {
        return
      }
      const sameProveSample = Boolean(prove && currentSampleKey === prove.sampleKey)
      const canFastReset = Boolean(
        tab && page && lastShotClean && prove
        && (path === current || (sameProveSample && pagesInTab < 12)),
      )
      if (canFastReset) {
        const didReset = await page.evaluate(async ([pageId, route]) => {
          if (!location.pathname.endsWith('/prove.html') || typeof window.__proveReset !== 'function' || window.__proveReady !== true) return false
          await window.__proveReset(pageId, route)
          return true
        }, [prove.pageId, prove.route]).catch(() => false)
        if (didReset) {
          await cdpSession?.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 }).catch(() => {})
          await painted(page)
          if (path !== current) pagesInTab += 1
          current = path
          lastShotClean = false
          justResetRoot = true
          dirtySinceLoad = false
          return
        }
      }
      if (path !== current || !tab) {
        await tab?.close()
        cdpSession = null
        tab = await PressPage.open(driver, origin, screen, { env })
        current = path
        currentSampleKey = prove?.sampleKey ?? null
        pagesInTab = 1
      }
      lastShotClean = false
      justResetRoot = false
      dirtySinceLoad = false
      await tab.go(path, expected)
    },
    async press(target, expected) {
      justResetRoot = false
      dirtySinceLoad = true
      // A nested Suspense boundary (e.g. Home's money links) can still be
      // loading on replay. Wait for the same control, then press exactly once.
      if (target.kind !== 'key' && target.kind !== 'fill') {
        const until = performance.now() + 2_000
        while (!thingFor(await tab.found(), target) && performance.now() < until) await painted(page)
        const at = thingFor(await tab.found(), target)
        if (at) await page.evaluate(besideWhatLiesOnIt, { x: at.x, y: at.y, name: at.name })
      }
      return tab.press(target, expected)
    },
    async shot() {
      const res = await tab.shot()
      const clean = justResetRoot ? { ...res, requests: [], effect: undefined } : res
      justResetRoot = false
      lastShotClean = clean.errors.length === 0 && clean.failedRequests.length === 0 && !clean.dom.dialog.open
      return clean
    },
    found: () => tab.found(),
    async close() {
      try { await tab?.close() } finally { await context.close() }
    },
  }
}

function mergePressSummaries(shardResults, pageCount, baseUrl, durationMs) {
  const orderedPages = new Array(pageCount)
  for (const { indices, report } of shardResults) {
    // Each page maps 1:1 to a single default desktop viewport in prove-screens.
    if (report.pages.length === indices.length) {
      for (let i = 0; i < indices.length; i++) orderedPages[indices[i]] = report.pages[i]
    } else {
      for (const p of report.pages) orderedPages.push(p)
    }
  }
  const pages = orderedPages.filter(Boolean)
  const faults = pages.flatMap((p) => p.faults)
  const measuredPages = pages.filter((p) => p.status === 'measured').length
  const notMeasuredPages = pages.filter((p) => p.status === 'not-measured').length
  const totalFound = pages.reduce((sum, p) => sum + p.foundCount, 0)
  const totalPressed = pages.reduce((sum, p) => sum + p.pressedCount, 0)
  const totalOmitted = pages.reduce((sum, p) => sum + p.omittedCount, 0)
  const limits = shardResults[0]?.report?.limits ?? { depth: 1, perPage: 6, perGroup: 6, opened: 14, twins: 2 }
  return {
    ok: faults.length === 0 && measuredPages > 0,
    url: shardResults[0]?.report?.url ?? baseUrl,
    limits,
    measuredPages,
    notMeasuredPages,
    totalFound,
    totalPressed,
    totalOmitted,
    totalFaults: faults.length,
    durationMs,
    pages,
    faults,
  }
}

/**
 * Single clear hook for Bedrock's exhaustive button-press tool (`packages/ui-verify/bin/run-press.ts`), laid at `verify/ui-verify/bin/`.
 * Presses the first controls of each page given. Inside an app's one check (`PROVE_PRESS=off`) its own `press` step does this.
 */
export async function runBedrockPress({ baseUrl, outDir, pages = [], env = process.env, browser, jobs }) {
  if (env.PROVE_PRESS === 'off') return { ran: false, status: 'elsewhere', ok: null, note: "Pressed by the app check's own press step." }
  // Pressing every button takes far longer than looking at every screen, so it is asked for, here as in the app's one check.
  if (env.PROVE_PRESS !== 'on') return { ran: false, status: 'not-asked', ok: null, note: 'Buttons were not exhaustively pressed: PROVE_PRESS=on asks for it (short bounded safe-click pass ran per page).' }
  assertLoopbackOnly(baseUrl, env)
  const pressBin = env.PROVE_PRESS_BIN || join(HERE, 'verify/ui-verify/bin/run-press.ts')
  if (!existsSync(pressBin)) {
    return {
      ran: false,
      status: 'not-present',
      ok: null,
      note: 'Buttons were not exhaustively pressed: the presser is not in this kit (short bounded safe-click pass ran per page).',
    }
  }
  if (browser && !env.PROVE_PRESS_BIN) {
    const press = await import('./verify/ui-verify/press/index.ts')
    const startedMs = Date.now()
    const pressJobs = pages.length <= 1 ? 1 : resolveProofJobs({ jobs, env, count: pages.length, maxJobs: 8 })
    let summary
    if (pressJobs <= 1) {
      summary = await press.pressAll({
        url: baseUrl, env, pages, limits: { depth: 1, perPage: 6 },
        openVisitor: (origin, screen) => pressVisitor(browser, press, origin, screen, env),
      })
    } else {
      // Group pages by (sample, role) before round-robin sharding so each worker reuses its warm /prove.html tab.
      const keyed = pages.map((page, index) => {
        const rawPath = typeof page === 'string' ? page : page.path
        return { page, index, key: parseProvePath(rawPath)?.sampleKey ?? '' }
      })
      keyed.sort((a, b) => a.key.localeCompare(b.key) || a.index - b.index)
      const shards = Array.from({ length: pressJobs }, () => ({ pages: [], indices: [] }))
      keyed.forEach(({ page, index }, pos) => {
        const slot = shards[pos % pressJobs]
        slot.pages.push(page)
        slot.indices.push(index)
      })
      const activeShards = shards.filter((s) => s.pages.length > 0)
      const shardResults = await Promise.all(activeShards.map(async (shard) => ({
        indices: shard.indices,
        report: await press.pressAll({
          url: baseUrl, env, pages: shard.pages, limits: { depth: 1, perPage: 6 },
          openVisitor: (origin, screen) => pressVisitor(browser, press, origin, screen, env),
        }),
      })))
      summary = mergePressSummaries(shardResults, pages.length, baseUrl, Date.now() - startedMs)
    }
    const error = summary.faults.slice(0, 3).map((f) => `${f.step}: ${f.code} ${f.detail}`).join(' | ')
    return { ran: true, status: summary.ok ? 'pass' : 'fail', ok: summary.ok, exitCode: summary.ok ? 0 : 1, summary,
      ...(summary.ok ? {} : { error: error || 'no pages measured' }) }
  }
  const receiptFile = join(outDir, 'press-receipt.json')
  const targets = pages.map((p) => typeof p === 'string' ? p : `${p.name}=${p.path}`)
  // Not spawnSync: the pages it presses are served by this very process, which has to stay free to answer.
  const res = await ran(process.execPath, ['--no-warnings', pressBin, '--url', baseUrl, ...(targets.length ? ['--pages', targets.join(',')] : []), '--depth', '1', '--per-page', '6', '--json', receiptFile], {
    cwd: APP_ROOT,
    env,
    timeout: 3_700_000,
    maxBuffer: 64 * 1024 * 1024,
  })
  let parsed = null
  if (existsSync(receiptFile)) {
    try { parsed = JSON.parse(readFileSync(receiptFile, 'utf8')) } catch { parsed = null }
  }
  const ok = res.status === 0 && (parsed?.ok !== false)
  const faults = parsed?.faults?.slice(0, 3).map((f) => `${f.step}: ${f.code} ${f.detail}`).join(' | ')
  return {
    ran: true,
    status: ok ? 'pass' : 'fail',
    ok,
    exitCode: res.status ?? 1,
    ...(parsed ? { summary: parsed } : {}),
    ...(ok ? {} : { error: faults || (res.stderr || res.stdout || `exit ${res.status}`).trim().split('\n').at(-1) }),
  }
}

/**
 * Hook for the end-to-end journey runner (`bos/test/journeys/run.mjs --json <file>`), called on `--all`.
 * Until it reaches this branch, says loudly in the receipt that no journeys ran and does NOT count that as a pass.
 */
export function runJourneys({ root = APP_ROOT, made = MADE, outDir, env = process.env }) {
  const runner = env.PROVE_JOURNEYS_BIN || join(root, made ? 'test/journeys/run.mjs' : 'bos/test/journeys/run.mjs')
  if (!existsSync(runner)) {
    const note = made
      ? 'NO JOURNEYS RAN: test/journeys/run.mjs is not present in this client app (not counted as a pass).'
      : 'NO JOURNEYS RAN: bos/test/journeys/run.mjs is not present on this branch yet (not counted as a pass).'
    return {
      ran: false,
      ok: false,
      status: 'not-present',
      note,
    }
  }
  const receiptFile = join(outDir, 'journeys-receipt.json')
  const res = spawnSync(process.execPath, ['--no-warnings', runner, '--json', receiptFile], {
    cwd: root,
    env,
    encoding: 'utf8',
    timeout: 900_000,
    maxBuffer: 16 << 20,
  })
  let parsed = null
  if (existsSync(receiptFile)) {
    try { parsed = JSON.parse(readFileSync(receiptFile, 'utf8')) } catch { parsed = null }
  }
  const skipped = Number(parsed?.skipped ?? 0)
  const failed = Number(parsed?.failed ?? 0)
  const ok = res.status === 0 && skipped === 0 && failed === 0 && parsed?.ok !== false
  return {
    ran: true,
    ok,
    status: ok ? 'pass' : 'fail',
    exitCode: res.status ?? 1,
    lastLine: (res.stdout || res.stderr || '').trim().split('\n').at(-1) || '',
    ...(parsed ? { summary: parsed } : {}),
  }
}

async function runPool(items, concurrency, fn) {
  const out = new Array(items.length)
  let next = 0
  const workers = Math.max(1, Math.min(concurrency, items.length))
  await Promise.all(
    Array.from({ length: workers }, async () => {
      while (next < items.length) {
        const i = next++
        out[i] = await fn(items[i], i)
      }
    }),
  )
  return out
}

async function runWorkerPool(items, concurrency, createWorker, fn) {
  const out = new Array(items.length)
  let next = 0
  const workers = Math.max(1, Math.min(concurrency, items.length))
  await Promise.all(
    Array.from({ length: workers }, async () => {
      const worker = createWorker()
      try {
        while (next < items.length) {
          const i = next++
          out[i] = await fn(items[i], i, worker)
        }
      } finally {
        await worker.close()
      }
    }),
  )
  return out
}

/** Which sample data each page is looked at with, and its address. */
export function pagesWithSamples(pages, root = APP_ROOT, made = MADE) {
  const srcDir = join(root, made ? 'src' : 'bos/workspace/src')
  const pickSample = existsSync(join(srcDir, 'sample/shop/open.ts')) ? sampleOf(srcDir) : () => 'shop'
  return pages.map((page) => ({
    page,
    sample: page.own
      ? 'first'
      : pickSample({ folder: join(made ? 'src' : 'bos/workspace/src', dirname(page.file)), place: page.id }) === 'as=agency'
        ? 'agency'
        : 'shop',
    route: routeOf(page.id),
  }))
}

/** Run prove-screens end-to-end and return the full structured receipt. */
export async function proveScreens(opts) {
  const startedAt = new Date().toISOString()
  const startedMs = Date.now()
  const root = opts.root ?? APP_ROOT
  const made = opts.made ?? MADE
  const env = opts.env ?? process.env
  const roles = opts.roles ?? REQUIRED_ROLES
  const viewports = opts.viewports ?? REQUIRED_VIEWPORTS
  const maxClicks = opts.maxClicks ?? 2
  // Single-browser software rasterization scales cleanly to 4 tabs and contends above 4 (and avoids swap thrash); explicit --jobs/PROVE_JOBS still overrides.
  const jobs = resolveProofJobs({ jobs: opts.jobs, env, maxJobs: 4 })
  const workDir = mkdtempSync(join(tmpdir(), 'prove-screens-work-'))

  const allPages = opts.pages ?? discoverPages(root, made)
  const { pages: selected, shared } = opts.pages
    ? { pages: opts.pages, shared: null }
    : selectPages({ mode: opts.mode, only: opts.only, changedBase: opts.changedBase, allPages, root, made, changedFiles: opts.changedFiles })

  if (!selected.length) {
    rmSync(workDir, { recursive: true, force: true })
    return {
      ok: false,
      mode: opts.mode,
      startedAt,
      durationMs: Date.now() - startedMs,
      browser: null,
      appMode: made ? 'client-app' : 'kit',
      error: 'Zero pages selected/found (refusing to pass by skipping)',
      screens: { total: 0, opened: 0, passed: 0, failed: 0, ok: false },
      completeness: verifyReceiptCompleteness([], [], roles, viewports),
      press: { ran: false, status: 'not-run', ok: null, note: 'Not run: zero pages selected.' },
      journeys: { ran: false, ok: false, status: 'not-run', note: 'Not run: zero pages selected.' },
      cutOff: { ran: false, checked: 0, ok: false, findings: [] },
      pages: [],
    }
  }

  let built = null
  let server = null
  let browser = null
  let ownsBrowser = false
  let executablePath = null
  let libraryPath = undefined
  let appOpensPromise = null
  try {
    let baseUrl = opts.baseUrl
    const wantCheckOpens = Boolean(made && opts.mode === 'all' && opts.checkOpens && !opts.urlForPage)
    // Overlap Vite build (~2 GiB peak) with Chromium + `--check-opens` only when plenty of RAM is free so low-memory hosts never swap-thrash.
    const canOverlapBuild = !baseUrl && !opts.distDir && (wantCheckOpens || !opts.browser) && availableMemoryBytes() >= 6 * (1024 ** 3)
    const buildPromise = !baseUrl
      ? (opts.distDir
        ? Promise.resolve({ distDir: opts.distDir, cleanup() {} })
        : (canOverlapBuild ? buildInItsOwnProcessAsync({ root, made, env }) : Promise.resolve(buildInItsOwnProcess({ root, made, env }))))
      : null

    if (opts.browser) {
      browser = opts.browser
      executablePath = opts.executablePath ?? null
      libraryPath = opts.libraryPath
    } else {
      const launched = await launchBrowser(env)
      browser = launched.browser
      ownsBrowser = true
      executablePath = launched.executablePath
      libraryPath = launched.libraryPath
    }

    if (wantCheckOpens) {
      appOpensPromise = checkOpenPages(root, undefined, browser)
    }

    if (buildPromise) {
      built = await buildPromise
      server = await serveStaticLoopback(built.distDir, 'prove.html')
      baseUrl = server.baseUrl
    }
    assertLoopbackOnly(baseUrl, env)
    const baseOrigin = new URL(baseUrl).origin

    const cutOffUrls = new Set()
    const cutOffPending = []
    const cutOffResults = []
    let cutOffActive = 0
    const cutOffMax = jobs <= 4 ? 1 : 2
    const enqueueCutOff = (url) => {
      if (cutOffUrls.has(url)) return
      cutOffUrls.add(url)
      if (!opts.cutOffUrls) cutOffPending.push(url)
    }

    let pageReceipts, appOpens, receipts = { used: 0, written: 0, off: opts.urlForPage || opts.baseUrl ? 'not this build' : undefined }
    if (opts.urlForPage) {
      // Custom URL mode (e.g. planted-fault HTML servers): isolated tab + cleared origin storage per view while keeping HTTP cache warm.
      pageReceipts = await runWorkerPool(selected, jobs, () => createWorkerContext(browser, baseOrigin), async (page, _i, workerContext) => {
        const sample = 'custom'
        const route = routeOf(page.id)
        const views = []
        const pageFindings = []
        let clicksRun = 0
        for (const role of roles) {
          for (const vp of viewports) {
            const url = opts.urlForPage({ baseUrl, page, role, viewport: vp, sample, route })
            const viewClicks = role === 'owner' && vp.name === 'desktop' ? maxClicks : 0
            const viewRes = await auditScreenView({ browser, workerContext, url, pageId: page.id, role, viewport: vp, maxClicks: viewClicks, env, settleTimeoutMs: opts.settleTimeoutMs })
            if (viewRes.hadDataOrExternalRequests && role === 'owner' && vp.name === 'mobile') enqueueCutOff(url)
            clicksRun += viewRes.seen.clicksRun
            const { hadDataOrExternalRequests: _, ...cleanView } = viewRes
            views.push(cleanView)
            for (const f of viewRes.findings) pageFindings.push({ ...f, role, viewport: viewRes.viewport })
          }
        }
        const allVisited = views.length === roles.length * viewports.length && views.every((v) => v.visited)
        return { id: page.id, file: page.file, sample, visited: allVisited, ok: allVisited && pageFindings.length === 0, clicksRun, views, findings: pageFindings }
      })
    } else {
      // Finish `--check-opens` (which already overlapped the Vite build) before opening the screen-proof worker pool so total Chromium tabs never oversubscribe.
      if (appOpensPromise) {
        appOpens = await appOpensPromise
        appOpensPromise = null
      }

      // Built Agency OS mode: work-stealing queues ordered by (owner first, small samples first so cut-off URLs start early),
      // keeping each worker's warm (sample, role) session alive across consecutive pages until that queue drains.
      // Discovered cut-off URLs execute inside the same bounded worker slots (never spawning extra background tabs on top of `jobs`).
      const pageMeta = pagesWithSamples(selected, root, made)
      const byPageId = new Map(pageMeta.map(({ page, sample }) => [page.id, {
        id: page.id,
        file: page.file,
        sample,
        views: [],
        findings: [],
        clicksRun: 0,
      }]))

      const uncached = opts.noCache || env.PROVE_NO_RECEIPTS === '1'
      if (uncached) receipts.off = 'asked not to'
      const kept = receipts.off || !built ? null : openReceipts({
        distDir: built.distDir, folder: opts.receiptsDir ?? env.PROVE_RECEIPTS_DIR ?? join(root, '.out/screen-receipts'),
        browserVersion: browser.version(), executablePath, roles, viewports, maxClicks,
      })
      const fromReceipt = new Map(), wentOf = new Map(pageMeta.map(({ page }) => [page.id, new Set()]))
      for (const { page, sample, route } of kept ? pageMeta : []) {
        const was = kept.read(page.id, { sample, route })
        if (was) fromReceipt.set(page.id, was)
      }
      receipts.used = fromReceipt.size

      const toOpen = pageMeta.filter(({ page }) => !fromReceipt.has(page.id))
      const samples = [...new Set(toOpen.map((m) => m.sample))]
      const ownerQueues = []
      const otherQueues = []
      for (const sample of samples) {
        const pagesForSample = toOpen.filter((m) => m.sample === sample)
        if (!pagesForSample.length) continue
        for (const role of roles) {
          const entry = { sample, role, pages: pagesForSample, next: 0 }
          if (role === 'owner') ownerQueues.push(entry)
          else otherQueues.push(entry)
        }
      }
      // Run smaller owner queues first so cut-off pages in smaller samples (e.g. agency/company) launch early alongside shop's home/day/calls.
      ownerQueues.sort((a, b) => a.pages.length - b.pages.length)
      otherQueues.sort((a, b) => b.pages.length - a.pages.length)
      const queues = [...ownerQueues, ...otherQueues]
      const totalTasks = queues.reduce((sum, q) => sum + q.pages.length, 0)
      const workerCount = Math.min(jobs, totalTasks)
      const ownerOrder = [...viewports].sort((a, b) => Number(a.name === 'desktop') - Number(b.name === 'desktop'))

      await Promise.all(Array.from({ length: workerCount }, async () => {
        const workerContext = createWorkerContext(browser, baseOrigin)
        let currentQueue = null
        let session = null
        let clicked = false
        try {
          while (true) {
            if (!opts.cutOffUrls && cutOffPending.length > 0 && cutOffActive < cutOffMax) {
              const cutUrl = cutOffPending.shift()
              cutOffActive += 1
              try {
                const res = await runCutOff({
                  urls: [cutUrl],
                  env,
                  openBrowser: async () => makeCutOffBrowser(browser),
                })
                cutOffResults.push(res)
              } finally {
                cutOffActive -= 1
              }
              continue
            }
            let q = currentQueue && currentQueue.next < currentQueue.pages.length ? currentQueue : null
            if (!q) q = queues.find((one) => one.next < one.pages.length) ?? null
            if (!q) break
            const { page, route } = q.pages[q.next++]
            if (q !== currentQueue) {
              if (session) { await session.close(); session = null }
              currentQueue = q
              clicked = false
            }
            const { sample, role } = q
            const url = `${baseUrl}/prove.html?sample=${sample}&role=${role}&page=${encodeURIComponent(page.id)}#/${route}`
            const startViewport = role === 'owner' ? ownerOrder[0] : (session?.pwPage.viewportSize() ?? viewports[0])
            if (!session || session.isDirty()) {
              if (session) await session.close()
              session = await openWarmSession({ browser, workerContext, baseUrl, sample, role, firstPageId: page.id, firstRoute: route, viewport: startViewport, env })
            } else if (clicked) {
              await session.resetAfterClicks(page.id, route, startViewport)
            } else {
              await session.navigate(page.id, route, startViewport)
            }
            const rec = byPageId.get(page.id)
            // Inspect the clean mobile view before the desktop owner can mutate the workspace.
            // For non-mutating staff views, start at the current viewport to avoid an extra resize + settle pass per page.
            const curVp = session.pwPage.viewportSize()
            const ordered = role === 'owner'
              ? ownerOrder
              : [...viewports].sort((a, b) => Number(b.width === curVp?.width && b.height === curVp?.height) - Number(a.width === curVp?.width && a.height === curVp?.height))
            let pageClicks = 0
            for (const [vpIndex, vp] of ordered.entries()) {
              if (session.isDirty()) {
                await session.close()
                session = await openWarmSession({ browser, workerContext, baseUrl, sample, role, firstPageId: page.id, firstRoute: route, viewport: vp, env })
              } else if (vpIndex > 0) {
                await resize(session.pwPage, vp, session.state)
              }
              session.went.clear()
              const viewClicks = role === 'owner' && vp.name === 'desktop' ? maxClicks : 0
              const viewRes = await lookAgain(() => inspectLoadedView({
                pwPage: session.pwPage,
                state: session.state,
                url,
                pageId: page.id,
                role,
                viewport: vp,
                maxClicks: viewClicks,
                env,
                route,
              }), async () => {
                await session.close()
                session = await openWarmSession({ browser, workerContext, baseUrl, sample, role, firstPageId: page.id, firstRoute: route, viewport: vp, env })
                await resize(session.pwPage, vp, session.state)
                session.went.clear()
              })
              if (viewRes.hadDataOrExternalRequests && role === 'owner' && vp.name === 'mobile') {
                enqueueCutOff(url)
              }
              if (viewRes.findings.some((f) => ['page-error', 'error-boundary', 'open-failed', 'click-error'].includes(f.code))) {
                session.markDirty()
              }
              pageClicks += viewRes.seen.clicksRun
              rec.clicksRun += viewRes.seen.clicksRun
              for (const place of session.went) if (place !== route.split('/')[0]) wentOf.get(page.id).add(place)
              const { hadDataOrExternalRequests: _, ...cleanView } = viewRes
              rec.views.push(cleanView)
              for (const f of viewRes.findings) rec.findings.push({ ...f, role, viewport: viewRes.viewport })
              // Clear per-view errors before the next viewport of the same page.
              resetState(session.state)
            }
            clicked = role === 'owner' && pageClicks > 0
          }
        } finally {
          if (session) await session.close()
          await workerContext.close()
        }
      }))

      pageReceipts = selected.map((p) => {
        if (fromReceipt.has(p.id)) return fromReceipt.get(p.id)
        const rec = byPageId.get(p.id)
        const allVisited = rec.views.length === roles.length * viewports.length && rec.views.every((v) => v.visited)
        return {
          ...rec,
          visited: allVisited,
          ok: allVisited && rec.findings.length === 0,
        }
      })
      // A page the cut-off check looks at has more to pass than this, so it is opened every time.
      const cutToo = new Set([...cutOffUrls].map((url) => new URL(url).searchParams.get('page')))
      for (const { page, route } of kept ? toOpen : []) if (!cutToo.has(page.id) && kept.write(pageReceipts.find((one) => one.id === page.id), { route, went: wentOf.get(page.id) })) receipts.written += 1
      kept?.writeClosures()
    }

    // Drain any remaining cut-off URLs (e.g. from urlForPage mode or explicit opts.cutOffUrls) via Bedrock's cut-off.ts.
    const cutOffReport = { ran: true, checked: 0, ok: true, findings: [] }
    const remainingCutUrls = opts.cutOffUrls ? [...opts.cutOffUrls] : cutOffPending.splice(0)
    if (remainingCutUrls.length > 0) {
      const moreResults = await runPool(remainingCutUrls, Math.min(jobs, 3), (url) => runCutOff({
        urls: [url],
        env,
        openBrowser: async () => makeCutOffBrowser(browser),
      }))
      cutOffResults.push(...moreResults)
    }
    for (const res of cutOffResults) {
      cutOffReport.checked += res.checked
      cutOffReport.ok &&= res.ok
      cutOffReport.findings.push(...res.findings)
    }

    const expectedIds = selected.map((p) => p.id)
    const completeness = verifyReceiptCompleteness(expectedIds, pageReceipts, roles, viewports)
    const opened = pageReceipts.filter((p) => p.visited && !p.cached).length
    const passed = pageReceipts.filter((p) => p.ok).length
    const failed = pageReceipts.length - passed
    const screensOk = completeness.ok && failed === 0 && cutOffReport.ok

    // Bedrock's own search can miss a Playwright download or google-chrome-stable.
    // Give the presser the browser and libraries that just opened these pages.
    const press = await runBedrockPress({
      baseUrl, outDir: workDir, browser, jobs: opts.jobs,
      env: { ...env, CHROME_PATH: executablePath, LD_LIBRARY_PATH: libraryPath },
      pages: pageReceipts.map(({ id, sample }, i) => {
        const route = routeOf(id)
        if (!opts.urlForPage) return { name: id, path: `/prove.html?sample=${sample}&role=owner&page=${encodeURIComponent(id)}#/${route}` }
        const url = new URL(opts.urlForPage({ baseUrl, page: selected[i], role: 'owner', viewport: viewports[0], sample, route }))
        return { name: id, path: url.pathname + url.search + url.hash }
      }),
    })
    const pressOk = press.ran ? press.ok === true : true

    // Hook for bos/test/journeys/run.mjs (called on --all; missing journeys NEVER count as pass in kit).
    let journeys
    if (opts.mode === 'all') {
      journeys = runJourneys({ root, made, outDir: workDir, env })
    } else {
      journeys = { ran: false, ok: null, status: 'skipped-non-all', note: `Journeys run on --all only (mode=${opts.mode}).` }
    }
    const journeysRequiredOk = opts.mode === 'all' ? (made && journeys.status === 'not-present' ? true : journeys.ok === true) : true

    const ok = screensOk && pressOk && journeysRequiredOk
    return {
      ok,
      mode: opts.mode,
      ...(shared ? { sharedChange: shared } : {}),
      startedAt,
      durationMs: Date.now() - startedMs,
      browser: executablePath,
      appMode: made ? 'client-app' : 'kit',
      viewports: viewports.map((v) => `${v.width}x${v.height}`),
      roles,
      screens: {
        total: expectedIds.length,
        opened,
        passed,
        failed,
        ...(receipts.used ? { cached: receipts.used } : {}), // `opened` counts the ones opened now
        ok: screensOk,
      },
      receipts,
      completeness,
      press,
      journeys,
      cutOff: cutOffReport,
      peakMiB: Math.round(process.resourceUsage().maxRSS / 1024), // this process alone: no browser, no build
      pages: pageReceipts,
      ...(appOpens && { appOpens }),
    }
  } finally {
    if (appOpensPromise) await appOpensPromise.catch(() => {})
    if (browser && ownsBrowser) await browser.close().catch(() => {})
    if (server) await server.close().catch(() => {})
    if (built) built.cleanup()
    rmSync(workDir, { recursive: true, force: true })
  }
}

function formatSummary(receipt) {
  const lines = []
  if (receipt.error) {
    lines.push(`FAIL prove-screens: ${receipt.error}`)
    return lines.join('\n')
  }
  for (const p of receipt.pages) {
    if (p.ok) {
      lines.push(`PASS  ${p.id} (${p.views.length} views, ${p.clicksRun} clicks${p.cached ? `, not opened again: nothing it is made of changed since ${p.cached}` : ''})`)
    } else {
      const sample = p.findings.slice(0, 3).map((f) => `[${f.role} ${f.viewport}] ${f.code}: ${f.detail}`).join(' ; ')
      lines.push(`FAIL  ${p.id} (${p.findings.length} finding(s)): ${sample}`)
    }
  }
  if (!receipt.completeness.ok) {
    lines.push(`FAIL  completeness: ${receipt.completeness.reason}`)
  }
  if (receipt.cutOff && !receipt.cutOff.ok) {
    lines.push(`FAIL  cut-off: ${receipt.cutOff.findings.filter((f) => !f.ok).length} page(s) failed cut-off check`)
  }
  if (receipt.press && !receipt.press.ran) {
    lines.push(`NOTE  press: ${receipt.press.note}`)
  } else if (receipt.press && !receipt.press.ok) {
    lines.push(`FAIL  press: ${receipt.press.error ?? 'button press run failed'}`)
  }
  if (receipt.mode === 'all') {
    if (!receipt.journeys.ran) {
      lines.push(`WARN  ${receipt.journeys.note}`)
    } else if (!receipt.journeys.ok) {
      lines.push(`FAIL  journeys: ${receipt.journeys.lastLine || 'journey runner failed'}`)
    } else {
      lines.push(`PASS  journeys: ${receipt.journeys.lastLine || 'all journeys passed'}`)
    }
  }
  const sec = (receipt.durationMs / 1000).toFixed(1)
  lines.push(
    `${receipt.ok ? 'PASS' : 'FAIL'} prove-screens (${receipt.mode}): ${receipt.screens.opened}/${receipt.screens.total} opened, `
      + `${receipt.screens.passed} passed, ${receipt.screens.failed} failed`
      + (receipt.screens.cached ? `, ${receipt.screens.cached} not opened again, on their receipts (--no-cache opens them)` : '')
      + (receipt.mode === 'all' ? `, journeys=${receipt.journeys.status}` : '')
      + ` (${sec}s)`,
  )
  return lines.join('\n')
}

export async function main(argv = process.argv.slice(2)) {
  try { setPriority(10) } catch { /* ignore if unsupported */ }
  let parsed
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: false,
      strict: true,
      options: {
        all: { type: 'boolean', default: false },
        'check-opens': { type: 'boolean', default: false },
        changed: { type: 'string' },
        only: { type: 'string' },
        json: { type: 'string' },
        jobs: { type: 'string' },
        'no-cache': { type: 'boolean', default: false },
        help: { type: 'boolean', short: 'h', default: false },
      },
    })
  } catch (err) {
    console.error(`prove-screens: ${err.message}\n${USAGE}`)
    return 2
  }
  const { values } = parsed
  if (values.help) {
    console.log(USAGE)
    return 0
  }
  const chosenModes = [values.all && 'all', values.changed !== undefined && 'changed', values.only !== undefined && 'only'].filter(Boolean)
  if (chosenModes.length !== 1) {
    console.error(`prove-screens: choose exactly one of --all, --changed <base>, or --only <page>\n${USAGE}`)
    return 2
  }
  const mode = chosenModes[0]
  const jobs = values.jobs ? Math.max(1, Number(values.jobs) || 1) : undefined

  try {
    const receipt = await proveScreens({
      mode,
      only: values.only,
      changedBase: values.changed,
      checkOpens: values['check-opens'],
      jobs,
      noCache: values['no-cache'],
    })
    if (values.json) {
      if (values.json === '-') {
        process.stdout.write(`${JSON.stringify(receipt, null, 2)}\n`)
      } else {
        const outPath = resolve(values.json)
        mkdirSync(dirname(outPath), { recursive: true })
        writeFileSync(outPath, `${JSON.stringify(receipt, null, 2)}\n`)
        console.log(formatSummary(receipt))
      }
    } else {
      console.log(formatSummary(receipt))
    }
    return receipt.ok ? 0 : 1
  } catch (err) {
    const message = String(err?.message ?? err)
    const failReceipt = {
      ok: false,
      mode,
      startedAt: new Date().toISOString(),
      error: message,
      screens: { total: 0, opened: 0, passed: 0, failed: 0, ok: false },
    }
    if (values.json && values.json !== '-') {
      const outPath = resolve(values.json)
      mkdirSync(dirname(outPath), { recursive: true })
      writeFileSync(outPath, `${JSON.stringify(failReceipt, null, 2)}\n`)
    }
    console.error(`FAIL prove-screens: ${message}`)
    return 1
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  main().then((code) => { process.exitCode = code })
}
