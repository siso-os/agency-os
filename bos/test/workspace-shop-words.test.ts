// @vitest-environment jsdom
// In Vietnamese a page goes by the word a shop's staff already know from their own books and guides: "Công nợ", "Mở ca", "Kết ca", "Báo cáo bán hàng".
import { act, createElement as h, type ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Person, Role } from '../workspace/src/base/model.ts'
import { debts } from '../workspace/src/debts/module.tsx'
import Profit from '../workspace/src/profit/profit.tsx'
import { draftOf } from '../workspace/src/roles/ready.ts'
import { usePos } from '../workspace/src/till/pos-words.ts'
import { useT as useTill } from '../workspace/src/till/said.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
beforeEach(() => setLocale('vi'))

const house = bare({ lang: 'vi', currency: 'VND' }, { id: 'ann', name: 'Ann' }), box = new Box(memorySource(), house)
const role: Role = { ...draftOf(box, 'sales', true), id: 'sales', order: 1, by: 'ann', at: 1 }, sal: Person = { id: 'sal', name: 'Sal', role: '', team: '', email: 'sal@team.test', access: 'member', roles: ['sales'] }
const shop = { ...house, role: [role], person: [...house.person!, sal] }
/** The page as this person has it. */
function titleFor(me: string): string {
  const host = document.createElement('div'), root = createRoot(host), as = new Box(memorySource(), shop)
  as.me = me
  act(() => root.render(h(BoxContext.Provider, { value: as }, h(Profit as ComponentType<{ path: string[] }>, { path: [] }))))
  const title = host.querySelector('h1')!.textContent!; act(() => root.unmount()); return title
}
function wordsOf<T>(use: () => T): T {
  let all!: T; const root = createRoot(document.createElement('div'))
  act(() => root.render(h(BoxContext.Provider, { value: box }, h(() => { all = use(); return null })))); act(() => root.unmount()); return all
}

it('calls what customers still owe "Công nợ", in the menu and as a way to pay', () => {
  expect(debts('vi', (_en, vi) => vi).label).toBe('Công nợ')
  expect(wordsOf(usePos).debt).toBe('Công nợ')
})
it('opens and ends a shift at the till with "Mở ca" and "Kết ca"', () => {
  const t = wordsOf(useTill), p = wordsOf(usePos)
  expect([t.open, t.toStart, t.close, p.openTill, p.count_]).toEqual(['Mở ca', 'Mở ca', 'Kết ca', 'Mở ca', 'Kết ca'])
  expect(Object.values({ ...t, ...p }).filter((one) => /(mở|đóng) quầy/i.test(one))).toEqual([])
})
it('says "Báo cáo bán hàng" to whoever sees what sold and not what it earned', () => {
  expect(titleFor('sal')).toBe('Báo cáo bán hàng')
  expect(titleFor('ann')).toBe('Lãi lỗ')
})
