// @vitest-environment jsdom
// A phone's bar: what stands in it, what is behind More, where the page hangs down, and the frame that carries it.
import { act, createElement as h, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { NotchFrame, type NotchPlace } from '../src/loved/notch-frame.tsx'
import { ThumbBar } from '../src/loved/thumb-bar.tsx'
import { pulledDown } from '../src/loved/use-sheet.ts'
import { hostDialog } from '../../ui/src/top-layer.ts'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 390 }); Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => 60 })
let box: HTMLElement, root: ReturnType<typeof createRoot>
beforeEach(() => { setLocale('en'); box = document.body.appendChild(document.createElement('div')); root = createRoot(box) })
afterEach(() => { act(() => root.unmount()); box.remove() })
const draw = (node: ReturnType<typeof h>) => act(() => root.render(node)), press = (at: Element | null | undefined) => act(() => (at as HTMLElement).click())
const places = (many: number, more: Partial<NotchPlace> = {}): NotchPlace[] => Array.from({ length: many }, (_, n) => ({ id: `p${n}`, label: `Place ${n}`, icon: null, onPick: () => {}, ...more }))
const bar = () => [...box.querySelectorAll('.bos-thumb nav b')].map((one) => one.textContent), sheet = () => box.querySelector('dialog')!, stand = () => box.querySelector<HTMLElement>('.bos-thumb')!.style.getPropertyValue('--stand')

describe('the bar', () => {
  it('makes room for the keyboard, and comes back only when the press that ended the typing is over', () => {
    vi.useFakeTimers(); const page = document.body.appendChild(document.createElement('div')); page.className = 'bos-notch-page'; page.innerHTML = '<input><input type=checkbox><button>Send</button>'
    const [field, tick, send] = [...page.children] as HTMLElement[], away = () => box.querySelector<HTMLElement>('.bos-thumb')!.dataset.typing === 'true', wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms) }), say = (type: string) => act(() => { window.dispatchEvent(new Event(type)) })
    draw(h(ThumbBar, { places: places(3), current: 'p0' })); expect(away()).toBe(false); act(() => tick!.focus()); wait(300); expect(away()).toBe(false)
    act(() => field!.focus()); expect(away()).toBe(true); wait(900); expect(away()).toBe(true)
    say('pointerdown'); act(() => send!.focus()); wait(900); expect(away()).toBe(true); say('pointerup'); expect(away()).toBe(true); wait(200); expect(away()).toBe(false)
    act(() => field!.focus()); expect(away()).toBe(true); page.remove(); wait(700); expect(away()).toBe(false); vi.useRealTimers()
  })
  it('keeps chosen places, a panel and All places within five phone targets', () => {
    const onToggle = vi.fn()
    draw(h(ThumbBar, { compact: true, places: places(8, { badge: 200 }), first: ['p7', 'p4', 'p5', 'p3'], current: 'p4',
      panels: [{ id: 'helper', label: 'Ask', open: false, icon: null, onToggle }] }))
    expect(bar()).toEqual(['Place 7', 'Place 4', 'Place 5', 'Ask', 'All places'])
    expect(stand()).toBe('1')
    expect(box.querySelector('nav i')?.textContent).toBe('99+')
    press(box.querySelector('nav [aria-pressed]'))
    expect(onToggle).toHaveBeenCalledOnce()
    press(box.querySelector('nav li:last-child button'))
    expect(box.querySelectorAll('.bos-thumb-tiles li')).toHaveLength(8)
  })
  it('keeps four places and puts all of them behind More', () => {
    draw(h(ThumbBar, { places: places(6), current: 'p1' })); expect(bar()).toEqual(['Place 0', 'Place 1', 'Place 2', 'Place 3', 'More']); expect(stand()).toBe('1')
    expect(sheet().open).toBe(false); expect(box.querySelectorAll('.bos-thumb-tiles li')).toHaveLength(0)
    press(box.querySelector('nav li:last-child button')); expect(sheet().open).toBe(true); expect(box.querySelectorAll('.bos-thumb-tiles li')).toHaveLength(6)
    press(box.querySelectorAll('.bos-thumb-tiles button')[4]); expect(sheet().open).toBe(false)
  })
  it('has no More when everything stands in the bar, and hangs under More when you are in a place behind it', () => {
    draw(h(ThumbBar, { places: places(3), current: 'p2' })); expect(bar()).toEqual(['Place 0', 'Place 1', 'Place 2']); expect(box.querySelector('dialog')).toBeNull()
    draw(h(ThumbBar, { places: places(6), current: 'p5' })); expect(stand()).toBe('4'); expect(box.querySelector('nav')?.dataset.end).toBe('end')
    draw(h(ThumbBar, { places: places(3), current: null })); expect(box.querySelector('.bos-thumb-tongue')).toBeNull()
  })
  it('takes the places it is told, passes over one that is not there, and leaves a page aside out', () => {
    draw(h(ThumbBar, { places: [...places(6), { id: 'set', label: 'Settings', icon: null, aside: true }], current: 'p0', first: ['p5', 'gone', 'p0'] })); expect(bar()).toEqual(['Place 5', 'Place 0', 'More'])
    press(box.querySelector('nav li:last-child button')); expect(box.querySelector('dialog')?.textContent).not.toContain('Settings')
  })
  it('says a short name in the bar and the whole one on the tile, and a count no longer than two figures', () => {
    draw(h(ThumbBar, { places: places(6, { short: 'Short', badge: 240 }), current: 'p0' })); expect(bar()[0]).toBe('Short'); expect(box.querySelector('nav i')?.textContent).toBe('99+')
    press(box.querySelector('nav li:last-child button')); expect(box.querySelector('.bos-thumb-tiles b')?.textContent).toBe('Place 0')
  })
  it('says so when the place you are in is pressed again, and only then', () => {
    const again = vi.fn(); draw(h(ThumbBar, { places: places(6), current: 'p1', onAgain: again }))
    press(box.querySelectorAll('nav li button')[0]); expect(again).not.toHaveBeenCalled(); press(box.querySelectorAll('nav li button')[1]); expect(again).toHaveBeenCalledOnce()
  })
  it('shows a panel from the sheet and shuts it', () => {
    const toggle = vi.fn(); draw(h(ThumbBar, { places: places(2), current: 'p0', panels: [{ id: 'ask', label: 'Ask', icon: null, open: false, onToggle: toggle }] })); expect(bar()).toHaveLength(3)
    press(box.querySelector('nav li:last-child button')); press(box.querySelector('.bos-thumb-panels button')); expect(toggle).toHaveBeenCalledOnce(); expect(sheet().open).toBe(false)
  })
  it('closes the sheet on any hashchange or popstate navigation', () => {
    draw(h(ThumbBar, { compact: true, places: places(6), current: 'p0' }))
    press(box.querySelector('nav li:last-child button')); expect(sheet().open).toBe(true)
    act(() => { window.dispatchEvent(new Event('hashchange')) }); expect(sheet().open).toBe(false)
    press(box.querySelector('nav li:last-child button')); expect(sheet().open).toBe(true)
    act(() => { window.dispatchEvent(new Event('popstate')) }); expect(sheet().open).toBe(false)
  })
  it('gives what its own head opens a home outside the sheet, every time', () => {
    const homes: unknown[] = [], Opened = () => { const [home] = useState(() => hostDialog()); homes.push(home); return null }
    const App = () => { const [found, find] = useState(0); return h('div', null, h(ThumbBar, { places: places(6), current: 'p0', head: h('button', { type: 'button', id: 'find', onClick: () => find(found + 1) }, 'Find anything') }), found ? h(Opened, { key: found }) : null) }
    draw(h(App)); for (let n = 1; n <= 2; n += 1) { press(box.querySelector('nav li:last-child button')); expect(hostDialog()).toBe(sheet()); press(box.querySelector('#find')); expect(sheet().open).toBe(false); expect(homes).toEqual(Array(n).fill(null)) }
  })
})

describe('a finger on a sheet', () => {
  const drag = (at: Element, far: number, ms: number) => { const say = (type: string, y: number, time: number) => { const event = new Event(type, { bubbles: true, cancelable: true }); Object.assign(event, { touches: type === 'touchend' ? [] : [{ clientX: 10, clientY: y }], changedTouches: [{ clientX: 10, clientY: y }] }); Object.defineProperty(event, 'timeStamp', { value: time }); at.dispatchEvent(event) }; say('touchstart', 100, 0); say('touchmove', 100 + far / 2, ms / 2); say('touchmove', 100 + far, ms); say('touchend', 100 + far, ms) }
  const held = () => { const at = box.appendChild(document.createElement('div')), shut = vi.fn(); Object.defineProperty(at, 'offsetHeight', { value: 600 }); const off = pulledDown(shut)(at) as (() => void) | undefined; return { at, shut, off } }
  it('pulls it away when it goes far or fast, and lets it spring back otherwise', () => {
    const far = held(); drag(far.at, 200, 900); expect(far.shut).toHaveBeenCalledOnce()
    const fast = held(); drag(fast.at, 70, 60); expect(fast.shut).toHaveBeenCalledOnce()
    const slow = held(); drag(slow.at, 70, 900); expect(slow.shut).not.toHaveBeenCalled(); expect(slow.at.style.translate).toBe('')
    const up = held(); drag(up.at, -200, 200); expect(up.shut).not.toHaveBeenCalled()
  })
  it('stops listening when the sheet goes', () => { const { at, shut, off } = held(); off?.(); drag(at, 300, 100); expect(shut).not.toHaveBeenCalled() })
})

describe('the frame with its bar', () => {
  const frame = (phone: Parameters<typeof NotchFrame>[0]['phone']) => draw(h(NotchFrame, { brand: { name: 'Quay' }, places: places(6), current: 'p0', phone, children: 'page' }))
  it('draws the bar only when it is asked to, and none on a page that takes the whole screen', () => {
    frame(undefined); expect(box.querySelector('.bos-thumb')).toBeNull()
    frame({}); expect(box.querySelector('.bos-thumb')).not.toBeNull()
    frame({ whole: true }); expect(box.querySelector('.bos-thumb')).toBeNull()
  })
  it('puts the way back where the name stood', () => {
    const back = vi.fn(); frame({ back: { label: 'Chat', onBack: back } }); const button = box.querySelector<HTMLElement>('.bos-notch-back')!
    expect(button.textContent).toContain('Chat'); press(button); expect(back).toHaveBeenCalledOnce()
  })
})
