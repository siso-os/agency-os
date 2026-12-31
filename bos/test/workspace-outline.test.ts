// @vitest-environment jsdom
// Page outlines: match each module's layout, stay hidden for the first 120 ms, give way the moment the page is there,
// announce "Loading <page>" once, and stay calm with reduced motion.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, createElement, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { OUTLINE_DELAY_MS, STANDS_MS, outlineFor, type Outline } from '../workspace/src/base/outline.ts'
import { PageOutline } from '../workspace/src/base/page-outline.tsx'
import { ModulesContext, type Module } from '../workspace/src/modules.tsx'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('outline mapping and timing', () => {
  it('maps modules to the seven outline shapes and defaults to list', () => {
    expect(outlineFor({ id: 'orders' })).toBe('list')
    expect(outlineFor({ id: 'unknown-mod' })).toBe('list')
    expect(outlineFor({ id: 'bespoke' })).toBe('board')
    expect(outlineFor({ id: 'tables' })).toBe('cards')
    expect(outlineFor({ id: 'calendar' })).toBe('days')
    expect(outlineFor({ id: 'studio' })).toBe('wall')
    expect(outlineFor({ id: 'people' })).toBe('wall')
    expect(outlineFor({ id: 'docs' })).toBe('split')
    expect(outlineFor({ id: 'home' })).toBe('big')
    expect(outlineFor({ id: 'orders', outline: 'cards' })).toBe('cards')
  })

  it('waits 120 ms on a first load, and lets the page before stand for 200', () => {
    expect(OUTLINE_DELAY_MS).toBe(120)
    expect(STANDS_MS).toBe(200)
  })
})

describe('PageOutline rendering and timing rules', () => {
  const host = () => { const el = document.createElement('div'); document.body.appendChild(el); return el }
  const wrap = (mod: Module, child: ReactNode) => {
    const box = new Box(memorySource(), bare({ name: 'Test' }))
    return createElement(BoxContext, { value: box }, createElement(ModulesContext, { value: [mod] }, child))
  }

  it('stays quiet for 120 ms, then announces "Loading <page>" once with real heading', () => {
    vi.useFakeTimers()
    const el = host(), root = createRoot(el)
    const mod: Module = { id: 'orders', label: 'Orders', icon: null, page: () => null }
    act(() => { root.render(wrap(mod, createElement(PageOutline, { module: mod }))) })

    expect(el.querySelector('[data-outline="list"]')?.getAttribute('data-state')).toBe('quiet')
    expect(el.querySelectorAll('[role="status"]')).toHaveLength(0)

    act(() => { vi.advanceTimersByTime(119) })
    expect(el.querySelector('[data-outline="list"]')?.getAttribute('data-state')).toBe('quiet')

    act(() => { vi.advanceTimersByTime(1) })
    expect(el.querySelector('[data-outline="list"]')?.getAttribute('data-state')).toBe('shown')
    const statuses = el.querySelectorAll('[role="status"]')
    expect(statuses).toHaveLength(1)
    expect(statuses[0]?.textContent).toBe('Loading Orders')
    expect(el.querySelector('h1')?.textContent).toBe('Orders')
    expect(el.querySelector('.ws-ol-tabs')).toBeTruthy()
    act(() => { root.unmount() })
  })

  it('never flashes when waiting ends before 120 ms, and goes the moment waiting ends', () => {
    vi.useFakeTimers()
    const el = host(), root = createRoot(el)
    const mod: Module = { id: 'tables', label: 'Tables', icon: null, page: () => null }, draw = (waiting: boolean, delayMs?: number) => act(() => { root.render(wrap(mod, createElement(PageOutline, { module: mod, waiting, delayMs }))) })
    draw(true); act(() => { vi.advanceTimersByTime(80) }); draw(false); act(() => { vi.advanceTimersByTime(500) })
    expect(el.querySelector('[data-state="shown"]')).toBeNull()
    draw(true); act(() => { vi.advanceTimersByTime(120) }); expect(el.querySelector('[data-state="shown"]')).toBeTruthy()
    draw(false); expect(el.querySelector('[data-state="shown"]')).toBeNull()
    act(() => { root.unmount() })
  })

  it('stands from the first draw when it takes the place of a page', () => {
    const el = host(), root = createRoot(el), mod: Module = { id: 'orders', label: 'Orders', icon: null, page: () => null }
    act(() => { root.render(wrap(mod, createElement(PageOutline, { module: mod, delayMs: 0 }))) })
    expect(el.querySelector('[data-state="shown"] h1')?.textContent).toBe('Orders')
    act(() => { root.unmount() })
  })

  it.each<Outline>(['list', 'board', 'cards', 'days', 'wall', 'split', 'big'])('renders the %s outline cleanly', (kind) => {
    vi.useFakeTimers()
    const el = host(), root = createRoot(el)
    const mod: Module = { id: 'test', label: 'Demo', outline: kind, icon: null, page: () => null }
    act(() => { root.render(wrap(mod, createElement(PageOutline, { module: mod }))) })
    act(() => { vi.advanceTimersByTime(120) })
    expect(el.querySelector(`[data-outline="${kind}"][data-state="shown"]`)).toBeTruthy()
    expect(el.querySelector('[role="status"]')?.textContent).toBe('Loading Demo')
    act(() => { root.unmount() })
  })

  it('keeps page-outline.css quiet with no shimmer and no motion under prefers-reduced-motion', () => {
    const css = readFileSync(resolve(process.cwd(), 'bos/workspace/src/base/page-outline.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(css).toContain('@layer app')
    expect(css).toMatch(/prefers-reduced-motion:\s*reduce[\s\S]*animation:\s*none/)
    expect(css).not.toMatch(/linear-gradient|shimmer/i)
  })
})
