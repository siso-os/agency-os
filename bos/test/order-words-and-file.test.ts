// @vitest-environment jsdom
// Two things the button presser found in the shop on 30 Dec 2026: the name of a line was cut off in its box on a draft order, and "Save PDF"
// showed nothing while the file was being made, so that a second press made it again.
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setLocale, ToastProvider } from '@siso-blocks/bos/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import type { Order } from '../workspace/src/base/model.ts'
import { Lines } from '../workspace/src/orders/one.tsx'
import PrintPage from '../workspace/src/print/print.tsx'

const { savePaper } = vi.hoisted(() => ({ savePaper: vi.fn<() => Promise<void>>() }))
vi.mock('../workspace/src/print/here.ts', () => ({ savePaper, lettersHere: async () => {}, preview: async () => ({ pictures: new Map(), laid: { pages: [], lost: [] } }) }))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const ORDER: Order = { id: 'o1', number: 'W1', who: 'Ben Abbot', lines: [{ id: 'a', words: 'Mug', count: 1, price: 7900, tax: '0' }], currency: 'USD', state: 'draft', by: 'me', at: 1, steps: [] } as unknown as Order
let host: HTMLDivElement, root: Root, box: Box
beforeEach(() => {
  setLocale('en'); host = document.createElement('div'); document.body.append(host); root = createRoot(host)
  box = new Box({ read: async () => ({}), write: async () => {} }, bare()); box.me = box.one('house', 'house')!.me; box.put('order', ORDER)
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.clearAllMocks() })
const show = (page: ReturnType<typeof createElement>) => act(async () => { root.render(createElement(BoxContext, { value: box }, createElement(ToastProvider, null, page))) })

it('the name of a line is in a box that grows with it, and stays one line whatever is typed or pasted', async () => {
  const set = vi.fn()
  await show(createElement(Lines, { order: ORDER, set, sum: String }))
  const name = host.querySelector<HTMLTextAreaElement>('textarea[aria-label="What"]')!
  expect(name.value).toBe('Mug')
  await act(async () => { name.focus(); name.value = 'Warm flannel sheet set,\n charcoal' })
  const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
  await act(async () => { name.dispatchEvent(enter) })
  expect(enter.defaultPrevented).toBe(true)
  expect(set).toHaveBeenCalledOnce()
  expect(set.mock.calls[0]![0].lines).toMatchObject([{ id: 'a', words: 'Warm flannel sheet set, charcoal' }])
})

it('"Save PDF" says it is busy while the file is being made, and a second press makes no second file', async () => {
  let made = () => {}
  savePaper.mockImplementation(() => new Promise<void>((done) => { made = done }))
  await show(createElement(PrintPage, { path: ['order', 'o1'] }))
  const save = () => [...host.querySelectorAll('button')].find((one) => one.textContent === 'Save PDF')!
  const press = () => act(async () => { save().click(); await vi.dynamicImportSettled() })
  expect(save().getAttribute('aria-busy')).toBe('false')
  await press(); await press()
  expect(savePaper).toHaveBeenCalledOnce()
  expect(save().getAttribute('aria-busy')).toBe('true')
  await act(async () => { made() })
  expect(save().getAttribute('aria-busy')).toBe('false')
  await press()
  expect(savePaper).toHaveBeenCalledTimes(2)
})
