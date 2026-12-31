#!/usr/bin/env node
// Applies one (or a non-conflicting batch of) planted fault(s) to packages/siso-blocks,
// runs vitest against importing tests (direct/expected first, then all transitive importers)
// or against the full suite, compares per-test failures against an unmutated baseline so
// already-red checks never count, restores every file byte-for-byte, and verifies the git
// tree is clean after every run.
//
// Usage:
//   node bos/test/slips/run.mjs --check-anchors
//   node bos/test/slips/run.mjs --only id1,id2 --out bos/test/slips/results.json
//   node bos/test/slips/run.mjs --save-baseline /tmp/base.json [--shard 1/4]
//   node bos/test/slips/run.mjs --combined --only id1,id2 --baseline /tmp/base.json [--shard 1/4]

import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { FAULTS } from './faults.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const PKG_ROOT = resolve(HERE, '../../..')
const VITEST_BIN = resolve(PKG_ROOT, 'node_modules/.bin/vitest')
const ENV = { ...process.env, TZ: 'UTC', NODE_OPTIONS: '--max-old-space-size=2048' }

function gitStatusDirty(relPath) {
  return execFileSync('git', ['-C', PKG_ROOT, 'status', '--porcelain', '--', relPath], { encoding: 'utf8' }).trim()
}

function applyOnce(source, fault) {
  const idx = source.indexOf(fault.before)
  if (idx < 0) throw new Error(`${fault.id}: anchor not found in ${fault.file}`)
  if (source.indexOf(fault.before, idx + fault.before.length) >= 0) {
    throw new Error(`${fault.id}: anchor matched more than once in ${fault.file}`)
  }
  if (fault.before === fault.after) throw new Error(`${fault.id}: before equals after`)
  return source.slice(0, idx) + fault.after + source.slice(idx + fault.before.length)
}

function buildReverseImportGraph() {
  const allFiles = []
  function walk(dir) {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === 'dist' || e.name === '.git') continue
      const p = join(dir, e.name)
      if (e.isDirectory()) walk(p)
      else if (/\.(ts|tsx|js|mjs|cjs)$/.test(e.name)) allFiles.push(p)
    }
  }
  walk(PKG_ROOT)

  const importRe = /(?:from|import|export\s+\*?\s*from)\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g
  const resolveImport = (fromFile, spec) => {
    let base = null
    if (spec.startsWith('.')) base = resolve(dirname(fromFile), spec)
    else if (spec === '@siso-blocks/bos') base = join(PKG_ROOT, 'bos/src/index.ts')
    else if (spec === '@siso-blocks/bos/desk') base = join(PKG_ROOT, 'bos/src/desk/index.ts')
    else if (spec === '@siso-blocks/ui') base = join(PKG_ROOT, 'ui/src/index.ts')
    else return null
    const candidates = [
      base,
      `${base}.ts`,
      `${base}.tsx`,
      `${base}.js`,
      `${base}.mjs`,
      join(base, 'index.ts'),
      join(base, 'index.tsx'),
    ]
    if (base.endsWith('.js')) candidates.push(`${base.slice(0, -3)}.ts`, `${base.slice(0, -3)}.tsx`)
    for (const c of candidates) if (existsSync(c) && statSync(c).isFile()) return c
    return null
  }

  const rev = new Map()
  for (const f of allFiles) {
    const text = readFileSync(f, 'utf8')
    let m
    while ((m = importRe.exec(text))) {
      const spec = m[1] || m[2]
      const target = resolveImport(f, spec)
      if (target) {
        if (!rev.has(target)) rev.set(target, new Set())
        rev.get(target).add(f)
      }
    }
  }
  return { allFiles, rev }
}

const isVitestFile = (rel) => /^[^/]+\/test\/.+\.test\.tsx?$/.test(rel) && !rel.startsWith('chat/')
const isNodeTestFile = (rel) => /^bin\/test\/.+\.test\.mjs$/.test(rel)

function findImportingTests(graph, faultFile) {
  const start = resolve(PKG_ROOT, faultFile)
  const dist = new Map([[start, 0]])
  const queue = [start]
  while (queue.length) {
    const cur = queue.shift()
    const d = dist.get(cur)
    for (const next of graph.rev.get(cur) || []) {
      if (!dist.has(next)) {
        dist.set(next, d + 1)
        queue.push(next)
      }
    }
  }
  const direct = []
  const transitive = []
  const nodeTests = []
  for (const [abs, d] of dist.entries()) {
    if (d === 0) continue
    const rel = relative(PKG_ROOT, abs)
    if (isVitestFile(rel)) {
      if (d === 1) direct.push(rel)
      transitive.push(rel)
    } else if (isNodeTestFile(rel)) {
      nodeTests.push(rel)
    }
  }
  direct.sort()
  transitive.sort()
  nodeTests.sort()
  return { direct, transitive, nodeTests }
}

function expandPatterns(allFiles, patterns) {
  const rels = allFiles.map((f) => relative(PKG_ROOT, f)).filter(isVitestFile)
  const matched = new Set()
  for (const pat of patterns || []) {
    if (!pat.includes('*')) {
      if (existsSync(resolve(PKG_ROOT, pat)) && isVitestFile(pat)) matched.add(pat)
      else if (pat.endsWith('/')) {
        for (const r of rels) if (r.startsWith(pat)) matched.add(r)
      }
      continue
    }
    const rx = new RegExp('^' + pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*/g, '.*').replace(/\*/g, '[^/]*') + '$')
    for (const r of rels) if (rx.test(r)) matched.add(r)
  }
  return [...matched].sort()
}

function runVitest(args, maxWorkers = 1) {
  const dir = mkdtempSync(join(tmpdir(), 'slips-'))
  const jsonFile = join(dir, 'report.json')
  try {
    const res = spawnSync(
      VITEST_BIN,
      [...args, '--run', '--project', 'blocks', `--maxWorkers=${maxWorkers}`, '--passWithNoTests', '--reporter=json', `--outputFile.json=${jsonFile}`],
      { cwd: PKG_ROOT, env: ENV, encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 },
    )
    let report = null
    try { report = JSON.parse(readFileSync(jsonFile, 'utf8')) } catch { report = null }
    const failed = new Map()
    let totalFiles = 0
    let totalTests = 0
    if (report?.testResults) {
      totalFiles = report.testResults.length
      for (const suite of report.testResults) {
        const rel = suite.name.startsWith(`${PKG_ROOT}/`) ? suite.name.slice(PKG_ROOT.length + 1) : suite.name
        if (suite.status === 'failed' && (!suite.assertionResults || !suite.assertionResults.length)) {
          failed.set(`${rel}::<suite>`, (suite.message || 'suite failed').split('\n')[0].slice(0, 200))
        }
        for (const t of suite.assertionResults ?? []) {
          totalTests += 1
          if (t.status === 'failed') {
            const msg = (t.failureMessages?.[0] || 'failed').split('\n')[0].slice(0, 200)
            failed.set(`${rel}::${t.fullName}`, msg)
          }
        }
      }
    } else if ((res.status ?? 1) !== 0) {
      failed.set('<vitest>::<crash>', (res.stderr || res.stdout || 'vitest exited non-zero without report').trim().slice(0, 200))
    }
    return { exitCode: res.status ?? 1, totalFiles, totalTests, failed }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

function runNodeTests(files) {
  if (!files.length) return { totalFiles: 0, failed: new Map() }
  const failed = new Map()
  for (const rel of files) {
    const res = spawnSync(process.execPath, ['--test', rel], { cwd: PKG_ROOT, env: ENV, encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 })
    if ((res.status ?? 1) !== 0) {
      const line = (res.stdout + '\n' + res.stderr).split('\n').find((l) => /not ok|Error|AssertionError/i.test(l)) || `exit ${res.status}`
      failed.set(`${rel}::node-test`, line.trim().slice(0, 200))
    }
  }
  return { totalFiles: files.length, failed }
}

function parseArgs(argv) {
  let only = null
  let checkAnchors = false
  let outFile = null
  let maxWorkers = 1
  let combined = false
  let saveBaseline = null
  let baselineFile = null
  let shard = null
  let skipTransitive = false
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--check-anchors') checkAnchors = true
    else if (a === '--only') only = new Set((argv[++i] || '').split(',').filter(Boolean))
    else if (a === '--out') outFile = argv[++i]
    else if (a === '--workers') maxWorkers = Number(argv[++i] || '1')
    else if (a === '--combined') combined = true
    else if (a === '--save-baseline') saveBaseline = argv[++i]
    else if (a === '--baseline') baselineFile = argv[++i]
    else if (a === '--shard') shard = argv[++i]
    else if (a === '--skip-transitive') skipTransitive = true
  }
  return { only, checkAnchors, outFile, maxWorkers, combined, saveBaseline, baselineFile, shard, skipTransitive }
}

const opts = parseArgs(process.argv.slice(2))
const selected = opts.only ? FAULTS.filter((f) => opts.only.has(f.id)) : FAULTS

// Always validate every anchor before touching disk.
for (const fault of selected) {
  const abs = resolve(PKG_ROOT, fault.file)
  const src = readFileSync(abs, 'utf8')
  applyOnce(src, fault)
}
if (opts.checkAnchors) {
  console.log(`All ${selected.length} fault anchors verified uniquely.`)
  process.exit(0)
}

if (opts.saveBaseline) {
  const args = opts.shard ? [`--shard=${opts.shard}`] : []
  const t0 = Date.now()
  const res = runVitest(args, opts.maxWorkers)
  const payload = {
    shard: opts.shard || 'all',
    ms: Date.now() - t0,
    totalFiles: res.totalFiles,
    totalTests: res.totalTests,
    failed: Object.fromEntries(res.failed.entries()),
  }
  writeFileSync(resolve(PKG_ROOT, opts.saveBaseline), JSON.stringify(payload, null, 2) + '\n', 'utf8')
  console.log(`Baseline (${payload.shard}): ${payload.totalFiles} files, ${payload.totalTests} tests, ${res.failed.size} baseline failures in ${(payload.ms / 1000).toFixed(1)}s`)
  process.exit(0)
}

if (opts.combined) {
  const files = new Set()
  for (const f of selected) {
    if (files.has(f.file)) throw new Error(`Combined mode cannot plant two faults in the same file: ${f.file}`)
    files.add(f.file)
    if (gitStatusDirty(f.file)) throw new Error(`Refusing to mutate dirty file: ${f.file}`)
  }
  const baseMap = new Map()
  if (opts.baselineFile) {
    const raw = JSON.parse(readFileSync(resolve(PKG_ROOT, opts.baselineFile), 'utf8'))
    for (const [k, v] of Object.entries(raw.failed || {})) baseMap.set(k, v)
  }
  const originals = new Map()
  const args = opts.shard ? [`--shard=${opts.shard}`] : []
  const t0 = Date.now()
  let after = null
  try {
    for (const f of selected) {
      const abs = resolve(PKG_ROOT, f.file)
      const orig = readFileSync(abs, 'utf8')
      originals.set(abs, { rel: f.file, orig })
      writeFileSync(abs, applyOnce(orig, f), 'utf8')
    }
    after = runVitest(args, opts.maxWorkers)
  } finally {
    for (const [abs, { rel, orig }] of originals.entries()) {
      writeFileSync(abs, orig, 'utf8')
      if (readFileSync(abs, 'utf8') !== orig) throw new Error(`Restore mismatch for ${rel}`)
      const dirty = gitStatusDirty(rel)
      if (dirty) throw new Error(`Tree not clean after combined run: ${dirty}`)
    }
  }
  const newFailures = [...after.failed.entries()].filter(([k]) => !baseMap.has(k))
  const summary = {
    mode: 'combined',
    faults: selected.map((f) => f.id),
    shard: opts.shard || 'all',
    ms: Date.now() - t0,
    totalFiles: after.totalFiles,
    totalTests: after.totalTests,
    baselineFailed: baseMap.size,
    newFailed: newFailures.length,
    noticedBy: newFailures.slice(0, 20).map(([test, reason]) => ({ test, reason })),
  }
  if (opts.outFile) writeFileSync(resolve(PKG_ROOT, opts.outFile), JSON.stringify(summary, null, 2) + '\n', 'utf8')
  console.log(`Combined [${summary.faults.join(',')}] shard=${summary.shard}: ${summary.newFailed} new failures across ${summary.totalFiles} files (${summary.totalTests} tests) in ${(summary.ms / 1000).toFixed(1)}s`)
  for (const n of summary.noticedBy.slice(0, 10)) console.log(`  FAIL: ${n.test} :: ${n.reason}`)
  process.exit(0)
}

const graph = buildReverseImportGraph()
const baselineCache = new Map()
function getBaseline(files) {
  const key = files.join('\n')
  if (!baselineCache.has(key)) baselineCache.set(key, runVitest(files, opts.maxWorkers))
  return baselineCache.get(key)
}
const nodeBaselineCache = new Map()
function getNodeBaseline(files) {
  const key = files.join('\n')
  if (!nodeBaselineCache.has(key)) nodeBaselineCache.set(key, runNodeTests(files))
  return nodeBaselineCache.get(key)
}

const results = []
for (const fault of selected) {
  const abs = resolve(PKG_ROOT, fault.file)
  if (gitStatusDirty(fault.file)) throw new Error(`Refusing to mutate dirty file: ${fault.file}`)
  const original = readFileSync(abs, 'utf8')
  const mutated = applyOnce(original, fault)

  const { direct, transitive, nodeTests } = findImportingTests(graph, fault.file)
  const expectedExpanded = expandPatterns(graph.allFiles, fault.expectedTests)
  const widerExpanded = expandPatterns(graph.allFiles, fault.widerSuite)

  // Stage 0: expected tests (1-3 files, instant catch if covered)
  const stage0Set = new Set(expectedExpanded)
  const stage0Files = [...stage0Set].sort()
  // Stage 1: direct importers + wider patterns not already in stage 0
  const stage1Set = new Set([...direct, ...widerExpanded].filter((f) => !stage0Set.has(f)))
  const stage1Files = [...stage1Set].sort()
  // Stage 2: all remaining transitively importing vitest files
  const stage2Files = transitive.filter((f) => !stage0Set.has(f) && !stage1Set.has(f))

  let noticedBy = []
  let stage = 'none'
  let stage0Summary = null
  let stage1Summary = null
  let stage2Summary = null
  let nodeSummary = null

  const t0 = Date.now()
  try {
    // Stage 0: expected tests
    if (stage0Files.length) {
      const base0 = getBaseline(stage0Files)
      writeFileSync(abs, mutated, 'utf8')
      const after0 = runVitest(stage0Files, opts.maxWorkers)
      const new0 = [...after0.failed.entries()].filter(([k]) => !base0.failed.has(k))
      stage0Summary = { files: after0.totalFiles, tests: after0.totalTests, baselineFailed: base0.failed.size, newFailed: new0.length }
      if (new0.length) {
        stage = 'expected'
        noticedBy = new0.slice(0, 5).map(([test, reason]) => ({ test, reason }))
      }
    }

    // Stage 1: direct importers + wider patterns
    if (!noticedBy.length && stage1Files.length) {
      writeFileSync(abs, original, 'utf8')
      const base1 = getBaseline(stage1Files)
      writeFileSync(abs, mutated, 'utf8')
      const after1 = runVitest(stage1Files, opts.maxWorkers)
      const new1 = [...after1.failed.entries()].filter(([k]) => !base1.failed.has(k))
      stage1Summary = { files: after1.totalFiles, tests: after1.totalTests, baselineFailed: base1.failed.size, newFailed: new1.length }
      if (new1.length) {
        stage = 'direct'
        noticedBy = new1.slice(0, 5).map(([test, reason]) => ({ test, reason }))
      }
    }

    if (!noticedBy.length && nodeTests.length) {
      writeFileSync(abs, original, 'utf8')
      const baseN = getNodeBaseline(nodeTests)
      writeFileSync(abs, mutated, 'utf8')
      const afterN = runNodeTests(nodeTests)
      const newN = [...afterN.failed.entries()].filter(([k]) => !baseN.failed.has(k))
      nodeSummary = { files: afterN.totalFiles, baselineFailed: baseN.failed.size, newFailed: newN.length }
      if (newN.length) {
        stage = 'node-test'
        noticedBy = newN.slice(0, 5).map(([test, reason]) => ({ test, reason }))
      }
    }

    if (!noticedBy.length && !opts.skipTransitive && stage2Files.length) {
      writeFileSync(abs, original, 'utf8')
      const base2 = getBaseline(stage2Files)
      writeFileSync(abs, mutated, 'utf8')
      const after2 = runVitest(stage2Files, opts.maxWorkers)
      const new2 = [...after2.failed.entries()].filter(([k]) => !base2.failed.has(k))
      stage2Summary = { files: after2.totalFiles, tests: after2.totalTests, baselineFailed: base2.failed.size, newFailed: new2.length }
      if (new2.length) {
        stage = 'transitive'
        noticedBy = new2.slice(0, 5).map(([test, reason]) => ({ test, reason }))
      }
    }
  } finally {
    writeFileSync(abs, original, 'utf8')
    const restored = readFileSync(abs, 'utf8')
    if (restored !== original) throw new Error(`Restore mismatch for ${fault.file}`)
    const dirty = gitStatusDirty(fault.file)
    if (dirty) throw new Error(`Tree not clean after ${fault.id}: ${dirty}`)
  }

  const row = {
    id: fault.id,
    category: fault.category,
    file: fault.file,
    line: fault.line,
    label: fault.label,
    importingTestsTotal: transitive.length + nodeTests.length,
    stage0Count: stage0Files.length,
    stage1Count: stage1Files.length,
    stage2Count: stage2Files.length,
    noticed: noticedBy.length > 0,
    stage,
    ms: Date.now() - t0,
    stage0: stage0Summary,
    stage1: stage1Summary,
    stage2: stage2Summary,
    nodeTests: nodeSummary,
    noticedBy,
  }
  results.push(row)
  console.log(`[${row.noticed ? 'NOTICED' : 'SLIPPED'}] ${row.id} (${row.file}:${row.line}) via ${row.stage} in ${(row.ms / 1000).toFixed(1)}s (importing=${row.importingTestsTotal}, s0=${row.stage0Count}, s1=${row.stage1Count})`)
  if (row.noticedBy.length) console.log(`  by: ${row.noticedBy[0].test}`)
}

if (opts.outFile) writeFileSync(resolve(PKG_ROOT, opts.outFile), JSON.stringify(results, null, 2) + '\n', 'utf8')
const noticedCount = results.filter((r) => r.noticed).length
console.log(`\nSummary: ${noticedCount}/${results.length} noticed.`)
