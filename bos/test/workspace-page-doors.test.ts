// @vitest-environment jsdom
// Switched-off or closed pages are never offered as links, buttons or commands from any other page.
import { act, Component, createElement as h, Suspense, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@siso-blocks/ui'
import { modulesFor } from '../workspace/src/all.tsx'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import type { Module } from '../workspace/src/modules.tsx'
import { EveryModule, ModulesContext, hrefOn, pageOn } from '../workspace/src/modules.tsx'
import { GROUND, present, turned } from '../workspace/src/own/block.ts'
import { OWN } from '../workspace/src/own/find.ts'
import { closedTo, openTo, pagesOf } from '../workspace/src/roles/pages.ts'
import { sample } from '../workspace/src/sample.ts'
import { agency } from '../workspace/src/sample/agency/open.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'
import { askAll } from '../workspace/src/needs.ts'
import Find from '../workspace/src/find.tsx'
import BellPanel from '../workspace/src/bell/panel.tsx'
import { ScreenCard } from '../workspace/src/talk/asked.tsx'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
class Watch { observe() {} unobserve() {} disconnect() {} takeRecords() { return [] } }
beforeAll(() => {
  vi.stubGlobal('ResizeObserver', Watch)
  vi.stubGlobal('IntersectionObserver', Watch)
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }))
  Object.assign(Element.prototype, { scrollIntoView() {}, scrollTo() {}, getAnimations: () => [], animate: () => ({ finished: Promise.resolve(), cancel() {}, play() {}, pause() {}, finish() {}, addEventListener() {} }) })
  HTMLCanvasElement.prototype.getContext = (() => null) as never
})

let cleanup = async () => {}
afterEach(async () => { await cleanup(); cleanup = async () => {}; vi.useRealTimers(); vi.restoreAllMocks() })

class Hold extends Component<{ children?: ReactNode; told: (why: unknown) => void }, { broke: boolean }> {
  override state = { broke: false }
  static getDerivedStateFromError() { return { broke: true } }
  override componentDidCatch(why: unknown) { this.props.told(why) }
  override render() { return this.state.broke ? null : this.props.children }
}

const pageOfHref = (href: string | null): string | undefined => {
  if (!href?.startsWith('#/')) return undefined
  return href.slice(2).split(/[/?#]/)[0] || undefined
}

function visibleModules(box: Box, every: Module[]): Module[] {
  const house = box.one('house', 'house')!, me = box.one('person', box.me), roles = box.all('role')
  const open = openTo(roles.length ? pagesOf(box, me) : null, every, house.trial && closedTo(box, me))
  return present(open, house, OWN)
}

async function renderPage(box: Box, every: Module[], visible: Module[], id: string, path: string[] = []): Promise<{ links: { href: string; text: string; target: string }[]; broke?: string }> {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const one = every.find((each) => each.id === id)!
  let broke: unknown
  location.hash = path.length ? `#/${id}/${path.join('/')}` : `#/${id}`
  const at = document.body.appendChild(document.createElement('div'))
  const root = createRoot(at)
  cleanup = async () => { await act(async () => root.unmount()); at.remove() }
  await act(async () => {
    root.render(
      h(BoxContext, { value: box },
        h(EveryModule, { value: every },
          h(ModulesContext, { value: visible },
            h(ToastProvider, null,
              h(Hold, { told: (why) => { broke = why } },
                h(Suspense, { fallback: h('i', { id: 'waits' }) },
                  h(one.page, { path }),
                ),
              ),
            ),
          ),
        ),
      ) as never,
    )
  })
  await vi.waitFor(() => expect(at.querySelector('#waits')).toBeNull(), { timeout: 20_000 })
  await act(async () => {})
  const links = [...at.querySelectorAll<HTMLAnchorElement>('a[href^="#/"]')].map((a) => ({
    href: a.getAttribute('href')!,
    text: (a.textContent ?? '').trim().slice(0, 60),
    target: pageOfHref(a.getAttribute('href')) ?? '',
  }))
  await cleanup()
  cleanup = async () => {}
  return { links, ...(broke === undefined ? {} : { broke: String(broke) }) }
}

describe('switched-off page doors', () => {
  it('Home offers no links to calendar, day, or story when switched off (afternoon)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 5, 10, 15, 0, 0)) // 15:00 -> afternoon ("Watch the day")
    const start = sample()
    const every = modulesFor('en')
    const box = new Box(memorySource(), start)
    let places = box.one('house', 'house')!.places
    for (const off of ['calendar', 'day', 'story']) {
      places = turned(every, { places }, off, false)
    }
    box.patch('house', 'house', { places })
    const visible = visibleModules(box, every)
    expect(visible.some((m) => m.id === 'calendar')).toBe(false)
    expect(visible.some((m) => m.id === 'day')).toBe(false)
    expect(visible.some((m) => m.id === 'story')).toBe(false)

    const { links } = await renderPage(box, every, visible, 'home')
    const bad = links.filter((l) => ['calendar', 'day', 'story'].includes(l.target))
    expect(bad).toEqual([])
  }, 30_000)

  // The card comes late into a talk, so the walk through every page below saw its link only on a slow machine.
  it.each([[true, 1], [false, 0]])('a page carried into a talk is a link only where pages are on (%s)', async (on, links) => {
    const box = new Box(memorySource(), sample()), every = modulesFor('en'), at = document.body.appendChild(document.createElement('div')), root = createRoot(at)
    cleanup = async () => { await act(async () => root.unmount()); at.remove() }
    await act(async () => { root.render(h(BoxContext, { value: box }, h(ModulesContext, { value: every.filter((one) => on || one.id !== 'screens') }, h(ToastProvider, null, h(ScreenCard, { screen: box.all('screen')[0]! })))) as never) })
    expect(at.querySelectorAll('a[href^="#/screens/"]')).toHaveLength(links); expect(at.textContent).toContain(box.all('screen')[0]!.name)
  })
  it('no page in Common, Agency, or Shop offers a link to any switched-off page', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 5, 10, 15, 0, 0))
    const every = modulesFor('en')
    const switchable = every.filter((m) => !m.aside && !GROUND.has(m.id) && m.id !== 'home').map((m) => m.id)
    const fixtures = [
      ['common', sample()],
      ['agency', await agency()],
      ['shop', await shop()],
    ] as const

    const violations: string[] = []
    for (const [name, start] of fixtures) {
      const box = new Box(memorySource(), start)
      const house = box.one('house', 'house')!
      // Render every page with ONLY home and itself switched on (all other switchable pages off)
      for (const pageId of every.map((m) => m.id)) {
        if (pageId === 'settings') continue // Settings -> Blocks intentionally lists blocks to toggle
        const places = ['home', ...(pageId === 'home' ? [] : [pageId])]
        box.patch('house', 'house', { places })
        const visible = visibleModules(box, every)
        const allowed = new Set(visible.map((m) => m.id))
        const { links } = await renderPage(box, every, visible, pageId)
        for (const link of links) {
          if (link.target && switchable.includes(link.target) && !allowed.has(link.target)) {
            violations.push(`${name}:${pageId} -> ${link.href} (${link.text})`)
          }
        }
      }
      box.patch('house', 'house', { places: house.places })
    }
    expect(violations).toEqual([])
  }, 180_000)

  it('Bell panel, Needs, and Command Palette offer no doors to switched-off pages when each page is off in turn', async () => {
    const every = modulesFor('en')
    const switchable = every.filter((m) => !m.aside && !GROUND.has(m.id) && m.id !== 'home').map((m) => m.id)
    const box = new Box(memorySource(), sample())
    const violations: string[] = []

    for (const off of switchable) {
      box.patch('house', 'house', { places: turned(every, { places: [] }, off, false) })
      const visible = visibleModules(box, every)
      const needs = askAll(box, visible)
      for (const n of needs.yours) {
        if (pageOfHref(n.href) === off) violations.push(`needs.yours[${off}] -> ${n.href}`)
      }
      for (const a of needs.agents) {
        if (pageOfHref(a.href) === off) violations.push(`needs.agents[${off}] -> ${a.href}`)
      }
      // Check BellPanel when 'day' is off
      if (off === 'day') {
        const at = document.body.appendChild(document.createElement('div'))
        const root = createRoot(at)
        cleanup = async () => { await act(async () => root.unmount()); at.remove() }
        const manyNeeds = { ...needs, yours: Array.from({ length: 6 }, (_, i) => ({ id: `n${i}`, title: `Need ${i}`, at: Date.now(), href: '#/home', icon: null, of: 'home', rank: 'rest' as const })) }
        await act(async () => {
          root.render(h(BoxContext, { value: box }, h(EveryModule, { value: every }, h(ModulesContext, { value: visible }, h(ToastProvider, null, h(BellPanel, { needs: manyNeeds, onClose: () => {} }))))) as never)
        })
        const badLinks = [...at.querySelectorAll<HTMLAnchorElement>('a[href^="#/day"]')]
        if (badLinks.length) violations.push(`bell[day] -> ${badLinks.map((a) => a.getAttribute('href')).join(',')}`)
        await cleanup(); cleanup = async () => {}
      }
      // Check Command Palette does not list switched-off page in Find
      if (['calendar', 'day', 'story', 'orders', 'money'].includes(off)) {
        const at = document.body.appendChild(document.createElement('div'))
        const root = createRoot(at)
        cleanup = async () => { await act(async () => root.unmount()); at.remove() }
        await act(async () => {
          root.render(h(BoxContext, { value: box }, h(EveryModule, { value: every }, h(ModulesContext, { value: visible }, h(ToastProvider, null, h(Find, { modules: visible, onClose: () => {} }))))) as never)
        })
        // Find renders CommandPalette; make sure switched-off module label is not offered as an item
        const offMod = every.find((m) => m.id === off)!
        const options = [...at.querySelectorAll('[role="option"]')].map((el) => el.textContent ?? '')
        if (options.some((txt) => txt.trim() === offMod.label)) violations.push(`find[${off}] -> ${offMod.label}`)
        await cleanup(); cleanup = async () => {}
      }
    }
    expect(violations).toEqual([])
  }, 60_000)

  it('pageOn and hrefOn enforce house switches, role opens, and trial gates consistently', () => {
    const every = modulesFor('en')
    const switchable = every.filter((m) => !m.aside && !GROUND.has(m.id) && m.id !== 'home').map((m) => m.id)
    const box = new Box(memorySource(), sample())
    for (const off of switchable) {
      box.patch('house', 'house', { places: turned(every, { places: [] }, off, false) })
      expect(pageOn(box, off)).toBe(false)
      expect(hrefOn(box, `#/${off}/item-1`)).toBe(false)
      expect(pageOn(box, 'home')).toBe(true)
      expect(hrefOn(box, 'https://example.com')).toBe(true)
    }
    // Role restriction closes even GROUND pages (docs, tables, agents)
    box.patch('house', 'house', { places: [] })
    box.put('role', { id: 'narrow', name: 'Narrow', icon: 'User', order: 1, by: box.me, at: 1, opens: ['home', 'orders'], parts: {}, tables: {} })
    const member = { ...box.one('person', box.me)!, id: 'mem-1', name: 'Member', access: 'member' as const, roles: ['narrow'] }
    box.put('person', member)
    expect(pageOn(box, 'orders', member)).toBe(true)
    expect(pageOn(box, 'calendar', member)).toBe(false)
    expect(pageOn(box, 'docs', member)).toBe(false)
    expect(pageOn(box, 'tables', member)).toBe(false)
    expect(pageOn(box, 'agents', member)).toBe(false)
    expect(hrefOn(box, '#/docs/d1', member)).toBe(false)
    // Trial restriction closes page to non-owner not listed in trial
    box.patch('house', 'house', { trial: { orders: [] } })
    expect(pageOn(box, 'orders', member)).toBe(false)
    expect(pageOn(box, 'orders')).toBe(true) // owner still sees trial pages
  })
})
