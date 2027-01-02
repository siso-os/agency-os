// @vitest-environment jsdom
// Who was told what suppliers ask knows what a purchase came to, and nothing of what our own things cost. What the shop still owes stands with the bills: the books
// see all of it, whoever buys for a sale does not. Every role is given what the server really gives it.
import { act, createElement as h, Suspense, type ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import { ToastProvider } from '@siso-blocks/ui'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { modulesFor } from '../workspace/src/all.tsx'
import { partOf } from '../workspace/src/ask/sight.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { KINDS, type Buy, type Kind, type Person, type Role, type Table } from '../workspace/src/base/model.ts'
import { writeBuy } from '../workspace/src/buying/acts.ts'
import { mayBuy } from '../workspace/src/buying/may.ts'
import { payables } from '../workspace/src/cash/payables.ts'
import { EveryModule, ModulesContext, type Module } from '../workspace/src/modules.tsx'
import { shop } from '../workspace/src/sample/shop/open.ts'
import { asSeen, judge, sees } from '../workspace/src/server/sight.ts'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
vi.setConfig({ testTimeout: 60_000 })
const OWNER = 'nora', STAFF = 'kofi', TODAY = '2026-12-30', READ = { sees: 'all' } as const, WORK = { sees: 'all', add: true, change: true } as const
const PART = 1_234_500, SEATS: Record<string, string[]> = { accountant: ['accountant'], several: ['accountant', 'wholesale', 'warehouse'], wholesale: ['wholesale'], warehouse: ['warehouse'] }

let stood: Record<string, unknown[]>, whole: Box, modules: Module[], goods: Table, cost: string, sample: Buy
class Still { observe() {} unobserve() {} disconnect() {} takeRecords() { return [] } }
beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(`${TODAY}T09:30:00Z`) })
  vi.stubGlobal('IntersectionObserver', Still); vi.stubGlobal('ResizeObserver', Still); vi.stubGlobal('CSS', { escape: String, supports: () => false })
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: /reduced-motion|min-width/.test(media), media, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }))
  Object.assign(Element.prototype, { scrollIntoView() {}, scrollTo() {}, getAnimations: () => [], hasPointerCapture: () => false })
  HTMLCanvasElement.prototype.getContext = (() => null) as never
  modules = modulesFor('en'); whole = await Box.open(memorySource(), () => shop({}))
  goods = whole.all('table').find((one) => one.stock?.cost)!; cost = goods.stock!.cost!
  const roles: Record<string, Partial<Role>> = {
    accountant: { supplierPrices: true, parts: { orders: READ, customers: READ, bills: WORK }, tables: { [goods.id]: { ...READ, columns: { [cost]: 'hidden' } } } },
    wholesale: { supplierPrices: true, parts: { orders: WORK, customers: WORK, owed: WORK }, tables: { [goods.id]: { ...WORK, columns: { [cost]: 'hidden' } } } },
    warehouse: { parts: { orders: READ }, tables: { [goods.id]: { ...WORK, columns: { [cost]: 'hidden' } } } },
  }
  const from = whole.all('buy').find((one) => one.state === 'in' && one.lines.length && one.lines.every((line) => line.price && whole.one('row', line.stock)?.table === goods.id))!
  sample = { ...from, id: 'try-buy', number: 'P-TRY', bill: undefined, extra: undefined, tops: undefined, off: undefined, vat: undefined, credits: undefined, lines: [{ id: 'l', stock: from.lines[0]!.stock, words: 'Lamp', count: 2, price: PART }], paid: { cents: PART / 5, way: 'cash' }, due: '2026-12-20' }
  stood = Object.fromEntries(KINDS.map((of) => [of, [...whole.all(of)]]))
  stood.role!.push(...Object.entries(roles).map(([id, one]) => ({ id: `try-${id}`, name: id, icon: 'User', order: 9, by: OWNER, at: 1, opens: ['home', 'buying', 'cash', 'goods'], tables: {}, rest: READ, ...one })))
  stood.buy!.push(sample)
}, 60_000)
afterAll(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

function seat(name: string): Box {
  const who = name === 'owner' ? OWNER : STAFF
  whole = new Box(memorySource(), { ...stood, person: (stood.person as Person[]).map((one) => (one.id === STAFF && name !== 'owner' ? { ...one, roles: SEATS[name]!.map((role) => `try-${role}`) } : one)) } as never)
  const given = (of: Kind) => (whole.all(of) as never[]).filter((one) => sees(whole, who, of, one)).map((one) => asSeen(whole, who, of, one))
  const box = new Box(memorySource(), Object.fromEntries(KINDS.map((of) => [of, given(of)])) as never); (box as { me: string }).me = who; return box
}
const owes = (box: Box) => payables(box, TODAY).map((one) => [one.id, one.owes]).sort()
async function words(box: Box, path: string[], until: RegExp): Promise<string> {
  const at = document.body.appendChild(document.createElement('div')), root = createRoot(at), page = modules.find((one) => one.id === 'buying')!.page as unknown as ComponentType<{ path: string[] }>
  await act(async () => { root.render(h(ToastProvider, null, h(BoxContext.Provider, { value: box }, h(EveryModule.Provider, { value: modules }, h(ModulesContext.Provider, { value: modules }, h(Suspense, null, h(page, { path }))))))) })
  for (let n = 0; n < 40 && !until.test(document.body.textContent ?? ''); n++) await act(async () => { await vi.dynamicImportSettled(); await new Promise((done) => setTimeout(done, 25)) })
  const said = document.body.textContent ?? ''; await act(async () => { root.unmount() }); at.remove(); return said
}

describe('what the shop owes suppliers', () => {
  it.each(['accountant', 'several'])('is told to the cent to whoever keeps the books: %s', (name) => {
    const box = seat(name)
    expect(owes(seat('owner')).length).toBeGreaterThan(1)
    expect(owes(box)).toEqual(owes(seat('owner')))
    expect(mayBuy(box)).toMatchObject({ money: true, owed: true, pay: false })
    expect(partOf(box, box.one('person', STAFF)!, { kinds: ['bill'], debts: true })).toBeUndefined()
  })
  it.each(['wholesale', 'warehouse'])('is not told to whoever only buys or takes goods in: %s', (name) => {
    const box = seat(name)
    expect(mayBuy(box).owed).toBe(false)
    expect(box.one('buy', 'try-buy')).toBeDefined(); expect(box.one('buy', 'try-buy')!.paid).toBeUndefined()
    expect(partOf(box, box.one('person', STAFF)!, { kinds: ['bill'], debts: true })).toEqual({ is: 'closed' })
  })
})

describe('what a purchase came to', () => {
  it.each(Object.keys(SEATS))('is told by the permission for supplier prices, and our own cost never with it: %s', (name) => {
    const box = seat(name)
    expect(box.one('buy', 'try-buy')!.lines[0]!.price).toBe(name === 'warehouse' ? undefined : PART)
    expect(box.one('table', goods.id)!.fields.some((one) => one.id === cost)).toBe(false)
    expect(box.all('row').some((one) => one.table === goods.id && one.values[cost] !== undefined)).toBe(false)
    expect(box.all('batch').some((one) => whole.one('row', one.row)?.table === goods.id && (one.cents !== undefined || one.total !== undefined))).toBe(false)
  })
  it('stands on its page with what is owed for the books, and without it for wholesale', async () => {
    const books = await words(seat('accountant'), ['try-buy'], /P-TRY/), sells = await words(seat('wholesale'), ['try-buy'], /P-TRY/), figure = /24[.,]690/, left = /22[.,]221/
    expect(left.test(books)).toBe(true); expect(books).toMatch(/22[.,]221\.00Still to pay/)
    expect(figure.test(sells)).toBe(true); expect(left.test(sells)).toBe(false)
  })
  it('is written by whoever is told it; that it was paid is not', () => {
    const write = (name: string, more: Partial<Buy> = {}) => { const box = seat(name), now = { ...writeBuy(box, { from: sample.from, who: sample.who, day: TODAY, lines: sample.lines }), ...more }; return judge(whole, STAFF, { of: 'buy', item: now.id, was: null, now } as never) }
    expect(write('wholesale')).toBe(true); expect(write('several')).toBe(true)
    expect(write('warehouse')).not.toBe(true)
    expect(write('wholesale', { paid: sample.paid })).not.toBe(true)
  })
})
