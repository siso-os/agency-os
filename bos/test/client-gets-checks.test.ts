// The proof that a client's app gets our testing: a new app's one check (`npm run check`) goes red when one of its own pages crashes and when one of
// its own money rules loses a penny, names the page and the rule, and is green again when they are undone. Then the same on an app made by an older
// kit, with a changed page, a test and settings of its own, after its normal update: none of its own is lost.
// In three files that run side by side, each with an app of its own (client-checks.ts): this one is the whole check of a new app, every page twice
// at two widths, which takes minutes; client-gets-checks-planted.test.ts plants the faults; client-gets-checks-older.test.ts updates an older app.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { newOs } from '../bin/new-os.mjs'
import { PROGRAMS, check, clean, install, landed, scratchHome, step } from './client-checks.ts'

const home = scratchHome()

describe('a client app gets our testing', () => {
  it('a new app: its whole check is green, every step is there, and every page opens clean in a browser', () => {
    const app = join(home(), 'quay'); newOs(app, { name: 'Quay', currency: 'GBP' })
    for (const path of ['tests/rule.test.mjs', 'tests/page.test.mjs', '.github/workflows/check.yml', 'blocks/bos/bin/check-app.mjs', 'blocks/bos/checks/lint/rules/scar-044-random-money-or-metric.yml']) expect(existsSync(join(app, path))).toBe(true)
    expect(JSON.parse(readFileSync(join(app, 'package.json'), 'utf8')).scripts.check).toBe('node --no-warnings blocks/bos/bin/check-app.mjs')
    install(app)
    const before = check(app)
    clean(before)
    if (landed('screens')) {
      const report = JSON.parse(readFileSync(join(app, 'dist/check-screens.json'), 'utf8'))
      const opened = JSON.parse(readFileSync(join(app, 'dist/check-press.json'), 'utf8'))
      expect(report.appOpens).toEqual(opened)
      expect(opened.asked.length).toBeGreaterThan(0)
      expect(opened.unclean).toEqual([])
      expect(opened.notSeen).toEqual([])
    }
    // Every step is there, and the ones whose program has not landed say so.
    expect(before.steps.map((one) => one.id)).toEqual(['types', 'build', 'foundation', 'opens', 'rules', 'own-tests', 'screens', 'press', 'connected', 'faults', 'lint'])
    for (const one of Object.keys(PROGRAMS) as (keyof typeof PROGRAMS)[]) expect(step(before, one).state).toBe(landed(one) ? 'pass' : 'not measured')
  })
})
