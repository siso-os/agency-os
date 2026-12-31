// @vitest-environment jsdom
// How far something is on its way, who stands in the middle, and stories that move on by themselves.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { Arrival, wayGone } from '../src/lively/arrival.tsx'
import { DaySwitch } from '../src/lively/day-switch.tsx'
import { Orb } from '../src/lively/orb.tsx'
import { Showcase } from '../src/lively/showcase.tsx'
import { Stories } from '../src/lively/stories.tsx'

// jsdom has no AnimationEvent, and React then listens for the old prefixed name.
vi.hoisted(() => { (globalThis as { AnimationEvent?: unknown }).AnimationEvent ??= class extends Event {} })
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
let box: HTMLElement, root: ReturnType<typeof createRoot>
beforeEach(() => { setLocale('en'); box = document.body.appendChild(document.createElement('div')); root = createRoot(box) })
afterEach(() => { act(() => root.unmount()); box.remove() })
const draw = (node: ReturnType<typeof h>) => act(() => root.render(node))
const minute = 60_000

it('is never before the start nor past the end, also when the times make no sense', () => {
  expect(wayGone(0, 60 * minute, 15 * minute)).toEqual({ share: .25, minutes: 45 }); expect(wayGone(0, 60 * minute, -5 * minute).share).toBe(0); expect(wayGone(0, 60 * minute, 90 * minute)).toEqual({ share: 1, minutes: 0 })
  expect(wayGone(10, 10, 10).share).toBe(1); expect(wayGone(NaN, 10, 5).share).toBe(0)
})
it('says how late it is against what was promised, and when it got there', () => {
  const trip = { title: 'Flowers', left: '2026-12-23T06:00:00Z', due: '2026-12-23T08:10:00Z', now: new Date('2026-12-23T07:00:00Z'), timeZone: 'UTC' }
  draw(h(Arrival, trip)); expect(box.textContent).toContain('08:10'); expect(box.textContent).toContain('1 h 10 left'); expect(box.textContent).toContain('On time')
  draw(h(Arrival, { ...trip, promised: '2026-12-23T07:45:00Z' })); expect(box.textContent).toContain('25 min late')
  draw(h(Arrival, { ...trip, arrived: '2026-12-23T08:02:00Z' })); expect(box.textContent).toContain('08:02'); expect(box.textContent).toContain('Arrived')
})
it('is a real switch, and says a helper\'s state in words', () => {
  const dark = vi.fn(); draw(h(DaySwitch, { dark: false, onDark: dark })); act(() => box.querySelector<HTMLButtonElement>('[role=switch]')!.click()); expect(dark).toHaveBeenCalledWith(true)
  draw(h(Orb, { state: 'thinking', level: NaN })); expect(box.querySelector('[role=status]')?.textContent).toBe('Thinking')
})
it('goes round from the last to the first, with a press or the keys', () => {
  const now = vi.fn(), items = ['a', 'b', 'c'].map((id) => ({ id, name: id })); draw(h(Showcase, { items, onCurrent: now }))
  act(() => box.querySelector<HTMLButtonElement>('[aria-label="The one before"]')!.click()); expect(now).toHaveBeenLastCalledWith('c')
  act(() => { box.querySelector('section')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })) }); expect(now).toHaveBeenLastCalledWith('a')
  draw(h(Showcase, { items: items.slice(0, 2), key: 'two' })); expect(box.querySelector<HTMLButtonElement>('[aria-label="The one before"]')!.disabled).toBe(true)
})
it('plays a story to its end, marks it seen and opens the next', () => {
  const seen = vi.fn(), page = (id: string) => ({ id, title: `page ${id}` })
  draw(h(Stories, { onSeen: seen, stories: [{ id: 'x', name: 'Quay', pages: [page('1'), page('2')] }, { id: 'y', name: 'Pine', pages: [page('3')] }] }))
  act(() => box.querySelector<HTMLButtonElement>('li button')!.click()); const says = () => document.querySelector('.bos-story h3')?.textContent; expect(says()).toBe('page 1')
  const on = () => act(() => { document.querySelector('.bos-story-bars [data-now]')!.dispatchEvent(new Event('animationend', { bubbles: true })) })
  on(); expect(says()).toBe('page 2'); expect(seen).not.toHaveBeenCalled(); on(); expect(seen).toHaveBeenCalledWith('x'); expect(says()).toBe('page 3')
  act(() => document.querySelector<HTMLButtonElement>('.bos-story [aria-label="Close"]')!.click()); expect(says()).toBeUndefined()
})
