// @vitest-environment jsdom
// A shop with five hundred products and a long day: the till draws what is looked at, says the model code, and adds up every receipt.
import { act, createElement as h, type ComponentType } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setLocale, ToastProvider } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Order, Row, Table } from '../workspace/src/base/model.ts'
import { Sales } from '../workspace/src/till/sales.tsx'
import { Sell } from '../workspace/src/till/sell.tsx'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
/** Taken off the page again after each test: what is still to be drawn would otherwise run when the page is gone. */
const roots: Root[] = []
/** Whoever looks: `look()` scrolls the last one drawn into sight. */
const eyes = new Set<{ run: (all: { isIntersecting: boolean }[]) => void }>()
const look = () => act(() => { for (const one of [...eyes]) one.run([{ isIntersecting: true }]) })
beforeEach(() => { setLocale('vi'); vi.stubGlobal('IntersectionObserver', class { run; constructor(run: (all: { isIntersecting: boolean }[]) => void) { this.run = run } observe() { eyes.add(this) } disconnect() { eyes.delete(this) } }) })
afterEach(async () => { await act(async () => { for (const one of roots.splice(0)) one.unmount() }); eyes.clear(); vi.unstubAllGlobals(); document.body.innerHTML = '' })

const table: Table = { id: 't', name: 'Hàng', one: 'Món', icon: 'Table2', order: 1, by: 'me', at: 1, views: [], sell: { price: 'price', code: 'code' }, fields: [{ id: 'name', name: 'Tên', type: 'text' }, { id: 'price', name: 'Giá', type: 'money' }, { id: 'code', name: 'Mã', type: 'text' }] }
const goods = Array.from({ length: 500 }, (_, n): Row => ({ id: `g${n}`, table: 't', order: n, values: { name: `Bình sứ ${n}`, price: 100_000 + n, code: `BS-${1000 + n}` }, by: 'me', at: 1, made: 1 }))
const sales = Array.from({ length: 260 }, (_, n): Order => ({ id: `o${n}`, number: `BH${n}`, who: '', state: 'over', drawer: 'd', currency: 'VND', lines: [{ id: 'a', words: 'Bình sứ', count: 1, price: 100_000 }], steps: [], by: 'me', at: 1000 + n }) as unknown as Order)
function draw(Page: ComponentType<Record<string, unknown>>, part = {}) {
  const held = bare({ currency: 'VND', lang: 'vi' }), box = new Box(memorySource(), { ...held, table: [table], row: goods, order: sales }), host = document.body.appendChild(document.createElement('div')), root = createRoot(host); roots.push(root)
  act(() => root.render(h(BoxContext.Provider, { value: box }, h(ToastProvider, null, h(Page, part))))); return host
}

it('draws some of the products at once and the rest as somebody scrolls, each with its model code', () => {
  const host = draw(Sell as unknown as ComponentType<Record<string, unknown>>, { see: 'goods', busy: false }), tiles = () => host.querySelectorAll('.ws-pos-tile')
  expect(tiles().length).toBe(80); expect(tiles()[0]!.textContent).toContain('BS-1000')
  look(); expect(tiles().length).toBe(160)
  for (let n = 0; n < 6; n++) look()
  expect(tiles().length).toBe(500)
})
it('adds up every receipt, also those not drawn yet', () => {
  const host = draw(Sales as ComponentType<Record<string, unknown>>)
  expect(host.querySelectorAll('.ws-till-sales li').length).toBe(80); expect(host.querySelector('.ws-till-count')!.textContent).toMatch(/26[.,]000[.,]000/)
  for (let n = 0; n < 4; n++) look()
  expect(host.querySelectorAll('.ws-till-sales li').length).toBe(260)
})
