// @vitest-environment jsdom
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it } from 'vitest'
import { setLocale, ToastProvider } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Bill, Order } from '../workspace/src/base/model.ts'
import { ModulesContext } from '../workspace/src/modules.tsx'
import { List } from '../workspace/src/orders/list.tsx'
import { Quotes } from '../workspace/src/orders/quotes.tsx'
import { Bills } from '../workspace/src/orders/bills.tsx'
import { Bills as Money } from '../workspace/src/money/list.tsx'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let root: ReturnType<typeof createRoot>
afterEach(() => { act(() => root.unmount()); document.body.replaceChildren() })

async function screen(view: string, count: number) {
  setLocale('en')
  const orders = Array.from({ length: count }, (_, i): Order => ({
    id: 'o' + i, number: 'O-' + i, who: 'Buyer ' + i, by: 'ann', at: i + 1, currency: 'USD', steps: [],
    lines: [{ id: 'a', words: 'Tea', count: 1, price: 100, tax: '0' }],
    state: view.startsWith('quote') ? 'draft' : 'confirmed',
    ...(view.startsWith('quote') ? { quote: { step: 'sent', at: i + 1 } } : {}),
  }))
  const bills = orders.map(({ who, at, id }, i): Bill => ({
    id: 'b' + i, who, at, number: 'B-' + i, order: id, state: 'sent', by: 'ann', way: 'in', currency: 'USD',
    lines: [{ id: 'a', words: 'Tea', count: 1, price: 100 }], tax: '0', sent: '2026-05-20', due: '2026-06-03',
  }))
  const box = new Box(memorySource(), { ...bare({ lang: 'en', currency: 'USD' }, { id: 'ann' }), order: orders, bill: view === 'money' || view === 'bills' ? bills : [] })
  box.me = 'ann'
  const host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  const node = view === 'orders' ? h(List, {}) : view === 'money' ? h(Money) : view === 'bills' ? h(Bills, { slip: false }) : h(Quotes, {})
  await act(async () => root.render(h(ToastProvider, null, h(BoxContext.Provider, { value: box }, h(ModulesContext.Provider, { value: [] }, node)))))
  const button = (text: string) => [...host.querySelectorAll('button')].find(b => b.textContent === text)!
  const click = (text: string) => act(async () => button(text).click())
  if (view === 'quotes') await click('List')
  const rows = () => [...host.querySelectorAll('.kit-dt-row, .ws-sboard-card, article.kit-thing')].map(row => row.textContent!.match(/Buyer \d+/)?.[0])
  return { host, button, click, rows }
}

it.each(['orders', 'bills', 'quotes', 'quote board', 'money'])('%s replaces each page without losing a record or changing totals', async view => {
  const pageSize = view === 'orders' ? 20 : 50
  const { host, rows, click, button } = await screen(view, 103)
  const total = host.querySelector('.ws-top')?.textContent
  const seen: (string | undefined)[] = []
  let previous: (string | undefined)[] = []
  const pages = Math.ceil(103 / pageSize)
  for (let p = 0; p < pages; p++) {
    const current = rows()
    expect(current).toHaveLength(p === pages - 1 ? 103 % pageSize : pageSize)
    seen.push(...current)
    if (p === pages - 2) previous = current
    if (p < pages - 1) await click('Load more')
  }
  expect(seen).toHaveLength(103)
  expect(new Set(seen)).toEqual(new Set(Array.from({ length: 103 }, (_, i) => 'Buyer ' + i)))
  expect(button('Load more').disabled).toBe(true)
  expect(host.querySelector('.ws-top')?.textContent).toBe(total)
  await click('Previous')
  expect(rows()).toEqual(previous)
})

it('searches beyond the mounted window in a ten thousand order shop', async () => {
  const { host, rows, click } = await screen('orders', 10_000)
  expect(rows()).toHaveLength(20)
  await click('Load more')
  const input = host.querySelector('input')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'Buyer 9876')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(rows()[0]).toBe('Buyer 9876')
}, 20_000)
