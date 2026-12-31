// The "/" hint in SearchInput (.kit-search-kbd) drew at the kit's 12 px (--sys-text-xs), a fourth type size in a band of
// 13, 15 and 24 px on a partner's point of sale (15 Nov), where the page check allows three. It takes the field's own
// step now, --sys-text-sm, which the input already uses. Read from the CSS by this file's own path: jsdom does not lay out.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement as h } from 'react'
import { describe, expect, it } from 'vitest'
import { SearchInput } from '../src/toolbar/toolbar.tsx'

const here = path.dirname(fileURLToPath(import.meta.url))
const read = (file: string) => readFileSync(path.join(here, '../src', file), 'utf8')
const rule = (css: string, selector: string) => css.match(new RegExp(`\\n${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`))?.[1] ?? ''

describe('SearchInput\'s "/" hint', () => {
  it('is drawn with the kit key class and the search\'s own hint class', () => {
    const html = renderToStaticMarkup(h(SearchInput, { value: '', onValueChange: () => {} }))
    expect(html).toMatch(/<kbd class="kit-kbd kit-search-kbd">\/<\/kbd>/)
  })

  it('takes the input\'s type step (--sys-text-sm), not the key\'s 12 px', () => {
    const css = read('toolbar/toolbar.css')
    expect(rule(css, '.kit-search input')).toMatch(/font-size:\s*var\(--sys-text-sm\)/)
    expect(rule(css, '.kit-search .kit-search-kbd')).toMatch(/font-size:\s*var\(--sys-text-sm\)/)
    // The kit key is still 12 px everywhere else, and the hint's rule outranks it inside the same layer (two classes).
    expect(rule(read('kbd/kbd.css'), '.kit-kbd')).toMatch(/font-size:\s*var\(--sys-text-xs\)/)
  })

  it('is a step the tokens define', () => {
    const tokens = readFileSync(path.join(here, '../tokens/default.css'), 'utf8')
    expect(tokens).toMatch(/--sys-text-sm:\s*13px/)
  })
})
