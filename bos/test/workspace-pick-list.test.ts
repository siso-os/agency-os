// @vitest-environment jsdom
// The list 63 pages put in a panel or on the page itself: it is the kit's one list, with the workspace's own few rules on top.
import { act, createElement as h, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { PickList, type Pickable } from '../workspace/src/base/pop.tsx'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let host: HTMLElement, root: Root
beforeEach(() => { setLocale('en'); host = document.createElement('div'); document.body.append(host); root = createRoot(host) })
afterEach(async () => { await act(async () => root.unmount()); document.body.replaceChildren() })
const draw = (node: ReturnType<typeof h>) => act(async () => root.render(node))
const press = (on: Element, key: string) => act(async () => { on.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })) })
const type = (words: string) => act(async () => { const on = field()!; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(on, words); on.dispatchEvent(new Event('input', { bubbles: true })) })
const field = () => host.querySelector('input'), rows = () => [...host.querySelectorAll<HTMLElement>('[role="option"]')]
const some = (n: number): Pickable[] => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, label: `Person ${i + 1}` }))

describe('the list a page puts in a panel', () => {
  it('has a search over eight rows, or when what is typed can be added', async () => {
    await draw(h(PickList, { label: 'Who', items: some(8), onPick() {} })); expect(field()).toBeNull()
    await draw(h(PickList, { label: 'Who', items: some(9), onPick() {} })); expect(field()).not.toBeNull()
    await draw(h(PickList, { label: 'Who', items: some(30), find: false, onPick() {} })); expect(field()).toBeNull()
    const made = vi.fn(); await draw(h(PickList, { label: 'Tag', items: some(2), onPick() {}, onMake: made }))
    await type('Late'); await press(field()!, 'Enter'); expect(made).toHaveBeenCalledWith('Late')
  })
  it('shows a deep row only when it is looked for', async () => {
    await draw(h(PickList, { label: 'Page', items: [...some(9), { id: 'deep', label: 'Old archive', deep: true }], onPick() {} }))
    expect(rows()).toHaveLength(9); await type('archive'); expect(rows().map((one) => one.textContent)).toEqual(['Old archive'])
  })
  it('ticks many, and is ready for the next name after each', async () => {
    const Page = () => { const [ids, set] = useState<string[]>([]); return h(PickList, { label: 'Who', items: some(12), chosen: ids, onPick: (id) => set([...ids, id]) }) }
    await draw(h(Page)); await type('person 12'); await press(field()!, 'Enter')
    expect(field()!.value).toBe(''); expect(rows()).toHaveLength(12); expect(rows()[11]!.getAttribute('aria-selected')).toBe('true')
  })
  it('lets Escape through to the panel once nothing is typed, and never takes the focus for a short list on a page', async () => {
    const heard = vi.fn(); document.body.addEventListener('keydown', heard) // over React's own root, where a stopped key is stopped
    await draw(h(PickList, { label: 'Who', items: some(3), onPick() {} })); expect(document.activeElement).toBe(document.body)
    await draw(h(PickList, { label: 'Who', items: some(9), onPick() {} })); await type('person'); await press(field()!, 'Escape'); expect(heard).not.toHaveBeenCalled()
    await press(field()!, 'Escape'); expect(heard).toHaveBeenCalledOnce(); document.body.removeEventListener('keydown', heard)
  })
})
