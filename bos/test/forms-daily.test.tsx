// @vitest-environment jsdom
import { act, useState, type ReactElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { RecordPreview } from '../src/forms/record-preview.tsx'
import { PictureCompare } from '../src/forms/picture-compare.tsx'
import { SwipeRow } from '../src/forms/swipe-row.tsx'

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
})
const draw = (component: ReactElement) => act(() => root.render(component))
const press = (button: HTMLElement) => act(() => button.click())
it('SwipeRow reveals without acting, dismisses with Escape, and returns focus after committing', () => {
  const run = vi.fn()
  const row = <SwipeRow label="Studio" action="Mute" onAction={run}><a href="#studio">Studio</a></SwipeRow>
  draw(row)
  const toggle = host.querySelector('button')!, action = host.querySelector<HTMLButtonElement>('.bos-swipe-action')!
  expect(action.disabled).toBe(true)
  press(toggle)
  expect(toggle.getAttribute('aria-expanded')).toBe('true')
  act(() => { action.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
  expect(action.disabled).toBe(true)
  expect(run).not.toHaveBeenCalled()
  press(toggle)
  press(action)
  expect(document.activeElement).toBe(toggle)
  expect(run).toHaveBeenCalledOnce()
  expect(action.disabled).toBe(true)
  draw(<SwipeRow readOnly label="Studio" action="Mute" onAction={run}>Studio</SwipeRow>)
  expect(host.querySelector('button')).toBeNull()
})

const key = (node: Element, key: string, isComposing = false) => act(() => {
  node.dispatchEvent(new KeyboardEvent('keydown', { key, isComposing, bubbles: true, cancelable: true }))
})
it('SwipeRow has its action at hand for a mouse: one press runs it, and once opened the same button closes the row', () => {
  const run = vi.fn()
  draw(<SwipeRow label="Studio" action="Done" icon={<i data-tick="" />} commitOnPull atHand onAction={run}><a href="#studio">Studio</a></SwipeRow>)
  const near = host.querySelector<HTMLButtonElement>('.bos-swipe-face > button')!
  expect(near.getAttribute('aria-label')).toBe('Done · Studio'); expect(near.title).toBe('Done'); expect(near.querySelector('[data-tick]')).toBeTruthy()
  expect(near.hasAttribute('aria-expanded')).toBe(false)
  press(near)
  expect(run).toHaveBeenCalledOnce()
  vi.useFakeTimers()
  try {
    pointerAt(host.querySelector('a')!, 'pointerdown', 220); act(() => { vi.advanceTimersByTime(500) }); pointerAt(host.querySelector('a')!, 'pointerup', 220)
    expect(near.getAttribute('aria-expanded')).toBe('true'); expect(near.title).toBe('')
    press(near)
    expect(near.hasAttribute('aria-expanded')).toBe(false); expect(run).toHaveBeenCalledOnce()
  } finally { vi.useRealTimers() }
})

it('SwipeRow only commits a deliberate long pull on release and ignores vertical motion and cancellation', () => {
  const run = vi.fn()
  draw(<SwipeRow label="Draft" action="Done" onAction={run} commitOnPull>Draft</SwipeRow>)
  const face = host.querySelector<HTMLElement>('.bos-swipe-face')!
  face.setPointerCapture = vi.fn()
  Object.defineProperty(host.querySelector('.bos-swipe-action'), 'offsetWidth', { value: 96 })
  const pointer = (type: string, x: number, y = 0) => act(() => {
    face.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, isPrimary: true, bubbles: true, pointerId: 1 }))
  })
  pointer('pointerdown', 230); pointer('pointermove', 211, 40); pointer('pointerup', 0)
  pointer('pointerdown', 230); pointer('pointermove', 20); pointer('pointercancel', 15)
  pointer('pointerdown', 230); pointer('pointermove', 150); pointer('pointerup', 150)
  expect(host.querySelector('button')!.getAttribute('aria-expanded')).toBe('true')
  key(face, 'Escape')
  pointer('pointerdown', 230); pointer('pointermove', 30)
  expect(run).not.toHaveBeenCalled()
  pointer('pointerup', 30)
  expect(run).toHaveBeenCalledOnce()
})
it('RecordPreview keeps the list mounted, navigates within the loaded order and ignores editors and IME', () => {
  const save = vi.fn()
  function Review() {
    const [index, set] = useState(0)
    return <RecordPreview title={'Item ' + index} index={index} count={2} view="Open" href="#full" store={{ get: () => 51, set: save }}
      detail={<input />} onPick={set} onClose={() => set(-1)}><input name="query" /></RecordPreview>
  }
  draw(<Review />)
  const list = host.querySelector('[name=query]'), pane = host.querySelector('aside')!, edge = host.querySelector('[role=separator]')!
  expect(edge.getAttribute('aria-valuenow')).toBe('51')
  key(edge, 'ArrowLeft')
  expect(save).toHaveBeenCalledWith(53)
  key(edge, 'Enter')
  expect(save).toHaveBeenCalledWith(42)
  key(pane, 'j', true)
  key(pane.querySelector('input')!, 'j')
  expect(pane.querySelector('h2')!.textContent).toBe('Item 0')
  key(pane, 'j'); key(pane, 'j')
  expect(pane.querySelector('h2')!.textContent).toBe('Item 1')
  key(pane, 'Escape')
  expect(host.querySelector('aside')).toBeNull()
  expect(host.querySelector('[name=query]')).toBe(list)
})
it('PictureCompare exposes both originals, percentage, keyboard limits and reset', () => {
  draw(<PictureCompare before="A" after="B" />)
  const slider = host.querySelector('[role=slider]')!
  key(slider, 'ArrowRight')
  expect(slider.getAttribute('aria-valuetext')).toBe('Before 55%, After 45%')
  key(slider, 'Home'); key(slider, 'ArrowLeft')
  expect(slider.getAttribute('aria-valuenow')).toBe('0')
  key(slider, 'End')
  expect(slider.getAttribute('aria-valuenow')).toBe('100')
  key(slider, 'Enter')
  expect(slider.getAttribute('aria-valuenow')).toBe('50')
})

const pointerAt = (node: HTMLElement, type: string, x: number, id = 1) => act(() => {
  node.dispatchEvent(new PointerEvent(type, { clientX: x, pointerId: id, bubbles: true, isPrimary: true, pointerType: 'touch' }))
})
it('SwipeRow keeps a touch drag when the child link gives up implicit capture and does not follow the link', () => {
  const follow = vi.fn(), commit = vi.fn()
  draw(<SwipeRow label="News" action="Read" commitOnPull onAction={commit}><a onClick={follow}>News</a></SwipeRow>)
  const face = host.querySelector<HTMLElement>('.bos-swipe-face')!, link = host.querySelector('a')!
  face.setPointerCapture = vi.fn()
  Object.defineProperty(host.querySelector('.bos-swipe-action'), 'offsetWidth', { value: 96 })
  pointerAt(link, 'pointerdown', 250)
  pointerAt(link, 'pointermove', 230)
  pointerAt(link, 'lostpointercapture', 230)
  pointerAt(face, 'pointermove', 50)
  pointerAt(face, 'pointerup', 50)
  act(() => { link.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })) })
  expect(commit).toHaveBeenCalledOnce()
  expect(follow).not.toHaveBeenCalled()
})
it('RecordPreview persists just the released width and resets on double-click', () => {
  const save = vi.fn()
  draw(<RecordPreview title="Task" index={0} count={1} view="Mine" href="#full" store={{ get: () => 42, set: save }}
    detail="Notes" onPick={vi.fn()} onClose={vi.fn()}>List</RecordPreview>)
  const edge = host.querySelector<HTMLElement>('[role=separator]')!
  edge.setPointerCapture = vi.fn()
  Object.defineProperty(host.querySelector('.bos-preview'), 'clientWidth', { value: 1000 })
  pointerAt(edge, 'pointerdown', 580)
  pointerAt(edge, 'pointermove', 450)
  expect(edge.getAttribute('aria-valuenow')).toBe('55')
  pointerAt(edge, 'lostpointercapture', 450)
  expect(edge.getAttribute('aria-valuenow')).toBe('42')
  expect(save).not.toHaveBeenCalled()
  pointerAt(edge, 'pointerdown', 580)
  pointerAt(edge, 'pointerup', 170)
  expect(save).toHaveBeenLastCalledWith(65)
  act(() => { edge.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })) })
  expect(save).toHaveBeenLastCalledWith(42)
})
it('PictureCompare follows only the active drag and stops on cancellation', () => {
  draw(<PictureCompare before="A" after="B" />)
  const slider = host.querySelector<HTMLElement>('[role=slider]')!
  slider.setPointerCapture = vi.fn()
  slider.getBoundingClientRect = () => new DOMRect(10, 0, 200, 100)
  pointerAt(slider, 'pointerdown', 50)
  expect(slider.getAttribute('aria-valuenow')).toBe('20')
  pointerAt(slider, 'pointermove', 180, 2)
  expect(slider.getAttribute('aria-valuenow')).toBe('20')
  pointerAt(slider, 'pointermove', 130)
  pointerAt(slider, 'pointercancel', 130)
  pointerAt(slider, 'pointermove', 165)
  expect(slider.getAttribute('aria-valuenow')).toBe('60')
})

it('SwipeRow reveals on touch hold without navigating or committing, and leaves reordering and scrolling alone', () => {
  vi.useFakeTimers()
  try {
    const follow = vi.fn(), commit = vi.fn()
    const row = (touchOnly = false) => <SwipeRow label="Projects" action="Mute" commitOnPull touchOnly={touchOnly} onAction={commit}>
      <a onClick={follow}>Projects</a>
    </SwipeRow>
    draw(row())
    const link = host.querySelector('a')!, action = host.querySelector<HTMLButtonElement>('.bos-swipe-action')!
    const wait = () => act(() => { vi.advanceTimersByTime(500) })
    pointerAt(link, 'pointerdown', 220)
    pointerAt(link, 'pointerup', 220)
    wait()
    expect(action.disabled).toBe(true)
    pointerAt(link, 'pointerdown', 220)
    pointerAt(link, 'pointercancel', 220)
    wait()
    expect(action.disabled).toBe(true)
    pointerAt(link, 'pointerdown', 220)
    pointerAt(link, 'pointermove', 222)
    wait()
    pointerAt(link, 'pointerup', 220)
    act(() => { link.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })) })
    expect(action.disabled).toBe(false)
    expect(follow).not.toHaveBeenCalled()
    expect(commit).not.toHaveBeenCalled()
    key(link, 'Escape')
    draw(row(true))
    pointerAt(link, 'pointerdown', 220)
    wait()
    pointerAt(link, 'pointerup', 220)
    expect(action.disabled).toBe(true)
  } finally {
    vi.useRealTimers()
  }
})
