#!/usr/bin/env node
// Shared journey runner for Agency OS (`packages/siso-blocks/bos/test/journeys/run.mjs`).
// - Every journey is pinned below by its id (its file name without `.mjs`). A pinned one whose file is gone or renamed is MISSING
//   and fails the run, whatever else is in the folder. To rename or retire one, change its line in PINNED in the same commit.
// - A journey file nobody pinned still runs, and is named, so somebody pins it.
// - Accepts optional positional name filters (file, stem, id, or substring) to run only matching journeys.
// - Supports `--json <file>` (or `--json=<file>`) to write a structured JSON report.
// - Runs at most 2 journeys at a time (building the fresh shop app once when shop journeys run).
// - Prints one line per journey and `<passed> of <total>: <percent>%` as its last line.
// - Exits non-zero whenever any journey fails, is skipped, times out, or when zero journeys match.
import { spawn } from 'node:child_process'
import { mkdirSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildFreshApp } from './lib.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))

export const PINNED = {
  '01-chat-order-to-paid': 'Shop 1: Chat order -> deposit -> purchase -> receive -> pay rest',
  '02-below-cost-block': 'Shop 2: Below-cost block for seller, override for owner',
  '03-return-and-debt': 'Shop 3: Return and invoice-based customer debt',
  '04-accountant-day-close': 'Shop 4: Bank transfer, promise & cancel, supplier pay',
  '05-supplier-sheet-bulk-undo': 'Shop 5: Supplier sheet bulk approve, undo one, selling prices intact',
  '06-stock-count-approval': 'Shop 6: Stock count variance needing owner approval',
  '07-publish-and-web-order': 'Shop 7: Write product, check papers, publish, web order keeps fee',
  '08-owner-day-and-profit': 'Shop 8: Owner day by channel/seller, owed, profit wall',
  '09-sell-from-supplier': 'Shop 9: Sell from a supplier, new product approved, buyer details fixed',
  '10-one-day': 'Shop 10: One day in one shop, the owner\'s figures agree in the evening',
  '11-counter-sale-and-close': 'Shop 11: Cash sale with change, transfer sale, drawer counted and closed',
  '12-xin-ban-and-colours': 'Shop 12: Xin bán by a product staffer, the deputy says yes or no, a seller with no page has no button, colours of one line share its buying price',
  'agency-lead-to-signed': 'Agency 1: Lead to signed proposal',
  'agency-project-to-approved': 'Agency 2: Project to approved work',
  'agency-time-to-invoice': 'Agency 3: Time to invoice',
  'agency-invoice-to-paid': 'Agency 4: Invoice to paid',
  'agency-monthly-report': 'Agency 5: Monthly client report',
  'agency-support-request': 'Agency 6: Support request',
  'agency-hire-freelancer': 'Agency 7: Hire and pay a freelancer',
  'agency-month-end': 'Agency 8: Pay staff and month-end close',
}

const MISSING = 'pinned, but its file is not here'

/** A journey that goes through several others gets the time of so many. */
const LONG = { '10-one-day': 4 }

function parseArgs(argv) {
  let jsonOut = null
  let concurrency = 2
  let timeoutMs = 150_000
  const filters = []
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--json') {
      jsonOut = argv[++i]
      if (!jsonOut) throw new Error('--json requires a file path')
    } else if (arg.startsWith('--json=')) {
      jsonOut = arg.slice('--json='.length)
      if (!jsonOut) throw new Error('--json requires a file path')
    } else if (arg === '--concurrency') {
      concurrency = Math.max(1, Math.min(2, Number(argv[++i]) || 2))
    } else if (arg.startsWith('--concurrency=')) {
      concurrency = Math.max(1, Math.min(2, Number(arg.slice('--concurrency='.length)) || 2))
    } else if (arg === '--timeout') {
      timeoutMs = Math.max(10_000, Number(argv[++i]) || 150_000)
    } else if (arg.startsWith('--timeout=')) {
      timeoutMs = Math.max(10_000, Number(arg.slice('--timeout='.length)) || 150_000)
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`)
    } else {
      filters.push(arg)
    }
  }
  return { jsonOut, concurrency, timeoutMs, filters }
}

const isHelperFile = (file) =>
  !file.endsWith('.mjs') ||
  file === 'run.mjs' ||
  file === 'lib.mjs' ||
  file.endsWith('-lib.mjs') ||
  file.startsWith('_')

const isShopFile = (file) => /^\d+-.*\.mjs$/.test(file)
const isAgencyFile = (file) => file.startsWith('agency-') && file.endsWith('.mjs')

/** Every pinned journey, there or not, and every file nobody pinned. Looked up by id: a new file never stands in for a missing one. */
export function discoverJourneys(folder = HERE, pinned = PINNED) {
  const found = new Set(readdirSync(folder).filter((file) => !isHelperFile(file)).map((file) => file.replace(/\.mjs$/, '')))
  return [...new Set([...Object.keys(pinned), ...[...found].sort((a, b) => a.localeCompare(b))])].map((id) => {
    const file = `${id}.mjs`
    return {
      id,
      file: found.has(id) ? file : null,
      kind: isShopFile(file) ? 'shop' : isAgencyFile(file) ? 'agency' : 'other',
      name: pinned[id] ?? id,
      pinned: Object.hasOwn(pinned, id),
      runnable: found.has(id),
    }
  })
}

function matchesFilter(journey, raw) {
  const needle = raw.replace(/\.mjs$/, '').toLowerCase()
  return (
    journey.id.toLowerCase() === needle ||
    (journey.file && journey.file.toLowerCase() === raw.toLowerCase()) ||
    journey.id.toLowerCase().includes(needle) ||
    journey.name.toLowerCase().includes(needle)
  )
}

function runOne(journey, shopAppDir, timeoutMs) {
  return new Promise((resolveRun) => {
    const start = Date.now()
    const env = { ...process.env }
    if (journey.kind === 'shop' && shopAppDir) {
      env.JOURNEY_APP_DIR = shopAppDir
    } else {
      delete env.JOURNEY_APP_DIR
    }
    const child = spawn(process.execPath, ['--no-warnings', join(HERE, journey.file)], {
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let out = ''
    let err = ''
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      child.kill('SIGKILL')
    }, timeoutMs)
    child.stdout.on('data', (c) => { out += c.toString() })
    child.stderr.on('data', (c) => { err += c.toString() })
    child.once('exit', (code) => {
      clearTimeout(timer)
      const ms = Date.now() - start
      const lastLine = out.trim().split('\n').at(-1) ?? ''
      let parsed = null
      try { parsed = JSON.parse(lastLine) } catch { /* non-json failure */ }
      const jsonOk = parsed && typeof parsed.ok === 'boolean' ? parsed.ok : null
      if (timedOut) {
        resolveRun({
          journey,
          status: 'timeout',
          ok: false,
          ms,
          step: parsed?.step ?? 'timeout',
          error: `timed out after ${Math.round(timeoutMs / 1000)}s`,
        })
      } else if (code === 0 && (jsonOk === true || jsonOk === null)) {
        resolveRun({ journey, status: 'pass', ok: true, ms, step: parsed?.step ?? 'done', detail: parsed ?? { ok: true } })
      } else {
        resolveRun({
          journey,
          status: 'fail',
          ok: false,
          ms,
          step: parsed?.step ?? 'unknown',
          error: parsed?.error ?? (err.trim().split('\n')[0] || lastLine || `exit ${code}`),
        })
      }
    })
  })
}

async function runPool(items, concurrency, fn) {
  const results = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (next < items.length) {
        const idx = next++
        results[idx] = await fn(items[idx])
      }
    }),
  )
  return results
}

function writeJsonReport(jsonOut, payload) {
  if (!jsonOut) return
  const abs = resolve(process.cwd(), jsonOut)
  mkdirSync(dirname(abs), { recursive: true })
  writeFileSync(abs, JSON.stringify(payload, null, 2) + '\n', 'utf8')
}

async function main() {
  const { jsonOut, concurrency, timeoutMs, filters } = parseArgs(process.argv.slice(2))
  const all = discoverJourneys()
  const selected = filters.length
    ? all.filter((j) => filters.some((f) => matchesFilter(j, f)))
    : all

  const runnableSelected = selected.filter((j) => j.runnable)
  if (!selected.length || !runnableSelected.length) {
    const msg = !selected.length
      ? (filters.length ? `No journeys matched: ${filters.join(', ')}` : 'No journey files found')
      : `No runnable journey files matched: ${filters.join(', ')}`
    console.error(msg)
    const total = selected.length
    const summary = `0 of ${total}: 0%`
    writeJsonReport(jsonOut, {
      ok: false,
      passed: 0,
      failed: 0,
      timedOut: 0,
      skipped: selected.length,
      missing: selected.map((j) => j.id),
      total,
      percent: 0,
      summary,
      error: msg,
      journeys: selected.map((j) => ({ id: j.id, file: j.file, name: j.name, status: 'missing', ms: 0, error: MISSING })),
    })
    console.log(summary)
    process.exitCode = 1
    return
  }

  const needsShopBuild = runnableSelected.some((j) => j.kind === 'shop')
  const built = needsShopBuild ? buildFreshApp() : { appDir: null, owned: false }
  try {
    const ran = await runPool(runnableSelected, concurrency, (journey) => runOne(journey, built.appDir, timeoutMs * (LONG[journey.id] ?? 1)))
    const byId = new Map(ran.map((r) => [r.journey.id, r]))

    let passed = 0
    let failed = 0
    let timedOut = 0
    let skipped = 0
    const reportJourneys = []

    for (const j of selected) {
      if (!j.runnable) {
        skipped++
        console.log(`MISS  ${j.name} — ${j.id}.mjs: ${MISSING}`)
        reportJourneys.push({ id: j.id, file: null, name: j.name, status: 'missing', ms: 0, step: null, error: MISSING })
        continue
      }
      const r = byId.get(j.id)
      if (r.status === 'pass') {
        passed++
        console.log(`PASS  ${j.name} (${(r.ms / 1000).toFixed(1)}s)`)
        reportJourneys.push({ id: j.id, file: j.file, name: j.name, status: 'pass', ms: r.ms, step: r.step, detail: r.detail })
      } else if (r.status === 'timeout') {
        timedOut++
        console.log(`FAIL  ${j.name} — timed out at ${r.step}: ${r.error}`)
        reportJourneys.push({ id: j.id, file: j.file, name: j.name, status: 'timeout', ms: r.ms, step: r.step, error: r.error })
      } else {
        failed++
        console.log(`FAIL  ${j.name} — stopped at ${r.step}: ${r.error}`)
        reportJourneys.push({ id: j.id, file: j.file, name: j.name, status: 'fail', ms: r.ms, step: r.step, error: r.error })
      }
    }

    for (const j of selected) if (!j.pinned) console.log(`NOTE  ${j.id} is not in PINNED: nobody would miss it if it went`)
    const total = selected.length
    const pct = total > 0 ? Math.round((passed / total) * 100) : 0
    const summary = `${passed} of ${total}: ${pct}%`
    const allOk = passed === total && failed === 0 && timedOut === 0 && skipped === 0 && total > 0

    writeJsonReport(jsonOut, {
      ok: allOk,
      passed,
      failed,
      timedOut,
      skipped,
      missing: selected.filter((j) => !j.runnable).map((j) => j.id),
      unpinned: selected.filter((j) => !j.pinned).map((j) => j.id),
      total,
      percent: pct,
      summary,
      journeys: reportJourneys,
    })

    console.log(summary)
    process.exitCode = allOk ? 0 : 1
  } finally {
    if (built.owned && built.appDir) rmSync(built.appDir, { recursive: true, force: true })
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main().catch((err) => {
  console.error(err?.message ?? err)
  process.exitCode = 1
})
