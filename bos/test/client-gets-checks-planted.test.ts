// A new app's one check goes red when one of its own money rules loses a penny and when one of its own pages crashes, names the rule and the page,
// and is green again when they are undone. Each planted fault meets only the steps that have to notice it; the whole check of a new app runs beside
// this, in client-gets-checks.test.ts.
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { newOs } from '../bin/new-os.mjs'
import { PAGE, check, crashPage, install, landed, losePenny, said, scratchHome, step } from './client-checks.ts'

const home = scratchHome()

describe('a client app gets our testing', () => {
  it('a new app: its own crashing page and its own penny-losing rule turn its check red, by name, and green again when undone', () => {
    const app = join(home(), 'quay'); newOs(app, { name: 'Quay', currency: 'GBP' })
    install(app)

    const money = ['--only', 'rules,faults'], undoPenny = losePenny(app), penny = check(app, ...money)
    expect(step(penny, 'rules').state).toBe('fail')
    expect(said(penny, 'rules')).toMatch(/money: a bill split .*src\/till\/split\.ts/)
    if (landed('faults')) expect(step(penny, 'faults').state).toBe('fail')
    undoPenny()
    const right = check(app, ...money)
    expect(step(right, 'rules').state).toBe('pass')
    // Some of the steps are never the whole check.
    expect(right.green).toBe(false)

    const look = ['--only', 'build,screens', '--page', PAGE], undoCrash = crashPage(app), crash = check(app, ...look)
    if (landed('screens')) { expect(step(crash, 'screens').state).toBe('fail'); expect(said(crash, 'screens')).toContain(PAGE) }
    else expect(step(crash, 'screens').state).toBe('not measured')
    undoCrash()
    if (landed('screens')) expect(step(check(app, ...look), 'screens').state).toBe('pass')
  })
})
