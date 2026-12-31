// @vitest-environment jsdom
// uihub: siso:tour — real Driver.js DOM integration, no engine mock.
import { createElement, act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Tour, type TourProps } from '../src/tour/tour.tsx'

let root: Root
let host: HTMLDivElement
let close: ReturnType<typeof vi.fn<(open: boolean) => void>>
const steps = [
  { element: '[data-tour="one"]', title: 'Search <SKU>', body: 'Type a code', advanceOn: 'input' as const },
  { element: '[data-tour="two"]', title: 'Review', body: 'Check the result' },
]
const render = (props: Partial<TourProps> = {}) => act(async () => {
  root.render(createElement(Tour, { open: true, steps, locale: 'en', onOpenChange: close, ...props }))
})

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  Element.prototype.scrollIntoView = vi.fn()
  document.body.innerHTML = '<input data-tour="one" /><button data-tour="two">Review</button>'
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  close = vi.fn()
})
afterEach(async () => {
  await act(async () => root.unmount())
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

describe('Tour', () => {
  it('renders only when open; advances with real input, Back, Next and Done', async () => {
    await render({ open: false })
    expect(document.querySelector('.driver-popover')).toBeNull()
    await render()
    await vi.waitFor(() => expect(document.querySelector('.driver-popover-title')?.textContent).toBe('Search <SKU>'))
    expect(document.querySelector('.kit-tour')?.getAttribute('lang')).toBe('en')
    expect(document.querySelector('.driver-popover-next-btn')?.textContent).toBe('Next')
    // Driver.js draws the popover at once but reports the step as highlighted on the next animation frame, and the
    // Tour starts listening only then. A person types later than one frame; the test keeps typing until it is heard.
    await vi.waitFor(() => {
      document.querySelector('input')!.dispatchEvent(new Event('input', { bubbles: true }))
      expect(document.querySelector('.driver-popover-title')?.textContent).toBe('Review')
    })
    ;(document.querySelector('.driver-popover-prev-btn') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(document.querySelector('.driver-popover-title')?.textContent).toBe('Search <SKU>'))
    ;(document.querySelector('.driver-popover-next-btn') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(document.querySelector('.driver-popover-next-btn')?.textContent).toBe('Done'))
    ;(document.querySelector('.driver-popover-next-btn') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(close).toHaveBeenCalledWith(false))
    expect(document.querySelector('.driver-popover')).toBeNull()
  })

  it('prepares a tab before resolving its asynchronously mounted target', async () => {
    const prepare = vi.fn(() => { window.setTimeout(() => {
      const target = document.createElement('button')
      target.dataset.tour = 'tab-detail'
      document.body.append(target)
    }, 0) })
    await render({ steps: [{ element: '[data-tour="tab-detail"]', title: 'Details', body: 'A newly opened tab', prepare }] })
    await vi.waitFor(() => expect(document.querySelector('.driver-popover-title')?.textContent).toBe('Details'))
    expect(prepare).toHaveBeenCalledOnce()
    expect(document.querySelector('[data-tour="tab-detail"]')?.classList.contains('driver-active-element')).toBe(true)
  })

  it('uses Vietnamese controls and cleans up on unmount without reporting a user dismissal', async () => {
    await render({ locale: 'vi' })
    expect(document.querySelector('.driver-popover-next-btn')?.textContent).toBe('Tiếp')
    expect(document.body.classList.contains('driver-fade')).toBe(false)
    await render({ open: false })
    expect(document.querySelector('.driver-popover')).toBeNull()
    expect(close).not.toHaveBeenCalled()
  })

  it('dismisses above a target that would consume Escape and removes its listener on close', async () => {
    await render()
    const target = document.querySelector('input')!
    target.focus()
    const consume = (event: KeyboardEvent) => event.preventDefault()
    target.addEventListener('keydown', consume)
    target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }))
    target.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', code: 'Escape', bubbles: true }))
    expect(close).toHaveBeenCalledExactlyOnceWith(false)
    expect(document.querySelector('.driver-popover')).toBeNull()
    target.removeEventListener('keydown', consume)
    await render({ open: false })
    const afterClose = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    target.dispatchEvent(afterClose)
    expect(afterClose.defaultPrevented).toBe(false)
    expect(close).toHaveBeenCalledExactlyOnceWith(false)
  })

  it('closes on Escape from the popover exactly once', async () => {
    await render()
    const next = document.querySelector<HTMLButtonElement>('.driver-popover-next-btn')!
    next.focus()
    next.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }))
    next.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', code: 'Escape', bubbles: true }))
    expect(close).toHaveBeenCalledExactlyOnceWith(false)
    expect(document.querySelector('.driver-popover')).toBeNull()
  })

  it('closes with Escape and skips missing targets', async () => {
    await render({ steps: [{ element: '[data-tour="absent"]', title: 'Absent', body: 'Skip' }, ...steps] })
    await vi.waitFor(() => expect(document.querySelector('.driver-popover-title')?.textContent).toBe('Search <SKU>'), { timeout: 2500 })
    // Staff practise in the highlighted input. Driver deliberately leaves editable-target keys alone.
    const target = document.querySelector('input')!
    target.focus()
    expect(document.activeElement).toBe(target)
    target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, cancelable: true }))
    target.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }))
    await vi.waitFor(() => expect(close).toHaveBeenCalledExactlyOnceWith(false))
    expect(document.querySelector('.driver-popover')).toBeNull()
  })
})
