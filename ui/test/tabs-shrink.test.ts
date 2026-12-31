// The tabs' root may be narrower than its row of tabs: the row scrolls sideways (overflow-x: auto), and the root says
// min-width: 0, so a grid or flex parent never grows to the row's full width. Without it, five English
// tabs (424 px) widened their page past a 390 px phone and every band beside them ran off the edge. jsdom lays
// nothing out, so this holds the two rules themselves.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync(new URL('../src/tabs/tabs.css', import.meta.url), 'utf8')
const rule = (selector: string) => {
  const m = new RegExp(`(^|\\n)\\s*${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)
  return m?.[2] ?? ''
}

describe('tabs never set the width of what holds them', () => {
  it('the row scrolls sideways and the root may shrink below it', () => {
    expect(rule('.kit-tabs-list')).toMatch(/overflow-x:\s*auto/)
    expect(rule('.kit-tabs')).toMatch(/min-width:\s*0/)
  })
})
