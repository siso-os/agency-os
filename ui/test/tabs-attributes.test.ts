// Tabs (ui/src/tabs): every data-* prop lands on the row of tabs (the .kit-tabs-list element) in the server-rendered
// markup, so a tour can point at the row on first paint; not on the root, and no effect sets it later.
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { TabPanel, Tabs, type TabItem } from '../src/tabs/tabs.tsx'

const items: TabItem[] = [
  { value: 'lines', label: 'Dòng', count: 3 },
  { value: 'payments', label: 'Thanh toán' },
]

const open = (html: string, cls: string) => {
  const m = html.match(new RegExp(`<div\\b[^>]*\\bclass="[^"]*\\b${cls}\\b[^"]*"[^>]*>`))
  expect(m, html.slice(0, 400)).not.toBeNull()
  return m![0]
}

describe('Tabs data-* attributes', () => {
  it('puts data-tour (and any data-*) on the row of tabs, not on the root', () => {
    const html = renderToStaticMarkup(h(Tabs, { items, label: 'Hoá đơn', 'data-tour': 'inv-tabs', 'data-step': 2 },
      h(TabPanel, { value: 'lines', children: 'lines' }), h(TabPanel, { value: 'payments', children: 'payments' })))
    const row = open(html, 'kit-tabs-list')
    expect(row).toContain(' data-tour="inv-tabs"')
    expect(row).toContain(' data-step="2"')
    expect(row).toContain(' aria-label="Hoá đơn"')
    const root = open(html, 'kit-tabs')
    expect(root).not.toContain('data-tour')
    expect(root).not.toContain('data-step')
    expect(html.match(/data-tour=/g)).toHaveLength(1)
  })

  it('draws as before without them', () => {
    const html = renderToStaticMarkup(h(Tabs, { items, label: 'Hoá đơn', className: 'mine' }))
    expect(open(html, 'kit-tabs')).toMatch(/class="kit-tabs mine"/)
    expect(open(html, 'kit-tabs-list')).not.toMatch(/data-(tour|step)/)
    expect(html).toContain('Thanh toán')
  })
})
