// What the three client-gets-checks*.test.ts files share: an app's one check (`npm run check`), read back as its receipt, and the faults planted in it.
// The proof is in three files so Vitest runs them side by side (bin/ci-local.mjs puts all three in the `client-app` batch): the whole check of a new
// app, the faults planted in another new app, and an app made by an older kit after its update. Each makes its own app in its own folder.
// Heavy on purpose: it installs the apps' packages (CLIENT_CHECK_MODULES names an installed node_modules to share), builds them and opens a
// browser. A step whose program has not landed in this kit yet must say NOT MEASURED, and then the check must not be green.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, expect, vi } from 'vitest'
import { placesIn } from '../bin/places.mjs'

export const KIT = resolve(import.meta.dirname, '../..'), PROGRAMS = { screens: 'bos/bin/prove-screens.mjs', faults: 'bos/bin/prove-rules.mjs' }
export const landed = (step: keyof typeof PROGRAMS) => existsSync(join(KIT, PROGRAMS[step]))

/** A folder of its own for each file's apps, gone afterwards. One installs and builds an app, opens all its pages, and then looks again at each planted fault: over five minutes on a busy machine. */
export function scratchHome() {
  vi.setConfig({ testTimeout: 900_000 })
  let home = ''
  beforeAll(() => { home = mkdtempSync(join(tmpdir(), 'client-check-')) })
  afterAll(() => rmSync(home, { recursive: true, force: true }))
  return () => home
}

export type Step = { id: string; state: 'pass' | 'fail' | 'not measured'; names?: string[]; detail?: string }
export type Receipt = { green: boolean; ms: number; steps: Step[] }
export function install(app: string) {
  const shared = process.env.CLIENT_CHECK_MODULES
  if (shared) symlinkSync(resolve(shared), join(app, 'node_modules'), 'dir')
  else {
    const r = spawnSync('npm', ['install', '--prefer-offline', '--no-audit', '--no-fund'], { cwd: app, encoding: 'utf8', stdio: ['ignore', 'ignore', 'pipe'], timeout: 900_000 })
    if (r.status !== 0) {
      const tail = (r.stderr || '').trim().split('\n').slice(-10).join('\n')
      throw new Error(`npm install failed in ${app} (status=${r.status}, signal=${r.signal ?? 'none'})${tail ? `\n${tail}` : ''}`)
    }
  }
}
export function check(app: string, ...part: string[]): Receipt {
  spawnSync(process.execPath, ['--no-warnings', 'blocks/bos/bin/check-app.mjs', ...part], { cwd: app, encoding: 'utf8', timeout: 1_200_000 })
  return JSON.parse(readFileSync(join(app, 'dist/check.json'), 'utf8'))
}
export const step = (receipt: Receipt, id: string) => receipt.steps.find((one) => one.id === id)!
export const said = (receipt: Receipt, id: string) => [...(step(receipt, id).names ?? []), step(receipt, id).detail ?? ''].join('\n')
/** A step that failed, by name and in its own words: neither may hide the other. */
export const reason = (one: Step) => [`${one.id}:`, ...(one.names ?? []), one.detail].filter(Boolean).join('\n')
/** Nothing failed; what has not landed is NOT MEASURED, and only then is it not green. */
export function clean(receipt: Receipt) {
  expect(receipt.steps.filter((one) => one.state === 'fail').map((one) => reason(one))).toEqual([])
  expect(receipt.green).toBe(receipt.steps.every((one) => one.state === 'pass'))
}
export const edit = (app: string, path: string, change: (text: string) => string) => { const at = join(app, path), was = readFileSync(at, 'utf8'), now = change(was); expect(now).not.toBe(was); writeFileSync(at, now); return () => writeFileSync(at, was) }
/** A rule of its own loses a penny: the card part of a split bill is a penny short. */
export const losePenny = (app: string) => edit(app, 'src/till/split.ts', (text) => text.replace('[{ way, amount: split[way] }]', '[{ way, amount: split[way] - (way === \'card\' ? 1 : 0) }]'))
/** A page of its own crashes when it opens in a browser. */
export const PAGE = 'money'
export const crashPage = (app: string) => { const file = placesIn(join(app, 'src')).find((one: { id: string }) => one.id === PAGE)!.file; return edit(app, `src/${file}`, (text) => `if (typeof window !== 'undefined') throw new Error('planted: the ${PAGE} page crashes')\n${text}`) }
