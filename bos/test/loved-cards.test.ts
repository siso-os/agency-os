// @vitest-environment jsdom
// The dock's shape, what it keeps on a phone, the notch that drops open, and the side bar that goes away for good.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Dock, dockShape } from '../src/loved/dock.tsx'
import { FigureCard } from '../src/loved/figure-card.tsx'
import { ListCard } from '../src/loved/list-card.tsx'
import { NotchFrame } from '../src/loved/notch-frame.tsx'
import { readPrefs, savePrefs } from '../src/frame/prefs.ts'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
let wide = 1000
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => wide })
let box: HTMLElement, root: ReturnType<typeof createRoot>
beforeEach(() => { box = document.body.appendChild(document.createElement('div')); root = createRoot(box); wide = 1000 })
afterEach(() => { act(() => root.unmount()); box.remove() })
const draw = (node: ReturnType<typeof h>) => act(() => root.render(node))

it('grows the icon under the pointer most, and never laps one over the next', () => {
  for (const x of [0, 26, 130, 181.5, 364]) {
    const shape = dockShape(7, x, 1.55)
    const edges = shape.map(({ scale, shift }, i) => [(i + .5) * 52 + shift - 26 * scale, (i + .5) * 52 + shift + 26 * scale])
    for (let i = 1; i < edges.length; i += 1) expect(edges[i]![0]).toBeCloseTo(edges[i - 1]![1]!, 6)
  }
  const shape = dockShape(7, 182, 1.55)
  expect(shape[3]!.scale).toBeCloseTo(1.55); expect(shape[3]!.shift).toBeCloseTo(0); expect(shape[0]!.scale).toBe(1)
})
it('keeps what is under the pointer under the pointer', () => {
  const { scale, shift } = dockShape(5, 140, 2)[2]!, left = 2.5 * 52 + shift - 26 * scale
  expect((140 - left) / (52 * scale)).toBeCloseTo((140 - 104) / 52)
})
it('keeps four on a phone, where you are among them, and the rest behind More', () => {
  const items = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id, label: id, icon: null }))
  wide = 390; draw(h(Dock, { items, current: 'f' }))
  expect([...box.querySelectorAll('li .sr-only')].map((word) => word.textContent)).toEqual(['a', 'b', 'c', 'f'])
  expect(box.querySelector('[aria-current=page]')?.textContent).toContain('f')
  expect(box.querySelectorAll('li')).toHaveLength(5)
})
it('drops open, says so, and shuts on Escape with the keys back on its button', () => {
  const pick = vi.fn(), toggle = vi.fn()
  draw(h(NotchFrame, { brand: { name: 'Quay' }, current: 'b', places: [{ id: 'a', label: 'Orders', onPick: pick }, { id: 'b', label: 'Stock' }], panels: [{ id: 'chat', label: 'Chat', icon: null, open: true, onToggle: toggle, badge: 2 }], children: 'page' }))
  const now = box.querySelector<HTMLButtonElement>('.bos-notch-now')!
  expect(now.textContent).toBe('Stock')
  act(() => now.click()); expect(now.getAttribute('aria-expanded')).toBe('true')
  act(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))); expect(now.getAttribute('aria-expanded')).toBe('false'); expect(document.activeElement).toBe(now)
  act(() => box.querySelector<HTMLButtonElement>('[aria-pressed=true]')!.click()); expect(toggle).toHaveBeenCalledOnce()
  act(() => now.click()); act(() => box.querySelector<HTMLButtonElement>('ul button')!.click()); expect(pick).toHaveBeenCalledOnce(); expect(now.getAttribute('aria-expanded')).toBe('false')
})
it('calls fewer returns good and less money bad', () => {
  draw(h(FigureCard, { title: 'Returns', value: '12', change: { by: -.18, better: 'down' } })); expect(box.querySelector('[data-good]')?.getAttribute('data-good')).toBe('true')
  draw(h(FigureCard, { title: 'Sales', value: '12', change: { by: -.18 } })); expect(box.querySelector('[data-good]')?.getAttribute('data-good')).toBe('false')
  draw(h(FigureCard, { title: 'Sales', value: '12', change: { by: 0 } })); expect(box.querySelector('[data-good]')).toBeNull()
})
it('keeps the title and the way on when a list is empty', () => {
  draw(h(ListCard, { title: 'New customers', rows: [], foot: { label: 'See all', href: '#all' } }))
  expect(box.querySelector('h3')?.textContent).toBe('New customers'); expect(box.querySelector('footer a')?.getAttribute('href')).toBe('#all'); expect(box.querySelector('ul')).toBeNull()
})
it('remembers how this person shuts the side bar, and forgets a word it does not know', () => {
  savePrefs('t', { shut: 'away' }); expect(readPrefs('t').shut).toBe('away')
  localStorage.setItem('bos-frame:t', '{"shut":"sideways"}'); expect(readPrefs('t').shut).toBeUndefined()
})
