#!/usr/bin/env node
// Verifies Agency OS Lean 4.16 kernel proofs using Bedrock's bos/bin/verify/formal-lean/verify.ts
// (zero sorry, zero custom axioms, zero warnings) AND ties the proved Lean functions directly to
// the real TypeScript code (`bos/src/money/exact.ts` and `bos/workspace/src/till/cash.ts`) by
// running both on 1,500 identical seeded inputs (including large safe integers near 2^52).
//
// Lean is on hardly any machine, so what it proved is kept in formal-lean/proved.json: the hash of the proof files, the
// theorems, and Lean's own answer to every input. Without Lean, the hash must still fit and the TypeScript must still give
// those answers. After a change to a proof: `node bos/bin/prove-lean.mjs --write` where `lake` is on the PATH.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { performance } from 'node:perf_hooks'
import { verifyLeanProject } from './verify/formal-lean/verify.ts'
import { SeededRng } from './verify/dst/rng.ts'

const BIN_DIR = dirname(fileURLToPath(import.meta.url))
const BOS_DIR = resolve(BIN_DIR, '..')
const KIT_DIR = resolve(BOS_DIR, '..')
const UI_REGION = pathToFileURL(join(KIT_DIR, 'ui/src/region/region.ts')).href
const BOS_EXACT = pathToFileURL(join(BOS_DIR, 'src/money/exact.ts')).href
const WORKSPACE_SRC = existsSync(join(BOS_DIR, 'workspace/src'))
  ? join(BOS_DIR, 'workspace/src')
  : resolve(KIT_DIR, '../src')

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@siso-blocks/ui/region') return { url: UI_REGION, shortCircuit: true }
    if (specifier === '@siso-blocks/bos') return { url: BOS_EXACT, shortCircuit: true }
    return nextResolve(specifier, context)
  },
})

export const AGENCY_LEAN_THEOREMS = [
  'AgencyRules.MoneyRounding.roundHalfUpNat_error_le_half',
  'AgencyRules.MoneyRounding.roundHalfUpNat_half_rounds_up',
  'AgencyRules.MoneyRounding.roundToNat_dvd',
  'AgencyRules.MoneyRounding.roundToNat_error_le_half',
  'AgencyRules.MoneyRounding.roundToNat_monotone',
  'AgencyRules.SplitConservation.splitMinorNat_length',
  'AgencyRules.SplitConservation.splitMinorNat_sum',
  'AgencyRules.SplitConservation.splitMinorNat_fair',
]

const sha = (text) => createHash('sha256').update(text).digest('hex')
/** The proof files as one hash: any change to a theorem, a definition or the version of Lean gives another. */
export function proofHash(leanDir) {
  const files = readdirSync(leanDir, { recursive: true }).map((path) => String(path).replaceAll('\\', '/'))
    .filter((path) => !path.startsWith('.lake') && (path.endsWith('.lean') || ['lean-toolchain', 'lakefile.toml', 'lake-manifest.json'].includes(path))).sort()
  return sha(files.map((path) => `${path} ${sha(readFileSync(join(leanDir, path)))}`).join('\n'))
}
/** What Lean proved on another day, if it is of these very files. */
function keptProof(leanDir) {
  const path = join(leanDir, 'proved.json')
  if (!existsSync(path)) throw new Error(`Lean is not on this machine, and there is no ${path}`)
  const kept = JSON.parse(readFileSync(path, 'utf8'))
  if (kept.proof !== proofHash(leanDir)) throw new Error('the proof files changed since Lean last proved them. Where Lean is: node bos/bin/prove-lean.mjs --write')
  const missing = AGENCY_LEAN_THEOREMS.filter((name) => !kept.theorems.includes(name))
  if (missing.length || kept.sorryCount !== 0) throw new Error(`the kept proof lacks ${missing.join(', ') || 'a clean axiom audit'}`)
  return kept
}

export async function runLeanProofAndCompare({ seed = 20261227, cases = 500, write = false, leanDir = join(BOS_DIR, 'formal-lean'), hasLean = !spawnSync('lake', ['--version']).error } = {}) {
  const t0 = performance.now()
  if (write && !hasLean) throw new Error('--write needs Lean: put lake on the PATH')
  const kept = hasLean ? null : keptProof(leanDir)
  const verify = kept ? { ok: true, violations: [], buildMs: 0, ...kept } : verifyLeanProject({
    dir: leanDir,
    axiomGateFile: 'AgencyRules/AxiomGate.lean',
    expectedTheorems: AGENCY_LEAN_THEOREMS,
  })
  if (!verify.ok) {
    throw new Error(`Lean proof verification failed:\n  ${verify.violations.join('\n  ')}`)
  }

  // Tie proved Lean functions directly to the REAL Agency OS TypeScript functions on identical inputs.
  const { roundHalfUpDiv, splitMinor } = await import(BOS_EXACT)
  const { roundTo } = await import(pathToFileURL(join(WORKSPACE_SRC, 'till/cash.ts')).href)

  const rng = new SeededRng(seed)
  const queries = []
  const expected = []

  // 1. roundHalfUpNat <-> exact.ts roundHalfUpDiv (including exact midpoints and large numbers)
  const halfPairs = [
    [0n, 1n], [1n, 2n], [3n, 2n], [5n, 10n], [4_503_599_627_370_497n, 5n], [9_007_199_254_740_991n, 7n],
  ]
  for (let i = 0; i < cases; i += 1) {
    const n = BigInt(rng.int(0, 10_000_000))
    const d = BigInt(rng.int(1, 10_000))
    halfPairs.push([n, d])
  }
  for (const [n, d] of halfPairs) {
    queries.push(`roundHalfUp ${n} ${d}`)
    expected.push(String(roundHalfUpDiv(n, d)))
  }

  // 2. roundToNat <-> till/cash.ts roundTo (including the 2^52 + 1 regression case)
  const roundPairs = [
    [0, 1], [0, 5], [1232, 5], [1233, 5], [45_500, 1000], [4_503_599_627_370_497, 5], [5_000_000_000_000_005, 10],
  ]
  const steps = [1, 2, 5, 10, 25, 50, 100, 500, 1000]
  for (let i = 0; i < cases; i += 1) {
    roundPairs.push([rng.int(0, 5_000_000), rng.pick(steps)])
  }
  for (const [a, s] of roundPairs) {
    queries.push(`roundTo ${a} ${s}`)
    expected.push(String(roundTo(a, s)))
  }

  // 3. splitMinorNat <-> exact.ts splitMinor
  const splitPairs = [
    [0, 1], [0, 5], [1, 3], [100, 3], [1000, 7], [999_999, 13],
  ]
  for (let i = 0; i < cases; i += 1) {
    splitPairs.push([rng.int(0, 5_000_000), rng.int(1, 24)])
  }
  for (const [t, p] of splitPairs) {
    queries.push(`splitMinor ${t} ${p}`)
    expected.push(splitMinor(t, p).join(','))
  }

  let leanOut
  if (kept) {
    if (kept.asked !== sha(queries.join('\n'))) throw new Error('the inputs are not the ones Lean answered. Where Lean is: node bos/bin/prove-lean.mjs --write')
    leanOut = kept.answers
  } else {
    const exe = join(leanDir, '.lake/build/bin/compare_rules')
    assert.ok(existsSync(exe), `Lean comparison executable missing at ${exe}`)
    leanOut = execFileSync(exe, [], { input: `${queries.join('\n')}\n`, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }).trim().split('\n')
  }

  assert.equal(leanOut.length, expected.length, `output count mismatch: lean=${leanOut.length} ts=${expected.length}`)
  for (let i = 0; i < expected.length; i += 1) {
    assert.equal(leanOut[i], expected[i], `Lean vs TS mismatch on query #${i} (${queries[i]}): lean=${leanOut[i]} ts=${expected[i]}`)
  }

  if (write) writeFileSync(join(leanDir, 'proved.json'), `${JSON.stringify({ toolchain: verify.toolchain, proof: proofHash(leanDir), theorems: AGENCY_LEAN_THEOREMS, sorryCount: verify.sorryCount, asked: sha(queries.join('\n')), answers: leanOut })}\n`)
  const totalMs = Math.round(performance.now() - t0)
  return {
    ok: true,
    toolchain: verify.toolchain,
    theorems: verify.theorems.length,
    sorryCount: verify.sorryCount,
    compared: queries.length,
    seed,
    buildMs: verify.buildMs,
    kept: !!kept,
    totalMs,
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  runLeanProofAndCompare({ write: process.argv.includes('--write') }).then((res) => {
    process.stdout.write(
      `PASS prove-lean: ${res.theorems} theorems verified (${res.toolchain}, sorry=${res.sorryCount}, ${res.kept ? 'proved before, files unchanged' : `build=${res.buildMs}ms`}), `
      + `${res.compared} Lean-vs-TS inputs matched 100% (seed=${res.seed}, total=${res.totalMs}ms)\n`,
    )
  }).catch((err) => {
    process.stderr.write(`FAIL prove-lean: ${err instanceof Error ? err.message : String(err)}\n`)
    process.exitCode = 1
  })
}
