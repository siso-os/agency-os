// @vitest-environment jsdom
// What somebody owed before this book began is owed all the same: the list of customers, their page, the picker, "Who owes" and the customer's own page
// say one sum, and say which part of it is old. Six customers, each with one way it can go wrong. Sums in cents; worked out by hand beside each.
import { act, createElement as h, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Lang, Order, Person, Row, Table } from '../workspace/src/base/model.ts'
import { HOUSE } from '../workspace/src/bare.ts'
import { knownOf } from '../workspace/src/customers/book.ts'
import Customers from '../workspace/src/customers/customers.tsx'
import { PickBuyer } from '../workspace/src/customers/pick.tsx'
import { customerPortalView } from '../workspace/src/customers/portal.ts'
import type { OpeningDebt } from '../workspace/src/debts/kinds.ts'
import { debtors } from '../workspace/src/debts/owed.ts'
import { ModulesContext } from '../workspace/src/modules.tsx'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { takeBack } from '../workspace/src/order-rules/sales.ts'
import { List as OrdersList } from '../workspace/src/orders/list.tsx'
import { exact } from '../workspace/src/till/said.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
const TODAY = '2026-06-16', at = (day: string, hour = 12) => Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00Z`), NOW = at(TODAY), base = { by: 'ann', at: at('2026-05-01') }
const ANN: Person = { id: 'ann', name: 'Ann', role: 'Owner', team: 'Shop', email: 'ann@shop.test', access: 'owner', presence: 'here' }
const TABLE: Table = { ...base, id: 'customers', name: 'Customers', one: 'Customer', icon: 'Users', order: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'phone', name: 'Phone', type: 'phone' }] }
/** `sums`: what they owe now by currency, and of it what is old. `way`: of it, on its way already. */
const WHO: Record<string, { name: string; sums: [currency: string, now: number, old: number][]; way?: number }> = {
  only: { name: 'Olive Only', sums: [['USD', 50_000, 50_000]] },
  mixed: { name: 'Milo Mixed', sums: [['USD', 45_000, 20_000]] }, // 200.00 old + 300.00 handed over - 50.00 that came back as credit
  part: { name: 'Petra Part', sums: [['USD', 30_000, 30_000]] }, // 500.00 old - 200.00 paid
  off: { name: 'Otto Off', sums: [] }, // written off
  euro: { name: 'Edda Euro', sums: [['USD', 12_000, 0], ['EUR', 40_000, 40_000]] },
  coming: { name: 'Cora Coming', sums: [['USD', 25_000, 25_000]], way: 10_000 },
}
const row = (id: string, n: number): Row => ({ ...base, id, table: 'customers', order: n, made: n, values: { name: WHO[id]!.name, phone: `+44 20 7946 01${n}0` } })
const old = (id: string, cents: number, more: Partial<OpeningDebt> = {}): OpeningDebt => ({ ...base, id: `old-${id}`, number: `OB-${id}`, who: WHO[id]!.name, row: id, cents, currency: 'USD', on: '2026-04-01', due: '2026-04-15', words: 'Carried forward', ...more })
function boxOf(lang: Lang = 'en'): Box {
  const box = new Box(memorySource(), { house: [{ ...HOUSE, lang, currency: 'USD', me: 'ann', book: { on: '2026-05-01', cash: 0, bank: 0 } }], person: [ANN], table: [TABLE], row: Object.keys(WHO).map((id, n) => row(id, n + 1)) })
  box.me = 'ann'
  const order = (id: string, who: string, count: number, price: number, state: Order['state'] = 'over') => box.put('order', newOrder(box, { id, number: id.toUpperCase(), who: WHO[who]!.name, row: who, currency: 'USD', state, at: at('2026-05-20', 10), steps: [{ id: `${id}-1`, to: 'confirmed', by: 'ann', at: at('2026-05-20', 10) }, ...(state === 'over' ? [{ id: `${id}-2`, to: 'over' as const, by: 'ann', at: at('2026-05-20', 11) }] : [])], lines: [newLine({ id: `${id}-l`, words: 'Chair', count, price })] }))
  order('m1', 'mixed', 3, 10_000); order('m2', 'mixed', 2, 5_000); order('e1', 'euro', 1, 12_000)
  box.put('payment', { id: 'p-m2', dir: 'in', way: 'transfer', for: 'part', amount: 10_000, currency: 'USD', order: 'm2', on: '2026-05-20', by: 'ann', at: at('2026-05-20', 14) })
  expect(takeBack(box, 'm2', [{ line: 'm2-l', count: 1 }], { why: 'Damaged', way: 'credit', shelf: false })).toBeUndefined()
  box.put('openingDebt', old('only', 50_000)); box.put('openingDebt', old('mixed', 20_000)); box.put('openingDebt', old('euro', 40_000, { currency: 'EUR' })); box.put('openingDebt', old('coming', 25_000))
  box.put('openingDebt', old('part', 50_000, { paid: [{ id: 'op-1', amount: 20_000, way: 'cash', on: '2026-05-20', by: 'ann', at: at('2026-05-20') }] }))
  box.put('openingDebt', old('off', 50_000, { off: { by: 'ann', at: at('2026-05-20'), why: 'Agreed' } }))
  box.put('transit', { id: 'way-1', how: 'transfer', cents: 10_000, currency: 'USD', opening: 'old-coming', on: TODAY, by: 'ann', at: NOW })
  return box
}

let root: Root | null = null, host: HTMLElement | null = null
beforeEach(() => { vi.useFakeTimers({ now: NOW, toFake: ['Date'] }) })
afterEach(() => { act(() => { root?.unmount() }); host?.remove(); root = null; host = null; vi.useRealTimers() })
async function draw(box: Box, lang: Lang, node: ReactNode): Promise<HTMLElement> {
  setLocale(lang); location.hash = ''; act(() => { root?.unmount() }); host?.remove()
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
  await act(async () => { root!.render(h(ToastProvider, null, h(BoxContext.Provider, { value: box }, h(ModulesContext.Provider, { value: [] }, node)))) })
  return host
}
async function type(el: HTMLElement, value: string) {
  const input = el.querySelector<HTMLInputElement>('input')!
  await act(async () => { input.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((ok) => setTimeout(ok, 400)) })
}
const rowWith = (el: HTMLElement, words: string) => [...el.querySelectorAll<HTMLElement>('article.kit-thing, tr, [role="row"], li, [role="option"]')].filter((one) => one.textContent?.includes(words)).at(-1)
const saidIn = (el: Element | null | undefined, is: string) => [...(el?.querySelectorAll(`[data-owes="${is}"]`) ?? [])].map((one) => one.textContent ?? '').join(' | ')
const SAYS = { en: { old: 'from before', orders: 'owed now on orders' }, vi: { old: 'nợ cũ', orders: 'đang nợ theo đơn hàng' } } as const

describe('an old debt', () => {
  it.each(Object.entries(WHO))('%s: every place that adds it up comes to the same sum', (id, { sums, way = 0 }) => {
    const box = boxOf(), known = knownOf(box).get(id), whoOwes = debtors(box, TODAY).filter((one) => one.to === id), portal = customerPortalView(box, id, NOW)!.debt
    // standsOf excludes in-transit money (unreconciled COD and awaited transfers) so every customer-debt surface agrees.
    expect(new Map([...(known?.stands ?? [])].map(([currency, one]) => [currency, [one.now, one.old]]))).toEqual(new Map(sums.map(([currency, now, part]) => [currency, [now - way, part - way]])))
    // "Who owes" and their own page take off what is on its way and say it beside the sum.
    expect(new Map(whoOwes.map((one) => [one.currency, one.owes + one.coming]))).toEqual(new Map(sums.map(([currency, now]) => [currency, now])))
    expect([portal.total + portal.coming, portal.coming]).toEqual([sums[0]?.[1] ?? 0, way])
  })
  it('never takes a credit off an old debt, and says since when it is late', () => {
    const box = boxOf(), mixed = knownOf(box).get('mixed')!.stands.get('USD')!, only = knownOf(box).get('only')!.stands.get('USD')!
    expect(mixed).toMatchObject({ now: 45_000, old: 20_000, since: '2026-04-15' }); expect(only).toMatchObject({ late: 50_000, since: '2026-04-15' })
  })
})

describe.each(['en', 'vi'] as const)('an old debt on the pages (%s)', (lang) => {
  it.each(['only', 'mixed', 'part', 'euro'])('%s: the list, their page and the picker show it and call it old', async (id) => {
    const box = boxOf(lang), { name, sums } = WHO[id]!, seen: Record<string, HTMLElement | undefined> = {}
    const each = (where: string) => {
      for (const [currency, now, part] of sums) {
        expect(saidIn(seen[where], 'now'), where).toContain(exact(now, currency))
        if (part) expect(seen[where]!.textContent!.toLowerCase(), where).toContain(SAYS[lang].old)
        if (part && part < now) expect(saidIn(seen[where], 'old'), where).toContain(exact(part, currency))
      }
    }
    seen.list = rowWith(await draw(box, lang, h(Customers, { path: [] })), name); each('list')
    seen.page = await draw(box, lang, h(Customers, { path: [id] })); each('page')
    const pick = await draw(box, lang, h(PickBuyer, { onTake: () => {} })); await type(pick, name)
    seen.picker = rowWith(document.body, name); each('picker')
  })
  it('their page lists it, and the rows come to the sum above them', async () => {
    const el = await draw(boxOf(lang), lang, h(Customers, { path: ['mixed'] })), rows = [...el.querySelectorAll('.ws-cust-over + ul > li')].map((one) => one.querySelector('strong')?.textContent)
    expect(rows).toEqual([exact(30_000, 'USD'), exact(20_000, 'USD'), `−${exact(5_000, 'USD')}`])
  })
  it('goes from every open page once it is paid', async () => {
    const box = boxOf(lang), el = await draw(box, lang, h(Customers, { path: [] })), was = box.one('openingDebt', 'old-only')!
    expect(saidIn(rowWith(el, WHO.only!.name), 'now')).toContain(exact(50_000, 'USD'))
    await act(async () => { box.put('openingDebt', { ...was, paid: [{ id: 'op-9', amount: 50_000, way: 'cash', on: TODAY, by: 'ann', at: NOW }] }) })
    expect(saidIn(rowWith(el, WHO.only!.name), 'now')).toBe('')
  })
  it('is not in the sum at the top of Orders, which says that it is of orders', async () => {
    const now = (await draw(boxOf(lang), lang, h(OrdersList, {}))).querySelector('.ws-top')?.textContent ?? ''
    expect(now).toContain(exact(37_000, 'USD')); expect(now).toContain(SAYS[lang].orders) // 300.00 - 50.00 + 120.00
  })
})
