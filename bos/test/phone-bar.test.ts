// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AskSign, BottomTabBar, setLocale } from '@siso-blocks/ui'
import { answered, useReply } from '../workspace/src/ask/sign.ts'
import type { Box } from '../workspace/src/base/box.ts'
import { ThumbBar } from '../src/loved/thumb-bar.tsx'

let host: HTMLElement, root: ReturnType<typeof createRoot>
beforeEach(() => {
  setLocale('vi')
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); vi.unstubAllGlobals() })

it('blinks only on a new reply in this workspace while closed, never on reopening', () => {
  const box = {} as Box
  function Door({ open }: { open: boolean }) { return h(AskSign, { reply: useReply(box, open) }) }
  const open = (value: boolean) => act(() => root.render(h(Door, { open: value })))
  const blink = () => host.querySelector('[data-blink]')
  open(true); act(() => answered(box, 'first')); open(false)
  act(() => answered({} as Box, 'elsewhere')); expect(blink()).toBeNull()
  act(() => answered(box, 'second')); const eyes = blink(); expect(eyes).toBeTruthy()
  open(false); expect(blink()).toBe(eyes)
  act(() => vi.advanceTimersByTime(2300)); expect(blink()).toBeNull()
  open(true); open(false); expect(blink()).toBeNull()
})

it('samples only while listening and stands still with reduced motion', () => {
  const level = vi.fn(() => .63)
  act(() => root.render(h(AskSign, { level })))
  expect(host.querySelector('svg')!.style.getPropertyValue('--volume')).toBe('0.63')
  act(() => root.render(h(AskSign))); level.mockClear()
  act(() => vi.advanceTimersByTime(100)); expect(level).not.toHaveBeenCalled()
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }))
  act(() => root.render(h(AskSign, { level }))); expect(level).not.toHaveBeenCalled()
  expect(host.querySelector('svg')!.style.getPropertyValue('--volume')).toBe('')
})

it('keeps the chosen order, skips hidden defaults and slides the same pill to All places', () => {
  const places = ['home', 'hidden', 'orders', 'customers', 'reports'].map((id) => ({ id, label: id === 'customers' ? 'Khách hàng' : id, short: id === 'customers' ? 'Khách' : id, icon: null, href: '#/' + id, hidden: id === 'hidden', part: id === 'hidden' ? 'Hidden' : 'Places' }))
  const show = (current: string) => act(() => root.render(h(ThumbBar, { compact: true, places, current, panels: [{ id: 'helper', label: 'Ask', icon: h(AskSign), open: false, onToggle() {} }] })))
  show('orders')
  const pill = host.querySelector('.bos-thumb-tongue')
  expect([...host.querySelectorAll('nav b')].map((n) => n.textContent)).toEqual(['home', 'orders', 'Khách hàng', 'Ask', 'Tất cả'])
  expect(host.querySelector('nav')!.style.getPropertyValue('--current')).toBe('1')
  show('hidden')
  expect(host.querySelector('.bos-thumb-tongue')).toBe(pill)
  expect(host.querySelector('nav')!.style.getPropertyValue('--current')).toBe('3')
  act(() => host.querySelector<HTMLButtonElement>('nav [aria-haspopup]')!.click())
  expect(host.querySelector('[data-away] a')?.getAttribute('href')).toBe('#/hidden')
})

it('keeps a separate action out of the index and out of the current-page count', () => {
  const tabs = ['One', 'Ask', 'More'].map((id) => ({ id, label: id, icon: null, detached: id === 'Ask', active: id === 'More', render: h('button') }))
  act(() => root.render(h(BottomTabBar, { 'aria-label': 'Places', tabs })))
  expect(host.querySelector('nav')!.style.getPropertyValue('--current')).toBe('1')
  expect(host.querySelector('[data-detached]')?.textContent).toBe('Ask')
  expect(host.querySelector('[aria-current]')?.textContent).toBe('More')
})

const sheet = (path: string) => readFileSync(join(import.meta.dirname, '../src', path), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

it("writes the bar's places in the page's ink where the frame has the business's colour, and the sheet behind them in the frame's", () => {
  const places = ['orders', 'customers'].map((id) => ({ id, label: id, icon: null, href: '#/' + id }))
  act(() => root.render(h('div', { className: 'bos-notch', 'data-frame': 'colour' }, h(ThumbBar, { compact: true, places, current: 'orders' }))))
  const inFrameInk = /([^{}]+)\{ --sys-ink: var\(--frame-ink\)/.exec(sheet('loved/loved.css'))![1]!.trim()
  const away = [...host.querySelectorAll('nav .bos-thumb-out')]
  expect(away.map((one) => one.textContent)).toEqual(['customers', 'Tất cả'])
  expect(away.filter((one) => one.matches(inFrameInk))).toEqual([])
  expect(host.querySelector('.bos-thumb-sheet')!.matches(inFrameInk)).toBe(true)
})

it('lets a long logo get smaller than it is long, so it never stands under the next button', () => {
  expect(/\.bos-notch-alone \{([^}]*)\}/.exec(sheet('frame/looks.css'))![1]).toContain('min-inline-size: 0;')
  expect(/\.bos-logo \{([^}]*)\}/.exec(sheet('frame/looks.css'))![1]).toContain('max-inline-size: 100%;')
})
