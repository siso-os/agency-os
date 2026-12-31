// @vitest-environment jsdom
// A block of a business's own may bring the first page. It has it for whoever may open the block, and for nobody else.
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setLocale, ToastProvider } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import Home from '../workspace/src/home/home.tsx'
import { ModulesContext, type Module } from '../workspace/src/modules.tsx'

let box: Box, host: HTMLDivElement, root: ReturnType<typeof createRoot>
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  setLocale('en')
  box = new Box(memorySource(), bare({ places: ['home', 'tables', 'mine', 'second'] }))
  // Something is kept here already, or the first page would ask what the business is.
  box.put('row', { id: 'one', table: 'tasks', values: { name: 'One' }, made: 1, at: 1, order: 1, by: box.me })
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(async () => { await act(async () => root.unmount()); host.remove(); localStorage.clear(); vi.unstubAllGlobals() })
const place = (id: string, home?: Module['home']): Module => ({ id, label: id, icon: null, page: () => null, home })
const show = (modules: Module[]) => act(async () => root.render(<ToastProvider><BoxContext value={box}><ModulesContext value={modules}><Home /></ModulesContext></BoxContext></ToastProvider>))
const usual = () => !!host.querySelector('.ws-home')

it('is the usual one while no block brings its own', async () => {
  await show([place('home'), place('tables')])
  expect(usual()).toBe(true)
})
it('hands a block the records, the time and the usual page, and the first of two has it', async () => {
  const given = vi.fn()
  await show([place('home'), place('mine', ({ box: records, now, fallback }) => { given(records === box, typeof now); const [open, turn] = useState(false); return open ? fallback : <button type="button" onClick={() => turn(true)}>Ours</button> }), place('second', () => <p>Second</p>)])
  expect(host.textContent).toBe('Ours'); expect(given).toHaveBeenCalledWith(true, 'number'); expect(usual()).toBe(false)
  await act(async () => host.querySelector('button')!.click())
  expect(usual()).toBe(true)
})
it('comes and goes with the block, and stays away from whoever may not open it', async () => {
  const mine = place('mine', () => <p>Ours</p>)
  await show([place('home'), mine]); expect(host.textContent).toBe('Ours')
  // Switched off, it is not among the modules.
  await show([place('home')]); expect(usual()).toBe(true)
  await show([place('home'), mine]); expect(host.textContent).toBe('Ours')
  // Still in the menu's list, and not among this person's pages.
  await act(async () => { box.patch('house', 'house', { places: ['home', 'tables'] }) })
  expect(usual()).toBe(true); expect(host.textContent).not.toContain('Ours')
})
