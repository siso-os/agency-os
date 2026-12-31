// @vitest-environment jsdom
// The report on what was sold, for somebody who does not see what things cost: 300 sold, 50 of it came back. The headline and the lists are 250 and say that
// it is after returns; "Sold" is 300. No words on the page stand for two sums.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { afterEach, expect, it, vi } from 'vitest'
import { HOUSE } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Person, Table } from '../workspace/src/base/model.ts'
import { ModulesContext } from '../workspace/src/modules.tsx'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { takeBack } from '../workspace/src/order-rules/sales.ts'
import Profit from '../workspace/src/profit/profit.tsx'
import { READ } from '../workspace/src/roles/things.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
const at = (day: string, hour = 12) => Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00Z`), NOW = at('2026-06-16')
const PEOPLE = [{ id: 'ann', name: 'Ann', role: 'Owner', team: 'Shop', email: 'ann@shop.test', access: 'owner' }, { id: 'bob', name: 'Bob', role: 'Seller', team: 'Shop', email: 'bob@shop.test', access: 'member' }] as Person[]
const by = { by: 'ann', at: at('2026-05-01') }, CUSTOMERS: Table = { ...by, id: 'customers', name: 'Customers', one: 'Customer', icon: 'Users', order: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'phone', name: 'Phone', type: 'phone' }] }
const undo: (() => unknown)[] = []
afterEach(async () => { for (const one of undo.splice(0).reverse()) await one(); setLocale('en') })

function shop(me: string, lang: 'en' | 'vi'): Box {
  const box = new Box(memorySource(), { house: [{ ...HOUSE, lang, zone: 'UTC', currency: 'EUR', me: 'ann' }], person: PEOPLE, table: [CUSTOMERS], row: [{ ...by, id: 'kay', table: 'customers', order: 1, made: 1, values: { name: 'Kay' } }] }); box.me = 'ann'
  box.put('order', newOrder(box, { id: 'o1', number: 'S-1', who: 'Kay', row: 'kay', currency: 'EUR', state: 'over', at: at('2026-06-10', 10), steps: [{ id: 's1', to: 'confirmed', by: 'ann', at: at('2026-06-10', 10) }, { id: 's2', to: 'over', by: 'ann', at: at('2026-06-10', 11) }], lines: [newLine({ id: 'l1', words: 'Chair', count: 6, price: 5_000 })] }))
  expect(takeBack(box, 'o1', [{ line: 'l1', count: 1 }], { why: 'Damaged', way: 'credit', shelf: false })).toBeUndefined()
  // Reading the whole report needs every order and bill. The seller may see them all while supplier costs stay private.
  box.put('table', { ...by, id: 'goods', name: 'Goods', one: 'Item', icon: 'Boxes', order: 2, views: [], fields: [{ id: 'price', name: 'Price', type: 'money' }], sell: { price: 'price' } })
  box.put('role', { ...by, id: 'report', name: 'Sales report', icon: 'Chart', order: 1, opens: ['profit', 'orders', 'money'], parts: { orders: READ, bills: READ }, tables: { goods: { ...READ, money: 'hidden' } } })
  box.patch('person', 'bob', { roles: ['report'] })
  box.me = me; return box
}
async function draw(lang: 'en' | 'vi', me: string) {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW }); undo.push(() => vi.useRealTimers()); setLocale(lang)
  const el = document.body.appendChild(document.createElement('div')), root = createRoot(el), box = shop(me, lang); undo.push(async () => { await act(async () => root.unmount()); el.remove() })
  await act(async () => { root.render(h(ToastProvider, null, h(BoxContext.Provider, { value: box }, h(ModulesContext.Provider, { value: [] }, h(Profit, { path: ['sales'] }))))) })
  const text = (one: Element | null | undefined) => (one?.textContent ?? '').replace(/\s/g, ' '), big = el.querySelector('.ws-profit-big')!, list = el.querySelector('.ws-profit-list')!
  return { big: [text(big.querySelector('h2')), text(big.querySelector('strong'))], under: text(el.querySelector('.ws-profit-under')), head: text(list.querySelector('div > span:nth-child(2)')), row: text(list.querySelector('li a > span:nth-child(2)')) }
}

it.each([['en', 'Sold, after returns', 'After returns', /Sold€300\.00/, '€250.00'], ['vi', 'Tiền bán, đã trừ hàng trả', 'Đã trừ hàng trả', /Đã bán300,00 €/, '250,00 €']] as const)('says which sum is after returns, in %s', async (lang, name, head, sold, net) => {
  const page = await draw(lang, 'bob'); expect(page.big).toEqual([name, net]); expect(page.under).toMatch(sold); expect([page.head, page.row]).toEqual([head, net])
})
