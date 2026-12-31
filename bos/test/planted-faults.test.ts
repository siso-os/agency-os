// origin: siso build. Executes every planted fault in money-faults.ts and lessons.json against a temp copy of the source file
// and asserts each single guard test fails (red) within the time this test has.
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { collectPlantedTargets, runAllPlanted } from './run-planted.ts'

const BOS_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const PKG_ROOT = resolve(BOS_ROOT, '..')

describe('live planted faults (temp copy)', () => {
  it('kills every planted money fault and every planted lesson', async () => {
    const targets = collectPlantedTargets(BOS_ROOT, 'all')
    expect(targets.length).toBeGreaterThanOrEqual(25)
    const { results, totalMs } = await runAllPlanted(BOS_ROOT, PKG_ROOT, targets)
    const survived = results.filter((r) => !r.killed)
    const moneyCount = results.filter((r) => r.target.sources.includes('money')).length
    const lessonCount = results.filter((r) => r.target.sources.includes('lesson')).length
    console.info(`planted: killed ${results.length - survived.length}/${results.length} (${moneyCount} money, ${lessonCount} lesson) in ${(totalMs / 1000).toFixed(1)}s`)
    expect(
      survived.map((r) => `${r.target.ids.join(',')} (${r.target.file} -> ${r.target.test}): ${r.reason}`),
      `survived faults: ${survived.map((r) => `${r.target.ids.join(',')}=${r.reason}`).join('; ')}`,
    ).toEqual([])
  }, 900_000)
})
