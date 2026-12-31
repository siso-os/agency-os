// @vitest-environment jsdom
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PageHead } from '../src/page-head/page-head.tsx'

function render(props: Parameters<typeof PageHead>[0]) {
  const host = document.createElement('div')
  host.innerHTML = renderToStaticMarkup(h(PageHead, props))
  return host
}

describe('PageHead', () => {
  it('keeps a single h1 and the page, tour and accessibility anchors on the header', () => {
    const host = render({ title: 'Stock', id: 'stock', className: 'mine', 'data-testid': 'head', 'data-tour': 'stock-head', 'aria-label': 'Stock screen', 'aria-describedby': 'stock-help' })
    const header = host.querySelector('header')!
    expect(host.querySelectorAll('h1')).toHaveLength(1)
    expect(header.querySelector('h1')?.textContent).toBe('Stock')
    for (const [key, value] of Object.entries({ id: 'stock', 'data-band': '', 'data-testid': 'head', 'data-tour': 'stock-head', 'aria-label': 'Stock screen', 'aria-describedby': 'stock-help' })) expect(header.getAttribute(key)).toBe(value)
    expect(header.classList.contains('mine')).toBe(true)
    expect(header.querySelector('p')).toBeNull()
    expect(header.querySelector('.kit-pagehead-actions')).toBeNull()
    expect(header.querySelector('.kit-pagehead-children')).toBeNull()
  })

  it('keeps rich lead text, action controls and tabs in their reading order', () => {
    const host = render({ title: 'Stock', lead: h('strong', null, 'At this shop'), actions: h('button', { 'data-tour': 'refresh' }, 'Refresh'), children: h('nav', { 'aria-label': 'Stock tabs' }, 'Available'), 'data-band': 'glance' })
    expect(host.querySelector('header')?.getAttribute('data-band')).toBe('glance')
    expect(host.querySelector('.kit-pagehead-lead strong')?.textContent).toBe('At this shop')
    expect(host.querySelector('.kit-pagehead-actions button')?.getAttribute('data-tour')).toBe('refresh')
    expect(host.querySelector('.kit-pagehead-children nav')?.getAttribute('aria-label')).toBe('Stock tabs')
    expect(host.textContent).toBe('StockAt this shopRefreshAvailable')
    expect(host.querySelectorAll('h1')).toHaveLength(1)
  })
})
