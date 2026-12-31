// @vitest-environment jsdom
import { act, type ReactElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { PlanLinks, PlanTimeline, type PlanItem } from '../src/ops/plan-timeline.tsx'

const host = document.createElement('div')
let root: ReturnType<typeof createRoot>
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  setLocale('en')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  setLocale('vi')
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
const draw = (component: ReactElement) => act(() => root.render(component))
const items: PlanItem[] = [
  { id: 'a', name: 'Website', span: { from: 1, until: 8 } },
  { id: 'b', name: 'Invitations', span: { from: 6, until: 12 } },
]
const get = (selector: string) => host.querySelector<HTMLElement>(selector)!
const key = (selector: string, key: string) => act(() => {
  get(selector).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
})
const pointer = (node: EventTarget, type: string, x: number, pointerType = 'mouse') => act(() => {
  const event = new MouseEvent(type, { clientX: x, clientY: 150, bubbles: true, cancelable: true })
  node.dispatchEvent(Object.assign(event, { pointerId: 1, isPrimary: true, pointerType }))
})
it('moves or resizes the focused control one day and renders no grips for a reader', () => {
  const onDates = vi.fn()
  draw(<PlanTimeline today={5} items={items} onDates={onDates} />)
  key('[data-grip=move]', 'ArrowLeft')
  key('[data-grip=start]', 'ArrowRight')
  key('[data-grip=end]', 'ArrowLeft')
  expect(onDates.mock.calls).toEqual([['a', { from: 0, until: 7 }], ['a', { from: 2, until: 8 }], ['a', { from: 1, until: 7 }]])
  draw(<PlanTimeline today={5} items={items} onDates={onDates} onLink={vi.fn()} readOnly />)
  expect(host.querySelector('[data-grip]')).toBeNull()
})
it('previews a resize, cancels on Escape and only writes on drop', () => {
  const onDates = vi.fn()
  draw(<PlanTimeline today={5} items={items} onDates={onDates} />)
  pointer(get('[data-grip=end]'), 'pointerdown', 100)
  pointer(window, 'pointermove', 130)
  expect(get('output').textContent).toContain('11')
  expect(onDates).not.toHaveBeenCalled()
  key('[data-grip=end]', 'Escape')
  pointer(window, 'pointerup', 130)
  expect(onDates).not.toHaveBeenCalled()
  pointer(get('[data-grip=start]'), 'pointerdown', 100)
  pointer(window, 'pointermove', 130)
  pointer(window, 'pointerup', 130)
  expect(onDates).toHaveBeenCalledWith('a', { from: 3, until: 8 })
})
it('leaves ordinary touch scrolling alone and moves after the calendar hold', () => {
  vi.useFakeTimers()
  const onDates = vi.fn()
  draw(<PlanTimeline today={5} items={items} onDates={onDates} />)
  for (const held of [false, true]) {
    pointer(get('[data-grip=move]'), 'pointerdown', 100, 'touch')
    act(() => { vi.advanceTimersByTime(held ? 370 : 80) })
    pointer(window, 'pointermove', 145, 'touch')
    const scroll = new Event('touchmove', { cancelable: true })
    window.dispatchEvent(scroll)
    expect(scroll.defaultPrevented).toBe(held)
    pointer(window, 'pointerup', 145, 'touch')
    expect(onDates).toHaveBeenCalledTimes(held ? 1 : 0)
  }
  expect(onDates).toHaveBeenCalledWith('a', { from: 4, until: 11 })
})
it('draws a dependency in the right direction and asks before moving the dependent', () => {
  const onLink = vi.fn(), onDates = vi.fn()
  draw(<PlanTimeline today={5} items={items} onLink={onLink} onDates={onDates} />)
  Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => get('[data-plan-row=b]') })
  const handle = get('[data-grip=line]')
  pointer(handle, 'pointerdown', 100)
  pointer(window, 'pointermove', 145)
  pointer(window, 'pointerup', 145)
  // A browser emits a click after releasing a drag. The shared grip consumes that click.
  act(() => handle.click())
  expect(handle.getAttribute('aria-pressed')).toBe('false')
  Reflect.deleteProperty(document, 'elementFromPoint')
  expect(onLink).toHaveBeenCalledWith('b', 'a', false)
  draw(<PlanTimeline today={5} items={[items[0]!, { ...items[1]!, waitsFor: ['a'] }]} onDates={onDates} />)
  expect(host.textContent).toContain('Starts before Website ends')
  expect(host.textContent).toContain('Move it 3 days')
  expect(onDates).not.toHaveBeenCalled()
  act(() => get('.bos-timeline-conflict button').click())
  expect(onDates).toHaveBeenCalledWith('b', { from: 9, until: 15 })
})
it('refuses a loop through a filtered predecessor, and permits removing an existing link', () => {
  const onLink = vi.fn()
  const chain = [items[0]!, { ...items[1]!, waitsFor: ['middle'] }, { id: 'middle', name: 'Draft', waitsFor: ['a'] }]
  draw(<PlanTimeline today={5} items={chain} groups={[{ ids: ['a', 'b'] }]} onLink={onLink} />)
  act(() => get('[data-plan-row=b] [data-grip=line]').click())
  act(() => get('[data-plan-row=a] [data-grip=line]').click())
  expect(get('[role=alert]').textContent).toContain('wait for itself')
  expect(onLink).not.toHaveBeenCalled()
  draw(<PlanLinks id="b" items={chain} onLink={onLink} />)
  act(() => get('[aria-label^="Remove link"]').click())
  expect(onLink).toHaveBeenCalledWith('b', 'middle', true)
})
it('keeps the same week in view as the first bar moves, and respects an empty filter', () => {
  const first = { ...items[0]!, span: { from: -40, until: -30 } }
  draw(<PlanTimeline today={5} items={[first, items[1]!]} />)
  const pane = get('.bos-timeline-scroll')
  pane.scrollLeft = 350
  draw(<PlanTimeline today={5} items={[{ ...first, span: { from: -47, until: -37 } }, items[1]!]} />)
  expect(pane.scrollLeft).toBe(350 + 7 * 15)
  draw(<PlanTimeline today={5} items={items} groups={[{ ids: [] }]} />)
  expect(host.querySelector('.bos-timeline-scroll')).toBeNull()
})

it('groups milestones by proximity at the current scale and keeps the pointed day under the cursor', () => {
  const milestones = [
    { id: '1', name: 'First proof', day: '1970-01-05' },
    { id: '2', name: 'Send', day: '1970-01-09' },
  ]
  draw(<PlanTimeline today={5} items={[{ ...items[0]!, milestones }]} onDates={vi.fn()} />)
  const pane = get('.bos-timeline-scroll'), left = pane.scrollLeft
  expect(host.querySelectorAll('.bos-timeline-diamond')).toHaveLength(2)
  act(() => { pane.dispatchEvent(new WheelEvent('wheel', { ctrlKey: true, deltaY: 120, clientX: 501, cancelable: true })) })
  expect(get('[data-zoom=months]').getAttribute('aria-pressed')).toBe('true')
  expect((pane.scrollLeft + 269) / 6).toBeCloseTo((left + 269) / 15)
  expect(get('.bos-timeline-diamond b').textContent).toBe('2')
  expect(get('.bos-timeline-diamond').getAttribute('aria-label')).toContain('First proof, Send')
  act(() => { pane.scrollLeft = 0; pane.dispatchEvent(new Event('scroll')) })
  expect(get('.bos-timeline-toolbar > button').textContent).toBe('Today')
  act(() => get('.bos-timeline-toolbar > button').click())
  expect(pane.scrollLeft).toBeGreaterThan(0)
})

it('plans a previously undated row either by date or by dropping on an exact calendar day', () => {
  const onDates = vi.fn()
  draw(<PlanTimeline today={5} items={[{ id: 'a', name: 'New project' }]} onDates={onDates} />)
  const open = () => act(() => get('[aria-expanded=false]').click())
  open()
  act(() => get('[data-plan-date=a]').click())
  expect(onDates).toHaveBeenCalledWith('a', { from: 5, until: 5 })
  open()
  const pane = get('.bos-timeline-scroll')
  vi.spyOn(pane, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 900, 500))
  const handle = get('.bos-timeline-grab')
  pointer(handle, 'pointerdown', 25)
  pointer(window, 'pointermove', 510)
  pointer(window, 'pointerup', 510)
  expect(onDates).toHaveBeenLastCalledWith('a', { from: 7, until: 7 })
  act(() => handle.click())
})
