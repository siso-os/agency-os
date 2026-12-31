// origin: siso build. Runs planted faults from money-faults.ts and lessons.json against temporary copies of source files
// without editing the repo, verifying each guard test actually turns red inside warm Vitest servers (under 60s).
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { basename, join, relative, resolve } from 'node:path'
import { createVitest, type Reporter, type TestCase } from 'vitest/node'
import { parseLessons } from './lessons.ts'
import { applyFault, MONEY_FAULTS } from './money-faults.ts'

export interface PlantedTarget {
  readonly key: string
  readonly file: string
  readonly search: string
  readonly replace: string
  readonly test: string
  readonly ids: string[]
  readonly sources: ('money' | 'lesson')[]
}

export interface PlantedResult {
  readonly target: PlantedTarget
  readonly killed: boolean
  readonly hookHit: boolean
  readonly ms: number
  readonly reason: string
}

/** Collect and deduplicate planted faults from money-faults.ts and lessons.json. */
export function collectPlantedTargets(bosRoot: string, mode: 'money' | 'lessons' | 'all' = 'all'): PlantedTarget[] {
  const map = new Map<string, PlantedTarget>()
  const add = (id: string, source: 'money' | 'lesson', file: string, search: string, replace: string, test: string) => {
    const key = `${file}\0${search}\0${replace}\0${test}`
    const prev = map.get(key)
    if (prev) {
      prev.ids.push(id)
      if (!prev.sources.includes(source)) prev.sources.push(source)
    } else {
      map.set(key, { key, file, search, replace, test, ids: [id], sources: [source] })
    }
  }
  if (mode === 'money' || mode === 'all') {
    for (const f of MONEY_FAULTS) add(f.id, 'money', f.file, f.before, f.after, f.test)
  }
  if (mode === 'lessons' || mode === 'all') {
    const lessons = parseLessons(readFileSync(join(bosRoot, 'test/lessons.json'), 'utf8'))
    for (const l of lessons) {
      if (l.plant) add(l.id, 'lesson', l.plant.file, l.plant.search, l.plant.replace, l.machineGuard)
    }
  }
  return [...map.values()]
}

const cleanId = (id: string) => id.split('?')[0] ?? id

/** Run a shard of targets sequentially inside one warm Vitest instance with full invalidation. */
async function runShard(
  bosRoot: string,
  pkgRoot: string,
  targets: readonly PlantedTarget[],
): Promise<PlantedResult[]> {
  let active: { target: string; testAbs: string; mutantCopy: string; hit: boolean; failed: boolean; reason: string; cancelled: boolean } | null = null
  let vitestRef: Awaited<ReturnType<typeof createVitest>> | null = null
  const quiet: Reporter = {
    onTestCaseResult(testCase: TestCase) {
      if (!active) return
      if (cleanId(testCase.module.moduleId) !== active.testAbs) return
      const res = testCase.result()
      if (res.state === 'failed') {
        active.failed = true
        const msg = res.errors?.[0]?.message
        if (!active.reason && typeof msg === 'string') active.reason = msg.split('\n')[0] ?? 'failed'
        if (!active.cancelled) {
          active.cancelled = true
          void vitestRef?.cancelCurrentRun('test-failure')
        }
      }
    },
  }
  const vitest = await createVitest(
    'test',
    {
      config: false,
      root: pkgRoot,
      watch: false,
      fsModuleCache: false,
      bail: 1,
      pool: 'threads',
      maxWorkers: 1,
      testTimeout: 20_000,
      setupFiles: [resolve(pkgRoot, 'ui/test/setup-region.ts')],
      reporters: [quiet],
      include: [...new Set(targets.map((t) => relative(pkgRoot, realpathSync(resolve(bosRoot, t.test))).replace(/\\/g, '/')))],
    },
    {
      plugins: [
        {
          name: 'bos-plant-fault',
          enforce: 'pre',
          load(id: string) {
            if (!active) return
            if (cleanId(id) === active.target) {
              active.hit = true
              return readFileSync(active.mutantCopy, 'utf8')
            }
          },
        },
      ],
    },
  )

  vitestRef = vitest
  const invalidateEverywhere = (file: string) => {
    vitest.invalidateFile(file)
    vitest.watcher.invalidates.add(file)
    for (const project of vitest.projects) {
      for (const env of Object.values(project.vite.environments ?? {})) {
        const mods = env.moduleGraph?.getModulesByFile(file)
        if (!mods) continue
        const seen = new Set<typeof mods extends Set<infer T> ? T : never>()
        const walk = (m: typeof mods extends Set<infer T> ? T : never) => {
          if (seen.has(m)) return
          seen.add(m)
          env.moduleGraph.invalidateModule(m)
          if (m.file) vitest.watcher.invalidates.add(m.file)
          if (m.id) vitest.watcher.invalidates.add(cleanId(m.id))
          for (const imp of m.importers) walk(imp)
        }
        for (const mod of mods) walk(mod)
      }
    }
  }
  const results: PlantedResult[] = []
  const specCache = new Map<string, Awaited<ReturnType<typeof vitest.globTestSpecifications>>>()
  try {
    const sorted = [...targets].sort((a, b) => a.test.localeCompare(b.test) || a.file.localeCompare(b.file))
    for (const target of sorted) {
      const stepStart = Date.now()
      const tmpDir = mkdtempSync(join(tmpdir(), 'bos-planted-'))
      const targetAbs = realpathSync(resolve(bosRoot, target.file))
      const testAbs = realpathSync(resolve(bosRoot, target.test))
      try {
        const src = readFileSync(targetAbs, 'utf8')
        const mutated = applyFault(src, { id: target.ids[0] ?? 'PLANT', before: target.search, after: target.replace })
        const mutantCopy = join(tmpDir, basename(target.file))
        writeFileSync(mutantCopy, mutated, 'utf8')
        active = { target: targetAbs, testAbs, mutantCopy, hit: false, failed: false, reason: '', cancelled: false }
        invalidateEverywhere(targetAbs)
        invalidateEverywhere(testAbs)
        const relTest = relative(pkgRoot, testAbs).replace(/\\/g, '/')
        let specs = specCache.get(relTest)
        if (!specs) { specs = await vitest.globTestSpecifications([relTest]); specCache.set(relTest, specs) }
        if (!specs.length) {
          results.push({ target, killed: false, hookHit: false, ms: Date.now() - stepStart, reason: `NO_SPECS for ${relTest}` })
          continue
        }
        // Drop cached results for this test file and ignore other modules left in Vitest state from earlier runs.
        vitest.state.filesMap.delete(testAbs)
        const run = await vitest.runTestSpecifications(specs, false)
        const currentModules = run.testModules.filter((m) => cleanId(m.moduleId) === testAbs)
        const failedTests = currentModules.flatMap((m) => [...m.children.allTests('failed')])
        const failed = active.failed || currentModules.some((m) => m.state() === 'failed' || !m.ok()) || failedTests.length > 0
        const firstErr = (active.reason || failedTests[0]?.result().errors?.[0]?.message || (failed ? 'test module failed' : 'passed')).split('\n')[0] ?? ''
        const ms = Date.now() - stepStart
        const killed = active.hit && failed
        console.info(`  ${killed ? 'KILLED' : 'SURVIVED'} ${target.ids.join(',')} (${ms}ms) [${!active.hit ? 'HOOK_NOT_HIT' : firstErr.slice(0, 120)}]`)
        results.push({
          target,
          killed,
          hookHit: active.hit,
          ms,
          reason: (!active.hit ? 'HOOK_NOT_HIT' : firstErr).slice(0, 180),
        })
      } finally {
        active = null
        invalidateEverywhere(targetAbs)
        rmSync(tmpDir, { recursive: true, force: true })
      }
    }
  } finally {
    await vitest.close()
  }
  return results
}

/** Run all targets against temp copies of their source files using parallel warm Vitest instances. */
export async function runAllPlanted(
  bosRoot: string,
  pkgRoot: string,
  targets: readonly PlantedTarget[],
): Promise<{ results: PlantedResult[]; totalMs: number }> {
  const started = Date.now()
  if (!targets.length) return { results: [], totalMs: 0 }
  const byTest = new Map<string, PlantedTarget[]>()
  for (const t of targets) {
    const list = byTest.get(t.test)
    if (list) list.push(t)
    else byTest.set(t.test, [t])
  }
  const groups = [...byTest.values()].sort((a, b) => b.length - a.length)
  const workerCount = Math.max(1, Math.min(4, availableParallelism(), groups.length))
  const shards: PlantedTarget[][] = Array.from({ length: workerCount }, () => [])
  for (const group of groups) {
    let lightest = shards[0]!
    for (const s of shards) if (s.length < lightest.length) lightest = s
    lightest.push(...group)
  }
  const nested = await Promise.all(shards.map((shard) => runShard(bosRoot, pkgRoot, shard)))
  return { results: nested.flat(), totalMs: Date.now() - started }
}

/** Run a single target (convenience helper for targeted checks). */
export async function runOnePlanted(bosRoot: string, pkgRoot: string, target: PlantedTarget): Promise<PlantedResult> {
  const { results } = await runAllPlanted(bosRoot, pkgRoot, [target])
  return results[0]!
}
