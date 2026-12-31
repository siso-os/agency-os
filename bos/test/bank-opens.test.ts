// @vitest-environment jsdom
// Match the money opens on what this person comes for: the statement for whoever keeps the books, the papers for an owner.
import { act, createElement as h, type ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, expect, it, vi } from 'vitest'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { bankModule } from '../workspace/src/bank/module.tsx'
import Reconcile from '../workspace/src/bank/reconcile.tsx'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Account, Entry, Person, Role } from '../workspace/src/base/model.ts'
import { draftOf } from '../workspace/src/roles/ready.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
beforeEach(() => setLocale('vi'))

const start = bare({ lang: 'vi', currency: 'VND' }, { id: 'ann', name: 'Ann' }), box = new Box(memorySource(), start)
const ROLE = (id: 'accounts' | 'books'): Role => ({ ...draftOf(box, id, true), id, order: 1, by: 'ann', at: 1 }), MEMBER = (id: string, role: string): Person => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', roles: [role] })
const bank: Account = { id: 'acc', name: 'Vietcombank', currency: 'VND', by: 'ann', at: 1 }, line: Entry = { id: 'e1', account: 'acc', statement: '', n: 1, on: '2026-12-29', cents: 4_500_000, words: 'CK tien hang', by: 'ann', at: 1 }
const held = { ...start, account: [bank], entry: [line], role: [ROLE('accounts'), ROLE('books')], person: [...start.person!, MEMBER('kim', 'accounts'), MEMBER('bo', 'books')] }
/** The tabs in their order, the one that is open, and whether a statement can be brought in from the top of the page. */
function page(who: string, ...path: string[]) {
  const host = document.createElement('div'), root = createRoot(host), as = new Box(memorySource(), { ...held, house: held.house!.map((one) => ({ ...one, me: who })) })
  document.body.append(host)
  act(() => root.render(h(ToastProvider, null, h(BoxContext.Provider, { value: as }, h(Reconcile as ComponentType<{ path: string[] }>, { path })))))
  const tabs = [...host.querySelectorAll('[role=tab]')], words = (one?: Element) => one?.textContent?.replace(/\d+$/, '').trim()
  const seen = { tabs: tabs.map(words), open: words(tabs.find((one) => one.getAttribute('aria-selected') === 'true')), brings: [...host.querySelectorAll('button')].some((one) => words(one) === 'Nhập sao kê' || one.getAttribute('aria-label') === 'Nhập sao kê') }
  act(() => root.unmount()); host.remove(); return seen
}

it('opens on the statement for an accountant, with the way to bring one in at the top', () => {
  expect(page('kim')).toEqual({ tabs: ['Sao kê ngân hàng', 'Hoá đơn và đơn hàng', 'Ngoại lệ trong tháng'], open: 'Sao kê ngân hàng', brings: true })
  expect(page('kim', 'papers').open).toBe('Hoá đơn và đơn hàng')
  expect(page('kim', 'paper', 'order/1').open).toBe('Hoá đơn và đơn hàng')
})
it('opens on the papers for an owner, whose statement tab brings one in as well', () => {
  expect(page('ann')).toEqual({ tabs: ['Hoá đơn và đơn hàng', 'Ngoại lệ trong tháng', 'Sao kê ngân hàng'], open: 'Hoá đơn và đơn hàng', brings: false })
  expect(page('ann', 'lines')).toMatchObject({ open: 'Sao kê ngân hàng', brings: true })
})
it('offers nobody a statement to bring in who may only read the bills', () => {
  expect(page('bo')).toMatchObject({ open: 'Sao kê ngân hàng', brings: false })
})
it('has no way back on a phone from one of its own tabs, only from a paper', () => {
  const { deep } = bankModule('vi', (_en, word) => word)
  expect([[], ['papers'], ['lines'], ['odd'], ['paper', 'order/1']].map((path) => deep!(path))).toEqual([0, 0, 0, 0, 1])
})
