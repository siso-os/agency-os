// @vitest-environment jsdom
// The menu of every ready role: each entry opens a page that is there for them, neither locked nor empty for everybody who has the role, and is called what they
// get on it. A seller who may open the sales report read
// "Profit" in the menu, a page that is not theirs. Drawn as the server would send it to them (`asThem`), over the example shop.
import { act, Component, createElement as h, Suspense, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { modulesFor } from '../workspace/src/all.tsx'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import type { Held, Lang, Person, Role } from '../workspace/src/base/model.ts'
import { EveryModule, ModulesContext, type Module } from '../workspace/src/modules.tsx'
import { Workspace } from '../workspace/src/os.tsx'
import { present, standing } from '../workspace/src/own/block.ts'
import { OWN } from '../workspace/src/own/find.ts'
import { seesCosts } from '../workspace/src/profit/earned.ts'
import { asThem } from '../workspace/src/roles/open.ts'
import { closedTo, openTo, pagesOf, seesBooks } from '../workspace/src/roles/pages.ts'
import { draftOf, READY } from '../workspace/src/roles/ready.ts'
import { limitsOf, raises } from '../workspace/src/roles/rights.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
class Watch { observe() {} unobserve() {} disconnect() {} takeRecords() { return [] } }
beforeAll(() => {
  vi.stubGlobal('ResizeObserver', Watch)
  vi.stubGlobal('IntersectionObserver', Watch)
  // The till keeps its sales on the device; nothing is kept here.
  vi.stubGlobal('indexedDB', { open: () => ({}) })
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

const NOW = Date.parse('2026-12-30T10:00:00Z'), held = {} as Record<Lang, Held>
beforeAll(async () => { for (const lang of ['en', 'vi'] as const) held[lang] = await shop({ now: NOW, house: { lang, currency: 'USD' } }) as Held })
const liveOf = (lang: Lang) => new Box(memorySource(), structuredClone(held[lang]))
/** The ready role as it is handed out, with a page more where an owner opened one. */
const handed = (live: Box, id: (typeof READY)[number], lang: Lang, more: string[] = []): Role => { const draft = draftOf(live, id, lang === 'vi'); return { ...draft, opens: [...draft.opens, ...more], id: `r-${id}`, order: 1, by: live.me, at: 1 } }
/** The menu of whoever looks, by the names they know its pages by. */
const menuOf = (box: Box, lang: Lang): Module[] => { const me = box.one('person', box.me), house = box.one('house', 'house')!; return standing(present(openTo(pagesOf(box, me), modulesFor(lang), closedTo(box, me)), house, OWN), house).map((one) => ({ ...one, label: one.named?.(box) ?? one.label })) }

async function opened(box: Box, menu: Module[], one: Module): Promise<{ title: string; left: string; empty?: string; away?: true; broke?: string }> {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW }); vi.spyOn(console, 'error').mockImplementation(() => {}); location.hash = `#/${one.id}`
  let broke: unknown; const at = document.body.appendChild(document.createElement('div')), root = createRoot(at); cleanup = async () => { await act(async () => root.unmount()); at.remove() }
  await act(async () => { root.render(h(BoxContext, { value: box }, h(EveryModule, { value: menu }, h(ModulesContext, { value: menu }, h(ToastProvider, null, h(Hold, { told: (why: unknown) => { broke = why } }, h(Suspense, { fallback: h('i', { id: 'waits' }) }, h(one.page, { path: [] }))))))) as never) })
  await vi.waitFor(() => expect(at.querySelector('#waits')).toBeNull(), { timeout: 20_000 }); await act(async () => {})
  const title = at.querySelector('h1, h2')?.textContent?.trim() ?? ''
  const nothing = at.querySelector('.ws-nothing')?.textContent ?? undefined, away = !!at.querySelector('.ws-nothing[data-scene="locked"]')
  // What is left of it without its name, its tabs, its buttons, what is kept from them, and the scene that says there is nothing.
  for (const some of at.querySelectorAll('h1, h2, nav a, button, [role="tablist"], .ws-unread, .ws-nothing, style')) some.remove()
  const left = (at.textContent ?? '').trim(); await cleanup(); cleanup = async () => {}
  return { title, left, ...(nothing && left.length < 8 ? { empty: nothing } : {}), ...(away ? { away } : {}), ...(broke === undefined ? {} : { broke: String(broke) }) }
}

/** Whether the page has something for one of the shop's own people, were this their role. */
async function somebody(live: Box, role: string, page: string): Promise<boolean> {
  for (const { id, roles } of live.all('person').filter((one) => one.access === 'member' && !one.agent)) {
    live.patch('person', id, { roles: [role] }); const { box } = asThem(live, { person: id })!, menu = menuOf(box, 'en'), { empty, away, broke } = await opened(box, menu, menu.find((one) => one.id === page)!); live.patch('person', id, { roles: roles ?? [] })
    if (!empty && !away && !broke) return true
  }
  return false
}

describe('the menu of a ready role', () => {
  it.each([...READY.map((id) => [id, [] as string[]] as const), ['sales', ['profit']] as const])('leads %s to pages that are theirs (and %j)', async (id, more) => {
    setLocale('en'); const live = liveOf('en'); live.put('role', handed(live, id, 'en', [...more])); const { box } = asThem(live, { role: `r-${id}` })!, menu = menuOf(box, 'en'), wrong: string[] = []
    expect(menu.length).toBeGreaterThan(5)
    for (const one of menu) {
      const { title, left, empty, away, broke } = await opened(box, menu, one)
      if (broke) wrong.push(`${one.label}: ${broke}`); else if (away) wrong.push(`${one.label}: turns them away`)
      // Nothing there for a role by itself is right where it is there for somebody who has the role: their own orders, their own payslip.
      else if (empty) { if (!(await somebody(live, `r-${id}`, one.id))) wrong.push(`${one.label}: empty for everybody with this role, "${empty}"`) } else if (left.length < 8) wrong.push(`${one.label}: nothing on it but "${left}"`)
      // Where its own page goes by a name from the menu, it is that one.
      if (one.named && title !== one.label) wrong.push(`${one.label}: the page calls itself "${title}"`)
    }
    expect(wrong).toEqual([])
  }, 120_000)
  it.each([['en', 'Sales report', 'Profit'], ['vi', 'Báo cáo bán hàng', 'Lãi lỗ']] as const)('has the sales report for a seller, and the profit for whoever keeps the books (%s)', (lang, report, profit) => {
    const says = (id: (typeof READY)[number], more: string[] = []) => { const live = liveOf(lang); live.put('role', handed(live, id, lang, more)); const { box } = asThem(live, { role: `r-${id}` })!; return menuOf(box, lang).find((one) => one.id === 'profit')?.label }
    expect(says('sales')).toBeUndefined(); expect(says('sales', ['profit'])).toBe(report); expect(says('desk', ['profit'])).toBe(report); expect(says('accounts')).toBe(profit); expect(says('manager')).toBe(profit)
    expect(menuOf(liveOf(lang), lang).find((one) => one.id === 'profit')?.label, 'the owner').toBe(profit)
  })
  it.each([['en', 'Sales report'], ['vi', 'Báo cáo bán hàng']] as const)('is what the app itself shows them (%s)', async (lang, report) => {
    vi.spyOn(console, 'error').mockImplementation(() => {}); const live = liveOf(lang); live.put('role', handed(live, 'sales', lang, ['profit'])); const { box } = asThem(live, { role: 'r-sales' })!
    location.hash = '#/customers'; const at = document.body.appendChild(document.createElement('div')), root = createRoot(at); cleanup = async () => { await act(async () => root.unmount()); at.remove(); location.hash = '' }
    await act(async () => { root.render(h(Workspace, { box })) })
    await vi.waitFor(() => expect([...document.querySelectorAll('a[href="#/profit"]')].map((one) => one.textContent?.trim())).toContain(report), { timeout: 20_000 })
  }, 60_000)
  it('goes by the same rights as the page itself, for one ready role, for two, and for somebody without any', () => {
    const live = liveOf('en'), who = live.all('person').find((one) => one.access === 'member' && !one.agent)!; for (const id of READY) live.put('role', handed(live, id, 'en'))
    for (const roles of [[], ...READY.map((id) => [id]), ...READY.flatMap((one, n) => READY.slice(n + 1).map((two) => [one, two]))]) {
      live.patch('person', who.id, { roles: roles.map((id) => `r-${id}`) }); const me = live.one('person', who.id) as Person
      expect(seesBooks(live, me), roles.join(' and ') || 'no role').toBe(raises(limitsOf(live, me), me, 'entry') && seesCosts(live, me.id))
    }
  })
})
