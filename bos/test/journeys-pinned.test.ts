// The journeys are counted by name, not by number: one that goes missing is said, whatever came in its place.
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { discoverJourneys, PINNED } from './journeys/run.mjs'

const RUN = fileURLToPath(new URL('./journeys/run.mjs', import.meta.url))
type Journey = { id: string; file: string | null; pinned: boolean; runnable: boolean }
let folder = ''
const walk = (...words: string[]) => {
  const report = join(folder, 'report.txt')
  const ran = spawnSync(process.execPath, [join(folder, 'run.mjs'), '--json', report, ...words], { encoding: 'utf8' })
  return { status: ran.status, out: ran.stdout, last: ran.stdout.trim().split('\n').at(-1), report: JSON.parse(readFileSync(report, 'utf8')) }
}
/** The real runner and every pinned journey, each standing in for its browser with one line that says it went well. */
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'journeys-'))
  copyFileSync(RUN, join(folder, 'run.mjs'))
  writeFileSync(join(folder, 'lib.mjs'), 'export const buildFreshApp = () => ({ appDir: null, owned: false })\n')
  for (const id of Object.keys(PINNED)) writeFileSync(join(folder, `${id}.mjs`), 'console.log(JSON.stringify({ ok: true }))\n')
})
afterEach(() => rmSync(folder, { recursive: true, force: true }))

it('the kit has a file for every pinned journey, and a pin for every file', () => {
  const all: Journey[] = discoverJourneys()
  expect(all.filter(one => !one.runnable || !one.pinned)).toEqual([])
  expect(all).toHaveLength(19)
})

it('all there: all pass', () => {
  const { status, last, report } = walk()
  expect([status, last, report.missing, report.unpinned]).toEqual([0, '19 of 19: 100%', [], []])
}, 60_000)

it('a planted missing journey fails the run by its name, also when another file keeps the number the same', () => {
  rmSync(join(folder, 'agency-month-end.mjs'))
  writeFileSync(join(folder, 'agency-something-else.mjs'), 'console.log(JSON.stringify({ ok: true }))\n')
  const { status, out, last, report } = walk('agency')
  expect([status, last, report.ok]).toEqual([1, '8 of 9: 89%', false])
  expect([report.missing, report.unpinned]).toEqual([['agency-month-end'], ['agency-something-else']])
  expect(out).toContain('agency-month-end.mjs: pinned, but its file is not here')
  expect(report.journeys.find((one: Journey) => one.id === 'agency-month-end').status).toBe('missing')
}, 60_000)

it('a renamed journey is a missing one, and asking for it alone fails too', () => {
  renameSync(join(folder, '03-return-and-debt.mjs'), join(folder, '03-returns.mjs'))
  expect(walk('03-return').report).toMatchObject({ ok: false, missing: ['03-return-and-debt'], unpinned: ['03-returns'] })
  expect(walk('03-return-and-debt')).toMatchObject({ status: 1, last: '0 of 1: 0%', report: { missing: ['03-return-and-debt'] } })
}, 60_000)
