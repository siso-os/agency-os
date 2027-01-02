// @vitest-environment jsdom
// In a shop where whoever sells sees only what they sold themselves, no page tells them what the shop takes: not the customers page, not what sold best on the first
// page. And the file with everybody's phone number in it is for an owner and a deputy. Every page is opened as each role, on what the server really gives it.
import { act, createElement as h, Suspense, type ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import { ToastProvider } from '@siso-blocks/ui'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { modulesFor } from '../workspace/src/all.tsx'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { KINDS, type Kind, type Role, type Table } from '../workspace/src/base/model.ts'
import { ShopBest } from '../workspace/src/home/shop.tsx'
import { EveryModule, ModulesContext, type Module } from '../workspace/src/modules.tsx'
import { shop } from '../workspace/src/sample/shop/open.ts'
import { asSeen, sees } from '../workspace/src/server/sight.ts'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
// The first page that is opened brings its code with it, and on a busy machine that takes its time.
vi.setConfig({ testTimeout: 60_000 })
const OWNER = 'nora', STAFF = 'kofi', READ = { sees: 'all' } as const, WORK = { sees: 'all', add: true, change: true } as const
const opens = ['home', 'customers', 'orders', 'goods', 'tables']
const ROLES: Record<string, Partial<Role>> = {
  deputy: { deputy: true, parts: { orders: WORK, customers: WORK, bills: WORK } },
  accountant: { parts: { orders: READ, customers: READ, bills: WORK } },
  wholesale: { parts: { orders: WORK, customers: WORK, owed: WORK } },
  retail: { parts: { orders: WORK, customers: WORK, owed: WORK } },
  marketing: { parts: { customers: READ } },
  warehouse: { parts: { orders: { sees: 'all', change: true }, customers: READ } },
}
const TAKINGS = ['owner', 'deputy', 'accountant'], FILE = ['owner', 'deputy'], EVERY = ['owner', ...Object.keys(ROLES)]

let whole: Box, modules: Module[]
class Still { observe() {} unobserve() {} disconnect() {} takeRecords() { return [] } }
beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-30T09:30:00Z') })
  vi.stubGlobal('IntersectionObserver', Still); vi.stubGlobal('ResizeObserver', Still); vi.stubGlobal('CSS', { escape: String, supports: () => false })
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: /reduced-motion|min-width/.test(media), media, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }))
  Object.assign(Element.prototype, { scrollIntoView() {}, scrollTo() {}, getAnimations: () => [], hasPointerCapture: () => false, animate: () => ({ finished: Promise.resolve(), cancel() {}, play() {}, pause() {}, finish() {}, addEventListener() {} }) })
  HTMLCanvasElement.prototype.getContext = (() => null) as never
  modules = modulesFor('en'); whole = await Box.open(memorySource(), () => shop({}))
  whole.quietly(() => {
    whole.put('house', { ...whole.one('house', 'house')!, sellers: 'own' })
    for (const [id, one] of Object.entries(ROLES)) whole.put('role', { id: `try-${id}`, name: id, icon: 'User', order: 9, by: OWNER, at: 1, opens, tables: {}, rest: READ, ...one } as Role)
  })
}, 60_000)
afterAll(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

/** The app of one person, on what the server gives them. */
function seat(role: string): Box {
  const who = role === 'owner' ? OWNER : STAFF
  if (role !== 'owner') whole.quietly(() => { whole.patch('person', STAFF, { roles: [`try-${role}`] }) })
  const given = (of: Kind) => (whole.all(of) as never[]).filter((one) => sees(whole, who, of, one)).map((one) => asSeen(whole, who, of, one))
  const box = new Box(memorySource(), Object.fromEntries(KINDS.map((of) => [of, given(of)])) as never); (box as { me: string }).me = who; return box
}
async function shown<T>(box: Box, page: ComponentType<never>, path: string[], until: string, look: (at: HTMLElement) => Promise<T> | T): Promise<T> {
  const at = document.body.appendChild(document.createElement('div')), root = createRoot(at)
  await act(async () => { root.render(h(ToastProvider, null, h(BoxContext.Provider, { value: box }, h(EveryModule.Provider, { value: modules }, h(ModulesContext.Provider, { value: modules }, h(Suspense, null, h(page as ComponentType<{ path: string[] }>, { path }))))))) })
  for (let n = 0; n < 40 && !at.querySelector(until); n++) await act(async () => { await vi.dynamicImportSettled(); await new Promise((done) => setTimeout(done, 25)) })
  try { return await look(at) } finally { await act(async () => { root.unmount() }); at.remove() }
}
const pageOf = (id: string) => modules.find((one) => one.id === id)!.page as unknown as ComponentType<never>
const MONEY = /· .*\d/, MORE = '.ws-table-do button.ws-tool[aria-label="More"]'

describe('what the shop takes', () => {
  it.each(EVERY)('stands on the customers page for whoever reads it in the numbers: %s', async (role) => {
    const heads = await shown(seat(role), pageOf('customers'), [], '.ws-cust-stat-label', (at) => [...at.querySelectorAll('.ws-cust-stat-label')].map((one) => one.textContent))
    expect(heads.length).toBeGreaterThan(1)
    expect(heads.includes('Bought in all')).toBe(TAKINGS.includes(role))
  })
  it.each(EVERY.filter((one) => one !== 'marketing'))('stands beside what sold best for the same people, and how many for everybody: %s', async (role) => {
    const said = await shown(seat(role), ShopBest as never, [], '.ws-sc-best small', (at) => [...at.querySelectorAll('.ws-sc-best small')].map((one) => one.textContent ?? ''))
    expect(said.length).toBeGreaterThan(0)
    for (const one of said) { expect(one).toMatch(/^\d+ sold/); expect(MONEY.test(one)).toBe(TAKINGS.includes(role)) }
  })
})

describe('a list as a file', () => {
  const menu = (role: string, table: Table) => shown(seat(role), pageOf('tables'), [table.id], MORE, async (at) => {
    const more = at.querySelector<HTMLElement>(MORE)!
    await act(async () => { more.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 })); more.click(); await new Promise((done) => setTimeout(done, 30)) })
    const all = [...document.querySelectorAll('[role="menuitem"]')].map((one) => one.textContent ?? ''); document.querySelectorAll('[role="menu"]').forEach((one) => one.remove()); return all
  })
  const withPhones = () => whole.all('table').filter((one) => one.fields.some((field) => field.type === 'phone' || field.type === 'email'))
  it.each(EVERY)('with phone numbers or addresses in it is for the owner and the deputy: %s', async (role) => {
    expect(withPhones().length).toBeGreaterThan(1)
    for (const table of withPhones()) { const all = await menu(role, table); expect(all, table.name).toContain('Print or save as PDF'); expect(all.includes('Take it out as CSV'), table.name).toBe(FILE.includes(role)) }
  })
  it('of anything else is there for whoever opens it', async () => {
    const plain = whole.all('table').find((one) => !withPhones().includes(one))!
    expect(await menu('retail', plain)).toContain('Take it out as CSV')
  })
})
