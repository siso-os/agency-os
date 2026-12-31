// @vitest-environment jsdom
// PageActions (ui/src/page-actions): both forms are in the page and CSS shows one at the shell's 768 px break,
// so nothing jumps while the page loads. The CSS contract is read from the file because jsdom does not lay out, by a
// path from this file (not the working directory), so the test passes from whatever folder vitest starts in.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PageActions, type PageAction } from '../src/page-actions/page-actions.tsx'
import { PageHead } from '../src/page-head/page-head.tsx'

const src = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src')
const noop = () => {}
const actions: PageAction[] = [
  { id: 'returns', label: 'Returns', onSelect: noop },
  { id: 'parked', label: 'Held carts', count: 2, onSelect: noop },
  { id: 'shift', label: 'Close shift', onSelect: noop, disabled: true },
]

function render(node: ReturnType<typeof h>) {
  const host = document.createElement('div')
  host.innerHTML = renderToStaticMarkup(node)
  return host
}

describe('PageActions', () => {
  it('draws quiet buttons for a laptop and one named menu button for a phone', () => {
    const host = render(h(PageActions, { actions }))
    const buttons = [...host.querySelectorAll('.kit-pageactions-row button')]
    expect(buttons.map((b) => b.getAttribute('data-action'))).toEqual(['returns', 'parked', 'shift'])
    expect(buttons.map((b) => b.textContent)).toEqual(['Returns', 'Held carts2', 'Close shift'])
    expect(buttons[2]!.hasAttribute('disabled')).toBe(true)
    const more = host.querySelectorAll('.kit-pageactions-phone .kit-pageactions-more')
    expect(more).toHaveLength(1)
    expect(more[0]!.getAttribute('aria-label')).toBeTruthy()
    expect(host.querySelector('.kit-pageactions')?.getAttribute('data-count')).toBe('3')
  })

  it('takes a menu name, and draws nothing without actions', () => {
    expect(render(h(PageActions, { actions, label: 'Till actions' })).querySelector('.kit-pageactions-more')?.getAttribute('aria-label')).toBe('Till actions')
    expect(render(h(PageActions, { actions: [] })).innerHTML).toBe('')
  })

  it('sits in PageHead as its actions', () => {
    const host = render(h(PageHead, { title: 'Till', lead: 'Shift #3 open', actions: h(PageActions, { actions }) }))
    expect(host.querySelector('.kit-pagehead-actions > .kit-pageactions')).not.toBeNull()
    expect(host.querySelectorAll('h1')).toHaveLength(1)
  })

  it('switches form at 768 px and keeps the phone head to one row', () => {
    const css = readFileSync(path.join(src, 'page-actions/page-actions.css'), 'utf8')
    expect(css).toMatch(/@layer kit/)
    expect(css).toMatch(/\.kit-pageactions-row\s*\{[^}]*display:\s*none/)
    expect(css).toMatch(/@media \(min-width: 768px\)[\s\S]*\.kit-pageactions-row\s*\{[^}]*display:\s*flex[\s\S]*\.kit-pageactions-phone\s*\{[^}]*display:\s*none/)
    expect(css).toMatch(/\.kit-pageactions-more\s*\{[^}]*min-width:\s*44px;[^}]*min-height:\s*44px/)
    const head = readFileSync(path.join(src, 'page-head/page-head.css'), 'utf8')
    expect(head).toMatch(/@media \(max-width: 767\.98px\)[\s\S]*\.kit-pagehead-lead\s*\{\s*display:\s*none/)
    expect(head).toMatch(/\.kit-pagehead-row:has\(> \.kit-pagehead-actions > \.kit-pageactions\)\s*\{[^}]*flex-direction:\s*row/)
  })
})
