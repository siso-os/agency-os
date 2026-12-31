// @vitest-environment jsdom
// The phone's bottom tab bar (shell v1): labelled tabs drawn as the caller's links, one current, a capped count read out
// in words; and the CSS contract jsdom cannot lay out (44 px targets, the safe area, gone from 768 px, still motion).
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BottomTabBar, type BottomTab } from '../src/bottom-tab-bar/bottom-tab-bar.tsx'

const TABS: BottomTab[] = ['today', 'sheets', 'docs', 'chat', 'tasks'].map((id) => ({
  id, label: id.toUpperCase(), icon: h('svg', { 'data-icon': id }), render: h('a', { href: `/${id}` }),
}))

function render(tabs: BottomTab[], props: Record<string, unknown> = {}) {
  const host = document.createElement('div')
  host.innerHTML = renderToStaticMarkup(h(BottomTabBar, { tabs, 'aria-label': 'Places', ...props }))
  return host
}

describe('BottomTabBar', () => {
  it('draws each tab as its own link with icon and label, and marks only the open one', () => {
    const host = render(TABS.map((tab) => ({ ...tab, active: tab.id === 'docs' })), { 'data-phone-tab-bar': '' })
    const nav = host.querySelector('nav')!
    expect(nav.getAttribute('aria-label')).toBe('Places')
    expect(nav.getAttribute('data-placement')).toBe('fixed')
    expect(nav.hasAttribute('data-phone-tab-bar')).toBe(true)
    const links = [...nav.querySelectorAll('a')]
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/today', '/sheets', '/docs', '/chat', '/tasks'])
    expect(links.map((a) => a.querySelector('.kit-tabbar-label')?.textContent)).toEqual(['TODAY', 'SHEETS', 'DOCS', 'CHAT', 'TASKS'])
    for (const a of links) {
      expect(a.className).toBe('kit-tabbar-item')
      expect(a.querySelector('.kit-tabbar-icon[aria-hidden="true"] svg')).toBeTruthy()
    }
    expect(nav.querySelectorAll('[aria-current="page"]')).toHaveLength(1)
    expect(nav.querySelector('[aria-current="page"]')?.getAttribute('href')).toBe('/docs')
  })

  it('shows a count only above zero, caps it at 99+, and reads its meaning to screen readers', () => {
    const host = render(TABS.map((tab) => tab.id === 'chat' ? { ...tab, badge: 128, badgeLabel: '128 unread' } : { ...tab, badge: 0, badgeLabel: 'none' }))
    expect(host.querySelectorAll('[data-tabbar-badge]')).toHaveLength(1)
    const chat = host.querySelector('a[href="/chat"]')!
    expect(chat.querySelector('[data-tabbar-badge]')?.textContent).toBe('99+')
    expect(chat.querySelector('.kit-tabbar-sr')?.textContent).toBe('128 unread')
    expect(host.querySelectorAll('.kit-tabbar-sr')).toHaveLength(1)
  })

  it('draws in place when asked (the /kit demo)', () => {
    expect(render(TABS, { placement: 'inline' }).querySelector('nav')?.getAttribute('data-placement')).toBe('inline')
  })

  it('keeps 44 px targets, the safe area, no bar from 768 px up, and still motion when asked', () => {
    const css = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/bottom-tab-bar/bottom-tab-bar.css'), 'utf8')
    const item = css.match(/\.kit-tabbar-item \{([^}]*)\}/)![1]!
    expect(Number(item.match(/min-height: (\d+)px/)![1])).toBeGreaterThanOrEqual(44)
    expect(Number(item.match(/min-width: (\d+)px/)![1])).toBeGreaterThanOrEqual(44)
    expect(css).toMatch(/\.kit-tabbar \{[^}]*env\(safe-area-inset-bottom\)/)
    expect(css).toMatch(/@media \(min-width: 768px\) \{\s*\.kit-tabbar\[data-placement="fixed"\] \{ display: none; \}/)
    expect(css).toMatch(/--kit-tabbar-offset: 0px/)
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/)
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i)
  })
})
