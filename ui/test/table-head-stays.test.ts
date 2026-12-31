// @vitest-environment jsdom
// The head of a table stays at the top of the page when the whole table fits; a wider one, or one with a height of its own, scrolls in its box.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, test, vi } from 'vitest'
import { useFits } from '../src/data-table/use-fits.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
afterEach(() => { document.body.replaceChildren(); vi.unstubAllGlobals() })
const Box = ({ tall }: { tall?: string }) => h('div', { ref: useFits(), id: 'box', style: { maxHeight: tall ?? 'none' } }, h('table', null, h('thead')))
test('it says that it fits, stops when it does not, and lets go when it leaves', () => {
  let look = () => {}; const watched: Element[] = [], ended = vi.fn()
  vi.stubGlobal('ResizeObserver', class { constructor(done: () => void) { look = done } observe(one: Element) { watched.push(one) } disconnect = ended })
  const page = document.body.appendChild(document.createElement('div')); page.style.cssText = 'overflow-y: auto; padding-top: 24px'
  const root = createRoot(page.appendChild(document.createElement('div'))); act(() => root.render(h(Box)))
  const box = document.getElementById('box')!; let wide = 600
  Object.defineProperty(box, 'clientWidth', { value: 600 }); Object.defineProperty(box, 'scrollWidth', { get: () => wide })
  look(); look(); expect(box.hasAttribute('data-fits')).toBe(true); expect(watched).toEqual([box, box.firstElementChild])
  expect(box.querySelector('thead')!.style.getPropertyValue('--kit-dt-top')).toBe('-24px') // the page keeps 24 px free above it, and no row goes by over the head
  wide = 900; look(); expect(box.hasAttribute('data-fits')).toBe(false); expect(box.querySelector('thead')!.style.getPropertyValue('--kit-dt-top')).toBe('0px')
  wide = 600; act(() => root.render(h(Box, { tall: '300px' }))); look(); expect(box.hasAttribute('data-fits')).toBe(false)
  act(() => root.unmount()); expect(ended).toHaveBeenCalled()
})
