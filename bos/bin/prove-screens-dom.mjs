#!/usr/bin/env node
// Tier 1, CLASS A ONLY: every Agency OS page as owner and staff in a pretend browser (happy-dom), in seconds, while you work.
// It does NOT replace the Tier 2 gate, prove-screens.mjs, which opens the pages in a real Chrome. There is no layout here, no styles and no pixels: whether something is cut off,
// covered, off the screen, too wide, the wrong colour, or works when it is pressed is NOT checked and NOT claimed. Green here is never a reason to leave Tier 2 out.
//   node bos/bin/prove-screens-dom.mjs [--only <page[,page...]>] [--json <file>] [--jobs <n>]
//   node bos/bin/prove-screens-dom.mjs --dist <folder>   on a build that is there already (the folder with prove.html), without building again
// What it does check, on every page and role: it comes up (no crash, no error boundary, no outline left, not "not here"), it throws and writes no error, every button, tab
// and link has a name a screen reader can say, and it asks nothing of any server (there is none: such a request is refused and told).
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { format, parseArgs } from 'node:util'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'

const ME = fileURLToPath(import.meta.url)
export const DOM_ROLES = ['owner', 'staff']
export const SCOPE = 'Class A only: no layout, no styles, no pixels, no presses. Does not replace prove-screens.mjs (Tier 2, real Chrome).'
/** How long one page may take before it counts as never finished. */
const PAGE_MS = 20_000
/** Without a change to the page and without another of its scripts being read for this long, it is done. */
const QUIET_MS = 40

/** In a worker: a window for the app to live in, laid over this thread's own globals, and what the app says while it runs. */
async function pretendBrowser(url) {
  const { Window } = await import('happy-dom')
  const window = new Window({ url, width: 1440, height: 900, settings: { disableCSSFileLoading: true, disableJavaScriptFileLoading: true, disableIframePageLoading: true, handleDisabledFileLoadingAsSuccess: true, device: { prefersReducedMotion: 'reduce' } } })
  const said = [], say = (code, detail) => said.push({ code, detail: String(detail).split('\n').slice(0, 3).join(' | ').slice(0, 400) })
  const own = new Set(['globalThis', 'global', 'process', 'Buffer', 'console', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'queueMicrotask', 'structuredClone', 'performance', 'crypto', 'WebAssembly', 'TextEncoder', 'TextDecoder', 'MessageChannel', 'MessagePort', 'undefined', 'NaN', 'Infinity', 'eval', 'require', 'module', 'exports'])
  const language = new Set(['Object', 'Function', 'Array', 'Number', 'Boolean', 'String', 'Symbol', 'Date', 'Promise', 'RegExp', 'Error', 'AggregateError', 'EvalError', 'RangeError', 'ReferenceError', 'SyntaxError', 'TypeError', 'URIError', 'JSON', 'Math', 'Intl', 'ArrayBuffer', 'Atomics', 'Uint8Array', 'Int8Array', 'Uint16Array', 'Int16Array', 'Uint32Array', 'Int32Array', 'Float32Array', 'Float64Array', 'Uint8ClampedArray', 'BigUint64Array', 'BigInt64Array', 'BigInt', 'DataView', 'Map', 'Set', 'WeakMap', 'WeakSet', 'WeakRef', 'Proxy', 'Reflect', 'parseInt', 'parseFloat', 'isNaN', 'isFinite', 'decodeURI', 'decodeURIComponent', 'encodeURI', 'encodeURIComponent', 'escape', 'unescape'])
  const names = new Set(); for (let at = window; at && at !== Object.prototype; at = Object.getPrototypeOf(at)) for (const name of Object.getOwnPropertyNames(at)) names.add(name)
  for (const name of names) {
    if (own.has(name) || language.has(name) || name === 'constructor') continue
    const value = window[name], method = typeof value === 'function' && !/^[A-Z]/.test(name)
    Object.defineProperty(globalThis, name, { configurable: true, get: () => (method ? bound(name) : window[name]), set: (next) => { window[name] = next; if (method) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: next }) } })
  }
  const held = new Map(); function bound(name) { if (!held.has(name)) held.set(name, window[name].bind(window)); return held.get(name) }
  const put = (name, value) => { for (const at of [globalThis, window]) Object.defineProperty(at, name, { configurable: true, writable: true, value }) }
  for (const name of ['window', 'self', 'top', 'parent']) Object.defineProperty(globalThis, name, { configurable: true, value: globalThis })
  // Frames are drawn by nobody, so the next one is there at once. What waits for an idle moment is only fetched ahead: each page fetches its own here.
  let frame = 0; const frames = new Map()
  put('requestAnimationFrame', (run) => { const id = ++frame; frames.set(id, setTimeout(() => { frames.delete(id); run(performance.now()) }, 1)); return id })
  put('cancelAnimationFrame', (id) => { clearTimeout(frames.get(id)); frames.delete(id) })
  put('requestIdleCallback', () => 0); put('cancelIdleCallback', () => {})
  // There is no server. What asks for one is refused as a browser without a network refuses it, and told.
  const refuse = (what, address) => { say('offline-request', `${what} ${address}`); return new TypeError('Failed to fetch') }
  put('fetch', async (asked, init) => { throw refuse(init?.method ?? asked?.method ?? 'GET', asked?.url ?? asked) })
  put('XMLHttpRequest', class { constructor() { throw refuse('XMLHttpRequest', '') } })
  for (const name of ['WebSocket', 'EventSource', 'Worker', 'SharedWorker']) if (name in globalThis || name !== 'SharedWorker') put(name, class { constructor(address) { throw refuse(name, address) } })
  Object.defineProperty(window.navigator, 'sendBeacon', { configurable: true, value: (address) => { refuse('sendBeacon', address); return false } })
  put('print', () => {})
  // What every browser has and happy-dom 21 has not.
  if (!window.CSSStyleDeclaration.prototype[Symbol.iterator]) window.CSSStyleDeclaration.prototype[Symbol.iterator] = function* () { for (let at = 0; at < this.length; at++) yield this.item(at) }
  if (!('FontFace' in window)) put('FontFace', class { constructor(family) { this.family = family; this.status = 'loaded'; this.loaded = Promise.resolve(this) } async load() { return this } })
  if (!window.document.fonts) Object.defineProperty(window.document, 'fonts', { configurable: true, value: Object.assign(new Set(), { status: 'loaded', load: async () => [], check: () => true, addEventListener() {}, removeEventListener() {} }) })
  if (!window.document.fonts.ready) window.document.fonts.ready = Promise.resolve(window.document.fonts)
  const uncaught = (error) => say('page-error', error?.message ?? error)
  put('reportError', uncaught)
  window.addEventListener('error', (event) => uncaught(event.error ?? event.message)); window.addEventListener('unhandledrejection', (event) => uncaught(event.reason))
  process.on('uncaughtException', uncaught); process.on('unhandledRejection', uncaught)
  console.error = (...words) => say('console-error', format(...words)); for (const quiet of ['log', 'info', 'warn', 'debug']) console[quiet] = () => {}
  // A style or a script fetched ahead by a <link> is not read here; the app waits for its `load`. A script that is not there still fails when it is imported.
  const head = window.document.head, append = head.appendChild.bind(head)
  head.appendChild = (node) => { if (node.localName !== 'link') return append(node); queueMicrotask(() => node.dispatchEvent(new window.Event('load'))); return node }
  return { window, said, uncaught }
}

/** What is on the page now. No size and no style is asked for, as there is none. */
function readPage(document) {
  const hidden = (el) => el.closest('[aria-hidden="true"],[hidden],[inert]'), words = (el) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim()
  const nameOf = (el) => (el.getAttribute('aria-label') ?? '').trim() || (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean).map((id) => words(document.getElementById(id))).join(' ').trim() || words(el) || (el.getAttribute('title') ?? '').trim() || (el.querySelector('img[alt]')?.getAttribute('alt') ?? '').trim() || words(el.querySelector('svg title'))
  const controls = [...document.querySelectorAll('button, a[href], [role="button"], [role="tab"]')].filter((el) => !hidden(el))
  const broke = document.querySelector('[data-scene="offline"]'), gone = document.querySelector('[data-not-here]')
  return {
    textLen: words(document.body).length, controls: controls.length,
    unnamed: controls.filter((el) => !nameOf(el)).map((el) => `${el.localName}${el.id ? `#${el.id}` : ''}${el.className ? `.${String(el.className).split(/\s+/)[0]}` : ''}`).slice(0, 10),
    boundary: Boolean(broke && /this page broke|trang này bị lỗi/i.test(broke.textContent)) || /\bthis page broke\b|trang này bị lỗi/i.test(document.body.textContent),
    outline: Boolean(document.querySelector('[data-outline]')),
    notHere: gone ? gone.getAttribute('data-not-here') || 'gone' : null,
  }
}

/** One lane in its own thread: one sample and one role, one page after another in one running app, as a person clicks through the menu. */
async function runLane({ distDir, entry, sample, role, pages }) {
  const { registerHooks } = await import('node:module')
  let changed = performance.now()
  registerHooks?.({ load(url, context, next) { changed = performance.now(); const read = next(url, context); changed = performance.now(); return read } })
  const first = pages[0], { window, said, uncaught } = await pretendBrowser(`http://127.0.0.1/prove.html?sample=${sample}&role=${role}&page=${encodeURIComponent(first.id)}#/${first.route}`)
  const { document } = window
  document.body.innerHTML = '<div id="root" aria-busy="true"></div>'
  new window.MutationObserver(() => { changed = performance.now() }).observe(document, { subtree: true, childList: true, characterData: true })
  const pause = (ms) => new Promise((done) => setTimeout(done, ms)), until = async (is, limit) => { while (!is()) { if (performance.now() > limit) return false; await pause(2) } return true }
  const read = pathToFileURL(join(distDir, entry)).href
  let running = false
  for (const page of pages) {
    const began = performance.now(), limit = began + PAGE_MS
    parentPort.postMessage({ at: page.id })
    said.length = 0; changed = began
    try {
      if (!running) { await import(read); running = await until(() => globalThis.__proveReady === true || said.length > 0 && !document.getElementById('root').childElementCount, limit) && globalThis.__proveReady === true }
      else if (page.fresh) await Promise.race([globalThis.__proveReset(page.id, page.route), pause(PAGE_MS)])
      else globalThis.__proveOpen(page.id, page.route)
      changed = performance.now()
      if (running) await until(() => document.getElementById('root').childElementCount && !document.querySelector('[data-outline]') && performance.now() - changed >= QUIET_MS, limit)
    } catch (error) { uncaught(error) }
    const seen = readPage(document), findings = said.splice(0)
    if (!running) findings.push({ code: 'open-failed', detail: 'The app did not start' })
    if (seen.boundary) findings.push({ code: 'error-boundary', detail: 'Page rendered an error boundary' })
    if (seen.outline) findings.push({ code: 'blank-root', detail: 'Page stayed on loading outline skeleton' })
    if (!seen.textLen && !seen.controls) findings.push({ code: 'blank-root', detail: 'The page has no words and nothing to press' })
    for (const control of seen.unnamed) findings.push({ code: 'unlabeled-control', detail: control })
    const locked = role === 'staff' && seen.notHere === 'locked'
    if (seen.notHere && !locked) findings.push({ code: 'not-here', detail: `Page rendered NotHere (${seen.notHere})` })
    // The next page starts in an app that has not just broken.
    const next = pages[pages.indexOf(page) + 1]
    if (next && findings.length) next.fresh = true
    parentPort.postMessage({ view: { id: page.id, role, ok: !findings.length, ms: Math.round(performance.now() - began), textLen: seen.textLen, controls: seen.controls, ...(locked ? { note: 'locked-for-staff' } : {}), findings } })
    if (!running) break // The rest of the lane is opened in a new thread.
  }
  parentPort.postMessage({ done: true })
}

/** One lane to its end. A thread that dies or hangs costs the page it was on, in words, and the rest goes on in a new one. */
async function laneOf(lane) {
  const views = []
  for (let left = lane.pages; left.length;) {
    const done = await new Promise((over) => {
      const got = [], worker = new Worker(ME, { workerData: { ...lane, pages: left }, execArgv: ['--no-warnings'], stdout: true, stderr: true })
      let timer, at = left[0].id
      const end = (why) => { clearTimeout(timer); void worker.terminate(); over({ got, at, why }) }, wind = () => { clearTimeout(timer); timer = setTimeout(end, PAGE_MS * 2.5, `did not finish in ${PAGE_MS * 2.5 / 1000} s`) }
      wind()
      worker.on('message', (said) => { wind(); if (said.at) at = said.at; if (said.view) got.push(said.view); if (said.done) end() })
      worker.on('error', (error) => end(String(error?.message ?? error))); worker.on('exit', (code) => end(`its thread ended (${code})`))
    })
    views.push(...done.got)
    const seen = new Set(done.got.map((one) => one.id))
    if (done.why && !seen.has(done.at)) { views.push({ id: done.at, role: lane.role, ok: false, ms: 0, textLen: 0, controls: 0, findings: [{ code: 'open-failed', detail: done.why }] }); seen.add(done.at) }
    if (!seen.size) { views.push({ id: left[0].id, role: lane.role, ok: false, ms: 0, textLen: 0, controls: 0, findings: [{ code: 'open-failed', detail: 'nothing was read' }] }); seen.add(left[0].id) }
    left = left.filter((one) => !seen.has(one.id))
  }
  return views
}

/** The script a built page starts with. */
export const entryOf = (distDir) => { const found = /<script type="module"[^>]*src="\/([^"]+)"/.exec(readFileSync(join(distDir, 'prove.html'), 'utf8'))?.[1]; if (!found) throw new Error('the build has no script to start with'); return found }

/** Every page given, in every role, in the pretend browser. `pages`: `{ id, route, sample }`. */
export async function proveDom({ distDir, pages, roles = DOM_ROLES, jobs = Number(process.env.PROVE_DOM_JOBS) || Math.max(2, Math.min(8, availableParallelism() - 1)) }) {
  if (!pages.length) throw new Error('Zero pages to look at (refusing to pass by skipping)')
  const started = performance.now(), entry = entryOf(distDir), groups = []
  for (const sample of new Set(pages.map((one) => one.sample))) for (const role of roles) groups.push({ sample, role, pages: pages.filter((one) => one.sample === sample) })
  // Every lane builds its sample once, so there are as many lanes as threads, the long ones cut up.
  const total = pages.length * roles.length, lanes = groups.flatMap(({ pages: all, ...group }) => { const count = Math.max(1, Math.min(all.length, Math.round(jobs * all.length / total))); return Array.from({ length: count }, (_, n) => ({ distDir, entry, ...group, pages: all.filter((_, i) => i % count === n).map(({ id, route }) => ({ id, route })) })) }).sort((a, b) => b.pages.length - a.pages.length)
  const views = []; let next = 0
  await Promise.all(Array.from({ length: Math.min(jobs, lanes.length) }, async () => { while (next < lanes.length) views.push(...await laneOf(lanes[next++])) }))
  const out = pages.map(({ id }) => { const mine = roles.map((role) => views.find((one) => one.id === id && one.role === role)); return { id, ok: mine.every((one) => one?.ok === true), views: mine.filter(Boolean), findings: mine.flatMap((one, n) => (one ? one.findings.map((each) => ({ ...each, role: one.role })) : [{ code: 'open-failed', detail: 'never opened', role: roles[n] }])) } })
  return { ok: out.every((one) => one.ok), tier: 1, scope: SCOPE, roles, runMs: Math.round(performance.now() - started), screens: { total: pages.length, passed: out.filter((one) => one.ok).length, failed: out.filter((one) => !one.ok).length, views: views.length }, pages: out }
}

export async function main(argv = process.argv.slice(2)) {
  const usage = readFileSync(ME, 'utf8').split('\n').slice(1, 9).map((line) => line.replace(/^\/\/ ?/, '')).join('\n')
  let values
  try { ({ values } = parseArgs({ args: argv, options: { only: { type: 'string' }, json: { type: 'string' }, jobs: { type: 'string' }, dist: { type: 'string' }, help: { type: 'boolean', short: 'h' } } })) } catch (error) { console.error(`prove-screens-dom: ${error.message}\n${usage}`); return 2 }
  if (values.help) { console.log(usage); return 0 }
  try {
    await import('happy-dom').catch(() => { throw new Error('happy-dom is not installed, so nothing was looked at: npm install --save-dev happy-dom') })
    const { APP_ROOT, buildInItsOwnProcess, discoverPages, pagesWithSamples, selectPages } = await import('./prove-screens.mjs')
    const all = discoverPages(), { pages } = selectPages({ mode: values.only === undefined ? 'all' : 'only', only: values.only, allPages: all })
    const started = Date.now(), built = values.dist ? { distDir: resolve(values.dist), cleanup() {} } : buildInItsOwnProcess({ root: APP_ROOT }), buildMs = values.dist ? 0 : Date.now() - started
    let result
    try { result = { ...await proveDom({ distDir: built.distDir, pages: pagesWithSamples(pages).map(({ page, sample, route }) => ({ id: page.id, sample, route })), ...(values.jobs ? { jobs: Math.max(1, Number(values.jobs) || 1) } : {}) }), buildMs } } finally { built.cleanup() }
    if (values.json) { mkdirSync(dirname(resolve(values.json)), { recursive: true }); writeFileSync(resolve(values.json), `${JSON.stringify(result, null, 1)}\n`) }
    for (const page of result.pages) if (!page.ok) console.log(`FAIL  ${page.id}: ${page.findings.slice(0, 3).map((one) => `[${one.role}] ${one.code}: ${one.detail}`).join(' ; ')}`)
    console.log(`${result.ok ? 'PASS' : 'FAIL'} prove-screens-dom: ${result.screens.passed}/${result.screens.total} pages as ${result.roles.join(' and ')} in ${(result.runMs / 1000).toFixed(1)} s${buildMs ? `, after a build of ${(buildMs / 1000).toFixed(1)} s` : ''}. ${SCOPE}`)
    return result.ok ? 0 : 1
  } catch (error) { console.error(`FAIL prove-screens-dom: ${error?.message ?? error}`); return 1 }
}

if (!isMainThread && workerData?.entry) await runLane(workerData)
else if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(ME)) process.exitCode = await main()
