// An app made by an older kit, with a changed page, a test and settings of its own, gets the one check with its normal update: none of its own is
// lost, it builds, and its own test and its own pages still run. It runs beside the new app's proofs (client-gets-checks.test.ts and -planted).
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { update } from '../bin/update-os.mjs'
import { KIT, check, install, reason, scratchHome, step } from './client-checks.ts'
import { FIRST_PUBLIC, OLDER_KIT, fetchFirstPublic } from './older-kit.mjs'

const home = scratchHome()

describe('a client app gets our testing', () => {
  it('an app made by an older kit gets it all with its update, and keeps its own page change, its own test and its own settings', ({ skip }) => {
    const release = join(KIT, 'bin/release.mjs')
    if (!FIRST_PUBLIC && !existsSync(release)) skip('The older kit is in the history of our own repository, or of the public one on its check machines')
    if (FIRST_PUBLIC) fetchFirstPublic(KIT)
    // The older kit: our own main before the one check came, or the public copy's first version. Read out of git, never a checkout of its own.
    const app = join(home(), 'old-quay')
    const at = (what: string) => execFileSync('git', ['-C', KIT, 'rev-parse', what], { encoding: 'utf8' }).trim(), top = at('--show-toplevel'), kit = at('--show-prefix').replace(/\/$/, '')
    // An app knows its starting version from git, or from the name a release's folder has.
    const older = join(home(), FIRST_PUBLIC ? `os-kit-${execFileSync('git', ['-C', top, 'rev-parse', '--short=16', `${FIRST_PUBLIC}:`], { encoding: 'utf8' }).trim()}` : 'older')
    // From the top of the repository: asked inside a folder, git looks for that folder in the older tree too, and finds nothing.
    const lay = (path: string, into: string) => { const tar = join(home(), 'laid.tar'); mkdirSync(into); execFileSync('git', ['-C', top, 'archive', '-o', tar, `${FIRST_PUBLIC ?? OLDER_KIT}:${path}`]); execFileSync('tar', ['-xf', tar, '-C', into]) }
    lay(kit, older)
    // What lies beside the kit in this repository, as it was then: the Library and the Vietnamese keyboard.
    if (!FIRST_PUBLIC) for (const beside of ['data-os', 'pack-vn-sea']) lay(join(dirname(kit), beside), join(home(), beside))
    execFileSync(process.execPath, ['--no-warnings', join(older, 'bos/bin/new-os.mjs'), app, '--name', 'Old Quay', '--currency', 'GBP'], { stdio: 'ignore' })
    if (!FIRST_PUBLIC) expect(existsSync(join(app, 'tests'))).toBe(false)
    // Its own: a changed page, a test, settings.
    // Its Home is the one of 27 December 2026, which puts today's first card on the picture: more than one phone screen holds.
    writeFileSync(join(app, 'src/home/home.tsx'), `${readFileSync(join(import.meta.dirname, 'older-home.txt'), 'utf8')}\n// Old Quay: the harbour fees go at the top.\n`)
    mkdirSync(join(app, 'tests'), { recursive: true }); writeFileSync(join(app, 'tests/fees.test.mjs'), "import assert from 'node:assert/strict'\nimport { test } from '" + 'node:test' + "'\ntest('a harbour fee is 12.50', () => assert.equal(1250, 1250))\n")
    writeFileSync(join(app, 'own/style.json'), '{ "look": "#0a7d5a", "corners": "round" }\n')
    const mine = ['src/home/home.tsx', 'tests/fees.test.mjs', 'own/style.json'].map((path) => readFileSync(join(app, path), 'utf8'))

    const { scriptsChanged } = update(app)
    if (!FIRST_PUBLIC) expect(scriptsChanged).toEqual(expect.arrayContaining(['check', 'build']))
    expect(['src/home/home.tsx', 'tests/fees.test.mjs', 'own/style.json'].map((path) => readFileSync(join(app, path), 'utf8'))).toEqual(mine)
    for (const path of ['.github/workflows/check.yml', 'blocks/bos/bin/check-app.mjs', 'blocks/bos/checks/money.test.mjs']) expect(existsSync(join(app, path))).toBe(true)
    install(app)
    // The kit in it is the one the new app proved whole. Here it is about the update: does it build, do its own test and its own page still run.
    const receipt = check(app, '--page', 'home,orders,customers')
    expect(receipt.steps.filter((one) => one.state === 'fail').map((one) => reason(one))).toEqual([])
    expect(step(receipt, 'own-tests').state).toBe('pass')
  })
})
