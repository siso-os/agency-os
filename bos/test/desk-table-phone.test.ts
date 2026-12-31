// Every desk table is cards on a phone up to 767 px (bos/src/desk/screen/data-table-phone.css), not only under the
// kit's 480 px: the kit's own card rules, scoped to the wrapper (.desk-dt), from 480 to 767.98 px; from 768 px up the
// table is the kit's, untouched. A copied rule that drifts from the kit's, or a breakpoint that moves, fails here.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const read = (f: string) => readFileSync(path.join(REPO, f), 'utf8')
const css = read('bos/src/desk/screen/data-table-phone.css')
const kit = read('ui/src/data-table/data-table.css')
const wrapper = read('bos/src/desk/screen/data-table.tsx')
/** The declarations of a CSS block, one per selector list, comments dropped. */
const rules = (block: string) => [...block.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: String(m[1]).trim(), body: String(m[2]).trim() }))
const PHONE = '@media (max-width: 479.98px) {'
const kitPhone = kit.split(PHONE).slice(1).map((after) => after.slice(0, after.indexOf('\n}\n'))).join('\n')
const ours = css.slice(css.indexOf('@media (min-width: 480px) and (max-width: 767.98px) {'))

describe('a desk table on a phone', () => {
  it('is cards from 480 px to 767.98 px, and nothing applies from 768 px up', () => {
    expect(css).toContain('@media (min-width: 480px) and (max-width: 767.98px) {')
    expect(css.match(/@media/g)).toHaveLength(1)
    expect(css).toMatch(/^@layer kit \{/m)
  })
  it('keeps every one of the kit\'s card rules, the same declarations, scoped to the wrapper', () => {
    const theirs = rules(kitPhone).filter((r) => r.body)
    const mine = new Map(rules(ours).map((r) => [r.sel, r.body]))
    expect(theirs.length).toBeGreaterThan(20)
    for (const r of theirs) {
      const scoped = r.sel.split(',').map((s) => `.desk-dt ${s.trim()}`).join(', ')
      expect(mine.get(scoped), scoped).toBe(r.body)
    }
    for (const sel of mine.keys()) for (const part of sel.split(',')) expect(part.trim().startsWith('.desk-dt '), part).toBe(true)
  })
  it('gives a chip without a place the small line, and leaves the column name out', () => {
    const dense = read('bos/src/desk/screen/dense.css'), chip = ".desk-dt .kit-dt-table .kit-dt-row[data-phone-row] > .kit-dt-cell:not([data-lead], [data-phone]):has(> .kit-dt-value > .sb:only-child)"
    const mine = new Map(rules(dense).map((r) => [r.sel, r.body]))
    expect(mine.get(chip)).toContain('grid-column: 2'); expect(mine.get(`${chip} > .kit-dt-label`)).toBe('display: none;')
    // The names the rule leans on are the ones the table and the chip draw.
    expect(read('ui/src/data-table/data-table.tsx')).toContain('className="kit-dt-value"'); expect(read('ui/src/status-badge/status-badge.tsx')).toContain("['sb', className]")
  })
  it('is loaded with every table: the wrapper imports it and draws inside .desk-dt', () => {
    expect(wrapper).toContain("import './data-table-phone.css'")
    expect(wrapper).toContain('className="desk-dt"')
  })
})
