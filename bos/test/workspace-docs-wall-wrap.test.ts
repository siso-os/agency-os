import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const DOCS_CSS = resolve(import.meta.dirname, '../workspace/src/docs/docs.css')

describe('docs compact wall snippet wrapping (prove-screens regression)', () => {
  it('wraps compact Knowledge Wall snippets instead of clipping them with nowrap/ellipsis', () => {
    const css = readFileSync(DOCS_CSS, 'utf8')
    const matches = [...css.matchAll(/\.ws-wall\[data-compact\]\s+li\s*>\s*a\s*>\s*span:not\(\.ws-ground\)\s*\{([^}]*)\}/g)]
    expect(matches.length).toBeGreaterThan(0)
    const combined = matches.map((m) => m[1]).join('\n')
    expect(combined).toContain('white-space: normal')
    expect(combined).toContain('overflow-wrap: anywhere')
    expect(combined).not.toMatch(/white-space\s*:\s*nowrap/i)
    expect(combined).not.toMatch(/text-overflow\s*:\s*ellipsis/i)
  })
})
