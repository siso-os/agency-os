// Every menu, drop-down and pop-up changes `aria-expanded` and `data-popup-open` on the button that opens it. One rule anywhere that asks
// `:has([aria-expanded="true"])` makes the browser look the whole page over again each time, for a page that has nothing to do with it:
// 20 to 40 ms on the customer list, on opening and on shutting. Whoever must know says so on its own element instead (`data-kept`, `data-shows`).
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(import.meta.dirname, '../..'), READ = ['ui/src', 'bos/src', 'bos/workspace/src'], SAYS = '(?:aria-expanded|data-popup-open)'
const files = (kind: RegExp) => READ.flatMap((at) => readdirSync(join(root, at), { recursive: true, encoding: 'utf8' }).filter((name) => kind.test(name)).map((name) => join(at, name)))
/** What stands between the brackets of every `:has(` of a sheet. */
const askedOf = (css: string) => [...css.matchAll(/:has\(/g)].map(({ index }) => { let deep = 1, at = index + 5; while (deep && at < css.length) { if (css[at] === '(') deep++; if (css[at] === ')') deep--; at++ } return css.slice(index + 5, at - 1) })
const bad = (css: string) => askedOf(css.replace(/\/\*[\s\S]*?\*\//g, '')).filter((inside) => new RegExp(`\\[${SAYS}`).test(inside))

describe('opening something costs the page nothing', () => {
  it('finds such a rule, also inside other brackets, and leaves the plain ones alone', () => {
    expect(bad(".a:has([aria-expanded='true']) { color: red }")).toHaveLength(1)
    expect(bad('.a:has(> :is(.b, [data-popup-open])) .c { color: red }')).toHaveLength(1)
    expect(bad(".a[aria-expanded='true'] { color: red } .b:has(> .c) [data-popup-open] { color: red } /* .d:has([aria-expanded]) */")).toHaveLength(0)
  })
  it('no sheet of ours asks whether something inside stands open', () => {
    const sheets = files(/\.css$/)
    expect(sheets.length).toBeGreaterThan(100)
    expect(sheets.flatMap((file) => bad(readFileSync(join(root, file), 'utf8')).map((inside) => `${file}: :has(${inside})`))).toEqual([])
  })
  it('and no class of Tailwind does', () => {
    const word = new RegExp(`has-(?:\\[+)?${SAYS}`)
    expect(files(/\.tsx?$/).filter((file) => word.test(readFileSync(join(root, file), 'utf8')))).toEqual([])
  })
})
