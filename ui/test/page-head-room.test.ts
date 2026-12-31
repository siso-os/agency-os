// A head with more buttons than fit beside its title: the title keeps the width of its own line and the buttons wrap
// below it. When the title could shrink (flex: 1), nine buttons squeezed it to one word a line. jsdom lays nothing out,
// so this holds the rules themselves.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync(new URL('../src/page-head/page-head.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const wide = css.slice(css.indexOf('@media (min-width: 640px)'))
const rule = (from: string, name: string) => new RegExp(`\\.${name}\\s*\\{([^}]*)\\}`).exec(from)?.[1] ?? ''

describe('a page head with many buttons', () => {
  it('lets the row wrap, and never lets the title shrink', () => {
    expect(rule(wide, 'kit-pagehead-row')).toMatch(/flex-wrap:\s*wrap/)
    expect(rule(wide, 'kit-pagehead-copy')).toMatch(/flex:\s*1 0 auto/)
  })
  it('does not let a long line under the title make the title wide', () => {
    expect(rule(css, 'kit-pagehead-lead')).toMatch(/contain:\s*inline-size/)
    expect(rule(css, 'kit-pagehead-lead')).toMatch(/overflow-wrap:\s*anywhere/)
  })
})
