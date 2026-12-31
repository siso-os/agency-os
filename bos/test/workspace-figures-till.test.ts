// @vitest-environment jsdom
// Under the sales of a till stands what they came to. When something came back it is taken off, and the words say so; and euros are never added to dollars.
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HOUSE } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Drawer, Lang, Person } from '../workspace/src/base/model.ts'
import { ModulesContext } from '../workspace/src/modules.tsx'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { exact } from '../workspace/src/till/said.ts'
import { Sales } from '../workspace/src/till/sales.tsx'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
const AT = Date.parse('2026-06-16T10:00:00Z'), DRAWER: Drawer = { id: 'd1', till: 'Front', currency: 'USD', by: 'ann', at: AT, float: 0, moves: [] }
const ANN: Person = { id: 'ann', name: 'Ann', role: 'Owner', team: 'Shop', email: 'ann@shop.test', access: 'owner', presence: 'here' }
/** Two sales of 100.00, one of 30.00 in euros; `back`: half of the first was brought back. */
function boxOf(lang: Lang, back: boolean) {
  const box = new Box(memorySource(), { house: [{ ...HOUSE, lang, currency: 'USD', me: 'ann' }], person: [ANN], drawer: [DRAWER] }); box.me = 'ann'
  const sale = (id: string, count: number, price: number, more: object = {}) => box.put('order', newOrder(box, { id, number: id.toUpperCase(), currency: 'USD', state: 'over', drawer: 'd1', at: AT, lines: [newLine({ id: `${id}-l`, words: 'Chair', count, price })], ...more }))
  sale('s1', 2, 5_000, back ? { back: [{ id: 'b1', by: 'ann', at: AT + 1, why: 'Damaged', lines: [{ line: 's1-l', count: 1 }] }] } : {}); sale('s2', 1, 10_000); sale('s3', 1, 3_000, { currency: 'EUR' })
  return box
}
let root: Root | null = null, host: HTMLElement | null = null
afterEach(() => { act(() => { root?.unmount() }); host?.remove(); root = null; host = null })
async function foot(lang: Lang, back: boolean) {
  setLocale(lang); location.hash = ''; host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host)
  await act(async () => { root!.render(h(ToastProvider, null, h(BoxContext.Provider, { value: boxOf(lang, back) }, h(ModulesContext.Provider, { value: [] }, h(Sales, { drawer: DRAWER }))))) })
  const at = host.querySelector('.ws-till-count')!; return { says: at.querySelector('span')?.textContent, sum: at.querySelector('strong')?.textContent }
}

describe('what a till sold comes to', () => {
  it.each(['en', 'vi'] as const)('each money for itself (%s)', async (lang) => {
    const { says, sum } = await foot(lang, false)
    expect(sum).toBe(`${exact(20_000, 'USD')} + ${exact(3_000, 'EUR')}`); expect(says).not.toMatch(/after|trừ/)
  })
  it.each([['en', 'after what came back'], ['vi', 'sau khi trừ hàng trả lại']] as const)('takes off what came back, and says so (%s)', async (lang, words) => {
    const { says, sum } = await foot(lang, true)
    expect(sum).toBe(`${exact(15_000, 'USD')} + ${exact(3_000, 'EUR')}`); expect(says).toContain(words)
  })
})
