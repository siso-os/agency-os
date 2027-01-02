// @vitest-environment jsdom
// The Roles page lets an owner say that a role keeps off purchases written for a sale. Only a role that may change goods has that to say.
import { act, createElement as h, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { ToastProvider } from '@siso-blocks/ui'
import { expect, it, vi } from 'vitest'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import type { Role } from '../workspace/src/base/model.ts'
import { Roles } from '../workspace/src/roles/roles.tsx'
import { shop } from '../workspace/src/sample/shop/open.ts'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
it.each([['buys', true], ['reads', false]] as const)('is there for a role that %s: %s', async (id, there) => {
  const box = await Box.open(memorySource(), () => shop({})); (box as { me: string }).me = 'nora'
  const goods = box.all('table').find((one) => one.stock?.cost)!
  box.put('role', { id, name: id, icon: 'User', order: 9, by: 'nora', at: 1, opens: ['buying'], parts: {}, tables: { [goods.id]: { sees: 'all', change: there } }, rest: { sees: 'all' } } as Role)
  const at = document.body.appendChild(document.createElement('div')), root = createRoot(at)
  const turn = () => [...at.querySelectorAll('label')].find((one) => one.textContent?.includes('Buy what a sale still needs'))?.querySelector<HTMLElement>('[role=switch]')
  await act(async () => { root.render(h(ToastProvider, null, h(BoxContext.Provider, { value: box }, h(Suspense, null, h(Roles, { id, modules: [] }))))) }); await act(async () => { await vi.dynamicImportSettled() })
  expect(!!turn()).toBe(there)
  if (there) for (const off of [true, undefined]) { await act(async () => { turn()!.click() }); expect(box.one('role', id)!.noSaleBuys).toBe(off) }
  await act(async () => { root.unmount() }); at.remove()
})
