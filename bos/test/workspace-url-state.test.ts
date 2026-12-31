// @vitest-environment jsdom
// URL-persisted filters, strict date/enum parsers, legacy tab aliasing, and deep-link panel jump highlight.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildHashWithQuery, jumpToPanel, parseDateRange, parseEnum, parseIsoDate, readHashQuery, resolveTab, writeHashQuery } from '../workspace/src/base/url-state.ts'

beforeEach(() => {
  window.history.replaceState(null, '', '/#/customers')
})
afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('URL-persisted filters & deep-link jump (Item 8)', () => {
  it('writes filters into the hash address in deterministic order and cleans up when cleared', () => {
    writeHashQuery({ stage: 'hot', owing: 'owing', empty: '', none: undefined })
    expect(window.location.hash).toBe('#/customers?owing=owing&stage=hot')

    const parsed = readHashQuery()
    expect(parsed.get('owing')).toBe('owing')
    expect(parsed.get('stage')).toBe('hot')
    expect(parsed.has('empty')).toBe(false)

    // Clearing all filters removes `?` completely so default URLs stay clean.
    writeHashQuery({ stage: '', owing: '' })
    expect(window.location.hash).toBe('#/customers')
  })

  it('supports array filter params in buildHashWithQuery and readHashQuery', () => {
    const hash = buildHashWithQuery('#/goods', { state: ['low', 'out'], brand: 'Acme', view: '' })
    expect(hash).toBe('#/goods?brand=Acme&state=low&state=out')
    const p = readHashQuery(hash, '')
    expect(p.getAll('state')).toEqual(['low', 'out'])
    expect(p.get('brand')).toBe('Acme')
  })

  it('strictly validates ISO dates, date ranges, enums, and legacy tab aliases', () => {
    expect(parseIsoDate('2026-12-27')).toBe('2026-12-27')
    expect(parseIsoDate('2026-02-30')).toBe('')
    expect(parseIsoDate('not-a-date')).toBe('')

    expect(parseDateRange(new URLSearchParams('from=2026-01-01&to=2026-01-31'))).toEqual({ from: '2026-01-01', to: '2026-01-31' })
    expect(parseDateRange(new URLSearchParams('from=2026-02-01&to=2026-01-01'))).toEqual({ from: '', to: '' })

    expect(parseEnum('open', ['all', 'open'] as const, 'all')).toBe('open')
    expect(parseEnum('bogus', ['all', 'open'] as const, 'all')).toBe('all')

    expect(resolveTab('channels', ['orders', 'sync'] as const, 'orders', { channels: 'sync', stock: 'sync' })).toEqual({ tab: 'sync', aliased: true })
    expect(resolveTab('orders', ['orders', 'sync'] as const, 'orders', { channels: 'sync' })).toEqual({ tab: 'orders', aliased: false })
    expect(resolveTab('retired', ['orders', 'sync'] as const, 'orders')).toEqual({ tab: 'orders', aliased: false })
  })

  it('waits for a lazily rendered panel via MutationObserver, scrolls with offset, highlights, and clears after timeout', async () => {
    vi.useFakeTimers()
    const stop = jumpToPanel('roles', { resyncMs: 700, highlightMs: 2500 })

    // Lazily append the panel after navigation.
    const panel = document.createElement('section')
    panel.setAttribute('data-panel', 'roles')
    const scrollIntoView = vi.fn()
    panel.scrollIntoView = scrollIntoView
    document.body.appendChild(panel)

    // Let MutationObserver microtask fire.
    await Promise.resolve()
    expect(panel.style.scrollMarginTop).toBe('5rem')
    expect(panel.hasAttribute('data-jump-hit')).toBe(true)
    expect(scrollIntoView).toHaveBeenCalledTimes(1)

    // Re-scrolls once at 700 ms after async layout settles.
    vi.advanceTimersByTime(700)
    expect(scrollIntoView).toHaveBeenCalledTimes(2)

    // Highlight clears at 2500 ms.
    vi.advanceTimersByTime(1800)
    expect(panel.hasAttribute('data-jump-hit')).toBe(false)
    stop()
  })
})
