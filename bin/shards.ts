// The parts the public checks run side by side (.github/workflows/ci.yml, --shard), each about as long as the next. Vitest puts files in a part by the
// letters of their names: on 31 Dec 2026 the longest part took 8.5 minutes and the shortest 3, and an answer waits for the longest.
//   node bin/shards.ts <run> <owner/repo>   writes the seconds each file took in that run there (bin/shards.json). A file nobody measured counts as one.
import { execFileSync } from 'node:child_process'
import { readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BaseSequencer, type TestSpecification } from 'vitest/node'

const AT = new URL('./shards.json', import.meta.url), ROOT = fileURLToPath(new URL('..', import.meta.url))
type Seconds = Record<string, number>
const nameOf = (file: TestSpecification) => relative(ROOT, file.moduleId).replaceAll('\\', '/')
const known = (): Seconds => JSON.parse(readFileSync(AT, 'utf8')).seconds

/** `names` in `count` parts, the longest file first and always to the part with least to do. The same names give the same parts on every machine. */
export function parts(names: string[], count: number, seconds: Seconds) {
  const all = Array.from({ length: count }, () => ({ load: 0, names: [] as string[] })), weight = (name: string) => seconds[name] ?? 1
  for (const name of [...names].sort((a, z) => weight(z) - weight(a) || (a < z ? -1 : 1))) {
    const least = all.reduce((best, one) => (one.load < best.load ? one : best))
    least.names.push(name); least.load += weight(name)
  }
  return all
}

export class Evenly extends BaseSequencer {
  override async shard(files: TestSpecification[]) {
    const { index, count } = this.ctx.config.shard!, seconds = known(), named = new Map(files.map((file) => [`${nameOf(file)} ${file.project.name}`, file]))
    const mine = parts([...named.keys()], count, Object.fromEntries([...named].map(([name, file]) => [name, seconds[nameOf(file)] ?? 1])))[index - 1]!.names
    return mine.map((name) => named.get(name)!) // longest first, so that no worker begins the longest when the others are done
  }
  override async sort(files: TestSpecification[]) { return this.ctx.config.shard ? files : super.sort(files) }
}

/** What a run's log says each file took, from two seconds on. */
export const secondsIn = (log: string): Seconds => Object.fromEntries([...log.replace(/\u001b\[[\d;]*m/g, '').matchAll(/✓ +\S+ +(\S+\.test\.tsx?) \([^)]*\) (\d+)ms/g)].map(([, file, ms]): [string, number] => [file!, Math.round(Number(ms) / 1000)]).filter(([, s]) => s >= 2))

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const api = (...args: string[]) => execFileSync('gh', ['api', '--allow-escape-sequences', ...args], { encoding: 'utf8', maxBuffer: 1 << 28 }), repo = `repos/${process.argv[3]}/actions`
  const { jobs } = JSON.parse(api(`${repo}/runs/${process.argv[2]}/jobs?per_page=60`)) as { jobs: { id: number; name: string }[] }, seconds: Seconds = Object.assign({}, ...jobs.filter((one) => /^(workspace|tests) \(/.test(one.name)).map((one) => secondsIn(api(`${repo}/jobs/${one.id}/logs`))))
  writeFileSync(AT, `${JSON.stringify({ run: Number(process.argv[2]), seconds: Object.fromEntries(Object.entries(seconds).sort(([a], [z]) => (a < z ? -1 : 1))) }, null, 1)}\n`)
  console.log(`${Object.keys(seconds).length} files, ${Object.values(seconds).reduce((sum, one) => sum + one, 0)} s`)
}
