// The side-nav frame says it is a kit shell. The page check's dashboard rule looks for `.k-app, .k-topapp,
// [data-kit-shell]` (packages/ui/bin/pagecheck.js); a host page on this frame has only SidebarProvider's root to show.
// The caller's class, style and other props still reach that root as before.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SidebarProvider } from '../src/sidebar/sidebar.tsx'

const root = (html: string) => {
  const m = html.match(/^<div\b([^>]*)>/)
  expect(m, html.slice(0, 300)).not.toBeNull()
  return m![1]
}

describe('SidebarProvider is a kit shell', () => {
  it('its root element carries data-kit-shell', () => {
    const attrs = root(renderToStaticMarkup(createElement(SidebarProvider, null, 'page')))
    expect(attrs).toMatch(/\sdata-kit-shell(="[^"]*")?(\s|$)/)
  })

  it("keeps the caller's className, style and props on that root", () => {
    const attrs = root(renderToStaticMarkup(createElement(SidebarProvider, { className: 'host-frame', style: { minHeight: '50vh' }, id: 'frame', 'aria-label': 'App' }, 'page')))
    expect(attrs).toMatch(/\sdata-kit-shell(="[^"]*")?(\s|$)/)
    expect(attrs).toMatch(/\sclass="[^"]*\bgroup\/sidebar-wrapper\b[^"]*\bhost-frame\b[^"]*"/)
    expect(attrs).toMatch(/\sstyle="[^"]*--sidebar-width:16rem;[^"]*min-height:50vh[^"]*"/)
    expect(attrs).toContain(' id="frame"')
    expect(attrs).toContain(' aria-label="App"')
  })
})
